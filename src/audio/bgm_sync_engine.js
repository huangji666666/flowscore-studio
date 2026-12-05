// OpenScoreFlow v26.0 BGM Beat-Map, Waveform Peaks, First-Effective-Note Auto-Sync & 4-Channel Mixer Engine

function defaultAudioSyncConfig() {
  return {
    bgmName: '',
    bgmMime: '',
    bgmDurationSec: 0,
    downbeatSec: 0,
    firstNoteBeatOffset: 0,
    anchors: [], // [{ bar: 1-based, beat: 0-based, timeSec }]
    mix: {
      bgmVol: 1.0, bgmMuted: false, bgmSolo: false, bgmOffsetMs: 0,
      videoVol: 1.0, videoMuted: false, videoSolo: false,
      synthVol: 0.72, synthMuted: false, synthSolo: false,
      metroVol: 0.55, metroMuted: false, metroSolo: false
    },
    loopEnabled: false,
    loopStartBar: 1,
    loopEndBar: 4
  };
}

function ensureScoreAudioSync(score) {
  if (!score) return defaultAudioSyncConfig();
  const base = defaultAudioSyncConfig();
  if (!score.audioSync || typeof score.audioSync !== 'object') {
    score.audioSync = base;
    if (typeof score.editStart === 'number' && Number.isFinite(score.editStart)) {
      score.audioSync.downbeatSec = score.editStart;
    }
    if (Array.isArray(score.editAnchors) && score.editAnchors.length) {
      score.audioSync.anchors = score.editAnchors.map((a) => ({
        bar: Math.max(1, Number(a.bar) || 1),
        beat: Math.max(0, Number(a.beat) || 0),
        timeSec: Number(a.timeSec ?? a.time) || 0
      }));
    }
  } else {
    // Normalize strictly in-place so live faders, mute/solo & alignment drags never lose their object reference
    const cur = score.audioSync;
    for (const [k, v] of Object.entries(base)) {
      if (k === 'mix' || k === 'anchors') continue;
      if (cur[k] === undefined) cur[k] = v;
    }
    if (!cur.mix || typeof cur.mix !== 'object') {
      cur.mix = base.mix;
    } else {
      for (const [mk, mv] of Object.entries(base.mix)) {
        if (cur.mix[mk] === undefined) cur.mix[mk] = mv;
      }
    }
    if (!Array.isArray(cur.anchors)) cur.anchors = [];
  }
  return score.audioSync;
}

function getScoreBeatTimeSec(score, bar1Based, beatOffset) {
  const measures = score?.measures || [];
  const spb = 60 / Math.max(30, Number(score?.bpm) || 96);
  const idx = Math.max(0, Math.min(measures.length, Math.floor((bar1Based || 1) - 1)));
  let totalBeats = 0;
  for (let i = 0; i < idx; i++) {
    const m = measures[i];
    totalBeats += typeof getMeasureEffectiveBeats === 'function'
      ? getMeasureEffectiveBeats(m, score)
      : (Number(m?.effectiveBeats) || Number(score?.beatsPerBar) || 4);
  }
  return (totalBeats + (Number(beatOffset) || 0)) * spb;
}

function buildMonotonicTimeMapPoints(score) {
  const sync = ensureScoreAudioSync(score);
  const downbeat = Number(sync.downbeatSec) || 0;
  const raw = [{ timeSec: downbeat, scoreSec: 0, bar: 1, beat: 0, isDownbeat: true }];
  const sorted = [...(sync.anchors || [])]
    .filter((a) => Number.isFinite(a.timeSec) && Number.isFinite(a.bar))
    .sort((a, b) => (a.bar - b.bar) || ((a.beat || 0) - (b.beat || 0)));
  for (const a of sorted) {
    const scoreSec = getScoreBeatTimeSec(score, a.bar, a.beat || 0);
    if (scoreSec <= 0.001) {
      raw[0].timeSec = a.timeSec;
      continue;
    }
    if (a.timeSec > raw[raw.length - 1].timeSec + 0.02 && scoreSec > raw[raw.length - 1].scoreSec + 0.01) {
      raw.push({ timeSec: a.timeSec, scoreSec, bar: a.bar, beat: a.beat || 0 });
    }
  }
  return raw;
}

function mediaTimeToScoreTime(scoreOrTime, timeOrScore) {
  const isTimeFirst = typeof scoreOrTime === 'number';
  const mediaSec = isTimeFirst ? scoreOrTime : (Number(timeOrScore) || 0);
  const score = isTimeFirst ? timeOrScore : scoreOrTime;
  const pts = buildMonotonicTimeMapPoints(score);
  const tempoScale = Math.max(0.25, Math.min(4, (Number(score?.editBpm) || Number(score?.bpm) || 96) / Math.max(30, Number(score?.bpm) || 96)));
  if (mediaSec <= pts[0].timeSec) {
    return Math.max(0, (mediaSec - pts[0].timeSec) * tempoScale);
  }
  for (let i = 1; i < pts.length; i++) {
    if (mediaSec <= pts[i].timeSec) {
      const a = pts[i - 1];
      const b = pts[i];
      const ratio = (mediaSec - a.timeSec) / Math.max(0.0001, b.timeSec - a.timeSec);
      return a.scoreSec + ratio * (b.scoreSec - a.scoreSec);
    }
  }
  const last = pts[pts.length - 1];
  if (pts.length >= 2) {
    const prev = pts[pts.length - 2];
    const tailRate = (last.scoreSec - prev.scoreSec) / Math.max(0.0001, last.timeSec - prev.timeSec);
    return last.scoreSec + (mediaSec - last.timeSec) * tailRate;
  }
  return last.scoreSec + (mediaSec - last.timeSec) * tempoScale;
}

function scoreTimeToMediaTime(scoreOrTime, timeOrScore) {
  const isTimeFirst = typeof scoreOrTime === 'number';
  const scoreSec = isTimeFirst ? scoreOrTime : (Number(timeOrScore) || 0);
  const score = isTimeFirst ? timeOrScore : scoreOrTime;
  const pts = buildMonotonicTimeMapPoints(score);
  const tempoScale = Math.max(0.25, Math.min(4, (Number(score?.editBpm) || Number(score?.bpm) || 96) / Math.max(30, Number(score?.bpm) || 96)));
  if (scoreSec <= 0) return pts[0].timeSec;
  for (let i = 1; i < pts.length; i++) {
    if (scoreSec <= pts[i].scoreSec) {
      const a = pts[i - 1];
      const b = pts[i];
      const ratio = (scoreSec - a.scoreSec) / Math.max(0.0001, b.scoreSec - a.scoreSec);
      return a.timeSec + ratio * (b.timeSec - a.timeSec);
    }
  }
  const last = pts[pts.length - 1];
  if (pts.length >= 2) {
    const prev = pts[pts.length - 2];
    const invRate = (last.timeSec - prev.timeSec) / Math.max(0.0001, last.scoreSec - prev.scoreSec);
    return last.timeSec + (scoreSec - last.scoreSec) * invRate;
  }
  return last.timeSec + (scoreSec - last.scoreSec) / tempoScale;
}

function getSegmentBpms(score) {
  const pts = buildMonotonicTimeMapPoints(score);
  const baseBpm = Number(score?.bpm) || 96;
  const segments = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const scoreBeats = (b.scoreSec - a.scoreSec) * (baseBpm / 60);
    const dt = Math.max(0.05, b.timeSec - a.timeSec);
    const actualBpm = +(scoreBeats * 60 / dt).toFixed(1);
    segments.push({ fromBar: a.bar, toBar: b.bar, bpm: actualBpm, fromSec: a.timeSec, toSec: b.timeSec });
  }
  return segments;
}

function computeWaveformPeaks(channelData, bucketCount) {
  const count = Math.max(64, Math.min(4096, bucketCount || 800));
  const peaks = new Float32Array(count);
  if (!channelData || !channelData.length) return peaks;
  const step = channelData.length / count;
  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * step);
    const end = Math.min(channelData.length, Math.max(start + 1, Math.floor((i + 1) * step)));
    let maxAbs = 0;
    const stride = end - start > 512 ? Math.floor((end - start) / 256) : 1;
    for (let j = start; j < end; j += stride) {
      const v = Math.abs(channelData[j]);
      if (v > maxAbs) maxAbs = v;
    }
    peaks[i] = maxAbs;
  }
  return peaks;
}

function estimateOnsetsAndBpm(channelData, sampleRate) {
  if (!channelData || !channelData.length || !sampleRate) {
    return { bpm: null, confidence: 0, onsetsSec: [] };
  }
  const hop = Math.max(128, Math.round(sampleRate * 0.01)); // 10ms energy frames
  const frameCount = Math.floor(channelData.length / hop);
  if (frameCount < 40) return { bpm: null, confidence: 0, onsetsSec: [] };

  const energy = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    let sum = 0;
    const off = f * hop;
    for (let i = 0; i < hop; i += 2) {
      const s = channelData[off + i];
      sum += s * s;
    }
    energy[f] = Math.sqrt(sum / (hop / 2));
  }

  const flux = new Float32Array(frameCount);
  let meanFlux = 0;
  for (let f = 1; f < frameCount; f++) {
    const diff = energy[f] - energy[f - 1];
    flux[f] = diff > 0 ? diff : 0;
    meanFlux += flux[f];
  }
  meanFlux /= frameCount;
  let varFlux = 0;
  for (let f = 1; f < frameCount; f++) {
    const d = flux[f] - meanFlux;
    varFlux += d * d;
  }
  const stdFlux = Math.sqrt(varFlux / frameCount);
  const threshold = meanFlux + stdFlux * 1.35;
  const minGapFrames = Math.max(8, Math.round(0.16 / (hop / sampleRate)));
  const onsetsSec = [];
  let lastPeak = -minGapFrames;

  for (let f = 2; f < frameCount - 2; f++) {
    if (f - lastPeak < minGapFrames) continue;
    const v = flux[f];
    if (v > threshold && v >= flux[f - 1] && v >= flux[f + 1]) {
      onsetsSec.push(+(f * hop / sampleRate).toFixed(3));
      lastPeak = f;
    }
  }

  if (onsetsSec.length < 4) return { bpm: null, confidence: 0, onsetsSec };

  // Autocorrelation-like interval histogram across [55..195] BPM
  const bpmBins = new Float32Array(200);
  for (let i = 0; i < onsetsSec.length; i++) {
    for (let j = i + 1; j < Math.min(onsetsSec.length, i + 6); j++) {
      const dt = onsetsSec[j] - onsetsSec[i];
      if (dt < 0.28 || dt > 1.35) continue;
      let cand = 60 / dt;
      while (cand < 62) cand *= 2;
      while (cand > 180) cand /= 2;
      const b = Math.round(cand);
      if (b >= 55 && b <= 195) {
        bpmBins[b] += 1;
        if (b > 55) bpmBins[b - 1] += 0.45;
        if (b < 195) bpmBins[b + 1] += 0.45;
      }
    }
  }
  let bestBpm = 100;
  let bestScore = 0;
  let totalScore = 0;
  for (let b = 55; b <= 195; b++) {
    totalScore += bpmBins[b];
    if (bpmBins[b] > bestScore) {
      bestScore = bpmBins[b];
      bestBpm = b;
    }
  }
  const confidence = totalScore > 0 ? Math.min(1, +(bestScore / (totalScore * 0.14)).toFixed(2)) : 0;
  return { bpm: bestScore > 2 ? bestBpm : null, confidence, onsetsSec };
}

function snapTimeToNearestOnset(timeSec, onsetsSec, maxSnapSec = 0.085) {
  if (!onsetsSec || !onsetsSec.length) return { timeSec, snapped: false };
  let best = timeSec;
  let bestDist = maxSnapSec;
  for (let i = 0; i < onsetsSec.length; i++) {
    const d = Math.abs(onsetsSec[i] - timeSec);
    if (d < bestDist) {
      bestDist = d;
      best = onsetsSec[i];
    }
  }
  return { timeSec: +best.toFixed(3), snapped: best !== timeSec };
}

function findFirstEffectiveNoteBeat(score) {
  if (!score || !Array.isArray(score.measures) || !score.measures.length) return 0;
  const sync = ensureScoreAudioSync(score);
  if (score.matteOnly) {
    return Math.max(0, Number(sync.firstNoteBeatOffset) || 0);
  }
  let accumBeats = 0;
  for (let i = 0; i < score.measures.length; i++) {
    const m = score.measures[i];
    const events = Array.isArray(m && m.events)
      ? [...m.events].sort((a, b) => (Number(a && a.beat) || 0) - (Number(b && b.beat) || 0))
      : [];
    for (let j = 0; j < events.length; j++) {
      const ev = events[j];
      if (!ev || ev.isRestEvent) continue;
      const notes = Array.isArray(ev.notes) ? ev.notes : [];
      const hasSoundingNote = notes.some((n) => n && !n.isRest && !n.isTiedDest);
      if (hasSoundingNote) {
        return +(accumBeats + Math.max(0, Number(ev.beat) || 0)).toFixed(4);
      }
    }
    accumBeats += typeof getMeasureEffectiveBeats === 'function'
      ? getMeasureEffectiveBeats(m, score)
      : (Number(m && m.effectiveBeats) || Number(score.beatsPerBar) || 4);
  }
  return Math.max(0, Number(sync.firstNoteBeatOffset) || 0);
}

function detectFirstEffectiveAudioOnset(channelData, sampleRate, onsetsSec) {
  if (!channelData || !channelData.length || !sampleRate) {
    return (Array.isArray(onsetsSec) && onsetsSec.length) ? Number(onsetsSec[0]) || 0 : 0;
  }
  const hop = Math.max(128, Math.round(sampleRate * 0.01)); // 10ms RMS window
  const frameCount = Math.floor(channelData.length / hop);
  if (frameCount < 4) return 0;

  const energy = new Float32Array(frameCount);
  let maxEnergy = 0;
  for (let f = 0; f < frameCount; f++) {
    let sum = 0;
    const off = f * hop;
    const step = hop > 512 ? 2 : 1;
    let cnt = 0;
    for (let i = 0; i < hop; i += step) {
      const s = channelData[off + i];
      sum += s * s;
      cnt++;
    }
    const rms = Math.sqrt(sum / Math.max(1, cnt));
    energy[f] = rms;
    if (rms > maxEnergy) maxEnergy = rms;
  }
  if (maxEnergy < 0.004) return 0;

  const sampleStride = Math.max(1, Math.floor(frameCount / 600));
  const sampled = [];
  for (let f = 0; f < frameCount; f += sampleStride) sampled.push(energy[f]);
  sampled.sort((a, b) => a - b);
  const q25 = sampled[Math.floor(sampled.length * 0.25)] || 0;
  const noiseFloor = Math.min(maxEnergy * 0.14, q25);
  const threshold = Math.max(noiseFloor * 3.4, maxEnergy * 0.085, 0.012);

  let attackFrame = -1;
  for (let f = 0; f < frameCount - 1; f++) {
    if (energy[f] >= threshold && energy[f + 1] >= threshold * 0.82) {
      attackFrame = f;
      break;
    }
  }
  if (attackFrame < 0) {
    return (Array.isArray(onsetsSec) && onsetsSec.length) ? Number(onsetsSec[0]) || 0 : 0;
  }

  const riseFloor = Math.max(noiseFloor * 1.45, threshold * 0.28);
  let startFrame = attackFrame;
  const minBack = Math.max(0, attackFrame - 6);
  while (startFrame > minBack && energy[startFrame - 1] >= riseFloor && energy[startFrame - 1] <= energy[startFrame]) {
    startFrame--;
  }
  let firstSec = (startFrame * hop) / sampleRate;
  if (Array.isArray(onsetsSec) && onsetsSec.length) {
    for (let i = 0; i < onsetsSec.length; i++) {
      const ot = Number(onsetsSec[i]);
      if (Number.isFinite(ot) && Math.abs(ot - firstSec) <= 0.045) {
        firstSec = Math.min(firstSec, ot);
        break;
      }
    }
  }
  return +Math.max(0, firstSec).toFixed(3);
}

function autoAlignFirstNoteToAudio(score) {
  if (!score) return null;
  const wave = BgmRuntime.getActiveWaveData(score);
  if (!wave) return null;
  const firstAudioOnsetSec = typeof wave.firstOnsetSec === 'number' && Number.isFinite(wave.firstOnsetSec)
    ? wave.firstOnsetSec
    : ((Array.isArray(wave.onsetsSec) && wave.onsetsSec.length) ? Number(wave.onsetsSec[0]) || 0 : 0);
  const firstEffectiveBeat = findFirstEffectiveNoteBeat(score);
  const spb = 60 / Math.max(30, Number(score.bpm) || 96);
  const firstEffectiveScoreSec = firstEffectiveBeat * spb;
  const downbeatSec = +Math.max(0, firstAudioOnsetSec - firstEffectiveScoreSec).toFixed(3);
  return { downbeatSec, firstAudioOnsetSec, firstEffectiveBeat, estimatedBpm: wave.estimatedBpm || null };
}

function createTapTempoTracker() {
  let taps = [];
  return {
    tap(nowMs) {
      const t = Number.isFinite(nowMs) ? nowMs : performance.now();
      if (taps.length && t - taps[taps.length - 1] > 2600) taps = [];
      taps.push(t);
      if (taps.length > 8) taps.shift();
      if (taps.length < 2) return null;
      let sum = 0;
      for (let i = 1; i < taps.length; i++) sum += taps[i] - taps[i - 1];
      const avgMs = sum / (taps.length - 1);
      if (avgMs <= 180) return null;
      return Math.max(40, Math.min(230, Math.round(60000 / avgMs)));
    },
    reset() { taps = []; }
  };
}

// Editroom (MIT) inspired spectral-flux + sub-150Hz bass-flux beat tracker & variable-tempo bar anchor generator
function analyzeMusicBeatsEditroom(samples, sampleRate, beatsPerBar = 4) {
  if (!samples || !samples.length || !sampleRate) {
    return { bpm: null, confidence: 0, beatsSec: [], downbeatsSec: [], barPhase: 0, onsetsSec: [] };
  }
  const N = 1024;
  const hop = 256;
  const fps = sampleRate / hop;
  const numFrames = Math.floor((samples.length - N) / hop);
  if (numFrames < 16) {
    return { bpm: null, confidence: 0, beatsSec: [], downbeatsSec: [], barPhase: 0, onsetsSec: [] };
  }
  const half = N >> 1;
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (N - 1)));
  const bassMaxBin = Math.max(2, Math.min(half, Math.round((150 / (sampleRate * 0.5)) * half)));
  const flux = new Float32Array(numFrames);
  const bassFlux = new Float32Array(numFrames);
  const prevMag = new Float32Array(half + 1);
  const re = new Float32Array(N);
  const im = new Float32Array(N);

  const runFft = (r, m) => {
    if (typeof MixMasterEngine !== 'undefined' && MixMasterEngine?.fftRadix2) {
      MixMasterEngine.fftRadix2(r, m, false);
      return;
    }
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let t = r[i]; r[i] = r[j]; r[j] = t;
        t = m[i]; m[i] = m[j]; m[j] = t;
      }
    }
    for (let len = 2; len <= N; len <<= 1) {
      const h = len >> 1;
      const ang = (-2 * Math.PI) / len;
      const wLR = Math.cos(ang), wLI = Math.sin(ang);
      for (let i = 0; i < N; i += len) {
        let wR = 1, wI = 0;
        for (let j = 0; j < h; j++) {
          const uR = r[i + j], uI = m[i + j];
          const vR = r[i + j + h] * wR - m[i + j + h] * wI;
          const vI = r[i + j + h] * wI + m[i + j + h] * wR;
          r[i + j] = uR + vR; m[i + j] = uI + vI;
          r[i + j + h] = uR - vR; m[i + j + h] = uI - vI;
          const nw = wR * wLR - wI * wLI;
          wI = wR * wLI + wI * wLR; wR = nw;
        }
      }
    }
  };

  for (let f = 0; f < numFrames; f++) {
    const off = f * hop;
    for (let i = 0; i < N; i++) {
      re[i] = samples[off + i] * win[i];
      im[i] = 0;
    }
    runFft(re, im);
    let sf = 0;
    let bf = 0;
    for (let k = 1; k <= half; k++) {
      const mag = Math.log1p(Math.hypot(re[k], im[k]));
      const diff = mag - prevMag[k];
      if (diff > 0) {
        sf += diff;
        if (k <= bassMaxBin) bf += diff;
      }
      prevMag[k] = mag;
    }
    flux[f] = sf;
    bassFlux[f] = bf;
  }

  // 0.25s moving-average detrending
  const detrendHalf = Math.max(2, Math.round(0.125 * fps));
  const odf = new Float32Array(numFrames);
  const bassOdf = new Float32Array(numFrames);
  let maxOdf = 0;
  for (let f = 0; f < numFrames; f++) {
    const a = Math.max(0, f - detrendHalf);
    const b = Math.min(numFrames - 1, f + detrendHalf);
    let s1 = 0, s2 = 0;
    for (let j = a; j <= b; j++) { s1 += flux[j]; s2 += bassFlux[j]; }
    const cnt = b - a + 1;
    const v1 = Math.max(0, flux[f] - s1 / cnt);
    const v2 = Math.max(0, bassFlux[f] - s2 / cnt);
    odf[f] = v1;
    bassOdf[f] = v2;
    if (v1 > maxOdf) maxOdf = v1;
  }
  if (maxOdf < 1e-4) {
    return { bpm: null, confidence: 0, beatsSec: [], downbeatsSec: [], barPhase: 0, onsetsSec: [] };
  }
  for (let f = 0; f < numFrames; f++) {
    odf[f] /= maxOdf;
    bassOdf[f] /= maxOdf;
  }

  // 70..180 BPM octave-weighted autocorrelation
  const minLag = Math.max(4, Math.floor((60 / 180) * fps));
  const maxLag = Math.min(Math.floor(numFrames * 0.45), Math.ceil((60 / 70) * fps));
  const acf = new Float32Array(maxLag + 1);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    const lim = numFrames - lag;
    for (let f = 0; f < lim; f++) s += odf[f] * odf[f + lag];
    acf[lag] = s / Math.max(1, lim);
  }
  let bestLag = minLag;
  let bestScore = -1;
  let sumScore = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * fps) / lag;
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 118) / 0.48, 2));
    const dblLag = lag * 2;
    const halfLag = Math.round(lag * 0.5);
    const harm = (dblLag <= maxLag ? acf[dblLag] * 0.45 : 0) + (halfLag >= minLag ? acf[halfLag] * 0.25 : 0);
    const score = (acf[lag] + harm) * prior;
    sumScore += score;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }
  let refinedLag = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const y0 = acf[bestLag - 1], y1 = acf[bestLag], y2 = acf[bestLag + 1];
    const denom = 2 * (y0 - 2 * y1 + y2);
    if (Math.abs(denom) > 1e-9) {
      refinedLag = bestLag + Math.max(-0.5, Math.min(0.5, (y0 - y2) / denom));
    }
  }
  const bpm = +((60 * fps) / refinedLag).toFixed(1);
  const confidence = +Math.min(1, bestScore / Math.max(1e-6, (sumScore / Math.max(1, maxLag - minLag + 1)) * 2.8)).toFixed(2);

  const onsetsSec = [];
  const minPeakGap = Math.max(3, Math.round(0.065 * fps));
  let lastPeak = -minPeakGap;
  for (let f = 1; f < numFrames - 1; f++) {
    if (odf[f] > 0.16 && odf[f] >= odf[f - 1] && odf[f] >= odf[f + 1] && (f - lastPeak) >= minPeakGap) {
      onsetsSec.push(+((f * hop) / sampleRate).toFixed(3));
      lastPeak = f;
    }
  }

  const periodFrames = refinedLag;
  const phaseSteps = Math.max(8, Math.round(periodFrames));
  let bestPhase = 0;
  let bestPhaseScore = -1;
  for (let p = 0; p < phaseSteps; p++) {
    let sc = 0;
    for (let pos = p; pos < numFrames; pos += periodFrames) {
      const idx = Math.round(pos);
      const a = Math.max(0, idx - 1);
      const b = Math.min(numFrames - 1, idx + 1);
      sc += Math.max(odf[a], odf[idx], odf[b]);
    }
    if (sc > bestPhaseScore) { bestPhaseScore = sc; bestPhase = p; }
  }

  const beatsFrame = [];
  const searchWin = Math.max(2, Math.round(periodFrames * 0.16));
  let cur = bestPhase;
  let curPeriod = periodFrames;
  while (cur < numFrames) {
    const a = Math.max(0, Math.round(cur) - searchWin);
    const b = Math.min(numFrames - 1, Math.round(cur) + searchWin);
    let bestIdx = Math.round(cur);
    let bestVal = odf[bestIdx] * 1.05;
    for (let j = a; j <= b; j++) {
      const distPen = 1 - 0.18 * (Math.abs(j - cur) / Math.max(1, searchWin));
      const v = odf[j] * distPen;
      if (v > bestVal) { bestVal = v; bestIdx = j; }
    }
    const chosen = bestVal > 0.14 ? bestIdx : cur;
    if (beatsFrame.length > 0) {
      const observed = chosen - beatsFrame[beatsFrame.length - 1];
      if (observed > periodFrames * 0.78 && observed < periodFrames * 1.24) {
        curPeriod = curPeriod * 0.85 + observed * 0.15;
      }
    }
    beatsFrame.push(chosen);
    cur = chosen + curPeriod;
  }

  const bpb = Math.max(2, Math.min(12, Math.round(beatsPerBar) || 4));
  let barPhase = 0;
  let bestBarScore = -1;
  for (let ph = 0; ph < bpb; ph++) {
    let sc = 0, cnt = 0;
    for (let i = ph; i < beatsFrame.length; i += bpb) {
      const idx = Math.max(0, Math.min(numFrames - 1, Math.round(beatsFrame[i])));
      const w0 = Math.max(0, idx - 1), w1 = Math.min(numFrames - 1, idx + 1);
      let bPeak = 0, oPeak = 0;
      for (let j = w0; j <= w1; j++) {
        if (bassOdf[j] > bPeak) bPeak = bassOdf[j];
        if (odf[j] > oPeak) oPeak = odf[j];
      }
      sc += bPeak * 2.4 + oPeak;
      cnt++;
    }
    const avg = sc / Math.max(1, cnt);
    if (avg > bestBarScore) { bestBarScore = avg; barPhase = ph; }
  }

  const beatsSec = beatsFrame.map((f) => +((f * hop) / sampleRate).toFixed(3));
  const downbeatsSec = [];
  for (let i = barPhase; i < beatsSec.length; i += bpb) downbeatsSec.push(beatsSec[i]);
  return { bpm, confidence, beatsSec, downbeatsSec, barPhase, onsetsSec };
}

async function autoTrackVariableTempoAnchors(score) {
  if (!score) return { ok: false, reason: 'no_score' };
  const bgmEntry = BgmRuntime.buffers.get(score.id);
  let samples = null;
  let sampleRate = 48000;
  if (bgmEntry && bgmEntry.buffer) {
    samples = bgmEntry.buffer.getChannelData(0);
    sampleRate = bgmEntry.buffer.sampleRate;
  }
  if (!samples) {
    const wave = BgmRuntime.getActiveWaveData(score);
    if (wave && Array.isArray(wave.onsetsSec) && wave.onsetsSec.length >= 4) {
      const sync = ensureScoreAudioSync(score);
      const maxBars = Math.max(1, (score.measures || []).length);
      const bpb = Math.max(1, Number(score.beatsPerBar) || 4);
      const secPerBar = (60 / Math.max(30, Number(score.bpm) || 96)) * bpb;
      const start = wave.firstOnsetSec ?? wave.onsetsSec[0] ?? 0;
      sync.downbeatSec = +start.toFixed(3);
      const anchors = [];
      for (let bar = 3; bar <= maxBars; bar += 2) {
        const expected = start + (bar - 1) * secPerBar;
        const snapped = snapTimeToNearestOnset(expected, wave.onsetsSec, 0.14);
        if (snapped.snapped) anchors.push({ bar, beat: 0, timeSec: snapped.timeSec });
      }
      sync.anchors = anchors;
      return { ok: true, bpm: score.bpm, anchorsCount: anchors.length, downbeatSec: sync.downbeatSec, source: 'onsets' };
    }
    return { ok: false, reason: 'no_audio' };
  }
  const bpb = Math.max(2, Number(score.beatsPerBar) || 4);
  const source = `${analyzeMusicBeatsEditroom}\nonmessage = ({data}) => {
    postMessage(analyzeMusicBeatsEditroom(data.samples, data.sampleRate, data.bpb));
  };`;
  const res = await runLocalWorker(source, { samples, sampleRate, bpb });
  if (!res.bpm || !res.downbeatsSec.length) return { ok: false, reason: 'no_beats' };
  const sync = ensureScoreAudioSync(score);
  const maxBars = Math.max(1, (score.measures || []).length);
  sync.downbeatSec = res.downbeatsSec[0];
  const anchors = [];
  const stepBars = res.downbeatsSec.length > 24 ? 2 : 1;
  for (let i = stepBars; i < res.downbeatsSec.length && (i + 1) <= maxBars; i += stepBars) {
    anchors.push({ bar: i + 1, beat: 0, timeSec: res.downbeatsSec[i] });
  }
  sync.anchors = anchors;
  return {
    ok: true,
    bpm: Math.round(res.bpm),
    confidence: res.confidence,
    anchorsCount: anchors.length,
    downbeatSec: sync.downbeatSec,
    barPhase: res.barPhase,
    source: 'editroom_fft'
  };
}

// Runtime BGM Asset Store (IndexedDB 'bgm_assets' + decoded memory cache)
const BgmRuntime = {
  dbName: 'OpenScoreFlow_BGM_Assets_v25',
  buffers: new Map(), // scoreId -> { buffer, peaks, onsetsSec, estimatedBpm, confidence, objectUrl }
  videoTrackBuffers: new Map(), // scoreId -> { peaks, onsetsSec, estimatedBpm, confidence, durationSec }
  sourceNode: null,
  gainNode: null,
  startedAtCtx: 0,
  startedMediaSec: 0,
  isPlaying: false,

  async openDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
      let settled = false;
      const done = (ok, val) => {
        if (settled) {
          if (ok && val && typeof val.close === 'function') {
            try { val.close(); } catch (_) {}
          }
          return;
        }
        settled = true;
        clearTimeout(timer);
        if (ok) resolve(val);
        else reject(val);
      };
      const timer = setTimeout(() => done(false, new Error('IndexedDB open timeout')), 2500);
      try {
        const req = indexedDB.open(this.dbName, 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs', { keyPath: 'scoreId' });
        };
        req.onsuccess = () => done(true, req.result);
        req.onerror = () => done(false, req.error || new Error('IndexedDB open error'));
        req.onblocked = () => done(false, new Error('IndexedDB blocked'));
      } catch (err) {
        done(false, err);
      }
    });
  },

  async saveBlob(scoreId, blob, name) {
    let db = null;
    try {
      db = await this.openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('blobs', 'readwrite');
        tx.objectStore('blobs').put({ scoreId, blob, name, mime: blob.type || 'audio/mpeg', savedAt: Date.now() });
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      console.warn('BGM persist skipped:', err);
    } finally {
      if (db) { try { db.close(); } catch (_) {} }
    }
  },

  async loadBlob(scoreId) {
    let db = null;
    try {
      db = await this.openDb();
      return await new Promise((resolve) => {
        const tx = db.transaction('blobs', 'readonly');
        const req = tx.objectStore('blobs').get(scoreId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (_) {
      return null;
    } finally {
      if (db) { try { db.close(); } catch (_) {} }
    }
  },

  async deleteBlob(scoreId) {
    this.stop();
    const prev = this.buffers.get(scoreId);
    if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
    this.buffers.delete(scoreId);
    let db = null;
    try {
      db = await this.openDb();
      await new Promise((resolve) => {
        const tx = db.transaction('blobs', 'readwrite');
        tx.objectStore('blobs').delete(scoreId);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch (_) {}
    finally {
      if (db) { try { db.close(); } catch (_) {} }
    }
  },

  async decodeForScore(score, blobOrFile, name, persist = true) {
    if (!score || !blobOrFile) return null;
    ensureAudio();
    const arr = await blobOrFile.arrayBuffer();
    const audioBuffer = await audioCtx.decodeAudioData(arr.slice(0));
    const mono = audioBuffer.getChannelData(0);
    const peaks = computeWaveformPeaks(mono, 960);
    const est = estimateOnsetsAndBpm(mono, audioBuffer.sampleRate);
    const firstOnsetSec = detectFirstEffectiveAudioOnset(mono, audioBuffer.sampleRate, est.onsetsSec);
    const prev = this.buffers.get(score.id);
    if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
    const entry = {
      buffer: audioBuffer,
      peaks,
      onsetsSec: est.onsetsSec,
      firstOnsetSec,
      estimatedBpm: est.bpm,
      confidence: est.confidence,
      durationSec: audioBuffer.duration,
      objectUrl: URL.createObjectURL(blobOrFile)
    };
    this.buffers.set(score.id, entry);
    const sync = ensureScoreAudioSync(score);
    sync.bgmName = name || blobOrFile.name || 'BGM 伴奏';
    sync.bgmMime = blobOrFile.type || 'audio/mpeg';
    sync.bgmDurationSec = audioBuffer.duration;
    if (persist) {
      await this.saveBlob(score.id, blobOrFile, sync.bgmName);
      if (typeof persistScoreToBrowserCache === 'function') await persistScoreToBrowserCache(score);
    }
    return entry;
  },

  registerVideoAudioBuffer(score, audioBuffer) {
    if (!score || !audioBuffer) return null;
    const mono = audioBuffer.getChannelData(0);
    const peaks = computeWaveformPeaks(mono, 960);
    const est = estimateOnsetsAndBpm(mono, audioBuffer.sampleRate);
    const firstOnsetSec = detectFirstEffectiveAudioOnset(mono, audioBuffer.sampleRate, est.onsetsSec);
    const entry = {
      peaks,
      onsetsSec: est.onsetsSec,
      firstOnsetSec,
      estimatedBpm: est.bpm,
      confidence: est.confidence,
      durationSec: audioBuffer.duration
    };
    this.videoTrackBuffers.set(score.id, entry);
    return entry;
  },

  getActiveWaveData(score) {
    if (!score) return null;
    if (this.buffers.has(score.id)) return { source: 'bgm', ...this.buffers.get(score.id) };
    if (this.videoTrackBuffers.has(score.id)) return { source: 'video', ...this.videoTrackBuffers.get(score.id) };
    return null;
  },

  async hydrateScoreBgm(score) {
    if (!score) return null;
    if (this.buffers.has(score.id)) return this.buffers.get(score.id);
    const rec = await this.loadBlob(score.id);
    if (rec && rec.blob) {
      return this.decodeForScore(score, rec.blob, rec.name || score.audioSync?.bgmName, false);
    }
    // Also hydrate embedded Guitar Pro backing track if present
    if (score.backing && score.backing.data) {
      try {
        const blob = await (await fetch(score.backing.data)).blob();
        return this.decodeForScore(score, blob, score.backing.name || 'GP 内嵌伴奏', false);
      } catch (_) {}
    }
    return null;
  },

  getEffectiveMixGains(score) {
    const m = ensureScoreAudioSync(score).mix;
    const anySolo = !!(m.bgmSolo || m.videoSolo || m.synthSolo || m.metroSolo);
    const calc = (vol, muted, solo) => {
      if (muted) return 0;
      if (anySolo && !solo) return 0;
      return Math.max(0, Math.min(1.5, Number(vol) ?? 1));
    };
    return {
      bgm: calc(m.bgmVol, m.bgmMuted, m.bgmSolo),
      video: calc(m.videoVol, m.videoMuted, m.videoSolo),
      synth: calc(m.synthVol, m.synthMuted, m.synthSolo),
      metro: calc(m.metroVol, m.metroMuted, m.metroSolo)
    };
  },

  start(score, mediaSec, speed = 1.0, destination = null) {
    this.stop();
    const entry = this.buffers.get(score.id);
    if (!entry || !entry.buffer) return false;
    ensureAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const gains = this.getEffectiveMixGains(score);
    const sync = ensureScoreAudioSync(score);
    const offsetSec = (Number(sync.mix.bgmOffsetMs) || 0) / 1000;
    const playAt = mediaSec + offsetSec;
    const src = audioCtx.createBufferSource();
    src.buffer = entry.buffer;
    src.playbackRate.value = Math.max(0.5, Math.min(1.5, Number(speed) || 1.0));
    const gain = audioCtx.createGain();
    gain.gain.value = gains.bgm;
    src.connect(gain);
    const liveTarget = (!destination && typeof MixMasterEngine !== 'undefined' && MixMasterEngine?.LiveMixBus)
      ? MixMasterEngine.LiveMixBus.getBgmInput(audioCtx, score)
      : null;
    gain.connect(destination || liveTarget || audioCtx.destination);
    if (playAt >= 0) {
      if (playAt < entry.buffer.duration) src.start(0, playAt);
    } else {
      src.start(audioCtx.currentTime + (-playAt) / src.playbackRate.value, 0);
    }
    this.sourceNode = src;
    this.gainNode = gain;
    this.startedAtCtx = audioCtx.currentTime;
    this.startedMediaSec = mediaSec;
    this.isPlaying = true;
    return true;
  },

  updateLiveMix(score, speed = 1.0) {
    if (this.gainNode) {
      const gains = this.getEffectiveMixGains(score);
      this.gainNode.gain.setTargetAtTime(gains.bgm, audioCtx.currentTime, 0.02);
    }
    if (this.sourceNode) {
      this.sourceNode.playbackRate.setTargetAtTime(Math.max(0.5, Math.min(1.5, Number(speed) || 1.0)), audioCtx.currentTime, 0.02);
    }
    if (state.vidElement && !state.vidUsingSynthetic4K) {
      const gains = this.getEffectiveMixGains(score);
      state.vidElement.volume = Math.min(1, gains.video);
      state.vidElement.muted = gains.video <= 0.001;
    }
  },

  stop() {
    if (this.sourceNode) {
      try { this.sourceNode.stop(); } catch (_) {}
      try { this.sourceNode.disconnect(); } catch (_) {}
      this.sourceNode = null;
    }
    if (this.gainNode) {
      try { this.gainNode.disconnect(); } catch (_) {}
      this.gainNode = null;
    }
    this.isPlaying = false;
  }
};

if (typeof window !== 'undefined') {
  window.ScoreTimeMap = {
    ensureScoreAudioSync,
    getScoreBeatTimeSec,
    buildMonotonicTimeMapPoints,
    mediaTimeToScoreTime,
    scoreTimeToMediaTime,
    getSegmentBpms,
    computeWaveformPeaks,
    estimateOnsetsAndBpm,
    snapTimeToNearestOnset,
    findFirstEffectiveNoteBeat,
    detectFirstEffectiveAudioOnset,
    autoAlignFirstNoteToAudio,
    analyzeMusicBeatsEditroom,
    autoTrackVariableTempoAnchors,
    createTapTempoTracker
  };
  window.BgmRuntime = BgmRuntime;
}
