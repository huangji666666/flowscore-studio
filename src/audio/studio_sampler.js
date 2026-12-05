(function initStudioSampler(globalScope) {
  const IMA_INDEX_TABLE = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8];
  const IMA_STEP_TABLE = [
    7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31,
    34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143,
    157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658,
    724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024,
    3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899,
    15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767
  ];

  let rawBytes = null;
  let manifest = null;
  let payloadOffset = 0;
  let preparation;
  const decodedCache = new Map();
  const busByCtx = new WeakMap();

  const reverbState = {
    mode: 'hall', // 'hall' | 'livehouse' | 'plate' | 'off'
    mix: 0.24,
    enabled: true
  };

  function b64ToUint8(b64) {
    const clean = b64.replace(/\s+/g, '');
    const binStr = atob(clean);
    const len = binStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = binStr.charCodeAt(i);
    return bytes;
  }

  function readSoundbank(text) {
    const bytes = b64ToUint8(text);
    if (String.fromCharCode(...bytes.subarray(0, 8)) !== 'OSF27SBK') throw Error('Invalid soundbank');
    const offset = 12 + new DataView(bytes.buffer).getUint32(8, true);
    const manifest = JSON.parse(new TextDecoder().decode(bytes.subarray(12, offset)));
    return { bytes, offset, manifest };
  }

  function prepare() {
    if (preparation) return preparation;
    const text = typeof document !== 'undefined' ? document.getElementById('osf-asset-soundbank')?.textContent : null;
    if (!text) return Promise.resolve(false);
    const source = `${b64ToUint8}\n${readSoundbank}\nonmessage = ({data}) => {
      const result = readSoundbank(data);
      postMessage(result, [result.bytes.buffer]);
    };`;
    preparation = runLocalWorker(source, text).catch(async () => {
      await new Promise(resolve => setTimeout(resolve, 0));
      return readSoundbank(text);
    }).then(result => {
      rawBytes = result.bytes;
      manifest = result.manifest;
      payloadOffset = result.offset;
      return true;
    }, () => false);
    return preparation;
  }

  function ensureLoaded() {
    if (manifest) return true;
    prepare();
    return false;
  }

  function decodeImaAdpcm(bytes, sampleCount) {
    const out = new Float32Array(sampleCount);
    let predictor = 0;
    let stepIdx = 0;
    for (let i = 0; i < sampleCount; i++) {
      const byteVal = bytes[i >> 1];
      const nibble = (i & 1) === 0 ? (byteVal & 0x0F) : ((byteVal >> 4) & 0x0F);
      const step = IMA_STEP_TABLE[stepIdx];
      let vpdiff = step >> 3;
      if (nibble & 4) vpdiff += step;
      if (nibble & 2) vpdiff += (step >> 1);
      if (nibble & 1) vpdiff += (step >> 2);
      predictor = (nibble & 8) ? (predictor - vpdiff) : (predictor + vpdiff);
      if (predictor > 32767) predictor = 32767;
      if (predictor < -32768) predictor = -32768;
      stepIdx = Math.max(0, Math.min(88, stepIdx + IMA_INDEX_TABLE[nibble]));
      out[i] = predictor / 32768;
    }
    return out;
  }

  function getDecodedBuffer(audioCtx, entryKey, entry) {
    if (!entry || !rawBytes) return null;
    const cacheKey = `${entryKey}@${audioCtx.sampleRate}`;
    if (decodedCache.has(cacheKey)) return decodedCache.get(cacheKey);
    const slice = rawBytes.subarray(payloadOffset + entry.offset, payloadOffset + entry.offset + entry.byteLength);
    const pcm = decodeImaAdpcm(slice, entry.samples);
    const buf = audioCtx.createBuffer(1, pcm.length, entry.sr || manifest.sr || 32000);
    buf.copyToChannel(pcm, 0);
    decodedCache.set(cacheKey, buf);
    return buf;
  }

  function getReverbIrBuffer(audioCtx, kind) {
    if (!ensureLoaded() || !manifest) return null;
    const key = `ir:${kind}@${audioCtx.sampleRate}`;
    if (decodedCache.has(key)) return decodedCache.get(key);
    const eL = manifest.entries.find((e) => e.bank === 'ir' && e.kind === kind && e.channel === 'L');
    const eR = manifest.entries.find((e) => e.bank === 'ir' && e.kind === kind && e.channel === 'R');
    if (!eL || !eR) return null;
    const pcmL = decodeImaAdpcm(rawBytes.subarray(payloadOffset + eL.offset, payloadOffset + eL.offset + eL.byteLength), eL.samples);
    const pcmR = decodeImaAdpcm(rawBytes.subarray(payloadOffset + eR.offset, payloadOffset + eR.offset + eR.byteLength), eR.samples);
    const buf = audioCtx.createBuffer(2, Math.min(pcmL.length, pcmR.length), eL.sr || manifest.sr || 32000);
    buf.copyToChannel(pcmL, 0);
    buf.copyToChannel(pcmR, 1);
    decodedCache.set(key, buf);
    return buf;
  }

  function getMasterBus(audioCtx, destNode) {
    let rec = busByCtx.get(audioCtx);
    const target = destNode || audioCtx.destination;
    if (!rec) {
      const dry = audioCtx.createGain();
      const wet = audioCtx.createGain();
      const comp = audioCtx.createDynamicsCompressor();
      comp.threshold.value = -9;
      comp.knee.value = 12;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;
      let conv = null;
      try {
        conv = audioCtx.createConvolver();
        const ir = getReverbIrBuffer(audioCtx, reverbState.mode === 'off' ? 'hall' : reverbState.mode);
        if (ir) conv.buffer = ir;
      } catch (_) {
        conv = null;
      }
      const input = audioCtx.createGain();
      input.connect(dry);
      dry.connect(comp);
      if (conv) {
        input.connect(conv);
        conv.connect(wet);
        wet.connect(comp);
      }
      comp.connect(target);
      rec = { input, dry, wet, conv, comp, target, irMode: reverbState.mode };
      busByCtx.set(audioCtx, rec);
    }
    if (rec.target !== target) {
      try { rec.comp.disconnect(); } catch (_) {}
      rec.comp.connect(target);
      rec.target = target;
    }
    const wantWet = (reverbState.enabled && reverbState.mode !== 'off') ? Math.max(0, Math.min(0.65, reverbState.mix)) : 0;
    rec.dry.gain.value = 1.0;
    rec.wet.gain.value = wantWet;
    if (rec.conv && reverbState.mode !== 'off' && rec.irMode !== reverbState.mode) {
      const nextIr = getReverbIrBuffer(audioCtx, reverbState.mode);
      if (nextIr) {
        rec.conv.buffer = nextIr;
        rec.irMode = reverbState.mode;
      }
    }
    return rec.input;
  }

  function findClosestEntry(bank, midi, velPref) {
    if (!ensureLoaded() || !manifest) return null;
    const list = manifest.entries.filter((e) => e.bank === bank);
    if (!list.length) return null;
    const velMatches = velPref ? list.filter((e) => e.vel === velPref) : list;
    const pool = velMatches.length ? velMatches : list;
    let best = pool[0];
    let bestDist = Math.abs((best.midi || 60) - midi);
    for (let i = 1; i < pool.length; i++) {
      const d = Math.abs((pool[i].midi || 60) - midi);
      if (d < bestDist) {
        bestDist = d;
        best = pool[i];
      }
    }
    return best;
  }

  function mapToneToBank(toneKey, isBass) {
    if (isBass) return 'bass';
    if (toneKey === 'steel' || toneKey === 'folk') return 'steel';
    if (toneKey === 'electric' || toneKey === 'clean') return 'electric_clean';
    if (toneKey === 'crunch' || toneKey === 'overdrive' || toneKey === 'rock') return 'electric_crunch';
    if (toneKey === 'piano' || toneKey === 'grand') return 'piano';
    return 'nylon';
  }

  function playPitchedNote(audioCtx, destNode, toneKey, midi, startTime, durSec, gainVal = 0.24, opts = {}) {
    if (!audioCtx || !ensureLoaded()) return false;
    const bank = mapToneToBank(toneKey, Boolean(opts.isBass));
    const velPref = (opts.velocity != null && opts.velocity < 0.55) ? 'soft' : 'loud';
    const entry = findClosestEntry(bank, midi, velPref);
    if (!entry) return false;
    const buf = getDecodedBuffer(audioCtx, `${bank}:${entry.midi}:${entry.vel || 'loud'}`, entry);
    if (!buf) return false;

    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const semiShift = midi - (entry.midi || 60);
    src.playbackRate.setValueAtTime(Math.pow(2, semiShift / 12), startTime);

    const env = audioCtx.createGain();
    const safeGain = Math.max(0.002, Math.min(0.95, gainVal));
    const holdDur = Math.max(0.18, Math.min(buf.duration, (durSec || 1.2) + 0.35));
    env.gain.setValueAtTime(0.0005, startTime);
    env.gain.linearRampToValueAtTime(safeGain, startTime + 0.004);
    env.gain.setValueAtTime(safeGain * 0.96, startTime + Math.max(0.02, holdDur * 0.72));
    env.gain.exponentialRampToValueAtTime(0.0006, startTime + holdDur + 0.12);

    const bus = opts.dryOnly ? (destNode || audioCtx.destination) : getMasterBus(audioCtx, destNode);
    src.connect(env);
    env.connect(bus);
    src.start(startTime);
    src.stop(startTime + holdDur + 0.16);
    return true;
  }

  function playPercSample(audioCtx, destNode, role, startTime, gainVal = 0.45, opts = {}) {
    if (!audioCtx || !ensureLoaded() || !manifest) return false;
    const entry = manifest.entries.find((e) => e.bank === 'perc' && e.role === role);
    if (!entry) return false;
    const buf = getDecodedBuffer(audioCtx, `perc:${role}`, entry);
    if (!buf) return false;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const env = audioCtx.createGain();
    env.gain.setValueAtTime(Math.max(0.005, Math.min(1.2, gainVal)), startTime);
    const bus = opts.dryOnly ? (destNode || audioCtx.destination) : getMasterBus(audioCtx, destNode);
    src.connect(env);
    env.connect(bus);
    src.start(startTime);
    return true;
  }

  function playMetronomeSample(audioCtx, destNode, tone, isDownbeat, startTime, gainVal = 0.36) {
    const prefix = tone === 'cowbell' ? 'metro_cow' : (tone === 'elec' || tone === 'digital' ? 'metro_elec' : 'metro_wood');
    const role = `${prefix}_${isDownbeat ? 'hi' : 'lo'}`;
    return playPercSample(audioCtx, destNode, role, startTime, gainVal, { dryOnly: true });
  }

  function setReverbConfig(mode, mix) {
    if (typeof mode === 'string') reverbState.mode = mode;
    if (Number.isFinite(Number(mix))) reverbState.mix = Math.max(0, Math.min(0.65, Number(mix)));
    reverbState.enabled = reverbState.mode !== 'off';
  }

  function getReverbConfig() {
    return { ...reverbState };
  }

  function getStatus() {
    const ok = ensureLoaded();
    return {
      ready: ok,
      samples: ok && manifest ? manifest.entries.length : 0,
      sampleRate: ok && manifest ? manifest.sr : 0,
      reverb: getReverbConfig()
    };
  }

  globalScope.StudioSampler = {
    ensureLoaded,
    prepare,
    playPitchedNote,
    playPercSample,
    playMetronomeSample,
    setReverbConfig,
    getReverbConfig,
    getStatus
  };
})(typeof window !== 'undefined' ? window : globalThis);
