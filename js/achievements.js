// @ts-check
/**
 * @file achievements.js
 * @description 実績システム全50個（通常24個 / 育成・抽選26個）。未達成項目はUI上で伏字表示する。
 *              保存先は State モジュール経由で growPusher_saveData_v1 に完全分離。
 */

(function initAchievementsModule(global) {
  'use strict';

  const GrowPusher = (global.GrowPusher = global.GrowPusher || {});
  const StateMod = GrowPusher.State;

  /**
   * @typedef {'normal' | 'growth'} AchievementCategory
   * @typedef {{
   *   id: string,
   *   category: AchievementCategory,
   *   title: string,
   *   desc: string,
   *   check: (stats: Record<string, any>) => boolean
   * }} AchievementDef
   */

  const MASKED_TITLE = '？？？？？？';
  const MASKED_DESC = '実績が達成されるまで中身はわかりません';
  const CHECK_INTERVAL_SEC = 0.5;

  /** @type {readonly AchievementDef[]} */
  const ACHIEVEMENTS = Object.freeze([
    // ---------- 通常カテゴリ (24個) ----------
    { id: 'n_drop_10', category: 'normal', title: 'はじめの一歩', desc: 'メダルを累計10枚投入する', check: (s) => (s.totalDroppedMedals || 0) >= 10 },
    { id: 'n_drop_500', category: 'normal', title: 'コインシューター', desc: 'メダルを累計500枚投入する', check: (s) => (s.totalDroppedMedals || 0) >= 500 },
    { id: 'n_drop_5000', category: 'normal', title: 'メダル大富豪', desc: 'メダルを累計5,000枚投入する', check: (s) => (s.totalDroppedMedals || 0) >= 5000 },
    { id: 'n_credit_1000', category: 'normal', title: '小金持ち', desc: '所持メダルが1,000枚を超える', check: (s) => (s.maxCredits || 0) >= 1000 },
    { id: 'n_credit_5000', category: 'normal', title: '成金', desc: '所持メダルが5,000枚を超える', check: (s) => (s.maxCredits || 0) >= 5000 },
    { id: 'n_credit_10000', category: 'normal', title: '1枚160円レートで売れねえかなあ', desc: '所持メダルが10,000枚を超える', check: (s) => (s.maxCredits || 0) >= 10000 },
    { id: 'n_refill_1', category: 'normal', title: '起死回生の補給', desc: 'メダルが少ない時（50枚未満）に無料補給を利用する', check: (s) => (s.refillCount || 0) >= 1 },
    { id: 'n_green_50', category: 'normal', title: '緑の恩恵', desc: '緑パッシブ（4枚で1WIN）で累計50WIN獲得する', check: (s) => (s.greenPassiveWins || 0) >= 50 },
    { id: 'n_slot_hit_1', category: 'normal', title: '初当たり', desc: '3リールスロットで揃える', check: (s) => (s.slotHits || 0) >= 1 },
    { id: 'n_slot_hit_50', category: 'normal', title: 'スロット職人', desc: '3リールスロットを累計50回揃える', check: (s) => (s.slotHits || 0) >= 50 },
    { id: 'n_odd_mode', category: 'normal', title: '奇数マイスター', desc: '奇数を揃えて確変に突入する', check: (s) => (s.oddModeEntries || 0) >= 1 },
    { id: 'n_neo_mode', category: 'normal', title: 'ネオの幕開け', desc: '7を揃えてネオ確変に突入する', check: (s) => (s.neoModeEntries || 0) >= 1 },
    { id: 'n_neo_survive', category: 'normal', title: 'ネオの意地', desc: 'ネオ確変中に偶数揃いを耐え抜く', check: (s) => (s.neoEvenSurvived || 0) >= 1 },
    { id: 'n_stock_16', category: 'normal', title: '保留オーバーフロー', desc: '紫パッシブ中に保留を16個（紫点灯）まで貯める', check: (s) => (s.maxStockCount || 0) >= 16 },
    { id: 'n_purple_chain', category: 'normal', title: '爆速リール', desc: '紫の倍速回転中に2連続以上で揃える', check: (s) => (s.purpleFastChainWins || 0) >= 2 },
    { id: 'n_ball_birth', category: 'normal', title: 'たまお／たまこ誕生', desc: '白玉を排出する（命名・ランダム含む）', check: (s) => (s.whiteBallsSpawned || 0) >= 1 },
    { id: 'n_commentary_50', category: 'normal', title: '実況デビュー', desc: '実況テロップが累計50回表示される', check: (s) => (s.commentaryCount || 0) >= 50 },
    { id: 'n_single_win_500', category: 'normal', title: '金持ちの余裕', desc: '1度の払い出しで500WIN以上を獲得する', check: (s) => (s.maxSingleWin || 0) >= 500 },
    { id: 'n_kruun_tilt_first', category: 'normal', title: '気づいてしまったのね...', desc: 'クルーンチャンスで初めて台を動かす', check: (s) => (s.kruunTiltActions || 0) >= 1 },
    { id: 'n_item_use_1', category: 'normal', title: 'はじめてのアイテム', desc: 'いずれかのアイテムを1回使用する', check: (s) => (s.totalItemsUsed || 0) >= 1 },
    { id: 'n_item_use_30', category: 'normal', title: 'アイテムコレクター', desc: 'アイテムを累計30回使用する', check: (s) => (s.totalItemsUsed || 0) >= 30 },
    { id: 'n_slot_expand_10', category: 'normal', title: '枠拡張マスター', desc: 'インベントリ枠を10枠以上まで拡張する', check: (s) => (s.inventoryMaxSlots || 0) >= 10 },
    { id: 'n_modal_full', category: 'normal', title: '入替か変換か', desc: 'インベントリ満杯モーダルを操作する', check: (s) => (s.fullInventoryModalCount || 0) >= 1 },
    { id: 'n_zukan_8', category: 'normal', title: '図鑑コンプリート', desc: '全8色の顔・進化履歴を記録する', check: (s) => (s.collectedFacesCount || 0) >= 8 },

    // ---------- 育成・抽選カテゴリ (26個) ----------
    { id: 'g_rank_blue', category: 'growth', title: '青の覚醒', desc: '青ランクへ進化する', check: (s) => (s.reachedRankBlue || 0) >= 1 },
    { id: 'g_rank_yellow', category: 'growth', title: '黄の知性', desc: '黄ランクへ進化する', check: (s) => (s.reachedRankYellow || 0) >= 1 },
    { id: 'g_rank_purple', category: 'growth', title: '紫の怪奇', desc: '紫ランクへ進化する', check: (s) => (s.reachedRankPurple || 0) >= 1 },
    { id: 'g_rank_green', category: 'growth', title: '緑の癒やし', desc: '緑ランクへ進化する', check: (s) => (s.reachedRankGreen || 0) >= 1 },
    { id: 'g_rank_red', category: 'growth', title: '赤の衝撃', desc: '赤ランクへ進化する', check: (s) => (s.reachedRankRed || 0) >= 1 },
    { id: 'g_rank_gold', category: 'growth', title: '金の輝き', desc: '金ランクへ進化する', check: (s) => (s.reachedRankGold || 0) >= 1 },
    { id: 'g_rank_rainbow', category: 'growth', title: '虹の降臨', desc: '虹ランクへ進化する', check: (s) => (s.reachedRankRainbow || 0) >= 1 },
    { id: 'g_rankup_x2', category: 'growth', title: '2段跳び進化', desc: 'クルーンで「ランクアップ×2」以上を引く', check: (s) => (s.rankUpX2Count || 0) >= 1 },
    { id: 'g_kruun_tilt_30', category: 'growth', title: '傾け職人', desc: 'クルーンの傾け操作を累計30回行う', check: (s) => (s.kruunTiltActions || 0) >= 30 },
    { id: 'g_reset_20', category: 'growth', title: '白帰還の常連', desc: '白リセットを累計20回経験する', check: (s) => (s.whiteResetCount || 0) >= 20 },
    { id: 'g_item_keep', category: 'growth', title: '全財産キープ', desc: 'クルーンのITEM枠でランクを維持したまま生還する', check: (s) => (s.itemKeepSurvived || 0) >= 1 },
    { id: 'g_min_win', category: 'growth', title: '赤の恥さらし', desc: 'クルーンのWIN枠（10win等）に当選してしまう', check: (s) => (s.kruunMinWinHits || 0) >= 1 },
    { id: 'g_grow_jpc_1', category: 'growth', title: 'グロウJPC初陣', desc: 'グロウJPCに突入する', check: (s) => (s.enteredGrowJPC || 0) >= 1 },
    { id: 'g_grow_3sec', category: 'growth', title: '3秒の証明', desc: 'グロウJPCの中央チェッカー3秒判定を突破する', check: (s) => (s.growJpc3SecCleared || 0) >= 1 },
    { id: 'g_grow_jp', category: 'growth', title: 'グロウJP制覇', desc: 'グロウJPを獲得する', check: (s) => (s.wonGrowJP || 0) >= 1 },
    { id: 'g_doubleup_try', category: 'growth', title: 'ダブルアップ挑戦者', desc: 'グロウJP後にダブルアップへ挑戦する', check: (s) => (s.doubleUpAttempts || 0) >= 1 },
    { id: 'g_doubleup_3x', category: 'growth', title: '神引き3倍', desc: 'ダブルアップで大成功（3倍）を引き当てる', check: (s) => (s.doubleUpTripleWins || 0) >= 1 },
    { id: 'g_doubleup_fail', category: 'growth', title: '無念の散り際', desc: 'ダブルアップに失敗する', check: (s) => (s.doubleUpFails || 0) >= 1 },
    { id: 'g_rainbow_jpc', category: 'growth', title: 'レインボーJPC突入', desc: 'レインボーJPCに突入する', check: (s) => (s.enteredRainbowJPC || 0) >= 1 },
    { id: 'g_rainbow_jp', category: 'growth', title: '虹の頂点', desc: 'レインボーJPを獲得する', check: (s) => (s.wonRainbowJP || 0) >= 1 },
    { id: 'g_w_jackpot', category: 'growth', title: 'Wジャックポット', desc: 'グロウJPとレインボーJPの両方を獲得する', check: (s) => (s.wonGrowJP || 0) >= 1 && (s.wonRainbowJP || 0) >= 1 },
    { id: 'g_item_engineer', category: 'growth', title: '技術者証明', desc: 'アイテム「技術者証明」を使用する', check: (s) => (s.usedEngineerCert || 0) >= 1 },
    { id: 'g_item_mad', category: 'growth', title: 'マッドサイエンティスト', desc: 'アイテム「マッドサイエンティスト」を使用する', check: (s) => (s.usedMadScientist || 0) >= 1 },
    { id: 'g_growth_item', category: 'growth', title: '成長の連鎖', desc: '「成長」「圧倒的成長！」「はじめのばかでか第一歩」のいずれかを使用する', check: (s) => (s.usedGrowthItems || 0) >= 1 },
    { id: 'g_keep_status', category: 'growth', title: '現状維持の結界', desc: '「現状維持」で白リセットを回避する', check: (s) => (s.usedKeepStatus || 0) >= 1 },
    { id: 'g_sp_trinity', category: 'growth', title: 'SP三種の神器', desc: 'UPPER・RUNKER・JACKER をすべて発動する', check: (s) => (s.usedSpUpper || 0) >= 1 && (s.usedSpRunker || 0) >= 1 && (s.usedSpJacker || 0) >= 1 }
  ]);

  let checkTimerSec = 0;
  /** @type {{ onUnlocked?: (ach: AchievementDef) => void }} */
  let callbacks = {};

  function init(eventCallbacks) {
    callbacks = eventCallbacks || {};
    checkTimerSec = 0;
  }

  /**
   * 全50個の実績達成条件を判定し、新規解除分をセーブ・通知する
   * @returns {AchievementDef[]}
   */
  function checkAchievements() {
    if (typeof StateMod.syncDerivedAchievementStats === 'function') {
      StateMod.syncDerivedAchievementStats();
    }
    const data = StateMod.getData();
    const unlocked = data.achievements.unlockedIds;
    const stats = data.stats;
    /** @type {AchievementDef[]} */
    const newlyUnlocked = [];

    for (let i = 0; i < ACHIEVEMENTS.length; i += 1) {
      const def = ACHIEVEMENTS[i];
      if (unlocked.indexOf(def.id) >= 0) {
        continue;
      }
      if (def.check(stats)) {
        unlocked.push(def.id);
        newlyUnlocked.push(def);
      }
    }

    if (newlyUnlocked.length > 0) {
      StateMod.saveToStorage();
      if (callbacks.onUnlocked) {
        newlyUnlocked.forEach(function notifyOne(ach) {
          callbacks.onUnlocked(ach);
        });
      }
    }

    return newlyUnlocked;
  }

  /**
   * 500ms周期で実績解除判定を行う
   * @param {number} rawDt
   */
  function update(rawDt) {
    const dt = Math.min(0.25, Math.max(0, Number(rawDt) || 0));
    checkTimerSec += dt;
    if (checkTimerSec >= CHECK_INTERVAL_SEC) {
      checkTimerSec -= CHECK_INTERVAL_SEC;
      checkAchievements();
    }
  }

  /**
   * UI表示用の実績リストを返す（未達成はタイトル・説明を伏字化）
   * @param {'all' | 'normal' | 'growth'} [categoryFilter]
   */
  function getAchievementViews(categoryFilter) {
    const filter = categoryFilter === 'normal' || categoryFilter === 'growth' ? categoryFilter : 'all';
    const unlockedSet = new Set(StateMod.getData().achievements.unlockedIds);

    const items = [];
    for (let i = 0; i < ACHIEVEMENTS.length; i += 1) {
      const def = ACHIEVEMENTS[i];
      if (filter !== 'all' && def.category !== filter) {
        continue;
      }
      const isUnlocked = unlockedSet.has(def.id);
      items.push({
        id: def.id,
        category: def.category,
        unlocked: isUnlocked,
        title: isUnlocked ? def.title : MASKED_TITLE,
        desc: isUnlocked ? def.desc : MASKED_DESC
      });
    }

    return {
      total: ACHIEVEMENTS.length,
      unlockedCount: unlockedSet.size,
      items: items
    };
  }

  GrowPusher.Achievements = {
    ACHIEVEMENTS: ACHIEVEMENTS,
    MASKED_TITLE: MASKED_TITLE,
    MASKED_DESC: MASKED_DESC,
    init: init,
    checkAchievements: checkAchievements,
    update: update,
    getAchievementViews: getAchievementViews
  };
})(window);
