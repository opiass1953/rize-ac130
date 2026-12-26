import * as THREE from 'three';

function makeTex(size, drawFn, repeatX = 1, repeatY = 1, isSRGB = true, maxAniso = 8) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

// High-Resolution Procedural PBR Ground Texture + Bump Pair (eliminates flat "slop" look!)
export function createGroundPBRMaps(maxAniso = 8) {
  // 1. Crisp Weathered Granite Plaza Pavers (diffuse + bump)
  const drawPlaza = (ctx, s, bump) => {
    ctx.fillStyle = bump ? '#282828' : '#57544d';
    ctx.fillRect(0, 0, s, s);
    const cols = 10, rows = 10, cw = s / cols, rh = s / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const px = c * cw + off, py = r * rh;
        const hash = Math.abs(Math.sin(r * 127.1 + c * 311.7) * 43758.5) % 1;
        if (bump) {
          const bv = Math.floor(175 + hash * 45);
          ctx.fillStyle = `rgb(${bv},${bv},${bv})`;
          ctx.fillRect(px + 2, py + 2, cw - 4, rh - 4);
        } else {
          const base = 128 + Math.floor((hash - 0.5) * 34);
          const warm = Math.floor((Math.sin(r * 4.1 + c * 9.3) * 0.5 + 0.5) * 10);
          ctx.fillStyle = `rgb(${base + warm},${base + warm - 3},${base - 7})`;
          ctx.fillRect(px + 2, py + 2, cw - 4, rh - 4);
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(px + 2, py + 2, cw - 4, 2);
          ctx.fillStyle = 'rgba(0,0,0,0.12)';
          ctx.fillRect(px + 2, py + rh - 4, cw - 4, 2);
        }
      }
    }
    // Fine grit & weathering speckles + subtle moss in joints
    for (let i = 0; i < 4800; i++) {
      const gx = (i * 193) % s, gy = (i * 97 + Math.floor(i / 8) * 13) % s;
      if (bump) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)';
      } else {
        ctx.fillStyle = i % 11 === 0 ? 'rgba(65,85,50,0.12)' : (i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)');
      }
      ctx.fillRect(gx, gy, 2, 2);
    }
  };
  const plazaMap = makeTex(512, (ctx, s) => drawPlaza(ctx, s, false), 14, 14, true, maxAniso);
  const plazaBump = makeTex(512, (ctx, s) => drawPlaza(ctx, s, true), 14, 14, false, maxAniso);

  // 2. Realistic Weathered Asphalt (aggregate speckles + cracks + subtle wear)
  const drawAsphalt = (ctx, s, bump) => {
    ctx.fillStyle = bump ? '#808080' : '#31343a';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 9000; i++) {
      const x = (i * 173 + (i % 7) * 31) % s;
      const y = (i * 89 + Math.floor(i / 17) * 23) % s;
      if (bump) {
        const v = i % 3 === 0 ? 185 : (i % 2 === 0 ? 110 : 75);
        ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
      } else {
        const v = i % 5 === 0 ? 95 : (i % 2 === 0 ? 64 : 34);
        ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},0.35)`;
      }
      ctx.fillRect(x, y, 2, 2);
    }
    // Subtle organic tar crack lines
    ctx.strokeStyle = bump ? '#202020' : 'rgba(18, 20, 22, 0.55)';
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 5; k++) {
      let cx = (k * 107) % s, cy = (k * 61) % s;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      for (let st = 0; st < 12; st++) {
        cx += (Math.sin(k * 7 + st * 2.1) * 18);
        cy += 16 + Math.cos(st * 1.7 + k) * 10;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  };
  const asphaltMap = makeTex(512, (ctx, s) => drawAsphalt(ctx, s, false), 18, 18, true, maxAniso);
  const asphaltBump = makeTex(512, (ctx, s) => drawAsphalt(ctx, s, true), 18, 18, false, maxAniso);

  // 3. Rich Mossy Karadeniz Park Grass (layered blades + soil depth!)
  const drawGrass = (ctx, s, bump) => {
    ctx.fillStyle = bump ? '#606060' : '#2e5225';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 6500; i++) {
      const x = (i * 157 + (i % 13) * 19) % s;
      const y = (i * 103 + Math.floor(i / 11) * 29) % s;
      if (bump) {
        const v = i % 2 === 0 ? 190 : 70;
        ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
        ctx.fillRect(x, y, 2, 4);
      } else {
        ctx.fillStyle = i % 4 === 0 ? 'rgba(92,135,54,0.34)' : (i % 3 === 0 ? 'rgba(26,48,20,0.38)' : 'rgba(62,92,40,0.30)');
        ctx.fillRect(x, y, 2 + (i % 2), 4 + (i % 3));
      }
    }
    // Soft soil patches
    for (let p = 0; p < 18; p++) {
      const px = (p * 97) % s, py = (p * 149) % s;
      const r = 14 + (p % 5) * 7;
      const g = ctx.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(0, bump ? 'rgba(30,30,30,0.3)' : 'rgba(72,62,40,0.22)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    }
  };
  const grassMap = makeTex(512, (ctx, s) => drawGrass(ctx, s, false), 8, 8, true, maxAniso);
  const grassBump = makeTex(512, (ctx, s) => drawGrass(ctx, s, true), 8, 8, false, maxAniso);

  // 4. Warm Travertine Ashlar Lobby Terrace Stone
  const drawTerrace = (ctx, s, bump) => {
    ctx.fillStyle = bump ? '#2c2c2c' : '#6c665a';
    ctx.fillRect(0, 0, s, s);
    const rows = 6, cols = 6, rh = s / rows, cw = s / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const h = Math.abs(Math.sin(r * 53.1 + c * 91.7) * 999) % 1;
        if (bump) {
          const bv = 175 + Math.floor(h * 45);
          ctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        } else {
          const v = 166 + Math.floor((h - 0.5) * 28);
          ctx.fillStyle = `rgb(${v + 8},${v + 2},${v - 10})`;
        }
        ctx.fillRect(c * cw + off + 3, r * rh + 3, cw - 6, rh - 6);
      }
    }
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect((i * 191) % s, (i * 79) % s, 2, 2);
    }
  };
  const terraceMap = makeTex(512, (ctx, s) => drawTerrace(ctx, s, false), 5, 4, true, maxAniso);
  const terraceBump = makeTex(512, (ctx, s) => drawTerrace(ctx, s, true), 5, 4, false, maxAniso);

  // 5. High-frequency organic micro-detail bump map injected onto Rize_Terrain / Rize_Coastal_Fill so hills look tack-sharp!
  const terrainBump = makeTex(512, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 14000; i++) {
      const x = (i * 197 + (i % 19) * 23) % s;
      const y = (i * 131 + Math.floor(i / 13) * 17) % s;
      const v = i % 3 === 0 ? 210 : (i % 2 === 0 ? 120 : 55);
      ctx.fillStyle = `rgba(${v},${v},${v},0.38)`;
      ctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 2));
    }
    for (let b = 0; b < 40; b++) {
      const bx = (b * 83) % s, by = (b * 137) % s;
      const r = 12 + (b % 6) * 6;
      const g = ctx.createRadialGradient(bx, by, 1, bx, by, r);
      g.addColorStop(0, b % 2 === 0 ? 'rgba(220,220,220,0.22)' : 'rgba(30,30,30,0.22)');
      g.addColorStop(1, 'rgba(128,128,128,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    }
  }, 42, 42, false, maxAniso);

  return { plazaMap, plazaBump, asphaltMap, asphaltBump, grassMap, grassBump, terraceMap, terraceBump, terrainBump };
}

export function applyEnhancedGroundMaterials(mapRoot, maxAniso = 8) {
  const m = createGroundPBRMaps(maxAniso);
  const matPlaza = new THREE.MeshStandardMaterial({ map: m.plazaMap, bumpMap: m.plazaBump, bumpScale: 0.009, roughness: 0.88, metalness: 0.04 });
  const matAsphalt = new THREE.MeshStandardMaterial({ map: m.asphaltMap, bumpMap: m.asphaltBump, bumpScale: 0.007, roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide });
  const matGrass = new THREE.MeshStandardMaterial({ map: m.grassMap, bumpMap: m.grassBump, bumpScale: 0.011, roughness: 0.95, metalness: 0.0 });
  const matTerrace = new THREE.MeshStandardMaterial({ map: m.terraceMap, bumpMap: m.terraceBump, bumpScale: 0.009, roughness: 0.84, metalness: 0.04 });

  mapRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    const n = obj.name || '';
    if (n.includes('DTD_Prop_PlazaSlab') || n.includes('V3_Park_Plaza') || n.includes('V3_Park_Brk')) {
      obj.material = matPlaza;
    } else if (n === 'Rize_Roads' || n.startsWith('Rize_Roads') || n.startsWith('Rize_East_OSM_Roads')) {
      obj.material = matAsphalt;
    } else if (n.includes('V3_Park_Bed') || n.includes('V3_Park_Hedge')) {
      obj.material = matGrass;
    } else if (n.includes('LOB_Terrace_Slab')) {
      obj.material = matTerrace;
    } else if (n.includes('Rize_Terrain') || n.includes('Rize_Coastal_Fill')) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mt of mats) {
        if (!mt) continue;
        if (mt.map) mt.map.anisotropy = maxAniso;
        mt.bumpMap = m.terrainBump;
        mt.bumpScale = 0.022;
        mt.roughness = 0.90;
        mt.needsUpdate = true;
      }
    }
  });
}

// Keep legacy helper export intact
export function createGameTextures() {
  return createGroundPBRMaps(8);
}
