// @ts-check
/**
 * @file slot.js
 * @description 3リールスロット本実装（図柄1〜9・リーチバナー・意味深揺れハズレ・復活揺れ当選・激熱4段階演出・高速消化制御）
 */

(function initSlotModule(global) {
  'use strict';

  const GrowPusher = (global.GrowPusher = global.GrowPusher || {});
  const ConfigMod = GrowPusher.Config;
  const StateMod = GrowPusher.State;

  /**
   * @typedef {'lose'|'even'|'odd'|'seven'} SpinOutcomeKind
   * @typedef {'normal'|'tease_miss'|'comeback_win'|'gekiatsu'} SpinDramaType
   * @typedef {'none'|'reach'|'tease'|'gekiatsu'} DramaTone
   */

  /**
   * @typedef {Object} SpinVisualState
   * @property {boolean} reachActive
   * @property {DramaTone} dramaTone
   * @property {string} dramaBanner
   */

  /**
   * @typedef {Object} SpinWinEvent
   * @property {'even'|'odd'|'seven'} kind
   * @property {number} symbol
   * @property {number} payout
   * @property {import('./config.js').SlotModeId} prevMode
   * @property {import('./config.js').SlotModeId} nextMode
   * @property {number} nextOdds
   * @property {SpinDramaType} dramaType
   */

  /** @type {number[]} */
  let currentReels = [3, 4, 1];
  /** @type {number[]} */
  let scrollOffsets = [3, 4, 1];
  /** @type {boolean[]} */
  let spinningFlags = [false, false, false];
  /** @type {boolean[]} */
  let reelStopping = [false, false, false];
  /** @type {number[]} */
  let reelTargetOffset = [3, 4, 1];
  /** @type {number[]} */
  let targetReels = [3, 4, 1];

  /** @type {SpinOutcomeKind} */
  let plannedOutcome = 'lose';
  let plannedSymbol = 1;
  let isReachSpin = false;
  let purpleFastWinStreak = 0;

  /** @type {SpinDramaType} */
  let spinDramaType = 'normal';
  /** @type {DramaTone} */
  let currentDramaTone = 'none';
  let currentDramaBanner = '';

  // 揺れ演出・激熱演出用の内部パラメータ
  let teaseStartSymbol = 1;
  let teaseDir = 1;
  let baseGekiatsuOffsets = [3, 4, 1];
  let gekiRevStart = [3, 4, 1];
  let gekiRevTarget = [1, 1, 1];
  /** @type {number[]} */
  let gekiOddSteps = [1, 9, 7];
  let gekiStepIdx = 0;
  /** @type {'shake'|'roll'} */
  let gekiStepSub = 'shake';
  let gekiRollFrom = 1;
  let gekiRollTo = 0;
  let dramaElapsedSec = 0;
  let dramaStage = 'reels'; // 'reels' | 'tease_pause' | 'tease_shake' | 'geki_shake' | 'geki_rev' | 'geki_step' | 'geki_final'

  /** @type {Array<{ kind: 'even'|'odd'|'seven'|'gekiatsu', dramaOverride?: SpinDramaType }>} */
  const forcedOutcomeQueue = [];

  let isSpinning = false;
  let spinElapsedSec = 0;
  let spinCooldownSec = 0;
  let postReachHoldTimerSec = 0;
  let reachSoundPlayedThisSpin = false;
  let stopScheduleSec = [0.65, 1.0, 1.35];

  /**
   * スロット関連SEを安全に再生する（テストスパイ対応で毎回参照）
   * @param {import('./audio.js').SeType} type
   */
  function playSlotSe(type) {
    const audio = GrowPusher.Audio;
    if (audio && typeof audio.playSe === 'function') {
      audio.playSe(type);
    }
  }

  function stopSlotSe(type) {
    const audio = GrowPusher.Audio;
    if (audio && typeof audio.stopSe === 'function') {
      audio.stopSe(type);
    }
  }

  /** @type {{
   *   onReelVisualUpdate?: (symbols: number[], offsets: number[], spinning: boolean[], visualState: SpinVisualState) => void,
   *   onStockChanged?: () => void,
   *   onSpinWin?: (ev: SpinWinEvent) => void,
   *   onSpinLose?: () => void
   * }} */
  let slotCallbacks = {};

  function init(callbacks) {
    slotCallbacks = callbacks || {};
    emitVisualUpdate();
  }

  /**
   * 紫ランクなどのスロット高速消化状態か判定する（高速時は長尺演出を省略）
   * @returns {boolean}
   */
  function isFastDigestMode() {
    const data = StateMod.getData();
    const passive = ConfigMod.getRankDef(data.ballRank).passive;
    return passive.slotSpeedMult > 1.0 || data.slotMode === 'neo_kakuhen';
  }

  /**
   * 1〜9の範囲でシンボルを循環正規化する
   * @param {number} n
   * @returns {number}
   */
  function wrapSymbol(n) {
    return ((((Math.floor(n) - 1) % 9) + 9) % 9) + 1;
  }

  function computeWinProbability() {
    const data = StateMod.getData();
    const sCfg = ConfigMod.CONFIG.slot;
    const passive = ConfigMod.getRankDef(data.ballRank).passive;
    let modeMult = 1.0;
    if (data.slotMode === 'neo_kakuhen') {
      modeMult = sCfg.neoKakuhenProbMult;
    } else if (data.slotMode === 'kakuhen') {
      modeMult = sCfg.kakuhenProbMult;
    }
    return Math.min(1.0, sCfg.baseWinProb * modeMult * passive.slotProbMult);
  }

  function addStockFromChucker() {
    const data = StateMod.getData();
    const passive = ConfigMod.getRankDef(data.ballRank).passive;
    const cap = passive.stockCap;

    let addCount = 1;
    if (passive.chuckerDoubleProb > 0 && Math.random() < passive.chuckerDoubleProb) {
      addCount = 2;
    }

    data.slotStock = Math.min(cap, data.slotStock + addCount);
    if (typeof StateMod.recordStatMax === 'function') {
      StateMod.recordStatMax('maxStockCount', data.slotStock);
    }
    StateMod.saveToStorage();
    if (slotCallbacks.onStockChanged) {
      slotCallbacks.onStockChanged();
    }
    return data.slotStock;
  }

  /**
   * 強制揃い・強制演出スピンを予約する
   * @param {'even'|'odd'|'seven'|'gekiatsu'|'lose'} kind
   * @param {SpinDramaType} [dramaOverride]
   */
  function queueForcedOutcome(kind, dramaOverride) {
    forcedOutcomeQueue.push({ kind: kind, dramaOverride: dramaOverride });
    if (!isSpinning && StateMod.runtime.phase === 'pusher') {
      spinCooldownSec = 0;
      startSpin({ consumeStock: false });
    }
  }

  /**
   * 激熱演出の最終出目（1/2で777、1/2で奇数1/3/5/9確変）を決定する
   */
  function buildGekiatsuResult() {
    const sCfg = ConfigMod.CONFIG.slot;
    if (Math.random() < 0.5) {
      return { kind: /** @type {SpinOutcomeKind} */ ('seven'), symbol: 7, reels: [7, 7, 7], reach: true, drama: /** @type {SpinDramaType} */ ('gekiatsu') };
    }
    const sym = sCfg.oddNonSevenSymbols[Math.floor(Math.random() * sCfg.oddNonSevenSymbols.length)] || 3;
    return { kind: /** @type {SpinOutcomeKind} */ ('odd'), symbol: sym, reels: [sym, sym, sym], reach: true, drama: /** @type {SpinDramaType} */ ('gekiatsu') };
  }

  /**
   * 今回の出目と演出タイプを決定する
   */
  function rollSpinResult() {
    const data = StateMod.getData();
    const fast = isFastDigestMode();

    if (forcedOutcomeQueue.length > 0) {
      const req = forcedOutcomeQueue.shift();
      if (req && req.kind === 'gekiatsu') {
        return buildGekiatsuResult();
      }
      if (req && req.kind === 'lose') {
        const d1 = randomSymbol();
        const offsetDir = Math.random() < 0.5 ? 1 : -1;
        const d3 = wrapSymbol(d1 + offsetDir);
        const requestedDrama = req.dramaOverride || 'tease_miss';
        return { kind: /** @type {SpinOutcomeKind} */ ('lose'), symbol: d1, reels: [d1, d1, d3], reach: true, drama: /** @type {SpinDramaType} */ (requestedDrama) };
      }
      const res = buildWinResultForKind(req ? req.kind : 'odd');
      const requestedDrama = req && req.dramaOverride ? req.dramaOverride : 'normal';
      return Object.assign(res, { drama: requestedDrama });
    }

    const winProb = computeWinProbability();
    const sCfg = ConfigMod.CONFIG.slot;
    const rankProbMult = ConfigMod.getRankDef(data.ballRank).passive.slotProbMult || 1;

    // 確変・ネオ確変中のNEO確変（777）：kakuhenNeoProb × ランク倍率（赤×3 / 金×4 / 虹×5）
    if (data.slotMode === 'kakuhen' || data.slotMode === 'neo_kakuhen') {
      const neoProb = Math.min(winProb, Math.max(0, (Number(sCfg.kakuhenNeoProb) || 0) * rankProbMult));
      const u = Math.random();
      if (u < neoProb) {
        if (!fast && Math.random() < 0.10) {
          return { kind: /** @type {SpinOutcomeKind} */ ('seven'), symbol: 7, reels: [7, 7, 7], reach: true, drama: /** @type {SpinDramaType} */ ('gekiatsu') };
        }
        const drama = !fast && Math.random() < 0.35 ? 'comeback_win' : 'normal';
        return Object.assign(buildWinResultForKind('seven'), { drama: /** @type {SpinDramaType} */ (drama) });
      }
      if (u < winProb) {
        const subR = Math.random();
        if (subR < 0.55) {
          if (!fast && Math.random() < 0.04) {
            return Object.assign(buildWinResultForKind('odd'), { drama: /** @type {SpinDramaType} */ ('gekiatsu') });
          }
          const drama = !fast && Math.random() < 0.35 ? 'comeback_win' : 'normal';
          return Object.assign(buildWinResultForKind('odd'), { drama: /** @type {SpinDramaType} */ (drama) });
        }
        const drama = !fast && Math.random() < 0.35 ? 'comeback_win' : 'normal';
        return Object.assign(buildWinResultForKind('even'), { drama: /** @type {SpinDramaType} */ (drama) });
      }
    } else {
      // 通常時のNEO確変（777）：normalNeoProb（初期0.1%）× ランク倍率
      // 通常時の確変（奇数）：normalOddProb（初期1.0%）× ランク倍率
      const normalNeoProb = Math.min(winProb, Math.max(0, (Number(sCfg.normalNeoProb) || 0) * rankProbMult));
      const normalOddProb = Math.max(0, (Number(sCfg.normalOddProb) || 0) * rankProbMult);
      const u = Math.random();
      if (u < normalNeoProb) {
        if (!fast && Math.random() < 0.10) {
          return { kind: /** @type {SpinOutcomeKind} */ ('seven'), symbol: 7, reels: [7, 7, 7], reach: true, drama: /** @type {SpinDramaType} */ ('gekiatsu') };
        }
        const drama = !fast && Math.random() < 0.35 ? 'comeback_win' : 'normal';
        return Object.assign(buildWinResultForKind('seven'), { drama: /** @type {SpinDramaType} */ (drama) });
      }
      if (u < Math.min(winProb, normalNeoProb + normalOddProb)) {
        if (!fast && Math.random() < 0.04) {
          return Object.assign(buildWinResultForKind('odd'), { drama: /** @type {SpinDramaType} */ ('gekiatsu') });
        }
        const drama = !fast && Math.random() < 0.35 ? 'comeback_win' : 'normal';
        return Object.assign(buildWinResultForKind('odd'), { drama: /** @type {SpinDramaType} */ (drama) });
      }
      if (u < winProb) {
        const drama = !fast && Math.random() < 0.35 ? 'comeback_win' : 'normal';
        return Object.assign(buildWinResultForKind('even'), { drama: /** @type {SpinDramaType} */ (drama) });
      }
    }

    // ハズレ（約35%でリーチ、非高速時のリーチハズレ約40%で意味深揺れ演出）
    const d1 = randomSymbol();
    if (Math.random() < 0.35) {
      const offsetDir = Math.random() < 0.5 ? 1 : -1;
      const d3 = wrapSymbol(d1 + offsetDir);
      const drama = !fast && Math.random() < 0.4 ? 'tease_miss' : 'normal';
      return { kind: /** @type {SpinOutcomeKind} */ ('lose'), symbol: d1, reels: [d1, d1, d3], reach: true, drama: /** @type {SpinDramaType} */ (drama) };
    }

    let d2 = randomSymbol();
    while (d2 === d1) {
      d2 = randomSymbol();
    }
    const d3 = randomSymbol();
    return { kind: /** @type {SpinOutcomeKind} */ ('lose'), symbol: d1, reels: [d1, d2, d3], reach: false, drama: /** @type {SpinDramaType} */ ('normal') };
  }

  function buildWinResultForKind(kind) {
    const sCfg = ConfigMod.CONFIG.slot;
    let sym = 7;
    if (kind === 'even') {
      sym = sCfg.evenSymbols[Math.floor(Math.random() * sCfg.evenSymbols.length)] || 2;
    } else if (kind === 'odd') {
      sym = sCfg.oddNonSevenSymbols[Math.floor(Math.random() * sCfg.oddNonSevenSymbols.length)] || 3;
    }
    return { kind: /** @type {SpinOutcomeKind} */ (kind), symbol: sym, reels: [sym, sym, sym], reach: true };
  }

  /**
   * スピンを1回開始する
   * @param {{ consumeStock?: boolean }} [options]
   */
  function startSpin(options) {
    const data = StateMod.getData();
    const consumeStock = !options || options.consumeStock !== false;

    if (consumeStock) {
      if (data.slotStock <= 0) {
        return;
      }
      data.slotStock -= 1;
      StateMod.saveToStorage();
    }

    const rolled = rollSpinResult();
    plannedOutcome = rolled.kind;
    plannedSymbol = rolled.symbol;
    targetReels = rolled.reels.slice();
    isReachSpin = rolled.reach;
    spinDramaType = rolled.drama;

    const sCfg = ConfigMod.CONFIG.slot;
    const passive = ConfigMod.getRankDef(data.ballRank).passive;
    const neoMult = data.slotMode === 'neo_kakuhen' ? sCfg.neoKakuhenSpeedMult : 1.0;
    const speedScale = Math.max(0.5, passive.slotSpeedMult * neoMult);
    const r1Stop = 1.60 / speedScale;
    const r2Stop = 2.15 / speedScale;
    const r3Base = 2.70 / speedScale;
    const reachExtraSec = isReachSpin && !isFastDigestMode() ? 2.55 : 0.0;

    stopScheduleSec = [
      r1Stop,
      r2Stop,
      r3Base + reachExtraSec
    ];

    isSpinning = true;
    spinElapsedSec = 0;
    dramaElapsedSec = 0;
    reachSoundPlayedThisSpin = false;
    reelStopping = [false, false, false];
    scrollOffsets = currentReels.slice();
    currentDramaTone = 'none';
    currentDramaBanner = '';

    if (spinDramaType === 'gekiatsu') {
      // 激熱演出：開始直後から1.2秒の小刻み揺れフェーズへ
      dramaStage = 'geki_shake';
      spinningFlags = [true, true, true];
      baseGekiatsuOffsets = currentReels.slice();
      gekiOddSteps = buildGekiatsuReverseOddSteps(plannedSymbol);
      gekiStepIdx = 0;
      gekiStepSub = 'shake';
      currentDramaTone = 'gekiatsu';
      currentDramaBanner = '🔥 激熱！？ 🔥';
    } else {
      dramaStage = 'reels';
      spinningFlags = [true, true, true];
      if (spinDramaType === 'comeback_win') {
        teaseDir = Math.random() < 0.5 ? 1 : -1;
        teaseStartSymbol = wrapSymbol(plannedSymbol + teaseDir);
      } else if (spinDramaType === 'tease_miss') {
        teaseStartSymbol = targetReels[2];
        teaseDir = teaseStartSymbol === wrapSymbol(targetReels[0] + 1) ? 1 : -1;
      }
    }

    if (slotCallbacks.onStockChanged) {
      slotCallbacks.onStockChanged();
    }
    playSlotSe('slot_start');
    emitVisualUpdate();
  }

  /**
   * 当選・モード遷移・ODDS更新を解決して終了する
   */
  function finishSpin() {
    stopSlotSe('slot_tease');
    const wasReachOrDrama = isReachSpin || spinDramaType !== 'normal';
    isSpinning = false;
    isReachSpin = false;
    currentDramaTone = 'none';
    currentDramaBanner = '';
    spinningFlags = [false, false, false];
    reelStopping = [false, false, false];
    currentReels = targetReels.slice();
    scrollOffsets = targetReels.slice();
    emitVisualUpdate();

    const data = StateMod.getData();
    const sCfg = ConfigMod.CONFIG.slot;
    const passive = ConfigMod.getRankDef(data.ballRank).passive;
    const neoMult = data.slotMode === 'neo_kakuhen' ? sCfg.neoKakuhenSpeedMult : 1.0;
    // 通常時は回転終了→次回転スタートまで2秒間の間をおく
    spinCooldownSec = isFastDigestMode()
      ? (0.45 / Math.max(1, passive.slotSpeedMult * neoMult))
      : 2.0;

    if (wasReachOrDrama) {
      const fast = isFastDigestMode();
      postReachHoldTimerSec = fast
        ? (plannedOutcome === 'lose' ? 0.25 : 0.45)
        : (plannedOutcome === 'lose' ? 0.65 : 1.20);
      spinCooldownSec = Math.max(spinCooldownSec, postReachHoldTimerSec + 0.15);
    } else {
      postReachHoldTimerSec = 0;
    }

    if (plannedOutcome === 'lose') {
      purpleFastWinStreak = 0;
      if (slotCallbacks.onSpinLose) {
        slotCallbacks.onSpinLose();
      }
      return;
    }

    const prevMode = data.slotMode;
    const isSeven = plannedOutcome === 'seven';
    const currentOdds = StateMod.getOddsForSlotMode(prevMode);
    const baseAmount = isSeven ? currentOdds * 3 : currentOdds;
    const payout = Math.round(baseAmount * passive.payoutOddsMult);

    if (typeof StateMod.recordStat === 'function') {
      StateMod.recordStat('slotHits', 1);
    }
    if (data.ballRank === 'purple') {
      purpleFastWinStreak += 1;
      if (typeof StateMod.recordStatMax === 'function') {
        StateMod.recordStatMax('purpleFastChainWins', purpleFastWinStreak);
      }
    } else {
      purpleFastWinStreak = 0;
    }

    if (plannedOutcome === 'seven') {
      data.slotMode = 'neo_kakuhen';
      if (prevMode !== 'neo_kakuhen' && typeof StateMod.recordStat === 'function') {
        StateMod.recordStat('neoModeEntries', 1);
      }
    } else if (plannedOutcome === 'odd') {
      data.slotMode = prevMode === 'neo_kakuhen' ? 'neo_kakuhen' : 'kakuhen';
      if (prevMode === 'normal' && typeof StateMod.recordStat === 'function') {
        StateMod.recordStat('oddModeEntries', 1);
      }
    } else if (plannedOutcome === 'even') {
      if (prevMode === 'neo_kakuhen') {
        data.slotMode = 'neo_kakuhen';
        if (typeof StateMod.recordStat === 'function') {
          StateMod.recordStat('neoEvenSurvived', 1);
        }
      } else {
        data.slotMode = 'normal';
      }
    }
    data.slotOdds = StateMod.getOddsForSlotMode(data.slotMode);

    StateMod.saveToStorage();

    if (slotCallbacks.onSpinWin) {
      slotCallbacks.onSpinWin({
        kind: plannedOutcome,
        symbol: plannedSymbol,
        payout: payout,
        prevMode: prevMode,
        nextMode: data.slotMode,
        nextOdds: data.slotOdds,
        dramaType: spinDramaType
      });
    }
  }

  function randomSymbol() {
    const list = ConfigMod.CONFIG.slot.symbols;
    return list[Math.floor(Math.random() * list.length)] || 1;
  }

  function isCurrentlyInReach() {
    return (
      isSpinning &&
      isReachSpin &&
      spinDramaType !== 'gekiatsu' &&
      !spinningFlags[0] &&
      !spinningFlags[1] &&
      spinningFlags[2] &&
      currentReels[0] === currentReels[1]
    );
  }

  /**
   * リーチ・意味深揺れ・激熱演出または直後の結果余韻表示中か判定する
   * （この間にボールが落下した場合、クルーン抽選をストックして演出終了後に開始する）
   * @returns {boolean}
   */
  function isReachPresentationActive() {
    if (postReachHoldTimerSec > 0) {
      return true;
    }
    if (!isSpinning) {
      return false;
    }
    return (
      spinDramaType === 'gekiatsu' ||
      dramaStage === 'tease_pause' ||
      dramaStage === 'tease_shake' ||
      isCurrentlyInReach()
    );
  }

  function emitVisualUpdate() {
    if (slotCallbacks.onReelVisualUpdate) {
      slotCallbacks.onReelVisualUpdate(
        currentReels.slice(),
        scrollOffsets.slice(),
        spinningFlags.slice(),
        {
          reachActive: isCurrentlyInReach() || dramaStage === 'tease_pause' || dramaStage === 'tease_shake',
          dramaTone: currentDramaTone,
          dramaBanner: currentDramaBanner
        }
      );
    }
  }

  /**
   * 激熱演出の逆回転奇数ステップ配列（9→7→5→3→1→9→7 の逆順で最終奇数へ到達）を生成する
   * @param {number} finalSym
   * @returns {number[]}
   */
  function buildGekiatsuReverseOddSteps(finalSym) {
    switch (finalSym) {
      case 7:
        return [1, 9, 7];
      case 5:
        return [1, 9, 7, 5];
      case 3:
        return [1, 9, 7, 5, 3];
      case 9:
        return [3, 1, 9];
      case 1:
        return [5, 3, 1];
      default:
        return [1, 9, 7];
    }
  }

  /**
   * 0〜1 の滑らかなイージング関数（cubic easeInOut）
   * @param {number} t
   * @returns {number}
   */
  function easeInOutCubic(t) {
    const x = Math.max(0, Math.min(1, t));
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  /**
   * 激熱4段階演出を更新する
   * ① geki_shake (1.2s): 上下に小刻み揺れ
   * ② geki_rev (1.4s): なめらかなイージング逆回転で最初の奇数へ揃う
   * ③ geki_step: 奇数で止まるたびに揺れ(0.55s) → 次の奇数へなめらかな逆回転(0.42s) or 確定
   * ④ geki_final (0.55s): 最終確定バナー表示後に払い出し
   * @param {number} dt
   */
  function updateGekiatsuDrama(dt) {
    dramaElapsedSec += dt;

    if (dramaStage === 'geki_shake') {
      currentDramaTone = 'gekiatsu';
      currentDramaBanner = '🔥 激熱！？ 🔥';
      const jitter = Math.sin(dramaElapsedSec * 52) * 0.14;
      for (let i = 0; i < 3; i += 1) {
        scrollOffsets[i] = baseGekiatsuOffsets[i] + jitter;
        currentReels[i] = wrapSymbol(Math.round(baseGekiatsuOffsets[i]));
      }
      if (dramaElapsedSec >= 1.2) {
        dramaStage = 'geki_rev';
        dramaElapsedSec = 0;
        playSlotSe('slot_reverse_start');
        const firstSym = gekiOddSteps[0] || 1;
        for (let i = 0; i < 3; i += 1) {
          const start = baseGekiatsuOffsets[i];
          const curMod = ((start % 9) + 9) % 9;
          const destMod = firstSym % 9;
          let backDist = (curMod - destMod + 9) % 9;
          while (backDist < 3.5) {
            backDist += 9;
          }
          gekiRevStart[i] = start;
          gekiRevTarget[i] = start - backDist;
        }
        currentDramaBanner = '⚡ 逆回転… ⚡';
      }
      emitVisualUpdate();
      return;
    }

    if (dramaStage === 'geki_rev') {
      currentDramaTone = 'gekiatsu';
      currentDramaBanner = '⚡ 逆回転… ⚡';
      const dur = 1.4;
      const p = Math.min(1, dramaElapsedSec / dur);
      const e = easeInOutCubic(p);
      for (let i = 0; i < 3; i += 1) {
        const val = gekiRevStart[i] + (gekiRevTarget[i] - gekiRevStart[i]) * e;
        scrollOffsets[i] = ((val % 9) + 9) % 9;
        currentReels[i] = wrapSymbol(Math.floor(scrollOffsets[i]));
      }
      if (dramaElapsedSec >= dur) {
        const firstSym = gekiOddSteps[0] || 1;
        dramaStage = 'geki_step';
        dramaElapsedSec = 0;
        gekiStepIdx = 0;
        gekiStepSub = 'shake';
        currentReels = [firstSym, firstSym, firstSym];
        scrollOffsets = [firstSym, firstSym, firstSym];
        playSlotSe('slot_reverse_stop');
        currentDramaBanner = firstSym === 7 ? '★ 7 7 7 …！？ ★' : '🔥 ' + firstSym + ' ' + firstSym + ' ' + firstSym + ' …！？ 🔥';
      }
      emitVisualUpdate();
      return;
    }

    if (dramaStage === 'geki_step') {
      currentDramaTone = 'gekiatsu';
      const curSym = gekiOddSteps[gekiStepIdx] || plannedSymbol;
      if (gekiStepSub === 'shake') {
        const shakeDur = 0.55;
        const p = Math.min(1, dramaElapsedSec / shakeDur);
        const shake = Math.sin(dramaElapsedSec * 36) * 0.16 * (1 - p);
        for (let i = 0; i < 3; i += 1) {
          scrollOffsets[i] = curSym + shake;
          currentReels[i] = curSym;
        }
        currentDramaBanner = curSym === 7 ? '★ 7 7 7 …！？ ★' : '🔥 ' + curSym + ' ' + curSym + ' ' + curSym + ' …！？ 🔥';
        if (dramaElapsedSec >= shakeDur) {
          dramaElapsedSec = 0;
          if (gekiStepIdx < gekiOddSteps.length - 1) {
            const nextSym = gekiOddSteps[gekiStepIdx + 1];
            const backStep = curSym === 1 && nextSym === 9 ? 1 : 2;
            gekiRollFrom = curSym;
            gekiRollTo = curSym - backStep;
            gekiStepSub = 'roll';
            currentDramaBanner = '⚡ まだ戻る…！ ⚡';
          } else {
            dramaStage = 'geki_final';
            currentReels = targetReels.slice();
            scrollOffsets = targetReels.slice();
          }
        }
      } else {
        const rollDur = 0.42;
        const p = Math.min(1, dramaElapsedSec / rollDur);
        const e = easeInOutCubic(p);
        const val = gekiRollFrom + (gekiRollTo - gekiRollFrom) * e;
        const wrapped = ((val % 9) + 9) % 9;
        for (let i = 0; i < 3; i += 1) {
          scrollOffsets[i] = wrapped;
          currentReels[i] = wrapSymbol(Math.floor(wrapped));
        }
        currentDramaBanner = '⚡ まだ戻る…！ ⚡';
        if (dramaElapsedSec >= rollDur) {
          gekiStepIdx += 1;
          const nextSym = gekiOddSteps[gekiStepIdx] || plannedSymbol;
          gekiStepSub = 'shake';
          dramaElapsedSec = 0;
          currentReels = [nextSym, nextSym, nextSym];
          scrollOffsets = [nextSym, nextSym, nextSym];
          playSlotSe('slot_reverse_stop');
          currentDramaBanner = nextSym === 7 ? '★ 7 7 7 …！？ ★' : '🔥 ' + nextSym + ' ' + nextSym + ' ' + nextSym + ' …！？ 🔥';
        }
      }
      emitVisualUpdate();
      return;
    }

    // geki_final: 最終確定バナー表示後に払い出し
    currentDramaTone = 'gekiatsu';
    currentReels = targetReels.slice();
    scrollOffsets = targetReels.slice();
    currentDramaBanner = plannedOutcome === 'seven' ? '★ 7 7 7 降臨！！ ★' : '◆ ' + plannedSymbol + ' ' + plannedSymbol + ' ' + plannedSymbol + ' 確変確定！ ◆';
    emitVisualUpdate();

    if (dramaElapsedSec >= 0.55) {
      finishSpin();
    }
  }

  /**
   * リーチ後の意味深揺れ（ハズレ／復活当選）を更新する
   * @param {number} dt
   */
  function updateTeaseShakeDrama(dt) {
    dramaElapsedSec += dt;
    const isComeback = spinDramaType === 'comeback_win';

    if (dramaStage === 'tease_pause') {
      currentReels[2] = teaseStartSymbol;
      scrollOffsets[2] = teaseStartSymbol;
      currentDramaTone = 'reach';
      currentDramaBanner = '⚡ リーチ！ ⚡';
      if (dramaElapsedSec >= 0.35) {
        dramaStage = 'tease_shake';
        dramaElapsedSec = 0;
        playSlotSe('slot_tease');
        currentDramaTone = 'tease';
        currentDramaBanner = 'おっと！？ まだだ！！';
      }
      emitVisualUpdate();
      return;
    }

    const shakeDur = 4.0;
    const p = Math.min(1, dramaElapsedSec / shakeDur);
    // 経過時間ベースで上下に意味深に揺らす波形（4秒間テンポよく持続）
    const wave = Math.sin(dramaElapsedSec * Math.PI * 4.4) * 0.44 * (1 - p * 0.25);

    if (isComeback) {
      // 終盤（最後の約0.72秒）にかけてハズレ図柄から当たり図柄へ滑らかに引き寄せ
      const pull = Math.max(0, (p - 0.82) / 0.18);
      const offsetToWin = -teaseDir * pull;
      scrollOffsets[2] = teaseStartSymbol + offsetToWin + wave * (1 - pull);
      currentReels[2] = p > 0.84 ? plannedSymbol : teaseStartSymbol;
      currentDramaBanner = p > 0.84 ? '来たーーっ！！' : 'おっと！？ まだだ！！';
    } else {
      const missFade = p > 0.85 ? (1 - p) / 0.15 : (1 - p * 0.2);
      scrollOffsets[2] = teaseStartSymbol + Math.sin(dramaElapsedSec * Math.PI * 4.4) * 0.44 * missFade;
      currentReels[2] = teaseStartSymbol;
      currentDramaBanner = 'おっと！？ まだだ！！';
    }

    currentDramaTone = 'tease';
    emitVisualUpdate();

    if (dramaElapsedSec >= shakeDur) {
      finishSpin();
    }
  }

  /**
   * 毎フレーム更新
   * @param {number} rawDt
   */
  function update(rawDt) {
    if (StateMod.runtime.phase !== 'pusher' || StateMod.runtime.pusherPaused) {
      postReachHoldTimerSec = 0;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!isSpinning) {
      if (postReachHoldTimerSec > 0) {
        postReachHoldTimerSec = Math.max(0, postReachHoldTimerSec - dt);
        if (spinCooldownSec > 0) {
          spinCooldownSec = Math.max(0, spinCooldownSec - dt);
        }
        return;
      }
      if (
        GrowPusher.KruunJpc &&
        typeof GrowPusher.KruunJpc.hasStockedKruun === 'function' &&
        GrowPusher.KruunJpc.hasStockedKruun()
      ) {
        return;
      }
      // JP払い出し中はスロットを回さず保留を維持し、払い出し完了後に通常通り再開する
      if (
        GrowPusher.PhysicsPusher &&
        typeof GrowPusher.PhysicsPusher.getActiveJpPayoutKind === 'function' &&
        GrowPusher.PhysicsPusher.getActiveJpPayoutKind()
      ) {
        return;
      }
      if (spinCooldownSec > 0) {
        spinCooldownSec = Math.max(0, spinCooldownSec - dt);
        return;
      }
      if (forcedOutcomeQueue.length > 0) {
        startSpin({ consumeStock: false });
      } else if (StateMod.getData().slotStock > 0) {
        startSpin({ consumeStock: true });
      }
      return;
    }

    if (dramaStage === 'geki_shake' || dramaStage === 'geki_rev' || dramaStage === 'geki_step' || dramaStage === 'geki_final') {
      updateGekiatsuDrama(dt);
      return;
    }

    if (dramaStage === 'tease_pause' || dramaStage === 'tease_shake') {
      updateTeaseShakeDrama(dt);
      return;
    }

    // 通常リール回転フェーズ
    spinElapsedSec += dt;
    const data = StateMod.getData();
    const sCfg = ConfigMod.CONFIG.slot;
    const passive = ConfigMod.getRankDef(data.ballRank).passive;
    const neoMult = data.slotMode === 'neo_kakuhen' ? sCfg.neoKakuhenSpeedMult : 1.0;
    const scrollRate = 11.5 * passive.slotSpeedMult * neoMult;

    let anyStillSpinning = false;
    for (let i = 0; i < 3; i += 1) {
      if (!spinningFlags[i]) {
        continue;
      }

      const destSym =
        i === 2 && (spinDramaType === 'tease_miss' || spinDramaType === 'comeback_win')
          ? teaseStartSymbol
          : targetReels[i];

      // 停止予定時刻に到達したら、ワープさせず前方で最も近い destSym まで連続スクロール着地へ移行
      if (!reelStopping[i] && spinElapsedSec >= stopScheduleSec[i]) {
        reelStopping[i] = true;
        const curr = scrollOffsets[i];
        const curMod = ((curr % 9) + 9) % 9;
        const destMod = destSym % 9;
        let delta = (destMod - curMod + 9) % 9;
        if (delta < 0.08) {
          delta += 9;
        }
        reelTargetOffset[i] = curr + delta;
      }

      if (reelStopping[i]) {
        const remaining = reelTargetOffset[i] - scrollOffsets[i];
        let stopRate = scrollRate;
        if (remaining < 1.2) {
          stopRate = Math.max(2.8, scrollRate * (remaining / 1.2));
        }
        const nextOff = scrollOffsets[i] + stopRate * dt;
        if (nextOff >= reelTargetOffset[i]) {
          spinningFlags[i] = false;
          reelStopping[i] = false;
          currentReels[i] = destSym;
          scrollOffsets[i] = destSym;
          playSlotSe('slot_stop');

          if (i === 1 && isReachSpin && !isFastDigestMode()) {
            // リーチ時は2リール目停止から約3秒（着地移動込み）後に3リール目を停止開始
            stopScheduleSec[2] = spinElapsedSec + 2.55;
          }

          if (i === 2 && (spinDramaType === 'tease_miss' || spinDramaType === 'comeback_win')) {
            dramaStage = 'tease_pause';
            dramaElapsedSec = 0;
            emitVisualUpdate();
            return;
          }
        } else {
          scrollOffsets[i] = nextOff;
          currentReels[i] = wrapSymbol(Math.floor(nextOff));
          anyStillSpinning = true;
        }
      } else {
        scrollOffsets[i] = (scrollOffsets[i] + scrollRate * dt) % 9;
        currentReels[i] = wrapSymbol(Math.floor(scrollOffsets[i]));
        anyStillSpinning = true;
      }
    }

    if (isCurrentlyInReach()) {
      currentDramaTone = 'reach';
      currentDramaBanner = '⚡ リーチ！ ⚡';
      if (!reachSoundPlayedThisSpin) {
        reachSoundPlayedThisSpin = true;
        playSlotSe('slot_reach');
      }
    } else {
      currentDramaTone = 'none';
      currentDramaBanner = '';
    }

    emitVisualUpdate();

    if (!anyStillSpinning) {
      finishSpin();
    }
  }

  GrowPusher.Slot = {
    init: init,
    addStockFromChucker: addStockFromChucker,
    queueForcedOutcome: queueForcedOutcome,
    computeWinProbability: computeWinProbability,
    isFastDigestMode: isFastDigestMode,
    getCurrentReels: function getReels() { return currentReels.slice(); },
    getScrollOffsets: function getOffsets() { return scrollOffsets.slice(); },
    getSpinningFlags: function getSpinning() { return spinningFlags.slice(); },
    getDramaStage: function getDramaStage() { return dramaStage; },
    getDramaBanner: function getDramaBanner() { return currentDramaBanner; },
    isSpinning: function getIsSpinning() { return isSpinning; },
    isCurrentlyInReach: isCurrentlyInReach,
    isReachPresentationActive: isReachPresentationActive,
    update: update
  };
})(window);
