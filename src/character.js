import * as THREE from 'three';
import { PLAYER } from './config.js';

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

  const s = PLAYER.height / 1.72; // normalize to ~1.72m articulated human scaled cleanly to arena
  bodyRoot.scale.setScalar(s);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.65 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketCol, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsCol, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoeCol, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairCol, roughness: 0.88 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.26), jacketMat);
  torso.position.y = 1.07;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyRoot.add(torso);

  // Head pivot (so survivors physically tilt their head UP to watch the AC-130!)
  const headPivot = new THREE.Group();
  headPivot.position.y = 1.40;
  bodyRoot.add(headPivot);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.30), skinMat);
  head.position.y = 0.16;
  head.castShadow = true;
  headPivot.add(head);

  // Simple crisp eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#111827' });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.02), eyeMat);
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.075, 0.19, -0.155);
  eyeR.position.set(0.075, 0.19, -0.155);
  headPivot.add(eyeL, eyeR);

  // Hair, Beard, Hat & Backpack groups
  const hairGroup = new THREE.Group();
  headPivot.add(hairGroup);
  const beardGroup = new THREE.Group();
  headPivot.add(beardGroup);
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.31, 0);
  headPivot.add(hatGroup);
  const packGroup = new THREE.Group();
  bodyRoot.add(packGroup);

  // Legs (pivoted at hip)
  const legGeo = new THREE.BoxGeometry(0.18, 0.70, 0.20);
  const shoeGeo = new THREE.BoxGeometry(0.19, 0.10, 0.28);
  const legL = new THREE.Group();
  legL.position.set(-0.12, 0.76, 0);
  const legLMesh = new THREE.Mesh(legGeo, pantsMat);
  legLMesh.position.y = -0.35;
  legLMesh.castShadow = true;
  const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
  shoeL.position.set(0, -0.71, -0.04);
  legL.add(legLMesh, shoeL);

  const legR = new THREE.Group();
  legR.position.set(0.12, 0.76, 0);
  const legRMesh = new THREE.Mesh(legGeo, pantsMat);
  legRMesh.position.y = -0.35;
  legRMesh.castShadow = true;
  const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
  shoeR.position.set(0, -0.71, -0.04);
  legR.add(legRMesh, shoeR);
  bodyRoot.add(legL, legR);

  // Arms (pivoted at shoulder)
  const armGeo = new THREE.BoxGeometry(0.15, 0.56, 0.16);
  const armL = new THREE.Group();
  armL.position.set(-0.31, 1.34, 0);
  const armLMesh = new THREE.Mesh(armGeo, jacketMat);
  armLMesh.position.y = -0.26;
  armLMesh.castShadow = true;
  const handL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), skinMat);
  handL.position.y = -0.56;
  armL.add(armLMesh, handL);

  const armR = new THREE.Group();
  armR.position.set(0.31, 1.34, 0);
  const armRMesh = new THREE.Mesh(armGeo, jacketMat);
  armRMesh.position.y = -0.26;
  armRMesh.castShadow = true;
  const handR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), skinMat);
  handR.position.y = -0.56;
  armR.add(armRMesh, handR);
  bodyRoot.add(armL, armR);

  // Thermal signature beacon (only shown when player views through AC-130 FLIR!)
  const thermalMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.92,
    depthTest: true,
  });
  const thermalBox = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.024, 4, 8), thermalMat);
  thermalBox.position.y = PLAYER.height * 0.5;
  thermalBox.visible = false;
  group.add(thermalBox);

  // Floating nick sprite
  const label = createNameSprite(nick || 'Oyuncu');
  label.sprite.position.set(0, PLAYER.height + 0.026, 0);
  group.add(label.sprite);

  function applyHat(type) {
    while (hatGroup.children.length) hatGroup.remove(hatGroup.children[0]);
    if (type === 'bere') {
      const mat = new THREE.MeshStandardMaterial({ color: '#1b4332', roughness: 0.95 });
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.15, 10), mat);
      cap.position.y = 0.06;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.06, 10), new THREE.MeshStandardMaterial({ color: '#0f291e', roughness: 0.95 }));
      brim.position.y = 0.01;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mat);
      pom.position.y = 0.16;
      hatGroup.add(cap, brim, pom);
    } else if (type === 'kasket') {
      const mat = new THREE.MeshStandardMaterial({ color: '#5c4b3c', roughness: 0.9 });
      const dome = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.10, 0.36), mat);
      dome.position.set(0, 0.06, 0.01);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.18), mat);
      visor.position.set(0, 0.02, -0.20);
      hatGroup.add(dome, visor);
    } else if (type === 'helmet') {
      const mat = new THREE.MeshStandardMaterial({ color: '#3b4536', roughness: 0.55, metalness: 0.2 });
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), mat);
      h.position.y = -0.02;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.04, 12), new THREE.MeshStandardMaterial({ color: '#1e241b', roughness: 0.8 }));
      band.position.y = 0.02;
      hatGroup.add(h, band);
    } else if (type === 'fedora') {
      const mat = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.85 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.30, 0.03, 14), mat);
      brim.position.y = 0.0;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.16, 12), mat);
      crown.position.y = 0.09;
      const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.186, 0.19, 0.035, 12), new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.7 }));
      ribbon.position.y = 0.03;
      hatGroup.add(brim, crown, ribbon);
    } else if (type === 'glasses') {
      const mat = new THREE.MeshStandardMaterial({ color: '#0b0f17', roughness: 0.1, metalness: 0.85 });
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.04), mat);
      g.position.set(0, -0.12, -0.16);
      hatGroup.add(g);
    }
  }

  function applyHair(style) {
    while (hairGroup.children.length) hairGroup.remove(hairGroup.children[0]);
    if (style === 'bald') return;
    if (style === 'short') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.10, 0.32), hairMat);
      top.position.set(0, 0.31, 0.01);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.16, 0.08), hairMat);
      back.position.set(0, 0.22, 0.13);
      hairGroup.add(top, back);
    } else if (style === 'long') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.11, 0.34), hairMat);
      top.position.set(0, 0.31, 0.01);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.10), hairMat);
      back.position.set(0, 0.11, 0.14);
      hairGroup.add(top, back);
    } else if (style === 'afro') {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), hairMat);
      dome.position.set(0, 0.28, 0.02);
      hairGroup.add(dome);
    }
  }

  function applyBeard(type) {
    while (beardGroup.children.length) beardGroup.remove(beardGroup.children[0]);
    if (type === 'mustache') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.04), hairMat);
      m.position.set(0, 0.10, -0.155);
      beardGroup.add(m);
    } else if (type === 'full') {
      const chin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.09), hairMat);
      chin.position.set(0, 0.04, -0.13);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), hairMat);
      m.position.set(0, 0.10, -0.155);
      beardGroup.add(chin, m);
    }
  }

  function applyBackpack(type) {
    while (packGroup.children.length) packGroup.remove(packGroup.children[0]);
    if (type === 'bag') {
      const mat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 });
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.18), mat);
      b.position.set(0, 1.09, 0.21);
      b.castShadow = true;
      packGroup.add(b);
    } else if (type === 'vest') {
      const mat = new THREE.MeshStandardMaterial({ color: '#2b3328', roughness: 0.8 });
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.46, 0.31), mat);
      v.position.set(0, 1.12, 0);
      v.castShadow = true;
      packGroup.add(v);
    } else if (type === 'caysepeti') {
      // Iconic Rize woven tea basket!
      const wicker = new THREE.MeshStandardMaterial({ color: '#b47b38', roughness: 0.92 });
      const tea = new THREE.MeshStandardMaterial({ color: '#1e6b34', roughness: 0.9 });
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.15, 0.46, 10), wicker);
      basket.position.set(0, 1.15, 0.27);
      basket.castShadow = true;
      const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 6), tea);
      leaves.scale.set(1, 0.55, 1);
      leaves.position.set(0, 1.38, 0.27);
      packGroup.add(basket, leaves);
    }
  }

  applyHair(hairStyle);
  applyBeard(beard);
  applyHat(hat);
  applyBackpack(backpack);

  function setAppearance(app) {
    if (app.skin) skinMat.color.set(app.skin);
    if (app.jacket) jacketMat.color.set(app.jacket);
    if (app.pants) pantsMat.color.set(app.pants);
    if (app.shoes) shoeMat.color.set(app.shoes);
    if (app.hairColor) hairMat.color.set(app.hairColor);
    if (app.hairStyle !== undefined) applyHair(app.hairStyle);
    if (app.beard !== undefined) applyBeard(app.beard);
    if (app.hat !== undefined) applyHat(app.hat);
    if (app.backpack !== undefined) applyBackpack(app.backpack);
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
    legL.rotation.x = prone ? swing * 0.25 : swing;
    legR.rotation.x = prone ? -swing * 0.25 : -swing;
    armL.rotation.x = prone ? -1.45 + swing * 0.3 : -swing * 0.85;
    armR.rotation.x = prone ? -1.45 - swing * 0.3 : swing * 0.85;

    const targetY = prone ? 0.88 : (crouch ? 0.68 : 1.0);
    bodyRoot.scale.y += (s * targetY - bodyRoot.scale.y) * Math.min(1, dt * 14);
    // Lay flat horizontally when prone!
    const targetRx = prone ? Math.PI * 0.46 : 0;
    bodyRoot.rotation.x += (targetRx - bodyRoot.rotation.x) * Math.min(1, dt * 10);
    bodyRoot.position.y += ((prone ? 0.005 : 0) - bodyRoot.position.y) * Math.min(1, dt * 10);
    // Tactical lean left/right
    bodyRoot.rotation.z += (-lean * 0.24 - bodyRoot.rotation.z) * Math.min(1, dt * 12);
    // Tilt head smoothly up/down so player looks up at the AC-130!
    headPivot.rotation.x = THREE.MathUtils.clamp(-lookPitch * 0.85, -0.75, 0.85);
  }

  function setThermalMode(mode) {
    // mode: 'off' | 'whitehot' | 'blackhot'
    if (mode === 'off') {
      thermalBox.visible = false;
      label.sprite.visible = true;
    } else {
      thermalBox.visible = true;
      thermalMat.color.set(mode === 'whitehot' ? '#fffbe6' : '#05080f');
      label.sprite.visible = false;
    }
  }

  function setAlive(alive) {
    bodyRoot.visible = alive;
    label.sprite.visible = alive;
    if (!alive) thermalBox.visible = false;
  }

  return {
    group,
    bodyRoot,
    setAppearance,
    setNick,
    updateAnim,
    setThermalMode,
    setAlive,
    getLabelSprite: () => label.sprite,
  };
}
