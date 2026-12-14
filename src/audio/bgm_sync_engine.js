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

function scoreBeatSeconds(score) {
  if (score && typeof getSecPerBeat === 'function' && Number(score.bpm)) return getSecPerBeat(score);
  return (60 / Math.max(30, Number(score?.bpm) || 96)) * (score?.eventTimeUnit === 'quarter' ? 1 : 4 / (score?.beatUnit || 4));
}

function timeMapMeasureBeats(m, score) {
  return typeof getMeasureEffectiveBeats === 'function'
    ? getMeasureEffectiveBeats(m, score)
    : (Number(m?.effectiveBeats) || Number(score?.beatsPerBar) || 4);
}

function getScoreBeatTimeSec(score, bar1Based, beatOffset) {
  const measures = score?.measures || [];
  const idx = Math.max(0, Math.min(measures.length, Math.floor((bar1Based || 1) - 1)));
  let totalBeats = 0;
  if (score && typeof getMeasureStartBeat === 'function') {
    totalBeats = getMeasureStartBeat(score, idx);
  } else {
    for (let i = 0; i < idx; i++) totalBeats += timeMapMeasureBeats(measures[i], score);
  }
  return (totalBeats + (Number(beatOffset) || 0)) * scoreBeatSeconds(score);
}

const scoreTimeMapCache = new WeakMap();

// Timeline drags mutate anchors in place. Measure edits can also change every later bar.
function timeMapMatches(cache, anchors, measures, score) {
  if (cache.anchors.length !== anchors.length || cache.lengths.length !== measures.length) return false;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i], old = cache.anchors[i];
    if (a.bar !== old.bar || a.beat !== old.beat || a.timeSec !== old.timeSec) return false;
  }
  for (let i = 0; i < measures.length; i++) {
    if (timeMapMeasureBeats(measures[i], score) !== cache.lengths[i]) return false;
  }
  return true;
}

function timeMapPoints(score) {
  const sync = ensureScoreAudioSync(score);
  const downbeat = Number(sync.downbeatSec) || 0;
  const anchors = sync.anchors;
  const measures = score?.measures || [];
  const spb = scoreBeatSeconds(score);
  const cache = scoreTimeMapCache.get(score);
  if (cache && cache.downbeat === downbeat && cache.spb === spb && timeMapMatches(cache, anchors, measures, score)) {
    return cache.points;
  }
  const raw = [{ timeSec: downbeat, scoreSec: 0, bar: 1, beat: 0, isDownbeat: true }];
  if (!anchors.length) return raw;
  const starts = [0], lengths = [];
  for (let i = 0; i < measures.length; i++) {
    const beats = timeMapMeasureBeats(measures[i], score);
    lengths.push(beats);
    starts.push(starts[i] + beats);
  }
  const snapshot = anchors.map(({ bar, beat, timeSec }) => ({ bar, beat, timeSec }));
  const sorted = snapshot
    .filter((a) => Number.isFinite(a.timeSec) && Number.isFinite(a.bar))
    .sort((a, b) => (a.bar - b.bar) || ((a.beat || 0) - (b.beat || 0)));
  for (const a of sorted) {
    const idx = Math.max(0, Math.min(measures.length, Math.floor(a.bar - 1)));
    const scoreSec = (starts[idx] + (Number(a.beat) || 0)) * spb;
    if (scoreSec <= 0.001) {
      raw[0].timeSec = a.timeSec;
      continue;
    }
    if (a.timeSec > raw[raw.length - 1].timeSec + 0.02 && scoreSec > raw[raw.length - 1].scoreSec + 0.01) {
      raw.push({ timeSec: a.timeSec, scoreSec, bar: a.bar, beat: a.beat || 0 });
    }
  }
  scoreTimeMapCache.set(score, { downbeat, spb, anchors: snapshot, lengths, points: raw });
  return raw;
}

function buildMonotonicTimeMapPoints(score) {
  return timeMapPoints(score).map(point => ({ ...point }));
}

function interpolateTime(points, value, from, to) {
  let lo = 1, hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (points[mid][from] < value) lo = mid + 1;
    else hi = mid;
  }
  // Beyond the last point continue at the final segment's rate.
  const a = points[lo - 1], b = points[lo];
  const ratio = (value - a[from]) / (b[from] - a[from]);
  return a[to] + ratio * (b[to] - a[to]);
}

function mediaTimeToScoreTime(scoreOrTime, timeOrScore) {
  const isTimeFirst = typeof scoreOrTime === 'number';
  const mediaSec = isTimeFirst ? scoreOrTime : (Number(timeOrScore) || 0);
  const score = isTimeFirst ? timeOrScore : scoreOrTime;
  const pts = timeMapPoints(score);
  if (mediaSec <= pts[0].timeSec) return 0;
  if (pts.length > 1) return interpolateTime(pts, mediaSec, 'timeSec', 'scoreSec');
  const tempoScale = Math.max(0.25, Math.min(4, (Number(score?.editBpm) || Number(score?.bpm) || 96) / Math.max(30, Number(score?.bpm) || 96)));
  return (mediaSec - pts[0].timeSec) * tempoScale;
}

function scoreTimeToMediaTime(scoreOrTime, timeOrScore) {
  const isTimeFirst = typeof scoreOrTime === 'number';
  const scoreSec = isTimeFirst ? scoreOrTime : (Number(timeOrScore) || 0);
  const score = isTimeFirst ? timeOrScore : scoreOrTime;
  const pts = timeMapPoints(score);
  if (scoreSec <= 0) return pts[0].timeSec;
  if (pts.length > 1) return interpolateTime(pts, scoreSec, 'scoreSec', 'timeSec');
  const tempoScale = Math.max(0.25, Math.min(4, (Number(score?.editBpm) || Number(score?.bpm) || 96) / Math.max(30, Number(score?.bpm) || 96)));
  return pts[0].timeSec + scoreSec / tempoScale;
}

function getSegmentBpms(score) {
  const pts = timeMapPoints(score);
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

function extractMonoChannel(audioBuffer) {
  if (!audioBuffer || !audioBuffer.length) return new Float32Array(0);
  const chCount = Math.max(1, Number(audioBuffer.numberOfChannels) || 1);
  const ch0 = audioBuffer.getChannelData(0);
  if (chCount === 1) return ch0;
  const ch1 = audioBuffer.getChannelData(1);
  const len = Math.min(ch0.length, ch1.length);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) out[i] = (ch0[i] + ch1[i]) * 0.5;
  return out;
}

function roundBpmReadout(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return null;
  const oneDec = Math.round(n * 10) / 10;
  return Math.abs(oneDec - Math.round(oneDec)) <= 0.15 ? Math.round(oneDec) : oneDec;
}

function estimateAccurateAudioBpm(channelData, sampleRate, beatsPerBar = 4) {
  if (!channelData || !channelData.length || !sampleRate) {
    return { bpm: null, rawBpm: null, confidence: 0, onsetsSec: [], method: 'none' };
  }
  const onsetRes = estimateOnsetsAndBpm(channelData, sampleRate);
  const maxWinSec = 48;
  const maxWinSamples = Math.min(channelData.length, Math.floor(sampleRate * maxWinSec));
  let startIdx = 0;
  if (channelData.length > maxWinSamples) {
    // Pick the most energetic active window so silent intros/talking don't skew BPM
    const chunk = Math.max(1024, Math.floor(sampleRate * 2));
    const numChunks = Math.floor(channelData.length / chunk);
    const winChunks = Math.max(1, Math.floor(maxWinSamples / chunk));
    const chunkRms = new Float32Array(numChunks);
    for (let c = 0; c < numChunks; c++) {
      const off = c * chunk;
      let s = 0;
      const stride = 16;
      let cnt = 0;
      for (let i = 0; i < chunk; i += stride) {
        const v = channelData[off + i];
        s += v * v;
        cnt++;
      }
      chunkRms[c] = Math.sqrt(s / Math.max(1, cnt));
    }
    let curSum = 0;
    for (let c = 0; c < winChunks; c++) curSum += chunkRms[c];
    let bestSum = curSum;
    let bestC = 0;
    for (let c = winChunks; c < numChunks; c++) {
      curSum += chunkRms[c] - chunkRms[c - winChunks];
      if (curSum > bestSum) {
        bestSum = curSum;
        bestC = c - winChunks + 1;
      }
    }
    startIdx = bestC * chunk;
  }

  const decimate = sampleRate >= 40000 ? 2 : 1;
  const dsRate = sampleRate / decimate;
  const dsLen = Math.floor(maxWinSamples / decimate);
  let slice;
  if (decimate === 1) {
    slice = channelData.subarray(startIdx, startIdx + dsLen);
  } else {
    slice = new Float32Array(dsLen);
    for (let i = 0; i < dsLen; i++) {
      const p = startIdx + i * decimate;
      slice[i] = (channelData[p] + channelData[p + 1]) * 0.5;
    }
  }

  let fftRes = { bpm: null, confidence: 0, onsetsSec: [] };
  try {
    fftRes = analyzeMusicBeatsEditroom(slice, dsRate, beatsPerBar || 4);
  } catch (_) {}

  let chosenBpm = null;
  let chosenConf = 0;
  let method = 'none';
  if (fftRes.bpm && fftRes.confidence >= 0.24) {
    chosenBpm = roundBpmReadout(fftRes.bpm);
    chosenConf = fftRes.confidence;
    method = 'fft_flux';
    if (onsetRes.bpm && onsetRes.confidence >= 0.35) {
      const rel = Math.min(
        Math.abs(onsetRes.bpm - fftRes.bpm),
        Math.abs(onsetRes.bpm * 2 - fftRes.bpm),
        Math.abs(onsetRes.bpm * 0.5 - fftRes.bpm)
      );
      if (rel <= 2.2) {
        chosenConf = +Math.min(1, chosenConf + 0.16).toFixed(2);
      }
    }
  } else if (onsetRes.bpm && onsetRes.confidence >= 0.18) {
    chosenBpm = roundBpmReadout(onsetRes.bpm);
    chosenConf = onsetRes.confidence;
    method = 'onset_hist';
  } else if (fftRes.bpm) {
    chosenBpm = roundBpmReadout(fftRes.bpm);
    chosenConf = fftRes.confidence;
    method = 'fft_flux_low';
  } else if (onsetRes.bpm) {
    chosenBpm = roundBpmReadout(onsetRes.bpm);
    chosenConf = onsetRes.confidence;
    method = 'onset_hist_low';
  }

  return {
    bpm: chosenBpm,
    rawBpm: chosenBpm,
    confidence: +Math.max(0, Math.min(1, Number(chosenConf) || 0)).toFixed(2),
    onsetsSec: onsetRes.onsetsSec || [],
    fftBpm: roundBpmReadout(fftRes.bpm),
    fftConfidence: fftRes.confidence || 0,
    onsetBpm: roundBpmReadout(onsetRes.bpm),
    onsetConfidence: onsetRes.confidence || 0,
    method
  };
}

function compareAudioBpmWithScore(rawAudioBpm, scoreBpm, confidence = 0.7, opts = {}) {
  const raw = Number(rawAudioBpm);
  const target = Math.max(20, Math.min(320, Number(scoreBpm) || 96));
  const conf = Math.max(0, Math.min(1, Number(confidence) || 0));
  const minConf = Number(opts.minConfidence ?? 0.18);
  if (!Number.isFinite(raw) || raw < 20 || raw > 360 || conf < minConf) {
    return {
      status: 'unknown',
      rawBpm: Number.isFinite(raw) && raw > 0 ? roundBpmReadout(raw) : null,
      normalizedBpm: null,
      scoreBpm: roundBpmReadout(target),
      confidence: +conf.toFixed(2),
      diffBpm: 0,
      absDiff: 0,
      pctDiff: 0,
      speedRatio: 1,
      factor: 1,
      harmonicKind: 'none',
      harmonicLabel: '暂未检出稳定节拍',
      toleranceBpm: 1.5,
      candidates: []
    };
  }
  // Fold octave harmonics (1x, 0.5x = detected double-time e.g. 180 vs 90, 2x = detected half-time e.g. 45 vs 90)
  const factors = [1, 0.5, 2, 0.25, 4];
  let bestFactor = 1;
  let bestFolded = raw;
  let bestDist = Infinity;
  for (const f of factors) {
    const cand = raw * f;
    if (cand < 30 || cand > 260) continue;
    const dist = Math.abs(Math.log2(cand / target));
    const penalty = f === 1 ? 0 : (f === 0.5 || f === 2 ? 0.002 : 0.015);
    if (dist + penalty < bestDist) {
      bestDist = dist + penalty;
      bestFactor = f;
      bestFolded = cand;
    }
  }
  const normalizedBpm = roundBpmReadout(bestFolded);
  const rawRounded = roundBpmReadout(raw);
  const targetRounded = roundBpmReadout(target);
  const diffBpm = +((normalizedBpm - targetRounded)).toFixed(1);
  const absDiff = Math.abs(diffBpm);
  const pctDiff = +(((normalizedBpm - targetRounded) / Math.max(1, targetRounded)) * 100).toFixed(1);
  const speedRatio = +(normalizedBpm / Math.max(1, targetRounded)).toFixed(4);
  const toleranceBpm = Math.max(1.5, +(targetRounded * 0.018).toFixed(1));

  let harmonicKind = '1x';
  if (bestFactor === 0.5) harmonicKind = 'double';
  else if (bestFactor === 2) harmonicKind = 'half';
  else if (bestFactor === 0.25) harmonicKind = 'quad';
  else if (bestFactor === 4) harmonicKind = 'quarter';

  let status = 'mismatch';
  let harmonicLabel = '';
  const signStr = diffBpm > 0 ? `+${diffBpm}` : `${diffBpm}`;
  if (absDiff <= toleranceBpm) {
    if (bestFactor === 1) {
      status = 'matched';
      harmonicLabel = '速度一致';
    } else {
      status = 'harmonic_match';
      const ratioTxt = bestFactor === 0.5 ? '2× 倍频' : (bestFactor === 2 ? '½ 半频' : (bestFactor === 0.25 ? '4× 倍频' : '¼ 分频'));
      harmonicLabel = `${ratioTxt}一致（原测 ${rawRounded} ≈ ${normalizedBpm}）`;
    }
  } else {
    status = 'mismatch';
    if (bestFactor === 1) {
      harmonicLabel = `偏差 ${signStr} BPM（${speedRatio.toFixed(2)}×）`;
    } else {
      const foldTxt = bestFactor === 0.5 ? '2× 归算' : (bestFactor === 2 ? '½ 归算' : '倍频归算');
      harmonicLabel = `原测 ${rawRounded}（${foldTxt} ${normalizedBpm}）· 偏差 ${signStr} BPM`;
    }
  }

  const candSet = new Map();
  const pushCand = (val, tag) => {
    const r = roundBpmReadout(val);
    if (!r || r < 30 || r > 240) return;
    const key = r.toFixed(1);
    if (!candSet.has(key)) candSet.set(key, { bpm: r, tag });
  };
  pushCand(normalizedBpm, bestFactor === 1 ? '实测' : '归算推荐');
  if (Math.abs(rawRounded - normalizedBpm) >= 0.5) pushCand(rawRounded, '原始检出');
  pushCand(normalizedBpm * 0.5, '半速 ÷2');
  pushCand(normalizedBpm * 2, '倍速 ×2');

  return {
    status,
    rawBpm: rawRounded,
    normalizedBpm,
    scoreBpm: targetRounded,
    confidence: +conf.toFixed(2),
    diffBpm,
    absDiff,
    pctDiff,
    speedRatio,
    factor: bestFactor,
    harmonicKind,
    harmonicLabel,
    toleranceBpm,
    candidates: [...candSet.values()]
  };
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
    accumBeats += timeMapMeasureBeats(m, score);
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
  const firstEffectiveScoreSec = firstEffectiveBeat * scoreBeatSeconds(score);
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
  const vidEntry = BgmRuntime.videoTrackBuffers.get(score.id) || (typeof state !== 'undefined' && state?.vidElement && !state?.vidUsingSynthetic4K ? BgmRuntime.lastVideoAudio : null);
  let samples = null;
  let sampleRate = 48000;
  if (bgmEntry && bgmEntry.buffer) {
    samples = extractMonoChannel(bgmEntry.buffer);
    sampleRate = bgmEntry.buffer.sampleRate;
  } else if (vidEntry && vidEntry.buffer) {
    samples = extractMonoChannel(vidEntry.buffer);
    sampleRate = vidEntry.buffer.sampleRate;
  }
  if (!samples) {
    const wave = BgmRuntime.getActiveWaveData(score);
    if (wave && Array.isArray(wave.onsetsSec) && wave.onsetsSec.length >= 4) {
      const sync = ensureScoreAudioSync(score);
      const maxBars = Math.max(1, (score.measures || []).length);
      const start = wave.firstOnsetSec ?? wave.onsetsSec[0] ?? 0;
      sync.downbeatSec = +start.toFixed(3);
      const anchors = [];
      const spb = scoreBeatSeconds(score);
      let beats = 0;
      for (let bar = 3; bar <= maxBars; bar += 2) {
        beats += timeMapMeasureBeats(score.measures[bar - 3], score) + timeMapMeasureBeats(score.measures[bar - 2], score);
        const expected = start + beats * spb;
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
  lastVideoAudio: null, // cached latest loaded video audio entry so importing/switching score after video preserves BPM check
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
    const mono = extractMonoChannel(audioBuffer);
    const peaks = computeWaveformPeaks(mono, 960);
    const est = estimateAccurateAudioBpm(mono, audioBuffer.sampleRate, score.beatsPerBar || 4);
    const firstOnsetSec = detectFirstEffectiveAudioOnset(mono, audioBuffer.sampleRate, est.onsetsSec);
    const prev = this.buffers.get(score.id);
    if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
    const entry = {
      buffer: audioBuffer,
      peaks,
      onsetsSec: est.onsetsSec,
      firstOnsetSec,
      estimatedBpm: est.bpm,
      rawBpm: est.rawBpm,
      confidence: est.confidence,
      method: est.method,
      durationSec: audioBuffer.duration,
      name: name || blobOrFile.name || 'BGM 伴奏',
      objectUrl: URL.createObjectURL(blobOrFile),
      analyzedAt: Date.now()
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
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('osf:audio-tempo-analyzed', {
          detail: { source: 'bgm', scoreId: score.id, name: entry.name, entry }
        }));
      } catch (_) {}
    }
    return entry;
  },

  registerVideoAudioBuffer(score, audioBuffer, mediaName = '') {
    if (!audioBuffer) return null;
    const mono = extractMonoChannel(audioBuffer);
    const peaks = computeWaveformPeaks(mono, 960);
    const est = estimateAccurateAudioBpm(mono, audioBuffer.sampleRate, score?.beatsPerBar || 4);
    const firstOnsetSec = detectFirstEffectiveAudioOnset(mono, audioBuffer.sampleRate, est.onsetsSec);
    const resolvedName = mediaName || (typeof state !== 'undefined' ? state.loadedVideoName : '') || '实拍视频音轨';
    const entry = {
      buffer: audioBuffer,
      peaks,
      onsetsSec: est.onsetsSec,
      firstOnsetSec,
      estimatedBpm: est.bpm,
      rawBpm: est.rawBpm,
      confidence: est.confidence,
      method: est.method,
      durationSec: audioBuffer.duration,
      name: resolvedName,
      analyzedAt: Date.now()
    };
    this.lastVideoAudio = entry;
    if (score && score.id != null) {
      this.videoTrackBuffers.set(score.id, entry);
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('osf:audio-tempo-analyzed', {
          detail: { source: 'video', scoreId: score?.id, name: resolvedName, entry }
        }));
      } catch (_) {}
    }
    return entry;
  },

  reanalyzeScoreAudio(score) {
    if (!score) return null;
    const bgm = this.buffers.get(score.id);
    if (bgm && bgm.buffer) {
      const mono = extractMonoChannel(bgm.buffer);
      const est = estimateAccurateAudioBpm(mono, bgm.buffer.sampleRate, score.beatsPerBar || 4);
      bgm.estimatedBpm = est.bpm;
      bgm.rawBpm = est.rawBpm;
      bgm.confidence = est.confidence;
      bgm.method = est.method;
      bgm.onsetsSec = est.onsetsSec;
      bgm.firstOnsetSec = detectFirstEffectiveAudioOnset(mono, bgm.buffer.sampleRate, est.onsetsSec);
      bgm.analyzedAt = Date.now();
      if (typeof window !== 'undefined') {
        try { window.dispatchEvent(new CustomEvent('osf:audio-tempo-analyzed', { detail: { source: 'bgm', scoreId: score.id, name: bgm.name, entry: bgm, manual: true } })); } catch (_) {}
      }
      return { source: 'bgm', ...bgm };
    }
    const vid = this.videoTrackBuffers.get(score.id) || this.lastVideoAudio;
    if (vid && vid.buffer) {
      const updated = this.registerVideoAudioBuffer(score, vid.buffer, vid.name);
      return updated ? { source: 'video', ...updated } : null;
    }
    return null;
  },

  getTempoComparison(score) {
    if (!score) return null;
    const wave = this.getActiveWaveData(score);
    if (!wave) return null;
    const baseBpm = Number(score.bpm) || 96;
    const editBpm = Number(score.editBpm) || baseBpm;
    const comparison = compareAudioBpmWithScore(wave.rawBpm ?? wave.estimatedBpm, baseBpm, wave.confidence ?? 0.6);
    const editComparison = Math.abs(editBpm - baseBpm) > 0.05
      ? compareAudioBpmWithScore(wave.rawBpm ?? wave.estimatedBpm, editBpm, wave.confidence ?? 0.6)
      : comparison;
    return {
      source: wave.source,
      sourceName: wave.name || (wave.source === 'video' ? (typeof state !== 'undefined' ? state.loadedVideoName : '') || '实拍视频音轨' : (score.audioSync?.bgmName || 'BGM 伴奏')),
      durationSec: wave.durationSec || 0,
      firstOnsetSec: wave.firstOnsetSec || 0,
      wave,
      comparison,
      editComparison,
      editBpm: roundBpmReadout(editBpm),
      hasSeparateEditBpm: Math.abs(editBpm - baseBpm) > 0.05
    };
  },

  getActiveWaveData(score) {
    if (!score) return null;
    if (this.buffers.has(score.id)) return { source: 'bgm', ...this.buffers.get(score.id) };
    if (this.videoTrackBuffers.has(score.id)) return { source: 'video', ...this.videoTrackBuffers.get(score.id) };
    if (this.lastVideoAudio && typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K) {
      this.videoTrackBuffers.set(score.id, this.lastVideoAudio);
      return { source: 'video', ...this.lastVideoAudio };
    }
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
    if (!audioCtx) return false;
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
      if (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.shouldUsePcmVideoAudio?.(score)) {
        state.vidElement.muted = true;
        TimelineClipEngine.syncVideoAudioLiveGain?.(score);
      } else {
        const gains = this.getEffectiveMixGains(score);
        state.vidElement.volume = Math.min(1, gains.video);
        state.vidElement.muted = gains.video <= 0.001;
      }
    }
    if (typeof window !== 'undefined' && typeof window.syncStageAudioToggleUI === 'function') {
      window.syncStageAudioToggleUI(score);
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
    extractMonoChannel,
    roundBpmReadout,
    estimateOnsetsAndBpm,
    estimateAccurateAudioBpm,
    compareAudioBpmWithScore,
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
