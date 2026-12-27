// Shared game configuration & exact Blender->Three.js coordinates
// 100% Cloud-Hosted Multiplayer (Cloudflare Workers + Durable Objects, $0 Free Tier, zero PC server needed!)
export const SERVER_URL = 'wss://rize-ac130-ws.opiass1953.workers.dev/ws';

// Rapid-tweak visual, post-processing, FLIR & game-feel constants
export const VISUAL_TUNING = {
  EXPOSURE: 1.0,
  BLOOM_STRENGTH: 0.16,
  FLIR_CONTRAST: 1.24,
  FLIR_NOISE: 0.058,
  SCANLINE_OPACITY: 0.022,
  SHAKE_INTENSITY: 1.0,
  PARTICLE_DENSITY: 1.0,
  FOG_DENSITY_MULT: 1.0,
  RAIN_INTENSITY: 1.0,
};

export const MATCH = {
  roleRevealSec: 3.5,
  hideAndTakeoffSec: 34.0, // Realistic slower takeoff & coastal approach so survivors can hide!
  fuelDurationSec: 80.0,
  roundEndSec: 6.5,
  minPlayersToStart: 2, // solo mode fills with smart bots automatically
  botCount: 5,
  thermal: {
    maxDurationSec: 12.0, // continuous thermal battery time
    cooldownSec: 7.0,     // forced overheat cooldown before thermal works again
    rechargeRate: 1.2,    // recharge speed when toggled back to TV (color) early
  },
  weapons: {
    '30mm': {
      id: '30mm',
      label: '30mm GAU-23/A',
      ammo: 120,
      cooldown: 0.14,
      blastRadius: 0.24,
      damage: 42,
      impulse: 3.2,
      spread: 0.045,
      projectileSpeed: 26,
      zoomFov: 32,
    },
    '105mm': {
      id: '105mm',
      label: '105mm M102 Howitzer',
      ammo: 14,
      cooldown: 1.85,
      blastRadius: 0.62,
      damage: 115,
      impulse: 8.5,
      spread: 0.018,
      projectileSpeed: 18,
      zoomFov: 20,
    },
  },
};

export const PLAYER = {
  height: 0.032, // Exact proportional fit inside real Blender Mosque, Restaurant, Çayhane & TOKİ doorways!
  radius: 0.009,
  walkSpeed: 0.24,
  sprintSpeed: 0.40,
  crouchSpeed: 0.14,
  proneSpeed: 0.075,
  jumpVel: 0.36,
  gravity: 1.65,
  maxHp: 100,
};

// Lobby = Brand-new open-air Rize Çay Bardağı Stone Terrace (Rize_Lobby_Terrace in Blender)
export const LOBBY = {
  center: { x: -3.90, y: 0.064, z: -19.76 },
  floorY: 0.064,
  bounds: { minX: -4.38, maxX: -3.42, minZ: -20.11, maxZ: -19.42 },
  teaTower: { x: -3.92, z: -18.803, radius: 0.18 },
  statue: { x: -3.90, z: -19.76, radius: 0.062 },
  spawns: [
    { x: -3.90, z: -19.56 },
    { x: -4.11, z: -19.65 },
    { x: -3.69, z: -19.65 },
    { x: -4.15, z: -19.80 },
    { x: -3.65, z: -19.80 },
    { x: -4.08, z: -19.95 },
    { x: -3.72, z: -19.95 },
    { x: -3.90, z: -19.99 },
  ],
};

// Playable Downtown Arena using EXACT existing Blender footprints (ZERO overlapping buildings!)
export const ARENA = {
  center: { x: -5.05, y: 0.168, z: -14.80 },
  bounds: { minX: -6.22, maxX: -2.86, minZ: -15.86, maxZ: -13.10 },
  floorY: 0.168,
  parkFloorY: 0.144,
  // Exact match to V3_Mosque_Base top surface (stairs & portico face NORTH toward plaza: -Z!)
  mosque: { x: -5.327, y: 0.231, z: -14.366, w: 0.256, d: 0.280, h: 0.18, doorSide: 'north' },
  // Exact match to V3_Rest_Base (door faces east toward plaza: +X)
  restaurant: { x: -5.920, y: 0.172, z: -15.234, w: 0.326, d: 0.326, h: 0.16, doorSide: 'east' },
  // Exact match to V3_Park_CayhanFloor (door faces north toward park path: -Z)
  cayhane: { x: -4.020, y: 0.152, z: -14.860, w: 0.230, d: 0.230, h: 0.11, doorSide: 'west' },
  // Exact match to V4_ExtraToki_Body_0 (door faces south/plaza: +Z)
  toki: { x: -3.251, y: 0.148, z: -15.476, w: 0.440, d: 0.432, h: 0.16, doorSide: 'west' },
  // Exact match to DTD_BLDG_Toki_2 (Ziraat Bankası / İşhanı)
  ziraat: { x: -4.469, y: 0.098, z: -15.408, w: 0.36, d: 0.38, h: 0.26, doorSide: 'south' },
  // Exact match to DTD_BLDG_Toki_3 (Rize Belediyesi Sosyal Tesis / Kafe)
  belediye: { x: -4.017, y: 0.098, z: -15.194, w: 0.34, d: 0.34, h: 0.25, doorSide: 'south' },
  // Google Maps exact: Pafuli Giyim (NORTH side of Kuyumcular Sokağı, small narrow vertical shop facing south!)
  pafuli: { x: -3.555, y: 0.212, z: -13.956, w: 0.235, d: 0.228, h: 0.37, doorSide: 'south' },
  // Google Maps exact: Altınzade Kuyumculuk (#53 Kazım Karabekir Cd., Kuyumcular Sokağı)
  altinzade: { x: -3.348, y: 0.218, z: -13.356, w: 0.38, d: 0.28, h: 0.30, doorSide: 'north' },
  // Kuyumcular Sokağı (Tarihi Rize Çarşısı) axis points
  kuyumcularWest: { x: -4.482, y: 0.195, z: -14.027 },
  kuyumcularEast: { x: -3.000, y: 0.218, z: -13.520 },
  clockTower: { x: -5.416, z: -15.041, radius: 0.068 },
  spawns: [
    { x: -5.18, z: -14.88 },
    { x: -4.96, z: -14.96 },
    { x: -5.56, z: -14.80 },
    { x: -4.42, z: -14.72 },
    { x: -4.22, z: -15.00 },
    { x: -5.66, z: -15.08 },
    { x: -4.94, z: -14.62 },
    { x: -5.10, z: -15.22 },
  ],
};

// Rize-Artvin Airport Runway -> Downtown Orbit (wider majestic gunship orbit!)
export const AC130 = {
  scale: 0.042,
  runwayStart: { x: 286.0, y: 0.142, z: -192.3 },
  runwayEnd: { x: 259.2, y: 0.142, z: -183.1 },
  orbitCenter: { x: -5.10, y: 0.17, z: -14.85 },
  orbitRadius: 9.2,
  orbitAltitude: 5.15,
  orbitAngularSpeed: 0.095, // Wider lumbering orbit so survivors clearly watch the circling gunship!
  bankAngle: 0.34, // ~19.5 deg left wing down
};

export const CHARACTER_OPTIONS = {
  skins: ['#fde2c8', '#f2cfb3', '#e0b088', '#c68b5d', '#9c623d', '#6b3f24'],
  jackets: ['#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#0f766e', '#334155', '#e11d48', '#111827', '#f59e0b'],
  pants: ['#1e293b', '#3f3f46', '#1e3a5f', '#44403c', '#365314', '#57534e'],
  shoes: ['#14171c', '#451a03', '#7f1d1d', '#f1f5f9', '#1e3a5f'],
  hairColors: ['#111827', '#3b2416', '#6b4226', '#a16207', '#9a3412', '#94a3b8'],
  hairStyles: [
    { id: 'short', label: 'Kısa' },
    { id: 'long', label: 'Uzun' },
    { id: 'afro', label: 'Kıvırcık / Bonus' },
    { id: 'bald', label: 'Kel' },
  ],
  beards: [
    { id: 'none', label: 'Yok' },
    { id: 'mustache', label: 'Karadeniz Bıyığı' },
    { id: 'full', label: 'Tam Sakal' },
  ],
  hats: [
    { id: 'none', label: 'Yok' },
    { id: 'bere', label: 'Karadeniz Bere' },
    { id: 'kasket', label: 'Kasket' },
    { id: 'helmet', label: 'Taktik Kask' },
    { id: 'fedora', label: 'Fötr Şapka' },
    { id: 'glasses', label: 'Güneş Gözlüğü' },
  ],
  backpacks: [
    { id: 'none', label: 'Yok' },
    { id: 'bag', label: 'Sırt Çantası' },
    { id: 'vest', label: 'Taktik Yelek' },
    { id: 'caysepeti', label: 'Rize Çay Sepeti' },
  ],
};

export const BOT_NAMES = [
  'LazUşağı',
  'ÇaycıHüseyin',
  'KaradenizFırtına',
  'AyderKral',
  'Rize53',
  'FındıkAvcısı',
  'Sürmeneli',
  'YaylaBeyi',
];
