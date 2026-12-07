function alphaVideoConfig(width, height, fps) {
  return {
    codec: 'vp8',
    width,
    height,
    framerate: fps,
    bitrate: Math.max(1200000, Math.min(60000000, width * height * fps * 1.5)),
    latencyMode: 'realtime',
  };
}
const opusClipConfig = { codec: 'opus', sampleRate: 48000, numberOfChannels: 1, bitrate: 96000 };
function pickRecorderAlphaMime(requireAudio = false) {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
  const list = requireAudio
    ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus']
    : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const m of list) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}
async function canEncodeAlpha(w, h, sound) {
  try {
    if (
      !!window.VideoEncoder &&
      (await VideoEncoder.isConfigSupported(alphaVideoConfig(w, h, 30))).supported &&
      (!sound || (!!window.AudioEncoder && (await AudioEncoder.isConfigSupported(opusClipConfig)).supported))
    ) {
      return true;
    }
    return Boolean(pickRecorderAlphaMime(Boolean(sound)));
  } catch {
    return Boolean(pickRecorderAlphaMime(Boolean(sound)));
  }
}
// Schedule the same instrument synths as live playback against an offline clock.
async function renderMixedAlphaAudioSamples(score, duration) {
  await StudioSampler.prepare();
  if (state.vidCancelExport) return null;
  const sr = 48000;
  const totalSamples = Math.max(960, Math.ceil(duration * sr));
  const bgmOffline = new OfflineAudioContext(2, totalSamples, sr);
  const keyOffline = new OfflineAudioContext(2, totalSamples, sr);
  const previous = audioCtx,
    previousBus = scoreRecordingBus;
  const start = state.vidTrimIn,
    end = start + duration;
  function toVideoTime(target) {
    let lo = start,
      hi = end;
    for (let i = 0; i < 27; i++) {
      const mid = (lo + hi) / 2;
      if (alignedScoreTime(mid) < target) lo = mid;
      else hi = mid;
    }
    return hi;
  }
  const mixGains = (typeof BgmRuntime !== 'undefined' && BgmRuntime)
    ? BgmRuntime.getEffectiveMixGains(score)
    : { bgm: 1, video: 1, synth: 1, metro: 0 };
  let hasBgm = false;
  let hasKey = false;
  try {
    const bgmEntry = (typeof BgmRuntime !== 'undefined' && BgmRuntime) ? BgmRuntime.buffers.get(score.id) : null;
    if (bgmEntry && bgmEntry.buffer && mixGains.bgm > 0.001) {
      hasBgm = true;
      const sync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(score) : null;
      const offsetSec = (Number(sync?.mix?.bgmOffsetMs) || 0) / 1000;
      const bgmSrc = bgmOffline.createBufferSource();
      bgmSrc.buffer = bgmEntry.buffer;
      bgmSrc.connect(bgmOffline.destination);
      const playFrom = start + offsetSec;
      if (playFrom >= 0) {
        if (playFrom < bgmEntry.buffer.duration) bgmSrc.start(0, playFrom, duration);
      } else {
        bgmSrc.start(-playFrom, 0, Math.max(0.05, duration + playFrom));
      }
    }
    audioCtx = keyOffline;
    scoreRecordingBus = keyOffline.destination;
    let bar = 0;
    const from = alignedScoreTime(start),
      to = alignedScoreTime(end);
    if (!score.matteOnly && mixGains.synth > 0.001) {
      hasKey = true;
      for (const m of score.measures) {
        for (const ev of m.mergedEvents || m.events) {
          for (const n of ev.notes || []) {
            const at = (bar + ev.beat) * getSecPerBeat(score) + (score.mixOffsets?.[n.trackId] || 0);
            if (at < from - 0.00001 || at >= to || n.isTiedDest) continue;
            if (typeof window !== 'undefined' && typeof window.isScoreTimeInsideClipTrim === 'function' && !window.isScoreTimeInsideClipTrim(score, at)) continue;
            synthScheduleTime = toVideoTime(at) - start;
            playGuitarNotes({ ...ev, notes: [n] }, score);
          }
        }
        bar += getMeasureEffectiveBeats(m, score);
      }
    }
  } finally {
    synthScheduleTime = null;
    audioCtx = previous;
    scoreRecordingBus = previousBus;
  }
  const [bgmRendered, keyRendered] = await Promise.all([
    hasBgm ? bgmOffline.startRendering() : Promise.resolve(null),
    hasKey ? keyOffline.startRendering() : Promise.resolve(null)
  ]);
  if (state.vidCancelExport) return null;
  const vidAudioRendered = (typeof TimelineClipEngine !== 'undefined'
    && state.vidElement && !state.vidUsingSynthetic4K
    && TimelineClipEngine?.hasDecodedVideoAudio?.(score)
    && mixGains.video > 0.001)
    ? TimelineClipEngine.renderVideoAudioTrackOffline(score, start, duration, sr)
    : null;
  const hasVidAudio = Boolean(vidAudioRendered && vidAudioRendered.left && vidAudioRendered.left.length);
  let samples;
  if (typeof MixMasterEngine !== 'undefined' && MixMasterEngine?.renderOfflineMixedAudio) {
    const synthL = keyRendered ? keyRendered.getChannelData(0) : null;
    const synthR = keyRendered ? keyRendered.getChannelData(Math.min(1, keyRendered.numberOfChannels - 1)) : null;
    const tracks = {
      sampleRate: sr,
      videoLeft: hasVidAudio ? vidAudioRendered.left : null,
      videoRight: hasVidAudio ? vidAudioRendered.right : null,
      bgmLeft: bgmRendered ? bgmRendered.getChannelData(0) : null,
      bgmRight: bgmRendered ? bgmRendered.getChannelData(Math.min(1, bgmRendered.numberOfChannels - 1)) : null,
      synthLeft: hasVidAudio ? synthL : null,
      synthRight: hasVidAudio ? synthR : null,
      keyLeft: hasVidAudio ? null : synthL,
      keyRight: hasVidAudio ? null : synthR,
      gains: hasVidAudio
        ? { video: mixGains.video, bgm: mixGains.bgm, synth: mixGains.synth, metro: 0 }
        : { bgm: mixGains.bgm, key: mixGains.synth, metro: 0 }
    };
    const source = `${document.getElementById('mixWorkerSource').textContent}\nonmessage = ({data}) => {
      const mixed = MixMasterEngine.renderOfflineMixedAudio(data.score, data.tracks);
      const samples = mixed.left;
      for (let i = 0; i < samples.length; i++) samples[i] = (samples[i] + mixed.right[i]) * 0.5;
      postMessage({samples}, [samples.buffer]);
    };`;
    const controller = new AbortController();
    const cancel = document.getElementById('btnCancelCompExport');
    const abort = () => controller.abort();
    cancel.addEventListener('click', abort);
    try {
      const result = await runLocalWorker(source, {
        score: { editBpm: score.editBpm, bpm: score.bpm, mixStudioConfig: MixMasterEngine.ensureScoreMixConfig(score) }, tracks
      }, [], controller.signal);
      samples = result.samples;
    } catch (err) {
      if (controller.signal.aborted) return null;
      throw err;
    } finally {
      cancel.removeEventListener('click', abort);
    }
  } else {
    samples = new Float32Array(totalSamples);
    const b0 = bgmRendered ? bgmRendered.getChannelData(0) : null;
    const k0 = keyRendered ? keyRendered.getChannelData(0) : null;
    const v0 = hasVidAudio ? vidAudioRendered.left : null;
    for (let i = 0; i < totalSamples; i++) {
      samples[i] = (v0 ? v0[i] * mixGains.video : 0) + (b0 ? b0[i] * mixGains.bgm : 0) + (k0 ? k0[i] * mixGains.synth : 0);
    }
  }
  return { samples, sampleRate: sr };
}
async function addClipAudio(mux, score, duration) {
  const rendered = await renderMixedAlphaAudioSamples(score, duration);
  if (!rendered || !rendered.samples) return;
  const { samples, sampleRate: sr } = rendered;
  let failure;
  const encoder = new AudioEncoder({
    output: (chunk, meta) => mux.addAudioChunk(chunk, meta),
    error: (e) => (failure = e),
  });
  try {
    encoder.configure(opusClipConfig);
    for (let i = 0; i < samples.length && !state.vidCancelExport; i += 960) {
      const data = samples.subarray(i, i + 960),
        frame = new AudioData({
          format: 'f32-planar',
          sampleRate: 48000,
          numberOfFrames: data.length,
          numberOfChannels: 1,
          timestamp: Math.round((i * 1e6) / 48000),
          data,
        });
      encoder.encode(frame);
      frame.close();
      if (encoder.encodeQueueSize > 12) await encoder.flush();
      if (failure) throw failure;
    }
    await encoder.flush();
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}
async function encodeAlphaClip(canvas, paint, score, sound, duration, fps, progress) {
  const w = canvas.width,
    h = canvas.height,
    config = alphaVideoConfig(w, h, fps);
  const webCodecsOk = Boolean(
    window.VideoEncoder &&
    (await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported &&
    (!sound || (window.AudioEncoder && (await AudioEncoder.isConfigSupported(opusClipConfig).catch(() => null))?.supported))
  );
  if (!webCodecsOk) {
    const mime = sound ? pickRecorderAlphaMime(true) : pickRecorderAlphaMime(false);
    if (!mime) {
      throw Error(sound
        ? '当前浏览器的透明 WebM 降级编码器不支持附带 Opus 音轨；请关闭声音导出无声透明版，或降低分辨率 / 改用绿幕'
        : '当前设备无法以所选尺寸编码透明 WebM，可降低分辨率或选择绿幕');
    }
    const stream = canvas.captureStream(fps);
    let fbAudioSrc = null;
    let fbAudioDest = null;
    if (sound) {
      const rendered = await renderMixedAlphaAudioSamples(score, duration);
      if (state.vidCancelExport || !rendered) return null;
      if (typeof ensureAudio === 'function') ensureAudio();
      if (!audioCtx || typeof audioCtx.createMediaStreamDestination !== 'function') {
        throw Error('当前设备音频上下文不支持透明 WebM 降级混音；请关闭声音导出无声透明版，或改用绿幕');
      }
      await audioCtx.resume();
      const ab = audioCtx.createBuffer(1, rendered.samples.length, rendered.sampleRate);
      ab.getChannelData(0).set(rendered.samples);
      fbAudioDest = audioCtx.createMediaStreamDestination();
      fbAudioSrc = audioCtx.createBufferSource();
      fbAudioSrc.buffer = ab;
      fbAudioSrc.connect(fbAudioDest);
      fbAudioDest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
    }
    const chunks = [];
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.max(2500000, w * h * 3) });
    rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    const stopped = new Promise((res, rej) => {
      rec.onstop = res;
      rec.onerror = (ev) => rej(ev.error || new Error('MediaRecorder 透明录制失败'));
    });
    try {
      paint(state.vidTrimIn);
      rec.start(200);
      if (fbAudioSrc) fbAudioSrc.start();
      const totalFrames = Math.max(1, Math.ceil(duration * fps));
      const frameMs = 1000 / fps;
      const t0 = performance.now();
      for (let i = 0; i < totalFrames; i++) {
        if (state.vidCancelExport) {
          try { rec.stop(); } catch (_) {}
          return null;
        }
        const targetSec = sound ? Math.min(duration, (performance.now() - t0) / 1000) : (i / fps);
        paint(state.vidTrimIn + targetSec);
        if (i % 4 === 0 || i === totalFrames - 1) progress(Math.round(((i + 1) / totalFrames) * 100));
        if (sound) {
          const nextMs = (i + 1) * frameMs;
          const waitMs = Math.max(0, nextMs - (performance.now() - t0));
          await new Promise((r) => setTimeout(r, waitMs));
        } else {
          await new Promise((r) => setTimeout(r, Math.min(20, frameMs * 0.5)));
        }
      }
      rec.stop();
      await stopped;
      return new Blob(chunks, { type: 'video/webm' });
    } finally {
      if (fbAudioSrc) { try { fbAudioSrc.stop(); fbAudioSrc.disconnect(); } catch (_) {} }
      stream.getTracks().forEach((tr) => { try { tr.stop(); } catch (_) {} });
    }
  }
  if (!(await canEncodeAlpha(w, h, sound)))
    throw Error('当前设备无法以所选尺寸编码透明 WebM，可降低分辨率或选择绿幕');
  const mux = new WebMMuxer.Muxer({
    target: new WebMMuxer.ArrayBufferTarget(),
    video: { codec: 'V_VP8', width: w, height: h, frameRate: fps, alpha: true },
    ...(sound ? { audio: { codec: 'A_OPUS', sampleRate: 48000, numberOfChannels: 1 } } : {}),
    firstTimestampBehavior: 'offset',
  });
  if (sound) await addClipAudio(mux, score, duration);
  if (state.vidCancelExport) return null;
  const ctx = canvas.getContext('2d');
  const pixels = w * h;
  const mask = new Uint8Array(pixels * 1.5);
  const batchSize = pixels >= 4000000 ? 1 : 4;
  mask.fill(128, pixels);
  const frames = Math.ceil(duration * fps),
    parts = new Map();
  let failure;
  function sink(index) {
    return (chunk) => {
      const pair = parts.get(chunk.timestamp) || [],
        bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      pair[index] = bytes;
      parts.set(chunk.timestamp, pair);
    };
  }
  const encoders = [0, 1].map((i) => new VideoEncoder({ output: sink(i), error: (e) => (failure = e) }));
  try {
    encoders.forEach((e) => e.configure(config));
    for (let i = 0; i < frames; i++) {
      if (state.vidCancelExport) return null;
      const timestamp = Math.round((i * 1e6) / fps);
      paint(state.vidTrimIn + i / fps);
      const rgba = ctx.getImageData(0, 0, w, h).data;
      for (let j = 0; j < pixels; j++) {
        mask[j] = rgba[j * 4 + 3];
        rgba[j * 4 + 3] = 255;
      }
      for (const [index, data, format] of [
        [0, rgba, 'RGBA'],
        [1, mask, 'I420'],
      ]) {
        const frame = new VideoFrame(data, { format, codedWidth: w, codedHeight: h, timestamp });
        encoders[index].encode(frame, { keyFrame: true });
        frame.close();
      }
      if ((i + 1) % batchSize === 0 || i === frames - 1) {
        await Promise.all(encoders.map((e) => e.flush()));
        if (failure) throw failure;
        for (const ts of [...parts.keys()].sort((a, b) => a - b)) {
          const [color, alpha] = parts.get(ts);
          if (!color || !alpha) throw Error('透明通道编码缺帧');
          mux.addVideoChunkRaw(color, 'key', ts, { alpha, frameDuration: Math.round(1e6 / fps) });
        }
        parts.clear();
        progress(Math.round(((i + 1) / frames) * 100));
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    mux.finalize();
    return new Blob([mux.target.buffer], { type: 'video/webm' });
  } finally {
    for (const encoder of encoders) if (encoder.state !== 'closed') encoder.close();
  }
}
