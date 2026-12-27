import * as THREE from 'three';

function makeCanvas(size, drawFn) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);
  return c;
}

function canvasToTex(canvas, repeatX = 1, repeatY = 1, isSRGB = true, maxAniso = 8) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

/**
 * Real wrap-around 3x3 Sobel Tangent-Space Normal Map generator!
 * Converts any procedural heightmap canvas into a seamless RGB normal map.
 */
function heightCanvasToNormalCanvas(heightCanvas, strength = 2.6) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const sctx = heightCanvas.getContext('2d');
  const src = sctx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w; outCanvas.height = h;
  const octx = outCanvas.getContext('2d');
  const out = octx.createImageData(w, h);
  const dst = out.data;

  const sample = (x, y) => {
    const xx = (x + w) % w;
    const yy = (y + h) % h;
    return src[(yy * w + xx) * 4] / 255.0;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t  = sample(x,     y - 1);
      const tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y);
      const r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b  = sample(x,     y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dy = (bl + 2 * b + br) - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen; ny *= invLen; nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx + 0] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      dst[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      dst[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      dst[idx + 3] = 255;
    }
  }
  octx.putImageData(out, 0, 0);
  return outCanvas;
}

// Track enhanced materials so dynamic weather (rain/storm wetness) can update them live!
const wetTracked = [];

export function setGroundWetness(wetness = 0.0) {
  const w = Math.max(0, Math.min(1, wetness));
  for (const entry of wetTracked) {
    const m = entry.mat;
    if (!m) continue;
    const targetRough = entry.baseRough * (1.0 - w * entry.wetRoughDrop);
    m.roughness = Math.max(0.14, targetRough);
    if ('metalness' in m) {
      m.metalness = Math.min(0.45, entry.baseMetal + w * entry.wetMetalBoost);
    }
    if (m.color && entry.baseColor) {
      const dark = 1.0 - w * entry.wetDarken;
      m.color.setRGB(entry.baseColor.r * dark, entry.baseColor.g * dark, entry.baseColor.b * dark);
    }
  }
}

export function createGroundPBRMaps(maxAniso = 8) {
  // 1. Weathered Granite Plaza Pavers (Albedo + Normal + Roughness)
  const plazaDraw = (ctx, s, mode) => {
    ctx.fillStyle = mode === 'height' ? '#242424' : (mode === 'rough' ? '#f2f2f2' : '#524f49');
    ctx.fillRect(0, 0, s, s);
    const cols = 10, rows = 10, cw = s / cols, rh = s / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const px = c * cw + off, py = r * rh;
        const hash = Math.abs(Math.sin(r * 127.1 + c * 311.7) * 43758.5) % 1;
        if (mode === 'height') {
          const bv = Math.floor(175 + hash * 48);
          ctx.fillStyle = `rgb(${bv},${bv},${bv})`;
          ctx.fillRect(px + 2.5, py + 2.5, cw - 5, rh - 5);
          // subtle chamfer bevel
          ctx.strokeStyle = 'rgb(115,115,115)';
          ctx.lineWidth = 2;
          ctx.strokeRect(px + 2.5, py + 2.5, cw - 5, rh - 5);
        } else if (mode === 'rough') {
          const rv = Math.floor(182 + hash * 42);
          ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
          ctx.fillRect(px + 2.5, py + 2.5, cw - 5, rh - 5);
        } else {
          const base = 122 + Math.floor((hash - 0.5) * 34);
          const warm = Math.floor((Math.sin(r * 4.1 + c * 9.3) * 0.5 + 0.5) * 10);
          ctx.fillStyle = `rgb(${base + warm},${base + warm - 3},${base - 7})`;
          ctx.fillRect(px + 2.5, py + 2.5, cw - 5, rh - 5);
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fillRect(px + 2.5, py + 2.5, cw - 5, 2);
          ctx.fillStyle = 'rgba(0,0,0,0.14)';
          ctx.fillRect(px + 2.5, py + rh - 4.5, cw - 5, 2);
        }
      }
    }
    for (let i = 0; i < 6000; i++) {
      const gx = (i * 193) % s, gy = (i * 97 + Math.floor(i / 8) * 13) % s;
      if (mode === 'height') {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.11)' : 'rgba(0,0,0,0.14)';
      } else if (mode === 'rough') {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(220,220,220,0.10)' : 'rgba(130,130,130,0.12)';
      } else {
        ctx.fillStyle = i % 13 === 0 ? 'rgba(58,76,46,0.14)' : (i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.09)');
      }
      ctx.fillRect(gx, gy, 2, 2);
    }
  };
  const plazaAlbedoC = makeCanvas(512, (ctx, s) => plazaDraw(ctx, s, 'albedo'));
  const plazaHeightC = makeCanvas(512, (ctx, s) => plazaDraw(ctx, s, 'height'));
  const plazaRoughC = makeCanvas(512, (ctx, s) => plazaDraw(ctx, s, 'rough'));
  const plazaNormalC = heightCanvasToNormalCanvas(plazaHeightC, 3.2);

  // 2. Weathered Aggregate Asphalt (Albedo + Normal + Roughness with tire wear tracks)
  const asphaltDraw = (ctx, s, mode) => {
    ctx.fillStyle = mode === 'height' ? '#808080' : (mode === 'rough' ? '#e0e0e0' : '#2d3035');
    ctx.fillRect(0, 0, s, s);
    // Faint worn tire tracks
    if (mode === 'rough') {
      ctx.fillStyle = 'rgba(160,160,160,0.35)';
      ctx.fillRect(s * 0.18, 0, s * 0.16, s);
      ctx.fillRect(s * 0.64, 0, s * 0.16, s);
    } else if (mode === 'albedo') {
      ctx.fillStyle = 'rgba(18,20,24,0.20)';
      ctx.fillRect(s * 0.18, 0, s * 0.16, s);
      ctx.fillRect(s * 0.64, 0, s * 0.16, s);
    }
    for (let i = 0; i < 11000; i++) {
      const x = (i * 173 + (i % 7) * 31) % s;
      const y = (i * 89 + Math.floor(i / 17) * 23) % s;
      if (mode === 'height') {
        const v = i % 3 === 0 ? 195 : (i % 2 === 0 ? 110 : 62);
        ctx.fillStyle = `rgba(${v},${v},${v},0.48)`;
      } else if (mode === 'rough') {
        const v = i % 3 === 0 ? 235 : 175;
        ctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
      } else {
        const v = i % 5 === 0 ? 88 : (i % 2 === 0 ? 58 : 30);
        ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},0.36)`;
      }
      ctx.fillRect(x, y, 2, 2);
    }
    // Organic tar crack lines
    ctx.strokeStyle = mode === 'height' ? '#1a1a1a' : (mode === 'rough' ? '#909090' : 'rgba(14, 15, 18, 0.65)');
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 6; k++) {
      let cx = (k * 93) % s, cy = (k * 67) % s;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      for (let st = 0; st < 12; st++) {
        cx += (Math.sin(k * 7 + st * 2.1) * 18);
        cy += 16 + Math.cos(st * 1.7 + k) * 10;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  };
  const asphaltAlbedoC = makeCanvas(512, (ctx, s) => asphaltDraw(ctx, s, 'albedo'));
  const asphaltHeightC = makeCanvas(512, (ctx, s) => asphaltDraw(ctx, s, 'height'));
  const asphaltRoughC = makeCanvas(512, (ctx, s) => asphaltDraw(ctx, s, 'rough'));
  const asphaltNormalC = heightCanvasToNormalCanvas(asphaltHeightC, 2.8);

  // 3. Rich Karadeniz Park Grass (Albedo + Normal)
  const grassDraw = (ctx, s, isH) => {
    ctx.fillStyle = isH ? '#606060' : '#2d4e23';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 8000; i++) {
      const x = (i * 157 + (i % 13) * 19) % s;
      const y = (i * 103 + Math.floor(i / 11) * 29) % s;
      if (isH) {
        const v = i % 2 === 0 ? 205 : 65;
        ctx.fillStyle = `rgba(${v},${v},${v},0.40)`;
        ctx.fillRect(x, y, 2, 4);
      } else {
        ctx.fillStyle = i % 4 === 0 ? 'rgba(84,126,48,0.36)' : (i % 3 === 0 ? 'rgba(24,44,18,0.40)' : 'rgba(58,86,38,0.32)');
        ctx.fillRect(x, y, 2 + (i % 2), 4 + (i % 3));
      }
    }
    for (let p = 0; p < 20; p++) {
      const px = (p * 97) % s, py = (p * 149) % s;
      const r = 14 + (p % 5) * 7;
      const g = ctx.createRadialGradient(px, py, 2, px, py, r);
      g.addColorStop(0, isH ? 'rgba(30,30,30,0.35)' : 'rgba(66,56,36,0.24)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    }
  };
  const grassAlbedoC = makeCanvas(512, (ctx, s) => grassDraw(ctx, s, false));
  const grassHeightC = makeCanvas(512, (ctx, s) => grassDraw(ctx, s, true));
  const grassNormalC = heightCanvasToNormalCanvas(grassHeightC, 3.0);

  // 4. Warm Travertine Ashlar Lobby Terrace Stone (Albedo + Normal + Roughness)
  const terraceDraw = (ctx, s, mode) => {
    ctx.fillStyle = mode === 'height' ? '#242424' : (mode === 'rough' ? '#efefef' : '#655f53');
    ctx.fillRect(0, 0, s, s);
    const rows = 6, cols = 6, rh = s / rows, cw = s / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const h = Math.abs(Math.sin(r * 53.1 + c * 91.7) * 999) % 1;
        if (mode === 'height') {
          const bv = 180 + Math.floor(h * 45);
          ctx.fillStyle = `rgb(${bv},${bv},${bv})`;
          ctx.fillRect(c * cw + off + 3.5, r * rh + 3.5, cw - 7, rh - 7);
          ctx.strokeStyle = 'rgb(112,112,112)';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(c * cw + off + 3.5, r * rh + 3.5, cw - 7, rh - 7);
        } else if (mode === 'rough') {
          const rv = 165 + Math.floor(h * 50);
          ctx.fillStyle = `rgb(${rv},${rv},${rv})`;
          ctx.fillRect(c * cw + off + 3.5, r * rh + 3.5, cw - 7, rh - 7);
        } else {
          const v = 160 + Math.floor((h - 0.5) * 28);
          ctx.fillStyle = `rgb(${v + 8},${v + 2},${v - 10})`;
          ctx.fillRect(c * cw + off + 3.5, r * rh + 3.5, cw - 7, rh - 7);
          // Subtle travertine horizontal veining
          ctx.fillStyle = 'rgba(0,0,0,0.06)';
          ctx.fillRect(c * cw + off + 5, r * rh + rh * (0.28 + h * 0.3), cw - 10, 2);
          ctx.fillStyle = 'rgba(255,255,255,0.06)';
          ctx.fillRect(c * cw + off + 3.5, r * rh + 3.5, cw - 7, 2);
        }
      }
    }
    for (let i = 0; i < 4200; i++) {
      const gx = (i * 191) % s, gy = (i * 79) % s;
      if (mode === 'height') ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)';
      else ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(gx, gy, 2, 2);
    }
  };
  const terraceAlbedoC = makeCanvas(512, (ctx, s) => terraceDraw(ctx, s, 'albedo'));
  const terraceHeightC = makeCanvas(512, (ctx, s) => terraceDraw(ctx, s, 'height'));
  const terraceRoughC = makeCanvas(512, (ctx, s) => terraceDraw(ctx, s, 'rough'));
  const terraceNormalC = heightCanvasToNormalCanvas(terraceHeightC, 3.6);

  // 5. High-frequency organic micro-terrain normal map (Rize hills, tea slopes & coastal fill)
  const terrainHeightC = makeCanvas(512, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 16000; i++) {
      const x = (i * 197 + (i % 19) * 23) % s;
      const y = (i * 131 + Math.floor(i / 13) * 17) % s;
      const v = i % 3 === 0 ? 215 : (i % 2 === 0 ? 120 : 48);
      ctx.fillStyle = `rgba(${v},${v},${v},0.40)`;
      ctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 2));
    }
    for (let b = 0; b < 48; b++) {
      const bx = (b * 83) % s, by = (b * 137) % s;
      const r = 12 + (b % 6) * 6;
      const g = ctx.createRadialGradient(bx, by, 1, bx, by, r);
      g.addColorStop(0, b % 2 === 0 ? 'rgba(228,228,228,0.24)' : 'rgba(28,28,28,0.24)');
      g.addColorStop(1, 'rgba(128,128,128,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    }
  });
  const terrainNormalC = heightCanvasToNormalCanvas(terrainHeightC, 2.4);

  // 6. Concrete Seawall & Building Plaster/Wall micro-relief normal map
  const concreteHeightC = makeCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#888888';
    ctx.fillRect(0, 0, s, s);
    // Horizontal formwork seams
    for (let y = 0; y < s; y += 64) {
      ctx.fillStyle = '#404040'; ctx.fillRect(0, y, s, 3);
      ctx.fillStyle = '#aaaaaa'; ctx.fillRect(0, y + 3, s, 2);
    }
    for (let i = 0; i < 4800; i++) {
      const x = (i * 107) % s, y = (i * 73) % s;
      const v = i % 2 === 0 ? 190 : 75;
      ctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
      ctx.fillRect(x, y, 2, 2);
    }
  });
  const concreteNormalC = heightCanvasToNormalCanvas(concreteHeightC, 2.5);

  // 7. Crisp 512x512 Karadeniz Roof Tile PBR Maps (Terracotta Albedo, Dark Slate Albedo, Height->Normal, Roughness)
  const buildRoofTileCanvas = (s, mode) => {
    const cols = 16; // curved barrel tiles across
    const rows = 10; // overlapping courses down
    const tw = s / cols;
    const th = s / rows;

    return makeCanvas(s, (ctx) => {
      if (mode === 'height') {
        ctx.fillStyle = '#404040';
        ctx.fillRect(0, 0, s, s);
      } else if (mode === 'rough') {
        ctx.fillStyle = '#d4d4d4';
        ctx.fillRect(0, 0, s, s);
      } else if (mode === 'dark') {
        ctx.fillStyle = '#2d333b';
        ctx.fillRect(0, 0, s, s);
      } else {
        ctx.fillStyle = '#9e4d37';
        ctx.fillRect(0, 0, s, s);
      }

      for (let r = 0; r < rows; r++) {
        const y = r * th;
        const stagger = (r % 2) * (tw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x = c * tw + stagger;
          const hash = Math.abs(Math.sin(r * 127.1 + c * 311.7) * 43758.5453) % 1;
          const hash2 = Math.abs(Math.sin(r * 53.3 + c * 197.9) * 19532.17) % 1;

          if (mode === 'height') {
            const grad = ctx.createLinearGradient(x, y, x + tw, y);
            grad.addColorStop(0.0, '#202020');
            grad.addColorStop(0.18, '#6a6a6a');
            grad.addColorStop(0.5, '#f0f0f0');
            grad.addColorStop(0.82, '#6a6a6a');
            grad.addColorStop(1.0, '#202020');
            ctx.fillStyle = grad;
            ctx.fillRect(x, y, tw + 0.5, th + 0.5);
            // Overlapping bottom step shadow in height
            const lgrad = ctx.createLinearGradient(x, y + th - 10, x, y + th);
            lgrad.addColorStop(0, 'rgba(0,0,0,0)');
            lgrad.addColorStop(1, 'rgba(0,0,0,0.68)');
            ctx.fillStyle = lgrad;
            ctx.fillRect(x, y + th - 10, tw + 0.5, 10);
          } else if (mode === 'rough') {
            const rv = Math.floor(178 + hash * 48);
            const grad = ctx.createLinearGradient(x, y, x + tw, y);
            grad.addColorStop(0.0, `rgb(${Math.min(255, rv + 24)},${Math.min(255, rv + 24)},${Math.min(255, rv + 24)})`);
            grad.addColorStop(0.5, `rgb(${Math.max(120, rv - 22)},${Math.max(120, rv - 22)},${Math.max(120, rv - 22)})`);
            grad.addColorStop(1.0, `rgb(${Math.min(255, rv + 24)},${Math.min(255, rv + 24)},${Math.min(255, rv + 24)})`);
            ctx.fillStyle = grad;
            ctx.fillRect(x, y, tw + 0.5, th + 0.5);
            // Darker/smoother water-damp moss streaks near overlap lip
            if (hash2 > 0.72) {
              ctx.fillStyle = 'rgba(235,235,235,0.45)';
              ctx.fillRect(x + 2, y + th - 8, tw - 4, 7);
            }
          } else if (mode === 'dark') {
            // Anthracite / dark slate Karadeniz roof tiles
            const baseR = 52 + Math.floor((hash - 0.5) * 18);
            const baseG = 58 + Math.floor((hash - 0.5) * 18);
            const baseB = 66 + Math.floor((hash - 0.5) * 20);
            const grad = ctx.createLinearGradient(x, y, x + tw, y);
            grad.addColorStop(0.0, `rgb(${baseR - 18},${baseG - 18},${baseB - 18})`);
            grad.addColorStop(0.45, `rgb(${baseR + 18},${baseG + 20},${baseB + 22})`);
            grad.addColorStop(0.75, `rgb(${baseR + 4},${baseG + 5},${baseB + 7})`);
            grad.addColorStop(1.0, `rgb(${baseR - 20},${baseG - 20},${baseB - 20})`);
            ctx.fillStyle = grad;
            ctx.fillRect(x, y, tw + 0.5, th + 0.5);
            // Slight top highlight and overlap shadow
            ctx.fillStyle = 'rgba(255,255,255,0.06)';
            ctx.fillRect(x + 2, y + 1, tw - 4, 2);
            const sgrad = ctx.createLinearGradient(x, y + th - 11, x, y + th);
            sgrad.addColorStop(0, 'rgba(0,0,0,0)');
            sgrad.addColorStop(1, 'rgba(8,10,14,0.62)');
            ctx.fillStyle = sgrad;
            ctx.fillRect(x, y + th - 11, tw + 0.5, 11);
            // Subtle lichen/moss weathering
            if (hash2 > 0.78) {
              ctx.fillStyle = 'rgba(64,82,58,0.28)';
              ctx.fillRect(x + 1, y + th - 12, tw * (0.4 + hash * 0.45), 9);
            }
          } else {
            // Weathered Karadeniz terracotta clay tiles
            const red = 172 + Math.floor((hash - 0.5) * 44);
            const grn = 86 + Math.floor((hash - 0.5) * 28);
            const blu = 60 + Math.floor((hash - 0.5) * 22);
            const grad = ctx.createLinearGradient(x, y, x + tw, y);
            grad.addColorStop(0.0, `rgb(${Math.max(40, red - 42)},${Math.max(24, grn - 28)},${Math.max(18, blu - 20)})`);
            grad.addColorStop(0.45, `rgb(${Math.min(235, red + 24)},${Math.min(180, grn + 16)},${Math.min(140, blu + 12)})`);
            grad.addColorStop(0.75, `rgb(${red},${grn},${blu})`);
            grad.addColorStop(1.0, `rgb(${Math.max(36, red - 48)},${Math.max(22, grn - 32)},${Math.max(16, blu - 24)})`);
            ctx.fillStyle = grad;
            ctx.fillRect(x, y, tw + 0.5, th + 0.5);
            // Subtle rim light at upper edge
            ctx.fillStyle = 'rgba(255,220,190,0.12)';
            ctx.fillRect(x + 2, y + 1, tw - 4, 2);
            // Row overlap shadow
            const sgrad = ctx.createLinearGradient(x, y + th - 12, x, y + th);
            sgrad.addColorStop(0, 'rgba(0,0,0,0)');
            sgrad.addColorStop(1, 'rgba(26,12,8,0.58)');
            ctx.fillStyle = sgrad;
            ctx.fillRect(x, y + th - 12, tw + 0.5, 12);
            // Occasional humid Black Sea moss / weathering
            if (hash2 > 0.72) {
              ctx.fillStyle = 'rgba(58,76,40,0.34)';
              ctx.fillRect(x + 1, y + th - 13, tw * (0.4 + hash * 0.5), 10);
            } else if (hash2 < 0.14) {
              ctx.fillStyle = 'rgba(32,20,16,0.22)';
              ctx.fillRect(x + 2, y + 4, tw - 4, th - 6);
            }
          }
        }
      }

      // Fine clay/slate mineral speckle grain
      for (let i = 0; i < 6500; i++) {
        const gx = (i * 193 + (i % 11) * 17) % s;
        const gy = (i * 97 + Math.floor(i / 13) * 29) % s;
        if (mode === 'height') {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.10)';
        } else if (mode === 'rough') {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(235,235,235,0.12)' : 'rgba(130,130,130,0.12)';
        } else if (mode === 'dark') {
          ctx.fillStyle = i % 9 === 0 ? 'rgba(92,102,88,0.14)' : (i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.12)');
        } else {
          ctx.fillStyle = i % 11 === 0 ? 'rgba(62,80,44,0.16)' : (i % 2 === 0 ? 'rgba(255,215,180,0.06)' : 'rgba(0,0,0,0.10)');
        }
        ctx.fillRect(gx, gy, 2, 2);
      }
    });
  };

  const roofAlbedoC = buildRoofTileCanvas(512, 'terracotta');
  const roofDarkAlbedoC = buildRoofTileCanvas(512, 'dark');
  const roofRoughC = buildRoofTileCanvas(512, 'rough');
  const roofHeightC = buildRoofTileCanvas(512, 'height');
  const roofNormalC = heightCanvasToNormalCanvas(roofHeightC, 3.6);

  // 8. Veined Marble Normal Map (for statue plinth & curbs)
  const marbleHeightC = makeCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#b0b0b0';
    ctx.fillRect(0, 0, s, s);
    for (let k = 0; k < 18; k++) {
      ctx.strokeStyle = k % 2 === 0 ? 'rgba(65,65,65,0.28)' : 'rgba(235,235,235,0.25)';
      ctx.lineWidth = 1.2 + (k % 3);
      ctx.beginPath();
      let y = (k * 23) % s;
      ctx.moveTo(0, y);
      for (let x = 0; x <= s; x += 16) {
        ctx.lineTo(x, y + Math.sin(x * 0.04 + k) * 9);
      }
      ctx.stroke();
    }
  });
  const marbleNormalC = heightCanvasToNormalCanvas(marbleHeightC, 1.5);

  return {
    plazaMap: canvasToTex(plazaAlbedoC, 14, 14, true, maxAniso),
    plazaNormal: canvasToTex(plazaNormalC, 14, 14, false, maxAniso),
    plazaRough: canvasToTex(plazaRoughC, 14, 14, false, maxAniso),

    asphaltMap: canvasToTex(asphaltAlbedoC, 18, 18, true, maxAniso),
    asphaltNormal: canvasToTex(asphaltNormalC, 18, 18, false, maxAniso),
    asphaltRough: canvasToTex(asphaltRoughC, 18, 18, false, maxAniso),

    grassMap: canvasToTex(grassAlbedoC, 8, 8, true, maxAniso),
    grassNormal: canvasToTex(grassNormalC, 8, 8, false, maxAniso),

    terraceMap: canvasToTex(terraceAlbedoC, 5, 4, true, maxAniso),
    terraceNormal: canvasToTex(terraceNormalC, 5, 4, false, maxAniso),
    terraceRough: canvasToTex(terraceRoughC, 5, 4, false, maxAniso),

    terrainNormal: canvasToTex(terrainNormalC, 42, 42, false, maxAniso),
    concreteNormal: canvasToTex(concreteNormalC, 10, 4, false, maxAniso),
    wallNormal: canvasToTex(concreteNormalC, 4, 4, false, maxAniso),
    roofMap: canvasToTex(roofAlbedoC, 4, 4, true, maxAniso),
    roofDarkMap: canvasToTex(roofDarkAlbedoC, 4, 4, true, maxAniso),
    roofRough: canvasToTex(roofRoughC, 4, 4, false, maxAniso),
    roofNormal: canvasToTex(roofNormalC, 4, 4, false, maxAniso),
    marbleNormal: canvasToTex(marbleNormalC, 2, 2, false, maxAniso),
  };
}

let sharedRoofBundle = null;

function ensureSharedRoofMaps(maxAniso = 8) {
  if (sharedRoofBundle && sharedRoofBundle.maxAniso >= maxAniso) return sharedRoofBundle;
  const maps = createGroundPBRMaps(maxAniso);
  const terracottaMat = new THREE.MeshStandardMaterial({
    name: 'Shared_Karadeniz_Terracotta_Roof',
    map: maps.roofMap,
    normalMap: maps.roofNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: maps.roofRough,
    roughness: 0.80,
    metalness: 0.04,
    color: new THREE.Color('#d28268'),
    side: THREE.DoubleSide,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    name: 'Shared_Karadeniz_Slate_Roof',
    map: maps.roofDarkMap,
    normalMap: maps.roofNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: maps.roofRough,
    roughness: 0.72,
    metalness: 0.14,
    color: new THREE.Color('#b6bcc4'),
    side: THREE.DoubleSide,
  });
  const woodEavesMat = new THREE.MeshStandardMaterial({
    name: 'Shared_Karadeniz_Wood_Eaves',
    color: new THREE.Color('#4b3424'),
    normalMap: maps.wallNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  sharedRoofBundle = { maxAniso, maps, terracottaMat, slateMat, woodEavesMat };
  return sharedRoofBundle;
}

export function getSharedRoofMaterials(maxAniso = 8) {
  const b = ensureSharedRoofMaps(maxAniso);
  return {
    terracottaMat: b.terracottaMat,
    slateMat: b.slateMat,
    woodEavesMat: b.woodEavesMat,
  };
}

export function applyEnhancedGroundMaterials(mapRoot, maxAniso = 8) {
  wetTracked.length = 0;
  const m = createGroundPBRMaps(maxAniso);

  const matPlaza = new THREE.MeshStandardMaterial({
    map: m.plazaMap, normalMap: m.plazaNormal, normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: m.plazaRough, roughness: 0.90, metalness: 0.04,
  });
  const matAsphalt = new THREE.MeshStandardMaterial({
    map: m.asphaltMap, normalMap: m.asphaltNormal, normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: m.asphaltRough, roughness: 0.92, metalness: 0.03, side: THREE.DoubleSide,
  });
  const matGrass = new THREE.MeshStandardMaterial({
    map: m.grassMap, normalMap: m.grassNormal, normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.95, metalness: 0.0,
  });
  const matTerrace = new THREE.MeshStandardMaterial({
    map: m.terraceMap, normalMap: m.terraceNormal, normalScale: new THREE.Vector2(1.30, 1.30),
    roughnessMap: m.terraceRough, roughness: 0.86, metalness: 0.04,
  });

  // Register wet-weather PBR materials
  const trackWet = (mat, roughDrop, metalBoost, darken) => {
    wetTracked.push({
      mat,
      baseRough: mat.roughness,
      baseMetal: mat.metalness || 0,
      baseColor: mat.color ? mat.color.clone() : new THREE.Color(1, 1, 1),
      wetRoughDrop: roughDrop,
      wetMetalBoost: metalBoost,
      wetDarken: darken,
    });
  };
  trackWet(matPlaza, 0.52, 0.14, 0.24);
  trackWet(matAsphalt, 0.62, 0.18, 0.30);
  trackWet(matTerrace, 0.55, 0.16, 0.22);

  const patchedMats = new Set();
  const patchRoofMaterial = (mt) => {
    const rawName = mt.name || '';
    const mn = rawName.toLowerCase();
    if (rawName === 'Rize_Building_Roof_EXP' || mn.includes('rize_building_roof_exp')) {
      mt.vertexColors = false;
      mt.map = m.roofMap;
      mt.normalMap = m.roofNormal;
      mt.normalScale = new THREE.Vector2(1.05, 1.05);
      mt.roughnessMap = m.roofRough;
      if (mt.color) mt.color.set('#c97a63');
      mt.roughness = 0.78;
      mt.metalness = 0.04;
      mt.needsUpdate = true;
      return true;
    }
    if (rawName === 'KUY_Mat_Roof' || mn === 'kuy_mat_roof') {
      mt.vertexColors = false;
      mt.map = m.roofMap;
      mt.normalMap = m.roofNormal;
      mt.normalScale = new THREE.Vector2(1.0, 1.0);
      mt.roughnessMap = m.roofRough;
      if (mt.color) mt.color.set('#c8765e');
      mt.roughness = 0.80;
      mt.needsUpdate = true;
      return true;
    }
    if (rawName === 'DTD_RoofFlat' || rawName === 'KUY_Mat_RoofFlat' || mn === 'dtd_roofflat' || mn === 'kuy_mat_roofflat') {
      mt.vertexColors = false;
      mt.map = m.roofDarkMap;
      mt.normalMap = m.roofNormal;
      mt.normalScale = new THREE.Vector2(0.85, 0.85);
      mt.roughnessMap = m.roofRough;
      if (mt.color) mt.color.set('#aeb5be');
      mt.roughness = 0.82;
      mt.metalness = 0.08;
      mt.needsUpdate = true;
      return true;
    }
    return false;
  };

  mapRoot.traverse((obj) => {
    if (!obj.isMesh) return;
    const n = obj.name || '';
    const matsAll = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mt of matsAll) {
      if (!mt || patchedMats.has(mt)) continue;
      if (patchRoofMaterial(mt)) {
        patchedMats.add(mt);
      }
    }
    if (n.includes('DTD_Prop_PlazaSlab') || n.includes('V3_Park_Plaza') || n.includes('V3_Park_Brk')) {
      obj.material = matPlaza;
    } else if (n === 'Rize_Roads' || n.startsWith('Rize_Roads') || n.startsWith('Rize_East_OSM_Roads')) {
      obj.material = matAsphalt;
    } else if (n.includes('V3_Park_Bed') || n.includes('V3_Park_Hedge')) {
      obj.material = matGrass;
    } else if (n.includes('LOB_Terrace_Slab')) {
      obj.material = matTerrace;
    } else if (n.includes('Rize_Terrain') || n.includes('Rize_East_Terrain') || n.includes('Rize_Coastal_Fill') || n.includes('Rize_East_Coastal_Fill') || n.includes('Rize_Outer_Real_Terrain')) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mt of mats) {
        if (!mt || patchedMats.has(mt)) continue;
        patchedMats.add(mt);
        if (mt.map) mt.map.anisotropy = maxAniso;
        mt.normalMap = m.terrainNormal;
        mt.normalScale = new THREE.Vector2(0.85, 0.85);
        mt.roughness = 0.92;
        mt.needsUpdate = true;
      }
    } else if (n.includes('Seawall') || n.includes('Breakwater') || n.includes('Armor')) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mt of mats) {
        if (!mt || patchedMats.has(mt)) continue;
        patchedMats.add(mt);
        mt.normalMap = m.concreteNormal;
        mt.normalScale = new THREE.Vector2(0.95, 0.95);
        mt.roughness = 0.86;
        mt.needsUpdate = true;
        trackWet(mt, 0.42, 0.08, 0.18);
      }
    } else if (n.includes('RZV_Runway') || n.includes('RZV_Taxiway') || n.includes('RZV_Apron')) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mt of mats) {
        if (!mt || patchedMats.has(mt)) continue;
        patchedMats.add(mt);
        mt.normalMap = m.asphaltNormal;
        mt.normalScale = new THREE.Vector2(0.65, 0.65);
        mt.roughness = 0.88;
        mt.needsUpdate = true;
        trackWet(mt, 0.55, 0.14, 0.25);
      }
    } else if (n.includes('LOB_Curb') || n.includes('V3_Mosque_Base')) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mt of mats) {
        if (!mt || patchedMats.has(mt)) continue;
        patchedMats.add(mt);
        mt.normalMap = m.marbleNormal;
        mt.normalScale = new THREE.Vector2(0.55, 0.55);
        mt.needsUpdate = true;
      }
    } else if (n.startsWith('CITY_BLDG') || n.startsWith('Rize_Downtown_Detailed') || n.startsWith('Rize_Buildings') || n.startsWith('Rize_East_Buildings')) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mt of mats) {
        if (!mt || patchedMats.has(mt)) continue;
        patchedMats.add(mt);
        const mn = (mt.name || '').toLowerCase();
        if (mn.includes('roof') || mn.includes('tile')) {
          mt.normalMap = m.roofNormal;
          mt.normalScale = new THREE.Vector2(0.85, 0.85);
          if (!mt.map) {
            mt.vertexColors = false;
            mt.map = m.roofMap;
            mt.roughnessMap = m.roofRough;
            if (mt.color) mt.color.set('#c97a63');
            mt.roughness = 0.80;
          }
        } else if (!mn.includes('glass') && !mn.includes('win')) {
          mt.normalMap = m.wallNormal;
          mt.normalScale = new THREE.Vector2(0.45, 0.45);
        }
        mt.needsUpdate = true;
      }
    }
  });
}

// Keep legacy helper export intact
export function createGameTextures() {
  return createGroundPBRMaps(8);
}
