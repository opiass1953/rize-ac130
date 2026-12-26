import * as THREE from 'three';

/**
 * Photorealistic Military EO/IR FLIR (Apache TADS / AC-130 Ghostrider) Post-Processing Shader:
 * - Preserves ALL real 3D geometry shading, windows, roof slopes, ridges, roads & textures in rich analog mid-grays!
 * - Subtle 3-tap horizontal analog optical soften (eliminates razor-sharp CG polygon edges).
 * - Separates cold textured world (0.14 - 0.50 pewter/gunmetal gray) from TRUE hot emitters (HDR > 1.0:
 *   living humans, fireballs, tracers, hot impact craters -> blazing pure WHITE-HOT!).
 * - Authentic moving HgCdTe thermal grain, horizontal row-bias banding, faint scanlines & soft vignette.
 */
export const FLIRPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uEnabled: { value: 0.0 },
    uInvert: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uEnabled;
    uniform float uInvert;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    float lumaOf(vec3 c) {
      return dot(max(c, vec3(0.0)), vec3(0.299, 0.587, 0.114));
    }

    void main() {
      if (uEnabled < 0.5) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }

      // Subtle analog TADS horizontal camera blur (softens CG sharpness into real video optics!)
      float dx = 0.00125;
      float dy = 0.00055;
      vec3 c0 = texture2D(tDiffuse, vUv).rgb;
      vec3 cL = texture2D(tDiffuse, vUv + vec2(-dx, 0.0)).rgb;
      vec3 cR = texture2D(tDiffuse, vUv + vec2( dx, 0.0)).rgb;
      vec3 cU = texture2D(tDiffuse, vUv + vec2(0.0,  dy)).rgb;
      vec3 cD = texture2D(tDiffuse, vUv + vec2(0.0, -dy)).rgb;
      vec3 blurred = c0 * 0.44 + (cL + cR) * 0.20 + (cU + cD) * 0.08;

      // Keep crisp center peak for tiny glowing white-hot humans at long range!
      float rawCenter = lumaOf(c0);
      float rawBlur = lumaOf(blurred);
      float raw = max(rawBlur, rawCenter * 0.96);

      // Map COLD textured world (0..1.9 linear, including sunlit walls & streetlamps!) cleanly into rich mid-tone gunmetal grays (0.14..0.52)
      // -> preserves windows, bricks, roof tiles, trees, ridges, roads & shadows! NO white walls, NO mosque/streetlamp blowout!
      float worldLin = min(raw * 0.42, 1.0);
      float worldSrgb = pow(clamp(worldLin, 0.0, 1.0), 0.4545);
      float coldTone = mix(0.14, 0.50, clamp(worldSrgb * 0.90, 0.0, 1.0));

      // Detect ONLY true HDR thermal emitters (> 1.95: living humans at 4.2, fireballs, hot FLIR plumes, tracers!)
      float hotMask = smoothstep(1.95, 3.15, raw);
      float val = mix(coldTone, 1.0, hotMask);

      if (uInvert > 0.5) {
        val = 1.0 - val * 0.90;
      }

      // Authentic military FLIR horizontal row-bias banding (visible in real Apache TADS / AC-130 footage!)
      float rowIdx = floor(vUv.y * 260.0);
      float rowDrift = (rand(vec2(rowIdx, floor(uTime * 12.0))) - 0.5) * 0.024;
      float rowWave = sin(vUv.y * 170.0 + uTime * 3.8) * 0.011;

      // Organic cooled HgCdTe thermal noise grain
      float grain = (rand(vUv * 540.0 + fract(uTime * 14.3)) - 0.5) * 0.052;
      // Subtle horizontal CRT scanlines
      float scan = sin(vUv.y * 560.0) * 0.014;
      // Gentle optical vignette
      float d = length((vUv - 0.5) * vec2(1.12, 1.0));
      float vig = 1.0 - smoothstep(0.46, 1.02, d) * 0.28;

      float finalSrgb = clamp((val + grain + rowDrift + rowWave + scan) * vig, 0.06, 1.0);
      // Convert back to linear so OutputPass encodes cleanly!
      float outLin = pow(finalSrgb, 2.2);
      // Faint cool-neutral phosphor monochrome tint
      gl_FragColor = vec4(outLin * 0.97, outLin * 1.00, outLin * 0.98, 1.0);
    }
  `,
};

/**
 * Lightweight, zero-glitch thermal signature manager:
 * - Leaves ALL real buildings, roads, terrain, roofs, trees & props textured and shaded!
 * - ONLY swaps living player characters to blazing HDR white-hot (4.2, 4.2, 4.2, toneMapped: false)
 *   so humans pop unmistakably above the detailed analog mid-gray FLIR cityscape!
 * - ZERO risk of shared-material mutation on buildings or blastRing!
 */
export function createThermalManager(scene, playerMeshes) {
  const savedMaterials = new Map();
  const savedLights = new Map();
  let active = false;

  const matHuman = new THREE.MeshBasicMaterial({
    color: new THREE.Color(4.2, 4.2, 4.2),
    toneMapped: false,
    fog: false,
  });
  matHuman.userData._isThermal = true;

  function applyHumanHot(ch) {
    if (!ch?.bodyRoot) return;
    ch.bodyRoot.traverse((o) => {
      if (o.isMesh && o.material !== matHuman) {
        if (!savedMaterials.has(o)) savedMaterials.set(o, o.material);
        o.material = matHuman;
      }
    });
  }

  function setEnabled(on) {
    if (on === active) return;
    active = on;

    if (on) {
      savedMaterials.clear();
      savedLights.clear();
      // Mute decorative TV-mode street/interior PointLights so mosque stairs & shopfronts never clip white in FLIR!
      scene.traverse((obj) => {
        if (obj.isPointLight && !obj.userData?._thermalKeep) {
          savedLights.set(obj, obj.intensity);
          obj.intensity = 0;
        }
      });
      for (const ch of playerMeshes.values()) {
        applyHumanHot(ch);
      }
    } else {
      for (const [l, inten] of savedLights.entries()) {
        if (l) l.intensity = inten;
      }
      savedLights.clear();
      for (const [obj, orig] of savedMaterials.entries()) {
        if (obj && obj.isMesh) obj.material = orig;
      }
      savedMaterials.clear();
    }
  }

  function ensureHumanHot(ch) {
    if (!active) return;
    applyHumanHot(ch);
  }

  return { setEnabled, ensureHumanHot, isActive: () => active };
}
