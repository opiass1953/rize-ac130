// Gritty, Realistic Combat-Footage Procedural Web Audio Engine
// - Zero cartoon oscillators/lasers: built from filtered brown/pink noise, real impulse convolution reverb,
//   analog soft-clipping microphone saturation, and authentic mechanical noise transients.
const AUDIO_STORAGE_KEY = 'rize_audio_settings_v1';
const DEFAULT_AUDIO_SETTINGS = {
  master: 1.0,
  engine: 1.0,
  weapons: 1.0,
  ambience: 1.0,
  sfx: 1.0,
  muted: false,
};

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.reverb = null;
    this.shaper = null;
    this.buses = { weapons: null, engine: null, ambience: null, sfx: null };
    this.engineGain = null;
    this.oceanGain = null;
    this.oceanSwellLP = null;
    this.oceanSurfBP = null;
    this.rainGain = null;
    this.rainLP = null;
    this.rainShimmerGain = null;
    this.windGain = null;
    this.windBP = null;
    this.propOscs = [];
    this.propLfo = null;
    this.pinkBuf = null;
    this.brownBuf = null;
    this.whiteBuf = null;
    this.settings = { ...DEFAULT_AUDIO_SETTINGS };
    try {
      const saved = JSON.parse(localStorage.getItem(AUDIO_STORAGE_KEY) || 'null');
      if (saved && typeof saved === 'object') {
        for (const k of ['master', 'engine', 'weapons', 'ambience', 'sfx']) {
          if (typeof saved[k] === 'number' && Number.isFinite(saved[k])) {
            this.settings[k] = Math.max(0, Math.min(1, saved[k]));
          }
        }
        if (typeof saved.muted === 'boolean') this.settings.muted = saved.muted;
      }
    } catch {}
    this.muted = this.settings.muted;
    this.lastHeartbeat = 0;
    this.lastBreath = 0;
  }

  saveSettings() {
    try { localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(this.settings)); } catch {}
  }

  getSettings() {
    return { ...this.settings };
  }

  bus(name) {
    return this.buses[name] || this.master;
  }

  applyVolumes(immediate = false) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const targetMaster = this.muted ? 0 : this.settings.master * 0.62;
    if (immediate) this.master.gain.value = targetMaster;
    else this.master.gain.setTargetAtTime(targetMaster, t, 0.03);
    for (const k of ['weapons', 'engine', 'ambience', 'sfx']) {
      const node = this.buses[k];
      if (!node) continue;
      const v = Math.max(0, Math.min(1, this.settings[k]));
      if (immediate) node.gain.value = v;
      else node.gain.setTargetAtTime(v, t, 0.03);
    }
  }

  setVolume(key, value) {
    if (!(key in DEFAULT_AUDIO_SETTINGS) || key === 'muted') return;
    this.settings[key] = Math.max(0, Math.min(1, Number(value) || 0));
    this.saveSettings();
    this.applyVolumes(false);
  }

  resetSettings() {
    this.settings = { ...DEFAULT_AUDIO_SETTINGS };
    this.muted = false;
    this.saveSettings();
    this.applyVolumes(false);
    return this.getSettings();
  }

  createSaturationCurve(amount = 18) {
    const n = 512;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  createUrbanImpulse(ctx, dur = 2.4, decay = 2.8) {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay);
        // Add subtle urban slapback reflections from Rize's hills & plaza walls
        const slap = (i > ctx.sampleRate * 0.14 && i < ctx.sampleRate * 0.17) ? 1.55
                   : (i > ctx.sampleRate * 0.36 && i < ctx.sampleRate * 0.39) ? 1.25 : 1.0;
        d[i] = (Math.random() * 2 - 1) * env * slap * 0.45;
      }
    }
    return buf;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();

    // Master broadcast limiter chain: Dry + Open-Air Reverb -> Analog Mic Saturation -> Compressor
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.62;

    this.shaper = this.ctx.createWaveShaper();
    this.shaper.curve = this.createSaturationCurve(14);
    this.shaper.oversample = '2x';

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 12;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;

    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = this.createUrbanImpulse(this.ctx, 1.25, 3.0);
    this.reverbGain = this.ctx.createGain();
    this.reverbGain.gain.value = 0.28;

    this.master.connect(this.shaper);
    this.master.connect(this.reverb);
    this.reverb.connect(this.reverbGain);
    this.reverbGain.connect(this.shaper);
    this.shaper.connect(comp);
    comp.connect(this.ctx.destination);

    // Dedicated category GainNode buses for live mixer settings
    for (const k of ['weapons', 'engine', 'ambience', 'sfx']) {
      const g = this.ctx.createGain();
      g.gain.value = this.settings[k];
      g.connect(this.master);
      this.buses[k] = g;
    }
    this.applyVolumes(true);

    // Pre-generate 3s White, Pink & Brown noise buffers
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 3.0);
    this.whiteBuf = this.ctx.createBuffer(1, len, sr);
    this.pinkBuf = this.ctx.createBuffer(1, len, sr);
    this.brownBuf = this.ctx.createBuffer(1, len, sr);
    const wd = this.whiteBuf.getChannelData(0);
    const pd = this.pinkBuf.getChannelData(0);
    const bd = this.brownBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, lastB = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      wd[i] = w;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      pd[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.14) * 1.6));
      lastB = (lastB + 0.022 * w) / 1.022;
      bd[i] = Math.max(-1, Math.min(1, lastB * 3.6));
    }

    // Authentic low-rumbling C-130 Hercules 4x T56 turboprop airflow (NO buzzy synth sawtooth!)
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    const engLP = this.ctx.createBiquadFilter();
    engLP.type = 'lowpass';
    engLP.frequency.value = 210;
    engLP.Q.value = 0.7;

    const brownLoop = this.ctx.createBufferSource();
    brownLoop.buffer = this.brownBuf;
    brownLoop.loop = true;
    const airG = this.ctx.createGain();
    airG.gain.value = 0.75;
    brownLoop.connect(airG);
    airG.connect(engLP);
    brownLoop.start();

    // Subtle deep warm turbine hum underneath airflow
    this.propOscs = [];
    [51.2, 52.1, 102.4].forEach((f, idx) => {
      const o = this.ctx.createOscillator();
      o.type = idx < 2 ? 'triangle' : 'sine';
      o.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.value = idx < 2 ? 0.11 : 0.05;
      o.connect(g);
      g.connect(engLP);
      o.start();
      this.propOscs.push({ osc: o, base: f });
    });

    const beatGain = this.ctx.createGain();
    beatGain.gain.value = 0.85;
    this.propLfo = this.ctx.createOscillator();
    this.propLfo.type = 'sine';
    this.propLfo.frequency.value = 4.4;
    const lfoD = this.ctx.createGain();
    lfoD.gain.value = 0.18;
    this.propLfo.connect(lfoD);
    lfoD.connect(beatGain.gain);
    this.propLfo.start();

    engLP.connect(beatGain);
    beatGain.connect(this.engineGain);
    this.engineGain.connect(this.bus('engine'));

    // Gentle, realistic Karadeniz (Black Sea) coastal wave soundscape (ZERO harsh hiss!)
    // Layer 1: Deep rolling swell (slow brown noise with ~9.5s ocean surge LFO)
    this.oceanGain = this.ctx.createGain();
    this.oceanGain.gain.value = 0.0;

    const swellSrc = this.ctx.createBufferSource();
    swellSrc.buffer = this.brownBuf;
    swellSrc.loop = true;
    this.oceanSwellLP = this.ctx.createBiquadFilter();
    this.oceanSwellLP.type = 'lowpass';
    this.oceanSwellLP.frequency.value = 210;
    this.oceanSwellLP.Q.value = 0.65;
    const swellGain = this.ctx.createGain();
    swellGain.gain.value = 0.42;

    const swellLfo = this.ctx.createOscillator();
    swellLfo.type = 'sine';
    swellLfo.frequency.value = 0.11; // ~9s realistic Black Sea wave period
    const swellAmp = this.ctx.createGain();
    swellAmp.gain.value = 0.24;
    const swellFreqMod = this.ctx.createGain();
    swellFreqMod.gain.value = 115;
    swellLfo.connect(swellAmp);
    swellAmp.connect(swellGain.gain);
    swellLfo.connect(swellFreqMod);
    swellFreqMod.connect(this.oceanSwellLP.frequency);
    swellLfo.start();
    swellSrc.connect(this.oceanSwellLP);
    this.oceanSwellLP.connect(swellGain);
    swellGain.connect(this.oceanGain);
    swellSrc.start(0, 0.3);

    // Layer 2: Soft receding surf & pebbles wash (offset ~5.6s LFO cycle)
    const surfSrc = this.ctx.createBufferSource();
    surfSrc.buffer = this.pinkBuf;
    surfSrc.loop = true;
    this.oceanSurfBP = this.ctx.createBiquadFilter();
    this.oceanSurfBP.type = 'bandpass';
    this.oceanSurfBP.frequency.value = 620;
    this.oceanSurfBP.Q.value = 0.55;
    const surfGain = this.ctx.createGain();
    surfGain.gain.value = 0.09;

    const surfLfo = this.ctx.createOscillator();
    surfLfo.type = 'sine';
    surfLfo.frequency.value = 0.18;
    const surfAmp = this.ctx.createGain();
    surfAmp.gain.value = 0.065;
    const surfFreqMod = this.ctx.createGain();
    surfFreqMod.gain.value = 310;
    surfLfo.connect(surfAmp);
    surfAmp.connect(surfGain.gain);
    surfLfo.connect(surfFreqMod);
    surfFreqMod.connect(this.oceanSurfBP.frequency);
    surfLfo.start();
    surfSrc.connect(this.oceanSurfBP);
    this.oceanSurfBP.connect(surfGain);
    surfGain.connect(this.oceanGain);
    surfSrc.start(0, 1.1);

    // Layer 3: Subtle airy coastal breeze whisper
    const breezeSrc = this.ctx.createBufferSource();
    breezeSrc.buffer = this.pinkBuf;
    breezeSrc.loop = true;
    const breezeHP = this.ctx.createBiquadFilter();
    breezeHP.type = 'highpass';
    breezeHP.frequency.value = 920;
    const breezeGain = this.ctx.createGain();
    breezeGain.gain.value = 0.025;
    breezeSrc.connect(breezeHP);
    breezeHP.connect(breezeGain);
    breezeGain.connect(this.oceanGain);
    breezeSrc.start(0, 0.7);

    this.oceanGain.connect(this.bus('ambience'));

    // Crisp, airy, ZERO-bass-fatigue Karadeniz rain soundscape (no muddy subwoofer drone!)
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0;

    // Layer 1: Light mid-high rain sheet (pink noise cleanly highpassed at 1150 Hz -> zero ear-drumming bass!)
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.pinkBuf;
    rainSrc.loop = true;
    const rainHP = this.ctx.createBiquadFilter();
    rainHP.type = 'highpass';
    rainHP.frequency.value = 1150;
    this.rainLP = this.ctx.createBiquadFilter();
    this.rainLP.type = 'lowpass';
    this.rainLP.frequency.value = 4600;
    const rainBody = this.ctx.createGain();
    rainBody.gain.value = 0.14;
    rainSrc.connect(rainHP);
    rainHP.connect(this.rainLP);
    this.rainLP.connect(rainBody);
    rainBody.connect(this.rainGain);
    rainSrc.start(0, 0.4);

    // Layer 2: Delicate fine droplet shimmer (window/leaf patter)
    const shimSrc = this.ctx.createBufferSource();
    shimSrc.buffer = this.whiteBuf || this.pinkBuf;
    shimSrc.loop = true;
    const shimBP = this.ctx.createBiquadFilter();
    shimBP.type = 'bandpass';
    shimBP.frequency.value = 3900;
    shimBP.Q.value = 0.9;
    this.rainShimmerGain = this.ctx.createGain();
    this.rainShimmerGain.gain.value = 0.025;
    shimSrc.connect(shimBP);
    shimBP.connect(this.rainShimmerGain);
    this.rainShimmerGain.connect(this.rainGain);
    shimSrc.start(0, 0.9);

    this.rainGain.connect(this.bus('ambience'));

    // Eerie Karadeniz storm wind soundscape (soft modulated whistle, zero harshness!)
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.0;
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.pinkBuf;
    windSrc.loop = true;
    this.windBP = this.ctx.createBiquadFilter();
    this.windBP.type = 'bandpass';
    this.windBP.frequency.value = 540;
    this.windBP.Q.value = 2.6;
    const windLfo = this.ctx.createOscillator();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.14;
    const windMod = this.ctx.createGain();
    windMod.gain.value = 210;
    windLfo.connect(windMod);
    windMod.connect(this.windBP.frequency);
    windLfo.start();
    const windBody = this.ctx.createGain();
    windBody.gain.value = 0.22;
    windSrc.connect(this.windBP);
    this.windBP.connect(windBody);
    windBody.connect(this.windGain);
    windSrc.start(0, 1.5);
    this.windGain.connect(this.bus('ambience'));
  }

  setRainLevel(level, indoors = false) {
    if (!this.rainGain || !this.ctx) return;
    const c = Math.max(0, Math.min(1, level));
    const t = this.ctx.currentTime;
    const vol = c * (indoors ? 0.36 : 0.78);
    this.rainGain.gain.setTargetAtTime(vol, t, 0.35);
    if (this.rainLP) {
      this.rainLP.frequency.setTargetAtTime(indoors ? 1850 : 4800, t, 0.35);
    }
    if (this.rainShimmerGain) {
      this.rainShimmerGain.gain.setTargetAtTime(indoors ? 0.0 : 0.025, t, 0.35);
    }
  }

  setWindLevel(level, indoors = false) {
    if (!this.windGain || !this.ctx) return;
    const c = Math.max(0, Math.min(1, level));
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(c * (indoors ? 0.28 : 0.82), t, 0.45);
    if (this.windBP) {
      this.windBP.Q.setTargetAtTime(indoors ? 1.4 : 2.8, t, 0.45);
    }
  }

  setOceanLevel(level) {
    if (!this.oceanGain || !this.ctx) return;
    const c = Math.max(0, Math.min(1, level));
    const t = this.ctx.currentTime;
    this.oceanGain.gain.setTargetAtTime(c * 0.46, t, 0.35);
    if (this.oceanSurfBP) {
      this.oceanSurfBP.frequency.setTargetAtTime(480 + c * 320, t, 0.4);
    }
  }

  setMuted(m) {
    this.muted = Boolean(m);
    this.settings.muted = this.muted;
    this.saveSettings();
    this.applyVolumes(false);
  }

  setEngineLevel(level) {
    if (!this.engineGain || !this.ctx) return;
    const c = Math.max(0, Math.min(1.25, level));
    const t = this.ctx.currentTime;
    // Powerful heavy four-turboprop chest rumble when orbiting over downtown Rize!
    this.engineGain.gain.setTargetAtTime(c * 0.56, t, 0.22);
    for (const p of this.propOscs) {
      p.osc.frequency.setTargetAtTime(p.base * (0.94 + c * 0.14), t, 0.22);
    }
    this.propLfo.frequency.setTargetAtTime(3.6 + c * 2.2, t, 0.22);
  }

  // Raw, non-cartoony 30mm GAU-23/A autocannon: crisp supersonic muzzle crack + tight chest punch!
  play30mm() {
    if (!this.ctx || this.muted || !this.pinkBuf) return;
    const t = this.ctx.currentTime;

    // 1. Sharp ballistic crack (short white noise transient)
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.whiteBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 650;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3600, t);
    lp.frequency.exponentialRampToValueAtTime(520, t + 0.065);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.42, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    crack.connect(hp); hp.connect(lp); lp.connect(cg); cg.connect(this.bus('weapons'));
    crack.start(t, Math.random() * 1.2, 0.08);

    // 2. Heavy cannon body thud (low-passed brown noise — ZERO musical tone!)
    const body = this.ctx.createBufferSource();
    body.buffer = this.brownBuf;
    const blp = this.ctx.createBiquadFilter();
    blp.type = 'lowpass';
    blp.frequency.setValueAtTime(280, t);
    blp.frequency.exponentialRampToValueAtTime(65, t + 0.12);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(0.68, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    body.connect(blp); blp.connect(bg); bg.connect(this.bus('weapons'));
    body.start(t, Math.random() * 1.2, 0.14);
  }

  // Raw, real-world M102 105mm Howitzer: massive filtered concussive boom + heavy bolt clank!
  play105mm() {
    if (!this.ctx || this.muted || !this.brownBuf) return;
    const t = this.ctx.currentTime;

    // 1. Sub-pressure shockwave punch (brown noise burst < 170Hz — feels like real footage mic clip!)
    const boom = this.ctx.createBufferSource();
    boom.buffer = this.brownBuf;
    const lp1 = this.ctx.createBiquadFilter();
    lp1.type = 'lowpass';
    lp1.frequency.setValueAtTime(220, t);
    lp1.frequency.exponentialRampToValueAtTime(38, t + 0.65);
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(1.15, t);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
    boom.connect(lp1); lp1.connect(g1); g1.connect(this.bus('weapons'));
    boom.start(t, Math.random() * 0.8, 0.75);

    // 2. Crisp concussive muzzle snap
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.whiteBuf;
    const sbp = this.ctx.createBiquadFilter();
    sbp.type = 'bandpass';
    sbp.frequency.setValueAtTime(1450, t);
    sbp.frequency.exponentialRampToValueAtTime(240, t + 0.22);
    sbp.Q.value = 0.75;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.68, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    snap.connect(sbp); sbp.connect(sg); sg.connect(this.bus('weapons'));
    snap.start(t, Math.random() * 1.0, 0.26);

    // 3. Natural air-rush Doppler tail (filtered pink noise, NO cartoon sine screech!)
    const rush = this.ctx.createBufferSource();
    rush.buffer = this.pinkBuf;
    const rbp = this.ctx.createBiquadFilter();
    rbp.type = 'bandpass';
    rbp.frequency.setValueAtTime(1350, t + 0.06);
    rbp.frequency.exponentialRampToValueAtTime(260, t + 0.78);
    rbp.Q.value = 2.6;
    const rg = this.ctx.createGain();
    rg.gain.setValueAtTime(0.001, t + 0.06);
    rg.gain.linearRampToValueAtTime(0.18, t + 0.20);
    rg.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
    rush.connect(rbp); rbp.connect(rg); rg.connect(this.bus('weapons'));
    rush.start(t + 0.06, Math.random() * 0.8, 0.88);

    // 4. Realistic metallic breech block reload clicks (tight filtered noise bursts — NOT oscillators!)
    [0.95, 1.08, 1.16].forEach((delay, idx) => {
      const ck = this.ctx.createBufferSource();
      ck.buffer = this.whiteBuf;
      const cbp = this.ctx.createBiquadFilter();
      cbp.type = 'bandpass';
      cbp.frequency.value = idx === 1 ? 1850 : 980;
      cbp.Q.value = 3.2;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(idx === 1 ? 0.14 : 0.09, t + delay);
      cg.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.045);
      ck.connect(cbp); cbp.connect(cg); cg.connect(this.bus('weapons'));
      ck.start(t + delay, Math.random(), 0.055);
    });
  }

  // Incoming air-tearing shell rush for survivors (filtered noise, NO cartoon whistle!)
  playShellWhistle(dur = 0.42, heavy = true) {
    if (!this.ctx || this.muted || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(heavy ? 1280 : 1850, t);
    bp.frequency.exponentialRampToValueAtTime(heavy ? 240 : 480, t + dur);
    bp.Q.value = 3.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(heavy ? 0.24 : 0.10, t + dur * 0.78);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(bp); bp.connect(g); g.connect(this.bus('weapons'));
    s.start(t, Math.random(), dur + 0.04);
  }

  // Realistic urban blast detonation: pressure crack + rolling thunder + granular rock/glass debris!
  playExplosion(power = 1.0) {
    if (!this.ctx || this.muted || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const dur = 0.75 + power * 1.15;

    // 1. Instant overpressure crack
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.whiteBuf;
    const clp = this.ctx.createBiquadFilter();
    clp.type = 'lowpass';
    clp.frequency.setValueAtTime(3200, t);
    clp.frequency.exponentialRampToValueAtTime(280, t + 0.12);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(Math.min(0.9, 0.50 * power), t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    crack.connect(clp); clp.connect(cg); cg.connect(this.bus('weapons'));
    crack.start(t, Math.random(), 0.16);

    // 2. Deep rolling ground shock thunder
    const thunder = this.ctx.createBufferSource();
    thunder.buffer = this.brownBuf;
    const tlp = this.ctx.createBiquadFilter();
    tlp.type = 'lowpass';
    tlp.frequency.setValueAtTime(340 * (0.7 + power * 0.3), t);
    tlp.frequency.exponentialRampToValueAtTime(32, t + dur);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(Math.min(1.2, 0.72 * power), t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + dur);
    thunder.connect(tlp); tlp.connect(tg); tg.connect(this.bus('weapons'));
    thunder.start(t, Math.random() * 0.8, dur + 0.05);

    // 3. Organic granular falling bricks, glass & concrete dust rain (capped at 4 for crisp 60 FPS!)
    if (power > 0.7) {
      const burstCount = Math.min(4, Math.floor(power * 3));
      for (let i = 0; i < burstCount; i++) {
        const dtOff = 0.18 + Math.random() * 1.45;
        const db = this.ctx.createBufferSource();
        db.buffer = this.whiteBuf;
        const dbp = this.ctx.createBiquadFilter();
        dbp.type = 'bandpass';
        dbp.frequency.value = 600 + Math.random() * 2400;
        dbp.Q.value = 2.0;
        const dg = this.ctx.createGain();
        const peak = 0.045 + Math.random() * 0.065;
        dg.gain.setValueAtTime(peak, t + dtOff);
        dg.gain.exponentialRampToValueAtTime(0.001, t + dtOff + 0.04 + Math.random() * 0.09);
        db.connect(dbp); dbp.connect(dg); dg.connect(this.bus('weapons'));
        db.start(t + dtOff, Math.random(), 0.14);
      }
    }
  }

  playTinnitus(intensity = 0.5) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.value = 3400;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.042 * Math.min(1, intensity), t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 2.0);
    o.connect(g); g.connect(this.bus('sfx'));
    o.start(t); o.stop(t + 2.1);
  }

  playHeartbeat(intensity = 0.5) {
    if (!this.ctx || this.muted || intensity < 0.22) return;
    const now = this.ctx.currentTime;
    const interval = 0.95 - intensity * 0.42;
    if (now - this.lastHeartbeat < interval) return;
    this.lastHeartbeat = now;
    [0, 0.18].forEach((offset, i) => {
      const s = this.ctx.createBufferSource();
      s.buffer = this.brownBuf;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = i === 0 ? 95 : 75;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime((i === 0 ? 0.55 : 0.36) * intensity, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
      s.connect(lp); lp.connect(g); g.connect(this.bus('sfx'));
      s.start(now + offset, Math.random(), 0.14);
    });
  }

  playRoleSting() {
    if (!this.ctx || this.muted || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.brownBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(85, t + 1.4);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    s.connect(lp); lp.connect(g); g.connect(this.bus('sfx'));
    s.start(t, 0, 1.55);
  }

  playKillConfirm() {
    if (!this.ctx || this.muted || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    // Crisp tactical radio pip
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.value = 1120;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    o.connect(g); g.connect(this.bus('sfx'));
    o.start(t); o.stop(t + 0.10);
  }

  playDamageHit() {
    if (!this.ctx || this.muted || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.brownBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 180;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    s.connect(lp); lp.connect(g); g.connect(this.bus('sfx'));
    s.start(t, Math.random(), 0.18);
  }

  playClick() {
    if (!this.ctx || this.muted || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.whiteBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1600; bp.Q.value = 2.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    s.connect(bp); bp.connect(g); g.connect(this.bus('sfx'));
    s.start(t, Math.random(), 0.035);
  }

  // Subtle realistic granite/marble/carpet/asphalt/grass footstep synced to survivor stride
  playFootstep(sprint = false, crouch = false, surface = 'granite') {
    if (!this.ctx || this.muted || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const baseFreq = surface === 'carpet' ? 190 : (surface === 'grass' ? 260 : (surface === 'marble' ? 520 : (surface === 'asphalt' ? 390 : 340)));
    bp.frequency.value = baseFreq + Math.random() * 120;
    bp.Q.value = surface === 'marble' ? 2.1 : (surface === 'carpet' ? 0.9 : 1.4);
    const g = this.ctx.createGain();
    const surfMul = surface === 'carpet' ? 0.55 : (surface === 'marble' ? 1.15 : 1.0);
    const vol = (crouch ? 0.025 : (sprint ? 0.085 : 0.052)) * surfMul;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (surface === 'carpet' ? 0.048 : 0.058));
    s.connect(bp); bp.connect(g); g.connect(this.bus('sfx'));
    s.start(t, Math.random() * 1.5, 0.068);
  }

  // Deep rolling structural building collapse rumble
  playBuildingCollapse() {
    if (!this.ctx || this.muted || !this.brownBuf) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.brownBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(190, t);
    lp.frequency.exponentialRampToValueAtTime(42, t + 1.85);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.88, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.95);
    s.connect(lp); lp.connect(g); g.connect(this.bus('weapons'));
    s.start(t, Math.random() * 0.5, 2.0);
  }

  // Realistic wooden/brass hinged door swing sound
  playDoorCreak(opening = true) {
    if (!this.ctx || this.muted || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(opening ? 320 : 540, t);
    bp.frequency.exponentialRampToValueAtTime(opening ? 640 : 260, t + 0.22);
    bp.Q.value = 3.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.095, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    s.connect(bp); bp.connect(g); g.connect(this.bus('sfx'));
    s.start(t, Math.random() * 1.2, 0.27);
  }

  // Authentic 9K38 Igla MANPADS infrared seeker tone (growl beep -> solid high-pitch lock!)
  playIglaTone(locked = false) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (this._lastIglaTone && now - this._lastIglaTone < (locked ? 0.11 : 0.24)) return;
    this._lastIglaTone = now;
    const o = this.ctx.createOscillator();
    o.type = locked ? 'sawtooth' : 'triangle';
    o.frequency.setValueAtTime(locked ? 1320 : 640, now);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = locked ? 1320 : 680;
    f.Q.value = 3.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(locked ? 0.085 : 0.06, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + (locked ? 0.10 : 0.16));
    o.connect(f); f.connect(g); g.connect(this.bus('sfx'));
    o.start(now); o.stop(now + (locked ? 0.11 : 0.17));
  }

  // Shoulder-fired 9K38 Igla solid-rocket booster launch thump + roaring whoosh!
  playIglaLaunch() {
    if (!this.ctx || this.muted || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const thump = this.ctx.createBufferSource();
    thump.buffer = this.brownBuf;
    const tlp = this.ctx.createBiquadFilter();
    tlp.type = 'lowpass'; tlp.frequency.setValueAtTime(280, t); tlp.frequency.exponentialRampToValueAtTime(55, t + 0.45);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.001, t); tg.gain.linearRampToValueAtTime(0.95, t + 0.02); tg.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    thump.connect(tlp); tlp.connect(tg); tg.connect(this.bus('weapons'));
    thump.start(t, 0.1, 0.6);

    const whoosh = this.ctx.createBufferSource();
    whoosh.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.setValueAtTime(980, t); bp.frequency.exponentialRampToValueAtTime(360, t + 1.45); bp.Q.value = 0.85;
    const wg = this.ctx.createGain();
    wg.gain.setValueAtTime(0.001, t); wg.gain.linearRampToValueAtTime(0.52, t + 0.08); wg.gain.exponentialRampToValueAtTime(0.001, t + 1.55);
    whoosh.connect(bp); bp.connect(wg); wg.connect(this.bus('weapons'));
    whoosh.start(t, 0.3, 1.6);
  }

  // Rapid metallic pyrotechnic AC-130 angel-wing flare dispenser cascade + hiss!
  playFlareSalvo() {
    if (!this.ctx || this.muted || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 10; i++) {
      const dt = i * 0.055;
      const pop = this.ctx.createBufferSource();
      pop.buffer = this.pinkBuf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass'; hp.frequency.value = 1400 + Math.random() * 700; hp.Q.value = 2.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t + dt);
      g.gain.linearRampToValueAtTime(0.18, t + dt + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.09);
      pop.connect(hp); hp.connect(g); g.connect(this.bus('weapons'));
      pop.start(t + dt, Math.random() * 0.8, 0.11);
    }
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1950; bp.Q.value = 0.65;
    const hg = this.ctx.createGain();
    hg.gain.setValueAtTime(0.001, t);
    hg.gain.linearRampToValueAtTime(0.14, t + 0.12);
    hg.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
    hiss.connect(bp); bp.connect(hg); hg.connect(this.bus('weapons'));
    hiss.start(t, 0.2, 1.9);
  }

  // Urgent cockpit missile launch warning beep for AC-130 gunner!
  playMissileWarning() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = this.ctx.createOscillator();
      o.type = 'square'; o.frequency.value = i % 2 === 0 ? 1120 : 880;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.16);
      g.gain.linearRampToValueAtTime(0.09, t + i * 0.16 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.16 + 0.12);
      o.connect(g); g.connect(this.bus('sfx'));
      o.start(t + i * 0.16); o.stop(t + i * 0.16 + 0.13);
    }
  }

  // Realistic crisp distant Karadeniz thunder crackle + airy roll (no harsh sub-bass boom!)
  playThunder(intensity = 0.7) {
    if (!this.ctx || this.muted || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    // Initial crisp electric snap
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.pinkBuf;
    const shp = this.ctx.createBiquadFilter();
    shp.type = 'bandpass'; shp.frequency.value = 1450; shp.Q.value = 0.9;
    const sg = this.ctx.createGain();
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(0.24 * intensity, t + 0.025);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    snap.connect(shp); shp.connect(sg); sg.connect(this.bus('ambience'));
    snap.start(t, Math.random() * 0.6, 0.42);

    // Balanced mid-low rolling rumble (260Hz bandpass, zero muddy drone)
    const roll = this.ctx.createBufferSource();
    roll.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(280, t);
    bp.frequency.exponentialRampToValueAtTime(115, t + 2.4);
    bp.Q.value = 0.75;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.32 * intensity, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.09 * intensity, t + 0.85);
    g.gain.linearRampToValueAtTime(0.18 * intensity, t + 1.25);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.65);
    roll.connect(bp); bp.connect(g); g.connect(this.bus('ambience'));
    roll.start(t, Math.random() * 0.8, 2.75);
  }

  // Subtle heavy breathing exhale when survivor sprint stamina is low
  playBreath(intensity = 0.5) {
    if (!this.ctx || this.muted || !this.pinkBuf || intensity < 0.25) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBreath < 1.15) return;
    this.lastBreath = now;
    const s = this.ctx.createBufferSource();
    s.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.42);
    bp.Q.value = 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055 * intensity, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    s.connect(bp); bp.connect(g); g.connect(this.bus('sfx'));
    s.start(now, Math.random() * 1.2, 0.48);
  }

  // Tiny spent 30mm brass casing metallic scatter right after firing
  playBrassShellClink() {
    if (!this.ctx || this.muted || !this.whiteBuf) return;
    const t = this.ctx.currentTime + 0.09 + Math.random() * 0.08;
    const s = this.ctx.createBufferSource();
    s.buffer = this.whiteBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 4600 + Math.random() * 1200; bp.Q.value = 5.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.032, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.042);
    s.connect(bp); bp.connect(g); g.connect(this.bus('weapons'));
    s.start(t, Math.random() * 0.5, 0.05);
  }

  // Authentic crisp VHF military radio squelch click
  playRadioSquelch() {
    if (!this.ctx || this.muted || !this.whiteBuf) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.whiteBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.042, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    s.connect(bp); bp.connect(g); g.connect(this.bus('sfx'));
    s.start(t, Math.random() * 0.5, 0.062);
  }

  // Rare, subtle distant Karadeniz seagull cry in calm daytime harbor
  playSeagullCall() {
    if (!this.ctx || this.muted || !this.pinkBuf) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(1480 + Math.random() * 180, t);
    o.frequency.exponentialRampToValueAtTime(1120, t + 0.24);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1350; bp.Q.value = 4.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, t);
    g.gain.linearRampToValueAtTime(0.018, t + 0.045);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
    o.connect(bp); bp.connect(g); g.connect(this.bus('ambience'));
    o.start(t); o.stop(t + 0.30);
  }
}

export const sfx = new SoundEngine();
