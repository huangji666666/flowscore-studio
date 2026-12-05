import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(__dirname);
const vendorDir = path.join(root, 'src/vendor');
fs.mkdirSync(vendorDir, { recursive: true });

// Deterministic PRNG for reproducible builds
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 4-bit IMA-ADPCM encoder (4:1 compression, ~16-bit studio audio fidelity)
const IMA_INDEX_TABLE = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8];
const IMA_STEP_TABLE = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31,
  34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143,
  157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658,
  724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024,
  3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899,
  15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767
];

function encodeImaAdpcm(floatSamples) {
  const len = floatSamples.length;
  const out = new Uint8Array(Math.ceil(len / 2));
  let predictor = 0;
  let stepIdx = 0;
  for (let i = 0; i < len; i++) {
    const pcm = Math.max(-32767, Math.min(32767, Math.round(floatSamples[i] * 32760)));
    const step = IMA_STEP_TABLE[stepIdx];
    let diff = pcm - predictor;
    let nibble = 0;
    if (diff < 0) {
      nibble = 8;
      diff = -diff;
    }
    let vpdiff = step >> 3;
    if (diff >= step) { nibble |= 4; diff -= step; vpdiff += step; }
    if (diff >= (step >> 1)) { nibble |= 2; diff -= (step >> 1); vpdiff += (step >> 1); }
    if (diff >= (step >> 2)) { nibble |= 1; vpdiff += (step >> 2); }
    predictor = (nibble & 8) ? (predictor - vpdiff) : (predictor + vpdiff);
    if (predictor > 32767) predictor = 32767;
    if (predictor < -32768) predictor = -32768;
    stepIdx = Math.max(0, Math.min(88, stepIdx + IMA_INDEX_TABLE[nibble]));
    if ((i & 1) === 0) out[i >> 1] = nibble & 0x0F;
    else out[i >> 1] |= (nibble & 0x0F) << 4;
  }
  return out;
}

function normalizePeak(arr, target = 0.92) {
  let peak = 0;
  for (let i = 0; i < arr.length; i++) {
    const a = Math.abs(arr[i]);
    if (a > peak) peak = a;
  }
  if (peak > 1e-6) {
    const g = target / peak;
    for (let i = 0; i < arr.length; i++) arr[i] *= g;
  }
  return arr;
}

// Physical waveguide plucked string with body resonance modes (Classical Nylon, Steel Folk, Electric)
function synthWaveguideString(midi, sr, durSec, profile, seed) {
  const rng = makeRng(seed);
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const n = Math.floor(sr * durSec);
  const out = new Float32Array(n);
  const periodF = sr / freq;
  const delayLen = Math.max(8, Math.floor(periodF));
  const frac = periodF - delayLen;
  const lineA = new Float32Array(delayLen + 4);
  const lineB = new Float32Array(delayLen + 4);

  const pluckPos = profile === 'nylon' ? 0.24 : (profile === 'steel' ? 0.16 : 0.13);
  const brightness = profile === 'nylon' ? 0.34 : (profile === 'steel' ? 0.62 : (profile === 'electric_crunch' ? 0.72 : 0.56));
  const damping = profile === 'nylon' ? 0.9968 : (profile === 'steel' ? 0.9978 : 0.9984);

  // Comb-filtered pluck excitation simulating finger flesh or pick stiffness
  let lpExc = 0;
  for (let i = 0; i < delayLen; i++) {
    const noise = (rng() * 2 - 1);
    lpExc = lpExc * (1 - brightness) + noise * brightness;
    const env = Math.sin(Math.PI * (i / delayLen));
    lineA[i] = lpExc * (0.65 + 0.35 * env);
  }
  const combOff = Math.max(1, Math.round(delayLen * pluckPos));
  for (let i = 0; i < delayLen; i++) {
    lineB[i] = (lineA[i] - 0.62 * lineA[(i + combOff) % delayLen]) * 0.75;
  }

  // Dual-polarization waveguide loop (creates natural acoustic beating & richness)
  let idxA = 0;
  let idxB = 0;
  let prevA = 0;
  let prevB = 0;
  let apStateA = 0;
  const apCoeff = (1 - frac) / (1 + frac);

  // Resonant guitar body modes (air Helmholtz + top plate + back plate)
  const bodyModes = profile === 'nylon'
    ? [[102, 0.994, 0.22], [218, 0.991, 0.26], [420, 0.986, 0.15]]
    : (profile === 'steel'
      ? [[115, 0.993, 0.18], [260, 0.990, 0.22], [540, 0.985, 0.14]]
      : [[180, 0.985, 0.08], [820, 0.978, 0.16], [2150, 0.965, 0.14]]);
  const resState = bodyModes.map(([f, r]) => ({
    c1: 2 * r * Math.cos(2 * Math.PI * f / sr),
    c2: -(r * r),
    y1: 0,
    y2: 0
  }));

  const delayLenB = delayLen + (midi < 55 ? 1 : 0);
  const lpMix = profile === 'nylon' ? 0.42 : (profile === 'steel' ? 0.24 : 0.20);

  for (let i = 0; i < n; i++) {
    const curA = lineA[idxA];
    const nextA = lineA[(idxA + 1) % delayLen];
    const filtA = damping * ((1 - lpMix) * curA + lpMix * nextA);
    const fracA = apCoeff * (filtA - apStateA) + prevA;
    prevA = filtA;
    apStateA = fracA;
    lineA[idxA] = fracA;
    idxA = (idxA + 1) % delayLen;

    const curB = lineB[idxB];
    const nextB = lineB[(idxB + 1) % delayLenB];
    const filtB = (damping - 0.0005) * ((1 - lpMix * 0.85) * curB + lpMix * 0.85 * nextB);
    lineB[idxB] = filtB;
    idxB = (idxB + 1) % delayLenB;

    let sig = 0.64 * fracA + 0.36 * filtB;

    // Subtle pick/nail transient click in first 12 ms
    if (i < sr * 0.012) {
      const tEnv = Math.exp(-i / (sr * 0.0028));
      sig += (rng() * 2 - 1) * tEnv * (profile === 'nylon' ? 0.08 : 0.17);
    }

    let bodyOut = 0;
    for (let m = 0; m < resState.length; m++) {
      const st = resState[m];
      const y = sig * bodyModes[m][2] + st.c1 * st.y1 + st.c2 * st.y2;
      st.y2 = st.y1;
      st.y1 = y;
      bodyOut += y * 0.14;
    }
    let mixed = sig + bodyOut;
    if (profile === 'electric_crunch') {
      mixed = Math.tanh(mixed * 2.35) * 0.85;
    }
    // Smooth release tail in final 8%
    if (i > n * 0.90) {
      const rel = 1 - (i - n * 0.90) / (n * 0.10);
      mixed *= Math.max(0, rel * rel);
    }
    out[i] = mixed;
  }
  return normalizePeak(out, 0.90);
}

// Concert Grand Piano: 3 detuned coupled strings + hammer nonlinearity + soundboard modes
function synthGrandPiano(midi, sr, durSec, seed) {
  const rng = makeRng(seed);
  const f0 = 440 * Math.pow(2, (midi - 69) / 12);
  const n = Math.floor(sr * durSec);
  const out = new Float32Array(n);
  const inharm = 0.00014 * Math.pow(2, (midi - 60) / 14);
  const partials = midi < 48 ? 14 : (midi < 72 ? 11 : 7);
  const detunes = [-0.0007, 0, 0.00085];

  // Precompute phases and amplitudes
  const specs = [];
  for (let p = 1; p <= partials; p++) {
    const pf = f0 * p * Math.sqrt(1 + inharm * p * p);
    if (pf > sr * 0.44) break;
    const decayRate = (0.65 + 0.18 * p * Math.pow(f0 / 261.6, 0.55)) * (midi > 76 ? 1.55 : 1.0);
    const amp = (1 / Math.pow(p, 1.18)) * (p === 1 ? 1.0 : (p === 2 ? 0.72 : 0.58));
    for (let d = 0; d < detunes.length; d++) {
      specs.push({
        w: 2 * Math.PI * pf * (1 + detunes[d]) / sr,
        phase: rng() * Math.PI * 2,
        amp: amp / detunes.length,
        dec: Math.exp(-decayRate / sr)
      });
    }
  }
  const amps = new Float64Array(specs.length);
  const cosW = new Float64Array(specs.length);
  const sinW = new Float64Array(specs.length);
  const re = new Float64Array(specs.length);
  const im = new Float64Array(specs.length);
  for (let k = 0; k < specs.length; k++) {
    amps[k] = specs[k].amp;
    cosW[k] = Math.cos(specs[k].w);
    sinW[k] = Math.sin(specs[k].w);
    re[k] = Math.cos(specs[k].phase);
    im[k] = Math.sin(specs[k].phase);
  }

  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < specs.length; k++) {
      const nr = re[k] * cosW[k] - im[k] * sinW[k];
      const ni = re[k] * sinW[k] + im[k] * cosW[k];
      re[k] = nr;
      im[k] = ni;
      amps[k] *= specs[k].dec;
      s += nr * amps[k];
    }
    // Soft felt hammer thump in first 18ms
    if (i < sr * 0.018) {
      const hEnv = Math.sin(Math.PI * i / (sr * 0.018)) * Math.exp(-i / (sr * 0.005));
      s += ((rng() * 2 - 1) * 0.14 + Math.sin(2 * Math.PI * 190 * i / sr) * 0.18) * hEnv;
    }
    const attack = Math.min(1, i / (sr * 0.0045));
    let val = s * attack;
    if (i > n * 0.90) {
      const rel = 1 - (i - n * 0.90) / (n * 0.10);
      val *= Math.max(0, rel * rel);
    }
    out[i] = val;
  }
  return normalizePeak(out, 0.92);
}

// Physical modal acoustic drum kit & studio metronome
function synthAcousticPerc(role, sr, seed) {
  const rng = makeRng(seed);
  const durMap = {
    kick: 0.42, snare: 0.36, snare_ghost: 0.24, tom1: 0.44, tom2: 0.50, tom3: 0.58,
    hihat_closed: 0.16, hihat_open: 0.55, crash: 1.45, ride: 1.25, splash: 0.65, china: 0.95,
    metro_wood_hi: 0.14, metro_wood_lo: 0.14, metro_cow_hi: 0.22, metro_cow_lo: 0.22,
    metro_elec_hi: 0.12, metro_elec_lo: 0.12
  };
  const dur = durMap[role] || 0.35;
  const n = Math.floor(sr * dur);
  const out = new Float32Array(n);

  if (role === 'kick') {
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const f = 46 + 145 * Math.exp(-t * 36) + 35 * Math.exp(-t * 8);
      ph += 2 * Math.PI * f / sr;
      const body = Math.sin(ph) * Math.exp(-t * 6.8);
      const sub = Math.sin(ph * 0.5) * 0.32 * Math.exp(-t * 5.2);
      const beater = (rng() * 2 - 1) * Math.exp(-t * 165) * 0.45 + Math.sin(2 * Math.PI * 2400 * t) * Math.exp(-t * 210) * 0.30;
      out[i] = Math.tanh((body + sub + beater) * 1.35);
    }
  } else if (role === 'snare' || role === 'snare_ghost') {
    const ghost = role === 'snare_ghost' ? 0.52 : 1.0;
    let lp = 0, hp = 0, prevN = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const shell = (Math.sin(2 * Math.PI * (192 + 55 * Math.exp(-t * 48)) * t) * 0.65 +
        Math.sin(2 * Math.PI * 338 * t) * 0.28) * Math.exp(-t * 17);
      const rawN = rng() * 2 - 1;
      hp = 0.72 * (hp + rawN - prevN);
      prevN = rawN;
      lp = lp * 0.38 + hp * 0.62;
      const wires = lp * Math.exp(-t * (ghost < 1 ? 19 : 11.5)) * 0.92;
      const crack = (rng() * 2 - 1) * Math.exp(-t * 140) * 0.55;
      out[i] = (shell + wires + crack) * ghost;
    }
  } else if (role === 'tom1' || role === 'tom2' || role === 'tom3') {
    const fBase = role === 'tom1' ? 195 : (role === 'tom2' ? 142 : 98);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const f = fBase * (1 + 0.42 * Math.exp(-t * 26));
      ph += 2 * Math.PI * f / sr;
      const head = Math.sin(ph) * Math.exp(-t * 5.8) + Math.sin(ph * 1.59) * 0.34 * Math.exp(-t * 11.5) + Math.sin(ph * 2.13) * 0.16 * Math.exp(-t * 16);
      const stick = (rng() * 2 - 1) * Math.exp(-t * 170) * 0.32;
      out[i] = head + stick;
    }
  } else if (role.startsWith('metro_')) {
    const isHi = role.endsWith('_hi');
    if (role.startsWith('metro_wood')) {
      const f1 = isHi ? 1280 : 880;
      const f2 = f1 * 2.42;
      const f3 = f1 * 3.87;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const wood = Math.sin(2 * Math.PI * f1 * t) * Math.exp(-t * 44) +
          0.42 * Math.sin(2 * Math.PI * f2 * t) * Math.exp(-t * 72) +
          0.18 * Math.sin(2 * Math.PI * f3 * t) * Math.exp(-t * 110);
        const knock = (rng() * 2 - 1) * Math.exp(-t * 320) * 0.25;
        out[i] = wood + knock;
      }
    } else if (role.startsWith('metro_cow')) {
      const f1 = isHi ? 845 : 587;
      const f2 = f1 * 1.49;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        const bell = (Math.sin(2 * Math.PI * f1 * t) + 0.85 * Math.sin(2 * Math.PI * f2 * t)) * Math.exp(-t * 18);
        const strike = (rng() * 2 - 1) * Math.exp(-t * 260) * 0.22;
        out[i] = Math.tanh((bell + strike) * 1.2);
      }
    } else {
      const f1 = isHi ? 1760 : 1174.66;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        out[i] = (Math.sin(2 * Math.PI * f1 * t) + 0.25 * Math.sin(2 * Math.PI * f1 * 2 * t)) * Math.exp(-t * 48);
      }
    }
  } else {
    // Metallic cymbals (hihat, crash, ride, splash, china): 28 inharmonic brass modes + shimmer noise
    const baseF = role === 'ride' ? 520 : (role === 'china' ? 410 : (role === 'splash' ? 780 : 610));
    const decayMul = role === 'hihat_closed' ? 28 : (role === 'hihat_open' ? 5.2 : (role === 'splash' ? 4.8 : (role === 'ride' ? 2.4 : 2.0)));
    const modes = [];
    for (let k = 0; k < 28; k++) {
      const mf = Math.min(sr * 0.45, baseF * Math.pow(1.137, k) * (0.94 + 0.12 * rng()));
      modes.push({ w: 2 * Math.PI * mf / sr, ph: rng() * 6.28, amp: (0.4 + 0.6 * rng()) / (1 + k * 0.06), dec: Math.exp(-(decayMul * (0.7 + k * 0.055)) / sr) });
    }
    let hp1 = 0, prev1 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let mSum = 0;
      for (let k = 0; k < modes.length; k++) {
        const md = modes[k];
        md.ph += md.w;
        md.amp *= md.dec;
        mSum += Math.sin(md.ph) * md.amp;
      }
      const rn = rng() * 2 - 1;
      hp1 = 0.82 * (hp1 + rn - prev1);
      prev1 = rn;
      const wash = hp1 * Math.exp(-t * decayMul * 1.15) * (role === 'ride' ? 0.35 : 0.72);
      const ping = role === 'ride' ? Math.sin(2 * Math.PI * 3180 * t) * Math.exp(-t * 14) * 0.42 : 0;
      out[i] = mSum * 0.08 + wash + ping;
    }
  }
  return normalizePeak(out, 0.90);
}

// Stereo Room Impulse Response (Early reflections + Velvet noise diffuse tail)
function synthReverbIR(kind, sr, seed) {
  const rng = makeRng(seed);
  const dur = kind === 'hall' ? 1.55 : 0.72;
  const n = Math.floor(sr * dur);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const rt60 = kind === 'hall' ? 1.48 : 0.66;
  const decayRate = 6.907755 / rt60;

  // Early reflections (image-source style taps)
  const earlyTaps = kind === 'hall'
    ? [[0.011, 0.62, 0.35], [0.019, 0.38, 0.60], [0.029, 0.50, 0.42], [0.041, 0.34, 0.48], [0.058, 0.38, 0.31]]
    : [[0.007, 0.58, 0.44], [0.014, 0.41, 0.55], [0.023, 0.46, 0.36], [0.033, 0.32, 0.42]];
  for (const [sec, gL, gR] of earlyTaps) {
    const idx = Math.floor(sec * sr);
    if (idx < n) { left[idx] += gL; right[idx] += gR; }
  }
  let lpL = 0, lpR = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = Math.exp(-t * decayRate) * Math.min(1, t / 0.025);
    const damp = Math.max(0.18, 0.85 - t * 0.38);
    lpL = lpL * (1 - damp) + (rng() * 2 - 1) * damp;
    lpR = lpR * (1 - damp) + (rng() * 2 - 1) * damp;
    left[i] += lpL * env * 0.42;
    right[i] += lpR * env * 0.42;
  }
  normalizePeak(left, 0.88);
  normalizePeak(right, 0.88);
  return { left, right };
}

function buildSoundbank() {
  const sr = 32000; // 32 kHz studio sample rate (16 kHz air harmonics & crisp pluck transients)
  const entries = [];
  const chunks = [];
  let offset = 0;
  let seed = 27001;

  const pushEntry = (meta, floats) => {
    const enc = encodeImaAdpcm(floats);
    entries.push({ ...meta, sr, samples: floats.length, offset, byteLength: enc.byteLength });
    chunks.push(enc);
    offset += enc.byteLength;
  };

  // Multi-zone pitched instruments with dual velocity layers (soft / loud)
  const guitarMidis = [40, 43, 46, 49, 52, 55, 58, 61, 64, 67, 70, 73, 76, 79, 82, 85, 88];
  for (const profile of ['nylon', 'steel', 'electric_clean', 'electric_crunch']) {
    for (const midi of guitarMidis) {
      const dur = midi < 55 ? 2.55 : (midi < 72 ? 2.15 : 1.65);
      pushEntry({ bank: profile, midi, vel: 'loud' }, synthWaveguideString(midi, sr, dur, profile, seed++));
      if (profile === 'nylon' || profile === 'steel') {
        pushEntry({ bank: profile, midi, vel: 'soft' }, synthWaveguideString(midi, sr, dur * 0.85, 'nylon', seed++));
      }
    }
  }

  // Dedicated Fingered Bass bank (E1..G3)
  const bassMidis = [28, 31, 34, 37, 40, 43, 46, 49, 52, 55];
  for (const midi of bassMidis) {
    pushEntry({ bank: 'bass', midi, vel: 'loud' }, synthWaveguideString(midi, sr, 2.35, 'nylon', seed++));
  }

  const pianoMidis = [33, 36, 39, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 87, 90, 93, 96];
  for (const midi of pianoMidis) {
    const dur = midi < 50 ? 2.85 : (midi < 74 ? 2.30 : 1.70);
    pushEntry({ bank: 'piano', midi, vel: 'loud' }, synthGrandPiano(midi, sr, dur, seed++));
  }

  const percRoles = [
    'kick', 'snare', 'snare_ghost', 'tom1', 'tom2', 'tom3',
    'hihat_closed', 'hihat_open', 'crash', 'ride', 'splash', 'china',
    'metro_wood_hi', 'metro_wood_lo', 'metro_cow_hi', 'metro_cow_lo', 'metro_elec_hi', 'metro_elec_lo'
  ];
  for (const role of percRoles) {
    pushEntry({ bank: 'perc', role }, synthAcousticPerc(role, sr, seed++));
  }

  for (const irKind of ['hall', 'livehouse', 'plate']) {
    const { left, right } = synthReverbIR(irKind, sr, seed++);
    pushEntry({ bank: 'ir', kind: irKind, channel: 'L' }, left);
    pushEntry({ bank: 'ir', kind: irKind, channel: 'R' }, right);
  }

  const headerJson = Buffer.from(JSON.stringify({ version: 27, sr, entries }), 'utf8');
  const magic = Buffer.from('OSF27SBK', 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32LE(headerJson.byteLength, 0);
  const totalBin = Buffer.concat([magic, lenBuf, headerJson, ...chunks.map(c => Buffer.from(c.buffer, c.byteOffset, c.byteLength))]);
  const outPath = path.join(vendorDir, 'studio_soundbank_v27.bin');
  fs.writeFileSync(outPath, totalBin);
  console.log(`[Asset] Built ${path.basename(outPath)}: ${totalBin.byteLength.toLocaleString()} bytes (${entries.length} studio samples + stereo IRs)`);
  return totalBin.byteLength;
}

// 2. Cinema FX Pack: 12 x 33^3 3D LUTs + 6 Seamless 256x256 PBR Stage/Instrument Textures + FX Sprite Atlas
function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

function generateLut33(preset) {
  const size = 33;
  const data = new Uint8Array(size * size * size * 3);
  let p = 0;
  for (let b = 0; b < size; b++) {
    const bf = b / (size - 1);
    for (let g = 0; g < size; g++) {
      const gf = g / (size - 1);
      for (let r = 0; r < size; r++) {
        const rf = r / (size - 1);
        const lum = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;
        let nr = rf, ng = gf, nb = bf;
        if (preset === 'cinema_aurora') {
          // Crisp teal-cyan highlights + violet shadow tint + boosted chroma
          nr = clamp01(rf * 0.94 + Math.pow(lum, 1.35) * 0.08 + (1 - lum) * 0.05);
          ng = clamp01(gf * 1.04 + Math.sin(lum * Math.PI) * 0.06);
          nb = clamp01(bf * 1.10 + (1 - lum) * 0.12);
        } else if (preset === 'royal_gold') {
          nr = clamp01(Math.pow(rf, 0.92) * 1.08 + lum * 0.06);
          ng = clamp01(Math.pow(gf, 0.96) * 1.02 + lum * 0.03);
          nb = clamp01(Math.pow(bf, 1.14) * 0.84);
        } else if (preset === 'cyber_neon') {
          nr = clamp01(rf * 1.12 + (1 - lum) * 0.09);
          ng = clamp01(gf * 0.96 + lum * 0.09);
          nb = clamp01(bf * 1.18 + Math.sin(lum * Math.PI) * 0.08);
        } else if (preset === 'livehouse') {
          nr = clamp01(Math.pow(rf, 1.08) * 1.06 + 0.03 * (1 - lum));
          ng = clamp01(Math.pow(gf, 1.12) * 0.94);
          nb = clamp01(Math.pow(bf, 1.15) * 0.88 + 0.06 * (1 - lum));
        } else if (preset === 'fresh_daylight') {
          nr = clamp01(rf * 0.98 + 0.03);
          ng = clamp01(gf * 1.03 + 0.03);
          nb = clamp01(bf * 1.06 + 0.04);
        } else if (preset === 'warm_film') {
          const s = (x) => clamp01(0.03 + 0.94 * (x * x * (3 - 2 * x)));
          nr = clamp01(s(rf) * 1.05 + 0.02);
          ng = clamp01(s(gf) * 1.01);
          nb = clamp01(s(bf) * 0.90 + 0.03 * (1 - lum));
        } else if (preset === 'studio_cobalt') {
          nr = clamp01(rf * 0.90);
          ng = clamp01(gf * 0.99 + 0.02 * lum);
          nb = clamp01(bf * 1.14 + 0.05 * (1 - lum));
        } else if (preset === 'sakura_mist') {
          nr = clamp01(rf * 1.06 + 0.05 * (1 - lum));
          ng = clamp01(gf * 0.98 + 0.03);
          nb = clamp01(bf * 1.04 + 0.05 * (1 - lum));
        } else if (preset === 'emerald_stage') {
          nr = clamp01(rf * 0.88);
          ng = clamp01(gf * 1.10 + 0.04 * Math.sin(lum * Math.PI));
          nb = clamp01(bf * 1.02 + 0.04 * (1 - lum));
        } else if (preset === 'obsidian_pro') {
          const contrast = (x) => clamp01((x - 0.5) * 1.18 + 0.5);
          nr = clamp01(contrast(rf) * 1.02);
          ng = clamp01(contrast(gf) * 0.99);
          nb = clamp01(contrast(bf) * 0.94 + 0.02 * lum);
        } else if (preset === 'vinyl_vintage') {
          nr = clamp01(rf * 0.92 + gf * 0.14 + 0.04);
          ng = clamp01(rf * 0.06 + gf * 0.92 + 0.02);
          nb = clamp01(bf * 0.78 + 0.06);
        } else {
          // pure_ivory
          nr = clamp01(rf * 1.02 + 0.015);
          ng = clamp01(gf * 1.01 + 0.012);
          nb = clamp01(bf * 0.98 + 0.006);
        }
        data[p++] = Math.round(nr * 255);
        data[p++] = Math.round(ng * 255);
        data[p++] = Math.round(nb * 255);
      }
    }
  }
  return data;
}

// Seamless periodic value noise for high-detail wood, paper, metal, drumhead textures
function makeSeamlessNoise(gridSize, seed) {
  const rng = makeRng(seed);
  const g = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < g.length; i++) g[i] = rng();
  return (u, v) => {
    const x = ((u % 1) + 1) % 1 * gridSize;
    const y = ((v % 1) + 1) % 1 * gridSize;
    const x0 = Math.floor(x) % gridSize;
    const y0 = Math.floor(y) % gridSize;
    const x1 = (x0 + 1) % gridSize;
    const y1 = (y0 + 1) % gridSize;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = g[y0 * gridSize + x0], b = g[y0 * gridSize + x1];
    const c = g[y1 * gridSize + x0], d = g[y1 * gridSize + x1];
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  };
}

function generatePbrTexture(kind, size, seed) {
  const n1 = makeSeamlessNoise(8, seed);
  const n2 = makeSeamlessNoise(24, seed + 17);
  const n3 = makeSeamlessNoise(64, seed + 53);
  const out = new Uint8Array(size * size * 4);
  let p = 0;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let r = 128, g = 128, b = 128, a = 255;
      if (kind === 'rosewood') {
        const warp = n1(u * 1.5, v * 0.5) * 0.25 + n2(u * 2, v) * 0.08;
        const rings = 0.5 + 0.5 * Math.sin((v * 14 + warp * 10) * Math.PI * 2);
        const pore = n3(u * 6, v * 1.2);
        const t = rings * 0.68 + pore * 0.32;
        r = Math.round(44 + t * 52);
        g = Math.round(24 + t * 28);
        b = Math.round(20 + t * 18);
      } else if (kind === 'maple') {
        const warp = n1(u, v * 0.6) * 0.18 + n2(u * 2, v) * 0.06;
        const flame = 0.5 + 0.5 * Math.sin((u * 10 + warp * 4) * Math.PI * 2);
        const grain = 0.5 + 0.5 * Math.sin((v * 20 + warp * 8) * Math.PI * 2);
        const t = grain * 0.55 + flame * 0.30 + n3(u * 4, v) * 0.15;
        r = Math.round(186 + t * 54);
        g = Math.round(145 + t * 52);
        b = Math.round(92 + t * 44);
      } else if (kind === 'parchment') {
        const fbm = n1(u, v) * 0.5 + n2(u, v) * 0.32 + n3(u, v) * 0.18;
        r = Math.round(244 - fbm * 14);
        g = Math.round(240 - fbm * 17);
        b = Math.round(230 - fbm * 22);
      } else if (kind === 'brushed_obsidian') {
        const streak = n2(u * 0.5, v * 6) * 0.65 + n3(u, v * 10) * 0.35;
        const base = 18 + streak * 26;
        r = Math.round(base * 0.96);
        g = Math.round(base * 1.02);
        b = Math.round(base * 1.18);
      } else if (kind === 'drumhead') {
        const coating = n2(u * 3, v * 3) * 0.45 + n3(u * 5, v * 5) * 0.55;
        const dx = u - 0.5, dy = v - 0.5;
        const rad = Math.hypot(dx, dy);
        const sheen = Math.max(0, 1 - rad * 1.45) * 18;
        const vCol = Math.round(224 + coating * 18 + sheen);
        r = Math.min(255, vCol);
        g = Math.min(255, vCol - 3);
        b = Math.min(255, vCol - 8);
      } else {
        // fx_sprites: 2x2 atlas (TL=soft glow orb, TR=8-ray star flare, BL=shockwave ring, BR=spark streak)
        const qx = (u < 0.5 ? u * 2 : (u - 0.5) * 2) * 2 - 1;
        const qy = (v < 0.5 ? v * 2 : (v - 0.5) * 2) * 2 - 1;
        const rad = Math.hypot(qx, qy);
        let inten = 0;
        if (u < 0.5 && v < 0.5) {
          inten = Math.exp(-rad * rad * 4.8);
        } else if (u >= 0.5 && v < 0.5) {
          const ang = Math.atan2(qy, qx);
          const rays = Math.pow(Math.abs(Math.cos(ang * 4)), 9) * Math.exp(-rad * 2.4);
          const core = Math.exp(-rad * rad * 14);
          inten = clamp01(core + rays * 0.92);
        } else if (u < 0.5 && v >= 0.5) {
          inten = Math.exp(-Math.pow((rad - 0.68) * 10.5, 2)) * clamp01(1 - rad * 0.25);
        } else {
          const streak = Math.exp(-qx * qx * 26) * Math.exp(-qy * qy * 2.4);
          const tip = Math.exp(-((qx * qx) + (qy + 0.45) * (qy + 0.45)) * 18);
          inten = clamp01(streak * 0.9 + tip);
        }
        r = 255; g = 255; b = 255;
        a = Math.round(clamp01(inten) * 255);
      }
      out[p++] = r; out[p++] = g; out[p++] = b; out[p++] = a;
    }
  }
  return out;
}

function buildCinemaFxPack() {
  const lutPresets = [
    { id: 'cinema_aurora', name: '极光流光' },
    { id: 'royal_gold', name: '鎏金殿堂' },
    { id: 'cyber_neon', name: '赛博霓虹' },
    { id: 'livehouse', name: '暗夜 Livehouse' },
    { id: 'fresh_daylight', name: '日系清透' },
    { id: 'warm_film', name: '胶片暖阳' },
    { id: 'studio_cobalt', name: '演播冷蓝' },
    { id: 'sakura_mist', name: '樱花微醺' },
    { id: 'emerald_stage', name: '翡翠极光' },
    { id: 'obsidian_pro', name: '黑金大师' },
    { id: 'vinyl_vintage', name: '复古黑胶' },
    { id: 'pure_ivory', name: '象牙白昼' }
  ];
  const texKinds = ['rosewood', 'maple', 'parchment', 'brushed_obsidian', 'drumhead', 'fx_sprites'];
  const entries = [];
  const chunks = [];
  let offset = 0;

  for (const preset of lutPresets) {
    const buf = generateLut33(preset.id);
    entries.push({ type: 'lut33', id: preset.id, name: preset.name, size: 33, offset, byteLength: buf.byteLength });
    chunks.push(buf);
    offset += buf.byteLength;
  }
  let seed = 8801;
  for (const kind of texKinds) {
    const size = 320;
    const buf = generatePbrTexture(kind, size, seed++);
    entries.push({ type: 'tex2d', id: kind, width: size, height: size, offset, byteLength: buf.byteLength });
    chunks.push(buf);
    offset += buf.byteLength;
  }

  const headerJson = Buffer.from(JSON.stringify({ version: 27, entries }), 'utf8');
  const magic = Buffer.from('OSF27CFX', 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32LE(headerJson.byteLength, 0);
  const totalBin = Buffer.concat([magic, lenBuf, headerJson, ...chunks.map(c => Buffer.from(c.buffer, c.byteOffset, c.byteLength))]);
  const outPath = path.join(vendorDir, 'cinema_fx_pack_v27.bin');
  fs.writeFileSync(outPath, totalBin);
  console.log(`[Asset] Built ${path.basename(outPath)}: ${totalBin.byteLength.toLocaleString()} bytes (${lutPresets.length} 3D LUTs + ${texKinds.length} PBR textures)`);
  return totalBin.byteLength;
}

// 3. Client-side OMR Multi-Scale Anti-Aliased Symbol & Fret Digit Convolution Templates (MIT original)
function rasterGlyphTemplate(label, size, slant, strokeW) {
  const grid = new Uint8Array(size * size);
  const setDisk = (cx, cy, r) => {
    const r2 = r * r;
    for (let y = Math.max(0, Math.floor(cy - r - 1)); y <= Math.min(size - 1, Math.ceil(cy + r + 1)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(size - 1, Math.ceil(cx + r + 1)); x++) {
        const dx = x - cx, dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2) grid[y * size + x] = 255;
        else if (d2 < (r + 1) * (r + 1)) {
          const aa = Math.round(255 * Math.max(0, 1 - (Math.sqrt(d2) - r)));
          if (aa > grid[y * size + x]) grid[y * size + x] = aa;
        }
      }
    }
  };
  const drawSeg = (x0, y0, x1, y1, rad) => {
    const steps = Math.max(8, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2.5));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t + (0.5 - (y0 + (y1 - y0) * t) / size) * slant * size;
      const y = y0 + (y1 - y0) * t;
      setDisk(x, y, rad);
    }
  };
  const s = size;
  const r = Math.max(1.1, strokeW * s * 0.055);
  const strokes = {
    '0': [[.28,.16,.72,.16],[.72,.16,.72,.84],[.72,.84,.28,.84],[.28,.84,.28,.16]],
    '1': [[.36,.26,.52,.16],[.52,.16,.52,.84],[.34,.84,.70,.84]],
    '2': [[.26,.28,.52,.16],[.52,.16,.74,.30],[.74,.30,.26,.84],[.26,.84,.76,.84]],
    '3': [[.26,.22,.72,.22],[.72,.22,.48,.48],[.48,.48,.74,.68],[.74,.68,.26,.84]],
    '4': [[.64,.84,.64,.16],[.64,.16,.24,.62],[.24,.62,.78,.62]],
    '5': [[.72,.18,.30,.18],[.30,.18,.28,.48],[.28,.48,.72,.52],[.72,.52,.72,.78],[.72,.78,.26,.84]],
    '6': [[.68,.18,.32,.34],[.32,.34,.28,.78],[.28,.78,.72,.82],[.72,.82,.72,.52],[.72,.52,.28,.52]],
    '7': [[.24,.18,.76,.18],[.76,.18,.40,.84]],
    '8': [[.30,.18,.70,.18],[.70,.18,.70,.48],[.70,.48,.30,.48],[.30,.48,.30,.18],[.30,.48,.72,.82],[.72,.82,.28,.82],[.28,.82,.30,.48]],
    '9': [[.72,.48,.28,.48],[.28,.48,.28,.18],[.28,.18,.72,.18],[.72,.18,.72,.74],[.72,.74,.34,.84]],
    'note_filled': [],
    'note_open': [],
    'drum_x': [[.20,.20,.80,.80],[.80,.20,.20,.80]],
    'drum_circle_x': [[.22,.22,.78,.78],[.78,.22,.22,.78],[.50,.14,.84,.50],[.84,.50,.50,.86],[.50,.86,.16,.50],[.16,.50,.50,.14]],
    'sharp': [[.36,.12,.36,.88],[.64,.12,.64,.88],[.20,.38,.80,.30],[.20,.68,.80,.60]],
    'flat': [[.34,.12,.34,.86],[.34,.52,.70,.56],[.70,.56,.34,.86]],
    'natural': [[.34,.14,.34,.70],[.66,.30,.66,.86],[.34,.38,.66,.32],[.34,.68,.66,.62]],
    'rest_quarter': [[.36,.16,.64,.34],[.64,.34,.36,.52],[.36,.52,.66,.70],[.66,.70,.42,.86]],
    'rest_eighth': [[.66,.22,.38,.84],[.34,.30,.64,.30]],
    'C': [[.74,.24,.36,.20],[.36,.20,.24,.50],[.24,.50,.36,.80],[.36,.80,.74,.76]],
    'D': [[.28,.18,.28,.82],[.28,.18,.68,.30],[.68,.30,.72,.68],[.72,.68,.28,.82]],
    'E': [[.72,.18,.28,.18],[.28,.18,.28,.82],[.28,.50,.64,.50],[.28,.82,.72,.82]],
    'F': [[.72,.18,.28,.18],[.28,.18,.28,.82],[.28,.50,.64,.50]],
    'G': [[.74,.24,.34,.20],[.34,.20,.24,.50],[.24,.50,.36,.80],[.36,.80,.74,.76],[.74,.76,.74,.52],[.74,.52,.52,.52]],
    'A': [[.22,.82,.50,.16],[.50,.16,.78,.82],[.32,.56,.68,.56]],
    'B': [[.28,.18,.28,.82],[.28,.18,.68,.28],[.68,.28,.28,.48],[.28,.48,.72,.66],[.72,.66,.28,.82]],
    'm': [[.16,.80,.16,.34],[.16,.34,.48,.34],[.48,.34,.48,.80],[.48,.34,.82,.34],[.82,.34,.82,.80]]
  };
  if (label === 'note_filled' || label === 'note_open') {
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const dx = (x - s * 0.5) / (s * 0.36);
        const dy = (y - s * 0.5) / (s * 0.26);
        const rx = dx * 0.92 - dy * 0.38;
        const ry = dx * 0.38 + dy * 0.92;
        const d = Math.hypot(rx, ry);
        if (label === 'note_filled') {
          if (d <= 1.0) grid[y * s + x] = 255;
          else if (d < 1.15) grid[y * s + x] = Math.round(255 * (1 - (d - 1) / 0.15));
        } else {
          if (d <= 1.0 && d >= 0.54) grid[y * s + x] = 255;
        }
      }
    }
  } else {
    const list = strokes[label] || strokes['0'];
    for (const [x0, y0, x1, y1] of list) {
      drawSeg(x0 * s, y0 * s, x1 * s, y1 * s, r);
    }
  }
  return grid;
}

function buildOmrTemplates() {
  const classes = [
    '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
    'note_filled', 'note_open', 'drum_x', 'drum_circle_x',
    'sharp', 'flat', 'natural', 'rest_quarter', 'rest_eighth',
    'C', 'D', 'E', 'F', 'G', 'A', 'B', 'm'
  ];
  const slants = [-0.14, -0.06, 0.0, 0.08, 0.16];
  const weights = [0.78, 1.0, 1.28, 1.56];
  const size = 44; // 44x44 = 1,936 bytes per template; 27 * 5 * 4 = 540 templates -> ~1.05 MB
  const entries = [];
  const chunks = [];
  let offset = 0;

  for (const label of classes) {
    for (const slant of slants) {
      for (const sw of weights) {
        const grid = rasterGlyphTemplate(label, size, slant, sw);
        entries.push({ label, slant, sw, size, offset, byteLength: grid.byteLength });
        chunks.push(grid);
        offset += grid.byteLength;
      }
    }
  }

  const headerJson = Buffer.from(JSON.stringify({ version: 27, size, classes, entries }), 'utf8');
  const magic = Buffer.from('OSF27OMR', 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32LE(headerJson.byteLength, 0);
  const totalBin = Buffer.concat([magic, lenBuf, headerJson, ...chunks.map(c => Buffer.from(c.buffer, c.byteOffset, c.byteLength))]);
  const outPath = path.join(vendorDir, 'omr_templates_v27.bin');
  fs.writeFileSync(outPath, totalBin);
  console.log(`[Asset] Built ${path.basename(outPath)}: ${totalBin.byteLength.toLocaleString()} bytes (${entries.length} multi-scale OMR kernels)`);
  return totalBin.byteLength;
}

const b1 = buildSoundbank();
const b2 = buildOmrTemplates();
const estB64 = Math.ceil((b1 + b2) * 4 / 3);
console.log(`[Asset] Raw total: ${(b1 + b2).toLocaleString()} bytes, Est Base64 embedded: ${estB64.toLocaleString()} bytes`);
