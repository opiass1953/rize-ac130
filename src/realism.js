import * as THREE from 'three';
import { LOBBY, ARENA } from './config.js?v=2';

/**
 * Modular Realism Pack (v68):
 * Authentic Rize waterfront props, dynamic windsock/flagpole, bobbing harbor buoys,
 * rain-reactive puddles, cast-iron mooring hardware, storm drains, lifebuoys, streetlamps,
 * marble monument plaque, and realistic park planters — ZERO fantasy/cartoon particles!
 */
export function createWaterfrontRealism(scene) {
  const root = new THREE.Group();
  root.name = 'Rize_Waterfront_Realism';
  root.userData._thermalSkip = true;
  scene.add(root);

  const lobbyGroup = new THREE.Group();
  const arenaGroup = new THREE.Group();
  const coastalGroup = new THREE.Group();
  root.add(lobbyGroup, arenaGroup, coastalGroup);
  arenaGroup.visible = false;

  const fY = LOBBY.floorY;

  // Shared realistic PBR materials
  const matIron = new THREE.MeshStandardMaterial({ color: '#24292f', roughness: 0.56, metalness: 0.72 });
  const matGalv = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.44, metalness: 0.78 });
  const matBrass = new THREE.MeshStandardMaterial({ color: '#b89448', roughness: 0.34, metalness: 0.86 });
  const matWood = new THREE.MeshStandardMaterial({ color: '#6b472a', roughness: 0.86, metalness: 0.04 });
  const matSoil = new THREE.MeshStandardMaterial({ color: '#2f251b', roughness: 0.96, metalness: 0.0 });
  const matShrub = new THREE.MeshStandardMaterial({ color: '#284c23', roughness: 0.90, metalness: 0.0 });
  const matSafetyOrange = new THREE.MeshStandardMaterial({ color: '#dc4a1c', roughness: 0.48, metalness: 0.06 });
  const matWhite = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.62, metalness: 0.04 });
  const matRope = new THREE.MeshStandardMaterial({ color: '#a89068', roughness: 0.95, metalness: 0.0 });
  const matGrate = new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.68, metalness: 0.62 });
  const matMarble = new THREE.MeshStandardMaterial({ color: '#d4d8dc', roughness: 0.38, metalness: 0.08 });
  const matGlassLamp = new THREE.MeshStandardMaterial({
    color: '#fff6e0', emissive: '#ffcf7d', emissiveIntensity: 0.15,
    roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.88,
  });

  // 1. Cast-iron harbor mooring cleats & coiled hemp rope next to seawall bollards
  for (const bx of [-4.28, -4.02, -3.78, -3.52]) {
    const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.004, 0.005), matIron);
    cleat.position.set(bx + 0.04, fY + 0.002, -20.09);
    lobbyGroup.add(cleat);
    if (bx === -4.28 || bx === -3.52) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0032, 6, 14), matRope);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(bx + 0.022, fY + 0.003, -20.065);
      lobbyGroup.add(coil);
    }
  }

  // 2. Galvanized steel promenade safety railing corners (west & east seaside edges)
  const addRailSegment = (x1, z1, x2, z2) => {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const midX = (x1 + x2) * 0.5, midZ = (z1 + z2) * 0.5;
    const yaw = Math.atan2(dx, dz);
    for (const h of [0.018, 0.032]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, len, 6), matGalv);
      bar.rotation.x = Math.PI / 2;
      bar.rotation.z = -yaw;
      bar.position.set(midX, fY + h, midZ);
      lobbyGroup.add(bar);
    }
    const posts = Math.max(2, Math.round(len / 0.14) + 1);
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0024, 0.034, 6), matGalv);
      p.position.set(x1 + dx * t, fY + 0.017, z1 + dz * t);
      p.castShadow = true;
      lobbyGroup.add(p);
    }
  };
  addRailSegment(-4.39, -20.12, -4.39, -19.48);
  addRailSegment(-3.41, -20.12, -3.41, -19.48);

  // 3. Maritime orange/white lifebuoy rescue ring stands (west & east corners)
  for (const [lx, lz] of [[-4.36, -20.02], [-3.44, -20.02]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.0035, 0.044, 8), matGalv);
    post.position.set(lx, fY + 0.022, lz);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0038, 8, 16), matSafetyOrange);
    ring.position.set(lx, fY + 0.034, lz + 0.006);
    const stripe1 = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0040, 6, 6, 0.5), matWhite);
    stripe1.position.copy(ring.position);
    const stripe2 = stripe1.clone(); stripe2.rotation.z = Math.PI;
    const stripe3 = stripe1.clone(); stripe3.rotation.z = Math.PI * 0.5;
    const stripe4 = stripe1.clone(); stripe4.rotation.z = -Math.PI * 0.5;
    lobbyGroup.add(post, ring, stripe1, stripe2, stripe3, stripe4);
  }

  // 4. Cast-iron municipal hooded trash bins near benches
  for (const [tx, tz] of [[-4.31, -19.62], [-3.49, -19.62]]) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0075, 0.022, 10), matIron);
    body.position.set(tx, fY + 0.011, tz);
    body.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0014, 6, 12), matBrass);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(tx, fY + 0.022, tz);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.0095, 0.003, 10), matIron);
    lid.position.set(tx, fY + 0.029, tz);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.002, 0.007, 0.002), matIron);
    strut.position.set(tx + 0.007, fY + 0.025, tz);
    lobbyGroup.add(body, rim, lid, strut);
  }

  // 5. Realistic weathered wooden slatted park benches facing the Black Sea
  const addBench = (x, z, rotY) => {
    const bg = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.0022, 0.0055), matWood);
      slat.position.set(0, 0.014, -0.007 + i * 0.007);
      slat.castShadow = true; bg.add(slat);
    }
    for (let i = 0; i < 2; i++) {
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.0055, 0.0022), matWood);
      back.position.set(0, 0.022 + i * 0.007, 0.010);
      back.rotation.x = -0.18; back.castShadow = true; bg.add(back);
    }
    for (const sx of [-0.026, 0.026]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.014, 0.020), matIron);
      leg.position.set(sx, 0.007, 0.001); bg.add(leg);
      const bLeg = new THREE.Mesh(new THREE.BoxGeometry(0.0035, 0.024, 0.0035), matIron);
      bLeg.position.set(sx, 0.020, 0.010); bLeg.rotation.x = -0.18; bg.add(bLeg);
    }
    bg.position.set(x, fY, z);
    bg.rotation.y = rotY;
    lobbyGroup.add(bg);
  };
  addBench(-4.26, -19.86, Math.PI * 0.5);
  addBench(-3.54, -19.86, -Math.PI * 0.5);

  // 6. Flush galvanized storm drainage grates across the stone terrace
  for (const [gx, gz] of [[-4.18, -19.98], [-3.62, -19.98], [-4.18, -19.50], [-3.62, -19.50]]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.0014, 0.028), matGrate);
    frame.position.set(gx, fY + 0.0007, gz);
    lobbyGroup.add(frame);
    for (let s = -2; s <= 2; s++) {
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.0018, 0.002), matIron);
      slot.position.set(gx, fY + 0.0009, gz + s * 0.0045);
      lobbyGroup.add(slot);
    }
  }

  // 7. Marble monument info plaque stand facing the Hamsi ve Adam statue
  {
    const pg = new THREE.Group();
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.026, 0.012), matMarble);
    ped.position.y = 0.013; ped.castShadow = true;
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, 0.002), matIron);
    face.position.set(0, 0.027, 0.002);
    face.rotation.x = -0.68;
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.020, 0.0015), matBrass);
    rim.position.set(0, 0.0265, 0.0024);
    rim.rotation.x = -0.68;
    pg.add(ped, rim, face);
    pg.position.set(LOBBY.center.x + 0.088, fY, LOBBY.center.z - 0.082);
    pg.rotation.y = Math.PI * 0.25;
    lobbyGroup.add(pg);
  }

  // 8. Realistic granite streetlamp posts with warm frosted glass lanterns (auto-brighten at night!)
  const lampLights = [];
  for (const [lx, lz] of [[-4.36, -20.08], [-3.44, -20.08], [-4.36, -19.44], [-3.44, -19.44]]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.010, 0.022, 8), matIron);
    base.position.set(lx, fY + 0.011, lz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0048, 0.14, 8), matIron);
    pole.position.set(lx, fY + 0.09, lz); pole.castShadow = true;
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), matGlassLamp);
    globe.position.set(lx, fY + 0.165, lz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.008, 8), matIron);
    cap.position.set(lx, fY + 0.178, lz);
    lobbyGroup.add(base, pole, globe, cap);
    lampLights.push(globe);
  }

  // 9. Realistic stone corner planters with rich dark soil & layered Karadeniz tea/laurel shrubs
  for (const [px, pz] of [[-4.29, -19.49], [-3.51, -19.49]]) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.018, 0.072), matMarble);
    box.position.set(px, fY + 0.009, pz); box.castShadow = true; box.receiveShadow = true;
    const soil = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.003, 0.062), matSoil);
    soil.position.set(px, fY + 0.0185, pz);
    lobbyGroup.add(box, soil);
    for (let k = 0; k < 5; k++) {
      const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.012 + (k % 2) * 0.004, 0), matShrub);
      const a = (k / 5) * Math.PI * 2;
      shrub.position.set(px + Math.cos(a) * 0.015, fY + 0.025 + (k % 2) * 0.004, pz + Math.sin(a) * 0.015);
      shrub.castShadow = true;
      lobbyGroup.add(shrub);
    }
  }

  // 10. Grounded coastal flagpole with animated fluttering wind-driven flag
  const poleGroup = new THREE.Group();
  const fpBase = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.012, 10), matMarble);
  fpBase.position.y = 0.006;
  const fpMast = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0034, 0.24, 8), matGalv);
  fpMast.position.y = 0.125; fpMast.castShadow = true;
  const fpFinial = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 6), matBrass);
  fpFinial.position.y = 0.246;
  const flagTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 80;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c8102e'; ctx.fillRect(0, 0, 128, 80);
    // Clean Turkish crescent & star motif
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.arc(46, 40, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c8102e';
    ctx.beginPath(); ctx.arc(52, 40, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 8 : 3.2;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const sx = 76 + Math.cos(a) * r, sy = 40 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.closePath(); ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();
  const flagGeo = new THREE.PlaneGeometry(0.072, 0.044, 8, 3);
  flagGeo.translate(0.036, 0, 0);
  const flagBasePos = flagGeo.attributes.position.array.slice();
  const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.72, side: THREE.DoubleSide });
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(0.002, 0.218, 0);
  flagMesh.castShadow = true;
  poleGroup.add(fpBase, fpMast, fpFinial, flagMesh);
  poleGroup.position.set(-4.35, fY, -19.76);
  lobbyGroup.add(poleGroup);

  // Freeze static lobby props (skip animated flag mesh!)
  lobbyGroup.updateMatrixWorld(true);
  lobbyGroup.traverse((o) => {
    if (o !== flagMesh && o !== lobbyGroup) o.matrixAutoUpdate = false;
  });

  // 11. Distant coastal channel navigation buoys bobbing realistically on Black Sea waves!
  const buoys = [];
  for (const [bx, bz, col] of [[-5.8, -22.2, '#dc2626'], [-2.1, -21.8, '#16a34a'], [-7.6, -24.1, '#f59e0b']]) {
    const bg = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 0.04, 10), new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.2 }));
    hull.position.y = 0.015;
    const cage = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.068, 6), matIron);
    cage.position.y = 0.062;
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.009, 6, 6),
      new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.2, roughness: 0.25, metalness: 0.1 })
    );
    lamp.position.y = 0.098;
    bg.add(hull, cage, lamp);
    bg.position.set(bx, 0.0, bz);
    coastalGroup.add(bg);
    buoys.push({ group: bg, lamp, phase: Math.random() * Math.PI * 2 });
  }

  // 12. Subtle weather-reactive rain puddles across terrace & plaza (fade smoothly in rain/storm!)
  const puddleMat = new THREE.MeshStandardMaterial({
    color: '#1b2836', roughness: 0.06, metalness: 0.55,
    transparent: true, opacity: 0.0, depthWrite: false,
  });
  const puddleSpecs = [
    [-4.12, fY + 0.0012, -19.74, 0.09, 0.06],
    [-3.68, fY + 0.0012, -19.66, 0.08, 0.055],
    [-4.02, fY + 0.0012, -19.96, 0.075, 0.05],
    [ARENA.center.x + 0.14, ARENA.floorY + 0.002, ARENA.center.z - 0.12, 0.16, 0.11],
    [ARENA.center.x - 0.18, ARENA.floorY + 0.002, ARENA.center.z + 0.10, 0.14, 0.10],
  ];
  for (const [px, py, pz, rx, rz] of puddleSpecs) {
    const pGeo = new THREE.CircleGeometry(1, 20);
    pGeo.rotateX(-Math.PI / 2);
    const pm = new THREE.Mesh(pGeo, puddleMat);
    pm.position.set(px, py, pz);
    pm.scale.set(rx, 1, rz);
    (py < fY + 0.02 && pz < -18 ? lobbyGroup : arenaGroup).add(pm);
  }

  // 13. Realistic Destructible Downtown Rize Props & Parked Vehicles (each with authentic name announced on destruction!)
  const destructibleProps = [];
  const matTire = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.90 });
  const matCarGlass = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.14, metalness: 0.65, transparent: true, opacity: 0.85 });
  const matHeadlight = new THREE.MeshStandardMaterial({ color: '#fef9c3', emissive: '#fef08a', emissiveIntensity: 2.0, roughness: 0.2 });
  const matTaillight = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 1.9, roughness: 0.25 });
  const matScorched = new THREE.MeshStandardMaterial({ color: '#1f1d1b', roughness: 0.98, metalness: 0.12 });
  const matConcrete = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.92 });
  const matCone = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.55 });
  const matParasol = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.82, side: THREE.DoubleSide });
  const matParasolAlt = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.82, side: THREE.DoubleSide });

  function addDestructibleProp(label, group, x, y, z, radius, maxHp = 45, kind = 'prop') {
    group.position.set(x, y, z);
    arenaGroup.add(group);
    destructibleProps.push({
      label, group, x, y, z, radius, hp: maxHp, maxHp, destroyed: false, kind,
      origPos: group.position.clone(),
      origRot: group.rotation.clone(),
      origMats: [],
    });
    const entry = destructibleProps[destructibleProps.length - 1];
    group.traverse((c) => {
      if (c.isMesh) entry.origMats.push({ mesh: c, mat: c.material });
    });
  }

  function buildVehicle(color, type = 'sedan') {
    const vg = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color, roughness: 0.34, metalness: 0.42 });
    const isVan = type === 'van' || type === 'minibus';
    const isSuv = type === 'suv';
    const len = isVan ? 0.088 : (isSuv ? 0.076 : 0.068);
    const wid = isVan ? 0.036 : 0.034;
    const hBody = isVan ? 0.022 : 0.015;
    const hCab = isVan ? 0.018 : (isSuv ? 0.016 : 0.013);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(wid, hBody, len), paint);
    chassis.position.y = 0.008 + hBody * 0.5;
    chassis.castShadow = true; chassis.receiveShadow = true;
    vg.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.88, hCab, len * (isVan ? 0.88 : 0.54)), paint);
    cabin.position.set(0, 0.008 + hBody + hCab * 0.48, isVan ? 0.0 : -len * 0.04);
    cabin.castShadow = true; vg.add(cabin);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.90, hCab * 0.62, len * (isVan ? 0.84 : 0.50)), matCarGlass);
    glass.position.set(0, 0.008 + hBody + hCab * 0.52, isVan ? 0.0 : -len * 0.04);
    vg.add(glass);

    const wheelGeo = new THREE.CylinderGeometry(0.0065, 0.0065, 0.005, 10);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const w = new THREE.Mesh(wheelGeo, matTire);
        w.position.set(sx * (wid * 0.49), 0.0065, sz * (len * 0.30));
        vg.add(w);
      }
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.0035, 0.002), matHeadlight);
      hl.position.set(sx * wid * 0.32, 0.014, -len * 0.505);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.0035, 0.002), matTaillight);
      tl.position.set(sx * wid * 0.32, 0.014, len * 0.505);
      vg.add(hl, tl);
    }
    if (type === 'taxi') {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.0045, 0.007), matHeadlight);
      sign.position.set(0, 0.008 + hBody + hCab + 0.002, -0.003);
      vg.add(sign);
    }
    return vg;
  }

  const afY = ARENA.floorY;
  const vehicles = [
    ['SARI TAKSİ #1 (CUMHURİYET CD.)', '#eab308', 'taxi', -5.58, afY, -14.70, 0.22],
    ['RİZE MİNİBÜS / DOLMUŞ', '#f1f5f9', 'minibus', -4.72, afY, -14.88, -0.18],
    ['SARI TAKSİ #2 (MEYDAN)', '#eab308', 'taxi', -4.98, afY, -15.32, 1.54],
    ['BEYAZ TİCARİ VAN', '#e2e8f0', 'van', -5.85, afY, -14.92, 0.08],
    ['GÜMÜŞ SEDAN (MEYDAN)', '#94a3b8', 'sedan', -4.55, afY, -14.42, 1.48],
    ['KIRMIZI HATCHBACK', '#dc2626', 'sedan', -5.24, afY, -15.52, -1.52],
    ['SİYAH SUV (BELEDİYE)', '#1f2937', 'suv', -4.18, afY, -15.52, 0.0],
    ['KOYU MAVİ SEDAN', '#1d4ed8', 'sedan', -3.65, afY, -15.18, 1.25],
    ['RİZE BELEDİYE ARACI', '#38bdf8', 'van', -3.95, afY, -14.46, -0.35],
    ['SERVİS MİNİBÜSÜ', '#cbd5e1', 'minibus', -5.92, afY, -14.34, 1.52],
  ];
  for (const [label, col, tp, vx, vy, vz, rotY] of vehicles) {
    const v = buildVehicle(col, tp);
    v.rotation.y = rotY;
    addDestructibleProp(label, v, vx, vy, vz, 0.055, tp === 'van' || tp === 'minibus' ? 58 : 44, 'vehicle');
  }

  // Bus Stop Shelter (`RİZE BELEDİYE OTOBÜS DURAĞI`)
  {
    const bs = new THREE.Group();
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.005, 0.046), matIron);
    roof.position.y = 0.044; roof.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.042, 0.003), matCarGlass);
    back.position.set(0, 0.021, 0.020);
    for (const sx of [-0.05, 0.05]) {
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.044, 0.004), matIron);
      p1.position.set(sx, 0.022, 0.019);
      const p2 = p1.clone(); p2.position.z = -0.019;
      bs.add(p1, p2);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.004, 0.014), matWood);
    bench.position.set(0, 0.012, 0.008);
    bs.add(roof, back, bench);
    addDestructibleProp('RİZE BELEDİYE OTOBÜS DURAĞI', bs, -4.78, afY, -15.62, 0.07, 50, 'shelter');
  }

  // ATM Booth (`ZİRAAT ATM NOKTASI`)
  {
    const atm = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.046, 0.032), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 }));
    box.position.y = 0.023; box.castShadow = true;
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.012, 0.002),
      new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#7dd3fc', emissiveIntensity: 1.4, roughness: 0.15 })
    );
    screen.position.set(0, 0.026, -0.0165);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.006, 0.038), matIron);
    roof.position.y = 0.048;
    atm.add(box, screen, roof);
    addDestructibleProp('ZİRAAT ATM NOKTASI', atm, -4.32, afY, -15.16, 0.04, 38, 'prop');
  }

  // Outdoor Cafe Umbrella Tables outside Huzur Restoran & Çayhan Cafe
  const cafeSpots = [
    ['HUZUR RESTORAN ŞEMSİYESİ #1', -5.66, afY, -15.14, true],
    ['HUZUR RESTORAN ŞEMSİYESİ #2', -5.66, afY, -15.32, false],
    ['ÇAYHAN CAFE ŞEMSİYESİ #1', -4.22, ARENA.parkFloorY, -14.78, true],
    ['ÇAYHAN CAFE ŞEMSİYESİ #2', -4.22, ARENA.parkFloorY, -14.94, false],
  ];
  for (const [label, cx, cy, cz, alt] of cafeSpots) {
    const cg = new THREE.Group();
    const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.0025, 10), matWood);
    tbl.position.y = 0.016;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0022, 0.046, 6), matIron);
    stem.position.y = 0.023;
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.014, 8), alt ? matParasol : matParasolAlt);
    canopy.position.y = 0.046; canopy.castShadow = true;
    cg.add(tbl, stem, canopy);
    addDestructibleProp(label, cg, cx, cy, cz, 0.035, 18, 'prop');
  }

  // Concrete Jersey Barriers & Traffic Cones
  const barriers = [
    ['BETON BARİYER #1', -5.12, afY, -15.66, 0.08],
    ['BETON BARİYER #2', -4.96, afY, -15.66, 0.02],
    ['TRAFO KABİNİ (TEDAŞ)', -5.80, afY, -14.54, 0.0],
    ['TELEKOM DOLABI', -3.72, afY, -14.62, 0.0],
  ];
  barriers.forEach(([label, bx, by, bz, ry], idx) => {
    const bg = new THREE.Group();
    if (idx < 2) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.018, 0.012), matConcrete);
      b.position.y = 0.009; b.castShadow = true; bg.add(b);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.049, 0.004, 0.0125), matCone);
      stripe.position.y = 0.014; bg.add(stripe);
    } else {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.036, 0.022), matGalv);
      cab.position.y = 0.018; cab.castShadow = true; bg.add(cab);
    }
    bg.rotation.y = ry;
    addDestructibleProp(label, bg, bx, by, bz, 0.04, idx < 2 ? 40 : 32, 'prop');
  });

  // 14. Instanced non-colliding rooftop HVAC units & water tanks for rich high-altitude AC-130 silhouettes
  let rwyInst = null;
  {
    const roofSpots = [
      [ARENA.ziraat.x - 0.08, ARENA.ziraat.y + ARENA.ziraat.h, ARENA.ziraat.z - 0.06],
      [ARENA.ziraat.x + 0.07, ARENA.ziraat.y + ARENA.ziraat.h, ARENA.ziraat.z + 0.05],
      [ARENA.belediye.x - 0.06, ARENA.belediye.y + ARENA.belediye.h, ARENA.belediye.z - 0.04],
      [ARENA.belediye.x + 0.06, ARENA.belediye.y + ARENA.belediye.h, ARENA.belediye.z + 0.06],
      [ARENA.toki.x - 0.09, ARENA.toki.y + ARENA.toki.h, ARENA.toki.z - 0.07],
      [ARENA.toki.x + 0.08, ARENA.toki.y + ARENA.toki.h, ARENA.toki.z + 0.08],
      [ARENA.restaurant.x - 0.05, ARENA.restaurant.y + ARENA.restaurant.h, ARENA.restaurant.z - 0.05],
      [ARENA.pafuli.x, ARENA.pafuli.y + ARENA.pafuli.h, ARENA.pafuli.z],
      [ARENA.altinzade.x - 0.06, ARENA.altinzade.y + ARENA.altinzade.h, ARENA.altinzade.z],
    ];
    const hvacGeo = new THREE.BoxGeometry(0.032, 0.018, 0.024);
    const hvacMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.58, metalness: 0.45 });
    const hvacInst = new THREE.InstancedMesh(hvacGeo, hvacMat, roofSpots.length);
    const dummy = new THREE.Object3D();
    roofSpots.forEach(([rx, ry, rz], i) => {
      dummy.position.set(rx, ry + 0.009, rz);
      dummy.rotation.set(0, (i % 3) * 0.42, 0);
      dummy.scale.setScalar(0.85 + (i % 3) * 0.2);
      dummy.updateMatrix();
      hvacInst.setMatrixAt(i, dummy.matrix);
    });
    hvacInst.receiveShadow = true;
    arenaGroup.add(hvacInst);

    // Subtle glowing airport runway edge lights visible from AC-130 takeoff & transit
    const rwyGeo = new THREE.SphereGeometry(0.05, 6, 6);
    const rwyMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fde047', emissiveIntensity: 2.8, roughness: 0.2 });
    const rwyCount = 24;
    rwyInst = new THREE.InstancedMesh(rwyGeo, rwyMat, rwyCount);
    for (let i = 0; i < rwyCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const t = Math.floor(i / 2) / 11;
      const lx = THREE.MathUtils.lerp(286.0, 259.2, t) + side * 0.28;
      const lz = THREE.MathUtils.lerp(-192.3, -183.1, t) + side * 0.82;
      dummy.position.set(lx, 0.16, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      rwyInst.setMatrixAt(i, dummy.matrix);
    }
    rwyInst.visible = false;
    coastalGroup.add(rwyInst);
  }

  function setActiveZone(zone) {
    lobbyGroup.visible = zone === 'lobby';
    arenaGroup.visible = zone !== 'lobby';
    if (rwyInst) rwyInst.visible = zone === 'transit';
  }

  function applyBlastToProps(hitPos, radius, damage) {
    const destroyed = [];
    for (const p of destructibleProps) {
      if (p.destroyed) continue;
      const d = Math.hypot(p.x - hitPos.x, p.z - hitPos.z);
      if (d <= radius + p.radius) {
        const fall = Math.max(0.25, 1 - d / (radius + p.radius));
        p.hp -= damage * fall;
        if (p.hp <= 0) {
          p.destroyed = true;
          p.group.rotation.z = (Math.random() - 0.5) * 0.45;
          p.group.rotation.x = (Math.random() - 0.5) * 0.28;
          p.group.position.y -= 0.004;
          p.group.traverse((c) => {
            if (c.isMesh) c.material = matScorched;
          });
          destroyed.push({ label: p.label, kind: p.kind, x: p.x, y: p.y, z: p.z });
        }
      }
    }
    return destroyed;
  }

  function resetProps() {
    for (const p of destructibleProps) {
      p.destroyed = false;
      p.hp = p.maxHp;
      p.group.position.copy(p.origPos);
      p.group.rotation.copy(p.origRot);
      for (const om of p.origMats) om.mesh.material = om.mat;
    }
  }

  let puddleLevel = 0.0;
  function update(dt, time, weatherKey) {
    // Wind-driven Turkish flag cloth flutter ONLY when lobby terrace is visible!
    if (lobbyGroup.visible) {
      const windMul = weatherKey === 'storm' ? 2.4 : (weatherKey === 'rain' ? 1.55 : (weatherKey === 'cloudy' ? 1.2 : 0.72));
      const arr = flagGeo.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        const x = flagBasePos[i];
        const y = flagBasePos[i + 1];
        const pin = Math.max(0, x / 0.072);
        arr[i + 2] = Math.sin(time * (4.2 * windMul) - x * 62.0 + y * 14.0) * 0.009 * pin * Math.min(1.5, windMul);
      }
      flagGeo.attributes.position.needsUpdate = true;
    }

    // Gentle Black Sea buoy wave bobbing
    const wAmp = weatherKey === 'storm' ? 0.022 : (weatherKey === 'rain' ? 0.013 : 0.007);
    for (const b of buoys) {
      b.group.position.y = Math.sin(time * 1.45 + b.phase) * wAmp;
      b.group.rotation.z = Math.sin(time * 1.15 + b.phase) * (wAmp * 6.0);
      b.group.rotation.x = Math.cos(time * 0.95 + b.phase) * (wAmp * 4.5);
      b.lamp.visible = Math.sin(time * 2.2 + b.phase) > 0.15;
    }

    // Dynamic rain puddles fade smoothly in rain/storm and evaporate in sun
    const targetPuddle = weatherKey === 'storm' ? 0.62 : (weatherKey === 'rain' ? 0.44 : 0.0);
    puddleLevel += (targetPuddle - puddleLevel) * Math.min(1, dt * 0.45);
    puddleMat.opacity = puddleLevel;

    // Warm streetlamp lantern glow increases at sunset, storm, fog & night
    const lampTarget = weatherKey === 'night' ? 1.8 : (weatherKey === 'storm' ? 1.2 : (weatherKey === 'sunset' || weatherKey === 'rain' || weatherKey === 'fog' ? 0.85 : 0.12));
    matGlassLamp.emissiveIntensity += (lampTarget - matGlassLamp.emissiveIntensity) * Math.min(1, dt * 1.5);
  }

  return { root, update, applyBlastToProps, resetProps, setActiveZone };
}
