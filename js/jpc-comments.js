// @ts-check
/**
 * @file jpc-comments.js
 * @description JPC結果のWIN枚数別・演出別実況コメント編集用ファイル
 *
 * 【カスタマイズ方法】
 * - WIN_TIERS は「上から順番に」判定されます（獲得WIN >= minWin に最初に一致した段が選ばれます）。
 * - 新しい金額帯を増やしたい場合は、minWin が大きい順にエントリを追加してください。
 * - lines 配列に複数行入れると、直近3回と重複しないようランダムで選ばれます。
 * - tone は 'normal' | 'exciting' | 'danger' | 'jackpot' の4種から指定できます。
 *
 * 【使用できる差し込み変数】
 * - {win}       : 獲得WIN枚数（例: 1500）
 * - {name}      : ボールの名前（例: たまお）
 * - {rank}      : 現在のボールランク名（例: 緑）
 * - {nextStage} : グロウJPCの進出先段数（STAGE_UP_LINES 専用）
 * - {items}     : 獲得したアイテム名一覧（ITEM_CHANCE_LINES 専用）
 * - {item}      : 獲得したSPアイテム名（SP_ITEM_LINES 専用）
 */

(function initJpcCommentsModule(global) {
  'use strict';

  const GrowPusher = (global.GrowPusher = global.GrowPusher || {});

  /**
   * @typedef {'normal'|'exciting'|'danger'|'jackpot'} CommentaryTone
   * @typedef {{ minWin: number, tone: CommentaryTone, lines: readonly string[] }} WinTierEntry
   */

  /** @type {readonly WinTierEntry[]} */
  const WIN_TIERS = Object.freeze([
    {
      minWin: 10000,
      tone: 'jackpot',
      lines: Object.freeze([
        '前人未到の {win} WINーーっ！！「{name}」が歴史に名を刻みました！！',
        'とんでもない大爆発！！{win} WIN獲得で場内総立ちの大歓声です！！',
        'ファ～～～～～～～～wwwwwwwwwwwwwwwwwwww！！'
      ])
    },
    {
      minWin: 5000,
      tone: 'jackpot',
      lines: Object.freeze([
        '衝撃の {win} WINーーっ！！「{name}」が夢の超大当たりを掴み取りました！！',
        '圧巻の {win} WIN！！これぞJPCの醍醐味、拍手喝采です！！',
        '{win} WIN！やるやん。明日俺に、リベンジさせて。では、どうぞ。'
      ])
    },
    {
      minWin: 2000,
      tone: 'jackpot',
      lines: Object.freeze([
        'お見事 {win} WIN獲得！！「{name}」の勝負強さが炸裂しました！！',
        'ど派手に決めた {win} WIN！！最高の結果に実況席も大興奮です！！'
      ])
    },
    {
      minWin: 1000,
      tone: 'jackpot',
      lines: Object.freeze([
        'やったー！{win} WINの大台突破！！「{name}」がやってくれました！！',
        '堂々の {win} WIN獲得！見事なフィニッシュです！！'
      ])
    },
    {
      minWin: 500,
      tone: 'exciting',
      lines: Object.freeze([
        'ナイス {win} WIN！！「{name}」がしっかりまとまった出玉を持ち帰ります！',
        'おおっ、{win} WIN獲得！次に弾みがつく素晴らしい結果です！'
      ])
    },
    {
      minWin: 200,
      tone: 'normal',
      lines: Object.freeze([
        '{win} WIN獲得！「{name}」、ここは堅実にプラスを刻みました！',
        '惜しくもJPはお預け、それでも {win} WINゲットです！',
        '{win} WIN獲得。まあどんまいといったところですね。'
      ])
    },
    {
      minWin: 1,
      tone: 'normal',
      lines: Object.freeze([
        '{win} WIN獲得！「{name}」よく頑張りました、次はもっと上を狙いましょう！',
        '結果は {win} WIN！この悔しさをバネにリベンジだ！',
        '{win} WIN獲得...これは恥さらしですね～'
      ])
    }
  ]);

  /** ダブルアップ失敗（0 WIN没収）時の実況コメント */
  const FAIL_LINES = Object.freeze([
    'ああっと無念のFAIL…！{name}の挑戦は惜しくもここでストップです！',
    '勝負に出たからこそのFAIL…！次のチャンスで必ず倍返しだ「{name}」！',
    'あちゃ～、高望みしちゃいましたね、「{name}」。まあ次はせいぜい頑張れ。'
  ]);

  /** グロウJPC「UP!」突破時の実況コメント */
  const STAGE_UP_LINES = Object.freeze([
    '突破ーーっ！「{name}」がグロウJPC {nextStage}段目へ進みます！',
    '見事UP獲得！いよいよ勝負の {nextStage}段目へ突入です！'
  ]);

  /** グロウJPC「ITEM×2」獲得時の実況コメント */
  const ITEM_CHANCE_LINES = Object.freeze([
    'おおっ、アイテム×2【{items}】をゲット！「{name}」の次の一手に期待大！',
    'グロウJPCでアイテム大量獲得！【{items}】を手に入れました！'
  ]);

  /** レインボーJPC「SP ITEM」獲得時の実況コメント */
  const SP_ITEM_LINES = Object.freeze([
    '超レア！！虹のSPアイテム【{item}】を獲得！「{name}」が大仕事を成し遂げました！',
    'やったー！幻のSPアイテム【{item}】ゲットです！'
  ]);

  GrowPusher.JpcComments = {
    WIN_TIERS: WIN_TIERS,
    FAIL_LINES: FAIL_LINES,
    STAGE_UP_LINES: STAGE_UP_LINES,
    ITEM_CHANCE_LINES: ITEM_CHANCE_LINES,
    SP_ITEM_LINES: SP_ITEM_LINES
  };
})(window);
