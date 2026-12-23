// @ts-check
/**
 * @file state.js
 * @description セーブデータ完全分離（旧マップ探索式キーと非衝突）・ゲーム状態管理・JSONバックアップモジュール
 */

(function initStateModule(global) {
  'use strict';

  const GrowPusher = (global.GrowPusher = global.GrowPusher || {});
  const ConfigMod = GrowPusher.Config;

  /**
   * @typedef {'pusher'|'naming'|'kruun'|'grow_jpc'|'rainbow_jpc'|'double_up'|'modal'} GamePhase
   */

  /**
   * @typedef {Object} SaveStateData
   * @property {number} schemaVersion スキーマバージョン
   * @property {number} medals 所持メダル枚数
   * @property {number} growJpPool グロウJP現在値
   * @property {number} rainbowJpPool レインボーJP現在値
   * @property {import('./config.js').RankId} ballRank 現在ボールランク
   * @property {string} ballName 現在ボールの名前
   * @property {boolean} needsInitialNaming 初回白玉の命名待ちフラグ
   * @property {boolean} rulesRewardClaimed ルール説明読了プレゼント受取済みフラグ
   * @property {number} greenInsertCounter 緑パッシブ用の投入枚数端数カウンタ(0〜3)
   * @property {number} slotStock スロット保留数
   * @property {number} slotOdds 現在スロット基本ODDS
   * @property {import('./config.js').SlotModeId} slotMode スロット状態(normal/kakuhen/neo_kakuhen)
   * @property {number} inventoryCapacity インベントリ最大枠数
   * @property {number} inventoryExpandCount 拡張済み回数
   * @property {Array<{uid: string, itemId: string, isSp: boolean, obtainedAt: number}>} inventory 所持アイテム一覧
   * @property {{
   *   activeUpper: boolean,
   *   activeRunker: boolean,
   *   activeJacker: boolean,
   *   nextKruunGrowthStep: number,
   *   nextKruunKeepRank: boolean,
   *   nextKruunBigFirstStep: boolean,
   *   reservedNextGrowthStep: number,
   *   reservedNextKeepRank: boolean,
   *   reservedNextBigFirstStep: boolean,
   *   reservedNextJacker: boolean,
   *   kruunItemUsedForNext: boolean,
   *   trialKruunQueue: string[],
   *   itemLocked: boolean
   * }} itemEffects アイテム持続・予約・ストック・ロック状態
   * @property {{
   *   totalInserted: number,
   *   totalWon: number,
   *   kruunCount: number,
   *   growJpWins: number,
   *   rainbowJpWins: number,
   *   resetToWhiteCount: number,
   *   reachedRanks: Record<string, number>,
   *   spHistory: string[]
   * }} stats 統計・進化図鑑記録
   * @property {{
   *   bgmVolume: number,
   *   seVolume: number,
   *   muted: boolean,
   *   skipNamingModal: boolean,
   *   cameraPreset: 'standard'|'overhead',
   *   autoBurstCount: number
   * }} settings ユーザー設定値
   * @property {{ unlockedIds: string[] }} achievements 実績データ（旧作キーと完全分離）
   */

  /**
   * ランダムなデフォルト名（たまお / たまこ）を返す
   * @returns {string}
   */
  function pickRandomDefaultName() {
    const names = ConfigMod.CONFIG.game.defaultBallNames;
    const index = Math.floor(Math.random() * names.length);
    return names[index] || 'たまお';
  }

  /**
   * 新規の初期セーブデータを生成する
   * @returns {SaveStateData}
   */
  function createInitialSaveData() {
    const cfg = ConfigMod.CONFIG;
    return {
      schemaVersion: 1,
      medals: cfg.game.initialMedals,
      growJpPool: cfg.jp.growInitial,
      rainbowJpPool: cfg.jp.rainbowInitial,
      ballRank: 'white',
      ballName: pickRandomDefaultName(),
      needsInitialNaming: true,
      rulesRewardClaimed: false,
      greenInsertCounter: 0,
      slotStock: 0,
      slotOdds: cfg.slot.initialOdds,
      slotMode: 'normal',
      inventoryCapacity: cfg.inventory.initialCapacity,
      inventoryExpandCount: 0,
      inventory: [],
      itemEffects: {
        activeUpper: false,
        activeRunker: false,
        activeJacker: false,
        nextKruunGrowthStep: 0,
        nextKruunKeepRank: false,
        nextKruunBigFirstStep: false,
        reservedNextGrowthStep: 0,
        reservedNextKeepRank: false,
        reservedNextBigFirstStep: false,
        reservedNextJacker: false,
        kruunItemUsedForNext: false,
        trialKruunQueue: [],
        itemLocked: false
      },
      stats: {
        totalInserted: 0,
        totalWon: 0,
        kruunCount: 0,
        growJpWins: 0,
        rainbowJpWins: 0,
        resetToWhiteCount: 0,
        reachedRanks: {
          white: 1,
          blue: 0,
          yellow: 0,
          purple: 0,
          green: 0,
          red: 0,
          gold: 0,
          rainbow: 0
        },
        spHistory: [],
        // 実績カウンター（ACHIEVEMENTS.md 準拠）
        totalDroppedMedals: 0,
        maxCredits: cfg.game.initialMedals,
        refillCount: 0,
        greenPassiveWins: 0,
        slotHits: 0,
        oddModeEntries: 0,
        neoModeEntries: 0,
        neoEvenSurvived: 0,
        usedEngineerCert: 0,
        usedMadScientist: 0,
        maxStockCount: 0,
        purpleFastChainWins: 0,
        whiteBallsSpawned: 0,
        commentaryCount: 0,
        reachedRankBlue: 0,
        reachedRankYellow: 0,
        reachedRankPurple: 0,
        reachedRankGreen: 0,
        reachedRankRed: 0,
        reachedRankGold: 0,
        reachedRankRainbow: 0,
        rankUpX2Count: 0,
        kruunTiltActions: 0,
        whiteResetCount: 0,
        itemKeepSurvived: 0,
        kruunMinWinHits: 0,
        maxSingleWin: 0,
        failsafeTriggered: 0,
        collectedFacesCount: 1,
        enteredGrowJPC: 0,
        growJpc3SecCleared: 0,
        wonGrowJP: 0,
        doubleUpAttempts: 0,
        doubleUpTripleWins: 0,
        doubleUpFails: 0,
        enteredRainbowJPC: 0,
        wonRainbowJP: 0,
        usedGrowthItems: 0,
        usedKeepStatus: 0,
        experienceStockChains: 0,
        inventoryMaxSlots: cfg.inventory.initialCapacity,
        fullInventoryModalCount: 0,
        usedSpUpper: 0,
        usedSpRunker: 0,
        usedSpJacker: 0,
        totalItemsUsed: 0
      },
      settings: {
        bgmVolume: 0.5,
        seVolume: 0.75,
        muted: false,
        skipNamingModal: false,
        cameraPreset: 'standard',
        autoBurstCount: cfg.game.defaultAutoBurstCount
      },
      achievements: {
        unlockedIds: []
      }
    };
  }

  /** @type {SaveStateData} */
  let stateData = createInitialSaveData();

  /**
   * ランタイム一時状態（セーブ対象外のモード制御フラグ等）
   */
  const runtime = {
    /** @type {GamePhase} */
    phase: 'pusher',
    autoInsertEnabled: false,
    pusherPaused: false,
    activeModalId: /** @type {string | null} */ (null),
    forcedKruunPocketIndex: /** @type {number | null} */ (null),
    showingRainbowJpInHud: false
  };

  /**
   * 外部JSONまたはストレージ読込データを初期スキーマと安全にマージ検証する
   * @param {any} raw
   * @returns {SaveStateData}
   */
  function sanitizeSaveData(raw) {
    const base = createInitialSaveData();
    if (!raw || typeof raw !== 'object') {
      return base;
    }

    if (typeof raw.medals === 'number' && Number.isFinite(raw.medals)) {
      base.medals = Math.max(0, Math.floor(raw.medals));
    }
    if (typeof raw.growJpPool === 'number' && Number.isFinite(raw.growJpPool)) {
      base.growJpPool = Math.min(
        ConfigMod.CONFIG.jp.growMax,
        Math.max(ConfigMod.CONFIG.jp.growInitial, raw.growJpPool)
      );
    }
    if (typeof raw.rainbowJpPool === 'number' && Number.isFinite(raw.rainbowJpPool)) {
      base.rainbowJpPool = Math.min(
        ConfigMod.CONFIG.jp.rainbowMax,
        Math.max(ConfigMod.CONFIG.jp.rainbowInitial, raw.rainbowJpPool)
      );
    }
    if (typeof raw.ballRank === 'string' && ConfigMod.RANKS[raw.ballRank]) {
      base.ballRank = raw.ballRank;
    }
    if (typeof raw.ballName === 'string' && raw.ballName.trim().length > 0) {
      base.ballName = raw.ballName.trim().slice(0, 14);
    }
    if (typeof raw.needsInitialNaming === 'boolean') {
      base.needsInitialNaming = raw.needsInitialNaming;
    }
    if (typeof raw.rulesRewardClaimed === 'boolean') {
      base.rulesRewardClaimed = raw.rulesRewardClaimed;
    }
    if (typeof raw.greenInsertCounter === 'number' && Number.isFinite(raw.greenInsertCounter)) {
      base.greenInsertCounter = Math.max(0, Math.floor(raw.greenInsertCounter) % 4);
    }
    if (typeof raw.slotStock === 'number' && Number.isFinite(raw.slotStock)) {
      base.slotStock = Math.max(0, Math.min(32, Math.floor(raw.slotStock)));
    }
    if (raw.slotMode === 'normal' || raw.slotMode === 'kakuhen' || raw.slotMode === 'neo_kakuhen') {
      base.slotMode = raw.slotMode;
    }
    base.slotOdds = getOddsForSlotMode(base.slotMode);
    if (typeof raw.inventoryCapacity === 'number' && Number.isFinite(raw.inventoryCapacity)) {
      base.inventoryCapacity = Math.max(ConfigMod.CONFIG.inventory.initialCapacity, Math.floor(raw.inventoryCapacity));
    }
    if (typeof raw.inventoryExpandCount === 'number' && Number.isFinite(raw.inventoryExpandCount)) {
      base.inventoryExpandCount = Math.max(0, Math.floor(raw.inventoryExpandCount));
    }
    if (Array.isArray(raw.inventory)) {
      base.inventory = raw.inventory
        .filter(function isValidItem(entry) {
          return entry && typeof entry.itemId === 'string';
        })
        .slice(0, base.inventoryCapacity);
    }
    if (raw.itemEffects && typeof raw.itemEffects === 'object') {
      Object.assign(base.itemEffects, raw.itemEffects);
      base.itemEffects.nextKruunBigFirstStep = Boolean(base.itemEffects.nextKruunBigFirstStep);
      base.itemEffects.reservedNextKeepRank = Boolean(base.itemEffects.reservedNextKeepRank);
      base.itemEffects.reservedNextBigFirstStep = Boolean(base.itemEffects.reservedNextBigFirstStep);
      base.itemEffects.kruunItemUsedForNext = Boolean(base.itemEffects.kruunItemUsedForNext);
      if (!Array.isArray(base.itemEffects.trialKruunQueue)) {
        base.itemEffects.trialKruunQueue = [];
      }
    }
    if (raw.stats && typeof raw.stats === 'object') {
      const mergedReached = Object.assign({}, base.stats.reachedRanks, raw.stats.reachedRanks || {});
      Object.assign(base.stats, raw.stats);
      base.stats.reachedRanks = mergedReached;
      if (!Array.isArray(base.stats.spHistory)) {
        base.stats.spHistory = [];
      }
    }
    if (raw.settings && typeof raw.settings === 'object') {
      Object.assign(base.settings, raw.settings);
      const minBurst = ConfigMod.CONFIG.game.minAutoBurstCount;
      const maxBurst = ConfigMod.CONFIG.game.maxAutoBurstCount;
      const parsedBurst = Number(base.settings.autoBurstCount);
      if (Number.isFinite(parsedBurst)) {
        base.settings.autoBurstCount = Math.max(minBurst, Math.min(maxBurst, Math.round(parsedBurst)));
      } else {
        base.settings.autoBurstCount = ConfigMod.CONFIG.game.defaultAutoBurstCount;
      }
    }
    if (raw.achievements && typeof raw.achievements === 'object' && Array.isArray(raw.achievements.unlockedIds)) {
      base.achievements.unlockedIds = raw.achievements.unlockedIds.filter(function isStr(id) {
        return typeof id === 'string';
      });
    }

    return base;
  }

  /**
   * localStorageから新作専用キーでセーブデータを読み込む
   * @returns {SaveStateData}
   */
  function loadFromStorage() {
    try {
      const customCfgJson = global.localStorage.getItem(ConfigMod.CONFIG.storage.configKey);
      if (customCfgJson) {
        const parsedCfg = JSON.parse(customCfgJson);
        // 物理プリセットのバージョンが古い場合は旧摩擦値で新デフォルトを上書きしない
        const savedPhysVer = parsedCfg && parsedCfg.physics ? parsedCfg.physics.physicsPresetVersion : undefined;
        if (parsedCfg && savedPhysVer !== ConfigMod.DEFAULT_CONFIG.physics.physicsPresetVersion) {
          delete parsedCfg.physics;
        }
        // スロット確率プリセットのバージョンが古い場合も新デフォルトを優先する
        const savedSlotVer = parsedCfg && parsedCfg.slot ? parsedCfg.slot.slotPresetVersion : undefined;
        if (parsedCfg && savedSlotVer !== ConfigMod.DEFAULT_CONFIG.slot.slotPresetVersion) {
          delete parsedCfg.slot;
        }
        // 新規音声フォルダ・JPC物理定数が旧カスタム設定で覆い隠されないよう除外
        if (parsedCfg) {
          delete parsedCfg.assets;
          delete parsedCfg.jpc;
        }
        ConfigMod.mergeConfigObject(ConfigMod.CONFIG, parsedCfg);
      }
      const rawJson = global.localStorage.getItem(ConfigMod.CONFIG.storage.saveKey);
      if (rawJson) {
        stateData = sanitizeSaveData(JSON.parse(rawJson));
      } else {
        stateData = createInitialSaveData();
      }
    } catch (err) {
      console.warn('[GrowPusher.State] セーブ読込失敗のため初期状態で開始します:', err);
      stateData = createInitialSaveData();
    }
    return stateData;
  }

  /**
   * localStorageへ新作専用キーでセーブデータを保存する
   */
  function saveToStorage() {
    try {
      global.localStorage.setItem(
        ConfigMod.CONFIG.storage.saveKey,
        JSON.stringify(stateData)
      );
    } catch (err) {
      console.warn('[GrowPusher.State] セーブ保存に失敗しました:', err);
    }
  }

  /**
   * カスタムCONFIGを保存する
   */
  function saveConfigToStorage() {
    try {
      global.localStorage.setItem(
        ConfigMod.CONFIG.storage.configKey,
        JSON.stringify(ConfigMod.CONFIG)
      );
    } catch (err) {
      console.warn('[GrowPusher.State] 設定保存に失敗しました:', err);
    }
  }

  /**
   * セーブデータを完全初期化する（旧マップ探索式キーには一切触れない）
   * @returns {SaveStateData}
   */
  function resetAllSaveData() {
    ConfigMod.resetConfigToDefault();
    stateData = createInitialSaveData();
    try {
      global.localStorage.removeItem(ConfigMod.CONFIG.storage.saveKey);
      global.localStorage.removeItem(ConfigMod.CONFIG.storage.configKey);
    } catch (err) {
      console.warn('[GrowPusher.State] ストレージ削除警告:', err);
    }
    return stateData;
  }

  /**
   * JSONバックアップ文字列を生成する
   * @returns {string}
   */
  function exportBackupJson() {
    const payload = {
      app: 'grow_pusher',
      exportedAt: new Date().toISOString(),
      saveData: stateData,
      customConfig: ConfigMod.CONFIG
    };
    return JSON.stringify(payload, null, 2);
  }

  /**
   * JSONバックアップ文字列から状態を復元する
   * @param {string} jsonText
   * @returns {{ ok: boolean, message: string }}
   */
  function importBackupJson(jsonText) {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, message: '不正なJSON形式です。' };
      }
      if (parsed.app && parsed.app !== 'grow_pusher') {
        return { ok: false, message: 'grow_pusher 用のバックアップファイルではありません。' };
      }
      const targetSave = parsed.saveData || parsed;
      const hasKnownField =
        Boolean(parsed.saveData) ||
        typeof parsed.medals === 'number' ||
        typeof parsed.ballRank === 'string' ||
        typeof parsed.schemaVersion === 'number';
      if (!hasKnownField || !targetSave || typeof targetSave !== 'object') {
        return { ok: false, message: '有効なセーブデータ項目が見つかりません。' };
      }
      if (parsed.customConfig && typeof parsed.customConfig === 'object') {
        ConfigMod.mergeConfigObject(ConfigMod.CONFIG, parsed.customConfig);
        saveConfigToStorage();
      }
      stateData = sanitizeSaveData(targetSave);
      saveToStorage();
      return { ok: true, message: 'バックアップデータを正常に復元しました。' };
    } catch (err) {
      return { ok: false, message: 'JSONの解析に失敗しました: ' + String(err) };
    }
  }

  /**
   * 所持メダルを増減する
   * @param {number} delta 増減枚数
   * @returns {boolean} 減算時に足りたかどうか
   */
  function addMedals(delta) {
    if (delta < 0 && stateData.medals + delta < 0) {
      return false;
    }
    stateData.medals = Math.max(0, Math.floor(stateData.medals + delta));
    if (delta > 0) {
      stateData.stats.totalWon += Math.floor(delta);
    }
    if (stateData.medals > (stateData.stats.maxCredits || 0)) {
      stateData.stats.maxCredits = stateData.medals;
    }
    saveToStorage();
    return true;
  }

  /**
   * 実績用数値統計カウンターを増減する
   * @param {string} key
   * @param {number} [delta=1]
   */
  function recordStat(key, delta) {
    const d = typeof delta === 'number' && Number.isFinite(delta) ? delta : 1;
    const stats = /** @type {Record<string, any>} */ (stateData.stats);
    const cur = Number(stats[key]) || 0;
    stats[key] = cur + d;
  }

  /**
   * 実績用数値統計カウンターの最大値を記録する
   * @param {string} key
   * @param {number} value
   */
  function recordStatMax(key, value) {
    const v = Number(value);
    if (!Number.isFinite(v)) {
      return;
    }
    const stats = /** @type {Record<string, any>} */ (stateData.stats);
    const cur = Number(stats[key]) || 0;
    if (v > cur) {
      stats[key] = v;
    }
  }

  /**
   * 既存統計値から実績参照用派生カウンターを同期する
   */
  function syncDerivedAchievementStats() {
    const s = stateData.stats;
    s.totalDroppedMedals = Math.max(s.totalDroppedMedals || 0, s.totalInserted || 0);
    s.maxCredits = Math.max(s.maxCredits || 0, stateData.medals || 0);
    s.whiteResetCount = Math.max(s.whiteResetCount || 0, s.resetToWhiteCount || 0);
    s.wonGrowJP = Math.max(s.wonGrowJP || 0, s.growJpWins || 0);
    s.wonRainbowJP = Math.max(s.wonRainbowJP || 0, s.rainbowJpWins || 0);
    s.inventoryMaxSlots = Math.max(s.inventoryMaxSlots || 0, stateData.inventoryCapacity || 0);
    s.maxStockCount = Math.max(s.maxStockCount || 0, stateData.slotStock || 0);

    const rr = s.reachedRanks || {};
    s.reachedRankBlue = Math.max(s.reachedRankBlue || 0, rr.blue || 0);
    s.reachedRankYellow = Math.max(s.reachedRankYellow || 0, rr.yellow || 0);
    s.reachedRankPurple = Math.max(s.reachedRankPurple || 0, rr.purple || 0);
    s.reachedRankGreen = Math.max(s.reachedRankGreen || 0, rr.green || 0);
    s.reachedRankRed = Math.max(s.reachedRankRed || 0, rr.red || 0);
    s.reachedRankGold = Math.max(s.reachedRankGold || 0, rr.gold || 0);
    s.reachedRankRainbow = Math.max(s.reachedRankRainbow || 0, rr.rainbow || 0);

    let faces = 0;
    ConfigMod.RANK_ORDER.forEach(function countFace(rankId) {
      if ((rr[rankId] || 0) > 0) {
        faces += 1;
      }
    });
    s.collectedFacesCount = Math.max(s.collectedFacesCount || 0, faces);
  }

  /**
   * メダルが少ない時（50枚未満）に無料補給（+100枚）を実行する
   * @returns {{ ok: boolean, added: number, message: string }}
   */
  function performFreeRefill() {
    if (stateData.medals >= 50) {
      return { ok: false, added: 0, message: '所持メダルが50枚未満のときに無料補給できます。' };
    }
    addMedals(100);
    recordStat('refillCount', 1);
    saveToStorage();
    return { ok: true, added: 100, message: '🎁 無料補給！ +100枚を受け取りました！' };
  }

  /**
   * メダル1枚投入時のJPプール加算・緑パッシブ判定を実行する
   * @returns {{ bonusWin: number }} 緑パッシブ等で発生した即WIN枚数
   */
  function recordMedalInserted() {
    const cfg = ConfigMod.CONFIG;
    const rankDef = ConfigMod.getRankDef(stateData.ballRank);
    const passive = rankDef.passive;

    stateData.stats.totalInserted += 1;
    stateData.stats.totalDroppedMedals = Math.max(stateData.stats.totalDroppedMedals || 0, stateData.stats.totalInserted);

    const runkerMult = stateData.itemEffects.activeRunker ? 5 : 1;
    const jpMult = passive.jpGainMult * runkerMult;

    stateData.growJpPool = Math.min(
      cfg.jp.growMax,
      Number((stateData.growJpPool + cfg.jp.growGainPerMedal * jpMult).toFixed(2))
    );
    stateData.rainbowJpPool = Math.min(
      cfg.jp.rainbowMax,
      Number((stateData.rainbowJpPool + cfg.jp.rainbowGainPerMedal * jpMult).toFixed(2))
    );

    let bonusWin = 0;
    if (passive.medalInsertWinEvery > 0) {
      stateData.greenInsertCounter += 1;
      if (stateData.greenInsertCounter >= passive.medalInsertWinEvery) {
        stateData.greenInsertCounter = 0;
        bonusWin = 1;
        stateData.stats.greenPassiveWins = (stateData.stats.greenPassiveWins || 0) + 1;
      }
    } else {
      stateData.greenInsertCounter = 0;
    }

    saveToStorage();
    return { bonusWin: bonusWin };
  }

  /**
   * ボールの名前を更新する（空欄の場合は たまお / たまこ からランダム設定）
   * @param {string} rawName
   * @returns {string} 設定された名前
   */
  function setBallName(rawName) {
    const trimmed = typeof rawName === 'string' ? rawName.trim() : '';
    stateData.ballName = trimmed.length > 0 ? trimmed.slice(0, 14) : pickRandomDefaultName();
    stateData.needsInitialNaming = false;
    stateData.stats.whiteBallsSpawned = Math.max(1, stateData.stats.whiteBallsSpawned || 0);
    saveToStorage();
    return stateData.ballName;
  }

  /**
   * ボールランクを変更する（白リセット時のネオ確変→通常確変降格・UPPER/RUNKER解除も管理）
   * @param {import('./config.js').RankId} nextRank
   * @param {{ isResetToWhite?: boolean }} [options]
   */
  function setBallRank(nextRank, options) {
    const opts = options || {};
    stateData.ballRank = nextRank;
    stateData.greenInsertCounter = 0;

    if (stateData.stats.reachedRanks[nextRank] !== undefined) {
      stateData.stats.reachedRanks[nextRank] += 1;
    }

    if (opts.isResetToWhite && nextRank === 'white') {
      stateData.stats.resetToWhiteCount += 1;
      stateData.stats.whiteResetCount = Math.max(stateData.stats.whiteResetCount || 0, stateData.stats.resetToWhiteCount);
      stateData.itemEffects.activeUpper = false;
      stateData.itemEffects.activeRunker = false;
      if (stateData.slotMode === 'neo_kakuhen') {
        stateData.slotMode = 'kakuhen';
        stateData.slotOdds = getOddsForSlotMode(stateData.slotMode);
      }
    }
    syncDerivedAchievementStats();

    const cap = ConfigMod.getRankDef(nextRank).passive.stockCap;
    if (stateData.slotStock > cap) {
      stateData.slotStock = cap;
    }

    saveToStorage();
  }

  /**
   * 指定段階だけボールを進化させる（SPEC 4.3: 2段階アップ時は到達先ランクのボーナスのみ付与）
   * @param {number} stepCount
   * @returns {{
   *   prevRank: import('./config.js').RankId,
   *   nextRank: import('./config.js').RankId,
   *   bonusMedals: number,
   *   shouldGrantSp: boolean
   * }}
   */
  function evolveBallRank(stepCount) {
    const prevRank = stateData.ballRank;
    const nextRank = ConfigMod.getNextRankId(prevRank, Math.max(1, Math.floor(stepCount)));
    const nextDef = ConfigMod.getRankDef(nextRank);

    setBallRank(nextRank, { isResetToWhite: false });

    const bonusMedals = nextRank !== prevRank ? nextDef.bonusMedals : 0;
    if (bonusMedals > 0) {
      addMedals(bonusMedals);
    }

    const shouldGrantSp = prevRank !== 'rainbow' && nextRank === 'rainbow' && nextDef.bonusSpItem;

    return {
      prevRank: prevRank,
      nextRank: nextRank,
      bonusMedals: bonusMedals,
      shouldGrantSp: shouldGrantSp
    };
  }

  /**
   * ボールを白へリセットする（UPPER/RUNKER解除＆ネオ確変→通常確変降格）
   * @returns {{ demotedFromNeoKakuhen: boolean }}
   */
  function resetBallToWhite() {
    const wasNeo = stateData.slotMode === 'neo_kakuhen';
    setBallRank('white', { isResetToWhite: true });
    return { demotedFromNeoKakuhen: wasNeo };
  }

  /**
   * 現在のセーブデータ参照を返す
   * @returns {SaveStateData}
   */
  function getData() {
    return stateData;
  }

  /**
   * スロットモードに応じた固定オッズ枚数を返す（通常15・確変30・ネオ確変50）
   * @param {import('./config.js').SlotModeId} mode
   * @returns {number}
   */
  function getOddsForSlotMode(mode) {
    const sCfg = ConfigMod.CONFIG.slot;
    if (mode === 'neo_kakuhen') {
      return Number(sCfg.neoKakuhenOdds) || 50;
    }
    if (mode === 'kakuhen') {
      return Number(sCfg.kakuhenOdds) || 30;
    }
    return Number(sCfg.initialOdds) || 15;
  }

  /**
   * 現在メダル投入が許可されている状態か判定する（モード遷移ガード）
   * @returns {boolean}
   */
  function canInsertMedal() {
    return runtime.phase === 'pusher' && !runtime.pusherPaused && runtime.activeModalId === null;
  }

  GrowPusher.State = {
    runtime: runtime,
    getData: getData,
    pickRandomDefaultName: pickRandomDefaultName,
    getOddsForSlotMode: getOddsForSlotMode,
    loadFromStorage: loadFromStorage,
    saveToStorage: saveToStorage,
    saveConfigToStorage: saveConfigToStorage,
    resetAllSaveData: resetAllSaveData,
    exportBackupJson: exportBackupJson,
    importBackupJson: importBackupJson,
    addMedals: addMedals,
    recordMedalInserted: recordMedalInserted,
    setBallName: setBallName,
    setBallRank: setBallRank,
    evolveBallRank: evolveBallRank,
    resetBallToWhite: resetBallToWhite,
    recordStat: recordStat,
    recordStatMax: recordStatMax,
    syncDerivedAchievementStats: syncDerivedAchievementStats,
    performFreeRefill: performFreeRefill,
    canInsertMedal: canInsertMedal
  };
})(window);
