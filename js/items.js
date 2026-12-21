// @ts-check
/**
 * @file items.js
 * @description 通常アイテム9種＋虹SPアイテム3種完全実装（枠拡張・満杯時入れ替え/換算キュー・手動発動・抽選中予約/体験ストック/使用ロック）
 */

(function initItemsModule(global) {
  'use strict';

  const GrowPusher = (global.GrowPusher = global.GrowPusher || {});
  const ConfigMod = GrowPusher.Config;
  const StateMod = GrowPusher.State;

  /**
   * 通常アイテム9種定義（SPEC 6.1）
   * rarity: common(70%) / rare(25%) / super_rare(5%)
   */
  const NORMAL_ITEMS = Object.freeze({
    GROW_1: {
      id: 'GROW_1',
      name: '成長',
      rarity: 'common',
      isSp: false,
      desc: '次のクルーンのみランクアップ+1'
    },
    LOTTERY: {
      id: 'LOTTERY',
      name: '宝くじ',
      rarity: 'common',
      isSp: false,
      desc: '10〜500winをランダムで当選'
    },
    KEEP_RANK: {
      id: 'KEEP_RANK',
      name: '現状維持',
      rarity: 'common',
      isSp: false,
      desc: '次のランクアップクルーンで白に戻らない'
    },
    BIG_FIRST_STEP: {
      id: 'BIG_FIRST_STEP',
      name: 'はじめのばかでか第一歩',
      rarity: 'common',
      isSp: false,
      desc: '次の白クルーンのみ全ランクUP枠が+1段階（RU→×2、×2→×3、×3→×4）'
    },
    GREEN_TRIAL: {
      id: 'GREEN_TRIAL',
      name: 'グリーングリーン',
      rarity: 'common',
      isSp: false,
      desc: '緑抽選を体験（RUは「成長」獲得）'
    },
    RED_TRIAL: {
      id: 'RED_TRIAL',
      name: '赤フィルム',
      rarity: 'common',
      isSp: false,
      desc: '赤抽選を体験（RUは「成長」獲得）'
    },
    GROW_2: {
      id: 'GROW_2',
      name: '圧倒的成長！',
      rarity: 'rare',
      isSp: false,
      desc: '次のクルーンのみランクアップ+2'
    },
    GOLD_TRIAL: {
      id: 'GOLD_TRIAL',
      name: '金の玉',
      rarity: 'rare',
      isSp: false,
      desc: '金抽選を体験（RUは「成長」獲得）'
    },
    ENGINEER_CERT: {
      id: 'ENGINEER_CERT',
      name: '技術者証明',
      rarity: 'rare',
      isSp: false,
      desc: '奇数を強制的にそろえて確変突入'
    },
    MAD_SCIENTIST: {
      id: 'MAD_SCIENTIST',
      name: 'マッドサイエンティスト',
      rarity: 'super_rare',
      isSp: false,
      desc: '7を強制的にそろえてネオ確変突入'
    }
  });

  /**
   * 虹SPアイテム3種定義（SPEC 6.2）
   */
  const SP_ITEMS = Object.freeze({
    UPPER: {
      id: 'UPPER',
      name: 'UPPER',
      isSp: true,
      desc: '白に戻るまでクルーンWIN枠1種(2マス)がランクアップ化'
    },
    RUNKER: {
      id: 'RUNKER',
      name: 'RUNKER',
      isSp: true,
      desc: '白に戻るまでJPオッズ増加が5倍'
    },
    JACKER: {
      id: 'JACKER',
      name: 'JACKER',
      isSp: true,
      desc: '次のJPCで恩恵（グロウ1段目スキップ / レインボー500win×2枠がJP化）'
    }
  });

  /** @type {readonly ('UPPER'|'RUNKER'|'JACKER')[]} */
  const SP_ITEM_ORDER = Object.freeze(['UPPER', 'RUNKER', 'JACKER']);

  /** クルーン1回につき1個までしか使用できないクルーン改変系アイテムID集合 */
  const KRUUN_MOD_ITEMS = Object.freeze({
    GROW_1: true,
    GROW_2: true,
    KEEP_RANK: true,
    BIG_FIRST_STEP: true
  });

  /**
   * 指定アイテムがクルーン改変系（1クルーンにつき1個制限）か判定する
   * @param {string} itemId
   * @returns {boolean}
   */
  function isKruunEffectItem(itemId) {
    return Boolean(KRUUN_MOD_ITEMS[itemId]);
  }

  /**
   * アイテムが現在使用不可な理由文字列を返す（使用可能なら null）
   * @param {string} itemId
   * @returns {string | null}
   */
  function getItemDisableReason(itemId) {
    const data = StateMod.getData();
    const eff = data.itemEffects;
    if (eff.itemLocked) {
      return 'ロック中';
    }
    if (isKruunEffectItem(itemId) && eff.kruunItemUsedForNext) {
      return 'クルーン消化待ち';
    }
    if (itemId === 'BIG_FIRST_STEP' && data.ballRank !== 'white') {
      return '白ランク専用';
    }
    return null;
  }

  /** @type {Array<{ itemId: string, isSp: boolean, name: string, cashValue: number }>} */
  const pendingOverflowQueue = [];

  /** @type {{ onOverflowPrompt?: (pending: { itemId: string, isSp: boolean, name: string, cashValue: number }) => void }} */
  let itemCallbacks = {};

  function init(callbacks) {
    itemCallbacks = callbacks || {};
  }

  /**
   * 次のインベントリ枠拡張に必要なメダル枚数を算出する（500 -> 600 -> 700...）
   * @returns {number}
   */
  function getNextExpandCost() {
    const data = StateMod.getData();
    const invCfg = ConfigMod.CONFIG.inventory;
    return invCfg.firstExpandCost + data.inventoryExpandCount * invCfg.expandCostStep;
  }

  /**
   * 所持メダルを消費してインベントリ上限を+1拡張する
   * @returns {{ ok: boolean, cost: number, newCapacity: number, message: string }}
   */
  function expandInventory() {
    const data = StateMod.getData();
    const cost = getNextExpandCost();
    if (data.medals < cost) {
      return { ok: false, cost: cost, newCapacity: data.inventoryCapacity, message: 'メダルが足りません（必要: ' + cost + '枚）' };
    }
    StateMod.addMedals(-cost);
    data.inventoryCapacity += 1;
    data.inventoryExpandCount += 1;
    if (typeof StateMod.recordStatMax === 'function') {
      StateMod.recordStatMax('inventoryMaxSlots', data.inventoryCapacity);
    }
    StateMod.saveToStorage();
    return {
      ok: true,
      cost: cost,
      newCapacity: data.inventoryCapacity,
      message: '所持枠を ' + data.inventoryCapacity + ' 個に拡張しました！'
    };
  }

  function makeUid(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function getItemDef(itemId) {
    if (SP_ITEMS[itemId]) {
      return SP_ITEMS[itemId];
    }
    return NORMAL_ITEMS[itemId] || null;
  }

  function getItemLabel(itemId) {
    if (SP_ITEMS[itemId]) {
      return '★ ' + SP_ITEMS[itemId].name;
    }
    if (NORMAL_ITEMS[itemId]) {
      return NORMAL_ITEMS[itemId].name;
    }
    return itemId;
  }

  function getItemDesc(itemId) {
    const def = getItemDef(itemId);
    return def ? def.desc : '';
  }

  function notifyOverflowIfNeeded() {
    if (pendingOverflowQueue.length > 0 && itemCallbacks.onOverflowPrompt) {
      itemCallbacks.onOverflowPrompt(pendingOverflowQueue[0]);
    }
  }

  /**
   * 指定アイテムIDを直接インベントリへ追加（満杯時は選択キューへ積む）
   * @param {string} itemId
   * @param {{ autoCashIfFull?: boolean }} [options]
   */
  function grantSpecificItem(itemId, options) {
    const data = StateMod.getData();
    const isSp = Boolean(SP_ITEMS[itemId]);
    const name = getItemLabel(itemId);
    const cashValue = isSp
      ? ConfigMod.CONFIG.inventory.overflowMedalSp
      : ConfigMod.CONFIG.inventory.overflowMedalNormal;

    if (isSp) {
      data.stats.spHistory.push(/** @type {'UPPER'|'RUNKER'|'JACKER'} */ (itemId));
    }

    if (data.inventory.length < data.inventoryCapacity) {
      data.inventory.push({
        uid: makeUid(isSp ? 'sp' : 'it'),
        itemId: itemId,
        isSp: isSp,
        obtainedAt: Date.now()
      });
      StateMod.saveToStorage();
      return { itemId: itemId, name: name, isSp: isSp, addedToInventory: true, queuedOverflow: false, overflowMedals: 0 };
    }

    if (options && options.autoCashIfFull) {
      StateMod.addMedals(cashValue);
      return { itemId: itemId, name: name, isSp: isSp, addedToInventory: false, queuedOverflow: false, overflowMedals: cashValue };
    }

    pendingOverflowQueue.push({ itemId: itemId, isSp: isSp, name: name, cashValue: cashValue });
    StateMod.saveToStorage();
    notifyOverflowIfNeeded();
    return { itemId: itemId, name: name, isSp: isSp, addedToInventory: false, queuedOverflow: true, overflowMedals: 0 };
  }

  /**
   * 虹進化時などにSPアイテム3種から均等1/3抽選して付与する
   */
  function grantRandomSpItem() {
    const pickedId = SP_ITEM_ORDER[Math.floor(Math.random() * SP_ITEM_ORDER.length)] || 'UPPER';
    return grantSpecificItem(pickedId);
  }

  /**
   * レアリティ重み（common 70% : rare 25% : super_rare 5%）で通常アイテムを1個抽選する
   */
  function rollNormalItemId() {
    const weights = ConfigMod.CONFIG.inventory.rarityWeights;
    const r = Math.random();
    /** @type {'common'|'rare'|'super_rare'} */
    let targetRarity = 'common';
    if (r >= weights.common + weights.rare) {
      targetRarity = 'super_rare';
    } else if (r >= weights.common) {
      targetRarity = 'rare';
    }
    const pool = Object.keys(NORMAL_ITEMS).filter(function matchRarity(id) {
      return NORMAL_ITEMS[id].rarity === targetRarity;
    });
    if (pool.length === 0) {
      return 'GROW_1';
    }
    return pool[Math.floor(Math.random() * pool.length)] || 'GROW_1';
  }

  /**
   * クルーンITEM当選などで通常アイテムを指定個数付与する
   * @param {number} count
   */
  function grantRandomNormalItems(count) {
    const total = Math.max(1, Math.floor(count));
    const results = [];
    for (let i = 0; i < total; i += 1) {
      results.push(grantSpecificItem(rollNormalItemId()));
    }
    return results;
  }

  function getPendingOverflow() {
    return pendingOverflowQueue.length > 0 ? pendingOverflowQueue[0] : null;
  }

  /**
   * 満杯キュー先頭のアイテムを既存スロットと入れ替える
   * @param {number} slotIndex
   */
  function resolveOverflowReplace(slotIndex) {
    const data = StateMod.getData();
    const pending = pendingOverflowQueue.shift();
    if (!pending) {
      return { ok: false, message: '待機中のアイテムはありません。' };
    }
    if (slotIndex < 0 || slotIndex >= data.inventory.length) {
      pendingOverflowQueue.unshift(pending);
      return { ok: false, message: '無効なスロット位置です。' };
    }
    const removed = data.inventory[slotIndex];
    data.inventory[slotIndex] = {
      uid: makeUid(pending.isSp ? 'sp' : 'it'),
      itemId: pending.itemId,
      isSp: pending.isSp,
      obtainedAt: Date.now()
    };
    if (typeof StateMod.recordStat === 'function') {
      StateMod.recordStat('fullInventoryModalCount', 1);
    }
    StateMod.saveToStorage();
    return {
      ok: true,
      replacedName: getItemLabel(removed.itemId),
      addedName: pending.name,
      hasMore: pendingOverflowQueue.length > 0
    };
  }

  /**
   * 満杯キュー先頭のアイテムをメダルへ換算する（通常50win / SP300win）
   */
  function resolveOverflowCashIn() {
    const pending = pendingOverflowQueue.shift();
    if (!pending) {
      return { ok: false, medals: 0, hasMore: false };
    }
    StateMod.addMedals(pending.cashValue);
    if (typeof StateMod.recordStat === 'function') {
      StateMod.recordStat('fullInventoryModalCount', 1);
    }
    return {
      ok: true,
      name: pending.name,
      medals: pending.cashValue,
      hasMore: pendingOverflowQueue.length > 0
    };
  }

  /**
   * インベントリ内のアイテムを手動使用する（SPEC 6.1〜6.3 予約・ストック・ロック準拠）
   * @param {string} uid
   * @param {{
   *   onWinMedals?: (amount: number, label: string) => void,
   *   onForceSlot?: (kind: 'odd'|'seven') => void,
   *   onStartTrialKruun?: (rankId: 'green'|'red'|'gold') => void,
   *   onToast?: (text: string) => void
   * }} handlers
   */
  function useInventoryItem(uid, handlers) {
    const data = StateMod.getData();
    const eff = data.itemEffects;
    const h = handlers || {};

    if (eff.itemLocked) {
      return { ok: false, message: '予約／体験ストック処理完了まで他のアイテムは使用できません。' };
    }

    const idx = data.inventory.findIndex(function matchUid(entry) {
      return entry.uid === uid;
    });
    if (idx < 0) {
      return { ok: false, message: '対象アイテムが見つかりません。' };
    }

    const entry = data.inventory[idx];
    const id = entry.itemId;
    const disableReason = getItemDisableReason(id);
    if (disableReason) {
      const errMsg = disableReason === '白ランク専用'
        ? '「はじめのばかでか第一歩」は白ランク時のみ使用できます。'
        : 'クルーン系アイテムは1回のクルーンにつき1つまでです（消化後に使用可）。';
      return { ok: false, message: errMsg };
    }

    const phase = StateMod.runtime.phase;
    const inKruun = phase === 'kruun';
    const inJpc = phase === 'grow_jpc' || phase === 'rainbow_jpc' || phase === 'double_up';

    // 消費
    data.inventory.splice(idx, 1);
    if (typeof StateMod.recordStat === 'function') {
      StateMod.recordStat('totalItemsUsed', 1);
      if (id === 'ENGINEER_CERT') StateMod.recordStat('usedEngineerCert', 1);
      else if (id === 'MAD_SCIENTIST') StateMod.recordStat('usedMadScientist', 1);
      else if (id === 'GROW_1' || id === 'GROW_2' || id === 'BIG_FIRST_STEP') StateMod.recordStat('usedGrowthItems', 1);
      else if (id === 'UPPER') StateMod.recordStat('usedSpUpper', 1);
      else if (id === 'RUNKER') StateMod.recordStat('usedSpRunker', 1);
      else if (id === 'JACKER') StateMod.recordStat('usedSpJacker', 1);
    }

    let msg = '';
    if (id === 'GROW_1' || id === 'GROW_2') {
      const step = id === 'GROW_2' ? 2 : 1;
      if (inKruun) {
        eff.reservedNextGrowthStep = Math.max(eff.reservedNextGrowthStep, step);
        eff.itemLocked = true;
        msg = '次回クルーンに「ランクUP+' + step + '」を予約！（完了までロック）';
      } else {
        eff.nextKruunGrowthStep = Math.max(eff.nextKruunGrowthStep, step);
        eff.kruunItemUsedForNext = true;
        msg = '次のクルーンに「ランクUP+' + step + '」をセットしました！';
      }
    } else if (id === 'LOTTERY') {
      const win = Math.floor((10 + Math.random() * 491) / 10) * 10;
      if (h.onWinMedals) {
        h.onWinMedals(win, '宝くじ');
      } else {
        StateMod.addMedals(win);
      }
      msg = '🎟️ 宝くじ当選！ +' + win + ' WIN！';
    } else if (id === 'KEEP_RANK') {
      if (inKruun) {
        eff.reservedNextKeepRank = true;
        eff.itemLocked = true;
        msg = '次回クルーンに「現状維持」を予約！（完了までロック）';
      } else {
        eff.nextKruunKeepRank = true;
        eff.kruunItemUsedForNext = true;
        msg = '次のランクアップクルーンで白に戻らなくなりました！';
      }
    } else if (id === 'BIG_FIRST_STEP') {
      if (inKruun) {
        eff.reservedNextBigFirstStep = true;
        eff.itemLocked = true;
        msg = '次回白クルーンに「はじめのばかでか第一歩」を予約！（完了までロック）';
      } else {
        eff.nextKruunBigFirstStep = true;
        eff.kruunItemUsedForNext = true;
        msg = '次の白クルーンの全ランクUP枠が+1段階アップします！';
      }
    } else if (id === 'GREEN_TRIAL' || id === 'RED_TRIAL' || id === 'GOLD_TRIAL') {
      /** @type {'green'|'red'|'gold'} */
      const rankId = id === 'GOLD_TRIAL' ? 'gold' : id === 'RED_TRIAL' ? 'red' : 'green';
      const label = getItemLabel(id);
      if (inKruun || inJpc) {
        eff.trialKruunQueue.push(rankId);
        eff.itemLocked = true;
        msg = label + ' を体験ストックに追加！（完了までロック）';
      } else if (h.onStartTrialKruun) {
        msg = label + ' の体験抽選を開始します！';
        StateMod.saveToStorage();
        if (h.onToast) {
          h.onToast(msg);
        }
        h.onStartTrialKruun(rankId);
        return { ok: true, message: msg };
      } else {
        eff.trialKruunQueue.push(rankId);
        eff.itemLocked = true;
        msg = label + ' を体験ストックに追加！';
      }
    } else if (id === 'ENGINEER_CERT') {
      if (h.onForceSlot) {
        h.onForceSlot('odd');
      }
      msg = '技術者証明！奇数揃い（確変突入）をセット！';
    } else if (id === 'MAD_SCIENTIST') {
      if (h.onForceSlot) {
        h.onForceSlot('seven');
      }
      msg = 'マッドサイエンティスト！777揃い（NEO確変）をセット！';
    } else if (id === 'UPPER') {
      eff.activeUpper = true;
      msg = '★ UPPER発動！白に戻るまでWIN1枠(2マス)がランクUP化！';
    } else if (id === 'RUNKER') {
      eff.activeRunker = true;
      msg = '★ RUNKER発動！白に戻るまでJPオッズ増加が5倍！';
    } else if (id === 'JACKER') {
      if (inJpc) {
        eff.reservedNextJacker = true;
        eff.itemLocked = true;
        msg = '★ JACKERを次回JPCへ予約！（完了までロック）';
      } else {
        eff.activeJacker = true;
        msg = '★ JACKER発動！次のJPCで超恩恵を受けます！';
      }
    }

    StateMod.saveToStorage();
    if (h.onToast && msg) {
      h.onToast(msg);
    }
    return { ok: true, message: msg };
  }

  /**
   * クルーン／体験クルーン／JPC終了時に予約を昇格させ、体験キューが空ならロックを解除する
   * @param {'kruun'|'trial'|'jpc'} endedKind
   */
  function promoteReservationsAfterLottery(endedKind) {
    const eff = StateMod.getData().itemEffects;
    if (endedKind === 'kruun') {
      eff.kruunItemUsedForNext = false;
      if (eff.reservedNextGrowthStep > 0) {
        eff.nextKruunGrowthStep = Math.max(eff.nextKruunGrowthStep, eff.reservedNextGrowthStep);
        eff.reservedNextGrowthStep = 0;
        eff.kruunItemUsedForNext = true;
      }
      if (eff.reservedNextKeepRank) {
        eff.nextKruunKeepRank = true;
        eff.reservedNextKeepRank = false;
        eff.kruunItemUsedForNext = true;
      }
      if (eff.reservedNextBigFirstStep) {
        eff.nextKruunBigFirstStep = true;
        eff.reservedNextBigFirstStep = false;
        eff.kruunItemUsedForNext = true;
      }
    }
    if (endedKind === 'jpc' && eff.reservedNextJacker) {
      eff.activeJacker = true;
      eff.reservedNextJacker = false;
    }
    if (
      eff.reservedNextGrowthStep === 0 &&
      !eff.reservedNextKeepRank &&
      !eff.reservedNextBigFirstStep &&
      !eff.reservedNextJacker &&
      eff.trialKruunQueue.length === 0
    ) {
      eff.itemLocked = false;
    }
    StateMod.saveToStorage();
  }

  /**
   * 現在発動中・予約中の効果バッジ表示用リストを返す
   */
  function getActiveEffectBadges() {
    const eff = StateMod.getData().itemEffects;
    /** @type {string[]} */
    const badges = [];
    if (eff.activeUpper) badges.push('★UPPER発動中');
    if (eff.activeRunker) badges.push('★RUNKER(×5)発動中');
    if (eff.activeJacker) badges.push('★JACKER待機中');
    if (eff.nextKruunGrowthStep > 0) badges.push('成長+' + eff.nextKruunGrowthStep + '待機');
    if (eff.nextKruunKeepRank) badges.push('現状維持待機');
    if (eff.nextKruunBigFirstStep) badges.push('ばかでか第一歩待機');
    if (eff.reservedNextGrowthStep > 0) badges.push('予約:成長+' + eff.reservedNextGrowthStep);
    if (eff.reservedNextKeepRank) badges.push('予約:現状維持');
    if (eff.reservedNextBigFirstStep) badges.push('予約:ばかでか第一歩');
    if (eff.reservedNextJacker) badges.push('予約:JACKER');
    if (eff.kruunItemUsedForNext) badges.push('クルーン枠使用済(1/1)');
    if (eff.trialKruunQueue.length > 0) badges.push('体験キュー:' + eff.trialKruunQueue.length);
    return badges;
  }

  GrowPusher.Items = {
    NORMAL_ITEMS: NORMAL_ITEMS,
    SP_ITEMS: SP_ITEMS,
    SP_ITEM_ORDER: SP_ITEM_ORDER,
    KRUUN_MOD_ITEMS: KRUUN_MOD_ITEMS,
    isKruunEffectItem: isKruunEffectItem,
    getItemDisableReason: getItemDisableReason,
    init: init,
    getNextExpandCost: getNextExpandCost,
    expandInventory: expandInventory,
    grantSpecificItem: grantSpecificItem,
    grantRandomNormalItems: grantRandomNormalItems,
    grantRandomSpItem: grantRandomSpItem,
    getPendingOverflow: getPendingOverflow,
    resolveOverflowReplace: resolveOverflowReplace,
    resolveOverflowCashIn: resolveOverflowCashIn,
    useInventoryItem: useInventoryItem,
    promoteReservationsAfterLottery: promoteReservationsAfterLottery,
    getActiveEffectBadges: getActiveEffectBadges,
    getItemLabel: getItemLabel,
    getItemDesc: getItemDesc,
    notifyOverflowIfNeeded: notifyOverflowIfNeeded
  };
})(window);
