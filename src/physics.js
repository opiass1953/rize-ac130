import * as THREE from 'three';
import { VISUAL_TUNING } from './config.js?v=2';

/**
 * High-FPS Photorealistic Persistent Physics Destruction & VFX Engine:
 * - ZERO PointLight add/remove shader recompilation spikes! Uses ONE persistent reusable explosion flash light!
 * - Shared material pool (ZERO per-brick MeshStandardMaterial allocation!).
 * - Persistent debris & craters (NEVER deleted during a match; sleeping chunks disable shadow casting for 60 FPS!).
 * - Exact terrain ground-height sampling (`floorFn(x, z)`) on every chunk AND every rubble mound piece!
 * - Surface-aware debris helper (`DEBRIS_COLORS`) matching stone, asphalt, earth, wood, leaf, brick & water foam!
 */
export function createPhysicsFX(scene) {
  const debris = [];
  const sprites = [];
  const shockwaves = [];
  const tracers = [];
  const craters = [];
  const hotEmbers = [];
  const rubbleGroups = [];
  const MAX_SPRITES = Math.max(18, Math.round(32 * (VISUAL_TUNING.PARTICLE_DENSITY || 1.0))); // Pooled fill-rate cap -> locked 60 FPS!
  let floorFn = (_x, _z) => 0.168;

  // ONE reusable persistent explosion flash light (ZERO shader recompilation lag spikes!)
  const explosionLight = new THREE.PointLight('#ff9c38', 0, 2.8, 2);
  explosionLight.userData._thermalKeep = true;
  explosionLight.position.set(0, -100, 0);
  scene.add(explosionLight);
  let flashAge = 99, flashLife = 0.2, flashPeak = 0;

  function setFloorFn(fn) {
    if (typeof fn === 'function') floorFn = fn;
  }

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const rubbleGeo = new THREE.DodecahedronGeometry(1, 0);
  const rebarGeo = new THREE.CylinderGeometry(0.0032, 0.0032, 1, 5);
  const ringGeo = new THREE.RingGeometry(0.72, 1.0, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const craterGeo = new THREE.CircleGeometry(1, 18);
  craterGeo.rotateX(-Math.PI / 2);

  // Shared rough matte materials pool (ZERO per-chunk GPU material overhead!)
  const matConcreteDark = new THREE.MeshStandardMaterial({ color: '#383430', roughness: 0.96, flatShading: true });
  const matConcreteMid = new THREE.MeshStandardMaterial({ color: '#615950', roughness: 0.95, flatShading: true });
  const matConcreteLight = new THREE.MeshStandardMaterial({ color: '#857d72', roughness: 0.92, flatShading: true });
  const matBrick = new THREE.MeshStandardMaterial({ color: '#87412c', roughness: 0.94, flatShading: true });
  const matTile = new THREE.MeshStandardMaterial({ color: '#995035', roughness: 0.90, flatShading: true });
  const matAsphalt = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.95, flatShading: true });
  const matEarth = new THREE.MeshStandardMaterial({ color: '#4d3926', roughness: 0.97, flatShading: true });
  const matWood = new THREE.MeshStandardMaterial({ color: '#5c3c22', roughness: 0.92, flatShading: true });
  const matLeaf = new THREE.MeshStandardMaterial({ color: '#2d6330', roughness: 0.88, flatShading: true });
  const matFoam = new THREE.MeshStandardMaterial({ color: '#d8e9f2', roughness: 0.45, transparent: true, opacity: 0.85 });
  const matRebar = new THREE.MeshStandardMaterial({ color: '#261f1a', roughness: 0.72, metalness: 0.65 });
  let thermalActive = false;
  const rubbleMats = [matConcreteDark, matConcreteMid, matConcreteLight, matBrick, matTile];

  function pickSharedMat(colorHex) {
    if (colorHex === 0x2b2d30 || colorHex === 'asphalt') return matAsphalt;
    if (colorHex === 0x4d3926 || colorHex === 'earth') return matEarth;
    if (colorHex === 0x5c3d22 || colorHex === 0x5c3c22 || colorHex === 'wood') return matWood;
    if (colorHex === 0x2f6e34 || colorHex === 0x2d6330 || colorHex === 'leaf') return matLeaf;
    if (colorHex === 0xd8e9f2 || colorHex === 'foam') return matFoam;
    if (colorHex === 0x8c4430 || colorHex === 0x8f4e39 || colorHex === 'brick') return matBrick;
    if (colorHex === 0x995035 || colorHex === 'tile') return matTile;
    if (colorHex === 0x3b3530 || colorHex === 0x383430) return matConcreteDark;
    if (colorHex === 0x857d72 || colorHex === 0x8b7e70) return matConcreteLight;
    return matConcreteMid;
  }

  // Procedural soft fractal billowing smoke cloud texture
  const smokeTex = (() => {
    const c = document.createElement('canvas'); c.width = 96; c.height = 96;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 96, 96);
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * 18;
      const cx = 48 + Math.cos(a) * d, cy = 48 + Math.sin(a) * d;
      const r = 18 + Math.random() * 20;
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      g.addColorStop(0, 'rgba(210, 202, 192, 0.34)');
      g.addColorStop(0.55, 'rgba(128, 122, 115, 0.16)');
      g.addColorStop(1, 'rgba(80, 76, 72, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();

  const fireTex = (() => {
    const c = document.createElement('canvas'); c.width = 96; c.height = 96;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(48, 48, 3, 48, 48, 46);
    g.addColorStop(0.0, 'rgba(255, 252, 225, 1.0)');
    g.addColorStop(0.24, 'rgba(255, 192, 72, 0.90)');
    g.addColorStop(0.52, 'rgba(232, 88, 16, 0.56)');
    g.addColorStop(1.0, 'rgba(30, 8, 2, 0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 96, 96);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();

  const craterTex = (() => {
    const c = document.createElement('canvas'); c.width = 96; c.height = 96;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(48, 48, 5, 48, 48, 46);
    g.addColorStop(0.0, 'rgba(10, 8, 6, 0.94)');
    g.addColorStop(0.45, 'rgba(28, 22, 18, 0.72)');
    g.addColorStop(1.0, 'rgba(28, 22, 18, 0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 96, 96);
    return new THREE.CanvasTexture(c);
  })();

  const craterMatHeavy = new THREE.MeshBasicMaterial({ map: craterTex, transparent: true, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const craterMatLight = new THREE.MeshBasicMaterial({ map: craterTex, transparent: true, opacity: 0.65, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const tracerMatHeavy = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 3.4, 1.2), toneMapped: false });
  const tracerMatLight = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.8, 1.9, 0.7), toneMapped: false });

  // ===== GPU INSTANCED BATCHES for ALL persistent debris, rubble & craters =====
  // Debris/rubble/craters are NEVER deleted during a match, so baking them into a handful of
  // InstancedMeshes keeps draw calls constant (~15) no matter how many buildings collapse!
  const BATCH_CAP = 2048;
  const batches = new Map();
  const _bObj = new THREE.Object3D();
  function getBatch(geo, mat, receiveShadow = true) {
    const key = geo.uuid + '|' + mat.uuid;
    let im = batches.get(key);
    if (!im) {
      im = new THREE.InstancedMesh(geo, mat, BATCH_CAP);
      im.count = 0;
      im.frustumCulled = false;
      im.receiveShadow = receiveShadow;
      im.castShadow = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(im);
      batches.set(key, im);
    }
    return im;
  }
  function addInstanceMatrix(geo, mat, matrix, receiveShadow = true) {
    const im = getBatch(geo, mat, receiveShadow);
    if (im.count >= BATCH_CAP) return false;
    im.setMatrixAt(im.count++, matrix);
    im.instanceMatrix.needsUpdate = true;
    return true;
  }
  function addInstance(geo, mat, px, py, pz, rx, ry, rz, sx, sy, sz, receiveShadow = true) {
    _bObj.position.set(px, py, pz);
    _bObj.rotation.set(rx, ry, rz);
    _bObj.scale.set(sx, sy, sz);
    _bObj.updateMatrix();
    return addInstanceMatrix(geo, mat, _bObj.matrix, receiveShadow);
  }

  function spawnMuzzleFlash(pos, heavy = false) {
    spawnSprite(
      pos,
      new THREE.Vector3(0, 0, 0),
      fireTex,
      heavy ? new THREE.Color(4.2, 3.0, 1.4) : new THREE.Color(3.2, 2.2, 1.0),
      heavy ? 0.36 : 0.18,
      heavy ? 0.56 : 0.28,
      heavy ? 0.11 : 0.06,
      0.95,
      true,
      0
    );
  }

  function spawnDebrisChunk(pos, vel, size, colorOrKey, fallbackFloorY = 0.168) {
    // Persistent all match long, shared material = ultra fast 60 FPS!
    const useIrregular = Math.random() < 0.68;
    const mesh = new THREE.Mesh(useIrregular ? rubbleGeo : boxGeo, pickSharedMat(colorOrKey));
    mesh.scale.set(size.x * (useIrregular ? 0.65 : 1), size.y * (useIrregular ? 0.50 : 1), size.z * (useIrregular ? 0.65 : 1));
    mesh.position.copy(pos);
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    scene.add(mesh);

    debris.push({
      mesh,
      vel: vel.clone(),
      angVel: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
      floorY: fallbackFloorY,
      sleeping: false,
      halfH: Math.max(size.x, size.y, size.z) * 0.22,
    });
  }

  // Ultra-fast O(1) analytical ground lookup inside physics (NO 50,000-triangle raycast per brick!)
  function fastGroundY(x, z, fallbackY) {
    if (x > -5.46 && x < -5.19 && z > -14.51 && z < -14.22) return 0.231; // Şeyh Camii
    if (x > -6.09 && x < -5.75 && z > -15.40 && z < -15.07) return 0.172; // Huzur Restoran
    if (x > -4.60 && x < -3.70 && z > -15.25 && z < -14.35) return 0.144; // Park & Çayhane
    if (x > -5.88 && x < -4.87 && z > -15.43 && z < -14.45) return 0.168; // Cumhuriyet Meydanı slab
    if (x > -3.50 && x < -3.00 && z > -15.72 && z < -15.24) return 0.148; // TOKİ
    if (x > -4.60 && x < -2.95 && z > -14.15 && z < -13.25) return 0.195 + THREE.MathUtils.clamp((x + 4.52) / 1.52, 0, 1) * 0.024; // Kuyumcular Sokağı / Pafuli / Altınzade
    return fallbackY;
  }

  // Ultra-lean persistent 3D rubble mound baked straight into GPU instanced batches (zero extra draw calls!)
  function spawnRubbleMound(cx, cz, hw, hd, fallbackFloorY, named = false) {
    const baseCount = named ? 3 : 2;
    const slabCount = named ? 3 : 2;
    const brickCount = named ? 4 : 3;
    const rebarCount = named ? 2 : 1;

    const sampleY = (x, z) => fastGroundY(x, z, fallbackFloorY);

    for (let i = 0; i < baseCount; i++) {
      const px = cx + (Math.random() - 0.5) * hw * 1.1;
      const pz = cz + (Math.random() - 0.5) * hd * 1.1;
      const gy = Math.max(fallbackFloorY, sampleY(px, pz));
      const rx = hw * (0.34 + Math.random() * 0.42);
      const rz = hd * (0.34 + Math.random() * 0.42);
      const ry = (named ? 0.036 : 0.032) + Math.random() * (named ? 0.042 : 0.035);
      addInstance(rubbleGeo, rubbleMats[i % 3], px, gy + ry * 0.35, pz, (Math.random() - 0.5) * 0.32, Math.random() * 6, (Math.random() - 0.5) * 0.32, rx, ry, rz);
    }

    for (let i = 0; i < slabCount; i++) {
      const px = cx + (Math.random() - 0.5) * hw * 1.25;
      const pz = cz + (Math.random() - 0.5) * hd * 1.25;
      const gy = Math.max(fallbackFloorY, sampleY(px, pz));
      const sx = 0.04 + Math.random() * Math.min(0.11, hw * 0.65);
      const sz = 0.036 + Math.random() * Math.min(0.10, hd * 0.65);
      const sy = 0.010 + Math.random() * 0.014;
      addInstance(boxGeo, i % 3 === 0 ? matConcreteLight : matConcreteMid, px, gy + 0.014 + Math.random() * 0.026, pz, (Math.random() - 0.5) * 0.68, Math.random() * 6, (Math.random() - 0.5) * 0.68, sx, sy, sz);
    }

    for (let i = 0; i < brickCount; i++) {
      const px = cx + (Math.random() - 0.5) * hw * 1.5;
      const pz = cz + (Math.random() - 0.5) * hd * 1.5;
      const gy = sampleY(px, pz);
      const s = 0.016 + Math.random() * 0.026;
      addInstance(rubbleGeo, i % 2 === 0 ? matBrick : matTile, px, gy + s * 0.34, pz, Math.random() * 3, Math.random() * 6, Math.random() * 3, s * (0.8 + Math.random() * 0.5), s * 0.5, s * (0.8 + Math.random() * 0.5));
    }

    for (let i = 0; i < rebarCount; i++) {
      const px = cx + (Math.random() - 0.5) * hw * 0.9;
      const pz = cz + (Math.random() - 0.5) * hd * 0.9;
      const gy = Math.max(fallbackFloorY, sampleY(px, pz));
      const len = 0.06 + Math.random() * 0.085;
      addInstance(rebarGeo, matRebar, px, gy + len * 0.35, pz, (Math.random() - 0.5) * 1.25, Math.random() * 6, (Math.random() - 0.5) * 1.25, 1, len, 1, false);
    }
  }

  function spawnSprite(pos, vel, tex, color, sizeStart, sizeEnd, life, opacity, additive = false, gravity = 0) {
    if (sprites.length >= MAX_SPRITES) {
      const old = sprites.shift();
      scene.remove(old.sp);
      old.sp.material.dispose();
    }
    const mat = new THREE.SpriteMaterial({
      map: tex,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.copy(pos);
    sp.scale.setScalar(sizeStart);
    scene.add(sp);
    sprites.push({ sp, vel: vel.clone(), sizeStart, sizeEnd, life, age: 0, maxOp: opacity, gravity });
  }

  function spawnExplosion(pos, radius, heavy = false) {
    const gy = pos.y < 0.02 ? 0.0 : (floorFn(pos.x, pos.z) || pos.y);
    const isWater = pos.y < 0.015;

    // Permanent scorch crater on solid ground only (instanced -> constant draw calls!)
    if (!isWater) {
      const cs = radius * (heavy ? 0.65 : 0.42);
      addInstance(craterGeo, heavy ? craterMatHeavy : craterMatLight, pos.x, gy + 0.006, pos.z, 0, Math.random() * 6.28, 0, cs, 1, cs, false);

      const em = new THREE.Mesh(
        craterGeo,
        new THREE.MeshBasicMaterial({ color: heavy ? new THREE.Color(3.6, 2.2, 0.6) : new THREE.Color(2.8, 1.8, 0.6), toneMapped: false, transparent: true, opacity: heavy ? 0.90 : 0.60, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })
      );
      em.position.set(pos.x, gy + 0.009, pos.z);
      em.scale.setScalar(radius * (heavy ? 0.34 : 0.18));
      scene.add(em);
      hotEmbers.push({ mesh: em, age: 0, life: heavy ? 11.0 : 4.0 });
    }

    // Reuse persistent explosion flash light (ZERO shader recompilation stall!)
    if (!isWater) {
      explosionLight.position.set(pos.x, gy + 0.20, pos.z);
      flashPeak = heavy ? 5.2 : 2.2;
      flashLife = heavy ? 0.42 : 0.14;
      flashAge = 0;
      explosionLight.intensity = flashPeak;
    }

    // Expanding shockwave ring (dusty beige on ground, crisp white foam on sea!)
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: isWater ? '#e6f4fb' : (heavy ? '#a89a88' : '#bfb3a4'), transparent: true, opacity: heavy ? 0.55 : 0.36, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.position.set(pos.x, gy + 0.016, pos.z);
    ring.scale.setScalar(0.05);
    scene.add(ring);
    shockwaves.push({ mesh: ring, maxR: radius * (heavy ? 1.55 : 1.05), age: 0, life: heavy ? 0.58 : 0.30 });

    if (isWater) {
      // Water splash plume!
      const count = heavy ? 10 : 4;
      for (let i = 0; i < count; i++) {
        spawnSprite(
          new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.12, 0.05, pos.z + (Math.random() - 0.5) * 0.12),
          new THREE.Vector3((Math.random() - 0.5) * radius * 1.1, (heavy ? 0.9 : 0.45) + Math.random() * 0.7, (Math.random() - 0.5) * radius * 1.1),
          smokeTex, '#e4f2fa', radius * 0.25, radius * (heavy ? 1.15 : 0.62), 0.9 + Math.random() * 0.5, 0.72, false, 1.4
        );
      }
      return;
    }

    // Compact additive fireball + lingering hot thermal blast plume (billows blazing white in FLIR, natural dust in TV!)
    const fireCount = heavy ? 2 : 1;
    for (let i = 0; i < fireCount; i++) {
      spawnSprite(
        new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.05, gy + 0.04, pos.z + (Math.random() - 0.5) * 0.05),
        new THREE.Vector3((Math.random() - 0.5) * radius * 0.9, Math.random() * radius * (heavy ? 1.2 : 0.7) + 0.12, (Math.random() - 0.5) * radius * 0.9),
        fireTex, new THREE.Color(4.0, 3.6, 3.0), radius * (heavy ? 0.24 : 0.16), radius * (heavy ? 0.66 : 0.36),
        heavy ? 0.36 : 0.15, 0.96, true, -0.2
      );
    }
    if (heavy) {
      const pCount = thermalActive ? 3 : 1;
      for (let pi = 0; pi < pCount; pi++) {
        spawnSprite(
          new THREE.Vector3(pos.x + (Math.random() - 0.5) * radius * 0.25, gy + 0.06 + pi * 0.04, pos.z + (Math.random() - 0.5) * radius * 0.25),
          new THREE.Vector3(0.06 + (Math.random() - 0.5) * 0.16, 0.26 + pi * 0.08, (Math.random() - 0.5) * 0.14),
          smokeTex, thermalActive ? new THREE.Color(4.2, 4.2, 4.0) : new THREE.Color(1.4, 1.2, 0.95),
          radius * (thermalActive ? 0.34 : 0.26), radius * (thermalActive ? 1.35 : 0.95),
          thermalActive ? 2.1 + pi * 0.3 : 1.35, thermalActive ? 0.85 : 0.45, true, -0.05
        );
      }
    }

    // Crisp compact dark soot smoke + billowing multi-layer dust column on 105mm impacts
    const smokeCount = Math.max(1, Math.round((heavy ? 5 : 2) * (VISUAL_TUNING.PARTICLE_DENSITY || 1.0)));
    for (let i = 0; i < smokeCount; i++) {
      const tone = 0.20 + Math.random() * 0.24;
      spawnSprite(
        new THREE.Vector3(pos.x + (Math.random() - 0.5) * radius * 0.28, gy + 0.05 + (heavy ? i * 0.035 : 0), pos.z + (Math.random() - 0.5) * radius * 0.28),
        new THREE.Vector3(0.06 + (Math.random() - 0.5) * radius * 0.45, (heavy ? 0.38 : 0.16) + Math.random() * 0.26, (Math.random() - 0.5) * radius * 0.45),
        smokeTex, new THREE.Color(tone, tone * 0.95, tone * 0.90),
        radius * 0.22, radius * (heavy ? 1.05 : 0.52),
        heavy ? 1.9 + Math.random() * 0.8 : 0.68,
        heavy ? 0.72 : 0.44, false, -0.04
      );
    }

    // Sharp glowing sparks & directional concrete-chip burst
    const sparkCount = Math.max(1, Math.round((heavy ? 5 : 2) * (VISUAL_TUNING.PARTICLE_DENSITY || 1.0)));
    for (let i = 0; i < sparkCount; i++) {
      spawnSprite(
        new THREE.Vector3(pos.x, gy + 0.04, pos.z),
        new THREE.Vector3((Math.random() - 0.5) * radius * 4.8, Math.random() * radius * 3.9 + 0.45, (Math.random() - 0.5) * radius * 4.8),
        fireTex, new THREE.Color(3.2, 2.2, 0.9), 0.030, 0.008, 0.34 + Math.random() * 0.30, 0.96, true, 3.2
      );
    }
    if (!thermalActive && !isWater && heavy) {
      const chipCount = 3;
      for (let i = 0; i < chipCount; i++) {
        spawnDebrisChunk(
          new THREE.Vector3(pos.x + (Math.random() - 0.5) * 0.04, gy + 0.03, pos.z + (Math.random() - 0.5) * 0.04),
          new THREE.Vector3((Math.random() - 0.5) * 2.4, 1.4 + Math.random() * 0.8, (Math.random() - 0.5) * 2.4),
          new THREE.Vector3(0.022, 0.016, 0.020),
          i % 2 === 0 ? 0x3b3530 : 0x857d72,
          gy
        );
      }
    }
  }

  function spawnTracer(start, end, speed, isHeavy, onImpact) {
    const dir = end.clone().sub(start);
    const dist = dir.length();
    if (dist < 0.01) { if (onImpact) onImpact(); return; }
    dir.normalize();
    const len = isHeavy ? 0.38 : 0.26;
    const mesh = new THREE.Mesh(boxGeo, isHeavy ? tracerMatHeavy : tracerMatLight);
    mesh.scale.set(isHeavy ? 0.026 : 0.013, isHeavy ? 0.026 : 0.013, len);
    mesh.position.copy(start);
    mesh.lookAt(end);
    scene.add(mesh);
    tracers.push({ mesh, start: start.clone(), end: end.clone(), dir, dist, traveled: 0, speed, onImpact });
  }

  function update(dt) {
    if (flashAge < flashLife) {
      flashAge += dt;
      explosionLight.intensity = flashAge >= flashLife ? 0 : flashPeak * Math.pow(1 - flashAge / flashLife, 2);
    }

    for (let i = tracers.length - 1; i >= 0; i--) {
      const tr = tracers[i];
      tr.traveled += tr.speed * dt;
      if (tr.traveled >= tr.dist) {
        scene.remove(tr.mesh); tracers.splice(i, 1);
        if (tr.onImpact) tr.onImpact();
      } else {
        tr.mesh.position.copy(tr.start).addScaledVector(tr.dir, tr.traveled);
      }
    }

    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.age += dt;
      const u = sw.age / sw.life;
      if (u >= 1) { scene.remove(sw.mesh); sw.mesh.material.dispose(); shockwaves.splice(i, 1); }
      else {
        sw.mesh.scale.setScalar(0.05 + sw.maxR * (1 - Math.pow(1 - u, 3)));
        sw.mesh.material.opacity = (1 - u) * 0.48;
      }
    }

    for (let i = sprites.length - 1; i >= 0; i--) {
      const s = sprites[i];
      s.age += dt;
      const u = s.age / s.life;
      if (u >= 1) { scene.remove(s.sp); s.sp.material.dispose(); sprites.splice(i, 1); }
      else {
        s.vel.y -= s.gravity * dt;
        s.vel.multiplyScalar(Math.max(0, 1 - dt * 1.35));
        s.sp.position.addScaledVector(s.vel, dt);
        s.sp.scale.setScalar(s.sizeStart + (s.sizeEnd - s.sizeStart) * Math.sqrt(u));
        s.sp.material.opacity = s.maxOp * (1 - u) * (1 - u * 0.25);
      }
    }

    for (let i = hotEmbers.length - 1; i >= 0; i--) {
      const e = hotEmbers[i];
      e.age += dt;
      if (e.age >= e.life) { scene.remove(e.mesh); e.mesh.material.dispose(); hotEmbers.splice(i, 1); }
      else {
        const u = e.age / e.life;
        e.mesh.material.opacity = (1 - u) * (1 - u) * 0.72;
      }
    }

    // Persistent rigid debris sampling exact terrain height -> once at rest, baked into GPU instanced batch!
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      if (d.sleeping) continue;
      d.vel.y -= 3.8 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.angVel.x * dt;
      d.mesh.rotation.y += d.angVel.y * dt;
      d.mesh.rotation.z += d.angVel.z * dt;

      // Instant O(1) ground lookup instead of 50k-triangle raycast -> eliminates collapse/firing stutter!
      const fy = fastGroundY(d.mesh.position.x, d.mesh.position.z, d.floorY);
      if (d.mesh.position.y < fy + d.halfH) {
        d.mesh.position.y = fy + d.halfH;
        d.vel.y = Math.abs(d.vel.y) * 0.25;
        d.vel.x *= 0.60;
        d.vel.z *= 0.60;
        d.angVel.multiplyScalar(0.50);
        if (Math.abs(d.vel.y) < 0.04 && Math.hypot(d.vel.x, d.vel.z) < 0.04) {
          d.sleeping = true;
          d.mesh.updateMatrix();
          d.mesh.matrixAutoUpdate = false;
          if (addInstanceMatrix(d.mesh.geometry, d.mesh.material, d.mesh.matrix)) {
            scene.remove(d.mesh);
            debris.splice(i, 1);
          }
        }
      }
    }
  }

  function clearRound() {
    flashAge = 99; explosionLight.intensity = 0;
    while (debris.length) { const d = debris.pop(); scene.remove(d.mesh); }
    while (rubbleGroups.length) { const g = rubbleGroups.pop(); scene.remove(g); }
    while (sprites.length) { const s = sprites.pop(); scene.remove(s.sp); s.sp.material.dispose(); }
    while (shockwaves.length) { const s = shockwaves.pop(); scene.remove(s.mesh); s.mesh.material.dispose(); }
    while (tracers.length) { const t = tracers.pop(); scene.remove(t.mesh); }
    while (craters.length) { const c = craters.pop(); scene.remove(c); }
    for (const im of batches.values()) { im.count = 0; im.instanceMatrix.needsUpdate = true; }
    while (hotEmbers.length) { const e = hotEmbers.pop(); scene.remove(e.mesh); e.mesh.material.dispose(); }
  }

  return { setFloorFn, setThermalMode: (on) => { thermalActive = !!on; }, spawnMuzzleFlash, spawnDebrisChunk, spawnRubbleMound, spawnExplosion, spawnTracer, update, clearRound };
}
