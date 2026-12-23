// @ts-check
/**
 * @file ui-debug.js
 * @description 下部操作バー・命名/設定(AUTO枚数スライダー)/実績/アイテムモーダル・隠しデバッグ制御
 */

(function initUiDebugModule(global) {
  'use strict';

  const GrowPusher = (global.GrowPusher = global.GrowPusher || {});
  const ConfigMod = GrowPusher.Config;
  const StateMod = GrowPusher.State;
  const BallFaceMod = GrowPusher.BallFace;
  const CommentaryMod = GrowPusher.Commentary;
  const AudioMod = GrowPusher.Audio;

  let jpAlternateTimerSec = 0;
  let namingAutoTimerId = /** @type {number | null} */ (null);
  let namingCountdownIntervalId = /** @type {number | null} */ (null);

  const RULES_TOTAL_PAGES = 4;
  let currentRulesPageIndex = 0;

  /** @type {string[]} */
  let debugClickHistory = [];
  let lastDebugClickAtMs = 0;

  /** @type {{
   *   onBallRenamed?: (newName: string) => void,
   *   onRankChangedFromDebug?: (rankId: import('./config.js').RankId) => void,
   *   onTriggerExpressionFromDebug?: (expr: import('./config.js').ExpressionId) => void,
   *   onCameraPresetChange?: (preset: 'standard'|'overhead') => void,
   *   onHudDirty?: () => void,
   *   onDebugAddStock?: (amount: number) => void,
   *   onBackupImported?: () => void
   * }} */
  let uiCallbacks = {};

  /**
   * UIイベントと初期表示をセットアップする
   * @param {typeof uiCallbacks} callbacks
   */
  function init(callbacks) {
    uiCallbacks = callbacks || {};
    buildDebugPreviewButtons();
    bindHudAndControlEvents();
    bindModalEvents();
    refreshHud();
  }

  /**
   * デバッグモーダル内のランク切替・表情テストボタン群を生成する
   */
  function buildDebugPreviewButtons() {
    const rankBox = document.getElementById('debug-rank-buttons');
    if (rankBox) {
      rankBox.innerHTML = '';
      ConfigMod.RANK_ORDER.forEach(function addRankBtn(rankId) {
        const def = ConfigMod.getRankDef(rankId);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pastel-chip-btn';
        btn.textContent = def.label;
        btn.style.background = def.badgeBg;
        btn.style.color = def.badgeText;
        btn.addEventListener('click', function onSelectRank() {
          StateMod.setBallRank(rankId, { isResetToWhite: rankId === 'white' });
          if (uiCallbacks.onRankChangedFromDebug) {
            uiCallbacks.onRankChangedFromDebug(rankId);
          }
          refreshDebugKruunControls();
          CommentaryMod.say('デバッグ操作：「{name}」のランクを【{rank}】に変更しました！', 'exciting', 2.0);
          refreshHud();
        });
        rankBox.appendChild(btn);
      });
    }

    const exprBox = document.getElementById('debug-expr-buttons');
    if (exprBox) {
      exprBox.innerHTML = '';
      /** @type {Array<{ id: import('./config.js').ExpressionId, label: string }>} */
      const exprList = [
        { id: 'normal', label: '通常' },
        { id: 'blink', label: '瞬き' },
        { id: 'yawn', label: 'あくび' },
        { id: 'evolve', label: '進化キラキラ' },
        { id: 'shock', label: '落下びっくり' },
        { id: 'brave', label: 'JPC勇ましい' }
      ];
      exprList.forEach(function addExprBtn(item) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pastel-chip-btn';
        btn.textContent = item.label;
        btn.addEventListener('click', function onSelectExpr() {
          if (uiCallbacks.onTriggerExpressionFromDebug) {
            uiCallbacks.onTriggerExpressionFromDebug(item.id);
          }
        });
        exprBox.appendChild(btn);
      });
    }
  }

  /**
   * オーバーレイボタン・下部操作バーのクリックイベントを登録する
   */
  function bindHudAndControlEvents() {
    const unlockAudioHandler = function unlockAudioOnGesture() {
      AudioMod.ensureStarted();
    };
    document.addEventListener('pointerdown', unlockAudioHandler, { passive: true });
    document.addEventListener('touchend', unlockAudioHandler, { passive: true });
    document.addEventListener('click', unlockAudioHandler, { passive: true });

    const renameBtn = document.getElementById('btn-rename-ball');
    if (renameBtn) {
      renameBtn.addEventListener('click', function onOpenRename() {
        openNamingModal(false);
      });
    }

    const autoBtn = document.getElementById('btn-auto');
    if (autoBtn) {
      autoBtn.addEventListener('click', function onToggleAuto() {
        StateMod.runtime.autoInsertEnabled = !StateMod.runtime.autoInsertEnabled;
        refreshAutoButton();
        const burst = StateMod.getData().settings.autoBurstCount;
        if (StateMod.runtime.autoInsertEnabled) {
          CommentaryMod.say(
            'AUTO開始！上プッシャー最前進時に ' + burst + '枚まとめて投入します！',
            'normal',
            2.0
          );
        }
      });
    }

    const settingsBtn = document.getElementById('btn-settings');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', function onOpenSettings() {
        populateAssetCheckList();
        populateAudioCheckList();
        refreshSettingsControls();
        openModal('settings-modal');
      });
    }

    const itemBtn = document.getElementById('btn-item');
    if (itemBtn) {
      itemBtn.addEventListener('click', function onOpenItem() {
        refreshInventoryModalPreview();
        openModal('item-modal');
      });
    }

    const achBtn = document.getElementById('btn-achievements');
    if (achBtn) {
      achBtn.addEventListener('click', function onOpenAchievements() {
        refreshAchievementsModal();
        openModal('achievements-modal');
      });
    }
  }

  /**
   * 各種モーダル内のボタン・スライダー操作をバインドする
   */
  function bindModalEvents() {
    const confirmNameBtn = document.getElementById('btn-naming-confirm');
    const randomNameBtn = document.getElementById('btn-naming-random');
    const nameInput = /** @type {HTMLInputElement | null} */ (document.getElementById('naming-input'));

    if (confirmNameBtn) {
      confirmNameBtn.addEventListener('click', function onConfirmName() {
        finalizeNaming(nameInput ? nameInput.value : '');
      });
    }
    if (randomNameBtn) {
      randomNameBtn.addEventListener('click', function onRandomName() {
        finalizeNaming('');
      });
    }
    if (nameInput) {
      nameInput.addEventListener('keydown', function onNameKeyDown(ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          finalizeNaming(nameInput.value);
        }
      });
    }

    document.querySelectorAll('[data-close-modal]').forEach(function bindClose(btn) {
      btn.addEventListener('click', function onCloseClick() {
        closeActiveModal();
      });
    });

    // AUTO一括投入枚数スライダー (1〜10枚)
    const burstSlider = /** @type {HTMLInputElement | null} */ (document.getElementById('slider-auto-burst'));
    if (burstSlider) {
      const handleSliderChange = function onBurstSliderInput() {
        const gCfg = ConfigMod.CONFIG.game;
        const val = Math.max(gCfg.minAutoBurstCount, Math.min(gCfg.maxAutoBurstCount, Number(burstSlider.value) || gCfg.defaultAutoBurstCount));
        StateMod.getData().settings.autoBurstCount = val;
        StateMod.saveToStorage();
        refreshSettingsControls();
        refreshAutoButton();
      };
      burstSlider.addEventListener('input', handleSliderChange);
      burstSlider.addEventListener('change', handleSliderChange);
    }

    const camBtn = document.getElementById('btn-toggle-camera');
    if (camBtn) {
      camBtn.addEventListener('click', function onSwitchCam() {
        const settings = StateMod.getData().settings;
        settings.cameraPreset = settings.cameraPreset === 'standard' ? 'overhead' : 'standard';
        StateMod.saveToStorage();
        if (uiCallbacks.onCameraPresetChange) {
          uiCallbacks.onCameraPresetChange(settings.cameraPreset);
        }
        refreshSettingsControls();
      });
    }

    const muteBtn = document.getElementById('btn-toggle-mute');
    if (muteBtn) {
      muteBtn.addEventListener('click', function onSwitchMute() {
        const settings = StateMod.getData().settings;
        settings.muted = !settings.muted;
        StateMod.saveToStorage();
        if (typeof AudioMod.applyVolumeSettings === 'function') {
          AudioMod.applyVolumeSettings();
        }
        refreshSettingsControls();
      });
    }

    // BGM / SE 音量スライダー
    const refillBtn = document.getElementById('btn-free-refill');
    if (refillBtn) {
      refillBtn.addEventListener('click', function onFreeRefill() {
        const res = StateMod.performFreeRefill();
        showWinToast(res.message);
        if (res.ok && GrowPusher.Achievements && typeof GrowPusher.Achievements.checkAchievements === 'function') {
          GrowPusher.Achievements.checkAchievements();
        }
        refreshSettingsControls();
        refreshHud();
      });
    }

    document.querySelectorAll('[data-ach-filter]').forEach(function bindAchTab(btn) {
      btn.addEventListener('click', function onAchTabClick() {
        const filter = btn.getAttribute('data-ach-filter') || 'all';
        currentAchievementFilter = filter === 'normal' || filter === 'growth' ? filter : 'all';
        document.querySelectorAll('[data-ach-filter]').forEach(function syncTab(el) {
          el.classList.toggle('is-active', el.getAttribute('data-ach-filter') === currentAchievementFilter);
        });
        refreshAchievementsModal();
      });
    });

    const bgmSlider = /** @type {HTMLInputElement | null} */ (document.getElementById('slider-bgm-volume'));
    if (bgmSlider) {
      const onBgmInput = function handleBgmSlider() {
        const pct = Math.max(0, Math.min(100, Number(bgmSlider.value) || 0));
        StateMod.getData().settings.bgmVolume = Number((pct / 100).toFixed(2));
        StateMod.saveToStorage();
        if (typeof AudioMod.applyVolumeSettings === 'function') {
          AudioMod.applyVolumeSettings();
        }
        refreshSettingsControls();
      };
      bgmSlider.addEventListener('input', onBgmInput);
      bgmSlider.addEventListener('change', onBgmInput);
    }

    const seSlider = /** @type {HTMLInputElement | null} */ (document.getElementById('slider-se-volume'));
    if (seSlider) {
      const onSeInput = function handleSeSlider() {
        const pct = Math.max(0, Math.min(100, Number(seSlider.value) || 0));
        StateMod.getData().settings.seVolume = Number((pct / 100).toFixed(2));
        StateMod.saveToStorage();
        if (typeof AudioMod.applyVolumeSettings === 'function') {
          AudioMod.applyVolumeSettings();
        }
        refreshSettingsControls();
      };
      seSlider.addEventListener('input', onSeInput);
      seSlider.addEventListener('change', onSeInput);
    }

    // JSONバックアップ（エクスポート／コピー／ファイル読込／テキスト復元）
    const backupTextarea = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('textarea-backup-json'));
    const backupStatus = document.getElementById('backup-status-msg');
    const setBackupStatus = function updateBackupMsg(msg) {
      if (backupStatus) {
        backupStatus.textContent = msg;
      }
    };

    const btnExportJson = document.getElementById('btn-export-json');
    if (btnExportJson) {
      btnExportJson.addEventListener('click', function onExportJson() {
        const json = StateMod.exportBackupJson();
        if (backupTextarea) {
          backupTextarea.value = json;
        }
        try {
          const now = new Date();
          const pad = function p(n) { return String(n).padStart(2, '0'); };
          const fileName = 'grow_pusher_backup_'
            + now.getFullYear()
            + pad(now.getMonth() + 1)
            + pad(now.getDate())
            + '_'
            + pad(now.getHours())
            + pad(now.getMinutes())
            + pad(now.getSeconds())
            + '.json';
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          global.setTimeout(function revokeUrl() {
            URL.revokeObjectURL(url);
          }, 1500);
          setBackupStatus('エクスポート完了: ' + fileName);
          showWinToast('JSONバックアップを保存しました');
        } catch (_err) {
          setBackupStatus('JSONをテキスト欄に出力しました（コピーして保存できます）');
        }
      });
    }

    const btnCopyJson = document.getElementById('btn-copy-json');
    if (btnCopyJson) {
      btnCopyJson.addEventListener('click', function onCopyJson() {
        const text = backupTextarea && backupTextarea.value.trim().length > 0
          ? backupTextarea.value
          : StateMod.exportBackupJson();
        if (backupTextarea) {
          backupTextarea.value = text;
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text).then(
            function onCopied() {
              setBackupStatus('クリップボードにコピーしました！');
              showWinToast('JSONをコピーしました');
            },
            function onCopyErr() {
              fallbackCopyTextarea(backupTextarea, setBackupStatus);
            }
          );
        } else {
          fallbackCopyTextarea(backupTextarea, setBackupStatus);
        }
      });
    }

    const inputImportFile = /** @type {HTMLInputElement | null} */ (document.getElementById('input-import-json-file'));
    const btnImportFile = document.getElementById('btn-import-json-file');
    if (btnImportFile && inputImportFile) {
      btnImportFile.addEventListener('click', function onPickJsonFile() {
        inputImportFile.value = '';
        inputImportFile.click();
      });
      inputImportFile.addEventListener('change', function onJsonFileSelected() {
        const file = inputImportFile.files && inputImportFile.files[0];
        if (!file) {
          return;
        }
        const reader = new FileReader();
        reader.onload = function onFileRead() {
          const text = typeof reader.result === 'string' ? reader.result : '';
          if (backupTextarea) {
            backupTextarea.value = text;
          }
          handleJsonImportText(text, setBackupStatus);
        };
        reader.onerror = function onFileErr() {
          setBackupStatus('ファイルの読み込みに失敗しました。');
        };
        reader.readAsText(file, 'utf-8');
      });
    }

    const btnImportText = document.getElementById('btn-import-json-text');
    if (btnImportText) {
      btnImportText.addEventListener('click', function onImportTextClick() {
        const text = backupTextarea ? backupTextarea.value.trim() : '';
        if (!text) {
          setBackupStatus('復元するJSONテキストを貼り付けてください。');
          return;
        }
        handleJsonImportText(text, setBackupStatus);
      });
    }

    // audio/ フォルダ直接読込（リネーム不要・複数曲ランダム再生対応）
    const btnLoadAudioFolder = document.getElementById('btn-load-audio-folder');
    const inputAudioFolder = /** @type {HTMLInputElement | null} */ (document.getElementById('input-audio-folder'));
    const audioFolderStatus = document.getElementById('audio-folder-status');
    if (btnLoadAudioFolder && inputAudioFolder) {
      btnLoadAudioFolder.addEventListener('click', function onPickAudioFolder() {
        inputAudioFolder.value = '';
        inputAudioFolder.click();
      });
      inputAudioFolder.addEventListener('change', function onAudioFolderSelected() {
        const files = inputAudioFolder.files;
        if (!files || files.length === 0 || !AudioMod || typeof AudioMod.loadAudioFromDirectoryFiles !== 'function') {
          return;
        }
        const res = AudioMod.loadAudioFromDirectoryFiles(files);
        if (audioFolderStatus) {
          audioFolderStatus.textContent = res.totalFiles > 0
            ? 'フォルダ読込完了：' + res.loadedSlots + '枠 / 計' + res.totalFiles + '曲を認識（複数曲はランダム再生）'
            : '対応音声ファイル（bgm/色名/ または se/種別/ 直下）が見つかりませんでした';
        }
        populateAudioCheckList();
        showWinToast(res.totalFiles > 0 ? '音源 ' + res.totalFiles + '曲を読込完了！' : '該当音源が見つかりません');
      });
    }

    const openRulesBtn = document.getElementById('btn-open-rules');
    if (openRulesBtn) {
      openRulesBtn.addEventListener('click', function onOpenRules() {
        currentRulesPageIndex = 0;
        openModal('rules-modal');
      });
    }

    const rulesPrevBtn = document.getElementById('btn-rules-prev');
    if (rulesPrevBtn) {
      rulesPrevBtn.addEventListener('click', function onRulesPrev() {
        if (currentRulesPageIndex > 0) {
          currentRulesPageIndex -= 1;
          renderRulesModalPage();
        }
      });
    }

    const rulesNextBtn = document.getElementById('btn-rules-next');
    if (rulesNextBtn) {
      rulesNextBtn.addEventListener('click', function onRulesNext() {
        if (currentRulesPageIndex < RULES_TOTAL_PAGES - 1) {
          currentRulesPageIndex += 1;
          renderRulesModalPage();
        }
      });
    }

    const reopenNameFromSettings = document.getElementById('btn-settings-rename');
    if (reopenNameFromSettings) {
      reopenNameFromSettings.addEventListener('click', function onSettingsRename() {
        closeActiveModal();
        openNamingModal(false);
      });
    }

    const dbgAddMedals = document.getElementById('btn-debug-add-medals');
    if (dbgAddMedals) {
      dbgAddMedals.addEventListener('click', function onDbgAddMedals() {
        StateMod.addMedals(200);
        refreshHud();
      });
    }

    const dbgAddStock = document.getElementById('btn-debug-add-stock');
    if (dbgAddStock) {
      dbgAddStock.addEventListener('click', function onDbgAddStock() {
        if (uiCallbacks.onDebugAddStock) {
          uiCallbacks.onDebugAddStock(2);
        }
        refreshHud();
      });
    }

    const dbgResetName = document.getElementById('btn-debug-reset-name');
    if (dbgResetName) {
      dbgResetName.addEventListener('click', function onDbgResetName() {
        closeActiveModal();
        openNamingModal(true);
      });
    }

    // Step 2 デバッグ検証ボタン（進化・白リセット・強制揃い）
    const step2Bindings = [
      { id: 'btn-debug-evolve-1', cb: 'onDebugEvolve', arg: 1 },
      { id: 'btn-debug-evolve-2', cb: 'onDebugEvolve', arg: 2 },
      { id: 'btn-debug-reset-white', cb: 'onDebugResetWhite', arg: null },
      { id: 'btn-debug-force-odd', cb: 'onDebugForceSpin', arg: 'odd' },
      { id: 'btn-debug-force-seven', cb: 'onDebugForceSpin', arg: 'seven' },
      { id: 'btn-debug-force-even', cb: 'onDebugForceSpin', arg: 'even' },
      { id: 'btn-debug-force-comeback', cb: 'onDebugForceSpin', arg: 'comeback' },
      { id: 'btn-debug-force-gekiatsu', cb: 'onDebugForceSpin', arg: 'gekiatsu' }
    ];
    step2Bindings.forEach(function bindStep2(spec) {
      const btn = document.getElementById(spec.id);
      if (!btn) {
        return;
      }
      btn.addEventListener('click', function onStep2Click() {
        if (spec.cb === 'onDebugForceSpin') {
          closeActiveModal();
        }
        if (typeof uiCallbacks[spec.cb] === 'function') {
          uiCallbacks[spec.cb](spec.arg);
        }
        refreshHud();
      });
    });

    // 物理・摩擦リアルタイム調整スライダー (coin/pusher: 0〜0.5, stage: 0〜0.2, tilt: 0〜6°)
    const physicsSliders = [
      { id: 'slider-dbg-coin-friction', key: 'coinFriction', min: 0, max: 0.5 },
      { id: 'slider-dbg-pusher-friction', key: 'pusherFriction', min: 0, max: 0.5 },
      { id: 'slider-dbg-stage-friction', key: 'stageFriction', min: 0, max: 0.2 },
      { id: 'slider-dbg-pusher-tilt', key: 'pusherTiltDegrees', min: 0, max: 6 },
      { id: 'slider-dbg-front-slope-height', key: 'frontSlopeHeight', min: 0, max: 0.5 },
      { id: 'slider-dbg-chacker-size', key: 'chackerSizePercent', min: 40, max: 140 },
      { id: 'slider-dbg-side-hole-size', key: 'sideHoleSizePercent', min: 0, max: 100 },
      { id: 'slider-dbg-side-hole-height', key: 'sideHoleHeight', min: 0, max: 1.0 }
    ];
    physicsSliders.forEach(function bindPhysSlider(spec) {
      const el = /** @type {HTMLInputElement | null} */ (document.getElementById(spec.id));
      if (!el) {
        return;
      }
      const onChange = function handlePhysicsSliderChange() {
        const num = Number(el.value);
        if (!Number.isFinite(num)) {
          return;
        }
        ConfigMod.CONFIG.physics[spec.key] = Math.max(spec.min, Math.min(spec.max, num));
        StateMod.saveConfigToStorage();
        refreshDebugPhysicsControls();
        if (uiCallbacks.onPhysicsConfigChanged) {
          uiCallbacks.onPhysicsConfigChanged();
        }
      };
      el.addEventListener('input', onChange);
      el.addEventListener('change', onChange);
    });

    const dbgResetPhysics = document.getElementById('btn-debug-reset-physics');
    if (dbgResetPhysics) {
      dbgResetPhysics.addEventListener('click', function onResetPhys() {
        const freshPhys = ConfigMod.cloneDeep(ConfigMod.DEFAULT_CONFIG.physics);
        Object.assign(ConfigMod.CONFIG.physics, freshPhys);
        StateMod.saveConfigToStorage();
        refreshDebugPhysicsControls();
        if (uiCallbacks.onPhysicsConfigChanged) {
          uiCallbacks.onPhysicsConfigChanged();
        }
      });
    }

    // スロット確率リアルタイム調整スライダー
    const slotSliders = [
      { id: 'slider-dbg-slot-base-win', key: 'baseWinProb', min: 0, max: 1.0 },
      { id: 'slider-dbg-slot-kakuhen-neo', key: 'kakuhenNeoProb', min: 0, max: 0.2 },
      { id: 'slider-dbg-slot-kakuhen-mult', key: 'kakuhenProbMult', min: 1.0, max: 5.0 },
      { id: 'slider-dbg-slot-neo-mult', key: 'neoKakuhenProbMult', min: 1.0, max: 8.0 }
    ];
    slotSliders.forEach(function bindSlotSlider(spec) {
      const el = /** @type {HTMLInputElement | null} */ (document.getElementById(spec.id));
      if (!el) {
        return;
      }
      const onChange = function handleSlotSliderChange() {
        const num = Number(el.value);
        if (!Number.isFinite(num)) {
          return;
        }
        ConfigMod.CONFIG.slot[spec.key] = Math.max(spec.min, Math.min(spec.max, num));
        StateMod.saveConfigToStorage();
        refreshDebugSlotControls();
      };
      el.addEventListener('input', onChange);
      el.addEventListener('change', onChange);
    });

    const dbgResetSlot = document.getElementById('btn-debug-reset-slot');
    if (dbgResetSlot) {
      dbgResetSlot.addEventListener('click', function onResetSlot() {
        const freshSlot = ConfigMod.cloneDeep(ConfigMod.DEFAULT_CONFIG.slot);
        Object.assign(ConfigMod.CONFIG.slot, freshSlot);
        StateMod.saveConfigToStorage();
        refreshDebugSlotControls();
      });
    }

    const dbgKruunSelect = /** @type {HTMLSelectElement | null} */ (document.getElementById('select-dbg-kruun-pocket'));
    if (dbgKruunSelect) {
      dbgKruunSelect.addEventListener('change', function onChangeKruunLock() {
        const val = dbgKruunSelect.value;
        if (val === 'random') {
          StateMod.runtime.forcedKruunPocketIndex = null;
        } else {
          const idx = parseInt(val, 10);
          StateMod.runtime.forcedKruunPocketIndex = Number.isFinite(idx) ? idx : null;
        }
      });
    }

    const dbgStartKruun = document.getElementById('btn-debug-start-kruun');
    if (dbgStartKruun) {
      dbgStartKruun.addEventListener('click', function onStartKruunClick() {
        closeActiveModal();
        if (typeof uiCallbacks.onDebugStartKruun === 'function') {
          uiCallbacks.onDebugStartKruun();
        }
      });
    }

    const triggerResetAll = function onResetAllClick() {
      const ok = typeof global.confirm === 'function'
        ? global.confirm('セーブデータと設定（メダル・ランク・アイテム・実績・調整値）をすべて初期化します。よろしいですか？')
        : true;
      if (!ok) {
        return;
      }
      closeActiveModal();
      if (typeof uiCallbacks.onDebugResetAll === 'function') {
        uiCallbacks.onDebugResetAll();
      }
    };

    const dbgResetAll = document.getElementById('btn-debug-reset-all');
    if (dbgResetAll) {
      dbgResetAll.addEventListener('click', triggerResetAll);
    }

    const settingsResetAll = document.getElementById('btn-settings-reset-all');
    if (settingsResetAll) {
      settingsResetAll.addEventListener('click', triggerResetAll);
    }

    // Step 4: アイテム枠拡張・満杯換算・ダブルアップ選択・デバッグJPC/アイテム付与
    const btnItemExpand = document.getElementById('btn-item-expand');
    if (btnItemExpand) {
      btnItemExpand.addEventListener('click', function onExpandClick() {
        const res = GrowPusher.Items.expandInventory();
        showWinToast(res.message);
        refreshInventoryModalPreview();
        refreshHud();
      });
    }

    const btnOverflowCash = document.getElementById('btn-overflow-cash-in');
    if (btnOverflowCash) {
      btnOverflowCash.addEventListener('click', function onOverflowCashClick() {
        const res = GrowPusher.Items.resolveOverflowCashIn();
        if (res.ok) {
          showWinToast(res.name + ' を +' + res.medals + 'WIN に換算！');
        }
        closeActiveModal();
        refreshHud();
        if (res.hasMore) {
          openItemOverflowModal();
        }
      });
    }

    const btnDoubleChallenge = document.getElementById('btn-double-up-challenge');
    if (btnDoubleChallenge) {
      btnDoubleChallenge.addEventListener('click', function onChallengeClick() {
        closeActiveModal();
        if (typeof uiCallbacks.onDoubleUpChallenge === 'function') {
          uiCallbacks.onDoubleUpChallenge();
        }
      });
    }

    const btnDoubleCollect = document.getElementById('btn-double-up-collect');
    if (btnDoubleCollect) {
      btnDoubleCollect.addEventListener('click', function onCollectClick() {
        closeActiveModal();
        if (typeof uiCallbacks.onDoubleUpCollect === 'function') {
          uiCallbacks.onDoubleUpCollect();
        }
      });
    }

    const btnDbgGrowJpc = document.getElementById('btn-debug-start-grow-jpc');
    if (btnDbgGrowJpc) {
      btnDbgGrowJpc.addEventListener('click', function onDbgGrowJpc() {
        closeActiveModal();
        if (typeof uiCallbacks.onDebugStartGrowJpc === 'function') {
          uiCallbacks.onDebugStartGrowJpc();
        }
      });
    }

    const btnDbgRainbowJpc = document.getElementById('btn-debug-start-rainbow-jpc');
    if (btnDbgRainbowJpc) {
      btnDbgRainbowJpc.addEventListener('click', function onDbgRainbowJpc() {
        closeActiveModal();
        if (typeof uiCallbacks.onDebugStartRainbowJpc === 'function') {
          uiCallbacks.onDebugStartRainbowJpc();
        }
      });
    }

    const btnDbgDoubleUp = document.getElementById('btn-debug-start-double-up');
    if (btnDbgDoubleUp) {
      btnDbgDoubleUp.addEventListener('click', function onDbgDoubleUp() {
        closeActiveModal();
        if (typeof uiCallbacks.onDebugStartDoubleUp === 'function') {
          uiCallbacks.onDebugStartDoubleUp();
        }
      });
    }

    const dbgGrantItemSel = /** @type {HTMLSelectElement | null} */ (document.getElementById('select-dbg-grant-item'));
    if (dbgGrantItemSel && GrowPusher.Items) {
      dbgGrantItemSel.innerHTML = '';
      const allIds = Object.keys(GrowPusher.Items.NORMAL_ITEMS).concat(GrowPusher.Items.SP_ITEM_ORDER.slice());
      allIds.forEach(function addItemOpt(id) {
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = GrowPusher.Items.getItemLabel(id);
        dbgGrantItemSel.appendChild(opt);
      });
    }

    const btnDbgGrantItem = document.getElementById('btn-debug-grant-item');
    if (btnDbgGrantItem && dbgGrantItemSel) {
      btnDbgGrantItem.addEventListener('click', function onDbgGrantClick() {
        const res = GrowPusher.Items.grantSpecificItem(dbgGrantItemSel.value);
        if (res.addedToInventory) {
          showWinToast('付与: ' + res.name);
        } else if (res.queuedOverflow) {
          closeActiveModal();
          openItemOverflowModal();
        }
        refreshHud();
      });
    }
  }

  /**
   * デバッグモーダル内のクルーン出目固定プルダウンを現在ランクの8種に同期する
   */
  function refreshDebugKruunControls() {
    const sel = /** @type {HTMLSelectElement | null} */ (document.getElementById('select-dbg-kruun-pocket'));
    if (!sel || !GrowPusher.KruunJpc || typeof GrowPusher.KruunJpc.buildKruun16Pockets !== 'function') {
      return;
    }
    const rankId = StateMod.getData().ballRank;
    const pockets16 = GrowPusher.KruunJpc.buildKruun16Pockets(rankId);
    const prevVal = sel.value;
    sel.innerHTML = '';

    const randOpt = document.createElement('option');
    randOpt.value = 'random';
    randOpt.textContent = '出目：ランダム';
    sel.appendChild(randOpt);

    pockets16.forEach(function addOpt(code, idx) {
      const opt = document.createElement('option');
      opt.value = String(idx);
      const label = (typeof GrowPusher.KruunJpc.formatPocketLabel === 'function'
        ? GrowPusher.KruunJpc.formatPocketLabel(code)
        : code).replace(/\n/g, ' ');
      opt.textContent = '固定[' + idx + ']: ' + label;
      sel.appendChild(opt);
    });

    if (StateMod.runtime.forcedKruunPocketIndex !== null && StateMod.runtime.forcedKruunPocketIndex >= 0 && StateMod.runtime.forcedKruunPocketIndex < 16) {
      sel.value = String(StateMod.runtime.forcedKruunPocketIndex);
    } else if (prevVal && prevVal !== 'random' && parseInt(prevVal, 10) < 16) {
      sel.value = 'random';
      StateMod.runtime.forcedKruunPocketIndex = null;
    }
  }

  /**
   * デバッグモーダル内のスロット確率スライダー表示を現在の CONFIG.slot と同期する
   */
  function refreshDebugSlotControls() {
    const sCfg = ConfigMod.CONFIG.slot;
    const pairs = [
      { sliderId: 'slider-dbg-slot-base-win', labelId: 'label-dbg-slot-base-win', val: sCfg.baseWinProb, text: (sCfg.baseWinProb * 100).toFixed(1) + '%' },
      { sliderId: 'slider-dbg-slot-kakuhen-neo', labelId: 'label-dbg-slot-kakuhen-neo', val: sCfg.kakuhenNeoProb, text: (sCfg.kakuhenNeoProb * 100).toFixed(1) + '%' },
      { sliderId: 'slider-dbg-slot-kakuhen-mult', labelId: 'label-dbg-slot-kakuhen-mult', val: sCfg.kakuhenProbMult, text: sCfg.kakuhenProbMult.toFixed(1) + 'x' },
      { sliderId: 'slider-dbg-slot-neo-mult', labelId: 'label-dbg-slot-neo-mult', val: sCfg.neoKakuhenProbMult, text: sCfg.neoKakuhenProbMult.toFixed(1) + 'x' }
    ];
    pairs.forEach(function syncSlotPair(item) {
      const sEl = /** @type {HTMLInputElement | null} */ (document.getElementById(item.sliderId));
      const lEl = document.getElementById(item.labelId);
      if (sEl) {
        sEl.value = String(item.val);
      }
      if (lEl) {
        lEl.textContent = item.text;
      }
    });
  }

  /**
   * デバッグモーダル内の物理・摩擦スライダー表示を現在の CONFIG.physics と同期する
   */
  function refreshDebugPhysicsControls() {
    const pCfg = ConfigMod.CONFIG.physics;
    const pairs = [
      { sliderId: 'slider-dbg-coin-friction', labelId: 'label-dbg-coin-friction', val: pCfg.coinFriction, text: pCfg.coinFriction.toFixed(5) },
      { sliderId: 'slider-dbg-pusher-friction', labelId: 'label-dbg-pusher-friction', val: pCfg.pusherFriction, text: pCfg.pusherFriction.toFixed(4) },
      { sliderId: 'slider-dbg-stage-friction', labelId: 'label-dbg-stage-friction', val: pCfg.stageFriction, text: pCfg.stageFriction.toFixed(4) },
      { sliderId: 'slider-dbg-pusher-tilt', labelId: 'label-dbg-pusher-tilt', val: pCfg.pusherTiltDegrees, text: pCfg.pusherTiltDegrees.toFixed(1) + '°' },
      { sliderId: 'slider-dbg-front-slope-height', labelId: 'label-dbg-front-slope-height', val: pCfg.frontSlopeHeight, text: Number(pCfg.frontSlopeHeight).toFixed(2) },
      { sliderId: 'slider-dbg-chacker-size', labelId: 'label-dbg-chacker-size', val: pCfg.chackerSizePercent, text: Math.round(Number(pCfg.chackerSizePercent)) + '%' },
      { sliderId: 'slider-dbg-side-hole-size', labelId: 'label-dbg-side-hole-size', val: pCfg.sideHoleSizePercent, text: Math.round(Number(pCfg.sideHoleSizePercent)) + '%' },
      { sliderId: 'slider-dbg-side-hole-height', labelId: 'label-dbg-side-hole-height', val: pCfg.sideHoleHeight, text: Number(pCfg.sideHoleHeight).toFixed(2) }
    ];
    pairs.forEach(function syncPair(item) {
      const sEl = /** @type {HTMLInputElement | null} */ (document.getElementById(item.sliderId));
      const lEl = document.getElementById(item.labelId);
      if (sEl) {
        sEl.value = String(item.val);
      }
      if (lEl) {
        lEl.textContent = item.text;
      }
    });
  }

  /**
   * 隠しデバッグコマンド入力ステップを記録・検証する (medal -> trophy -> r3 -> r2 -> r1)
   * @param {string} stepCode
   */
  function registerDebugSequenceStep(stepCode) {
    const seq = ConfigMod.CONFIG.debug.unlockSequence;
    const timeoutMs = ConfigMod.CONFIG.debug.sequenceTimeoutMs;
    const now = performance.now();

    if (now - lastDebugClickAtMs > timeoutMs) {
      debugClickHistory = [];
    }
    lastDebugClickAtMs = now;

    const expectedNext = seq[debugClickHistory.length];
    if (stepCode === expectedNext) {
      debugClickHistory.push(stepCode);
      if (debugClickHistory.length === seq.length) {
        debugClickHistory = [];
        openModal('debug-modal');
      }
    } else {
      debugClickHistory = stepCode === seq[0] ? [seq[0]] : [];
    }
  }

  /**
   * 指定IDのモーダルを開く
   * @param {string} modalId
   */
  function openModal(modalId) {
    closeActiveModal();
    const el = document.getElementById(modalId);
    if (!el) {
      return;
    }
    el.classList.remove('is-hidden');
    StateMod.runtime.activeModalId = modalId;
    if (modalId === 'settings-modal') {
      const card = el.querySelector('.modal-card');
      if (card) {
        card.scrollTop = 0;
      }
    } else if (modalId === 'debug-modal') {
      refreshDebugPhysicsControls();
      refreshDebugSlotControls();
      refreshDebugKruunControls();
    } else if (modalId === 'item-modal') {
      refreshInventoryModalPreview();
    } else if (modalId === 'achievements-modal') {
      refreshAchievementsModal();
    } else if (modalId === 'rules-modal') {
      renderRulesModalPage();
    }
  }

  /**
   * ルール説明モーダルのページ表示・ボタン状態・読了プレゼントを更新する
   */
  function renderRulesModalPage() {
    const pages = document.querySelectorAll('#rules-modal .rules-page');
    pages.forEach(function togglePage(section) {
      const idx = Number(section.getAttribute('data-rules-page'));
      section.classList.toggle('is-hidden', idx !== currentRulesPageIndex);
    });

    const indicator = document.getElementById('rules-page-indicator');
    if (indicator) {
      indicator.textContent = (currentRulesPageIndex + 1) + ' / ' + RULES_TOTAL_PAGES;
    }

    const prevBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-rules-prev'));
    const nextBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-rules-next'));
    if (prevBtn) {
      prevBtn.disabled = currentRulesPageIndex <= 0;
    }
    if (nextBtn) {
      nextBtn.disabled = currentRulesPageIndex >= RULES_TOTAL_PAGES - 1;
    }

    const rewardBanner = document.getElementById('rules-reward-banner');
    if (currentRulesPageIndex === RULES_TOTAL_PAGES - 1) {
      const data = StateMod.getData();
      if (!data.rulesRewardClaimed) {
        data.rulesRewardClaimed = true;
        StateMod.saveToStorage();
        if (GrowPusher.Items && typeof GrowPusher.Items.grantSpecificItem === 'function') {
          GrowPusher.Items.grantSpecificItem('GROW_1');
        }
        if (AudioMod && typeof AudioMod.playSe === 'function') {
          AudioMod.playSe('item');
        }
        showWinToast('🎁 最後まで読んだプレゼント：アイテム「成長」を獲得！');
        refreshHud();
        if (rewardBanner) {
          rewardBanner.textContent = '🎁 最後まで読んでくれてありがとう！アイテム「成長」をプレゼントしました！';
          rewardBanner.classList.remove('is-hidden');
        }
      } else if (rewardBanner) {
        rewardBanner.textContent = '🎁 初回読了プレゼントのアイテム「成長」は受取済みです！';
        rewardBanner.classList.remove('is-hidden');
      }
    } else if (rewardBanner) {
      rewardBanner.classList.add('is-hidden');
    }
  }

  /**
   * 現在開いているモーダルを閉じる
   */
  function closeActiveModal() {
    clearNamingTimers();
    if (!StateMod.runtime.activeModalId) {
      return;
    }
    const el = document.getElementById(StateMod.runtime.activeModalId);
    if (el) {
      el.classList.add('is-hidden');
    }
    StateMod.runtime.activeModalId = null;
  }

  /**
   * 白玉排出時の命名モーダルを表示する
   * @param {boolean} isFreshWhiteSpawn
   */
  function openNamingModal(isFreshWhiteSpawn) {
    const data = StateMod.getData();
    const previewImg = /** @type {HTMLImageElement | null} */ (document.getElementById('naming-ball-preview'));
    const input = /** @type {HTMLInputElement | null} */ (document.getElementById('naming-input'));
    const titleEl = document.getElementById('naming-modal-title');

    if (previewImg) {
      previewImg.src = BallFaceMod.renderFacePreviewDataUrl(data.ballRank, 'normal');
    }
    if (titleEl) {
      titleEl.textContent = isFreshWhiteSpawn
        ? '白いボールが排出されました！名前をつけよう'
        : 'ボールの名前を変更';
    }
    if (input) {
      input.value = isFreshWhiteSpawn ? '' : data.ballName;
    }

    openModal('naming-modal');
    if (input) {
      global.setTimeout(function focusInput() {
        input.focus();
      }, 60);
    }

    let remainSec = ConfigMod.CONFIG.game.modalAutoDismissSec;
    const timerNote = document.getElementById('naming-auto-note');
    if (timerNote) {
      timerNote.textContent = '未入力時は「たまお / たまこ」からランダム設定（自動開始まで ' + remainSec + '秒）';
    }

    namingCountdownIntervalId = global.setInterval(function tickCountdown() {
      remainSec = Math.max(0, remainSec - 1);
      if (timerNote) {
        timerNote.textContent = '未入力時は「たまお / たまこ」からランダム設定（自動開始まで ' + remainSec + '秒）';
      }
    }, 1000);

    namingAutoTimerId = global.setTimeout(function autoConfirmNaming() {
      finalizeNaming(input ? input.value : '');
    }, remainSec * 1000);
  }

  /**
   * 命名モーダルのタイマーを解除する
   */
  function clearNamingTimers() {
    if (namingAutoTimerId !== null) {
      global.clearTimeout(namingAutoTimerId);
      namingAutoTimerId = null;
    }
    if (namingCountdownIntervalId !== null) {
      global.clearInterval(namingCountdownIntervalId);
      namingCountdownIntervalId = null;
    }
  }

  /**
   * ボール名を確定し、3D背面モニターと実況テロップへ反映する
   * @param {string} rawName
   */
  function finalizeNaming(rawName) {
    clearNamingTimers();
    const decidedName = StateMod.setBallName(rawName);
    closeActiveModal();
    refreshHud();
    AudioMod.playSe('spawn');
    CommentaryMod.say('さあ、今「{name}」が投入されました！どこまで進化できるか！？', 'exciting', 3.0);
    if (uiCallbacks.onBallRenamed) {
      uiCallbacks.onBallRenamed(decidedName);
    }
  }

  /**
   * 3D背面モニターおよび下部操作ボタンの表示更新を通知する
   */
  function refreshHud() {
    refreshAutoButton();
    if (uiCallbacks.onHudDirty) {
      uiCallbacks.onHudDirty();
    }
  }

  /**
   * JP表示を手動交互切替する
   */
  function toggleJpDisplay() {
    StateMod.runtime.showingRainbowJpInHud = !StateMod.runtime.showingRainbowJpInHud;
    jpAlternateTimerSec = 0;
    if (uiCallbacks.onHudDirty) {
      uiCallbacks.onHudDirty();
    }
  }

  /**
   * AUTOボタンの見た目と設定枚数ラベルを更新する
   */
  function refreshAutoButton() {
    const autoBtn = document.getElementById('btn-auto');
    if (!autoBtn) {
      return;
    }
    const isOn = StateMod.runtime.autoInsertEnabled;
    const count = StateMod.getData().settings.autoBurstCount;
    autoBtn.classList.toggle('is-active', isOn);
    autoBtn.textContent = isOn ? 'AUTO ON (' + count + '枚)' : 'AUTO (' + count + '枚)';
  }

  /**
   * 設定モーダル内のスライダー・トグルラベルを更新する
   */
  function refreshSettingsControls() {
    const settings = StateMod.getData().settings;
    const burstSlider = /** @type {HTMLInputElement | null} */ (document.getElementById('slider-auto-burst'));
    const burstLabel = document.getElementById('label-auto-burst-value');
    if (burstSlider) {
      burstSlider.value = String(settings.autoBurstCount);
    }
    if (burstLabel) {
      burstLabel.textContent = settings.autoBurstCount + '枚';
    }

    const camBtn = document.getElementById('btn-toggle-camera');
    if (camBtn) {
      camBtn.textContent =
        settings.cameraPreset === 'standard' ? '視点：標準アングル' : '視点：見下ろしアングル';
    }
    const muteBtn = document.getElementById('btn-toggle-mute');
    if (muteBtn) {
      muteBtn.textContent = settings.muted ? '音声：ミュート中 🔇' : '音声：ON 🔊';
    }
    const bgmSlider = /** @type {HTMLInputElement | null} */ (document.getElementById('slider-bgm-volume'));
    const bgmLabel = document.getElementById('label-bgm-volume');
    const bgmPct = Math.round(Math.max(0, Math.min(1, Number(settings.bgmVolume) || 0)) * 100);
    if (bgmSlider) {
      bgmSlider.value = String(bgmPct);
    }
    if (bgmLabel) {
      bgmLabel.textContent = bgmPct + '%';
    }
    const seSlider = /** @type {HTMLInputElement | null} */ (document.getElementById('slider-se-volume'));
    const seLabel = document.getElementById('label-se-volume');
    const sePct = Math.round(Math.max(0, Math.min(1, Number(settings.seVolume) || 0)) * 100);
    if (seSlider) {
      seSlider.value = String(sePct);
    }
    if (seLabel) {
      seLabel.textContent = sePct + '%';
    }
  }

  /**
   * クリップボードAPI非対応時のテキストコピーフォールバック
   * @param {HTMLTextAreaElement | null} textarea
   * @param {(msg: string) => void} setStatus
   */
  function fallbackCopyTextarea(textarea, setStatus) {
    if (!textarea) {
      setStatus('コピー対象のテキスト欄が見つかりません。');
      return;
    }
    try {
      textarea.select();
      const ok = document.execCommand && document.execCommand('copy');
      setStatus(ok ? 'コピーしました！' : 'テキスト欄を選択しました（Ctrl+Cでコピー）');
    } catch (_e) {
      setStatus('テキスト欄から手動コピーしてください。');
    }
  }

  /**
   * JSON文字列からセーブデータを復元し、HUD・音声・3D盤面へ反映する
   * @param {string} jsonText
   * @param {(msg: string) => void} setStatus
   */
  function handleJsonImportText(jsonText, setStatus) {
    const res = StateMod.importBackupJson(jsonText);
    setStatus(res.message);
    if (!res.ok) {
      showWinToast('JSON復元に失敗しました');
      return;
    }
    if (typeof uiCallbacks.onBackupImported === 'function') {
      uiCallbacks.onBackupImported();
    }
    refreshSettingsControls();
    refreshHud();
    showWinToast('バックアップを復元しました！');
  }

  /**
   * audio/ 全16枠（色別BGM 8種＋抽選BGM 2種＋SE 6種）の音源ステータスを表示する
   */
  function populateAudioCheckList() {
    const listEl = document.getElementById('audio-status-list');
    if (!listEl || !AudioMod || typeof AudioMod.getAudioAssetStatusMap !== 'function') {
      return;
    }
    const map = AudioMod.getAudioAssetStatusMap();
    listEl.innerHTML = '';
    Object.keys(map).forEach(function renderAudioRow(key) {
      const item = map[key];
      const li = document.createElement('li');
      const count = Array.isArray(item.files) ? item.files.length : 0;
      let badge = '⏳ 確認中';
      if (item.status === 'local' && count > 0) {
        badge = count > 1 ? '✅ ' + count + '曲(ランダム)' : '✅ 1曲';
      } else if (item.status === 'fallback') {
        badge = '🎹 シンセ自動再生';
      }
      const label = item.label || item.key;
      li.textContent = badge + ' ' + label + ' (' + item.path + ')';
      listEl.appendChild(li);
    });
  }

  /**
   * 実績モーダル内のプレイ統計を更新する
   */
  /** @type {'all' | 'normal' | 'growth'} */
  let currentAchievementFilter = 'all';

  function refreshAchievementsModal() {
    const data = StateMod.getData();
    const insEl = document.getElementById('stat-total-inserted');
    const wonEl = document.getElementById('stat-total-won');
    const highEl = document.getElementById('stat-highest-rank');

    if (insEl) {
      insEl.textContent = String(data.stats.totalInserted);
    }
    if (wonEl) {
      wonEl.textContent = String(data.stats.totalWon);
    }
    if (highEl) {
      let bestRank = 'white';
      ConfigMod.RANK_ORDER.forEach(function findBest(rankId) {
        if ((data.stats.reachedRanks[rankId] || 0) > 0) {
          bestRank = rankId;
        }
      });
      highEl.textContent = ConfigMod.getRankDef(bestRank).label;
    }

    const AchMod = GrowPusher.Achievements;
    const progressEl = document.getElementById('achievements-progress-label');
    const listEl = document.getElementById('achievements-list');
    if (!AchMod || typeof AchMod.getAchievementViews !== 'function') {
      return;
    }
    const view = AchMod.getAchievementViews(currentAchievementFilter);
    if (progressEl) {
      progressEl.textContent = '解除済み: ' + view.unlockedCount + ' / ' + view.total;
    }
    if (listEl) {
      listEl.innerHTML = '';
      view.items.forEach(function renderAchCard(item) {
        const li = document.createElement('li');
        li.className = 'achievement-card ' + (item.unlocked ? 'is-unlocked' : 'is-locked');

        const icon = document.createElement('span');
        icon.className = 'ach-icon';
        icon.textContent = item.unlocked ? '🏆' : '🔒';

        const body = document.createElement('div');
        body.className = 'ach-body';

        const titleEl = document.createElement('div');
        titleEl.className = 'ach-title';
        titleEl.textContent = item.title;

        const descEl = document.createElement('div');
        descEl.className = 'ach-desc';
        descEl.textContent = item.desc;

        body.appendChild(titleEl);
        body.appendChild(descEl);
        li.appendChild(icon);
        li.appendChild(body);
        listEl.appendChild(li);
      });
    }
  }

  /**
   * image/ 配下の全11アセット読込ステータスを表示する
   */
  function populateAssetCheckList() {
    const listEl = document.getElementById('asset-status-list');
    if (!listEl) {
      return;
    }
    const map = BallFaceMod.getAssetStatusMap();
    listEl.innerHTML = '';
    Object.keys(map).forEach(function renderRow(key) {
      const item = map[key];
      const li = document.createElement('li');
      const mark = item.loaded ? '✅' : item.error ? '⚠️' : '⏳';
      li.textContent = mark + ' ' + item.path;
      listEl.appendChild(li);
    });
  }

  /**
   * インベントリモーダル表示を更新する（枠拡張・発動効果バッジ・ロック警告・使用ボタン）
   */
  function refreshInventoryModalPreview() {
    const data = StateMod.getData();
    const ItemsMod = GrowPusher.Items;
    const capEl = document.getElementById('item-capacity-label');
    if (capEl) {
      capEl.textContent = '所持枠: ' + data.inventory.length + ' / ' + data.inventoryCapacity;
    }

    const expandBtn = /** @type {HTMLButtonElement | null} */ (document.getElementById('btn-item-expand'));
    if (expandBtn && ItemsMod) {
      const cost = ItemsMod.getNextExpandCost();
      expandBtn.textContent = '枠+1（' + cost + '枚）';
      expandBtn.disabled = data.medals < cost;
    }

    const badgeWrap = document.getElementById('item-active-effects');
    if (badgeWrap && ItemsMod) {
      badgeWrap.innerHTML = '';
      const badges = ItemsMod.getActiveEffectBadges();
      badges.forEach(function renderBadge(txt) {
        const span = document.createElement('span');
        span.className = 'effect-badge';
        span.textContent = txt;
        badgeWrap.appendChild(span);
      });
    }

    const lockBanner = document.getElementById('item-lock-banner');
    if (lockBanner) {
      lockBanner.classList.toggle('is-hidden', !data.itemEffects.itemLocked);
    }

    const listEl = document.getElementById('item-inventory-list');
    if (!listEl || !ItemsMod) {
      return;
    }
    listEl.innerHTML = '';
    if (data.inventory.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'modal-note';
      empty.textContent = 'アイテムを所持していません';
      listEl.appendChild(empty);
      return;
    }

    data.inventory.forEach(function renderRow(entry) {
      const row = document.createElement('div');
      row.className = 'item-row' + (entry.isSp ? ' is-sp' : '');

      const info = document.createElement('div');
      info.className = 'item-row-info';
      const nameEl = document.createElement('span');
      nameEl.className = 'item-row-name';
      nameEl.textContent = ItemsMod.getItemLabel(entry.itemId);
      const descEl = document.createElement('span');
      descEl.className = 'item-row-desc';
      descEl.textContent = ItemsMod.getItemDesc(entry.itemId);
      info.appendChild(nameEl);
      info.appendChild(descEl);

      const useBtn = document.createElement('button');
      useBtn.type = 'button';
      useBtn.className = 'item-use-btn';
      const disableReason = typeof ItemsMod.getItemDisableReason === 'function'
        ? ItemsMod.getItemDisableReason(entry.itemId)
        : (data.itemEffects.itemLocked ? 'ロック中' : null);
      useBtn.textContent = disableReason || '使用';
      useBtn.disabled = Boolean(disableReason);
      useBtn.addEventListener('click', function onUseClick() {
        if (typeof uiCallbacks.onUseInventoryItem === 'function') {
          uiCallbacks.onUseInventoryItem(entry.uid);
        }
        refreshInventoryModalPreview();
        refreshHud();
      });

      row.appendChild(info);
      row.appendChild(useBtn);
      listEl.appendChild(row);
    });
  }

  /**
   * インベントリ満杯時の「入れ替え / メダル換算」選択モーダルを開く
   */
  function openItemOverflowModal() {
    const ItemsMod = GrowPusher.Items;
    const pending = ItemsMod ? ItemsMod.getPendingOverflow() : null;
    if (!pending) {
      return;
    }
    const descEl = document.getElementById('item-overflow-desc');
    if (descEl) {
      descEl.textContent = '獲得：「' + pending.name + '」 — 既存アイテムと入れ替えるかメダル換算を選んでください';
    }
    const cashBtn = document.getElementById('btn-overflow-cash-in');
    if (cashBtn) {
      cashBtn.textContent = 'メダルに換算する（+' + pending.cashValue + 'WIN）';
    }
    const listEl = document.getElementById('item-overflow-replace-list');
    if (listEl) {
      listEl.innerHTML = '';
      const data = StateMod.getData();
      data.inventory.forEach(function renderReplace(entry, idx) {
        const row = document.createElement('div');
        row.className = 'item-row' + (entry.isSp ? ' is-sp' : '');
        const info = document.createElement('div');
        info.className = 'item-row-info';
        const nEl = document.createElement('span');
        nEl.className = 'item-row-name';
        nEl.textContent = ItemsMod.getItemLabel(entry.itemId);
        info.appendChild(nEl);
        const repBtn = document.createElement('button');
        repBtn.type = 'button';
        repBtn.className = 'item-use-btn';
        repBtn.textContent = '入れ替え';
        repBtn.addEventListener('click', function onReplace() {
          const res = ItemsMod.resolveOverflowReplace(idx);
          if (res.ok) {
            showWinToast(res.replacedName + ' → ' + res.addedName);
          }
          closeActiveModal();
          refreshHud();
          if (res.hasMore) {
            openItemOverflowModal();
          }
        });
        row.appendChild(info);
        row.appendChild(repBtn);
        listEl.appendChild(row);
      });
    }
    openModal('item-overflow-modal');
  }

  /**
   * グロウJP獲得後のダブルアップ挑戦選択モーダルを開く
   * @param {number} amount
   */
  function openDoubleUpModal(amount) {
    const el = document.getElementById('double-up-current-amount');
    if (el) {
      el.textContent = Math.round(amount) + ' WIN';
    }
    openModal('double-up-modal');
  }

  /**
   * メダル獲得時のポップ表示を画面上に浮かび上がらせる
   * @param {string} labelText
   */
  function showWinToast(labelText) {
    const layer = document.getElementById('toast-layer');
    if (!layer) {
      return;
    }
    const badge = document.createElement('div');
    badge.className = 'win-float-toast';
    badge.textContent = labelText;
    layer.appendChild(badge);
    global.setTimeout(function removeBadge() {
      if (badge.parentNode) {
        badge.parentNode.removeChild(badge);
      }
    }, 3000);
  }

  /**
   * 毎フレーム更新（3D背面モニターのグロウJP / レインボーJP 交互表示タイマー）
   * @param {number} dt
   */
  function update(dt) {
    jpAlternateTimerSec += dt;
    if (jpAlternateTimerSec >= ConfigMod.CONFIG.game.jpAlternateDisplaySec) {
      jpAlternateTimerSec = 0;
      StateMod.runtime.showingRainbowJpInHud = !StateMod.runtime.showingRainbowJpInHud;
      if (uiCallbacks.onHudDirty) {
        uiCallbacks.onHudDirty();
      }
    }
  }

  GrowPusher.UI = {
    init: init,
    update: update,
    refreshHud: refreshHud,
    toggleJpDisplay: toggleJpDisplay,
    refreshSettingsControls: refreshSettingsControls,
    refreshAchievementsModal: refreshAchievementsModal,
    openNamingModal: openNamingModal,
    openItemOverflowModal: openItemOverflowModal,
    openDoubleUpModal: openDoubleUpModal,
    refreshInventoryModalPreview: refreshInventoryModalPreview,
    openModal: openModal,
    closeActiveModal: closeActiveModal,
    registerDebugSequenceStep: registerDebugSequenceStep,
    showWinToast: showWinToast
  };
})(window);
