# audio フォルダ（リネーム不要・色別BGM／ランダム再生対応）

指定フォルダ直下に音声ファイル（`.mp3` / `.wav` / `.ogg` / `.m4a` / `.aac` / `.flac` / `.webm`）を **ファイル名の変更なし**（日本語・スペースOK）で配置するだけで自動で読み込まれます。
同じフォルダに **複数曲** 入っている場合は、**ランダムに1曲** を選んで再生します（BGMは曲終了ごとに別曲をランダム選曲します）。

---

## フォルダ構成（全27枠）

### 通常プッシャーBGM（ボールの色ごと）
- `audio/bgm/white/`   : 白玉滞留中のBGM
- `audio/bgm/blue/`    : 青玉滞留中のBGM
- `audio/bgm/yellow/`  : 黄玉滞留中のBGM
- `audio/bgm/purple/`  : 紫玉滞留中のBGM
- `audio/bgm/green/`   : 緑玉滞留中のBGM
- `audio/bgm/red/`     : 赤玉滞留中のBGM
- `audio/bgm/gold/`    : 金玉滞留中のBGM
- `audio/bgm/rainbow/` : 虹玉滞留中のBGM

### 抽選BGM
- `audio/bgm/kruun/`       : ランクアップクルーン／体験クルーンBGM
- `audio/bgm/jpc/`         : グロウJPC／ダブルアップBGM
- `audio/bgm/rainbow_jpc/` : レインボーJPC専用BGM

### 効果音（SE）
- `audio/se/medal/`              : メダル投入音
- `audio/se/payout/`             : メダル払い出し音（短音は1枚ごとに再生、長めのジャラジャラ音は連続払い出し中に自動で重ねず再生）
- `audio/se/win/`                : 手前落下メダル獲得音
- `audio/se/lottery_win/`        : クルーン・JPC・アイテムWIN獲得音
- `audio/se/slot_win/`           : スロット当選WIN獲得音
- `audio/se/slot_start/`         : スロット回転開始音
- `audio/se/slot_stop/`          : スロット各リール停止音
- `audio/se/slot_reach/`         : 「リーチ！」テロップ表示音
- `audio/se/slot_tease/`         : 「…くるか！？」揺れ演出開始音
- `audio/se/slot_reverse_start/` : 激熱「逆回転…」開始音
- `audio/se/slot_reverse_stop/`  : 激熱逆回転で奇数が止まるたびの音
- `audio/se/chucker/`            : スロット用チェッカー通過音（プッシャー盤面）
- `audio/se/kruun_chucker/`      : クルーン＆JPCチェッカー確定音
- `audio/se/evolve/`             : ランクアップ進化音
- `audio/se/reset/`              : 白リセット音
- `audio/se/jp/`                 : ジャックポットファンファーレ

※フォルダが空の枠は、エラー停止せず内蔵 WebAudio パステルシンセ音源へ自動フォールバックします（通常BGMも8色ごとに音階・テンポが変化します）。

---

## 反映方法（3通りに対応）

1. **ゲーム内から直接読込（リネーム不要・即反映）**
   - 設定モーダル（⚙️）→「📁 audioフォルダ読込（リネーム不要）」ボタンから `audio` フォルダを選択すると、その場で全16枠の音源を自動認識します。
2. **バッチファイルで自動リスト生成（`file://` 直開き対応）**
   - 音源を配置・入れ替えた後に `audio/update_audio_list.bat` をダブルクリックすると、`js/audio-manifest.js` が自動更新され、次回から `index.html` を直接開くだけで反映されます。
3. **ローカルHTTPサーバー経由（自動スキャン）**
   - ディレクトリ一覧を返すローカルサーバー（例：Python `http.server` 等）で開いた場合は、各フォルダを自動走査して新しいファイルを即認識します。
