// @ts-check
/**
 * @file physics-pusher.js
 * @description Three.js + Cannon.js による2段プッシャー盤面、傾き・個別ContactMaterial、高解像度3D背面モニター、AUTO一括投入制御
 */

(function initPhysicsPusherModule(global) {
  'use strict';

  const GrowPusher = (global.GrowPusher = global.GrowPusher || {});
  const ConfigMod = GrowPusher.Config;
  const StateMod = GrowPusher.State;
  const BallFaceMod = GrowPusher.BallFace;
  const CommentaryMod = GrowPusher.Commentary;

  /**
   * @typedef {Object} ActiveMedal
   * @property {any} body CANNON.Body
   * @property {any} mesh THREE.Mesh
   * @property {boolean} chuckerChecked チャッカー判定済みフラグ
   * @property {number} ageSec 生成からの経過秒数
   * @property {1 | 5 | 50} medalValue メダル額面（1 / 5 / 50 WIN）
   */

  /**
   * @typedef {Object} MonitorReelViewState
   * @property {number[]} symbols 現在中央に表示する数字3つ
   * @property {number[]} scrollOffsets 各リールの縦スクロール位相(0〜9の連続値)
   * @property {boolean[]} spinning 各リールの回転中フラグ
   */

  let containerEl = /** @type {HTMLElement | null} */ (null);
  let scene = /** @type {any} */ (null);
  let camera = /** @type {any} */ (null);
  let renderer = /** @type {any} */ (null);
  let world = /** @type {any} */ (null);

  // 個別物理マテリアル（coin-stage / coin-coin / coin-pusher を明確分離）
  let stagePhysMat = /** @type {any} */ (null);
  let coinPhysMat = /** @type {any} */ (null);
  let pusherPhysMat = /** @type {any} */ (null);
  let ballPhysMat = /** @type {any} */ (null);
  let wirePhysMat = /** @type {any} */ (null);

  let contactCoinStage = /** @type {any} */ (null);
  let contactCoinCoin = /** @type {any} */ (null);
  let contactCoinPusher = /** @type {any} */ (null);

  let pusherBody = /** @type {any} */ (null);
  let pusherMesh = /** @type {any} */ (null);
  let pusherPhase = 0;

  let chuckerGroup = /** @type {any} */ (null);
  let chuckerRingMat = /** @type {any} */ (null);
  let chuckerPhase = 0;
  let chuckerFlashSec = 0;

  // 手前左右フロントスロープ（メダル落下前の返し＆中央チェッカー誘導）
  let leftSlopeMesh = /** @type {any} */ (null);
  let rightSlopeMesh = /** @type {any} */ (null);
  let leftSlopeBody = /** @type {any} */ (null);
  let rightSlopeBody = /** @type {any} */ (null);

  // 左右の横穴（下段サイドウォール＆横穴長さブロッカー）
  let leftLowerWallMesh = /** @type {any} */ (null);
  let rightLowerWallMesh = /** @type {any} */ (null);
  let leftLowerWallBody = /** @type {any} */ (null);
  let rightLowerWallBody = /** @type {any} */ (null);
  let leftSideHoleBlockerMesh = /** @type {any} */ (null);
  let rightSideHoleBlockerMesh = /** @type {any} */ (null);
  let leftSideHoleBlockerBody = /** @type {any} */ (null);
  let rightSideHoleBlockerBody = /** @type {any} */ (null);

  /** @type {ActiveMedal[]} */
  const activeMedals = [];
  let sharedMedalGeo = /** @type {any} */ (null);
  let sharedMedalMatGold = /** @type {any} */ (null);
  let sharedMedalMatPastel = /** @type {any} */ (null);
  let sharedMedalMats5 = /** @type {any[] | null} */ (null);
  let sharedMedalMats50 = /** @type {any[] | null} */ (null);
  let jpPartyLight = /** @type {any} */ (null);

  let ballBody = /** @type {any} */ (null);
  let ballRig = /** @type {ReturnType<typeof BallFaceMod.createBallRig> | null} */ (null);
  let ballActiveOnField = false;
  let ballNearEdgeAnnounced = false;
  let ballStallTimerSec = 0;

  // 高解像度3D背面モニター (1024 x 640 CanvasTexture)
  let backMonitorMesh = /** @type {any} */ (null);
  let backMonitorCanvas = /** @type {HTMLCanvasElement | null} */ (null);
  let backMonitorCtx = /** @type {CanvasRenderingContext2D | null} */ (null);
  let backMonitorTex = /** @type {any} */ (null);
  let backMonitorDirty = true;

  // 左右サイドレール天面パネル（左：ODDS / 右：STOCK）
  let leftOddsCanvas = /** @type {HTMLCanvasElement | null} */ (null);
  let leftOddsCtx = /** @type {CanvasRenderingContext2D | null} */ (null);
  let leftOddsTex = /** @type {any} */ (null);
  let rightStockCanvas = /** @type {HTMLCanvasElement | null} */ (null);
  let rightStockCtx = /** @type {CanvasRenderingContext2D | null} */ (null);
  let rightStockTex = /** @type {any} */ (null);
  /** @type {Record<string, HTMLImageElement>} */
  const monitorFaceImgCache = {};

  /** @type {MonitorReelViewState & { dramaTone: string, dramaBanner: string }} */
  const monitorReelState = {
    symbols: [3, 4, 1],
    scrollOffsets: [3, 4, 1],
    spinning: [false, false, false],
    reachActive: false,
    dramaTone: 'none',
    dramaBanner: ''
  };

  let slotBannerText = '';
  let slotBannerTone = 'normal';
  let slotBannerTimerSec = 0;

  let displayWinCount = 0;

  /** @type {Array<1 | 5 | 50>} */
  const payoutMedalQueue = [];
  let payoutDisplayCapped = false;
  let payoutSpawnCooldownSec = 0;
  let payoutLaunchSide = -1;

  // JP盤上払い出し演出状態（'grow' | 'rainbow' | null）
  let activeJpPayoutKind = /** @type {'grow' | 'rainbow' | null} */ (null);
  let jpPayoutTotalWin = 0;
  let jpPayoutRemainingWin = 0;
  let jpPayoutCompleteHoldSec = 0;
  let jpPayoutAnimSec = 0;
  let jpOverlayEl = /** @type {HTMLElement | null} */ (null);
  let jpTitleEl = /** @type {HTMLElement | null} */ (null);
  let jpSubEl = /** @type {HTMLElement | null} */ (null);
  let manualInsertCooldownSec = 0;
  let pointerIsDown = false;
  let lastPointerClientX = 0;
  let lastPointerClientY = 0;
  let dragRepeatTimerSec = 0;
  /** @type {'standard'|'overhead'} */
  let currentCameraPreset = 'standard';

  /** @type {{
   *   onMedalFrontWin?: (count: number) => void,
   *   onMedalSideLoss?: () => void,
   *   onChuckerPass?: () => void,
   *   onBallFellToKruun?: () => void,
   *   onDebugTargetClick?: (targetId: string) => void,
   *   onMonitorAction?: (actionId: string) => void,
   *   onMedalInserted?: (bonusWin: number) => void
   * }} */
  let callbacks = {};

  // 盤面ジオメトリ定数（スリム縦長下段・背後隙間ゼロ・背面壁めり込みゼロ設計）
  const FIELD = Object.freeze({
    lowerWidth: 9.4,
    lowerDepth: 16.1,
    lowerCenterZ: 2.55,
    lowerThickness: 2.0,
    lowerTopY: 0.0,
    frontDropZ: 10.6,
    upperWidth: 9.3,
    upperDepth: 7.8,
    upperHeight: 0.84,
    pusherCenterY: 0.46,
    backWallZ: -4.35,
    sideWallEndZ: 1.85,
    insertBaseZ: -3.35
  });

  // 3D背面モニター寸法・レイアウト定数 (Canvas 1024 x 640)
  // モニター下端が物理背面壁(Z = -4.35)より奥に収まるよう配置し、メダルめり込みを完全防止
  const MONITOR = Object.freeze({
    canvasW: 1024,
    canvasH: 640,
    planeW: 9.4,
    planeH: 5.9,
    centerY: 4.58,
    posZ: -4.82,
    tiltX: -0.08,
    frameDepth: 0.46
  });

  /**
   * 3Dシーン・物理ワールド・盤面・背面モニター・イベントを初期化する
   * @param {HTMLElement} mountContainer
   * @param {typeof callbacks} eventCallbacks
   */
  function init(mountContainer, eventCallbacks) {
    containerEl = mountContainer;
    callbacks = eventCallbacks || {};
    jpOverlayEl = document.getElementById('jp-payout-overlay');
    jpTitleEl = document.getElementById('jp-payout-title');
    jpSubEl = document.getElementById('jp-payout-sub');

    initThreeScene();
    initPhysics();
    buildCabinetAndPlayfield();
    applyPhysicsParameters();
    build3DBackMonitor();
    buildSideRailDisplays();
    buildChuckerGate();
    updateFrontSlopesAndChacker();
    bindCanvasPointerEvents();

    populateInitialFieldMedals();
    spawnOrResetFieldBall(false);
    applyCameraPreset(StateMod.getData().settings.cameraPreset);
    markBackMonitorDirty();
    renderBackMonitorCanvas();
  }

  /**
   * Three.js シーン・ライティング・カメラ・レンダラーを構築する
   */
  function initThreeScene() {
    const THREE = global.THREE;
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#fff6fb');
    scene.fog = new THREE.Fog('#fff6fb', 34, 64);

    const width = containerEl ? containerEl.clientWidth || 800 : 800;
    const height = containerEl ? containerEl.clientHeight || 600 : 600;

    camera = new THREE.PerspectiveCamera(45, width / Math.max(1, height), 0.1, 120);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    if (containerEl) {
      containerEl.innerHTML = '';
      containerEl.appendChild(renderer.domElement);
    }

    const hemiLight = new THREE.HemisphereLight('#ffffff', '#f7d6e8', 0.62);
    hemiLight.position.set(0, 22, 0);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight('#fffbf0', 0.56);
    dirLight.position.set(6, 18, 12);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 48;
    dirLight.shadow.camera.left = -12;
    dirLight.shadow.camera.right = 12;
    dirLight.shadow.camera.top = 13;
    dirLight.shadow.camera.bottom = -13;
    scene.add(dirLight);

    const fillLight = new THREE.PointLight('#c9efff', 0.34, 30);
    fillLight.position.set(-7, 9, 6);
    scene.add(fillLight);

    // JP払い出し専用スポット演出ライト（通常時は消灯）
    jpPartyLight = new THREE.PointLight('#ffffff', 0, 38);
    jpPartyLight.position.set(0, 10.5, 4.5);
    scene.add(jpPartyLight);

    global.addEventListener('resize', handleResize);
  }

  /**
   * カメラアングルプリセットを適用する
   * @param {'standard'|'overhead'} preset
   */
  function applyCameraPreset(preset) {
    if (!camera) {
      return;
    }
    currentCameraPreset = preset === 'overhead' ? 'overhead' : 'standard';
    const aspect = camera.aspect || 1.33;
    // PC(aspect>=0.88)は1.0のまま維持し、スマホ縦画面(aspect<0.88)は左右レールが画面ぎりぎりに収まる距離へ寄せる
    const narrowScale = aspect < 0.88
      ? Math.max(1.0, Math.min(1.6, 0.348 + 0.496 / Math.max(0.42, aspect)))
      : 1.0;

    if (currentCameraPreset === 'overhead') {
      camera.position.set(0, 23.2 * narrowScale, 19.2 * narrowScale);
      camera.lookAt(0, 1.15, 2.45);
    } else {
      camera.position.set(0, 16.0 * narrowScale, 25.0 * narrowScale);
      camera.lookAt(0, 1.95, 2.35);
    }
  }

  /**
   * Cannon.js 物理ワールドと ContactMaterial（coin-stage / coin-coin / coin-pusher）を初期化する
   */
  function initPhysics() {
    const CANNON = global.CANNON;
    const pCfg = ConfigMod.CONFIG.physics;

    world = new CANNON.World();
    world.gravity.set(0, pCfg.gravityY, 0);
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.solver.iterations = 15;
    world.allowSleep = false;

    if (world.defaultContactMaterial) {
      world.defaultContactMaterial.contactEquationStiffness = 1e7;
      world.defaultContactMaterial.contactEquationRelaxation = 3;
    }

    stagePhysMat = new CANNON.Material('stage');
    coinPhysMat = new CANNON.Material('coin');
    pusherPhysMat = new CANNON.Material('pusher');
    ballPhysMat = new CANNON.Material('ball');
    wirePhysMat = new CANNON.Material('wire');

    // coin-stage
    contactCoinStage = new CANNON.ContactMaterial(coinPhysMat, stagePhysMat, {
      friction: pCfg.stageFriction,
      restitution: pCfg.stageRestitution,
      contactEquationStiffness: 1e7,
      contactEquationRelaxation: 3
    });
    world.addContactMaterial(contactCoinStage);

    // coin-coin
    contactCoinCoin = new CANNON.ContactMaterial(coinPhysMat, coinPhysMat, {
      friction: pCfg.coinFriction,
      restitution: pCfg.coinRestitution,
      contactEquationStiffness: 1e7,
      contactEquationRelaxation: 3
    });
    world.addContactMaterial(contactCoinCoin);

    // coin-pusher
    contactCoinPusher = new CANNON.ContactMaterial(coinPhysMat, pusherPhysMat, {
      friction: pCfg.pusherFriction,
      restitution: pCfg.pusherRestitution,
      contactEquationStiffness: 1e7,
      contactEquationRelaxation: 3
    });
    world.addContactMaterial(contactCoinPusher);

    // ball との接触（転がり回転を活かす適度な摩擦）
    world.addContactMaterial(
      new CANNON.ContactMaterial(stagePhysMat, ballPhysMat, {
        friction: pCfg.ballFriction,
        restitution: pCfg.ballRestitution
      })
    );
    world.addContactMaterial(
      new CANNON.ContactMaterial(pusherPhysMat, ballPhysMat, {
        friction: pCfg.ballFriction,
        restitution: pCfg.ballRestitution
      })
    );
    world.addContactMaterial(
      new CANNON.ContactMaterial(coinPhysMat, ballPhysMat, {
        friction: 0.16,
        restitution: 0.15
      })
    );
    world.addContactMaterial(
      new CANNON.ContactMaterial(wirePhysMat, ballPhysMat, {
        friction: 0.04,
        restitution: 0.18
      })
    );
  }

  /**
   * 現在の CONFIG.physics を pusherMesh.rotation.x / pusherBody.quaternion および
   * world.contactmaterials へ即時反映する（デバッグスライダー変更時にも使用）
   */
  function applyPhysicsParameters() {
    const CANNON = global.CANNON;
    const pCfg = ConfigMod.CONFIG.physics;
    const tiltRad = (pCfg.pusherTiltDegrees * Math.PI) / 180;

    if (pusherMesh) {
      pusherMesh.rotation.x = tiltRad;
    }
    if (pusherBody && CANNON) {
      pusherBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), tiltRad);
    }

    if (contactCoinStage) {
      contactCoinStage.friction = pCfg.stageFriction;
      contactCoinStage.restitution = pCfg.stageRestitution;
    }
    if (contactCoinCoin) {
      contactCoinCoin.friction = pCfg.coinFriction;
      contactCoinCoin.restitution = pCfg.coinRestitution;
    }
    if (contactCoinPusher) {
      contactCoinPusher.friction = pCfg.pusherFriction;
      contactCoinPusher.restitution = pCfg.pusherRestitution;
    }

    // world.contactmaterials 配列内の該当エントリも確実に即時同期する
    if (world && Array.isArray(world.contactmaterials)) {
      world.contactmaterials.forEach(function syncContactMat(cm) {
        if (!cm || !Array.isArray(cm.materials) || cm.materials.length < 2) {
          return;
        }
        const n0 = cm.materials[0] && cm.materials[0].name;
        const n1 = cm.materials[1] && cm.materials[1].name;
        const isPair = function checkPair(a, b) {
          return (n0 === a && n1 === b) || (n0 === b && n1 === a);
        };
        if (isPair('coin', 'stage')) {
          cm.friction = pCfg.stageFriction;
          cm.restitution = pCfg.stageRestitution;
        } else if (isPair('coin', 'coin')) {
          cm.friction = pCfg.coinFriction;
          cm.restitution = pCfg.coinRestitution;
        } else if (isPair('coin', 'pusher')) {
          cm.friction = pCfg.pusherFriction;
          cm.restitution = pCfg.pusherRestitution;
        } else if (isPair('ball', 'stage') || isPair('ball', 'pusher')) {
          cm.friction = pCfg.ballFriction;
          cm.restitution = pCfg.ballRestitution;
        }
      });
    }

    if (ballBody) {
      ballBody.mass = pCfg.ballMass;
      ballBody.linearDamping = 0.28;
      ballBody.angularDamping = 0.22;
      if (typeof ballBody.updateMassProperties === 'function') {
        ballBody.updateMassProperties();
      }
    }

    updateFrontSlopesAndChacker();
    updateSideHoles();
  }

  /**
   * sideHoleSizePercent (0〜100%) と sideHoleHeight (0〜1.0) に応じて左右の横穴スリットを即時更新する
   */
  function updateSideHoles() {
    if (
      !leftLowerWallMesh || !rightLowerWallMesh || !leftLowerWallBody || !rightLowerWallBody ||
      !leftSideHoleBlockerMesh || !rightSideHoleBlockerMesh || !leftSideHoleBlockerBody || !rightSideHoleBlockerBody
    ) {
      return;
    }
    const CANNON = global.CANNON;
    const pCfg = ConfigMod.CONFIG.physics;
    const rawPct = Number(pCfg.sideHoleSizePercent);
    const holePct = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, rawPct)) : 100;
    const rawH = Number(pCfg.sideHoleHeight);
    const holeH = Number.isFinite(rawH) ? Math.max(0, Math.min(1.0, rawH)) : 0.34;

    const lowerWallEndZ = FIELD.frontDropZ + 0.35;
    const lowerWallLen = lowerWallEndZ - FIELD.sideWallEndZ;
    const lowerWallCenterZ = (lowerWallEndZ + FIELD.sideWallEndZ) * 0.5;
    const skirtTopY = 2.34;
    const wallW = 0.7;

    // 1. 下段サイドウォール上部（底面 Y = holeH、上面 Y = 2.34 固定でレール天面パネルと常に一致）
    const upperWallH = Math.max(0.2, skirtTopY - holeH);
    const upperWallCenterY = holeH + upperWallH * 0.5;

    const applyBox = function applyWallBox(mesh, body, cx, cy, cz, w, h, d, visible) {
      mesh.visible = visible;
      if (!visible) {
        body.position.set(cx, -50, cz);
        if (typeof body.updateBoundingRadius === 'function') {
          body.updateBoundingRadius();
        }
        return;
      }
      mesh.position.set(cx, cy, cz);
      mesh.scale.set(w, h, d);

      if (Array.isArray(body.shapes)) body.shapes.length = 0;
      if (Array.isArray(body.shapeOffsets)) body.shapeOffsets.length = 0;
      if (Array.isArray(body.shapeOrientations)) body.shapeOrientations.length = 0;
      body.addShape(new CANNON.Box(new CANNON.Vec3(w * 0.5, h * 0.5, d * 0.5)));
      body.position.set(cx, cy, cz);
      body.quaternion.set(0, 0, 0, 1);
      if (typeof body.updateBoundingRadius === 'function') {
        body.updateBoundingRadius();
      }
      if (typeof body.updateMassProperties === 'function') {
        body.updateMassProperties();
      }
    };

    const wallXAbs = FIELD.lowerWidth * 0.5 + 0.35;
    applyBox(leftLowerWallMesh, leftLowerWallBody, -wallXAbs, upperWallCenterY, lowerWallCenterZ, wallW, upperWallH, lowerWallLen, true);
    applyBox(rightLowerWallMesh, rightLowerWallBody, wallXAbs, upperWallCenterY, lowerWallCenterZ, wallW, upperWallH, lowerWallLen, true);

    // 2. 横穴長さブロッカー（奥側から blockedLen 分だけ床 Y=0 〜 holeH を塞ぎ、手前側に openLen の横穴を残す）
    const openLen = lowerWallLen * (holePct / 100);
    const blockedLen = Math.max(0, lowerWallLen - openLen);
    const blockerVisible = holeH > 0.005 && blockedLen > 0.02;
    const blockerH = Math.max(0.05, holeH + 0.04);
    const blockerCenterY = blockerH * 0.5 - 0.02;
    const blockerCenterZ = FIELD.sideWallEndZ + blockedLen * 0.5;

    applyBox(leftSideHoleBlockerMesh, leftSideHoleBlockerBody, -wallXAbs, blockerCenterY, blockerCenterZ, wallW, blockerH, blockedLen, blockerVisible);
    applyBox(rightSideHoleBlockerMesh, rightSideHoleBlockerBody, wallXAbs, blockerCenterY, blockerCenterZ, wallW, blockerH, blockedLen, blockerVisible);

    if (world && world.broadphase) {
      world.broadphase.dirty = true;
    }
  }

  /**
   * 手前左右のフロントスロープ（返し）を構築する
   */
  function buildFrontSlopes() {
    const THREE = global.THREE;
    const CANNON = global.CANNON;

    const slopeMat = new THREE.MeshStandardMaterial({
      color: '#a3dec7',
      emissive: '#3e8a70',
      emissiveIntensity: 0.08,
      roughness: 0.35,
      metalness: 0.14
    });

    const unitGeo = new THREE.BoxGeometry(1, 1, 1);
    leftSlopeMesh = new THREE.Mesh(unitGeo, slopeMat);
    leftSlopeMesh.receiveShadow = true;
    leftSlopeMesh.castShadow = true;
    scene.add(leftSlopeMesh);

    rightSlopeMesh = new THREE.Mesh(unitGeo, slopeMat);
    rightSlopeMesh.receiveShadow = true;
    rightSlopeMesh.castShadow = true;
    scene.add(rightSlopeMesh);

    leftSlopeBody = new CANNON.Body({ mass: 0, material: stagePhysMat });
    world.addBody(leftSlopeBody);

    rightSlopeBody = new CANNON.Body({ mass: 0, material: stagePhysMat });
    world.addBody(rightSlopeBody);

    updateFrontSlopesAndChacker();
    updateSideHoles();
  }

  /**
   * sideHoleSizePercent (0〜100%) と sideHoleHeight (0〜1.0) に応じて左右の横穴スリットを即時更新する
   */
  function updateSideHoles() {
    if (
      !leftLowerWallMesh || !rightLowerWallMesh || !leftLowerWallBody || !rightLowerWallBody ||
      !leftSideHoleBlockerMesh || !rightSideHoleBlockerMesh || !leftSideHoleBlockerBody || !rightSideHoleBlockerBody
    ) {
      return;
    }
    const CANNON = global.CANNON;
    const pCfg = ConfigMod.CONFIG.physics;
    const rawPct = Number(pCfg.sideHoleSizePercent);
    const holePct = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, rawPct)) : 100;
    const rawH = Number(pCfg.sideHoleHeight);
    const holeH = Number.isFinite(rawH) ? Math.max(0, Math.min(1.0, rawH)) : 0.34;

    const lowerWallEndZ = FIELD.frontDropZ + 0.35;
    const lowerWallLen = lowerWallEndZ - FIELD.sideWallEndZ;
    const lowerWallCenterZ = (lowerWallEndZ + FIELD.sideWallEndZ) * 0.5;
    const skirtTopY = 2.34;
    const wallW = 0.7;

    // 1. 下段サイドウォール上部（底面 Y = holeH、上面 Y = 2.34 固定でレール天面パネルと常に一致）
    const upperWallH = Math.max(0.2, skirtTopY - holeH);
    const upperWallCenterY = holeH + upperWallH * 0.5;

    const applyBox = function applyWallBox(mesh, body, cx, cy, cz, w, h, d, visible) {
      mesh.visible = visible;
      if (!visible) {
        body.position.set(cx, -50, cz);
        if (typeof body.updateBoundingRadius === 'function') {
          body.updateBoundingRadius();
        }
        return;
      }
      mesh.position.set(cx, cy, cz);
      mesh.scale.set(w, h, d);

      if (Array.isArray(body.shapes)) body.shapes.length = 0;
      if (Array.isArray(body.shapeOffsets)) body.shapeOffsets.length = 0;
      if (Array.isArray(body.shapeOrientations)) body.shapeOrientations.length = 0;
      body.addShape(new CANNON.Box(new CANNON.Vec3(w * 0.5, h * 0.5, d * 0.5)));
      body.position.set(cx, cy, cz);
      body.quaternion.set(0, 0, 0, 1);
      if (typeof body.updateBoundingRadius === 'function') {
        body.updateBoundingRadius();
      }
      if (typeof body.updateMassProperties === 'function') {
        body.updateMassProperties();
      }
    };

    const wallXAbs = FIELD.lowerWidth * 0.5 + 0.35;
    applyBox(leftLowerWallMesh, leftLowerWallBody, -wallXAbs, upperWallCenterY, lowerWallCenterZ, wallW, upperWallH, lowerWallLen, true);
    applyBox(rightLowerWallMesh, rightLowerWallBody, wallXAbs, upperWallCenterY, lowerWallCenterZ, wallW, upperWallH, lowerWallLen, true);

    // 2. 横穴長さブロッカー（奥側から blockedLen 分だけ床 Y=0 〜 holeH を塞ぎ、手前側に openLen の横穴を残す）
    const openLen = lowerWallLen * (holePct / 100);
    const blockedLen = Math.max(0, lowerWallLen - openLen);
    const blockerVisible = holeH > 0.005 && blockedLen > 0.02;
    const blockerH = Math.max(0.05, holeH + 0.04);
    const blockerCenterY = blockerH * 0.5 - 0.02;
    const blockerCenterZ = FIELD.sideWallEndZ + blockedLen * 0.5;

    applyBox(leftSideHoleBlockerMesh, leftSideHoleBlockerBody, -wallXAbs, blockerCenterY, blockerCenterZ, wallW, blockerH, blockedLen, blockerVisible);
    applyBox(rightSideHoleBlockerMesh, rightSideHoleBlockerBody, wallXAbs, blockerCenterY, blockerCenterZ, wallW, blockerH, blockedLen, blockerVisible);

    if (world && world.broadphase) {
      world.broadphase.dirty = true;
    }
  }

  /**
   * frontSlopeHeight と chackerSizePercent に応じて左右フロントスロープと中央チェッカーゲート幅を即時更新する
   */
  function updateFrontSlopesAndChacker() {
    if (!leftSlopeMesh || !rightSlopeMesh || !leftSlopeBody || !rightSlopeBody) {
      return;
    }
    const CANNON = global.CANNON;
    const pCfg = ConfigMod.CONFIG.physics;

    const h = Math.max(0, Number(pCfg.frontSlopeHeight) || 0);
    const chackerPct = Math.max(40, Math.min(140, Number(pCfg.chackerSizePercent) || 80));
    const chackerScale = chackerPct / 100;
    // デフォルト(80%)時に中央の平たい開口幅が「ボール直径(2 * ballRadius) × 1.1」になるよう設定
    const chackerHalfOuter = pCfg.ballRadius * 1.1 * (chackerPct / 80);

    const zEnd = FIELD.frontDropZ;
    const L = Math.max(0.4, pCfg.medalRadius * 2);
    const halfBoard = FIELD.lowerWidth * 0.5;
    const slopeW = Math.max(0.2, halfBoard - chackerHalfOuter);
    const slopeThick = 0.14;

    const rampAngle = Math.atan2(h, L);
    const slopeLen = Math.hypot(L, h);
    const centerZ = zEnd - L * 0.5;
    const centerY = h * 0.5 - slopeThick * 0.5 * Math.cos(rampAngle);

    const leftX = -(chackerHalfOuter + slopeW * 0.5);
    const rightX = chackerHalfOuter + slopeW * 0.5;

    const applySide = function applyOneSlope(mesh, body, cx) {
      mesh.position.set(cx, centerY, centerZ);
      mesh.rotation.x = -rampAngle;
      mesh.scale.set(slopeW, slopeThick, slopeLen);

      if (Array.isArray(body.shapes)) {
        body.shapes.length = 0;
      }
      if (Array.isArray(body.shapeOffsets)) {
        body.shapeOffsets.length = 0;
      }
      if (Array.isArray(body.shapeOrientations)) {
        body.shapeOrientations.length = 0;
      }
      body.addShape(new CANNON.Box(new CANNON.Vec3(slopeW * 0.5, slopeThick * 0.5, slopeLen * 0.5)));
      body.position.set(cx, centerY, centerZ);
      body.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -rampAngle);
      if (typeof body.updateBoundingRadius === 'function') {
        body.updateBoundingRadius();
      }
      if (typeof body.updateMassProperties === 'function') {
        body.updateMassProperties();
      }
    };

    applySide(leftSlopeMesh, leftSlopeBody, leftX);
    applySide(rightSlopeMesh, rightSlopeBody, rightX);

    if (chuckerGroup && chuckerGroup.scale) {
      chuckerGroup.scale.set(chackerScale, 1, 1);
    }

    if (world && world.broadphase) {
      world.broadphase.dirty = true;
    }
  }

  /**
   * 2段プッシャー筐体・奥スクレーパー壁・背面カバー・横穴・ボール補助ワイヤーを構築する
   */
  function buildCabinetAndPlayfield() {
    const THREE = global.THREE;
    const CANNON = global.CANNON;
    const pCfg = ConfigMod.CONFIG.physics;
    const tiltRad = (pCfg.pusherTiltDegrees * Math.PI) / 180;

    sharedMedalGeo = new THREE.CylinderGeometry(
      pCfg.medalRadius,
      pCfg.medalRadius,
      pCfg.medalThickness,
      20
    );
    sharedMedalMatGold = new THREE.MeshStandardMaterial({
      color: '#e8b93a',
      emissive: '#4d3500',
      emissiveIntensity: 0.1,
      metalness: 0.42,
      roughness: 0.34
    });
    sharedMedalMatPastel = new THREE.MeshStandardMaterial({
      color: '#f2ca52',
      emissive: '#593d00',
      emissiveIntensity: 0.08,
      metalness: 0.42,
      roughness: 0.34
    });
    sharedMedalMats5 = createSpecialMedalMaterials(5);
    sharedMedalMats50 = createSpecialMedalMaterials(50);

    // 1. 下段固定ステージ床 (厚さ2.0の厚板でメダル透過・すり抜けを完全防止、上面は Y = 0.0)
    const lowerGeo = new THREE.BoxGeometry(FIELD.lowerWidth, FIELD.lowerThickness, FIELD.lowerDepth);
    const lowerMat = new THREE.MeshStandardMaterial({
      color: '#bcebd9',
      roughness: 0.42,
      metalness: 0.05
    });
    const lowerMesh = new THREE.Mesh(lowerGeo, lowerMat);
    lowerMesh.position.set(0, -FIELD.lowerThickness * 0.5, FIELD.lowerCenterZ);
    lowerMesh.receiveShadow = true;
    scene.add(lowerMesh);

    const laneDecorGeo = new THREE.PlaneGeometry(3.9, FIELD.lowerDepth - 2.0);
    const laneDecorMat = new THREE.MeshBasicMaterial({
      color: '#fff4cf',
      transparent: true,
      opacity: 0.58
    });
    const laneDecor = new THREE.Mesh(laneDecorGeo, laneDecorMat);
    laneDecor.rotation.x = -Math.PI / 2;
    laneDecor.position.set(0, 0.008, FIELD.lowerCenterZ + 0.6);
    scene.add(laneDecor);

    const lowerBody = new CANNON.Body({ mass: 0, material: stagePhysMat });
    lowerBody.addShape(
      new CANNON.Box(
        new CANNON.Vec3(FIELD.lowerWidth * 0.5, FIELD.lowerThickness * 0.5, FIELD.lowerDepth * 0.5)
      )
    );
    lowerBody.position.set(0, -FIELD.lowerThickness * 0.5, FIELD.lowerCenterZ);
    world.addBody(lowerBody);

    // 2. 上段可動プッシャー（pusherPhysMat + tiltRad 反映、最前進でも後端-4.9が奥壁-4.6より奥に重なり隙間ゼロ）
    const pusherGeo = new THREE.BoxGeometry(FIELD.upperWidth, FIELD.upperHeight, FIELD.upperDepth);
    const pusherMat = new THREE.MeshStandardMaterial({
      color: '#f5a9c5',
      roughness: 0.38,
      metalness: 0.06
    });
    pusherMesh = new THREE.Mesh(pusherGeo, pusherMat);
    pusherMesh.castShadow = true;
    pusherMesh.receiveShadow = true;
    pusherMesh.position.set(0, FIELD.pusherCenterY, pCfg.pusherBaseZ);
    pusherMesh.rotation.x = tiltRad;
    scene.add(pusherMesh);

    const lipGeo = new THREE.BoxGeometry(FIELD.upperWidth - 0.1, 0.12, 0.24);
    const lipMat = new THREE.MeshStandardMaterial({ color: '#fff8fb', roughness: 0.28 });
    const lipMesh = new THREE.Mesh(lipGeo, lipMat);
    lipMesh.position.set(0, FIELD.upperHeight * 0.5 + 0.01, FIELD.upperDepth * 0.5 - 0.13);
    pusherMesh.add(lipMesh);

    pusherBody = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: pusherPhysMat
    });
    pusherBody.addShape(
      new CANNON.Box(new CANNON.Vec3(FIELD.upperWidth * 0.5, FIELD.upperHeight * 0.5, FIELD.upperDepth * 0.5))
    );
    pusherBody.position.set(0, FIELD.pusherCenterY, pCfg.pusherBaseZ);
    pusherBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), tiltRad);
    world.addBody(pusherBody);

    // 3. 固定スクレーパー壁：物理コライダー前面を Z = FIELD.backWallZ (-4.35) に揃え、
    //    底面 Y=0.35〜上面 Y=5.8 まで隙間なく塞いでメダルが奥壁や3Dモニターへめり込むのを完全防止
    const wallDepth = 1.4;
    const colliderHeight = 5.45;
    const colliderBottomY = 0.35;
    const backWallBody = new CANNON.Body({ mass: 0, material: stagePhysMat });
    backWallBody.addShape(
      new CANNON.Box(new CANNON.Vec3((FIELD.lowerWidth + 1.2) * 0.5, colliderHeight * 0.5, wallDepth * 0.5))
    );
    backWallBody.position.set(0, colliderBottomY + colliderHeight * 0.5, FIELD.backWallZ - wallDepth * 0.5);
    world.addBody(backWallBody);

    // 見た目用の下段スクレーパーベゼル（モニター下端 Y=1.63 まで隙間なく繋ぎ、メダルが説明文を隠しにくくする）
    const bezelMesh = new THREE.Mesh(
      new THREE.BoxGeometry(FIELD.lowerWidth + 0.9, 1.32, wallDepth),
      new THREE.MeshStandardMaterial({ color: '#f4c2dc', roughness: 0.38, metalness: 0.06 })
    );
    bezelMesh.position.set(0, 1.00, FIELD.backWallZ - wallDepth * 0.5);
    bezelMesh.castShadow = true;
    bezelMesh.receiveShadow = true;
    scene.add(bezelMesh);

    // 奥へはみ出す上段プッシャー後部を自然に隠す筐体背面カバー
    const backCoverMesh = new THREE.Mesh(
      new THREE.BoxGeometry(FIELD.lowerWidth + 1.4, 2.4, 5.8),
      new THREE.MeshStandardMaterial({ color: '#e6d6f5', roughness: 0.55 })
    );
    backCoverMesh.position.set(0, 0.85, FIELD.backWallZ - 3.6);
    scene.add(backCoverMesh);

    // 4. 左右サイドウォール：
    //    上段〜中段(Z = -5.75 〜 +1.85)は床まで塞ぐ通常壁、
    //    下段(Z = +1.85 〜 frontDropZ+0.35)は底面 Y=0.34 に横穴スリットを残した筐体サイド壁＋外側カバーで
    //    横に流れるメダルを外から目立たなくする
    const upperWallStartZ = FIELD.backWallZ - wallDepth;
    const upperWallLen = FIELD.sideWallEndZ - upperWallStartZ;
    const upperWallCenterZ = (FIELD.sideWallEndZ + upperWallStartZ) * 0.5;
    addStaticBox(-FIELD.lowerWidth * 0.5 - 0.35, 1.5, upperWallCenterZ, 0.7, 3.8, upperWallLen, '#cddfff', stagePhysMat);
    addStaticBox(FIELD.lowerWidth * 0.5 + 0.35, 1.5, upperWallCenterZ, 0.7, 3.8, upperWallLen, '#cddfff', stagePhysMat);

    const lowerWallEndZ = FIELD.frontDropZ + 0.35;
    const lowerWallLen = lowerWallEndZ - FIELD.sideWallEndZ;
    const lowerWallCenterZ = (lowerWallEndZ + FIELD.sideWallEndZ) * 0.5;
    const lowerWallMat = new THREE.MeshStandardMaterial({ color: '#cddfff', roughness: 0.38, metalness: 0.06 });
    const blockerMat = new THREE.MeshStandardMaterial({ color: '#b4cefa', roughness: 0.4, metalness: 0.08 });
    const outerCoverMat = new THREE.MeshStandardMaterial({ color: '#dce8ff', roughness: 0.48, metalness: 0.04 });
    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

    [-1, 1].forEach(function buildLowerSideWall(dir) {
      const wallMesh = new THREE.Mesh(unitBoxGeo, lowerWallMat);
      wallMesh.castShadow = true;
      wallMesh.receiveShadow = true;
      scene.add(wallMesh);
      const wallBody = new CANNON.Body({ mass: 0, material: stagePhysMat });
      world.addBody(wallBody);

      const blockerMesh = new THREE.Mesh(unitBoxGeo, blockerMat);
      blockerMesh.castShadow = true;
      blockerMesh.receiveShadow = true;
      scene.add(blockerMesh);
      const blockerBody = new CANNON.Body({ mass: 0, material: stagePhysMat });
      world.addBody(blockerBody);

      if (dir < 0) {
        leftLowerWallMesh = wallMesh;
        leftLowerWallBody = wallBody;
        leftSideHoleBlockerMesh = blockerMesh;
        leftSideHoleBlockerBody = blockerBody;
      } else {
        rightLowerWallMesh = wallMesh;
        rightLowerWallBody = wallBody;
        rightSideHoleBlockerMesh = blockerMesh;
        rightSideHoleBlockerBody = blockerBody;
      }

      const outerCover = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 3.8, lowerWallLen + 0.2),
        outerCoverMat
      );
      outerCover.position.set(dir * (FIELD.lowerWidth * 0.5 + 0.92), 0.45, lowerWallCenterZ);
      outerCover.receiveShadow = true;
      scene.add(outerCover);

      const topTrim = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.18, lowerWallLen),
        lowerWallMat
      );
      topTrim.position.set(dir * (FIELD.lowerWidth * 0.5 + 0.58), 2.39, lowerWallCenterZ);
      scene.add(topTrim);
    });

    updateSideHoles();

    buildSideHoleGutters();
    buildFrontSlopes();
    buildBallGuideWires();
    buildBallSpawnerArch();
  }

  /**
   * 静的ボックス（見た目＋物理コライダー）を追加するヘルパー
   */
  function addStaticBox(x, y, z, w, h, d, colorHex, physMaterial) {
    const THREE = global.THREE;
    const CANNON = global.CANNON;

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.38, metalness: 0.06 })
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const body = new CANNON.Body({ mass: 0, material: physMaterial });
    body.addShape(new CANNON.Box(new CANNON.Vec3(w * 0.5, h * 0.5, d * 0.5)));
    body.position.set(x, y, z);
    world.addBody(body);

    return { mesh: mesh, body: body };
  }

  /**
   * 左右の横穴（メダル回収溝）と手前有効落下口フレームの装飾を構築する
   */
  function buildSideHoleGutters() {
    const THREE = global.THREE;
    const frontFrameMat = new THREE.MeshStandardMaterial({
      color: '#ffdf80',
      emissive: '#e09f00',
      emissiveIntensity: 0.14,
      roughness: 0.3
    });
    const frontLip = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 0.32), frontFrameMat);
    frontLip.position.set(0, -0.32, FIELD.frontDropZ + 0.18);
    scene.add(frontLip);
  }

  /**
   * pusher.png の「ボール補助ワイヤー」を構築する（10%小径化ボールに合わせて高さ最適化）
   */
  function buildBallGuideWires() {
    const THREE = global.THREE;
    const CANNON = global.CANNON;

    const startX = FIELD.lowerWidth * 0.5 - 0.05;
    const startZ = FIELD.sideWallEndZ;
    // 中央の平たい開口幅（ボール直径×1.1、半幅約0.95）に合わせて手前側ワイヤーも絞り込む（内幅2.02 > 直径1.72）
    const endX = 1.12;
    const endZ = FIELD.frontDropZ - 0.12;
    const wireLen = Math.hypot(endX - startX, endZ - startZ);

    const wireVisualMat = new THREE.MeshStandardMaterial({
      color: '#f5fbff',
      emissive: '#7bc6e8',
      emissiveIntensity: 0.2,
      metalness: 0.52,
      roughness: 0.22
    });
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#93c5f5',
      metalness: 0.3,
      roughness: 0.3
    });

    [-1, 1].forEach(function buildOneSide(sideSign) {
      const sx = sideSign * startX;
      const ex = sideSign * endX;
      const midX = (sx + ex) * 0.5;
      const midZ = (startZ + endZ) * 0.5;
      const yaw = Math.atan2(ex - sx, endZ - startZ);

      [1.14, 1.50].forEach(function addWireRod(rodY) {
        const rodGeo = new THREE.CylinderGeometry(0.07, 0.07, wireLen, 12);
        rodGeo.rotateX(Math.PI / 2);
        const rodMesh = new THREE.Mesh(rodGeo, wireVisualMat);
        rodMesh.position.set(midX, rodY, midZ);
        rodMesh.rotation.y = yaw;
        rodMesh.castShadow = true;
        scene.add(rodMesh);
      });

      [
        { px: sx, pz: startZ },
        { px: ex, pz: endZ }
      ].forEach(function addPost(pt) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1.66, 10), pillarMat);
        post.position.set(pt.px, 0.83, pt.pz);
        scene.add(post);
      });

      // 底面 Y = 0.98 / 上面 Y = 1.94（メダル厚さ0.20が4〜5枚重なっても詰まりにくく、ボール半径0.86・上面1.72を確実にガイド）
      const wireBody = new CANNON.Body({ mass: 0, material: wirePhysMat });
      wireBody.addShape(new CANNON.Box(new CANNON.Vec3(0.11, 0.48, wireLen * 0.5)));
      wireBody.position.set(midX, 1.46, midZ);
      wireBody.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw);
      world.addBody(wireBody);
    });
  }

  /**
   * 盤面中央の球投入シューター装飾（pusher.png「球投入」）
   */
  function buildBallSpawnerArch() {
    const THREE = global.THREE;
    const ringGeo = new THREE.TorusGeometry(1.02, 0.085, 12, 28);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#b0d8fc',
      emissive: '#8cc4f5',
      emissiveIntensity: 0.2,
      transparent: true,
      opacity: 0.68
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.set(0, 1.95, 2.35);
    scene.add(ringMesh);
  }

  /**
   * 高解像度3D背面モニター（1024×640 CanvasTexture、pusher.png 準拠3段構成）を構築する
   */
  function build3DBackMonitor() {
    const THREE = global.THREE;
    const boardGroup = new THREE.Group();
    boardGroup.position.set(0, MONITOR.centerY, MONITOR.posZ);
    boardGroup.rotation.x = MONITOR.tiltX;

    const frameGeo = new THREE.BoxGeometry(MONITOR.planeW + 0.66, MONITOR.planeH + 0.62, MONITOR.frameDepth);
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#d8bce8',
      roughness: 0.36,
      metalness: 0.08
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.set(0, 0, -MONITOR.frameDepth * 0.5);
    boardGroup.add(frameMesh);

    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(MONITOR.planeW + 0.3, 0.22, 0.22),
      new THREE.MeshBasicMaterial({ color: '#ffd6e7' })
    );
    topBar.position.set(0, MONITOR.planeH * 0.5 + 0.26, 0.06);
    boardGroup.add(topBar);

    backMonitorCanvas = document.createElement('canvas');
    backMonitorCanvas.width = MONITOR.canvasW;
    backMonitorCanvas.height = MONITOR.canvasH;
    backMonitorCtx = backMonitorCanvas.getContext('2d');
    backMonitorTex = new THREE.CanvasTexture(backMonitorCanvas);
    if (THREE.LinearFilter) {
      backMonitorTex.minFilter = THREE.LinearFilter;
      backMonitorTex.magFilter = THREE.LinearFilter;
    }

    const screenGeo = new THREE.PlaneGeometry(MONITOR.planeW, MONITOR.planeH);
    const screenMat = new THREE.MeshBasicMaterial({ map: backMonitorTex });
    backMonitorMesh = new THREE.Mesh(screenGeo, screenMat);
    backMonitorMesh.position.set(0, 0, 0.02);
    boardGroup.add(backMonitorMesh);

    scene.add(boardGroup);
  }

  function markBackMonitorDirty() {
    backMonitorDirty = true;
  }

  function fillRoundRect(ctx, x, y, w, h, r, fillStyle, strokeStyle, lineWidth) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (strokeStyle && lineWidth > 0) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
    ctx.restore();
  }

  function getMonitorBallIconImage(rankId) {
    if (monitorFaceImgCache[rankId]) {
      return monitorFaceImgCache[rankId];
    }
    const url = BallFaceMod.renderFacePreviewDataUrl(rankId, 'normal');
    if (!url) {
      return null;
    }
    const img = new Image();
    img.onload = function onFaceIconReady() {
      markBackMonitorDirty();
    };
    img.src = url;
    monitorFaceImgCache[rankId] = img;
    return img;
  }

  function renderBackMonitorCanvas() {
    if (!backMonitorCtx || !backMonitorTex) {
      return;
    }
    const ctx = backMonitorCtx;
    const W = MONITOR.canvasW;
    const H = MONITOR.canvasH;
    const data = StateMod.getData();
    const rankDef = ConfigMod.getRankDef(data.ballRank);
    const passive = rankDef.passive;

    backMonitorDirty = false;

    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#fff7fc');
    bgGrad.addColorStop(0.52, '#f9f2ff');
    bgGrad.addColorStop(1, '#eef8ff');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    drawMonitorTopBar(ctx, data, rankDef);
    drawMonitorReelsArea(ctx, data);
    drawMonitorBottomBar(ctx, data, rankDef, passive);

    ctx.strokeStyle = '#d3a8e8';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, W - 8, H - 8);

    backMonitorTex.needsUpdate = true;

    renderLeftOddsRailCanvas(data, passive);
    renderRightStockRailCanvas(data, passive);
  }

  /**
   * 左右の下段サイドレール天面に ODDS（左） / STOCK（右）表示パネルを構築する
   */
  function buildSideRailDisplays() {
    const THREE = global.THREE;
    const lowerWallEndZ = FIELD.frontDropZ + 0.35;
    const lowerWallCenterZ = (lowerWallEndZ + FIELD.sideWallEndZ) * 0.5;
    const railX = FIELD.lowerWidth * 0.5 + 0.58;
    const railTopY = 2.495;
    const panelW = 1.12;
    const panelLen = Math.max(6.5, lowerWallEndZ - FIELD.sideWallEndZ - 0.4);

    leftOddsCanvas = document.createElement('canvas');
    leftOddsCanvas.width = 256;
    leftOddsCanvas.height = 1024;
    leftOddsCtx = leftOddsCanvas.getContext('2d');
    leftOddsTex = new THREE.CanvasTexture(leftOddsCanvas);
    if (THREE.LinearFilter) {
      leftOddsTex.minFilter = THREE.LinearFilter;
      leftOddsTex.magFilter = THREE.LinearFilter;
    }
    const leftMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(panelW, panelLen),
      new THREE.MeshBasicMaterial({ map: leftOddsTex })
    );
    leftMesh.rotation.x = -Math.PI / 2;
    leftMesh.position.set(-railX, railTopY, lowerWallCenterZ);
    scene.add(leftMesh);

    rightStockCanvas = document.createElement('canvas');
    rightStockCanvas.width = 256;
    rightStockCanvas.height = 1024;
    rightStockCtx = rightStockCanvas.getContext('2d');
    rightStockTex = new THREE.CanvasTexture(rightStockCanvas);
    if (THREE.LinearFilter) {
      rightStockTex.minFilter = THREE.LinearFilter;
      rightStockTex.magFilter = THREE.LinearFilter;
    }
    const rightMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(panelW, panelLen),
      new THREE.MeshBasicMaterial({ map: rightStockTex })
    );
    rightMesh.rotation.x = -Math.PI / 2;
    rightMesh.position.set(railX, railTopY, lowerWallCenterZ);
    scene.add(rightMesh);
  }

  /**
   * 左レール天面の ODDS 表示を描画する
   */
  function renderLeftOddsRailCanvas(data, passive) {
    if (!leftOddsCtx || !leftOddsTex) {
      return;
    }
    const ctx = leftOddsCtx;
    const W = 256;
    const H = 1024;

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#eef6ff');
    bg.addColorStop(1, '#dcebff');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#9ac0ef';
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, W - 12, H - 12);

    ctx.fillStyle = '#335b80';
    ctx.font = '900 58px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ODDS', W * 0.5, 290);

    fillRoundRect(ctx, 20, 355, W - 40, 230, 34, '#ffffff', '#7fb2eb', 8);
    ctx.fillStyle = '#1b4965';
    ctx.font = '900 118px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.fillText(String(data.slotOdds), W * 0.5, 474);

    if (passive.payoutOddsMult > 1) {
      fillRoundRect(ctx, 40, 625, W - 80, 96, 48, '#ffd447', '#d99300', 6);
      ctx.fillStyle = '#5c3c00';
      ctx.font = '900 56px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
      ctx.fillText('×' + passive.payoutOddsMult, W * 0.5, 675);
    }

    const modeLabel =
      data.slotMode === 'neo_kakuhen'
        ? 'NEO'
        : data.slotMode === 'kakuhen'
          ? '確変'
          : '通常';
    const modeBg =
      data.slotMode === 'neo_kakuhen'
        ? '#ff85b3'
        : data.slotMode === 'kakuhen'
          ? '#ffd447'
          : '#e7eef7';
    const modeFg =
      data.slotMode === 'neo_kakuhen'
        ? '#ffffff'
        : data.slotMode === 'kakuhen'
          ? '#5c3c00'
          : '#4e627a';
    fillRoundRect(ctx, 36, 770, W - 72, 86, 43, modeBg, 'rgba(70,90,120,0.28)', 5);
    ctx.fillStyle = modeFg;
    ctx.font = '900 44px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.fillText(modeLabel, W * 0.5, 815);

    leftOddsTex.needsUpdate = true;
  }

  /**
   * 右レール天面の STOCK ランプ（縦8個、9〜16は紫上書き）を描画する
   */
  function renderRightStockRailCanvas(data, passive) {
    if (!rightStockCtx || !rightStockTex) {
      return;
    }
    const ctx = rightStockCtx;
    const W = 256;
    const H = 1024;

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#f5f0ff');
    bg.addColorStop(1, '#e8f3ff');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#b9a8e8';
    ctx.lineWidth = 10;
    ctx.strokeRect(6, 6, W - 12, H - 12);

    ctx.fillStyle = '#4e416e';
    ctx.font = '900 52px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STOCK', W * 0.5, 76);

    const startY = 160;
    const stepY = 92;
    for (let i = 0; i < 8; i += 1) {
      const cy = startY + i * stepY;
      const isPurple = data.slotStock >= i + 9;
      const isYellow = data.slotStock >= i + 1 && !isPurple;

      ctx.save();
      ctx.beginPath();
      ctx.arc(W * 0.5, cy, isPurple ? 36 : 32, 0, Math.PI * 2);
      if (isPurple) {
        ctx.fillStyle = '#b46eff';
        ctx.strokeStyle = '#6f2dbd';
        ctx.shadowColor = '#b46eff';
        ctx.shadowBlur = 18;
      } else if (isYellow) {
        ctx.fillStyle = '#ffe047';
        ctx.strokeStyle = '#d49a00';
        ctx.shadowColor = '#ffd000';
        ctx.shadowBlur = 16;
      } else {
        ctx.fillStyle = '#e5ebf2';
        ctx.strokeStyle = '#b5c3d1';
      }
      ctx.fill();
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.restore();
    }

    fillRoundRect(ctx, 26, 898, W - 52, 86, 43, '#ffffff', '#b9a8e8', 6);
    ctx.fillStyle = data.slotStock >= 9 ? '#6f2dbd' : '#4b5c70';
    ctx.font = '900 46px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.fillText(data.slotStock + '/' + passive.stockCap, W * 0.5, 943);

    rightStockTex.needsUpdate = true;
  }

  function drawMonitorTopBar(ctx, data, rankDef) {
    fillRoundRect(ctx, 24, 20, 250, 84, 20, '#fff5cc', '#f0bf3d', 5);
    ctx.fillStyle = '#8a6400';
    ctx.font = '800 22px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('MEDAL', 44, 45);
    ctx.fillStyle = '#4f3600';
    ctx.font = '900 42px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(data.medals), 254, 70);

    fillRoundRect(ctx, 294, 20, 424, 84, 20, '#ffffff', '#e6c6f2', 4);
    const faceImg = getMonitorBallIconImage(data.ballRank);
    if (faceImg && faceImg.complete) {
      ctx.drawImage(faceImg, 310, 30, 62, 62);
    }

    ctx.fillStyle = '#49385c';
    ctx.font = '900 32px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const shortName = data.ballName.length > 7 ? data.ballName.slice(0, 7) + '…' : data.ballName;
    ctx.fillText(shortName, 382, 54);

    ctx.fillStyle = '#8c78a3';
    ctx.font = '700 16px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.fillText('✎名前変更', 384, 86);

    ctx.font = '34px "Segoe UI Emoji", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🏆', 580, 62);

    let rankFill = rankDef.badgeBg;
    if (data.ballRank === 'rainbow') {
      const rg = ctx.createLinearGradient(604, 34, 702, 90);
      rg.addColorStop(0, '#ffd1dc');
      rg.addColorStop(0.5, '#fff3b0');
      rg.addColorStop(1, '#c4faf8');
      rankFill = rg;
    }
    fillRoundRect(ctx, 606, 34, 96, 56, 28, rankFill, 'rgba(90,75,115,0.28)', 3);
    ctx.fillStyle = rankDef.badgeText;
    ctx.font = '900 24px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(rankDef.label, 654, 63);

    const isRainbow = StateMod.runtime.showingRainbowJpInHud;
    if (isRainbow) {
      const jg = ctx.createLinearGradient(738, 20, 1000, 104);
      jg.addColorStop(0, '#ffe4ef');
      jg.addColorStop(0.5, '#fff6cc');
      jg.addColorStop(1, '#e0f7ff');
      fillRoundRect(ctx, 738, 20, 262, 84, 20, jg, '#cc99ff', 5);
      ctx.fillStyle = '#5f2e8f';
      ctx.font = '800 20px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('レインボーJP', 756, 44);
      ctx.fillStyle = '#4c1d75';
      ctx.font = '900 38px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(data.rainbowJpPool.toFixed(1), 982, 72);
    } else {
      fillRoundRect(ctx, 738, 20, 262, 84, 20, '#e8fff5', '#68d3ac', 5);
      ctx.fillStyle = '#206b50';
      ctx.font = '800 20px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('グロウJP', 756, 44);
      ctx.fillStyle = '#14523c';
      ctx.font = '900 38px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(data.growJpPool.toFixed(1), 982, 72);
    }
  }

  function drawMonitorReelsArea(ctx, data) {
    const isGekiatsu = monitorReelState.dramaTone === 'gekiatsu';
    const isReach = monitorReelState.reachActive || monitorReelState.dramaTone === 'reach' || monitorReelState.dramaTone === 'tease';

    const modeBg = isGekiatsu
      ? '#ffd6e7'
      : data.slotMode === 'neo_kakuhen'
        ? '#ffe8f3'
        : data.slotMode === 'kakuhen'
          ? '#fff6cc'
          : '#f2e6fa';
    const frameBorder = isGekiatsu
      ? '#ff2e63'
      : isReach
        ? '#ff5c99'
        : data.slotMode === 'neo_kakuhen'
          ? '#ff7ab3'
          : data.slotMode === 'kakuhen'
            ? '#f0b400'
            : '#d1a8eb';

    fillRoundRect(ctx, 24, 122, 976, 326, 26, modeBg, frameBorder, isGekiatsu ? 10 : 6);

    let modeText = '通常モード';
    let modeBgPill = '#ffffff';
    let modeTextColor = '#6f5b87';
    if (data.slotMode === 'neo_kakuhen') {
      modeText = '★ NEO確変 ★';
      modeBgPill = '#ff85b3';
      modeTextColor = '#ffffff';
    } else if (data.slotMode === 'kakuhen') {
      modeText = '◆ 確変中 ◆';
      modeBgPill = '#ffd447';
      modeTextColor = '#6e4700';
    }
    fillRoundRect(ctx, 396, 134, 232, 38, 19, modeBgPill, frameBorder, 3);
    ctx.fillStyle = modeTextColor;
    ctx.font = '900 22px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(modeText, 512, 154);

    const reelWidth = 236;
    const reelHeight = 240;
    const reelY = 186;
    const reelXs = [108, 394, 680];
    const rowStepPx = 112;

    reelXs.forEach(function drawSingleReelWindow(rx, idx) {
      const highlightReach = idx === 2 && monitorReelState.reachActive;
      fillRoundRect(
        ctx,
        rx,
        reelY,
        reelWidth,
        reelHeight,
        20,
        highlightReach ? '#fff3f8' : '#ffffff',
        highlightReach ? '#ff5c99' : '#c9a3e3',
        highlightReach ? 8 : 5
      );

      ctx.save();
      ctx.beginPath();
      ctx.rect(rx + 6, reelY + 6, reelWidth - 12, reelHeight - 12);
      ctx.clip();

      const offsetVal = monitorReelState.scrollOffsets[idx];
      const baseIndex = Math.floor(offsetVal);
      const frac = offsetVal - baseIndex;
      const centerX = rx + reelWidth * 0.5;
      const centerY = reelY + reelHeight * 0.5;

      for (let d = -2; d <= 2; d += 1) {
        // 上から下へ滑らかに正回転するよう (d + frac) 方向へスクロール
        const symNum = ((((baseIndex - d) - 1) % 9) + 9) % 9 + 1;
        const drawY = centerY + (d + frac) * rowStepPx;
        const distNorm = Math.min(1, Math.abs(drawY - centerY) / (reelHeight * 0.55));
        const alpha = Math.max(0.2, 1 - distNorm * 0.65);
        const fontSize = Math.round(112 - distNorm * 44);

        ctx.globalAlpha = alpha;
        ctx.font = '900 ' + fontSize + 'px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (symNum === 7) {
          ctx.fillStyle = '#e63946';
        } else if (symNum % 2 === 1) {
          ctx.fillStyle = '#d97706';
        } else {
          ctx.fillStyle = '#4e4166';
        }
        ctx.fillText(String(symNum), centerX, drawY);
      }

      ctx.globalAlpha = 1;
      const topShade = ctx.createLinearGradient(0, reelY, 0, reelY + 54);
      topShade.addColorStop(0, 'rgba(220, 200, 240, 0.58)');
      topShade.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = topShade;
      ctx.fillRect(rx, reelY, reelWidth, 54);

      const botShade = ctx.createLinearGradient(0, reelY + reelHeight - 54, 0, reelY + reelHeight);
      botShade.addColorStop(0, 'rgba(255, 255, 255, 0)');
      botShade.addColorStop(1, 'rgba(220, 200, 240, 0.58)');
      ctx.fillStyle = botShade;
      ctx.fillRect(rx, reelY + reelHeight - 54, reelWidth, 54);

      ctx.strokeStyle = 'rgba(255, 130, 175, 0.45)';
      ctx.lineWidth = 4;
      ctx.strokeRect(rx + 10, centerY - 52, reelWidth - 20, 104);

      ctx.restore();
    });

    // 演出中バナー（リーチ！ / 意味深揺れ / 激熱4段階）または当選結果バナーを描画
    if (slotBannerTimerSec > 0 && slotBannerText) {
      const bannerFill =
        slotBannerTone === 'seven'
          ? '#ff7ab3'
          : slotBannerTone === 'odd'
            ? '#ffd447'
            : '#8ad4ff';
      const bannerTextColor = slotBannerTone === 'odd' ? '#5c3c00' : '#ffffff';
      fillRoundRect(ctx, 132, 266, 760, 76, 38, bannerFill, '#ffffff', 6);
      ctx.fillStyle = bannerTextColor;
      ctx.font = '900 32px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(slotBannerText, 512, 305);
    } else if (monitorReelState.dramaBanner) {
      const dramaFill =
        monitorReelState.dramaTone === 'gekiatsu'
          ? '#ff2e63'
          : monitorReelState.dramaTone === 'tease'
            ? '#9b5de5'
            : '#ff6ba9';
      fillRoundRect(ctx, 262, 128, 420, 48, 24, dramaFill, '#ffffff', 4);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 25px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(monitorReelState.dramaBanner, 472, 153);
    }

    // スロット上段右側の常設WIN枚数カウンターバッジ
    const hasWin = displayWinCount > 0;
    fillRoundRect(
      ctx,
      696,
      132,
      280,
      42,
      21,
      hasWin ? '#fff0a6' : '#f4eef9',
      hasWin ? '#f0a500' : '#d5c1e3',
      hasWin ? 4 : 3
    );
    ctx.fillStyle = hasWin ? '#8a5500' : '#857499';
    ctx.font = '800 20px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('WIN', 718, 154);

    ctx.fillStyle = hasWin ? '#5e3400' : '#7b6a8f';
    ctx.font = '900 28px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(displayWinCount), 956, 154);
  }

  function drawMonitorBottomBar(ctx, data, rankDef, passive) {
    fillRoundRect(ctx, 24, 464, 976, 152, 22, '#f7fbff', '#b9d9f7', 5);

    let rankFill = rankDef.badgeBg;
    if (data.ballRank === 'rainbow') {
      const rg = ctx.createLinearGradient(48, 480, 168, 524);
      rg.addColorStop(0, '#ffd1dc');
      rg.addColorStop(0.5, '#fff3b0');
      rg.addColorStop(1, '#c4faf8');
      rankFill = rg;
    }
    fillRoundRect(ctx, 48, 480, 120, 44, 22, rankFill, 'rgba(90,75,115,0.28)', 3);
    ctx.fillStyle = rankDef.badgeText;
    ctx.font = '900 24px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(rankDef.label, 108, 503);

    ctx.fillStyle = '#3c5a78';
    ctx.font = '800 26px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('現在のボール恩恵', 184, 503);

    const stockedKruun =
      GrowPusher.KruunJpc && typeof GrowPusher.KruunJpc.getStockedKruunCount === 'function'
        ? GrowPusher.KruunJpc.getStockedKruunCount()
        : 0;
    if (stockedKruun > 0) {
      fillRoundRect(ctx, 430, 480, 276, 44, 22, '#f3e5ff', '#b57cff', 3);
      ctx.fillStyle = '#5a2ca0';
      ctx.font = '800 22px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🌀 クルーン待機中', 568, 503);
    }

    if (passive.medalInsertWinEvery > 0) {
      fillRoundRect(ctx, 720, 480, 256, 44, 22, '#e3f9ee', '#59c48d', 3);
      ctx.fillStyle = '#1f6a46';
      ctx.font = '800 24px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        '投入端数: ' + data.greenInsertCounter + '/' + passive.medalInsertWinEvery,
        848,
        503
      );
    }

    // 恩恵テキストを大きな文字で表示（長文時は自動縮小して枠内に確実に収める）
    const desc = rankDef.passiveDesc;
    const maxW = 916;
    let fontSize = 38;
    ctx.font = '900 ' + fontSize + 'px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    while (fontSize > 26 && ctx.measureText(desc).width > maxW) {
      fontSize -= 2;
      ctx.font = '900 ' + fontSize + 'px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
    }
    ctx.fillStyle = '#3a2d4f';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(desc, 512, 566);
  }

  function sync3DBackMonitorReels(symbols3, scrollOffsets3, spinning3, visualState) {
    for (let i = 0; i < 3; i += 1) {
      if (symbols3 && symbols3[i] !== undefined) {
        monitorReelState.symbols[i] = symbols3[i];
      }
      if (scrollOffsets3 && scrollOffsets3[i] !== undefined) {
        monitorReelState.scrollOffsets[i] = scrollOffsets3[i];
      } else if (symbols3 && symbols3[i] !== undefined) {
        monitorReelState.scrollOffsets[i] = Number(symbols3[i]) || 1;
      }
      if (spinning3 && spinning3[i] !== undefined) {
        monitorReelState.spinning[i] = Boolean(spinning3[i]);
      }
    }
    if (visualState && typeof visualState === 'object') {
      monitorReelState.reachActive = Boolean(visualState.reachActive);
      monitorReelState.dramaTone = visualState.dramaTone || 'none';
      monitorReelState.dramaBanner = visualState.dramaBanner || '';
    } else if (typeof visualState === 'boolean') {
      monitorReelState.reachActive = visualState;
    }
    markBackMonitorDirty();
  }

  /**
   * 背面3Dモニターの中央にスロット当選バナーを一時表示する
   * @param {string} text
   * @param {'even'|'odd'|'seven'} tone
   * @param {number} [durationSec=1.7]
   */
  function showMonitorSlotBanner(text, tone, durationSec) {
    slotBannerText = text;
    slotBannerTone = tone || 'even';
    slotBannerTimerSec = typeof durationSec === 'number' ? durationSec : 1.7;
    markBackMonitorDirty();
  }

  /**
   * 互換用スタブ（WIN枚数表示は queuePayoutMedals / 払い出し消化で一元管理）
   * @param {number} _amount
   */
  function addDisplayWin(_amount) {
    // 意図的に no-op（落下メダル誤加算を防止）
  }

  /**
   * 5WIN（青銀サファイア） / 50WIN（紅金ルビー）メダルの高視認性マテリアル配列を作成する
   * @param {5 | 50} value
   */
  function createSpecialMedalMaterials(value) {
    const THREE = global.THREE;
    const is50 = value === 50;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const cx = 128;
      const cy = 128;
      const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 126);
      if (is50) {
        grad.addColorStop(0.0, '#ff85b3');
        grad.addColorStop(0.58, '#e6195e');
        grad.addColorStop(1.0, '#7a002e');
      } else {
        grad.addColorStop(0.0, '#80e5ff');
        grad.addColorStop(0.58, '#1e88e5');
        grad.addColorStop(1.0, '#0a3a7a');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      // 外周ダブルリング装飾
      ctx.beginPath();
      ctx.arc(cx, cy, 114, 0, Math.PI * 2);
      ctx.lineWidth = 10;
      ctx.strokeStyle = is50 ? '#ffe066' : '#e0f4ff';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, 98, 0, Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = is50 ? 'rgba(255, 245, 190, 0.85)' : 'rgba(255, 255, 255, 0.72)';
      ctx.stroke();

      if (is50) {
        // 50WIN用の放射線スター飾り
        ctx.fillStyle = 'rgba(255, 238, 130, 0.92)';
        for (let i = 0; i < 12; i += 1) {
          const ang = (i / 12) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(ang) * 106, cy + Math.sin(ang) * 106, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 額面数字（白太縁取りで一目で判別可能）
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.font = '900 ' + (is50 ? 104 : 122) + 'px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
      ctx.lineWidth = 16;
      ctx.strokeStyle = is50 ? '#4d001e' : '#08254d';
      ctx.strokeText(String(value), cx, cy - 10);
      ctx.fillStyle = is50 ? '#fff3a1' : '#ffffff';
      ctx.fillText(String(value), cx, cy - 10);

      // サブラベル WIN
      ctx.font = '900 32px "M PLUS Rounded 1c", "Yu Gothic UI", sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = is50 ? '#4d001e' : '#08254d';
      ctx.strokeText('WIN', cx, cy + 56);
      ctx.fillStyle = is50 ? '#ffe066' : '#d6f5ff';
      ctx.fillText('WIN', cx, cy + 56);
    }

    const faceTex = new THREE.CanvasTexture(canvas);
    if (THREE.LinearFilter) {
      faceTex.minFilter = THREE.LinearFilter;
      faceTex.magFilter = THREE.LinearFilter;
    }

    const rimMat = new THREE.MeshStandardMaterial({
      color: is50 ? '#ff1e6e' : '#1e90ff',
      emissive: is50 ? '#8a0038' : '#0055aa',
      emissiveIntensity: is50 ? 0.32 : 0.24,
      metalness: is50 ? 0.78 : 0.62,
      roughness: is50 ? 0.18 : 0.24
    });

    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      emissive: is50 ? '#6e1034' : '#0c3f78',
      emissiveIntensity: is50 ? 0.26 : 0.18,
      metalness: is50 ? 0.48 : 0.34,
      roughness: is50 ? 0.22 : 0.28
    });

    return [rimMat, faceMat, faceMat];
  }

  /**
   * 金額に応じた額面（10000以上→50WIN、500以上→5WIN、それ未満→1WIN）へ分解してキューに積む
   * @param {number} amount
   * @param {boolean} capSmallShower
   */
  function enqueueDenominationMedals(amount, capSmallShower) {
    const num = Math.max(0, Math.floor(Number(amount) || 0));
    if (num <= 0) {
      return;
    }
    if (num >= 10000) {
      const n50 = Math.floor(num / 50);
      const remAfter50 = num % 50;
      const n5 = Math.floor(remAfter50 / 5);
      const n1 = remAfter50 % 5;
      for (let i = 0; i < n50; i += 1) payoutMedalQueue.push(50);
      for (let i = 0; i < n5; i += 1) payoutMedalQueue.push(5);
      for (let i = 0; i < n1; i += 1) payoutMedalQueue.push(1);
      payoutDisplayCapped = false;
    } else if (num >= 500) {
      const n5 = Math.floor(num / 5);
      const n1 = num % 5;
      for (let i = 0; i < n5; i += 1) payoutMedalQueue.push(5);
      for (let i = 0; i < n1; i += 1) payoutMedalQueue.push(1);
      payoutDisplayCapped = false;
    } else {
      const cnt = capSmallShower ? Math.min(40, num) : num;
      for (let i = 0; i < cnt; i += 1) payoutMedalQueue.push(1);
      if (capSmallShower && num > cnt) {
        payoutDisplayCapped = true;
      }
    }
  }

  function updateJpPayoutOverlayUi(completed) {
    if (!jpOverlayEl) {
      return;
    }
    if (!activeJpPayoutKind) {
      jpOverlayEl.classList.add('is-hidden');
      return;
    }
    jpOverlayEl.classList.remove('is-hidden');
    jpOverlayEl.dataset.jpKind = activeJpPayoutKind;
    if (jpTitleEl) {
      jpTitleEl.textContent = activeJpPayoutKind === 'rainbow'
        ? '🌈 RAINBOW JACKPOT PAYOUT!! 🌈'
        : '🌟 GROW JACKPOT PAYOUT!! 🌟';
    }
    if (jpSubEl) {
      if (completed) {
        jpSubEl.textContent = '🎉 払い出し完了！合計 ' + jpPayoutTotalWin + ' WIN 🎉';
      } else {
        const coinLabel = jpPayoutTotalWin >= 10000 ? '50WINメダル' : jpPayoutTotalWin >= 500 ? '5WINメダル' : '1WINメダル';
        jpSubEl.textContent = '払い出し中：残り ' + jpPayoutRemainingWin + ' / ' + jpPayoutTotalWin + ' WIN（' + coinLabel + '）';
      }
    }
  }

  /**
   * 未払い出しキューとWIN残り枚数表示・JP演出を即時クリアする
   */
  function clearPayoutQueue() {
    payoutMedalQueue.length = 0;
    payoutDisplayCapped = false;
    displayWinCount = 0;
    activeJpPayoutKind = null;
    jpPayoutTotalWin = 0;
    jpPayoutRemainingWin = 0;
    jpPayoutCompleteHoldSec = 0;
    jpPayoutAnimSec = 0;
    if (jpPartyLight) {
      jpPartyLight.intensity = 0;
    }
    updateJpPayoutOverlayUi(false);
    markBackMonitorDirty();
  }

  function buildChuckerGate() {
    const THREE = global.THREE;
    chuckerGroup = new THREE.Group();
    chuckerGroup.position.set(0, -0.95, FIELD.frontDropZ + 0.35);

    chuckerRingMat = new THREE.MeshStandardMaterial({
      color: '#ffafcc',
      emissive: '#ff70a6',
      emissiveIntensity: 0.32,
      roughness: 0.25
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.13, 12, 24), chuckerRingMat);
    ring.rotation.x = Math.PI * 0.36;
    chuckerGroup.add(ring);

    scene.add(chuckerGroup);
  }

  function bindCanvasPointerEvents() {
    if (!renderer || !renderer.domElement) {
      return;
    }
    const canvas = renderer.domElement;

    canvas.addEventListener('pointerdown', function onPointerDown(ev) {
      if (ev.button !== 0) {
        return;
      }
      if (check3DMonitorClick(ev.clientX, ev.clientY)) {
        return;
      }
      pointerIsDown = true;
      lastPointerClientX = ev.clientX;
      lastPointerClientY = ev.clientY;
      dragRepeatTimerSec = 0;
      tryPlayerInsertAtClientPos(ev.clientX, ev.clientY);
    });

    canvas.addEventListener('pointermove', function onPointerMove(ev) {
      if (!pointerIsDown) {
        return;
      }
      lastPointerClientX = ev.clientX;
      lastPointerClientY = ev.clientY;
    });

    const stopPointer = function onPointerStop() {
      pointerIsDown = false;
    };
    global.addEventListener('pointerup', stopPointer);
    global.addEventListener('pointercancel', stopPointer);
  }

  function check3DMonitorClick(clientX, clientY) {
    if (!renderer || !camera || !backMonitorMesh) {
      return false;
    }
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return false;
    }
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

    const THREE = global.THREE;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);

    const hits = raycaster.intersectObjects([backMonitorMesh], false);
    if (hits.length === 0) {
      return false;
    }

    const uv = hits[0].uv;
    if (!uv) {
      return true;
    }
    const u = uv.x;
    const vTop = 1 - uv.y;

    if (vTop >= 0.02 && vTop <= 0.18) {
      if (u >= 0.02 && u <= 0.28) {
        if (callbacks.onDebugTargetClick) {
          callbacks.onDebugTargetClick('medal');
        }
        return true;
      }
      if (u >= 0.29 && u <= 0.54) {
        if (callbacks.onMonitorAction) {
          callbacks.onMonitorAction('rename');
        }
        return true;
      }
      if (u > 0.54 && u <= 0.72) {
        if (callbacks.onDebugTargetClick) {
          callbacks.onDebugTargetClick('trophy');
        }
        return true;
      }
      if (u >= 0.72 && u <= 0.98) {
        if (callbacks.onMonitorAction) {
          callbacks.onMonitorAction('jp_flip');
        }
        return true;
      }
    }

    if (vTop >= 0.28 && vTop <= 0.68) {
      if (u >= 0.10 && u <= 0.34) {
        if (callbacks.onDebugTargetClick) {
          callbacks.onDebugTargetClick('r1');
        }
        return true;
      }
      if (u >= 0.38 && u <= 0.62) {
        if (callbacks.onDebugTargetClick) {
          callbacks.onDebugTargetClick('r2');
        }
        return true;
      }
      if (u >= 0.66 && u <= 0.90) {
        if (callbacks.onDebugTargetClick) {
          callbacks.onDebugTargetClick('r3');
        }
        return true;
      }
    }

    return true;
  }

  function tryPlayerInsertAtClientPos(clientX, clientY) {
    if (!StateMod.canInsertMedal() || !renderer) {
      pointerIsDown = false;
      return false;
    }
    if (manualInsertCooldownSec > 0) {
      return false;
    }

    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return false;
    }

    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
    const THREE = global.THREE;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);

    const dropPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.6);
    const hitPoint = new THREE.Vector3();
    let targetX = ndcX * 4.5;
    if (raycaster.ray.intersectPlane(dropPlane, hitPoint)) {
      targetX = hitPoint.x;
    }
    const clampedX = Math.max(-3.7, Math.min(3.7, targetX));

    return insertPlayerMedalAtX(clampedX);
  }

  /**
   * 指定座標(X, オプションZ)へプレイヤー所持メダルを1枚消費して投入する
   * @param {number} dropX
   * @param {number} [overrideZ]
   * @returns {boolean}
   */
  function insertPlayerMedalAtX(dropX, overrideZ) {
    if (!StateMod.canInsertMedal()) {
      return false;
    }
    if (!StateMod.addMedals(-1)) {
      CommentaryMod.say('おっと、所持メダルが足りません！落下待ちまたは設定を確認しましょう！', 'danger', 2.0);
      StateMod.runtime.autoInsertEnabled = false;
      return false;
    }

    manualInsertCooldownSec = 0.085;
    const clampedX = Math.max(-3.7, Math.min(3.7, dropX));
    // 背面壁(Z=-4.35) + メダル半径(0.56) + 余白(0.14) = -3.65 より必ず手前へ投入
    const minSafeInsertZ = FIELD.backWallZ + ConfigMod.CONFIG.physics.medalRadius + 0.14;
    const insertZ = typeof overrideZ === 'number'
      ? Math.max(minSafeInsertZ, Math.min(-0.8, overrideZ))
      : Math.max(minSafeInsertZ, FIELD.insertBaseZ + (Math.random() - 0.5) * 0.36);
    // 透過防止のため過度な落下高度・初速を避けて上段プッシャー直上から滑らかに着地させる
    spawnMedalEntity(clampedX, 1.75, insertZ, true);

    const res = StateMod.recordMedalInserted();
    if (res.bonusWin > 0) {
      StateMod.addMedals(res.bonusWin);
      queuePayoutMedals(res.bonusWin);
    }
    markBackMonitorDirty();
    if (callbacks.onMedalInserted) {
      callbacks.onMedalInserted(res.bonusWin);
    }
    return true;
  }

  /**
   * プッシャー最前進ピーク時に設定枚数（1〜10枚）を一括投入する
   * @param {number} requestedCount
   * @returns {number}
   */
  function triggerAutoBurstDrop(requestedCount) {
    if (!StateMod.canInsertMedal()) {
      return 0;
    }
    const gCfg = ConfigMod.CONFIG.game;
    const count = Math.max(
      gCfg.minAutoBurstCount,
      Math.min(gCfg.maxAutoBurstCount, Math.round(requestedCount))
    );

    let inserted = 0;
    if (count <= 5) {
      for (let i = 0; i < count; i += 1) {
        const t = count === 1 ? 0.5 : i / (count - 1);
        const x = -3.4 + t * 6.8 + (Math.random() - 0.5) * 0.12;
        const z = FIELD.insertBaseZ + (Math.random() - 0.5) * 0.16;
        if (!insertPlayerMedalAtX(x, z)) {
          break;
        }
        inserted += 1;
      }
    } else {
      const backRowCount = Math.ceil(count / 2);
      const frontRowCount = count - backRowCount;
      for (let i = 0; i < backRowCount; i += 1) {
        const t = backRowCount === 1 ? 0.5 : i / (backRowCount - 1);
        const x = -3.4 + t * 6.8 + (Math.random() - 0.5) * 0.1;
        if (!insertPlayerMedalAtX(x, -3.55)) {
          break;
        }
        inserted += 1;
      }
      for (let j = 0; j < frontRowCount; j += 1) {
        const t = frontRowCount === 1 ? 0.5 : j / (frontRowCount - 1);
        const x = -3.0 + t * 6.0 + (Math.random() - 0.5) * 0.1;
        if (!insertPlayerMedalAtX(x, -2.35)) {
          break;
        }
        inserted += 1;
      }
    }
    return inserted;
  }

  /**
   * 初期状態で盤面上にメダルを敷き詰める
   */
  function populateInitialFieldMedals() {
    const count = ConfigMod.CONFIG.game.initialFieldMedals;
    const upperCount = Math.floor(count * 0.3);
    const midCount = Math.floor(count * 0.25);
    for (let i = 0; i < count; i += 1) {
      let x = (Math.random() - 0.5) * 7.2;
      let y = 0.22;
      let z = 2.0;
      if (i < upperCount) {
        y = 1.15 + (i % 2) * 0.22;
        z = -3.5 + Math.random() * 3.5;
      } else if (i < upperCount + midCount) {
        y = 0.22 + (i % 2) * 0.22;
        z = 1.95 + Math.random() * 4.05;
      } else {
        // 手前エッジ付近に多めに配置して初期から押し出し感を演出
        x = (Math.random() - 0.5) * 6.4;
        y = 0.22 + (i % 3) * 0.23;
        z = 6.0 + Math.random() * (FIELD.frontDropZ - 6.35);
      }
      spawnMedalEntity(x, y, z, false);
    }
  }

  /**
   * メダル物理エンティティを1枚生成する（coinPhysMat使用、1/5/50WIN対応）
   * @param {number} x
   * @param {number} y
   * @param {number} z
   * @param {boolean} giveSlightTilt
   * @param {{ vx: number, vy: number, vz: number, wx: number, wy: number, wz: number }} [customMotion]
   * @param {1 | 5 | 50} [medalValue]
   */
  function spawnMedalEntity(x, y, z, giveSlightTilt, customMotion, medalValue) {
    const THREE = global.THREE;
    const CANNON = global.CANNON;
    const pCfg = ConfigMod.CONFIG.physics;
    /** @type {1 | 5 | 50} */
    const resolvedValue = medalValue === 50 ? 50 : medalValue === 5 ? 5 : 1;

    if (activeMedals.length >= pCfg.maxActiveMedals) {
      removeOutOfBoundsOrOldestMedal();
    }

    let mat;
    if (resolvedValue === 50 && sharedMedalMats50) {
      mat = sharedMedalMats50;
    } else if (resolvedValue === 5 && sharedMedalMats5) {
      mat = sharedMedalMats5;
    } else {
      mat = activeMedals.length % 2 === 0 ? sharedMedalMatGold : sharedMedalMatPastel;
    }
    const mesh = new THREE.Mesh(sharedMedalGeo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const body = new CANNON.Body({
      mass: pCfg.medalMass,
      material: coinPhysMat,
      linearDamping: 0.02,
      angularDamping: 0.14
    });

    const cylShape = new CANNON.Cylinder(
      pCfg.medalRadius,
      pCfg.medalRadius,
      pCfg.medalThickness,
      14
    );
    const qRot = new CANNON.Quaternion();
    qRot.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
    body.addShape(cylShape, new CANNON.Vec3(0, 0, 0), qRot);

    body.position.set(x, y, z);
    if (customMotion) {
      body.quaternion.setFromEuler(
        (Math.random() - 0.5) * 0.45,
        Math.random() * Math.PI,
        (Math.random() - 0.5) * 0.45
      );
      body.velocity.set(customMotion.vx, customMotion.vy, customMotion.vz);
      body.angularVelocity.set(customMotion.wx, customMotion.wy, customMotion.wz);
    } else if (giveSlightTilt) {
      body.quaternion.setFromEuler(
        (Math.random() - 0.5) * 0.16,
        Math.random() * Math.PI,
        (Math.random() - 0.5) * 0.16
      );
      body.velocity.set((Math.random() - 0.5) * 0.18, -1.0, 0.35);
    }

    world.addBody(body);
    activeMedals.push({
      body: body,
      mesh: mesh,
      chuckerChecked: false,
      ageSec: 0,
      medalValue: resolvedValue
    });
  }

  /**
   * 枚数上限到達時、盤面外へ落下中・番外のメダルを最優先で削除する（台の上の5/50WINメダルも保護）
   */
  function removeOutOfBoundsOrOldestMedal() {
    if (activeMedals.length === 0) {
      return;
    }
    const halfW = FIELD.lowerWidth * 0.5;
    let targetIdx = -1;
    let lowestY = Infinity;

    // 1. まず完全に盤面外／落下中のメダルを優先検索（最も低い位置のものから）
    for (let i = 0; i < activeMedals.length; i += 1) {
      const pos = activeMedals[i].body.position;
      const isOut =
        pos.y < -0.1 ||
        Math.abs(pos.x) > halfW ||
        pos.z > FIELD.frontDropZ ||
        pos.z < FIELD.backWallZ - 0.2;
      if (isOut && pos.y < lowestY) {
        lowestY = pos.y;
        targetIdx = i;
      }
    }

    // 2. 番外が1枚もない場合、まず最古の1WINメダルを削除し、5/50WINメダルを保護する
    if (targetIdx < 0) {
      for (let i = 0; i < activeMedals.length; i += 1) {
        if (activeMedals[i].medalValue === 1) {
          targetIdx = i;
          break;
        }
      }
    }

    // 3. すべて高額メダルの場合のみ最古を削除
    removeMedalAtIndex(targetIdx >= 0 ? targetIdx : 0);
  }

  function removeMedalAtIndex(idx) {
    const target = activeMedals[idx];
    if (!target) {
      return;
    }
    world.removeBody(target.body);
    scene.remove(target.mesh);
    activeMedals.splice(idx, 1);
  }

  function queuePayoutMedals(count) {
    const num = Math.max(0, Math.floor(Number(count) || 0));
    if (num <= 0) {
      return;
    }
    displayWinCount += num;
    if (typeof StateMod.recordStatMax === 'function') {
      StateMod.recordStatMax('maxSingleWin', num);
    }
    // 確変・ネオ確変の連続当選などで累計WINが500以上（/10000以上）になった場合も5WIN（/50WIN）メダルへ切り替える
    if (displayWinCount >= 500) {
      payoutMedalQueue.length = 0;
      enqueueDenominationMedals(displayWinCount, false);
    } else {
      enqueueDenominationMedals(num, true);
    }
    markBackMonitorDirty();
  }

  /**
   * JP獲得時の盤上全額払い出し＆専用祝福演出を開始する（ダイレクト加算は一切しない）
   * @param {'grow' | 'rainbow'} kind
   * @param {number} amount
   */
  function startJpPayout(kind, amount) {
    const num = Math.max(0, Math.floor(Number(amount) || 0));
    if (num <= 0) {
      return;
    }
    activeJpPayoutKind = kind === 'rainbow' ? 'rainbow' : 'grow';
    jpPayoutTotalWin = num;
    jpPayoutRemainingWin = num;
    jpPayoutCompleteHoldSec = 0;
    jpPayoutAnimSec = 0;
    displayWinCount += num;
    if (typeof StateMod.recordStatMax === 'function') {
      StateMod.recordStatMax('maxSingleWin', num);
    }
    if (displayWinCount >= 500) {
      payoutMedalQueue.length = 0;
      enqueueDenominationMedals(displayWinCount, false);
    } else {
      enqueueDenominationMedals(num, false);
    }
    updateJpPayoutOverlayUi(false);
    showMonitorSlotBanner(
      activeJpPayoutKind === 'rainbow'
        ? '🌈 RAINBOW JP 払い出し中 ' + num + 'WIN'
        : '🌟 GROW JP 払い出し中 ' + num + 'WIN',
      'seven',
      4.0
    );
    markBackMonitorDirty();
  }

  function getActiveJpPayoutKind() {
    return activeJpPayoutKind;
  }

  /**
   * 1球の育成ボール（直径10%縮小・ラメ入り）を盤面中央へスポーンまたは再配置する
   * @param {boolean} announceSpawn
   */
  function spawnOrResetFieldBall(announceSpawn) {
    const CANNON = global.CANNON;
    const pCfg = ConfigMod.CONFIG.physics;
    const currentRank = StateMod.getData().ballRank;

    if (!ballRig) {
      ballRig = BallFaceMod.createBallRig(currentRank, pCfg.ballRadius);
      scene.add(ballRig.group);
    } else {
      ballRig.setRank(currentRank);
      ballRig.group.visible = true;
      ballRig.triggerExpression(null);
    }

    if (!ballBody) {
      ballBody = new CANNON.Body({
        mass: pCfg.ballMass,
        material: ballPhysMat,
        linearDamping: 0.28,
        angularDamping: 0.22
      });
      ballBody.addShape(new CANNON.Sphere(pCfg.ballRadius));
      world.addBody(ballBody);
    } else {
      ballBody.mass = pCfg.ballMass;
      ballBody.linearDamping = 0.28;
      ballBody.angularDamping = 0.22;
      if (typeof ballBody.updateMassProperties === 'function') {
        ballBody.updateMassProperties();
      }
    }

    const spawnX = (Math.random() - 0.5) * 1.1;
    ballBody.position.set(spawnX, 1.32, 2.35);
    ballBody.velocity.set(0, -0.25, 0.15);
    ballBody.angularVelocity.set(1.2, 0.2, 0);
    ballBody.quaternion.set(0, 0, 0, 1);

    ballActiveOnField = true;
    ballNearEdgeAnnounced = false;
    ballStallTimerSec = 0;

    if (currentRank === 'white' && typeof StateMod.recordStat === 'function') {
      StateMod.recordStat('whiteBallsSpawned', 1);
    }

    if (announceSpawn) {
      CommentaryMod.say('さあ、今「{name}」（ランク:{rank}）が投入されました！', 'exciting', 2.6);
    }
    markBackMonitorDirty();
  }

  function refreshBallAppearance(rankId, expression, durationSec) {
    if (!ballRig) {
      return;
    }
    ballRig.setRank(rankId);
    if (expression !== undefined) {
      ballRig.triggerExpression(expression, durationSec);
    }
    markBackMonitorDirty();
  }

  /**
   * 毎フレームの物理＆描画更新（world.step(1 / 60, dt, 3) 維持）
   * @param {number} rawDt
   */
  function update(rawDt) {
    if (!world || !renderer || !scene || !camera) {
      return;
    }

    const pCfg = ConfigMod.CONFIG.physics;
    const dt = Math.min(pCfg.maxDeltaSec, Math.max(0.001, rawDt));

    if (manualInsertCooldownSec > 0) {
      manualInsertCooldownSec = Math.max(0, manualInsertCooldownSec - dt);
    }

    if (slotBannerTimerSec > 0) {
      slotBannerTimerSec = Math.max(0, slotBannerTimerSec - dt);
      if (slotBannerTimerSec === 0) {
        slotBannerText = '';
        markBackMonitorDirty();
      }
    }

    if (!StateMod.canInsertMedal()) {
      pointerIsDown = false;
    } else {
      handlePointerDragRepeat(dt);
      handleQueuedPayoutDispense(dt);
    }

    const physicsActive = StateMod.runtime.phase === 'pusher' && !StateMod.runtime.pusherPaused;

    if (physicsActive) {
      updateKinematicPusher(dt);
      updateChuckerMotion(dt);
      // 要件厳守: world.step(1 / 60, dt, 3) を維持
      world.step(1 / 60, dt, 3);
      syncMedalsAndCheckDrops(dt);
      syncBallAndCheckDrop(dt);
    } else if (ballRig && ballBody) {
      ballRig.syncTransformAndAnimate(dt, ballBody.position, ballBody.quaternion, camera, 0);
    }

    if (backMonitorDirty) {
      renderBackMonitorCanvas();
    }

    renderer.render(scene, camera);
  }

  function handlePointerDragRepeat(dt) {
    if (!pointerIsDown) {
      return;
    }
    dragRepeatTimerSec += dt;
    if (dragRepeatTimerSec >= 0.16) {
      dragRepeatTimerSec = 0;
      tryPlayerInsertAtClientPos(lastPointerClientX, lastPointerClientY);
    }
  }

  function launchSinglePayoutMedal(medalVal, side) {
    const startX = side * (FIELD.lowerWidth * 0.5 + 1.8);
    const startY = 4.6;
    const startZ = 5.6;

    const targetX = -side * (Math.random() * 1.4) + side * (0.6 + Math.random() * 1.8);
    const targetY = 1.65;
    const targetZ = -3.1 + (Math.random() - 0.5) * 0.9;

    const flightSec = 0.62;
    const g = ConfigMod.CONFIG.physics.gravityY;
    const dampingComp = 1.02;

    const vx = ((targetX - startX) / flightSec) * dampingComp;
    const vz = ((targetZ - startZ) / flightSec) * dampingComp;
    const vy = ((targetY - startY - 0.5 * g * flightSec * flightSec) / flightSec) * dampingComp;

    const wx = (Math.random() - 0.5) * 4;
    const wy = (Math.random() - 0.5) * 6;
    const wz = -side * (4 + Math.random() * 3);

    spawnMedalEntity(startX, startY, startZ, true, {
      vx: vx,
      vy: vy,
      vz: vz,
      wx: wx,
      wy: wy,
      wz: wz
    }, medalVal);
  }

  function handleQueuedPayoutDispense(dt) {
    // JP払い出し中の3Dライト演出
    if (activeJpPayoutKind) {
      jpPayoutAnimSec += dt;
      if (jpPartyLight) {
        if (activeJpPayoutKind === 'rainbow') {
          if (jpPartyLight.color && typeof jpPartyLight.color.setHSL === 'function') {
            jpPartyLight.color.setHSL((jpPayoutAnimSec * 0.9) % 1, 0.95, 0.62);
          }
          jpPartyLight.intensity = 1.35 + Math.sin(jpPayoutAnimSec * 8.0) * 0.35;
        } else {
          const isGoldPhase = Math.sin(jpPayoutAnimSec * 5.0) >= 0;
          if (jpPartyLight.color && typeof jpPartyLight.color.set === 'function') {
            jpPartyLight.color.set(isGoldPhase ? '#ffd166' : '#38d9a9');
          }
          jpPartyLight.intensity = 1.15 + Math.sin(jpPayoutAnimSec * 6.0) * 0.25;
        }
      }
    }

    if (payoutMedalQueue.length <= 0) {
      if (activeJpPayoutKind) {
        jpPayoutCompleteHoldSec += dt;
        updateJpPayoutOverlayUi(true);
        if (jpPayoutCompleteHoldSec >= 1.2) {
          activeJpPayoutKind = null;
          jpPayoutTotalWin = 0;
          jpPayoutRemainingWin = 0;
          jpPayoutCompleteHoldSec = 0;
          if (jpPartyLight) {
            jpPartyLight.intensity = 0;
          }
          updateJpPayoutOverlayUi(false);
          markBackMonitorDirty();
        }
      }
      return;
    }

    payoutSpawnCooldownSec -= dt;
    if (payoutSpawnCooldownSec > 0) {
      return;
    }
    payoutSpawnCooldownSec = activeJpPayoutKind ? 0.06 : 0.075;

    const burstCount = activeJpPayoutKind && payoutMedalQueue.length >= 160 ? 2 : 1;
    const audioMod = GrowPusher.Audio;
    if (audioMod && typeof audioMod.playSe === 'function') {
      audioMod.playSe('payout');
    }

    for (let b = 0; b < burstCount && payoutMedalQueue.length > 0; b += 1) {
      const remainingBeforePop = payoutMedalQueue.length;
      const medalVal = payoutMedalQueue.shift() || 1;

      if (remainingBeforePop <= 1) {
        displayWinCount = 0;
        payoutDisplayCapped = false;
      } else if (payoutDisplayCapped && displayWinCount > remainingBeforePop) {
        displayWinCount = Math.max(0, displayWinCount - Math.ceil(displayWinCount / remainingBeforePop));
      } else {
        displayWinCount = Math.max(0, displayWinCount - medalVal);
      }

      if (activeJpPayoutKind && jpPayoutRemainingWin > 0) {
        jpPayoutRemainingWin = Math.max(0, jpPayoutRemainingWin - medalVal);
      }

      // 左右手前から交互に放物線を描いて上段プッシャーへ打ち込む
      const side = payoutLaunchSide;
      payoutLaunchSide *= -1;
      launchSinglePayoutMedal(medalVal, side);
    }

    if (activeJpPayoutKind) {
      updateJpPayoutOverlayUi(false);
    }
    markBackMonitorDirty();
  }

  /**
   * 上段プッシャーを pusherSpeed / pusherAmplitude / pusherBaseZ / pusherTiltDegrees で駆動する
   * @param {number} dt
   */
  function updateKinematicPusher(dt) {
    if (!pusherBody || !pusherMesh) {
      return;
    }
    const CANNON = global.CANNON;
    const pCfg = ConfigMod.CONFIG.physics;
    const omega = pCfg.pusherSpeed;
    const amp = pCfg.pusherAmplitude;
    const tiltRad = (pCfg.pusherTiltDegrees * Math.PI) / 180;

    const prevPhase = pusherPhase;
    pusherPhase += omega * dt;

    const nextZ = pCfg.pusherBaseZ + Math.sin(pusherPhase) * amp;
    const velZ = amp * omega * Math.cos(pusherPhase);

    pusherBody.position.set(0, FIELD.pusherCenterY, nextZ);
    pusherBody.velocity.set(0, 0, velZ);
    pusherBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), tiltRad);

    pusherMesh.position.copy(pusherBody.position);
    pusherMesh.rotation.x = tiltRad;

    const prevPeakIndex = Math.floor((prevPhase - Math.PI * 0.5) / (Math.PI * 2));
    const currPeakIndex = Math.floor((pusherPhase - Math.PI * 0.5) / (Math.PI * 2));
    if (currPeakIndex > prevPeakIndex && StateMod.runtime.autoInsertEnabled && StateMod.canInsertMedal()) {
      triggerAutoBurstDrop(StateMod.getData().settings.autoBurstCount);
    }
  }

  function updateChuckerMotion(dt) {
    if (!chuckerGroup) {
      return;
    }
    chuckerPhase += dt * 1.65;
    chuckerGroup.position.x = Math.sin(chuckerPhase) * 1.15;

    if (chuckerFlashSec > 0 && chuckerRingMat) {
      chuckerFlashSec = Math.max(0, chuckerFlashSec - dt);
      chuckerRingMat.emissiveIntensity = chuckerFlashSec > 0 ? 0.95 : 0.32;
    }
  }

  function syncMedalsAndCheckDrops(dt) {
    const chuckerX = chuckerGroup ? chuckerGroup.position.x : 0;

    for (let i = activeMedals.length - 1; i >= 0; i -= 1) {
      const m = activeMedals[i];
      m.ageSec += dt;
      const pos = m.body.position;
      const quat = m.body.quaternion;

      m.mesh.position.set(pos.x, pos.y, pos.z);
      m.mesh.quaternion.set(quat.x, quat.y, quat.z, quat.w);

      const chackerScale = Math.max(0.4, Math.min(1.4, (Number(ConfigMod.CONFIG.physics.chackerSizePercent) || 80) / 100));
      if (
        !m.chuckerChecked &&
        pos.z >= FIELD.frontDropZ - 0.15 &&
        pos.y <= -0.25 &&
        pos.y >= -1.65 &&
        Math.abs(pos.x - chuckerX) <= 0.98 * chackerScale
      ) {
        m.chuckerChecked = true;
        chuckerFlashSec = 0.25;
        if (callbacks.onChuckerPass) {
          callbacks.onChuckerPass();
        }
      }

      // 左右の横穴スリットから盤面外へ落ちたメダル、または背面壁裏へ外れたメダルは即座に番外ロスト回収
      const halfW = FIELD.lowerWidth * 0.5;
      const isSideDropped = Math.abs(pos.x) > halfW + 0.45 && pos.y < -0.15;
      const isBackEscaped = pos.z < FIELD.backWallZ - 0.6;
      if (isSideDropped || isBackEscaped) {
        removeMedalAtIndex(i);
        if (callbacks.onMedalSideLoss) {
          callbacks.onMedalSideLoss();
        }
        continue;
      }

      if (pos.y < -2.3) {
        const isFrontValidWin = pos.z >= FIELD.frontDropZ - 0.25 && Math.abs(pos.x) <= 2.95;
        const winVal = m.medalValue || 1;
        removeMedalAtIndex(i);
        if (isFrontValidWin) {
          StateMod.addMedals(winVal);
          markBackMonitorDirty();
          if (callbacks.onMedalFrontWin) {
            callbacks.onMedalFrontWin(winVal);
          }
        } else if (callbacks.onMedalSideLoss) {
          callbacks.onMedalSideLoss();
        }
      }
    }
  }

  function syncBallAndCheckDrop(dt) {
    if (!ballActiveOnField || !ballBody || !ballRig) {
      return;
    }

    const pos = ballBody.position;
    const vel = ballBody.velocity;
    const ang = ballBody.angularVelocity;
    const speed = Math.hypot(vel.x, vel.y, vel.z);
    const radius = ConfigMod.CONFIG.physics.ballRadius;

    // 盤面接地中に水平移動している際、滑走せず自然に転がり回転するよう角速度を緩やかに同期
    if (pos.y < 2.1 && pos.y > 0.2 && (Math.abs(vel.x) > 0.02 || Math.abs(vel.z) > 0.02)) {
      const targetWx = vel.z / Math.max(0.2, radius);
      const targetWz = -vel.x / Math.max(0.2, radius);
      const blend = Math.min(1, dt * 8.0);
      ang.x += (targetWx - ang.x) * blend;
      ang.z += (targetWz - ang.z) * blend;
    }

    if (pos.z > 0.3 && Math.abs(pos.x) > FIELD.lowerWidth * 0.5 - 0.35) {
      const sign = pos.x > 0 ? 1 : -1;
      pos.x = sign * (FIELD.lowerWidth * 0.5 - 0.45);
      vel.x = -sign * 1.5;
    }

    ballRig.syncTransformAndAnimate(dt, pos, ballBody.quaternion, camera, speed);

    if (!ballNearEdgeAnnounced && pos.z > FIELD.frontDropZ - 1.05 && pos.y > -0.3) {
      ballNearEdgeAnnounced = true;
      CommentaryMod.say('おっと、「{name}」が最前列エッジまで迫ってきた！落ちればクルーン抽選だ！', 'exciting', 2.8);
    }

    if (pos.y < -1.15 && pos.z >= FIELD.frontDropZ - 0.5) {
      ballActiveOnField = false;
      ballRig.triggerExpression('shock', 2.0);
      ballRig.group.visible = false;
      ballBody.velocity.set(0, 0, 0);
      ballBody.position.set(0, 10, -10);

      if (callbacks.onBallFellToKruun) {
        callbacks.onBallFellToKruun();
      }
      return;
    }

      if (pos.y < -3.0 || Math.abs(pos.z) > FIELD.frontDropZ + 4.5) {
        spawnOrResetFieldBall(false);
        return;
      }

      if (speed < 0.03 && pos.y > 1.35) {
        ballStallTimerSec += dt;
        if (ballStallTimerSec >= ConfigMod.CONFIG.physics.ballStallNudgeSec) {
          ballStallTimerSec = 0;
          ballBody.velocity.set(0, -0.5, 1.8);
        }
      } else {
        ballStallTimerSec = 0;
      }
    }

    function handleResize() {
      if (!containerEl || !renderer || !camera) {
        return;
      }
      const w = containerEl.clientWidth || 800;
      const h = containerEl.clientHeight || 600;
      camera.aspect = w / Math.max(1, h);
      if (StateMod.runtime.phase === 'pusher') {
        applyCameraPreset(currentCameraPreset);
      }
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }

    /**
     * 3Dクルーン抽選機などが同一WebGLシーン・カメラを共有するためのコンテキスト取得ヘルパー
     */
    function getThreeContext() {
      return {
        scene: scene,
        camera: camera,
        renderer: renderer
      };
    }

    /**
     * テスト・診断用に現在のプッシャー・傾き・ContactMaterial状態スナップショットを返す
     */
    function getDebugGeometrySnapshot() {
      const pCfg = ConfigMod.CONFIG.physics;
      const amp = pCfg.pusherAmplitude;
      const queuedVals = { v1: 0, v5: 0, v50: 0 };
      for (let i = 0; i < payoutMedalQueue.length; i += 1) {
        const qv = payoutMedalQueue[i];
        if (qv === 50) queuedVals.v50 += 1;
        else if (qv === 5) queuedVals.v5 += 1;
        else queuedVals.v1 += 1;
      }
      const activeVals = { v1: 0, v5: 0, v50: 0 };
      for (let i = 0; i < activeMedals.length; i += 1) {
        const av = activeMedals[i].medalValue;
        if (av === 50) activeVals.v50 += 1;
        else if (av === 5) activeVals.v5 += 1;
        else activeVals.v1 += 1;
      }
      return {
        backWallZ: FIELD.backWallZ,
        pusherMaxForwardRearEdgeZ: pCfg.pusherBaseZ + amp - FIELD.upperDepth * 0.5,
        pusherMaxForwardFrontEdgeZ: pCfg.pusherBaseZ + amp + FIELD.upperDepth * 0.5,
        pusherMeshRotationX: pusherMesh ? pusherMesh.rotation.x : 0,
        pusherBodyQuaternion: pusherBody
          ? { x: pusherBody.quaternion.x, y: pusherBody.quaternion.y, z: pusherBody.quaternion.z, w: pusherBody.quaternion.w }
          : null,
        contactMaterials: {
          coinStage: contactCoinStage ? { f: contactCoinStage.friction, r: contactCoinStage.restitution } : null,
          coinCoin: contactCoinCoin ? { f: contactCoinCoin.friction, r: contactCoinCoin.restitution } : null,
          coinPusher: contactCoinPusher ? { f: contactCoinPusher.friction, r: contactCoinPusher.restitution } : null
        },
        worldContactCount: world && Array.isArray(world.contactmaterials) ? world.contactmaterials.length : 0,
        pusherPhase: pusherPhase,
        pusherAmplitude: pCfg.pusherAmplitude,
        pusherStroke: pCfg.pusherAmplitude * 2,
        activeMedalCount: activeMedals.length,
        displayWinCount: displayWinCount,
        activeJpPayoutKind: activeJpPayoutKind,
        jpPayoutRemainingWin: jpPayoutRemainingWin,
        jpPayoutTotalWin: jpPayoutTotalWin,
        queuedMedalCount: payoutMedalQueue.length,
        queuedMedalValues: queuedVals,
        activeMedalValues: activeVals,
        guideWireBottomY: 0.98,
        hasSideRailDisplays: Boolean(leftOddsTex && rightStockTex),
        monitorCenterY: MONITOR.centerY,
        frontSlopeHeight: Number(pCfg.frontSlopeHeight) || 0,
        chackerSizePercent: Number(pCfg.chackerSizePercent) || 80,
        sideHoleSizePercent: Number.isFinite(Number(pCfg.sideHoleSizePercent)) ? Number(pCfg.sideHoleSizePercent) : 100,
        sideHoleHeight: Number.isFinite(Number(pCfg.sideHoleHeight)) ? Number(pCfg.sideHoleHeight) : 0.34,
        sideHoleOpenLength: (FIELD.frontDropZ + 0.35 - FIELD.sideWallEndZ) * ((Number.isFinite(Number(pCfg.sideHoleSizePercent)) ? Number(pCfg.sideHoleSizePercent) : 100) / 100),
        sideHoleBlockerVisible: Boolean(leftSideHoleBlockerMesh && leftSideHoleBlockerMesh.visible),
        chackerHalfOuter: pCfg.ballRadius * 1.1 * ((Number(pCfg.chackerSizePercent) || 80) / 80),
        frontSlopeAngleRad: Math.atan2(Math.max(0, Number(pCfg.frontSlopeHeight) || 0), Math.max(0.4, pCfg.medalRadius * 2)),
        hasFrontSlopes: Boolean(leftSlopeMesh && rightSlopeMesh && leftSlopeBody && rightSlopeBody),
        ballMass: ballBody ? ballBody.mass : pCfg.ballMass,
        frontDropZ: FIELD.frontDropZ,
        lowerDepth: FIELD.lowerDepth,
        lastBallSpawnY: 1.32
      };
    }

    GrowPusher.PhysicsPusher = {
      init: init,
      initPhysics: initPhysics,
      applyPhysicsParameters: applyPhysicsParameters,
      updateFrontSlopesAndChacker: updateFrontSlopesAndChacker,
      updateSideHoles: updateSideHoles,
      update: update,
      applyCameraPreset: applyCameraPreset,
      insertPlayerMedalAtX: insertPlayerMedalAtX,
      triggerAutoBurstDrop: triggerAutoBurstDrop,
      queuePayoutMedals: queuePayoutMedals,
      startJpPayout: startJpPayout,
      getActiveJpPayoutKind: getActiveJpPayoutKind,
      clearPayoutQueue: clearPayoutQueue,
      spawnMedalEntity: spawnMedalEntity,
      removeOutOfBoundsOrOldestMedal: removeOutOfBoundsOrOldestMedal,
      spawnOrResetFieldBall: spawnOrResetFieldBall,
      refreshBallAppearance: refreshBallAppearance,
      sync3DBackMonitorReels: sync3DBackMonitorReels,
      showMonitorSlotBanner: showMonitorSlotBanner,
      addDisplayWin: addDisplayWin,
      markBackMonitorDirty: markBackMonitorDirty,
      getDebugGeometrySnapshot: getDebugGeometrySnapshot,
      getThreeContext: getThreeContext,
      handleResize: handleResize
    };
  }) (window);
