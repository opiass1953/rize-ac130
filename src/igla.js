import * as THREE from 'three';

/**
 * 9K38 Igla (SA-18 Grouse) 3D procedural launcher model (matches reference photo):
 * - Olive-drab launch tube with rib rings
 * - Flared front muzzle shroud with recessed bore & copper-red seeker nose spike
 * - Under-barrel black rubber + olive gas/battery bottle
 * - Pistol grip housing + side mechanical iron sight ring
 */
export function buildIglaMesh(scale = 1.0) {
  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const oliveMat = new THREE.MeshStandardMaterial({ color: '#586436', roughness: 0.68, metalness: 0.22 });
  const darkOliveMat = new THREE.MeshStandardMaterial({ color: '#3f4926', roughness: 0.72, metalness: 0.28 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: '#1b1d1f', roughness: 0.88, metalness: 0.08 });
  const boreMat = new THREE.MeshBasicMaterial({ color: '#0d0f0d' });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#8f989e', roughness: 0.35, metalness: 0.75 });
  const seekerTipMat = new THREE.MeshStandardMaterial({ color: '#c2512b', roughness: 0.30, metalness: 0.55, emissive: '#5a1e0c', emissiveIntensity: 0.35 });

  // Main long tube along -Z (front = -Z, rear = +Z)
  const tubeGeo = new THREE.CylinderGeometry(0.038, 0.038, 1.38, 14);
  tubeGeo.rotateX(Math.PI / 2);
  const tube = new THREE.Mesh(tubeGeo, oliveMat);
  root.add(tube);

  // Reinforcement rib rings along tube
  for (const zOff of [-0.50, -0.18, 0.16, 0.48, 0.66]) {
    const rGeo = new THREE.CylinderGeometry(0.044, 0.044, zOff === 0.66 ? 0.055 : 0.028, 14);
    rGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(rGeo, darkOliveMat);
    ring.position.z = zOff;
    root.add(ring);
  }

  // Flared front muzzle shroud
  const muzzleGeo = new THREE.CylinderGeometry(0.068, 0.042, 0.17, 16, 1, false);
  muzzleGeo.rotateX(Math.PI / 2);
  const muzzle = new THREE.Mesh(muzzleGeo, oliveMat);
  muzzle.position.z = -0.72;
  root.add(muzzle);

  // Dark inner bore
  const boreGeo = new THREE.CircleGeometry(0.056, 16);
  const bore = new THREE.Mesh(boreGeo, boreMat);
  bore.position.z = -0.806;
  bore.rotation.y = Math.PI;
  root.add(bore);

  // Exposed copper-red missile seeker nose spike inside muzzle
  const spikeGeo = new THREE.CylinderGeometry(0.008, 0.011, 0.13, 10);
  spikeGeo.rotateX(Math.PI / 2);
  const spike = new THREE.Mesh(spikeGeo, steelMat);
  spike.position.z = -0.77;
  root.add(spike);

  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), seekerTipMat);
  tip.position.z = -0.835;
  root.add(tip);

  // Spherical under-barrel gas/coolant bottle (9B238)
  const neck = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), rubberMat);
  neck.position.set(0, -0.072, -0.58);
  root.add(neck);

  const bottleGeo = new THREE.CylinderGeometry(0.040, 0.038, 0.19, 12);
  bottleGeo.rotateX(Math.PI / 2);
  const bottle = new THREE.Mesh(bottleGeo, oliveMat);
  bottle.position.set(0, -0.098, -0.68);
  root.add(bottle);

  // Launch grip housing box + pistol grip
  const gripBox = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.145, 0.30), darkOliveMat);
  gripBox.position.set(0, -0.095, -0.34);
  root.add(gripBox);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.125, 0.055), oliveMat);
  handle.position.set(0, -0.19, -0.44);
  handle.rotation.x = 0.18;
  root.add(handle);

  // Side mechanical ring iron sight
  const sightStem = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.018, 0.02), rubberMat);
  sightStem.position.set(0.055, 0.02, -0.46);
  root.add(sightStem);

  const sightRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 8, 16), rubberMat);
  sightRing.position.set(0.082, 0.025, -0.46);
  root.add(sightRing);

  return root;
}

function makeSoftGlowTex(inner = 'rgba(255,255,245,1)', mid = 'rgba(255,215,145,0.65)', outer = 'rgba(255,140,40,0)') {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, inner);
  g.addColorStop(0.38, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Iconic AC-130J "Angel of Death" Countermeasure Flare Salvo (matches reference photo!):
 * - Sweeping LEFT & RIGHT wing flare arcs curving gracefully outward and downward
 * - Dense central tail flare curtain streaming steeply straight below the fuselage
 * - Bright white-gold magnesium spark heads + billowing white smoke trail points
 */
export function createFlareSalvoFX(scene) {
  const sparkTex = makeSoftGlowTex('rgba(255,255,250,1)', 'rgba(255,215,130,0.85)', 'rgba(255,110,20,0)');
  const smokeTex = makeSoftGlowTex('rgba(245,244,240,0.72)', 'rgba(220,224,230,0.40)', 'rgba(200,205,215,0)');

  const MAX_SPARKS = 68;
  const MAX_SMOKE = 520;

  const sparkPos = new Float32Array(MAX_SPARKS * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({
    map: sparkTex, size: 0.28, transparent: true, opacity: 1.0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false,
    color: new THREE.Color(3.2, 2.5, 1.8),
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  sparkPoints.visible = false;
  sparkPoints.userData._thermalKeep = true;
  scene.add(sparkPoints);

  const smokePos = new Float32Array(MAX_SMOKE * 3);
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeMat = new THREE.PointsMaterial({
    map: smokeTex, size: 0.34, transparent: true, opacity: 0.62,
    depthWrite: false, fog: true, color: '#f2f0ec',
  });
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  smokePoints.frustumCulled = false;
  smokePoints.visible = false;
  smokePoints.userData._thermalKeep = true;
  scene.add(smokePoints);

  const flares = [];
  const smokeBuf = [];
  let activeTime = 0;
  let smokeCursor = 0;
  let decoyCenter = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _fwd = new THREE.Vector3();
  const _origin = new THREE.Vector3();

  for (let i = 0; i < MAX_SMOKE; i++) {
    smokeBuf.push({ x: 0, y: -999, z: 0, life: 0 });
    smokePos[i * 3 + 1] = -999;
  }

  function spawnSmoke(x, y, z) {
    const idx = smokeCursor++ % MAX_SMOKE;
    smokeBuf[idx].x = x;
    smokeBuf[idx].y = y;
    smokeBuf[idx].z = z;
    smokeBuf[idx].life = 1.0;
    smokePos[idx * 3] = x;
    smokePos[idx * 3 + 1] = y;
    smokePos[idx * 3 + 2] = z;
  }

  function trigger(ac130Root) {
    flares.length = 0;
    activeTime = 4.6;
    decoyCenter.copy(ac130Root.position);
    ac130Root.updateWorldMatrix(true, false);

    // AC-130 local axes: -Z forward, +X right, +Y up
    _right.set(1, 0, 0).applyQuaternion(ac130Root.quaternion).normalize();
    _fwd.set(0, 0, -1).applyQuaternion(ac130Root.quaternion).normalize();
    _origin.copy(ac130Root.position);

    // Left & Right sweeping angel wings (22 each)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 22; i++) {
        const u = i / 21; // 0 = inner wing root, 1 = sweeping wingtip
        const delay = u * 0.28;
        const speedOut = 0.65 + u * 2.15 + Math.random() * 0.28;
        const speedUp = (0.35 + u * 0.72) * (1 - u * 0.35);
        const speedBack = -0.55 - Math.random() * 0.45;
        flares.push({
          x: _origin.x + _right.x * side * (0.28 + u * 0.55),
          y: _origin.y - 0.04,
          z: _origin.z + _right.z * side * (0.28 + u * 0.55),
          vx: _right.x * side * speedOut + _fwd.x * speedBack + (Math.random() - 0.5) * 0.16,
          vy: speedUp + (Math.random() - 0.5) * 0.14,
          vz: _right.z * side * speedOut + _fwd.z * speedBack + (Math.random() - 0.5) * 0.16,
          drag: 1.45 + (1 - u) * 0.35,
          grav: 1.05 + u * 0.45,
          delay,
          age: 0,
          life: 2.8 + Math.random() * 1.1,
          smokeTimer: 0,
        });
      }
    }

    // Center tail curtain fanning straight downward (24 flares)
    for (let i = 0; i < 24; i++) {
      const fan = (Math.random() - 0.5) * 0.85;
      flares.push({
        x: _origin.x - _fwd.x * 0.22 + (Math.random() - 0.5) * 0.12,
        y: _origin.y - 0.08,
        z: _origin.z - _fwd.z * 0.22 + (Math.random() - 0.5) * 0.12,
        vx: _right.x * fan - _fwd.x * (0.35 + Math.random() * 0.35),
        vy: -0.55 - Math.random() * 0.85,
        vz: _right.z * fan - _fwd.z * (0.35 + Math.random() * 0.35),
        drag: 0.72,
        grav: 1.35 + Math.random() * 0.4,
        delay: (i / 24) * 0.42,
        age: 0,
        life: 3.1 + Math.random() * 0.9,
        smokeTimer: 0,
      });
    }

    sparkPoints.visible = true;
    smokePoints.visible = true;
  }

  function update(dt) {
    if (activeTime <= 0) {
      sparkPoints.visible = false;
      smokePoints.visible = false;
      return;
    }
    activeTime -= dt;

    let sumX = 0, sumY = 0, sumZ = 0, cnt = 0;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const f = flares[i];
      if (!f) { sparkPos[i * 3 + 1] = -999; continue; }
      f.age += dt;
      if (f.age < f.delay) {
        sparkPos[i * 3 + 1] = -999;
        continue;
      }
      const tAlive = f.age - f.delay;
      if (tAlive > f.life) {
        sparkPos[i * 3 + 1] = -999;
        continue;
      }
      const damp = Math.exp(-f.drag * dt);
      f.vx *= damp;
      f.vz *= damp;
      f.vy = f.vy * damp - f.grav * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      sparkPos[i * 3] = f.x;
      sparkPos[i * 3 + 1] = f.y;
      sparkPos[i * 3 + 2] = f.z;
      sumX += f.x; sumY += f.y; sumZ += f.z; cnt++;

      f.smokeTimer += dt;
      if (f.smokeTimer >= 0.045) {
        f.smokeTimer = 0;
        spawnSmoke(f.x, f.y, f.z);
      }
    }
    if (cnt > 0) decoyCenter.set(sumX / cnt, sumY / cnt, sumZ / cnt);

    for (let i = 0; i < MAX_SMOKE; i++) {
      const sm = smokeBuf[i];
      if (sm.life > 0) {
        sm.life -= dt * 0.30;
        sm.y += dt * 0.08;
        smokePos[i * 3 + 1] = sm.y;
        if (sm.life <= 0) smokePos[i * 3 + 1] = -999;
      }
    }

    sparkMat.opacity = Math.min(1, activeTime / 1.1);
    smokeMat.opacity = Math.min(0.62, (activeTime / 1.8) * 0.62);
    sparkGeo.attributes.position.needsUpdate = true;
    smokeGeo.attributes.position.needsUpdate = true;
  }

  return {
    trigger,
    update,
    isDecoyActive: () => activeTime > 1.8,
    getDecoyWorldPos: (out) => out.copy(decoyCenter),
  };
}

/**
 * Visible homing 9K38 Igla missile with blazing rocket plume & curling smoke trail.
 */
export function createIglaMissileFX(scene, physics) {
  const active = [];
  const bodyGeo = new THREE.ConeGeometry(0.022, 0.22, 8);
  bodyGeo.rotateX(Math.PI / 2);
  const bodyMat = new THREE.MeshBasicMaterial({ color: '#ffedd5', toneMapped: false });
  const glowTex = makeSoftGlowTex('rgba(255,245,210,1)', 'rgba(255,140,40,0.85)', 'rgba(255,60,0,0)');
  const smokeTex = makeSoftGlowTex('rgba(235,235,230,0.68)', 'rgba(180,185,190,0.34)', 'rgba(150,155,165,0)');

  const _dir = new THREE.Vector3();
  const _tgt = new THREE.Vector3();
  const _prev = new THREE.Vector3();
  const _next = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0);

  function launch(originObj, targetRef, decoyed, onResolve) {
    const mesh = new THREE.Mesh(bodyGeo, bodyMat);
    mesh.position.set(originObj.x, originObj.y, originObj.z);
    mesh.userData._thermalKeep = true;
    scene.add(mesh);

    const flameMat = new THREE.SpriteMaterial({
      map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      color: new THREE.Color(2.8, 1.5, 0.6),
    });
    const flame = new THREE.Sprite(flameMat);
    flame.scale.set(0.32, 0.32, 1);
    mesh.add(flame);

    const MAX_T = 90;
    const tPos = new Float32Array(MAX_T * 3);
    for (let i = 0; i < MAX_T; i++) tPos[i * 3 + 1] = -999;
    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
    const tMat = new THREE.PointsMaterial({ map: smokeTex, size: 0.28, transparent: true, opacity: 0.72, depthWrite: false, color: '#e5e7eb' });
    const trail = new THREE.Points(tGeo, tMat);
    trail.frustumCulled = false;
    scene.add(trail);

    active.push({
      mesh, flameMat, trail, tGeo, tPos, tMat, tIdx: 0, tTimer: 0,
      targetRef, decoyed, onResolve,
      age: 0, speed: 5.4, resolved: false,
      veerOffset: new THREE.Vector3((Math.random() - 0.5) * 1.4, -0.9 - Math.random() * 0.6, (Math.random() - 0.5) * 1.4),
    });
  }

  function update(dt, ac130Root, flareFX, obstacleCheck = null) {
    for (let i = active.length - 1; i >= 0; i--) {
      const m = active[i];
      m.age += dt;
      if (!m.resolved) {
        if (flareFX.isDecoyActive()) m.decoyed = true;
        if (m.decoyed) {
          flareFX.getDecoyWorldPos(_tgt).addScaledVector(m.veerOffset, Math.min(1, m.age * 0.7));
        } else {
          _tgt.copy(ac130Root.position);
        }
        _prev.copy(m.mesh.position);
        _dir.subVectors(_tgt, _prev);
        const d = _dir.length();
        const step = m.speed * dt;
        if (d <= Math.max(0.45, step) || m.age > 3.6) {
          m.resolved = true;
          physics.spawnExplosion(_tgt.clone(), 0.55, true);
          m.mesh.visible = false;
          if (m.onResolve) m.onResolve({ hit: !m.decoyed, decoyed: m.decoyed, blocked: false, pos: _tgt.clone() });
        } else {
          _dir.divideScalar(d);
          _next.copy(_prev).addScaledVector(_dir, step);
          // True 3D building collision: Igla missiles CANNOT pass through roofs or walls!
          const hitWall = (obstacleCheck && m.age > 0.04) ? obstacleCheck(_prev, _next) : null;
          if (hitWall) {
            m.resolved = true;
            m.mesh.position.copy(hitWall);
            physics.spawnExplosion(hitWall.clone(), 0.45, true);
            m.mesh.visible = false;
            if (m.onResolve) m.onResolve({ hit: false, decoyed: false, blocked: true, pos: hitWall.clone() });
          } else {
            m.mesh.position.copy(_next);
            m.mesh.lookAt(_tgt);
            // Subtle corkscrew fiery exhaust flicker
            const fPulse = 0.34 + Math.sin(m.age * 46.0) * 0.08;
            if (m.mesh.children[0]) m.mesh.children[0].scale.set(fPulse, fPulse, 1);
            m.tTimer += dt;
            if (m.tTimer >= 0.022) {
              m.tTimer = 0;
              const k = (m.tIdx++ % 90) * 3;
              const spiral = m.age * 16.0;
              m.tPos[k] = m.mesh.position.x + Math.cos(spiral) * 0.032;
              m.tPos[k + 1] = m.mesh.position.y + Math.sin(spiral) * 0.032;
              m.tPos[k + 2] = m.mesh.position.z;
              m.tGeo.attributes.position.needsUpdate = true;
            }
          }
        }
      } else {
        m.tMat.opacity = Math.max(0, m.tMat.opacity - dt * 0.35);
        if (m.tMat.opacity <= 0.01) {
          scene.remove(m.mesh);
          scene.remove(m.trail);
          m.flameMat.dispose();
          m.tGeo.dispose();
          m.tMat.dispose();
          active.splice(i, 1);
        }
      }
    }
  }

  return {
    launch,
    update,
    hasIncoming: () => active.some((m) => !m.resolved),
    clearAll: () => {
      for (const m of active) {
        scene.remove(m.mesh);
        scene.remove(m.trail);
        m.flameMat.dispose();
        m.tGeo.dispose();
        m.tMat.dispose();
      }
      active.length = 0;
    },
  };
}
