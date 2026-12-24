// @ts-check
/**
 * @file kruun-jpc.js
 * @description 3Dランクアップクルーン・体験クルーン・レインボーJPC（傾け可・16マス）＆ 3DグロウJPC・ダブルアップ（傾け不可・3秒確定）
 */

(function initKruunJpcModule(global) {
  'use strict';

  const GrowPusher = (global.GrowPusher = global.GrowPusher || {});
  const ConfigMod = GrowPusher.Config;
  const StateMod = GrowPusher.State;
  const BallFaceMod = GrowPusher.BallFace;
  const CommentaryMod = GrowPusher.Commentary;
  const AudioMod = GrowPusher.Audio;
  const ItemsMod = GrowPusher.Items;

  /**
   * @typedef {import('./config.js').RankId} RankId
   * @typedef {'rank_up'|'trial'|'rainbow_jpc'|'grow_jpc'|'double_up'} LotteryMode
   * @typedef {'idle'|'ready'|'spinning'|'dropping'|'result'|'waiting_modal'} KruunStage
   */

  // 3Dクルーン独立配置座標（プッシャー映り込み完全ゼロ）
  const KRUUN_ORIGIN = Object.freeze({ x: 120.0, y: 18.0, z: 42.0 });
  // 3DグロウJPC／ダブルアップ専用ボウル座標
  const GROW_JPC_ORIGIN = Object.freeze({ x: -120.0, y: 18.0, z: 42.0 });

  // クルーン台座寸法（ボール直径1.72に対して穴直径1.2倍=2.064、皿直径12.0）
  const R_BALL = 0.86;
  const R_HOLE = R_BALL * 1.2; // 1.032
  const R_OUTER = 6.0;
  const CONE_DROP = 0.78;
  const SLOPE_ANGLE = Math.atan2(CONE_DROP, R_OUTER - R_HOLE);
  const SHAFT_DEPTH = 6.5;
  const DROP_FLOOR_Y = -(SHAFT_DEPTH - R_BALL); // -5.64
  const DROP_HIDE_Y = -3.8;
  const POST_LOCK_DELAY_SEC = 0.60;
  const GROW_POST_LOCK_DELAY_SEC = 0.45;
  const SKIRT_H = 1.05;
  const FAILSAFE_SEC = 60.0;
  const MAX_TILT_DEG = 3.5;
  const MAX_SAFE_R_IN_HOLE = R_HOLE - R_BALL - 0.025; // 0.147
  const LIVE_COMMENT_INTERVAL_SEC = 8.0;

  // 実況バリエーションプール（直近3回と重複回避して選択）
  const KRUUN_OPEN_LINES = Object.freeze([
    'さあ、今「{name}」（{rank}）がランクアップクルーンへ投入されました！',
    '運命のクルーン開幕！「{name}」が【{rank}】からさらなる高みへ挑みます！',
    '会場大注目！「{name}」の運命を分ける一投、いざスタート！'
  ]);
  const KRUUN_SPIN_LINES = Object.freeze([
    'おっと、「{name}」が外周を軽快に駆け回っています！狙うはどのポケットだ！？',
    'まだまだ勢いは衰えない！傾き操作で「{name}」を良い位置へ導けるか！？',
    'いいリズムで回っていますよ「{name}」！じわじわと中央が近づいてきました！',
    '息を呑む展開…！観客も「{name}」の行方を固唾をのんで見守っています！',
    'おっ、いい角度に入ってきたか？ここからの一回転が勝負の分かれ目です！'
  ]);
  const KRUUN_INNER_LINES = Object.freeze([
    '内側に入ったー！ここからが本当の正念場、「{name}」踏ん張れ！',
    '穴のすぐそばをクルクル周回！止まるのはランクUPか、それとも…！？',
    'ひりつく攻防！あとわずかで落下、運命の瞬間が迫っています！',
    'くるくる回って焦らす焦らす！実況席も立ち上がっております！'
  ]);
  const RAINBOW_OPEN_LINES = Object.freeze([
    '今「{name}」がレインボーJPCへ突入！',
    '伝説の舞台・レインボーJPC開幕！「{name}」に最大のチャンス到来！',
    '場内最高潮！虹色の奇跡を「{name}」が呼び込めるか！？',
    '全7色を制して辿り着いた頂上決戦！夢のレインボーJPを掴み取れ！'
  ]);
  const RAINBOW_SPIN_LINES = Object.freeze([
    '虹の輝きの中を「{name}」が疾走中！JPのマスが待っているぞ！',
    '一回転ごとに心臓が高鳴る！奇跡のレインボーJPまであと一歩！',
    'さあ傾きをどう合わせる？「{name}」が伝説を創る瞬間が近い！',
    '超高額WINかSPアイテムか、それとも虹のJPか！一瞬たりとも目が離せない！'
  ]);
  const RAINBOW_INNER_LINES = Object.freeze([
    'いよいよ虹の核心エリア！落ちる先は500〜2000WINか、それとも夢のレインボーJPか！？',
    '穴のふちを虹色に駆け抜ける「{name}」！世紀の大一番、運命の一瞬が迫る！！',
    '息を呑む超接近戦！レインボーJPのポケットがすぐそこで待っているぞ！！',
    'くるくる回って焦らす焦らす！虹の頂点へ辿り着けるか、「{name}」！！'
  ]);
  const GROW_OPEN_LINES = Object.freeze([
    '今「{name}」が証明してみせます！',
    '大迫力のパラボラボウル！「{name}」の挑戦が今始まる！',
    'ここから先は傾け不可のガチンコ勝負！「{name}」の力を見せてくれ！'
  ]);
  const GROW_SPIN_LINES = Object.freeze([
    '大きく振れています！「{name}」がボウルの上を豪快に往復中！',
    '深い谷を越えて折り返し！どこでスピードが落ちるか予測不能！',
    '何度も行き来するスリリングな展開！中央チェッカーは近いぞ！',
    'まだまだエネルギーたっぷり！「{name}」の粘り強い転がりに注目！'
  ]);
  const GROW_CHECKER_LINES = Object.freeze([
    '中央チェッカーに侵入！このまま3秒耐えきれるか！？',
    'おおっとカウント進行中！動かずに止まり続けろ「{name}」！',
    'ひりひりする3秒勝負！ここで抜けるか、それとも確定か！？'
  ]);
  const DOUBLE_OPEN_LINES = Object.freeze([
    '「{name}」のダブルアップ挑戦！',
    '一か八かの大勝負！夢の倍率アップへ「{name}」が踏み出した！'
  ]);
  const DOUBLE_SPIN_LINES = Object.freeze([
    '倍か、没収か！ボウルの揺れひとつにすべてが懸かっています！',
    'すごい迫力の折り返し！勝利の女神は「{name}」に微笑むか！？'
  ]);
  const EVOLVE_LINES = Object.freeze([
    'やったー！「{name}」が【{rank}】へランクアップしました！',
    '見事突破！「{name}」の新たな姿【{rank}】誕生です！',
    '素晴らしい進化！「{name}」が堂々【{rank}】へ昇格！'
  ]);
  const MISS_LINES = Object.freeze([
    '惜しい、「{name}」は白玉へリセットです…！',
    'ああっと無念…！しかし「{name}」の挑戦はまだ終わらない！'
  ]);

  // グロウJPCボウル寸法（傾け不可・中央チェッカー3秒滞在で確定・大盤面パラボラ形状）
  const R_BOWL = 10.5;
  const R_CHECKER = 3.2;
  const BOWL_DEPTH = 4.4;
  const POST_COMMENTARY_WAIT_SEC = 1.0;

  function getGrowDiscOmega() {
    const jCfg = ConfigMod.CONFIG.jpc;
    const sec = Number(jCfg && jCfg.growDiscRotationSec) || 10.0;
    return (Math.PI * 2) / Math.max(1.0, sec);
  }

  function getGrowPoleRadius() {
    const jCfg = ConfigMod.CONFIG.jpc;
    return Math.max(0.1, Number(jCfg && jCfg.growPoleRadius) || 0.42);
  }

  function getGrowPoleRestitution() {
    const jCfg = ConfigMod.CONFIG.jpc;
    const val = Number(jCfg && jCfg.growPoleRestitution);
    return Number.isFinite(val) ? Math.max(0, Math.min(1.2, val)) : 0.9;
  }

  function getGrowPoleJitterRad() {
    const jCfg = ConfigMod.CONFIG.jpc;
    const val = Number(jCfg && jCfg.growPoleJitterRad);
    return Number.isFinite(val) ? Math.max(0, Math.min(0.85, val)) : 0.42;
  }

  function getGrowPoleCounterSpinBiasRad() {
    const jCfg = ConfigMod.CONFIG.jpc;
    const val = Number(jCfg && jCfg.growPoleCounterSpinBiasRad);
    return Number.isFinite(val) ? Math.max(-0.7, Math.min(0.7, val)) : -0.22;
  }

  function getGrowDiscRotY() {
    return -growDiscAngle;
  }

  // DOM要素
  let overlayEl = /** @type {HTMLElement | null} */ (null);
  let titleEl = /** @type {HTMLElement | null} */ (null);
  let rankBadgeEl = /** @type {HTMLElement | null} */ (null);
  let tiltLabelEl = /** @type {HTMLElement | null} */ (null);
  let resultBannerEl = /** @type {HTMLElement | null} */ (null);
  let checkerProgressEl = /** @type {HTMLElement | null} */ (null);
  let checkerSectorLabelEl = /** @type {HTMLElement | null} */ (null);
  let checkerSecLabelEl = /** @type {HTMLElement | null} */ (null);
  let checkerFillEl = /** @type {HTMLElement | null} */ (null);

  // 3D クルーン（ランクアップ／体験／レインボーJPC）
  let kruun3DGroup = /** @type {any} */ (null);
  let wheelGroup = /** @type {any} */ (null);
  let funnelTex = /** @type {any} */ (null);
  let skirtTex = /** @type {any} */ (null);
  let funnelCanvas = /** @type {HTMLCanvasElement | null} */ (null);
  let skirtCanvas = /** @type {HTMLCanvasElement | null} */ (null);
  let kruunBallRig = /** @type {ReturnType<typeof BallFaceMod.createBallRig> | null} */ (null);
  let kruunBallQuat = /** @type {any} */ (null);
  let highlightMesh = /** @type {any} */ (null);

  // 3D グロウJPC／ダブルアップボウル
  let grow3DGroup = /** @type {any} */ (null);
  let growDiscGroup = /** @type {any} */ (null);
  let growDiscCanvas = /** @type {HTMLCanvasElement | null} */ (null);
  let growDiscTex = /** @type {any} */ (null);
  let growBallRig = /** @type {ReturnType<typeof BallFaceMod.createBallRig> | null} */ (null);
  let growBallQuat = /** @type {any} */ (null);

  let savedSceneBg = /** @type {any} */ (null);

  /** @type {LotteryMode} */
  let currentMode = 'rank_up';
  /** @type {KruunStage} */
  let stage = 'idle';
  /** @type {RankId} */
  let currentRank = 'white';
  /** @type {string[]} */
  let pockets16 = [];
  let selectedPocketIndex = 0;
  let selectedPocketCode = '';
  /** @type {null | 'grow_jpc' | 'rainbow_jpc'} */
  let pendingTransitionTarget = null;

  // クルーン物理状態
  let dishAngle = 0;
  let dishSpinSpeed = 0.56;
  let ballR = R_OUTER - R_BALL - 0.12;
  let ballTheta = Math.PI;
  let ballVr = 0;
  let ballL = 63.0;
  let ballOmega = 2.5;
  let ballPosX = 0;
  let ballPosY = CONE_DROP + R_BALL;
  let ballPosZ = 0;
  let ballVy = 0;
  let prevBallX = 0;
  let prevBallZ = 0;

  // グロウJPC／ダブルアップ状態
  let growStageIndex = 0;
  /** @type {string[]} */
  let growSectors = [];
  let growDiscAngle = 0;
  let growPoleBounceCount = 0;
  let poleSeCooldownSec = 0;
  let gBallX = -4.2;
  let gBallZ = 0.9;
  let gVelX = 0;
  let gVelZ = 0;
  let gPrevX = 0;
  let gPrevZ = 0;
  let checkerSectorIdx = -1;
  let checkerHoldSec = 0;
  let growElapsedSec = 0;
  let growTurnaroundCount = 0;
  let prevGrowRadialSign = 0;
  let pendingDoubleUpAmount = 0;
  /** @type {null | { kind: 'grow' | 'rainbow', amount: number }} */
  let pendingJpPayout = null;
  let forcedGrowSectorIndex = /** @type {number | null} */ (null);
  let lastResultBannerText = '';

  let readyTimerSec = 0;
  let elapsedSec = 0;
  let liveCommentTimerSec = 0;
  let dropAnimSec = 0;
  let dropBottomHoldSec = 0;
  let dropWheelLocked = false;
  let dropPostLockSec = 0;
  let dropPlungeSePlayed = false;
  let failsafeCountedThisSpin = false;
  let growCheckerLocked = false;
  let growPostLockSec = 0;
  let resultHoldSec = 0;
  let postCommentaryHoldSec = 0;

  // 傾け入力（クルーン／レインボーJPCのみ有効、グロウJPC／ダブルアップは無効）
  let tiltX = 0;
  let tiltY = 0;
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  /** @type {Record<string, boolean>} */
  const pressedKeys = {};

  /** @type {(() => void) | null} */
  let pendingRespawnCb = null;
  /** @type {Array<(() => void) | null>} */
  let stockedKruunQueue = [];

  /** @type {{
   *   onEvolve?: (stepCount: number) => void,
   *   onResetWhite?: (options?: { silentToast?: boolean }) => void,
   *   onWinMedals?: (amount: number, label: string) => void,
   *   onItemsGranted?: (items: any[]) => void,
   *   onOfferGrowDoubleUp?: (amount: number) => void,
   *   onStartJpPayout?: (kind: 'grow' | 'rainbow', amount: number, onCompleteCb?: (() => void) | null) => void,
   *   onKruunStocked?: (queueCount: number) => void,
   *   onHudDirty?: () => void
   * }} */
  let callbacks = {};

  function init(eventCallbacks) {
    callbacks = eventCallbacks || {};
    overlayEl = document.getElementById('kruun-overlay');
    titleEl = document.getElementById('kruun-title');
    rankBadgeEl = document.getElementById('kruun-rank-badge');
    tiltLabelEl = document.getElementById('kruun-tilt-label');
    resultBannerEl = document.getElementById('kruun-result-banner');
    checkerProgressEl = document.getElementById('jpc-checker-progress');
    checkerSectorLabelEl = document.getElementById('jpc-checker-sector-label');
    checkerSecLabelEl = document.getElementById('jpc-checker-sec-label');
    checkerFillEl = document.getElementById('jpc-checker-fill');

    bindTiltControls();
  }

  function isTiltAllowedNow() {
    return currentMode === 'rank_up' || currentMode === 'trial' || currentMode === 'rainbow_jpc';
  }

  function bindTiltControls() {
    if (overlayEl) {
      overlayEl.addEventListener('pointerdown', function onDown(ev) {
        if (stage !== 'spinning' || !isTiltAllowedNow()) {
          return;
        }
        isDragging = true;
        dragStartX = ev.clientX;
        dragStartY = ev.clientY;
        if (typeof StateMod.recordStat === 'function') {
          StateMod.recordStat('kruunTiltActions', 1);
        }
        if (typeof overlayEl.setPointerCapture === 'function') {
          try {
            overlayEl.setPointerCapture(ev.pointerId);
          } catch (_err) {
            // 無視
          }
        }
      });

      overlayEl.addEventListener('pointermove', function onMove(ev) {
        if (!isDragging || stage !== 'spinning' || !isTiltAllowedNow()) {
          return;
        }
        const dx = (ev.clientX - dragStartX) / 475;
        const dy = (ev.clientY - dragStartY) / 475;
        tiltX = Math.max(-1, Math.min(1, dx));
        tiltY = Math.max(-1, Math.min(1, dy));
        updateTiltLabel();
      });

      const endDrag = function onUp() {
        isDragging = false;
      };
      overlayEl.addEventListener('pointerup', endDrag);
      overlayEl.addEventListener('pointercancel', endDrag);
    }

    global.addEventListener('keydown', function onKeyDown(ev) {
      const wasDown = Boolean(pressedKeys[ev.key]);
      pressedKeys[ev.key] = true;
      if (
        !wasDown &&
        stage === 'spinning' &&
        isTiltAllowedNow() &&
        (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' || ev.key === 'ArrowUp' || ev.key === 'ArrowDown' ||
          ev.key === 'a' || ev.key === 'A' || ev.key === 'd' || ev.key === 'D' || ev.key === 'w' || ev.key === 'W' || ev.key === 's' || ev.key === 'S')
      ) {
        if (typeof StateMod.recordStat === 'function') {
          StateMod.recordStat('kruunTiltActions', 1);
        }
      }
    });
    global.addEventListener('keyup', function onKeyUp(ev) {
      pressedKeys[ev.key] = false;
    });
  }

  function updateTiltLabel() {
    if (!tiltLabelEl) {
      return;
    }
    if (!isTiltAllowedNow()) {
      tiltLabelEl.textContent = '傾け操作不可・中央チェッカー3秒確定';
      return;
    }
    const degX = (tiltX * MAX_TILT_DEG).toFixed(1);
    const degY = (tiltY * MAX_TILT_DEG).toFixed(1);
    tiltLabelEl.textContent = '傾け X:' + degX + '° / Y:' + degY + '°（ドラッグ／矢印キー）';
  }

  function makeSafeQuat() {
    if (global.CANNON && global.CANNON.Quaternion) {
      const q = new global.CANNON.Quaternion();
      if (typeof q.set === 'function') {
        q.set(0, 0, 0, 1);
      }
      return q;
    }
    return { x: 0, y: 0, z: 0, w: 1, set: function () {}, setFromAxisAngle: function () {}, mult: function () { return this; }, normalize: function () {} };
  }

  /**
   * 3Dクルーン抽選機を構築（1回のみ）
   */
  function ensureKruun3DBuilt() {
    if (kruun3DGroup) {
      return true;
    }
    const THREE = global.THREE;
    const PhysMod = GrowPusher.PhysicsPusher;
    if (!THREE || !PhysMod || typeof PhysMod.getThreeContext !== 'function') {
      return false;
    }
    const ctx3 = PhysMod.getThreeContext();
    if (!ctx3 || !ctx3.scene) {
      return false;
    }

    kruun3DGroup = new THREE.Group();
    kruun3DGroup.position.set(KRUUN_ORIGIN.x, KRUUN_ORIGIN.y, KRUUN_ORIGIN.z);
    kruun3DGroup.visible = false;

    wheelGroup = new THREE.Group();
    kruun3DGroup.add(wheelGroup);

    funnelCanvas = document.createElement('canvas');
    funnelCanvas.width = 2048;
    funnelCanvas.height = 512;
    funnelTex = new THREE.CanvasTexture(funnelCanvas);
    if (THREE.LinearFilter) {
      funnelTex.minFilter = THREE.LinearFilter;
      funnelTex.magFilter = THREE.LinearFilter;
    }

    skirtCanvas = document.createElement('canvas');
    skirtCanvas.width = 4096;
    skirtCanvas.height = 256;
    skirtTex = new THREE.CanvasTexture(skirtCanvas);
    if (THREE.LinearFilter) {
      skirtTex.minFilter = THREE.LinearFilter;
      skirtTex.magFilter = THREE.LinearFilter;
    }

    const doubleSide = THREE.DoubleSide !== undefined ? THREE.DoubleSide : 2;
    const backSide = THREE.BackSide !== undefined ? THREE.BackSide : 1;

    const funnelMat = new THREE.MeshStandardMaterial({
      map: funnelTex,
      roughness: 0.36,
      metalness: 0.16,
      side: doubleSide
    });
    const funnelMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(R_OUTER, R_HOLE, CONE_DROP, 96, 1, true),
      funnelMat
    );
    funnelMesh.position.set(0, CONE_DROP * 0.5, 0);
    wheelGroup.add(funnelMesh);

    const skirtMat = new THREE.MeshStandardMaterial({
      map: skirtTex,
      emissive: '#ffffff',
      emissiveMap: skirtTex,
      emissiveIntensity: 0.42,
      roughness: 0.28,
      metalness: 0.12,
      side: doubleSide
    });
    const skirtMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(R_OUTER + 0.16, R_OUTER + 1.65, SKIRT_H, 96, 1, true),
      skirtMat
    );
    skirtMesh.position.set(0, CONE_DROP - 0.48, 0);
    wheelGroup.add(skirtMesh);

    const pinMat = new THREE.MeshStandardMaterial({ color: '#f0f4ff', metalness: 0.85, roughness: 0.14 });
    const pinGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.28, 12);
    for (let i = 0; i < 16; i += 1) {
      const phi = (i / 16) * Math.PI * 2;
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.set(Math.sin(phi) * (R_OUTER - 0.16), CONE_DROP + 0.08, Math.cos(phi) * (R_OUTER - 0.16));
      wheelGroup.add(pin);
    }

    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#dce4f5',
      emissive: '#30294a',
      emissiveIntensity: 0.12,
      metalness: 0.82,
      roughness: 0.18
    });
    if (THREE.TorusGeometry) {
      const outerRim = new THREE.Mesh(new THREE.TorusGeometry(R_OUTER + 0.16, 0.22, 16, 72), chromeMat);
      outerRim.rotation.x = Math.PI / 2;
      outerRim.position.set(0, CONE_DROP + 0.05, 0);
      kruun3DGroup.add(outerRim);

      const holeRim = new THREE.Mesh(new THREE.TorusGeometry(R_HOLE + 0.03, 0.08, 14, 64), chromeMat);
      holeRim.rotation.x = Math.PI / 2;
      holeRim.position.set(0, 0.0, 0);
      kruun3DGroup.add(holeRim);
    }

    const shaftMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(R_HOLE, R_HOLE * 0.9, SHAFT_DEPTH, 48, 1, true),
      new THREE.MeshStandardMaterial({ color: '#181126', roughness: 0.72, metalness: 0.1, side: backSide })
    );
    shaftMesh.position.set(0, -SHAFT_DEPTH * 0.5, 0);
    kruun3DGroup.add(shaftMesh);

    const shaftOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(R_HOLE + 0.09, R_HOLE + 0.02, SHAFT_DEPTH, 48, 1, true),
      new THREE.MeshStandardMaterial({ color: '#2c233f', roughness: 0.45, metalness: 0.4 })
    );
    shaftOuter.position.set(0, -SHAFT_DEPTH * 0.5, 0);
    kruun3DGroup.add(shaftOuter);

    const shaftBottom = new THREE.Mesh(
      new THREE.CylinderGeometry(R_HOLE * 0.9, R_HOLE * 0.9, 0.15, 32),
      new THREE.MeshBasicMaterial({ color: '#05030a' })
    );
    shaftBottom.position.set(0, -SHAFT_DEPTH, 0);
    kruun3DGroup.add(shaftBottom);

    const arrowMat = new THREE.MeshStandardMaterial({
      color: '#ff428c',
      emissive: '#ff1f75',
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.3
    });
    const arrowGeo = THREE.ConeGeometry
      ? new THREE.ConeGeometry(0.42, 0.9, 4)
      : new THREE.CylinderGeometry(0.02, 0.42, 0.9, 4);
    const arrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
    arrowMesh.rotation.x = -Math.PI * 0.5;
    arrowMesh.position.set(0, CONE_DROP - 0.52, R_OUTER + 1.88);
    kruun3DGroup.add(arrowMesh);

    highlightMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.0),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, side: doubleSide })
    );
    highlightMesh.rotation.x = -Math.PI * 0.5;
    highlightMesh.position.set(0, CONE_DROP + 0.05, R_OUTER - 0.6);
    highlightMesh.visible = false;
    kruun3DGroup.add(highlightMesh);

    if (THREE.PointLight) {
      const k = new THREE.PointLight('#fff8eb', 0.95, 32);
      k.position.set(5.5, 10.5, 7.5);
      kruun3DGroup.add(k);
      const f = new THREE.PointLight('#b8d9ff', 0.72, 30);
      f.position.set(-6.0, 8.0, -4.5);
      kruun3DGroup.add(f);
      const r = new THREE.PointLight('#ffd1ec', 0.55, 26);
      r.position.set(0, 5.0, 9.0);
      kruun3DGroup.add(r);
    }

    kruunBallRig = BallFaceMod.createBallRig(currentRank, R_BALL);
    kruunBallRig.group.visible = false;
    kruun3DGroup.add(kruunBallRig.group);
    kruunBallQuat = makeSafeQuat();

    ctx3.scene.add(kruun3DGroup);
    return true;
  }

  /**
   * パラボラボウル用の青グラデーション＋等高線テクスチャ（上:明るい水色 → 下:深い紺）を作成する
   */
  function createGrowBowlGradientTexture() {
    const THREE = global.THREE;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      grad.addColorStop(0.0, '#8ce6ff');
      grad.addColorStop(0.24, '#4cc2ff');
      grad.addColorStop(0.52, '#1d86e0');
      grad.addColorStop(0.78, '#0d4a8f');
      grad.addColorStop(1.0, '#062042');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // 起伏・深さが一目でわかる等高線リング（約12.5%刻み）
      for (let i = 1; i < 8; i += 1) {
        const y = (i / 8) * canvas.height;
        const alpha = 0.28 - i * 0.02;
        ctx.fillStyle = 'rgba(210, 245, 255, ' + Math.max(0.08, alpha).toFixed(3) + ')';
        ctx.fillRect(0, y - 1, canvas.width, 2);
        ctx.fillStyle = 'rgba(3, 16, 38, 0.22)';
        ctx.fillRect(0, y + 1, canvas.width, 2);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    if (THREE.LinearFilter) {
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
    }
    return tex;
  }

  /**
   * 3DグロウJPC／ダブルアップ専用ボウルを構築（傾け不可・中央チェッカー3秒確定）
   */
  function ensureGrowBowlBuilt() {
    if (grow3DGroup) {
      return true;
    }
    const THREE = global.THREE;
    const PhysMod = GrowPusher.PhysicsPusher;
    if (!THREE || !PhysMod || typeof PhysMod.getThreeContext !== 'function') {
      return false;
    }
    const ctx3 = PhysMod.getThreeContext();
    if (!ctx3 || !ctx3.scene) {
      return false;
    }

    grow3DGroup = new THREE.Group();
    grow3DGroup.position.set(GROW_JPC_ORIGIN.x, GROW_JPC_ORIGIN.y, GROW_JPC_ORIGIN.z);
    grow3DGroup.visible = false;

    const doubleSide = THREE.DoubleSide !== undefined ? THREE.DoubleSide : 2;
    const growBowlTex = createGrowBowlGradientTexture();

    // 外周パラボラボウル（上:明るい青 → 下:暗い青で起伏を強調）
    let bowlGeo;
    let useLathe = false;
    if (THREE.LatheGeometry && THREE.Vector2) {
      const lathePoints = [];
      const steps = 32;
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const r = R_CHECKER + (R_BOWL - R_CHECKER) * t;
        const y = t * t * BOWL_DEPTH;
        lathePoints.push(new THREE.Vector2(r, y));
      }
      bowlGeo = new THREE.LatheGeometry(lathePoints, 72);
      useLathe = true;
    } else {
      bowlGeo = new THREE.CylinderGeometry(R_BOWL, R_CHECKER, BOWL_DEPTH, 72, 1, true);
    }
    const bowlWall = new THREE.Mesh(
      bowlGeo,
      new THREE.MeshStandardMaterial({
        map: growBowlTex,
        color: '#ffffff',
        emissive: '#0c3b6e',
        emissiveIntensity: 0.14,
        roughness: 0.28,
        metalness: 0.22,
        side: doubleSide
      })
    );
    if (!useLathe) {
      bowlWall.position.set(0, BOWL_DEPTH * 0.5, 0);
    }
    grow3DGroup.add(bowlWall);

    // 外周フレームリング
    if (THREE.TorusGeometry) {
      const chrome = new THREE.MeshStandardMaterial({ color: '#e5f2ff', metalness: 0.85, roughness: 0.16 });
      const topRim = new THREE.Mesh(new THREE.TorusGeometry(R_BOWL + 0.14, 0.22, 14, 64), chrome);
      topRim.rotation.x = Math.PI / 2;
      topRim.position.set(0, BOWL_DEPTH, 0);
      grow3DGroup.add(topRim);

      // 配当周りの枠を低く抑えてボールの出入りをスッキリ見せる
      const checkerRim = new THREE.Mesh(
        new THREE.TorusGeometry(R_CHECKER + 0.04, 0.045, 14, 64),
        new THREE.MeshStandardMaterial({ color: '#ffe066', emissive: '#ff9f1c', emissiveIntensity: 0.45, metalness: 0.6, roughness: 0.2 })
      );
      checkerRim.rotation.x = Math.PI / 2;
      checkerRim.scale.set(1, 1, 0.55);
      checkerRim.position.set(0, 0.022, 0);
      grow3DGroup.add(checkerRim);
    }

    // 中央チェッカー円盤（10秒で1回転する回転グループ）
    growDiscGroup = new THREE.Group();
    growDiscCanvas = document.createElement('canvas');
    growDiscCanvas.width = 512;
    growDiscCanvas.height = 512;
    growDiscTex = new THREE.CanvasTexture(growDiscCanvas);
    if (THREE.LinearFilter) {
      growDiscTex.minFilter = THREE.LinearFilter;
      growDiscTex.magFilter = THREE.LinearFilter;
    }
    const discGeo = THREE.CircleGeometry
      ? new THREE.CircleGeometry(R_CHECKER, 64)
      : new THREE.PlaneGeometry(R_CHECKER * 2, R_CHECKER * 2);
    const discMesh = new THREE.Mesh(
      discGeo,
      new THREE.MeshBasicMaterial({ map: growDiscTex, side: doubleSide })
    );
    discMesh.rotation.x = -Math.PI * 0.5;
    discMesh.position.set(0, 0.02, 0);
    growDiscGroup.add(discMesh);
    grow3DGroup.add(growDiscGroup);

    // 中心の反発ポール（反発係数0.8・専用効果音付きバンパー）
    const poleR = getGrowPoleRadius();
    const poleMetalMat = new THREE.MeshStandardMaterial({
      color: '#ffd166',
      emissive: '#9e5a00',
      emissiveIntensity: 0.22,
      metalness: 0.85,
      roughness: 0.18
    });
    const poleCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(poleR * 1.3, poleR * 1.38, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: '#e5f2ff', metalness: 0.78, roughness: 0.2 })
    );
    poleCollar.position.set(0, 0.07, 0);
    grow3DGroup.add(poleCollar);

    const poleShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(poleR, poleR, 2.2, 24),
      poleMetalMat
    );
    poleShaft.position.set(0, 1.1, 0);
    grow3DGroup.add(poleShaft);

    if (THREE.TorusGeometry) {
      const bumperRing = new THREE.Mesh(
        new THREE.TorusGeometry(poleR + 0.035, 0.075, 14, 36),
        new THREE.MeshStandardMaterial({
          color: '#ff5c8a',
          emissive: '#ff1f64',
          emissiveIntensity: 0.45,
          roughness: 0.22,
          metalness: 0.3
        })
      );
      bumperRing.rotation.x = Math.PI / 2;
      bumperRing.position.set(0, R_BALL, 0);
      grow3DGroup.add(bumperRing);
    }

    if (THREE.SphereGeometry) {
      const topCap = new THREE.Mesh(
        new THREE.SphereGeometry(poleR * 1.05, 24, 16),
        poleMetalMat
      );
      topCap.position.set(0, 2.2, 0);
      grow3DGroup.add(topCap);
    }

    if (THREE.PointLight) {
      const k = new THREE.PointLight('#fffdf5', 1.25, 48);
      k.position.set(7, 17.5, 10);
      grow3DGroup.add(k);
      const f = new THREE.PointLight('#7ad4ff', 0.95, 44);
      f.position.set(-8, 14.0, -7);
      grow3DGroup.add(f);
    }

    growBallRig = BallFaceMod.createBallRig(currentRank, R_BALL);
    growBallRig.group.visible = false;
    grow3DGroup.add(growBallRig.group);
    growBallQuat = makeSafeQuat();

    ctx3.scene.add(grow3DGroup);
    return true;
  }

  function redrawGrowBowlTextures() {
    if (!growDiscCanvas || !growDiscTex) {
      return;
    }
    const ctx = growDiscCanvas.getContext('2d');
    if (!ctx) {
      return;
    }
    const W = growDiscCanvas.width;
    const H = growDiscCanvas.height;
    const cx = W * 0.5;
    const cy = H * 0.5;
    const R = 248;
    const n = Math.max(1, growSectors.length);
    const seg = (Math.PI * 2) / n;

    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < n; i += 1) {
      const a0 = i * seg - Math.PI * 0.5;
      const a1 = a0 + seg;
      const midA = (a0 + a1) * 0.5;
      const code = growSectors[i];
      const st = getGrowSectorStyle(code);

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, a0, a1);
      ctx.closePath();
      ctx.fillStyle = i === checkerSectorIdx ? '#ffffff' : st.bg;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = i === checkerSectorIdx ? '#ff4d8d' : '#ffffff';
      ctx.stroke();

      const lx = cx + Math.cos(midA) * (R * 0.62);
      const ly = cy + Math.sin(midA) * (R * 0.62);
      ctx.save();
      ctx.font = '900 ' + (n >= 8 ? 26 : 36) + 'px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = st.fg;
      ctx.fillText(formatGrowSectorLabel(code), lx, ly);
      ctx.restore();
    }

    // 中央の装飾ピン
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#68d3ac';
    ctx.stroke();

    growDiscTex.needsUpdate = true;
  }

  function getGrowSectorStyle(code) {
    if (code === 'GROW_JP') return { bg: '#ffd166', fg: '#5c2d00' };
    if (code === 'UP') return { bg: '#ff9ec8', fg: '#5e1438' };
    if (code === 'ITEM_CHANCE') return { bg: '#a8dcff', fg: '#0e3c6b' };
    if (code === 'SUCCESS_2X') return { bg: '#9ef5cf', fg: '#0d4f36' };
    if (code === 'GREAT_3X') return { bg: '#ffe066', fg: '#5e3600' };
    if (code === 'FAIL') return { bg: '#d7cde6', fg: '#4c3f5e' };
    return { bg: '#fff0b3', fg: '#593c00' };
  }

  function formatGrowSectorLabel(code) {
    if (code === 'GROW_JP') return 'GrowJP';
    if (code === 'UP') return 'UP!';
    if (code === 'ITEM_CHANCE') return 'ITEM×2';
    if (code === 'WIN_100') return '100';
    if (code === 'WIN_200') return '200';
    if (code === 'SUCCESS_2X') return '×2';
    if (code === 'GREAT_3X') return '×3!!';
    if (code === 'FAIL') return 'FAIL';
    return code;
  }

  function redrawKruunTextures() {
    if (!funnelCanvas || !skirtCanvas || !funnelTex || !skirtTex) {
      return;
    }
    const fCtx = funnelCanvas.getContext('2d');
    if (fCtx) {
      const W = funnelCanvas.width;
      const H = funnelCanvas.height;
      const segW = W / 16;
      fCtx.clearRect(0, 0, W, H);
      for (let i = 0; i < 16; i += 1) {
        const x0 = i * segW;
        const style = getPocketStyle(pockets16[i]);
        const grad = fCtx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0.0, style.topBg);
        grad.addColorStop(0.55, style.bg);
        grad.addColorStop(1.0, style.deepBg);
        fCtx.fillStyle = grad;
        fCtx.fillRect(x0, 0, segW, H);
        fCtx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        fCtx.fillRect(x0 - 2, 0, 4, H);
        fCtx.fillStyle = 'rgba(24, 16, 40, 0.25)';
        fCtx.fillRect(x0 + 2, 0, 3, H);
      }
      fCtx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      fCtx.lineWidth = 3;
      [0.2, 0.5, 0.78].forEach(function drawLine(frac) {
        fCtx.beginPath();
        fCtx.moveTo(0, H * frac);
        fCtx.lineTo(W, H * frac);
        fCtx.stroke();
      });
      const holeShade = fCtx.createLinearGradient(0, H * 0.72, 0, H);
      holeShade.addColorStop(0, 'rgba(18, 10, 32, 0)');
      holeShade.addColorStop(1, 'rgba(12, 6, 22, 0.65)');
      fCtx.fillStyle = holeShade;
      fCtx.fillRect(0, H * 0.72, W, H * 0.28);
      funnelTex.needsUpdate = true;
    }

    const sCtx = skirtCanvas.getContext('2d');
    if (sCtx) {
      const W = skirtCanvas.width;
      const H = skirtCanvas.height;
      const segW = W / 16;
      sCtx.clearRect(0, 0, W, H);
      for (let i = 0; i < 16; i += 1) {
        const x0 = i * segW;
        const style = getPocketStyle(pockets16[i]);
        const grad = sCtx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0.0, style.topBg);
        grad.addColorStop(0.65, style.bg);
        grad.addColorStop(1.0, style.deepBg);
        sCtx.fillStyle = grad;
        sCtx.fillRect(x0, 0, segW, H);
        sCtx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        sCtx.lineWidth = 8;
        sCtx.strokeRect(x0 + 4, 8, segW - 8, H - 16);

        const lines = formatPocketLabel(pockets16[i]).split('\n');
        const baseFontSize = lines.length >= 2 ? 74 : 92;
        const lineGap = lines.length >= 2 ? 84 : 0;
        const maxLocalW = (segW - 22) / 0.38;
        sCtx.save();
        sCtx.translate(x0 + segW * 0.5, H * 0.5);
        sCtx.scale(0.38, 1.0);
        sCtx.textAlign = 'center';
        sCtx.textBaseline = 'middle';
        sCtx.lineJoin = 'round';
        lines.forEach(function drawSkirtLine(ln, li) {
          const ly = (li - (lines.length - 1) * 0.5) * lineGap;
          let fSize = baseFontSize;
          sCtx.font = '900 ' + fSize + 'px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
          if (typeof sCtx.measureText === 'function') {
            while (fSize > 42 && sCtx.measureText(ln).width > maxLocalW) {
              fSize -= 4;
              sCtx.font = '900 ' + fSize + 'px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
            }
          }
          sCtx.lineWidth = 14;
          sCtx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
          sCtx.strokeText(ln, 0, ly);
          sCtx.fillStyle = style.fg;
          sCtx.fillText(ln, 0, ly);
        });
        sCtx.restore();
      }
      skirtTex.needsUpdate = true;
    }
  }

  function updateKruunCamera() {
    const PhysMod = GrowPusher.PhysicsPusher;
    if (!PhysMod || typeof PhysMod.getThreeContext !== 'function') {
      return;
    }
    const ctx3 = PhysMod.getThreeContext();
    if (!ctx3 || !ctx3.camera) {
      return;
    }
    const cam = ctx3.camera;
    const aspect = cam.aspect || 1.33;
    const narrowScale = aspect < 0.88
      ? Math.max(1.0, Math.min(1.42, 0.34 + 0.52 / Math.max(0.42, aspect)))
      : 1.0;

    if (currentMode === 'grow_jpc' || currentMode === 'double_up') {
      cam.position.set(
        GROW_JPC_ORIGIN.x,
        GROW_JPC_ORIGIN.y + 20.5 * narrowScale,
        GROW_JPC_ORIGIN.z + 18.5 * narrowScale
      );
      cam.lookAt(GROW_JPC_ORIGIN.x, GROW_JPC_ORIGIN.y + 1.1, GROW_JPC_ORIGIN.z + 0.2);
      return;
    }

    cam.position.set(
      KRUUN_ORIGIN.x,
      KRUUN_ORIGIN.y + 11.4 * narrowScale,
      KRUUN_ORIGIN.z + 13.8 * narrowScale
    );
    cam.lookAt(KRUUN_ORIGIN.x, KRUUN_ORIGIN.y - 0.45, KRUUN_ORIGIN.z + 0.65);
  }

  /**
   * 16マス配列内の WIN_ 枠（対角に WIN_ があれば対角ペアも同時）を置換する
   * @param {string[]} p16
   * @param {string} replacementCode
   */
  function replaceSymmetricWinPair(p16, replacementCode) {
    const winIdx = p16.findIndex(function isWin(code) { return code.indexOf('WIN_') === 0; });
    if (winIdx < 0) {
      return;
    }
    p16[winIdx] = replacementCode;
    const oppIdx = (winIdx + 8) % 16;
    if (p16[oppIdx] && p16[oppIdx].indexOf('WIN_') === 0) {
      p16[oppIdx] = replacementCode;
    }
  }

  /**
   * ランクアップ／体験クルーン用16マスを構築する
   * @param {RankId} rankId
   * @param {boolean} [withUpperOverride]
   * @param {number} [growthStepOverride]
   * @param {boolean} [withBigFirstStepOverride]
   * @param {boolean} [withNeoKakuhenOverride]
   * @returns {string[]}
   */
  function buildKruun16Pockets(rankId, withUpperOverride, growthStepOverride, withBigFirstStepOverride, withNeoKakuhenOverride) {
    const table16 = ConfigMod.KRUUN_16_TABLES && ConfigMod.KRUUN_16_TABLES[rankId]
      ? ConfigMod.KRUUN_16_TABLES[rankId]
      : (ConfigMod.KRUUN_BASE8_TABLES[rankId] || ConfigMod.KRUUN_BASE8_TABLES.white).concat(
          ConfigMod.KRUUN_BASE8_TABLES[rankId] || ConfigMod.KRUUN_BASE8_TABLES.white
        );
    const p16 = table16.slice();
    const data = StateMod.getData();
    const eff = data.itemEffects;
    const useUpper = typeof withUpperOverride === 'boolean' ? withUpperOverride : Boolean(eff.activeUpper);
    const extraGrowth = typeof growthStepOverride === 'number' ? growthStepOverride : 0;
    const useBigFirstStep = typeof withBigFirstStepOverride === 'boolean'
      ? withBigFirstStepOverride
      : Boolean(eff.nextKruunBigFirstStep);
    const useNeoKakuhen = typeof withNeoKakuhenOverride === 'boolean'
      ? withNeoKakuhenOverride
      : data.slotMode === 'neo_kakuhen';

    if (useUpper) {
      replaceSymmetricWinPair(p16, rankId === 'rainbow' ? 'GROW_JPC' : 'RANK_UP');
    }

    for (let g = 0; g < extraGrowth; g += 1) {
      replaceSymmetricWinPair(p16, 'RANK_UP');
    }

    // ネオ確変中はメダルWINマスをすべてランクUP（虹ランク時はグロウJPC）へ置換する
    if (useNeoKakuhen) {
      const neoReplacement = rankId === 'rainbow' ? 'GROW_JPC' : 'RANK_UP';
      for (let i = 0; i < p16.length; i += 1) {
        if (p16[i] && p16[i].indexOf('WIN_') === 0) {
          p16[i] = neoReplacement;
        }
      }
    }

    // はじめのばかでか第一歩：白クルーンのみ全ランクUP枠を+1段階（RU→×2、×2→×3、×3→×4）
    if (rankId === 'white' && useBigFirstStep) {
      for (let i = 0; i < p16.length; i += 1) {
        if (p16[i] === 'RANK_UP') {
          p16[i] = 'RANK_UP_2';
        } else if (p16[i] === 'RANK_UP_2') {
          p16[i] = 'RANK_UP_3';
        } else if (p16[i] === 'RANK_UP_3') {
          p16[i] = 'RANK_UP_4';
        }
      }
    }

    return p16;
  }

  /**
   * レインボーJPC用16マス（8×2）を構築する（JACKER時は500win×2枠＝計4マスがRAINBOW_JP化）
   * @param {boolean} [withJackerOverride]
   * @returns {string[]}
   */
  function buildRainbow16Pockets(withJackerOverride) {
    const base8 = ConfigMod.CONFIG.jpc.rainbowBase8.slice();
    const useJacker = typeof withJackerOverride === 'boolean'
      ? withJackerOverride
      : Boolean(StateMod.getData().itemEffects.activeJacker);

    if (useJacker) {
      let replaced = 0;
      for (let i = 0; i < base8.length && replaced < 2; i += 1) {
        if (base8[i] === 'WIN_500') {
          base8[i] = 'RAINBOW_JP';
          replaced += 1;
        }
      }
    }
    return base8.concat(base8);
  }

  function formatPocketLabel(code) {
    if (code === 'RANK_UP') return 'ランクUP';
    if (code === 'RANK_UP_2') return 'ランクUP\nx2';
    if (code === 'RANK_UP_3') return 'ランクUP\nx3';
    if (code === 'RANK_UP_4') return 'ランクUP\nx4';
    if (code === 'GROW_JPC') return 'Grow\nJPC';
    if (code === 'RAINBOW_JPC') return 'Rainbow\nJPC';
    if (code === 'RAINBOW_JP') return 'Rainbow\nJP';
    if (code === 'SP_ITEM_CHANCE') return 'SP\nITEM';
    if (code === 'ITEM_1') return 'ITEM';
    if (code.indexOf('ITEM_') === 0) return 'ITEM\nx' + code.slice(5);
    if (code.indexOf('WIN_') === 0) return code.slice(4);
    return code;
  }

  function getPocketStyle(code) {
    if (code === 'RANK_UP_4') return { topBg: '#fff1a8', bg: '#ffb703', deepBg: '#b55400', fg: '#3d1700' };
    if (code === 'RANK_UP_3') return { topBg: '#ff8a8a', bg: '#ef233c', deepBg: '#9b0a1e', fg: '#4a040e' };
    if (code === 'RANK_UP_2') return { topBg: '#ffb8d9', bg: '#ff7fb8', deepBg: '#9e3062', fg: '#3d0922' };
    if (code === 'RANK_UP') return { topBg: '#ffd6e6', bg: '#ffa6c6', deepBg: '#b34b74', fg: '#4a122a' };
    if (code === 'RAINBOW_JPC' || code === 'RAINBOW_JP') return { topBg: '#e8d4ff', bg: '#c08aff', deepBg: '#5e2ca8', fg: '#270b52' };
    if (code === 'GROW_JPC') return { topBg: '#c9fae5', bg: '#72e0b6', deepBg: '#1e7a57', fg: '#093826' };
    if (code.indexOf('ITEM_') === 0 || code === 'SP_ITEM_CHANCE') return { topBg: '#cceaff', bg: '#7cc6ff', deepBg: '#2366a3', fg: '#0a2947' };
    return { topBg: '#fff7cc', bg: '#ffd966', deepBg: '#9e7208', fg: '#422d00' };
  }

  function enterBackdrop(hexColor) {
    const PhysMod = GrowPusher.PhysicsPusher;
    if (!PhysMod || typeof PhysMod.getThreeContext !== 'function') {
      return;
    }
    const ctx3 = PhysMod.getThreeContext();
    if (ctx3 && ctx3.scene && global.THREE) {
      if (!savedSceneBg) {
        savedSceneBg = ctx3.scene.background;
      }
      ctx3.scene.background = new global.THREE.Color(hexColor);
    }
  }

  function restorePusherBackdropAndCamera() {
    const PhysMod = GrowPusher.PhysicsPusher;
    if (!PhysMod) {
      return;
    }
    if (typeof PhysMod.getThreeContext === 'function') {
      const ctx3 = PhysMod.getThreeContext();
      if (ctx3 && ctx3.scene && savedSceneBg) {
        ctx3.scene.background = savedSceneBg;
        savedSceneBg = null;
      }
    }
    if (typeof PhysMod.applyCameraPreset === 'function') {
      PhysMod.applyCameraPreset(StateMod.getData().settings.cameraPreset);
    }
  }

  function hideCheckerProgressUi() {
    if (checkerProgressEl) {
      checkerProgressEl.classList.add('is-hidden');
    }
  }

  function updateCheckerProgressUi(sectorCode, holdSec) {
    const targetSec = ConfigMod.CONFIG.jpc.growCheckerHoldSec;
    if (checkerProgressEl) {
      checkerProgressEl.classList.remove('is-hidden');
    }
    if (checkerSectorLabelEl) {
      checkerSectorLabelEl.textContent = sectorCode
        ? '判定中：' + formatGrowSectorLabel(sectorCode)
        : '中央チェッカー待機中';
    }
    if (checkerSecLabelEl) {
      checkerSecLabelEl.textContent = holdSec.toFixed(1) + ' / ' + targetSec.toFixed(1) + 's';
    }
    if (checkerFillEl) {
      checkerFillEl.style.width = Math.min(100, (holdSec / targetSec) * 100).toFixed(1) + '%';
    }
  }

  /**
   * 盤面からボールが落下した際にクルーンを開始する
   * （スロットのリーチ／揺れ／激熱演出中はストックして終了後に自動開始）
   * @param {(() => void) | null} [onCompleteRespawn]
   */
  function handleBallDroppedFromPusher(onCompleteRespawn) {
    const SlotMod = GrowPusher.Slot;
    const reachBusy = Boolean(
      SlotMod &&
      typeof SlotMod.isReachPresentationActive === 'function' &&
      SlotMod.isReachPresentationActive()
    );
    if (reachBusy || stage !== 'idle' || StateMod.runtime.phase !== 'pusher') {
      stockedKruunQueue.push(onCompleteRespawn || null);
      if (callbacks.onKruunStocked) {
        callbacks.onKruunStocked(stockedKruunQueue.length);
      }
      if (callbacks.onHudDirty) {
        callbacks.onHudDirty();
      }
      return { stocked: true, queueLength: stockedKruunQueue.length };
    }
    startRankUpKruun(onCompleteRespawn);
    return { stocked: false, queueLength: 0 };
  }

  /**
   * 3Dクルーン系（通常ランクアップ／体験／レインボーJPC）の共通起動ヘルパー
   * @param {LotteryMode} mode
   * @param {RankId} rankId
   * @param {string[]} pockets
   * @param {string} titleText
   * @param {string} commentText
   * @param {(() => void) | null} onCompleteRespawn
   */
  function launchKruunWheel(mode, rankId, pockets, titleText, commentText, onCompleteRespawn) {
    currentMode = mode;
    currentRank = rankId;
    pockets16 = pockets.slice();
    pendingTransitionTarget = null;
    if (onCompleteRespawn !== undefined) {
      pendingRespawnCb = onCompleteRespawn;
    }

    StateMod.runtime.phase = mode === 'rainbow_jpc' ? 'rainbow_jpc' : 'kruun';

    ensureKruun3DBuilt();
    redrawKruunTextures();

    if (grow3DGroup) {
      grow3DGroup.visible = false;
    }
    hideCheckerProgressUi();

    dishAngle = Math.random() * Math.PI * 2;
    dishSpinSpeed = 0.56;
    ballR = R_OUTER - R_BALL - 0.12;
    ballTheta = Math.PI + (Math.random() - 0.5) * 0.25;
    ballVr = 0.0;
    ballL = 63.0 + (Math.random() - 0.5) * 3.0;
    ballOmega = ballL / (ballR * ballR);
    ballVy = 0;
    lastResultBannerText = '';
    readyTimerSec = 0;
    elapsedSec = 0;
    liveCommentTimerSec = 0;
    dropAnimSec = 0;
    dropBottomHoldSec = 0;
    dropWheelLocked = false;
    dropPostLockSec = 0;
    dropPlungeSePlayed = false;
    failsafeCountedThisSpin = false;
    resultHoldSec = 0;
    postCommentaryHoldSec = 0;
    if (typeof CommentaryMod.resetLock === 'function') {
      CommentaryMod.resetLock();
    }
    tiltX = 0;
    tiltY = 0;
    isDragging = false;
    stage = 'ready';

    ballPosX = Math.sin(ballTheta) * ballR;
    ballPosZ = Math.cos(ballTheta) * ballR;
    ballPosY = surfYAtRadius(ballR) + R_BALL / Math.cos(SLOPE_ANGLE);
    prevBallX = ballPosX;
    prevBallZ = ballPosZ;

    if (kruun3DGroup) {
      kruun3DGroup.visible = true;
      kruun3DGroup.rotation.set(0, 0, 0);
    }
    if (wheelGroup) {
      wheelGroup.rotation.y = dishAngle;
    }
    if (highlightMesh) {
      highlightMesh.visible = false;
    }
    if (kruunBallRig) {
      kruunBallRig.setRank(currentRank);
      kruunBallRig.triggerExpression(mode === 'rainbow_jpc' ? 'brave' : 'shock', 0);
      kruunBallRig.group.visible = false;
    }

    enterBackdrop(mode === 'rainbow_jpc' ? '#2c1442' : '#231b35');
    updateKruunCamera();

    if (titleEl) {
      titleEl.textContent = titleText;
    }
    if (rankBadgeEl) {
      const def = ConfigMod.getRankDef(currentRank);
      rankBadgeEl.textContent = mode === 'rainbow_jpc' ? '虹JPC' : def.label + 'ランク';
      rankBadgeEl.style.background = def.badgeBg;
      rankBadgeEl.style.color = def.badgeText;
    }
    if (resultBannerEl) {
      resultBannerEl.textContent = 'スタート！';
      resultBannerEl.classList.remove('is-hidden');
    }
    if (overlayEl) {
      overlayEl.classList.remove('is-hidden');
    }
    updateTiltLabel();
    CommentaryMod.say(commentText, mode === 'rainbow_jpc' ? 'jackpot' : 'exciting', 3.2);

    if (callbacks.onHudDirty) {
      callbacks.onHudDirty();
    }
  }

  function startRankUpKruun(onCompleteRespawn) {
    const data = StateMod.getData();
    data.stats.kruunCount += 1;
    const growthBoost = data.itemEffects.nextKruunGrowthStep || 0;
    const useBigFirstStep = data.ballRank === 'white' && Boolean(data.itemEffects.nextKruunBigFirstStep);
    data.itemEffects.nextKruunGrowthStep = 0;
    if (useBigFirstStep) {
      data.itemEffects.nextKruunBigFirstStep = false;
    }
    StateMod.saveToStorage();

    const isNeoKakuhen = data.slotMode === 'neo_kakuhen';
    const pockets = buildKruun16Pockets(data.ballRank, Boolean(data.itemEffects.activeUpper), growthBoost, useBigFirstStep, isNeoKakuhen);
    const note = (isNeoKakuhen ? (data.ballRank === 'rainbow' ? '【NEO確変：WIN枠全グロウJPC化！】' : '【NEO確変：WIN枠全ランクUP化！】') : '') +
      (data.itemEffects.activeUpper ? '【UPPER】' : '') +
      (growthBoost > 0 ? '【成長+' + growthBoost + '】' : '') +
      (useBigFirstStep ? '【ばかでか第一歩！】' : '');
    const openLine = typeof CommentaryMod.pickLine === 'function'
      ? CommentaryMod.pickLine(KRUUN_OPEN_LINES)
      : KRUUN_OPEN_LINES[0];
    launchKruunWheel(
      'rank_up',
      data.ballRank,
      pockets,
      '🌀 ランクアップクルーン',
      openLine + note,
      onCompleteRespawn
    );
  }

  function startTrialKruun(trialRank, onCompleteRespawn) {
    const label = ConfigMod.getRankDef(trialRank).label;
    const pockets = buildKruun16Pockets(trialRank, false, 0, false, false);
    launchKruunWheel(
      'trial',
      trialRank,
      pockets,
      '✨ 体験クルーン（' + label + '）',
      'アイテム発動！「{name}」が' + label + 'ランクの体験抽選に挑戦！ランクアップは「成長」GET！',
      onCompleteRespawn
    );
  }

  function startRainbowJpc(onCompleteRespawn) {
    const data = StateMod.getData();
    const usedJacker = Boolean(data.itemEffects.activeJacker);
    if (usedJacker) {
      data.itemEffects.activeJacker = false;
      StateMod.saveToStorage();
    }
    const pockets = buildRainbow16Pockets(usedJacker);
    if (typeof StateMod.recordStat === 'function') {
      StateMod.recordStat('enteredRainbowJPC', 1);
    }
    const openLine = typeof CommentaryMod.pickLine === 'function'
      ? CommentaryMod.pickLine(RAINBOW_OPEN_LINES)
      : RAINBOW_OPEN_LINES[0];
    launchKruunWheel(
      'rainbow_jpc',
      'rainbow',
      pockets,
      '🌈 レインボーJPC',
      openLine + (usedJacker ? '【JACKER発動：JP枠が6マスに超拡大！】' : '目指せレインボーJP！'),
      onCompleteRespawn
    );
  }

  /**
   * 3DグロウJPCを開始する（傾け不可・3段階・中央チェッカー3秒確定）
   */
  function startGrowJpc(onCompleteRespawn) {
    const data = StateMod.getData();
    if (onCompleteRespawn !== undefined) {
      pendingRespawnCb = onCompleteRespawn;
    }
    const usedJacker = Boolean(data.itemEffects.activeJacker);
    if (usedJacker) {
      data.itemEffects.activeJacker = false;
      StateMod.saveToStorage();
    }
    growStageIndex = usedJacker ? 1 : 0;
    if (typeof StateMod.recordStat === 'function') {
      StateMod.recordStat('enteredGrowJPC', 1);
    }
    const openLine = typeof CommentaryMod.pickLine === 'function'
      ? CommentaryMod.pickLine(GROW_OPEN_LINES)
      : GROW_OPEN_LINES[0];
    launchGrowBowlStage(
      'grow_jpc',
      ConfigMod.CONFIG.jpc.growStages[growStageIndex].slice(),
      '🌟 グロウJPC（' + (growStageIndex + 1) + '段目 / 3）',
      openLine + 'グロウJPC ' + (growStageIndex + 1) + '段目！' + (usedJacker ? '【JACKER発動：1段目スキップ！】' : '')
    );
  }

  /**
   * グロウJP獲得後のダブルアップ抽選を開始する（傾け不可・3秒確定・継続可能）
   */
  function startGrowDoubleUp(pendingAmount, onCompleteRespawn) {
    if (onCompleteRespawn !== undefined) {
      pendingRespawnCb = onCompleteRespawn;
    }
    pendingDoubleUpAmount = Math.max(0, Math.round(Number(pendingAmount) || 0));
    if (typeof StateMod.recordStat === 'function') {
      StateMod.recordStat('doubleUpAttempts', 1);
    }
    const openLine = typeof CommentaryMod.pickLine === 'function'
      ? CommentaryMod.pickLine(DOUBLE_OPEN_LINES)
      : DOUBLE_OPEN_LINES[0];
    launchGrowBowlStage(
      'double_up',
      ConfigMod.CONFIG.jpc.growDoubleUp.sectors.slice(),
      '🔥 グロウJP ダブルアップ（現在 ' + pendingDoubleUpAmount + 'WIN）',
      openLine + '現在 ' + pendingDoubleUpAmount + 'WIN を賭けて3秒勝負！'
    );
  }

  function launchGrowBowlStage(mode, sectors, titleText, commentText) {
    currentMode = mode;
    currentRank = StateMod.getData().ballRank;
    growSectors = sectors.slice();
    pendingTransitionTarget = null;
    StateMod.runtime.phase = mode;

    ensureGrowBowlBuilt();
    if (kruun3DGroup) {
      kruun3DGroup.visible = false;
    }
    if (grow3DGroup) {
      grow3DGroup.visible = true;
    }

    checkerSectorIdx = -1;
    checkerHoldSec = 0;
    growElapsedSec = 0;
    liveCommentTimerSec = 0;
    growDiscAngle = 0;
    growPoleBounceCount = 0;
    poleSeCooldownSec = 0;
    if (growDiscGroup) {
      growDiscGroup.rotation.y = 0;
    }
    growTurnaroundCount = 0;
    prevGrowRadialSign = 0;
    growCheckerLocked = false;
    growPostLockSec = 0;
    readyTimerSec = 0;
    resultHoldSec = 0;
    postCommentaryHoldSec = 0;
    if (typeof CommentaryMod.resetLock === 'function') {
      CommentaryMod.resetLock();
    }
    lastResultBannerText = '';
    tiltX = 0;
    tiltY = 0;
    isDragging = false;
    forcedGrowSectorIndex = null;
    stage = 'ready';

    const launchAngle = Math.random() * Math.PI * 2;
    const startR = R_BOWL - R_BALL - 0.35;
    gBallX = Math.cos(launchAngle) * startR;
    gBallZ = Math.sin(launchAngle) * startR;
    const vIn = 7.8 + Math.random() * 2.4;
    const vt = (Math.random() < 0.5 ? -1 : 1) * (0.65 + Math.random() * 1.25);
    gVelX = -Math.cos(launchAngle) * vIn - Math.sin(launchAngle) * vt;
    gVelZ = -Math.sin(launchAngle) * vIn + Math.cos(launchAngle) * vt;
    gPrevX = gBallX;
    gPrevZ = gBallZ;

    redrawGrowBowlTextures();

    if (growBallRig) {
      growBallRig.setRank(currentRank);
      growBallRig.triggerExpression('brave', 0);
      growBallRig.group.visible = false;
    }

    enterBackdrop(mode === 'double_up' ? '#361a2e' : '#0f1e36');
    updateKruunCamera();

    if (titleEl) {
      titleEl.textContent = titleText;
    }
    if (rankBadgeEl) {
      const def = ConfigMod.getRankDef(currentRank);
      rankBadgeEl.textContent = mode === 'double_up' ? 'DOUBLE UP' : 'GROW JPC';
      rankBadgeEl.style.background = '#ffe066';
      rankBadgeEl.style.color = '#5c3600';
    }
    if (resultBannerEl) {
      resultBannerEl.textContent = 'スタート！';
      resultBannerEl.classList.remove('is-hidden');
    }
    if (overlayEl) {
      overlayEl.classList.remove('is-hidden');
    }
    updateTiltLabel();
    updateCheckerProgressUi('', 0);
    CommentaryMod.say(commentText, 'jackpot', 3.0);

    if (callbacks.onHudDirty) {
      callbacks.onHudDirty();
    }
  }

  function surfYAtRadius(r) {
    if (r <= R_HOLE) {
      return 0;
    }
    return ((Math.min(R_OUTER, r) - R_HOLE) / (R_OUTER - R_HOLE)) * CONE_DROP;
  }

  function getPocketIndexAtArrow() {
    const segAngle = (Math.PI * 2) / 16;
    const phiLocal = (((-dishAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    return Math.floor(phiLocal / segAngle) % 16;
  }

  function integrateBallRollQuat(targetQuat, dx, dz) {
    if (!targetQuat || !global.CANNON) {
      return targetQuat;
    }
    const dist = Math.hypot(dx, dz);
    if (dist < 0.0001) {
      return targetQuat;
    }
    const rollAngle = dist / R_BALL;
    const deltaQ = new global.CANNON.Quaternion();
    if (typeof deltaQ.setFromAxisAngle === 'function' && typeof targetQuat.mult === 'function') {
      deltaQ.setFromAxisAngle(new global.CANNON.Vec3(dz / dist, 0, -dx / dist), rollAngle);
      const next = deltaQ.mult(targetQuat);
      if (typeof next.normalize === 'function') {
        next.normalize();
      }
      return next;
    }
    return targetQuat;
  }

  /**
   * クルーン／体験／レインボーJPCの結果を解決する
   */
  function resolveKruunOutcome() {
    const data = StateMod.getData();
    const code = selectedPocketCode;
    let bannerText = formatPocketLabel(code).replace('\n', ' ');

    if (highlightMesh) {
      highlightMesh.visible = true;
    }

    if (currentMode === 'trial') {
      if (code === 'RANK_UP' || code === 'RANK_UP_2' || code === 'RANK_UP_3' || code === 'RANK_UP_4') {
        const count = code === 'RANK_UP_4' ? 4 : code === 'RANK_UP_3' ? 3 : code === 'RANK_UP_2' ? 2 : 1;
        for (let i = 0; i < count; i += 1) {
          ItemsMod.grantSpecificItem('GROW_1');
        }
        bannerText = '体験成功！ 「成長」×' + count + ' 獲得！（ランク維持）';
        AudioMod.playSe('lottery_win');
        CommentaryMod.sayResult('体験クルーン成功！「成長」を' + count + '個獲得！「{name}」のランクはそのまま！', 'exciting');
      } else if (code.indexOf('ITEM_') === 0) {
        const count = Math.max(1, parseInt(code.slice(5), 10) || 1);
        const granted = ItemsMod.grantRandomNormalItems(count);
        const names = granted.map(function (g) { return g.name; }).join('・');
        bannerText = 'ITEM GET! ' + names + '（ランク維持）';
        AudioMod.playSe('lottery_win');
        CommentaryMod.sayResult('体験クルーンでアイテム【' + names + '】を獲得！「{name}」のランクは維持です！', 'exciting');
      } else if (code.indexOf('WIN_') === 0) {
        const amount = Math.max(0, parseInt(code.slice(4), 10) || 0);
        if (callbacks.onWinMedals) callbacks.onWinMedals(amount, '体験' + amount + 'WIN');
        AudioMod.playSe('lottery_win');
        bannerText = amount + 'WIN!（体験のためランク維持）';
        CommentaryMod.sayResult('体験クルーン結果は ' + amount + ' WIN！体験のため「{name}」のランクは維持されます！', 'normal');
      } else {
        bannerText = code === 'RAINBOW_JPC' ? '🌈 レインボーJPC当選！' : '🌟 グロウJPC当選！';
        AudioMod.playSe('evolve');
        pendingTransitionTarget = code === 'RAINBOW_JPC' ? 'rainbow_jpc' : 'grow_jpc';
        CommentaryMod.sayResult('なんと体験クルーンから ' + bannerText + ' へ突入です！！', 'jackpot');
      }
    } else if (currentMode === 'rainbow_jpc') {
      if (code === 'RAINBOW_JP') {
        const jp = Math.round(data.rainbowJpPool);
        data.rainbowJpPool = ConfigMod.CONFIG.jp.rainbowInitial;
        data.stats.rainbowJpWins += 1;
        if (typeof StateMod.recordStatMax === 'function') {
          StateMod.recordStatMax('maxSingleWin', jp);
        }
        StateMod.saveToStorage();
        pendingJpPayout = { kind: 'rainbow', amount: jp };
        AudioMod.playSe('jp');
        bannerText = '🌈 レインボーJP!! ' + jp + ' WIN（盤上払い出し）';
        CommentaryMod.sayJpcWin(jp);
      } else if (code === 'SP_ITEM_CHANCE') {
        const spRes = ItemsMod.grantRandomSpItem();
        bannerText = '★ SP獲得: ' + spRes.name;
        AudioMod.playSe('evolve');
        const spPool = GrowPusher.JpcComments && Array.isArray(GrowPusher.JpcComments.SP_ITEM_LINES)
          ? GrowPusher.JpcComments.SP_ITEM_LINES
          : ['超レア！！虹のSPアイテム【{item}】を獲得！「{name}」が大仕事を成し遂げました！'];
        CommentaryMod.sayResult(CommentaryMod.pickLine(spPool), 'jackpot', { item: spRes.name });
      } else if (code.indexOf('WIN_') === 0) {
        const amount = Math.max(0, parseInt(code.slice(4), 10) || 0);
        if (callbacks.onWinMedals) callbacks.onWinMedals(amount, '虹JPC ' + amount + 'WIN');
        AudioMod.playSe('rainbow_jpc_win');
        bannerText = amount + 'WIN!';
        CommentaryMod.sayJpcWin(amount);
      }
      if (callbacks.onResetWhite) callbacks.onResetWhite({ silentToast: true });
    } else {
      // 通常ランクアップクルーン
      if (code === 'RANK_UP') {
        data.itemEffects.nextKruunKeepRank = false;
        StateMod.saveToStorage();
        if (callbacks.onEvolve) callbacks.onEvolve(1);
        bannerText = 'ランクUP！ ' + ConfigMod.getRankDef(data.ballRank).label + 'へ進化！';
        const evLine = typeof CommentaryMod.pickLine === 'function' ? CommentaryMod.pickLine(EVOLVE_LINES) : EVOLVE_LINES[0];
        CommentaryMod.sayResult(evLine, 'exciting');
      } else if (code === 'RANK_UP_2') {
        data.itemEffects.nextKruunKeepRank = false;
        if (typeof StateMod.recordStat === 'function') {
          StateMod.recordStat('rankUpX2Count', 1);
        }
        StateMod.saveToStorage();
        if (callbacks.onEvolve) callbacks.onEvolve(2);
        bannerText = 'ランクUP×2！ ' + ConfigMod.getRankDef(data.ballRank).label + 'へ大進化！';
        CommentaryMod.sayResult('すごい！「{name}」が一気に2段階アップして【{rank}】になりました！', 'exciting');
      } else if (code === 'RANK_UP_3') {
        data.itemEffects.nextKruunKeepRank = false;
        if (typeof StateMod.recordStat === 'function') {
          StateMod.recordStat('rankUpX2Count', 1);
        }
        StateMod.saveToStorage();
        if (callbacks.onEvolve) callbacks.onEvolve(3);
        bannerText = 'ランクUP×3！！ ' + ConfigMod.getRankDef(data.ballRank).label + 'へ超進化！！';
        CommentaryMod.sayResult('信じられないーーっ！「{name}」が一気に3段階アップして【{rank}】へ超進化しました！！', 'jackpot');
      } else if (code === 'RANK_UP_4') {
        data.itemEffects.nextKruunKeepRank = false;
        if (typeof StateMod.recordStat === 'function') {
          StateMod.recordStat('rankUpX2Count', 1);
        }
        StateMod.saveToStorage();
        if (callbacks.onEvolve) callbacks.onEvolve(4);
        bannerText = 'ランクUP×4！！！ ' + ConfigMod.getRankDef(data.ballRank).label + 'へ神進化！！！';
        CommentaryMod.sayResult('伝説が起きたーーっ！「{name}」が4段階ジャンプで【{rank}】へ神進化！！', 'jackpot');
      } else if (code.indexOf('ITEM_') === 0) {
        const count = Math.max(1, parseInt(code.slice(5), 10) || 1);
        const granted = ItemsMod.grantRandomNormalItems(count);
        const names = granted.map(function (g) { return g.name; }).join('・');
        if (typeof StateMod.recordStat === 'function') {
          StateMod.recordStat('itemKeepSurvived', 1);
        }
        bannerText = 'ITEM GET! ' + names + '（ランク維持）';
        AudioMod.playSe('lottery_win');
        CommentaryMod.sayResult('お見事！アイテム【' + names + '】を獲得！「{name}」のランクはキープです！', 'exciting');
        if (callbacks.onItemsGranted) callbacks.onItemsGranted(granted);
      } else if (code === 'GROW_JPC' || code === 'RAINBOW_JPC') {
        data.itemEffects.nextKruunKeepRank = false;
        StateMod.saveToStorage();
        pendingTransitionTarget = code === 'RAINBOW_JPC' ? 'rainbow_jpc' : 'grow_jpc';
        bannerText = code === 'RAINBOW_JPC' ? '🌈 レインボーJPC 突入！' : '🌟 グロウJPC 突入！';
        AudioMod.playSe('evolve');
        CommentaryMod.sayResult('おおっ！「{name}」が' + bannerText + 'へ進みます！', 'jackpot');
      } else if (code.indexOf('WIN_') === 0) {
        const amount = Math.max(0, parseInt(code.slice(4), 10) || 0);
        if (typeof StateMod.recordStat === 'function') {
          StateMod.recordStat('kruunMinWinHits', 1);
        }
        if (callbacks.onWinMedals) callbacks.onWinMedals(amount, amount + 'WIN');
        AudioMod.playSe('lottery_win');
        if (data.slotMode === 'neo_kakuhen') {
          // ネオ確変中はクルーンWINでも白に戻らない（JPC終了まで継続）
          bannerText = amount + 'WIN!（NEO確変でランクキープ！）';
          CommentaryMod.sayResult(amount + 'WIN獲得！NEO確変の力で「{name}」は【{rank}】のまま！JPCへ一直線だ！', 'exciting');
        } else if (data.itemEffects.nextKruunKeepRank) {
          data.itemEffects.nextKruunKeepRank = false;
          if (typeof StateMod.recordStat === 'function') {
            StateMod.recordStat('usedKeepStatus', 1);
          }
          StateMod.saveToStorage();
          bannerText = amount + 'WIN!（現状維持でランクキープ）';
          CommentaryMod.sayResult(amount + 'WIN獲得！「現状維持」のおかげで「{name}」は【{rank}】のまま！', 'normal');
        } else {
          bannerText = amount + 'WIN!（白リセット）';
          const missLine = typeof CommentaryMod.pickLine === 'function' ? CommentaryMod.pickLine(MISS_LINES) : MISS_LINES[0];
          CommentaryMod.sayResult(amount + 'WIN確定！' + missLine, 'danger');
          if (callbacks.onResetWhite) callbacks.onResetWhite();
        }
      }
    }

    lastResultBannerText = bannerText;
    if (resultBannerEl) {
      resultBannerEl.textContent = bannerText;
      resultBannerEl.classList.remove('is-hidden');
    }
    if (callbacks.onHudDirty) {
      callbacks.onHudDirty();
    }
  }

  /**
   * グロウJPC／ダブルアップの3秒滞在確定結果を解決する
   */
  function resolveGrowBowlOutcome() {
    const data = StateMod.getData();
    const code = growSectors[checkerSectorIdx] || growSectors[0];
    let bannerText = formatGrowSectorLabel(code);

    if (currentMode === 'double_up') {
      if (code === 'SUCCESS_2X' || code === 'GREAT_3X') {
        const mult = code === 'GREAT_3X' ? 3 : 2;
        if (mult === 3 && typeof StateMod.recordStat === 'function') {
          StateMod.recordStat('doubleUpTripleWins', 1);
        }
        pendingDoubleUpAmount *= mult;
        if (typeof StateMod.recordStatMax === 'function') {
          StateMod.recordStatMax('maxSingleWin', pendingDoubleUpAmount);
        }
        AudioMod.playSe('evolve');
        bannerText = '大勝利！ ×' + mult + ' → ' + pendingDoubleUpAmount + ' WIN！';
        CommentaryMod.sayJpcWin(pendingDoubleUpAmount);
        stage = 'waiting_modal';
        if (resultBannerEl) {
          resultBannerEl.textContent = bannerText;
          resultBannerEl.classList.remove('is-hidden');
        }
        if (callbacks.onOfferGrowDoubleUp) {
          callbacks.onOfferGrowDoubleUp(pendingDoubleUpAmount);
        }
        return;
      }
      // FAIL
      pendingDoubleUpAmount = 0;
      if (typeof StateMod.recordStat === 'function') {
        StateMod.recordStat('doubleUpFails', 1);
      }
      AudioMod.playSe('reset');
      bannerText = 'FAIL… JP没収';
      CommentaryMod.sayJpcWin(0);
      if (callbacks.onResetWhite) callbacks.onResetWhite({ silentToast: true });
      pendingTransitionTarget = null;
    } else {
      // grow_jpc
      if (typeof StateMod.recordStat === 'function') {
        StateMod.recordStat('growJpc3SecCleared', 1);
      }
      if (code === 'UP') {
        growStageIndex += 1;
        AudioMod.playSe('evolve');
        bannerText = 'UP！ ' + (growStageIndex + 1) + '段目へ進出！';
        const upPool = GrowPusher.JpcComments && Array.isArray(GrowPusher.JpcComments.STAGE_UP_LINES)
          ? GrowPusher.JpcComments.STAGE_UP_LINES
          : ['突破！「{name}」が {nextStage}段目へ進みます！'];
        CommentaryMod.sayResult(CommentaryMod.pickLine(upPool), 'jackpot', { nextStage: growStageIndex + 1 });
        stage = 'result';
        resultHoldSec = 0;
        postCommentaryHoldSec = 0;
        pendingTransitionTarget = 'grow_jpc'; // 次段目継続の印
        if (resultBannerEl) {
          resultBannerEl.textContent = bannerText;
          resultBannerEl.classList.remove('is-hidden');
        }
        return;
      }
      if (code === 'GROW_JP') {
        const jp = Math.round(data.growJpPool);
        data.growJpPool = ConfigMod.CONFIG.jp.growInitial;
        data.stats.growJpWins += 1;
        if (typeof StateMod.recordStatMax === 'function') {
          StateMod.recordStatMax('maxSingleWin', jp);
        }
        StateMod.saveToStorage();
        pendingDoubleUpAmount = jp;
        AudioMod.playSe('jp');
        bannerText = '🌟 グロウJP獲得！ ' + jp + ' WIN！';
        CommentaryMod.sayJpcWin(jp);
        stage = 'waiting_modal';
        if (resultBannerEl) {
          resultBannerEl.textContent = bannerText;
          resultBannerEl.classList.remove('is-hidden');
        }
        if (callbacks.onOfferGrowDoubleUp) {
          callbacks.onOfferGrowDoubleUp(pendingDoubleUpAmount);
        }
        return;
      }
      if (code === 'ITEM_CHANCE') {
        const granted = ItemsMod.grantRandomNormalItems(2);
        const names = granted.map(function (g) { return g.name; }).join('・');
        bannerText = 'ITEM×2 GET! ' + names;
        AudioMod.playSe('lottery_win');
        const itemPool = GrowPusher.JpcComments && Array.isArray(GrowPusher.JpcComments.ITEM_CHANCE_LINES)
          ? GrowPusher.JpcComments.ITEM_CHANCE_LINES
          : ['おおっ、アイテム×2【{items}】をゲット！「{name}」の次の一手に期待大！'];
        CommentaryMod.sayResult(CommentaryMod.pickLine(itemPool), 'exciting', { items: names });
        if (callbacks.onItemsGranted) callbacks.onItemsGranted(granted);
      } else if (code.indexOf('WIN_') === 0) {
        const amount = Math.max(0, parseInt(code.slice(4), 10) || 0);
        if (callbacks.onWinMedals) callbacks.onWinMedals(amount, 'グロウJPC ' + amount + 'WIN');
        AudioMod.playSe('lottery_win');
        bannerText = amount + 'WIN!';
        CommentaryMod.sayJpcWin(amount);
      }
      if (callbacks.onResetWhite) callbacks.onResetWhite({ silentToast: true });
    }

    lastResultBannerText = bannerText;
    if (resultBannerEl) {
      resultBannerEl.textContent = bannerText;
      resultBannerEl.classList.remove('is-hidden');
    }
    if (callbacks.onHudDirty) {
      callbacks.onHudDirty();
    }
  }

  /**
   * ダブルアップモーダルで「このまま確定」を押した際の処理
   */
  function collectPendingDoubleUp() {
    const amount = pendingDoubleUpAmount;
    pendingDoubleUpAmount = 0;
    if (amount > 0) {
      pendingJpPayout = { kind: 'grow', amount: amount };
    }
    AudioMod.playSe('jp');
    if (callbacks.onResetWhite) {
      callbacks.onResetWhite({ silentToast: true });
    }
    if (resultBannerEl) {
      resultBannerEl.textContent = '🌟 グロウJP確定！ ' + amount + ' WIN（盤上払い出し）';
      resultBannerEl.classList.remove('is-hidden');
    }
    pendingTransitionTarget = null;
    stage = 'result';
    resultHoldSec = 0;
    postCommentaryHoldSec = 0;
  }

  /**
   * 現在の抽選ステージ完了時の遷移／体験キュー継続／プッシャー復帰処理
   * @param {'kruun'|'trial'|'jpc'} endedKind
   */
  function finishEntireLotteryFlow(endedKind) {
    // 1. クルーン → 本JPC遷移、またはグロウJPC次段目継続
    if (pendingTransitionTarget === 'grow_jpc') {
      pendingTransitionTarget = null;
      if (currentMode === 'grow_jpc' && growStageIndex > 0 && growStageIndex < ConfigMod.CONFIG.jpc.growStages.length) {
        launchGrowBowlStage(
          'grow_jpc',
          ConfigMod.CONFIG.jpc.growStages[growStageIndex].slice(),
          '🌟 グロウJPC（' + (growStageIndex + 1) + '段目 / 3）',
          'さあ勝負の ' + (growStageIndex + 1) + '段目！「{name}」いけるか！？'
        );
        return;
      }
      startGrowJpc();
      return;
    }
    if (pendingTransitionTarget === 'rainbow_jpc') {
      pendingTransitionTarget = null;
      startRainbowJpc();
      return;
    }

    // 2. 予約昇格＆体験クルーンキュー消化
    ItemsMod.promoteReservationsAfterLottery(endedKind);
    const data = StateMod.getData();
    if (data.itemEffects.trialKruunQueue.length > 0) {
      const nextTrial = data.itemEffects.trialKruunQueue.shift();
      if (typeof StateMod.recordStat === 'function') {
        StateMod.recordStat('experienceStockChains', 1);
      }
      StateMod.saveToStorage();
      if (nextTrial) {
        startTrialKruun(nextTrial);
        return;
      }
    }

    // 3. すべて終了 → プッシャー復帰
    stage = 'idle';
    if (kruun3DGroup) kruun3DGroup.visible = false;
    if (kruunBallRig) kruunBallRig.group.visible = false;
    if (grow3DGroup) grow3DGroup.visible = false;
    if (growBallRig) growBallRig.group.visible = false;
    if (highlightMesh) highlightMesh.visible = false;
    hideCheckerProgressUi();
    if (overlayEl) overlayEl.classList.add('is-hidden');
    if (resultBannerEl) resultBannerEl.classList.add('is-hidden');

    StateMod.runtime.phase = 'pusher';
    StateMod.runtime.forcedKruunPocketIndex = null;
    restorePusherBackdropAndCamera();

    const cb = pendingRespawnCb;
    pendingRespawnCb = null;
    if (pendingJpPayout) {
      const jpTask = pendingJpPayout;
      pendingJpPayout = null;
      if (callbacks.onStartJpPayout) {
        // JP獲得時は払い出し完了後にボールを排出するため、コールバックを引き渡す
        callbacks.onStartJpPayout(jpTask.kind, jpTask.amount, cb);
      } else if (cb) {
        cb();
      }
    } else if (cb) {
      cb();
    }
    if (callbacks.onHudDirty) {
      callbacks.onHudDirty();
    }
    ItemsMod.notifyOverflowIfNeeded();
  }

  function abortAndHide() {
    stage = 'idle';
    pendingRespawnCb = null;
    stockedKruunQueue = [];
    pendingTransitionTarget = null;
    pendingDoubleUpAmount = 0;
    pendingJpPayout = null;
    isDragging = false;
    tiltX = 0;
    tiltY = 0;
    if (kruun3DGroup) kruun3DGroup.visible = false;
    if (kruunBallRig) kruunBallRig.group.visible = false;
    if (grow3DGroup) grow3DGroup.visible = false;
    if (growBallRig) growBallRig.group.visible = false;
    if (highlightMesh) highlightMesh.visible = false;
    hideCheckerProgressUi();
    if (overlayEl) overlayEl.classList.add('is-hidden');
    if (resultBannerEl) resultBannerEl.classList.add('is-hidden');
    StateMod.runtime.phase = 'pusher';
    restorePusherBackdropAndCamera();
  }

  function applyKeyboardTilt(dt) {
    if (isDragging || !isTiltAllowedNow()) {
      return;
    }
    let targetX = 0;
    let targetY = 0;
    if (pressedKeys.ArrowLeft || pressedKeys.a || pressedKeys.A) targetX -= 1;
    if (pressedKeys.ArrowRight || pressedKeys.d || pressedKeys.D) targetX += 1;
    if (pressedKeys.ArrowUp || pressedKeys.w || pressedKeys.W) targetY -= 1;
    if (pressedKeys.ArrowDown || pressedKeys.s || pressedKeys.S) targetY += 1;
    const lerp = Math.min(1, dt * 1.8);
    tiltX += (targetX - tiltX) * lerp;
    tiltY += (targetY - tiltY) * lerp;
    if (Math.abs(targetX) > 0 || Math.abs(targetY) > 0 || Math.abs(tiltX) > 0.01 || Math.abs(tiltY) > 0.01) {
      updateTiltLabel();
    }
  }

  function sync3DBallTransform(dt) {
    if (!kruunBallRig) return;
    const PhysMod = GrowPusher.PhysicsPusher;
    const ctx3 = PhysMod && typeof PhysMod.getThreeContext === 'function' ? PhysMod.getThreeContext() : null;
    const cam = ctx3 ? ctx3.camera : null;

    kruunBallQuat = integrateBallRollQuat(kruunBallQuat, ballPosX - prevBallX, ballPosZ - prevBallZ);
    prevBallX = ballPosX;
    prevBallZ = ballPosZ;

    const localCam = cam
      ? { position: { x: cam.position.x - KRUUN_ORIGIN.x, y: cam.position.y - KRUUN_ORIGIN.y, z: cam.position.z - KRUUN_ORIGIN.z } }
      : null;

    kruunBallRig.syncTransformAndAnimate(
      dt,
      { x: ballPosX, y: ballPosY, z: ballPosZ },
      kruunBallQuat,
      localCam,
      Math.abs(ballOmega) * ballR
    );
  }

  function syncGrowBallTransform(dt) {
    if (!growBallRig) return;
    const PhysMod = GrowPusher.PhysicsPusher;
    const ctx3 = PhysMod && typeof PhysMod.getThreeContext === 'function' ? PhysMod.getThreeContext() : null;
    const cam = ctx3 ? ctx3.camera : null;

    growBallQuat = integrateBallRollQuat(growBallQuat, gBallX - gPrevX, gBallZ - gPrevZ);
    gPrevX = gBallX;
    gPrevZ = gBallZ;

    const r = Math.hypot(gBallX, gBallZ);
    let by = R_BALL;
    if (r > R_CHECKER) {
      const t = Math.min(1, (r - R_CHECKER) / (R_BOWL - R_CHECKER));
      const surfY = t * t * BOWL_DEPTH;
      const slope = (2 * BOWL_DEPTH * t) / (R_BOWL - R_CHECKER);
      by = surfY + R_BALL * Math.min(1.45, Math.hypot(1, slope));
    }

    const localCam = cam
      ? { position: { x: cam.position.x - GROW_JPC_ORIGIN.x, y: cam.position.y - GROW_JPC_ORIGIN.y, z: cam.position.z - GROW_JPC_ORIGIN.z } }
      : null;

    growBallRig.syncTransformAndAnimate(
      dt,
      { x: gBallX, y: by, z: gBallZ },
      growBallQuat,
      localCam,
      Math.hypot(gVelX, gVelZ)
    );
  }

  function updateGrowBowl(dt) {
    if (stage === 'waiting_modal') {
      return;
    }
    if (stage === 'ready') {
      readyTimerSec += dt;
      growDiscAngle = (growDiscAngle + getGrowDiscOmega() * dt) % (Math.PI * 2);
      if (growDiscGroup) {
        growDiscGroup.rotation.y = getGrowDiscRotY();
      }
      if (readyTimerSec >= 1.0) {
        stage = 'spinning';
        if (resultBannerEl) {
          resultBannerEl.classList.add('is-hidden');
          resultBannerEl.textContent = '';
        }
        if (growBallRig) growBallRig.group.visible = true;
        syncGrowBallTransform(dt);
      }
      return;
    }

    if (stage === 'spinning') {
      if (growCheckerLocked) {
        gVelX = 0;
        gVelZ = 0;
        growPostLockSec += dt;
        syncGrowBallTransform(dt);
        if (growPostLockSec >= GROW_POST_LOCK_DELAY_SEC) {
          growCheckerLocked = false;
          stage = 'result';
          resultHoldSec = 0;
          postCommentaryHoldSec = 0;
          resolveGrowBowlOutcome();
        }
        return;
      }
      growElapsedSec += dt;
      liveCommentTimerSec += dt;
      if (liveCommentTimerSec >= LIVE_COMMENT_INTERVAL_SEC) {
        liveCommentTimerSec = 0;
        emitPeriodicLiveCommentary();
      }

      const discOmega = getGrowDiscOmega();
      growDiscAngle = (growDiscAngle + discOmega * dt) % (Math.PI * 2);
      const rotY = getGrowDiscRotY();
      const rotYRate = -discOmega;
      if (growDiscGroup) {
        growDiscGroup.rotation.y = rotY;
      }

      poleSeCooldownSec = Math.max(0, poleSeCooldownSec - dt);
      const poleR = getGrowPoleRadius();
      const poleE = getGrowPoleRestitution();
      const hitDist = poleR + R_BALL;
      const maxR = R_BOWL - R_BALL - 0.1;
      const subSteps = 4;
      const subDt = dt / subSteps;

      for (let sIdx = 0; sIdx < subSteps; sIdx += 1) {
        const vFloorX = gBallZ * rotYRate;
        const vFloorZ = -gBallX * rotYRate;

        // テスト用強制セクター指定がある場合は回転床に追従しながら目標セクター中央へ寄せる
        if (forcedGrowSectorIndex !== null && growElapsedSec > 1.0) {
          const seg = (Math.PI * 2) / growSectors.length;
          const a = (forcedGrowSectorIndex + 0.5) * seg - Math.PI * 0.5;
          const targetR = (poleR + R_BALL + R_CHECKER) * 0.5;
          const lx = Math.cos(a) * targetR;
          const lz = Math.sin(a) * targetR;
          const tx = lx * Math.cos(rotY) + lz * Math.sin(rotY);
          const tz = -lx * Math.sin(rotY) + lz * Math.cos(rotY);
          const blend = Math.min(1, subDt * 9.0);
          gBallX += (tx - gBallX) * blend;
          gBallZ += (tz - gBallZ) * blend;
          gVelX = vFloorX;
          gVelZ = vFloorZ;
        } else {
          const r = Math.hypot(gBallX, gBallZ);
          const restoreK = r > R_CHECKER ? 2.6 : 0.58;
          gVelX += -gBallX * restoreK * subDt;
          gVelZ += -gBallZ * restoreK * subDt;

          const relVx = gVelX - vFloorX;
          const relVz = gVelZ - vFloorZ;
          const relSpeed = Math.hypot(relVx, relVz);

          if (r > R_CHECKER || relSpeed >= 2.1) {
            const damp = Math.pow(0.59, subDt);
            gVelX *= damp;
            gVelZ *= damp;
          } else {
            // 回転するチェッカー床の上では床速度へ滑らかに追従させる
            const relDamp = Math.pow(0.28, subDt);
            gVelX = vFloorX + relVx * relDamp;
            gVelZ = vFloorZ + relVz * relDamp;
          }

          gBallX += gVelX * subDt;
          gBallZ += gVelZ * subDt;
        }

        // 外周リム反射
        const nrClamp = Math.hypot(gBallX, gBallZ);
        if (nrClamp > maxR) {
          const sc = maxR / nrClamp;
          gBallX *= sc;
          gBallZ *= sc;
          gVelX *= -0.4;
          gVelZ *= -0.4;
        }

        // 中心ポール衝突＆反発係数 0.9 バウンド＋跳ね角のわずかなブレ
        const dist = Math.hypot(gBallX, gBallZ);
        if (dist < hitDist) {
          const nx = dist > 0.0001 ? gBallX / dist : 1;
          const nz = dist > 0.0001 ? gBallZ / dist : 0;
          gBallX = nx * hitDist;
          gBallZ = nz * hitDist;
          const vn = gVelX * nx + gVelZ * nz;
          if (vn < 0) {
            gVelX -= (1 + poleE) * vn * nx;
            gVelZ -= (1 + poleE) * vn * nz;
            if (-vn >= 0.45) {
              const jitterMax = getGrowPoleJitterRad();
              const counterBias = getGrowPoleCounterSpinBiasRad();
              const jitter = counterBias + (Math.random() * 2 - 1) * jitterMax;
              if (Math.abs(jitter) > 0.0001) {
                const cj = Math.cos(jitter);
                const sj = Math.sin(jitter);
                const rvx = gVelX * cj - gVelZ * sj;
                const rvz = gVelX * sj + gVelZ * cj;
                const rSpeed = Math.hypot(gVelX, gVelZ);
                if (rvx * nx + rvz * nz > 0.12 * rSpeed) {
                  gVelX = rvx;
                  gVelZ = rvz;
                }
              }
              if (poleSeCooldownSec <= 0) {
                poleSeCooldownSec = 0.09;
                growPoleBounceCount += 1;
                AudioMod.playSe('jpc_pole');
              }
            }
          }
        }

        // 折り返し（動径方向速度の符号反転）カウント
        const nr = Math.hypot(gBallX, gBallZ);
        if (forcedGrowSectorIndex === null && nr > 0.05) {
          const vRad = (gBallX * gVelX + gBallZ * gVelZ) / nr;
          if (Math.abs(vRad) > 0.35) {
            const sign = vRad > 0 ? 1 : -1;
            if (prevGrowRadialSign !== 0 && sign !== prevGrowRadialSign) {
              growTurnaroundCount += 1;
            }
            prevGrowRadialSign = sign;
          }
        }
      }

      // 中央チェッカー3秒滞在判定（回転床のローカル座標系で判定）
      const nrCheck = Math.hypot(gBallX, gBallZ);
      if (nrCheck <= R_CHECKER) {
        const cosR = Math.cos(rotY);
        const sinR = Math.sin(rotY);
        const localX = gBallX * cosR - gBallZ * sinR;
        const localZ = gBallX * sinR + gBallZ * cosR;
        const localAngle = (Math.atan2(localZ, localX) + Math.PI * 0.5 + Math.PI * 2) % (Math.PI * 2);
        const seg = (Math.PI * 2) / growSectors.length;
        const sec = Math.floor(localAngle / seg) % growSectors.length;
        if (sec === checkerSectorIdx) {
          checkerHoldSec += dt;
        } else {
          checkerSectorIdx = sec;
          checkerHoldSec = 0;
          redrawGrowBowlTextures();
        }
        updateCheckerProgressUi(growSectors[checkerSectorIdx], checkerHoldSec);
        if (checkerHoldSec >= ConfigMod.CONFIG.jpc.growCheckerHoldSec) {
          growCheckerLocked = true;
          growPostLockSec = 0;
          gVelX = 0;
          gVelZ = 0;
          if (typeof CommentaryMod.stopTyping === 'function') {
            CommentaryMod.stopTyping();
          }
          AudioMod.playSe('kruun_chucker');
        }
      } else {
        if (checkerSectorIdx !== -1 || checkerHoldSec > 0) {
          checkerSectorIdx = -1;
          checkerHoldSec = 0;
          redrawGrowBowlTextures();
        }
        updateCheckerProgressUi('', 0);
      }

      syncGrowBallTransform(dt);
      return;
    }

    if (stage === 'result') {
      resultHoldSec += dt;
      const stillTyping = Boolean(
        CommentaryMod &&
        typeof CommentaryMod.isTyping === 'function' &&
        CommentaryMod.isTyping()
      );
      if (stillTyping) {
        postCommentaryHoldSec = 0;
      } else {
        postCommentaryHoldSec += dt;
      }
      if (!stillTyping && postCommentaryHoldSec >= POST_COMMENTARY_WAIT_SEC) {
        finishEntireLotteryFlow(
          (currentMode === 'grow_jpc' || currentMode === 'double_up' || currentMode === 'rainbow_jpc')
            ? 'jpc'
            : (currentMode === 'trial' ? 'trial' : 'kruun')
        );
      }
    }
  }

  /**
   * 抽選中に8秒間隔で状況に応じたバリエーション実況を発話する
   */
  function emitPeriodicLiveCommentary() {
    /** @type {readonly string[]} */
    let pool = KRUUN_SPIN_LINES;
    /** @type {import('./commentary.js').CommentaryTone} */
    let tone = 'exciting';

    if (currentMode === 'rainbow_jpc') {
      pool = ballR < 2.3 ? RAINBOW_INNER_LINES : RAINBOW_SPIN_LINES;
      tone = 'jackpot';
    } else if (currentMode === 'grow_jpc') {
      pool = checkerSectorIdx >= 0 ? GROW_CHECKER_LINES : GROW_SPIN_LINES;
      tone = 'jackpot';
    } else if (currentMode === 'double_up') {
      pool = checkerSectorIdx >= 0 ? GROW_CHECKER_LINES : DOUBLE_SPIN_LINES;
      tone = 'jackpot';
    } else {
      pool = ballR < 2.3 ? KRUUN_INNER_LINES : KRUUN_SPIN_LINES;
      tone = 'exciting';
    }

    const line = typeof CommentaryMod.pickLine === 'function'
      ? CommentaryMod.pickLine(pool)
      : pool[0];
    CommentaryMod.say(line, tone, 2.4);
  }

  /**
   * 穴落下チェッカー音（kruun_chucker）の瞬間にクルーン皿を停止し、当選マスを確定する
   */
  function lockKruunWheelAndPocket() {
    dropWheelLocked = true;
    dropPostLockSec = 0;
    dropPlungeSePlayed = true;
    if (typeof CommentaryMod.stopTyping === 'function') {
      CommentaryMod.stopTyping();
    }
    AudioMod.playSe('kruun_chucker');

    const forcedIdx = StateMod.runtime.forcedKruunPocketIndex;
    if (forcedIdx !== null && forcedIdx >= 0 && forcedIdx < 16) {
      selectedPocketIndex = forcedIdx;
      const segAngle = (Math.PI * 2) / 16;
      dishAngle = -(forcedIdx + 0.5) * segAngle;
      if (wheelGroup) wheelGroup.rotation.y = dishAngle;
    } else {
      selectedPocketIndex = getPocketIndexAtArrow();
    }
    selectedPocketCode = pockets16[selectedPocketIndex] || pockets16[0];
    if (highlightMesh) {
      highlightMesh.visible = true;
    }
  }

  function update(rawDt) {
    if (stage === 'idle') {
      if (
        stockedKruunQueue.length > 0 &&
        StateMod.runtime.phase === 'pusher' &&
        !StateMod.runtime.pusherPaused
      ) {
        const SlotMod = GrowPusher.Slot;
        const reachBusy = Boolean(
          SlotMod &&
          typeof SlotMod.isReachPresentationActive === 'function' &&
          SlotMod.isReachPresentationActive()
        );
        if (!reachBusy) {
          const nextCb = stockedKruunQueue.shift() || null;
          startRankUpKruun(nextCb);
        }
      }
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    updateKruunCamera();

    if (currentMode === 'grow_jpc' || currentMode === 'double_up') {
      updateGrowBowl(dt);
      return;
    }

    if (stage === 'ready') {
      readyTimerSec += dt;
      dishAngle = (dishAngle + dishSpinSpeed * dt) % (Math.PI * 2);
      if (wheelGroup) wheelGroup.rotation.y = dishAngle;
      if (readyTimerSec >= 1.1) {
        stage = 'spinning';
        if (resultBannerEl) {
          resultBannerEl.classList.add('is-hidden');
          resultBannerEl.textContent = '';
        }
        if (kruunBallRig) kruunBallRig.group.visible = true;
        sync3DBallTransform(dt);
      }
      return;
    }

    if (stage === 'spinning') {
      elapsedSec += dt;
      liveCommentTimerSec += dt;
      if (liveCommentTimerSec >= LIVE_COMMENT_INTERVAL_SEC) {
        liveCommentTimerSec = 0;
        emitPeriodicLiveCommentary();
      }
      applyKeyboardTilt(dt);

      if (kruun3DGroup) {
        kruun3DGroup.rotation.z = -tiltX * (MAX_TILT_DEG * Math.PI / 180);
        kruun3DGroup.rotation.x = tiltY * (MAX_TILT_DEG * Math.PI / 180);
      }

      dishAngle = (dishAngle + dishSpinSpeed * dt) % (Math.PI * 2);
      if (wheelGroup) wheelGroup.rotation.y = dishAngle;

      const dirX = Math.sin(ballTheta);
      const dirZ = Math.cos(ballTheta);
      const tiltRadial = (tiltX * dirX + tiltY * dirZ) * 4.5;
      const safeR = Math.max(0.7, ballR);
      const steepFactor = ballR < 2.4 ? 1.0 + (2.4 - ballR) * 0.85 : 1.0;
      const coneGravity = -31.0 * steepFactor;
      const centrifugal = (ballL * ballL) / (safeR * safeR * safeR);
      const failsafePull = elapsedSec > FAILSAFE_SEC ? -18.0 : 0;
      if (failsafePull < 0 && !failsafeCountedThisSpin) {
        failsafeCountedThisSpin = true;
        if (typeof StateMod.recordStat === 'function') {
          StateMod.recordStat('failsafeTriggered', 1);
        }
      }

      ballVr += (coneGravity + centrifugal + tiltRadial + failsafePull) * dt;
      ballVr *= Math.pow(0.18, dt);
      ballR += ballVr * dt;

      const tiltTangential = (tiltX * Math.cos(ballTheta) - tiltY * Math.sin(ballTheta)) * 1.4;
      ballL = Math.max(0, ballL + tiltTangential * dt);
      const lDecay = ballR < 2.2 ? 0.942 : 0.892;
      ballL *= Math.pow(lDecay, dt);
      ballOmega = Math.min(9.2, ballL / (safeR * safeR));
      ballTheta += ballOmega * dt;

      const maxOuterR = R_OUTER - R_BALL - 0.08;
      if (ballR > maxOuterR) {
        ballR = maxOuterR;
        ballVr = Math.min(0, -ballVr * 0.25);
      }

      ballPosX = Math.sin(ballTheta) * ballR;
      ballPosZ = Math.cos(ballTheta) * ballR;
      ballPosY = surfYAtRadius(ballR) + R_BALL / Math.cos(SLOPE_ANGLE);

      if (ballR < R_HOLE) {
        stage = 'dropping';
        dropAnimSec = 0;
        dropBottomHoldSec = 0;
        dropWheelLocked = false;
        dropPostLockSec = 0;
        dropPlungeSePlayed = false;
        ballVy = 0;
      }

      sync3DBallTransform(dt);
      return;
    }

    if (stage === 'dropping') {
      dropAnimSec += dt;
      if (!dropWheelLocked) {
        dishAngle = (dishAngle + dishSpinSpeed * dt) % (Math.PI * 2);
        if (wheelGroup) wheelGroup.rotation.y = dishAngle;
      } else {
        dropPostLockSec += dt;
      }

      if (ballR > MAX_SAFE_R_IN_HOLE) {
        const rimPull = 1.25 + (R_HOLE - ballR) * 2.1;
        ballR = Math.max(MAX_SAFE_R_IN_HOLE, ballR - rimPull * dt);
        const edgeDist = Math.max(0, R_HOLE - ballR);
        ballPosY = Math.sqrt(Math.max(0, R_BALL * R_BALL - edgeDist * edgeDist));
        ballTheta += ballOmega * dt * 0.78;
      } else if (ballPosY > DROP_FLOOR_Y) {
        ballVy -= 22.0 * dt;
        ballPosY = Math.max(DROP_FLOOR_Y, ballPosY + ballVy * dt);
        ballR = Math.max(0, ballR - 0.5 * dt);
        if (!dropWheelLocked && (ballPosY <= -2.6 || dropAnimSec >= 4.0)) {
          lockKruunWheelAndPocket();
        }
        if (ballPosY <= DROP_HIDE_Y && kruunBallRig) {
          kruunBallRig.group.visible = false;
        }
      } else {
        if (kruunBallRig) kruunBallRig.group.visible = false;
        if (!dropWheelLocked) {
          lockKruunWheelAndPocket();
        }
        dropBottomHoldSec += dt;
      }

      ballPosX = Math.sin(ballTheta) * ballR;
      ballPosZ = Math.cos(ballTheta) * ballR;
      sync3DBallTransform(dt);

      if ((dropWheelLocked && dropPostLockSec >= POST_LOCK_DELAY_SEC) || dropAnimSec >= 5.0) {
        if (!dropWheelLocked) {
          lockKruunWheelAndPocket();
        }
        stage = 'result';
        resultHoldSec = 0;
        postCommentaryHoldSec = 0;
        if (kruunBallRig) kruunBallRig.group.visible = false;
        resolveKruunOutcome();
      }
      return;
    }

    if (stage === 'result') {
      resultHoldSec += dt;
      const stillTyping = Boolean(
        CommentaryMod &&
        typeof CommentaryMod.isTyping === 'function' &&
        CommentaryMod.isTyping()
      );
      if (stillTyping) {
        postCommentaryHoldSec = 0;
      } else {
        postCommentaryHoldSec += dt;
      }
      if (!stillTyping && postCommentaryHoldSec >= POST_COMMENTARY_WAIT_SEC) {
        finishEntireLotteryFlow(
          (currentMode === 'grow_jpc' || currentMode === 'double_up' || currentMode === 'rainbow_jpc')
            ? 'jpc'
            : (currentMode === 'trial' ? 'trial' : 'kruun')
        );
      }
    }
  }

  function getDebugSnapshot() {
    return {
      mode: currentMode,
      stage: stage,
      rank: currentRank,
      allowTilt: isTiltAllowedNow(),
      pocketCount: pockets16.length,
      pockets: pockets16.slice(),
      selectedPocketIndex: selectedPocketIndex,
      selectedPocketCode: selectedPocketCode,
      growStageIndex: growStageIndex,
      growSectors: growSectors.slice(),
      checkerSectorIdx: checkerSectorIdx,
      checkerHoldSec: checkerHoldSec,
      pendingDoubleUpAmount: pendingDoubleUpAmount,
      ballR: ballR,
      ballY: ballPosY,
      holeRadius: R_HOLE,
      outerRadius: R_OUTER,
      maxSafeRInHole: MAX_SAFE_R_IN_HOLE,
      dropFloorY: DROP_FLOOR_Y,
      dropBottomHoldSec: dropBottomHoldSec,
      dropWheelLocked: dropWheelLocked,
      dropPostLockSec: dropPostLockSec,
      stockedKruunCount: stockedKruunQueue.length,
      kruunVisible: Boolean(kruun3DGroup && kruun3DGroup.visible),
      growVisible: Boolean(grow3DGroup && grow3DGroup.visible),
      growBowlRadius: R_BOWL,
      growBowlDepth: BOWL_DEPTH,
      growDiscAngle: growDiscAngle,
      growDiscOmega: getGrowDiscOmega(),
      growPoleRadius: getGrowPoleRadius(),
      growPoleRestitution: getGrowPoleRestitution(),
      growPoleJitterRad: getGrowPoleJitterRad(),
      growPoleCounterSpinBiasRad: getGrowPoleCounterSpinBiasRad(),
      growPoleBounceCount: growPoleBounceCount,
      growBallX: gBallX,
      growBallZ: gBallZ,
      growVelX: gVelX,
      growVelZ: gVelZ,
      postCommentaryHoldSec: postCommentaryHoldSec,
      growTurnaroundCount: growTurnaroundCount,
      lastResultBannerText: lastResultBannerText,
      tiltX: tiltX,
      tiltY: tiltY,
      spinElapsedSec: elapsedSec,
      ballOmega: ballOmega,
      dishAngle: dishAngle,
      failsafeSec: FAILSAFE_SEC
    };
  }

  GrowPusher.KruunJpc = {
    init: init,
    buildKruun16Pockets: buildKruun16Pockets,
    buildRainbow16Pockets: buildRainbow16Pockets,
    formatPocketLabel: formatPocketLabel,
    getPocketStyle: getPocketStyle,
    handleBallDroppedFromPusher: handleBallDroppedFromPusher,
    startRankUpKruun: startRankUpKruun,
    startTrialKruun: startTrialKruun,
    startRainbowJpc: startRainbowJpc,
    startGrowJpc: startGrowJpc,
    startGrowDoubleUp: startGrowDoubleUp,
    collectPendingDoubleUp: collectPendingDoubleUp,
    setForcedGrowSectorIndexForTest: function setTestGrowSec(idx) { forcedGrowSectorIndex = idx; },
    setGrowBallStateForTest: function setTestGrowBall(x, z, vx, vz) {
      gBallX = x;
      gBallZ = z;
      gVelX = vx;
      gVelZ = vz;
      gPrevX = x;
      gPrevZ = z;
    },
    abortAndHide: abortAndHide,
    isActive: function isActive() { return stage !== 'idle'; },
    hasStockedKruun: function hasStockedKruun() { return stockedKruunQueue.length > 0; },
    getStockedKruunCount: function getStockedKruunCount() { return stockedKruunQueue.length; },
    getDebugSnapshot: getDebugSnapshot,
    update: update
  };
})(window);
