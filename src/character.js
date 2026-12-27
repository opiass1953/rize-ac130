import * as THREE from 'three';
import { PLAYER } from './config.js?v=2';

function createNameSprite(nick, color = '#ffffff') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.font = '600 28px "Segoe UI", system-ui, sans-serif';
  const metrics = ctx.measureText(nick);
  const w = Math.min(244, Math.max(76, metrics.width + 28));
  const x = (256 - w) / 2;

  ctx.fillStyle = 'rgba(10, 18, 28, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x, 12, w, 40, 12);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nick.slice(0, 16), 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.084, 0.021, 1);
  sprite.renderOrder = 10;
  return { sprite, canvas, ctx, tex };
}

function disposeObject3D(obj) {
  obj.traverse((c) => {
    if (c.isMesh) {
      if (c.geometry) c.geometry.dispose();
      if (Array.isArray(c.material)) c.material.forEach((m) => m?.dispose());
      else if (c.material) c.material.dispose();
    }
  });
}

export function createCharacterMesh(nick, appearance = {}) {
  const skinCol = appearance.skin || '#e0b088';
  const jacketCol = appearance.jacket || '#2563eb';
  const pantsCol = appearance.pants || '#1e293b';
  const shoeCol = appearance.shoes || '#14171c';
  const hairCol = appearance.hairColor || '#1e1610';
  const hairStyle = appearance.hairStyle || 'short';
  const beard = appearance.beard || 'none';
  const hat = appearance.hat || 'bere';
  const backpack = appearance.backpack || 'none';

  const group = new THREE.Group();
  const bodyRoot = new THREE.Group();
  group.add(bodyRoot);

  const s = PLAYER.height / 1.72; // normalize to 1.72m articulated human scaled cleanly to arena
  bodyRoot.scale.setScalar(s);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.58, metalness: 0.02 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketCol, roughness: 0.74, metalness: 0.04 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsCol, roughness: 0.84, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoeCol, roughness: 0.52, metalness: 0.08 });
  const soleMat = new THREE.MeshStandardMaterial({ color: '#d8dee4', roughness: 0.88 });
  const beltMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.55, metalness: 0.25 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: '#b8bec6', roughness: 0.32, metalness: 0.78 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairCol, roughness: 0.86, metalness: 0.02 });
  const lipMat = new THREE.MeshStandardMaterial({ color: '#9c5a52', roughness: 0.65 });
  const scleraMat = new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.25 });
  const irisMat = new THREE.MeshBasicMaterial({ color: '#17202b' });

  // ===== REALISTIC ARTICULATED TORSO (Sculpted chest, jacket collar, zipper & belt) =====
  const torsoGroup = new THREE.Group();
  bodyRoot.add(torsoGroup);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.19, 0.44, 14), jacketMat);
  chest.scale.set(1.06, 1.0, 0.66);
  chest.position.y = 1.15;
  chest.castShadow = true;
  chest.receiveShadow = true;
  torsoGroup.add(chest);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.175, 0.18, 12), pantsMat);
  pelvis.scale.set(1.04, 1.0, 0.64);
  pelvis.position.y = 0.84;
  pelvis.castShadow = true;
  torsoGroup.add(pelvis);

  // Jacket collar & zipper seam
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.028, 8, 16), jacketMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.375;
  torsoGroup.add(collar);

  const zipper = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.42, 0.016), buckleMat);
  zipper.position.set(0, 1.15, -0.145);
  torsoGroup.add(zipper);

  // Belt & metal buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.192, 0.05, 14), beltMat);
  belt.scale.set(1.05, 1.0, 0.66);
  belt.position.y = 0.92;
  torsoGroup.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.046, 0.02), buckleMat);
  buckle.position.set(0, 0.92, -0.13);
  torsoGroup.add(buckle);

  // Smooth rounded shoulder caps so arms flow naturally out of torso
  const shCapGeo = new THREE.SphereGeometry(0.095, 10, 8);
  const shL = new THREE.Mesh(shCapGeo, jacketMat);
  shL.position.set(-0.23, 1.30, 0);
  const shR = shL.clone();
  shR.position.x = 0.23;
  torsoGroup.add(shL, shR);

  // ===== REALISTIC NECK & SCULPTED HEAD (Rounded skull, jaw, ears, nose, brows, eyes & mouth) =====
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.12, 12), skinMat);
  neck.position.y = 1.40;
  bodyRoot.add(neck);

  const headPivot = new THREE.Group();
  headPivot.position.y = 1.44;
  bodyRoot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 16, 14), skinMat);
  head.scale.set(0.92, 1.08, 0.98);
  head.position.y = 0.145;
  head.castShadow = true;
  head.receiveShadow = true;
  headPivot.add(head);

  // Ears
  const earGeo = new THREE.SphereGeometry(0.032, 8, 6);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.52, 1.1, 0.85);
  earL.position.set(-0.142, 0.135, 0.0);
  const earR = earL.clone();
  earR.position.x = 0.142;
  headPivot.add(earL, earR);

  // Sculpted nose bridge
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.062, 6), skinMat);
  nose.rotation.x = -Math.PI * 0.42;
  nose.position.set(0, 0.135, -0.152);
  headPivot.add(nose);

  // Realistic eyes (sclera + iris) + subtle eyebrows
  const scleraGeo = new THREE.SphereGeometry(0.021, 8, 6);
  const irisGeo = new THREE.SphereGeometry(0.011, 8, 6);
  const browGeo = new THREE.BoxGeometry(0.052, 0.013, 0.014);
  for (const side of [-1, 1]) {
    const sEye = new THREE.Mesh(scleraGeo, scleraMat);
    sEye.scale.set(1.1, 0.78, 0.65);
    sEye.position.set(side * 0.054, 0.168, -0.132);
    const iris = new THREE.Mesh(irisGeo, irisMat);
    iris.position.set(side * 0.054, 0.168, -0.145);
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(side * 0.054, 0.198, -0.134);
    brow.rotation.z = side * -0.06;
    headPivot.add(sEye, iris, brow);
  }

  // Subtle mouth
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.012, 0.012), lipMat);
  mouth.position.set(0, 0.088, -0.138);
  headPivot.add(mouth);

  // Hair, Beard, Hat & Backpack groups
  const hairGroup = new THREE.Group();
  headPivot.add(hairGroup);
  const beardGroup = new THREE.Group();
  headPivot.add(beardGroup);
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.255, 0);
  headPivot.add(hatGroup);
  const packGroup = new THREE.Group();
  bodyRoot.add(packGroup);

  // ===== ARTICULATED ROUNDED LEGS & SNEAKERS =====
  const legGeo = new THREE.CapsuleGeometry(0.078, 0.50, 6, 10);
  const shoeUpperGeo = new THREE.CapsuleGeometry(0.068, 0.11, 5, 8);
  const shoeSoleGeo = new THREE.BoxGeometry(0.14, 0.036, 0.245);

  function buildLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.105, 0.78, 0);
    const legMesh = new THREE.Mesh(legGeo, pantsMat);
    legMesh.position.y = -0.34;
    legMesh.castShadow = true;
    legMesh.receiveShadow = true;

    const shoe = new THREE.Mesh(shoeUpperGeo, shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.scale.set(1.0, 1.0, 0.72);
    shoe.position.set(0, -0.70, -0.045);

    const sole = new THREE.Mesh(shoeSoleGeo, soleMat);
    sole.position.set(0, -0.742, -0.042);
    leg.add(legMesh, shoe, sole);
    return leg;
  }
  const legL = buildLeg(-1);
  const legR = buildLeg(1);
  bodyRoot.add(legL, legR);

  // ===== ARTICULATED ROUNDED ARMS, CUFFS & HANDS =====
  const armGeo = new THREE.CapsuleGeometry(0.060, 0.42, 6, 10);
  const cuffGeo = new THREE.CylinderGeometry(0.056, 0.052, 0.05, 10);
  const handGeo = new THREE.SphereGeometry(0.052, 8, 8);

  function buildArm(side) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.265, 1.30, 0);
    const armMesh = new THREE.Mesh(armGeo, jacketMat);
    armMesh.position.y = -0.25;
    armMesh.castShadow = true;
    armMesh.receiveShadow = true;
    const cuff = new THREE.Mesh(cuffGeo, beltMat);
    cuff.position.y = -0.49;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.scale.set(0.92, 1.15, 0.78);
    hand.position.y = -0.555;
    arm.add(armMesh, cuff, hand);
    return arm;
  }
  const armL = buildArm(-1);
  const armR = buildArm(1);
  bodyRoot.add(armL, armR);

  // Floating nick sprite
  const label = createNameSprite(nick || 'Oyuncu');
  label.sprite.position.set(0, PLAYER.height + 0.026, 0);
  group.add(label.sprite);

  function clearGroup(g) {
    while (g.children.length) {
      const ch = g.children[0];
      g.remove(ch);
      disposeObject3D(ch);
    }
  }

  function applyHat(type) {
    clearGroup(hatGroup);
    if (type === 'bere') {
      const mat = new THREE.MeshStandardMaterial({ color: '#1b4332', roughness: 0.95 });
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.156, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), mat);
      cap.scale.set(0.98, 1.05, 1.02);
      cap.position.y = -0.04;
      const brim = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.028, 8, 18), new THREE.MeshStandardMaterial({ color: '#0f291e', roughness: 0.96 }));
      brim.rotation.x = Math.PI / 2;
      brim.position.y = -0.03;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), mat);
      pom.position.y = 0.125;
      hatGroup.add(cap, brim, pom);
    } else if (type === 'kasket') {
      const mat = new THREE.MeshStandardMaterial({ color: '#5c4b3c', roughness: 0.88 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), mat);
      dome.scale.set(1.02, 0.62, 1.15);
      dome.position.set(0, -0.02, 0.01);
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.145, 0.022, 12, 1, false, Math.PI * 0.55, Math.PI * 0.9), mat);
      visor.position.set(0, -0.028, -0.10);
      hatGroup.add(dome, visor);
    } else if (type === 'helmet') {
      const mat = new THREE.MeshStandardMaterial({ color: '#3b4536', roughness: 0.5, metalness: 0.25 });
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), mat);
      h.scale.set(1.0, 1.0, 1.06);
      h.position.y = -0.04;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.018, 8, 18), new THREE.MeshStandardMaterial({ color: '#1e241b', roughness: 0.78 }));
      band.rotation.x = Math.PI / 2;
      band.position.y = -0.03;
      hatGroup.add(h, band);
    } else if (type === 'fedora') {
      const mat = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.82 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.26, 0.02, 18), mat);
      brim.position.y = -0.02;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.155, 0.14, 14), mat);
      crown.position.y = 0.055;
      const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.152, 0.156, 0.03, 14), new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.65 }));
      ribbon.position.y = 0.005;
      hatGroup.add(brim, crown, ribbon);
    } else if (type === 'glasses') {
      const mat = new THREE.MeshStandardMaterial({ color: '#0b0f17', roughness: 0.12, metalness: 0.88 });
      const lensGeo = new THREE.CylinderGeometry(0.038, 0.036, 0.014, 10);
      lensGeo.rotateX(Math.PI / 2);
      const lL = new THREE.Mesh(lensGeo, mat); lL.position.set(-0.054, -0.088, -0.145);
      const lR = new THREE.Mesh(lensGeo, mat); lR.position.set(0.054, -0.088, -0.145);
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.01, 0.012), buckleMat);
      bridge.position.set(0, -0.085, -0.148);
      hatGroup.add(lL, lR, bridge);
    }
  }

  function applyHair(style) {
    clearGroup(hairGroup);
    if (style === 'bald') return;
    if (style === 'short') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.156, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
      cap.scale.set(0.95, 1.08, 1.02);
      cap.position.set(0, 0.155, 0.008);
      hairGroup.add(cap);
    } else if (style === 'long') {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.158, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
      cap.scale.set(0.97, 1.08, 1.03);
      cap.position.set(0, 0.155, 0.01);
      const drape = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.24, 6, 10), hairMat);
      drape.scale.set(1.12, 1.0, 0.45);
      drape.position.set(0, 0.06, 0.105);
      hairGroup.add(cap, drape);
    } else if (style === 'afro') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), hairMat);
      dome.scale.set(1.04, 0.96, 1.04);
      dome.position.set(0, 0.23, 0.015);
      hairGroup.add(dome);
    }
  }

  function applyBeard(type) {
    clearGroup(beardGroup);
    if (type === 'mustache') {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.095, 4, 8), hairMat);
      m.rotation.z = Math.PI / 2;
      m.position.set(0, 0.105, -0.145);
      beardGroup.add(m);
    } else if (type === 'full') {
      const chin = new THREE.Mesh(new THREE.SphereGeometry(0.132, 12, 8, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48), hairMat);
      chin.scale.set(0.98, 1.12, 0.98);
      chin.position.set(0, 0.12, -0.025);
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.095, 4, 8), hairMat);
      m.rotation.z = Math.PI / 2;
      m.position.set(0, 0.105, -0.145);
      beardGroup.add(chin, m);
    }
  }

  function applyBackpack(type) {
    clearGroup(packGroup);
    if (type === 'bag') {
      const mat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 });
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.22, 6, 10), mat);
      b.scale.set(1.18, 1.0, 0.65);
      b.position.set(0, 1.13, 0.19);
      b.castShadow = true;
      packGroup.add(b);
    } else if (type === 'vest') {
      const mat = new THREE.MeshStandardMaterial({ color: '#2b3328', roughness: 0.78 });
      const v = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.38, 12), mat);
      v.scale.set(1.06, 1.0, 0.68);
      v.position.set(0, 1.16, 0);
      v.castShadow = true;
      packGroup.add(v);
    } else if (type === 'caysepeti') {
      const wicker = new THREE.MeshStandardMaterial({ color: '#b47b38', roughness: 0.92 });
      const tea = new THREE.MeshStandardMaterial({ color: '#1e6b34', roughness: 0.88 });
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.14, 0.44, 12), wicker);
      basket.position.set(0, 1.16, 0.25);
      basket.castShadow = true;
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.185, 10, 8), tea);
      leaves.scale.set(1.0, 0.52, 1.0);
      leaves.position.set(0, 1.38, 0.25);
      packGroup.add(basket, leaves);
    }
  }

  applyHair(hairStyle);
  applyBeard(beard);
  applyHat(hat);
  applyBackpack(backpack);

  let curHairStyle = hairStyle;
  let curBeard = beard;
  let curHat = hat;
  let curBackpack = backpack;
  let lastAppSig = [skinCol, jacketCol, pantsCol, shoeCol, hairCol, hairStyle, beard, hat, backpack].join('|');

  function setAppearance(app) {
    if (!app) return;
    const sig = [app.skin, app.jacket, app.pants, app.shoes, app.hairColor, app.hairStyle, app.beard, app.hat, app.backpack].join('|');
    if (sig === lastAppSig) return; // Zero allocations / zero geometry rebuilds when unchanged!
    lastAppSig = sig;
    if (app.skin) skinMat.color.set(app.skin);
    if (app.jacket) jacketMat.color.set(app.jacket);
    if (app.pants) pantsMat.color.set(app.pants);
    if (app.shoes) shoeMat.color.set(app.shoes);
    if (app.hairColor) hairMat.color.set(app.hairColor);
    if (app.hairStyle !== undefined && app.hairStyle !== curHairStyle) {
      curHairStyle = app.hairStyle;
      applyHair(curHairStyle);
    }
    if (app.beard !== undefined && app.beard !== curBeard) {
      curBeard = app.beard;
      applyBeard(curBeard);
    }
    if (app.hat !== undefined && app.hat !== curHat) {
      curHat = app.hat;
      applyHat(curHat);
    }
    if (app.backpack !== undefined && app.backpack !== curBackpack) {
      curBackpack = app.backpack;
      applyBackpack(curBackpack);
    }
  }

  function setNick(newNick) {
    const old = label.sprite;
    group.remove(old);
    old.material.map.dispose();
    old.material.dispose();
    const fresh = createNameSprite(newNick || 'Oyuncu');
    fresh.sprite.position.set(0, PLAYER.height + 0.026, 0);
    group.add(fresh.sprite);
    label.sprite = fresh.sprite;
    label.canvas = fresh.canvas;
    label.ctx = fresh.ctx;
    label.tex = fresh.tex;
  }

  let animTime = Math.random() * 10;
  function updateAnim(dt, speed, crouch, grounded, lookPitch = 0, prone = false, lean = 0) {
    const moving = speed > 0.02;
    if (moving && grounded) animTime += dt * (4 + speed * 20);
    else animTime += dt * 1.4;

    const swing = moving && grounded ? Math.sin(animTime) * Math.min(0.85, speed * 2.1) : 0;
    const idleBreath = moving ? 0 : Math.sin(animTime * 1.4) * 0.015;
    legL.rotation.x = prone ? swing * 0.25 : swing;
    legR.rotation.x = prone ? -swing * 0.25 : -swing;
    armL.rotation.x = prone ? -1.45 + swing * 0.3 : -swing * 0.85 + idleBreath * 1.8;
    armR.rotation.x = prone ? -1.45 - swing * 0.3 : swing * 0.85 - idleBreath * 1.8;
    torsoGroup.scale.y = 1.0 + idleBreath;

    const targetY = prone ? 0.88 : (crouch ? 0.68 : 1.0);
    bodyRoot.scale.y += (s * targetY - bodyRoot.scale.y) * Math.min(1, dt * 14);
    const targetRx = prone ? Math.PI * 0.46 : 0;
    bodyRoot.rotation.x += (targetRx - bodyRoot.rotation.x) * Math.min(1, dt * 10);
    bodyRoot.position.y += ((prone ? 0.005 : 0) - bodyRoot.position.y) * Math.min(1, dt * 10);
    bodyRoot.rotation.z += (-lean * 0.24 - bodyRoot.rotation.z) * Math.min(1, dt * 12);
    headPivot.rotation.x = THREE.MathUtils.clamp(-lookPitch * 0.85, -0.75, 0.85);
  }

  function setAlive(alive) {
    bodyRoot.visible = alive;
    label.sprite.visible = alive;
  }

  function dispose() {
    disposeObject3D(bodyRoot);
    if (label.sprite?.material) {
      if (label.sprite.material.map) label.sprite.material.map.dispose();
      label.sprite.material.dispose();
    }
  }

  return {
    group,
    bodyRoot,
    getLabelSprite: () => label.sprite,
    setAppearance,
    setNick,
    updateAnim,
    setThermalMode: () => {},
    setAlive,
    dispose,
  };
}
