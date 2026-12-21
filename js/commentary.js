// @ts-check
/**
 * @file commentary.js
 * @description クルーンチャンス・JPC時のみ表示する上部実況テロップ制御モジュール
 */

(function initCommentaryModule(global) {
  'use strict';

  const GrowPusher = (global.GrowPusher = global.GrowPusher || {});
  const ConfigMod = GrowPusher.Config;
  const StateMod = GrowPusher.State;

  /**
   * @typedef {'normal'|'exciting'|'danger'|'jackpot'} CommentaryTone
   */

  const CHAR_INTERVAL_SEC = 0.1;

  let boxEl = /** @type {HTMLElement | null} */ (null);
  let textEl = /** @type {HTMLElement | null} */ (null);
  let lockUntilMs = 0;
  let lastVisible = false;

  // タイプライター表示状態（0.1秒ごとに1文字ずつ左から表示）
  let fullText = '';
  let revealedChars = 0;
  let charTimerSec = 0;
  let utteranceCount = 0;
  /** @type {string[]} */
  const recentTemplates = [];

  /**
   * 候補台詞リストから直近3回と重複しない1件をランダム選択する
   * @param {readonly string[]} candidates
   * @returns {string}
   */
  function pickLine(candidates) {
    if (!Array.isArray(candidates) || candidates.length === 0) {
      return '';
    }
    if (candidates.length === 1) {
      return candidates[0];
    }
    const fresh = candidates.filter(function notRecent(line) {
      return recentTemplates.indexOf(line) < 0;
    });
    const pool = fresh.length > 0 ? fresh : candidates;
    const picked = pool[Math.floor(Math.random() * pool.length)] || candidates[0];
    recentTemplates.push(picked);
    if (recentTemplates.length > 3) {
      recentTemplates.shift();
    }
    return picked;
  }

  /**
   * 実況テロップを表示すべきフェーズ（クルーン・JPC・ダブルアップ）か判定する
   * @param {string} phase
   * @returns {boolean}
   */
  function isCommentaryPhase(phase) {
    return (
      phase === 'kruun' ||
      phase === 'grow_jpc' ||
      phase === 'rainbow_jpc' ||
      phase === 'double_up'
    );
  }

  /**
   * DOM要素をバインドし、通常プッシャー時は非表示にする
   */
  function init() {
    boxEl = document.getElementById('commentary-box');
    textEl = document.getElementById('commentary-text');
    lastVisible = true;
    syncVisibility(false);
  }

  /**
   * 実況枠の表示・非表示を切り替える
   * @param {boolean} shouldShow
   */
  function syncVisibility(shouldShow) {
    if (!boxEl) {
      return;
    }
    if (!shouldShow) {
      lockUntilMs = 0;
      fullText = '';
      revealedChars = 0;
      charTimerSec = 0;
    }
    if (shouldShow === lastVisible) {
      return;
    }
    lastVisible = shouldShow;
    boxEl.classList.toggle('is-hidden', !shouldShow);
    if (GrowPusher.PhysicsPusher && typeof GrowPusher.PhysicsPusher.handleResize === 'function') {
      GrowPusher.PhysicsPusher.handleResize();
    }
  }

  /**
   * テンプレート文字列内の {name} {rank} および任意変数を現在の状態に置換する
   * @param {string} template
   * @param {Record<string, string | number>} [extraVars]
   * @returns {string}
   */
  function formatTemplate(template, extraVars) {
    const data = StateMod.getData();
    const rankDef = ConfigMod.getRankDef(data.ballRank);
    let out = String(template || '')
      .replace(/\{name\}/g, data.ballName)
      .replace(/\{rank\}/g, rankDef.label);
    if (extraVars && typeof extraVars === 'object') {
      Object.keys(extraVars).forEach(function replaceVar(key) {
        const val = String(extraVars[key]);
        out = out.split('{' + key + '}').join(val);
      });
    }
    return out;
  }

  /**
   * 現在の実況テキストがまだタイプライター表示中か返す
   * @returns {boolean}
   */
  function isTyping() {
    return Boolean(fullText && revealedChars < fullText.length);
  }

  /**
   * 発話途中の実況タイプライターを即座に打ち切る（結果確定時など）
   */
  function stopTyping() {
    if (fullText && revealedChars < fullText.length) {
      fullText = fullText.slice(0, revealedChars);
    }
    charTimerSec = 0;
  }

  /**
   * 結果ロックを解除する（次の抽選開始時など）
   */
  function resetLock() {
    lockUntilMs = 0;
  }

  /**
   * 内部共通：実況テキストをセットしてタイプライターを開始する
   * @param {string} formatted
   * @param {CommentaryTone} resolvedTone
   */
  function applyUtterance(formatted, resolvedTone) {
    fullText = '実況：' + formatted;
    revealedChars = Math.min(fullText.length, 1);
    charTimerSec = 0;
    utteranceCount += 1;
    if (StateMod && typeof StateMod.recordStat === 'function') {
      StateMod.recordStat('commentaryCount', 1);
    }

    if (textEl) {
      textEl.textContent = fullText.slice(0, revealedChars);
    }
    if (boxEl) {
      boxEl.dataset.tone = resolvedTone;
      boxEl.classList.remove('commentary-pop');
      void boxEl.offsetWidth;
      boxEl.classList.add('commentary-pop');
    }
  }

  /**
   * 実況メッセージを表示する（クルーン・JPCフェーズ時、または明示的なforceShow時のみ表示）
   * @param {string} template 台詞（{name}, {rank} 使用可）
   * @param {CommentaryTone} [tone='normal'] 演出トーン
   * @param {number} [holdSec=1.8] 低優先メッセージによる上書きを防ぐ保持秒数
   * @param {boolean} [forceShow=false] エラー通知など強制表示が必要な場合のみtrue
   */
  function say(template, tone, holdSec, forceShow) {
    const allowed = Boolean(forceShow) || isCommentaryPhase(StateMod.runtime.phase);
    if (!allowed) {
      return;
    }

    syncVisibility(true);

    const resolvedTone = tone || 'normal';
    const hold = typeof holdSec === 'number' ? holdSec : 1.8;
    const now = performance.now();

    if (resolvedTone === 'normal' && now < lockUntilMs) {
      return;
    }

    if (resolvedTone !== 'normal') {
      lockUntilMs = now + hold * 1000;
    }

    applyUtterance(formatTemplate(template), resolvedTone);
  }

  /**
   * 最終結果の実況を最優先で割り込み発話し、以降の通常実況による上書きをロックする
   * @param {string} template
   * @param {CommentaryTone} [tone='exciting']
   * @param {Record<string, string | number>} [extraVars]
   */
  function sayResult(template, tone, extraVars) {
    if (!isCommentaryPhase(StateMod.runtime.phase)) {
      return;
    }
    syncVisibility(true);
    const resolvedTone = tone || 'exciting';
    lockUntilMs = performance.now() + 30000;
    applyUtterance(formatTemplate(template, extraVars), resolvedTone);
  }

  const FALLBACK_JPC_WIN_TIERS = Object.freeze([
    { minWin: 5000, tone: /** @type {CommentaryTone} */ ('jackpot'), lines: ['衝撃の {win} WIN！！「{name}」が大爆発！！'] },
    { minWin: 1000, tone: /** @type {CommentaryTone} */ ('jackpot'), lines: ['堂々の {win} WIN獲得！！'] },
    { minWin: 500, tone: /** @type {CommentaryTone} */ ('exciting'), lines: ['ナイス {win} WIN獲得！！'] },
    { minWin: 1, tone: /** @type {CommentaryTone} */ ('normal'), lines: ['{win} WIN獲得！「{name}」よく頑張りました！'] }
  ]);

  const FALLBACK_JPC_FAIL_LINES = Object.freeze([
    'ああっと無念のFAIL…！{name}の挑戦はここでストップです！'
  ]);

  /**
   * JPCでの獲得WIN枚数に応じた実況コメントを割り込み発話する（GrowPusher.JpcComments を参照）
   * @param {number} winAmount
   */
  function sayJpcWin(winAmount) {
    const amount = Math.round(Number(winAmount) || 0);
    const jpcCfg = GrowPusher.JpcComments;
    if (amount <= 0) {
      const failPool = jpcCfg && Array.isArray(jpcCfg.FAIL_LINES) && jpcCfg.FAIL_LINES.length > 0
        ? jpcCfg.FAIL_LINES
        : FALLBACK_JPC_FAIL_LINES;
      sayResult(pickLine(failPool), 'danger', { win: 0 });
      return;
    }
    const tiers = jpcCfg && Array.isArray(jpcCfg.WIN_TIERS) && jpcCfg.WIN_TIERS.length > 0
      ? jpcCfg.WIN_TIERS
      : FALLBACK_JPC_WIN_TIERS;
    let matched = tiers[tiers.length - 1];
    for (let i = 0; i < tiers.length; i += 1) {
      if (amount >= tiers[i].minWin) {
        matched = tiers[i];
        break;
      }
    }
    const lines = matched && Array.isArray(matched.lines) && matched.lines.length > 0
      ? matched.lines
      : ['{win} WIN獲得！'];
    sayResult(pickLine(lines), (matched && matched.tone) || 'exciting', { win: amount });
  }

  /**
   * 毎フレーム更新（フェーズ連動の表示維持＋0.1秒1文字のタイプライター進行）
   * @param {number} rawDt
   */
  function update(rawDt) {
    const shouldShow = isCommentaryPhase(StateMod.runtime.phase);
    if (!shouldShow && lastVisible) {
      syncVisibility(false);
    } else if (shouldShow && !lastVisible) {
      syncVisibility(true);
    }

    if (fullText && revealedChars < fullText.length) {
      const dt = Math.min(0.25, Math.max(0, Number(rawDt) || 0));
      charTimerSec += dt;
      let changed = false;
      while (charTimerSec >= CHAR_INTERVAL_SEC && revealedChars < fullText.length) {
        charTimerSec -= CHAR_INTERVAL_SEC;
        revealedChars += 1;
        changed = true;
      }
      if (changed && textEl) {
        textEl.textContent = fullText.slice(0, revealedChars);
      }
    }
  }

  function getTypewriterState() {
    return {
      fullText: fullText,
      revealedChars: revealedChars,
      displayedText: fullText.slice(0, revealedChars),
      charIntervalSec: CHAR_INTERVAL_SEC,
      utteranceCount: utteranceCount,
      isTyping: isTyping()
    };
  }

  GrowPusher.Commentary = {
    init: init,
    say: say,
    sayResult: sayResult,
    sayJpcWin: sayJpcWin,
    isTyping: isTyping,
    stopTyping: stopTyping,
    resetLock: resetLock,
    pickLine: pickLine,
    update: update,
    syncVisibility: syncVisibility,
    formatTemplate: formatTemplate,
    getTypewriterState: getTypewriterState
  };
})(window);
