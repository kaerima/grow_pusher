// @ts-check
/**
 * @file ball-face.js
 * @description 色別ベース球体（転がり光沢・色調変化）＋カメラ正対顔レイヤー（ラフ8種忠実再現＋6表情差分＋PNG差替対応）
 */

(function initBallFaceModule(global) {
  'use strict';

  const GrowPusher = (global.GrowPusher = global.GrowPusher || {});
  const ConfigMod = GrowPusher.Config;

  /**
   * @typedef {import('./config.js').RankId} RankId
   * @typedef {import('./config.js').ExpressionId} ExpressionId
   */

  /**
   * image/ 配下の全11ファイルのプリロード検証結果キャッシュ
   * @type {Record<string, { loaded: boolean, error: boolean, path: string }>}
   */
  const assetStatusMap = {};

  /** @type {Record<string, any>} */
  const faceTextureCache = {};

  /** @type {Record<string, any>} */
  const spherePatternTextureCache = {};

  /** @type {any} */
  let studioEnvMapCache = null;

  /**
   * 鏡面ゴールド玉・虹メタリック用のスタジオ環境マップ（正距円筒図法 512x256）を生成する
   * 参考画像のような「強い白ソフトボックスハイライト＋赤道の締まったブロンズ水平線＋明るいシャンパン照り返し」を再現
   * @returns {any} THREE.CanvasTexture
   */
  function getOrCreateStudioEnvMap() {
    if (studioEnvMapCache) {
      return studioEnvMapCache;
    }
    const W = 512;
    const H = 256;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // ベース縦グラデーション：天井（明るいウォームホワイト）→ 赤道（締まった濃いブロンズ）→ 下部（シャンパンゴールドの照り返し）
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0.0, '#fffdf5');
      bg.addColorStop(0.16, '#ffe59c');
      bg.addColorStop(0.36, '#c77c28');
      bg.addColorStop(0.47, '#3b1e08');
      bg.addColorStop(0.51, '#1a0c02');
      bg.addColorStop(0.55, '#a86522');
      bg.addColorStop(0.66, '#f5ba6e');
      bg.addColorStop(0.84, '#ffe1a6');
      bg.addColorStop(0.95, '#91501a');
      bg.addColorStop(1.0, '#361a05');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // 赤道の上下にスタジオの白いソフトボックス反射パネル（くっきり高輝度＋柔らかい外縁）
      const softboxes = [
        { x: 96, y: 66, w: 86, h: 48, blur: 10 },
        { x: 256, y: 54, w: 120, h: 52, blur: 12 },
        { x: 406, y: 74, w: 72, h: 44, blur: 9 },
        { x: 184, y: 112, w: 40, h: 24, blur: 7 },
        { x: 342, y: 116, w: 44, h: 26, blur: 7 },
        { x: 145, y: 162, w: 78, h: 30, blur: 12 },
        { x: 368, y: 168, w: 68, h: 26, blur: 12 }
      ];
      softboxes.forEach(function drawSoftbox(b) {
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = '#fff7d6';
        ctx.shadowBlur = b.blur;
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, b.w * 0.5, b.h * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 中央付近の締まったダーク反射アクセント（球体の立体感・金属コントラストを強化）
      ctx.save();
      ctx.fillStyle = 'rgba(28, 12, 2, 0.72)';
      ctx.fillRect(0, 122, W, 10);
      ctx.fillStyle = 'rgba(255, 250, 230, 0.85)';
      ctx.fillRect(42, 18, 428, 8);
      ctx.restore();
    }
    const tex = new global.THREE.CanvasTexture(canvas);
    if (global.THREE.EquirectangularReflectionMapping !== undefined) {
      tex.mapping = global.THREE.EquirectangularReflectionMapping;
    }
    tex.needsUpdate = true;
    studioEnvMapCache = tex;
    return tex;
  }

  /**
   * image/ 配下の全11アセット（顔ラフ8枚＋参考画像3枚）のパス疎通をプリロード確認する
   * @returns {Promise<Record<string, { loaded: boolean, error: boolean, path: string }>>}
   */
  function preloadAllReferenceAssets() {
    const assetsCfg = ConfigMod.CONFIG.assets;
    /** @type {Array<{ key: string, path: string }>} */
    const targets = [];

    Object.keys(assetsCfg.roughFaceImages).forEach(function pushFace(key) {
      targets.push({ key: 'face_' + key, path: assetsCfg.roughFaceImages[key] });
    });
    Object.keys(assetsCfg.referenceImages).forEach(function pushRef(key) {
      targets.push({ key: 'ref_' + key, path: assetsCfg.referenceImages[key] });
    });

    const promises = targets.map(function loadSingle(item) {
      return new Promise(function resolveAsset(resolve) {
        const img = new Image();
        assetStatusMap[item.key] = { loaded: false, error: false, path: item.path };
        img.onload = function onImgLoad() {
          assetStatusMap[item.key].loaded = true;
          resolve();
        };
        img.onerror = function onImgErr() {
          assetStatusMap[item.key].error = true;
          console.warn('[GrowPusher.BallFace] 画像読込警告:', item.path);
          resolve();
        };
        img.src = item.path;
      });
    });

    return Promise.all(promises).then(function returnMap() {
      return assetStatusMap;
    });
  }

  /** @type {any} */
  let sharedGlitterBumpTex = null;

  /**
   * 決定論的疑似乱数（ラメ粒配置を全フレーム安定させる）
   * @param {number} seed
   * @returns {() => number}
   */
  function createSeededRandom(seed) {
    let s = seed >>> 0;
    return function nextRand() {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /**
   * ラメ粒の凹凸反射を表現する共通 bumpMap テクスチャを生成する
   * @returns {any} THREE.CanvasTexture
   */
  function getOrCreateGlitterBumpTexture() {
    if (sharedGlitterBumpTex) {
      return sharedGlitterBumpTex;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#404040';
      ctx.fillRect(0, 0, 512, 256);
      const rand = createSeededRandom(20261220);
      for (let i = 0; i < 320; i += 1) {
        const x = rand() * 512;
        const y = 14 + rand() * 228;
        const r = 1.6 + rand() * 3.4;
        ctx.fillStyle = i % 3 === 0 ? '#ffffff' : '#b8b8b8';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new global.THREE.CanvasTexture(canvas);
    tex.wrapS = global.THREE.RepeatWrapping;
    tex.wrapT = global.THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    sharedGlitterBumpTex = tex;
    return tex;
  }

  /**
   * 転がり視認性を高めるラメ入り・斜めオーロラ帯テクスチャ(512x256)を生成する
   * @param {RankId} rankId
   * @returns {any} THREE.CanvasTexture
   */
  function getOrCreateSphereSurfaceTexture(rankId) {
    if (spherePatternTextureCache[rankId]) {
      return spherePatternTextureCache[rankId];
    }

    const W = 512;
    const H = 256;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }

    const rankDef = ConfigMod.getRankDef(rankId);

    if (rankId === 'rainbow') {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0.0, '#ffb8d4');
      grad.addColorStop(0.2, '#ffe099');
      grad.addColorStop(0.4, '#ffffad');
      grad.addColorStop(0.6, '#b3ffe0');
      grad.addColorStop(0.8, '#b3e6ff');
      grad.addColorStop(1.0, '#e5c2ff');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    } else if (rankId === 'gold') {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0.0, '#fff8c4');
      grad.addColorStop(0.3, '#ffe055');
      grad.addColorStop(0.65, '#ffd026');
      grad.addColorStop(1.0, '#fff2a6');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    } else if (rankId === 'white') {
      // 白玉は淡いパールグラデーションにしてラメ粒と回転が映えるようにする
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0.0, '#f4f8ff');
      grad.addColorStop(0.5, '#fffdf9');
      grad.addColorStop(1.0, '#fdeff6');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = rankDef.sphereHex;
      ctx.fillRect(0, 0, W, H);
    }

    // どの軸で転がっても回転が一目で分かる斜めスパイラル・パールリボン帯
    ctx.save();
    const ribbonPalette =
      rankId === 'white'
        ? ['rgba(165, 205, 255, 0.34)', 'rgba(255, 175, 215, 0.30)']
        : ['rgba(255, 255, 255, 0.36)', 'rgba(255, 240, 175, 0.28)'];
    for (let band = 0; band < 2; band += 1) {
      ctx.strokeStyle = ribbonPalette[band];
      ctx.lineWidth = 22;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 8) {
        const phase = (x / W) * Math.PI * 2 + band * Math.PI;
        const y = H * 0.5 + Math.sin(phase) * (H * 0.3);
        if (x === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }
    ctx.restore();

    // ホログラム・ラメフレーク約280粒を球面全体へ散布（ダイヤ・丸・キラキラ星）
    const rand = createSeededRandom(rankDef.index * 7919 + 4242);
    const flakeColors =
      rankId === 'white' || rankId === 'yellow'
        ? ['#7cc6ff', '#ff9ec8', '#ffd166', '#b794f4', '#6ee7b7', '#ffffff']
        : ['#ffffff', '#fff3a8', '#ffd1ec', '#b8f2ff', '#e0c3ff', '#ffe28a'];

    for (let i = 0; i < 280; i += 1) {
      const fx = rand() * W;
      const fy = 12 + rand() * (H - 24);
      const size = 2.0 + rand() * 4.8;
      const color = flakeColors[i % flakeColors.length];
      const alpha = 0.55 + rand() * 0.42;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.translate(fx, fy);
      ctx.rotate(rand() * Math.PI);

      if (i % 5 === 0) {
        // 4芒星ラメ（回転マーカーとして視認性抜群）
        drawStarSparkle(ctx, 0, 0, size * 1.45, color);
      } else if (i % 2 === 0) {
        // ダイヤ型グリッターフレーク
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size * 0.72, 0);
        ctx.lineTo(0, size);
        ctx.lineTo(-size * 0.72, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        // 丸ホログラム粒
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const tex = new global.THREE.CanvasTexture(canvas);
    tex.wrapS = global.THREE.RepeatWrapping;
    tex.wrapT = global.THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    spherePatternTextureCache[rankId] = tex;
    return tex;
  }

  /**
   * 差し替え用PNGパスが指定されている場合に解決する
   * @param {RankId} rankId
   * @param {ExpressionId} expression
   * @returns {string | null}
   */
  function resolveOverrideSpritePath(rankId, expression) {
    const entry = ConfigMod.CONFIG.assets.faceSpriteOverrides[rankId];
    if (!entry) {
      return null;
    }
    if (typeof entry === 'string') {
      return entry;
    }
    if (typeof entry === 'object') {
      return entry[expression] || entry.normal || null;
    }
    return null;
  }

  /**
   * キャンバス上に各ランクのラフ画特徴＋表情差分を描画する
   * @param {CanvasRenderingContext2D} ctx
   * @param {RankId} rankId
   * @param {ExpressionId} expression
   */
  function drawProceduralFace(ctx, rankId, expression) {
    const w = 256;
    const h = 256;
    ctx.clearRect(0, 0, w, h);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const inkColor = '#2c3325';
    ctx.strokeStyle = inkColor;
    ctx.fillStyle = inkColor;

    // イベント表情の共通オーバーレイ下地（進化時ほっぺ等）
    if (expression === 'evolve') {
      ctx.fillStyle = 'rgba(255, 130, 165, 0.42)';
      ctx.beginPath();
      ctx.ellipse(68, 152, 22, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(188, 152, 22, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = inkColor;
    }

    // ランク固有アクセサリー（黄の丸メガネ、金のサングラス、虹の劇画太眉）
    const hasYellowGlasses = rankId === 'yellow';
    const hasGoldSunglasses = rankId === 'gold';
    const hasRainbowBrows = rankId === 'rainbow';

    if (expression === 'shock') {
      drawShockFace(ctx, hasYellowGlasses, hasGoldSunglasses);
      ctx.restore();
      return;
    }

    if (expression === 'evolve') {
      drawEvolveFace(ctx, hasYellowGlasses, hasGoldSunglasses);
      ctx.restore();
      return;
    }

    if (expression === 'yawn') {
      drawYawnFace(ctx, hasYellowGlasses, hasGoldSunglasses, hasRainbowBrows);
      ctx.restore();
      return;
    }

    if (expression === 'brave') {
      drawBraveFace(ctx, rankId, hasYellowGlasses, hasGoldSunglasses);
      ctx.restore();
      return;
    }

    const isBlink = expression === 'blink';
    drawRankSignatureFace(ctx, rankId, isBlink);
    ctx.restore();
  }

  /**
   * クルーン落下時等の「びっくり（shock）」表情を描画
   * @param {CanvasRenderingContext2D} ctx
   * @param {boolean} withGlasses
   * @param {boolean} withSunglasses
   */
  function drawShockFace(ctx, withGlasses, withSunglasses) {
    ctx.lineWidth = 5.5;
    if (withGlasses) {
      drawYellowGlassesFrame(ctx);
    }
    if (withSunglasses) {
      // サングラスが少し上にずれてびっくり目が見える演出
      drawGoldSunglasses(ctx, -26);
    }
    // 見開いた縦長目（red.jpg準拠：左右個別に beginPath して目間の横線を防止）
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(98, 102, 20, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(158, 102, 20, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2c3325';
    ctx.beginPath();
    ctx.arc(98, 104, 5, 0, Math.PI * 2);
    ctx.arc(158, 104, 5, 0, Math.PI * 2);
    ctx.fill();

    // 汗マーク
    drawSweatDrops(ctx);

    // 縦に開いた口
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(128, 174, 16, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  /**
   * 進化時の「キラキラ喜び（evolve）」表情を描画
   * @param {CanvasRenderingContext2D} ctx
   * @param {boolean} withGlasses
   * @param {boolean} withSunglasses
   */
  function drawEvolveFace(ctx, withGlasses, withSunglasses) {
    ctx.lineWidth = 5.5;
    if (withGlasses) {
      drawYellowGlassesFrame(ctx);
    }
    if (withSunglasses) {
      drawGoldSunglasses(ctx, -18);
    }

    drawStarSparkle(ctx, 96, 102, 20, '#2c3325');
    drawStarSparkle(ctx, 160, 102, 20, '#2c3325');
    drawStarSparkle(ctx, 54, 70, 11, '#ffb703');
    drawStarSparkle(ctx, 204, 68, 12, '#ffb703');

    // 満面の笑顔口
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath();
    ctx.arc(128, 156, 26, 0, Math.PI, false);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  /**
   * アイドル時の「あくび（yawn）」表情を描画
   * @param {CanvasRenderingContext2D} ctx
   * @param {boolean} withGlasses
   * @param {boolean} withSunglasses
   * @param {boolean} withThickBrows
   */
  function drawYawnFace(ctx, withGlasses, withSunglasses, withThickBrows) {
    ctx.lineWidth = 5.5;
    if (withThickBrows) {
      drawRainbowThickBrows(ctx, -6);
    }
    if (withGlasses) {
      drawYellowGlassesFrame(ctx);
    }
    if (withSunglasses) {
      drawGoldSunglasses(ctx, 0);
    } else {
      // 眠そうな閉じ目
      ctx.beginPath();
      ctx.arc(96, 106, 18, 0.15 * Math.PI, 0.85 * Math.PI, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(160, 106, 18, 0.15 * Math.PI, 0.85 * Math.PI, false);
      ctx.stroke();
    }

    // 目尻の涙粒
    ctx.fillStyle = '#8ecae6';
    ctx.beginPath();
    ctx.arc(182, 115, 6, 0, Math.PI * 2);
    ctx.fill();

    // ふわっと開いたあくび口
    ctx.fillStyle = '#ffafcc';
    ctx.beginPath();
    ctx.ellipse(128, 168, 18, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  /**
   * JPC中の「勇ましい（brave）」表情を描画
   * @param {CanvasRenderingContext2D} ctx
   * @param {RankId} rankId
   * @param {boolean} withGlasses
   * @param {boolean} withSunglasses
   */
  function drawBraveFace(ctx, rankId, withGlasses, withSunglasses) {
    ctx.lineWidth = 6;
    if (rankId === 'rainbow') {
      drawRainbowThickBrows(ctx, 0);
    } else {
      // キリッとした勇ましい釣り眉
      ctx.beginPath();
      ctx.moveTo(72, 76);
      ctx.lineTo(114, 92);
      ctx.moveTo(184, 76);
      ctx.lineTo(142, 92);
      ctx.stroke();
    }

    if (withGlasses) {
      drawYellowGlassesFrame(ctx);
    }

    if (withSunglasses) {
      drawGoldSunglasses(ctx, 0);
    } else {
      // 力強い瞳（左右個別に beginPath して目間の横線を防止）
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(96, 108, 18, 15, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(160, 108, 18, 15, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#2c3325';
      ctx.beginPath();
      ctx.arc(98, 108, 8, 0, Math.PI * 2);
      ctx.arc(158, 108, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(95, 104, 3, 0, Math.PI * 2);
      ctx.arc(155, 104, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 頼もしく結んだニヤリ口
    ctx.beginPath();
    ctx.moveTo(98, 166);
    ctx.quadraticCurveTo(128, 178, 162, 156);
    ctx.stroke();
  }

  /**
   * image/{white..rainbow}.jpg の8種ラフ画を忠実に再現した通常顔＆瞬き差分を描画
   * @param {CanvasRenderingContext2D} ctx
   * @param {RankId} rankId
   * @param {boolean} isBlink
   */
  function drawRankSignatureFace(ctx, rankId, isBlink) {
    ctx.lineWidth = 5.5;

    switch (rankId) {
      case 'white': {
        // white.jpg: 黒目がちの縦楕円目（白い縦ハイライト）＋ ω 口
        if (isBlink) {
          drawClosedArcEyes(ctx, 102, 154, 104);
        } else {
          ctx.fillStyle = '#2c3325';
          ctx.beginPath();
          ctx.ellipse(102, 102, 14, 24, 0, 0, Math.PI * 2);
          ctx.ellipse(154, 102, 14, 24, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(102, 99, 3.2, 8, 0, 0, Math.PI * 2);
          ctx.ellipse(154, 99, 3.2, 8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // ω 口
        ctx.beginPath();
        ctx.moveTo(113, 156);
        ctx.quadraticCurveTo(116, 170, 127, 161);
        ctx.quadraticCurveTo(138, 170, 143, 158);
        ctx.stroke();
        break;
      }

      case 'blue': {
        // blue.jpg: 白目枠の大きな縦楕円＋少し上向きの黒目＋やさしい小口スマイル
        if (isBlink) {
          drawClosedArcEyes(ctx, 98, 158, 104);
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(98, 102, 20, 30, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.ellipse(158, 102, 20, 30, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#2c3325';
          ctx.beginPath();
          ctx.ellipse(98, 93, 5.5, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(157, 93, 5.5, 11, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.moveTo(114, 160);
        ctx.quadraticCurveTo(128, 172, 142, 160);
        ctx.stroke();
        break;
      }

      case 'yellow': {
        // yellow.jpg: 大きな丸メガネ＋ぐるぐる黒目＋前歯2本の笑顔口
        drawYellowGlassesFrame(ctx);
        if (isBlink) {
          drawClosedArcEyes(ctx, 92, 164, 104);
        } else {
          ctx.fillStyle = '#2c3325';
          ctx.beginPath();
          ctx.arc(93, 104, 10, 0, Math.PI * 2);
          ctx.arc(163, 102, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(91, 101, 2.5, 0, Math.PI * 2);
          ctx.arc(161, 99, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        // D型の開いた口＋左上2本の前歯
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(102, 156);
        ctx.lineTo(156, 151);
        ctx.quadraticCurveTo(158, 194, 128, 194);
        ctx.quadraticCurveTo(100, 194, 102, 156);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 出っ歯2本
        ctx.fillStyle = '#ffffff';
        ctx.strokeRect(111, 156, 8, 15);
        ctx.strokeRect(119, 155, 8, 16);
        break;
      }

      case 'purple': {
        // purple.jpg: 鋭いV字つり目＋縦黒目＋縦長の驚き/叫び口
        if (isBlink) {
          ctx.beginPath();
          ctx.moveTo(70, 98);
          ctx.lineTo(116, 110);
          ctx.moveTo(186, 98);
          ctx.lineTo(140, 110);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(66, 86);
          ctx.lineTo(118, 102);
          ctx.quadraticCurveTo(104, 130, 74, 116);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(190, 82);
          ctx.lineTo(138, 102);
          ctx.quadraticCurveTo(152, 130, 184, 114);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#2c3325';
          ctx.beginPath();
          ctx.ellipse(95, 105, 5.5, 12, 0, 0, Math.PI * 2);
          ctx.ellipse(160, 105, 5.5, 12, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // 縦長の口
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(128, 173, 15, 25, 0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'green': {
        // green.jpg: にっこり二重アーチの細目＋目尻の笑い皺＋開いた笑顔口
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(95, 108, 23, 1.12 * Math.PI, 1.88 * Math.PI, false);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(95, 114, 21, 1.15 * Math.PI, 1.85 * Math.PI, false);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(161, 106, 23, 1.12 * Math.PI, 1.88 * Math.PI, false);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(161, 112, 21, 1.15 * Math.PI, 1.85 * Math.PI, false);
        ctx.stroke();

        // 目尻のちょんちょん
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(68, 108);
        ctx.lineTo(64, 112);
        ctx.moveTo(188, 106);
        ctx.lineTo(192, 110);
        ctx.stroke();

        // 笑顔の開いた口
        ctx.lineWidth = 5.5;
        ctx.fillStyle = '#ffffff';
        if (isBlink) {
          ctx.beginPath();
          ctx.moveTo(108, 158);
          ctx.quadraticCurveTo(128, 172, 148, 156);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(106, 156);
          ctx.quadraticCurveTo(128, 158, 150, 150);
          ctx.quadraticCurveTo(154, 182, 128, 182);
          ctx.quadraticCurveTo(104, 182, 106, 156);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        break;
      }

      case 'red': {
        // red.jpg: 縦長白目見開き＋目の下の震え線＋周囲の汗＋縦開きの驚き口
        if (isBlink) {
          drawClosedArcEyes(ctx, 98, 158, 104);
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(98, 98, 20, 35, 0.04, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.ellipse(156, 98, 19, 35, -0.04, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // 目の下の震え線
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(76, 128);
          ctx.lineTo(81, 136);
          ctx.moveTo(175, 128);
          ctx.lineTo(171, 136);
          ctx.stroke();
        }
        ctx.lineWidth = 4;
        drawSweatDrops(ctx);

        ctx.lineWidth = 5;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(128, 174, 14, 24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(128, 180, 12, 1.1 * Math.PI, 1.9 * Math.PI, false);
        ctx.stroke();
        break;
      }

      case 'gold': {
        // gold.jpg: クールな黒サングラス＋片上がりニヤリ口
        drawGoldSunglasses(ctx, isBlink ? 2 : 0);
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.moveTo(114, 170);
        ctx.quadraticCurveTo(132, 174, 150, 150);
        ctx.stroke();
        break;
      }

      case 'rainbow': {
        // rainbow.jpg: 極太斜線シェード眉＋鋭い四角目＋鼻筋＋一文字の渋い口
        drawRainbowThickBrows(ctx, 0);
        ctx.lineWidth = 4.5;
        if (isBlink) {
          ctx.beginPath();
          ctx.moveTo(72, 112);
          ctx.lineTo(118, 116);
          ctx.moveTo(140, 116);
          ctx.lineTo(188, 110);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(72, 106);
          ctx.lineTo(118, 112);
          ctx.lineTo(115, 123);
          ctx.lineTo(76, 120);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(140, 113);
          ctx.lineTo(188, 103);
          ctx.lineTo(186, 117);
          ctx.lineTo(143, 121);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#2c3325';
          ctx.beginPath();
          ctx.ellipse(98, 116, 3.5, 6, 0, 0, Math.PI * 2);
          ctx.ellipse(159, 114, 3.5, 6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // 鼻筋
        ctx.beginPath();
        ctx.moveTo(128, 118);
        ctx.lineTo(129, 138);
        ctx.lineTo(132, 146);
        ctx.stroke();

        // 渋いへの字口
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(106, 178);
        ctx.quadraticCurveTo(128, 171, 150, 177);
        ctx.stroke();
        break;
      }
    }
  }

  /**
   * 閉じた目の共通描画
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} leftX
   * @param {number} rightX
   * @param {number} y
   */
  function drawClosedArcEyes(ctx, leftX, rightX, y) {
    ctx.beginPath();
    ctx.arc(leftX, y, 16, 0.1 * Math.PI, 0.9 * Math.PI, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rightX, y, 16, 0.1 * Math.PI, 0.9 * Math.PI, false);
    ctx.stroke();
  }

  /**
   * yellow.jpg 用の丸メガネフレーム描画
   * @param {CanvasRenderingContext2D} ctx
   */
  function drawYellowGlassesFrame(ctx) {
    ctx.save();
    ctx.lineWidth = 5;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(92, 103, 35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(164, 101, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // ブリッジとツル
    ctx.beginPath();
    ctx.moveTo(127, 102);
    ctx.lineTo(130, 102);
    ctx.moveTo(28, 105);
    ctx.lineTo(57, 104);
    ctx.moveTo(198, 100);
    ctx.lineTo(228, 100);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * gold.jpg 用の黒サングラス描画
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} offsetY
   */
  function drawGoldSunglasses(ctx, offsetY) {
    ctx.save();
    const y = 98 + offsetY;
    ctx.lineWidth = 5;
    ctx.fillStyle = '#2d3a24';

    // テンプル＋トップバー
    ctx.beginPath();
    ctx.moveTo(28, y + 2);
    ctx.lineTo(228, y - 1);
    ctx.stroke();

    // 左レンズ
    ctx.beginPath();
    ctx.moveTo(74, y + 1);
    ctx.lineTo(118, y + 1);
    ctx.quadraticCurveTo(115, y + 32, 95, y + 32);
    ctx.quadraticCurveTo(75, y + 30, 74, y + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 右レンズ
    ctx.beginPath();
    ctx.moveTo(136, y);
    ctx.lineTo(182, y - 1);
    ctx.quadraticCurveTo(181, y + 28, 159, y + 29);
    ctx.quadraticCurveTo(138, y + 28, 136, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // レンズの白いツヤ
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(83, y + 8);
    ctx.lineTo(92, y + 18);
    ctx.moveTo(146, y + 8);
    ctx.lineTo(155, y + 18);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * rainbow.jpg 用の極太劇画眉毛を描画
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} offsetY
   */
  function drawRainbowThickBrows(ctx, offsetY) {
    ctx.save();
    ctx.fillStyle = '#2c3325';
    ctx.strokeStyle = '#2c3325';
    ctx.lineWidth = 4;

    ctx.beginPath();
    ctx.moveTo(68, 76 + offsetY);
    ctx.lineTo(120, 94 + offsetY);
    ctx.lineTo(116, 108 + offsetY);
    ctx.lineTo(64, 96 + offsetY);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(138, 94 + offsetY);
    ctx.lineTo(192, 68 + offsetY);
    ctx.lineTo(196, 86 + offsetY);
    ctx.lineTo(142, 106 + offsetY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /**
   * red.jpg 準拠の汗粒を描画
   * @param {CanvasRenderingContext2D} ctx
   */
  function drawSweatDrops(ctx) {
    const drops = [
      { x: 54, y: 92 },
      { x: 48, y: 128 },
      { x: 62, y: 146 },
      { x: 196, y: 78 },
      { x: 206, y: 98 },
      { x: 202, y: 126 }
    ];
    ctx.save();
    ctx.lineWidth = 3.5;
    drops.forEach(function drawDrop(pt) {
      ctx.beginPath();
      ctx.moveTo(pt.x - 3, pt.y - 5);
      ctx.quadraticCurveTo(pt.x, pt.y + 5, pt.x + 4, pt.y - 2);
      ctx.stroke();
    });
    ctx.restore();
  }

  /**
   * 4芒星キラキラを描画
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cx
   * @param {number} cy
   * @param {number} r
   * @param {string} color
   */
  function drawStarSparkle(ctx, cx, cy, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx + r * 0.22, cy - r * 0.22, cx + r, cy);
    ctx.quadraticCurveTo(cx + r * 0.22, cy + r * 0.22, cx, cy + r);
    ctx.quadraticCurveTo(cx - r * 0.22, cy + r * 0.22, cx - r, cy);
    ctx.quadraticCurveTo(cx - r * 0.22, cy - r * 0.22, cx, cy - r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /**
   * 指定ランク×表情の顔テクスチャを取得（PNGオーバーライドがあれば優先読込、なければCanvas生成）
   * @param {RankId} rankId
   * @param {ExpressionId} expression
   * @returns {any} THREE.Texture
   */
  function getFaceTexture(rankId, expression) {
    const cacheKey = rankId + '__' + expression;
    if (faceTextureCache[cacheKey]) {
      return faceTextureCache[cacheKey];
    }

    const overridePath = resolveOverrideSpritePath(rankId, expression);
    if (overridePath) {
      const loader = new global.THREE.TextureLoader();
      const loadedTex = loader.load(overridePath);
      faceTextureCache[cacheKey] = loadedTex;
      return loadedTex;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawProceduralFace(ctx, rankId, expression);
    }

    const tex = new global.THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    faceTextureCache[cacheKey] = tex;
    return tex;
  }

  /** @type {any} */
  let sharedSparklePointTex = null;

  /**
   * ボール内部のキラキララメ粒子(THREE.Points)用の星型アルファテクスチャを生成する
   * @returns {any} THREE.CanvasTexture
   */
  function getOrCreateSparklePointTexture() {
    if (sharedSparklePointTex) {
      return sharedSparklePointTex;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 64, 64);
      const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 28);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.85)');
      grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
      drawStarSparkle(ctx, 32, 32, 26, '#ffffff');
    }
    const tex = new global.THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    sharedSparklePointTex = tex;
    return tex;
  }

  /** @type {Record<string, any>} */
  const rimTextureCache = {};

  /**
   * ランク色に応じた外周リング＋左上の白いガラス反射弧テクスチャを生成する
   * @param {RankId} rankId
   * @returns {any} THREE.CanvasTexture
   */
  function getOrCreateRimRingTexture(rankId) {
    const cacheKey = rankId || 'white';
    if (rimTextureCache[cacheKey]) {
      return rimTextureCache[cacheKey];
    }
    const style = TRANSLUCENT_SHELL_STYLES[cacheKey] || TRANSLUCENT_SHELL_STYLES.white;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 256, 256);

      /** @type {string | CanvasGradient} */
      let ringStroke = style.outlineColor || '#ffffff';
      if (cacheKey === 'rainbow') {
        const rg = ctx.createLinearGradient(20, 20, 236, 236);
        rg.addColorStop(0.0, '#ff4d8d');
        rg.addColorStop(0.25, '#ffc800');
        rg.addColorStop(0.5, '#2ed573');
        rg.addColorStop(0.75, '#1e90ff');
        rg.addColorStop(1.0, '#a55eea');
        ringStroke = rg;
      }

      // 外周の柔らかいランク色グロウ
      ctx.save();
      ctx.strokeStyle = ringStroke;
      ctx.globalAlpha = 0.36;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(128, 128, 108, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 外周のくっきりしたランク色枠
      ctx.save();
      ctx.strokeStyle = ringStroke;
      ctx.globalAlpha = 0.96;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(128, 128, 108, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 左上のつやつや反射弧（全色共通で白）
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.92;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(128, 128, 86, Math.PI * 1.12, Math.PI * 1.46);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.arc(82, 59, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const tex = new global.THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    rimTextureCache[cacheKey] = tex;
    return tex;
  }

  /**
   * 全8ランクのシェル＆枠色＆金属/透明マテリアル定義
   * - white: ほぼ無色透明
   * - blue〜red: 濃いめのクリスタル透明＋内側ラメ
   * - gold / rainbow: 不透明メタリック質感
   */
  const TRANSLUCENT_SHELL_STYLES = Object.freeze({
    white: {
      color: '#f8fbff',
      emissive: '#e6f0ff',
      outlineColor: '#ffffff',
      opacity: 0.28,
      coreOpacity: 0.08,
      metalness: 0.04,
      roughness: 0.06,
      emissiveIntensity: 0.08,
      isMetallic: false,
      flakeColors: ['#ffffff', '#dceeff', '#ffe4f2', '#fff4cc', '#e5dcff']
    },
    blue: {
      color: '#1e9bff',
      emissive: '#0c5cb8',
      outlineColor: '#0e74db',
      opacity: 0.58,
      coreOpacity: 0.35,
      metalness: 0.1,
      roughness: 0.06,
      emissiveIntensity: 0.22,
      isMetallic: false,
      flakeColors: ['#ffffff', '#a8e6ff', '#d4f3ff', '#fff6b8', '#9ec5ff']
    },
    yellow: {
      color: '#ffcf14',
      emissive: '#c48600',
      outlineColor: '#d99800',
      opacity: 0.58,
      coreOpacity: 0.35,
      metalness: 0.1,
      roughness: 0.06,
      emissiveIntensity: 0.22,
      isMetallic: false,
      flakeColors: ['#ffffff', '#fff080', '#ffbe2e', '#ffe4c4', '#e0f7ff']
    },
    purple: {
      color: '#9b4dff',
      emissive: '#5a16a8',
      outlineColor: '#7b2cbf',
      opacity: 0.60,
      coreOpacity: 0.36,
      metalness: 0.1,
      roughness: 0.06,
      emissiveIntensity: 0.24,
      isMetallic: false,
      flakeColors: ['#ffffff', '#e0b8ff', '#ffa6e0', '#c8e7ff', '#fff3b0']
    },
    green: {
      color: '#1ec862',
      emissive: '#0f7a38',
      outlineColor: '#139c48',
      opacity: 0.58,
      coreOpacity: 0.35,
      metalness: 0.1,
      roughness: 0.06,
      emissiveIntensity: 0.22,
      isMetallic: false,
      flakeColors: ['#ffffff', '#9effc5', '#fff59e', '#9eeeff', '#d4ffea']
    },
    red: {
      color: '#f7344d',
      emissive: '#a81428',
      outlineColor: '#c91c34',
      opacity: 0.62,
      coreOpacity: 0.38,
      metalness: 0.1,
      roughness: 0.06,
      emissiveIntensity: 0.26,
      isMetallic: false,
      flakeColors: ['#ffffff', '#ffa1b5', '#ffd875', '#ffcce8', '#fff0d6']
    },
    gold: {
      color: '#ffd257',
      emissive: '#3d2200',
      outlineColor: '#d49400',
      opacity: 1.0,
      coreOpacity: 1.0,
      metalness: 0.96,
      roughness: 0.08,
      emissiveIntensity: 0.14,
      isMetallic: true,
      useEnvMap: true,
      useSurfaceMap: false,
      flakeColors: ['#ffffff', '#ffe680', '#ffd04d', '#fff8d6', '#ffb870']
    },
    rainbow: {
      color: '#ffffff',
      emissive: '#ffd6f5',
      outlineColor: '#c084fc',
      opacity: 1.0,
      coreOpacity: 1.0,
      metalness: 0.82,
      roughness: 0.10,
      emissiveIntensity: 0.34,
      isMetallic: true,
      useEnvMap: true,
      useSurfaceMap: true,
      flakeColors: ['#ff9ebb', '#ffe066', '#8ce8a8', '#8ad4ff', '#d8a8ff', '#ffffff']
    }
  });

  /**
   * 3D空間用の「全色透明感クリスタル球体＋内側3Dラメ内蔵＋カメラ正対顔スプライト」リグを生成する
   * @param {RankId} initialRank
   * @param {number} radius
   */
  function createBallRig(initialRank, radius) {
    const THREE = global.THREE;
    const rootGroup = new THREE.Group();

    const sphereGeo = new THREE.SphereGeometry(radius, 36, 32);
    const MaterialCtor = THREE.MeshPhysicalMaterial || THREE.MeshStandardMaterial;
    const sphereMat = new MaterialCtor({
      color: '#f8fbff',
      roughness: 0.06,
      metalness: 0.05,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05
    });
    const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
    sphereMesh.castShadow = true;
    sphereMesh.receiveShadow = false;
    sphereMesh.renderOrder = 3;

    // 1. 内側の淡い色芯（透明樹脂・ガラス玉の奥行き感を演出、白はほぼ無色）
    const coreGeo = new THREE.SphereGeometry(radius * 0.46, 20, 16);
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#f8fbff',
      roughness: 0.25,
      metalness: 0.05,
      transparent: true,
      opacity: 0.04,
      depthWrite: false
    });
    const innerCoreMesh = new THREE.Mesh(coreGeo, coreMat);
    innerCoreMesh.renderOrder = 0;
    sphereMesh.add(innerCoreMesh);

    // 2. ボール内側空間(r = 0.16R 〜 0.82R)に封入された3Dラメ粒子レイヤー（球体と一緒に回転）
    /** @type {any} */
    let sparklePoints = null;
    /** @type {Array<{ mesh: any, mat: any, colorIndex: number }>} */
    const innerFlakeEntries = [];
    if (THREE.BufferGeometry && THREE.Float32BufferAttribute && THREE.PointsMaterial && THREE.Points) {
      const sparkleCount = 150;
      const positions = new Float32Array(sparkleCount * 3);
      const colors = new Float32Array(sparkleCount * 3);
      const rand = createSeededRandom(98765);
      const paletteRgb = [
        [1.0, 1.0, 1.0],
        [0.72, 0.90, 1.0],
        [1.0, 0.78, 0.92],
        [1.0, 0.95, 0.68],
        [0.84, 0.78, 1.0]
      ];
      for (let i = 0; i < sparkleCount; i += 1) {
        const u = rand();
        const v = rand();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        // 表面ではなく球体内部(0.16R〜0.82R)に立体的に均一分布させる
        const rIn = radius * (0.16 + 0.66 * Math.cbrt(rand()));
        positions[i * 3] = rIn * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = rIn * Math.cos(phi);
        positions[i * 3 + 2] = rIn * Math.sin(phi) * Math.sin(theta);
        const col = paletteRgb[i % paletteRgb.length];
        colors[i * 3] = col[0];
        colors[i * 3 + 1] = col[1];
        colors[i * 3 + 2] = col[2];
      }
      const sparkleGeo = new THREE.BufferGeometry();
      sparkleGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      sparkleGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      const sparkleMat = new THREE.PointsMaterial({
        size: radius * 0.18,
        map: getOrCreateSparklePointTexture(),
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      });
      sparklePoints = new THREE.Points(sparkleGeo, sparkleMat);
      sparklePoints.renderOrder = 1;
      sphereMesh.add(sparklePoints);
    }

    // 3. 内側空間(r = 0.22R 〜 0.78R)に浮かぶ3D六角ラメフレーク片（転がり視認性と立体パララックスを強化）
    if (THREE.CircleGeometry) {
      const flakeGeo = new THREE.CircleGeometry(radius * 0.072, 6);
      const randChip = createSeededRandom(54321);
      const chipCount = 38;
      for (let c = 0; c < chipCount; c += 1) {
        const flakeMat = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          emissive: '#ffffff',
          emissiveIntensity: 0.35,
          metalness: 0.78,
          roughness: 0.14,
          side: THREE.DoubleSide !== undefined ? THREE.DoubleSide : 2
        });
        const chip = new THREE.Mesh(flakeGeo, flakeMat);
        const theta = randChip() * Math.PI * 2;
        const phi = Math.acos(2 * randChip() - 1);
        const rChip = radius * (0.22 + 0.56 * Math.cbrt(randChip()));
        chip.position.set(
          rChip * Math.sin(phi) * Math.cos(theta),
          rChip * Math.cos(phi),
          rChip * Math.sin(phi) * Math.sin(theta)
        );
        chip.rotation.set(randChip() * Math.PI, randChip() * Math.PI, randChip() * Math.PI);
        chip.renderOrder = 2;
        sphereMesh.add(chip);
        innerFlakeEntries.push({ mesh: chip, mat: flakeMat, colorIndex: c });
      }
    }

    // 4. 背面カリング輪郭シェル（全ランク共通・白い淵のみ）
    const outlineGeo = new THREE.SphereGeometry(radius * 1.055, 32, 24);
    const outlineMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.BackSide !== undefined ? THREE.BackSide : 1,
      transparent: true,
      opacity: 0.88,
      depthWrite: false
    });
    const outlineMesh = new THREE.Mesh(outlineGeo, outlineMat);
    outlineMesh.renderOrder = 0;
    sphereMesh.add(outlineMesh);

    rootGroup.add(sphereMesh);

    // 5. カメラ正対のランク色ガラス輪郭＆白ハイライトリング
    const rimMat = new THREE.SpriteMaterial({
      map: getOrCreateRimRingTexture(initialRank),
      transparent: true,
      depthWrite: false
    });
    const rimSprite = new THREE.Sprite(rimMat);
    rimSprite.scale.set(radius * 2.34, radius * 2.34, 1);
    rimSprite.renderOrder = 4;
    rootGroup.add(rimSprite);

    const faceMat = new THREE.SpriteMaterial({
      map: getFaceTexture(initialRank, 'normal'),
      transparent: true,
      depthWrite: false
    });
    const faceSprite = new THREE.Sprite(faceMat);
    faceSprite.scale.set(radius * 1.85, radius * 1.85, 1);
    faceSprite.renderOrder = 5;
    rootGroup.add(faceSprite);

    /** @type {RankId} */
    let currentRank = initialRank;
    /** @type {ExpressionId} */
    let currentExpr = 'normal';
    /** @type {ExpressionId | null} */
    let forcedExpr = null;
    let forcedTimerSec = 0;

    let nextBlinkInSec = 2.8 + Math.random() * 2.5;
    let blinkHoldSec = 0;
    let slowIdleSec = 0;
    let rainbowHueTime = 0;

    const camDirVec = new THREE.Vector3();

    /**
     * ランク表示（透明クリスタルシェル＋内側ラメ配色＋顔テクスチャ）を切り替える
     * @param {RankId} nextRank
     */
    function setRank(nextRank) {
      currentRank = nextRank;
      const style = TRANSLUCENT_SHELL_STYLES[nextRank] || TRANSLUCENT_SHELL_STYLES.white;
      const isMetal = Boolean(style.isMetallic);

      if (sphereMat.color && typeof sphereMat.color.set === 'function') {
        sphereMat.color.set(style.color);
      }
      if (sphereMat.emissive && typeof sphereMat.emissive.set === 'function') {
        sphereMat.emissive.set(style.emissive);
      }
      sphereMat.emissiveIntensity = style.emissiveIntensity;
      sphereMat.transparent = !isMetal;
      sphereMat.opacity = isMetal ? 1.0 : style.opacity;
      sphereMat.depthWrite = isMetal;
      sphereMat.metalness = style.metalness;
      sphereMat.roughness = isMetal ? (style.roughness || 0.08) : 0.06;
      sphereMat.map = isMetal && style.useSurfaceMap ? getOrCreateSphereSurfaceTexture(nextRank) : null;
      sphereMat.envMap = isMetal && style.useEnvMap ? getOrCreateStudioEnvMap() : null;
      sphereMat.envMapIntensity = isMetal ? (nextRank === 'gold' ? 1.55 : 1.35) : 0;
      if ('clearcoat' in sphereMat) {
        sphereMat.clearcoat = 1.0;
        sphereMat.clearcoatRoughness = isMetal ? 0.04 : 0.05;
      }
      sphereMat.needsUpdate = true;

      innerCoreMesh.visible = !isMetal;
      if (coreMat.color && typeof coreMat.color.set === 'function') {
        coreMat.color.set(style.color);
      }
      coreMat.opacity = style.coreOpacity;
      coreMat.needsUpdate = true;

      if (sparklePoints) {
        sparklePoints.visible = !isMetal;
      }

      if (outlineMat.color && typeof outlineMat.color.set === 'function') {
        outlineMat.color.set(style.outlineColor || '#ffffff');
      }
      outlineMat.needsUpdate = true;
      rimMat.map = getOrCreateRimRingTexture(nextRank);
      rimMat.needsUpdate = true;

      innerFlakeEntries.forEach(function recolorFlake(entry) {
        if (entry.mesh) {
          entry.mesh.visible = !isMetal;
        }
        const hex = style.flakeColors[entry.colorIndex % style.flakeColors.length];
        if (entry.mat.color && typeof entry.mat.color.set === 'function') {
          entry.mat.color.set(hex);
        }
        if (entry.mat.emissive && typeof entry.mat.emissive.set === 'function') {
          entry.mat.emissive.set(hex);
        }
      });

      applyExpressionTexture(forcedExpr || currentExpr);
    }

    /**
     * 顔テクスチャを差し替える
     * @param {ExpressionId} expr
     */
    function applyExpressionTexture(expr) {
      currentExpr = expr;
      faceMat.map = getFaceTexture(currentRank, expr);
      faceMat.needsUpdate = true;
    }

    /**
     * イベント用の表情を指定秒数トリガーする（durationSec <= 0 の場合は明示解除まで維持）
     * @param {ExpressionId | null} expr
     * @param {number} [durationSec=1.5]
     */
    function triggerExpression(expr, durationSec) {
      if (!expr) {
        forcedExpr = null;
        forcedTimerSec = 0;
        applyExpressionTexture('normal');
        return;
      }
      forcedExpr = expr;
      forcedTimerSec = typeof durationSec === 'number' ? durationSec : 1.5;
      applyExpressionTexture(expr);
    }

    /**
     * 物理ボディの位置・回転およびカメラ方向に合わせて正対レイヤーを更新する
     * @param {number} dt 経過秒数
     * @param {{ x: number, y: number, z: number }} position ワールド座標
     * @param {{ x: number, y: number, z: number, w: number }} quaternion 物理回転クォータニオン
     * @param {any} camera THREE.Camera
     * @param {number} speed 現在の移動速度スカラー
     */
    function syncTransformAndAnimate(dt, position, quaternion, camera, speed) {
      rootGroup.position.set(position.x, position.y, position.z);
      sphereMesh.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);

      // 虹ランク時はさらに色調変化（明るい金属光沢シフト）を加えて転がり＆特別感を演出
      if (currentRank === 'rainbow') {
        rainbowHueTime += dt * 0.45;
        const hue = rainbowHueTime % 1.0;
        sphereMat.emissive.setHSL(hue, 0.85, 0.72);
      }

      // カメラ正対スプライトを球体中心からカメラ方向へ radius * 1.03 オフセット配置（球体へのめり込み防止＆完全正対）
      if (camera) {
        camDirVec.set(
          camera.position.x - position.x,
          camera.position.y - position.y,
          camera.position.z - position.z
        );
        if (camDirVec.lengthSq() > 0.0001) {
          camDirVec.normalize();
          rimSprite.position.set(
            camDirVec.x * radius * 0.96,
            camDirVec.y * radius * 0.96,
            camDirVec.z * radius * 0.96
          );
          faceSprite.position.set(
            camDirVec.x * radius * 1.04,
            camDirVec.y * radius * 1.04,
            camDirVec.z * radius * 1.04
          );
        }
      }

      // 強制イベント表情タイマー処理
      if (forcedExpr) {
        if (forcedTimerSec > 0) {
          forcedTimerSec -= dt;
          if (forcedTimerSec <= 0) {
            forcedExpr = null;
            applyExpressionTexture('normal');
          }
        }
        return;
      }

      // アイドル時の瞬き・あくび自動アニメーション
      if (speed < 0.25) {
        slowIdleSec += dt;
      } else {
        slowIdleSec = Math.max(0, slowIdleSec - dt * 2.0);
      }

      if (slowIdleSec > 9.5) {
        if (currentExpr !== 'yawn') {
          applyExpressionTexture('yawn');
        }
        if (slowIdleSec > 11.3) {
          slowIdleSec = 0;
          applyExpressionTexture('normal');
        }
        return;
      }

      if (blinkHoldSec > 0) {
        blinkHoldSec -= dt;
        if (blinkHoldSec <= 0) {
          applyExpressionTexture('normal');
        }
        return;
      }

      nextBlinkInSec -= dt;
      if (nextBlinkInSec <= 0) {
        nextBlinkInSec = 2.6 + Math.random() * 3.2;
        blinkHoldSec = 0.15;
        applyExpressionTexture('blink');
      } else if (currentExpr !== 'normal') {
        applyExpressionTexture('normal');
      }
    }

    setRank(initialRank);

    return {
      group: rootGroup,
      sphereMesh: sphereMesh,
      faceSprite: faceSprite,
      setRank: setRank,
      triggerExpression: triggerExpression,
      syncTransformAndAnimate: syncTransformAndAnimate,
      getCurrentExpression: function getExpr() {
        return currentExpr;
      }
    };
  }

  /**
   * 2DのUIバッジやプレビュー用に顔CanvasデータURLを取得する
   * @param {RankId} rankId
   * @param {ExpressionId} [expression='normal']
   * @returns {string}
   */
  function renderFacePreviewDataUrl(rankId, expression) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return '';
    }
    const def = ConfigMod.getRankDef(rankId);
    ctx.save();
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    if (rankId === 'rainbow') {
      const g = ctx.createLinearGradient(0, 0, 128, 128);
      g.addColorStop(0, '#ffb5e8');
      g.addColorStop(0.5, '#fff5ba');
      g.addColorStop(1, '#aff8db');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = def.sphereHex;
    }
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(70, 60, 85, 0.35)';
    ctx.stroke();
    ctx.restore();

    const temp = document.createElement('canvas');
    temp.width = 256;
    temp.height = 256;
    const tCtx = temp.getContext('2d');
    if (tCtx) {
      drawProceduralFace(tCtx, rankId, expression || 'normal');
      ctx.drawImage(temp, 12, 12, 104, 104);
    }
    return canvas.toDataURL('image/png');
  }

  GrowPusher.BallFace = {
    preloadAllReferenceAssets: preloadAllReferenceAssets,
    getAssetStatusMap: function getStatus() {
      return assetStatusMap;
    },
    getFaceTexture: getFaceTexture,
    createBallRig: createBallRig,
    renderFacePreviewDataUrl: renderFacePreviewDataUrl
  };
})(window);
