// @ts-check
/**
 * @file config.js
 * @description ゲーム全体の定数・物理パラメータ・確率テーブル・アセットパスを一元管理する設定モジュール
 */

(function initConfigModule(global) {
  'use strict';

  const GrowPusher = (global.GrowPusher = global.GrowPusher || {});

  /**
   * @typedef {'white'|'blue'|'yellow'|'purple'|'green'|'red'|'gold'|'rainbow'} RankId
   */

  /**
   * @typedef {'normal'|'blink'|'yawn'|'evolve'|'shock'|'brave'} ExpressionId
   */

  /**
   * @typedef {'normal'|'kakuhen'|'neo_kakuhen'} SlotModeId
   */

  /**
   * @typedef {Object} RankPassiveConfig
   * @property {number} jpGainMult JP増加量倍率
   * @property {number} payoutOddsMult スロット払い出しオッズ倍率
   * @property {number} slotProbMult スロット当選確率倍率
   * @property {number} stockCap スロット保留上限数
   * @property {number} slotSpeedMult スロット回転速度倍率
   * @property {number} chuckerDoubleProb チャッカー通過時に保留が+2になる確率(0〜1)
   * @property {number} medalInsertWinEvery N枚投入ごとに1WIN付与(0なら無効)
   * @property {boolean} grantSpOnReach 到達(進化)した瞬間にSPアイテムを付与するか
   */

  /**
   * @typedef {Object} RankDefinition
   * @property {RankId} id ランク識別子
   * @property {number} index 0〜7の段階インデックス
   * @property {string} label 日本語表示名
   * @property {string} sphereHex 3Dベース球体カラー
   * @property {string} sphereEmissive 3D球体の発光補助色
   * @property {string} badgeBg UIバッジ背景色
   * @property {string} badgeText UIバッジ文字色
   * @property {number} bonusMedals ランクアップ到達時のボーナス枚数
   * @property {boolean} bonusSpItem ランクアップ到達時のSPアイテム報酬有無
   * @property {string} passiveDesc パッシブ恩恵の説明文
   * @property {RankPassiveConfig} passive パッシブ性能値（現在ランク固有・非累積）
   */

  /** @type {readonly RankId[]} */
  const RANK_ORDER = Object.freeze([
    'white',
    'blue',
    'yellow',
    'purple',
    'green',
    'red',
    'gold',
    'rainbow'
  ]);

  /** @type {Record<RankId, RankDefinition>} */
  const RANKS = Object.freeze({
    white: {
      id: 'white',
      index: 0,
      label: '白',
      sphereHex: '#fffdf9',
      sphereEmissive: '#e8e4dc',
      badgeBg: '#ffffff',
      badgeText: '#5a5365',
      bonusMedals: 0,
      bonusSpItem: false,
      passiveDesc: 'なし（初期状態）',
      passive: {
        jpGainMult: 1,
        payoutOddsMult: 1,
        slotProbMult: 1,
        stockCap: 8,
        slotSpeedMult: 1.0,
        chuckerDoubleProb: 0,
        medalInsertWinEvery: 0,
        grantSpOnReach: false
      }
    },
    blue: {
      id: 'blue',
      index: 1,
      label: '青',
      sphereHex: '#9bd8ff',
      sphereEmissive: '#3a88c9',
      badgeBg: '#d8f0ff',
      badgeText: '#1c5d8a',
      bonusMedals: 5,
      bonusSpItem: false,
      passiveDesc: 'JPオッズ増加倍増（×2）',
      passive: {
        jpGainMult: 2,
        payoutOddsMult: 1,
        slotProbMult: 1,
        stockCap: 8,
        slotSpeedMult: 1.0,
        chuckerDoubleProb: 0,
        medalInsertWinEvery: 0,
        grantSpOnReach: false
      }
    },
    yellow: {
      id: 'yellow',
      index: 2,
      label: '黄',
      sphereHex: '#ffe46b',
      sphereEmissive: '#d19b15',
      badgeBg: '#fff5bf',
      badgeText: '#7c5800',
      bonusMedals: 10,
      bonusSpItem: false,
      passiveDesc: '払い出しオッズ2倍',
      passive: {
        jpGainMult: 1,
        payoutOddsMult: 2,
        slotProbMult: 1,
        stockCap: 8,
        slotSpeedMult: 1.0,
        chuckerDoubleProb: 0,
        medalInsertWinEvery: 0,
        grantSpOnReach: false
      }
    },
    purple: {
      id: 'purple',
      index: 3,
      label: '紫',
      sphereHex: '#c59bff',
      sphereEmissive: '#6e3ab8',
      badgeBg: '#eedfff',
      badgeText: '#572796',
      bonusMedals: 15,
      bonusSpItem: false,
      passiveDesc: '保留上限16個(紫点灯)・回転2倍速・保留効率1.5倍',
      passive: {
        jpGainMult: 1,
        payoutOddsMult: 1,
        slotProbMult: 1,
        stockCap: 16,
        slotSpeedMult: 2.0,
        chuckerDoubleProb: 0.5,
        medalInsertWinEvery: 0,
        grantSpOnReach: false
      }
    },
    green: {
      id: 'green',
      index: 4,
      label: '緑',
      sphereHex: '#8ce8a8',
      sphereEmissive: '#2e9d57',
      badgeBg: '#d7fbe3',
      badgeText: '#1c6b39',
      bonusMedals: 25,
      bonusSpItem: false,
      passiveDesc: 'メダル4枚投入ごとに1WIN',
      passive: {
        jpGainMult: 1,
        payoutOddsMult: 1,
        slotProbMult: 1,
        stockCap: 8,
        slotSpeedMult: 1.0,
        chuckerDoubleProb: 0,
        medalInsertWinEvery: 4,
        grantSpOnReach: false
      }
    },
    red: {
      id: 'red',
      index: 5,
      label: '赤',
      sphereHex: '#ff8888',
      sphereEmissive: '#c43131',
      badgeBg: '#ffe0e0',
      badgeText: '#911f1f',
      bonusMedals: 50,
      bonusSpItem: false,
      passiveDesc: 'スロット当選確率2倍',
      passive: {
        jpGainMult: 1,
        payoutOddsMult: 1,
        slotProbMult: 2,
        stockCap: 8,
        slotSpeedMult: 1.0,
        chuckerDoubleProb: 0,
        medalInsertWinEvery: 0,
        grantSpOnReach: false
      }
    },
    gold: {
      id: 'gold',
      index: 6,
      label: '金',
      sphereHex: '#ffd24c',
      sphereEmissive: '#b87d00',
      badgeBg: '#ffeaa0',
      badgeText: '#754d00',
      bonusMedals: 100,
      bonusSpItem: false,
      passiveDesc: 'スロット当選確率3倍＆払い出しオッズ4倍',
      passive: {
        jpGainMult: 1,
        payoutOddsMult: 4,
        slotProbMult: 3,
        stockCap: 8,
        slotSpeedMult: 1.0,
        chuckerDoubleProb: 0,
        medalInsertWinEvery: 0,
        grantSpOnReach: false
      }
    },
    rainbow: {
      id: 'rainbow',
      index: 7,
      label: '虹',
      sphereHex: '#ffb5e8',
      sphereEmissive: '#7b68ee',
      badgeBg: 'linear-gradient(90deg, #ffd1dc, #fff3b0, #c4faf8, #e2c6ff)',
      badgeText: '#4c2875',
      bonusMedals: 0,
      bonusSpItem: true,
      passiveDesc: '進化時SPアイテム付与＆当選確率4倍＆払い出しオッズ5倍',
      passive: {
        jpGainMult: 1,
        payoutOddsMult: 5,
        slotProbMult: 4,
        stockCap: 8,
        slotSpeedMult: 1.0,
        chuckerDoubleProb: 0,
        medalInsertWinEvery: 0,
        grantSpOnReach: true
      }
    }
  });

  /**
   * ランクアップクルーンの各ランク基本8枠（黄〜虹など対角同種配置用・互換維持）
   */
  const KRUUN_BASE8_TABLES = Object.freeze({
    white: ['RANK_UP', 'RANK_UP', 'RANK_UP', 'WIN_10', 'RANK_UP', 'RANK_UP', 'RANK_UP_2', 'RANK_UP'],
    blue: ['RANK_UP', 'RANK_UP', 'WIN_20', 'RANK_UP', 'RANK_UP_2', 'RANK_UP', 'WIN_20', 'RANK_UP'],
    yellow: ['RANK_UP', 'WIN_30', 'RANK_UP', 'WIN_30', 'RANK_UP_2', 'RANK_UP', 'WIN_30', 'RANK_UP'],
    purple: ['RANK_UP', 'WIN_50', 'RANK_UP', 'WIN_50', 'RANK_UP_2', 'WIN_50', 'RANK_UP', 'WIN_50'],
    green: ['RANK_UP', 'WIN_100', 'GROW_JPC', 'WIN_100', 'RANK_UP_2', 'WIN_100', 'RANK_UP', 'WIN_100'],
    red: ['RANK_UP', 'WIN_150', 'GROW_JPC', 'WIN_150', 'ITEM_1', 'WIN_150', 'GROW_JPC', 'RANK_UP'],
    gold: ['RANK_UP', 'WIN_200', 'GROW_JPC', 'WIN_200', 'ITEM_2', 'GROW_JPC', 'WIN_200', 'GROW_JPC'],
    rainbow: ['RAINBOW_JPC', 'WIN_500', 'GROW_JPC', 'WIN_500', 'ITEM_3', 'GROW_JPC', 'WIN_500', 'GROW_JPC']
  });

  /**
   * ランクアップクルーンの各ランク外周16マス構成
   * - 白：ランクUP×10、ランクUP×2 ×3、ランクUP×3 ×1、10win×2
   * - 青：ランクUP×9、ランクUP×2 ×2、ランクUP×3 ×1、20win×4
   * - 黄：ランクUP×8、ランクUP×2 ×2、30win×6
   * - 紫：ランクUP×6、ランクUP×2 ×2、50win×8
   * - 緑：ランクUP×4、ランクUP×2 ×2、100win×8、グロウJPC×2
   */
  const KRUUN_16_TABLES = Object.freeze({
    white: Object.freeze([
      'RANK_UP', 'RANK_UP_2', 'RANK_UP', 'WIN_10',
      'RANK_UP', 'RANK_UP', 'RANK_UP_2', 'RANK_UP',
      'RANK_UP_3', 'RANK_UP', 'RANK_UP', 'WIN_10',
      'RANK_UP', 'RANK_UP_2', 'RANK_UP', 'RANK_UP'
    ]),
    blue: Object.freeze([
      'RANK_UP', 'RANK_UP', 'WIN_20', 'RANK_UP',
      'RANK_UP_2', 'RANK_UP', 'WIN_20', 'RANK_UP',
      'RANK_UP_3', 'RANK_UP', 'WIN_20', 'RANK_UP',
      'RANK_UP_2', 'RANK_UP', 'WIN_20', 'RANK_UP'
    ]),
    yellow: Object.freeze(KRUUN_BASE8_TABLES.yellow.concat(KRUUN_BASE8_TABLES.yellow)),
    purple: Object.freeze(KRUUN_BASE8_TABLES.purple.concat(KRUUN_BASE8_TABLES.purple)),
    green: Object.freeze(KRUUN_BASE8_TABLES.green.concat(KRUUN_BASE8_TABLES.green)),
    red: Object.freeze(KRUUN_BASE8_TABLES.red.concat(KRUUN_BASE8_TABLES.red)),
    gold: Object.freeze(KRUUN_BASE8_TABLES.gold.concat(KRUUN_BASE8_TABLES.gold)),
    rainbow: Object.freeze(KRUUN_BASE8_TABLES.rainbow.concat(KRUUN_BASE8_TABLES.rainbow))
  });

  /**
   * デフォルト設定値（旧マップ探索式キーとは完全分離して調整・リセット可能）
   */
  const DEFAULT_CONFIG = {
    storage: {
      saveKey: 'growPusher_saveData_v1',
      configKey: 'growPusher_customConfig_v1'
    },

    assets: {
      referenceImages: {
        pusher: './image/pusher.png',
        kruun: './image/kruun.jpg',
        growJpc: './image/grow_jpc.jpg'
      },
      roughFaceImages: {
        white: './image/white.jpg',
        blue: './image/blue.jpg',
        yellow: './image/yellow.jpg',
        purple: './image/purple.jpg',
        green: './image/green.jpg',
        red: './image/red.jpg',
        gold: './image/gold.jpg',
        rainbow: './image/rainbow.jpg'
      },
      /**
       * 本番差し替え用の透過PNGパスマップ（未指定 null 時はラフ忠実再現CanvasTextureを使用）
       * @type {Record<RankId, null | string | Partial<Record<ExpressionId, string>>>}
       */
      faceSpriteOverrides: {
        white: null,
        blue: null,
        yellow: null,
        purple: null,
        green: null,
        red: null,
        gold: null,
        rainbow: null
      },
      audioExtensions: ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.webm'],
      audioFolders: {
        bgm_white: './audio/bgm/white/',
        bgm_blue: './audio/bgm/blue/',
        bgm_yellow: './audio/bgm/yellow/',
        bgm_purple: './audio/bgm/purple/',
        bgm_green: './audio/bgm/green/',
        bgm_red: './audio/bgm/red/',
        bgm_gold: './audio/bgm/gold/',
        bgm_rainbow: './audio/bgm/rainbow/',
        bgm_kruun: './audio/bgm/kruun/',
        bgm_jpc: './audio/bgm/jpc/',
        bgm_rainbow_jpc: './audio/bgm/rainbow_jpc/',
        bgm_grow_jp_payout: './audio/bgm/grow_jp_payout/',
        bgm_rainbow_jp_payout: './audio/bgm/rainbow_jp_payout/',
        se_medal: './audio/se/medal/',
        se_payout: './audio/se/payout/',
        se_win: './audio/se/win/',
        se_lottery_win: './audio/se/lottery_win/',
        se_rainbow_jpc_win: './audio/se/rainbow_jpc_win/',
        se_slot_win: './audio/se/slot_win/',
        se_slot_start: './audio/se/slot_start/',
        se_slot_stop: './audio/se/slot_stop/',
        se_slot_reach: './audio/se/slot_reach/',
        se_slot_tease: './audio/se/slot_tease/',
        se_slot_reverse_start: './audio/se/slot_reverse_start/',
        se_slot_reverse_stop: './audio/se/slot_reverse_stop/',
        se_chucker: './audio/se/chucker/',
        se_kruun_chucker: './audio/se/kruun_chucker/',
        se_jpc_pole: './audio/se/jpc_pole/',
        se_evolve: './audio/se/evolve/',
        se_reset: './audio/se/reset/',
        se_jp: './audio/se/jp/'
      },
      audioFiles: {
        bgmNormal: './audio/bgm_normal.mp3',
        bgmKruun: './audio/bgm_kruun.mp3',
        bgmJpc: './audio/bgm_jpc.mp3',
        seMedal: './audio/se_medal.mp3',
        seWin: './audio/se_win.mp3',
        seChucker: './audio/se_chucker.mp3',
        seEvolve: './audio/se_evolve.mp3',
        seReset: './audio/se_reset.mp3',
        seJp: './audio/se_jp.mp3'
      }
    },

    game: {
      initialMedals: 300,
      initialFieldMedals: 96,
      defaultBallNames: ['たまお', 'たまこ'],
      defaultAutoBurstCount: 5,
      minAutoBurstCount: 1,
      maxAutoBurstCount: 10,
      jpAlternateDisplaySec: 3.2,
      modalAutoDismissSec: 25
    },

    physics: {
      physicsPresetVersion: 12,
      fixedTimeStep: 1 / 60,
      maxSubSteps: 3,
      maxDeltaSec: 0.05,
      gravityY: -32.0,
      pusherTiltDegrees: 2.0,
      pusherSpeed: 1.2,
      pusherAmplitude: 1.48,
      pusherBaseZ: -2.6,
      frontSlopeHeight: 0.1,
      chackerSizePercent: 80,
      sideHoleSizePercent: 55,
      sideHoleHeight: 0.4,
      stageFriction: 0.001,
      coinFriction: 0.00005,
      pusherFriction: 0.005,
      stageRestitution: 0.2,
      coinRestitution: 0.15,
      pusherRestitution: 0.1,
      medalRadius: 0.68,
      medalThickness: 0.18,
      medalMass: 1.0,
      maxActiveMedals: 600,
      ballRadius: 0.86,
      ballMass: 12.0,
      ballFriction: 0.32,
      ballRestitution: 0.2,
      ballStallNudgeSec: 18.0
    },

    jp: {
      growInitial: 1000,
      growGainPerMedal: 0.2,
      growMax: 5000,
      rainbowInitial: 5000,
      rainbowGainPerMedal: 1.0,
      rainbowMax: 50000
    },

    slot: {
      slotPresetVersion: 6,
      symbols: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      evenSymbols: [2, 4, 6, 8],
      oddNonSevenSymbols: [1, 3, 5, 9],
      sevenSymbol: 7,
      baseWinProb: 0.14,
      normalOddProb: 0.01,
      normalNeoProb: 0.001,
      kakuhenNeoProb: 0.003,
      kakuhenProbMult: 2.0,
      neoKakuhenProbMult: 2.0,
      neoKakuhenSpeedMult: 1.5,
      spinDurationSec: 1.35,
      initialOdds: 15,
      kakuhenOdds: 20,
      neoKakuhenOdds: 30,
      oddsStreakStep: 5,
      maxOdds: 100
    },

    jpc: {
      growCheckerHoldSec: 3.0,
      growDiscRotationSec: 8.0,
      growPoleRadius: 0.42,
      growPoleRestitution: 0.98,
      growPoleJitterRad: 0.42,
      growPoleCounterSpinBiasRad: -0.22,
      growStages: [
        ['WIN_100', 'UP', 'WIN_100', 'UP'],
        ['WIN_200', 'UP', 'WIN_200', 'UP'],
        ['ITEM_CHANCE', 'GROW_JP', 'ITEM_CHANCE', 'GROW_JP']
      ],
      growDoubleUp: {
        enabled: true,
        repeatable: true,
        checkerHoldSec: 3.0,
        sectors: [
          'SUCCESS_2X',
          'FAIL',
          'SUCCESS_2X',
          'FAIL',
          'GREAT_3X',
          'FAIL',
          'SUCCESS_2X',
          'FAIL'
        ]
      },
      rainbowAllowTilt: true,
      rainbowAllowDoubleUp: false,
      rainbowBase8: [
        'WIN_500',
        'WIN_1000',
        'WIN_500',
        'WIN_2000',
        'WIN_500',
        'WIN_1000',
        'SP_ITEM_CHANCE',
        'RAINBOW_JP'
      ]
    },

    inventory: {
      initialCapacity: 5,
      firstExpandCost: 500,
      expandCostStep: 100,
      overflowMedalNormal: 50,
      overflowMedalSp: 300,
      rarityWeights: {
        common: 0.7,
        rare: 0.25,
        super_rare: 0.05
      }
    },

    debug: {
      unlockSequence: ['medal', 'trophy', 'r3', 'r2', 'r1'],
      sequenceTimeoutMs: 6000
    }
  };

  /**
   * オブジェクトのディープクローンを作成する
   * @template T
   * @param {T} source
   * @returns {T}
   */
  function cloneDeep(source) {
    return JSON.parse(JSON.stringify(source));
  }

  /** @type {typeof DEFAULT_CONFIG} */
  const CONFIG = cloneDeep(DEFAULT_CONFIG);

  /**
   * カスタム設定をCONFIGへ安全にマージする
   * @param {Record<string, any>} target
   * @param {Record<string, any>} patch
   */
  function mergeConfigObject(target, patch) {
    if (!patch || typeof patch !== 'object') {
      return;
    }
    Object.keys(patch).forEach(function applyKey(key) {
      if (!(key in target)) {
        return;
      }
      const nextVal = patch[key];
      const curVal = target[key];
      if (
        curVal &&
        typeof curVal === 'object' &&
        !Array.isArray(curVal) &&
        nextVal &&
        typeof nextVal === 'object' &&
        !Array.isArray(nextVal)
      ) {
        mergeConfigObject(curVal, nextVal);
      } else {
        target[key] = nextVal;
      }
    });
  }

  /**
   * CONFIGを初期デフォルト値へリセットする
   */
  function resetConfigToDefault() {
    const fresh = cloneDeep(DEFAULT_CONFIG);
    mergeConfigObject(CONFIG, fresh);
  }

  /**
   * 指定ランクの定義を取得する
   * @param {RankId} rankId
   * @returns {RankDefinition}
   */
  function getRankDef(rankId) {
    return RANKS[rankId] || RANKS.white;
  }

  /**
   * 現在ランクから指定段階アップした到達先ランクIDを返す
   * @param {RankId} currentRankId
   * @param {number} stepCount
   * @returns {RankId}
   */
  function getNextRankId(currentRankId, stepCount) {
    const current = getRankDef(currentRankId);
    const nextIndex = Math.max(0, Math.min(RANK_ORDER.length - 1, current.index + stepCount));
    return RANK_ORDER[nextIndex];
  }

  GrowPusher.Config = {
    RANK_ORDER: RANK_ORDER,
    RANKS: RANKS,
    KRUUN_BASE8_TABLES: KRUUN_BASE8_TABLES,
    KRUUN_16_TABLES: KRUUN_16_TABLES,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    CONFIG: CONFIG,
    cloneDeep: cloneDeep,
    mergeConfigObject: mergeConfigObject,
    resetConfigToDefault: resetConfigToDefault,
    getRankDef: getRankDef,
    getNextRankId: getNextRankId
  };
})(window);
