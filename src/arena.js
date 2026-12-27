import * as THREE from 'three';
import { ARENA, LOBBY, PLAYER } from './config.js?v=2';
import { applyEnhancedGroundMaterials } from './textures.js?v=5';

/**
 * 100% REAL BLENDER BUILDINGS + TRUE GROUND RAYCAST + SOLID WALL COLLISIONS + INTERACTIVE DOORS!
 * - Zero signboards (`SIGN_*` completely removed from Blender & GLB).
 * - True downward raycasting onto real Blender terrain/plaza/slab/floor meshes -> ZERO floating!
 * - Solid wall AABB colliders around ALL 6 enterable real buildings with clear doorway gaps!
 * - Interactive hinged doors (`[E]` to open/close; blasts blow them off into splinters!).
 * - EVERY plaza building (`Şeyh Camii`, `Huzur Restaurant`, `Çayhan Cafe`, `Çarşı / TOKİ`,
 *   `Ziraat Bankası`, `Belediye Tesisi`, `Saat Kulesi`, AND all 82 separated `DTD_BLDG_*` buildings!)
 *   takes blast damage, scorches, shatters, and **physically collapses into smoking rubble**!
 */
export function createArena(scene, physics) {
  const root = new THREE.Group();
  root.name = 'Playable_Arena_Root';
  scene.add(root);

  const destructibles = [];
  const destructibleById = new Map();
  const interiorZones = [];
  const staticColliders = [];
  const wallColliders = []; // { x, z, hw, hd, buildingId }
  const doors = []; // { id, buildingId, label, hinge, mesh, open, angle, targetAngle, x, z, hw, hd, intact }
  const trees = {}; // grouped destructible park & plaza trees!
  const groundMeshes = [];
  const solidWallMeshes = []; // EXACT rendered 3D building triangles for pixel-accurate horizontal raycast collisions!
  const blockerMeshes = []; // ALL intact building walls, bodies, roofs, ceilings & domes for Igla LOS + missile collision!
  const losRay = new THREE.Raycaster();
  const losDir = new THREE.Vector3();
  const wallRay = new THREE.Raycaster();
  const wallProbeOrigin = new THREE.Vector3();
  const probeDirs = [
    new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(0.707, 0, 0.707), new THREE.Vector3(-0.707, 0, 0.707),
    new THREE.Vector3(0.707, 0, -0.707), new THREE.Vector3(-0.707, 0, -0.707),
  ];
  const groundRay = new THREE.Raycaster();
  const downDir = new THREE.Vector3(0, -1, 0);
  const rayOrigin = new THREE.Vector3();
  const floorCache = new Map();
  let nextId = 1;

  // 4-Light Persistent Pool (replaces 19+ PointLights -> 5x cheaper PBR pixel shader & zero shader recompilation!)
  const virtualLights = [];
  const POOL_SIZE = 4;
  const lightPool = [];
  for (let i = 0; i < POOL_SIZE; i++) {
    const pl = new THREE.PointLight('#ffe4b5', 0, 0.5, 0);
    pl.position.set(0, -100, 0);
    pl.visible = true;
    root.add(pl);
    lightPool.push(pl);
  }
  let currentNightBoost = 0;
  let currentArea = 'lobby';
  let arenaUpdateTick = 0;
  const interiorEntries = [];

  function addInteriorLight(x, y, z, color = '#ffdfb0', intensity = 0.45, dist = 0.48, nightMul = 0.65) {
    virtualLights.push({
      x, y, z,
      color: new THREE.Color(color),
      baseIntensity: intensity,
      dist,
      nightMul,
    });
  }

  function updateLightPool(focusPos, thermalOn = false) {
    if (thermalOn || !focusPos) {
      for (let i = 0; i < POOL_SIZE; i++) lightPool[i].intensity = 0;
      return;
    }
    const candidates = [];
    for (let i = 0; i < virtualLights.length; i++) {
      const v = virtualLights[i];
      const dx = v.x - focusPos.x;
      const dy = v.y - focusPos.y;
      const dz = v.z - focusPos.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      const maxR = v.dist * 3.8;
      if (d2 <= maxR * maxR) candidates.push({ v, d2 });
    }
    candidates.sort((a, b) => a.d2 - b.d2);
    for (let i = 0; i < POOL_SIZE; i++) {
      const pl = lightPool[i];
      if (i < candidates.length) {
        const v = candidates[i].v;
        pl.position.set(v.x, v.y, v.z);
        pl.color.copy(v.color);
        pl.intensity = v.baseIntensity * (1.0 + currentNightBoost * v.nightMul);
        pl.distance = v.dist * (1.0 + currentNightBoost * 0.25);
      } else {
        pl.intensity = 0;
      }
    }
  }

  function setNightBoost(boost = 0) {
    currentNightBoost = boost;
  }

  const mq = ARENA.mosque;
  const rs = ARENA.restaurant;
  const ch = ARENA.cayhane;
  const tk = ARENA.toki;
  const zr = ARENA.ziraat;
  const bl = ARENA.belediye;
  const pf = ARENA.pafuli;
  const az = ARENA.altinzade;

  addInteriorLight(mq.x, mq.y + 0.11, mq.z, '#ffe4b5', 0.46, 0.48, 0.70);
  addInteriorLight(rs.x, rs.y + 0.10, rs.z, '#ffd9a0', 0.42, 0.48, 0.65);
  addInteriorLight(ch.x, ch.y + 0.075, ch.z, '#fff0c8', 0.40, 0.42, 0.60);
  addInteriorLight(tk.x, tk.y + 0.10, tk.z, '#e8f1ff', 0.36, 0.56, 0.55);
  addInteriorLight(zr.x, zr.y + 0.10, zr.z, '#e2f2ff', 0.36, 0.52, 0.55);
  addInteriorLight(bl.x, bl.y + 0.10, bl.z, '#ffeed2', 0.38, 0.52, 0.55);
  // Warm lights inside Pafuli Giyim, Altınzade Kuyumculuk & along Kuyumcular Sokağı!
  if (pf) addInteriorLight(pf.x, pf.y + 0.068, pf.z, '#fff2d8', 0.44, 0.42, 0.65);
  if (az) addInteriorLight(az.x, az.y + 0.068, az.z, '#ffe082', 0.48, 0.40, 0.70);
  if (ARENA.kuyumcularWest) {
    addInteriorLight(ARENA.kuyumcularWest.x, ARENA.kuyumcularWest.y + 0.14, ARENA.kuyumcularWest.z, '#ffd580', 0.42, 0.55, 0.75);
    addInteriorLight(-3.82, 0.30, -13.78, '#ffdf9e', 0.38, 0.55, 0.70);
    addInteriorLight(-3.26, 0.30, -13.60, '#ffd580', 0.38, 0.55, 0.70);
  }

  // Lobby terrace warm lamp glows (smooth soft pool, zero glare!)
  addInteriorLight(-4.38, LOBBY.floorY + 0.16, -20.14, '#ffe1a8', 0.22, 0.65, 0.35);
  addInteriorLight(-3.42, LOBBY.floorY + 0.16, -20.14, '#ffe1a8', 0.22, 0.65, 0.35);
  addInteriorLight(-4.38, LOBBY.floorY + 0.16, -19.42, '#ffe1a8', 0.22, 0.65, 0.35);
  addInteriorLight(-3.42, LOBBY.floorY + 0.16, -19.42, '#ffe1a8', 0.22, 0.65, 0.35);

  staticColliders.push({ type: 'circle', x: ARENA.clockTower.x, z: ARENA.clockTower.z, r: ARENA.clockTower.radius, buildingId: 'clock' });

  // Wire true Blender ground raycast into physics so NO flying chunk or rubble mound EVER floats!
  if (physics.setFloorFn) {
    physics.setFloorFn((x, z) => getFloorY(x, z, 'arena'));
  }

  // Realistic Architectural Framed Doors tailored to each real Rize building!
  const doorStoneMat = new THREE.MeshStandardMaterial({ color: '#47433e', roughness: 0.88 });
  const doorBronzeMat = new THREE.MeshStandardMaterial({ color: '#2e2924', roughness: 0.55, metalness: 0.65 });
  const doorWalnutMat = new THREE.MeshStandardMaterial({ color: '#4a2b17', roughness: 0.72, metalness: 0.08 });
  const doorBrassMat = new THREE.MeshStandardMaterial({ color: '#cfa13a', roughness: 0.28, metalness: 0.90 });
  const doorGlassMat = new THREE.MeshStandardMaterial({ color: '#2a414c', roughness: 0.14, metalness: 0.45, transparent: true, opacity: 0.62 });
  const doorSteelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.28, metalness: 0.82 });

  // Add vivid crimson prayer carpet + gold saf lines clearly ABOVE V3_Mosque_Base (z=0.231)!
  const mosqueCarpetMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.96 });
  const mosqueCarpet = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.005, 0.20), mosqueCarpetMat);
  mosqueCarpet.position.set(mq.x, mq.y + 0.009, mq.z + 0.01);
  mosqueCarpet.receiveShadow = true;
  root.add(mosqueCarpet);

  const safMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.65 });
  for (let i = -2; i <= 2; i++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.004, 0.007), safMat);
    line.position.set(mq.x, mq.y + 0.012, mq.z + 0.01 + i * 0.032);
    root.add(line);
  }
  addInteriorLight(mq.x, mq.y + 0.06, mq.z - mq.d * 0.56, '#ffd280', 0.44, 0.42, 0.75); // Warm entrance glow at marble steps!

  function buildWallWithDoor(bId, label, cfg) {
    const t = 0.012; // slim accurate wall thickness
    const doorHalf = 0.068; // extra wide forgiving doorway so fleeing players NEVER snag!
    const hw = cfg.w * 0.5, hd = cfg.d * 0.5;
    const sides = ['north', 'south', 'east', 'west'];

    for (const side of sides) {
      const isDoor = side === cfg.doorSide;
      if (side === 'north' || side === 'south') {
        const wz = side === 'north' ? cfg.z - hd : cfg.z + hd;
        if (!isDoor) {
          wallColliders.push({ x: cfg.x, z: wz, hw, hd: t, buildingId: bId });
        } else {
          const segW = hw - doorHalf;
          if (segW > 0.01) {
            wallColliders.push({ x: cfg.x - doorHalf - segW * 0.5, z: wz, hw: segW * 0.5, hd: t, buildingId: bId });
            wallColliders.push({ x: cfg.x + doorHalf + segW * 0.5, z: wz, hw: segW * 0.5, hd: t, buildingId: bId });
          }
          addInteractiveDoor(bId, label, cfg.x, cfg.y, wz, doorHalf * 2, true, side === 'south' ? 1 : -1);
        }
      } else {
        const wx = side === 'west' ? cfg.x - hw : cfg.x + hw;
        if (!isDoor) {
          wallColliders.push({ x: wx, z: cfg.z, hw: t, hd, buildingId: bId });
        } else {
          const segD = hd - doorHalf;
          if (segD > 0.01) {
            wallColliders.push({ x: wx, z: cfg.z - doorHalf - segD * 0.5, hw: t, hd: segD * 0.5, buildingId: bId });
            wallColliders.push({ x: wx, z: cfg.z + doorHalf + segD * 0.5, hw: t, hd: segD * 0.5, buildingId: bId });
          }
          addInteractiveDoor(bId, label, wx, cfg.y, cfg.z, doorHalf * 2, false, side === 'east' ? 1 : -1);
        }
      }
    }
  }

  function addInteractiveDoor(bId, label, cx, floorY, cz, width, alongX, swingDir) {
    const h = 0.068;
    const isMosque = bId === 'mosque';
    const isGlass = bId !== 'mosque';
    const frameGroup = new THREE.Group();
    frameGroup.position.set(cx, floorY, cz);

    // Thick architectural stone/bronze doorway architrave + top lintel + marble threshold step!
    const jambW = 0.013, jambD = 0.022;
    const frameMat = isMosque ? doorStoneMat : doorBronzeMat;
    const jambGeo = new THREE.BoxGeometry(alongX ? jambW : jambD, h + 0.008, alongX ? jambD : jambW);
    const j1 = new THREE.Mesh(jambGeo, frameMat);
    const j2 = new THREE.Mesh(jambGeo, frameMat);
    if (alongX) { j1.position.set(-width * 0.5, h * 0.5, 0); j2.position.set(width * 0.5, h * 0.5, 0); }
    else { j1.position.set(0, h * 0.5, -width * 0.5); j2.position.set(0, h * 0.5, width * 0.5); }

    const lintel = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? width + jambW * 1.4 : jambD + 0.008, 0.014, alongX ? jambD + 0.008 : width + jambW * 1.4),
      frameMat
    );
    lintel.position.set(0, h + 0.006, 0);

    const threshold = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? width + 0.01 : 0.028, 0.005, alongX ? 0.028 : width + 0.01),
      doorStoneMat
    );
    threshold.position.set(0, 0.002, 0);
    frameGroup.add(j1, j2, lintel, threshold);
    root.add(frameGroup);

    // Detailed hinged door leaf (walnut + brass panels for mosque; framed glass + push-bar for cafes/banks!)
    const hinge = new THREE.Group();
    if (alongX) hinge.position.set(cx - width * 0.5 + 0.006, floorY + 0.003, cz);
    else hinge.position.set(cx, floorY + 0.003, cz - width * 0.5 + 0.006);

    const leafW = width - 0.012;
    const panel = new THREE.Group();
    if (!isGlass) {
      // Rich dark walnut Ottoman paneled door with brass kickplate & twin handle rings!
      const core = new THREE.Mesh(new THREE.BoxGeometry(alongX ? leafW : 0.009, h * 0.94, alongX ? 0.009 : leafW), doorWalnutMat);
      core.position.set(alongX ? leafW * 0.5 : 0, h * 0.47, alongX ? 0 : leafW * 0.5);
      core.castShadow = true; core.receiveShadow = true;
      const kick = new THREE.Mesh(new THREE.BoxGeometry(alongX ? leafW * 0.96 : 0.011, 0.011, alongX ? 0.011 : leafW * 0.96), doorBrassMat);
      kick.position.set(alongX ? leafW * 0.5 : 0, 0.007, alongX ? 0 : leafW * 0.5);
      const seam = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.004 : 0.012, h * 0.92, alongX ? 0.012 : 0.004), doorBronzeMat);
      seam.position.set(alongX ? leafW * 0.5 : 0, h * 0.47, alongX ? 0 : leafW * 0.5);
      const hL = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.008, 0.014), doorBrassMat);
      const hR = hL.clone();
      if (alongX) { hL.position.set(leafW * 0.42, h * 0.46, 0); hR.position.set(leafW * 0.58, h * 0.46, 0); }
      else { hL.position.set(0, h * 0.46, leafW * 0.42); hR.position.set(0, h * 0.46, leafW * 0.58); }
      panel.add(core, kick, seam, hL, hR);
    } else {
      // Modern framed bronze/steel glass storefront door with horizontal stainless push bar!
      const glass = new THREE.Mesh(new THREE.BoxGeometry(alongX ? leafW * 0.88 : 0.005, h * 0.82, alongX ? 0.005 : leafW * 0.88), doorGlassMat);
      glass.position.set(alongX ? leafW * 0.5 : 0, h * 0.47, alongX ? 0 : leafW * 0.5);
      const topR = new THREE.Mesh(new THREE.BoxGeometry(alongX ? leafW : 0.009, 0.008, alongX ? 0.009 : leafW), doorBronzeMat);
      topR.position.set(alongX ? leafW * 0.5 : 0, h * 0.90, alongX ? 0 : leafW * 0.5);
      const botR = new THREE.Mesh(new THREE.BoxGeometry(alongX ? leafW : 0.009, 0.013, alongX ? 0.009 : leafW), doorBronzeMat);
      botR.position.set(alongX ? leafW * 0.5 : 0, 0.008, alongX ? 0 : leafW * 0.5);
      const midR = new THREE.Mesh(new THREE.BoxGeometry(alongX ? leafW * 0.92 : 0.011, 0.004, alongX ? 0.011 : leafW * 0.92), doorSteelMat);
      midR.position.set(alongX ? leafW * 0.5 : 0, h * 0.42, alongX ? 0 : leafW * 0.5);
      const midV = new THREE.Mesh(new THREE.BoxGeometry(alongX ? 0.006 : 0.009, h * 0.92, alongX ? 0.009 : 0.006), doorBronzeMat);
      midV.position.set(alongX ? leafW * 0.5 : 0, h * 0.46, alongX ? 0 : leafW * 0.5);
      panel.add(glass, topR, botR, midR, midV);
    }

    hinge.add(panel);
    root.add(hinge);

    doors.push({
      id: `door_${bId}`,
      buildingId: bId,
      label,
      hinge,
      frameGroup,
      panel,
      open: false,
      intact: true,
      angle: 0,
      targetAngle: 0,
      swingDir,
      x: cx, z: cz,
      hw: alongX ? width * 0.5 : 0.016,
      hd: alongX ? 0.016 : width * 0.5,
    });
  }

  // Primary named structural buildings (all enterable with real walls & doors!)
  const buildings = {
    mosque: {
      id: 'mosque', label: 'ŞEYH CAMİİ', named: true,
      cx: mq.x, cz: mq.z, hw: mq.w * 0.52, hd: mq.d * 0.52, floorY: mq.y, height: mq.h,
      hp: 200, maxHp: 200, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [],
    },
    restaurant: {
      id: 'restaurant', label: 'HUZUR RESTORAN', named: true,
      cx: rs.x, cz: rs.z, hw: rs.w * 0.50, hd: rs.d * 0.50, floorY: rs.y, height: rs.h,
      hp: 175, maxHp: 175, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [],
    },
    cayhane: {
      id: 'cayhane', label: 'ÇAYHAN CAFE', named: true,
      cx: ch.x, cz: ch.z, hw: ch.w * 0.52, hd: ch.d * 0.52, floorY: ch.y, height: ch.h,
      hp: 120, maxHp: 120, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [],
    },
    toki: {
      id: 'toki', label: 'ÇARŞI / TOKİ', named: true,
      cx: tk.x, cz: tk.z, hw: tk.w * 0.50, hd: tk.d * 0.50, floorY: tk.y, height: tk.h,
      hp: 215, maxHp: 215, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [],
    },
    ziraat: {
      id: 'ziraat', label: 'ZİRAAT BANKASI', named: true,
      cx: zr.x, cz: zr.z, hw: zr.w * 0.50, hd: zr.d * 0.50, floorY: zr.y, height: zr.h,
      hp: 195, maxHp: 195, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [],
    },
    belediye: {
      id: 'belediye', label: 'BELEDİYE TESİSİ', named: true,
      cx: bl.x, cz: bl.z, hw: bl.w * 0.50, hd: bl.d * 0.50, floorY: bl.y, height: bl.h,
      hp: 185, maxHp: 185, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [],
    },
    clock: {
      id: 'clock', label: 'SAAT KULESİ', named: true,
      cx: ARENA.clockTower.x, cz: ARENA.clockTower.z, hw: 0.08, hd: 0.08, floorY: ARENA.floorY, height: 0.36,
      hp: 140, maxHp: 140, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [],
    },
    pafuli: {
      id: 'pafuli', label: 'PAFULİ GİYİM', named: true,
      cx: pf.x, cz: pf.z, hw: pf.w * 0.50, hd: pf.d * 0.50, yaw: -18.9 * Math.PI / 180, floorY: pf.y, height: pf.h,
      hp: 210, maxHp: 210, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [],
    },
    altinzade: {
      id: 'altinzade', label: 'ALTINZADE KUYUMCULUK', named: true,
      cx: az.x, cz: az.z, hw: az.w * 0.50, hd: az.d * 0.50, yaw: -18.9 * Math.PI / 180, floorY: az.y, height: az.h,
      hp: 210, maxHp: 210, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [],
    },
    kuy_n0: { id: 'kuy_n0', label: 'ATARACI (ÇARŞI)', named: true, cx: -4.255, cz: -14.196, hw: 0.16, hd: 0.105, yaw: -18.9 * Math.PI / 180, floorY: 0.19, height: 0.26, hp: 175, maxHp: 175, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [] },
    kuy_n1: { id: 'kuy_n1', label: 'ATASAY KUYUMCULUK', named: true, cx: -3.915, cz: -14.079, hw: 0.18, hd: 0.105, yaw: -18.9 * Math.PI / 180, floorY: 0.20, height: 0.30, hp: 185, maxHp: 185, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [] },
    kuy_n2: { id: 'kuy_n2', label: 'NAYLA KUYUMCULUK', named: true, cx: -3.749, cz: -13.482, hw: 0.209, hd: 0.142, yaw: -18.9 * Math.PI / 180, floorY: 0.20, height: 0.33, hp: 190, maxHp: 190, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [] },
    kuy_n3: { id: 'kuy_n3', label: 'BOYNER (ÇARŞI)', named: true, cx: -3.185, cz: -13.835, hw: 0.19, hd: 0.11, yaw: -18.9 * Math.PI / 180, floorY: 0.21, height: 0.32, hp: 195, maxHp: 195, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [] },
    kuy_s0: { id: 'kuy_s0', label: 'VENZA / HA BU', named: true, cx: -4.409, cz: -13.745, hw: 0.16, hd: 0.115, yaw: -18.9 * Math.PI / 180, floorY: 0.19, height: 0.26, hp: 175, maxHp: 175, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [] },
    kuy_s1: { id: 'kuy_s1', label: 'KEÇOĞLU KUYUMCULUK', named: true, cx: -4.099, cz: -13.634, hw: 0.15, hd: 0.12, yaw: -18.9 * Math.PI / 180, floorY: 0.20, height: 0.31, hp: 185, maxHp: 185, collapsing: false, collapsed: false, collapseProgress: 0, rubbleSpawned: 0, entries: [] },
  };

  // Named structural buildings rebalanced: punchy yet tactical (~2 direct 105mm on blocks, ~2-3 on landmarks; ~15-22 30mm bursts!)
  buildings.mosque.hp = buildings.mosque.maxHp = 310;
  buildings.restaurant.hp = buildings.restaurant.maxHp = 250;
  buildings.cayhane.hp = buildings.cayhane.maxHp = 170;
  buildings.toki.hp = buildings.toki.maxHp = 295;
  buildings.ziraat.hp = buildings.ziraat.maxHp = 265;
  buildings.belediye.hp = buildings.belediye.maxHp = 240;
  buildings.clock.hp = buildings.clock.maxHp = 185;

  buildWallWithDoor('mosque', 'Şeyh Camii', mq);
  buildWallWithDoor('restaurant', 'Huzur Restoran', rs);
  buildWallWithDoor('cayhane', 'Çayhan Cafe', ch);
  buildWallWithDoor('toki', 'Çarşı / TOKİ', tk);
  buildWallWithDoor('ziraat', 'Ziraat Bankası', zr);
  buildWallWithDoor('belediye', 'Belediye Tesisi', bl);

  function classifyBuilding(name) {
    if (name.startsWith('V3_Mosque') || name.startsWith('V3_Min') || name.startsWith('V3_MW') || name.startsWith('INT_Mosque')) return 'mosque';
    if (name.startsWith('V3_Rest') || name.startsWith('INT_Rest')) return 'restaurant';
    if (name.startsWith('V3_Park_Cayhan') || name.startsWith('INT_Cayhan')) return 'cayhane';
    if (name.startsWith('V4_ExtraToki') || name.startsWith('INT_Toki')) return 'toki';
    if (name.startsWith('INT_Ziraat') || name.startsWith('DTD_BLDG_Toki_2')) return 'ziraat';
    if (name.startsWith('INT_Belediye') || name.startsWith('DTD_BLDG_Toki_3')) return 'belediye';
    if (name.startsWith('V4_Clock')) return 'clock';
    if (name.startsWith('KUY_Pafuli')) return 'pafuli';
    if (name.startsWith('KUY_Altinzade')) return 'altinzade';
    if (name.startsWith('KUY_N0_')) return 'kuy_n0';
    if (name.startsWith('KUY_N1_')) return 'kuy_n1';
    if (name.startsWith('KUY_N2_')) return 'kuy_n2';
    if (name.startsWith('KUY_N3_')) return 'kuy_n3';
    if (name.startsWith('KUY_S0_')) return 'kuy_s0';
    if (name.startsWith('KUY_S1_')) return 'kuy_s1';
    return null;
  }

  // Keep Şeyh Camii mihrap, minber, chandelier & columns crisp and lifted cleanly above carpet (y = 0.231)!
  function liftMosqueInterior(e) {
    if (e.isInterior && e.buildingId === 'mosque' && e.mesh.name.includes('INT_Mosque_')) {
      const nm = e.mesh.name;
      if (nm.includes('Carpet')) { e.mesh.visible = false; return; } // replaced by vivid elevated crimson rug above!
      e.origPos.y += 0.018;
      e.mesh.position.y = e.origPos.y;
    }
  }
  // Strip trailing Three.js/Blender primitive & .001 suffixes so multi-material siblings share ONE building!
  function getLogicalNodeName(obj) {
    const pn = obj.parent?.name || '';
    if (pn.startsWith('DTD_BLDG_') || pn.startsWith('CITY_BLDG_') ||
        pn.startsWith('V3_Mosque') || pn.startsWith('V3_Rest') || pn.startsWith('V3_Park_Cayhan') ||
        pn.startsWith('V4_ExtraToki') || pn.startsWith('V4_Clock') || pn.startsWith('INT_')) {
      return pn;
    }
    return obj.name || '';
  }

  // Pre-baked O(1) 160x160 Arena height grid -> ZERO runtime JS raycasts against 375k triangles!
  const GX0 = ARENA.bounds.minX - 0.35;
  const GX1 = ARENA.bounds.maxX + 0.35;
  const GZ0 = ARENA.bounds.minZ - 0.35;
  const GZ1 = ARENA.bounds.maxZ + 0.35;
  const GW = 160;
  const GH = 160;
  const floorGrid = new Float32Array(GW * GH);
  let floorGridReady = false;

  function bakeArenaFloorGrid() {
    const BW = 32, BH = 32;
    const buckets = Array.from({ length: BW * BH }, () => []);
    const spanX = GX1 - GX0, spanZ = GZ1 - GZ0;
    const invBX = BW / spanX, invBZ = BH / spanZ;
    const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();

    for (const mesh of groundMeshes) {
      const geo = mesh.geometry;
      if (!geo?.attributes?.position) continue;
      const pos = geo.attributes.position;
      const idx = geo.index;
      const matW = mesh.matrixWorld;
      const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        va.fromBufferAttribute(pos, i0).applyMatrix4(matW);
        vb.fromBufferAttribute(pos, i1).applyMatrix4(matW);
        vc.fromBufferAttribute(pos, i2).applyMatrix4(matW);

        const maxX = Math.max(va.x, vb.x, vc.x), minX = Math.min(va.x, vb.x, vc.x);
        const maxZ = Math.max(va.z, vb.z, vc.z), minZ = Math.min(va.z, vb.z, vc.z);
        if (maxX < GX0 || minX > GX1 || maxZ < GZ0 || minZ > GZ1) continue;
        const maxY = Math.max(va.y, vb.y, vc.y), minY = Math.min(va.y, vb.y, vc.y);
        if (maxY < 0.02 || minY > 0.26) continue;

        const tri = [va.x, va.y, va.z, vb.x, vb.y, vb.z, vc.x, vc.y, vc.z];
        const bx0 = Math.max(0, Math.min(BW - 1, Math.floor((minX - GX0) * invBX)));
        const bx1 = Math.max(0, Math.min(BW - 1, Math.floor((maxX - GX0) * invBX)));
        const bz0 = Math.max(0, Math.min(BH - 1, Math.floor((minZ - GZ0) * invBZ)));
        const bz1 = Math.max(0, Math.min(BH - 1, Math.floor((maxZ - GZ0) * invBZ)));
        for (let bz = bz0; bz <= bz1; bz++) {
          for (let bx = bx0; bx <= bx1; bx++) {
            buckets[bz * BW + bx].push(tri);
          }
        }
      }
    }

    const dxCell = spanX / (GW - 1), dzCell = spanZ / (GH - 1);
    for (let iz = 0; iz < GH; iz++) {
      const gz = GZ0 + iz * dzCell;
      const bz = Math.max(0, Math.min(BH - 1, Math.floor((gz - GZ0) * invBZ)));
      for (let ix = 0; ix < GW; ix++) {
        const gx = GX0 + ix * dxCell;
        const bx = Math.max(0, Math.min(BW - 1, Math.floor((gx - GX0) * invBX)));
        const list = buckets[bz * BW + bx];
        let bestY = -1;
        for (let k = 0; k < list.length; k++) {
          const tr = list[k];
          const ax = tr[0], ay = tr[1], az = tr[2];
          const bxv = tr[3], byv = tr[4], bzv = tr[5];
          const cxv = tr[6], cyv = tr[7], czv = tr[8];
          const v0x = cxv - ax, v0z = czv - az;
          const v1x = bxv - ax, v1z = bzv - az;
          const v2x = gx - ax, v2z = gz - az;
          const dot00 = v0x * v0x + v0z * v0z;
          const dot01 = v0x * v1x + v0z * v1z;
          const dot02 = v0x * v2x + v0z * v2z;
          const dot11 = v1x * v1x + v1z * v1z;
          const dot12 = v1x * v2x + v1z * v2z;
          const denom = dot00 * dot11 - dot01 * dot01;
          if (Math.abs(denom) < 1e-10) continue;
          const inv = 1 / denom;
          const u = (dot11 * dot02 - dot01 * dot12) * inv;
          const v = (dot00 * dot12 - dot01 * dot02) * inv;
          if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) {
            const y = ay + u * (cyv - ay) + v * (byv - ay);
            if (y >= 0.03 && y <= 0.245 && y > bestY) bestY = y;
          }
        }
        floorGrid[iz * GW + ix] = bestY > 0 ? bestY : (gx > -4.60 ? ARENA.parkFloorY : ARENA.floorY);
      }
    }
    floorGridReady = true;
  }

  function registerGroundMeshes(mapRoot) {
    groundMeshes.length = 0;
    floorCache.clear();
    mapRoot.updateMatrixWorld(true);
    mapRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      const n = obj.name || '';
      if (n.startsWith('Rize_East_') || n.startsWith('Rize_Outer_')) return;
      if (
        n.includes('Terrain') || n.includes('Coastal_Fill') || n.includes('Roads') ||
        n.includes('PlazaSlab') || n.includes('Park_Plaza') || n.includes('Park_Brk') ||
        n.includes('CayhanFloor') || n.includes('Mosque_Base') || n.includes('MosqueStep') ||
        n.includes('Rest_Base') || n.includes('ExtraToki_Pod') || n.includes('LOB_Terrace_Slab') ||
        n.includes('_Floor') || n.includes('Mosque_Carpet') ||
        n.includes('KUY_Street_Paving') || n.includes('KUY_West_Ramp')
      ) {
        groundMeshes.push(obj);
      }
    });
    bakeArenaFloorGrid();
  }

  // Bind ALL real Blender buildings — including MULTI-MATERIAL Group primitives (`DTD_BLDG_*` & `CITY_BLDG_*`)!
  function bindRealBlenderBuildings(mapRoot, maxAniso = 8) {
    applyEnhancedGroundMaterials(mapRoot, maxAniso);
    registerGroundMeshes(mapRoot);
    const tmpBox = new THREE.Box3();
    const tmpCenter = new THREE.Vector3();
    const tmpSize = new THREE.Vector3();
    const logicalToKey = new Map();

    mapRoot.traverse((obj) => {
      if (!obj.isMesh) return;
      const logicalName = getLogicalNodeName(obj);
      const baseKeyName = logicalName.replace(/\.?\d+$/, '');
      let bKey = classifyBuilding(logicalName) || classifyBuilding(obj.name || '');
      const isDestructibleBlock = logicalName.startsWith('DTD_BLDG_') || logicalName.startsWith('CITY_BLDG_');
      const isLooseProp =
        (obj.name || '').startsWith('V3_Park_UP') || (obj.name || '').startsWith('V3_Park_UT') ||
        (obj.name || '').startsWith('V2_Pl_Bench') || (obj.name || '').startsWith('V2_Pl_Cup') ||
        (obj.name || '').startsWith('V2_TokiChm');

      if (!bKey && !isDestructibleBlock && !isLooseProp) {
        // Check if this is a destructible park/plaza tree or hedge!
        const tn = obj.name || '';
        const tMatch = tn.match(/^(V2_Pl_Tree_\d+|V3_Park_Tree_\d+|V3_Park_Palm_\d+|V2_Cypress_-?\d+|V3_Park_Conifer_\d+|V3_Park_Hedge_\d+)/);
        if (tMatch) {
          const tKey = tMatch[1];
          const tb = new THREE.Box3().setFromObject(obj);
          const tc = tb.getCenter(new THREE.Vector3());
          if (!trees[tKey]) {
            trees[tKey] = {
              id: tKey, cx: tc.x, cz: tc.z, floorY: Math.max(0.06, tb.min.y),
              hp: 55, maxHp: 55, falling: false, fallen: false, fallProgress: 0,
              fallAxis: new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(),
              entries: [],
            };
          }
          const tMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          trees[tKey].entries.push({
            mesh: obj,
            origPos: obj.position.clone(),
            origQuat: obj.quaternion.clone(),
            origScale: obj.scale.clone(),
            origColor: tMat?.color ? tMat.color.clone() : new THREE.Color('#2f6e34'),
            origSharedMat: obj.material,
            _matCloned: false,
            worldCenter: tc.clone(),
          });
        }
        return;
      }

      // Measure parent Group when multi-material so ALL walls/roofs/windows share exact center & floor!
      const isGroupChild = obj.parent && obj.parent.name === logicalName && obj.parent !== mapRoot;
      const boundsTarget = isGroupChild ? obj.parent : obj;
      tmpBox.setFromObject(boundsTarget);
      if (tmpBox.isEmpty()) return;
      tmpBox.getCenter(tmpCenter);
      tmpBox.getSize(tmpSize);

      // Authentic real-world Rize downtown building names (Cumhuriyet Cd., Atatürk Cd., Tophane, Kazım Karabekir Cd.)
      const REAL_RIZE_BUILDINGS = [
        'RHİSOS OTEL', 'RHİSOS GOLD OTEL', 'ERDEM OTEL', 'KELEŞ HOTEL', 'ŞİMAL OTEL',
        'GRAND 464 OTEL', 'OKUTUR HOTEL', 'DENİZBANK (CUMHURİYET CD.)', 'ALBARAKA TÜRK ŞUBESİ',
        'YAPI KREDİ (MEYDAN)', 'VAKIFBANK RİZE ŞUBESİ', 'AKBANK (CUMHURİYET CD.)', 'NANNA PASTANESİ',
        'MİS LAHMACUN', 'KÖŞK MOBİLYA', 'ŞAHANE MOBİLYA', 'RİZE ÇAY ÇARŞISI', 'ATATÜRK CD. İŞHANI',
        'CUMHURİYET CD. PASAJI', 'TEVFİK İLERİ İŞHANI', 'TOPHANE APARTMANI', 'YENİKÖY APARTMANI',
        'MENDERES BLV. BLOK', 'KAZIM KARABEKİR ÇARŞISI', 'BELEDİYE EK BİNA', 'MERKEZ ECZANESİ',
        'SAHİL FIRINI', 'ŞİFA ECZANESİ', 'KARADENİZ PİDE SALONU', 'ÇAYKUR SATIŞ MAĞAZASI',
        'KAÇKAR KUYUMCULUK', 'RİZE TİCARET ODASI', 'DEMOKRASİ MEYDANI İŞHANI', 'AYDER TURİZM OFİSİ',
        'SÜRMENE BIÇAK EVİ', 'POYRAZ İLETİŞİM', 'LİMAN KAFE', 'MEYDAN OPTİK', 'ÇİMENLER MARKET',
        'ZAFER KIRAATHANESİ', 'RİZE SAHAFLAR ÇARŞISI', 'FINDIK & ÇAY PAZARI', 'KALE APARTMANI',
        'RİZE HALK EĞİTİM', 'DOĞU KARADENİZ İŞHANI', 'EMİNÖNÜ PASAJI', 'YAYLA KONAKLARI',
        'MARTI APARTMANI', 'BAŞAK APARTMANI', 'ÇINAR APARTMANI', 'YILDIZ İŞ MERKEZİ',
        'SAHİL POLİKLİNİĞİ', 'PALANDÖKEN APT.', 'İSLAMPAŞA APARTMANI', 'GÜLBAHAR APARTMANI',
        'ÇAMLIHEMŞİN KONAĞI', 'ÇAYELİ LOKANTASI', 'İKİZDERE PİDE', 'ARDEŞEN TURİZM',
        'FINDIKLI APARTMANI', 'PAZAR ÇARŞISI', 'HOPA APARTMANI', 'MEYDAN KİTAPÇISI',
        'TERZİLER PASAJI', 'BİM (CUMHURİYET CD.)', 'A101 (ATATÜRK CD.)', 'MİGROS JET (MEYDAN)',
        'ŞOK MARKET (TOPHANE)', 'GRATIS (CUMHURİYET CD.)', 'LC WAİKİKİ RİZE', 'DEFACTO (CUMHURİYET CD.)',
        'MAVİ (MEYDAN)', 'TURKCELL (CUMHURİYET CD.)', 'VODAFONE (ATATÜRK CD.)', 'TÜRK TELEKOM (MEYDAN)',
        'GARANTİ BBVA (RİZE)', 'İŞ BANKASI (MEYDAN)', 'HALKBANK (RİZE)', 'QNB FİNANSBANK (RİZE)',
        'TEB (CUMHURİYET CD.)', 'PTT MERKEZ ŞUBESİ', 'RİZE NOTERLİĞİ', 'BARO HİZMET BİNASI',
        'MÜFTÜLÜK EK BİNA', 'ŞEHİR KÜTÜPHANESİ', 'RİZE ÇAY MÜZESİ',
      ];
      // Register ONE unified collapsible building for ALL material primitives of a DTD_BLDG_* / CITY_BLDG_* node!
      if (!bKey && isDestructibleBlock) {
        if (logicalToKey.has(logicalName)) {
          bKey = logicalToKey.get(logicalName);
        } else {
          const cleanKey = `blk_${baseKeyName}_${nextId}`;
          const nameIdx = Math.abs(Math.floor(tmpCenter.x * 131 + tmpCenter.z * 97 + nextId)) % REAL_RIZE_BUILDINGS.length;
          logicalToKey.set(logicalName, cleanKey);
          buildings[cleanKey] = {
            id: cleanKey,
            label: REAL_RIZE_BUILDINGS[nameIdx],
            named: true,
            cx: tmpCenter.x,
            cz: tmpCenter.z,
            hw: Math.max(0.06, tmpSize.x * 0.5),
            hd: Math.max(0.06, tmpSize.z * 0.5),
            floorY: Math.max(0.04, tmpBox.min.y),
            height: tmpSize.y,
            hp: 175, // Bold dramatic collapse: ~1-2 direct 105mm shells OR ~12-16 30mm rounds!
            maxHp: 175,
            collapsing: false,
            collapsed: false,
            collapseProgress: 0,
            rubbleSpawned: 0,
            entries: [],
          };
          bKey = cleanKey;
        }
      }

      // Lazy copy-on-write material cloning: keep shared materials until damaged or cutaway-toggled!
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const origColor = mat?.color ? mat.color.clone() : new THREE.Color('#a0998d');

      const id = `b_${nextId++}`;
      const nm = obj.name || '';
      const isFloor = nm.includes('Floor') || nm.includes('Carpet') || nm.includes('_Base') || nm.includes('Pod');
      const isShell = isDestructibleBlock || nm.includes('Hall') || nm.includes('Body') || nm.includes('Dome');
      const isRoof = nm.includes('Dome') || nm.includes('Roof') || nm.includes('HD_') || nm.includes('PD_') || nm.includes('CayhanRoof');
      const isInterior = nm.startsWith('INT_');
      const bFloorY = bKey ? buildings[bKey].floorY : ARENA.floorY;

      // Measure actual child world box for accurate rubbleDrop on tall pieces!
      const cBox = new THREE.Box3().setFromObject(obj);
      const cCenter = cBox.getCenter(new THREE.Vector3());
      const cSize = cBox.getSize(new THREE.Vector3());
      const heightAboveFloor = Math.max(0, cCenter.y - bFloorY);

      const entry = {
        id,
        mesh: obj,
        buildingId: bKey,
        basePos: cCenter.clone(),
        size: cSize.clone(),
        origPos: obj.position.clone(),
        origQuat: obj.quaternion.clone(),
        origScale: obj.scale.clone(),
        // For multi-material group children, obj.position is local (0,0,0), so scale/drop relative to parent/bounds!
        isGroupChild,
        // Drop EVERY building part (including tall minarets, domes & clock cupola!) cleanly to ground -> ZERO floating!
        rubbleDrop: isFloor ? 0.002 : (isGroupChild ? Math.max(0.025, tmpSize.y * 0.48) : Math.max(0.02, heightAboveFloor * 0.94)),
        rubbleYaw: (Math.random() - 0.5) * 0.28,
        rubbleTilt: (Math.random() - 0.5) * 0.24,
        rubbleScaleY: isFloor ? 1.0 : (0.14 + Math.random() * 0.10),
        hp: isShell ? 105 : (isInterior ? 45 : 52),
        maxHp: isShell ? 105 : (isInterior ? 45 : 52),
        intact: true,
        isFloor,
        isProp: !isShell && !isFloor,
        isRoof,
        isInterior,
        origColor,
        origSharedMat: obj.material,
        _matCloned: false,
        inCutawayZone: false,
        debrisColor: origColor.getHex(),
      };
      destructibles.push(entry);
      destructibleById.set(id, entry);
      obj.userData._entry = entry;
      if (isInterior) interiorEntries.push(entry);
      if (bKey) buildings[bKey].entries.push(entry);
      liftMosqueInterior(entry);
      // Register ALL non-enterable real plaza/city walls + angled Kuyumcular Sokağı facades as pixel-accurate raycast blockers!
      const isKuyWall = nm.startsWith('KUY_') && !nm.includes('Floor') && !nm.includes('Roof') && !nm.includes('Paving') && !nm.includes('Ramp') && !nm.includes('Fascia') && !nm.includes('Bulb') && !nm.includes('Wire') && !nm.includes('Arch_') && !nm.includes('Kesan') && !nm.includes('KidsCloth') && !nm.includes('Lamp') && !nm.includes('Awning');
      if ((isDestructibleBlock && !isFloor && !isRoof && !['ziraat', 'belediye'].includes(bKey)) || isKuyWall) {
        obj.userData._bKey = bKey;
        solidWallMeshes.push(obj);
      }
      // Register ALL solid building shells, roofs, ceilings, domes & walls as Igla LOS + missile impact blockers!
      const isBlocker = !isFloor && !nm.includes('Bulb') && !nm.includes('Wire') && !nm.includes('Paving') && !nm.includes('Ramp') && !nm.includes('Kesan') && !nm.includes('KidsCloth') && !nm.includes('Lamp') && (
        isShell || isRoof || nm.startsWith('DTD_BLDG_') ||
        (nm.startsWith('KUY_') && (nm.includes('Wall') || nm.includes('Body') || nm.includes('Roof') || nm.includes('Ceiling') || nm.includes('Front')))
      );
      if (isBlocker) {
        obj.userData._bKey = bKey;
        blockerMeshes.push(obj);
      }
    });

    interiorZones.length = 0;
    for (const key of ['mosque', 'restaurant', 'cayhane', 'toki', 'ziraat', 'belediye', 'pafuli', 'altinzade']) {
      const b = buildings[key];
      const zMeshes = b.entries.filter((e) => !e.isInterior && !e.isFloor);
      for (const e of zMeshes) {
        if (!e._matCloned && !Array.isArray(e.mesh.material) && e.mesh.material) {
          e.mesh.material = e.mesh.material.clone();
          e.origSharedMat = e.mesh.material;
          e._matCloned = true;
        }
        e.inCutawayZone = true;
      }
      interiorZones.push({
        id: b.id, cx: b.cx, cz: b.cz, hw: b.hw, hd: b.hd,
        meshes: zMeshes,
      });
    }
  }

  function registerExtraBuildingMesh(bKey, mesh, isRoof = true) {
    const b = bKey ? buildings[bKey] : null;
    if (!b || !mesh) return null;
    mesh.updateWorldMatrix(true, false);
    const cBox = new THREE.Box3().setFromObject(mesh);
    const cCenter = cBox.getCenter(new THREE.Vector3());
    const cSize = cBox.getSize(new THREE.Vector3());
    const heightAboveFloor = Math.max(0, cCenter.y - b.floorY);
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const origColor = mat?.color ? mat.color.clone() : new THREE.Color('#a0998d');
    const id = `b_${nextId++}`;
    const entry = {
      id,
      mesh,
      buildingId: bKey,
      basePos: cCenter.clone(),
      size: cSize.clone(),
      origPos: mesh.position.clone(),
      origQuat: mesh.quaternion.clone(),
      origScale: mesh.scale.clone(),
      isGroupChild: false,
      rubbleDrop: Math.max(0.02, heightAboveFloor * 0.94),
      rubbleYaw: (Math.random() - 0.5) * 0.28,
      rubbleTilt: (Math.random() - 0.5) * 0.24,
      rubbleScaleY: 0.14 + Math.random() * 0.10,
      hp: 105,
      maxHp: 105,
      intact: true,
      isFloor: false,
      isProp: false,
      isRoof: Boolean(isRoof),
      isInterior: false,
      origColor,
      origSharedMat: mesh.material,
      _matCloned: false,
      inCutawayZone: false,
      debrisColor: origColor.getHex(),
    };
    mesh.userData._bKey = bKey;
    mesh.userData._entry = entry;
    destructibles.push(entry);
    destructibleById.set(id, entry);
    b.entries.push(entry);
    blockerMeshes.push(mesh);

    const zone = interiorZones.find((z) => z.id === bKey);
    if (zone) {
      if (!entry._matCloned && mesh.material) {
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map((mt) => (mt ? mt.clone() : mt))
          : mesh.material.clone();
        entry.origSharedMat = mesh.material;
        entry._matCloned = true;
      }
      entry.inCutawayZone = true;
      zone.meshes.push(entry);
    }
    return entry;
  }

  function shouldShowInterior(e, b, camPos) {
    return currentArea === 'arena' && (!b || b.collapsing || b.collapsed || (camPos && Math.abs(camPos.x - b.cx) < b.hw + 0.95 && Math.abs(camPos.z - b.cz) < b.hd + 0.95));
  }

  function ensureUniqueMaterial(e) {
    if (e._matCloned || !e.mesh.material) return;
    if (Array.isArray(e.mesh.material)) {
      e.origSubColors = e.mesh.material.map((mt) => (mt?.color ? mt.color.clone() : null));
      e.mesh.material = e.mesh.material.map((mt) => (mt ? mt.clone() : mt));
    } else {
      e.mesh.material = e.mesh.material.clone();
    }
    e._matCloned = true;
  }

  function hideReplacedStaticBuildings(mapRoot, maxAniso = 8) {
    bindRealBlenderBuildings(mapRoot, maxAniso);
  }

  // ===== INVISIBLE BOUNDARY WALLS =====
  const wallMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false });
  function buildBoundaryVisual(bounds, yBase, height = 0.24) {
    const g = new THREE.Group();
    const w = bounds.maxX - bounds.minX, d = bounds.maxZ - bounds.minZ;
    const cx = (bounds.minX + bounds.maxX) / 2, cz = (bounds.minZ + bounds.maxZ) / 2;
    for (const wl of [
      { pos: [cx, yBase + height / 2, bounds.minZ], rot: 0, sx: w },
      { pos: [cx, yBase + height / 2, bounds.maxZ], rot: 0, sx: w },
      { pos: [bounds.minX, yBase + height / 2, cz], rot: Math.PI / 2, sx: d },
      { pos: [bounds.maxX, yBase + height / 2, cz], rot: Math.PI / 2, sx: d },
    ]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(wl.sx, height), wallMat.clone());
      m.position.set(...wl.pos);
      m.rotation.y = wl.rot;
      m.visible = false; // invisible until the boundary pulse fires (no wasted transparent draws!)
      g.add(m);
    }
    scene.add(g);
    return g;
  }

  const lobbyWallVis = buildBoundaryVisual(LOBBY.bounds, LOBBY.floorY, 0.22);
  const arenaWallVis = buildBoundaryVisual(ARENA.bounds, ARENA.floorY, 0.28);
  let lobbyPulse = 0, arenaPulse = 0;

  function setActiveArea(area) {
    currentArea = area;
    lobbyWallVis.visible = area === 'lobby';
    arenaWallVis.visible = area === 'arena';
  }
  setActiveArea('lobby');

  // O(1) pre-baked bilinear height lookup (ZERO runtime raycasts against 375k triangles!)
  function getFloorY(x, z, area = 'arena') {
    if (area === 'lobby') return LOBBY.floorY;
    if (floorGridReady && x >= GX0 && x <= GX1 && z >= GZ0 && z <= GZ1) {
      const fx = ((x - GX0) / (GX1 - GX0)) * (GW - 1);
      const fz = ((z - GZ0) / (GZ1 - GZ0)) * (GH - 1);
      const ix = Math.min(GW - 2, Math.max(0, fx | 0));
      const iz = Math.min(GH - 2, Math.max(0, fz | 0));
      const tx = fx - ix, tz = fz - iz;
      const r0 = iz * GW + ix, r1 = r0 + GW;
      const y0 = floorGrid[r0] + (floorGrid[r0 + 1] - floorGrid[r0]) * tx;
      const y1 = floorGrid[r1] + (floorGrid[r1 + 1] - floorGrid[r1]) * tx;
      return y0 + (y1 - y0) * tz;
    }
    const ck = `${Math.round(x * 50)}_${Math.round(z * 50)}`;
    if (floorCache.size > 2048) floorCache.clear();
    if (floorCache.has(ck)) return floorCache.get(ck);

    let y = x > -4.60 ? ARENA.parkFloorY : ARENA.floorY;
    if (groundMeshes.length > 0) {
      rayOrigin.set(x, 0.95, z);
      groundRay.set(rayOrigin, downDir);
      groundRay.far = 1.25;
      const hits = groundRay.intersectObjects(groundMeshes, false);
      if (hits.length > 0) {
        for (const h of hits) {
          if (h.point.y >= 0.03 && h.point.y <= 0.24) { y = h.point.y; break; }
        }
      }
    }
    floorCache.set(ck, y);
    return y;
  }

  // Smooth translucent cutaway triggers cleanly as you APPROACH or step inside a real building!
  function updateRoofCutaway(playerPos, isGunner) {
    for (const zone of interiorZones) {
      const b = buildings[zone.id];
      const near = !isGunner && !b.collapsed && !b.collapsing &&
        Math.abs(playerPos.x - zone.cx) < (zone.hw + 0.08) &&
        Math.abs(playerPos.z - zone.cz) < (zone.hd + 0.08);
      if (zone._near === near) continue; // only touch materials when state actually changes
      zone._near = near;
      for (const e of zone.meshes) {
        if (!e.intact) continue;
        const mats = Array.isArray(e.mesh.material) ? e.mesh.material : [e.mesh.material];
        for (let mi = 0; mi < mats.length; mi++) {
          const m = mats[mi];
          if (!m) continue;
          if (near) { m.transparent = true; m.opacity = 0.16; m.depthWrite = false; }
          else { m.transparent = false; m.opacity = 1.0; m.depthWrite = true; }
        }
      }
    }
  }

  function pushOutAABB(pos, r, cx, cz, hw, hd) {
    const dx = pos.x - cx, dz = pos.z - cz;
    const ox = hw + r - Math.abs(dx);
    const oz = hd + r - Math.abs(dz);
    if (ox > 0 && oz > 0) {
      if (ox < oz) pos.x += dx >= 0 ? ox : -ox;
      else pos.z += dz >= 0 ? oz : -oz;
      return true;
    }
    return false;
  }

  function resolveCollision(pos, area = 'arena', isBot = false) {
    const r = PLAYER.radius;
    const b = area === 'lobby' ? LOBBY.bounds : ARENA.bounds;
    let touchedEdge = false;
    if (pos.x < b.minX + r) { pos.x = b.minX + r; touchedEdge = true; }
    if (pos.x > b.maxX - r) { pos.x = b.maxX - r; touchedEdge = true; }
    if (pos.z < b.minZ + r) { pos.z = b.minZ + r; touchedEdge = true; }
    if (pos.z > b.maxZ - r) { pos.z = b.maxZ - r; touchedEdge = true; }
    if (touchedEdge) { if (area === 'lobby') lobbyPulse = 0.34; else arenaPulse = 0.34; }

    if (area === 'lobby') {
      if (LOBBY.statue) {
        const dx = pos.x - LOBBY.statue.x, dz = pos.z - LOBBY.statue.z;
        const d = Math.hypot(dx, dz), minD = LOBBY.statue.radius + r;
        if (d < minD && d > 1e-4) {
          pos.x = LOBBY.statue.x + (dx / d) * minD;
          pos.z = LOBBY.statue.z + (dz / d) * minD;
        } else if (d <= 1e-4) {
          pos.z = LOBBY.statue.z - minD;
        }
      }
      return pos;
    }

    // 1. Static Clock Tower cylinder (disappears when collapsed!)
    for (const sc of staticColliders) {
      const bld = sc.buildingId ? buildings[sc.buildingId] : null;
      if (bld && bld.collapsed) continue;
      const dx = pos.x - sc.x, dz = pos.z - sc.z;
      const d = Math.hypot(dx, dz), minD = sc.r + r;
      if (d < minD && d > 1e-4) {
        pos.x = sc.x + (dx / d) * minD;
        pos.z = sc.z + (dz / d) * minD;
      }
    }

    // 2. SOLID exterior walls with doorway gaps (characters CANNOT walk through walls!)
    for (const wc of wallColliders) {
      const bld = buildings[wc.buildingId];
      if (!bld || bld.collapsed || bld.collapsing) continue;
      pushOutAABB(pos, r, wc.x, wc.z, wc.hw, wc.hd);
    }

    // 3. Clean ONE-WAY auto-open when a survivor walks up to a closed door (NEVER slams shut on players!)
    for (const dr of doors) {
      if (!dr.intact) continue;
      const bld = buildings[dr.buildingId];
      if (bld && (bld.collapsed || bld.collapsing)) continue;
      const distD = Math.hypot(pos.x - dr.x, pos.z - dr.z);
      if (!dr.open && distD < 0.088) {
        dr.open = true;
        dr.targetAngle = dr.swingDir * 1.48;
      }
      if (!dr.open) {
        pushOutAABB(pos, r, dr.x, dr.z, dr.hw, dr.hd);
      }
    }

    // 4. PIXEL-ACCURATE horizontal mesh raycast ONLY for local player (saves 40 raycasts/frame on bots -> crisp 60 FPS!)
    if (!isBot && solidWallMeshes.length > 0) {
      const nearbyWalls = solidWallMeshes.filter((m) => {
        const bld = buildings[m.userData._bKey];
        if (!bld || bld.collapsed || bld.collapsing) return false;
        return Math.abs(pos.x - bld.cx) < bld.hw + 0.12 && Math.abs(pos.z - bld.cz) < bld.hd + 0.12;
      });
      if (nearbyWalls.length > 0) {
        const minDist = r + 0.014;
        wallProbeOrigin.set(pos.x, pos.y + PLAYER.height * 0.48, pos.z);
        wallRay.near = 0;
        wallRay.far = minDist + 0.008;
        for (const dVec of probeDirs) {
          wallRay.set(wallProbeOrigin, dVec);
          const hits = wallRay.intersectObjects(nearbyWalls, false);
          if (hits.length > 0 && hits[0].distance < minDist) {
            const push = minDist - hits[0].distance;
            pos.x -= dVec.x * push;
            pos.z -= dVec.z * push;
            wallProbeOrigin.x = pos.x;
            wallProbeOrigin.z = pos.z;
          }
        }
      }
    }

    return pos;
  }

  function getNearestDoor(pos, maxDist = 0.16) {
    let best = null, bestD = maxDist;
    for (const dr of doors) {
      if (!dr.intact) continue;
      const bld = buildings[dr.buildingId];
      if (bld && (bld.collapsed || bld.collapsing)) continue;
      const d = Math.hypot(pos.x - dr.x, pos.z - dr.z);
      if (d < bestD) { bestD = d; best = dr; }
    }
    return best;
  }

  function toggleNearestDoor(pos) {
    const dr = getNearestDoor(pos, 0.18);
    if (!dr) return null;
    dr.open = !dr.open;
    dr.targetAngle = dr.open ? dr.swingDir * 1.48 : 0;
    return dr;
  }

  function setDoorState(doorId, open) {
    const dr = doors.find((d) => d.id === doorId);
    if (!dr || !dr.intact) return;
    dr.open = Boolean(open);
    dr.targetAngle = dr.open ? dr.swingDir * 1.48 : 0;
  }

  function openNearestDoor(pos) {
    const dr = getNearestDoor(pos, 0.16);
    if (!dr || dr.open) return null;
    dr.open = true;
    dr.targetAngle = dr.swingDir * 1.48;
    return dr;
  }

  function getNearestDoorPrompt(pos) {
    const dr = getNearestDoor(pos, 0.18);
    if (!dr) return '';
    return `[E] ${dr.label} Kapısını ${dr.open ? 'Kapat' : 'Aç'}`;
  }

  const COVER_KEYS = [
    'mosque', 'restaurant', 'cayhane', 'toki', 'ziraat', 'belediye',
    'pafuli', 'altinzade',
    'kuy_n0', 'kuy_n1', 'kuy_n2', 'kuy_n3', 'kuy_s0', 'kuy_s1',
  ];

  function isInsideBuilding(pos, b) {
    const dx = pos.x - b.cx;
    const dz = pos.z - b.cz;
    if (b.yaw) {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      return Math.abs(lx) < b.hw && Math.abs(lz) < b.hd;
    }
    return Math.abs(dx) < b.hw && Math.abs(dz) < b.hd;
  }

  function getBuildingAt(pos) {
    for (const key of COVER_KEYS) {
      const b = buildings[key];
      if (b && isInsideBuilding(pos, b)) {
        return {
          id: b.id, label: b.label,
          hp: Math.max(0, Math.round(b.hp)), maxHp: b.maxHp,
          pct: Math.max(0, Math.round((b.hp / b.maxHp) * 100)),
          collapsing: b.collapsing, collapsed: b.collapsed,
        };
      }
    }
    return null;
  }

  function hasOverheadCover(pos) {
    for (const key of COVER_KEYS) {
      const b = buildings[key];
      if (!b || b.collapsed || b.collapsing) continue;
      if (isInsideBuilding(pos, b)) return true;
    }
    return false;
  }

  // True 3D raycast against all intact building walls, roofs, ceilings & domes!
  function raycastBuildingHit(fromPos, toPos) {
    if (blockerMeshes.length === 0) return null;
    losDir.subVectors(toPos, fromPos);
    const len = losDir.length();
    if (len < 0.002) return null;
    losDir.divideScalar(len);
    losRay.set(fromPos, losDir);
    losRay.near = 0.008;
    losRay.far = len;
    const candidates = [];
    const hidden = [];
    for (let i = 0; i < blockerMeshes.length; i++) {
      const m = blockerMeshes[i];
      if (m.userData._entry && !m.userData._entry.intact) continue;
      const bKey = m.userData._bKey;
      if (bKey && buildings[bKey]?.collapsed) continue;
      if (!m.visible) {
        hidden.push(m);
        m.visible = true;
      }
      candidates.push(m);
    }
    let hitPoint = null;
    if (candidates.length > 0) {
      const hits = losRay.intersectObjects(candidates, false);
      if (hits.length > 0) hitPoint = hits[0].point;
    }
    for (let i = 0; i < hidden.length; i++) {
      hidden[i].visible = false;
    }
    return hitPoint;
  }

  function hasClearSkyLOS(fromPos, toPos) {
    return raycastBuildingHit(fromPos, toPos) === null;
  }

  function triggerBuildingCollapse(b, impactPos = null) {
    if (b.collapsing || b.collapsed) return false;
    b.collapsing = true; b.collapseProgress = 0; b.rubbleSpawned = 0; b.hp = 0;

    // Shatter attached door off hinges!
    for (const dr of doors) {
      if (dr.buildingId === b.id && dr.intact) {
        dr.intact = false; dr.hinge.visible = false; dr.frameGroup.visible = false;
      }
    }

    for (const e of b.entries) {
      ensureUniqueMaterial(e);
      const m = Array.isArray(e.mesh.material) ? e.mesh.material[0] : e.mesh.material;
      if (m) {
        m.transparent = false; m.opacity = 1.0; m.depthWrite = true;
        if (m.color && !m.userData?._isThermal) m.color.copy(e.origColor).lerp(new THREE.Color('#28201c'), 0.65);
      }
    }

    const center = new THREE.Vector3(b.cx, b.floorY + 0.06, b.cz);
    physics.spawnExplosion(center, Math.max(b.hw, b.hd) * (b.named ? 2.1 : 1.4), b.named);
    // Spawn detailed persistent layered 3D moloz / rubble mound right on the building footprint!
    if (physics.spawnRubbleMound) {
      physics.spawnRubbleMound(b.cx, b.cz, b.hw, b.hd, b.floorY, b.named);
    }
    // Lean collapse chunk count (saves massive draw-call spike when collapsing multiple buildings!)
    const chunkCount = b.named ? 12 : 6;
    for (let i = 0; i < chunkCount; i++) {
      const spawnPos = new THREE.Vector3(
        b.cx + (Math.random() - 0.5) * b.hw * 1.5,
        b.floorY + 0.03 + Math.random() * Math.max(0.08, b.height * 0.8),
        b.cz + (Math.random() - 0.5) * b.hd * 1.5
      );
      const vel = new THREE.Vector3((Math.random() - 0.5) * 1.7, 0.5 + Math.random() * 1.4, (Math.random() - 0.5) * 1.7);
      const cs = new THREE.Vector3(0.02 + Math.random() * 0.04, 0.015 + Math.random() * 0.03, 0.02 + Math.random() * 0.04);
      physics.spawnDebrisChunk(spawnPos, vel, cs, i % 2 === 0 ? 0x5c534a : 0x8b7e70, b.floorY);
    }
    return true;
  }

  function applyBlast(impactPos, radius, damage, impulse) {
    const destroyedIds = [];
    const collapsedBuildings = [];

    // Shatter any door caught near blast!
    for (const dr of doors) {
      if (dr.intact && Math.hypot(impactPos.x - dr.x, impactPos.z - dr.z) <= radius * 0.9) {
        dr.intact = false; dr.hinge.visible = false; dr.frameGroup.visible = false;
        physics.spawnDebrisChunk(new THREE.Vector3(dr.x, ARENA.floorY + 0.04, dr.z), new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.9, (Math.random() - 0.5) * 1.4), new THREE.Vector3(0.03, 0.04, 0.01), 0x5c3a21, ARENA.floorY);
      }
    }

    // 1. Damage structural HP of ALL buildings (named + ALL separated plaza buildings!)
    for (const b of Object.values(buildings)) {
      if (b.collapsed || b.collapsing) continue;
      const dx = Math.max(0, Math.abs(impactPos.x - b.cx) - b.hw);
      const dz = Math.max(0, Math.abs(impactPos.z - b.cz) - b.hd);
      const edgeDist = Math.hypot(dx, dz);
      if (edgeDist > radius * 1.15) continue;

      const falloff = Math.max(0.24, 1 - edgeDist / (radius * 1.15));
      // Buffed sweet-spot destruction: 30mm steadily tears apart buildings (~14-22 shots),
      // 105mm obliterates blocks in 1-2 direct hits and fortified landmarks in 2-3 hits!
      const structDmg = damage >= 90
        ? damage * falloff * 1.40
        : damage * falloff * 0.38;
      b.hp = Math.max(0, b.hp - structDmg);

      // Immediate flying rubble/concrete chips whenever ANY shell touches ANY building!
      if (!b.collapsing && !b.collapsed && Math.random() < (damage >= 90 ? 1.0 : 0.45)) {
        const chipPos = new THREE.Vector3(
          THREE.MathUtils.clamp(impactPos.x, b.cx - b.hw, b.cx + b.hw),
          b.floorY + 0.06 + Math.random() * Math.min(0.18, b.height * 0.6),
          THREE.MathUtils.clamp(impactPos.z, b.cz - b.hd, b.cz + b.hd)
        );
        const chips = damage >= 90 ? 6 : 2;
        for (let ci = 0; ci < chips; ci++) {
          physics.spawnDebrisChunk(
            chipPos.clone(),
            new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.45 + Math.random() * 1.1, (Math.random() - 0.5) * 1.4),
            new THREE.Vector3(0.018 + Math.random() * 0.025, 0.015 + Math.random() * 0.02, 0.018 + Math.random() * 0.025),
            ci % 2 === 0 ? 0x6d655c : 0x8f4e39,
            b.floorY
          );
        }
      }

      const dmgRatio = 1 - b.hp / b.maxHp;
      for (const e of b.entries) {
        if (!e.intact) continue;
        ensureUniqueMaterial(e);
        const mat = Array.isArray(e.mesh.material) ? e.mesh.material[0] : e.mesh.material;
        const origTarget = e.mesh.userData?._origMat;
        const dmgMat = Array.isArray(origTarget) ? origTarget[0] : (origTarget || mat);
        if (dmgMat?.color && !dmgMat.userData?._isThermal) dmgMat.color.copy(e.origColor).lerp(new THREE.Color('#2a211d'), dmgRatio * 0.65);
      }

      if (b.hp <= 0 && triggerBuildingCollapse(b, impactPos)) {
        collapsedBuildings.push(b.id);
      }
    }

    // 2. Surface-matched debris ONLY for the exact spot where the shell hit!
    let hitBuilding = false;
    let hitTree = false;
    const isHeavy = damage >= 90;

    for (const b of Object.values(buildings)) {
      if (b.collapsed || b.collapsing) continue;
      const dx = Math.max(0, Math.abs(impactPos.x - b.cx) - b.hw);
      const dz = Math.max(0, Math.abs(impactPos.z - b.cz) - b.hd);
      if (Math.hypot(dx, dz) <= radius * 0.65) { hitBuilding = true; break; }
    }

    // Only hit trees when shell ACTUALLY lands near the tree (NO random green leaves on open stone/road!)
    const treeHitR = isHeavy ? 0.24 : 0.14;
    for (const tr of Object.values(trees)) {
      if (tr.fallen || tr.falling) continue;
      const dist = Math.hypot(impactPos.x - tr.cx, impactPos.z - tr.cz);
      if (dist > treeHitR) continue;
      hitTree = true;
      const falloff = Math.max(0.35, 1 - dist / treeHitR);
      tr.hp -= damage * falloff * (isHeavy ? 1.5 : 0.75);
      for (let li = 0; li < (isHeavy ? 6 : 2); li++) {
        physics.spawnDebrisChunk(
          new THREE.Vector3(tr.cx + (Math.random() - 0.5) * 0.05, tr.floorY + 0.05 + Math.random() * 0.08, tr.cz + (Math.random() - 0.5) * 0.05),
          new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 1.4),
          new THREE.Vector3(0.014, 0.012, 0.014),
          li % 3 === 0 ? 'wood' : 'leaf',
          tr.floorY
        );
      }
      if (tr.hp <= 0) {
        tr.falling = true;
        tr.fallProgress = 0;
        const dx = tr.cx - impactPos.x, dz = tr.cz - impactPos.z;
        if (Math.hypot(dx, dz) > 0.01) tr.fallAxis.set(-dz, 0, dx).normalize();
      }
    }

    // If shell hit bare ground (no building, no tree), scatter surface-appropriate chips!
    if (!hitBuilding && !hitTree && impactPos.y >= 0.02) {
      const inParkGrass = impactPos.x > -4.60 && impactPos.x < -3.65 && impactPos.z > -15.20 && impactPos.z < -14.30;
      const onPlazaStone = impactPos.x > -5.90 && impactPos.x < -4.85 && impactPos.z > -15.45 && impactPos.z < -14.42;
      const surfKey = inParkGrass ? 'earth' : (onPlazaStone ? 0x857d72 : 'asphalt');
      const count = isHeavy ? 6 : 2;
      const gy = getFloorY(impactPos.x, impactPos.z, 'arena');
      for (let si = 0; si < count; si++) {
        physics.spawnDebrisChunk(
          new THREE.Vector3(impactPos.x + (Math.random() - 0.5) * 0.08, gy + 0.015, impactPos.z + (Math.random() - 0.5) * 0.08),
          new THREE.Vector3((Math.random() - 0.5) * 1.3, 0.4 + Math.random() * 0.85, (Math.random() - 0.5) * 1.3),
          new THREE.Vector3(0.014 + Math.random() * 0.012, 0.010 + Math.random() * 0.010, 0.014 + Math.random() * 0.012),
          surfKey,
          gy
        );
      }
    }

    return { destroyedIds, collapsedBuildings };
  }

  function destroyByIds(ids, impactPos, impulse = 5.0, collapsedBuildings = []) {
    for (const id of (ids || [])) {
      const e = destructibleById.get(id);
      if (!e || !e.intact) continue;
      e.intact = false; e.mesh.visible = false;
      spawnPieceDebris(e, impactPos, impulse);
    }
    for (const bId of (collapsedBuildings || [])) {
      const b = buildings[bId];
      if (b) triggerBuildingCollapse(b, impactPos);
    }
  }

  function spawnPieceDebris(e, impactPos, impulse) {
    const chunks = e.isInterior ? 3 : 4;
    for (let i = 0; i < chunks; i++) {
      const dir = e.basePos.clone().sub(impactPos).normalize();
      if (dir.lengthSq() < 0.01) dir.set(0, 1, 0);
      const vel = new THREE.Vector3(
        dir.x * impulse * 0.3 + (Math.random() - 0.5) * 0.9,
        Math.abs(dir.y) * impulse * 0.25 + 0.6 + Math.random() * 1.0,
        dir.z * impulse * 0.3 + (Math.random() - 0.5) * 0.9
      );
      const cs = new THREE.Vector3(0.02 + Math.random() * 0.025, 0.015 + Math.random() * 0.02, 0.02 + Math.random() * 0.025);
      physics.spawnDebrisChunk(e.basePos.clone(), vel, cs, e.debrisColor, ARENA.floorY);
    }
  }

  function resetArena() {
    for (const zone of interiorZones) zone._near = undefined;
    for (const e of destructibles) {
      e.intact = true; e.hp = e.maxHp; e.mesh.visible = true;
      e.mesh.position.copy(e.origPos);
      e.mesh.quaternion.copy(e.origQuat);
      e.mesh.scale.copy(e.origScale);
      e.mesh.updateMatrix();
      e.mesh.matrixWorldNeedsUpdate = true;
      if (e._matCloned && !e.inCutawayZone) {
        e.mesh.material = e.origSharedMat;
        e._matCloned = false;
      }
      if (Array.isArray(e.mesh.material)) {
        for (let mi = 0; mi < e.mesh.material.length; mi++) {
          const mat = e.mesh.material[mi];
          if (mat && !mat.userData?._isThermal) {
            if (mat.color) {
              const oc = e.origSubColors?.[mi] || (mi === 0 ? e.origColor : null);
              if (oc) mat.color.copy(oc);
            }
            mat.transparent = false; mat.opacity = 1.0; mat.depthWrite = true;
          }
        }
      } else {
        const mat = e.mesh.material;
        if (mat && !mat.userData?._isThermal) { if (mat.color) mat.color.copy(e.origColor); mat.transparent = false; mat.opacity = 1.0; mat.depthWrite = true; }
      }
    }
    for (const b of Object.values(buildings)) {
      b.hp = b.maxHp; b.collapsing = false; b.collapsed = false; b.collapseProgress = 0; b.rubbleSpawned = 0;
    }
    for (const dr of doors) {
      dr.intact = true; dr.open = false; dr.angle = 0; dr.targetAngle = 0;
      dr.hinge.visible = true; dr.frameGroup.visible = true; dr.hinge.rotation.y = 0;
    }
    for (const tr of Object.values(trees)) {
      tr.hp = tr.maxHp; tr.falling = false; tr.fallen = false; tr.fallProgress = 0;
      for (const te of tr.entries) {
        te.mesh.visible = true;
        te.mesh.position.copy(te.origPos);
        te.mesh.quaternion.copy(te.origQuat);
        te.mesh.scale.copy(te.origScale);
        te.mesh.updateMatrix();
        te.mesh.matrixWorldNeedsUpdate = true;
        if (te._matCloned) { te.mesh.material = te.origSharedMat; te._matCloned = false; }
      }
    }
  }

  const tmpQuatTilt = new THREE.Quaternion();
  const tmpEulerJitter = new THREE.Euler();

  function update(dt, focusPos = null, thermalOn = false) {
    arenaUpdateTick++;
    if (arenaUpdateTick % 3 === 0) updateLightPool(focusPos, thermalOn);
    if (arenaUpdateTick % 4 === 0) {
      for (let i = 0; i < interiorEntries.length; i++) {
        const e = interiorEntries[i];
        const b = e.buildingId ? buildings[e.buildingId] : null;
        e.mesh.visible = e.intact && shouldShowInterior(e, b, focusPos);
      }
    }
    if (lobbyPulse > 0) { lobbyPulse = Math.max(0, lobbyPulse - dt * 0.85); lobbyWallVis.children.forEach((m) => { m.material.opacity = lobbyPulse; m.visible = lobbyPulse > 0.002; }); }
    if (arenaPulse > 0) { arenaPulse = Math.max(0, arenaPulse - dt * 0.85); arenaWallVis.children.forEach((m) => { m.material.opacity = arenaPulse; m.visible = arenaPulse > 0.002; }); }

    // Smoothly swing hinged doors!
    for (const dr of doors) {
      if (!dr.intact) continue;
      if (Math.abs(dr.targetAngle - dr.angle) > 0.005) {
        dr.angle += (dr.targetAngle - dr.angle) * Math.min(1, dt * 10);
        dr.hinge.rotation.y = dr.angle;
      }
    }

    // Animate catastrophic building collapses
    for (const b of Object.values(buildings)) {
      if (!b.collapsing || b.collapsed) continue;
      b.collapseProgress = Math.min(1, b.collapseProgress + dt / 1.4);
      const t = b.collapseProgress;
      const easeIn = t * t * (0.4 + 0.6 * t);
      const shakeAmt = (1 - t) * 0.011;
      const jx = (Math.random() - 0.5) * shakeAmt;
      const jz = (Math.random() - 0.5) * shakeAmt;

      // Lean mid-collapse debris burst (1 subtle puff on named landmarks only -> zero multi-explosion lag!)
      if (b.named && b.rubbleSpawned === 0 && t >= 0.45) {
        b.rubbleSpawned = 1;
        const p = new THREE.Vector3(b.cx, b.floorY + 0.04, b.cz);
        for (let k = 0; k < 4; k++) {
          physics.spawnDebrisChunk(p.clone(), new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.35 + Math.random() * 0.65, (Math.random() - 0.5) * 1.1), new THREE.Vector3(0.022, 0.018, 0.022), k % 2 === 0 ? 0x615950 : 0x383430, b.floorY);
        }
      }

      for (const e of b.entries) {
        if (!e.intact || e.isFloor) continue;
        e.mesh.position.set(e.origPos.x + jx, e.origPos.y - e.rubbleDrop * easeIn, e.origPos.z + jz);
        e.mesh.scale.set(e.origScale.x, e.origScale.y * THREE.MathUtils.lerp(1.0, e.rubbleScaleY, easeIn), e.origScale.z);
        tmpEulerJitter.set(e.rubbleTilt * easeIn, e.rubbleYaw * easeIn, 0);
        tmpQuatTilt.setFromEuler(tmpEulerJitter);
        e.mesh.quaternion.copy(e.origQuat).multiply(tmpQuatTilt);
        e.mesh.updateMatrix();
        e.mesh.matrixWorldNeedsUpdate = true;
      }

      if (t >= 1) { b.collapsing = false; b.collapsed = true; }
    }

    // Animate toppling felled trees cleanly straight down to ground!
    for (const tr of Object.values(trees)) {
      if (!tr.falling || tr.fallen) continue;
      tr.fallProgress = Math.min(1, tr.fallProgress + dt / 0.85);
      const ease = tr.fallProgress * tr.fallProgress;
      for (const te of tr.entries) {
        const drop = Math.max(0, (te.worldCenter.y - tr.floorY - 0.008));
        te.mesh.position.set(te.origPos.x, te.origPos.y - drop * ease, te.origPos.z);
        te.mesh.scale.set(te.origScale.x, te.origScale.y * THREE.MathUtils.lerp(1.0, 0.35, ease), te.origScale.z);
        tmpQuatTilt.setFromAxisAngle(tr.fallAxis, ease * 1.42);
        te.mesh.quaternion.copy(te.origQuat).multiply(tmpQuatTilt);
        te.mesh.updateMatrix();
        te.mesh.matrixWorldNeedsUpdate = true;
      }
      if (tr.fallProgress >= 1) { tr.falling = false; tr.fallen = true; }
    }
  }

  function getBuildingStates() {
    const out = {};
    for (const [k, b] of Object.entries(buildings)) {
      out[k] = { id: k, label: b.label, named: b.named, cx: b.cx, cz: b.cz, hw: b.hw, hd: b.hd, hp: b.hp, maxHp: b.maxHp, collapsing: b.collapsing, collapsed: b.collapsed };
    }
    return out;
  }

  const hideSpots = [
    { x: mq.x - 0.05, z: mq.z - 0.04 }, { x: mq.x + 0.05, z: mq.z - 0.04 },
    { x: rs.x - 0.06, z: rs.z - 0.06 }, { x: rs.x + 0.06, z: rs.z - 0.04 },
    { x: ch.x - 0.04, z: ch.z - 0.03 }, { x: ch.x + 0.02, z: ch.z + 0.03 },
    { x: tk.x - 0.09, z: tk.z - 0.06 }, { x: tk.x + 0.09, z: tk.z - 0.06 },
    { x: zr.x, z: zr.z }, { x: bl.x, z: bl.z },
    ...(pf ? [{ x: pf.x, z: pf.z }] : []),
    ...(az ? [{ x: az.x, z: az.z }] : []),
  ];

  return {
    root, hideSpots, setActiveArea, hideReplacedStaticBuildings, getFloorY,
    updateRoofCutaway, resolveCollision, hasOverheadCover, getBuildingAt,
    raycastBuildingHit, hasClearSkyLOS,
    getNearestDoorPrompt, toggleNearestDoor, openNearestDoor, setDoorState,
    setNightBoost,
    addVirtualLight: addInteriorLight,
    getBuildingStates, getBuildingsMap: () => buildings, getTreesMap: () => trees,
    shouldShowInterior, registerExtraBuildingMesh,
    isInsideBuilding, applyBlast, destroyByIds, resetArena, update,
  };
}
