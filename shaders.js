import * as THREE from 'three';

/**
 * Shared GLSL noise & atmospheric scattering + raymarched volumetric cloud code.
 * Reused across BOTH the skybox dome and the ocean surface reflection so clouds
 * and sun scattering reflect cohesively on the Black Sea.
 */
const ATMOSPHERE_GLSL = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.zyx + 31.32);
    return fract((p.x + p.y) * p.z);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i + vec2(0.0, 0.0)), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(
        mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), u.x),
        mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), u.x),
        u.y
      ),
      mix(
        mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), u.x),
        mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), u.x),
        u.y
      ),
      u.z
    );
  }

  const mat2 ROT2 = mat2(0.80, 0.60, -0.60, 0.80);

  float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise2(p);
      p = ROT2 * p * 2.03 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  float fbm2Fast(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise2(p);
      p = ROT2 * p * 2.07 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  float cloudNoise3(vec3 p) {
    float v = 0.58 * noise3(p);
    p = p * 2.13 + vec3(13.7, 7.3, 19.1);
    v += 0.42 * noise3(p);
    return v;
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 3; i++) {
      v += a * noise3(p);
      p = p * 2.09 + vec3(13.7, 7.3, 19.1);
      a *= 0.47;
    }
    return v;
  }

  float hgPhase(float cosTheta, float g) {
    float g2 = g * g;
    return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(0.001, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
  }

  // Physically-inspired Rayleigh + Mie atmospheric gradient (vivid noon blues, rich golden sunset, overcast storm, starry Karadeniz night)
  vec3 computeAtmosphere(vec3 dir, vec3 sunDir, float overcast, float night) {
    vec3 d = normalize(dir);
    vec3 s = normalize(sunDir);
    float y = max(d.y, 0.0);
    float sunElev = clamp(s.y, -0.05, 1.0);
    float dusk = smoothstep(0.46, 0.06, sunElev) * (1.0 - night);

    // Rayleigh zenith to horizon gradient
    vec3 zenithDay = vec3(0.055, 0.24, 0.68);
    vec3 zenithDusk = vec3(0.04, 0.085, 0.29);
    vec3 horizonDay = vec3(0.50, 0.72, 0.92);
    vec3 horizonDusk = vec3(1.08, 0.44, 0.18);
    vec3 horizonOpposite = mix(vec3(0.56, 0.76, 0.92), vec3(0.22, 0.24, 0.44), dusk);

    float cosSun = dot(d, s);
    float sunAzimuthMix = clamp(cosSun * 0.5 + 0.5, 0.0, 1.0);
    vec3 horizonCol = mix(horizonOpposite, mix(horizonDay, horizonDusk, dusk), pow(sunAzimuthMix, 1.4));
    vec3 zenithCol = mix(zenithDay, zenithDusk, dusk);

    // Optical air-mass falloff
    float horizonFactor = pow(max(0.0, 1.0 - y), mix(2.5, 3.8, dusk));
    vec3 col = mix(zenithCol, horizonCol, horizonFactor);

    // Subtle twilight violet-rose belt opposite the sun
    float ozoneBand = exp(-abs(d.y - 0.07) * 11.0) * dusk * (1.0 - pow(sunAzimuthMix, 1.8)) * 0.30;
    col = mix(col, vec3(0.68, 0.38, 0.52), ozoneBand);

    // Mie forward scattering aureole around sun
    float mie = hgPhase(cosSun, 0.80);
    float mieBroad = pow(max(cosSun, 0.0), 5.5);
    vec3 sunCol = mix(vec3(1.0, 0.95, 0.86), vec3(1.18, 0.48, 0.16), dusk);
    float sunVis = (1.0 - overcast * 0.88) * (1.0 - night);
    col += sunCol * mie * mix(0.20, 0.58, dusk) * (0.35 + 0.65 * horizonFactor) * sunVis;
    col += sunCol * mieBroad * mix(0.08, 0.34, dusk) * sunVis;

    // Crisp sun disc
    float disc = smoothstep(0.99935, 0.99974, cosSun);
    float corona = pow(max(cosSun, 0.0), 340.0) * 1.4;
    col += sunCol * (disc * 14.0 + corona) * (1.0 - overcast * 0.96) * (1.0 - night);

    // Overcast Karadeniz slate-gray sky blend (cloudy / rain / fog)
    if (overcast > 0.001) {
      vec3 ovZenith = vec3(0.18, 0.22, 0.26);
      vec3 ovHorizon = vec3(0.46, 0.51, 0.55);
      vec3 ovCol = mix(ovZenith, ovHorizon, pow(max(0.0, 1.0 - y), 1.9));
      col = mix(col, ovCol, clamp(overcast, 0.0, 1.0));
    }

    // Deep starry moonlit Karadeniz night sky blend
    if (night > 0.001) {
      vec3 nZenith = vec3(0.008, 0.015, 0.042);
      vec3 nHorizon = vec3(0.032, 0.056, 0.105);
      vec3 nCol = mix(nZenith, nHorizon, pow(max(0.0, 1.0 - y), 2.4));
      float moonCos = dot(d, s);
      float moonHalo = pow(max(moonCos, 0.0), 18.0) * 0.14 + pow(max(moonCos, 0.0), 180.0) * 0.45;
      float moonDisc = smoothstep(0.99915, 0.99952, moonCos);
      nCol += vec3(0.72, 0.84, 1.0) * (moonHalo + moonDisc * 2.8) * (1.0 - overcast * 0.85);
      col = mix(col, nCol, clamp(night, 0.0, 1.0));
    }

    return col;
  }

  // Sculpted cumulus cloud density with distinct weather clusters & open blue sky gaps
  float cloudDensity(vec3 p, float heightFrac, float coverage, float time, bool withDetail) {
    vec3 wind = vec3(time * 0.06, 0.0, time * 0.025);
    vec3 q = p * 0.00058 + wind;

    // Large synoptic weather mask creates distinct cumulus banks with clear blue sky between them
    float weather = smoothstep(0.30, 0.78, fbm2Fast(q.xz * 0.56 + vec2(4.2, -1.7)));
    float baseShape = cloudNoise3(q * vec3(1.25, 0.95, 1.25));

    // Crisp flat cloud base, tall billowing cauliflower top
    float bottom = smoothstep(0.0, 0.15, heightFrac);
    float top = smoothstep(1.0, 0.28, heightFrac);
    float profile = bottom * top;

    float threshold = mix(0.84, 0.30, clamp(coverage, 0.0, 1.0));
    float d = baseShape * 0.78 + weather * 0.56 - threshold;
    d = d * profile;
    if (d <= 0.0) return 0.0;

    // Edge erosion detail only on high quality & active cloud volume
    if (withDetail && d > 0.06) {
      float detail = noise3(q * 3.8 - wind * 1.4);
      d -= (1.0 - detail) * 0.17 * (0.35 + 0.65 * heightFrac);
    }
    return clamp(d * 3.1, 0.0, 1.0);
  }

  // High-altitude thin cirrus wisps
  float cirrusDensity(vec2 uv, float time) {
    vec2 p = uv * 1.2 + vec2(time * 0.02, -time * 0.01);
    float w = fbm2(p * 1.4);
    vec2 warp = p + vec2(w * 0.45, -w * 0.35);
    float streak = fbm2(warp * vec2(4.0, 1.3));
    return smoothstep(0.56, 0.84, streak) * 0.30;
  }

  // Fast cloud sample for cohesive ocean reflections
  vec3 sampleFastClouds(vec3 dir, vec3 sunDir, float coverage, float time, float overcast, float night, vec3 baseSky) {
    if (dir.y <= 0.02 || coverage < 0.02) return baseSky;
    vec3 s = normalize(sunDir);
    float dusk = smoothstep(0.46, 0.06, clamp(s.y, -0.05, 1.0)) * (1.0 - night);
    float dist = 1650.0 / (dir.y + 0.11);
    vec3 p = dir * dist;
    float d = cloudDensity(p, 0.45, coverage, time, false);
    if (d < 0.01) return baseSky;

    float dSun = cloudDensity(p + s * 380.0, 0.64, coverage, time, false);
    float lit = exp(-dSun * 2.5);
    float cosTheta = dot(dir, s);
    float silver = hgPhase(cosTheta, 0.68) * 0.55;

    vec3 sunTint = mix(vec3(1.16, 1.12, 1.04), vec3(1.42, 0.62, 0.28), dusk);
    vec3 shadowTint = mix(vec3(0.32, 0.42, 0.58), vec3(0.22, 0.19, 0.34), dusk);
    sunTint = mix(sunTint, vec3(0.56, 0.60, 0.64), overcast * 0.9);
    shadowTint = mix(shadowTint, vec3(0.18, 0.21, 0.25), overcast * 0.9);
    sunTint = mix(sunTint, vec3(0.16, 0.22, 0.34), night);
    shadowTint = mix(shadowTint, vec3(0.02, 0.03, 0.06), night);
    vec3 cloudCol = mix(shadowTint, sunTint * (1.0 + silver * (1.0 - d) * (1.0 - overcast * 0.7)), clamp(lit * 1.2, 0.0, 1.0));
    float fade = smoothstep(0.02, 0.16, dir.y);
    return mix(baseSky, cloudCol, clamp(d * 1.1, 0.0, 0.88) * fade);
  }
`;

export function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.65, -0.45).normalize() },
      uCoverage: { value: 0.52 },
      uOvercast: { value: 0.0 },
      uNight: { value: 0.0 },
      uQuality: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uCoverage;
      uniform float uOvercast;
      uniform float uNight;
      uniform float uQuality;
      varying vec3 vWorldDir;

      ${ATMOSPHERE_GLSL}

      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 s = normalize(uSunDir);
        float sunElev = clamp(s.y, -0.05, 1.0);
        float dusk = smoothstep(0.42, 0.04, sunElev) * (1.0 - uNight);

        // Below horizon mirror slightly darkened haze so skybox/IBL has no hard seam
        vec3 skyDir = dir.y < 0.0 ? normalize(vec3(dir.x, -dir.y * 0.25, dir.z)) : dir;
        vec3 skyCol = computeAtmosphere(skyDir, s, uOvercast, uNight);

        // Crisp twinkling stars peeking between clouds during Night mode
        if (uNight > 0.02 && dir.y > 0.05) {
          vec3 sp = floor(dir * 260.0);
          float h = hash31(sp);
          if (h > 0.9965) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + h * 180.0);
            float starFade = smoothstep(0.05, 0.28, dir.y) * (1.0 - uOvercast * 0.92) * uNight;
            vec3 starTint = mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.92, 0.82), fract(h * 73.1));
            skyCol += starTint * twinkle * starFade * (1.1 + (h - 0.9965) * 420.0);
          }
        }

        if (dir.y < 0.0) {
          vec3 seaFloor = mix(vec3(0.05, 0.14, 0.22), vec3(0.08, 0.10, 0.16), dusk);
          seaFloor = mix(seaFloor, vec3(0.11, 0.14, 0.16), uOvercast);
          seaFloor = mix(seaFloor, vec3(0.01, 0.02, 0.04), uNight);
          skyCol = mix(skyCol * 0.72, seaFloor, smoothstep(0.0, -0.35, dir.y));
        }

        // Volumetric clouds only above horizon
        if (dir.y > 0.015 && uCoverage > 0.01) {
          // High-altitude cirrus wisps first (behind cumulus)
          vec2 cUv = dir.xz / (dir.y + 0.18);
          float ci = cirrusDensity(cUv, uTime) * smoothstep(0.015, 0.22, dir.y);
          vec3 ciCol = mix(vec3(0.96, 0.98, 1.0), vec3(1.0, 0.68, 0.44), dusk);
          ciCol = mix(ciCol, vec3(0.45, 0.50, 0.54), uOvercast);
          ciCol = mix(ciCol, vec3(0.10, 0.14, 0.22), uNight);
          skyCol = mix(skyCol, ciCol, ci * (0.45 + 0.55 * uCoverage));

          // Raymarch spherical volumetric cloud slab
          // Planet center at (0, -R, 0), cloud shell from R + hMin to R + hMax
          const float R = 36000.0;
          const float H_MIN = 1400.0;
          const float H_MAX = 3600.0;
          float rIn = R + H_MIN;
          float rOut = R + H_MAX;

          float b = R * dir.y;
          float tMin = -b + sqrt(max(0.0, b * b + (rIn * rIn - R * R)));
          float tMax = -b + sqrt(max(0.0, b * b + (rOut * rOut - R * R)));

          // Cap max ray distance for crisp horizon fade without wasting steps
          float rayLen = min(tMax - tMin, 9000.0);
          int steps = uQuality > 0.5 ? 7 : 4;
          bool wantDetail = uQuality > 0.5;
          float dt = rayLen / float(steps);

          // Tiny jitter to eliminate banding
          float jitter = hash21(gl_FragCoord.xy * 0.73 + fract(uTime) * 10.0);
          float t = tMin + dt * jitter;

          float cosTheta = dot(dir, s);
          float phase = mix(hgPhase(cosTheta, -0.22), hgPhase(cosTheta, 0.74), 0.74);
          float powderBoost = 0.55 + 0.45 * max(cosTheta, 0.0);

          vec3 sunCol = mix(vec3(1.22, 1.16, 1.06), vec3(1.58, 0.62, 0.24), dusk);
          vec3 ambientTop = mix(vec3(0.56, 0.74, 0.96), vec3(0.42, 0.33, 0.50), dusk);
          vec3 ambientBot = mix(vec3(0.21, 0.29, 0.44), vec3(0.14, 0.13, 0.26), dusk);
          sunCol = mix(sunCol, vec3(0.52, 0.57, 0.62), uOvercast * 0.90);
          ambientTop = mix(ambientTop, vec3(0.44, 0.48, 0.52), uOvercast * 0.88);
          ambientBot = mix(ambientBot, vec3(0.17, 0.20, 0.24), uOvercast * 0.88);
          sunCol = mix(sunCol, vec3(0.16, 0.23, 0.36), uNight);
          ambientTop = mix(ambientTop, vec3(0.06, 0.09, 0.16), uNight);
          ambientBot = mix(ambientBot, vec3(0.018, 0.026, 0.048), uNight);

          vec3 accLight = vec3(0.0);
          float transmittance = 1.0;

          for (int i = 0; i < 8; i++) {
            if (i >= steps || transmittance < 0.03) break;
            vec3 pos = dir * t;
            float rPos = length(pos + vec3(0.0, R, 0.0));
            float hFrac = clamp((rPos - rIn) / (H_MAX - H_MIN), 0.0, 1.0);

            float d = cloudDensity(pos, hFrac, uCoverage, uTime, wantDetail);
            if (d > 0.008) {
              // Single directional sun-shadow sample (fast Beer-Powder silver linings!)
              vec3 lp = pos + s * 540.0;
              float lr = length(lp + vec3(0.0, R, 0.0));
              float lh = clamp((lr - rIn) / (H_MAX - H_MIN), 0.0, 1.0);
              float lightOD = cloudDensity(lp, lh, uCoverage, uTime, false) * 1.15;
              // Beer-Powder attenuation for crisp silver linings and deep undersides
              float beer = exp(-lightOD * 2.05);
              float powder = 1.0 - exp(-d * 4.2);
              float directLight = mix(beer, beer * (0.45 + 1.35 * powder * powderBoost), 0.70);

              float multiScatter = exp(-lightOD * 0.48) * 0.26;
              vec3 directCol = sunCol * (directLight * (0.85 + 1.4 * phase) + multiScatter);
              vec3 ambCol = mix(ambientBot, ambientTop, smoothstep(0.0, 0.78, hFrac));
              ambCol += vec3(0.38, 0.14, 0.05) * dusk * (1.0 - hFrac);

              vec3 sampleCol = directCol + ambCol;
              float sigma = d * dt * 0.0021;
              float stepTrans = exp(-sigma);
              accLight += transmittance * sampleCol * (1.0 - stepTrans);
              transmittance *= stepTrans;
            }
            t += dt;
          }

          // Blend clouds gracefully into atmospheric horizon haze
          float cloudFade = smoothstep(0.015, 0.14, dir.y);
          float distFade = exp(-max(0.0, tMin - 3800.0) * 0.000085);
          float finalAlpha = (1.0 - transmittance) * cloudFade * distFade;
          vec3 hazeCol = computeAtmosphere(normalize(vec3(dir.x, max(dir.y, 0.04), dir.z)), s, uOvercast, uNight);
          vec3 cloudFinal = accLight / max(0.001, 1.0 - transmittance);
          cloudFinal = mix(hazeCol, cloudFinal, distFade);

          skyCol = mix(skyCol, cloudFinal, clamp(finalAlpha, 0.0, 1.0));
        }

        gl_FragColor = vec4(skyCol, 1.0);
      }
    `,
  });
}

/**
 * Realistic Karadeniz (Black Sea) ocean shader:
 * - Multi-octave rotated Gerstner swells + crisp micro-ripples
 * - Real shoreline depth & animated coastal surf foam from baked offscreen height map
 * - Subsurface scattering through wave crests when backlit by the sun
 * - Exact shared sky + cloud Fresnel reflection
 * - Dual-lobe solar glitter path
 * - Seamless infinite horizon blend into atmospheric fog
 */
export function createOceanMaterial(skyUniforms, shoreBounds) {
  return new THREE.ShaderMaterial({
    transparent: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: skyUniforms.uSunDir,
      uCoverage: skyUniforms.uCoverage,
      uOvercast: skyUniforms.uOvercast,
      uNight: skyUniforms.uNight,
      uFogColor: { value: new THREE.Color('#b6d0e5') },
      uFogDensity: { value: 0.00105 },
      uWaveScale: { value: 1.0 },
      uShoreMap: { value: null },
      uHasShoreMap: { value: 0.0 },
      uShoreMin: { value: new THREE.Vector2(shoreBounds.minX, shoreBounds.minZ) },
      uShoreMax: { value: new THREE.Vector2(shoreBounds.maxX, shoreBounds.maxZ) },
      uReflMap: { value: null },
      uHasReflMap: { value: 0.0 },
      uReflMatrix: { value: new THREE.Matrix4() },
      uFastOcean: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uWaveScale;
      uniform sampler2D uShoreMap;
      uniform float uHasShoreMap;
      uniform vec2 uShoreMin;
      uniform vec2 uShoreMax;
      varying vec3 vWorldPos;
      varying float vCrest;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        // Sample shore mask so waves stay FLAT at coastlines, breakwaters & airport island (NEVER wash over land!)
        float shoreClamp = 1.0;
        if (uHasShoreMap > 0.5) {
          vec2 suv = (wp.xz - uShoreMin) / max(vec2(1.0), uShoreMax - uShoreMin);
          if (suv.x >= 0.0 && suv.x <= 1.0 && suv.y >= 0.0 && suv.y <= 1.0) {
            float wide = texture2D(uShoreMap, suv).g;
            shoreClamp = 1.0 - smoothstep(0.02, 0.35, wide);
          }
        }
        float dist = length(wp.xz - cameraPosition.xz);
        float nearFade = (1.0 - smoothstep(140.0, 520.0, dist)) * shoreClamp;
        float w1 = sin(wp.x * 0.14 + wp.z * 0.07 + uTime * 1.15);
        float w2 = sin(wp.x * -0.09 + wp.z * 0.19 + uTime * 0.92);
        // Gentle open-sea swell kept well below every coastal seawall & beach
        float disp = (w1 * 0.011 + w2 * 0.008) * uWaveScale * nearFade;
        wp.y += disp;
        vCrest = clamp((w1 * 0.5 + w2 * 0.5) * 0.5 + 0.5, 0.0, 1.0) * nearFade;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uCoverage;
      uniform float uOvercast;
      uniform float uNight;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uWaveScale;
      uniform sampler2D uShoreMap;
      uniform float uHasShoreMap;
      uniform vec2 uShoreMin;
      uniform vec2 uShoreMax;
      uniform sampler2D uReflMap;
      uniform float uHasReflMap;
      uniform mat4 uReflMatrix;
      uniform float uFastOcean;

      varying vec3 vWorldPos;
      varying float vCrest;

      ${ATMOSPHERE_GLSL}

      // Multi-octave rotated Gerstner swells + organic domain-warped ripples & capillary shimmer
      float gerstnerOctave(vec2 p, vec2 dir, float freq, float speed, float amp, float steep, float t) {
        float phase = dot(p, dir) * freq + t * speed;
        float s = sin(phase);
        // Subtle sharpened crest / broad trough profile matching Black Sea chop
        float shaped = s + steep * 0.28 * (s * s - 0.5);
        return shaped * amp;
      }

      float oceanHeight(vec2 p, float t, float midFade, float detailFade) {
        // Broad rotated Karadeniz swells (always active in full-quality mode)
        float h = gerstnerOctave(p, vec2(0.86, 0.51), 0.24, 1.05, 0.42, 0.72, t);
        h += gerstnerOctave(p, vec2(-0.55, 0.83), 0.37, 1.32, 0.28, 0.65, t);
        h += gerstnerOctave(p, vec2(0.32, -0.95), 0.68, 1.65, 0.16, 0.55, t);

        // Secondary rotated swell + medium domain-warped chop fading smoothly toward dist = 380
        if (midFade > 0.01) {
          h += gerstnerOctave(p, vec2(-0.91, -0.41), 1.08, 1.98, 0.095, 0.48, t) * midFade;
          float n1 = noise2(p * 0.28 + vec2(t * 0.32, -t * 0.19));
          h += (n1 - 0.5) * 0.58 * midFade;
        }

        // Fine sunlit capillary micro-ripples up close
        if (detailFade > 0.01) {
          float n2 = noise2(p * 0.66 + vec2(-t * 0.44, t * 0.37));
          float n3 = noise2(p * 1.92 + vec2(t * 0.88, t * 0.54));
          h += ((n2 - 0.5) * 0.32 + (n3 - 0.5) * 0.18) * detailFade;
        }
        return h * uWaveScale;
      }

      vec3 oceanNormal(vec2 p, float t, float dist) {
        float amp = mix(0.145, 0.06, smoothstep(80.0, 620.0, dist));
        if (uFastOcean > 0.5) {
          // Fast analytical swell normal + 1 coarse ripple sample (low quality / CPU GPU mode only)
          float w1 = cos(dot(p, vec2(0.86, 0.51)) * 0.24 + t * 1.05) * 0.1008;
          float w2 = cos(dot(p, vec2(-0.55, 0.83)) * 0.37 + t * 1.32) * 0.1036;
          float w3 = cos(dot(p, vec2(0.32, -0.95)) * 0.68 + t * 1.65) * 0.1088;
          float n1 = (noise2(p * 0.24 + vec2(t * 0.30, -t * 0.18)) - 0.5) * 0.22;
          float dhx = (w1 * 0.86 - w2 * 0.55 + w3 * 0.32 + n1) * uWaveScale;
          float dhz = (w1 * 0.51 + w2 * 0.83 - w3 * 0.95 - n1 * 0.7) * uWaveScale;
          float fastAmp = mix(0.11, 0.055, smoothstep(70.0, 620.0, dist));
          return normalize(vec3(-dhx * fastAmp, 1.0, -dhz * fastAmp));
        }

        // Full multi-octave rotated Gerstner + micro-ripple normal smoothly fading out to dist = 380.0
        float midFade = 1.0 - smoothstep(140.0, 380.0, dist);
        float detailFade = 1.0 - smoothstep(55.0, 380.0, dist);
        float eps = mix(0.12, 0.52, smoothstep(20.0, 380.0, dist));
        float invEpsAmp = amp / eps;
        float hC = oceanHeight(p, t, midFade, detailFade);
        float hX = oceanHeight(p + vec2(eps, 0.0), t, midFade, detailFade);
        float hZ = oceanHeight(p + vec2(0.0, eps), t, midFade, detailFade);
        return normalize(vec3((hC - hX) * invEpsAmp, 1.0, (hC - hZ) * invEpsAmp));
      }

      void main() {
        vec2 p = vWorldPos.xz;
        vec3 viewVec = cameraPosition - vWorldPos;
        float dist = length(viewVec);
        float invDist = 1.0 / max(0.001, dist);
        vec3 V = viewVec * invDist;
        vec3 L = normalize(uSunDir);

        // Seamless exact FogExp2 factor matching scene.fog (hoisted for fast distant early-out)
        float effFogDens = max(uFogDensity, mix(0.0014, 0.0032, uOvercast));
        float fd = dist * effFogDens;
        float fogAmt = clamp(1.0 - exp(-fd * fd), 0.0, 1.0);

        vec3 hazeDir = normalize(vec3(-viewVec.x, 0.02, -viewVec.z));
        vec3 horizonCol = computeAtmosphere(hazeDir, L, uOvercast, uNight);
        float fogBlend = clamp(uOvercast * 0.85 + uNight * 0.70 + smoothstep(0.008, 0.06, uFogDensity) * 0.95, 0.0, 1.0);
        vec3 targetFogCol = mix(horizonCol, uFogColor, fogBlend);

        // Early-out beyond dense horizon fog to skip normals, clouds, planar reflection & foam
        if (fogAmt > 0.96) {
          gl_FragColor = vec4(targetFogCol, 1.0);
          return;
        }

        float dusk = smoothstep(0.46, 0.06, clamp(L.y, -0.05, 1.0)) * (1.0 - uNight);
        float sunLift = 0.35 + 0.65 * clamp(L.y * 2.4, 0.0, 1.0);

        vec3 N = oceanNormal(p, uTime, dist);
        vec3 R = reflect(-V, N);
        R.y = max(R.y, 0.015);

        // Accurate Schlick Fresnel (water F0 = 0.02)
        float cosNV = max(dot(N, V), 0.0);
        float oneMinusCos = 1.0 - cosNV;
        float fresnel = 0.02 + 0.98 * pow(oneMinusCos, 4.4);

        // Baked coastal proximity mask (R = tight shoreline contact, G = wider shallow turquoise band)
        float shoreTight = 0.0;
        float shoreWide = 0.0;
        if (uHasShoreMap > 0.5) {
          vec2 shoreSpan = max(vec2(1.0), uShoreMax - uShoreMin);
          vec2 uv = (p - uShoreMin) / shoreSpan;
          if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) {
            vec2 sm = texture2D(uShoreMap, uv).rg;
            shoreTight = sm.r;
            shoreWide = sm.g;
          }
        }

        // Physical Beer-Lambert deep Karadeniz gradient (dark navy-teal -> emerald-cyan shallows)
        vec3 deepCol = mix(vec3(0.002, 0.019, 0.048), vec3(0.003, 0.011, 0.028), dusk);
        vec3 midCol = mix(vec3(0.005, 0.066, 0.114), vec3(0.007, 0.030, 0.058), dusk);
        vec3 shallowCol = mix(vec3(0.016, 0.162, 0.180), vec3(0.026, 0.092, 0.106), dusk);
        deepCol = mix(deepCol, vec3(0.012, 0.022, 0.030), uOvercast * 0.85);
        midCol = mix(midCol, vec3(0.026, 0.044, 0.054), uOvercast * 0.85);
        shallowCol = mix(shallowCol, vec3(0.052, 0.082, 0.092), uOvercast * 0.80);
        deepCol = mix(deepCol, vec3(0.001, 0.005, 0.014), uNight);
        midCol = mix(midCol, vec3(0.003, 0.012, 0.028), uNight);
        shallowCol = mix(shallowCol, vec3(0.008, 0.026, 0.040), uNight);

        float shallowBand = smoothstep(0.08, 0.76, shoreWide);
        vec3 waterBody = mix(deepCol, midCol, 0.22 + 0.38 * vCrest);
        waterBody = mix(waterBody, shallowCol, shallowBand * 0.70);

        // Backlit emerald-cyan wave-crest subsurface scattering (Beer-Lambert thin-crest glow)
        float sssFactor = pow(max(0.0, dot(V, -L + N * 0.45)), 3.0) * (0.28 + 0.72 * vCrest);
        float sssSide = pow(max(0.0, dot(N, L)), 1.6) * vCrest * 0.18;
        vec3 sssCol = mix(vec3(0.018, 0.28, 0.29), vec3(0.24, 0.21, 0.12), dusk);
        waterBody += sssCol * (sssFactor * 0.36 + sssSide) * (1.0 - uOvercast * 0.75) * (1.0 - uNight * 0.85);

        // Reflect the real Rayleigh/Mie sky + volumetric clouds out to dist < 520.0
        vec3 reflSky = computeAtmosphere(R, L, uOvercast, uNight);
        if (uFastOcean < 0.5 && dist < 520.0) {
          float cloudFadeDist = 1.0 - smoothstep(380.0, 520.0, dist);
          vec3 cloudRefl = sampleFastClouds(R, L, uCoverage, uTime, uOvercast, uNight, reflSky);
          reflSky = mix(reflSky, cloudRefl, cloudFadeDist);
        }

        // REAL-TIME PLANAR MIRROR REFLECTION of 3D coastline/mountain/city geometry (alpha-feathered!)
        // Un-premultiply RGB by alpha to eliminate dark bilinear silhouette halos, and attenuate near fog/horizon!
        if (uHasReflMap > 0.5 && fogAmt < 0.94) {
          vec4 reflClip = uReflMatrix * vec4(vWorldPos, 1.0);
          if (reflClip.w > 0.001) {
            vec2 baseRuv = (reflClip.xy / reflClip.w) * 0.5 + 0.5;
            float inScreen = smoothstep(0.0, 0.045, min(min(baseRuv.x, 1.0 - baseRuv.x), min(baseRuv.y, 1.0 - baseRuv.y)));
            if (inScreen > 0.001) {
              vec2 rippleOff = N.xz * mix(0.014, 0.003, smoothstep(12.0, 180.0, dist));
              vec2 ruv = clamp(baseRuv + rippleOff, vec2(0.002), vec2(0.998));
              // Sample center + check neighbor alpha so wave ripples NEVER pull a dark edge across silhouettes!
              vec4 realRefl = texture2D(uReflMap, ruv);
              vec4 reflBase = texture2D(uReflMap, clamp(baseRuv, vec2(0.002), vec2(0.998)));
              float a = min(realRefl.a, reflBase.a + 0.15);
              if (a > 0.08) {
                vec3 unpremul = realRefl.rgb / max(realRefl.a, 0.08);
                // Softly blend distant terrain reflections toward exact scene fog so ZERO ridge seam can appear
                float edgeFeather = smoothstep(0.18, 0.92, a);
                float reflFade = edgeFeather * inScreen * (1.0 - fogAmt * 0.85) * 0.86;
                reflSky = mix(reflSky, unpremul, clamp(reflFade, 0.0, 0.88));
              }
            }
          }
        }

        // Balanced crisp Fresnel reflection (rich dark Karadeniz body + vivid hill/cloud mirror)
        float reflStr = clamp(0.15 + fresnel * 0.70, 0.0, 0.85);
        vec3 col = mix(waterBody, reflSky * 0.80, reflStr);

        // Dual-lobe solar specular sparkle (broad sheen + sharp diamond glints)
        vec3 H = normalize(L + V);
        float ndh = max(dot(N, H), 0.0);
        vec3 sunCol = mix(vec3(1.0, 0.95, 0.86), vec3(1.28, 0.56, 0.22), dusk);
        sunCol = mix(sunCol, vec3(0.58, 0.74, 1.0) * 0.44, uNight);
        float specBroad = pow(ndh, 58.0) * 0.20;
        float specSharp = pow(ndh, 480.0) * 2.8;
        float specSparkle = pow(ndh, 1320.0) * 5.6;
        col += sunCol * (specBroad + specSharp + specSparkle) * sunLift * (1.0 - uOvercast * 0.90);

        // Subtle, clean lacy foam strictly in the water right along real shorelines (never washing onto beaches!)
        if (uHasShoreMap > 0.5 && shoreTight > 0.12 && shoreTight < 0.78) {
          float foamNoise = fbm2(p * 0.85 + vec2(uTime * 0.18, -uTime * 0.14));
          float foamFine = noise2(p * 3.4 - vec2(uTime * 0.35, uTime * 0.28));
          float contact = smoothstep(0.45, 0.72, shoreTight + (foamNoise - 0.5) * 0.14) * (1.0 - smoothstep(0.70, 0.78, shoreTight));
          float surfWave = sin(shoreTight * 22.0 - uTime * 1.65 + foamNoise * 3.2);
          float surfBand = smoothstep(0.76, 0.97, surfWave) * smoothstep(0.16, 0.44, shoreTight) * (1.0 - smoothstep(0.56, 0.74, shoreTight));
          float foamMask = clamp((contact * 0.48 + surfBand * 0.28) * (0.4 + 0.6 * foamFine), 0.0, 0.55);
          vec3 foamCol = mix(vec3(0.86, 0.93, 0.96), vec3(0.94, 0.78, 0.66), dusk * 0.58);
          foamCol = mix(foamCol, vec3(0.62, 0.67, 0.70), uOvercast * 0.75);
          foamCol = mix(foamCol, vec3(0.24, 0.31, 0.40), uNight * 0.85);
          col = mix(col, foamCol, foamMask);
        }

        // Wind-reactive open-sea whitecaps smoothly fading out to dist = 320.0
        if (uWaveScale > 0.85 && uFastOcean < 0.5 && dist < 320.0) {
          float capNoise = fbm2(p * 0.55 + vec2(uTime * 0.35, uTime * 0.14));
          float cap = smoothstep(0.76, 0.93, vCrest * 0.62 + capNoise * 0.58) * (uWaveScale - 0.75) * 0.44;
          cap *= (1.0 - smoothstep(140.0, 320.0, dist));
          vec3 capCol = mix(vec3(0.86, 0.93, 0.96), vec3(0.92, 0.80, 0.72), dusk * 0.45);
          capCol = mix(capCol, vec3(0.62, 0.67, 0.70), uOvercast * 0.72);
          capCol = mix(capCol, vec3(0.22, 0.29, 0.38), uNight * 0.82);
          col = mix(col, capCol, clamp(cap, 0.0, 0.38));
        }

        // Seamless aerial perspective melting the vast ocean into the EXACT scene fog & horizon sky color
        col = mix(col, targetFogCol, fogAmt);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Generates a blurred coastal proximity mask from all land/seawall/airport meshes
 * using a single top-down orthographic render at load time.
 * Result R channel = 1.0 right against shoreline/rocks, smoothly fading to 0.0 out at sea.
 */
export function buildShoreMaskTexture(renderer, root, bounds, size = 512) {
  const { minX, maxX, minZ, maxZ } = bounds;
  const width = maxX - minX;
  const depth = maxZ - minZ;

  // Render ONLY DRY land above sea level (world Y > 0.018) so underwater seabed NEVER triggers foam!
  const landScene = new THREE.Scene();
  landScene.background = new THREE.Color(0x000000);
  const dryLandMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: `
      varying float vWorldY;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldY = wp.y;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying float vWorldY;
      void main() {
        if (vWorldY < 0.008) discard;
        gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0);
      }
    `,
  });

  const landCandidates = [];
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const bn = (obj.name || '').replace(/\.?\d+$/, '');
    if (bn === 'Black_Sea') return;
    if (
      bn.includes('Terrain') ||
      bn.includes('Coastal_Fill') ||
      bn.includes('Seawall') ||
      bn.includes('Armor') ||
      bn.includes('Island') ||
      bn.includes('Causeway') ||
      bn.includes('InnerFill') ||
      bn.includes('Runway') ||
      bn.includes('Apron') ||
      bn.includes('AccessRoad') ||
      bn.includes('Gravel') ||
      bn.includes('Landside') ||
      bn.includes('AppPier')
    ) {
      const clone = new THREE.Mesh(obj.geometry, dryLandMat);
      obj.updateWorldMatrix(true, false);
      clone.applyMatrix4(obj.matrixWorld);
      landScene.add(clone);
      landCandidates.push(clone);
    }
  });

  if (landCandidates.length === 0) return null;

  const orthoCam = new THREE.OrthographicCamera(
    -width / 2, width / 2,
    depth / 2, -depth / 2,
    -100, 100
  );
  orthoCam.position.set((minX + maxX) / 2, 40, (minZ + maxZ) / 2);
  orthoCam.lookAt((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  orthoCam.up.set(0, 0, -1);
  orthoCam.updateMatrixWorld();

  const rtRaw = new THREE.WebGLRenderTarget(size, size, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  });
  const rtTight = new THREE.WebGLRenderTarget(size, size, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  });
  const rtWide = new THREE.WebGLRenderTarget(size, size, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  });
  const rtTmp = new THREE.WebGLRenderTarget(size, size, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  });

  const prevRT = renderer.getRenderTarget();
  const prevShadow = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  renderer.setRenderTarget(rtRaw);
  renderer.clear();
  renderer.render(landScene, orthoCam);

  // Separable Gaussian blur helper
  const blurScene = new THREE.Scene();
  const blurCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blurMat = new THREE.ShaderMaterial({
    uniforms: {
      tInput: { value: rtRaw.texture },
      uStep: { value: new THREE.Vector2(1 / size, 0) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: `
      uniform sampler2D tInput;
      uniform vec2 uStep;
      varying vec2 vUv;
      void main() {
        float sum = texture2D(tInput, vUv).r * 0.22;
        sum += (texture2D(tInput, vUv + uStep * 1.3).r + texture2D(tInput, vUv - uStep * 1.3).r) * 0.19;
        sum += (texture2D(tInput, vUv + uStep * 2.8).r + texture2D(tInput, vUv - uStep * 2.8).r) * 0.12;
        sum += (texture2D(tInput, vUv + uStep * 4.6).r + texture2D(tInput, vUv - uStep * 4.6).r) * 0.08;
        gl_FragColor = vec4(sum, sum, sum, 1.0);
      }
    `,
  });
  blurScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMat));

  // Pass 1: Tight shoreline blur for crisp coastal foam (stored in R channel)
  blurMat.uniforms.tInput.value = rtRaw.texture;
  blurMat.uniforms.uStep.value.set(0.55 / size, 0);
  renderer.setRenderTarget(rtTmp);
  renderer.render(blurScene, blurCam);

  blurMat.uniforms.tInput.value = rtTmp.texture;
  blurMat.uniforms.uStep.value.set(0, 0.55 / size);
  renderer.setRenderTarget(rtTight);
  renderer.render(blurScene, blurCam);

  // Pass 2: Wider blur for shallow turquoise coastal water (stored in G channel)
  blurMat.uniforms.tInput.value = rtTight.texture;
  blurMat.uniforms.uStep.value.set(1.6 / size, 0);
  renderer.setRenderTarget(rtTmp);
  renderer.render(blurScene, blurCam);

  blurMat.uniforms.tInput.value = rtTmp.texture;
  blurMat.uniforms.uStep.value.set(0, 1.6 / size);
  renderer.setRenderTarget(rtWide);
  renderer.render(blurScene, blurCam);

  // Pack (R = tight shoreline foam mask, G = wide shallow turquoise mask) with Y flip matched to world +Z
  const outScene = new THREE.Scene();
  const copyMat = new THREE.ShaderMaterial({
    uniforms: {
      tTight: { value: rtTight.texture },
      tWide: { value: rtWide.texture },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: `
      uniform sampler2D tTight;
      uniform sampler2D tWide;
      varying vec2 vUv;
      void main() {
        vec2 fuv = vec2(vUv.x, 1.0 - vUv.y);
        float tight = clamp(texture2D(tTight, fuv).r * 1.15, 0.0, 1.0);
        float wide = clamp(texture2D(tWide, fuv).r * 1.35, 0.0, 1.0);
        gl_FragColor = vec4(tight, wide, 0.0, 1.0);
      }
    `,
  });
  outScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMat));
  renderer.setRenderTarget(rtTmp);
  renderer.render(outScene, blurCam);

  renderer.setRenderTarget(prevRT);
  renderer.shadowMap.enabled = prevShadow;

  dryLandMat.dispose();
  blurMat.dispose();
  copyMat.dispose();
  rtRaw.dispose();
  rtTight.dispose();
  rtWide.dispose();

  return { texture: rtTmp.texture, dispose: () => rtTmp.dispose() };
}
