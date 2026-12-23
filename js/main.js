// @ts-check
/**
 * @file main.js
 * @description エントリポイント：初期化順序制御・3D背面モニター＆スロット連携・メインループ
 */

(function initMainModule(global) {
  'use strict';

  const GrowPusher = (global.GrowPusher = global.GrowPusher || {});

  let lastFrameTimeMs = 0;
  let threeReady = false;

  /**
   * アプリケーション全体の起動処理
   */
  function bootstrap() {
    try {
      const StateMod = GrowPusher.State;
      const BallFaceMod = GrowPusher.BallFace;
      const CommentaryMod = GrowPusher.Commentary;
      const PhysicsMod = GrowPusher.PhysicsPusher;
      const SlotMod = GrowPusher.Slot;
      const KruunJpcMod = GrowPusher.KruunJpc;
      const UiMod = GrowPusher.UI;
      const AudioMod = GrowPusher.Audio;

      // 1. 新作専用キーからセーブデータ復元
      const save = StateMod.loadFromStorage();

      // 2. image/ 配下の全11アセットのパス疎通確認＆audio/ ローカルMP3判定を非同期開始（起動をブロックしない）
      BallFaceMod.preloadAllReferenceAssets();
      AudioMod.probeLocalAudioAssets();

      // 3. 実況テロップ初期化
      CommentaryMod.init();

      // 4. UI・モーダル・デバッグ初期化
      UiMod.init({
        onBallRenamed: function handleBallRenamed() {
          if (threeReady) {
            PhysicsMod.refreshBallAppearance(StateMod.getData().ballRank, 'evolve', 1.4);
          }
        },
        onRankChangedFromDebug: function handleDebugRank(nextRank) {
          if (threeReady) {
            PhysicsMod.refreshBallAppearance(nextRank, 'evolve', 1.2);
          }
        },
        onTriggerExpressionFromDebug: function handleDebugExpr(expr) {
          if (threeReady) {
            PhysicsMod.refreshBallAppearance(StateMod.getData().ballRank, expr, 2.5);
          }
        },
          onCameraPresetChange: function handleCamChange(preset) {
            if (threeReady) {
              PhysicsMod.applyCameraPreset(preset);
            }
          },
            onHudDirty: function handleHudDirty() {
              if (threeReady) {
                PhysicsMod.markBackMonitorDirty();
              }
            },
            onDebugAddStock: function handleDebugAddStock(amount) {
              for (let i = 0; i < amount; i += 1) {
                SlotMod.addStockFromChucker();
              }
              if (threeReady) {
                PhysicsMod.markBackMonitorDirty();
              }
            },
            onPhysicsConfigChanged: function handlePhysicsConfigChanged() {
              if (threeReady) {
                PhysicsMod.applyPhysicsParameters();
              }
            },
            onDebugEvolve: function handleDebugEvolve(stepCount) {
              performBallEvolution(stepCount);
            },
            onDebugResetWhite: function handleDebugResetWhite() {
              AudioMod.playSe('reset');
              performResetToWhite();
            },
            onBackupImported: function handleBackupImported() {
              KruunJpcMod.abortAndHide();
              StateMod.runtime.autoInsertEnabled = false;
              StateMod.runtime.forcedKruunPocketIndex = null;
              if (threeReady) {
                PhysicsMod.clearPayoutQueue();
                PhysicsMod.applyPhysicsParameters();
                PhysicsMod.applyCameraPreset(StateMod.getData().settings.cameraPreset);
                PhysicsMod.refreshBallAppearance(StateMod.getData().ballRank, 'normal', 0);
                PhysicsMod.markBackMonitorDirty();
              }
              AudioMod.applyVolumeSettings();
              UiMod.refreshSettingsControls();
              UiMod.refreshHud();
            },
            onDebugForceSpin: function handleDebugForceSpin(kind) {
              if (kind === 'comeback') {
                SlotMod.queueForcedOutcome('odd', 'comeback_win');
              } else {
                SlotMod.queueForcedOutcome(kind);
              }
            },
            onDebugStartKruun: function handleDebugStartKruun() {
              if (KruunJpcMod.isActive()) {
                return;
              }
              KruunJpcMod.startRankUpKruun(function respawnAfterDebugKruun() {
                if (threeReady) {
                  PhysicsMod.spawnOrResetFieldBall(true);
                }
                UiMod.refreshHud();
              });
            },
            onDebugResetAll: function handleDebugResetAll() {
              KruunJpcMod.abortAndHide();
              StateMod.runtime.autoInsertEnabled = false;
              StateMod.runtime.forcedKruunPocketIndex = null;
              StateMod.resetAllSaveData();
              if (threeReady) {
                PhysicsMod.clearPayoutQueue();
                PhysicsMod.applyPhysicsParameters();
                PhysicsMod.applyCameraPreset(StateMod.getData().settings.cameraPreset);
                PhysicsMod.spawnOrResetFieldBall(false);
                PhysicsMod.markBackMonitorDirty();
              }
              AudioMod.applyVolumeSettings();
              UiMod.refreshSettingsControls();
              UiMod.refreshHud();
              UiMod.openNamingModal(true);
            },
            onDebugStartGrowJpc: function handleDebugGrowJpc() {
              if (KruunJpcMod.isActive()) return;
              KruunJpcMod.startGrowJpc(function respawnAfterGrow() {
                if (threeReady) PhysicsMod.spawnOrResetFieldBall(true);
                UiMod.refreshHud();
              });
            },
            onDebugStartRainbowJpc: function handleDebugRainbowJpc() {
              if (KruunJpcMod.isActive()) return;
              KruunJpcMod.startRainbowJpc(function respawnAfterRainbow() {
                if (threeReady) PhysicsMod.spawnOrResetFieldBall(true);
                UiMod.refreshHud();
              });
            },
            onDebugStartDoubleUp: function handleDebugDoubleUp() {
              if (KruunJpcMod.isActive()) return;
              const pool = Math.round(StateMod.getData().growJpPool);
              KruunJpcMod.startGrowDoubleUp(pool, function respawnAfterDouble() {
                if (threeReady) PhysicsMod.spawnOrResetFieldBall(true);
                UiMod.refreshHud();
              });
            },
            onDoubleUpChallenge: function handleDoubleUpChallenge() {
              const snap = KruunJpcMod.getDebugSnapshot();
              KruunJpcMod.startGrowDoubleUp(snap.pendingDoubleUpAmount);
            },
            onDoubleUpCollect: function handleDoubleUpCollect() {
              KruunJpcMod.collectPendingDoubleUp();
            },
            onUseInventoryItem: function handleUseItem(uid) {
              const res = GrowPusher.Items.useInventoryItem(uid, {
                onWinMedals: function (amount, label) {
                  StateMod.addMedals(amount);
                  if (threeReady) {
                    PhysicsMod.queuePayoutMedals(amount);
                  }
                  AudioMod.playSe('lottery_win');
                  UiMod.showWinToast(label + ' +' + amount + '!');
                },
                onForceSlot: function (kind) {
                  UiMod.closeActiveModal();
                  SlotMod.queueForcedOutcome(kind);
                },
                onStartTrialKruun: function (rankId) {
                  UiMod.closeActiveModal();
                  KruunJpcMod.startTrialKruun(rankId, function respawnAfterTrial() {
                    if (threeReady) PhysicsMod.spawnOrResetFieldBall(true);
                    UiMod.refreshHud();
                  });
                },
                onToast: function (txt) {
                  UiMod.showWinToast(txt);
                }
              });
              if (!res.ok) {
                UiMod.showWinToast(res.message);
              }
              UiMod.refreshHud();
            }
          });

      // 4.5. アイテム満杯時選択モーダル連携
      GrowPusher.Items.init({
        onOverflowPrompt: function handleOverflow() {
          if (StateMod.runtime.phase === 'pusher') {
            UiMod.openItemOverflowModal();
          }
        }
      });

      // 4.6. 実績システム初期化（50個・500ms周期判定）
      if (GrowPusher.Achievements && typeof GrowPusher.Achievements.init === 'function') {
        GrowPusher.Achievements.init({
          onUnlocked: function handleAchievementUnlocked(ach) {
            UiMod.showWinToast('🏆 実績解除！「' + ach.title + '」');
          }
        });
      }

      /**
       * ボールを進化させ、到達先単独ボーナスおよび虹到達時SPアイテム付与を処理する
       * @param {number} stepCount
       */
      function performBallEvolution(stepCount) {
        const res = StateMod.evolveBallRank(stepCount);
        const nextLabel = GrowPusher.Config.getRankDef(res.nextRank).label;

        if (res.bonusMedals > 0) {
          if (threeReady) {
            PhysicsMod.queuePayoutMedals(res.bonusMedals);
          }
          UiMod.showWinToast('進化【' + nextLabel + '】 +' + res.bonusMedals + ' WIN!');
        }
        if (res.shouldGrantSp) {
          const spRes = GrowPusher.Items.grantRandomSpItem();
          if (spRes.addedToInventory) {
            UiMod.showWinToast('🌈 虹到達！SP獲得: ' + spRes.name);
          } else if (spRes.queuedOverflow) {
            UiMod.showWinToast('🌈 虹到達！SP満杯（選択待機中）');
          } else {
            UiMod.showWinToast('🌈 SP満杯換算 +' + spRes.overflowMedals + ' WIN');
          }
        }
        AudioMod.playSe('evolve');
        if (threeReady) {
          PhysicsMod.refreshBallAppearance(res.nextRank, 'evolve', 2.0);
        }
        UiMod.refreshHud();
      }

      /**
       * ボールを白へリセットする（ネオ確変中は通常確変へ降格）
       * @param {{ silentToast?: boolean }} [options]
       */
      function performResetToWhite(options) {
        const res = StateMod.resetBallToWhite();
        if (!(options && options.silentToast)) {
          if (res.demotedFromNeoKakuhen) {
            UiMod.showWinToast('白リセット: NEO確変→確変へ');
          } else {
            UiMod.showWinToast('白リセット');
          }
        }
        if (threeReady) {
          PhysicsMod.refreshBallAppearance('white', 'shock', 1.6);
        }
        UiMod.refreshHud();
      }

      // 5. スロット初期化（背面3Dモニターへの縦スクロール・リーチ・当選結果連動）
      SlotMod.init({
        onReelVisualUpdate: function handleReelUpdate(symbols, offsets, spinning, visualState) {
          if (threeReady) {
            PhysicsMod.sync3DBackMonitorReels(symbols, offsets, spinning, visualState);
          }
        },
        onStockChanged: function handleStockChanged() {
          if (threeReady) {
            PhysicsMod.markBackMonitorDirty();
          }
        },
        onSpinWin: function handleSpinWin(ev) {
          StateMod.addMedals(ev.payout);
          if (threeReady) {
            PhysicsMod.queuePayoutMedals(ev.payout);
            let bannerText = ev.symbol + ev.symbol + ev.symbol + ' WIN! +' + ev.payout;
            if (ev.kind === 'seven') {
              bannerText = '★ 777 NEO確変! +' + ev.payout + ' WIN ★';
            } else if (ev.kind === 'odd') {
              bannerText = '◆ ' + ev.symbol + ev.symbol + ev.symbol + ' 確変! +' + ev.payout + ' WIN ◆';
            } else if (ev.prevMode === 'neo_kakuhen') {
              bannerText = ev.symbol + ev.symbol + ev.symbol + ' +' + ev.payout + ' (NEO継続!)';
            }
            PhysicsMod.showMonitorSlotBanner(bannerText, ev.kind, 1.8);
          }
          AudioMod.playSe('slot_win');
          UiMod.showWinToast(
            (ev.kind === 'seven' ? '777 NEO確変! ' : ev.kind === 'odd' ? '奇数確変! ' : '') +
              '+' + ev.payout + ' WIN'
          );
          UiMod.refreshHud();
        }
      });

      // 5.5. ランクアップクルーン初期化
      KruunJpcMod.init({
        onEvolve: function handleKruunEvolve(stepCount) {
          performBallEvolution(stepCount);
        },
        onResetWhite: function handleKruunResetWhite(options) {
          performResetToWhite(options);
        },
        onWinMedals: function handleKruunWinMedals(amount, label) {
          StateMod.addMedals(amount);
          if (threeReady) {
            PhysicsMod.queuePayoutMedals(amount);
          }
          UiMod.showWinToast(label + ' +' + amount + '!');
          UiMod.refreshHud();
        },
        onItemsGranted: function handleKruunItems(items) {
          const text = items.map(function fmt(it) {
            return it.addedToInventory ? it.name : it.queuedOverflow ? it.name + '(満杯待機)' : it.name + '(換算+' + it.overflowMedals + ')';
          }).join('・');
          UiMod.showWinToast('ITEM: ' + text);
          UiMod.refreshHud();
        },
        onOfferGrowDoubleUp: function handleOfferDoubleUp(amount) {
          UiMod.openDoubleUpModal(amount);
        },
        onStartJpPayout: function handleStartJpPayout(kind, amount, onCompleteCb) {
          if (threeReady) {
            PhysicsMod.startJpPayout(kind, amount, onCompleteCb);
          } else if (typeof onCompleteCb === 'function') {
            onCompleteCb();
          }
          UiMod.showWinToast(
            kind === 'rainbow'
              ? '🌈 レインボーJP 盤上払い出し開始！ ' + amount + ' WIN'
              : '🌟 グロウJP 盤上払い出し開始！ ' + amount + ' WIN'
          );
          UiMod.refreshHud();
        },
        onKruunStocked: function handleKruunStocked() {
          UiMod.showWinToast('🌀 クルーン抽選ストック！（リーチ後に開始）');
          if (threeReady) {
            PhysicsMod.markBackMonitorDirty();
          }
        },
        onHudDirty: function handleKruunHudDirty() {
          if (threeReady) {
            PhysicsMod.markBackMonitorDirty();
          }
          UiMod.refreshHud();
        }
      });

      // 6. 3Dプッシャー盤面＆背面モニター＆物理ワールド初期化
      const viewportEl = document.getElementById('pusher-canvas-container');
      if (!global.THREE || !global.CANNON) {
        CommentaryMod.say(
          '3Dライブラリ(Three.js / Cannon.js)の読込に失敗しました。ネットワーク接続をご確認ください。',
          'danger',
          10.0,
          true
        );
      } else if (viewportEl) {
        PhysicsMod.init(viewportEl, {
          onMedalInserted: function handleInserted(bonusWin) {
            AudioMod.playSe('medal');
            if (bonusWin > 0) {
              UiMod.showWinToast('緑恩恵 +' + bonusWin + ' WIN!');
            }
            UiMod.refreshHud();
          },
          onMedalFrontWin: function handleFrontWin(val) {
            AudioMod.playSe('win');
            if (typeof val === 'number' && val >= 5) {
              UiMod.showWinToast('+' + val + ' WIN!');
            }
            UiMod.refreshHud();
          },
          onChuckerPass: function handleChucker() {
            AudioMod.playSe('chucker');
            SlotMod.addStockFromChucker();
            UiMod.refreshHud();
          },
          onBallFellToKruun: function handleBallDrop() {
            KruunJpcMod.handleBallDroppedFromPusher(function respawnAfterKruun() {
              PhysicsMod.spawnOrResetFieldBall(true);
              UiMod.refreshHud();
            });
          },
          onDebugTargetClick: function handle3DDebugClick(targetCode) {
            UiMod.registerDebugSequenceStep(targetCode);
          },
          onMonitorAction: function handleMonitorAction(actionId) {
            if (actionId === 'rename') {
              UiMod.openNamingModal(false);
            } else if (actionId === 'jp_flip') {
              UiMod.toggleJpDisplay();
            }
          }
        });
        threeReady = true;
        PhysicsMod.sync3DBackMonitorReels(
          SlotMod.getCurrentReels(),
          SlotMod.getScrollOffsets(),
          SlotMod.getSpinningFlags(),
          SlotMod.isCurrentlyInReach()
        );
      }

      // 7. 初回白玉排出時は命名モーダルを表示
      if (save.needsInitialNaming && !save.settings.skipNamingModal) {
        UiMod.openNamingModal(true);
      }

      // 8. メインループ開始
      lastFrameTimeMs = performance.now();
      global.requestAnimationFrame(mainLoop);
    } catch (err) {
      console.error('[GrowPusher.Main] 初期化エラー:', err);
      const textEl = document.getElementById('commentary-text');
      if (textEl) {
        textEl.textContent = '実況：初期化エラーが発生しました (' + String(err) + ')';
      }
    }
  }

  /**
   * requestAnimationFrame メインループ
   * @param {number} nowMs
   */
  function mainLoop(nowMs) {
    const rawDt = Math.max(0.001, (nowMs - lastFrameTimeMs) / 1000);
    lastFrameTimeMs = nowMs;

    GrowPusher.Slot.update(rawDt);
    GrowPusher.KruunJpc.update(rawDt);
    if (threeReady) {
      GrowPusher.PhysicsPusher.update(rawDt);
    }
    GrowPusher.Audio.syncBgmWithPhase(
      GrowPusher.State.runtime.phase,
      GrowPusher.State.getData().ballRank,
      threeReady ? GrowPusher.PhysicsPusher.getActiveJpPayoutKind() : null
    );
    GrowPusher.Commentary.update(rawDt);
    if (GrowPusher.Achievements && typeof GrowPusher.Achievements.update === 'function') {
      GrowPusher.Achievements.update(rawDt);
    }
    GrowPusher.UI.update(rawDt);

    global.requestAnimationFrame(mainLoop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
