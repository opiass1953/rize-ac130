import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AC130 } from './config.js?v=2';

/**
 * Loads the user's AC-130J Ghostrider GLB and drives:
 * - True 60 FPS silky-smooth flight along ONE continuous C1 CatmullRomCurve3 path
 *   from Rize-Artvin Runway across the Black Sea directly onto the orbit tangent
 *   (NO 10 Hz timer stepping! ZERO teleporting! ZERO snapping!)
 * - Clean, steady, horizon-level world-space Gunner EO/IR camera (no dizzy rolling, no wing clipping!)
 */
export function createAC130(scene) {
  const root = new THREE.Group();
  root.name = 'AC130J_Controller';
  root.scale.setScalar(AC130.scale);
  root.visible = false;
  scene.add(root);

  let loaded = false;
  const ctrls = {
    props: [],
    noseGear: null,
    noseDoors: [],
    mainGears: [],
    mainDoors: [],
    cannon30Az: null,
    cannon30El: null,
    cannon105Az: null,
    cannon105El: null,
  };

  const rStart = new THREE.Vector3(AC130.runwayStart.x, AC130.runwayStart.y, AC130.runwayStart.z);
  const rEnd = new THREE.Vector3(AC130.runwayEnd.x, AC130.runwayEnd.y, AC130.runwayEnd.z);
  const orbitCenter = new THREE.Vector3(AC130.orbitCenter.x, AC130.orbitCenter.y, AC130.orbitCenter.z);
  const runwayDir = rEnd.clone().sub(rStart).normalize();

  // Textbook 3-stage aviation takeoff:
  // 1) Dead-straight flat runway roll strictly along runwayDir (0..0.16)
  // 2) Straight-ahead nose-up liftoff climb (0.16..0.28)
  // 3) Smooth coastal cruise straight onto orbitEntry tangent (0.28..1.00)
  const startOrbitAngle = -2.14;
  const orbitEntry = new THREE.Vector3(
    orbitCenter.x + Math.cos(startOrbitAngle) * AC130.orbitRadius,
    AC130.orbitAltitude,
    orbitCenter.z + Math.sin(startOrbitAngle) * AC130.orbitRadius
  );
  const entryTangent = new THREE.Vector3(Math.sin(startOrbitAngle), 0, -Math.cos(startOrbitAngle)).normalize();
  const liftoffPoint = rEnd.clone().addScaledVector(runwayDir, 2.0);
  const climbOutPoint = rEnd.clone().addScaledVector(runwayDir, 34.0).add(new THREE.Vector3(0, 1.85, 0));
  const preEntry = orbitEntry.clone().addScaledVector(entryTangent, -28.0);
  preEntry.y = AC130.orbitAltitude;

  const airCurve = new THREE.CatmullRomCurve3(
    [
      liftoffPoint.clone(),
      climbOutPoint.clone(),
      new THREE.Vector3(165, 3.85, -132),
      new THREE.Vector3(96, 4.82, -88),
      new THREE.Vector3(42, 5.10, -54),
      preEntry,
      orbitEntry.clone(),
    ],
    false,
    'catmullrom',
    0.45
  );

  // Contrails & nav strobes pinned to the EXACT GLB wingtip pod coordinates (-/+20.26, 4.86, -1.85)!
  const trailMat = new THREE.MeshBasicMaterial({ color: '#e8eef5', transparent: true, opacity: 0.24, depthWrite: false });
  const trailGeo = new THREE.CylinderGeometry(0.06, 0.72, 48, 8, 1, true);
  trailGeo.rotateX(Math.PI / 2);
  const trailL = new THREE.Mesh(trailGeo, trailMat);
  const trailR = new THREE.Mesh(trailGeo, trailMat);
  trailL.position.set(-20.26, 4.86, -0.98 + 24.0);
  trailR.position.set(20.26, 4.86, -0.98 + 24.0);
  root.add(trailL, trailR);

  const strobeRed = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2b2b' }));
  const strobeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff8e1' }));
  strobeRed.position.set(-20.32, 4.87, -2.66);
  strobeWhite.position.set(20.32, 4.87, -2.66);
  root.add(strobeRed, strobeWhite);

  // Procedural translucent spinning propeller motion-blur disc so survivors CLEARLY see all 4 props churning!
  function createPropBlurTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const cx = 128, cy = 128;
    ctx.clearRect(0, 0, 256, 256);

    // Subtle dark disc sheen
    const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 120);
    rg.addColorStop(0.0, 'rgba(30, 35, 42, 0.25)');
    rg.addColorStop(0.75, 'rgba(40, 46, 54, 0.32)');
    rg.addColorStop(0.92, 'rgba(235, 210, 90, 0.55)'); // spinning yellow prop tip ring!
    rg.addColorStop(1.0, 'rgba(235, 210, 90, 0.0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(cx, cy, 122, 0, Math.PI * 2); ctx.fill();

    // 6 crisp swept radial motion-blur arcs
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI * 2;
      ctx.fillStyle = 'rgba(18, 22, 28, 0.55)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 118, a0, a0 + 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 225, 110, 0.72)';
      ctx.beginPath();
      ctx.arc(cx, cy, 120, a0 + 0.04, a0 + 0.36);
      ctx.arc(cx, cy, 104, a0 + 0.36, a0 + 0.04, true);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const propBlurGeo = new THREE.CircleGeometry(2.15, 28);
  const propBlurMat = new THREE.MeshBasicMaterial({
    map: createPropBlurTexture(),
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const propDiscs = [];

  const loader = new GLTFLoader();
  function load(onReady) {
    loader.load(
      `./assets/ac130_ghostrider.glb?v=1`,
      (gltf) => {
        const model = gltf.scene;
        model.updateMatrixWorld(true);
        const ctrlSet = new Set();
        const isUnderCtrl = (node) => {
          let cur = node;
          while (cur && cur !== model) {
            if (ctrlSet.has(cur) || (cur.name || '').startsWith('CTRL_')) { ctrlSet.add(cur); return true; }
            cur = cur.parent;
          }
          return false;
        };

        const staticBuckets = new Map();
        const invModel = new THREE.Matrix4().copy(model.matrixWorld).invert();
        const relMat = new THREE.Matrix4();

        model.traverse((n) => {
          const nm = n.name || '';
          if (nm.startsWith('CTRL_')) ctrlSet.add(n);
          if (n.isMesh) {
            // High-altitude gunship never lands inside tight downtown shadow frustum -> saves 49.5k shadow tris/frame!
            n.castShadow = false;
            n.receiveShadow = false;
            const mats = Array.isArray(n.material) ? n.material : [n.material];
            for (const m of mats) {
              if (!m) continue;
              if (!m.transparent) m.side = THREE.FrontSide;
              if (m.shadowSide !== undefined) m.shadowSide = THREE.FrontSide;
            }
            if (!isUnderCtrl(n) && !Array.isArray(n.material) && n.material && n.geometry?.attributes?.position) {
              const attrs = Object.keys(n.geometry.attributes).sort().join(',');
              const hasIdx = Boolean(n.geometry.index);
              const key = `${n.material.uuid}|${attrs}|${hasIdx}`;
              let bucket = staticBuckets.get(key);
              if (!bucket) { bucket = { mat: n.material, items: [] }; staticBuckets.set(key, bucket); }
              bucket.items.push(n);
            }
          }
          if (nm.startsWith('CTRL_Prop_')) {
            ctrls.props.push(n);
            const disc = new THREE.Mesh(propBlurGeo, propBlurMat);
            disc.position.set(0, 0, -0.08);
            n.add(disc);
            propDiscs.push(disc);
          }
          else if (nm === 'CTRL_NoseGear_Retract') ctrls.noseGear = n;
          else if (nm.startsWith('CTRL_NoseDoor_')) ctrls.noseDoors.push({ obj: n, baseRot: n.rotation.clone(), isL: nm.endsWith('_L') });
          else if (nm.startsWith('CTRL_MainGear_') && nm.endsWith('_Retract')) ctrls.mainGears.push({ obj: n, baseY: n.position.y });
          else if (nm.startsWith('CTRL_MainDoor_')) ctrls.mainDoors.push({ obj: n, baseRot: n.rotation.clone(), name: nm });
          else if (nm === 'CTRL_Cannon_30mm_Azimuth') ctrls.cannon30Az = n;
          else if (nm === 'CTRL_Cannon_30mm_Elevation') ctrls.cannon30El = n;
          else if (nm === 'CTRL_Cannon_105mm_Azimuth') ctrls.cannon105Az = n;
          else if (nm === 'CTRL_Cannon_105mm_Elevation') ctrls.cannon105El = n;
        });

        // Merge static AC-130 airframe draw calls (~394 meshes -> ~25 merged batches!)
        for (const bucket of staticBuckets.values()) {
          if (bucket.items.length < 2) continue;
          const geos = [];
          try {
            for (const m of bucket.items) {
              const g = m.geometry.clone();
              relMat.multiplyMatrices(invModel, m.matrixWorld);
              g.applyMatrix4(relMat);
              geos.push(g);
            }
            const merged = mergeGeometries(geos, false);
            if (merged) {
              const mergedMesh = new THREE.Mesh(merged, bucket.mat);
              mergedMesh.castShadow = false;
              mergedMesh.receiveShadow = false;
              mergedMesh.matrixAutoUpdate = false;
              mergedMesh.updateMatrix();
              model.add(mergedMesh);
              for (const m of bucket.items) {
                if (m.parent) m.parent.remove(m);
              }
            }
          } catch {
            // Keep original unmerged meshes if any attribute mismatch occurs
          } finally {
            for (const g of geos) g.dispose();
          }
        }

        root.add(model);
        loaded = true;
        resetOnRunway();
        if (onReady) onReady();
      },
      undefined,
      () => {
        root.add(new THREE.Mesh(new THREE.BoxGeometry(38, 4, 28), new THREE.MeshStandardMaterial({ color: '#475569' })));
        loaded = true;
        if (onReady) onReady();
      }
    );
  }

  let orbitAngle = startOrbitAngle;
  let propSpin = 0;
  let strobeTimer = 0;
  const targetPos = new THREE.Vector3();
  const targetTan = new THREE.Vector3();
  const targetEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const targetQuat = new THREE.Quaternion();
  const muzzleWorld = new THREE.Vector3();
  const smoothCamPos = new THREE.Vector3();
  const smoothCamLook = new THREE.Vector3();
  // Pre-allocated scratch vectors (ZERO per-frame GC allocations!)
  const _sideOffset = new THREE.Vector3();
  const _desiredCam = new THREE.Vector3();
  const _lookAhead = new THREE.Vector3();
  const _desiredLook = new THREE.Vector3();
  const _lt = new THREE.Vector3();
  const _orbitDir = new THREE.Vector3();
  const _yOffVec = new THREE.Vector3();
  const _lookDownOff = new THREE.Vector3(0, -2.0, 0);

  function setGearRetract(p) {
    const g = THREE.MathUtils.clamp(p, 0, 1);
    const doorClose = THREE.MathUtils.clamp((g - 0.55) / 0.45, 0, 1);
    if (ctrls.noseGear) ctrls.noseGear.rotation.x = THREE.MathUtils.lerp(0, Math.PI * 0.5, g);
    for (const d of ctrls.noseDoors) d.obj.rotation.z = d.baseRot.z + THREE.MathUtils.lerp(d.isL ? -1.45 : 1.45, 0, doorClose);
    for (const mg of ctrls.mainGears) mg.obj.position.y = mg.baseY + g * 1.22;
    for (const d of ctrls.mainDoors) {
      const sign = (d.name.includes('L_Outer') || d.name.includes('R_Inner')) ? -1 : 1;
      d.obj.rotation.z = d.baseRot.z + THREE.MathUtils.lerp(sign * 1.45, 0, doorClose);
    }
  }

  function applySmoothOrientation(dir, bank, pitch, dt, snap = false) {
    targetEuler.set(pitch, Math.atan2(-dir.x, -dir.z), bank, 'YXZ');
    targetQuat.setFromEuler(targetEuler);
    if (snap) root.quaternion.copy(targetQuat);
    else root.quaternion.slerp(targetQuat, Math.min(1, dt * 6.0));
  }

  function resetOnRunway() {
    root.visible = false; // Hidden in Lobby / Entry screen; enabled during takeoff, transit & orbit!
    root.position.copy(rStart);
    applySmoothOrientation(runwayDir, 0, 0, 1, true);
    setGearRetract(0);
    orbitAngle = startOrbitAngle;
    smoothCamPos.copy(rStart).add(new THREE.Vector3(0, 0.65, 0));
    smoothCamLook.copy(rEnd);
  }

  function setVisible(v) {
    root.visible = Boolean(v);
  }

  function updateStrobes(dt) {
    strobeTimer += dt;
    const flash = Math.sin(strobeTimer * 6.5) > 0.85;
    strobeRed.visible = flash;
    strobeWhite.visible = !flash && Math.sin(strobeTimer * 6.5 + 1.2) > 0.88;
  }

  function spinProps(dt, speed = 13.5) {
    propSpin += dt * speed;
    for (let i = 0; i < ctrls.props.length; i++) {
      ctrls.props[i].rotation.z = propSpin * (i % 2 === 0 ? 1 : -1);
    }
    const vis = Math.min(0.88, Math.max(0.2, (speed - 6.0) / 8.0));
    propBlurMat.opacity = vis;
  }

  // Called with TRUE 60 FPS continuous progress (0..1) — DEAD-STRAIGHT runway roll, zero tarmac dip!
  function updateTakeoffAndTransit(progress, dt) {
    root.visible = true;
    updateStrobes(dt);
    spinProps(dt, 9.5 + progress * 4.5);

    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const ROLL_END = 0.16;
    let climbPitch = 0;
    let bank = 0;

    if (p <= ROLL_END) {
      // Stage 1: 100% RAZOR-STRAIGHT flat runway roll strictly along centerline (zero drift, zero roll!)
      const u = p / ROLL_END;
      const accel = u * u; // realistic accelerating takeoff roll!
      targetPos.copy(rStart).lerp(liftoffPoint, accel);
      targetPos.y = rStart.y;
      targetTan.copy(runwayDir);
      // Smooth nose rotation right at liftoff
      climbPitch = THREE.MathUtils.smoothstep(u, 0.72, 1.0) * 0.085;
      bank = 0;
      setGearRetract(0);
    } else {
      // Stage 2 & 3: Smooth airborne climb straight out over the Black Sea onto the orbit tangent!
      const ap = (p - ROLL_END) / (1 - ROLL_END);
      const u = THREE.MathUtils.lerp(ap * ap * (3 - 2 * ap), ap, 0.65);
      airCurve.getPointAt(u, targetPos);
      airCurve.getTangentAt(u, targetTan).normalize();
      targetPos.y = Math.max(rStart.y, targetPos.y);
      climbPitch = THREE.MathUtils.clamp(targetTan.y * 1.45, -0.02, 0.13);
      bank = ap < 0.14 ? 0 : THREE.MathUtils.smoothstep(ap, 0.14, 0.94) * AC130.bankAngle;
      setGearRetract(THREE.MathUtils.clamp((ap - 0.02) / 0.18, 0, 1));
    }

    root.position.copy(targetPos);
    applySmoothOrientation(targetTan, bank, climbPitch, dt, p <= ROLL_END);
    orbitAngle = startOrbitAngle;

    // Steady world-space EO/IR camera smoothly aligned straight toward downtown (no wild whip-turns!)
    _sideOffset.set(targetTan.z, 0, -targetTan.x).normalize(); // points inward toward orbitCenter
    const inwardDist = THREE.MathUtils.lerp(0.5, AC130.orbitRadius * 0.14, p);
    _yOffVec.set(0, THREE.MathUtils.lerp(0.65, -0.65, p), 0);
    _desiredCam.copy(targetPos).addScaledVector(_sideOffset, inwardDist).add(_yOffVec);
    smoothCamPos.lerp(_desiredCam, Math.min(1, dt * 8.0));

    _lookAhead.copy(targetPos).addScaledVector(targetTan, 24).add(_lookDownOff);
    const lockFactor = THREE.MathUtils.smoothstep(p, 0.15, 0.85);
    _desiredLook.copy(_lookAhead).lerp(orbitCenter, lockFactor);
    smoothCamLook.lerp(_desiredLook, Math.min(1, dt * 5.0));
  }

  function updateOrbit(dt, externalAngle = null) {
    root.visible = true;
    updateStrobes(dt);
    spinProps(dt, 14.5);
    setGearRetract(1);

    if (externalAngle !== null) orbitAngle = externalAngle;
    else orbitAngle -= AC130.orbitAngularSpeed * dt;

    const x = orbitCenter.x + Math.cos(orbitAngle) * AC130.orbitRadius;
    const z = orbitCenter.z + Math.sin(orbitAngle) * AC130.orbitRadius;
    const y = AC130.orbitAltitude + Math.sin(orbitAngle * 2.0) * 0.08;
    root.position.set(x, y, z);

    _orbitDir.set(Math.sin(orbitAngle), 0, -Math.cos(orbitAngle)).normalize();
    applySmoothOrientation(_orbitDir, AC130.bankAngle, -0.015, dt, false);
  }

  function aimAt(targetWorld) {
    if (!targetWorld) return;
    _lt.copy(targetWorld);
    root.worldToLocal(_lt);
    const az = THREE.MathUtils.clamp(Math.atan2(_lt.z, -_lt.x) * 0.4, -0.30, 0.30);
    const el = THREE.MathUtils.clamp(Math.atan2(-_lt.y, Math.hypot(_lt.x, _lt.z)) * 0.3, -0.38, 0.0);
    if (ctrls.cannon30Az) ctrls.cannon30Az.rotation.y = az;
    if (ctrls.cannon30El) ctrls.cannon30El.rotation.z = -el;
    if (ctrls.cannon105Az) ctrls.cannon105Az.rotation.y = az;
    if (ctrls.cannon105El) ctrls.cannon105El.rotation.z = -el;
  }

  function getMuzzlePosition(weapon = '30mm') {
    const offset = weapon === '105mm'
      ? new THREE.Vector3(-4.2, -0.5, 4.5)
      : new THREE.Vector3(-4.2, -0.6, -1.8);
    muzzleWorld.copy(offset);
    return root.localToWorld(muzzleWorld);
  }

  function getGunnerCameraPos() {
    const innerR = AC130.orbitRadius * 0.86;
    return new THREE.Vector3(
      orbitCenter.x + Math.cos(orbitAngle) * innerR,
      AC130.orbitAltitude - 0.65,
      orbitCenter.z + Math.sin(orbitAngle) * innerR
    );
  }

  return {
    root,
    load,
    isLoaded: () => loaded,
    setVisible,
    resetOnRunway,
    updateTakeoffAndTransit,
    updateOrbit,
    aimAt,
    getMuzzlePosition,
    getTransitCamState: () => ({ pos: smoothCamPos, look: smoothCamLook }),
    getGunnerCameraPos,
    getOrbitAngle: () => orbitAngle,
    orbitCenter,
  };
}
