import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createSkyMaterial, createOceanMaterial, buildShoreMaskTexture } from '../shaders.js?v=15';
import { FLIRPostShader, createThermalManager } from './thermal.js?v=13';
import { LOBBY, ARENA, PLAYER, MATCH, CHARACTER_OPTIONS, VISUAL_TUNING } from './config.js?v=2';
import { createCharacterMesh } from './character.js?v=6';
import { createPhysicsFX } from './physics.js?v=14';
import { createAC130 } from './ac130.js?v=10';
import { createArena } from './arena.js?v=29';
import { createWorldOptimizer } from './world_opt.js?v=1';
import { createNetwork } from './network.js?v=10';
import { sfx } from './audio.js?v=12';
import { setGroundWetness } from './textures.js?v=5';
import { createWaterfrontRealism } from './realism.js?v=5';
import { buildIglaMesh, createFlareSalvoFX, createIglaMissileFX } from './igla.js?v=4';

// ===== DOM REFS =====
const container = document.getElementById('canvas-container');
const loaderEl = document.getElementById('loader');
const loaderStatus = document.getElementById('loader-status');
const progressBar = document.getElementById('progress-bar');
const suppressionOverlay = document.getElementById('suppression-overlay');
const lowHpOverlay = document.getElementById('lowhp-overlay');
const flirFlashOverlay = document.getElementById('flir-flash-overlay');
const lightningOverlay = document.getElementById('lightning-overlay');
const weatherHudPill = document.getElementById('weather-hud-pill');
const previewStage = document.getElementById('preview-stage');
const previewNickBadge = document.getElementById('preview-nick-badge');
const previewFrontBtn = document.getElementById('preview-front-btn');
const previewBackBtn = document.getElementById('preview-back-btn');
const fpsDot = document.getElementById('fps-dot');
const threatArc = document.getElementById('threat-arc');

const entryModal = document.getElementById('entry-modal');
const nickInput = document.getElementById('nick-input');
const skinSwatches = document.getElementById('skin-swatches');
const jacketSwatches = document.getElementById('jacket-swatches');
const pantsSwatches = document.getElementById('pants-swatches');
const shoeSwatches = document.getElementById('shoe-swatches');
const hairColorSwatches = document.getElementById('hair-color-swatches');
const hairStyleSelect = document.getElementById('hair-style-select');
const beardSelect = document.getElementById('beard-select');
const hatSelect = document.getElementById('hat-select');
const backpackSelect = document.getElementById('backpack-select');
const serverInput = document.getElementById('server-input');
const enterLobbyBtn = document.getElementById('enter-lobby-btn');

const lobbyHud = document.getElementById('lobby-hud');
const lobbyPlayersList = document.getElementById('lobby-players-list');
const lobbyCountEl = document.getElementById('lobby-count');
const lobbyConnBadge = document.getElementById('lobby-conn-badge');
const startMatchBtn = document.getElementById('start-match-btn');
const editCharBtn = document.getElementById('edit-char-btn');
const weatherSelect = document.getElementById('weather-select');
const copyInviteBtn = document.getElementById('copy-invite-btn');
const rolePrefSelect = document.getElementById('role-pref');

const roleBanner = document.getElementById('role-banner');
const roleBannerTitle = document.getElementById('role-banner-title');
const roleBannerSub = document.getElementById('role-banner-sub');

const survivorHud = document.getElementById('survivor-hud');
const phaseLabel = document.getElementById('phase-label');
const phaseTimer = document.getElementById('phase-timer');
const aliveCountEl = document.getElementById('alive-count');
const hpFill = document.getElementById('hp-fill');
const hpText = document.getElementById('hp-text');
const coverBadge = document.getElementById('cover-badge');
const stanceBadge = document.getElementById('stance-badge');
const interactPrompt = document.getElementById('interact-prompt');
const fuelMiniFill = document.getElementById('fuel-mini-fill');
const invSlot1 = document.getElementById('inv-slot-1');
const invSlot2 = document.getElementById('inv-slot-2');
const invIglaName = document.getElementById('inv-igla-name');
const invIglaAmmo = document.getElementById('inv-igla-ammo');
const binoOverlay = document.getElementById('bino-overlay');
const binoReadout = document.getElementById('bino-readout');
const iglaOverlay = document.getElementById('igla-overlay');
const iglaStatusEl = document.getElementById('igla-status');
const iglaLockFill = document.getElementById('igla-lock-fill');
const flareHudBtn = document.getElementById('flare-hud-btn');
const flareStatusEl = document.getElementById('flare-status');
const acHullRow = document.getElementById('ac-hull-row');
const missileWarnEl = document.getElementById('missile-warn');

const gunnerHud = document.getElementById('gunner-hud');
const flirHudLayer = document.getElementById('flir-hud-layer');
const gunnerTimerEl = document.getElementById('gunner-timer');
const gunnerFuelPct = document.getElementById('gunner-fuel-pct');
const ammo30El = document.getElementById('ammo-30');
const ammo105El = document.getElementById('ammo-105');
const wpn30Card = document.getElementById('wpn-30-card');
const wpn105Card = document.getElementById('wpn-105-card');
const gunnerVisionEl = document.getElementById('gunner-vision');
const gunnerZoomModeEl = document.getElementById('gunner-zoom-mode');
const flirFfEl = document.getElementById('flir-ff');
const flirHdgEl = document.getElementById('flir-hdg');
const flirAglEl = document.getElementById('flir-agl');
const flirRangeEl = document.getElementById('flir-range');
const gunnerCrosshair = document.getElementById('gunner-crosshair');
const flirStatusEl = document.getElementById('flir-status');
const gunnerAliveEl = document.getElementById('gunner-alive');
const hitmarkerEl = document.getElementById('hitmarker');
const reloadRingEl = document.getElementById('reload-ring');
const reloadRingFg = document.getElementById('reload-ring-fg');
const streakBannerEl = document.getElementById('streak-banner');
const spectateBannerEl = document.getElementById('spectate-banner');
const spectateNameEl = document.getElementById('spectate-name');
const acHullRowEl = document.getElementById('ac-hull-row');
const flirCoordsEl = document.getElementById('flir-coords');
const flirElvEl = document.getElementById('flir-elv');
const flirGridEl = document.getElementById('flir-grid');
const flirTofEl = document.getElementById('flir-tof');
const flirWindEl = document.getElementById('flir-wind');
const flirZuluEl = document.getElementById('flir-zulu');
const flirSubsysEl = document.getElementById('flir-subsys');
const heatBarFill = document.getElementById('heat-bar-fill');
const tabScoreboardEl = document.getElementById('tab-scoreboard');
const tabSbMetaEl = document.getElementById('tab-sb-meta');
const tabSbRowsEl = document.getElementById('tab-sb-rows');
const tabSbStatsEl = document.getElementById('tab-sb-stats');
const lobbyClockEl = document.getElementById('lobby-clock');
const lobbyConnDot = document.getElementById('lobby-conn-dot');
const fpsCounterEl = document.getElementById('fps-counter');
const compassBarEl = document.getElementById('compass-bar');
const compassTrackEl = document.getElementById('compass-track');
const compassAcMarkerEl = document.getElementById('compass-ac-marker');
const compassDegEl = document.getElementById('compass-deg');
const rainDropletsEl = document.getElementById('rain-droplets-overlay');
const settingsHeadingEl = document.getElementById('settings-heading');
const optSensEl = document.getElementById('opt-sens');
const optSensVal = document.getElementById('opt-sens-val');
const optTsensEl = document.getElementById('opt-tsens');
const optTsensVal = document.getElementById('opt-tsens-val');
const optFovEl = document.getElementById('opt-fov');
const optFovVal = document.getElementById('opt-fov-val');
const optInvertYEl = document.getElementById('opt-inverty');
const optHeadBobEl = document.getElementById('opt-headbob');
const optCompassEl = document.getElementById('opt-compass');
const optQualityEl = document.getElementById('opt-quality');
const optQualityVal = document.getElementById('opt-quality-val');
const optBloomEl = document.getElementById('opt-bloom');
const optDropletsEl = document.getElementById('opt-droplets');
const optFpsEl = document.getElementById('opt-fps');
const pointerLockHint = document.getElementById('pointer-lock-hint');
const mobileControlsEl = document.getElementById('mobile-controls');
const mobileSurvActions = document.getElementById('mobile-surv-actions');
const mobileGunnerActions = document.getElementById('mobile-gunner-actions');
const joyMoveEl = document.getElementById('joy-move');
const joyKnobEl = document.getElementById('joy-move-knob');
const mobEBtn = document.getElementById('mob-e-btn');
const mobBinoBtn = document.getElementById('mob-bino-btn');
const mobIglaFireBtn = document.getElementById('mob-igla-fire-btn');
const mobProneBtn = document.getElementById('mob-prone-btn');
const mobCrouchBtn = document.getElementById('mob-crouch-btn');
const mobJumpBtn = document.getElementById('mob-jump-btn');
const mobW30Btn = document.getElementById('mob-w30-btn');
const mobW105Btn = document.getElementById('mob-w105-btn');
const mobFlareBtn = document.getElementById('mob-flare-btn');
const mobFlirBtn = document.getElementById('mob-flir-btn');
const mobZoomBtn = document.getElementById('mob-zoom-btn');
const mobFireBtn = document.getElementById('mob-fire-btn');
const isMobileDevice = (() => {
  try {
    return window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  } catch { return false; }
})();
if (isMobileDevice) document.body.classList.add('is-mobile');
const mobileMove = { x: 0, y: 0 };
let joyPointerId = null;
let lookPointerId = null;
let lookLast = { x: 0, y: 0 };
const transitNotice = document.getElementById('transit-notice');
const transitEta = document.getElementById('transit-eta');
const transitCamName = document.getElementById('transit-cam-name');
const thermalBarFill = document.getElementById('thermal-bar-fill');

const roundEndModal = document.getElementById('round-end-modal');
const roundEndTitle = document.getElementById('round-end-title');
const roundEndSub = document.getElementById('round-end-sub');
const roundEndTimer = document.getElementById('round-end-timer');
const roundScoreboard = document.getElementById('round-scoreboard');
const killfeedEl = document.getElementById('killfeed');
const staminaFill = document.getElementById('stamina-fill');
const radarCanvas = document.getElementById('radar-canvas');
const radarCtx = radarCanvas ? radarCanvas.getContext('2d') : null;
const muteBtn = document.getElementById('mute-btn');
const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const settingsCloseBtn = document.getElementById('settings-close-btn');
const settingsDoneBtn = document.getElementById('settings-done-btn');
const settingsResetBtn = document.getElementById('settings-reset-btn');
const settingsTestBtn = document.getElementById('settings-test-btn');
const volMuteToggle = document.getElementById('vol-mute-toggle');
const volInputs = {
  master: { el: document.getElementById('vol-master'), val: document.getElementById('vol-master-val') },
  engine: { el: document.getElementById('vol-engine'), val: document.getElementById('vol-engine-val') },
  weapons: { el: document.getElementById('vol-weapons'), val: document.getElementById('vol-weapons-val') },
  ambience: { el: document.getElementById('vol-ambience'), val: document.getElementById('vol-ambience-val') },
  sfx: { el: document.getElementById('vol-sfx'), val: document.getElementById('vol-sfx-val') },
};

// ===== PROFILE =====
const savedProfile = (() => {
  try { return JSON.parse(localStorage.getItem('rize_ac130_profile') || '{}'); } catch { return {}; }
})();

const myProfile = {
  nick: savedProfile.nick || 'Oyuncu53',
  appearance: {
    skin: savedProfile.appearance?.skin || CHARACTER_OPTIONS.skins[2],
    jacket: savedProfile.appearance?.jacket || CHARACTER_OPTIONS.jackets[0],
    pants: savedProfile.appearance?.pants || CHARACTER_OPTIONS.pants[0],
    shoes: savedProfile.appearance?.shoes || CHARACTER_OPTIONS.shoes[0],
    hairColor: savedProfile.appearance?.hairColor || CHARACTER_OPTIONS.hairColors[0],
    hairStyle: savedProfile.appearance?.hairStyle || 'short',
    beard: savedProfile.appearance?.beard || 'none',
    hat: savedProfile.appearance?.hat || 'bere',
    backpack: savedProfile.appearance?.backpack || 'none',
  },
};
const saveProfile = () => localStorage.setItem('rize_ac130_profile', JSON.stringify(myProfile));

function buildSwatches(el, colors, current, onPick) {
  el.innerHTML = '';
  for (const col of colors) {
    const btn = document.createElement('button');
    btn.className = 'swatch' + (col === current ? ' active' : '');
    btn.style.background = col;
    btn.type = 'button';
    btn.addEventListener('click', () => {
      el.querySelectorAll('.swatch').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      onPick(col);
      sfx.playClick();
    });
    el.appendChild(btn);
  }
}

nickInput.value = myProfile.nick;
buildSwatches(skinSwatches, CHARACTER_OPTIONS.skins, myProfile.appearance.skin, (c) => { myProfile.appearance.skin = c; saveProfile(); applyMyPreview(); });
buildSwatches(jacketSwatches, CHARACTER_OPTIONS.jackets, myProfile.appearance.jacket, (c) => { myProfile.appearance.jacket = c; saveProfile(); applyMyPreview(); });
buildSwatches(pantsSwatches, CHARACTER_OPTIONS.pants, myProfile.appearance.pants, (c) => { myProfile.appearance.pants = c; saveProfile(); applyMyPreview(); });
if (shoeSwatches) buildSwatches(shoeSwatches, CHARACTER_OPTIONS.shoes, myProfile.appearance.shoes, (c) => { myProfile.appearance.shoes = c; saveProfile(); applyMyPreview(); });
if (hairColorSwatches) buildSwatches(hairColorSwatches, CHARACTER_OPTIONS.hairColors, myProfile.appearance.hairColor, (c) => { myProfile.appearance.hairColor = c; saveProfile(); applyMyPreview(); });
if (hairStyleSelect) {
  hairStyleSelect.innerHTML = CHARACTER_OPTIONS.hairStyles.map((h) => `<option value="${h.id}">${h.label}</option>`).join('');
  hairStyleSelect.value = myProfile.appearance.hairStyle;
  hairStyleSelect.addEventListener('change', () => { myProfile.appearance.hairStyle = hairStyleSelect.value; saveProfile(); applyMyPreview(); sfx.playClick(); });
}
if (beardSelect) {
  beardSelect.innerHTML = CHARACTER_OPTIONS.beards.map((h) => `<option value="${h.id}">${h.label}</option>`).join('');
  beardSelect.value = myProfile.appearance.beard;
  beardSelect.addEventListener('change', () => { myProfile.appearance.beard = beardSelect.value; saveProfile(); applyMyPreview(); sfx.playClick(); });
}
hatSelect.innerHTML = CHARACTER_OPTIONS.hats.map((h) => `<option value="${h.id}">${h.label}</option>`).join('');
hatSelect.value = myProfile.appearance.hat;
hatSelect.addEventListener('change', () => { myProfile.appearance.hat = hatSelect.value; saveProfile(); applyMyPreview(); sfx.playClick(); });
if (backpackSelect) {
  backpackSelect.innerHTML = CHARACTER_OPTIONS.backpacks.map((h) => `<option value="${h.id}">${h.label}</option>`).join('');
  backpackSelect.value = myProfile.appearance.backpack;
  backpackSelect.addEventListener('change', () => {
    myProfile.appearance.backpack = backpackSelect.value;
    saveProfile();
    applyMyPreview();
    setPreviewAngle(Math.PI, false); // auto-rotate to show newly equipped backpack!
    sfx.playClick();
  });
}

// ===== RENDERER, SCENE, SKY, OCEAN =====
const SHORE_BOUNDS = { minX: -65, maxX: 345, minZ: -260, maxZ: 60 };

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  failIfMajorPerformanceCaveat: false,
});
// Detect hardware GPU vs CPU/software WebGL fallback (SwiftShader / llvmpipe / Basic Render Driver)
const gpuInfo = (() => {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || 'Bilinmiyor');
    const isCpu = /swiftshader|llvmpipe|software|basic render driver|subzero/i.test(name);
    return { name, isCpu };
  } catch {
    return { name: 'WebGL', isCpu: false };
  }
})();
const _backendEl = document.getElementById('render-backend-info');
if (_backendEl) {
  _backendEl.textContent = `Render: ${gpuInfo.isCpu ? 'CPU (GPU bulunamadı)' : 'GPU'} · ${gpuInfo.name.slice(0, 48)}`;
}
console.info(`[Renderer] ${gpuInfo.isCpu ? 'CPU fallback' : 'GPU'}:`, gpuInfo.name);
renderer.setPixelRatio(gpuInfo.isCpu ? 0.85 : Math.min(window.devicePixelRatio, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false; // Manually throttled -> eliminates redundant shadow renders & reflection thrashing!
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#9ec4e5');
scene.fog = new THREE.FogExp2('#b6d0e5', 0.00105);

const skyMat = createSkyMaterial();
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(2600, 48, 24), skyMat);
skyMesh.frustumCulled = false;
scene.add(skyMesh);

const sunDir = new THREE.Vector3(0.45, 0.56, -0.52).normalize();
skyMat.uniforms.uSunDir.value.copy(sunDir);
skyMat.uniforms.uCoverage.value = 0.52;

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.015, 4500);

const renderTarget = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  type: THREE.HalfFloatType,
  samples: 0,
});
const composer = new EffectComposer(renderer, renderTarget);
composer.addPass(new RenderPass(scene, camera));
// 1/3-res bloom = crisp soft cinematic glow with ~2.2x faster post-processing fill rate!
const bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.max(1, Math.floor(window.innerWidth / 3)), Math.max(1, Math.floor(window.innerHeight / 3))), 0.12, 0.36, 1.38);
composer.addPass(bloomPass);
const flirPass = new ShaderPass(FLIRPostShader);
flirPass.enabled = false; // Skipped completely in normal TV/ground views!
composer.addPass(flirPass);
composer.addPass(new OutputPass());

// Dynamic sky IBL
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 20, 10), skyMat));
const envRT = pmrem.fromScene(envScene, 0.035);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.85;

// Lights
const hemiLight = new THREE.HemisphereLight('#bfd9f5', '#2d3b27', 0.58);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight('#ffefd0', 2.45);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 45;
const SH = 3.6;
sunLight.shadow.camera.left = -SH;
sunLight.shadow.camera.right = SH;
sunLight.shadow.camera.top = SH;
sunLight.shadow.camera.bottom = -SH;
sunLight.shadow.bias = -0.0009;
sunLight.shadow.normalBias = 0.025;
sunLight.shadow.radius = 2.2;
scene.add(sunLight);
scene.add(sunLight.target);

// Seamless Black Sea ocean (lowered to -0.008 with vertex coast clamping + real-time planar mirror!)
const WATER_Y = -0.008;
const oceanMat = createOceanMaterial(skyMat.uniforms, SHORE_BOUNDS);
const oceanGeo = new THREE.PlaneGeometry(4600, 4600, 96, 96);
oceanGeo.rotateX(-Math.PI / 2);
const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
oceanMesh.position.set(120, WATER_Y, -95);
oceanMesh.frustumCulled = false;
oceanMesh.name = 'Procedural_Black_Sea';
scene.add(oceanMesh);

// Distant horizon comes directly from REAL Rize DEM/satellite terrain exported from Blender!

// Reflection Layer 1: ONLY major coastal/horizon silhouettes render into water reflection!
const REFL_LAYER = 1;
const rzvMeshes = [];
let _lastRzvVis = null;
const lobbyMonumentGroup = new THREE.Group();
scene.add(lobbyMonumentGroup);

const reflTarget = new THREE.WebGLRenderTarget(512, 288, {
  type: THREE.HalfFloatType,
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  depthBuffer: true,
});
const reflClearColor = new THREE.Color(0x000000);
const reflPrevClear = new THREE.Color();
const reflCamera = new THREE.PerspectiveCamera();
reflCamera.layers.set(REFL_LAYER);
const reflLookDir = new THREE.Vector3();
const reflLookPt = new THREE.Vector3();
const reflMatrix = new THREE.Matrix4();
oceanMat.uniforms.uReflMap.value = reflTarget.texture;
oceanMat.uniforms.uHasReflMap.value = 1.0;
let reflFrame = 0;
let radarAccum = 0;

// ===== GAME SUBSYSTEMS =====
const physics = createPhysicsFX(scene);
const arena = createArena(scene, physics);
const worldOpt = createWorldOptimizer();
const waterfront = createWaterfrontRealism(scene);
const ac130 = createAC130(scene);

const playerMeshes = new Map();
const thermalMgr = createThermalManager(scene, playerMeshes);

// ===== 9K38 IGLA AA LAUNCHER, ANGEL-WING FLARES & INVENTORY =====
scene.add(camera);
const flareFX = createFlareSalvoFX(scene);
const iglaMissiles = createIglaMissileFX(scene, physics);

const iglaPickupGroup = new THREE.Group();
const iglaPickupModel = buildIglaMesh(0.068);
iglaPickupModel.rotation.set(0.18, 0, 0.25);
iglaPickupGroup.add(iglaPickupModel);
iglaPickupGroup.visible = false;
scene.add(iglaPickupGroup);
// Persistent light kept visible=true permanently (controlled via intensity -> zero shader recompilation!)
const iglaPickupLight = new THREE.PointLight('#facc15', 0, 0.28, 0);
iglaPickupLight.userData._thermalSkip = true;
scene.add(iglaPickupLight);

const iglaViewmodel = buildIglaMesh(0.085);
iglaViewmodel.position.set(0.042, -0.028, -0.065);
iglaViewmodel.rotation.set(0.04, 0.06, -0.04);
iglaViewmodel.visible = false;
iglaViewmodel.userData._thermalSkip = true;
camera.add(iglaViewmodel);

let survActiveSlot = 1; // 1 = Dürbün, 2 = 9K38 İgla
let binoActive = false;
let iglaLockTime = 0;
let iglaLocked = false;
let iglaLosClear = true;
let iglaLosTimer = 0;
let missileWarnTimer = 0;
const _camFwdScratch = new THREE.Vector3();
const _toACScratch = new THREE.Vector3();

function isAliveSurvivor() {
  const me = gameState.players.find((p) => p.id === gameState.myId);
  return Boolean(me && me.alive && me.role === 'survivor');
}
function iHoldIgla() {
  return Boolean(isAliveSurvivor() && gameState.igla && gameState.igla.holderId === gameState.myId && gameState.igla.ammo > 0);
}
function selectSurvSlot(slot) {
  if (slot === 2 && !iHoldIgla()) return;
  survActiveSlot = slot;
  if (slot !== 1) binoActive = false;
  if (slot !== 2) { iglaLockTime = 0; iglaLocked = false; }
  sfx.playClick();
  updateInventoryUI();
}
function updateInventoryUI() {
  if (!invSlot1 || !invSlot2) return;
  const hasIgla = iHoldIgla();
  if (!hasIgla && survActiveSlot === 2) survActiveSlot = 1;
  invSlot1.classList.toggle('active', survActiveSlot === 1);
  invSlot2.classList.toggle('active', survActiveSlot === 2 && hasIgla);
  invSlot2.classList.toggle('empty', !hasIgla);
  if (invIglaName) invIglaName.textContent = hasIgla ? '9K38 İgla' : 'Boş';
  if (invIglaAmmo) {
    invIglaAmmo.textContent = hasIgla ? String(gameState.igla.ammo) : '';
    invIglaAmmo.classList.toggle('hidden', !hasIgla);
  }
}
if (invSlot1) invSlot1.addEventListener('click', () => selectSurvSlot(1));
if (invSlot2) invSlot2.addEventListener('click', () => selectSurvSlot(2));
if (flareHudBtn) flareHudBtn.addEventListener('click', () => {
  if (gameState.phase === 'ACTIVE_COMBAT' && isMyRole('gunner') && (gameState.flareCooldown || 0) <= 0) {
    sfx.unlock(); net.sendFlareDeploy();
  }
});

// Dedicated Live 3D Character Studio Preview on the open right side of #entry-overlay!
const previewChar = createCharacterMesh(myProfile.nick, myProfile.appearance);
const PREVIEW_POS = new THREE.Vector3(LOBBY.center.x, LOBBY.floorY, -19.99);
previewChar.group.position.copy(PREVIEW_POS);
previewChar.getLabelSprite().visible = false;
scene.add(previewChar.group);

// Subtle studio key light (decay=0 so close-range character preview never blows out!)
const entryFillLight = new THREE.PointLight('#fff4e4', 0.72, 0.65, 0);
entryFillLight.position.set(PREVIEW_POS.x + 0.05, PREVIEW_POS.y + 0.06, PREVIEW_POS.z - 0.09);
entryFillLight.userData._thermalSkip = true;
scene.add(entryFillLight);

let previewYaw = -0.32;
let previewTargetYaw = -0.32;
let previewDragging = false;
let previewDragX = 0;
let previewIdleTime = 0;
let previewBounce = 0;
let lightningFlash = 0;
let nextLightningTimer = 5.5 + Math.random() * 6.0;
const WEATHER_LABELS = {
  day: '☀️ Öğle', sunset: '🌇 Gün Batımı', cloudy: '☁️ Bulutlu',
  rain: '🌧️ Yağmurlu', storm: '⛈️ Fırtına', fog: '🌫️ Sisli', night: '🌙 Gece',
};

function setPreviewAngle(yawRad, isFront) {
  previewTargetYaw = yawRad;
  previewIdleTime = 0;
  if (previewFrontBtn) previewFrontBtn.classList.toggle('active', isFront);
  if (previewBackBtn) previewBackBtn.classList.toggle('active', !isFront);
}
if (previewFrontBtn) previewFrontBtn.addEventListener('click', () => { sfx.playClick(); setPreviewAngle(0.0, true); });
if (previewBackBtn) previewBackBtn.addEventListener('click', () => { sfx.playClick(); setPreviewAngle(Math.PI, false); });
if (previewNickBadge) previewNickBadge.textContent = myProfile.nick;
nickInput.addEventListener('input', () => {
  const n = nickInput.value.trim() || 'Oyuncu53';
  if (previewNickBadge) previewNickBadge.textContent = n;
});
if (previewStage) {
  previewStage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.preview-footer')) return;
    previewDragging = true;
    previewDragX = e.clientX;
    previewIdleTime = 0;
  });
  window.addEventListener('pointermove', (e) => {
    if (!previewDragging || !inEntryScreen) return;
    const dx = e.clientX - previewDragX;
    previewDragX = e.clientX;
    previewTargetYaw += dx * 0.012;
    previewIdleTime = 0;
  });
  window.addEventListener('pointerup', () => { previewDragging = false; });
}

const aimGroundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ARENA.floorY);
const raycaster = new THREE.Raycaster();
const centerNDC = new THREE.Vector2(0, 0);

let gameState = {
  phase: 'LOBBY', timer: 0, hostId: 'local_player', gunnerId: null, weather: 'day',
  fuel: MATCH.fuelDurationSec, fuelMax: MATCH.fuelDurationSec,
  ammo: { '30mm': MATCH.weapons['30mm'].ammo, '105mm': MATCH.weapons['105mm'].ammo },
  winner: null, roundNum: 0, players: [], myId: 'local_player', online: false,
};

let inEntryScreen = true;
let myPos = new THREE.Vector3(LOBBY.spawns[0].x, LOBBY.floorY, LOBBY.spawns[0].z);
let myVelY = 0, myGrounded = true;
let myYaw = Math.PI, camYaw = Math.PI, camPitch = 0.28;
let screenShake = 0;
let overheadSway = 0;
let suppression = 0;
let stamina = 1.0;
let myProne = false;
let myCrouchToggle = false;
let leanVal = 0;
let transitElapsed = 0; // TRUE 60 FPS continuous transit clock (eliminates 10 Hz teleporting!)
const radarPings = [];
const prevAliveMap = new Map();
const crushedIds = new Set();
let killStreak = 0;
let lastKillAt = 0;
let streakTimer = 0;
let spectateIdx = 0;
let landingDip = 0;
let strafeRoll = 0;
let fpsAccum = 0, fpsFrames = 0;
let lobbyClockTimer = 0;
let barrelHeat = 0; // 0..1 for 30mm autocannon realistic thermal build-up
let lrfActive = false;
let seagullCallTimer = 14 + Math.random() * 14;
const matchStats = { distM: 0, shots: 0, hits: 0, doors: 0, collapses: 0 };

// ===== REALISTIC WATERFRONT PROPS & COASTAL SEAGULLS (ZERO fake steam/fantasy motes!) =====
let lobbyCamBlend = 1.0;
const _lastEntryCamPos = new THREE.Vector3();

// 1. Articulated gliding Black Sea seagulls circling naturally above the harbor
const seagullGroup = new THREE.Group();
seagullGroup.userData._thermalSkip = true;
scene.add(seagullGroup);
const gullBodyMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.72 });
const gullWingMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.74, side: THREE.DoubleSide });
const gullTipMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.76, side: THREE.DoubleSide });
const gulls = [];
for (let i = 0; i < 8; i++) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.022, 4, 6), gullBodyMat);
  body.rotation.x = Math.PI / 2;
  g.add(body);
  const wL = new THREE.Group();
  const wLIn = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.011), gullWingMat);
  wLIn.rotation.x = -Math.PI / 2; wLIn.position.x = -0.018;
  const wLTip = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.007), gullTipMat);
  wLTip.rotation.x = -Math.PI / 2; wLTip.position.set(-0.043, -0.001, 0.002); wLTip.rotation.z = 0.22;
  wL.add(wLIn, wLTip);
  const wR = new THREE.Group();
  const wRIn = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.011), gullWingMat);
  wRIn.rotation.x = -Math.PI / 2; wRIn.position.x = 0.018;
  const wRTip = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.007), gullTipMat);
  wRTip.rotation.x = -Math.PI / 2; wRTip.position.set(0.043, -0.001, 0.002); wRTip.rotation.z = -0.22;
  wR.add(wRIn, wRTip);
  g.add(wL, wR);
  const sc = 0.85 + Math.random() * 0.5;
  g.scale.setScalar(sc);
  seagullGroup.add(g);
  gulls.push({
    group: g, wL, wR,
    angle: (i / 8) * Math.PI * 2 + Math.random() * 0.4,
    radius: 0.78 + Math.random() * 1.4,
    height: LOBBY.floorY + 0.62 + Math.random() * 0.52,
    speed: 0.19 + Math.random() * 0.13,
    flapPhase: Math.random() * Math.PI * 2,
    flapSpeed: 3.3 + Math.random() * 2.0,
  });
}

// 2. Authentic cast-iron maritime mooring bollards along the Rize Çay Bardağı terrace edge
const bollardMat = new THREE.MeshStandardMaterial({ color: '#272b30', roughness: 0.62, metalness: 0.68 });
for (const bx of [-4.28, -4.02, -3.78, -3.52]) {
  const bGroup = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.004, 12), bollardMat);
  base.position.y = 0.002;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.0075, 0.019, 10), bollardMat);
  post.position.y = 0.012; post.castShadow = true;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.007, 0.004, 10), bollardMat);
  cap.position.y = 0.022;
  bGroup.add(base, post, cap);
  bGroup.position.set(bx, LOBBY.floorY, -20.08);
  bGroup.updateMatrix();
  bGroup.matrixAutoUpdate = false;
  lobbyMonumentGroup.add(bGroup);
}

// 3. Distant coastal harbor navigation beacons (emissive MeshStandardMaterial so ACES + Bloom react organically!)
const beaconRed = new THREE.Mesh(
  new THREE.SphereGeometry(0.042, 10, 8),
  new THREE.MeshStandardMaterial({ color: '#ff3b30', emissive: '#ff3b30', emissiveIntensity: 2.6, roughness: 0.25 })
);
beaconRed.position.set(-10.5, 0.16, -24.5);
const beaconGreen = new THREE.Mesh(
  new THREE.SphereGeometry(0.042, 10, 8),
  new THREE.MeshStandardMaterial({ color: '#34d399', emissive: '#34d399', emissiveIntensity: 2.4, roughness: 0.25 })
);
beaconGreen.position.set(-2.2, 0.16, -22.5);
beaconRed.userData._thermalSkip = true;
beaconGreen.userData._thermalSkip = true;
scene.add(beaconRed, beaconGreen);

// Gunner 3D blast-radius ground ring indicator (razor-thin even in NARO zoom!)
const blastRingGeo = new THREE.RingGeometry(0.985, 1.0, 64);
blastRingGeo.rotateX(-Math.PI / 2);
const blastRing = new THREE.Mesh(
  blastRingGeo,
  new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthTest: false })
);
blastRing.visible = false;
blastRing.renderOrder = 20;
blastRing.userData._thermalSkip = true;
scene.add(blastRing);

function pushKillfeed(text) {
  const el = document.createElement('div');
  el.className = 'kf-item';
  el.innerHTML = text;
  killfeedEl.prepend(el);
  while (killfeedEl.children.length > 4) killfeedEl.lastChild.remove();
  setTimeout(() => el.remove(), 5500);
}

// Gunner gimbal state (camera rotates smoothly to track cursor, ZERO wing clipping!)
let activeWeapon = '30mm';
let weaponCooldown = 0;
let thermalMode = 'whitehot'; // Single authentic FLIR thermal mode: 'whitehot' | 'color'
let thermalCharge = 1.0;
let thermalCooldown = 0;
let transitCamIdx = 0;
let manualTransitCam = false;
let gunnerZoomLevel = 0; // 0 WIDE, 1 MED, 2 NARO
const zoomFovs = [44, 24, 12];
const zoomLabels = ['WIDE', 'MED', 'NARO'];
let gunnerLookTarget = new THREE.Vector3(ARENA.center.x, ARENA.floorY, ARENA.center.z);
let gunnerAimOffset = new THREE.Vector2(0, 0); // mouse-controlled smooth slew offset on plaza
let gunnerAimPoint = new THREE.Vector3(ARENA.center.x, ARENA.floorY, ARENA.center.z);
let firingHeld = false;
let hitmarkerTimer = 0;
let hitmarkerKill = false;
let stepAccum = 0;
let reticleRecoil = 0;
let flirFlash = 0;
let flirJitter = 0;
let hitStopTimer = 0;
let gunshipPunchFov = 0;
let currentWeather = 'day';
let lastSentPose = { x: 999, y: 999, z: 999, rotY: 999, crouch: false, prone: false, speed: 0 };
const ndcMouse = new THREE.Vector2(0, 0);

// Weather & Time-of-Day presets (synced authoritatively by lobby host!)
const WEATHER_PRESETS = {
  day: {
    sunDir: [0.45, 0.56, -0.52], sunColor: '#ffefd0', sunIntensity: 2.45,
    hemiSky: '#bfd9f5', hemiGround: '#2d3b27', hemiIntensity: 0.58,
    fogColor: '#b6d0e5', fogDensity: 0.00105, bgColor: '#9ec4e5',
    exposure: 0.96, coverage: 0.52, overcast: 0.0, night: 0.0,
    waveScale: 1.0, rainLevel: 0.0, nightBoost: 0.0, envIntensity: 0.85, bloomStrength: 0.14,
  },
  sunset: {
    sunDir: [0.76, 0.14, -0.63], sunColor: '#ffb375', sunIntensity: 2.05,
    hemiSky: '#f5b48e', hemiGround: '#2b211c', hemiIntensity: 0.48,
    fogColor: '#cfa08b', fogDensity: 0.00118, bgColor: '#c29182',
    exposure: 1.05, coverage: 0.58, overcast: 0.08, night: 0.0,
    waveScale: 0.95, rainLevel: 0.0, nightBoost: 0.35, envIntensity: 0.72, bloomStrength: 0.20,
  },
  cloudy: {
    sunDir: [0.32, 0.62, -0.45], sunColor: '#d0dae4', sunIntensity: 0.92,
    hemiSky: '#98a6b5', hemiGround: '#283029', hemiIntensity: 0.65,
    fogColor: '#98a5b1', fogDensity: 0.014, bgColor: '#7b8894',
    exposure: 0.96, coverage: 0.90, overcast: 0.82, night: 0.0,
    waveScale: 1.05, rainLevel: 0.0, nightBoost: 0.20, envIntensity: 0.50, bloomStrength: 0.10,
  },
  rain: {
    sunDir: [0.25, 0.50, -0.40], sunColor: '#9cb0c4', sunIntensity: 0.52,
    hemiSky: '#68798a', hemiGround: '#1b2220', hemiIntensity: 0.54,
    fogColor: '#667685', fogDensity: 0.042, bgColor: '#50606e',
    exposure: 0.94, coverage: 0.96, overcast: 0.94, night: 0.0,
    waveScale: 1.28, rainLevel: 0.68, windLevel: 0.14, nightBoost: 0.55, envIntensity: 0.36, bloomStrength: 0.12,
  },
  storm: {
    sunDir: [0.18, 0.42, -0.45], sunColor: '#768ca6', sunIntensity: 0.28,
    hemiSky: '#3b4b5c', hemiGround: '#111619', hemiIntensity: 0.36,
    fogColor: '#364352', fogDensity: 0.068, bgColor: '#25303b',
    exposure: 0.96, coverage: 1.0, overcast: 1.0, night: 0.0,
    waveScale: 2.15, rainLevel: 1.0, windLevel: 1.0, nightBoost: 0.85, envIntensity: 0.22, bloomStrength: 0.16,
  },
  fog: {
    sunDir: [0.35, 0.48, -0.50], sunColor: '#dce3e8', sunIntensity: 0.62,
    hemiSky: '#bfc8cf', hemiGround: '#3d4540', hemiIntensity: 0.72,
    fogColor: '#bac3c9', fogDensity: 0.145, bgColor: '#aeb7be',
    exposure: 0.95, coverage: 0.88, overcast: 0.80, night: 0.0,
    waveScale: 0.68, rainLevel: 0.0, nightBoost: 0.35, envIntensity: 0.42, bloomStrength: 0.10,
  },
  night: {
    sunDir: [-0.42, 0.38, -0.62], sunColor: '#8fb4f0', sunIntensity: 0.28,
    hemiSky: '#1b2c4e', hemiGround: '#0a0f18', hemiIntensity: 0.22,
    fogColor: '#0b1322', fogDensity: 0.028, bgColor: '#060c18',
    exposure: 0.92, coverage: 0.36, overcast: 0.0, night: 1.0,
    waveScale: 0.85, rainLevel: 0.0, nightBoost: 0.95, envIntensity: 0.16, bloomStrength: 0.13,
  },
};

// Lightweight 3D falling rain streaks (wraps smoothly around camera, zero GC per frame!)
const RAIN_COUNT = 960;
const RAIN_SPAN_XZ = 3.2;
const RAIN_SPAN_Y = 2.0;
const rainPositions = new Float32Array(RAIN_COUNT * 6);
const rainDrops = new Float32Array(RAIN_COUNT * 4); // x, y, z, speed
for (let i = 0; i < RAIN_COUNT; i++) {
  rainDrops[i * 4 + 0] = (Math.random() - 0.5) * RAIN_SPAN_XZ;
  rainDrops[i * 4 + 1] = Math.random() * RAIN_SPAN_Y;
  rainDrops[i * 4 + 2] = (Math.random() - 0.5) * RAIN_SPAN_XZ;
  rainDrops[i * 4 + 3] = 3.6 + Math.random() * 2.2;
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
const rainMat = new THREE.LineBasicMaterial({
  color: '#dcebf7', transparent: true, opacity: 0.52, depthWrite: false, fog: true,
});
const rainLines = new THREE.LineSegments(rainGeo, rainMat);
rainLines.frustumCulled = false;
rainLines.visible = false;
rainLines.userData._thermalSkip = true;
scene.add(rainLines);

function updateRain(dt, active, isStorm = false) {
  const show = active && !thermalMgr.isActive();
  rainLines.visible = show;
  if (!show) return;
  rainMat.opacity = (isStorm ? 0.66 : 0.40) * VISUAL_TUNING.RAIN_INTENSITY;
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  const halfXZ = RAIN_SPAN_XZ * 0.5;
  const posAttr = rainGeo.attributes.position;
  const arr = posAttr.array;
  const streakLen = isStorm ? 0.14 : 0.085;
  const windX = isStorm ? 0.068 : 0.012;
  const spdMul = isStorm ? 1.55 : 1.0;
  const driftRate = isStorm ? 0.68 : 0.12;
  for (let i = 0; i < RAIN_COUNT; i++) {
    let rx = rainDrops[i * 4 + 0];
    let ry = rainDrops[i * 4 + 1];
    let rz = rainDrops[i * 4 + 2];
    const spd = rainDrops[i * 4 + 3] * spdMul;
    ry -= spd * dt;
    rx += spd * dt * driftRate;
    if (ry < cy - 0.55 || ry > cy + RAIN_SPAN_Y) {
      ry = cy + RAIN_SPAN_Y * (0.55 + Math.random() * 0.45);
      rx = cx + (Math.random() - 0.5) * RAIN_SPAN_XZ;
      rz = cz + (Math.random() - 0.5) * RAIN_SPAN_XZ;
    } else {
      if (rx < cx - halfXZ) rx += RAIN_SPAN_XZ;
      else if (rx > cx + halfXZ) rx -= RAIN_SPAN_XZ;
      if (rz < cz - halfXZ) rz += RAIN_SPAN_XZ;
      else if (rz > cz + halfXZ) rz -= RAIN_SPAN_XZ;
    }
    rainDrops[i * 4 + 0] = rx;
    rainDrops[i * 4 + 1] = ry;
    rainDrops[i * 4 + 2] = rz;
    const j = i * 6;
    arr[j] = rx; arr[j + 1] = ry; arr[j + 2] = rz;
    arr[j + 3] = rx - windX; arr[j + 4] = ry + streakLen; arr[j + 5] = rz;
  }
  posAttr.needsUpdate = true;
}

function applyMyPreview() {
  if (previewChar) {
    previewChar.setAppearance(myProfile.appearance);
    previewBounce = 1.0;
  }
  if (previewNickBadge) previewNickBadge.textContent = myProfile.nick;
  const me = playerMeshes.get(gameState.myId);
  if (me) {
    me.setAppearance(myProfile.appearance);
    if (me._nick !== myProfile.nick) { me.setNick(myProfile.nick); me._nick = myProfile.nick; }
  }
  net.updateProfile(myProfile.nick, myProfile.appearance);
}

// ===== NETWORK =====
let prevPhase = 'LOBBY';
const remoteTargets = new Map();
const net = createNetwork({
  onConnectionChange: ({ label }) => { lobbyConnBadge.textContent = label; },
  onDoorToggle: (data) => {
    if (data?.doorId && arena.setDoorState) arena.setDoorState(data.doorId, data.open);
  },
  onFlareSalvo: () => {
    flareFX.trigger(ac130.root);
    if (thermalMgr.isActive()) {
      flirJitter = Math.max(flirJitter, 0.55);
      flirFlash = Math.max(flirFlash, 0.42);
    }
    sfx.playFlareSalvo();
    pushKillfeed(`✨ <strong>AC-130J</strong> FLARE SALVO`);
  },
  onIglaLaunch: (data) => {
    sfx.playIglaLaunch();
    if (isMyRole('gunner')) {
      sfx.playMissileWarning();
      missileWarnTimer = 3.2;
    }
    pushKillfeed(`🚀 <strong>9K38 İGLA</strong> ATEŞLENDİ!`);
    const origin = data.origin || { x: myPos.x, y: myPos.y + 0.03, z: myPos.z };
    iglaMissiles.launch(origin, ac130.root, Boolean(data.decoyed), (res) => {
      if (res.blocked) {
        sfx.play105mm();
        pushKillfeed(`🚀 <strong>İGLA</strong> binaya çarptı!`);
        if (data.shooterId === gameState.myId) net.sendIglaResolve(false);
      } else if (res.decoyed) {
        pushKillfeed(`✨ Füze <strong>FLARE</strong> tarafından şaşırtıldı!`);
        if (data.shooterId === gameState.myId) net.sendIglaResolve(false);
      } else if (data.shooterId === gameState.myId) {
        net.sendIglaResolve(true);
      }
      if (isMyRole('gunner') && !res.decoyed && !res.blocked) {
        screenShake = Math.max(screenShake, 1.4);
      }
    });
  },
  onIglaDropped: (data) => {
    pushKillfeed(`🚀 <strong>9K38 İGLA</strong> yere düştü! (${data.ammo} Füze)`);
  },
  onIglaHit: (data) => {
    physics.spawnExplosion(ac130.root.position.clone(), 0.72, true);
    sfx.play105mm();
    screenShake = Math.max(screenShake, isMyRole('gunner') ? 2.1 : 0.75);
    if (isMyRole('gunner')) {
      hitStopTimer = 0.05;
      flirJitter = Math.max(flirJitter, 0.85);
      flirFlash = Math.max(flirFlash, 0.55);
    }
    pushKillfeed(`💥 <strong>AC-130J İSABET ALDI!</strong> (Gövde ${data.ac130Hp}/3)`);
  },
  onResetArena: () => {
    arena.resetArena();
    physics.clearRound();
    iglaMissiles.clearAll();
    ac130.resetOnRunway();
    crushedIds.clear();
    suppression = 0;
    binoActive = false;
    survActiveSlot = 1;
    iglaLockTime = 0;
    iglaLocked = false;
    missileWarnTimer = 0;
  },
  onState: (st) => {
    const phaseChanged = st.phase !== prevPhase;
    prevPhase = st.phase;
    gameState = st;

    // Reset map cleanly for ALL online clients whenever a new round starts or returns to lobby!
    if (st.online && phaseChanged && (st.phase === 'ROLE_REVEAL' || st.phase === 'LOBBY')) {
      arena.resetArena();
      physics.clearRound();
      iglaMissiles.clearAll();
      ac130.resetOnRunway();
      crushedIds.clear();
      suppression = 0;
      binoActive = false;
      survActiveSlot = 1;
      iglaLockTime = 0;
      iglaLocked = false;
      missileWarnTimer = 0;
    }

    const seen = new Set();
    for (const p of st.players) {
      seen.add(p.id);
      let ch = playerMeshes.get(p.id);
      if (!ch) {
        ch = createCharacterMesh(p.nick, p.appearance);
        ch._nick = p.nick;
        ch.group.position.set(p.x, p.y, p.z);
        ch.group.rotation.y = p.rotY || 0;
        scene.add(ch.group);
        playerMeshes.set(p.id, ch);
      } else {
        ch.setAppearance(p.appearance);
        if (ch._nick !== p.nick) { ch.setNick(p.nick); ch._nick = p.nick; }
      }
      ch.setAlive(p.alive && !(st.phase !== 'LOBBY' && st.phase !== 'ROUND_END' && p.role === 'gunner'));
      if (thermalMgr.isActive()) {
        thermalMgr.ensureHumanHot(ch);
      }
      // NEVER show survivor nameplates to the AC-130 gunner (neither TV nor Thermal!)
      const hideTags = isMyRole('gunner') && (st.phase === 'HIDE_AND_TAKEOFF' || st.phase === 'ACTIVE_COMBAT');
      ch.getLabelSprite().visible = p.alive && !thermalMgr.isActive() && !hideTags && !(p.id === st.myId && !isMyRole('gunner') && (st.phase === 'HIDE_AND_TAKEOFF' || st.phase === 'ACTIVE_COMBAT'));
      if (p.id !== st.myId) {
        remoteTargets.set(p.id, { x: p.x, y: p.y, z: p.z, rotY: p.rotY || 0 });
      }
    }
    for (const [id, ch] of playerMeshes.entries()) {
      if (!seen.has(id)) {
        scene.remove(ch.group);
        if (ch.dispose) ch.dispose();
        playerMeshes.delete(id);
        remoteTargets.delete(id);
      }
    }

    // Detect fresh eliminations for live Killfeed + audio confirm!
    for (const p of st.players) {
      const wasAlive = prevAliveMap.get(p.id);
      if (wasAlive === true && p.alive === false && st.phase === 'ACTIVE_COMBAT') {
        const tag = crushedIds.has(p.id) ? ' [ÇÖKME]' : '';
        pushKillfeed(`<strong>AC-130J</strong>${tag} ✕ ${p.nick}`);
        crushedIds.delete(p.id);
        if (isMyRole('gunner')) {
          sfx.playKillConfirm();
          hitmarkerTimer = 0.42;
          hitmarkerKill = true;
          const nowS = performance.now() * 0.001;
          killStreak = (nowS - lastKillAt <= 7.0) ? (killStreak + 1) : 1;
          lastKillAt = nowS;
          if (killStreak >= 2 && streakBannerEl) {
            const labels = { 2: 'ÇİFT İMHA!', 3: 'ÜÇLÜ İMHA!', 4: 'KATLİAM!' };
            streakBannerEl.textContent = labels[killStreak] || 'HAVA HÂKİMİYETİ!';
            streakBannerEl.classList.remove('hidden');
            streakBannerEl.style.animation = 'none';
            void streakBannerEl.offsetWidth;
            streakBannerEl.style.animation = '';
            streakTimer = 2.6;
          }
        } else if (p.id === gameState.myId) sfx.playDamageHit();
      }
      prevAliveMap.set(p.id, p.alive);
    }

    if (phaseChanged) handlePhaseTransition(st.phase);
    if (st.weather && WEATHER_PRESETS[st.weather] && st.weather !== currentWeather) {
      applyWeather(st.weather);
    }
    if (st.phase === 'LOBBY') {
      const rosterKey = st.hostId + '|' + st.players.map((p) => p.id + p.nick + (p.appearance?.jacket || '')).join(',');
      if (rosterKey !== _lastRosterKey) { _lastRosterKey = rosterKey; renderLobbyList(); }
    }
    if (phaseChanged) updateHUD();
  },
  onShot: (data) => {
    const wDef = MATCH.weapons[data.weapon];
    const start = new THREE.Vector3(data.origin.x, data.origin.y, data.origin.z);
    const end = new THREE.Vector3(data.target.x, data.target.y, data.target.z);
    const isHeavy = data.weapon === '105mm';

    if (isHeavy) sfx.play105mm();
    else sfx.play30mm();
    if (physics.spawnMuzzleFlash) physics.spawnMuzzleFlash(start, isHeavy);

    const distToEnd = myPos.distanceTo(end);
    // Survivors hear chilling incoming shell whistle before detonation!
    if (!isMyRole('gunner') && distToEnd < 2.2) {
      sfx.playShellWhistle(isHeavy ? 0.42 : 0.20, isHeavy);
    }

    if (isMyRole('gunner')) {
      screenShake = Math.max(screenShake, isHeavy ? 0.52 : 0.14);
      reticleRecoil = Math.min(0.45, reticleRecoil + (isHeavy ? 0.34 : 0.08));
      gunshipPunchFov = Math.min(2.4, gunshipPunchFov + (isHeavy ? 1.85 : 0.42));
      if (isHeavy && thermalMgr.isActive()) {
        flirFlash = Math.max(flirFlash, 0.34);
        flirJitter = Math.max(flirJitter, 0.32);
      }
    }

    physics.spawnTracer(start, end, wDef.projectileSpeed, isHeavy, () => {
      const blastPower = isHeavy ? 1.5 : 0.58;
      sfx.playExplosion(blastPower);
      physics.spawnExplosion(end, wDef.blastRadius, isHeavy);
      radarPings.push({ x: end.x, z: end.z, age: 0, heavy: isHeavy });
      if (isHeavy && isMyRole('gunner')) {
        hitStopTimer = Math.max(hitStopTimer, 0.042);
        if (thermalMgr.isActive()) {
          flirJitter = Math.max(flirJitter, 0.48);
          flirFlash = Math.max(flirFlash, 0.38);
        }
      }

      // Damage realistic parked Rize vehicles & street props -> secondary blast (no vehicle killfeed spam!)
      const destroyedProps = waterfront.applyBlastToProps(end, wDef.blastRadius, wDef.damage);
      for (const dp of destroyedProps) {
        if (dp.kind === 'vehicle') {
          physics.spawnExplosion(new THREE.Vector3(dp.x, dp.y + 0.018, dp.z), 0.34, true);
          sfx.playExplosion(1.15);
          screenShake = Math.max(screenShake, isMyRole('gunner') ? 0.45 : 0.55);
        }
      }

      if (!isMyRole('gunner')) {
        const proximity = Math.max(0, 1 - distToEnd / (isHeavy ? 1.75 : 0.95));
        screenShake = Math.max(screenShake, proximity * (isHeavy ? 0.95 : 0.35));
        suppression = Math.min(1.0, suppression + proximity * (isHeavy ? 0.92 : 0.42));
        if (isHeavy && proximity > 0.45) sfx.playTinnitus(proximity);
      }

      if (data.shooterId === gameState.myId || (!gameState.online && data.shooterId === gameState.gunnerId)) {
        const { destroyedIds, collapsedBuildings } = arena.applyBlast(end, wDef.blastRadius, wDef.damage, wDef.impulse);
        const hits = [];
        const bStates = arena.getBuildingStates();

        if (collapsedBuildings.length > 0) {
          sfx.playBuildingCollapse();
          sfx.playExplosion(1.65);
          screenShake = Math.max(screenShake, 1.0);
          for (const bId of collapsedBuildings) {
            const b = bStates[bId];
            if (!b) continue;
            if (b.named) pushKillfeed(`🏚️ <strong>${b.label}</strong> ÇÖKTÜ!`);
            if (!isMyRole('gunner')) suppression = Math.max(suppression, b.named ? 1.0 : 0.65);
          }
        }

        for (const p of gameState.players) {
          if (p.role !== 'survivor' || !p.alive) continue;
          const pPos = p.id === gameState.myId ? myPos : new THREE.Vector3(p.x, p.y, p.z);

          // Instant crush elimination for ANYONE caught inside a newly collapsed building!
          let crushed = false;
          for (const bId of collapsedBuildings) {
            const b = bStates[bId];
            if (b && Math.abs(pPos.x - b.cx) < b.hw && Math.abs(pPos.z - b.cz) < b.hd) {
              hits.push({ id: p.id, damage: 999, cause: 'collapse' });
              crushedIds.add(p.id);
              crushed = true;
              break;
            }
          }
          if (crushed) continue;

          const d = pPos.distanceTo(end);
          if (d <= wDef.blastRadius) {
            const covered = arena.hasOverheadCover(pPos);
            const coverMult = covered ? (isHeavy ? 0.55 : 0.20) : 1.0;
            const falloff = Math.max(0.25, 1 - d / wDef.blastRadius);
            const dmg = Math.round(wDef.damage * falloff * coverMult);
            if (dmg > 0) hits.push({ id: p.id, damage: dmg });
          }
        }
        if (hits.length > 0 && isMyRole('gunner')) {
          matchStats.hits += hits.length;
          if (hitmarkerTimer <= 0) hitmarkerKill = false;
          hitmarkerTimer = Math.max(hitmarkerTimer, 0.28);
        }
        net.reportImpact(data.weapon, { x: end.x, y: end.y, z: end.z }, destroyedIds, hits, collapsedBuildings);
      }
    });
  },
  onImpact: (data) => {
    const pos = new THREE.Vector3(data.pos.x, data.pos.y, data.pos.z);
    const wDef = MATCH.weapons[data.weapon];
    if (Array.isArray(data.crushedIds)) {
      for (const id of data.crushedIds) crushedIds.add(id);
    }
    if (data.destroyedIds?.length || data.collapsedBuildings?.length) {
      arena.destroyByIds(data.destroyedIds, pos, wDef.impulse, data.collapsedBuildings || []);
      if (data.collapsedBuildings?.length) {
        matchStats.collapses += data.collapsedBuildings.length;
        sfx.playBuildingCollapse();
        sfx.playExplosion(1.65);
        screenShake = Math.max(screenShake, 0.95);
        const bStates = arena.getBuildingStates();
        for (const bId of data.collapsedBuildings) {
          const b = bStates[bId];
          if (b) pushKillfeed(`🏚️ <strong>${b.label}</strong> ÇÖKTÜ!`);
        }
      }
    }
  },
});

function isMyRole(role) {
  const me = gameState.players.find((p) => p.id === gameState.myId);
  return me && me.role === role;
}

let _lastRosterKey = '';
let _lastHullHtml = '';
let _lastGridHtml = '';
let _lastSubsysHtml = '';

function setThermalVisuals(mode) {
  const isThermal = mode === 'whitehot';
  thermalMgr.setEnabled(isThermal);
  if (physics.setThermalMode) physics.setThermalMode(isThermal);
  // Subtle cool-gray atmospheric haze keeps distant hills layered like real TADS FLIR!
  const wp = WEATHER_PRESETS[currentWeather] || WEATHER_PRESETS.day;
  scene.fog.density = isThermal ? 0.00045 : wp.fogDensity;
  scene.fog.color.set(isThermal ? '#565d63' : wp.fogColor);
  scene.background.set(isThermal ? '#444a50' : wp.bgColor);
  if (isThermal) rainLines.visible = false;
  flirPass.enabled = isThermal;
  flirPass.uniforms.uEnabled.value = isThermal ? 1.0 : 0.0;
  flirPass.uniforms.uInvert.value = 0.0; // Single crisp White-Hot FLIR only!

  // Hide ALL nameplates from the AC-130 gunner (both TV & Thermal) so targets must be spotted visually!
  const hideTagsForGunner = isMyRole('gunner') && (gameState.phase === 'HIDE_AND_TAKEOFF' || gameState.phase === 'ACTIVE_COMBAT');
  for (const ch of playerMeshes.values()) {
    ch.getLabelSprite().visible = !isThermal && !hideTagsForGunner;
  }

  if (thermalCooldown > 0) {
    gunnerVisionEl.textContent = `COOL ${thermalCooldown.toFixed(1)}s`;
  } else {
    gunnerVisionEl.textContent = isThermal ? 'FLIR' : 'TV';
  }
}

function handlePhaseTransition(phase) {
  if (phase !== 'ACTIVE_COMBAT') setThermalVisuals('color');

  if (phase === 'LOBBY') {
    myProne = false; myCrouchToggle = false; leanVal = 0;
    document.body.classList.remove('gunner-active');
    if (document.pointerLockElement) document.exitPointerLock();
    arena.setActiveArea('lobby');
    waterfront.setActiveZone('lobby');
    waterfront.resetProps();
    ac130.resetOnRunway();
    ac130.setVisible(false);
    const myIdx = Math.max(0, gameState.players.findIndex((p) => p.id === gameState.myId));
    const sp = LOBBY.spawns[myIdx % LOBBY.spawns.length];
    myPos.set(sp.x, LOBBY.floorY, sp.z);
    myVelY = 0; myYaw = Math.PI; camYaw = Math.PI; camPitch = 0.28;
    thermalMode = 'whitehot'; thermalCharge = 1.0; thermalCooldown = 0;
    transitCamIdx = 0; manualTransitCam = false; gunnerZoomLevel = 0; activeWeapon = '30mm';
    gunnerAimOffset.set(0, 0);
    killStreak = 0; lastKillAt = 0; streakTimer = 0; spectateIdx = 0;
    barrelHeat = 0; lrfActive = false;
    matchStats.distM = 0; matchStats.shots = 0; matchStats.hits = 0; matchStats.doors = 0; matchStats.collapses = 0;
    if (streakBannerEl) streakBannerEl.classList.add('hidden');
    if (spectateBannerEl) spectateBannerEl.classList.add('hidden');
    if (tabScoreboardEl) tabScoreboardEl.classList.add('hidden');
    sfx.playRadioSquelch();
    suppression = 0;
    roleBanner.classList.add('hidden');
    roundEndModal.classList.add('hidden');
    gunnerHud.classList.add('hidden');
    survivorHud.classList.add('hidden');
    if (!inEntryScreen) lobbyHud.classList.remove('hidden');
    updatePointerLockHint();
  } else if (phase === 'ROLE_REVEAL') {
    sfx.playRoleSting();
    lobbyHud.classList.add('hidden');
    roundEndModal.classList.add('hidden');
    arena.setActiveArea('arena');
    waterfront.setActiveZone('transit');
    ac130.resetOnRunway();

    const gunner = isMyRole('gunner');
    roleBanner.classList.remove('hidden');
    roleBanner.classList.toggle('is-gunner', gunner);
    roleBannerTitle.textContent = gunner ? 'AC-130J GHOSTRIDER GUNNER' : 'SAKLANAN (HAYATTA KAL)';
    roleBannerSub.textContent = gunner
      ? 'Rize-Artvin Havalimanı’ndan kalkış başlıyor. Şehirdeki herkesi yakıt ve mühimmat bitmeden durdur!'
      : 'AC-130 geliyor! Şeyh Camii, Huzur Restaurant, Çayhan Cafe veya Çarşı (Eczane/Pastane/Çaykur) içine saklan — çöken bina ezer!';

    const myIdx = Math.max(0, gameState.players.findIndex((p) => p.id === gameState.myId));
    const sp = ARENA.spawns[myIdx % ARENA.spawns.length];
    myPos.set(sp.x, arena.getFloorY(sp.x, sp.z, 'arena'), sp.z);
    myVelY = 0;
  } else if (phase === 'HIDE_AND_TAKEOFF') {
    roleBanner.classList.add('hidden');
    waterfront.setActiveZone('transit');
    ac130.setVisible(true);
    transitElapsed = 0; // Start smooth 60 FPS takeoff clock from 0!
    if (isMyRole('gunner')) {
      document.body.classList.add('gunner-active');
      gunnerHud.classList.remove('hidden');
      flirHudLayer.classList.add('hidden');
      transitNotice.classList.remove('hidden');
      survivorHud.classList.add('hidden');
      setThermalVisuals('color');
    } else {
      survivorHud.classList.remove('hidden');
      gunnerHud.classList.add('hidden');
    }
    requestGamePointerLock();
    updatePointerLockHint();
  } else if (phase === 'ACTIVE_COMBAT') {
    transitNotice.classList.add('hidden');
    waterfront.setActiveZone('arena');
    ac130.setVisible(true);
    if (isMyRole('gunner')) {
      document.body.classList.add('gunner-active');
      gunnerHud.classList.remove('hidden');
      flirHudLayer.classList.remove('hidden');
      survivorHud.classList.add('hidden');
      thermalCharge = 1.0; thermalCooldown = 0; thermalMode = 'whitehot';
      setThermalVisuals('whitehot');
      camera.fov = zoomFovs[gunnerZoomLevel];
      camera.updateProjectionMatrix();
    } else {
      survivorHud.classList.remove('hidden');
      gunnerHud.classList.add('hidden');
      camera.fov = 58; camera.updateProjectionMatrix();
    }
    requestGamePointerLock();
    updatePointerLockHint();
  } else if (phase === 'ROUND_END') {
    document.body.classList.remove('gunner-active');
    if (document.pointerLockElement) document.exitPointerLock();
    updatePointerLockHint();
    setThermalVisuals('color');
    gunnerHud.classList.add('hidden');
    survivorHud.classList.add('hidden');
    roundEndModal.classList.remove('hidden');
    suppression = 0;
    camera.fov = 55; camera.updateProjectionMatrix();
    const acWon = gameState.winner === 'ac130';
    roundEndTitle.textContent = acWon ? 'AC-130 KAZANDI!' : 'SAKLANANLAR KAZANDI!';
    roundEndTitle.style.color = acWon ? '#ff7b54' : '#3fb88d';
    const alive = gameState.players.filter((p) => p.role === 'survivor' && p.alive);
    roundEndSub.textContent = acWon
      ? 'Tüm saklananlar etkisiz hale getirildi.'
      : (gameState.winReason === 'shotdown'
        ? 'AC-130J 9K38 İgla füzeleriyle DÜŞÜRÜLDÜ!'
        : `${alive.length} kişi hayatta kaldı! (${gameState.fuel <= 0 ? 'Yakıt bitti' : 'Mühimmat bitti'})`);
    if (roundScoreboard) {
      roundScoreboard.innerHTML = gameState.players.map((p) => {
        const cls = p.role === 'gunner' ? 'gunner' : (p.alive ? 'alive' : 'dead');
        const status = p.role === 'gunner' ? `AC-130 · ${p.kills || 0} Leş` : (p.alive ? 'HAYATTA' : 'ELENDİ');
        return `<div class="sb-row ${cls}"><span>${p.nick}${p.isBot ? ' (BOT)' : ''}</span><strong>${status}</strong></div>`;
      }).join('');
    }
  }
}

function formatMMSS(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function renderLobbyList() {
  if (lobbyCountEl) lobbyCountEl.textContent = `${gameState.players.length}`;
  const iAmHost = !gameState.online || !gameState.hostId || gameState.hostId === gameState.myId;
  // In real multiplayer, role selection is strictly up to the game (fair random rotation)!
  if (rolePrefSelect) {
    const isMulti = Boolean(gameState.online);
    rolePrefSelect.classList.toggle('hidden', isMulti);
    if (isMulti) {
      rolePrefSelect.value = 'auto';
      net.setPreferredRole('auto');
    }
  }
  if (weatherSelect) {
    weatherSelect.value = currentWeather;
    weatherSelect.disabled = !iAmHost;
    weatherSelect.title = iAmHost
      ? 'Hava ve zaman durumunu seç'
      : 'Hava durumunu sadece lobi lideri değiştirebilir';
  }
  if (startMatchBtn) {
    startMatchBtn.disabled = !iAmHost;
    startMatchBtn.textContent = iAmHost ? 'MAÇI BAŞLAT' : 'Lider Bekleniyor...';
    startMatchBtn.title = iAmHost ? '' : 'Oyunu sadece lobi lideri başlatabilir';
  }
  lobbyPlayersList.innerHTML = gameState.players.map((p) => {
    const isHost = p.id === gameState.hostId;
    return `
    <div class="lp-item">
      <span class="lp-dot" style="background:${p.appearance?.jacket || '#3fb88d'}"></span>
      <span>${isHost ? '👑 ' : ''}${p.nick}${p.id === gameState.myId ? ' (Sen)' : ''}</span>
      ${isHost ? '<span class="lp-host">LİDER</span>' : (p.isBot ? '<span class="lp-bot">BOT</span>' : '')}
    </div>
  `;
  }).join('');
}

function applyWeather(key) {
  const safeKey = WEATHER_PRESETS[key] ? key : 'day';
  currentWeather = safeKey;
  const wp = WEATHER_PRESETS[safeKey];
  if (weatherSelect && weatherSelect.value !== safeKey) weatherSelect.value = safeKey;

  sunDir.set(wp.sunDir[0], wp.sunDir[1], wp.sunDir[2]).normalize();
  sunLight.color.set(wp.sunColor);
  sunLight.intensity = wp.sunIntensity;
  hemiLight.color.set(wp.hemiSky);
  hemiLight.groundColor.set(wp.hemiGround);
  hemiLight.intensity = wp.hemiIntensity;
  scene.environmentIntensity = wp.envIntensity;
  bloomPass.strength = wp.bloomStrength * (VISUAL_TUNING.BLOOM_STRENGTH / 0.16);
  setGroundWetness(key === 'storm' ? 1.0 : (key === 'rain' ? 0.78 : (key === 'fog' ? 0.22 : 0.0)));
  renderer.toneMappingExposure = wp.exposure * VISUAL_TUNING.EXPOSURE;

  if (!thermalMgr.isActive()) {
    scene.fog.color.set(wp.fogColor);
    scene.fog.density = wp.fogDensity * VISUAL_TUNING.FOG_DENSITY_MULT;
    scene.background.set(wp.bgColor);
  }

  skyMat.uniforms.uSunDir.value.copy(sunDir);
  skyMat.uniforms.uCoverage.value = wp.coverage;
  skyMat.uniforms.uOvercast.value = wp.overcast;
  skyMat.uniforms.uNight.value = wp.night;
  oceanMat.uniforms.uWaveScale.value = wp.waveScale;
  oceanMat.uniforms.uFogColor.value.set(wp.fogColor);
  oceanMat.uniforms.uFogDensity.value = wp.fogDensity;

  if (weatherHudPill) weatherHudPill.textContent = WEATHER_LABELS[safeKey] || '☀️ Öğle';
  if (arena.setNightBoost) arena.setNightBoost(wp.nightBoost);
  if (safeKey !== 'rain' && safeKey !== 'storm') { rainLines.visible = false; lightningFlash = 0; if (lightningOverlay) lightningOverlay.style.opacity = '0'; }
}

function updateHUD() {
  const phase = gameState.phase;
  const aliveSurvivors = gameState.players.filter((p) => p.role === 'survivor' && p.alive).length;
  const totalSurvivors = Math.max(1, gameState.players.filter((p) => p.role === 'survivor').length);

  if (phase === 'HIDE_AND_TAKEOFF') {
    phaseLabel.textContent = 'AC-130 KALKIYOR — SAKLAN!';
    phaseTimer.textContent = `${Math.ceil(gameState.timer)}s`;
    transitEta.textContent = `${Math.ceil(gameState.timer)}s`;
  } else if (phase === 'ACTIVE_COMBAT') {
    phaseLabel.textContent = 'AC-130 MEYDANDA TURLUYOR';
    phaseTimer.textContent = `${Math.ceil(gameState.fuel)}s`;
    gunnerTimerEl.textContent = formatMMSS(gameState.fuel);
  } else if (phase === 'ROUND_END') {
    roundEndTimer.textContent = `Lobiye dönüş: ${Math.ceil(gameState.timer)}s`;
  }

  const fuelPct = Math.round((gameState.fuel / Math.max(1, gameState.fuelMax)) * 100);
  fuelMiniFill.style.width = `${fuelPct}%`;
  gunnerFuelPct.textContent = `%${fuelPct}`;
  gunnerFuelPct.classList.toggle('fuel-low', fuelPct <= 25);
  if (acHullRowEl) acHullRowEl.classList.toggle('hull-critical', (gameState.ac130Hp ?? 3) === 1);

  aliveCountEl.textContent = `${aliveSurvivors}/${totalSurvivors}`;
  gunnerAliveEl.textContent = `${aliveSurvivors}`;

  const me = gameState.players.find((p) => p.id === gameState.myId);
  if (me) {
    hpFill.style.width = `${me.hp}%`;
    hpText.textContent = `${me.hp} HP`;
    if (staminaFill) staminaFill.style.width = `${Math.round(stamina * 100)}%`;
    const bHere = arena.getBuildingAt(myPos);
    const cov = arena.hasOverheadCover(myPos);
    coverBadge.classList.remove('safe', 'warn', 'danger');
    if (bHere && bHere.collapsing) {
      coverBadge.textContent = `🚨 ${bHere.label} ÇÖKÜYOR!! HEMEN ÇIK!`;
      coverBadge.classList.add('danger');
    } else if (bHere && bHere.collapsed) {
      coverBadge.textContent = `ENKAZ (${bHere.label}) — AÇIK ALAN!`;
    } else if (bHere && cov) {
      if (bHere.pct < 75) {
        coverBadge.textContent = `⚠️ ${bHere.label} HASARLI (%${bHere.pct}) — ÇÖKEBİLİR!`;
        coverBadge.classList.add(bHere.pct < 38 ? 'danger' : 'warn');
      } else {
        coverBadge.textContent = `${bHere.label} · SIĞINAK (%${bHere.pct})`;
        coverBadge.classList.add('safe');
      }
    } else {
      coverBadge.textContent = 'AÇIK ALANDA!';
    }
  }

  ammo30El.textContent = gameState.ammo['30mm'];
  ammo105El.textContent = gameState.ammo['105mm'];
  ammo30El.classList.toggle('ammo-low', gameState.ammo['30mm'] <= 20);
  ammo105El.classList.toggle('ammo-low', gameState.ammo['105mm'] <= 3);
  updateInventoryUI();
  if (flareHudBtn && flareStatusEl) {
    const fcd = gameState.flareCooldown || 0;
    flareHudBtn.classList.toggle('cooling', fcd > 0.1);
    flareStatusEl.textContent = fcd > 0.1 ? `${fcd.toFixed(1)}s` : 'RDY';
  }
  if (acHullRow) {
    const hp = gameState.ac130Hp ?? 3;
    const max = gameState.ac130MaxHp ?? 3;
    let html = 'GÖVDE ';
    for (let i = 0; i < max; i++) {
      html += `<i class="hull-pip${i < hp ? ' on' : ''}${hp === 1 && i === 0 ? ' low' : ''}"></i>`;
    }
    if (html !== _lastHullHtml) { _lastHullHtml = html; acHullRow.innerHTML = html; }
  }
  wpn30Card.classList.toggle('active', activeWeapon === '30mm');
  wpn105Card.classList.toggle('active', activeWeapon === '105mm');
  flirFfEl.textContent = activeWeapon === '30mm' ? 'FF 30' : 'FF 105';
  const isReloading = weaponCooldown > 0.16;
  flirStatusEl.textContent = isReloading ? `L1514  RLD ${weaponCooldown.toFixed(1)}s` : 'L1514  RDY';
  flirStatusEl.classList.toggle('flir-reloading', isReloading);
  gunnerZoomModeEl.textContent = zoomLabels[gunnerZoomLevel];
  flirHdgEl.textContent = String(((Math.round(THREE.MathUtils.radToDeg(ac130.getOrbitAngle())) % 360) + 360) % 360).padStart(3, '0');
  if (flirAglEl) flirAglEl.textContent = String(Math.round(ac130.root.position.y * 988));
  if (flirRangeEl) flirRangeEl.textContent = `RNG ${(ac130.root.position.distanceTo(gunnerAimPoint) * 0.1).toFixed(2)}km`;
  if (flirCoordsEl) {
    const latSec = Math.max(0, Math.min(59, Math.round(19 + (gunnerAimPoint.z + 14.8) * 1.4)));
    const lonSec = Math.max(0, Math.min(59, Math.round(16 + (gunnerAimPoint.x + 5.05) * 1.4)));
    flirCoordsEl.textContent = `41°01'${String(latSec).padStart(2, '0')}"N 40°31'${String(lonSec).padStart(2, '0')}"E`;
  }
  if (flirElvEl) {
    const hDiff = Math.max(0.1, ac130.root.position.y - gunnerAimPoint.y);
    const hzDist = Math.max(0.1, Math.hypot(ac130.root.position.x - gunnerAimPoint.x, ac130.root.position.z - gunnerAimPoint.z));
    const elvDeg = -(Math.atan2(hDiff, hzDist) * 180 / Math.PI);
    flirElvEl.textContent = `ELV ${elvDeg.toFixed(1)}°`;
  }
  if (flirGridEl || flirTofEl) {
    const col = ['A', 'B', 'C', 'D'][Math.max(0, Math.min(3, Math.floor((gunnerAimPoint.x - ARENA.bounds.minX) / Math.max(0.1, ARENA.bounds.maxX - ARENA.bounds.minX) * 4)))];
    const row = Math.max(1, Math.min(4, Math.floor((gunnerAimPoint.z - ARENA.bounds.minZ) / Math.max(0.1, ARENA.bounds.maxZ - ARENA.bounds.minZ) * 4) + 1));
    const d3d = ac130.root.position.distanceTo(gunnerAimPoint);
    const tof = (d3d / MATCH.weapons[activeWeapon].projectileSpeed).toFixed(1);
    const gHtml = `SEC ${col}${row}${lrfActive ? ' LRF' : ''} · <span id="flir-tof">TOF ${tof}s</span>`;
    if (flirGridEl && gHtml !== _lastGridHtml) { _lastGridHtml = gHtml; flirGridEl.innerHTML = gHtml; }
  }
  if (flirWindEl) {
    const kt = currentWeather === 'storm' ? 24 : (currentWeather === 'rain' ? 14 : (currentWeather === 'cloudy' ? 9 : 5));
    const nowUtc = new Date();
    const zulu = `${String(nowUtc.getUTCHours()).padStart(2, '0')}:${String(nowUtc.getUTCMinutes()).padStart(2, '0')}Z`;
    flirWindEl.textContent = `WND ${String(kt).padStart(2, '0')}KT · ${zulu}`;
  }
  if (flirSubsysEl) {
    const hp = gameState.ac130Hp ?? 3;
    const hCls = hp <= 1 ? 'crit' : (hp === 2 ? 'warn' : 'ok');
    const eCls = hp <= 1 ? 'warn' : 'ok';
    const oCls = thermalCooldown > 0 ? 'warn' : 'ok';
    const sHtml = `<span class="${hCls}">HYD</span> <span class="${eCls}">ENG</span> <span class="${oCls}">OPT</span>`;
    if (sHtml !== _lastSubsysHtml) { _lastSubsysHtml = sHtml; flirSubsysEl.innerHTML = sHtml; }
  }
  if (heatBarFill) {
    heatBarFill.style.width = `${Math.round(barrelHeat * 100)}%`;
  }
  if (lobbyConnDot) lobbyConnDot.classList.toggle('online', Boolean(gameState.online));

  if (thermalBarFill) {
    if (thermalCooldown > 0) {
      thermalBarFill.style.width = `${Math.round((1 - thermalCooldown / MATCH.thermal.cooldownSec) * 100)}%`;
      thermalBarFill.classList.add('overheat');
      gunnerVisionEl.textContent = `COOL ${thermalCooldown.toFixed(1)}s`;
    } else {
      thermalBarFill.style.width = `${Math.round(thermalCharge * 100)}%`;
      thermalBarFill.classList.remove('overheat');
      gunnerVisionEl.textContent = thermalMode === 'whitehot' ? 'FLIR' : 'TV';
    }
  }
  updatePointerLockHint();
  updateMobileControlsUI();
}

// ===== LOAD RIZE MAP & AC-130 =====
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

loaderStatus.textContent = 'Rize haritası ve AC-130J yükleniyor...';
let mapLoaded = false, acLoaded = false;
function checkReady() {
  if (mapLoaded && acLoaded) {
    progressBar.style.width = '100%';
    setTimeout(() => loaderEl.classList.add('done'), 250);
  }
}

gltfLoader.load(`./assets/rize_map.glb?v=11`, (gltf) => {
  const root = gltf.scene;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  root.traverse((child) => {
    if (!child.isMesh) return;
    const bn = (child.name || '').replace(/\.?\d+$/, '');
    if (bn === 'Black_Sea') { child.visible = false; return; }

    // Selective castShadow: ONLY local 3D structures cast shadows!
    // Excludes 950k+ background tris (Rize_Trees, Rize_East_Trees, Rize_Buildings, Rize_Roads, RZV_*, INT_*, flat slabs)
    const isFlatOrDistant =
      bn.includes('Terrain') || bn.includes('Coastal_Fill') || bn.includes('Roads') ||
      bn.includes('Slab') || bn.includes('Plaza') || bn.includes('Floor') ||
      bn.includes('Carpet') || bn.includes('Paving') || bn.includes('Ramp') ||
      bn.includes('Bed') || bn.includes('Seawall') || bn.includes('Breakwater') ||
      bn.includes('Armor') || bn.startsWith('Rize_Trees') || bn.startsWith('Rize_East_Trees') ||
      bn.startsWith('Rize_Buildings') || bn.startsWith('Rize_East_Buildings') ||
      bn.startsWith('RZV_') || bn.startsWith('INT_');
    const isLocalCaster =
      !isFlatOrDistant && (
        bn.startsWith('DTD_BLDG_') || bn.startsWith('CITY_BLDG_') ||
        bn.startsWith('V3_') || bn.startsWith('V4_') || bn.startsWith('KUY_') ||
        bn.startsWith('TeaTower_') || bn.startsWith('Kale_') ||
        bn.startsWith('V2_Pl_Tree') || bn.startsWith('V2_Cypress') ||
        (bn.startsWith('LOB_') && !bn.includes('Curb'))
      );
    child.castShadow = isLocalCaster;
    child.receiveShadow = true;

    // Reflection Layer 1: major coastal/horizon silhouettes + skyline render into water reflection!
    if (
      bn.startsWith('Rize_Terrain') || bn.startsWith('Rize_East_Terrain') || bn.startsWith('Rize_Outer_Real_Terrain') ||
      bn.startsWith('Rize_Buildings') || bn.startsWith('Rize_East_Buildings') ||
      bn.startsWith('Rize_Trees') || bn.startsWith('Rize_East_Trees') ||
      bn.startsWith('Rize_Seawall') || bn.startsWith('Rize_East_Seawall') ||
      bn.startsWith('TeaTower_') || bn.startsWith('Kale_') || bn.startsWith('LOB_Terrace_Slab') ||
      bn.startsWith('DTD_BLDG_') || bn.startsWith('CITY_BLDG_') ||
      bn.startsWith('V3_Mosque') || bn.startsWith('V4_Clock') || bn.startsWith('KUY_')
    ) {
      child.layers.enable(REFL_LAYER);
    }

    if (bn.startsWith('RZV_')) {
      rzvMeshes.push(child);
    }

    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of mats) {
      if (m?.map) m.map.anisotropy = maxAniso;
      if (bn.includes('RZV_CL') || bn.includes('RZV_Thresh') || bn === 'Rize_Roads' || bn === 'Rize_East_OSM_Roads') m.side = THREE.DoubleSide;
    }
  });
  arena.hideReplacedStaticBuildings(root, maxAniso);
  scene.add(root);
  root.updateMatrixWorld(true);
  // Freeze static GLB node matrices -> saves ~1,000 Matrix4 multiplies every frame!
  root.traverse((obj) => { obj.matrixAutoUpdate = false; });

  const shoreMask = buildShoreMaskTexture(renderer, root, SHORE_BOUNDS, 512);
  if (shoreMask) {
    oceanMat.uniforms.uShoreMap.value = shoreMask.texture;
    oceanMat.uniforms.uHasShoreMap.value = 1.0;
  }
  worldOpt.buildRoofsAndSectors(root, arena, maxAniso);
  const bMap = arena.getBuildingsMap();
  for (const bKey of Object.keys(bMap)) {
    const b = bMap[bKey];
    if (!b || !b.entries) continue;
    if (
      bKey.startsWith('blk_DTD_BLDG_') || bKey.startsWith('blk_CITY_BLDG_') ||
      bKey === 'mosque' || bKey === 'clock' || bKey.startsWith('kuy_') ||
      bKey === 'pafuli' || bKey === 'altinzade'
    ) {
      for (let i = 0; i < b.entries.length; i++) {
        const entry = b.entries[i];
        if (entry.isRoof && entry.mesh) entry.mesh.layers.enable(REFL_LAYER);
      }
    }
  }
  renderer.shadowMap.needsUpdate = true;
  mapLoaded = true; progressBar.style.width = acLoaded ? '95%' : '65%'; checkReady();
});

ac130.load(() => { acLoaded = true; loaderStatus.textContent = 'AC-130J Ghostrider hazır!'; progressBar.style.width = mapLoaded ? '95%' : '50%'; checkReady(); });

// Centerpiece Lobby Monument: Hamsi ve Adam Heykeli (FBX) + low circular marble plinth
{
  const plinthH = 0.008;
  const plinthGeo = new THREE.CylinderGeometry(0.056, 0.062, plinthH, 32);
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#cfd8dc', roughness: 0.62, metalness: 0.08 });
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.set(LOBBY.center.x, LOBBY.floorY + plinthH * 0.5, LOBBY.center.z);
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  plinth.updateMatrix();
  plinth.matrixAutoUpdate = false;
  lobbyMonumentGroup.add(plinth);

  const statueRimGeo = new THREE.TorusGeometry(0.056, 0.0025, 10, 36);
  statueRimGeo.rotateX(Math.PI / 2);
  const statueRim = new THREE.Mesh(statueRimGeo, new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.45, metalness: 0.35 }));
  statueRim.position.set(LOBBY.center.x, LOBBY.floorY + plinthH, LOBBY.center.z);
  statueRim.updateMatrix();
  statueRim.matrixAutoUpdate = false;
  lobbyMonumentGroup.add(statueRim);

  arena.addVirtualLight(LOBBY.center.x, LOBBY.floorY + 0.09, LOBBY.center.z - 0.08, '#fff1d6', 0.28, 0.42, 0.35);

  const fbxLoader = new FBXLoader();
  fbxLoader.load(
    './assets/hamsi_ve_adam_heykeli.fbx?v=1',
    (fbx) => {
      fbx.traverse((child) => {
        if (!child.isMesh) return;
        const vCount = child.geometry?.attributes?.position?.count || 0;
        child.castShadow = vCount <= 45000;
        child.receiveShadow = true;
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          if (!m) continue;
          if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
          if ('shininess' in m && m.shininess > 28) m.shininess = 22;
        }
      });
      fbx.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(fbx);
      const rawSize = new THREE.Vector3();
      rawBox.getSize(rawSize);
      const targetH = 0.132; // Heroic centerpiece (~4.1x player height) in exact middle of lobby terrace
      const s = targetH / Math.max(rawSize.y, 1e-4);
      fbx.scale.setScalar(s);
      fbx.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(fbx);
      const scaledCenter = new THREE.Vector3();
      scaledBox.getCenter(scaledCenter);
      fbx.position.x += LOBBY.center.x - scaledCenter.x;
      fbx.position.z += LOBBY.center.z - scaledCenter.z;
      fbx.position.y += (LOBBY.floorY + plinthH) - scaledBox.min.y;
      fbx.updateMatrixWorld(true);
      fbx.traverse((o) => { o.matrixAutoUpdate = false; });
      lobbyMonumentGroup.add(fbx);
    },
    undefined,
    (err) => { console.warn('Hamsi ve Adam heykeli yüklenemedi:', err); }
  );
}

net.connect(myProfile.nick, myProfile.appearance);

// ===== UI EVENTS =====
enterLobbyBtn.addEventListener('click', () => {
  sfx.unlock(); sfx.playClick();
  myProfile.nick = nickInput.value.trim() || 'Oyuncu53'; saveProfile();
  const srv = serverInput.value.trim();
  if (srv) net.connect(myProfile.nick, myProfile.appearance, srv);
  else net.updateProfile(myProfile.nick, myProfile.appearance);
  _lastEntryCamPos.copy(camera.position);
  lobbyCamBlend = 0.0;
  inEntryScreen = false;
  entryModal.classList.add('hidden');
  lobbyHud.classList.remove('hidden');
});
editCharBtn.addEventListener('click', () => { sfx.playClick(); inEntryScreen = true; lobbyHud.classList.add('hidden'); entryModal.classList.remove('hidden'); });
if (weatherSelect) {
  weatherSelect.addEventListener('change', () => {
    const iAmHost = !gameState.online || !gameState.hostId || gameState.hostId === gameState.myId;
    if (!iAmHost) { weatherSelect.value = currentWeather; return; }
    sfx.unlock(); sfx.playClick();
    const w = weatherSelect.value;
    applyWeather(w);
    net.setWeather(w);
  });
}
if (copyInviteBtn) {
  copyInviteBtn.addEventListener('click', () => {
    sfx.playClick();
    const url = window.location.origin + window.location.pathname;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        const old = copyInviteBtn.textContent;
        copyInviteBtn.textContent = 'Kopyalandı!';
        setTimeout(() => { copyInviteBtn.textContent = old; }, 1600);
      }).catch(() => {});
    }
  });
}
rolePrefSelect.addEventListener('change', () => net.setPreferredRole(rolePrefSelect.value));
startMatchBtn.addEventListener('click', () => {
  const iAmHost = !gameState.online || !gameState.hostId || gameState.hostId === gameState.myId;
  if (!iAmHost) return;
  sfx.unlock(); sfx.playClick();
  net.setPreferredRole(gameState.online ? 'auto' : rolePrefSelect.value);
  net.startMatch();
});
let settingsOpen = false;
const GAME_PREFS_KEY = 'rize_game_settings_v1';
const DEFAULT_GAME_PREFS = {
  sens: 1.0,
  tsens: 1.0,
  fov: 58,
  invertY: false,
  headBob: true,
  compass: true,
  quality: 'high',
  bloom: true,
  droplets: true,
  showFps: true,
};
const userPrefs = { ...DEFAULT_GAME_PREFS };
try {
  const sp = JSON.parse(localStorage.getItem(GAME_PREFS_KEY) || 'null');
  if (sp && typeof sp === 'object') Object.assign(userPrefs, sp);
} catch {}
function saveUserPrefs() {
  try { localStorage.setItem(GAME_PREFS_KEY, JSON.stringify(userPrefs)); } catch {}
}
function applyGraphicsPrefs() {
  const q = userPrefs.quality;
  const pr = gpuInfo.isCpu ? 0.80 : (q === 'low' ? 0.80 : (q === 'medium' ? 1.0 : (q === 'ultra' ? Math.min(window.devicePixelRatio, 1.35) : Math.min(window.devicePixelRatio, 1.15))));
  renderer.setPixelRatio(pr);
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.setSize(Math.max(1, Math.floor(w / 3)), Math.max(1, Math.floor(h / 3)));
  bloomPass.enabled = !gpuInfo.isCpu && Boolean(userPrefs.bloom) && q !== 'low';
  if (skyMat?.uniforms?.uQuality) skyMat.uniforms.uQuality.value = (!gpuInfo.isCpu && (q === 'high' || q === 'ultra')) ? 1.0 : 0.0;
  if (fpsCounterEl) fpsCounterEl.classList.toggle('hidden', !userPrefs.showFps);
}
function syncAllSettingsUI() {
  syncAudioSettingsUI();
  if (optSensEl) { optSensEl.value = String(Math.round(userPrefs.sens * 100)); if (optSensVal) optSensVal.textContent = `%${Math.round(userPrefs.sens * 100)}`; }
  if (optTsensEl) { optTsensEl.value = String(Math.round(userPrefs.tsens * 100)); if (optTsensVal) optTsensVal.textContent = `%${Math.round(userPrefs.tsens * 100)}`; }
  if (optFovEl) { optFovEl.value = String(userPrefs.fov); if (optFovVal) optFovVal.textContent = `${userPrefs.fov}°`; }
  if (optInvertYEl) optInvertYEl.checked = Boolean(userPrefs.invertY);
  if (optHeadBobEl) optHeadBobEl.checked = Boolean(userPrefs.headBob);
  if (optCompassEl) optCompassEl.checked = Boolean(userPrefs.compass);
  if (optQualityEl) {
    optQualityEl.value = userPrefs.quality;
    if (optQualityVal) optQualityVal.textContent = userPrefs.quality === 'low' ? 'Düşük' : (userPrefs.quality === 'medium' ? 'Orta' : (userPrefs.quality === 'ultra' ? 'Ultra' : 'Yüksek'));
  }
  if (optBloomEl) optBloomEl.checked = Boolean(userPrefs.bloom);
  if (optDropletsEl) optDropletsEl.checked = Boolean(userPrefs.droplets);
  if (optFpsEl) optFpsEl.checked = Boolean(userPrefs.showFps);
}
const stabTabs = document.querySelectorAll('.settings-tab[data-stab]');
const stabPanels = {
  audio: document.getElementById('stab-audio'),
  game: document.getElementById('stab-game'),
  graphics: document.getElementById('stab-graphics'),
  keys: document.getElementById('stab-keys'),
};
const stabTitles = { audio: 'Ses Ayarları', game: 'Oyun Ayarları', graphics: 'Grafik Ayarları', keys: 'Kontroller' };
stabTabs.forEach((btn) => {
  btn.addEventListener('click', () => {
    const id = btn.dataset.stab;
    stabTabs.forEach((b) => b.classList.toggle('active', b === btn));
    for (const k of Object.keys(stabPanels)) {
      if (stabPanels[k]) stabPanels[k].classList.toggle('hidden', k !== id);
    }
    if (settingsHeadingEl) settingsHeadingEl.textContent = stabTitles[id] || 'Ayarlar';
    sfx.unlock(); sfx.playClick();
  });
});
if (optSensEl) optSensEl.addEventListener('input', () => { userPrefs.sens = Number(optSensEl.value) / 100; if (optSensVal) optSensVal.textContent = `%${optSensEl.value}`; saveUserPrefs(); });
if (optTsensEl) optTsensEl.addEventListener('input', () => { userPrefs.tsens = Number(optTsensEl.value) / 100; if (optTsensVal) optTsensVal.textContent = `%${optTsensEl.value}`; saveUserPrefs(); });
if (optFovEl) optFovEl.addEventListener('input', () => { userPrefs.fov = Number(optFovEl.value); if (optFovVal) optFovVal.textContent = `${optFovEl.value}°`; saveUserPrefs(); });
if (optInvertYEl) optInvertYEl.addEventListener('change', () => { userPrefs.invertY = optInvertYEl.checked; saveUserPrefs(); });
if (optHeadBobEl) optHeadBobEl.addEventListener('change', () => { userPrefs.headBob = optHeadBobEl.checked; saveUserPrefs(); });
if (optCompassEl) optCompassEl.addEventListener('change', () => { userPrefs.compass = optCompassEl.checked; saveUserPrefs(); });
if (optQualityEl) optQualityEl.addEventListener('change', () => { userPrefs.quality = optQualityEl.value; saveUserPrefs(); applyGraphicsPrefs(); syncAllSettingsUI(); });
if (optBloomEl) optBloomEl.addEventListener('change', () => { userPrefs.bloom = optBloomEl.checked; saveUserPrefs(); applyGraphicsPrefs(); });
if (optDropletsEl) optDropletsEl.addEventListener('change', () => { userPrefs.droplets = optDropletsEl.checked; saveUserPrefs(); });
if (optFpsEl) optFpsEl.addEventListener('change', () => { userPrefs.showFps = optFpsEl.checked; saveUserPrefs(); applyGraphicsPrefs(); });
applyGraphicsPrefs();
syncAllSettingsUI();
function syncAudioSettingsUI() {
  const s = sfx.getSettings();
  for (const k of Object.keys(volInputs)) {
    const row = volInputs[k];
    if (!row?.el) continue;
    const pct = Math.round((s[k] ?? 1) * 100);
    row.el.value = String(pct);
    if (row.val) row.val.textContent = `%${pct}`;
  }
  if (volMuteToggle) volMuteToggle.checked = Boolean(s.muted);
  if (muteBtn) muteBtn.textContent = s.muted ? '🔇' : '🔊';
}
function setSettingsOpen(open) {
  settingsOpen = Boolean(open);
  if (settingsModal) settingsModal.classList.toggle('hidden', !settingsOpen);
  document.body.classList.toggle('settings-open', settingsOpen);
  if (settingsOpen) {
    syncAudioSettingsUI();
    firingHeld = false;
    draggingCam = false;
    keys.clear();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  updatePointerLockHint();
  updateMobileControlsUI();
}
syncAudioSettingsUI();
muteBtn.addEventListener('click', () => {
  sfx.unlock();
  sfx.setMuted(!sfx.muted);
  syncAudioSettingsUI();
  if (!sfx.muted) sfx.playClick();
});
if (settingsBtn) settingsBtn.addEventListener('click', () => { sfx.unlock(); sfx.playClick(); setSettingsOpen(!settingsOpen); });
if (settingsCloseBtn) settingsCloseBtn.addEventListener('click', () => { sfx.unlock(); sfx.playClick(); setSettingsOpen(false); });
if (settingsDoneBtn) settingsDoneBtn.addEventListener('click', () => { sfx.unlock(); sfx.playClick(); setSettingsOpen(false); });
if (settingsModal) settingsModal.addEventListener('click', (e) => { if (e.target === settingsModal) setSettingsOpen(false); });
for (const k of Object.keys(volInputs)) {
  const row = volInputs[k];
  if (!row?.el) continue;
  row.el.addEventListener('input', () => {
    sfx.unlock();
    const pct = Math.max(0, Math.min(100, Number(row.el.value) || 0));
    sfx.setVolume(k, pct / 100);
    if (row.val) row.val.textContent = `%${pct}`;
  });
}
if (volMuteToggle) {
  volMuteToggle.addEventListener('change', () => {
    sfx.unlock();
    sfx.setMuted(volMuteToggle.checked);
    syncAudioSettingsUI();
    if (!sfx.muted) sfx.playClick();
  });
}
  if (settingsResetBtn) {
  settingsResetBtn.addEventListener('click', () => {
    sfx.unlock();
    sfx.resetSettings();
    Object.assign(userPrefs, DEFAULT_GAME_PREFS);
    saveUserPrefs();
    applyGraphicsPrefs();
    syncAllSettingsUI();
    sfx.playClick();
  });
}
if (settingsTestBtn) {
  settingsTestBtn.addEventListener('click', () => {
    sfx.unlock();
    if (sfx.muted) { sfx.setMuted(false); syncAudioSettingsUI(); }
    sfx.playClick();
    sfx.play30mm();
  });
}

// ===== INPUT =====
const keys = new Set();
let draggingCam = false;
let lastMouse = { x: 0, y: 0 };

function shouldLockPointer() {
  return !isMobileDevice && !inEntryScreen && !settingsOpen && (gameState.phase === 'HIDE_AND_TAKEOFF' || gameState.phase === 'ACTIVE_COMBAT');
}
function isPointerLocked() {
  return document.pointerLockElement === renderer.domElement;
}
function requestGamePointerLock() {
  if (!shouldLockPointer() || isPointerLocked() || !renderer.domElement.requestPointerLock) return;
  try {
    const pr = renderer.domElement.requestPointerLock();
    if (pr && typeof pr.catch === 'function') pr.catch(() => {});
  } catch {}
}
function updatePointerLockHint() {
  if (!pointerLockHint) return;
  pointerLockHint.classList.toggle('hidden', isMobileDevice || !shouldLockPointer() || isPointerLocked());
}

// ===== MOBILE TOUCH CONTROLS =====
function updateMobileControlsUI() {
  if (!mobileControlsEl) return;
  const show = isMobileDevice && !inEntryScreen && !settingsOpen && gameState.phase !== 'ROUND_END' && gameState.phase !== 'ROLE_REVEAL';
  mobileControlsEl.classList.toggle('hidden', !show);
  if (!show) return;
  const gunnerCombat = isMyRole('gunner') && (gameState.phase === 'ACTIVE_COMBAT' || gameState.phase === 'HIDE_AND_TAKEOFF');
  if (joyMoveEl) joyMoveEl.classList.toggle('hidden', gunnerCombat);
  if (mobileSurvActions) mobileSurvActions.classList.toggle('hidden', gunnerCombat);
  if (mobileGunnerActions) mobileGunnerActions.classList.toggle('hidden', !(isMyRole('gunner') && gameState.phase === 'ACTIVE_COMBAT'));
  if (mobBinoBtn) mobBinoBtn.classList.toggle('hidden', gameState.phase === 'LOBBY' || !isAliveSurvivor());
  if (mobIglaFireBtn) mobIglaFireBtn.classList.toggle('hidden', !(gameState.phase === 'ACTIVE_COMBAT' && isAliveSurvivor() && iHoldIgla() && survActiveSlot === 2));
  if (mobEBtn) mobEBtn.classList.toggle('hidden', !interactPrompt || interactPrompt.classList.contains('hidden'));
  if (mobW30Btn) mobW30Btn.classList.toggle('active', activeWeapon === '30mm');
  if (mobW105Btn) mobW105Btn.classList.toggle('active', activeWeapon === '105mm');
  if (mobFlirBtn) mobFlirBtn.classList.toggle('active', thermalMode === 'whitehot');
}

if (joyMoveEl && joyKnobEl) {
  const maxR = 36;
  const updateJoy = (clientX, clientY) => {
    const rect = joyMoveEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx, dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) { dx = (dx / dist) * maxR; dy = (dy / dist) * maxR; }
    joyKnobEl.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    mobileMove.x = dx / maxR;
    mobileMove.y = dy / maxR;
  };
  const resetJoy = () => {
    joyPointerId = null;
    mobileMove.x = 0; mobileMove.y = 0;
    joyKnobEl.style.transform = 'translate(0px, 0px)';
  };
  joyMoveEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    sfx.unlock();
    joyPointerId = e.pointerId;
    try { joyMoveEl.setPointerCapture(e.pointerId); } catch {}
    updateJoy(e.clientX, e.clientY);
  });
  joyMoveEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  });
  joyMoveEl.addEventListener('pointerup', (e) => { if (e.pointerId === joyPointerId) resetJoy(); });
  joyMoveEl.addEventListener('pointercancel', (e) => { if (e.pointerId === joyPointerId) resetJoy(); });
}

if (mobJumpBtn) mobJumpBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); sfx.unlock();
  if (myGrounded && (gameState.phase !== 'ACTIVE_COMBAT' || isMyRole('survivor'))) {
    if (myProne) myProne = false;
    else { myVelY = PLAYER.jumpVel; myGrounded = false; }
  }
});
if (mobCrouchBtn) mobCrouchBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); sfx.unlock();
  myCrouchToggle = !myCrouchToggle;
  if (myCrouchToggle) myProne = false;
  sfx.playClick();
});
if (mobProneBtn) mobProneBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); sfx.unlock();
  myProne = !myProne;
  if (myProne) myCrouchToggle = false;
  sfx.playClick();
});
if (mobEBtn) mobEBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); sfx.unlock();
  if (!isAliveSurvivor()) return;
  const ig = gameState.igla;
  if (ig && !ig.holderId && ig.ammo > 0 && Math.hypot(myPos.x - ig.x, myPos.z - ig.z) < 0.24) {
    net.sendIglaPickup();
    sfx.playClick();
    pushKillfeed(`🚀 <strong>9K38 İGLA AA</strong> alındı! (${ig.ammo} Füze · [2] Kuşan)`);
  } else {
    const toggled = arena.toggleNearestDoor(myPos);
    if (toggled) { sfx.playDoorCreak(toggled.open); net.sendDoorToggle(toggled.id, toggled.open); }
  }
});
if (mobBinoBtn) mobBinoBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); sfx.unlock();
  if (!isAliveSurvivor()) return;
  if (survActiveSlot !== 1) selectSurvSlot(1);
  binoActive = !binoActive;
  sfx.playClick();
});
if (mobIglaFireBtn) mobIglaFireBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); sfx.unlock();
  if (gameState.phase === 'ACTIVE_COMBAT' && isAliveSurvivor() && survActiveSlot === 2 && iHoldIgla() && iglaLocked && iglaLosClear) {
    net.sendIglaFire({ x: camera.position.x, y: camera.position.y, z: camera.position.z });
    iglaLockTime = 0; iglaLocked = false;
  }
});
if (mobW30Btn) mobW30Btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); sfx.unlock(); activeWeapon = '30mm'; updateHUD(); sfx.playClick(); });
if (mobW105Btn) mobW105Btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); sfx.unlock(); activeWeapon = '105mm'; updateHUD(); sfx.playClick(); });
if (mobFlareBtn) mobFlareBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); sfx.unlock();
  if (gameState.phase === 'ACTIVE_COMBAT' && isMyRole('gunner') && (gameState.flareCooldown || 0) <= 0) net.sendFlareDeploy();
});
if (mobFlirBtn) mobFlirBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); sfx.unlock();
  if (thermalCooldown > 0) return;
  thermalMode = thermalMode === 'whitehot' ? 'color' : 'whitehot';
  setThermalVisuals(thermalMode); sfx.playClick();
});
if (mobZoomBtn) mobZoomBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation(); sfx.unlock();
  gunnerZoomLevel = (gunnerZoomLevel + 1) % zoomFovs.length;
  updateHUD(); sfx.playClick();
});
if (mobFireBtn) {
  const stopMobFire = () => { firingHeld = false; };
  mobFireBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); sfx.unlock();
    try { mobFireBtn.setPointerCapture(e.pointerId); } catch {}
    firingHeld = true;
    tryFireGunner();
  });
  mobFireBtn.addEventListener('pointerup', stopMobFire);
  mobFireBtn.addEventListener('pointercancel', stopMobFire);
}
document.addEventListener('pointerlockchange', () => {
  if (!isPointerLocked()) {
    firingHeld = false;
    draggingCam = false;
  }
  updatePointerLockHint();
  updateMobileControlsUI();
});
document.addEventListener('pointerlockerror', () => updatePointerLockHint());

window.addEventListener('keydown', (e) => {
  if (document.activeElement === nickInput || document.activeElement === serverInput) return;
  const k = e.key.toLowerCase();
  if (k === 'o') {
    sfx.unlock();
    setSettingsOpen(!settingsOpen);
    return;
  }
  if (k === 'escape' && settingsOpen) {
    setSettingsOpen(false);
    return;
  }
  if (k === 'tab') {
    e.preventDefault();
    if (tabScoreboardEl) {
      tabScoreboardEl.classList.remove('hidden');
      if (tabSbMetaEl) tabSbMetaEl.textContent = `TUR ${Math.max(1, gameState.roundNum || 1)} · ${gameState.online ? 'ÇEVRİMİÇİ' : 'YEREL'}`;
      if (tabSbRowsEl) {
        tabSbRowsEl.innerHTML = gameState.players.map((p) => {
          const cls = p.role === 'gunner' ? 'gunner' : (p.alive ? 'alive' : 'dead');
          const st = p.role === 'gunner' ? `AC-130 · ${p.kills || 0} Leş` : (p.alive ? `${p.hp ?? 100} HP` : 'ELENDİ');
          return `<div class="sb-row ${cls}"><span>${p.nick}${p.id === gameState.myId ? ' (Sen)' : ''}</span><strong>${st}</strong></div>`;
        }).join('');
      }
      if (tabSbStatsEl) {
        const acc = matchStats.shots > 0 ? Math.round((matchStats.hits / matchStats.shots) * 100) : 0;
        tabSbStatsEl.innerHTML = `<span>Mesafe: <strong>${Math.round(matchStats.distM)}m</strong></span><span>Atış: <strong>${matchStats.shots}</strong></span><span>İsabet: <strong>%${acc}</strong></span><span>Çöken: <strong>${matchStats.collapses}</strong></span>`;
      }
    }
    return;
  }
  if (settingsOpen) return;
  sfx.unlock();
  keys.add(k);
  if (k === ' ' && myGrounded && (gameState.phase !== 'ACTIVE_COMBAT' || isMyRole('survivor'))) {
    if (myProne) { myProne = false; } // Space stands up cleanly from prone!
    else { myVelY = PLAYER.jumpVel; myGrounded = false; }
  }
  if ((k === 'z' || k === 'x') && !isGunnerNowPhase() && (gameState.phase === 'LOBBY' || gameState.phase === 'HIDE_AND_TAKEOFF' || gameState.phase === 'ACTIVE_COMBAT')) {
    myProne = !myProne;
    if (myProne) myCrouchToggle = false;
    sfx.playClick();
  }
  if (k === 'c' && !isGunnerNowPhase() && (gameState.phase === 'LOBBY' || gameState.phase === 'HIDE_AND_TAKEOFF' || gameState.phase === 'ACTIVE_COMBAT')) {
    myCrouchToggle = !myCrouchToggle;
    if (myCrouchToggle) myProne = false;
    sfx.playClick();
  }
  if (k === 'e' && isAliveSurvivor() && (gameState.phase === 'HIDE_AND_TAKEOFF' || gameState.phase === 'ACTIVE_COMBAT')) {
    const ig = gameState.igla;
    if (ig && !ig.holderId && ig.ammo > 0 && Math.hypot(myPos.x - ig.x, myPos.z - ig.z) < 0.24) {
      net.sendIglaPickup();
      sfx.playClick();
      pushKillfeed(`🚀 <strong>9K38 İGLA AA</strong> alındı! (${ig.ammo} Füze · [2] Kuşan)`);
    } else {
      const toggled = arena.toggleNearestDoor(myPos);
      if (toggled) { sfx.playDoorCreak(toggled.open); net.sendDoorToggle(toggled.id, toggled.open); }
    }
  }
  if (isAliveSurvivor() && (gameState.phase === 'HIDE_AND_TAKEOFF' || gameState.phase === 'ACTIVE_COMBAT')) {
    if (k === '1') selectSurvSlot(1);
    else if (k === '2') selectSurvSlot(2);
  }
  if (gameState.phase === 'HIDE_AND_TAKEOFF' && isMyRole('gunner') && k === 'v') {
    transitCamIdx = (transitCamIdx + 1) % 3; manualTransitCam = true; sfx.playClick();
  }
  if (gameState.phase === 'ACTIVE_COMBAT' && isMyRole('gunner')) {
    if (k === '1') { activeWeapon = '30mm'; updateHUD(); sfx.playClick(); }
    else if (k === '2') { activeWeapon = '105mm'; updateHUD(); sfx.playClick(); }
    else if (k === 'f') { if ((gameState.flareCooldown || 0) <= 0) net.sendFlareDeploy(); }
    else if (k === 'r') { gunnerAimOffset.set(0, 0); sfx.playClick(); }
    else if (k === 'l') { lrfActive = !lrfActive; sfx.playRadioSquelch(); updateHUD(); }
    else if (k === 't') {
      if (thermalCooldown > 0) return;
      thermalMode = thermalMode === 'whitehot' ? 'color' : 'whitehot';
      setThermalVisuals(thermalMode); sfx.playClick();
    }
  }
  if (gameState.phase === 'ACTIVE_COMBAT' && !isMyRole('gunner') && !isAliveSurvivor()) {
    if (k === 'e') { spectateIdx++; sfx.playClick(); }
    else if (k === 'q') { spectateIdx--; sfx.playClick(); }
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (k === 'tab' && tabScoreboardEl) tabScoreboardEl.classList.add('hidden');
});
window.addEventListener('blur', () => { keys.clear(); firingHeld = false; draggingCam = false; updatePointerLockHint(); });
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (inEntryScreen || settingsOpen) return;
  sfx.unlock();
  if (e.pointerType === 'touch' || isMobileDevice) {
    if (e.pointerId !== joyPointerId && lookPointerId === null) {
      lookPointerId = e.pointerId;
      lookLast = { x: e.clientX, y: e.clientY };
    }
    return;
  }
  // Always lock pointer during active play (both gunner & survivor!) so cursor never leaves window
  if (shouldLockPointer() && !isPointerLocked()) {
    requestGamePointerLock();
  }
  if (gameState.phase === 'ACTIVE_COMBAT' && isMyRole('gunner')) {
    if (e.button === 0) { firingHeld = true; tryFireGunner(); }
    if (e.button === 2) {
      gunnerZoomLevel = (gunnerZoomLevel + 1) % zoomFovs.length;
      updateHUD(); sfx.playClick();
    }
    return;
  }
  if ((gameState.phase === 'HIDE_AND_TAKEOFF' || gameState.phase === 'ACTIVE_COMBAT') && isAliveSurvivor()) {
    if (e.button === 2 && survActiveSlot === 1) {
      binoActive = !binoActive;
      sfx.playClick();
      return;
    }
    if (gameState.phase === 'ACTIVE_COMBAT' && e.button === 0 && survActiveSlot === 2 && iHoldIgla() && iglaLocked && iglaLosClear) {
      net.sendIglaFire({ x: camera.position.x, y: camera.position.y, z: camera.position.z });
      iglaLockTime = 0;
      iglaLocked = false;
      return;
    }
  }
  if (gameState.phase === 'ACTIVE_COMBAT' && !isMyRole('gunner') && !isAliveSurvivor()) {
    if (e.button === 0) { spectateIdx++; sfx.playClick(); }
    else if (e.button === 2) { spectateIdx--; sfx.playClick(); }
    return;
  }
  if (e.button === 0 || e.button === 2) {
    draggingCam = true;
    lastMouse = { x: e.clientX, y: e.clientY };
  }
});
window.addEventListener('pointerup', (e) => {
  if (e.pointerId === lookPointerId) lookPointerId = null;
  if (!isMobileDevice || e.pointerType !== 'touch') { firingHeld = false; draggingCam = false; }
});
window.addEventListener('pointercancel', (e) => {
  if (e.pointerId === lookPointerId) lookPointerId = null;
});

window.addEventListener('pointermove', (e) => {
  if (settingsOpen) return;
  if (e.pointerId === lookPointerId) {
    const dx = e.clientX - lookLast.x, dy = e.clientY - lookLast.y;
    lookLast = { x: e.clientX, y: e.clientY };
    const ts = userPrefs.tsens || 1.0;
    const inv = userPrefs.invertY ? -1 : 1;
    if (gameState.phase === 'ACTIVE_COMBAT' && isMyRole('gunner')) {
      const zoomScale = THREE.MathUtils.clamp(camera.fov / zoomFovs[0], 0.22, 1.0);
      gunnerAimOffset.x = THREE.MathUtils.clamp(gunnerAimOffset.x + dx * 0.0042 * zoomScale * ts, -1.85, 1.85);
      gunnerAimOffset.y = THREE.MathUtils.clamp(gunnerAimOffset.y - dy * 0.0042 * zoomScale * ts * inv, -1.45, 1.45);
    } else {
      camYaw -= dx * 0.0058 * ts;
      camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0048 * ts * inv, -1.25, 1.35);
    }
    return;
  }
  ndcMouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  ndcMouse.y = -(e.clientY / window.innerHeight) * 2 + 1;

  if (gameState.phase === 'ACTIVE_COMBAT' && isMyRole('gunner')) {
    if (isPointerLocked()) {
      // Relative pointer-locked gimbal slew (zoom-scaled + user sensitivity!)
      const zoomScale = THREE.MathUtils.clamp(camera.fov / zoomFovs[0], 0.22, 1.0);
      const ms = userPrefs.sens || 1.0;
      const inv = userPrefs.invertY ? -1 : 1;
      gunnerAimOffset.x = THREE.MathUtils.clamp(gunnerAimOffset.x + e.movementX * 0.0032 * zoomScale * ms, -1.85, 1.85);
      gunnerAimOffset.y = THREE.MathUtils.clamp(gunnerAimOffset.y - e.movementY * 0.0032 * zoomScale * ms * inv, -1.45, 1.45);
    } else {
      gunnerAimOffset.set(ndcMouse.x * 1.45, ndcMouse.y * 1.05);
    }
    return;
  }

  if (isPointerLocked()) {
    const ms = userPrefs.sens || 1.0;
    const inv = userPrefs.invertY ? -1 : 1;
    camYaw -= e.movementX * 0.0028 * ms;
    camPitch = THREE.MathUtils.clamp(camPitch + e.movementY * 0.0025 * ms * inv, -1.25, 1.35);
    return;
  }

  if (draggingCam) {
    const dx = e.clientX - lastMouse.x, dy = e.clientY - lastMouse.y;
    lastMouse = { x: e.clientX, y: e.clientY };
    camYaw -= dx * 0.0055;
    camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.0045, -1.25, 1.35);
  }
});

renderer.domElement.addEventListener('wheel', (e) => {
  if (settingsOpen) return;
  if (gameState.phase === 'ACTIVE_COMBAT' && isMyRole('gunner')) {
    gunnerZoomLevel = THREE.MathUtils.clamp(gunnerZoomLevel + (e.deltaY > 0 ? -1 : 1), 0, zoomFovs.length - 1);
    updateHUD();
  }
});

window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setSize(w, h); composer.setSize(w, h);
  bloomPass.setSize(Math.max(1, Math.floor(w / 3)), Math.max(1, Math.floor(h / 3))); // 1/3-res speed!
});

function isGunnerNowPhase() { return isMyRole('gunner'); }

function tryFireGunner() {
  if (gameState.phase !== 'ACTIVE_COMBAT' || !isMyRole('gunner') || weaponCooldown > 0) return;
  if (activeWeapon === '30mm' && barrelHeat >= 0.98) return;
  const wDef = MATCH.weapons[activeWeapon];
  if (gameState.ammo[activeWeapon] > 0) {
    const origin = ac130.getMuzzlePosition(activeWeapon);
    // Realistic subtle ballistic wind drift matched to current weather (stronger in rain/storm!)
    const windKt = currentWeather === 'storm' ? 0.055 : (currentWeather === 'rain' ? 0.028 : (currentWeather === 'cloudy' ? 0.014 : 0.005));
    const tgt = gunnerAimPoint.clone().add(
      new THREE.Vector3(windKt + (Math.random() - 0.5) * wDef.spread * 2, 0, (Math.random() - 0.5) * wDef.spread * 2)
    );
    net.sendGunnerShot(activeWeapon, { x: origin.x, y: origin.y, z: origin.z }, { x: tgt.x, y: tgt.y, z: tgt.z });
    matchStats.shots++;
    if (activeWeapon === '30mm') {
      barrelHeat = Math.min(1.0, barrelHeat + 0.055);
      sfx.playBrassShellClink();
    }
    weaponCooldown = wDef.cooldown;
  }
}

// ===== MAIN LOOP =====
const clock = new THREE.Clock();
let poseTimer = 0, hudTimer = 0, orbitPreviewTime = 0;
const moveVec = new THREE.Vector3(), tmpFocus = new THREE.Vector3();
// Pre-allocated scratch vectors -> ZERO per-frame GC allocation stutter!
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3();
const _rightVec = new THREE.Vector3(), _sideVec = new THREE.Vector3();
const _desired = new THREE.Vector3(), _hitPoint = new THREE.Vector3();
const _camTarget = new THREE.Vector3(), _rightLean = new THREE.Vector3();
const _lookDir = new THREE.Vector3(), _lookTarget = new THREE.Vector3();
const _arenaCenterVec = new THREE.Vector3(ARENA.center.x, ARENA.floorY, ARENA.center.z);

function animate() {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, clock.getDelta());
  const dt = hitStopTimer > 0 ? rawDt * 0.12 : rawDt;
  if (hitStopTimer > 0) hitStopTimer = Math.max(0, hitStopTimer - rawDt);

  skyMat.uniforms.uTime.value += dt;
  oceanMat.uniforms.uTime.value += dt;
  flirPass.uniforms.uTime.value += rawDt;
  flirPass.uniforms.uContrast.value = VISUAL_TUNING.FLIR_CONTRAST;
  flirPass.uniforms.uNoise.value = VISUAL_TUNING.FLIR_NOISE;
  flirPass.uniforms.uScanline.value = VISUAL_TUNING.SCANLINE_OPACITY;
  flirJitter = Math.max(0, flirJitter - rawDt * 2.4);
  flirPass.uniforms.uJitter.value = flirJitter;
  flirPass.uniforms.uWhiteout.value = flirFlash;
  orbitPreviewTime += dt;

  net.stepLocal(dt, arena, ac130);
  physics.update(dt);
  arena.update(dt, camera.position, thermalMgr.isActive());
  flareFX.update(dt);
  iglaMissiles.update(dt, ac130.root, flareFX, (p, n) => arena.raycastBuildingHit(p, n));

  const phase = gameState.phase;
  const area = phase === 'LOBBY' ? 'lobby' : 'arena';
  const isGunnerNow = isMyRole('gunner');

  // Update 3D world pickup for 9K38 Igla (snapped cleanly to exact floor/rubble where spawned or dropped!)
  const igWorld = gameState.igla;
  const showPickup = Boolean(igWorld && !igWorld.holderId && igWorld.ammo > 0 && (phase === 'HIDE_AND_TAKEOFF' || phase === 'ACTIVE_COMBAT'));
  iglaPickupGroup.visible = showPickup;
  if (showPickup) {
    const floorHere = arena.getFloorY(igWorld.x, igWorld.z, 'arena');
    iglaPickupGroup.position.set(igWorld.x, floorHere + 0.024 + Math.sin(orbitPreviewTime * 3.0) * 0.005, igWorld.z);
    iglaPickupGroup.rotation.y += dt * 1.1;
    iglaPickupLight.position.set(igWorld.x, floorHere + 0.064, igWorld.z);
    iglaPickupLight.intensity = thermalMgr.isActive() ? 0 : 0.55;
  } else {
    iglaPickupLight.intensity = 0;
  }
  if (missileWarnTimer > 0) missileWarnTimer = Math.max(0, missileWarnTimer - dt);
  if (missileWarnEl) missileWarnEl.classList.toggle('hidden', !(isGunnerNow && phase === 'ACTIVE_COMBAT' && (missileWarnTimer > 0 || iglaMissiles.hasIncoming())));

  const wpNow = WEATHER_PRESETS[currentWeather] || WEATHER_PRESETS.day;
  const isStorm = currentWeather === 'storm';
  const isIndoors = !isGunnerNow && arena.hasOverheadCover(myPos);
  updateRain(dt, wpNow.rainLevel > 0.01 && !(isGunnerNow && phase === 'ACTIVE_COMBAT' && thermalMgr.isActive()), isStorm);
  const weatherAudioMul = isGunnerNow && phase === 'ACTIVE_COMBAT' ? 0.10 : 1.0;
  sfx.setRainLevel(wpNow.rainLevel * weatherAudioMul, isIndoors);
  sfx.setWindLevel((wpNow.windLevel || 0) * weatherAudioMul, isIndoors);
  // Sync exact ocean fog color/density so sea & distant terrain reflections never mismatch!
  oceanMat.uniforms.uFogColor.value.copy(scene.fog.color);
  oceanMat.uniforms.uFogDensity.value = scene.fog.density;

  // Dynamic Karadeniz 3D lightning illumination + delayed crisp thunder (frequent in Fırtına, rare in Yağmurlu!)
  if ((isStorm || currentWeather === 'rain') && !thermalMgr.isActive()) {
    nextLightningTimer -= dt;
    if (nextLightningTimer <= 0) {
      lightningFlash = 1.0;
      nextLightningTimer = isStorm ? (3.2 + Math.random() * 4.2) : (16.0 + Math.random() * 14.0);
      const inten = isStorm ? (0.75 + Math.random() * 0.35) : (0.35 + Math.random() * 0.25);
      const wTag = currentWeather;
      setTimeout(() => { if (currentWeather === wTag) sfx.playThunder(inten); }, isStorm ? (280 + Math.random() * 680) : (900 + Math.random() * 1100));
    }
  }
  if (lightningFlash > 0.005) {
    lightningFlash = Math.max(0, lightningFlash - dt * (isStorm ? 2.4 : 3.2));
    // Double-pulse crisp lightning flicker illuminating ACTUAL 3D Rize buildings, trees & sea!
    const flicker = (lightningFlash > 0.72 || (lightningFlash > 0.36 && lightningFlash < 0.54)) ? lightningFlash : lightningFlash * 0.22;
    if (lightningOverlay) lightningOverlay.style.opacity = String(Math.min(0.42, flicker * 0.42));
    if (!thermalMgr.isActive()) {
      hemiLight.intensity = wpNow.hemiIntensity + flicker * (isStorm ? 1.85 : 0.85);
      hemiLight.color.set(flicker > 0.25 ? '#c6dfff' : wpNow.hemiSky);
    }
  } else if (lightningOverlay && lightningOverlay.style.opacity !== '0') {
    lightningOverlay.style.opacity = '0';
    if (!thermalMgr.isActive()) {
      hemiLight.intensity = wpNow.hemiIntensity;
      hemiLight.color.set(wpNow.hemiSky);
    }
  }
  if (weatherHudPill) {
    weatherHudPill.classList.toggle('hidden', inEntryScreen || phase === 'LOBBY' || (isGunnerNow && thermalMgr.isActive()));
  }

  // TRUE 3D distance-gated engine audio: SILENT when far away at airport, roars only near Rize downtown!
  if (phase === 'HIDE_AND_TAKEOFF') {
    transitElapsed += dt;
    const netElapsed = MATCH.hideAndTakeoffSec - gameState.timer;
    if (Math.abs(netElapsed - transitElapsed) > 0.9) transitElapsed = THREE.MathUtils.lerp(transitElapsed, netElapsed, 0.12);
    const prog = THREE.MathUtils.clamp(transitElapsed / MATCH.hideAndTakeoffSec, 0, 1);
    ac130.updateTakeoffAndTransit(prog, dt);
    const distAC = ac130.root.position.distanceTo(myPos);
    const audible = distAC < 48 ? Math.pow(1 - distAC / 48, 1.5) * 0.72 : 0.0;
    sfx.setEngineLevel(isGunnerNow ? 0.78 : audible);
  } else if (phase === 'ACTIVE_COMBAT') {
    ac130.updateOrbit(dt, (gameState.online && typeof gameState.orbitAngle === 'number') ? gameState.orbitAngle : null);
    ac130.aimAt(gunnerAimPoint);
    const distAC = ac130.root.position.distanceTo(myPos);
    sfx.setEngineLevel(isGunnerNow ? 0.85 : THREE.MathUtils.clamp(1.48 - distAC / 13.5, 0.72, 1.25));
    // Gentle low-frequency camera sway as the AC-130 passes overhead (ZERO positional world-shake!)
    if (!isGunnerNow && !inEntryScreen) {
      const horizDist = Math.hypot(ac130.root.position.x - myPos.x, ac130.root.position.z - myPos.z);
      const passFactor = THREE.MathUtils.clamp(1.0 - horizDist / 11.5, 0, 1);
      const shelterMul = arena.hasOverheadCover(myPos) ? 0.35 : 1.0;
      const targetSway = passFactor * shelterMul;
      overheadSway += (targetSway - overheadSway) * Math.min(1, dt * 3.0);
    } else {
      overheadSway = Math.max(0, overheadSway - dt * 3.0);
    }
  } else {
    overheadSway = Math.max(0, overheadSway - dt * 3.0);
    sfx.setEngineLevel(0);
  }

  // Survivor tension heartbeat + dramatic Low-HP blood & suppression tunnel-vision darkening!
  const meLiveData = gameState.players.find((p) => p.id === gameState.myId);
  const myHpVal = meLiveData ? meLiveData.hp : 100;
  const lowHpFactor = (!isGunnerNow && phase === 'ACTIVE_COMBAT')
    ? THREE.MathUtils.clamp((75 - myHpVal) / 60, 0, 1)
    : 0;
  if (phase === 'ACTIVE_COMBAT' && !isGunnerNow) {
    const exposed = !arena.hasOverheadCover(myPos);
    const fear = Math.max(suppression, lowHpFactor * 0.95, exposed ? 0.36 : 0.12);
    sfx.playHeartbeat(fear);
  }

  // Gentle Black Sea coastal wave ambience (softly fades IN as you walk north toward the sea edge in Lobby!)
  if (inEntryScreen) {
    sfx.setOceanLevel(0.28);
  } else if (phase === 'LOBBY') {
    const shoreDist = Math.max(0, myPos.z - LOBBY.bounds.minZ); // 0 right at north sea parapet!
    const proximity = THREE.MathUtils.clamp(1.0 - shoreDist / 0.72, 0, 1);
    sfx.setOceanLevel(0.08 + proximity * proximity * 0.80);
  } else if (!isGunnerNow && (phase === 'HIDE_AND_TAKEOFF' || phase === 'ACTIVE_COMBAT')) {
    sfx.setOceanLevel(myPos.z < -15.3 ? 0.14 : 0.04);
  } else {
    sfx.setOceanLevel(0.0);
  }

  // Decay suppression effect smoothly + combine with persistent Low-HP pulsing crimson darkening!
  suppression = Math.max(0, suppression - dt * 0.28);
  suppressionOverlay.style.opacity = isGunnerNow ? '0' : String(Math.min(0.95, suppression * 0.95));
  if (lowHpOverlay) {
    const pulse = lowHpFactor > 0.35 ? (0.78 + 0.22 * Math.sin(orbitPreviewTime * (4.5 + lowHpFactor * 5.0))) : 1.0;
    lowHpOverlay.style.opacity = isGunnerNow ? '0' : String(Math.min(0.94, lowHpFactor * pulse));
  }
  if (flirFlashOverlay) {
    flirFlash = Math.max(0, flirFlash - dt * 1.6);
    flirFlashOverlay.style.opacity = String(flirFlash);
  }
  if (gunnerCrosshair) {
    reticleRecoil = Math.max(0, reticleRecoil - dt * 2.2);
    gunnerCrosshair.style.transform = `scale(${(1 + reticleRecoil).toFixed(3)})`;
  }

  // Local player movement
  const meMesh = playerMeshes.get(gameState.myId);
  const meData = gameState.players.find((p) => p.id === gameState.myId);
  const canWalk = !inEntryScreen && (phase === 'LOBBY' || ((phase === 'HIDE_AND_TAKEOFF' || phase === 'ACTIVE_COMBAT') && !isGunnerNow && meData?.alive));

  let moveSpeed = 0;
  const crouch = (myCrouchToggle || keys.has('control')) && !myProne;
  const targetLean = (!isGunnerNow && canWalk) ? ((keys.has('v') ? 1 : 0) - (keys.has('q') ? 1 : 0)) : 0;
  leanVal += (targetLean - leanVal) * Math.min(1, dt * 12);
  if (stanceBadge) {
    stanceBadge.textContent = myProne ? 'YATIK [Z]' : (crouch ? 'EĞİLİK [C]' : 'AYAKTA');
    stanceBadge.classList.toggle('prone', myProne);
    stanceBadge.classList.toggle('crouch', crouch);
  }
  if (canWalk) {
    _fwd.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    _right.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
    moveVec.set(0, 0, 0);
    if (keys.has('w')) moveVec.add(_fwd);
    if (keys.has('s')) moveVec.sub(_fwd);
    if (keys.has('d')) moveVec.add(_right);
    if (keys.has('a')) moveVec.sub(_right);
    const joyMag = Math.hypot(mobileMove.x, mobileMove.y);
    if (joyMag > 0.08) {
      moveVec.addScaledVector(_right, mobileMove.x);
      moveVec.addScaledVector(_fwd, -mobileMove.y);
    }
    if (moveVec.lengthSq() > 0) {
      moveVec.normalize();
      const wantsSprint = (keys.has('shift') || joyMag > 0.88) && !crouch && !myProne && stamina > 0.05;
      if (wantsSprint) stamina = Math.max(0, stamina - dt * 0.28);
      else stamina = Math.min(1, stamina + dt * 0.18);
      if (stamina < 0.28 && !isGunnerNow && phase === 'ACTIVE_COMBAT') sfx.playBreath(1 - stamina / 0.28);
      moveSpeed = myProne ? PLAYER.proneSpeed : (crouch ? PLAYER.crouchSpeed : (wantsSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed));
      const stepDist = moveSpeed * dt;
      myPos.addScaledVector(moveVec, stepDist);
      if (phase !== 'LOBBY') matchStats.distM += stepDist * 100;
      myYaw = Math.atan2(-moveVec.x, -moveVec.z);
      if (myGrounded && !myProne) {
        stepAccum += dt * (wantsSprint ? 3.2 : (crouch ? 1.5 : 2.2));
        if (stepAccum >= 1.0) {
          stepAccum = 0;
          const bHere = phase === 'LOBBY' ? null : arena.getBuildingAt(myPos);
          const surf = phase === 'LOBBY' ? 'granite' : (bHere?.id === 'mosque' ? 'carpet' : (bHere ? 'marble' : 'asphalt'));
          sfx.playFootstep(wantsSprint, crouch, surf);
        }
      }
    } else {
      stamina = Math.min(1, stamina + dt * 0.28);
      stepAccum = 0.7;
    }
    myVelY -= PLAYER.gravity * dt;
    myPos.y += myVelY * dt;
    const floorY = arena.getFloorY(myPos.x, myPos.z, area);
    if (myPos.y <= floorY) {
      if (!myGrounded && myVelY < -0.18) landingDip = Math.min(0.011, Math.abs(myVelY) * 0.018);
      // Smoothly climb marble mosque steps & slopes with zero snappy bounce!
      myPos.y = myGrounded ? THREE.MathUtils.lerp(myPos.y, floorY, Math.min(1, dt * 20)) : floorY;
      myVelY = 0;
      myGrounded = true;
    } else if (myGrounded && Math.abs(myPos.y - floorY) < 0.032) {
      myPos.y = THREE.MathUtils.lerp(myPos.y, floorY, Math.min(1, dt * 20));
    }
    arena.resolveCollision(myPos, area);

    poseTimer += dt;
    if (poseTimer >= 0.085) {
      const moved = Math.abs(myPos.x - lastSentPose.x) > 0.002 || Math.abs(myPos.y - lastSentPose.y) > 0.002 || Math.abs(myPos.z - lastSentPose.z) > 0.002;
      const turned = Math.abs(myYaw - lastSentPose.rotY) > 0.04;
      const stanceChg = crouch !== lastSentPose.crouch || myProne !== lastSentPose.prone || (moveSpeed === 0 && lastSentPose.speed !== 0);
      if (moved || turned || stanceChg) {
        poseTimer = 0;
        lastSentPose = { x: myPos.x, y: myPos.y, z: myPos.z, rotY: myYaw, crouch, prone: myProne, speed: moveSpeed };
        net.sendPlayerPose(lastSentPose);
      }
    }
  }

  // Thermal battery & cooldown
  if (phase === 'ACTIVE_COMBAT' && isGunnerNow) {
    if (thermalCooldown > 0) {
      thermalCooldown = Math.max(0, thermalCooldown - dt);
      if (thermalCooldown === 0) thermalCharge = 1.0;
    } else if (thermalMode === 'whitehot') {
      thermalCharge = Math.max(0, thermalCharge - dt / MATCH.thermal.maxDurationSec);
      if (thermalCharge <= 0) {
        thermalMode = 'color';
        thermalCooldown = MATCH.thermal.cooldownSec;
        setThermalVisuals('color');
      }
    } else {
      thermalCharge = Math.min(1.0, thermalCharge + (dt / MATCH.thermal.maxDurationSec) * MATCH.thermal.rechargeRate);
    }
  }

  arena.updateRoofCutaway(myPos, isGunnerNow || phase === 'LOBBY');

  // Keep body.gunner-active synchronized to hide OS cursor strictly in gunner mode
  document.body.classList.toggle('gunner-active', isGunnerNow && phase === 'ACTIVE_COMBAT');

  if (meMesh && meData?.alive && !(isGunnerNow && phase !== 'LOBBY' && phase !== 'ROUND_END')) {
    const isFPS = !inEntryScreen && !isGunnerNow && (phase === 'HIDE_AND_TAKEOFF' || phase === 'ACTIVE_COMBAT');
    meMesh.bodyRoot.visible = !isFPS; // Hide own body in 1st-person so camera never clips inside head!
    meMesh.getLabelSprite().visible = !isFPS && !isGunnerNow;
    meMesh.group.position.copy(myPos);
    meMesh.group.rotation.y = isFPS ? camYaw : myYaw;
    meMesh.updateAnim(dt, moveSpeed, crouch, myGrounded, camPitch, myProne, leanVal);
  }
  for (const p of gameState.players) {
    if (p.id === gameState.myId) continue;
    const ch = playerMeshes.get(p.id);
    if (!ch || !p.alive) continue;
    const tgt = remoteTargets.get(p.id);
    if (tgt) {
      const k = Math.min(1, dt * 14);
      ch.group.position.x += (tgt.x - ch.group.position.x) * k;
      ch.group.position.y += (tgt.y - ch.group.position.y) * k;
      ch.group.position.z += (tgt.z - ch.group.position.z) * k;
      let dAng = tgt.rotY - ch.group.rotation.y;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      ch.group.rotation.y += dAng * k;
    }
    ch.updateAnim(dt, p.speed || 0, p.crouch || false, true, 0, p.prone || false);
  }

  weaponCooldown = Math.max(0, weaponCooldown - dt);
  if (firingHeld) tryFireGunner();

  // ===== CAMERA =====
  previewChar.group.visible = inEntryScreen;
  entryFillLight.intensity = inEntryScreen ? 0.72 : 0; // Intensity toggle -> ZERO shader recompilation!
  lobbyMonumentGroup.visible = inEntryScreen || phase === 'LOBBY';
  if (meMesh) meMesh.group.visible = !inEntryScreen && (phase === 'LOBBY' || phase === 'ROUND_END' || (Boolean(meData?.alive) && !isGunnerNow));
  if (inEntryScreen) {
    // Live 3D Character Studio Turntable framed cleanly in the open RIGHT half of the screen!
    previewIdleTime += dt;
    if (!previewDragging && previewIdleTime > 3.0) {
      previewTargetYaw += dt * 0.38;
    }
    previewYaw += (previewTargetYaw - previewYaw) * Math.min(1, dt * 10);
    previewBounce = Math.max(0, previewBounce - dt * 4.5);
    const bounceY = Math.sin(previewBounce * Math.PI) * 0.004;
    const breath = 1.0 + Math.sin(orbitPreviewTime * 2.6) * 0.008;
    previewChar.group.position.set(PREVIEW_POS.x, PREVIEW_POS.y + bounceY, PREVIEW_POS.z);
    previewChar.group.rotation.y = previewYaw;
    previewChar.group.scale.set(1, breath, 1);

    // Shift camera/target along +X (= LEFT when looking +Z!) so character stands centered in the open RIGHT area beside #entry-card!
    const dist = 0.092;
    const focusY = PREVIEW_POS.y + PLAYER.height * 0.52;
    const camRightShift = window.innerWidth > 780 ? 0.019 : 0;
    camera.position.set(PREVIEW_POS.x + camRightShift, focusY + 0.006, PREVIEW_POS.z - dist);
    camera.lookAt(PREVIEW_POS.x + camRightShift, focusY, PREVIEW_POS.z + 0.06);
    if (Math.abs(camera.fov - 38) > 0.2) {
      camera.fov = 38;
      camera.updateProjectionMatrix();
    }
    tmpFocus.set(PREVIEW_POS.x, PREVIEW_POS.y, PREVIEW_POS.z);
  } else if (phase === 'HIDE_AND_TAKEOFF' && isGunnerNow) {
    // Silky-smooth steady world-space Gunner EO/IR camera gliding from Rize-Artvin Airport straight onto Rize plaza!
    const tState = ac130.getTransitCamState();
    camera.position.copy(tState.pos);
    camera.lookAt(tState.look);
    if (transitCamName) transitCamName.textContent = 'EO/IR TOPÇU KAMERASI';
    tmpFocus.copy(tState.look);
  } else if (phase === 'ACTIVE_COMBAT' && isGunnerNow) {
    // Clear below-orbit EO/IR gimbal smoothly rotating toward mouse-driven plaza aim target!
    const gPos = ac130.getGunnerCameraPos();
    camera.position.copy(gPos);

    // Map screen-offset into orbit-relative Right / Forward vectors so aiming feels totally natural!
    _rightVec.subVectors(_arenaCenterVec, gPos);
    _rightVec.y = 0; _rightVec.normalize();
    _sideVec.set(-_rightVec.z, 0, _rightVec.x);
    _desired.copy(_arenaCenterVec)
      .addScaledVector(_sideVec, gunnerAimOffset.x * 1.15)
      .addScaledVector(_rightVec, gunnerAimOffset.y * 1.15);

    gunnerLookTarget.lerp(_desired, Math.min(1, dt * 8.0));
    camera.lookAt(gunnerLookTarget);
    // Smooth optical zoom interpolation between WIDE / MED / NARO + brief firing zoom-in punch!
    gunshipPunchFov = Math.max(0, gunshipPunchFov - dt * 9.0);
    const targetGunnerFov = Math.max(9, zoomFovs[gunnerZoomLevel] - gunshipPunchFov);
    if (Math.abs(camera.fov - targetGunnerFov) > 0.06) {
      camera.fov += (targetGunnerFov - camera.fov) * Math.min(1, dt * 11);
      camera.updateProjectionMatrix();
    }

    // Center reticle raycasts straight onto the arena ground (snapped to exact street/step elevation!)
    raycaster.setFromCamera(centerNDC, camera);
    if (raycaster.ray.intersectPlane(aimGroundPlane, _hitPoint)) {
      _hitPoint.y = arena.getFloorY(_hitPoint.x, _hitPoint.z, 'arena');
      gunnerAimPoint.copy(_hitPoint);
    }
    blastRing.visible = true;
    blastRing.position.set(gunnerAimPoint.x, gunnerAimPoint.y + 0.015, gunnerAimPoint.z);
    blastRing.scale.setScalar(MATCH.weapons[activeWeapon].blastRadius);
    blastRing.material.color.set(activeWeapon === '105mm' ? '#fb923c' : '#e2f5ee');
    tmpFocus.set(ARENA.center.x, 0, ARENA.center.z);
  } else if (phase === 'ROUND_END') {
    blastRing.visible = false;
    const ang = orbitPreviewTime * 0.22;
    camera.position.set(ARENA.center.x + Math.sin(ang) * 2.1, ARENA.floorY + 1.05, ARENA.center.z + Math.cos(ang) * 2.1);
    camera.lookAt(ARENA.center.x, ARENA.floorY + 0.12, ARENA.center.z);
    tmpFocus.set(ARENA.center.x, 0, ARENA.center.z);
  } else if (phase === 'LOBBY') {
    if (Math.abs(camera.fov - 58) > 0.2) {
      camera.fov += (58 - camera.fov) * Math.min(1, dt * 8);
      camera.updateProjectionMatrix();
    }
    const dist = 0.42;
    const floorHere = arena.getFloorY(myPos.x, myPos.z, area);
    _camTarget.set(myPos.x, myPos.y + PLAYER.height * 0.78, myPos.z);
    if (camPitch < 0) _camTarget.y += Math.sin(-camPitch) * 0.35;
    const desiredX = _camTarget.x + Math.sin(camYaw) * Math.cos(camPitch) * dist;
    const desiredY = Math.max(floorHere + 0.015, _camTarget.y + Math.sin(camPitch) * dist);
    const desiredZ = _camTarget.z + Math.cos(camYaw) * Math.cos(camPitch) * dist;
    if (lobbyCamBlend < 1.0) {
      lobbyCamBlend = Math.min(1.0, lobbyCamBlend + dt * 1.45);
      const ease = 1 - Math.pow(1 - lobbyCamBlend, 3);
      camera.position.set(
        THREE.MathUtils.lerp(_lastEntryCamPos.x, desiredX, ease),
        THREE.MathUtils.lerp(_lastEntryCamPos.y, desiredY, ease),
        THREE.MathUtils.lerp(_lastEntryCamPos.z, desiredZ, ease)
      );
    } else {
      camera.position.set(desiredX, desiredY, desiredZ);
    }
    camera.lookAt(_camTarget);
    tmpFocus.set(myPos.x, 0, myPos.z);
  } else {
    // True FIRST-PERSON (FPS) camera with Stand / Crouch / Prone (Z) + Tactical Lean (Q/V) + Strafe Roll + Landing Dip!
    landingDip = Math.max(0, landingDip - dt * 0.045);
    const bobAmp = userPrefs.headBob ? (myProne ? 0.0008 : 0.0018) : 0.0;
    const bob = moveSpeed > 0.03 ? Math.sin(orbitPreviewTime * (moveSpeed > 0.30 ? 15 : 10)) * bobAmp : 0;
    const binoSwayY = (binoActive && survActiveSlot === 1) ? Math.sin(orbitPreviewTime * 1.9) * 0.0007 : 0;
    const binoSwayZ = (binoActive && survActiveSlot === 1) ? Math.cos(orbitPreviewTime * 1.3) * 0.004 : 0;
    const eyeH = (myProne ? PLAYER.height * 0.22 : (crouch ? PLAYER.height * 0.54 : PLAYER.height * 0.86)) + bob + binoSwayY - landingDip;
    const strafeInput = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0) + (Math.abs(mobileMove.x) > 0.15 ? mobileMove.x : 0);
    strafeRoll += (strafeInput * -0.022 - strafeRoll) * Math.min(1, dt * 9);
    _rightLean.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
    camera.position.set(myPos.x, myPos.y + eyeH, myPos.z).addScaledVector(_rightLean, leanVal * 0.012);
    _lookDir.set(
      -Math.sin(camYaw) * Math.cos(camPitch),
      Math.sin(-camPitch),
      -Math.cos(camYaw) * Math.cos(camPitch)
    );
    _lookTarget.copy(camera.position).add(_lookDir);
    camera.lookAt(_lookTarget);
    camera.rotateZ(-leanVal * 0.13 + strafeRoll + binoSwayZ);
    const baseUserFov = userPrefs.fov || 58;
    const baseFov = moveSpeed > 0.32 ? baseUserFov + 5 : (crouch ? baseUserFov - 2 : baseUserFov);
    const targetFov = (binoActive && survActiveSlot === 1) ? 16 : baseFov;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 11);
      camera.updateProjectionMatrix();
    }
    tmpFocus.set(myPos.x, 0, myPos.z);
  }

  // First-person Binoculars overlay & 9K38 Igla 3.0s Lock-On seeker logic (STRICTLY alive survivors + true 3D LOS!)
  const isSurvPlay = !inEntryScreen && isAliveSurvivor() && (phase === 'HIDE_AND_TAKEOFF' || phase === 'ACTIVE_COMBAT');
  if (!isSurvPlay && (binoActive || iglaLocked || iglaLockTime > 0)) {
    binoActive = false; iglaLockTime = 0; iglaLocked = false;
  }
  if (binoOverlay) {
    const showBino = isSurvPlay && binoActive && survActiveSlot === 1;
    binoOverlay.classList.toggle('hidden', !showBino);
    if (showBino && binoReadout) {
      const mDist = Math.round(ac130.root.position.distanceTo(myPos) * 100);
      const distStr = mDist >= 1000 ? `${(mDist / 1000).toFixed(1)}km` : `${mDist}m`;
      binoReadout.textContent = `AC-130 · ${distStr} · 4x`;
    }
  }
  const showIglaVM = isSurvPlay && survActiveSlot === 2 && iHoldIgla() && !binoActive;
  iglaViewmodel.visible = showIglaVM;
  if (iglaOverlay) {
    iglaOverlay.classList.toggle('hidden', !showIglaVM);
    if (showIglaVM) {
      const outdoors = !arena.hasOverheadCover(myPos);
      // Throttle expensive 3D LOS raycast to 10 Hz -> ZERO FPS impact!
      iglaLosTimer -= dt;
      if (iglaLosTimer <= 0) {
        iglaLosTimer = 0.10;
        iglaLosClear = outdoors && arena.hasClearSkyLOS(camera.position, ac130.root.position);
      }
      camera.getWorldDirection(_camFwdScratch);
      _toACScratch.subVectors(ac130.root.position, camera.position).normalize();
      const align = _camFwdScratch.dot(_toACScratch);
      const canLock = phase === 'ACTIVE_COMBAT' && outdoors && iglaLosClear && align > 0.94;
      if (canLock) {
        iglaLockTime = Math.min(3.0, iglaLockTime + dt);
        iglaLocked = iglaLockTime >= 3.0;
        sfx.playIglaTone(iglaLocked);
      } else {
        iglaLockTime = Math.max(0, iglaLockTime - dt * 2.2);
        iglaLocked = false;
      }
      iglaOverlay.classList.toggle('locking', canLock && !iglaLocked);
      iglaOverlay.classList.toggle('locked', iglaLocked);
      if (iglaLockFill) iglaLockFill.style.width = `${Math.round((iglaLockTime / 3.0) * 100)}%`;
      if (iglaStatusEl) {
        if (phase !== 'ACTIVE_COMBAT') iglaStatusEl.textContent = 'AC-130 BEKLENİYOR...';
        else if (!outdoors) iglaStatusEl.textContent = 'DIŞARI ÇIKIN (ÇATI ENGELİ!)';
        else if (!iglaLosClear) iglaStatusEl.textContent = 'GÖRÜŞ KAPALI (BİNA ENGELİ!)';
        else if (iglaLocked) iglaStatusEl.textContent = 'KİLİTLENDİ! [SOL TIK] ATEŞLE';
        else if (canLock) iglaStatusEl.textContent = `KİLİTLENİYOR... ${(3.0 - iglaLockTime).toFixed(1)}s`;
        else iglaStatusEl.textContent = 'UÇAĞA NİŞAN AL (3.0s)';
      }
    } else {
      iglaLockTime = 0; iglaLocked = false; iglaLosClear = false;
    }
  }
  if (fpsDot) fpsDot.classList.toggle('hidden', inEntryScreen || isGunnerNow || !(phase === 'HIDE_AND_TAKEOFF' || phase === 'ACTIVE_COMBAT'));
  if (threatArc) {
    const showThreat = !inEntryScreen && !isGunnerNow && phase === 'ACTIVE_COMBAT';
    threatArc.classList.toggle('hidden', !showThreat);
    if (showThreat) {
      const toACx = ac130.root.position.x - myPos.x;
      const toACz = ac130.root.position.z - myPos.z;
      const acAng = Math.atan2(-toACx, -toACz);
      let rel = acAng - camYaw;
      threatArc.style.transform = `rotate(${(-rel * 180 / Math.PI).toFixed(1)}deg)`;
      const exposed = !arena.hasOverheadCover(myPos);
      threatArc.style.opacity = exposed ? '0.88' : '0.28';
    }
  }

  if (overheadSway > 0.005 && !isGunnerNow && !inEntryScreen) {
    // Subtle smooth angular camera sway only (feels like distant heavy prop wash without shaking the world!)
    camera.rotation.z += Math.sin(orbitPreviewTime * 3.4) * overheadSway * 0.009;
    camera.rotation.x += Math.cos(orbitPreviewTime * 2.5) * overheadSway * 0.004;
  }

  if (screenShake > 0.005) {
    // Trauma-based screen shake with exponential squared falloff!
    const trauma2 = screenShake * screenShake * VISUAL_TUNING.SHAKE_INTENSITY;
    const posAmp = isGunnerNow ? 0.065 : 0.011;
    camera.position.x += (Math.random() - 0.5) * trauma2 * posAmp;
    camera.position.y += (Math.random() - 0.5) * trauma2 * posAmp;
    camera.rotation.z += (Math.random() - 0.5) * trauma2 * (isGunnerNow ? 0.010 : 0.008);
    screenShake = Math.max(0, screenShake - dt * 2.1);
  }

  if (hitmarkerTimer > 0) {
    hitmarkerTimer -= dt;
    hitmarkerEl.classList.remove('hidden');
    hitmarkerEl.classList.toggle('kill', hitmarkerKill);
  } else {
    hitmarkerEl.classList.add('hidden');
    hitmarkerEl.classList.remove('kill');
    hitmarkerKill = false;
  }

  // Reload progress ring around Gunner crosshair (especially crisp for 105mm Howitzer!)
  if (reloadRingEl && reloadRingFg) {
    const wCdMax = MATCH.weapons[activeWeapon].cooldown;
    const showRing = isGunnerNow && phase === 'ACTIVE_COMBAT' && weaponCooldown > 0.16 && wCdMax >= 0.4;
    reloadRingEl.classList.toggle('hidden', !showRing);
    if (showRing) {
      const progress = Math.max(0, Math.min(1, 1 - weaponCooldown / wCdMax));
      reloadRingFg.setAttribute('stroke-dashoffset', (226.2 * (1 - progress)).toFixed(1));
    }
  }

  // Multi-kill streak banner fade timer
  if (streakTimer > 0) {
    streakTimer = Math.max(0, streakTimer - dt);
    if (streakTimer <= 0 && streakBannerEl) streakBannerEl.classList.add('hidden');
  }

  // Live FPS Counter & real frame render time (uses rawDt so 105mm hit-stop never skews FPS!)
  if (userPrefs.showFps && fpsCounterEl) {
    fpsAccum += rawDt; fpsFrames++;
    if (fpsAccum >= 0.40) {
      const fps = Math.round(fpsFrames / fpsAccum);
      const ms = (1000 / Math.max(1, fps)).toFixed(1);
      fpsCounterEl.textContent = `${fps} FPS · ${ms}ms`;
      fpsCounterEl.classList.toggle('warn', fps < 55 && fps >= 30);
      fpsCounterEl.classList.toggle('low', fps < 30);
      fpsAccum = 0; fpsFrames = 0;
    }
  }
  lobbyClockTimer -= dt;
  if (lobbyClockTimer <= 0 && lobbyClockEl && phase === 'LOBBY') {
    lobbyClockTimer = 1.0;
    const now = new Date();
    lobbyClockEl.textContent = now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
  if (rainDropletsEl) {
    const showDrops = userPrefs.droplets && (currentWeather === 'rain' || currentWeather === 'storm') && !isIndoors && !isGunnerNow && !inEntryScreen;
    rainDropletsEl.style.opacity = showDrops ? (currentWeather === 'storm' ? '0.92' : '0.62') : '0';
  }
  if (compassBarEl) {
    const showComp = userPrefs.compass && !inEntryScreen && !isGunnerNow && (phase === 'HIDE_AND_TAKEOFF' || phase === 'ACTIVE_COMBAT');
    compassBarEl.classList.toggle('hidden', !showComp);
    if (showComp) {
      const deg = (((Math.round(-camYaw * 180 / Math.PI)) % 360) + 360) % 360;
      const dirs = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];
      const dirLabel = dirs[Math.round(deg / 45) % 8];
      if (compassDegEl) compassDegEl.textContent = `${dirLabel} ${String(deg).padStart(3, '0')}°`;
      if (compassTrackEl) {
        const l = dirs[(Math.round(deg / 45) + 7) % 8];
        const r = dirs[(Math.round(deg / 45) + 1) % 8];
        compassTrackEl.textContent = `${l}  ·  ${dirLabel}  ·  ${r}`;
      }
      if (compassAcMarkerEl) {
        const acAng = Math.atan2(-(ac130.root.position.x - myPos.x), -(ac130.root.position.z - myPos.z));
        let rel = acAng - camYaw;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        const pct = THREE.MathUtils.clamp(50 + (-rel / (Math.PI * 0.55)) * 45, 8, 92);
        compassAcMarkerEl.style.left = `${pct.toFixed(1)}%`;
        compassAcMarkerEl.style.opacity = phase === 'ACTIVE_COMBAT' ? '1' : '0.35';
      }
    }
  }

  // Smooth 30mm barrel cooling + authentic waterfront props/windsock/buoys/puddles update
  if (barrelHeat > 0) barrelHeat = Math.max(0, barrelHeat - dt * (firingHeld && activeWeapon === '30mm' ? 0.02 : 0.24));
  waterfront.update(dt, orbitPreviewTime, currentWeather);
  if (phase === 'LOBBY' && (currentWeather === 'day' || currentWeather === 'sunset') && !inEntryScreen) {
    seagullCallTimer -= dt;
    if (seagullCallTimer <= 0) {
      seagullCallTimer = 18 + Math.random() * 18;
      sfx.playSeagullCall();
    }
  }

  // Animate realistic gliding Black Sea seagulls & maritime harbor beacons
  const showWowFX = !thermalMgr.isActive();
  seagullGroup.visible = showWowFX && phase !== 'ACTIVE_COMBAT';
  if (seagullGroup.visible) {
    for (const g of gulls) {
      g.angle += dt * g.speed;
      g.flapPhase += dt * g.flapSpeed;
      const gx = LOBBY.center.x + Math.cos(g.angle) * g.radius;
      const gz = LOBBY.center.z + Math.sin(g.angle) * g.radius - 0.55;
      const gy = g.height + Math.sin(orbitPreviewTime * 0.7 + g.flapPhase * 0.3) * 0.05;
      g.group.position.set(gx, gy, gz);
      g.group.rotation.y = -g.angle;
      g.group.rotation.z = 0.22;
      const flap = Math.sin(g.flapPhase) * (Math.sin(orbitPreviewTime * 0.4 + g.angle) > 0.15 ? 0.52 : 0.10);
      g.wL.rotation.z = flap;
      g.wR.rotation.z = -flap;
    }
  }
  beaconRed.visible = showWowFX;
  beaconGreen.visible = showWowFX;
  if (showWowFX) {
    const bPulseR = Math.sin(orbitPreviewTime * 2.8) > 0.35;
    const bPulseG = Math.sin(orbitPreviewTime * 2.8 + Math.PI) > 0.35;
    beaconRed.scale.setScalar(bPulseR ? 1.55 : 0.65);
    beaconGreen.scale.setScalar(bPulseG ? 1.55 : 0.65);
  }

  // Spectator follow camera when eliminated as Survivor during ACTIVE_COMBAT
  const showSpec = !inEntryScreen && !isGunnerNow && phase === 'ACTIVE_COMBAT' && !isAliveSurvivor();
  if (spectateBannerEl) spectateBannerEl.classList.toggle('hidden', !showSpec);
  if (showSpec) {
    const aliveList = gameState.players.filter((p) => p.role === 'survivor' && p.alive);
    if (aliveList.length > 0) {
      const targetP = aliveList[((spectateIdx % aliveList.length) + aliveList.length) % aliveList.length];
      if (spectateNameEl) spectateNameEl.textContent = targetP.nick;
      const tMesh = playerMeshes.get(targetP.id);
      const tx = tMesh ? tMesh.group.position.x : targetP.x;
      const ty = tMesh ? tMesh.group.position.y : targetP.y;
      const tz = tMesh ? tMesh.group.position.z : targetP.z;
      const dist = 0.22;
      _camTarget.set(tx, ty + PLAYER.height * 0.72, tz);
      camera.position.set(
        _camTarget.x + Math.sin(camYaw) * Math.cos(camPitch) * dist,
        Math.max(ty + 0.025, _camTarget.y + Math.sin(camPitch) * dist),
        _camTarget.z + Math.cos(camYaw) * Math.cos(camPitch) * dist
      );
      camera.lookAt(_camTarget);
      tmpFocus.set(tx, ty, tz);
    }
  }

  // Frustum-cull sectors, buildings & trees after camera position/orientation/projection are finalized
  camera.updateMatrixWorld();
  worldOpt.updateVisibility(camera, phase, isGunnerNow);

  // Adaptive crisp shadow frustum + manual throttled shadow updates (zero redundant renders!)
  const isGunnerTransit = isGunnerNow && phase === 'HIDE_AND_TAKEOFF';
  const wantShadow = !isGunnerTransit && !thermalMgr.isActive();
  const desiredSH = (phase === 'ACTIVE_COMBAT' && isGunnerNow) ? 4.8 : (isGunnerTransit ? 3.6 : 2.6);
  if (Math.abs(sunLight.shadow.camera.right - desiredSH) > 0.1) {
    sunLight.shadow.camera.left = -desiredSH;
    sunLight.shadow.camera.right = desiredSH;
    sunLight.shadow.camera.top = desiredSH;
    sunLight.shadow.camera.bottom = -desiredSH;
    sunLight.shadow.camera.updateProjectionMatrix();
  }
  if (skyMat?.uniforms?.uQuality) {
    const targetSkyQ = (isGunnerTransit || gpuInfo.isCpu) ? 0.0 : ((userPrefs.quality === 'high' || userPrefs.quality === 'ultra') ? 1.0 : 0.0);
    if (skyMat.uniforms.uQuality.value !== targetSkyQ) skyMat.uniforms.uQuality.value = targetSkyQ;
  }
  // Cull 182 far Rize-Artvin Airport meshes when downtown or in lobby!
  const wantRzv = camera.position.x > 35 || isGunnerTransit;
  if (wantRzv !== _lastRzvVis && rzvMeshes.length > 0) {
    _lastRzvVis = wantRzv;
    for (let i = 0; i < rzvMeshes.length; i++) rzvMeshes[i].visible = wantRzv;
  }
  skyMesh.position.copy(camera.position);
  sunLight.target.position.copy(tmpFocus);
  sunLight.position.copy(tmpFocus).addScaledVector(sunDir, 18);
  reflFrame++;
  if (wantShadow && (reflFrame % 2 === 1)) renderer.shadowMap.needsUpdate = true;

  hudTimer += dt;
  if (hudTimer >= 0.1) { hudTimer = 0; updateHUD(); }

  // Update interactive prompt (prioritize 9K38 Igla pickup inside buildings or on fallen ally!)
  if (interactPrompt) {
    let promptTxt = '';
    if (isAliveSurvivor() && (phase === 'HIDE_AND_TAKEOFF' || phase === 'ACTIVE_COMBAT')) {
      const ig = gameState.igla;
      if (ig && !ig.holderId && ig.ammo > 0 && Math.hypot(myPos.x - ig.x, myPos.z - ig.z) < 0.24) {
        promptTxt = `[E] 9K38 İgla AA Al (${ig.ammo} Füze)`;
      } else {
        promptTxt = arena.getNearestDoorPrompt(myPos);
      }
    }
    if (promptTxt) {
      interactPrompt.textContent = promptTxt;
      interactPrompt.classList.remove('hidden');
    } else {
      interactPrompt.classList.add('hidden');
    }
  }

  // Update Survivor Tactical Radar Minimap (throttled to 20 Hz)
  if (radarCtx && !isGunnerNow && (phase === 'HIDE_AND_TAKEOFF' || phase === 'ACTIVE_COMBAT')) {
    radarAccum += dt;
    if (radarAccum >= 0.05) {
      drawRadar(radarAccum);
      radarAccum = 0;
    }
  }

  // Zero-thrash planar mirror reflection on Layer 1 (NO shadowMap.enabled or clippingPlanes toggling!)
  if (oceanMat.uniforms.uFastOcean) {
    oceanMat.uniforms.uFastOcean.value = (gpuInfo.isCpu || userPrefs.quality === 'low') ? 1.0 : 0.0;
  }
  const wantRefl = !thermalMgr.isActive() && !(isGunnerNow && phase === 'ACTIVE_COMBAT') && (inEntryScreen || phase === 'LOBBY' || isGunnerTransit || myPos.z < -14.6) && camera.position.y > WATER_Y + 0.02;
  oceanMat.uniforms.uHasReflMap.value = wantRefl ? 1.0 : 0.0;
  if (wantRefl && (reflFrame % 4 === 0)) {
    reflCamera.fov = camera.fov;
    reflCamera.aspect = camera.aspect;
    reflCamera.near = 0.25;
    reflCamera.far = 420;
    reflCamera.updateProjectionMatrix();

    reflCamera.position.set(camera.position.x, 2 * WATER_Y - camera.position.y, camera.position.z);
    camera.getWorldDirection(reflLookDir);
    reflLookPt.set(
      camera.position.x + reflLookDir.x * 100,
      2 * WATER_Y - (camera.position.y + reflLookDir.y * 100),
      camera.position.z + reflLookDir.z * 100
    );
    reflCamera.up.set(0, 1, 0);
    reflCamera.lookAt(reflLookPt);
    reflCamera.updateMatrixWorld();

    reflMatrix.multiplyMatrices(reflCamera.projectionMatrix, reflCamera.matrixWorldInverse);
    oceanMat.uniforms.uReflMatrix.value.copy(reflMatrix);

    const prevRT = renderer.getRenderTarget();
    const prevBg = scene.background;
    const prevAlpha = renderer.getClearAlpha();
    renderer.getClearColor(reflPrevClear);

    scene.background = null;
    renderer.setRenderTarget(reflTarget);
    renderer.setClearColor(reflClearColor, 0.0);
    renderer.clear();
    renderer.render(scene, reflCamera);

    renderer.setRenderTarget(prevRT);
    renderer.setClearColor(reflPrevClear, prevAlpha);
    scene.background = prevBg;
  }

  // Bypass EffectComposer + HalfFloat OutputPass when neither Bloom nor FLIR is active!
  if (bloomPass.enabled || flirPass.enabled) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
}

function drawRadar(dt) {
  const ctx = radarCtx, w = radarCanvas.width, h = radarCanvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(6, 16, 22, 0.92)';
  ctx.fillRect(0, 0, w, h);

  const b = ARENA.bounds;
  const pad = 10;
  const mx = (x) => pad + ((x - b.minX) / (b.maxX - b.minX)) * (w - pad * 2);
  const mz = (z) => pad + ((z - b.minZ) / (b.maxZ - b.minZ)) * (h - pad * 2);

  // Subtle radar rings
  ctx.strokeStyle = 'rgba(63, 184, 141, 0.18)';
  ctx.lineWidth = 1;
  for (const r of [28, 52, 74]) {
    ctx.beginPath(); ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2); ctx.stroke();
  }

  // Draw Kuyumcular Sokağı pedestrian street axis
  if (ARENA.kuyumcularWest && ARENA.kuyumcularEast) {
    ctx.strokeStyle = 'rgba(235, 195, 120, 0.42)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(mx(ARENA.kuyumcularWest.x), mz(ARENA.kuyumcularWest.z));
    ctx.lineTo(mx(ARENA.kuyumcularEast.x), mz(ARENA.kuyumcularEast.z));
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  // Draw ALL 8 real enterable destructible buildings (live collapse state!)
  const bStates = arena.getBuildingStates();
  const blds = [
    [ARENA.mosque, 'CAMİ', bStates.mosque],
    [ARENA.restaurant, 'REST', bStates.restaurant],
    [ARENA.cayhane, 'ÇAY', bStates.cayhane],
    [ARENA.toki, 'TOKİ', bStates.toki],
    [ARENA.ziraat, 'ZİR', bStates.ziraat],
    [ARENA.belediye, 'BEL', bStates.belediye],
    ...(ARENA.pafuli ? [[ARENA.pafuli, 'PAF', bStates.pafuli]] : []),
    ...(ARENA.altinzade ? [[ARENA.altinzade, 'ALT', bStates.altinzade]] : []),
  ];
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  for (const [bl, lbl, st] of blds) {
    const x = mx(bl.x - bl.w / 2), z = mz(bl.z - bl.d / 2);
    const bw = Math.max(8, ((bl.w) / (b.maxX - b.minX)) * (w - pad * 2));
    const bd = Math.max(8, ((bl.d) / (b.maxZ - b.minZ)) * (h - pad * 2));
    const destroyed = st && (st.collapsed || st.collapsing);
    const damaged = st && !destroyed && st.hp < st.maxHp * 0.75;
    ctx.fillStyle = destroyed ? 'rgba(153, 27, 27, 0.55)' : (damaged ? 'rgba(217, 119, 6, 0.45)' : 'rgba(110, 140, 155, 0.38)');
    ctx.fillRect(x, z, bw, bd);
    ctx.strokeStyle = destroyed ? 'rgba(248, 113, 113, 0.85)' : 'rgba(180, 215, 225, 0.45)';
    ctx.strokeRect(x, z, bw, bd);
    if (destroyed) {
      ctx.beginPath(); ctx.moveTo(x + 2, z + 2); ctx.lineTo(x + bw - 2, z + bd - 2);
      ctx.moveTo(x + bw - 2, z + 2); ctx.lineTo(x + 2, z + bd - 2); ctx.stroke();
    }
    ctx.fillStyle = destroyed ? '#fca5a5' : 'rgba(220, 240, 245, 0.85)';
    ctx.fillText(lbl, x + bw / 2, z + bd / 2 + 3);
  }

  // Recent explosion pings
  for (let i = radarPings.length - 1; i >= 0; i--) {
    const pg = radarPings[i];
    pg.age += dt;
    if (pg.age > 2.4) { radarPings.splice(i, 1); continue; }
    const u = pg.age / 2.4;
    ctx.strokeStyle = `rgba(255, 110, 40, ${1 - u})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx(pg.x), mz(pg.z), 3 + u * (pg.heavy ? 18 : 10), 0, Math.PI * 2);
    ctx.stroke();
  }

  // AC-130 orbiting direction indicator along radar rim
  const acDir = Math.atan2(ac130.root.position.z - ARENA.center.z, ac130.root.position.x - ARENA.center.x);
  const rx = w / 2 + Math.cos(acDir) * (w / 2 - 11);
  const rz = h / 2 + Math.sin(acDir) * (h / 2 - 11);
  ctx.fillStyle = '#ff6b35';
  ctx.beginPath(); ctx.arc(rx, rz, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255, 107, 53, 0.35)';
  ctx.beginPath(); ctx.moveTo(rx, rz); ctx.lineTo(w / 2, h / 2); ctx.stroke();

  // Golden AA pickup ping on radar when near building or dropped by a fallen ally!
  const igR = gameState.igla;
  if (igR && !igR.holderId && igR.ammo > 0 && Math.hypot(myPos.x - igR.x, myPos.z - igR.z) < 2.4) {
    ctx.fillStyle = Math.sin(orbitPreviewTime * 8) > 0 ? '#fde047' : '#f59e0b';
    ctx.beginPath(); ctx.arc(mx(igR.x), mz(igR.z), 4.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 7px monospace';
    ctx.fillText('AA', mx(igR.x), mz(igR.z) - 6);
  }

  // Friendly survivor dots
  for (const p of gameState.players) {
    if (p.role !== 'survivor' || !p.alive) continue;
    const isMe = p.id === gameState.myId;
    ctx.fillStyle = isMe ? '#4ade80' : '#38bdf8';
    ctx.beginPath();
    ctx.arc(mx(isMe ? myPos.x : p.x), mz(isMe ? myPos.z : p.z), isMe ? 4 : 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

animate();
