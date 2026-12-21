# ボール進化育成メダルゲーム（grow_pusher）実績仕様書（ACHIEVEMENTS.md）

## 1. 基本仕様
* **総数**：50個（通常カテゴリ `normal`：24個 ／ 育成・抽選カテゴリ `growth`：26個）
* **表示ルール**：未達成の実績はプレイヤーUI上でタイトルを `？？？？？？`、説明文を `実績が達成されるまで中身はわかりません` として伏せる。
* **保存先**：`SPEC.md` に準拠し、旧マップ探索式キー（`medalPusher_achievements`）とは完全分離した新作専用キーで保存する。
* **判定タイミング**：500ms周期（`checkAchievements()`）または該当イベント発生時に判定し、新規解除時はトースト通知を表示して即座にセーブする。

---

## 2. 統計カウンター（`stats`）キー一覧

| キー名 | 型 | 内容 |
| :--- | :--- | :--- |
| `totalDroppedMedals` | number | 累計投入メダル数 |
| `maxCredits` | number | 過去最高所持メダル数 |
| `refillCount` | number | 無料補給利用回数 |
| `greenPassiveWins` | number | 緑パッシブ（4枚で1WIN）による累計獲得WIN |
| `slotHits` | number | スロット揃い回数 |
| `oddModeEntries` | number | 確変（奇数揃い）突入回数 |
| `neoModeEntries` | number | ネオ確変（7揃い）突入回数 |
| `neoEvenSurvived` | number | ネオ確変中に偶数揃いで耐えた回数 |
| `usedEngineerCert` | number | アイテム「技術者証明」使用回数 |
| `usedMadScientist` | number | アイテム「マッドサイエンティスト」使用回数 |
| `maxStockCount` | number | 到達した最大保留ストック数 |
| `purpleFastChainWins` | number | 紫パッシブ（倍速回転）中の連続当選回数（最大） |
| `whiteBallsSpawned` | number | 白玉排出回数 |
| `commentaryCount` | number | 実況テロップ表示累計回数 |
| `reachedRankBlue` | number | 青ランク到達フラグ/回数 |
| `reachedRankYellow` | number | 黄ランク到達フラグ/回数 |
| `reachedRankPurple` | number | 紫ランク到達フラグ/回数 |
| `reachedRankGreen` | number | 緑ランク到達フラグ/回数 |
| `reachedRankRed` | number | 赤ランク到達フラグ/回数 |
| `reachedRankGold` | number | 金ランク到達フラグ/回数 |
| `reachedRankRainbow` | number | 虹ランク到達フラグ/回数 |
| `rankUpX2Count` | number | クルーン「ランクアップ×2」当選回数 |
| `kruunTiltActions` | number | クルーン傾け操作累計回数 |
| `whiteResetCount` | number | 白リセット累計回数 |
| `itemKeepSurvived` | number | アイテムGET枠で白リセットを回避した回数 |
| `kruunMinWinHits` | number | クルーン最小WIN枠（10win等）当選回数 |
| `maxSingleWin` | number | 1度の払い出し最大WIN数 |
| `failsafeTriggered` | number | 1分フェールセーフ発動回数 |
| `collectedFacesCount` | number | 図鑑に記録した顔・進化色数（最大8） |
| `enteredGrowJPC` | number | グロウJPC突入回数 |
| `growJpc3SecCleared` | number | グロウJPC中央3秒判定突破回数 |
| `wonGrowJP` | number | グロウJP獲得回数 |
| `doubleUpAttempts` | number | ダブルアップ挑戦回数 |
| `doubleUpTripleWins` | number | ダブルアップ大成功（3倍）回数 |
| `doubleUpFails` | number | ダブルアップ失敗回数 |
| `enteredRainbowJPC` | number | レインボーJPC突入回数 |
| `wonRainbowJP` | number | レインボーJP獲得回数 |
| `usedGrowthItems` | number | 「成長」「圧倒的成長！」使用回数 |
| `usedKeepStatus` | number | 「現状維持」使用で白リセットを回避した回数 |
| `experienceStockChains` | number | 抽選体験系アイテムをストック連続消化した回数 |
| `inventoryMaxSlots` | number | 解放済みインベントリ最大枠数 |
| `fullInventoryModalCount` | number | 満杯モーダル（入替/破棄変換）操作回数 |
| `usedSpUpper` | number | SPアイテム「UPPER」使用回数 |
| `usedSpRunker` | number | SPアイテム「RUNKER」使用回数 |
| `usedSpJacker` | number | SPアイテム「JACKER」使用回数 |
| `totalItemsUsed` | number | アイテム累計使用回数 |

---

## 3. 実績一覧（全50個）

### 3.1 【通常】カテゴリ（`normal`：24個）

| # | ID | 実績名 | 説明 | 統計キー / 条件 | 閾値 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `n_drop_10` | はじめの一歩 | メダルを累計10枚投入する | `stats.totalDroppedMedals` | `>= 10` |
| 2 | `n_drop_500` | コインシューター | メダルを累計500枚投入する | `stats.totalDroppedMedals` | `>= 500` |
| 3 | `n_drop_5000` | メダル大富豪 | メダルを累計5,000枚投入する | `stats.totalDroppedMedals` | `>= 5000` |
| 4 | `n_credit_1000` | 小金持ち | 所持メダルが1,000枚を超える | `stats.maxCredits` | `>= 1000` |
| 5 | `n_credit_5000` | 成金 | 所持メダルが5,000枚を超える | `stats.maxCredits` | `>= 5000` |
| 6 | `n_credit_10000` | 1枚160円レートで売れねえかなあ | 所持メダルが10,000枚を超える | `stats.maxCredits` | `>= 10000` |
| 7 | `n_refill_1` | 起死回生の補給 | メダル枯渇時に無料補給を利用する | `stats.refillCount` | `>= 1` |
| 8 | `n_green_50` | 緑の恩恵 | 緑パッシブ（4枚で1WIN）で累計50WIN獲得する | `stats.greenPassiveWins` | `>= 50` |
| 9 | `n_slot_hit_1` | 初当たり | 3リールスロットで揃える | `stats.slotHits` | `>= 1` |
| 10 | `n_slot_hit_50` | スロット職人 | 3リールスロットを累計50回揃える | `stats.slotHits` | `>= 50` |
| 11 | `n_odd_mode` | 奇数マイスター | 奇数を揃えて確変に突入する | `stats.oddModeEntries` | `>= 1` |
| 12 | `n_neo_mode` | ネオの幕開け | 7を揃えてネオ確変に突入する | `stats.neoModeEntries` | `>= 1` |
| 13 | `n_neo_survive` | ネオの意地 | ネオ確変中に偶数揃いを耐え抜く | `stats.neoEvenSurvived` | `>= 1` |
| 14 | `n_stock_16` | 保留オーバーフロー | 紫パッシブ中に保留を16個（紫点灯）まで貯める | `stats.maxStockCount` | `>= 16` |
| 15 | `n_purple_chain` | 爆速リール | 紫の倍速回転中に2連続以上で揃える | `stats.purpleFastChainWins` | `>= 2` |
| 16 | `n_ball_birth` | たまお／たまこ誕生 | 白玉を排出する（命名・ランダム含む） | `stats.whiteBallsSpawned` | `>= 1` |
| 17 | `n_commentary_50` | 実況デビュー | 実況テロップが累計50回表示される | `stats.commentaryCount` | `>= 50` |
| 18 | `n_single_win_500` | 金持ちの余裕 | 1度の払い出しで500WIN以上を獲得する | `stats.maxSingleWin` | `>= 500` |
| 19 | `n_failsafe` | フェールセーフ救済 | 1分フェールセーフの発動を経験する | `stats.failsafeTriggered` | `>= 1` |
| 20 | `n_item_use_1` | はじめてのアイテム | いずれかのアイテムを1回使用する | `stats.totalItemsUsed` | `>= 1` |
| 21 | `n_item_use_30` | アイテムコレクター | アイテムを累計30回使用する | `stats.totalItemsUsed` | `>= 30` |
| 22 | `n_slot_expand_10` | 枠拡張マスター | インベントリ枠を10枠以上まで拡張する | `stats.inventoryMaxSlots` | `>= 10` |
| 23 | `n_modal_full` | 入替か変換か | インベントリ満杯モーダルを操作する | `stats.fullInventoryModalCount` | `>= 1` |
| 24 | `n_zukan_8` | 図鑑コンプリート | 全8色の顔・進化履歴を記録する | `stats.collectedFacesCount` | `>= 8` |

### 3.2 【育成・抽選】カテゴリ（`growth`：26個）

| # | ID | 実績名 | 説明 | 統計キー / 条件 | 閾値 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 25 | `g_rank_blue` | 青の覚醒 | 青ランクへ進化する | `stats.reachedRankBlue` | `>= 1` |
| 26 | `g_rank_yellow` | 黄の知性 | 黄ランクへ進化する | `stats.reachedRankYellow` | `>= 1` |
| 27 | `g_rank_purple` | 紫の怪奇 | 紫ランクへ進化する | `stats.reachedRankPurple` | `>= 1` |
| 28 | `g_rank_green` | 緑の癒やし | 緑ランクへ進化する | `stats.reachedRankGreen` | `>= 1` |
| 29 | `g_rank_red` | 赤の衝撃 | 赤ランクへ進化する | `stats.reachedRankRed` | `>= 1` |
| 30 | `g_rank_gold` | 金の輝き | 金ランクへ進化する | `stats.reachedRankGold` | `>= 1` |
| 31 | `g_rank_rainbow` | 虹の降臨 | 虹ランクへ進化する | `stats.reachedRankRainbow` | `>= 1` |
| 32 | `g_rankup_x2` | 2段跳び進化 | クルーンで「ランクアップ×2」を引く | `stats.rankUpX2Count` | `>= 1` |
| 33 | `g_kruun_tilt_30` | 傾け職人 | クルーンの傾け操作を累計30回行う | `stats.kruunTiltActions` | `>= 30` |
| 34 | `g_reset_20` | 白帰還の常連 | 白リセットを累計20回経験する | `stats.whiteResetCount` | `>= 20` |
| 35 | `g_item_keep` | 全財産キープ | アイテムGET枠で所持数を維持したまま生還する | `stats.itemKeepSurvived` | `>= 1` |
| 36 | `g_min_win` | 赤の恥さらし | クルーンで最小WIN枠に当選してしまう | `stats.kruunMinWinHits` | `>= 1` |
| 37 | `g_grow_jpc_1` | グロウJPC初陣 | グロウJPCに突入する | `stats.enteredGrowJPC` | `>= 1` |
| 38 | `g_grow_3sec` | 3秒の証明 | グロウJPCの中央チェッカー3秒判定を突破する | `stats.growJpc3SecCleared` | `>= 1` |
| 39 | `g_grow_jp` | グロウJP制覇 | グロウJPを獲得する | `stats.wonGrowJP` | `>= 1` |
| 40 | `g_doubleup_try` | ダブルアップ挑戦者 | グロウJP後にダブルアップへ挑戦する | `stats.doubleUpAttempts` | `>= 1` |
| 41 | `g_doubleup_3x` | 神引き3倍 | ダブルアップで大成功（3倍）を引き当てる | `stats.doubleUpTripleWins` | `>= 1` |
| 42 | `g_doubleup_fail` | 無念の散り際 | ダブルアップに失敗する | `stats.doubleUpFails` | `>= 1` |
| 43 | `g_rainbow_jpc` | レインボーJPC突入 | レインボーJPCに突入する | `stats.enteredRainbowJPC` | `>= 1` |
| 44 | `g_rainbow_jp` | 虹の頂点 | レインボーJPを獲得する | `stats.wonRainbowJP` | `>= 1` |
| 45 | `g_w_jackpot` | Wジャックポット | グロウJPとレインボーJPの両方を獲得する | `stats.wonGrowJP >= 1 && stats.wonRainbowJP >= 1` | 両方1以上 |
| 46 | `g_item_engineer` | 技術者証明 | アイテム「技術者証明」を使用する | `stats.usedEngineerCert` | `>= 1` |
| 47 | `g_item_mad` | マッドサイエンティスト | アイテム「マッドサイエンティスト」を使用する | `stats.usedMadScientist` | `>= 1` |
| 48 | `g_growth_item` | 成長の連鎖 | アイテム「成長」または「圧倒的成長！」を使用する | `stats.usedGrowthItems` | `>= 1` |
| 49 | `g_keep_status` | 現状維持の結界 | 「現状維持」で白リセットを回避する | `stats.usedKeepStatus` | `>= 1` |
| 50 | `g_sp_trinity` | SP三種の神器 | `UPPER`・`RUNKER`・`JACKER` をすべて発動する | `stats.usedSpUpper >= 1 && stats.usedSpRunker >= 1 && stats.usedSpJacker >= 1` | 全種1以上 |