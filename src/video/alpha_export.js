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
async function canEncodeAlpha(w, h, sound) {
  try {
    return (
      !!window.VideoEncoder &&
      (await VideoEncoder.isConfigSupported(alphaVideoConfig(w, h, 30))).supported &&
      (!sound || (!!window.AudioEncoder && (await AudioEncoder.isConfigSupported(opusClipConfig)).supported))
    );
  } catch {
    return false;
  }
}
// Schedule the same instrument synths as live playback against an offline clock.
async function addClipAudio(mux, score, duration) {
  const offline = new OfflineAudioContext(1, Math.ceil(duration * 48000), 48000);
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
  try {
    audioCtx = offline;
    scoreRecordingBus = offline.destination;
    let bar = 0;
    const from = alignedScoreTime(start),
      to = alignedScoreTime(end);
    for (const m of score.measures) {
      for (const ev of m.mergedEvents || m.events) {
        for (const n of ev.notes || []) {
          const at = (bar + ev.beat) * getSecPerBeat(score) + (score.mixOffsets?.[n.trackId] || 0);
          if (at < from - 0.00001 || at >= to || n.isTiedDest) continue;
          synthScheduleTime = toVideoTime(at) - start;
          playGuitarNotes({ ...ev, notes: [n] }, score);
        }
      }
      bar += getMeasureEffectiveBeats(m, score);
    }
  } finally {
    synthScheduleTime = null;
    audioCtx = previous;
    scoreRecordingBus = previousBus;
  }
  const samples = (await offline.startRendering()).getChannelData(0);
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
  if (!(await canEncodeAlpha(w, h, sound)))
    throw Error('当前设备无法以所选尺寸编码透明 WebM，可降低分辨率或选择绿幕');
  const mux = new WebMMuxer.Muxer({
    target: new WebMMuxer.ArrayBufferTarget(),
    video: { codec: 'V_VP8', width: w, height: h, frameRate: fps, alpha: true },
    ...(sound ? { audio: { codec: 'A_OPUS', sampleRate: 48000, numberOfChannels: 1 } } : {}),
    firstTimestampBehavior: 'offset',
  });
  if (sound) await addClipAudio(mux, score, duration);
  const ctx = canvas.getContext('2d'),
    pixels = w * h,
    mask = new Uint8Array(pixels * 1.5);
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
      if (i % 4 === 3 || i === frames - 1) {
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
