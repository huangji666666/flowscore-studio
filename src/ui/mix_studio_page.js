// OpenScoreFlow Studio v29.1.1 — Step 5 DAW Console Mix Studio UI
// Fixed-viewport 3-subview DAW architecture (Tracks & Alignment | FX Chain & Order | Visual Plugin Detail)
// + Permanent Lower Vertical 5-Channel Mixer (4 Tracks + Master Bus FX) on Desktop & Mobile + Composable Lazy Preset Popup
// Zero whole-page vertical scroll on Desktop (1440x900) and Mobile (390x844). Pure JS + Canvas 2D.
(function initMixStudioPage(globalScope) {
  let activeHost = null;
  let meterRaf = 0;
  let timelineZoom = 1.0;
  let timelineViewStartSec = 0;
  let eqSelectedNode = 'b3';
  let eqHoverNode = null;
  let eqDragState = null; // { mode: 'move' | 'q' | 'pinch', nodeId, pointerType, cx, cy }
  let eqWheelQUntil = 0;
  let cachedSynthPeaksKey = '';
  let cachedSynthPeaks = null;
  let activeTagPopoverTrack = null;
  let activePresetModalOpen = false;
  let activeAddPluginModalOpen = false;
  let activeProQPopover = null; // { nodeId, x, y }
  let activeRangePopoverEl = null;
  let lastMobileState = null;

  function dismissRangePopover() {
    if (activeRangePopoverEl) {
      activeRangePopoverEl.remove();
      activeRangePopoverEl = null;
    }
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function safeSetPointerCapture(el, pointerId) {
    try { el?.setPointerCapture?.(pointerId); } catch (_) {}
  }

  function safeReleasePointerCapture(el, pointerId) {
    try { if (el?.hasPointerCapture?.(pointerId)) el.releasePointerCapture(pointerId); } catch (_) {}
  }

  function isMobileMix() {
    return typeof window !== 'undefined' && window.innerWidth < 768;
  }

  function bindMixerHeight(root) {
    const dock = root.querySelector('.osf-daw-mixer');
    const grip = dock.querySelector('.osf-daw-mixer-grip');
    const key = 'osf-mixer-height-offset';
    let offset = 0;
    try { offset = clamp(Number(localStorage.getItem(key)) || 0, -240, 240); } catch (_) {}
    const setOffset = (value, save = false) => {
      offset = value;
      dock.style.setProperty('--osf-mixer-offset', `${offset}px`);
      if (save) {
        try { localStorage.setItem(key, String(offset)); } catch (_) {}
      }
    };
    const base = () => parseFloat(getComputedStyle(dock).getPropertyValue('--osf-mixer-base'));
    const resize = (height, save) => {
      const max = Math.min(360, root.clientHeight * 0.44);
      setOffset(Math.round(clamp(height, Math.min(118, max), max) - base()), save);
    };
    let drag;
    grip.onpointerdown = (e) => {
      if (e.button !== 0 || drag) return;
      drag = { id: e.pointerId, y: e.clientY, height: dock.offsetHeight };
      grip.setPointerCapture(e.pointerId);
    };
    grip.onpointermove = (e) => {
      if (drag?.id === e.pointerId) resize(drag.height + drag.y - e.clientY, false);
    };
    grip.onlostpointercapture = () => {
      if (!drag) return;
      drag = null;
      setOffset(offset, true);
    };
    grip.ondblclick = () => setOffset(0, true);
    grip.onkeydown = (e) => {
      if (!['ArrowUp', 'ArrowDown', 'Home', 'Enter', ' '].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') resize(dock.offsetHeight + (e.key === 'ArrowUp' ? 12 : -12), true);
      else setOffset(0, true);
    };
    setOffset(offset);
  }

  function getScore() {
    return typeof getActiveScore === 'function' ? getActiveScore() : null;
  }

  function volToDbText(v) {
    const n = Number(v) || 0;
    if (n <= 0.004) return '-∞';
    const db = 20 * Math.log10(n);
    return `${db >= 0 ? '+' : ''}${db.toFixed(1)}`;
  }

  function fmtFreq(hz) {
    const f = Math.round(Number(hz) || 0);
    if (f >= 1000) return `${(f / 1000).toFixed(f >= 10000 ? 1 : 2).replace(/\.00$/, '')}k`;
    return `${f}Hz`;
  }

  function fmtTime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = Math.floor(s % 60);
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function freqToX(freq, padL, plotW) {
    const minL = Math.log10(20);
    const maxL = Math.log10(20000);
    const t = clamp((Math.log10(clamp(freq, 20, 20000)) - minL) / (maxL - minL), 0, 1);
    return padL + t * plotW;
  }

  function xToFreq(x, padL, plotW) {
    const minL = Math.log10(20);
    const maxL = Math.log10(20000);
    const t = clamp((x - padL) / Math.max(1, plotW), 0, 1);
    return Math.pow(10, minL + t * (maxL - minL));
  }

  function sizeCanvas(cnv, fallbackW, fallbackH) {
    if (!cnv) return null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(24, Math.round(cnv.clientWidth || fallbackW));
    const h = Math.max(20, Math.round(cnv.clientHeight || fallbackH));
    const rw = Math.round(w * dpr);
    const rh = Math.round(h * dpr);
    if (cnv.width !== rw || cnv.height !== rh) {
      cnv.width = rw;
      cnv.height = rh;
    }
    const ctx = cnv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function stopMeters() {
    if (meterRaf) {
      cancelAnimationFrame(meterRaf);
      meterRaf = 0;
    }
  }

  function getScoreDurationSec(score) {
    const measures = score?.measures || [];
    const bpm = Math.max(30, Number(score?.editBpm) || Number(score?.bpm) || 96);
    let beats = 0;
    for (const m of measures) {
      beats += Number(m?.effectiveBeats) || Number(score?.beatsPerBar) || 4;
    }
    const scoreDur = Math.max(8, (beats * 60) / bpm);
    const bgmDur = Number(score?.audioSync?.bgmDurationSec) || 0;
    const vidDur = (typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K && Number(state.vidElement.duration)) || 0;
    return Math.max(scoreDur, bgmDur, vidDur, 12);
  }

  function getSynthWaveformPeaks(score) {
    const key = `${score?.id || 's'}_${score?.measures?.length || 0}_${score?.bpm || 96}`;
    if (cachedSynthPeaksKey === key && cachedSynthPeaks) return cachedSynthPeaks;
    const bins = 240;
    const out = new Float32Array(bins);
    const measures = score?.measures || [];
    if (!measures.length) {
      for (let i = 0; i < bins; i++) out[i] = 0.25 + 0.35 * Math.abs(Math.sin(i * 0.28));
    } else {
      const totalM = measures.length;
      for (let mi = 0; mi < totalM; mi++) {
        const m = measures[mi];
        const evs = m?.events || m?.beats || [];
        const b0 = Math.floor((mi / totalM) * bins);
        const b1 = Math.max(b0 + 1, Math.floor(((mi + 1) / totalM) * bins));
        for (let b = b0; b < b1 && b < bins; b++) {
          const localT = (b - b0) / Math.max(1, b1 - b0);
          const eIdx = Math.min(evs.length - 1, Math.floor(localT * Math.max(1, evs.length)));
          const ev = evs[eIdx];
          const noteCnt = ev?.notes?.length || (ev?.isRestEvent ? 0 : 1);
          const decay = 1 - ((localT * 4) % 1) * 0.55;
          out[b] = clamp(noteCnt > 0 ? (0.34 + Math.min(0.58, noteCnt * 0.14)) * decay : 0.08, 0.06, 0.96);
        }
      }
    }
    cachedSynthPeaksKey = key;
    cachedSynthPeaks = out;
    return out;
  }

  // =========================================================================
  // Canvas Renderers (Vertical LED Meters, Waveforms, Pro-Q3, Trackspacer, etc.)
  // =========================================================================
  function drawVerticalStereoMeter(cnv, peakL, peakR, muted = false) {
    const g = sizeCanvas(cnv, 18, 96);
    if (!g) return;
    const { ctx, w, h } = g;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);

    const toNorm = (lin) => {
      if (muted || lin <= 1e-5) return 0;
      const db = 20 * Math.log10(lin);
      return clamp((db + 54) / 54, 0, 1);
    };
    const nL = toNorm(peakL);
    const nR = toNorm(peakR);
    const segs = 18;
    const padX = 2;
    const gapX = 2;
    const colW = Math.max(3, Math.floor((w - padX * 2 - gapX) / 2));
    const segGap = 1.5;
    const segH = Math.max(2, (h - 4 - segGap * (segs - 1)) / segs);

    const drawCol = (x, norm) => {
      const lit = Math.round(norm * segs);
      for (let i = 0; i < segs; i++) {
        const y = h - 2 - (i + 1) * segH - i * segGap;
        const ratio = (i + 1) / segs;
        let color = '#22C55E';
        if (ratio > 0.90) color = '#EF4444';
        else if (ratio > 0.76) color = '#F59E0B';
        else if (ratio > 0.58) color = '#84CC16';
        ctx.fillStyle = i < lit ? color : 'rgba(148, 163, 184, 0.14)';
        ctx.fillRect(x, y, colW, segH);
      }
    };
    drawCol(padX, nL);
    drawCol(padX + colW + gapX, nR);
  }

  function drawMiniTrackspacerCanvas(cnv, cfg, tel) {
    const g = sizeCanvas(cnv, 128, 26);
    if (!g || !globalScope.MixMasterEngine) return;
    const { ctx, w, h } = g;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);
    const duckTs = cfg.tracks[cfg.duckTargetTrack]?.trackspacer;
    const bands = globalScope.MixMasterEngine.TRACKSPACER_BANDS;
    const bw = Math.max(3, (w - 8) / bands.length - 1.5);
    const depth = clamp((duckTs?.depth ?? 45) / 100, 0, 1);
    const enabled = Boolean(duckTs?.enabled && !cfg.bypassAB);
    const red = tel?.bandReductions || [];
    const key = tel?.keyBands || [];
    for (let i = 0; i < bands.length; i++) {
      const x = 4 + i * ((w - 8) / bands.length);
      const cutDb = enabled
        ? (duckTs.mode === 'static'
          ? 14 * depth * clamp(duckTs.staticCurve?.[i] || 0, 0, 1)
          : Math.max(red[i] || 0, 14 * depth * (key[i] || 0) * 0.7))
        : 0;
      const barH = Math.round(clamp(cutDb / 16, 0, 1) * (h - 6));
      ctx.fillStyle = 'rgba(148, 163, 184, 0.15)';
      ctx.fillRect(x, 3, bw, h - 6);
      if (barH > 0) {
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(x, 3, bw, barH);
      }
    }
  }

  function drawTimelineLaneCanvas(cnv, trackId, score, cfg, sync, playheadSec) {
    const g = sizeCanvas(cnv, 420, 56);
    if (!g) return;
    const { ctx, w, h } = g;
    const meta = globalScope.MixMasterEngine.TRACK_META[trackId];
    const tc = cfg.tracks[trackId];
    const dur = getScoreDurationSec(score);
    const visDur = dur / Math.max(0.5, timelineZoom);
    const startSec = clamp(timelineViewStartSec, 0, Math.max(0, dur - visDur));
    const offsetSec = trackId === 'bgm'
      ? (Number(sync.mix.bgmOffsetMs) || 0) / 1000
      : (Number(tc.offsetMs) || 0) / 1000;

    const isSel = cfg.selectedTrack === trackId;
    const isDarkUi = typeof document !== 'undefined' && document.documentElement?.dataset?.uiScheme === 'dark';
    const rootCs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
    const laneBg = isDarkUi
      ? (isSel ? '#1A2436' : '#141924')
      : (isSel ? (rootCs?.getPropertyValue('--osf-surface')?.trim() || '#F0F7FF') : (rootCs?.getPropertyValue('--osf-surface-subtle')?.trim() || '#F8FAFC'));
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = laneBg;
    ctx.fillRect(0, 0, w, h);
    if (isSel && !isDarkUi) {
      ctx.fillStyle = rootCs?.getPropertyValue('--osf-accent-soft')?.trim() || 'rgba(0, 113, 227, 0.08)';
      ctx.fillRect(0, 0, w, h);
    }

    const bpm = Math.max(30, Number(score?.editBpm) || Number(score?.bpm) || 96);
    const spb = 60 / bpm;
    const beatsPerBar = Number(score?.beatsPerBar) || 4;
    const barSec = spb * beatsPerBar;
    const firstBar = Math.floor(startSec / barSec);
    const lastBar = Math.ceil((startSec + visDur) / barSec);
    ctx.font = '600 9px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'top';
    for (let b = firstBar; b <= lastBar; b++) {
      const t = b * barSec;
      const x = ((t - startSec) / visDur) * w;
      if (x < -2 || x > w + 2) continue;
      ctx.strokeStyle = isDarkUi ? 'rgba(226, 232, 240, 0.11)' : 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
      if (b >= 0 && (lastBar - firstBar < 32 || b % 2 === 0)) {
        ctx.fillStyle = isDarkUi ? 'rgba(182, 194, 214, 0.72)' : 'rgba(91, 100, 117, 0.78)';
        ctx.fillText(`M${b + 1}`, x + 3, 2);
      }
    }

    let peaks = null;
    let hasMedia = true;
    if (trackId === 'bgm') {
      const entry = typeof BgmRuntime !== 'undefined' ? BgmRuntime.buffers.get(score?.id) : null;
      peaks = entry?.peaks || null;
      hasMedia = Boolean(peaks);
    } else if (trackId === 'video') {
      const entry = typeof BgmRuntime !== 'undefined' ? BgmRuntime.videoTrackBuffers.get(score?.id) : null;
      const hasVidEl = Boolean(typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K);
      peaks = entry?.peaks || null;
      hasMedia = Boolean(peaks || hasVidEl);
    } else if (trackId === 'synth') {
      peaks = getSynthWaveformPeaks(score);
    } else if (trackId === 'metro') {
      hasMedia = true;
    }

    const midY = h * 0.54;
    const ampH = h * 0.36;
    const tce = globalScope.TimelineClipEngine;
    const vidClip = (trackId === 'video' && score && tce) ? tce.ensureScoreTimelineClip(score) : null;
    const useVidSegs = Boolean(trackId === 'video' && vidClip && Array.isArray(vidClip.audioSegments) && (vidClip.audioDetached || (vidClip.initialized && tce.isVideoSegmentsEdited?.(score))));
    const rawVidDur = useVidSegs ? (tce.getRawVideoDuration?.(score) || vidClip.sourceVideoDur || dur) : dur;
    if (useVidSegs) {
      const segs = vidClip.audioSegments;
      if (!segs.length) {
        ctx.fillStyle = isDarkUi ? 'rgba(182, 194, 214, 0.72)' : 'rgba(74, 85, 104, 0.72)';
        ctx.font = '500 11px Inter, system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        ctx.fillText('原片音频片段已全部删除（可在第 4 步剪辑页恢复原长）', 12, midY);
      } else {
        for (const seg of segs) {
          const sp = Math.max(0.25, Number(seg.speed) || 1);
          const sDur = Math.max(0.05, (seg.srcOut - seg.srcIn) / sp);
          const sx0 = ((seg.timelineStart - startSec) / visDur) * w;
          const sw = (sDur / visDur) * w;
          if (sx0 + sw < 0 || sx0 > w) continue;
          ctx.fillStyle = seg.muted ? 'rgba(148,163,184,0.12)' : `${meta.color}1C`;
          ctx.fillRect(Math.max(0, sx0), 12, Math.min(w, sx0 + sw) - Math.max(0, sx0), h - 16);
          ctx.strokeStyle = seg.muted ? 'rgba(148,163,184,0.4)' : `${meta.color}78`;
          ctx.lineWidth = 1;
          ctx.strokeRect(Math.max(0.5, sx0), 12.5, Math.max(2, Math.min(w - 1, sw)), h - 17);
          if (peaks && peaks.length && rawVidDur > 0.05) {
            const fi = clamp(Number(seg.fadeIn) || 0, 0, sDur * 0.5);
            const fo = clamp(Number(seg.fadeOut) || 0, 0, sDur * 0.5);
            const gain = seg.muted ? 0.22 : clamp(seg.gain !== undefined ? Number(seg.gain) : 1, 0, 1.5);
            ctx.fillStyle = seg.muted ? 'rgba(148,163,184,0.48)' : `${meta.color}CC`;
            const px0 = Math.max(0, Math.floor(sx0));
            const px1 = Math.min(w, Math.ceil(sx0 + sw));
            for (let px = px0; px < px1; px += 2) {
              const localTl = ((px - sx0) / Math.max(1, sw)) * sDur;
              const srcT = seg.srcIn + localTl * sp;
              const idx = clamp(Math.floor((srcT / rawVidDur) * peaks.length), 0, peaks.length - 1);
              let env = gain;
              if (fi > 0.01 && localTl < fi) env *= localTl / fi;
              if (fo > 0.01 && localTl > sDur - fo) env *= Math.max(0, (sDur - localTl) / fo);
              const v = clamp(Math.abs(peaks[idx] || 0) * env, 0.04, 1);
              const bh = Math.max(2, v * ampH * 2);
              ctx.fillRect(px, midY - bh * 0.5, 1.5, bh);
            }
          }
        }
      }
    } else {
    const clipX0 = ((offsetSec - startSec) / visDur) * w;
    const clipW = (dur / visDur) * w;
    ctx.fillStyle = hasMedia ? `${meta.color}16` : 'rgba(148,163,184,0.08)';
    ctx.fillRect(Math.max(0, clipX0), 12, Math.min(w, clipX0 + clipW) - Math.max(0, clipX0), h - 16);
    ctx.strokeStyle = hasMedia ? `${meta.color}55` : 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.max(0.5, clipX0), 12.5, Math.max(2, Math.min(w - 1, clipW)), h - 17);

    if (trackId === 'metro') {
      const firstBeat = Math.floor((startSec - offsetSec) / spb);
      const lastBeat = Math.ceil((startSec + visDur - offsetSec) / spb);
      ctx.strokeStyle = meta.color;
      for (let bi = Math.max(0, firstBeat); bi <= lastBeat; bi++) {
        const t = bi * spb + offsetSec;
        const x = ((t - startSec) / visDur) * w;
        if (x < 0 || x > w) continue;
        const isDown = (bi % beatsPerBar) === 0;
        const hh = isDown ? ampH * 0.92 : ampH * 0.48;
        ctx.lineWidth = isDown ? 2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(x, midY - hh);
        ctx.lineTo(x, midY + hh);
        ctx.stroke();
      }
    } else if (peaks && peaks.length) {
      const stepPx = 2;
      ctx.fillStyle = `${meta.color}B8`;
      for (let px = 0; px < w; px += stepPx) {
        const t = startSec + (px / w) * visDur - offsetSec;
        if (t < 0 || t > dur) continue;
        const idx = clamp(Math.floor((t / dur) * peaks.length), 0, peaks.length - 1);
        const v = clamp(Math.abs(peaks[idx] || 0), 0.04, 1);
        const bh = Math.max(2, v * ampH * 2);
        ctx.fillRect(px, midY - bh * 0.5, 1.5, bh);
      }
    } else {
      ctx.fillStyle = isDarkUi ? 'rgba(182, 194, 214, 0.78)' : 'rgba(74, 85, 104, 0.78)';
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      const hint = trackId === 'video'
        ? '未导入实拍视频（可在第 1 步或第 4 步补传）'
        : '未导入 BGM 伴奏（点击左侧 +伴奏 导入或用合成轨试听）';
      ctx.fillText(hint, 12, midY);
    }
    }

    ctx.strokeStyle = isDarkUi ? 'rgba(226, 232, 240, 0.14)' : 'rgba(15, 23, 42, 0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    if (playheadSec >= startSec && playheadSec <= startSec + visDur) {
      const px = ((playheadSec - startSec) / visDur) * w;
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
  }

  function getProQNodeList(eqCfg) {
    const list = [];
    list.push({
      id: 'hpf',
      kind: 'hpf',
      label: '低切',
      glyph: '低',
      slope: Number(eqCfg.hpf.slope) || 24,
      color: '#F97316',
      freqHz: eqCfg.hpf.freqHz,
      gainDb: 0,
      enabled: eqCfg.hpf.enabled
    });
    const bandColors = ['#38BDF8', '#34D399', '#A78BFA', '#FBBF24'];
    eqCfg.bands.forEach((b, idx) => {
      list.push({
        id: b.id,
        kind: 'band',
        idx,
        label: String(idx + 1),
        glyph: String(idx + 1),
        type: b.type || 'peaking',
        slope: Number(b.slope) || 12,
        color: bandColors[idx % bandColors.length],
        freqHz: b.freqHz,
        gainDb: b.gainDb,
        q: b.q,
        enabled: b.enabled !== false
      });
    });
    list.push({
      id: 'lpf',
      kind: 'lpf',
      label: '高切',
      glyph: '高',
      slope: Number(eqCfg.lpf.slope) || 24,
      color: '#22D3EE',
      freqHz: eqCfg.lpf.freqHz,
      gainDb: 0,
      enabled: eqCfg.lpf.enabled
    });
    return list;
  }

  function getProQNodeDisplayDb(nd, maxDb) {
    if (!nd) return 0;
    if (nd.kind === 'band' && nd.type === 'notch') {
      return nd.slope === 24 ? -maxDb * 0.72 : -maxDb * 0.46;
    }
    if (nd.kind === 'band' && nd.type === 'bandpass') {
      return 0;
    }
    return nd.gainDb || 0;
  }

  function drawProQCanvas(cnv, eqCfg, tel) {
    const g = sizeCanvas(cnv, 640, 210);
    if (!g || !globalScope.MixMasterEngine) return;
    const { ctx, w, h } = g;
    const eng = globalScope.MixMasterEngine;
    const padL = 36, padR = 14, padT = 14, padB = 22;
    const plotW = Math.max(80, w - padL - padR);
    const plotH = Math.max(60, h - padT - padB);
    const maxDb = eqCfg.proRange ? 15 : 9;
    const gainLim = eqCfg.proRange ? 12 : 6;
    const dbToY = (db) => padT + plotH * 0.5 - (clamp(db, -maxDb, maxDb) / maxDb) * (plotH * 0.48);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B111C';
    ctx.fillRect(0, 0, w, h);

    const gridFreqs = [30, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 16000];
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    ctx.font = '600 9.5px Inter, monospace';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const f of gridFreqs) {
      const x = freqToX(f, padL, plotW);
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
      ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x, padT + plotH + 5);
    }

    const dbSteps = eqCfg.proRange ? [-12, -6, 0, 6, 12] : [-6, -3, 0, 3, 6];
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (const db of dbSteps) {
      const y = dbToY(db);
      ctx.strokeStyle = db === 0 ? 'rgba(226, 232, 240, 0.28)' : 'rgba(148, 163, 184, 0.10)';
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillStyle = db === 0 ? 'rgba(226, 232, 240, 0.8)' : 'rgba(148, 163, 184, 0.58)';
      ctx.fillText(`${db > 0 ? '+' : ''}${db}`, padL - 5, y);
    }

    const rta = tel?.rtaBins;
    if (Array.isArray(rta) && rta.length === 64) {
      ctx.beginPath();
      ctx.moveTo(padL, padT + plotH);
      for (let i = 0; i < 64; i++) {
        const x = padL + (i / 63) * plotW;
        const norm = clamp((rta[i] + 72) / 68, 0, 1);
        const y = padT + plotH - norm * plotH * 0.92;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(padL + plotW, padT + plotH);
      ctx.closePath();
      const rtaGrad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
      rtaGrad.addColorStop(0, 'rgba(56, 189, 248, 0.30)');
      rtaGrad.addColorStop(1, 'rgba(56, 189, 248, 0.03)');
      ctx.fillStyle = rtaGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Build dense adaptive frequency grid so surgical high-Q Notch black-hole plunges draw razor-sharp
    const sr = 48000;
    const samples = 180;
    const xs = [];
    for (let i = 0; i <= samples; i++) xs.push(padL + (i / samples) * plotW);
    if (Array.isArray(eqCfg.bands)) {
      for (const b of eqCfg.bands) {
        if (b && b.enabled !== false && (b.type === 'notch' || Number(b.q) >= 4.5)) {
          const bx = freqToX(clamp(Number(b.freqHz) || 1000, 25, 18500), padL, plotW);
          for (const d of [-6, -3, -1.5, -0.5, 0, 0.5, 1.5, 3, 6]) {
            const px = clamp(bx + d, padL, padL + plotW);
            xs.push(px);
          }
        }
      }
    }
    xs.sort((a, b) => a - b);

    const zeroY = dbToY(0);
    const nodes = getProQNodeList(eqCfg);
    const selNode = nodes.find((n) => n.id === eqSelectedNode) || nodes[1];

    // Individual selected-node shaded response curve (Bell / Black-Hole Notch / Tilt / Shelf / HPF / LPF)
    if (selNode && selNode.enabled) {
      let singleCfg = null;
      if (selNode.kind === 'hpf') {
        singleCfg = { hpf: eqCfg.hpf, lpf: { enabled: false }, bands: [], proRange: eqCfg.proRange };
      } else if (selNode.kind === 'lpf') {
        singleCfg = { hpf: { enabled: false }, lpf: eqCfg.lpf, bands: [], proRange: eqCfg.proRange };
      } else {
        const sb = eqCfg.bands[selNode.idx];
        if (sb && (sb.type === 'notch' || sb.type === 'bandpass' || Math.abs(sb.gainDb) >= 0.05)) {
          singleCfg = { hpf: { enabled: false }, lpf: { enabled: false }, bands: [sb], proRange: eqCfg.proRange };
        }
      }
      if (singleCfg) {
        const isNotchSel = selNode.kind === 'band' && selNode.type === 'notch';
        ctx.beginPath();
        for (let i = 0; i < xs.length; i++) {
          const x = xs[i];
          const freq = xToFreq(x, padL, plotW);
          const y = dbToY(eng.computeProQMagnitudeDb(singleCfg, freq, sr));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = isNotchSel ? '#38BDF8' : `${selNode.color}BB`;
        ctx.lineWidth = isNotchSel ? 1.8 : 1.4;
        ctx.stroke();
        ctx.lineTo(padL + plotW, zeroY);
        ctx.lineTo(padL, zeroY);
        ctx.closePath();
        if (isNotchSel) {
          const ng = ctx.createLinearGradient(0, zeroY, 0, padT + plotH);
          ng.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
          ng.addColorStop(1, 'rgba(15, 23, 42, 0.72)');
          ctx.fillStyle = ng;
        } else {
          ctx.fillStyle = `${selNode.color}26`;
        }
        ctx.fill();
      }
    }

    // Composite EQ curve
    ctx.beginPath();
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i];
      const freq = xToFreq(x, padL, plotW);
      let db = eng.computeProQMagnitudeDb(eqCfg, freq, sr);
      if (!eqCfg.enabled) db *= 0.65;
      const y = dbToY(db);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = eqCfg.enabled ? '#FACC15' : 'rgba(148, 163, 184, 0.5)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.lineTo(padL + plotW, zeroY);
    ctx.lineTo(padL, zeroY);
    ctx.closePath();
    ctx.fillStyle = eqCfg.enabled ? 'rgba(250, 204, 21, 0.13)' : 'rgba(148, 163, 184, 0.05)';
    ctx.fill();

    const nowPerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const showQBracket = Boolean(
      selNode && selNode.kind === 'band' && (
        eqDragState?.mode === 'q' ||
        eqDragState?.mode === 'pinch' ||
        nowPerf < eqWheelQUntil
      )
    );

    // Active drag crosshair hairlines
    if (eqDragState && selNode && eqDragState.nodeId === selNode.id) {
      const sx = freqToX(selNode.freqHz, padL, plotW);
      const sy = dbToY(getProQNodeDisplayDb(selNode, maxDb));
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = eqDragState.mode === 'q' || eqDragState.mode === 'pinch'
        ? 'rgba(56, 189, 248, 0.55)'
        : 'rgba(250, 204, 21, 0.42)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, padT);
      ctx.lineTo(sx, padT + plotH);
      ctx.moveTo(padL, sy);
      ctx.lineTo(padL + plotW, sy);
      ctx.stroke();
      ctx.restore();
    }

    // Q bandwidth visual bracket when adjusting Q (wheel / right-drag / long-press / pinch)
    if (showQBracket) {
      const sx = freqToX(selNode.freqHz, padL, plotW);
      const sy = dbToY(getProQNodeDisplayDb(selNode, maxDb));
      const halfSpan = clamp((plotW * 0.14) / Math.max(0.35, selNode.q), 7, plotW * 0.28);
      const lx = Math.max(padL + 2, sx - halfSpan);
      const rx = Math.min(padL + plotW - 2, sx + halfSpan);
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.fillRect(lx, padT, rx - lx, plotH);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(lx, sy);
      ctx.lineTo(rx, sy);
      ctx.moveTo(lx, sy - 6);
      ctx.lineTo(lx, sy + 6);
      ctx.moveTo(rx, sy - 6);
      ctx.lineTo(rx, sy + 6);
      ctx.stroke();
      ctx.restore();
    }

    for (const nd of nodes) {
      const x = freqToX(nd.freqHz, padL, plotW);
      const y = dbToY(getProQNodeDisplayDb(nd, maxDb));
      const isSel = eqSelectedNode === nd.id;
      const isHov = eqHoverNode === nd.id;
      const isDraggingThis = Boolean(eqDragState && eqDragState.nodeId === nd.id);
      const isNotch = nd.kind === 'band' && nd.type === 'notch';
      const r = isDraggingThis ? 11.5 : (isSel ? 10.5 : (isHov ? 9.5 : 8.5));

      if (isSel || isDraggingThis) {
        ctx.beginPath();
        ctx.arc(x, y, r + (isDraggingThis ? 7 : 4), 0, Math.PI * 2);
        ctx.fillStyle = (isDraggingThis && (eqDragState.mode === 'q' || eqDragState.mode === 'pinch'))
          ? 'rgba(56, 189, 248, 0.34)'
          : `${nd.color}33`;
        ctx.fill();
        if (isDraggingThis && (eqDragState.mode === 'q' || eqDragState.mode === 'pinch')) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = isNotch ? '#0B111C' : (nd.enabled ? nd.color : '#334155');
      ctx.fill();
      ctx.strokeStyle = isNotch ? '#38BDF8' : (isSel ? '#FFFFFF' : '#0B111C');
      ctx.lineWidth = isNotch ? 2.2 : (isSel ? 2 : 1.5);
      ctx.stroke();

      ctx.fillStyle = isNotch ? '#7DD3FC' : (nd.enabled ? '#0B111C' : '#CBD5E1');
      ctx.font = nd.kind === 'band' ? '800 8.5px Inter, system-ui, sans-serif' : '700 8.5px "Inter", "OpenScoreFlow CJK", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nd.glyph || nd.label, x, y + 0.5);
    }

    // Touch finger-safe floating callout directly above the active node
    if (eqDragState && eqDragState.pointerType === 'touch' && selNode && eqDragState.nodeId === selNode.id) {
      const sx = freqToX(selNode.freqHz, padL, plotW);
      const sy = dbToY(getProQNodeDisplayDb(selNode, maxDb));
      const tip = eqDragState.mode === 'q' || eqDragState.mode === 'pinch'
        ? `Q ${selNode.q.toFixed(2)} · 滑动调宽窄`
        : (selNode.kind === 'band'
          ? (selNode.type === 'notch'
            ? `陷波 ${fmtFreq(selNode.freqHz)} · Q ${selNode.q.toFixed(1)}`
            : `${fmtFreq(selNode.freqHz)} · ${selNode.gainDb >= 0 ? '+' : ''}${selNode.gainDb.toFixed(1)}dB`)
          : `${selNode.label} ${selNode.slope}dB · ${fmtFreq(selNode.freqHz)}`);
      ctx.font = '700 10.5px "Inter", "OpenScoreFlow CJK", sans-serif';
      const bw = ctx.measureText(tip).width + 14;
      const bx = clamp(sx - bw * 0.5, padL + 4, padL + plotW - bw - 4);
      const by = Math.max(padT + 22, sy - 38);
      ctx.fillStyle = eqDragState.mode === 'q' || eqDragState.mode === 'pinch' ? '#0284C7' : 'rgba(15, 23, 42, 0.94)';
      ctx.fillRect(bx, by, bw, 20);
      ctx.strokeStyle = eqDragState.mode === 'q' || eqDragState.mode === 'pinch' ? '#7DD3FC' : selNode.color;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx, by, bw, 20);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tip, bx + bw * 0.5, by + 10);
    }

    let badgeLeft = w - 10;
    if (selNode) {
      const shapeShortMap = { peaking: '钟形', notch: '陷波黑洞', lowshelf: '低架', highshelf: '高架', tilt: '倾斜', bandpass: '带通' };
      const isQMode = eqDragState && (eqDragState.mode === 'q' || eqDragState.mode === 'pinch');
      const txt = isQMode && selNode.kind === 'band'
        ? `Q 值精调 · 频段 ${selNode.label} · Q ${selNode.q.toFixed(2)}（上下/左右滑）`
        : (selNode.kind === 'band'
          ? (selNode.type === 'notch'
            ? `频段 ${selNode.label} · 陷波${selNode.slope === 24 ? '24dB深切' : '12dB'} · ${fmtFreq(selNode.freqHz)} · Q ${selNode.q.toFixed(2)}`
            : `频段 ${selNode.label} (${shapeShortMap[selNode.type] || '钟形'}) · ${fmtFreq(selNode.freqHz)} · ${selNode.gainDb >= 0 ? '+' : ''}${selNode.gainDb.toFixed(1)} dB · Q ${selNode.q.toFixed(2)}${selNode.enabled ? '' : '（旁通）'}`)
          : `${selNode.label} ${selNode.slope}dB/oct · ${fmtFreq(selNode.freqHz)} · ${selNode.enabled ? '已开启' : '已旁通（拖动即开）'}`);
      ctx.font = '600 10.5px "Inter", "OpenScoreFlow CJK", sans-serif';
      const tw = ctx.measureText(txt).width + 16;
      badgeLeft = Math.max(padL, w - tw - 10);
      ctx.fillStyle = isQMode ? 'rgba(2, 132, 199, 0.92)' : 'rgba(15, 23, 42, 0.86)';
      ctx.fillRect(badgeLeft, 6, Math.min(tw, w - padL - 10), 20);
      ctx.strokeStyle = isQMode ? '#7DD3FC' : 'rgba(148, 163, 184, 0.25)';
      ctx.strokeRect(badgeLeft, 6, Math.min(tw, w - padL - 10), 20);
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, w - 18, 16);
    }

    if (w >= 260 && h >= 120) {
      const hint = w < 460
        ? '拖点调频 · 轻点右键/长按换曲线 · 双指调Q'
        : '左键拖点 · 滚轮/右键拖调Q · 右键点开形态/坡度菜单 · 双击复位';
      ctx.font = '500 9.5px "Inter", "OpenScoreFlow CJK", sans-serif';
      const hintW = ctx.measureText(hint).width;
      ctx.fillStyle = 'rgba(148, 163, 184, 0.68)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      if (padL + 6 + hintW + 10 < badgeLeft) {
        ctx.fillText(hint, padL + 6, 16);
      } else {
        ctx.textBaseline = 'bottom';
        ctx.fillText(hint, padL + 4, padT + plotH - 3);
      }
    }
  }

  function drawToneEqCanvas(cnv, toneCfg) {
    const g = sizeCanvas(cnv, 640, 185);
    if (!g || !globalScope.MixMasterEngine) return;
    const { ctx, w, h } = g;
    const eng = globalScope.MixMasterEngine;
    const padL = 36, padR = 14, padT = 14, padB = 22;
    const plotW = Math.max(80, w - padL - padR);
    const plotH = Math.max(60, h - padT - padB);
    const dbToY = (db) => padT + plotH * 0.5 - (clamp(db, -7.5, 7.5) / 7.5) * (plotH * 0.46);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0F141E';
    ctx.fillRect(0, 0, w, h);
    const zeroY = dbToY(0);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.18)';
    ctx.beginPath(); ctx.moveTo(padL, zeroY); ctx.lineTo(padL + plotW, zeroY); ctx.stroke();
    const sr = 48000;
    const fLow = eng.calcBiquadCoeffs('lowshelf', 85, sr, 0.72, toneCfg.warmthDb || 0);
    const fMid = eng.calcBiquadCoeffs('peaking', 520, sr, 0.75, toneCfg.bodyDb || 0);
    const fAir = eng.calcBiquadCoeffs('highshelf', 10500, sr, 0.68, toneCfg.airDb || 0);
    ctx.beginPath();
    for (let i = 0; i <= 140; i++) {
      const x = padL + (i / 140) * plotW;
      const freq = xToFreq(x, padL, plotW);
      const db = eng.biquadMagnitudeDb(fLow, freq, sr) + eng.biquadMagnitudeDb(fMid, freq, sr) + eng.biquadMagnitudeDb(fAir, freq, sr);
      const y = dbToY(toneCfg.enabled ? db : db * 0.5);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = toneCfg.enabled ? '#F59E0B' : 'rgba(148,163,184,0.5)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.lineTo(padL + plotW, zeroY);
    ctx.lineTo(padL, zeroY);
    ctx.closePath();
    ctx.fillStyle = toneCfg.enabled ? 'rgba(245, 158, 11, 0.15)' : 'rgba(148,163,184,0.06)';
    ctx.fill();
    const pts = [
      { hz: 85, db: toneCfg.warmthDb || 0, lbl: '温润低频', col: '#F97316' },
      { hz: 520, db: toneCfg.bodyDb || 0, lbl: '琴体中频', col: '#F59E0B' },
      { hz: 10500, db: toneCfg.airDb || 0, lbl: '空气高频', col: '#38BDF8' }
    ];
    ctx.font = '600 10px "Inter", "OpenScoreFlow CJK", sans-serif';
    ctx.textAlign = 'center';
    for (const p of pts) {
      const x = freqToX(p.hz, padL, plotW);
      const y = dbToY(p.db);
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fillStyle = p.col; ctx.fill();
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(`${p.lbl} ${p.db >= 0 ? '+' : ''}${p.db.toFixed(1)}dB`, clamp(x, padL + 46, padL + plotW - 46), padT + plotH + 14);
    }
  }

  function drawTransientCanvas(cnv, trCfg) {
    const g = sizeCanvas(cnv, 640, 185);
    if (!g) return;
    const { ctx, w, h } = g;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B111C';
    ctx.fillRect(0, 0, w, h);
    const midY = h * 0.54;
    const ampH = h * 0.36;
    const atk = (Number(trCfg.attack) || 0) / 100;
    const sus = (Number(trCfg.sustain) || 0) / 100;
    const drawEnv = (atkMul, susMul, stroke, fill) => {
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const u = i / 140;
        const x = 24 + u * (w - 48);
        const hit = u < 0.14 ? Math.sin((u / 0.14) * Math.PI) * atkMul : 0;
        const tail = u >= 0.08 ? Math.exp(-(u - 0.08) * 3.4) * 0.52 * susMul : 0;
        const env = clamp(Math.max(hit, tail), 0, 1.15);
        const y = midY - env * ampH;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let i = 140; i >= 0; i--) {
        const u = i / 140;
        const x = 24 + u * (w - 48);
        const hit = u < 0.14 ? Math.sin((u / 0.14) * Math.PI) * atkMul : 0;
        const tail = u >= 0.08 ? Math.exp(-(u - 0.08) * 3.4) * 0.52 * susMul : 0;
        const env = clamp(Math.max(hit, tail), 0, 1.15);
        ctx.lineTo(x, midY + env * ampH);
      }
      ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke();
    };
    drawEnv(0.72, 0.72, 'rgba(148, 163, 184, 0.45)', 'rgba(148, 163, 184, 0.12)');
    drawEnv(clamp(0.72 * (1 + atk * 0.55), 0.18, 1.12), clamp(0.72 * (1 + sus * 0.65), 0.14, 1.10), trCfg.enabled ? '#10B981' : '#64748B', trCfg.enabled ? 'rgba(16, 185, 129, 0.22)' : 'rgba(100,116,139,0.12)');
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 10.5px "Inter", "OpenScoreFlow CJK", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`起音冲击 Attack ${trCfg.attack >= 0 ? '+' : ''}${trCfg.attack}%  ·  琴弦延音 Sustain ${trCfg.sustain >= 0 ? '+' : ''}${trCfg.sustain}%`, 16, 18);
  }

  function drawExciterCanvas(cnv, excCfg) {
    const g = sizeCanvas(cnv, 640, 185);
    if (!g) return;
    const { ctx, w, h } = g;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B111C';
    ctx.fillRect(0, 0, w, h);
    const pad = 26;
    const boxW = Math.min(220, w * 0.42);
    const boxH = h - pad * 2;
    const cx = pad + boxW * 0.5;
    const cy = pad + boxH * 0.5;
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.beginPath();
    ctx.moveTo(pad, cy); ctx.lineTo(pad + boxW, cy);
    ctx.moveTo(cx, pad); ctx.lineTo(cx, pad + boxH);
    ctx.stroke();
    const drive = clamp(Number(excCfg.drive) || 0, 0, 100);
    const k = 1 + (drive / 100) * (excCfg.mode === 'tape' ? 4.2 : 5.6);
    const bias = excCfg.mode === 'tube' ? 0.16 * (drive / 100) : 0;
    const norm = Math.max(1e-4, Math.tanh(k));
    const bo = Math.tanh(bias);
    ctx.beginPath();
    for (let i = 0; i <= 80; i++) {
      const xN = (i / 80) * 2 - 1;
      const yN = (Math.tanh(k * xN + bias) - bo) / norm;
      const px = pad + (i / 80) * boxW;
      const py = cy - yN * (boxH * 0.46);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = excCfg.enabled ? '#F97316' : '#64748B';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Harmonic overtone bars on the right
    const rx0 = pad + boxW + 32;
    const rw = Math.max(100, w - rx0 - 20);
    const harmLabels = ['基音', '2次偶', '3次奇', '4次偶', '5次奇'];
    const d = drive / 100;
    const heights = excCfg.mode === 'tube'
      ? [0.92, 0.58 * d + 0.12, 0.34 * d + 0.08, 0.28 * d + 0.05, 0.16 * d + 0.04]
      : (excCfg.mode === 'tape'
        ? [0.92, 0.18 * d + 0.06, 0.62 * d + 0.10, 0.12 * d + 0.04, 0.32 * d + 0.05]
        : [0.88, 0.42 * d + 0.10, 0.48 * d + 0.10, 0.46 * d + 0.10, 0.40 * d + 0.08]);
    const bw = Math.min(34, rw / 7);
    const step = rw / harmLabels.length;
    ctx.font = '600 9.5px "Inter", "OpenScoreFlow CJK", sans-serif';
    ctx.textAlign = 'center';
    harmLabels.forEach((lb, i) => {
      const bx = rx0 + step * (i + 0.5) - bw * 0.5;
      const bh = clamp(heights[i], 0.06, 0.95) * (boxH - 18);
      ctx.fillStyle = i === 0 ? '#38BDF8' : (excCfg.enabled ? '#FB923C' : '#475569');
      ctx.fillRect(bx, pad + boxH - 16 - bh, bw, bh);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText(lb, bx + bw * 0.5, pad + boxH - 2);
    });
    ctx.textAlign = 'left';
    const modeLbl = excCfg.mode === 'tube' ? '电子管偶次温暖' : (excCfg.mode === 'tape' ? '磁带饱和紧实' : `高频空气提亮 >${fmtFreq(excCfg.toneHz)}`);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(`${modeLbl} · 驱动 ${drive}% · 混合 ${excCfg.mix}%`, 16, 16);
  }

  function drawChorusCanvas(cnv, choCfg) {
    const g = sizeCanvas(cnv, 640, 185);
    if (!g) return;
    const { ctx, w, h } = g;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B111C';
    ctx.fillRect(0, 0, w, h);
    const midY = h * 0.54;
    const amp = (h * 0.28) * (0.2 + 0.8 * clamp((choCfg.depth || 0) / 100, 0, 1));
    const cycles = 1.2 + (Number(choCfg.rateHz) || 0.85) * 1.1;
    const drawWave = (phase, col) => {
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const u = i / 140;
        const x = 20 + u * (w - 40);
        const y = midY - Math.sin(u * Math.PI * 2 * cycles + phase) * amp;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    };
    drawWave(0, choCfg.enabled ? '#38BDF8' : '#64748B');
    drawWave(Math.PI * 0.55, choCfg.enabled ? '#34D399' : '#475569');
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 10.5px "Inter", "OpenScoreFlow CJK", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`立体声合唱 L/R 正交调制 · 速率 ${Number(choCfg.rateHz).toFixed(2)}Hz · 深度 ${choCfg.depth}% · 声场宽度 ${choCfg.width}%`, 16, 18);
  }

  function drawTrackspacerDetailCanvas(cnv, tsCfg, cfg, tel) {
    const g = sizeCanvas(cnv, 640, 195);
    if (!g || !globalScope.MixMasterEngine) return;
    const { ctx, w, h } = g;
    const padL = 34, padR = 14, padT = 14, padB = 22;
    const plotW = Math.max(80, w - padL - padR);
    const plotH = Math.max(60, h - padT - padB);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B111C';
    ctx.fillRect(0, 0, w, h);

    const lowX = freqToX(tsCfg.lowHz || 180, padL, plotW);
    const highX = freqToX(tsCfg.highHz || 6500, padL, plotW);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.fillRect(lowX, padT, Math.max(6, highX - lowX), plotH);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.font = '600 9.5px Inter, monospace';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [0, -4, -8, -12, -16].forEach((db) => {
      const y = padT + (Math.abs(db) / 16) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillText(`${db}`, padL - 5, y);
    });

    const bands = globalScope.MixMasterEngine.TRACKSPACER_BANDS;
    const depth = clamp((tsCfg.depth || 0) / 100, 0, 1);
    const isStatic = tsCfg.mode === 'static';
    const red = tel?.bandReductions || [];
    const key = tel?.keyBands || [];
    const active = Boolean(tsCfg.enabled && !cfg.bypassAB);

    for (let i = 0; i < bands.length; i++) {
      const fc = bands[i];
      const x = freqToX(fc, padL, plotW);
      const bw = Math.max(8, plotW / bands.length - 6);
      const staticM = clamp(tsCfg.staticCurve?.[i] || 0, 0, 1);
      const kLevel = isStatic ? staticM : (key[i] || 0);
      const kh = Math.round(kLevel * plotH * 0.55);
      if (kh > 1) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.fillRect(x - bw * 0.5, padT + plotH - kh, bw, kh);
      }
      const cutDb = active
        ? (isStatic ? 14 * depth * staticM : Math.max(red[i] || 0, 14 * depth * kLevel * 0.85))
        : 0;
      const barH = Math.round(clamp(cutDb / 16, 0, 1) * plotH);
      if (barH > 1) {
        const grad = ctx.createLinearGradient(0, padT, 0, padT + barH);
        grad.addColorStop(0, '#38BDF8');
        grad.addColorStop(1, '#2563EB');
        ctx.fillStyle = grad;
        ctx.fillRect(x - bw * 0.5, padT, bw, barH);
      }
      if (i % 2 === 0 || i === bands.length - 1) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(fc >= 1000 ? `${(fc / 1000).toFixed(fc % 1000 === 0 ? 0 : 1)}k` : `${fc}`, x, padT + plotH + 5);
      }
    }

    const drawHandle = (x, lbl) => {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(x - 18, padT + 4, 36, 15);
      ctx.fillStyle = '#0B111C';
      ctx.font = '800 8.5px Inter, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, x, padT + 11.5);
    };
    drawHandle(lowX, fmtFreq(tsCfg.lowHz));
    drawHandle(highX, fmtFreq(tsCfg.highHz));

    const depthY = padT + depth * plotH;
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(lowX, depthY);
    ctx.lineTo(highX, depthY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#FACC15';
    ctx.font = '700 10.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`上下拖调避让深度：${Math.round(tsCfg.depth)}%`, (lowX + highX) * 0.5, Math.max(padT + 30, depthY - 4));
  }

  function drawDenoiseCanvas(cnv, dnCfg, tel, trackId) {
    const g = sizeCanvas(cnv, 600, 180);
    if (!g) return;
    const { ctx, w, h } = g;
    const padL = 36, padR = 14, padT = 14, padB = 20;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B111C';
    ctx.fillRect(0, 0, w, h);

    const dbToY = (db) => padT + clamp((0 - db) / 72, 0, 1) * plotH;
    ctx.font = '600 9.5px Inter, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    [-12, -24, -36, -48, -60].forEach((db) => {
      const y = dbToY(db);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.6)';
      ctx.fillText(`${db}`, padL - 5, y);
    });

    const rta = tel?.rtaBins || [];
    for (let i = 0; i < rta.length; i++) {
      const x = padL + (i / rta.length) * plotW;
      const bw = Math.max(2, plotW / rta.length - 1);
      const y = dbToY(rta[i]);
      ctx.fillStyle = 'rgba(52, 211, 153, 0.32)';
      ctx.fillRect(x, y, bw, padT + plotH - y);
    }

    const thY = dbToY(dnCfg.gateThresholdDb);
    ctx.fillStyle = dnCfg.gateEnabled ? 'rgba(245, 158, 11, 0.12)' : 'rgba(148, 163, 184, 0.05)';
    ctx.fillRect(padL, thY, plotW, padT + plotH - thY);
    ctx.strokeStyle = dnCfg.gateEnabled ? '#F59E0B' : 'rgba(148, 163, 184, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL, thY);
    ctx.lineTo(padL + plotW, thY);
    ctx.stroke();

    const gateCur = tel?.tracks?.[trackId]?.gateGain ?? 1;
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 10.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`上下拖调噪音门限：${Math.round(dnCfg.gateThresholdDb)} dB · 谱减降噪 ${Math.round(dnCfg.amount)}% · ${dnCfg.gateEnabled ? (gateCur < 0.7 ? '拦截底噪中' : '信号通过') : '门限未开'}`, padL + 8, Math.max(padT + 18, thY - 5));
  }

  function drawCompCanvas(cnv, compCfg, tel, trackId) {
    const g = sizeCanvas(cnv, 600, 185);
    if (!g || !globalScope.MixMasterEngine) return;
    const { ctx, w, h } = g;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B111C';
    ctx.fillRect(0, 0, w, h);

    const grW = 48;
    const padL = 36, padT = 14, padB = 22, padR = grW + 22;
    const plotW = Math.max(100, w - padL - padR);
    const plotH = Math.max(70, h - padT - padB);
    const dbToX = (db) => padL + clamp((db + 48) / 48, 0, 1) * plotW;
    const dbToY = (db) => padT + plotH - clamp((db + 48) / 48, 0, 1) * plotH;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    [-36, -24, -12, 0].forEach((db) => {
      const x = dbToX(db), y = dbToY(db);
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + plotW, y); ctx.stroke();
    });
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.beginPath();
    ctx.moveTo(dbToX(-48), dbToY(-48));
    ctx.lineTo(dbToX(0), dbToY(0));
    ctx.stroke();
    ctx.setLineDash([]);

    const p = globalScope.MixMasterEngine.COMP_PRESETS[compCfg.preset] || globalScope.MixMasterEngine.COMP_PRESETS.gentle;
    const amt = clamp((compCfg.amount || 0) / 100, 0, 1);
    const thresh = p.threshold + (1 - amt) * 12;
    const ratio = 1 + (p.ratio - 1) * (0.45 + 0.55 * amt);
    const knee = 8;
    ctx.beginPath();
    for (let db = -48; db <= 0; db += 1) {
      let outDb = db;
      if (compCfg.enabled && amt > 0.01) {
        const over = db - thresh;
        let gr = 0;
        if (over > knee * 0.5) gr = over * (1 - 1 / ratio);
        else if (over > -knee * 0.5) {
          const x = over + knee * 0.5;
          gr = ((1 - 1 / ratio) * x * x) / (2 * knee);
        }
        outDb = db - gr;
      }
      const x = dbToX(db), y = dbToY(outDb);
      if (db === -48) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = compCfg.enabled ? '#38BDF8' : '#64748B';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    const kx = dbToX(thresh);
    const ky = dbToY(thresh);
    ctx.beginPath();
    ctx.arc(kx, ky, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#F59E0B';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 10.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`左右拖动拐点调压缩力度：${Math.round(compCfg.amount)}% · 阈值 ${thresh.toFixed(1)} dB · 压缩比 ${ratio.toFixed(1)}:1`, padL + 6, padT + 4);

    const gx = w - grW - 10;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(gx, padT, grW, plotH);
    const grDb = clamp(tel?.tracks?.[trackId]?.grDb || 0, 0, 18);
    const grH = Math.round((grDb / 18) * plotH);
    if (grH > 0) {
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(gx + 6, padT, grW - 12, grH);
    }
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 9.5px Inter, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`GR -${grDb.toFixed(1)}`, gx + grW * 0.5, padT + plotH + 5);
  }

  function drawReverbCanvas(cnv, revCfg) {
    const g = sizeCanvas(cnv, 600, 180);
    if (!g || !globalScope.MixMasterEngine) return;
    const { ctx, w, h } = g;
    const padL = 28, padR = 16, padT = 16, padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B111C';
    ctx.fillRect(0, 0, w, h);

    const decay = clamp(Number(revCfg.decay) || 1.2, 0.35, 3.5);
    const mix = clamp(Number(revCfg.mix) || 0.18, 0, 0.65);
    const maxSec = 3.6;
    const secToX = (s) => padL + clamp(s / maxSec, 0, 1) * plotW;

    ctx.beginPath();
    ctx.moveTo(padL, padT + plotH);
    for (let i = 0; i <= 120; i++) {
      const s = (i / 120) * maxSec;
      const env = Math.exp((-4.2 * s) / decay) * (mix / 0.65);
      const x = secToX(s);
      const y = padT + plotH - env * plotH * 0.92;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.closePath();
    const grad = ctx.createLinearGradient(padL, 0, padL + plotW, 0);
    grad.addColorStop(0, 'rgba(99, 102, 241, 0.45)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.06)');
    ctx.fillStyle = revCfg.enabled ? grad : 'rgba(148, 163, 184, 0.12)';
    ctx.fill();
    ctx.strokeStyle = revCfg.enabled ? '#818CF8' : '#64748B';
    ctx.lineWidth = 2;
    ctx.stroke();

    const hx = secToX(decay);
    const hy = padT + plotH - (mix / 0.65) * plotH * 0.9;
    ctx.beginPath();
    ctx.arc(hx, hy, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#38BDF8';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 10.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const sp = globalScope.MixMasterEngine.REVERB_PRESETS[revCfg.preset]?.label || '混响';
    ctx.fillText(`拖拽控制点：横拖混响时长 ${decay.toFixed(2)}s · 纵拖空间湿声 ${Math.round(mix * 100)}%（${sp}）`, padL + 6, padT + 2);
  }

  function drawDelayCanvas(cnv, delCfg, bpm) {
    const g = sizeCanvas(cnv, 600, 180);
    if (!g || !globalScope.MixMasterEngine) return;
    const { ctx, w, h } = g;
    const padL = 28, padR = 16, padT = 16, padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0B111C';
    ctx.fillRect(0, 0, w, h);

    const timeSec = globalScope.MixMasterEngine.computeDelayTimeSec(delCfg.subdiv, bpm);
    const fb = clamp(Number(delCfg.feedback) || 0.24, 0, 0.78);
    const mix = clamp(Number(delCfg.mix) || 0.12, 0, 0.65);

    const taps = 8;
    for (let i = 0; i < taps; i++) {
      const amp = Math.pow(Math.max(0.05, fb), i) * (mix / 0.65);
      const x = padL + ((i + 0.5) / taps) * plotW;
      const barH = Math.max(4, amp * plotH * 0.85);
      const isRight = delCfg.pingPong && (i % 2 === 1);
      ctx.fillStyle = delCfg.enabled ? (isRight ? '#34D399' : '#38BDF8') : 'rgba(148, 163, 184, 0.25)';
      ctx.fillRect(x - 6, padT + plotH - barH, 12, barH);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.7)';
      ctx.font = '600 9px Inter, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(isRight ? 'R' : 'L', x, padT + plotH + 4);
    }

    const hx = padL + (fb / 0.78) * plotW;
    const hy = padT + plotH - (mix / 0.65) * plotH * 0.9;
    ctx.beginPath();
    ctx.arc(hx, hy, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#34D399';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 10.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`拖拽控制点：反馈 ${Math.round(fb * 100)}% · 干湿 ${Math.round(mix * 100)}% · 当前节拍延迟 ${Math.round(timeSec * 1000)} ms (${Math.round(bpm)} BPM)`, padL + 6, padT + 2);
  }

  // =========================================================================
  // Summaries & HTML Builders
  // =========================================================================
  function getPluginSummary(tc, modId, isDuckTrack) {
    const eng = globalScope.MixMasterEngine;
    if (modId === 'denoise') {
      if (!tc.denoise.enabled) return '未启用 · 点击设置噪音门/降噪';
      return `${tc.denoise.gateEnabled ? `噪音门 ${Math.round(tc.denoise.gateThresholdDb)}dB · ` : ''}谱减 ${Math.round(tc.denoise.amount)}%`;
    }
    if (modId === 'hpf_eq') {
      if (!tc.hpf_eq.enabled) return '未启用 · 6-48dB/oct 低高切 + 黑洞陷波/多形态 Pro-Q';
      const parts = [];
      if (tc.hpf_eq.hpf.enabled) parts.push(`低切 ${Math.round(tc.hpf_eq.hpf.freqHz)}Hz/${tc.hpf_eq.hpf.slope || 24}dB`);
      if (tc.hpf_eq.lpf.enabled) parts.push(`高切 ${fmtFreq(tc.hpf_eq.lpf.freqHz)}/${tc.hpf_eq.lpf.slope || 24}dB`);
      const notchCnt = tc.hpf_eq.bands.filter((b) => b.enabled !== false && b.type === 'notch').length;
      if (notchCnt) parts.push(`${notchCnt}处陷波`);
      const activeBands = tc.hpf_eq.bands.filter((b) => b.enabled !== false && b.type !== 'notch' && (b.type === 'bandpass' || Math.abs(b.gainDb) >= 0.1)).length;
      if (activeBands) parts.push(`${activeBands}段EQ`);
      return parts.length ? parts.join(' · ') : '已挂载（平直曲线）';
    }
    if (modId === 'tone_eq') {
      const tq = tc.tone_eq;
      if (!tq?.enabled) return '未启用 · 温暖低频 / 琴体中频 / 丝滑空气三旋钮';
      const fmtDb = (v) => `${v >= 0 ? '+' : ''}${Number(v || 0).toFixed(1)}`;
      return `温润 ${fmtDb(tq.warmthDb)} · 琴体 ${fmtDb(tq.bodyDb)} · 空气 ${fmtDb(tq.airDb)} dB`;
    }
    if (modId === 'transient') {
      const tr = tc.transient;
      if (!tr?.enabled) return '未启用 · 独立调节拨片起音冲击与延音尾韵';
      const fmtP = (v) => `${v >= 0 ? '+' : ''}${Math.round(v || 0)}%`;
      return `起音 ${fmtP(tr.attack)} · 延音 ${fmtP(tr.sustain)}`;
    }
    if (modId === 'trackspacer') {
      if (!isDuckTrack) return '作用于避让伴奏轨 · 点击切换避让配置';
      if (!tc.trackspacer.enabled) return '未启用 · 16段频谱实时避让主音轨';
      return `${tc.trackspacer.mode === 'static' ? '静态' : '动态实时'}避让 ${Math.round(tc.trackspacer.depth)}% · ${fmtFreq(tc.trackspacer.lowHz)}-${fmtFreq(tc.trackspacer.highHz)}`;
    }
    if (modId === 'comp') {
      if (!tc.comp.enabled) return '未启用 · 软拐点防爆音压缩';
      return `${eng.COMP_PRESETS[tc.comp.preset]?.label || '压缩'} · ${Math.round(tc.comp.amount)}%`;
    }
    if (modId === 'exciter') {
      const ex = tc.exciter;
      if (!ex?.enabled) return '未启用 · 电子管温暖 / 磁带紧实 / 高频空气激励';
      const mMap = { tube: '电子管', tape: '磁带', air: '空气感' };
      return `${mMap[ex.mode] || '电子管'} · 驱动 ${Math.round(ex.drive)}% · 混合 ${Math.round(ex.mix)}%`;
    }
    if (modId === 'chorus') {
      const ch = tc.chorus;
      if (!ch?.enabled) return '未启用 · 立体声合唱与低频保护声场加宽';
      return `${Number(ch.rateHz || 0.85).toFixed(2)}Hz · 深度 ${Math.round(ch.depth)}% · 声场 ${Math.round(ch.width)}%`;
    }
    if (modId === 'reverb') {
      if (!tc.reverb.enabled) return '未启用 · 5种自然立体声空间';
      return `${eng.REVERB_PRESETS[tc.reverb.preset]?.label || '混响'} · ${Math.round(tc.reverb.mix * 100)}% / ${tc.reverb.decay.toFixed(1)}s`;
    }
    if (modId === 'delay') {
      if (!tc.delay.enabled) return '未启用 · BPM 同步立体声延迟';
      return `${eng.DELAY_SUBDIVS[tc.delay.subdiv]?.label || '延迟'} · ${tc.delay.pingPong ? '乒乓' : '双声道'} ${Math.round(tc.delay.mix * 100)}%`;
    }
    return '';
  }

  function buildChannelPickerHtml(score, cfg, opts = {}) {
    const eng = globalScope.MixMasterEngine;
    const activeId = opts.activeId || cfg.selectedTrack;
    const showCount = opts.showCount !== false;
    const btns = eng.CHANNEL_IDS.map((cid) => {
      const meta = eng.CHANNEL_META[cid];
      const isSel = activeId === cid;
      const isFocus = cid !== 'master' && cfg.focusTrack === cid;
      const isDuck = cid !== 'master' && cfg.duckTargetTrack === cid;
      const fxCnt = showCount ? eng.getChannelActivePluginCount(score, cid) : 0;
      const roleTag = isFocus
        ? '<em class="osf-daw-pk-role is-focus">主</em>'
        : (isDuck ? '<em class="osf-daw-pk-role is-duck">避</em>' : '');
      const cntTag = fxCnt > 0 ? `<em class="osf-daw-pk-cnt">${fxCnt}</em>` : '';
      return `
        <button type="button" class="osf-daw-trk-pill ${isSel ? 'is-selected' : ''} ${cid === 'master' ? 'is-bus' : ''}" style="--trk-color:${cid === 'master' ? 'var(--osf-master-ink, #0F172A)' : meta.color}" data-pick-channel="${cid}" aria-pressed="${isSel}" title="切换到 ${esc(meta.name)}">
          <i></i><span>${esc(meta.short)}</span>${roleTag}${cntTag}
        </button>
      `;
    }).join('');
    return `<div class="osf-daw-trk-picker" role="tablist" aria-label="切换编辑通道">${btns}</div>`;
  }

  function buildVerticalMixerHtml(score, cfg, sync) {
    const eng = globalScope.MixMasterEngine;
    const strips = eng.TRACK_IDS.map((tid) => {
      const meta = eng.TRACK_META[tid];
      const vol = clamp(Number(sync.mix[`${tid}Vol`] ?? 1), 0, 1.5);
      const muted = Boolean(sync.mix[`${tid}Muted`]);
      const solo = Boolean(sync.mix[`${tid}Solo`]);
      const isSel = cfg.selectedTrack === tid;
      const isFocus = cfg.focusTrack === tid;
      const isDuck = cfg.duckTargetTrack === tid;
      const activeCnt = eng.getChannelActivePluginCount(score, tid);
      const thumbBottomPct = clamp((vol / 1.5) * 100, 0, 100);
      const isDetachedBound = tid === 'video' && Boolean(score?.timelineClip?.audioDetached);

      return `
        <div class="osf-daw-ch ${isSel ? 'is-selected' : ''} ${muted ? 'is-muted' : ''}" style="--trk-color:${meta.color}" data-select-track="${tid}">
          <div class="osf-daw-ch-top">
            <div class="osf-daw-ch-title">
              <span class="osf-daw-ch-dot" style="background:${meta.color}"></span>
              <strong>${esc(meta.short)}</strong>
              ${isDetachedBound ? '<span class="osf-daw-bound-tag" title="已在剪辑页分离音频，仍强绑定此原片通道"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg></span>' : ''}
              ${isFocus ? '<span class="osf-daw-role-tag is-focus" title="突出主音轨">★主</span>' : ''}
              ${isDuck ? '<span class="osf-daw-role-tag is-duck" title="被避让伴奏轨">避</span>' : ''}
            </div>
            <button type="button" class="osf-daw-ch-fxbtn ${activeCnt > 0 ? 'has-fx' : ''}" data-open-chain="${tid}" title="编辑此轨插件链">
              ${activeCnt > 0 ? `${activeCnt} 插件` : '原声'}
            </button>
          </div>
          <div class="osf-daw-ch-stage">
            <div class="osf-daw-vfader" data-vfader-track="${tid}" title="上下拖动调电平 · 滚轮微调 · 双击归零 0dB">
              <div class="osf-daw-vfader-rail">
                <div class="osf-daw-vfader-zero" title="0 dB"></div>
                <div class="osf-daw-vfader-fill" style="height:${thumbBottomPct}%;background:${meta.color}"></div>
                <div class="osf-daw-vfader-thumb" style="bottom:${thumbBottomPct}%"></div>
              </div>
            </div>
            <canvas class="osf-daw-vmeter" data-vmeter-track="${tid}" aria-label="${esc(meta.name)}实时电平"></canvas>
          </div>
          <div class="osf-daw-ch-foot">
            <span class="osf-daw-db-val" data-vdb-track="${tid}">${volToDbText(vol)} dB</span>
            <div class="osf-daw-ms-row">
              <button type="button" class="osf-daw-ms-btn is-m" data-ch-mute="${tid}" aria-pressed="${muted}" title="静音">M</button>
              <button type="button" class="osf-daw-ms-btn is-s" data-ch-solo="${tid}" aria-pressed="${solo}" title="独奏">S</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    const mMeta = eng.CHANNEL_META.master;
    const mGain = clamp(Number(cfg.master?.gain ?? 1.0), 0, 1.5);
    const mBottom = clamp((mGain / 1.5) * 100, 0, 100);
    const limOn = cfg.master?.lufsAlign !== false;
    const mSel = cfg.selectedTrack === 'master';
    const mFxCnt = eng.getChannelActivePluginCount(score, 'master');

    return `
      <div class="osf-daw-mixer-grid">
        ${strips}
        <div class="osf-daw-ch is-master ${mSel ? 'is-selected' : ''}" style="--trk-color:var(--osf-master-ink, #0F172A)" data-select-track="master">
          <div class="osf-daw-ch-top">
            <div class="osf-daw-ch-title">
              <span class="osf-daw-ch-dot" style="background:var(--osf-master-ink, #0F172A)"></span>
              <strong>${esc(mMeta.short)}</strong>
            </div>
            <button type="button" class="osf-daw-ch-fxbtn ${mFxCnt > 0 ? 'has-fx' : ''}" data-open-chain="master" title="配置母带总线混响 / 延迟 / 均衡 / 压缩">
              ${mFxCnt > 0 ? `${mFxCnt} 插件` : '总线FX'}
            </button>
          </div>
          <div class="osf-daw-ch-stage">
            <div class="osf-daw-vfader" data-vfader-track="master" title="母带总输出推子 · 双击复位 0dB">
              <div class="osf-daw-vfader-rail">
                <div class="osf-daw-vfader-zero"></div>
                <div class="osf-daw-vfader-fill" style="height:${mBottom}%;background:var(--osf-master-ink, #0F172A)"></div>
                <div class="osf-daw-vfader-thumb" style="bottom:${mBottom}%"></div>
              </div>
            </div>
            <canvas class="osf-daw-vmeter" data-vmeter-track="master" aria-label="母带立体声电平"></canvas>
          </div>
          <div class="osf-daw-ch-foot">
            <span class="osf-daw-db-val" data-vdb-track="master">${volToDbText(mGain)} dB</span>
            <div class="osf-daw-bus-foot">
              <button type="button" class="osf-daw-lim-btn ${limOn ? 'is-on' : ''}" id="osfDawLimBtn" aria-pressed="${limOn}" title="开关 -14 LUFS 响度对齐与 -1 dBTP 防爆限幅">
                ${limOn ? '-14' : '直通'}
              </button>
              <span class="osf-daw-lufs-mini" id="osfDawLufsMini">待机</span>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function buildSubview1Html(score, cfg, sync) {
    const eng = globalScope.MixMasterEngine;
    const duckTs = cfg.tracks[cfg.duckTargetTrack]?.trackspacer || {};
    const selTrack = eng.getChannelConfig(cfg, cfg.selectedTrack);
    const selMeta = eng.CHANNEL_META[cfg.selectedTrack] || eng.CHANNEL_META.video;
    const busCfg = eng.getChannelConfig(cfg, 'master');
    const trackOpts = (excludeId) => eng.TRACK_IDS.filter((id) => id !== excludeId)
      .map((id) => `<option value="${id}">${esc(eng.TRACK_META[id].name)}</option>`).join('');

    const lanesHtml = eng.TRACK_IDS.map((tid) => {
      const meta = eng.TRACK_META[tid];
      const tc = cfg.tracks[tid];
      const prof = eng.resolveInstrumentProfile(tc.tags);
      const isSel = cfg.selectedTrack === tid;
      const isFocus = cfg.focusTrack === tid;
      const isDuck = cfg.duckTargetTrack === tid;
      const isDetachedBound = tid === 'video' && Boolean(score?.timelineClip?.audioDetached);
      const offsetMs = Math.round(tid === 'bgm' ? (Number(sync.mix.bgmOffsetMs) || 0) : (Number(tc.offsetMs) || 0));
      const needsBgmBtn = tid === 'bgm' && !(typeof BgmRuntime !== 'undefined' && BgmRuntime.buffers.has(score?.id));
      const splitTags = isMobileMix();
      const tagLimit = splitTags ? 1 : 2;
      const tagChips = tc.tags.slice(0, tagLimit).map((tagId) =>
        `<span class="osf-daw-tag-pill">${esc(eng.INSTRUMENT_TAGS[tagId]?.label || tagId)}</span>`
      ).join('') + (!splitTags && tc.tags.length > tagLimit ? `<span class="osf-daw-tag-pill">+${tc.tags.length - tagLimit}</span>` : '');
      return `
        <div class="osf-daw-lane ${isSel ? 'is-selected' : ''}" data-select-track="${tid}">
          <div class="osf-daw-lane-head" style="border-left-color:${meta.color}">
            <div class="osf-daw-lane-row1">
              <span class="osf-daw-lane-name">${esc(meta.name)}</span>
              ${isDetachedBound ? '<span class="osf-daw-bound-pill" title="已在第 4 步剪辑页分离独立编辑，仍绑定此原片混音轨"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg><span>已分离·同轨</span></span>' : ''}
              ${isFocus ? '<span class="osf-daw-role-tag is-focus">★主</span>' : ''}
              ${isDuck ? '<span class="osf-daw-role-tag is-duck">避</span>' : ''}
              <span class="osf-daw-offset-badge" data-offset-label="${tid}">${offsetMs >= 0 ? '+' : ''}${offsetMs}ms</span>
            </div>
            <div class="osf-daw-lane-row2">
              <button type="button" class="osf-daw-tag-trigger" data-open-tags="${tid}" title="${esc(prof.summary)}">
                ${tagChips}
                <span class="osf-daw-tag-edit">${splitTags && tc.tags.length ? '▾' : '标签▾'}</span>
              </button>
              ${needsBgmBtn ? '<button type="button" class="osf-daw-mini-imp" data-imp-bgm="1">+伴奏</button>' : ''}
            </div>
          </div>
          <div class="osf-daw-lane-wave" data-wave-track="${tid}">
            <canvas class="osf-daw-lane-cnv" data-lane-cnv="${tid}"></canvas>
          </div>
        </div>
      `;
    }).join('');

    const selInstalled = Array.isArray(selTrack.installedPlugins) ? selTrack.installedPlugins : [];
    const chainPills = selInstalled.length
      ? selInstalled.map((modId) => {
          const isDuck = cfg.selectedTrack !== 'master' && cfg.selectedTrack === cfg.duckTargetTrack;
          const on = modId === 'trackspacer' ? (isDuck && selTrack.trackspacer.enabled) : Boolean(selTrack[modId]?.enabled);
          return `<button type="button" class="osf-daw-chain-chip ${on ? 'is-on' : ''}" data-jump-plugin="${modId}">${esc(eng.MODULE_META[modId].short)}</button>`;
        }).join('<span class="osf-daw-chain-arr">›</span>')
      : `<button type="button" class="osf-daw-chain-chip is-add" data-open-add-plugin="${cfg.selectedTrack}">+ 添加插件</button>`;
    const anyOn = eng.getChannelActivePluginCount(score, cfg.selectedTrack) > 0;

    const busInstalled = Array.isArray(busCfg.installedPlugins) ? busCfg.installedPlugins : [];
    const busQuickChips = busInstalled.length
      ? busInstalled.map((modId) => {
          const on = Boolean(busCfg[modId]?.enabled);
          return `<button type="button" class="osf-daw-chain-chip ${on ? 'is-on' : ''}" data-jump-bus="${modId}">${esc(eng.MODULE_META[modId].short)}</button>`;
        }).join('<span class="osf-daw-chain-arr">›</span>')
      : `<button type="button" class="osf-daw-chain-chip is-add" data-open-add-plugin="master">+ 挂载总线效果</button>`;
    const busFxCnt = eng.getChannelActivePluginCount(score, 'master');

    return `
      <div class="osf-daw-lazy-bar">
        <div class="osf-daw-lazy-pair">
          <label class="osf-daw-inline-sel">
            <span>主音轨</span>
            <select id="osfMixFocusSel">${eng.TRACK_IDS.map((id) => `<option value="${id}" ${cfg.focusTrack === id ? 'selected' : ''}>${esc(eng.TRACK_META[id].name)}</option>`).join('')}</select>
          </label>
          <span class="osf-daw-pair-arrow">→ 避让</span>
          <label class="osf-daw-inline-sel">
            <select id="osfMixDuckSel">${trackOpts(cfg.focusTrack).replace(`value="${cfg.duckTargetTrack}"`, `value="${cfg.duckTargetTrack}" selected`)}</select>
          </label>
          <button type="button" class="osf-daw-duck-toggle ${duckTs.enabled ? 'is-on' : ''}" id="osfMixQuickDuckToggle" aria-pressed="${Boolean(duckTs.enabled)}">
            避让 ${duckTs.enabled ? `${Math.round(duckTs.depth)}%` : '关'}
          </button>
          <input type="range" id="osfMixQuickDuckDepth" class="osf-daw-mini-range" min="0" max="100" step="1" value="${Math.round(duckTs.depth || 45)}" title="实时频谱避让程度 (%)">
          <canvas id="osfMixMiniTsCnv" class="osf-daw-mini-ts" aria-label="实时避让频谱"></canvas>
        </div>
        <div class="osf-daw-zoom-box">
          <button type="button" class="osf-daw-zbtn" id="osfMixZoomOut" title="缩小时间轴">−</button>
          <span id="osfMixZoomVal">${timelineZoom.toFixed(1)}×</span>
          <button type="button" class="osf-daw-zbtn" id="osfMixZoomIn" title="放大时间轴">+</button>
          <button type="button" class="osf-daw-zbtn" id="osfMixZoomReset" title="重置缩放">复位</button>
        </div>
      </div>
      <div class="osf-daw-lanes-wrap" id="osfMixLanesWrap">
        ${lanesHtml}
      </div>
      <div class="osf-daw-chain-strip">
        <span class="osf-daw-chain-trk" style="color:${cfg.selectedTrack === 'master' ? 'var(--osf-master-ink, #0F172A)' : selMeta.color}">${esc(selMeta.short)} 链路</span>
        <span class="osf-daw-chain-state">${selInstalled.length ? (anyOn ? '' : '已挂未启 · ') : '原声直通 · '}</span>
        <div class="osf-daw-chain-pills">${chainPills}</div>
        ${selInstalled.length ? `<button type="button" class="osf-daw-bus-all" data-open-add-plugin="${cfg.selectedTrack}">+ 添加</button>` : ''}
      </div>
      <div class="osf-daw-bus-bar ${cfg.selectedTrack === 'master' ? 'is-selected' : ''}" data-select-track="master">
        <span class="osf-daw-bus-lbl"><i></i>母带总线</span>
        <span class="osf-daw-chain-state">${busFxCnt > 0 ? `已启 ${busFxCnt} · ` : (busInstalled.length ? `已挂 ${busInstalled.length} · ` : '原声直通 · ')}</span>
        <div class="osf-daw-chain-pills">${busQuickChips}</div>
        <button type="button" class="osf-daw-bus-all" data-open-chain="master">配置总线 ›</button>
      </div>
    `;
  }

  function buildSubview2Html(score, cfg) {
    const eng = globalScope.MixMasterEngine;
    const tid = cfg.selectedTrack;
    const isMaster = tid === 'master';
    const tc = eng.getChannelConfig(cfg, tid);
    const meta = eng.CHANNEL_META[tid] || eng.CHANNEL_META.video;
    const prof = isMaster ? null : eng.resolveInstrumentProfile(tc.tags);
    const isDuck = !isMaster && tid === cfg.duckTargetTrack;
    const installed = Array.isArray(tc.installedPlugins) ? tc.installedPlugins : [];
    const catLabelMap = Object.fromEntries((eng.PLUGIN_CATEGORIES || []).map((c) => [c.id, c.label]));

    const slotsHtml = installed.length
      ? installed.map((modId, idx) => {
          const mMeta = eng.MODULE_META[modId];
          const isOn = modId === 'trackspacer' ? (isDuck && tc.trackspacer.enabled) : Boolean(tc[modId]?.enabled);
          const sum = getPluginSummary(tc, modId, isDuck);
          const catLbl = catLabelMap[mMeta.category] || '';
          return `
            <div class="osf-daw-rack-slot ${isOn ? 'is-on' : ''}" data-rack-mod="${modId}" data-rack-idx="${idx}">
              <span class="osf-daw-drag-handle" data-drag-handle="${idx}" title="按住上下拖动调整插件顺序">≡</span>
              <span class="osf-daw-slot-idx">${String(idx + 1).padStart(2, '0')}</span>
              <label class="osf-daw-slot-pwr" title="启用或旁通插件">
                <input type="checkbox" data-slot-pwr="${modId}" ${isOn ? 'checked' : ''}>
                <span></span>
              </label>
              <button type="button" class="osf-daw-slot-main" data-open-detail="${modId}">
                <strong>${esc(mMeta.name)}${catLbl ? `<em class="osf-daw-slot-cat">${esc(catLbl)}</em>` : ''}</strong>
                <small>${esc(sum)}</small>
              </button>
              <div class="osf-daw-slot-ops">
                <button type="button" class="osf-daw-ord-btn" data-ord-inst-idx="${idx}" data-ord-dir="-1" ${idx === 0 ? 'disabled' : ''} title="上移">▲</button>
                <button type="button" class="osf-daw-ord-btn" data-ord-inst-idx="${idx}" data-ord-dir="1" ${idx === installed.length - 1 ? 'disabled' : ''} title="下移">▼</button>
                <button type="button" class="osf-daw-go-detail" data-open-detail="${modId}">精调 ›</button>
                <button type="button" class="osf-daw-slot-rm" data-rm-plugin="${modId}" title="从本轨移除此插件">×</button>
              </div>
            </div>
          `;
        }).join('')
      : `
        <div class="osf-daw-rack-empty">
          <strong>「${esc(meta.name)}」当前原声直通（未挂载插件）</strong>
          <p>按需添加均衡、动态、谐波或空间插件，保持机架整洁；也可直接套用一键组合预设。</p>
          <div class="osf-daw-rack-empty-acts">
            <button type="button" class="osf-daw-add-plugin-btn" id="osfDawEmptyAddBtn">+ 添加插件</button>
            <button type="button" class="osf-daw-mini-pill" id="osfDawEmptyPresetBtn">✦ 套用一键预设</button>
          </div>
        </div>
      `;

    const flowPills = installed.length
      ? installed.map((modId) => {
          const on = modId === 'trackspacer' ? (isDuck && tc.trackspacer.enabled) : Boolean(tc[modId]?.enabled);
          return `<button type="button" class="osf-daw-chain-chip ${on ? 'is-on' : ''}" data-open-detail="${modId}">${esc(eng.MODULE_META[modId].short)}</button>`;
        }).join('<span class="osf-daw-chain-arr">›</span>')
      : '<span class="osf-daw-chain-state">原声直通</span>';

    return `
      <div class="osf-daw-rack-head">
        ${buildChannelPickerHtml(score, cfg, { activeId: tid, showCount: true })}
        <div class="osf-daw-rack-meta">
          <div class="osf-daw-rack-trk">
            <span class="osf-daw-ch-dot" style="background:${isMaster ? 'var(--osf-master-ink, #0F172A)' : meta.color}"></span>
            <strong>${esc(meta.name)}</strong>
            ${isMaster
              ? '<span class="osf-daw-bus-hint">总线级 FX · 支持 EQ / 激励 / 合唱 / 混响 / 延迟 / 压缩</span>'
              : `<button type="button" class="osf-daw-tag-trigger" data-open-tags="${tid}" title="${esc(prof.summary)}" aria-label="${esc(`轨道标签：${prof.summary}`)}"><span class="osf-daw-tag-summary">${esc(prof.summary)}</span><span aria-hidden="true">▾</span></button>`}
          </div>
          <div class="osf-daw-rack-actions">
            <button type="button" class="osf-daw-add-plugin-btn" id="osfDawOpenAddPlugin">+ 添加插件</button>
            <button type="button" class="osf-daw-clear-fx" data-clear-track-fx="${tid}" ${installed.length === 0 ? 'disabled' : ''}>清空本轨</button>
          </div>
        </div>
      </div>
      <div class="osf-daw-rack-list" id="osfDawRackList">
        ${slotsHtml}
      </div>
      <div class="osf-daw-flow-bar">
        <span class="osf-daw-chain-trk" style="color:${isMaster ? 'var(--osf-master-ink, #0F172A)' : meta.color}">信号流</span>
        <span class="osf-daw-chain-state">输入 ›</span>
        <div class="osf-daw-chain-pills">${flowPills}</div>
        <span class="osf-daw-chain-state">› 输出</span>
      </div>
    `;
  }

  function buildAddPluginModalHtml(score, cfg) {
    const eng = globalScope.MixMasterEngine;
    const tid = cfg.selectedTrack;
    const isMaster = tid === 'master';
    const tc = eng.getChannelConfig(cfg, tid);
    const meta = eng.CHANNEL_META[tid] || eng.CHANNEL_META.synth;
    const allowed = isMaster ? eng.MASTER_MODULE_ORDER : eng.DEFAULT_MODULE_ORDER;
    const installed = Array.isArray(tc.installedPlugins) ? tc.installedPlugins : [];

    const sectionsHtml = (eng.PLUGIN_CATEGORIES || []).map((cat) => {
      const mods = cat.mods.filter((m) => allowed.includes(m));
      if (!mods.length) return '';
      const cardsHtml = mods.map((m) => {
        const mMeta = eng.MODULE_META[m];
        const has = installed.includes(m);
        return `
          <button type="button" class="osf-daw-picker-card ${has ? 'is-installed' : ''}" data-add-plugin-mod="${m}">
            <div class="osf-daw-picker-top">
              <strong>${esc(mMeta.name)}</strong>
              <span class="osf-daw-picker-badge">${has ? '已挂载 · 精调' : '+ 挂载'}</span>
            </div>
            <small>${esc(mMeta.sub)}</small>
          </button>
        `;
      }).join('');
      return `
        <div class="osf-daw-picker-sec">
          <div class="osf-daw-picker-sec-head">
            <strong>${esc(cat.label)}</strong>
            <span>${esc(cat.desc)}</span>
          </div>
          <div class="osf-daw-picker-grid">${cardsHtml}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="osf-daw-modal-backdrop" id="osfMixAddPlugBackdrop">
        <div class="osf-daw-modal-card osf-daw-picker-modal" role="dialog" aria-modal="true" aria-label="按分类添加混音插件">
          <div class="osf-daw-modal-head">
            <div>
              <h3>添加插件 · ${esc(meta.name)}</h3>
              <p>纯开源可商用音频 DSP，按需挂载即刻生效；已挂载插件点击可直接进入精调。</p>
            </div>
            <button type="button" class="osf-daw-modal-x" id="osfMixAddPlugClose" aria-label="关闭">×</button>
          </div>
          <div class="osf-daw-picker-body">
            ${sectionsHtml}
          </div>
        </div>
      </div>
    `;
  }

  function buildProQPopoverHtml(eqCfg) {
    if (!activeProQPopover || !eqCfg) return '';
    const eng = globalScope.MixMasterEngine;
    const nodes = getProQNodeList(eqCfg);
    const nd = nodes.find((n) => n.id === activeProQPopover.nodeId);
    if (!nd) return '';
    const leftPct = clamp(Number(activeProQPopover.xPct) || 50, 14, 86);
    const topPct = clamp(Number(activeProQPopover.yPct) || 42, 12, 74);

    if (nd.kind === 'band') {
      const b = eqCfg.bands[nd.idx];
      const isNotch = b.type === 'notch';
      const typesHtml = (eng.PROQ_BAND_TYPES || []).map((tp) => `
        <button type="button" class="osf-proq-pop-pill ${b.type === tp.id ? 'is-on' : ''}" data-pop-band-type="${tp.id}">${esc(tp.short)}</button>
      `).join('');
      const qPresets = [0.7, 1.4, 4.0, 10.0, 18.0];
      return `
        <div class="osf-proq-popover" id="osfProQPopover" style="left:${leftPct}%;top:${topPct}%" role="dialog" aria-label="频段参数设置">
          <div class="osf-proq-pop-head">
            <span class="osf-proq-pop-dot" style="background:${nd.color}"></span>
            <strong>频段 ${esc(nd.label)} · ${fmtFreq(b.freqHz)}</strong>
            <button type="button" class="osf-proq-pop-x" id="osfProQPopClose" aria-label="关闭">×</button>
          </div>
          <div class="osf-proq-pop-sec">
            <span class="osf-proq-pop-lbl">滤波形态（含黑洞陷波）</span>
            <div class="osf-proq-pop-pills">${typesHtml}</div>
          </div>
          ${isNotch ? `
            <div class="osf-proq-pop-sec">
              <span class="osf-proq-pop-lbl">陷波深度</span>
              <div class="osf-proq-pop-pills">
                <button type="button" class="osf-proq-pop-pill ${b.slope !== 24 ? 'is-on' : ''}" data-pop-notch-slope="12">12dB 窄陷波</button>
                <button type="button" class="osf-proq-pop-pill ${b.slope === 24 ? 'is-on' : ''}" data-pop-notch-slope="24">24dB 黑洞深切</button>
              </div>
            </div>
          ` : ''}
          <div class="osf-proq-pop-sec">
            <span class="osf-proq-pop-lbl">Q 值速设 · 当前 ${b.q.toFixed(2)}</span>
            <div class="osf-proq-pop-pills">
              ${qPresets.map((qv) => `<button type="button" class="osf-proq-pop-pill ${Math.abs(b.q - qv) < 0.15 ? 'is-on' : ''}" data-pop-q="${qv}">${qv >= 18 ? '18 针尖' : qv}</button>`).join('')}
            </div>
          </div>
          <div class="osf-proq-pop-foot">
            <button type="button" class="osf-proq-pop-act" id="osfProQPopToggle">${b.enabled !== false ? '旁通此点' : '启用此点'}</button>
            <button type="button" class="osf-proq-pop-act" id="osfProQPopReset">重置归零</button>
          </div>
        </div>
      `;
    }

    const isHpf = nd.kind === 'hpf';
    const cutObj = isHpf ? eqCfg.hpf : eqCfg.lpf;
    const curSlope = Number(cutObj.slope) || 24;
    const slopesHtml = (eng.PROQ_SLOPES || [6, 12, 18, 24, 36, 48]).map((sl) => `
      <button type="button" class="osf-proq-pop-pill ${curSlope === sl ? 'is-on' : ''}" data-pop-cut-slope="${sl}">${sl}dB</button>
    `).join('');
    return `
      <div class="osf-proq-popover" id="osfProQPopover" style="left:${leftPct}%;top:${topPct}%" role="dialog" aria-label="低高切坡度设置">
        <div class="osf-proq-pop-head">
          <span class="osf-proq-pop-dot" style="background:${nd.color}"></span>
          <strong>${isHpf ? '低切 HPF' : '高切 LPF'} · ${fmtFreq(cutObj.freqHz)}</strong>
          <button type="button" class="osf-proq-pop-x" id="osfProQPopClose" aria-label="关闭">×</button>
        </div>
        <div class="osf-proq-pop-sec">
          <span class="osf-proq-pop-lbl">截止坡度 (dB/oct)</span>
          <div class="osf-proq-pop-pills">${slopesHtml}</div>
        </div>
        <div class="osf-proq-pop-foot">
          <button type="button" class="osf-proq-pop-act" id="osfProQPopToggle">${cutObj.enabled ? '关闭切除' : '开启切除'}</button>
          <button type="button" class="osf-proq-pop-act" id="osfProQPopReset">默认频率</button>
        </div>
      </div>
    `;
  }

  function buildSubview3Html(score, cfg) {
    const eng = globalScope.MixMasterEngine;
    const tid = cfg.selectedTrack;
    const isMaster = tid === 'master';
    const tc = eng.getChannelConfig(cfg, tid);
    const meta = eng.CHANNEL_META[tid] || eng.CHANNEL_META.video;
    const installed = Array.isArray(tc.installedPlugins) ? tc.installedPlugins : [];
    const allowed = isMaster ? eng.MASTER_MODULE_ORDER : eng.DEFAULT_MODULE_ORDER;

    if (!installed.length) {
      const quickMods = (isMaster ? ['hpf_eq', 'tone_eq', 'comp', 'exciter', 'reverb'] : ['hpf_eq', 'tone_eq', 'transient', 'comp', 'reverb'])
        .filter((m) => allowed.includes(m));
      return `
        <div class="osf-daw-detail-top">
          ${buildChannelPickerHtml(score, cfg, { activeId: tid, showCount: true })}
        </div>
        <div class="osf-daw-detail-bar">
          <div class="osf-daw-detail-left">
            <span class="osf-daw-detail-trk" style="--trk-color:${meta.color}"><i></i>${esc(meta.short)}</span>
            <div class="osf-daw-plug-tabs">
              <button type="button" class="osf-daw-plug-tab is-add" id="osfDawOpenAddPluginTab">+ 添加插件</button>
            </div>
          </div>
          <div class="osf-daw-detail-right">
            <span class="osf-daw-chain-state">当前原声直通</span>
          </div>
        </div>
        <div class="osf-daw-detail-body">
          <div class="osf-daw-rack-empty">
            <strong>「${esc(meta.name)}」尚未挂载插件</strong>
            <p>点下方常用插件一键挂载进入精调，或打开插件库按分类浏览全部 10 款可商用混音效果器。</p>
            <div class="osf-daw-rack-empty-acts">
              ${quickMods.map((m) => `<button type="button" class="osf-daw-mini-pill" data-quick-mount-mod="${m}">+ ${esc(eng.MODULE_META[m].short)}</button>`).join('')}
              <button type="button" class="osf-daw-add-plugin-btn" id="osfDawDetailOpenPicker">浏览插件库 ›</button>
            </div>
          </div>
        </div>
      `;
    }

    let modId = cfg.activePlugin || installed[0];
    if (!installed.includes(modId)) {
      modId = installed[0];
      cfg.activePlugin = modId;
    }
    const isOn = Boolean(tc[modId]?.enabled);

    const tabsHtml = installed.map((m) => {
      const on = Boolean(tc?.[m]?.enabled);
      return `<button type="button" class="osf-daw-plug-tab ${m === modId ? 'is-active' : ''} ${on ? 'is-on' : ''}" data-detail-tab="${m}"><i></i>${esc(eng.MODULE_META[m].short)}</button>`;
    }).join('') + `<button type="button" class="osf-daw-plug-tab is-add" id="osfDawOpenAddPluginTab" title="为本轨挂载更多插件">+ 添加</button>`;

    let bodyHtml = '';
    if (modId === 'hpf_eq') {
      const eq = tc.hpf_eq;
      const selBand = eq.bands.find((b) => b.id === eqSelectedNode);
      const nodes = getProQNodeList(eq);
      const isCutNode = eqSelectedNode === 'hpf' || eqSelectedNode === 'lpf';
      const curCutSlope = eqSelectedNode === 'hpf' ? (Number(eq.hpf.slope) || 24) : (Number(eq.lpf.slope) || 24);
      const nodeChipsHtml = nodes.map((nd) => `
        <button type="button" class="osf-daw-node-pill ${eqSelectedNode === nd.id ? 'is-selected' : ''} ${nd.enabled ? 'is-on' : ''}" data-proq-node="${nd.id}" style="--nd-color:${nd.color}" title="选择 ${esc(nd.label)} · 右键/长按设形态与坡度">${esc(nd.label)}</button>
      `).join('');
      bodyHtml = `
        <div class="osf-daw-canvas-stage">
          <canvas id="osfDawProQCanvas" class="osf-daw-vis-canvas" aria-label="Pro-Q 多段可拖拽均衡器"></canvas>
          ${activeProQPopover ? buildProQPopoverHtml(eq) : ''}
        </div>
        <div class="osf-daw-detail-ctrlbar osf-daw-proq-ctrlbar">
          <div class="osf-daw-ctrl-grp osf-daw-proq-nodes">
            <div class="osf-daw-node-strip" role="group" aria-label="选择频段节点">${nodeChipsHtml}</div>
            ${selBand ? `
              <select id="osfProQShapeSel" class="osf-daw-mini-sel" aria-label="频段滤波形态" title="选择钟形、陷波(黑洞深切)、高低架、倾斜或带通">
                ${(eng.PROQ_BAND_TYPES || []).map((tp) => `<option value="${tp.id}" ${selBand.type === tp.id ? 'selected' : ''}>${esc(tp.label)}</option>`).join('')}
              </select>
              ${selBand.type === 'notch' ? `<button type="button" class="osf-daw-mini-pill ${selBand.slope === 24 ? 'is-on' : ''}" id="osfProQNotchDeepBtn" title="切换 12dB 窄陷波 / 24dB 双级黑洞深切">${selBand.slope === 24 ? '24dB黑洞' : '12dB陷波'}</button>` : ''}
            ` : `
              <select id="osfProQSlopeSel" class="osf-daw-mini-sel" aria-label="低高切坡度" title="切换截止坡度 (dB/oct)">
                ${(eng.PROQ_SLOPES || [6, 12, 18, 24, 36, 48]).map((sl) => `<option value="${sl}" ${curCutSlope === sl ? 'selected' : ''}>${sl} dB/oct</option>`).join('')}
              </select>
            `}
            <span class="osf-daw-lbl">Q值</span>
            <input type="range" id="osfProQQSlider" min="0.35" max="18" step="0.05" data-default-val="1.0" value="${selBand ? selBand.q : 1.0}" ${selBand ? '' : 'disabled'}>
            <output id="osfProQQOut">${selBand ? selBand.q.toFixed(2) : `${curCutSlope}dB`}</output>
          </div>
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">低切</span>
            ${eng.HPF_PRESETS.map((p) => {
              const active = p.hz === 0 ? !eq.hpf.enabled : (eq.hpf.enabled && Math.abs(eq.hpf.freqHz - p.hz) <= 2);
              return `<button type="button" class="osf-daw-mini-pill ${active ? 'is-on' : ''}" data-proq-hpf="${p.hz}">${esc(p.label)}</button>`;
            }).join('')}
            <label class="osf-daw-inline-chk"><input type="checkbox" id="osfProQLpfChk" ${eq.lpf.enabled ? 'checked' : ''}><span id="osfProQLpfTxt">高切 ${fmtFreq(eq.lpf.freqHz)}</span></label>
            <button type="button" class="osf-daw-mini-pill ${eq.proRange ? 'is-on' : ''}" id="osfProQRangeBtn">${eq.proRange ? '±12dB' : '±6dB'}</button>
            <button type="button" class="osf-daw-mini-pill ${activeProQPopover ? 'is-on' : ''}" id="osfProQOpenPopBtn" title="展开当前节点的形态/坡度/黑洞陷波浮窗">${isCutNode ? '坡度' : '形态'}</button>
            <button type="button" class="osf-daw-mini-pill" id="osfProQFlatBtn">归零</button>
          </div>
        </div>
      `;
    } else if (modId === 'tone_eq') {
      const tq = tc.tone_eq;
      bodyHtml = `
        <div class="osf-daw-canvas-stage">
          <canvas id="osfDawToneCanvas" class="osf-daw-vis-canvas" aria-label="模拟润色 EQ 曲线"></canvas>
        </div>
        <div class="osf-daw-detail-ctrlbar">
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">低频温润</span>
            <input type="range" id="osfToneWarm" min="-6" max="6" step="0.1" data-default-val="0" value="${Number(tq.warmthDb || 0).toFixed(1)}">
            <output id="osfToneWarmOut">${tq.warmthDb >= 0 ? '+' : ''}${Number(tq.warmthDb || 0).toFixed(1)} dB</output>
            <span class="osf-daw-lbl">琴体中频</span>
            <input type="range" id="osfToneBody" min="-6" max="6" step="0.1" data-default-val="0" value="${Number(tq.bodyDb || 0).toFixed(1)}">
            <output id="osfToneBodyOut">${tq.bodyDb >= 0 ? '+' : ''}${Number(tq.bodyDb || 0).toFixed(1)} dB</output>
          </div>
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">空气高频</span>
            <input type="range" id="osfToneAir" min="-6" max="6" step="0.1" data-default-val="0" value="${Number(tq.airDb || 0).toFixed(1)}">
            <output id="osfToneAirOut">${tq.airDb >= 0 ? '+' : ''}${Number(tq.airDb || 0).toFixed(1)} dB</output>
            <button type="button" class="osf-daw-mini-pill" id="osfToneResetBtn">归零</button>
          </div>
        </div>
      `;
    } else if (modId === 'transient') {
      const tr = tc.transient;
      bodyHtml = `
        <div class="osf-daw-canvas-stage">
          <canvas id="osfDawTransCanvas" class="osf-daw-vis-canvas" aria-label="瞬态塑形器起音与延音包络"></canvas>
        </div>
        <div class="osf-daw-detail-ctrlbar">
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">起音冲击</span>
            <input type="range" id="osfTransAtk" min="-100" max="100" step="1" data-default-val="0" value="${Math.round(tr.attack || 0)}">
            <output id="osfTransAtkOut">${tr.attack >= 0 ? '+' : ''}${Math.round(tr.attack || 0)}%</output>
            <span class="osf-daw-lbl">延音尾韵</span>
            <input type="range" id="osfTransSus" min="-100" max="100" step="1" data-default-val="0" value="${Math.round(tr.sustain || 0)}">
            <output id="osfTransSusOut">${tr.sustain >= 0 ? '+' : ''}${Math.round(tr.sustain || 0)}%</output>
          </div>
          <div class="osf-daw-ctrl-grp">
            <button type="button" class="osf-daw-mini-pill" data-trans-preset="36,-12">拨片颗粒</button>
            <button type="button" class="osf-daw-mini-pill" data-trans-preset="-24,26">柔和延音</button>
            <button type="button" class="osf-daw-mini-pill" data-trans-preset="0,0">归零</button>
          </div>
        </div>
      `;
    } else if (modId === 'exciter') {
      const ex = tc.exciter;
      bodyHtml = `
        <div class="osf-daw-canvas-stage">
          <canvas id="osfDawExcCanvas" class="osf-daw-vis-canvas" aria-label="谐波激励传递曲线与泛音"></canvas>
        </div>
        <div class="osf-daw-detail-ctrlbar">
          <div class="osf-daw-ctrl-grp">
            ${[
              { id: 'tube', l: '电子管温暖' },
              { id: 'tape', l: '磁带紧实' },
              { id: 'air', l: '空气提亮' }
            ].map((m) => `<button type="button" class="osf-daw-mini-pill ${ex.mode === m.id ? 'is-on' : ''}" data-exc-mode="${m.id}">${esc(m.l)}</button>`).join('')}
            <span class="osf-daw-lbl">驱动</span>
            <input type="range" id="osfExcDrive" min="0" max="100" step="1" data-default-val="26" value="${Math.round(ex.drive || 0)}">
            <output id="osfExcDriveOut">${Math.round(ex.drive || 0)}%</output>
          </div>
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">混合</span>
            <input type="range" id="osfExcMix" min="0" max="100" step="1" data-default-val="24" value="${Math.round(ex.mix || 0)}">
            <output id="osfExcMixOut">${Math.round(ex.mix || 0)}%</output>
            <span class="osf-daw-lbl">频点</span>
            <input type="range" id="osfExcTone" min="1200" max="9000" step="100" data-default-val="3200" value="${Math.round(ex.toneHz || 3200)}">
            <output id="osfExcToneOut">${fmtFreq(ex.toneHz || 3200)}</output>
          </div>
        </div>
      `;
    } else if (modId === 'chorus') {
      const ch = tc.chorus;
      bodyHtml = `
        <div class="osf-daw-canvas-stage">
          <canvas id="osfDawChoCanvas" class="osf-daw-vis-canvas" aria-label="立体声合唱与声场加宽相位图"></canvas>
        </div>
        <div class="osf-daw-detail-ctrlbar">
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">速率</span>
            <input type="range" id="osfChoRate" min="0.15" max="4" step="0.05" data-default-val="0.85" value="${Number(ch.rateHz || 0.85).toFixed(2)}">
            <output id="osfChoRateOut">${Number(ch.rateHz || 0.85).toFixed(2)}Hz</output>
            <span class="osf-daw-lbl">深度</span>
            <input type="range" id="osfChoDepth" min="0" max="100" step="1" data-default-val="34" value="${Math.round(ch.depth || 0)}">
            <output id="osfChoDepthOut">${Math.round(ch.depth || 0)}%</output>
          </div>
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">干湿</span>
            <input type="range" id="osfChoMix" min="0" max="70" step="1" data-default-val="22" value="${Math.round(ch.mix || 0)}">
            <output id="osfChoMixOut">${Math.round(ch.mix || 0)}%</output>
            <span class="osf-daw-lbl">声场</span>
            <input type="range" id="osfChoWidth" min="0" max="200" step="2" data-default-val="115" value="${Math.round(ch.width || 115)}">
            <output id="osfChoWidthOut">${Math.round(ch.width || 115)}%</output>
          </div>
        </div>
      `;
    } else if (modId === 'trackspacer') {
      const ts = tc.trackspacer;
      bodyHtml = `
        <div class="osf-daw-detail-subhead">
          <label class="osf-daw-inline-sel"><span>主音轨</span><select id="osfTsFocusSel">${eng.TRACK_IDS.map((id) => `<option value="${id}" ${cfg.focusTrack === id ? 'selected' : ''}>${esc(eng.TRACK_META[id].name)}</option>`).join('')}</select></label>
          <label class="osf-daw-inline-sel"><span>被避让伴奏</span><select id="osfTsDuckSel">${eng.TRACK_IDS.filter((id) => id !== cfg.focusTrack).map((id) => `<option value="${id}" ${cfg.duckTargetTrack === id ? 'selected' : ''}>${esc(eng.TRACK_META[id].name)}</option>`).join('')}</select></label>
          <div class="osf-daw-seg-mini">
            <button type="button" data-ts-mode="dynamic" aria-pressed="${ts.mode === 'dynamic'}">动态实时避让</button>
            <button type="button" data-ts-mode="static" aria-pressed="${ts.mode === 'static'}">静态频谱避让</button>
          </div>
          <button type="button" class="osf-daw-mini-pill" id="osfTsScanBtn">一键扫描静曲线</button>
        </div>
        <div class="osf-daw-canvas-stage">
          <canvas id="osfDawTsCanvas" class="osf-daw-vis-canvas" aria-label="16段伴奏频谱避让可视化"></canvas>
        </div>
        <div class="osf-daw-detail-ctrlbar">
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">避让百分比</span>
            <input type="range" id="osfTsDepthSlider" min="0" max="100" step="1" data-default-val="45" value="${Math.round(ts.depth)}">
            <output id="osfTsDepthOut">${Math.round(ts.depth)}%</output>
          </div>
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">聚焦范围</span>
            ${[
              { k: 'range', l: `${fmtFreq(ts.lowHz)}–${fmtFreq(ts.highHz)}` },
              { k: 'vocal', l: '人声中频' },
              { k: 'mid', l: '吉他主奏' },
              { k: 'all', l: '全频段' }
            ].map((f) => `<button type="button" class="osf-daw-mini-pill ${ts.focus === f.k ? 'is-on' : ''}" data-ts-focus="${f.k}">${esc(f.l)}</button>`).join('')}
          </div>
        </div>
      `;
    } else if (modId === 'denoise') {
      const dn = tc.denoise;
      bodyHtml = `
        <div class="osf-daw-canvas-stage">
          <canvas id="osfDawDnCanvas" class="osf-daw-vis-canvas" aria-label="噪音门与降噪频谱"></canvas>
        </div>
        <div class="osf-daw-detail-ctrlbar">
          <div class="osf-daw-ctrl-grp">
            <label class="osf-daw-inline-chk"><input type="checkbox" id="osfDnGateChk" ${dn.gateEnabled ? 'checked' : ''}><span>启用噪音门</span></label>
            <span class="osf-daw-lbl">门限</span>
            <input type="range" id="osfDnThresh" min="-72" max="-12" step="1" data-default-val="-48" value="${Math.round(dn.gateThresholdDb)}">
            <output id="osfDnThreshOut">${Math.round(dn.gateThresholdDb)} dB</output>
          </div>
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">谱减降噪</span>
            <input type="range" id="osfDnAmt" min="0" max="100" step="1" data-default-val="28" value="${Math.round(dn.amount)}">
            <output id="osfDnAmtOut">${Math.round(dn.amount)}%</output>
          </div>
        </div>
      `;
    } else if (modId === 'comp') {
      const cp = tc.comp;
      bodyHtml = `
        <div class="osf-daw-canvas-stage">
          <canvas id="osfDawCompCanvas" class="osf-daw-vis-canvas" aria-label="防翻车压缩曲线与实时GR表"></canvas>
        </div>
        <div class="osf-daw-detail-ctrlbar">
          <div class="osf-daw-ctrl-grp">
            ${Object.values(eng.COMP_PRESETS).map((p) => `<button type="button" class="osf-daw-mini-pill ${cp.preset === p.id ? 'is-on' : ''}" data-comp-p="${p.id}">${esc(p.label)}</button>`).join('')}
          </div>
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">压缩力度</span>
            <input type="range" id="osfCompAmt" min="0" max="100" step="1" data-default-val="38" value="${Math.round(cp.amount)}">
            <output id="osfCompAmtOut">${Math.round(cp.amount)}%</output>
          </div>
        </div>
      `;
    } else if (modId === 'reverb') {
      const rv = tc.reverb;
      bodyHtml = `
        <div class="osf-daw-canvas-stage">
          <canvas id="osfDawRevCanvas" class="osf-daw-vis-canvas" aria-label="立体声混响衰减包络"></canvas>
        </div>
        <div class="osf-daw-detail-ctrlbar">
          <div class="osf-daw-ctrl-grp">
            ${['studio_room', 'warm_hall', 'plate', 'cathedral', 'livehouse'].map((id) => `<button type="button" class="osf-daw-mini-pill ${rv.preset === id ? 'is-on' : ''}" data-rev-p="${id}">${esc(eng.REVERB_PRESETS[id].label)}</button>`).join('')}
          </div>
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">干湿</span>
            <input type="range" id="osfRevMix" min="0" max="65" step="1" data-default-val="18" value="${Math.round(rv.mix * 100)}">
            <output id="osfRevMixOut">${Math.round(rv.mix * 100)}%</output>
            <span class="osf-daw-lbl">时长</span>
            <input type="range" id="osfRevDecay" min="0.35" max="3.2" step="0.05" data-default-val="1.35" value="${rv.decay.toFixed(2)}">
            <output id="osfRevDecayOut">${rv.decay.toFixed(1)}s</output>
          </div>
        </div>
      `;
    } else if (modId === 'delay') {
      const dl = tc.delay;
      bodyHtml = `
        <div class="osf-daw-canvas-stage">
          <canvas id="osfDawDelCanvas" class="osf-daw-vis-canvas" aria-label="BPM同步延迟二维触控垫"></canvas>
        </div>
        <div class="osf-daw-detail-ctrlbar">
          <div class="osf-daw-ctrl-grp">
            ${Object.values(eng.DELAY_SUBDIVS).map((d) => `<button type="button" class="osf-daw-mini-pill ${dl.subdiv === d.id ? 'is-on' : ''}" data-del-sub="${d.id}">${esc(d.label)}</button>`).join('')}
            <label class="osf-daw-inline-chk"><input type="checkbox" id="osfDelPP" ${dl.pingPong ? 'checked' : ''}><span>乒乓立体声</span></label>
          </div>
          <div class="osf-daw-ctrl-grp">
            <span class="osf-daw-lbl">干湿</span>
            <input type="range" id="osfDelMix" min="0" max="65" step="1" data-default-val="12" value="${Math.round(dl.mix * 100)}">
            <output id="osfDelMixOut">${Math.round(dl.mix * 100)}%</output>
            <span class="osf-daw-lbl">反馈</span>
            <input type="range" id="osfDelFb" min="0" max="78" step="1" data-default-val="24" value="${Math.round(dl.feedback * 100)}">
            <output id="osfDelFbOut">${Math.round(dl.feedback * 100)}%</output>
          </div>
        </div>
      `;
    }

    return `
      <div class="osf-daw-detail-top">
        ${buildChannelPickerHtml(score, cfg, { activeId: tid, showCount: true })}
      </div>
      <div class="osf-daw-detail-bar">
        <div class="osf-daw-detail-left">
          <span class="osf-daw-detail-trk" style="--trk-color:${meta.color}"><i></i>${esc(meta.short)}</span>
          <div class="osf-daw-plug-tabs">${tabsHtml}</div>
        </div>
        <div class="osf-daw-detail-right">
          <label class="osf-daw-slot-pwr" title="启用或关闭此插件">
            <input type="checkbox" id="osfDetailPwrChk" ${isOn ? 'checked' : ''}>
            <span></span>
          </label>
          <button type="button" class="osf-daw-mini-pill" id="osfDetailDefaultBtn" title="${isMaster ? '填充母带总线推荐参数' : '按当前轨道乐器标签自动填充推荐参数'}">${isMaster ? '总线默认' : '乐器默认'}</button>
          <button type="button" class="osf-daw-slot-rm" id="osfDetailRemoveBtn" title="从本轨卸载此插件">×</button>
        </div>
      </div>
      <div class="osf-daw-detail-body">${bodyHtml}</div>
    `;
  }

  function buildPresetModalHtml(score, cfg) {
    const eng = globalScope.MixMasterEngine;
    const f = cfg.lazyPresetFlags;
    const items = [
      { key: 'instrumentHpf', title: '乐器默认低切', desc: '按每轨乐器标签自动切浑浊低频（多标签采用保守最大兼容）' },
      { key: 'instrumentLpf', title: '乐器智能高切', desc: '按标签上限柔化刺耳高频毛刺，保留空气感' },
      { key: 'ducking', title: '伴奏频谱避让', desc: `让 ${eng.TRACK_META[cfg.duckTargetTrack].short} 实时动态避让主音轨 ${eng.TRACK_META[cfg.focusTrack].short}` },
      { key: 'safeComp', title: '防翻车压缩', desc: '乐器/人声温和稳态压缩，自动跳过节拍器' },
      { key: 'instrumentReverb', title: '乐器默认混响', desc: '指弹音乐厅 / 人声板式 / 吉他小房，自动跳过贝斯与伴奏' },
      { key: 'subtleDelay', title: '轻空间延迟', desc: `为主音轨 ${eng.TRACK_META[cfg.focusTrack].short} 加柔和 BPM 同步回声` }
    ];
    const previewRows = eng.previewLazyPresetCombo(score, f);

    return `
      <div class="osf-daw-modal-backdrop" id="osfMixPresetBackdrop">
        <div class="osf-daw-modal-card" role="dialog" aria-modal="true" aria-label="一键懒人混音预设">
          <div class="osf-daw-modal-head">
            <div>
              <h3>一键懒人混音预设</h3>
              <p>可同时点亮多项组合启用；多标签混合音轨自动启用最大兼容性切点。</p>
            </div>
            <button type="button" class="osf-daw-modal-x" id="osfMixPresetClose" aria-label="关闭">×</button>
          </div>
          <button type="button" class="osf-daw-dry-reset" id="osfMixPresetDryReset">
            <strong>不做任何改动（原声直通）</strong>
            <span>一键关闭全部轨道插件，恢复零处理干净原声</span>
          </button>
          <div class="osf-daw-preset-grid">
            ${items.map((it) => `
              <button type="button" class="osf-daw-preset-tile ${f[it.key] ? 'is-on' : ''}" data-preset-flag="${it.key}" aria-pressed="${Boolean(f[it.key])}">
                <strong>${esc(it.title)}</strong>
                <small>${esc(it.desc)}</small>
              </button>
            `).join('')}
          </div>
          <div class="osf-daw-preset-preview" id="osfMixPresetPreview">
            ${previewRows.map((r) => `
              <div class="osf-daw-prev-row">
                <span class="osf-daw-prev-trk">${esc(r.name)}</span>
                <span class="osf-daw-prev-tags">${esc(r.tagLabels.join(' + '))}${r.isMultiTag ? '<em>兼容</em>' : ''}</span>
                <span class="osf-daw-prev-act">${esc(r.actions.join(' · '))}</span>
              </div>
            `).join('')}
          </div>
          <div class="osf-daw-modal-foot">
            <button type="button" class="osf-pill-btn" id="osfMixPresetCancel">取消</button>
            <button type="button" class="osf-btn-primary" id="osfMixPresetApply">应用组合预设</button>
          </div>
        </div>
      </div>
    `;
  }

  function buildTagPopoverHtml(cfg, trackId) {
    const eng = globalScope.MixMasterEngine;
    const tc = cfg.tracks[trackId];
    const meta = eng.TRACK_META[trackId];
    const prof = eng.resolveInstrumentProfile(tc.tags);
    return `
      <div class="osf-daw-modal-backdrop" id="osfMixTagBackdrop">
        <div class="osf-daw-tag-card" role="dialog" aria-modal="true" aria-label="选择轨道乐器标签">
          <div class="osf-daw-modal-head">
            <div>
              <h3>${esc(meta.name)} · 乐器/作用标签（可多选）</h3>
              <p id="osfMixTagCompatTip">${esc(prof.summary)}</p>
            </div>
            <button type="button" class="osf-daw-modal-x" id="osfMixTagClose" aria-label="关闭">×</button>
          </div>
          <div class="osf-daw-tag-grid">
            ${Object.values(eng.INSTRUMENT_TAGS).map((tg) => {
              const on = tc.tags.includes(tg.id);
              return `<button type="button" class="osf-daw-tag-opt ${on ? 'is-on' : ''}" data-toggle-tag="${tg.id}" aria-pressed="${on}">
                <strong>${esc(tg.label)}</strong>
                <small>低切 ${tg.hpfHz}Hz</small>
              </button>`;
            }).join('')}
          </div>
          <div class="osf-daw-modal-foot">
            <span class="osf-daw-tag-note">同时选多个标签时，低切自动下移以保护低音乐器。</span>
            <button type="button" class="osf-btn-primary" id="osfMixTagDone">完成</button>
          </div>
        </div>
      </div>
    `;
  }

  function scanStaticCurveFromScore(score) {
    const eng = globalScope.MixMasterEngine;
    if (!eng || !score) return;
    const cfg = eng.ensureScoreMixConfig(score);
    const duckTs = cfg.tracks[cfg.duckTargetTrack]?.trackspacer;
    if (!duckTs) return;
    const focusBuf = (cfg.focusTrack === 'bgm' && typeof BgmRuntime !== 'undefined')
      ? BgmRuntime.buffers.get(score.id)?.buffer
      : null;
    if (focusBuf) {
      duckTs.staticCurve = eng.analyzeStaticTrackspacerCurve(focusBuf.getChannelData(0), focusBuf.sampleRate);
    } else {
      const sr = 24000;
      const n = sr;
      const syn = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        syn[i] = 0.42 * Math.sin(2 * Math.PI * 330 * t) + 0.34 * Math.sin(2 * Math.PI * 880 * t) + 0.24 * Math.sin(2 * Math.PI * 2200 * t);
      }
      duckTs.staticCurve = eng.analyzeStaticTrackspacerCurve(syn, sr);
    }
    eng.syncLegacyMirrors(cfg);
  }

  // =========================================================================
  // Interactive Controllers & Real-Time Meter / Canvas Loop
  // =========================================================================
  function syncInlineMixBadges(root, score) {
    const eng = globalScope.MixMasterEngine;
    if (!root || !eng || !score) return;
    const cfg = eng.ensureScoreMixConfig(score);
    const activeFxCount = eng.getActivePluginCount(score);
    const fxBadge = root.querySelector('.osf-daw-fx-badge');
    if (fxBadge) fxBadge.textContent = activeFxCount > 0 ? `已启 ${activeFxCount} 插件` : '原声直通';

    root.querySelectorAll('[data-open-chain]').forEach((btn) => {
      const cid = btn.dataset.openChain;
      if (!eng.CHANNEL_IDS.includes(cid)) return;
      const cnt = eng.getChannelActivePluginCount(score, cid);
      if (btn.classList.contains('osf-daw-ch-fxbtn')) {
        btn.classList.toggle('has-fx', cnt > 0);
        btn.textContent = cnt > 0 ? `${cnt} 插件` : (cid === 'master' ? '总线FX' : '原声');
      }
    });

    root.querySelectorAll('[data-pick-channel]').forEach((btn) => {
      const cid = btn.dataset.pickChannel;
      const cnt = eng.getChannelActivePluginCount(score, cid);
      let cntEl = btn.querySelector('.osf-daw-pk-cnt');
      if (cnt > 0) {
        if (!cntEl) {
          cntEl = document.createElement('em');
          cntEl.className = 'osf-daw-pk-cnt';
          btn.appendChild(cntEl);
        }
        cntEl.textContent = String(cnt);
      } else if (cntEl) {
        cntEl.remove();
      }
    });

    if (cfg.activeSubview === 'detail') {
      const modId = cfg.activePlugin || 'hpf_eq';
      const tid = modId === 'trackspacer' ? cfg.duckTargetTrack : cfg.selectedTrack;
      const tc = eng.getChannelConfig(cfg, tid);
      const pwrChk = root.querySelector('#osfDetailPwrChk');
      if (pwrChk && tc?.[modId]) pwrChk.checked = Boolean(tc[modId].enabled);
      root.querySelectorAll('[data-detail-tab]').forEach((tab) => {
        const m = tab.dataset.detailTab;
        const mt = m === 'trackspacer' ? cfg.tracks[cfg.duckTargetTrack] : tc;
        tab.classList.toggle('is-on', Boolean(mt?.[m]?.enabled));
      });
    }
  }

  function syncProQControls(root, score) {
    const eng = globalScope.MixMasterEngine;
    if (!root || !eng || !score) return;
    const cfg = eng.ensureScoreMixConfig(score);
    const eq = eng.getChannelConfig(cfg, cfg.selectedTrack)?.hpf_eq;
    if (!eq) return;
    const nodes = getProQNodeList(eq);
    const selBand = eq.bands.find((b) => b.id === eqSelectedNode);
    const curCutSlope = eqSelectedNode === 'hpf' ? (Number(eq.hpf.slope) || 24) : (Number(eq.lpf.slope) || 24);

    root.querySelectorAll('[data-proq-node]').forEach((btn) => {
      const id = btn.dataset.proqNode;
      const nd = nodes.find((x) => x.id === id);
      btn.classList.toggle('is-selected', eqSelectedNode === id);
      btn.classList.toggle('is-on', Boolean(nd?.enabled));
    });
    const qSlider = root.querySelector('#osfProQQSlider');
    const qOut = root.querySelector('#osfProQQOut');
    const shapeSel = root.querySelector('#osfProQShapeSel');
    const slopeSel = root.querySelector('#osfProQSlopeSel');
    const notchBtn = root.querySelector('#osfProQNotchDeepBtn');
    if (qSlider) {
      qSlider.disabled = !selBand;
      if (selBand) qSlider.value = String(selBand.q);
    }
    if (qOut) qOut.textContent = selBand ? selBand.q.toFixed(2) : `${curCutSlope}dB`;
    if (shapeSel && selBand) shapeSel.value = selBand.type || 'peaking';
    if (slopeSel && !selBand) slopeSel.value = String(curCutSlope);
    if (notchBtn && selBand) {
      notchBtn.classList.toggle('is-on', selBand.slope === 24);
      notchBtn.textContent = selBand.slope === 24 ? '24dB黑洞' : '12dB陷波';
    }
    root.querySelectorAll('[data-proq-hpf]').forEach((b) => {
      const hz = Number(b.dataset.proqHpf) || 0;
      const active = hz === 0 ? !eq.hpf.enabled : (eq.hpf.enabled && Math.abs(eq.hpf.freqHz - hz) <= 2);
      b.classList.toggle('is-on', active);
    });
    const lpfChk = root.querySelector('#osfProQLpfChk');
    const lpfTxt = root.querySelector('#osfProQLpfTxt');
    if (lpfChk) lpfChk.checked = Boolean(eq.lpf.enabled);
    if (lpfTxt) lpfTxt.textContent = `高切 ${fmtFreq(eq.lpf.freqHz)}`;
  }

  function bindVerticalFaders(root, score, commit) {
    const eng = globalScope.MixMasterEngine;
    const getLiveCfg = () => eng.ensureScoreMixConfig(score);
    const getLiveSync = () => (typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(score) : null);

    root.querySelectorAll('[data-vfader-track]').forEach((faderEl) => {
      const tid = faderEl.dataset.vfaderTrack;
      const rail = faderEl.querySelector('.osf-daw-vfader-rail');
      const fill = faderEl.querySelector('.osf-daw-vfader-fill');
      const thumb = faderEl.querySelector('.osf-daw-vfader-thumb');
      const dbEl = root.querySelector(`[data-vdb-track="${tid}"]`);

      const getCurrentVal = () => {
        if (tid === 'master') return clamp(Number(getLiveCfg().master?.gain ?? 1.0), 0, 1.5);
        const sObj = getLiveSync();
        return clamp(Number(sObj?.mix?.[`${tid}Vol`] ?? 1.0), 0, 1.5);
      };

      const applyVal = (v, persist = false) => {
        const nv = clamp(v, 0, 1.5);
        const pct = clamp((nv / 1.5) * 100, 0, 100);
        if (fill) fill.style.height = `${pct}%`;
        if (thumb) thumb.style.bottom = `${pct}%`;
        if (dbEl) dbEl.textContent = `${volToDbText(nv)} dB`;
        if (tid === 'master') {
          getLiveCfg().master.gain = nv;
          commit(false, persist);
        } else {
          const sObj = getLiveSync();
          if (sObj?.mix) sObj.mix[`${tid}Vol`] = nv;
          if (typeof BgmRuntime !== 'undefined') BgmRuntime.updateLiveMix(score, Number(state?.speed) || 1);
          commit(false, persist);
        }
      };

      const calcFromPointer = (clientY, grabOffsetY = 0) => {
        const rect = rail.getBoundingClientRect();
        const adjY = clientY - grabOffsetY;
        const ratio = clamp(1 - (adjY - rect.top) / Math.max(10, rect.height), 0, 1);
        return ratio * 1.5;
      };

      faderEl.addEventListener('contextmenu', (e) => e.preventDefault());
      faderEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.button !== 2 && e.pointerType === 'mouse') return;
        e.preventDefault();
        e.stopPropagation();
        const pid = e.pointerId;
        safeSetPointerCapture(faderEl, pid);
        faderEl.classList.add('is-dragging');

        const isFine = e.button === 2;
        const startY = e.clientY;
        const startVal = getCurrentVal();
        // Preserve grab offset when pressing directly on the fader cap so it never jumps on grab
        const rect = rail.getBoundingClientRect();
        const curRatio = clamp(getCurrentVal() / 1.5, 0, 1);
        const thumbCenterY = rect.top + (1 - curRatio) * rect.height;
        const grabOffsetY = Math.abs(e.clientY - thumbCenterY) <= 14 ? (e.clientY - thumbCenterY) : 0;
        if (!isFine && grabOffsetY === 0) applyVal(calcFromPointer(e.clientY, 0), false);

        let moved = false;
        const onMove = (me) => {
          if (me.pointerId !== pid) return;
          if (Math.abs(me.clientY - startY) >= 4) moved = true;
          if (isFine) {
            const delta = (startY - me.clientY) / Math.max(80, rect.height);
            applyVal(startVal + delta * 0.35, false);
          } else {
            applyVal(calcFromPointer(me.clientY, grabOffsetY), false);
          }
        };
        let ended = false;
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          if (ended) return;
          ended = true;
          faderEl.classList.remove('is-dragging');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          faderEl.removeEventListener('lostpointercapture', onUp);
          safeReleasePointerCapture(faderEl, pid);
          if (isFine && !moved) applyVal(1.0, true);
          commit(false, true);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        faderEl.addEventListener('lostpointercapture', onUp);
      });

      faderEl.addEventListener('wheel', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cur = getCurrentVal();
        applyVal(cur + (e.deltaY < 0 ? 0.04 : -0.04), true);
      }, { passive: false });

      faderEl.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        applyVal(1.0, true);
      });
    });
  }

  function bindTimelineLanes(root, score, commit) {
    const eng = globalScope.MixMasterEngine;
    const wrap = root.querySelector('#osfMixLanesWrap');
    if (!wrap) return;
    const zoomValEl = root.querySelector('#osfMixZoomVal');

    const redrawAllLanes = () => {
      const curCfg = eng.ensureScoreMixConfig(score);
      const curSync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(score) : { mix: {} };
      const playheadSec = typeof state !== 'undefined' ? (Number(state.currentTimeSec) || 0) : 0;
      root.querySelectorAll('[data-lane-cnv]').forEach((cnv) => {
        drawTimelineLaneCanvas(cnv, cnv.dataset.laneCnv, score, curCfg, curSync, playheadSec);
      });
      if (zoomValEl) zoomValEl.textContent = `${timelineZoom.toFixed(1)}×`;
    };

    wrap.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      timelineZoom = clamp(timelineZoom * factor, 0.5, 12.0);
      redrawAllLanes();
    }, { passive: false });

    let pinchDist0 = 0;
    let pinchZoom0 = 1;
    wrap.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        pinchDist0 = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        pinchZoom0 = timelineZoom;
      }
    }, { passive: true });
    wrap.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinchDist0 > 8) {
        e.preventDefault();
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        timelineZoom = clamp(pinchZoom0 * (d / pinchDist0), 0.5, 12.0);
        redrawAllLanes();
      }
    }, { passive: false });

    root.querySelectorAll('[data-wave-track]').forEach((waveBox) => {
      const tid = waveBox.dataset.waveTrack;
      waveBox.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch' && !e.isPrimary) return;
        const startX = e.clientX;
        const dur = getScoreDurationSec(score);
        const visDur = dur / Math.max(0.5, timelineZoom);
        const rect = waveBox.getBoundingClientRect();
        const msPerPx = (visDur * 1000) / Math.max(60, rect.width);
        const initSync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(score) : null;
        const initCfg = eng.ensureScoreMixConfig(score);
        const baseMs = tid === 'bgm' ? (Number(initSync?.mix?.bgmOffsetMs) || 0) : (Number(initCfg.tracks[tid]?.offsetMs) || 0);
        let moved = false;
        const pid = e.pointerId;
        safeSetPointerCapture(waveBox, pid);
        const onMove = (me) => {
          if (me.pointerId !== pid) return;
          const dx = me.clientX - startX;
          if (Math.abs(dx) > 3) moved = true;
          if (!moved) return;
          const nextMs = Math.round(clamp(baseMs + dx * msPerPx, -5000, 5000) / 5) * 5;
          if (tid === 'bgm') {
            const curSync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(score) : null;
            if (curSync?.mix) curSync.mix.bgmOffsetMs = nextMs;
          } else {
            eng.ensureScoreMixConfig(score).tracks[tid].offsetMs = nextMs;
          }
          const lbl = root.querySelector(`[data-offset-label="${tid}"]`);
          if (lbl) lbl.textContent = `${nextMs >= 0 ? '+' : ''}${nextMs}ms`;
          redrawAllLanes();
        };
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          waveBox.removeEventListener('lostpointercapture', onUp);
          safeReleasePointerCapture(waveBox, pid);
          if (moved) commit(false, true);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        waveBox.addEventListener('lostpointercapture', onUp);
      });
    });

    root.querySelector('#osfMixZoomIn')?.addEventListener('click', () => { timelineZoom = clamp(timelineZoom * 1.3, 0.5, 12); redrawAllLanes(); });
    root.querySelector('#osfMixZoomOut')?.addEventListener('click', () => { timelineZoom = clamp(timelineZoom / 1.3, 0.5, 12); redrawAllLanes(); });
    root.querySelector('#osfMixZoomReset')?.addEventListener('click', () => { timelineZoom = 1.0; timelineViewStartSec = 0; redrawAllLanes(); });
    redrawAllLanes();
  }

  function bindRackDragDrop(root, score, cfg, commit) {
    const list = root.querySelector('#osfDawRackList');
    if (!list) return;
    const eng = globalScope.MixMasterEngine;

    list.querySelectorAll('[data-drag-handle]').forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const fromIdx = Number(handle.dataset.dragHandle);
        const row = handle.closest('.osf-daw-rack-slot');
        if (!row) return;
        row.classList.add('is-dragging');
        const pid = e.pointerId;
        safeSetPointerCapture(handle, pid);
        let targetIdx = fromIdx;

        const updateDrop = (clientY) => {
          const rows = Array.from(list.querySelectorAll('.osf-daw-rack-slot'));
          rows.forEach((r) => r.classList.remove('is-drop-above', 'is-drop-below'));
          let best = fromIdx;
          for (let i = 0; i < rows.length; i++) {
            const rect = rows[i].getBoundingClientRect();
            if (clientY >= rect.top && clientY <= rect.bottom) {
              best = i;
              break;
            }
            if (clientY < rect.top && i === 0) { best = 0; break; }
            if (clientY > rect.bottom && i === rows.length - 1) { best = rows.length - 1; break; }
          }
          targetIdx = best;
          if (targetIdx !== fromIdx && rows[targetIdx]) {
            rows[targetIdx].classList.add(targetIdx < fromIdx ? 'is-drop-above' : 'is-drop-below');
          }
        };

        const onMove = (me) => {
          if (me.pointerId !== pid) return;
          updateDrop(me.clientY);
        };
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          handle.removeEventListener('lostpointercapture', onUp);
          safeReleasePointerCapture(handle, pid);
          row.classList.remove('is-dragging');
          list.querySelectorAll('.osf-daw-rack-slot').forEach((r) => r.classList.remove('is-drop-above', 'is-drop-below'));
          if (targetIdx !== fromIdx) {
            eng.reorderInstalledPlugin(score, eng.ensureScoreMixConfig(score).selectedTrack, fromIdx, targetIdx);
            commit(true);
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        handle.addEventListener('lostpointercapture', onUp);
      });
    });
  }

  function bindDetailCanvases(root, score, commit) {
    const eng = globalScope.MixMasterEngine;
    const initCfg = eng.ensureScoreMixConfig(score);
    const modId = initCfg.activePlugin || 'hpf_eq';
    const tid = modId === 'trackspacer' ? initCfg.duckTargetTrack : initCfg.selectedTrack;
    const bpm = Number(score?.editBpm) || Number(score?.bpm) || 96;
    const getCfg = () => eng.ensureScoreMixConfig(score);
    const getChannel = () => eng.getChannelConfig(getCfg(), tid);

    if (modId === 'hpf_eq') {
      const cnv = root.querySelector('#osfDawProQCanvas');
      if (!cnv) return;
      const padL = 36, padR = 14, padT = 14, padB = 22;
      const getEq = () => getChannel().hpf_eq;
      let isPinching = false;
      let pinchDist0 = 0;
      let pinchQ0 = 1.0;
      let pinchBandId = null;
      let cancelActiveDrag = null;
      let touchPreSelectNode = null;
      let touchMoveCommitted = false;

      const hitNode = (mx, my, w, h, pointerType = 'mouse', allowNearestFallback = false) => {
        const eq = getEq();
        const plotW = w - padL - padR, plotH = h - padT - padB;
        const maxDb = eq.proRange ? 15 : 9;
        const dbToY = (db) => padT + plotH * 0.5 - (clamp(db, -maxDb, maxDb) / maxDb) * (plotH * 0.48);
        const nodes = getProQNodeList(eq);
        let best = null;
        let bestD = pointerType === 'touch' ? 36 : 26;
        for (const nd of nodes) {
          const d = Math.hypot(mx - freqToX(nd.freqHz, padL, plotW), my - dbToY(getProQNodeDisplayDb(nd, maxDb)));
          if (d < bestD) { bestD = d; best = nd; }
        }
        if (best || !allowNearestFallback) return best;
        // Smart Pro-Q fallback: grab nearest parametric band by frequency X so clicking anywhere on the curve works
        const bands = nodes.filter((n) => n.kind === 'band');
        let nearest = bands[0] || nodes[1];
        let bestDx = Infinity;
        for (const b of bands) {
          const dx = Math.abs(mx - freqToX(b.freqHz, padL, plotW));
          if (dx < bestDx) { bestDx = dx; nearest = b; }
        }
        return nearest;
      };

      cnv.addEventListener('contextmenu', (e) => e.preventDefault());

      // 2-finger pinch on touchscreens adjusts Q of selected / nearest band
      cnv.addEventListener('touchstart', (e) => {
        if (e.touches.length === 2) {
          const restoreNode = (!touchMoveCommitted && touchPreSelectNode) ? touchPreSelectNode : null;
          if (typeof cancelActiveDrag === 'function') cancelActiveDrag();
          if (restoreNode) eqSelectedNode = restoreNode;
          const eq = getEq();
          const rect = cnv.getBoundingClientRect();
          const midX = ((e.touches[0].clientX + e.touches[1].clientX) * 0.5) - rect.left;
          const midY = ((e.touches[0].clientY + e.touches[1].clientY) * 0.5) - rect.top;
          const directHit = hitNode(midX, midY, rect.width, rect.height, 'touch', false);
          let band = (directHit && directHit.kind === 'band')
            ? eq.bands[directHit.idx]
            : eq.bands.find((b) => b.id === eqSelectedNode);
          if (!band) {
            const near = hitNode(midX, midY, rect.width, rect.height, 'touch', true);
            band = (near && near.kind === 'band') ? eq.bands[near.idx] : eq.bands[2];
          }
          if (band) eqSelectedNode = band.id;
          if (band) {
            isPinching = true;
            pinchBandId = band.id;
            pinchDist0 = Math.max(12, Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY));
            pinchQ0 = band.q;
            eq.enabled = true;
            band.enabled = true;
            eqDragState = { mode: 'pinch', nodeId: band.id, pointerType: 'touch' };
            syncProQControls(root, score);
            syncInlineMixBadges(root, score);
            drawProQCanvas(cnv, eq, eng.LiveMixBus.getTelemetry());
          }
        }
      }, { passive: true });

      cnv.addEventListener('touchmove', (e) => {
        if (!isPinching || e.touches.length !== 2) return;
        e.preventDefault();
        const eq = getEq();
        const band = eq.bands.find((b) => b.id === pinchBandId) || eq.bands.find((b) => b.id === eqSelectedNode);
        if (!band) return;
        const distNow = Math.max(12, Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY));
        // Pinching inward narrows the bell (higher Q); spreading outward widens it (lower Q)
        const ratio = pinchDist0 / distNow;
        band.q = +clamp(pinchQ0 * Math.pow(ratio, 1.35), 0.35, 18.0).toFixed(2);
        eq.enabled = true;
        band.enabled = true;
        syncProQControls(root, score);
        commit(false, false);
        drawProQCanvas(cnv, eq, eng.LiveMixBus.getTelemetry());
      }, { passive: false });

      const endPinch = (e) => {
        if (!isPinching) return;
        if (!e.touches || e.touches.length < 2) {
          isPinching = false;
          pinchBandId = null;
          eqDragState = null;
          syncProQControls(root, score);
          syncInlineMixBadges(root, score);
          commit(false, true);
          drawProQCanvas(cnv, getEq(), eng.LiveMixBus.getTelemetry());
        }
      };
      cnv.addEventListener('touchend', endPinch);
      cnv.addEventListener('touchcancel', endPinch);

      cnv.addEventListener('pointerdown', (e) => {
        if (isPinching) return;
        if (e.pointerType === 'touch' && !e.isPrimary) return;
        if (e.button !== 0 && e.button !== 2) return;
        e.preventDefault();

        const eq = getEq();
        const rect = cnv.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const isRightBtn = e.button === 2;
        const isShiftQ = e.button === 0 && e.shiftKey;
        const isTouch = e.pointerType === 'touch';

        let hit = hitNode(mx, my, rect.width, rect.height, e.pointerType, !isRightBtn);
        if (!hit && isRightBtn) {
          const nodes = getProQNodeList(eq);
          hit = nodes.find((n) => n.id === eqSelectedNode) || nodes[1];
        }
        if (!hit) return;

        if (isTouch) {
          touchPreSelectNode = eqSelectedNode;
          touchMoveCommitted = false;
        }
        const prevSelectedNode = eqSelectedNode;
        eqSelectedNode = hit.id;
        if (activeProQPopover && activeProQPopover.nodeId !== hit.id) {
          activeProQPopover = null;
        }
        syncProQControls(root, score);
        const pid = e.pointerId;
        safeSetPointerCapture(cnv, pid);

        let dragMode = (isRightBtn || isShiftQ) ? 'q' : 'move';
        let startX = e.clientX;
        let startY = e.clientY;
        let qAnchorX = e.clientX;
        let qAnchorY = e.clientY;
        let qAnchorVal = hit.kind === 'band' ? eq.bands[hit.idx].q : 1.0;
        let maxMoveDist = 0;
        let moveStarted = false;
        let longPressHandled = false;
        let longPressTimer = 0;

        const applyMovePos = (clientX, clientY) => {
          const curEq = getEq();
          const r = cnv.getBoundingClientRect();
          const plotW = Math.max(40, r.width - padL - padR);
          const plotH = Math.max(40, r.height - padT - padB);
          const freq = xToFreq(clientX - r.left, padL, plotW);
          const maxDb = curEq.proRange ? 15 : 9;
          const gainLim = curEq.proRange ? 12 : 6;
          const rawDb = ((padT + plotH * 0.5 - (clientY - r.top)) / (plotH * 0.48)) * maxDb;
          curEq.enabled = true;
          if (hit.kind === 'hpf') {
            curEq.hpf.enabled = true;
            curEq.hpf.freqHz = Math.round(clamp(freq, 20, 400));
          } else if (hit.kind === 'lpf') {
            curEq.lpf.enabled = true;
            curEq.lpf.freqHz = Math.round(clamp(freq, 1800, 20000) / 50) * 50;
          } else {
            const b = curEq.bands[hit.idx];
            b.enabled = true;
            b.freqHz = Math.round(clamp(freq, 25, 18500));
            if (b.type === 'notch') {
              // Dragging down on a black-hole notch narrows & deepens Q (0.8..18.0)
              const normDown = clamp((clientY - r.top - padT) / plotH, 0, 1);
              b.q = +clamp(0.8 * Math.pow(22.5, normDown), 0.8, 18.0).toFixed(2);
              b.slope = normDown > 0.62 ? 24 : 12;
            } else if (b.type === 'bandpass') {
              const normQ = clamp(1 - (clientY - r.top - padT) / plotH, 0, 1);
              b.q = +clamp(0.45 * Math.pow(24, normQ), 0.45, 12.0).toFixed(2);
            } else {
              b.gainDb = +clamp(rawDb, -gainLim, gainLim).toFixed(1);
            }
          }
          eqDragState = { mode: 'move', nodeId: hit.id, pointerType: e.pointerType };
          syncProQControls(root, score);
          syncInlineMixBadges(root, score);
          commit(false, false);
          drawProQCanvas(cnv, curEq, eng.LiveMixBus.getTelemetry());
        };

        const applyQDelta = (clientX, clientY) => {
          if (hit.kind !== 'band') return;
          const curEq = getEq();
          const b = curEq.bands[hit.idx];
          curEq.enabled = true;
          b.enabled = true;
          const deltaPx = (qAnchorY - clientY) + (clientX - qAnchorX) * 0.65;
          b.q = +clamp(qAnchorVal * Math.pow(2, deltaPx / 95), 0.35, 18.0).toFixed(2);
          eqDragState = { mode: 'q', nodeId: hit.id, pointerType: e.pointerType };
          syncProQControls(root, score);
          syncInlineMixBadges(root, score);
          commit(false, false);
          drawProQCanvas(cnv, curEq, eng.LiveMixBus.getTelemetry());
        };

        if (dragMode === 'q') {
          eqDragState = { mode: 'q', nodeId: hit.id, pointerType: e.pointerType };
          drawProQCanvas(cnv, eq, eng.LiveMixBus.getTelemetry());
        } else if (isTouch) {
          // Touch: hold still 360ms to open node shape/slope/notch popover; moving >=6px drags smoothly; 2-finger pinch adjusts Q
          eqDragState = { mode: 'move', nodeId: hit.id, pointerType: 'touch' };
          drawProQCanvas(cnv, eq, eng.LiveMixBus.getTelemetry());
          longPressTimer = window.setTimeout(() => {
            longPressTimer = 0;
            if (moveStarted || isPinching) return;
            longPressHandled = true;
            const r = cnv.getBoundingClientRect();
            const xPct = clamp(((startX - r.left) / Math.max(40, r.width)) * 100, 14, 86);
            const yPct = clamp(((startY - r.top) / Math.max(40, r.height)) * 100, 12, 74);
            activeProQPopover = { nodeId: hit.id, xPct, yPct };
            try { navigator.vibrate?.(14); } catch (_) {}
            cleanup(true);
            commit(true, false);
          }, 360);
        } else {
          moveStarted = true;
          applyMovePos(e.clientX, e.clientY);
        }

        const onMove = (me) => {
          if (me.pointerId !== pid) return;
          if (isPinching || longPressHandled) return;
          const dist = Math.hypot(me.clientX - startX, me.clientY - startY);
          if (dist > maxMoveDist) maxMoveDist = dist;
          if (dragMode === 'q') {
            if (maxMoveDist >= 4) applyQDelta(me.clientX, me.clientY);
            return;
          }
          if (isTouch && !moveStarted) {
            if (dist < 6) return;
            moveStarted = true;
            touchMoveCommitted = true;
            if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = 0; }
          }
          applyMovePos(me.clientX, me.clientY);
        };

        let ended = false;
        const cleanup = (cancelled = false) => {
          if (ended) return;
          ended = true;
          if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = 0; }
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onCancel);
          cnv.removeEventListener('lostpointercapture', onCancel);
          if (cancelActiveDrag === onCancel) cancelActiveDrag = null;
          safeReleasePointerCapture(cnv, pid);
          eqDragState = null;

          if (!cancelled && isRightBtn && maxMoveDist < 5) {
            const r = cnv.getBoundingClientRect();
            const xPct = clamp(((startX - r.left) / Math.max(40, r.width)) * 100, 14, 86);
            const yPct = clamp(((startY - r.top) / Math.max(40, r.height)) * 100, 12, 74);
            activeProQPopover = { nodeId: hit.id, xPct, yPct };
            commit(true, false);
            return;
          }
          const prevWasCut = prevSelectedNode === 'hpf' || prevSelectedNode === 'lpf';
          const nextIsCut = eqSelectedNode === 'hpf' || eqSelectedNode === 'lpf';
          syncProQControls(root, score);
          syncInlineMixBadges(root, score);
          commit(!cancelled && prevWasCut !== nextIsCut, true);
          drawProQCanvas(cnv, getEq(), eng.LiveMixBus.getTelemetry());
        };
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          cleanup(false);
        };
        const onCancel = (ce) => {
          if (ce && ce.pointerId !== undefined && ce.pointerId !== pid) return;
          cleanup(true);
        };
        cancelActiveDrag = onCancel;

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onCancel);
        cnv.addEventListener('lostpointercapture', onCancel);
      });

      cnv.addEventListener('pointermove', (e) => {
        if (eqDragState) return;
        const rect = cnv.getBoundingClientRect();
        const hit = hitNode(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height, e.pointerType, false);
        const nextHov = hit ? hit.id : null;
        if (nextHov !== eqHoverNode) {
          eqHoverNode = nextHov;
          cnv.style.cursor = nextHov ? 'grab' : 'crosshair';
          drawProQCanvas(cnv, getEq(), eng.LiveMixBus.getTelemetry());
        }
      });

      cnv.addEventListener('wheel', (e) => {
        const eq = getEq();
        const rect = cnv.getBoundingClientRect();
        const hov = hitNode(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height, 'mouse', false);
        if (hov) eqSelectedNode = hov.id;
        const b = eq.bands.find((x) => x.id === eqSelectedNode);
        e.preventDefault();
        e.stopPropagation();
        eq.enabled = true;
        if (b) {
          b.enabled = true;
          const factor = e.deltaY < 0 ? 1.12 : (1 / 1.12);
          b.q = +clamp(b.q * factor, 0.35, 18.0).toFixed(2);
          eqWheelQUntil = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 700;
        } else if (eqSelectedNode === 'hpf') {
          eq.hpf.enabled = true;
          if (e.shiftKey) {
            const slopes = eng.PROQ_SLOPES || [6, 12, 18, 24, 36, 48];
            const ci = Math.max(0, slopes.indexOf(Number(eq.hpf.slope) || 24));
            eq.hpf.slope = slopes[clamp(ci + (e.deltaY < 0 ? 1 : -1), 0, slopes.length - 1)];
          } else {
            eq.hpf.freqHz = Math.round(clamp(eq.hpf.freqHz + (e.deltaY < 0 ? 5 : -5), 20, 400));
          }
        } else if (eqSelectedNode === 'lpf') {
          eq.lpf.enabled = true;
          if (e.shiftKey) {
            const slopes = eng.PROQ_SLOPES || [6, 12, 18, 24, 36, 48];
            const ci = Math.max(0, slopes.indexOf(Number(eq.lpf.slope) || 24));
            eq.lpf.slope = slopes[clamp(ci + (e.deltaY < 0 ? 1 : -1), 0, slopes.length - 1)];
          } else {
            eq.lpf.freqHz = Math.round(clamp(eq.lpf.freqHz + (e.deltaY < 0 ? 250 : -250), 1800, 20000) / 50) * 50;
          }
        }
        syncProQControls(root, score);
        syncInlineMixBadges(root, score);
        commit(false, true);
        drawProQCanvas(cnv, eq, eng.LiveMixBus.getTelemetry());
      }, { passive: false });

      cnv.addEventListener('dblclick', (e) => {
        const eq = getEq();
        const rect = cnv.getBoundingClientRect();
        const hit = hitNode(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height, 'mouse', false);
        if (!hit) return;
        eqSelectedNode = hit.id;
        if (hit.kind === 'hpf') eq.hpf.enabled = !eq.hpf.enabled;
        else if (hit.kind === 'lpf') eq.lpf.enabled = !eq.lpf.enabled;
        else {
          eq.bands[hit.idx].gainDb = 0;
          eq.bands[hit.idx].q = 1.0;
          eq.bands[hit.idx].enabled = true;
        }
        syncProQControls(root, score);
        syncInlineMixBadges(root, score);
        commit(false, true);
        drawProQCanvas(cnv, eq, eng.LiveMixBus.getTelemetry());
      });
      drawProQCanvas(cnv, getEq(), eng.LiveMixBus.getTelemetry());
    } else if (modId === 'tone_eq') {
      const cnv = root.querySelector('#osfDawToneCanvas');
      if (!cnv) return;
      const getTq = () => getChannel().tone_eq;
      const syncToneUI = (tq) => {
        const setP = (id, outId, v) => {
          const sl = root.querySelector(id), o = root.querySelector(outId);
          if (sl) sl.value = Number(v).toFixed(1);
          if (o) o.textContent = `${v >= 0 ? '+' : ''}${Number(v).toFixed(1)} dB`;
        };
        setP('#osfToneWarm', '#osfToneWarmOut', tq.warmthDb);
        setP('#osfToneBody', '#osfToneBodyOut', tq.bodyDb);
        setP('#osfToneAir', '#osfToneAirOut', tq.airDb);
      };
      cnv.addEventListener('contextmenu', (e) => e.preventDefault());
      cnv.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        const r0 = cnv.getBoundingClientRect();
        const normX = clamp((e.clientX - r0.left) / Math.max(40, r0.width), 0, 1);
        const field = normX < 0.34 ? 'warmthDb' : (normX < 0.67 ? 'bodyDb' : 'airDb');
        const pid = e.pointerId;
        safeSetPointerCapture(cnv, pid);
        const applyPos = (clientY) => {
          const tq = getTq();
          const r = cnv.getBoundingClientRect();
          const rawDb = ((r.top + r.height * 0.5 - clientY) / Math.max(24, r.height * 0.38)) * 6;
          tq.enabled = true;
          tq[field] = +clamp(rawDb, -6, 6).toFixed(1);
          syncToneUI(tq);
          syncInlineMixBadges(root, score);
          commit(false, false);
          drawToneEqCanvas(cnv, tq);
        };
        applyPos(e.clientY);
        const onMove = (me) => { if (me.pointerId === pid) applyPos(me.clientY); };
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          cnv.removeEventListener('lostpointercapture', onUp);
          safeReleasePointerCapture(cnv, pid);
          commit(false, true);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        cnv.addEventListener('lostpointercapture', onUp);
      });
      cnv.addEventListener('dblclick', () => {
        const tq = getTq();
        tq.warmthDb = 0; tq.bodyDb = 0; tq.airDb = 0;
        syncToneUI(tq);
        commit(false, true);
        drawToneEqCanvas(cnv, tq);
      });
      drawToneEqCanvas(cnv, getTq());
    } else if (modId === 'transient') {
      const cnv = root.querySelector('#osfDawTransCanvas');
      if (!cnv) return;
      const getTr = () => getChannel().transient;
      const syncTrUI = (tr) => {
        const sa = root.querySelector('#osfTransAtk'), oa = root.querySelector('#osfTransAtkOut');
        const ss = root.querySelector('#osfTransSus'), os = root.querySelector('#osfTransSusOut');
        if (sa) sa.value = String(tr.attack);
        if (oa) oa.textContent = `${tr.attack >= 0 ? '+' : ''}${tr.attack}%`;
        if (ss) ss.value = String(tr.sustain);
        if (os) os.textContent = `${tr.sustain >= 0 ? '+' : ''}${tr.sustain}%`;
      };
      cnv.addEventListener('contextmenu', (e) => e.preventDefault());
      cnv.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        const r0 = cnv.getBoundingClientRect();
        const field = (e.clientX - r0.left) < r0.width * 0.45 ? 'attack' : 'sustain';
        const pid = e.pointerId;
        safeSetPointerCapture(cnv, pid);
        const applyPos = (clientY) => {
          const tr = getTr();
          const r = cnv.getBoundingClientRect();
          const val = Math.round(clamp(((r.top + r.height * 0.5 - clientY) / Math.max(24, r.height * 0.42)) * 100, -100, 100));
          tr.enabled = true;
          tr[field] = val;
          syncTrUI(tr);
          syncInlineMixBadges(root, score);
          commit(false, false);
          drawTransientCanvas(cnv, tr);
        };
        applyPos(e.clientY);
        const onMove = (me) => { if (me.pointerId === pid) applyPos(me.clientY); };
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          cnv.removeEventListener('lostpointercapture', onUp);
          safeReleasePointerCapture(cnv, pid);
          commit(false, true);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        cnv.addEventListener('lostpointercapture', onUp);
      });
      cnv.addEventListener('dblclick', () => {
        const tr = getTr();
        tr.attack = 0; tr.sustain = 0;
        syncTrUI(tr);
        commit(false, true);
        drawTransientCanvas(cnv, tr);
      });
      drawTransientCanvas(cnv, getTr());
    } else if (modId === 'exciter') {
      const cnv = root.querySelector('#osfDawExcCanvas');
      if (!cnv) return;
      const getEx = () => getChannel().exciter;
      const syncExUI = (ex) => {
        const sd = root.querySelector('#osfExcDrive'), od = root.querySelector('#osfExcDriveOut');
        const sm = root.querySelector('#osfExcMix'), om = root.querySelector('#osfExcMixOut');
        if (sd) sd.value = String(ex.drive);
        if (od) od.textContent = `${ex.drive}%`;
        if (sm) sm.value = String(ex.mix);
        if (om) om.textContent = `${ex.mix}%`;
      };
      cnv.addEventListener('contextmenu', (e) => e.preventDefault());
      cnv.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        const pid = e.pointerId;
        safeSetPointerCapture(cnv, pid);
        const applyPos = (clientX, clientY) => {
          const ex = getEx();
          const r = cnv.getBoundingClientRect();
          ex.enabled = true;
          ex.drive = Math.round(clamp((clientX - r.left - 18) / Math.max(40, r.width - 36), 0, 1) * 100);
          ex.mix = Math.round(clamp(1 - (clientY - r.top - 16) / Math.max(36, r.height - 32), 0, 1) * 100);
          syncExUI(ex);
          syncInlineMixBadges(root, score);
          commit(false, false);
          drawExciterCanvas(cnv, ex);
        };
        applyPos(e.clientX, e.clientY);
        const onMove = (me) => { if (me.pointerId === pid) applyPos(me.clientX, me.clientY); };
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          cnv.removeEventListener('lostpointercapture', onUp);
          safeReleasePointerCapture(cnv, pid);
          commit(false, true);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        cnv.addEventListener('lostpointercapture', onUp);
      });
      drawExciterCanvas(cnv, getEx());
    } else if (modId === 'chorus') {
      const cnv = root.querySelector('#osfDawChoCanvas');
      if (!cnv) return;
      const getCh = () => getChannel().chorus;
      const syncChUI = (ch) => {
        const sd = root.querySelector('#osfChoDepth'), od = root.querySelector('#osfChoDepthOut');
        const sw = root.querySelector('#osfChoWidth'), ow = root.querySelector('#osfChoWidthOut');
        if (sd) sd.value = String(ch.depth);
        if (od) od.textContent = `${ch.depth}%`;
        if (sw) sw.value = String(ch.width);
        if (ow) ow.textContent = `${ch.width}%`;
      };
      cnv.addEventListener('contextmenu', (e) => e.preventDefault());
      cnv.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        const pid = e.pointerId;
        safeSetPointerCapture(cnv, pid);
        const applyPos = (clientX, clientY) => {
          const ch = getCh();
          const r = cnv.getBoundingClientRect();
          ch.enabled = true;
          ch.width = Math.round(clamp((clientX - r.left - 18) / Math.max(40, r.width - 36), 0, 1) * 100) * 2;
          ch.depth = Math.round(clamp(1 - (clientY - r.top - 16) / Math.max(36, r.height - 32), 0, 1) * 100);
          syncChUI(ch);
          syncInlineMixBadges(root, score);
          commit(false, false);
          drawChorusCanvas(cnv, ch);
        };
        applyPos(e.clientX, e.clientY);
        const onMove = (me) => { if (me.pointerId === pid) applyPos(me.clientX, me.clientY); };
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          cnv.removeEventListener('lostpointercapture', onUp);
          safeReleasePointerCapture(cnv, pid);
          commit(false, true);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        cnv.addEventListener('lostpointercapture', onUp);
      });
      drawChorusCanvas(cnv, getCh());
    } else if (modId === 'trackspacer') {
      const cnv = root.querySelector('#osfDawTsCanvas');
      if (!cnv) return;
      const padL = 34, padR = 14, padT = 14, padB = 22;
      const getTs = () => getChannel().trackspacer;
      cnv.addEventListener('contextmenu', (e) => e.preventDefault());
      cnv.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        const ts = getTs();
        const rect = cnv.getBoundingClientRect();
        const plotW = Math.max(40, rect.width - padL - padR);
        const mx = e.clientX - rect.left;
        const lowX = freqToX(ts.lowHz, padL, plotW);
        const highX = freqToX(ts.highHz, padL, plotW);
        const tol = e.pointerType === 'touch' ? 30 : 18;
        let mode = 'depth';
        if (Math.abs(mx - lowX) < tol) mode = 'low';
        else if (Math.abs(mx - highX) < tol) mode = 'high';
        ts.enabled = true;
        ts.focus = 'range';
        const pid = e.pointerId;
        safeSetPointerCapture(cnv, pid);
        const applyPos = (clientX, clientY) => {
          const curTs = getTs();
          const r = cnv.getBoundingClientRect();
          const pW = Math.max(40, r.width - padL - padR), pH = Math.max(40, r.height - padT - padB);
          if (mode === 'low') {
            curTs.lowHz = Math.round(clamp(xToFreq(clientX - r.left, padL, pW), 40, curTs.highHz - 140));
          } else if (mode === 'high') {
            curTs.highHz = Math.round(clamp(xToFreq(clientX - r.left, padL, pW), curTs.lowHz + 140, 18000));
          } else {
            curTs.depth = Math.round(clamp(((clientY - r.top - padT) / pH) * 100, 0, 100));
            const sl = root.querySelector('#osfTsDepthSlider');
            const out = root.querySelector('#osfTsDepthOut');
            if (sl) sl.value = String(curTs.depth);
            if (out) out.textContent = `${curTs.depth}%`;
          }
          syncInlineMixBadges(root, score);
          commit(false, false);
          drawTrackspacerDetailCanvas(cnv, curTs, getCfg(), eng.LiveMixBus.getTelemetry());
        };
        applyPos(e.clientX, e.clientY);
        const onMove = (me) => {
          if (me.pointerId !== pid) return;
          applyPos(me.clientX, me.clientY);
        };
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          cnv.removeEventListener('lostpointercapture', onUp);
          safeReleasePointerCapture(cnv, pid);
          syncInlineMixBadges(root, score);
          commit(false, true);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        cnv.addEventListener('lostpointercapture', onUp);
      });
      cnv.addEventListener('wheel', (e) => {
        e.preventDefault();
        const curTs = getTs();
        curTs.enabled = true;
        curTs.depth = Math.round(clamp(curTs.depth + (e.deltaY < 0 ? 4 : -4), 0, 100));
        const sl = root.querySelector('#osfTsDepthSlider');
        const out = root.querySelector('#osfTsDepthOut');
        if (sl) sl.value = String(curTs.depth);
        if (out) out.textContent = `${curTs.depth}%`;
        syncInlineMixBadges(root, score);
        commit(false, true);
        drawTrackspacerDetailCanvas(cnv, curTs, getCfg(), eng.LiveMixBus.getTelemetry());
      }, { passive: false });
      cnv.addEventListener('dblclick', () => {
        const curTs = getTs();
        curTs.lowHz = 180;
        curTs.highHz = 6500;
        curTs.depth = 45;
        const sl = root.querySelector('#osfTsDepthSlider');
        const out = root.querySelector('#osfTsDepthOut');
        if (sl) sl.value = '45';
        if (out) out.textContent = '45%';
        commit(false, true);
        drawTrackspacerDetailCanvas(cnv, curTs, getCfg(), eng.LiveMixBus.getTelemetry());
      });
      drawTrackspacerDetailCanvas(cnv, getTs(), getCfg(), eng.LiveMixBus.getTelemetry());
    } else if (modId === 'denoise') {
      const cnv = root.querySelector('#osfDawDnCanvas');
      if (!cnv) return;
      const getDn = () => getChannel().denoise;
      cnv.addEventListener('contextmenu', (e) => e.preventDefault());
      cnv.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.button !== 2) return;
        e.preventDefault();
        const isAmtMode = e.button === 2;
        const dn = getDn();
        dn.enabled = true;
        if (!isAmtMode) dn.gateEnabled = true;
        const gateChk = root.querySelector('#osfDnGateChk');
        if (gateChk && dn.gateEnabled) gateChk.checked = true;
        const pid = e.pointerId;
        safeSetPointerCapture(cnv, pid);
        const applyPos = (clientX, clientY) => {
          const curDn = getDn();
          const r = cnv.getBoundingClientRect();
          if (isAmtMode) {
            const normX = clamp((clientX - r.left - 36) / Math.max(60, r.width - 50), 0, 1);
            curDn.amount = Math.round(normX * 100);
            const sl = root.querySelector('#osfDnAmt');
            const out = root.querySelector('#osfDnAmtOut');
            if (sl) sl.value = String(curDn.amount);
            if (out) out.textContent = `${curDn.amount}%`;
          } else {
            const norm = clamp((clientY - r.top - 14) / Math.max(40, r.height - 34), 0, 1);
            curDn.gateThresholdDb = Math.round(clamp(-norm * 72, -72, -12));
            const sl = root.querySelector('#osfDnThresh');
            const out = root.querySelector('#osfDnThreshOut');
            if (sl) sl.value = String(curDn.gateThresholdDb);
            if (out) out.textContent = `${curDn.gateThresholdDb} dB`;
          }
          syncInlineMixBadges(root, score);
          commit(false, false);
          drawDenoiseCanvas(cnv, curDn, eng.LiveMixBus.getTelemetry(), tid);
        };
        applyPos(e.clientX, e.clientY);
        const onMove = (me) => {
          if (me.pointerId !== pid) return;
          applyPos(me.clientX, me.clientY);
        };
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          cnv.removeEventListener('lostpointercapture', onUp);
          safeReleasePointerCapture(cnv, pid);
          syncInlineMixBadges(root, score);
          commit(false, true);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        cnv.addEventListener('lostpointercapture', onUp);
      });
      cnv.addEventListener('wheel', (e) => {
        e.preventDefault();
        const curDn = getDn();
        curDn.enabled = true;
        curDn.gateEnabled = true;
        curDn.gateThresholdDb = Math.round(clamp(curDn.gateThresholdDb + (e.deltaY < 0 ? 2 : -2), -72, -12));
        const sl = root.querySelector('#osfDnThresh');
        const out = root.querySelector('#osfDnThreshOut');
        if (sl) sl.value = String(curDn.gateThresholdDb);
        if (out) out.textContent = `${curDn.gateThresholdDb} dB`;
        syncInlineMixBadges(root, score);
        commit(false, true);
        drawDenoiseCanvas(cnv, curDn, eng.LiveMixBus.getTelemetry(), tid);
      }, { passive: false });
      drawDenoiseCanvas(cnv, getDn(), eng.LiveMixBus.getTelemetry(), tid);
    } else if (modId === 'comp') {
      const cnv = root.querySelector('#osfDawCompCanvas');
      if (!cnv) return;
      const getCp = () => getChannel().comp;
      cnv.addEventListener('contextmenu', (e) => e.preventDefault());
      cnv.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        getCp().enabled = true;
        const pid = e.pointerId;
        safeSetPointerCapture(cnv, pid);
        const applyPos = (clientX) => {
          const curCp = getCp();
          const r = cnv.getBoundingClientRect();
          const plotW = Math.max(80, r.width - 106);
          const ratio = clamp(1 - (clientX - r.left - 36) / plotW, 0, 1);
          curCp.amount = Math.round(ratio * 100);
          const sl = root.querySelector('#osfCompAmt');
          const out = root.querySelector('#osfCompAmtOut');
          if (sl) sl.value = String(curCp.amount);
          if (out) out.textContent = `${curCp.amount}%`;
          syncInlineMixBadges(root, score);
          commit(false, false);
          drawCompCanvas(cnv, curCp, eng.LiveMixBus.getTelemetry(), tid);
        };
        applyPos(e.clientX);
        const onMove = (me) => {
          if (me.pointerId !== pid) return;
          applyPos(me.clientX);
        };
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          cnv.removeEventListener('lostpointercapture', onUp);
          safeReleasePointerCapture(cnv, pid);
          syncInlineMixBadges(root, score);
          commit(false, true);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        cnv.addEventListener('lostpointercapture', onUp);
      });
      cnv.addEventListener('wheel', (e) => {
        e.preventDefault();
        const curCp = getCp();
        curCp.enabled = true;
        curCp.amount = Math.round(clamp(curCp.amount + (e.deltaY < 0 ? 4 : -4), 0, 100));
        const sl = root.querySelector('#osfCompAmt');
        const out = root.querySelector('#osfCompAmtOut');
        if (sl) sl.value = String(curCp.amount);
        if (out) out.textContent = `${curCp.amount}%`;
        syncInlineMixBadges(root, score);
        commit(false, true);
        drawCompCanvas(cnv, curCp, eng.LiveMixBus.getTelemetry(), tid);
      }, { passive: false });
      drawCompCanvas(cnv, getCp(), eng.LiveMixBus.getTelemetry(), tid);
    } else if (modId === 'reverb') {
      const cnv = root.querySelector('#osfDawRevCanvas');
      if (!cnv) return;
      const getRv = () => getChannel().reverb;
      cnv.addEventListener('contextmenu', (e) => e.preventDefault());
      cnv.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        const rv = getRv();
        rv.enabled = true;
        if (rv.preset === 'off') rv.preset = 'studio_room';
        const pid = e.pointerId;
        safeSetPointerCapture(cnv, pid);
        const applyPos = (clientX, clientY) => {
          const curRv = getRv();
          const r = cnv.getBoundingClientRect();
          const tx = clamp((clientX - r.left - 28) / Math.max(60, r.width - 44), 0, 1);
          const ty = clamp(1 - (clientY - r.top - 16) / Math.max(40, r.height - 38), 0, 1);
          curRv.decay = +(0.35 + tx * 2.85).toFixed(2);
          curRv.mix = +(ty * 0.65).toFixed(2);
          const sm = root.querySelector('#osfRevMix'), om = root.querySelector('#osfRevMixOut');
          const sd = root.querySelector('#osfRevDecay'), od = root.querySelector('#osfRevDecayOut');
          if (sm) sm.value = String(Math.round(curRv.mix * 100));
          if (om) om.textContent = `${Math.round(curRv.mix * 100)}%`;
          if (sd) sd.value = curRv.decay.toFixed(2);
          if (od) od.textContent = `${curRv.decay.toFixed(1)}s`;
          syncInlineMixBadges(root, score);
          commit(false, false);
          drawReverbCanvas(cnv, curRv);
        };
        applyPos(e.clientX, e.clientY);
        const onMove = (me) => {
          if (me.pointerId !== pid) return;
          applyPos(me.clientX, me.clientY);
        };
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          cnv.removeEventListener('lostpointercapture', onUp);
          safeReleasePointerCapture(cnv, pid);
          syncInlineMixBadges(root, score);
          commit(false, true);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        cnv.addEventListener('lostpointercapture', onUp);
      });
      cnv.addEventListener('wheel', (e) => {
        e.preventDefault();
        const curRv = getRv();
        curRv.enabled = true;
        if (curRv.preset === 'off') curRv.preset = 'studio_room';
        curRv.mix = +clamp(curRv.mix + (e.deltaY < 0 ? 0.03 : -0.03), 0, 0.65).toFixed(2);
        const sm = root.querySelector('#osfRevMix'), om = root.querySelector('#osfRevMixOut');
        if (sm) sm.value = String(Math.round(curRv.mix * 100));
        if (om) om.textContent = `${Math.round(curRv.mix * 100)}%`;
        syncInlineMixBadges(root, score);
        commit(false, true);
        drawReverbCanvas(cnv, curRv);
      }, { passive: false });
      drawReverbCanvas(cnv, getRv());
    } else if (modId === 'delay') {
      const cnv = root.querySelector('#osfDawDelCanvas');
      if (!cnv) return;
      const getDl = () => getChannel().delay;
      cnv.addEventListener('contextmenu', (e) => e.preventDefault());
      cnv.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        e.preventDefault();
        getDl().enabled = true;
        const pid = e.pointerId;
        safeSetPointerCapture(cnv, pid);
        const applyPos = (clientX, clientY) => {
          const curDl = getDl();
          const r = cnv.getBoundingClientRect();
          const tx = clamp((clientX - r.left - 28) / Math.max(60, r.width - 44), 0, 1);
          const ty = clamp(1 - (clientY - r.top - 16) / Math.max(40, r.height - 38), 0, 1);
          curDl.feedback = +(tx * 0.78).toFixed(2);
          curDl.mix = +(ty * 0.65).toFixed(2);
          const sm = root.querySelector('#osfDelMix'), om = root.querySelector('#osfDelMixOut');
          const sf = root.querySelector('#osfDelFb'), of = root.querySelector('#osfDelFbOut');
          if (sm) sm.value = String(Math.round(curDl.mix * 100));
          if (om) om.textContent = `${Math.round(curDl.mix * 100)}%`;
          if (sf) sf.value = String(Math.round(curDl.feedback * 100));
          if (of) of.textContent = `${Math.round(curDl.feedback * 100)}%`;
          syncInlineMixBadges(root, score);
          commit(false, false);
          drawDelayCanvas(cnv, curDl, bpm);
        };
        applyPos(e.clientX, e.clientY);
        const onMove = (me) => {
          if (me.pointerId !== pid) return;
          applyPos(me.clientX, me.clientY);
        };
        const onUp = (ue) => {
          if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          cnv.removeEventListener('lostpointercapture', onUp);
          safeReleasePointerCapture(cnv, pid);
          syncInlineMixBadges(root, score);
          commit(false, true);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        cnv.addEventListener('lostpointercapture', onUp);
      });
      cnv.addEventListener('wheel', (e) => {
        e.preventDefault();
        const curDl = getDl();
        curDl.enabled = true;
        curDl.mix = +clamp(curDl.mix + (e.deltaY < 0 ? 0.03 : -0.03), 0, 0.65).toFixed(2);
        const sm = root.querySelector('#osfDelMix'), om = root.querySelector('#osfDelMixOut');
        if (sm) sm.value = String(Math.round(curDl.mix * 100));
        if (om) om.textContent = `${Math.round(curDl.mix * 100)}%`;
        syncInlineMixBadges(root, score);
        commit(false, true);
        drawDelayCanvas(cnv, curDl, bpm);
      }, { passive: false });
      drawDelayCanvas(cnv, getDl(), bpm);
    }
  }

  let wakeMeters = null;
  function startLiveMeters(root, score) {
    stopMeters();
    const eng = globalScope.MixMasterEngine;
    if (!eng || !root) return;
    let lastPaint = -Infinity;
    const tick = (now) => {
      meterRaf = 0;
      if (!activeHost || !document.contains(root) || window.WorkbenchShell?.getActiveStep?.() !== 'mix') {
        return;
      }
      const playing = typeof state !== 'undefined' && state.isPlaying;
      if (playing && now - lastPaint < 32) {
        wakeMeters();
        return;
      }
      lastPaint = now;
      const cfg = eng.ensureScoreMixConfig(score);
      const sync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(score) : { mix: {} };
      const tel = eng.LiveMixBus.getTelemetry();

      root.querySelectorAll('[data-vmeter-track]').forEach((cnv) => {
        const tid = cnv.dataset.vmeterTrack;
        if (tid === 'master') {
          drawVerticalStereoMeter(cnv, playing ? tel.peakL : 0, playing ? tel.peakR : 0, false);
        } else {
          const tTel = tel.tracks?.[tid] || { peakL: 0, peakR: 0 };
          const muted = Boolean(sync.mix[`${tid}Muted`]);
          drawVerticalStereoMeter(cnv, playing ? tTel.peakL : 0, playing ? tTel.peakR : 0, muted);
        }
      });

      const lufsMini = root.querySelector('#osfDawLufsMini');
      if (lufsMini) {
        lufsMini.textContent = playing && tel.lufsApprox > -55 ? `${tel.lufsApprox.toFixed(1)} LUFS` : '待机';
      }
      const lufsHead = root.querySelector('#osfDawHeadLufs');
      if (lufsHead) {
        lufsHead.textContent = playing && tel.lufsApprox > -55 ? `${tel.lufsApprox.toFixed(1)} LUFS` : (cfg.master.lufsAlign !== false ? '-14 LUFS 限幅' : '原声响度');
      }

      const curSec = typeof state !== 'undefined' ? (Number(state.currentTimeSec) || 0) : 0;
      const timeEl = root.querySelector('#osfDawTimeReadout');
      if (timeEl) {
        const bar = locateMeasureAtTotalBeats(score, Math.max(0, curSec) / getSecPerBeat(score)).barIdx + 1;
        timeEl.textContent = `${fmtTime(curSec)} · M${bar}`;
      }
      const playBtn = root.querySelector('#osfDawPlayBtn');
      if (playBtn && typeof state !== 'undefined') {
        const want = state.isPlaying ? '⏸ 暂停' : '▶ 播放';
        if (playBtn.textContent !== want) playBtn.textContent = want;
      }

      const sub = cfg.activeSubview;
      if (sub === 'tracks') {
        const miniTs = root.querySelector('#osfMixMiniTsCnv');
        if (miniTs) drawMiniTrackspacerCanvas(miniTs, cfg, tel);
        root.querySelectorAll('[data-lane-cnv]').forEach((cnv) => {
          drawTimelineLaneCanvas(cnv, cnv.dataset.laneCnv, score, cfg, sync, curSec);
        });
      } else if (sub === 'detail') {
        const mod = cfg.activePlugin || 'hpf_eq';
        const tid = mod === 'trackspacer' ? cfg.duckTargetTrack : cfg.selectedTrack;
        const tc = eng.getChannelConfig(cfg, tid);
        if (mod === 'hpf_eq') {
          const cnv = root.querySelector('#osfDawProQCanvas');
          if (cnv) drawProQCanvas(cnv, tc.hpf_eq, tel);
        } else if (mod === 'trackspacer') {
          const cnv = root.querySelector('#osfDawTsCanvas');
          if (cnv) drawTrackspacerDetailCanvas(cnv, tc.trackspacer, cfg, tel);
        } else if (mod === 'denoise') {
          const cnv = root.querySelector('#osfDawDnCanvas');
          if (cnv) drawDenoiseCanvas(cnv, tc.denoise, tel, tid);
        } else if (mod === 'comp') {
          const cnv = root.querySelector('#osfDawCompCanvas');
          if (cnv) drawCompCanvas(cnv, tc.comp, tel, tid);
        }
      }
      if (playing) wakeMeters();
    };
    wakeMeters = () => { if (!meterRaf && root.isConnected) meterRaf = requestAnimationFrame(tick); };
    wakeMeters();
  }

  // =========================================================================
  // Main Step 5 Renderer
  // =========================================================================
  function openRangePopover(input, anchorX, anchorY) {
    dismissRangePopover();
    if (!input || input.disabled) return;
    const min = Number(input.min);
    const max = Number(input.max);
    const step = Number(input.step) || 1;
    const defVal = input.dataset.defaultVal !== undefined
      ? Number(input.dataset.defaultVal)
      : (min <= 0 && max >= 0 ? 0 : +((min + max) * 0.5).toFixed(2));
    const prevLbl = input.previousElementSibling?.classList?.contains('osf-daw-lbl')
      ? input.previousElementSibling.textContent.trim()
      : (input.title || '精确微调');

    const pop = document.createElement('div');
    pop.className = 'osf-range-popover';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', `${prevLbl} 精确微调`);
    pop.innerHTML = `
      <div class="osf-rp-head">
        <strong>${esc(prevLbl)}</strong>
        <button type="button" class="osf-rp-x" aria-label="关闭">×</button>
      </div>
      <div class="osf-rp-row">
        <button type="button" class="osf-rp-step" data-rp-dir="-1">−</button>
        <input type="number" class="osf-rp-num" min="${min}" max="${max}" step="${step}" value="${input.value}">
        <button type="button" class="osf-rp-step" data-rp-dir="1">+</button>
      </div>
      <div class="osf-rp-foot">
        <span class="osf-rp-tip">右键拖=细调 · 双击=复位</span>
        <button type="button" class="osf-rp-reset">复位</button>
      </div>
    `;
    document.body.appendChild(pop);
    activeRangePopoverEl = pop;

    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const pw = pop.offsetWidth || 216;
    const ph = pop.offsetHeight || 112;
    const left = clamp(anchorX - pw * 0.5, 10, Math.max(10, vw - pw - 10));
    const top = anchorY > ph + 24 ? (anchorY - ph - 12) : clamp(anchorY + 14, 10, Math.max(10, vh - ph - 10));
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;

    const numEl = pop.querySelector('.osf-rp-num');
    const applyVal = (v, fireChange = true) => {
      const nv = clamp(Number(v), min, max);
      const decimals = String(step).includes('.') ? String(step).split('.')[1].length : 0;
      const fmt = decimals > 0 ? nv.toFixed(decimals) : String(Math.round(nv));
      input.value = fmt;
      if (numEl) numEl.value = fmt;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      if (fireChange) input.dispatchEvent(new Event('change', { bubbles: true }));
    };

    numEl?.addEventListener('input', () => {
      if (numEl.value !== '' && !Number.isNaN(Number(numEl.value))) applyVal(Number(numEl.value), false);
    });
    numEl?.addEventListener('change', () => {
      if (numEl.value !== '' && !Number.isNaN(Number(numEl.value))) applyVal(Number(numEl.value), true);
    });
    pop.querySelectorAll('[data-rp-dir]').forEach((b) => {
      b.onclick = () => {
        const dir = Number(b.dataset.rpDir) || 0;
        applyVal((Number(input.value) || 0) + dir * step, true);
      };
    });
    pop.querySelector('.osf-rp-reset')?.addEventListener('click', () => applyVal(defVal, true));
    pop.querySelector('.osf-rp-x')?.addEventListener('click', dismissRangePopover);

    const onOutside = (ev) => {
      if (!activeRangePopoverEl) {
        window.removeEventListener('pointerdown', onOutside, true);
        window.removeEventListener('keydown', onKey, true);
        return;
      }
      if (!activeRangePopoverEl.contains(ev.target)) {
        dismissRangePopover();
        window.removeEventListener('pointerdown', onOutside, true);
        window.removeEventListener('keydown', onKey, true);
      }
    };
    const onKey = (ev) => {
      if (ev.key === 'Escape') {
        dismissRangePopover();
        window.removeEventListener('pointerdown', onOutside, true);
        window.removeEventListener('keydown', onKey, true);
      }
    };
    window.setTimeout(() => {
      window.addEventListener('pointerdown', onOutside, true);
      window.addEventListener('keydown', onKey, true);
    }, 20);
  }

  function bindSmartMixRanges(root) {
    if (!root) return;
    root.querySelectorAll('input[type="range"]').forEach((input) => {
      if (input.dataset.smartBound) return;
      input.dataset.smartBound = '1';
      const min = Number(input.min);
      const max = Number(input.max);
      const step = Number(input.step) || 1;
      const defVal = input.dataset.defaultVal !== undefined
        ? Number(input.dataset.defaultVal)
        : (min <= 0 && max >= 0 ? 0 : +((min + max) * 0.5).toFixed(2));
      if (!input.title) input.title = '滚轮微调 · 右键拖拽细调 · 右键点击/长按输数值 · 双击复位';

      const pushVal = (v, fireChange = false) => {
        const nv = clamp(v, min, max);
        const decimals = String(step).includes('.') ? String(step).split('.')[1].length : 0;
        const snapped = Math.round((nv - min) / step) * step + min;
        input.value = decimals > 0 ? clamp(snapped, min, max).toFixed(decimals) : String(Math.round(clamp(snapped, min, max)));
        input.dispatchEvent(new Event('input', { bubbles: true }));
        if (fireChange) input.dispatchEvent(new Event('change', { bubbles: true }));
      };
      let rightHandledAt = 0;

      input.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!input.disabled && Date.now() - rightHandledAt > 180) {
          openRangePopover(input, e.clientX, e.clientY);
        }
      });

      input.addEventListener('wheel', (e) => {
        if (input.disabled) return;
        e.preventDefault();
        e.stopPropagation();
        const mult = e.shiftKey ? 5 : 1;
        pushVal((Number(input.value) || 0) + (e.deltaY < 0 ? step * mult : -step * mult), true);
      }, { passive: false });

      input.addEventListener('dblclick', (e) => {
        if (input.disabled) return;
        e.preventDefault();
        pushVal(defVal, true);
      });

      input.addEventListener('pointerdown', (e) => {
        if (input.disabled) return;
        if (e.button === 2) {
          // Right-button: drag = 0.2x fine precision; quick click = numeric precision popover
          e.preventDefault();
          e.stopPropagation();
          const startX = e.clientX;
          const startY = e.clientY;
          const startVal = Number(input.value) || 0;
          const span = Math.max(step, max - min);
          let moved = false;
          const pid = e.pointerId;
          safeSetPointerCapture(input, pid);
          const onMove = (me) => {
            if (me.pointerId !== pid) return;
            const dist = Math.hypot(me.clientX - startX, me.clientY - startY);
            if (dist >= 5) moved = true;
            if (!moved) return;
            const delta = ((me.clientX - startX) + (startY - me.clientY) * 0.5) / 260;
            pushVal(startVal + delta * span * 0.25, false);
          };
          const onUp = (ue) => {
            if (ue && ue.pointerId !== undefined && ue.pointerId !== pid) return;
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            input.removeEventListener('lostpointercapture', onUp);
            safeReleasePointerCapture(input, pid);
            rightHandledAt = Date.now();
            if (moved) {
              input.dispatchEvent(new Event('change', { bubbles: true }));
            } else {
              openRangePopover(input, startX, startY);
            }
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
          input.addEventListener('lostpointercapture', onUp);
        } else if (e.pointerType === 'touch') {
          // Touch long-press (380ms without drag) opens precision popover
          const startX = e.clientX;
          const startY = e.clientY;
          let cancelled = false;
          const timer = window.setTimeout(() => {
            if (!cancelled) {
              try { navigator.vibrate?.(14); } catch (_) {}
              openRangePopover(input, startX, startY);
            }
          }, 380);
          const stopLp = (me) => {
            if (me.type === 'pointermove' && Math.hypot(me.clientX - startX, me.clientY - startY) < 8) return;
            cancelled = true;
            clearTimeout(timer);
            window.removeEventListener('pointermove', stopLp);
            window.removeEventListener('pointerup', stopLp);
            window.removeEventListener('pointercancel', stopLp);
          };
          window.addEventListener('pointermove', stopLp);
          window.addEventListener('pointerup', stopLp);
          window.addEventListener('pointercancel', stopLp);
        }
      });
    });
  }

  function renderMixStep(container, score) {
    if (!container || !globalScope.MixMasterEngine) return;
    dismissRangePopover();
    activeHost = container;
    const eng = globalScope.MixMasterEngine;
    const s = score || getScore();
    if (!s) {
      container.innerHTML = '<div class="osf-empty-hint">请先在第 1 步导入曲谱、视频或伴奏后再进入混音台。</div>';
      return;
    }
    const cfg = eng.ensureScoreMixConfig(s);
    const sync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(s) : { mix: { bgmVol: 1, videoVol: 1, synthVol: 0.72, metroVol: 0.55 } };
    const mobile = isMobileMix();
    lastMobileState = mobile;
    if (!['tracks', 'chain', 'detail'].includes(cfg.activeSubview)) cfg.activeSubview = 'tracks';
    if (cfg.selectedTrack === 'master' && !eng.MASTER_MODULE_ORDER.includes(cfg.activePlugin)) {
      cfg.activePlugin = 'reverb';
    }

    const subTabs = mobile
      ? [
          { id: 'tracks', label: '1 轨道' },
          { id: 'chain', label: '2 插件链' },
          { id: 'detail', label: '3 精调' }
        ]
      : [
          { id: 'tracks', label: '1 轨道与对轨' },
          { id: 'chain', label: '2 插件链与排序' },
          { id: 'detail', label: '3 插件精调' }
        ];

    const selMeta = eng.CHANNEL_META[cfg.selectedTrack] || eng.CHANNEL_META.video;
    const selChannel = eng.getChannelConfig(cfg, cfg.selectedTrack);
    const selDesc = cfg.selectedTrack === 'master'
      ? '混响/延迟/总线压缩'
      : (selChannel.tags || []).map((id) => eng.INSTRUMENT_TAGS[id]?.label || id).join('+');
    const activeFxCount = eng.getActivePluginCount(s);
    const playing = typeof state !== 'undefined' && Boolean(state.isPlaying);

    let upperHtml = '';
    if (cfg.activeSubview === 'tracks') upperHtml = buildSubview1Html(s, cfg, sync);
    else if (cfg.activeSubview === 'chain') upperHtml = buildSubview2Html(s, cfg);
    else upperHtml = buildSubview3Html(s, cfg);

    container.innerHTML = '';
    const root = document.createElement('div');
    root.id = 'osfMixConsole';
    root.className = `osf-daw-console ${mobile ? 'is-mobile' : 'is-desktop'} is-sub-${cfg.activeSubview}`;
    root.innerHTML = `
      <header class="osf-daw-subbar">
        <div class="osf-daw-subtabs" role="tablist" aria-label="混音台子视图切换">
          ${subTabs.map((t) => `<button type="button" role="tab" class="osf-daw-subtab ${cfg.activeSubview === t.id ? 'is-active' : ''}" data-subview="${t.id}" aria-selected="${cfg.activeSubview === t.id}">${esc(t.label)}</button>`).join('')}
        </div>
        <div class="osf-daw-subbar-meta">
          <span class="osf-daw-sel-badge" style="--trk-color:${selMeta.color}"><i></i>${esc(selMeta.short)} · ${esc(selDesc)}</span>
          <span class="osf-daw-fx-badge">${activeFxCount > 0 ? `已启 ${activeFxCount} 插件` : '原声直通'}</span>
          <span class="osf-daw-lufs-pill" id="osfDawHeadLufs">${cfg.master.lufsAlign !== false ? '-14 LUFS 限幅' : '原声响度'}</span>
        </div>
      </header>

      <section class="osf-daw-upper osf-daw-upper-${cfg.activeSubview}">
        ${upperHtml}
      </section>

      <section class="osf-daw-mixer" aria-label="立式五轨调音台">
        <button type="button" class="osf-daw-mixer-grip" aria-label="调整推子区高度" title="拖动调整高度，双击复位"></button>
        ${buildVerticalMixerHtml(s, cfg, sync)}
      </section>

      <footer class="osf-daw-transport">
        <div class="osf-daw-tr-left">
          <button type="button" class="osf-daw-preset-cta" id="osfMixLazyPresetBtn">✦ 一键预设</button>
        </div>
        <div class="osf-daw-tr-mid">
          <button type="button" class="osf-daw-tr-icon" id="osfDawRewindBtn" title="回到开头">⏮</button>
          <button type="button" class="osf-daw-tr-play" id="osfDawPlayBtn">${playing ? '⏸ 暂停' : '▶ 播放'}</button>
          <span class="osf-daw-time-readout" id="osfDawTimeReadout">00:00 · M1</span>
          <div class="osf-daw-ab-seg" role="group" aria-label="原声与混音对比">
            <button type="button" id="osfMixAbOrig" aria-pressed="${cfg.bypassAB}">原声 A</button>
            <button type="button" id="osfMixAbWet" aria-pressed="${!cfg.bypassAB}">混音 B</button>
          </div>
        </div>
        <div class="osf-daw-tr-right">
          <button type="button" class="osf-daw-nav-prev" id="osfDawPrevBtn">上一步：剪辑</button>
          <button type="button" class="osf-daw-nav-next" id="osfDawNextBtn">下一步：导出 →</button>
        </div>
      </footer>
      ${activePresetModalOpen ? buildPresetModalHtml(s, cfg) : ''}
      ${activeTagPopoverTrack ? buildTagPopoverHtml(cfg, activeTagPopoverTrack) : ''}
      ${activeAddPluginModalOpen ? buildAddPluginModalHtml(s, cfg) : ''}
    `;
    container.append(root);

    const commit = (rerender = false, persist = rerender) => {
      const curCfg = eng.ensureScoreMixConfig(s);
      eng.syncLegacyMirrors(curCfg);
      if (typeof ensureAudio === 'function') {
        try { ensureAudio(); } catch (_) {}
      }
      if (typeof audioCtx !== 'undefined' && audioCtx) {
        eng.LiveMixBus.ensure(audioCtx, s);
        eng.LiveMixBus.syncFromScore(s);
      }
      if (persist && typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(s);
      if (rerender) renderMixStep(container, s);
    };

    const selectChannel = (cid) => {
      if (!eng.CHANNEL_IDS.includes(cid)) return;
      cfg.selectedTrack = cid;
      activeProQPopover = null;
      if (cfg.activeSubview === 'detail' && cfg.activePlugin === 'trackspacer' && cid !== cfg.duckTargetTrack) {
        cfg.activePlugin = cid === 'master' ? 'reverb' : 'hpf_eq';
      } else if (cid === 'master' && !eng.MASTER_MODULE_ORDER.includes(cfg.activePlugin)) {
        cfg.activePlugin = 'reverb';
      }
      commit(true);
    };

    root.querySelectorAll('[data-subview]').forEach((b) => {
      b.onclick = () => {
        activeProQPopover = null;
        cfg.activeSubview = b.dataset.subview;
        commit(true);
      };
    });

    root.querySelectorAll('[data-pick-channel]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        selectChannel(b.dataset.pickChannel);
      };
    });

    root.querySelectorAll('[data-select-track]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('button, input, select, label, .osf-daw-vfader')) return;
        const tid = el.dataset.selectTrack;
        if (cfg.selectedTrack !== tid) {
          selectChannel(tid);
        }
      });
    });

    root.querySelectorAll('[data-open-chain]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        cfg.selectedTrack = b.dataset.openChain;
        if (cfg.selectedTrack === 'master' && cfg.activePlugin === 'trackspacer') cfg.activePlugin = 'reverb';
        cfg.activeSubview = 'chain';
        commit(true);
      };
    });

    root.querySelectorAll('[data-jump-bus]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        cfg.selectedTrack = 'master';
        cfg.activePlugin = b.dataset.jumpBus;
        cfg.activeSubview = 'detail';
        commit(true);
      };
    });

    root.querySelectorAll('[data-clear-track-fx]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const cid = b.dataset.clearTrackFx;
        const ch = eng.getChannelConfig(cfg, cid);
        if (!ch) return;
        for (const m of ch.moduleOrder) {
          if (ch[m] && typeof ch[m] === 'object') ch[m].enabled = false;
        }
        if (Array.isArray(ch.installedPlugins)) ch.installedPlugins.length = 0;
        activeProQPopover = null;
        commit(true);
        showToast?.(`已清空「${eng.CHANNEL_META[cid]?.name || cid}」全部插件`);
      };
    });

    const openAddPluginPicker = (targetCid) => {
      if (targetCid && eng.CHANNEL_IDS.includes(targetCid)) cfg.selectedTrack = targetCid;
      activeAddPluginModalOpen = true;
      activePresetModalOpen = false;
      activeTagPopoverTrack = null;
      activeProQPopover = null;
      renderMixStep(container, s);
    };
    root.querySelectorAll('[data-open-add-plugin]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        openAddPluginPicker(b.dataset.openAddPlugin);
      };
    });
    root.querySelector('#osfDawOpenAddPlugin')?.addEventListener('click', () => openAddPluginPicker(cfg.selectedTrack));
    root.querySelector('#osfDawEmptyAddBtn')?.addEventListener('click', () => openAddPluginPicker(cfg.selectedTrack));
    root.querySelector('#osfDawOpenAddPluginTab')?.addEventListener('click', () => openAddPluginPicker(cfg.selectedTrack));
    root.querySelector('#osfDawDetailOpenPicker')?.addEventListener('click', () => openAddPluginPicker(cfg.selectedTrack));
    root.querySelector('#osfDawEmptyPresetBtn')?.addEventListener('click', () => {
      activePresetModalOpen = true;
      activeAddPluginModalOpen = false;
      activeTagPopoverTrack = null;
      renderMixStep(container, s);
    });
    root.querySelectorAll('[data-quick-mount-mod]').forEach((b) => {
      b.onclick = () => {
        const mod = b.dataset.quickMountMod;
        eng.addTrackPlugin(s, cfg.selectedTrack, mod, true);
        cfg.activeSubview = 'detail';
        commit(true);
      };
    });

    root.querySelectorAll('[data-open-tags]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        activeTagPopoverTrack = b.dataset.openTags;
        activePresetModalOpen = false;
        renderMixStep(container, s);
      };
    });

    root.querySelectorAll('[data-imp-bgm]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        window.TimelineDock?.importBgm?.();
      };
    });

    root.querySelector('#osfMixFocusSel')?.addEventListener('change', (e) => {
      cfg.focusTrack = e.target.value;
      if (cfg.duckTargetTrack === cfg.focusTrack) {
        cfg.duckTargetTrack = cfg.focusTrack === 'bgm' ? 'synth' : 'bgm';
      }
      commit(true);
    });
    root.querySelector('#osfMixDuckSel')?.addEventListener('change', (e) => {
      cfg.duckTargetTrack = e.target.value;
      commit(true);
    });
    root.querySelector('#osfMixQuickDuckToggle')?.addEventListener('click', () => {
      const ts = cfg.tracks[cfg.duckTargetTrack].trackspacer;
      ts.enabled = !ts.enabled;
      commit(true);
    });
    root.querySelector('#osfMixQuickDuckDepth')?.addEventListener('input', (e) => {
      const ts = cfg.tracks[cfg.duckTargetTrack].trackspacer;
      ts.depth = Number(e.target.value) || 0;
      ts.enabled = ts.depth > 0;
      const btn = root.querySelector('#osfMixQuickDuckToggle');
      if (btn) {
        btn.textContent = ts.enabled ? `避让 ${Math.round(ts.depth)}%` : '避让 关';
        btn.classList.toggle('is-on', ts.enabled);
      }
      commit(false);
    });
    root.querySelectorAll('[data-jump-plugin]').forEach((b) => {
      b.onclick = () => {
        const mod = b.dataset.jumpPlugin;
        cfg.activePlugin = mod;
        if (mod === 'trackspacer') cfg.selectedTrack = cfg.duckTargetTrack;
        cfg.activeSubview = 'detail';
        commit(true);
      };
    });

    root.querySelectorAll('[data-slot-pwr]').forEach((chk) => {
      chk.onchange = (e) => {
        e.stopPropagation();
        const m = chk.dataset.slotPwr;
        const tid = m === 'trackspacer' ? cfg.duckTargetTrack : cfg.selectedTrack;
        const ch = eng.getChannelConfig(cfg, tid);
        if (ch?.[m]) ch[m].enabled = chk.checked;
        commit(true);
      };
    });
    root.querySelectorAll('[data-ord-mod]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        eng.moveModuleInOrder(s, b.dataset.ordMod, Number(b.dataset.ordDir) || 0, cfg.selectedTrack);
        commit(true);
      };
    });
    root.querySelectorAll('[data-ord-inst-idx]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const idx = Number(b.dataset.ordInstIdx);
        const dir = Number(b.dataset.ordDir) || 0;
        eng.reorderInstalledPlugin(s, cfg.selectedTrack, idx, idx + dir);
        commit(true);
      };
    });
    root.querySelectorAll('[data-rm-plugin]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const mod = b.dataset.rmPlugin;
        eng.removeTrackPlugin(s, cfg.selectedTrack, mod);
        activeProQPopover = null;
        commit(true);
        showToast?.(`已移除插件「${eng.MODULE_META[mod]?.short || mod}」`);
      };
    });
    root.querySelector('#osfDetailRemoveBtn')?.addEventListener('click', () => {
      const mod = cfg.activePlugin;
      if (!mod) return;
      eng.removeTrackPlugin(s, cfg.selectedTrack, mod);
      activeProQPopover = null;
      commit(true);
      showToast?.(`已卸载插件「${eng.MODULE_META[mod]?.short || mod}」`);
    });
    root.querySelectorAll('[data-open-detail]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const mod = b.dataset.openDetail;
        cfg.activePlugin = mod;
        if (mod === 'trackspacer') cfg.selectedTrack = cfg.duckTargetTrack;
        cfg.activeSubview = 'detail';
        commit(true);
      };
    });

    root.querySelectorAll('[data-detail-tab]').forEach((b) => {
      b.onclick = () => {
        const mod = b.dataset.detailTab;
        cfg.activePlugin = mod;
        if (mod === 'trackspacer') cfg.selectedTrack = cfg.duckTargetTrack;
        commit(true);
      };
    });
    root.querySelector('#osfDetailPwrChk')?.addEventListener('change', (e) => {
      const mod = cfg.activePlugin || 'hpf_eq';
      const tid = mod === 'trackspacer' ? cfg.duckTargetTrack : cfg.selectedTrack;
      const ch = eng.getChannelConfig(cfg, tid);
      if (ch?.[mod]) ch[mod].enabled = e.target.checked;
      commit(true);
    });
    root.querySelector('#osfDetailDefaultBtn')?.addEventListener('click', () => {
      const mod = cfg.activePlugin || 'hpf_eq';
      const tid = mod === 'trackspacer' ? cfg.duckTargetTrack : cfg.selectedTrack;
      eng.applyInstrumentDefaultsToPlugin(s, tid, mod);
      const ch = eng.getChannelConfig(cfg, tid);
      if (ch?.[mod]) ch[mod].enabled = true;
      commit(true);
      showToast?.(tid === 'master' ? '已恢复母带总线推荐参数' : `已按「${eng.CHANNEL_META[tid].name}」乐器标签恢复最佳默认参数`);
    });

    root.querySelectorAll('[data-proq-node]').forEach((b) => {
      b.onclick = () => {
        eqSelectedNode = b.dataset.proqNode;
        if (activeProQPopover && activeProQPopover.nodeId !== eqSelectedNode) activeProQPopover = null;
        renderMixStep(container, s);
      };
    });
    root.querySelector('#osfProQShapeSel')?.addEventListener('change', (e) => {
      const eq = eng.getChannelConfig(eng.ensureScoreMixConfig(s), cfg.selectedTrack).hpf_eq;
      const b = eq.bands.find((x) => x.id === eqSelectedNode);
      if (b) {
        b.type = e.target.value;
        eq.enabled = true;
        b.enabled = true;
        if (b.type === 'notch' && b.q < 4) b.q = 8.0;
        commit(true);
      }
    });
    root.querySelector('#osfProQNotchDeepBtn')?.addEventListener('click', () => {
      const eq = eng.getChannelConfig(eng.ensureScoreMixConfig(s), cfg.selectedTrack).hpf_eq;
      const b = eq.bands.find((x) => x.id === eqSelectedNode);
      if (b) {
        b.slope = b.slope === 24 ? 12 : 24;
        eq.enabled = true;
        b.enabled = true;
        commit(true);
      }
    });
    root.querySelector('#osfProQSlopeSel')?.addEventListener('change', (e) => {
      const eq = eng.getChannelConfig(eng.ensureScoreMixConfig(s), cfg.selectedTrack).hpf_eq;
      const sl = Number(e.target.value) || 24;
      if (eqSelectedNode === 'hpf') {
        eq.hpf.slope = sl;
        eq.hpf.enabled = true;
        eq.enabled = true;
      } else if (eqSelectedNode === 'lpf') {
        eq.lpf.slope = sl;
        eq.lpf.enabled = true;
        eq.enabled = true;
      }
      commit(true);
    });
    root.querySelector('#osfProQOpenPopBtn')?.addEventListener('click', () => {
      activeProQPopover = activeProQPopover ? null : { nodeId: eqSelectedNode, xPct: 54, yPct: 26 };
      renderMixStep(container, s);
    });
    if (activeProQPopover) {
      const popEq = eng.getChannelConfig(cfg, cfg.selectedTrack)?.hpf_eq;
      const popNodeId = activeProQPopover.nodeId;
      root.querySelector('#osfProQPopClose')?.addEventListener('click', () => {
        activeProQPopover = null;
        renderMixStep(container, s);
      });
      root.querySelectorAll('[data-pop-band-type]').forEach((b) => {
        b.onclick = () => {
          const band = popEq?.bands?.find((x) => x.id === popNodeId);
          if (!band) return;
          band.type = b.dataset.popBandType;
          popEq.enabled = true;
          band.enabled = true;
          if (band.type === 'notch' && band.q < 4) band.q = 8.0;
          commit(true);
        };
      });
      root.querySelectorAll('[data-pop-notch-slope]').forEach((b) => {
        b.onclick = () => {
          const band = popEq?.bands?.find((x) => x.id === popNodeId);
          if (!band) return;
          band.slope = Number(b.dataset.popNotchSlope) === 24 ? 24 : 12;
          popEq.enabled = true;
          band.enabled = true;
          commit(true);
        };
      });
      root.querySelectorAll('[data-pop-q]').forEach((b) => {
        b.onclick = () => {
          const band = popEq?.bands?.find((x) => x.id === popNodeId);
          if (!band) return;
          band.q = +clamp(Number(b.dataset.popQ) || 1, 0.35, 18.0).toFixed(2);
          popEq.enabled = true;
          band.enabled = true;
          commit(true);
        };
      });
      root.querySelectorAll('[data-pop-cut-slope]').forEach((b) => {
        b.onclick = () => {
          const sl = Number(b.dataset.popCutSlope) || 24;
          if (popNodeId === 'hpf' && popEq?.hpf) {
            popEq.hpf.slope = sl;
            popEq.hpf.enabled = true;
            popEq.enabled = true;
          } else if (popNodeId === 'lpf' && popEq?.lpf) {
            popEq.lpf.slope = sl;
            popEq.lpf.enabled = true;
            popEq.enabled = true;
          }
          commit(true);
        };
      });
      root.querySelector('#osfProQPopToggle')?.addEventListener('click', () => {
        if (popNodeId === 'hpf' && popEq?.hpf) {
          popEq.hpf.enabled = !popEq.hpf.enabled;
          if (popEq.hpf.enabled) popEq.enabled = true;
        } else if (popNodeId === 'lpf' && popEq?.lpf) {
          popEq.lpf.enabled = !popEq.lpf.enabled;
          if (popEq.lpf.enabled) popEq.enabled = true;
        } else {
          const band = popEq?.bands?.find((x) => x.id === popNodeId);
          if (band) {
            band.enabled = band.enabled === false;
            if (band.enabled) popEq.enabled = true;
          }
        }
        commit(true);
      });
      root.querySelector('#osfProQPopReset')?.addEventListener('click', () => {
        if (popNodeId === 'hpf' && popEq?.hpf) {
          popEq.hpf.freqHz = 80;
          popEq.hpf.slope = 24;
        } else if (popNodeId === 'lpf' && popEq?.lpf) {
          popEq.lpf.freqHz = 16500;
          popEq.lpf.slope = 24;
        } else {
          const band = popEq?.bands?.find((x) => x.id === popNodeId);
          if (band) {
            band.type = 'peaking';
            band.gainDb = 0;
            band.q = 1.0;
            band.slope = 12;
            band.enabled = true;
          }
        }
        commit(true);
      });
    }
    root.querySelectorAll('[data-proq-hpf]').forEach((b) => {
      b.onclick = () => {
        const hz = Number(b.dataset.proqHpf) || 0;
        const eq = eng.getChannelConfig(eng.ensureScoreMixConfig(s), cfg.selectedTrack).hpf_eq;
        if (hz === 0) eq.hpf.enabled = false;
        else { eq.hpf.enabled = true; eq.hpf.freqHz = hz; eq.enabled = true; }
        commit(true);
      };
    });
    root.querySelector('#osfProQLpfChk')?.addEventListener('change', (e) => {
      const eq = eng.getChannelConfig(eng.ensureScoreMixConfig(s), cfg.selectedTrack).hpf_eq;
      eq.lpf.enabled = e.target.checked;
      if (eq.lpf.enabled) eq.enabled = true;
      commit(true);
    });
    root.querySelector('#osfProQQSlider')?.addEventListener('input', (e) => {
      const eq = eng.getChannelConfig(eng.ensureScoreMixConfig(s), cfg.selectedTrack).hpf_eq;
      const b = eq.bands.find((x) => x.id === eqSelectedNode);
      if (!b) return;
      eq.enabled = true;
      b.enabled = true;
      b.q = +clamp(Number(e.target.value) || 1, 0.35, 18.0).toFixed(2);
      eqWheelQUntil = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 700;
      const o = root.querySelector('#osfProQQOut');
      if (o) o.textContent = b.q.toFixed(2);
      syncInlineMixBadges(root, s);
      commit(false, false);
      const cnv = root.querySelector('#osfDawProQCanvas');
      if (cnv) drawProQCanvas(cnv, eq, eng.LiveMixBus.getTelemetry());
    });
    root.querySelector('#osfProQQSlider')?.addEventListener('change', () => {
      commit(false, true);
    });
    root.querySelector('#osfProQRangeBtn')?.addEventListener('click', () => {
      const eq = eng.getChannelConfig(cfg, cfg.selectedTrack).hpf_eq;
      eq.proRange = !eq.proRange;
      if (!eq.proRange) eq.bands.forEach((b) => { b.gainDb = clamp(b.gainDb, -6, 6); });
      commit(true);
    });
    root.querySelector('#osfProQFlatBtn')?.addEventListener('click', () => {
      const eq = eng.getChannelConfig(cfg, cfg.selectedTrack).hpf_eq;
      eq.bands.forEach((b) => { b.gainDb = 0; if (b.type === 'notch' || b.type === 'bandpass') b.type = 'peaking'; b.q = 1.0; });
      activeProQPopover = null;
      commit(true);
    });

    // Analog Tone EQ controls
    const bindToneSlider = (sel, outSel, field) => {
      const sl = root.querySelector(sel);
      if (!sl) return;
      sl.addEventListener('input', (e) => {
        const tq = eng.getChannelConfig(cfg, cfg.selectedTrack).tone_eq;
        tq[field] = +clamp(Number(e.target.value) || 0, -6, 6).toFixed(1);
        tq.enabled = true;
        const o = root.querySelector(outSel);
        if (o) o.textContent = `${tq[field] >= 0 ? '+' : ''}${tq[field].toFixed(1)} dB`;
        syncInlineMixBadges(root, s);
        commit(false, false);
        const cnv = root.querySelector('#osfDawToneCanvas');
        if (cnv) drawToneEqCanvas(cnv, tq);
      });
      sl.addEventListener('change', () => commit(false, true));
    };
    bindToneSlider('#osfToneWarm', '#osfToneWarmOut', 'warmthDb');
    bindToneSlider('#osfToneBody', '#osfToneBodyOut', 'bodyDb');
    bindToneSlider('#osfToneAir', '#osfToneAirOut', 'airDb');
    root.querySelector('#osfToneResetBtn')?.addEventListener('click', () => {
      const tq = eng.getChannelConfig(cfg, cfg.selectedTrack).tone_eq;
      tq.warmthDb = 0; tq.bodyDb = 0; tq.airDb = 0;
      commit(true);
    });

    // Transient Shaper controls
    const bindTransSlider = (sel, outSel, field) => {
      const sl = root.querySelector(sel);
      if (!sl) return;
      sl.addEventListener('input', (e) => {
        const tr = eng.getChannelConfig(cfg, cfg.selectedTrack).transient;
        tr[field] = Math.round(clamp(Number(e.target.value) || 0, -100, 100));
        tr.enabled = true;
        const o = root.querySelector(outSel);
        if (o) o.textContent = `${tr[field] >= 0 ? '+' : ''}${tr[field]}%`;
        syncInlineMixBadges(root, s);
        commit(false, false);
        const cnv = root.querySelector('#osfDawTransCanvas');
        if (cnv) drawTransientCanvas(cnv, tr);
      });
      sl.addEventListener('change', () => commit(false, true));
    };
    bindTransSlider('#osfTransAtk', '#osfTransAtkOut', 'attack');
    bindTransSlider('#osfTransSus', '#osfTransSusOut', 'sustain');
    root.querySelectorAll('[data-trans-preset]').forEach((b) => {
      b.onclick = () => {
        const [a, su] = String(b.dataset.transPreset || '0,0').split(',').map(Number);
        const tr = eng.getChannelConfig(cfg, cfg.selectedTrack).transient;
        tr.attack = a || 0; tr.sustain = su || 0;
        tr.enabled = tr.attack !== 0 || tr.sustain !== 0;
        commit(true);
      };
    });

    // Harmonic Exciter controls
    root.querySelectorAll('[data-exc-mode]').forEach((b) => {
      b.onclick = () => {
        const ex = eng.getChannelConfig(cfg, cfg.selectedTrack).exciter;
        ex.mode = b.dataset.excMode;
        ex.enabled = true;
        commit(true);
      };
    });
    const bindExcSlider = (sel, outSel, field, fmt) => {
      const sl = root.querySelector(sel);
      if (!sl) return;
      sl.addEventListener('input', (e) => {
        const ex = eng.getChannelConfig(cfg, cfg.selectedTrack).exciter;
        ex[field] = Math.round(Number(e.target.value) || 0);
        ex.enabled = true;
        const o = root.querySelector(outSel);
        if (o) o.textContent = fmt(ex[field]);
        syncInlineMixBadges(root, s);
        commit(false, false);
        const cnv = root.querySelector('#osfDawExcCanvas');
        if (cnv) drawExciterCanvas(cnv, ex);
      });
      sl.addEventListener('change', () => commit(false, true));
    };
    bindExcSlider('#osfExcDrive', '#osfExcDriveOut', 'drive', (v) => `${v}%`);
    bindExcSlider('#osfExcMix', '#osfExcMixOut', 'mix', (v) => `${v}%`);
    bindExcSlider('#osfExcTone', '#osfExcToneOut', 'toneHz', (v) => fmtFreq(v));

    // Stereo Chorus & Width controls
    const bindChoSlider = (sel, outSel, field, fmt, parse = Number) => {
      const sl = root.querySelector(sel);
      if (!sl) return;
      sl.addEventListener('input', (e) => {
        const ch = eng.getChannelConfig(cfg, cfg.selectedTrack).chorus;
        ch[field] = parse(e.target.value);
        ch.enabled = true;
        const o = root.querySelector(outSel);
        if (o) o.textContent = fmt(ch[field]);
        syncInlineMixBadges(root, s);
        commit(false, false);
        const cnv = root.querySelector('#osfDawChoCanvas');
        if (cnv) drawChorusCanvas(cnv, ch);
      });
      sl.addEventListener('change', () => commit(false, true));
    };
    bindChoSlider('#osfChoRate', '#osfChoRateOut', 'rateHz', (v) => `${Number(v).toFixed(2)}Hz`, (v) => +clamp(Number(v) || 0.85, 0.15, 4).toFixed(2));
    bindChoSlider('#osfChoDepth', '#osfChoDepthOut', 'depth', (v) => `${Math.round(v)}%`, (v) => Math.round(Number(v) || 0));
    bindChoSlider('#osfChoMix', '#osfChoMixOut', 'mix', (v) => `${Math.round(v)}%`, (v) => Math.round(Number(v) || 0));
    bindChoSlider('#osfChoWidth', '#osfChoWidthOut', 'width', (v) => `${Math.round(v)}%`, (v) => Math.round(Number(v) || 100));

    root.querySelector('#osfTsFocusSel')?.addEventListener('change', (e) => {
      cfg.focusTrack = e.target.value;
      if (cfg.duckTargetTrack === cfg.focusTrack) cfg.duckTargetTrack = cfg.focusTrack === 'bgm' ? 'synth' : 'bgm';
      if (cfg.activePlugin === 'trackspacer') cfg.selectedTrack = cfg.duckTargetTrack;
      commit(true);
    });
    root.querySelector('#osfTsDuckSel')?.addEventListener('change', (e) => {
      cfg.duckTargetTrack = e.target.value;
      if (cfg.activePlugin === 'trackspacer') cfg.selectedTrack = cfg.duckTargetTrack;
      commit(true);
    });
    root.querySelectorAll('[data-ts-mode]').forEach((b) => {
      b.onclick = () => {
        const ts = cfg.tracks[cfg.duckTargetTrack].trackspacer;
        ts.mode = b.dataset.tsMode;
        ts.enabled = true;
        if (ts.mode === 'static' && !ts.staticCurve.some((v) => v > 0.02)) scanStaticCurveFromScore(s);
        commit(true);
      };
    });
    root.querySelector('#osfTsScanBtn')?.addEventListener('click', () => {
      scanStaticCurveFromScore(s);
      const ts = cfg.tracks[cfg.duckTargetTrack].trackspacer;
      ts.mode = 'static';
      ts.enabled = true;
      commit(true);
      showToast?.('已扫描主音轨频谱并生成静态避让曲线');
    });
    root.querySelector('#osfTsDepthSlider')?.addEventListener('input', (e) => {
      const ts = cfg.tracks[cfg.duckTargetTrack].trackspacer;
      ts.depth = Number(e.target.value) || 0;
      ts.enabled = ts.depth > 0;
      const o = root.querySelector('#osfTsDepthOut');
      if (o) o.textContent = `${Math.round(ts.depth)}%`;
      syncInlineMixBadges(root, s);
      commit(false, false);
    });
    root.querySelector('#osfTsDepthSlider')?.addEventListener('change', () => commit(false, true));
    root.querySelectorAll('[data-ts-focus]').forEach((b) => {
      b.onclick = () => {
        const ts = cfg.tracks[cfg.duckTargetTrack].trackspacer;
        ts.focus = b.dataset.tsFocus;
        ts.enabled = true;
        commit(true);
      };
    });

    root.querySelector('#osfDnGateChk')?.addEventListener('change', (e) => {
      const dn = eng.getChannelConfig(cfg, cfg.selectedTrack).denoise;
      dn.gateEnabled = e.target.checked;
      if (dn.gateEnabled) dn.enabled = true;
      commit(true);
    });
    root.querySelector('#osfDnThresh')?.addEventListener('input', (e) => {
      const dn = eng.getChannelConfig(cfg, cfg.selectedTrack).denoise;
      dn.gateThresholdDb = Number(e.target.value) || -48;
      dn.enabled = true; dn.gateEnabled = true;
      const o = root.querySelector('#osfDnThreshOut');
      if (o) o.textContent = `${Math.round(dn.gateThresholdDb)} dB`;
      syncInlineMixBadges(root, s);
      commit(false, false);
    });
    root.querySelector('#osfDnThresh')?.addEventListener('change', () => commit(false, true));
    root.querySelector('#osfDnAmt')?.addEventListener('input', (e) => {
      const dn = eng.getChannelConfig(cfg, cfg.selectedTrack).denoise;
      dn.amount = Number(e.target.value) || 0;
      dn.enabled = dn.amount > 0 || dn.gateEnabled;
      const o = root.querySelector('#osfDnAmtOut');
      if (o) o.textContent = `${Math.round(dn.amount)}%`;
      syncInlineMixBadges(root, s);
      commit(false, false);
    });
    root.querySelector('#osfDnAmt')?.addEventListener('change', () => commit(false, true));

    root.querySelectorAll('[data-comp-p]').forEach((b) => {
      b.onclick = () => {
        const cp = eng.getChannelConfig(cfg, cfg.selectedTrack).comp;
        cp.preset = b.dataset.compP;
        cp.enabled = true;
        commit(true);
      };
    });
    root.querySelector('#osfCompAmt')?.addEventListener('input', (e) => {
      const cp = eng.getChannelConfig(cfg, cfg.selectedTrack).comp;
      cp.amount = Number(e.target.value) || 0;
      cp.enabled = cp.amount > 0;
      const o = root.querySelector('#osfCompAmtOut');
      if (o) o.textContent = `${Math.round(cp.amount)}%`;
      syncInlineMixBadges(root, s);
      commit(false, false);
    });
    root.querySelector('#osfCompAmt')?.addEventListener('change', () => commit(false, true));

    root.querySelectorAll('[data-rev-p]').forEach((b) => {
      b.onclick = () => {
        const rv = eng.getChannelConfig(cfg, cfg.selectedTrack).reverb;
        rv.preset = b.dataset.revP;
        rv.decay = eng.REVERB_PRESETS[rv.preset]?.decay || 1.2;
        rv.enabled = true;
        commit(true);
      };
    });
    root.querySelector('#osfRevMix')?.addEventListener('input', (e) => {
      const rv = eng.getChannelConfig(cfg, cfg.selectedTrack).reverb;
      rv.mix = (Number(e.target.value) || 0) / 100;
      rv.enabled = rv.mix > 0;
      const o = root.querySelector('#osfRevMixOut');
      if (o) o.textContent = `${Math.round(rv.mix * 100)}%`;
      syncInlineMixBadges(root, s);
      commit(false, false);
      const cnv = root.querySelector('#osfDawRevCanvas');
      if (cnv) drawReverbCanvas(cnv, rv);
    });
    root.querySelector('#osfRevMix')?.addEventListener('change', () => commit(false, true));
    root.querySelector('#osfRevDecay')?.addEventListener('input', (e) => {
      const rv = eng.getChannelConfig(cfg, cfg.selectedTrack).reverb;
      rv.decay = Number(e.target.value) || 1.2;
      const o = root.querySelector('#osfRevDecayOut');
      if (o) o.textContent = `${rv.decay.toFixed(1)}s`;
      syncInlineMixBadges(root, s);
      commit(false, false);
      const cnv = root.querySelector('#osfDawRevCanvas');
      if (cnv) drawReverbCanvas(cnv, rv);
    });
    root.querySelector('#osfRevDecay')?.addEventListener('change', () => commit(false, true));

    root.querySelectorAll('[data-del-sub]').forEach((b) => {
      b.onclick = () => {
        const dl = eng.getChannelConfig(cfg, cfg.selectedTrack).delay;
        dl.subdiv = b.dataset.delSub;
        dl.enabled = true;
        commit(true);
      };
    });
    root.querySelector('#osfDelPP')?.addEventListener('change', (e) => {
      const dl = eng.getChannelConfig(cfg, cfg.selectedTrack).delay;
      dl.pingPong = e.target.checked;
      dl.enabled = true;
      commit(true);
    });
    root.querySelector('#osfDelMix')?.addEventListener('input', (e) => {
      const dl = eng.getChannelConfig(cfg, cfg.selectedTrack).delay;
      dl.mix = (Number(e.target.value) || 0) / 100;
      dl.enabled = dl.mix > 0;
      const o = root.querySelector('#osfDelMixOut');
      if (o) o.textContent = `${Math.round(dl.mix * 100)}%`;
      syncInlineMixBadges(root, s);
      commit(false, false);
      const cnv = root.querySelector('#osfDawDelCanvas');
      if (cnv) drawDelayCanvas(cnv, dl, Number(s?.editBpm) || Number(s?.bpm) || 96);
    });
    root.querySelector('#osfDelMix')?.addEventListener('change', () => commit(false, true));
    root.querySelector('#osfDelFb')?.addEventListener('input', (e) => {
      const dl = eng.getChannelConfig(cfg, cfg.selectedTrack).delay;
      dl.feedback = (Number(e.target.value) || 0) / 100;
      const o = root.querySelector('#osfDelFbOut');
      if (o) o.textContent = `${Math.round(dl.feedback * 100)}%`;
      syncInlineMixBadges(root, s);
      commit(false, false);
      const cnv = root.querySelector('#osfDawDelCanvas');
      if (cnv) drawDelayCanvas(cnv, dl, Number(s?.editBpm) || Number(s?.bpm) || 96);
    });
    root.querySelector('#osfDelFb')?.addEventListener('change', () => commit(false, true));

    root.querySelectorAll('[data-ch-mute]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const tid = b.dataset.chMute;
        const curSync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(s) : sync;
        curSync.mix[`${tid}Muted`] = !curSync.mix[`${tid}Muted`];
        if (typeof BgmRuntime !== 'undefined') BgmRuntime.updateLiveMix(s, Number(state?.speed) || 1);
        commit(true);
      };
    });
    root.querySelectorAll('[data-ch-solo]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const tid = b.dataset.chSolo;
        const curSync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(s) : sync;
        curSync.mix[`${tid}Solo`] = !curSync.mix[`${tid}Solo`];
        if (typeof BgmRuntime !== 'undefined') BgmRuntime.updateLiveMix(s, Number(state?.speed) || 1);
        commit(true);
      };
    });
    root.querySelector('#osfDawLimBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      cfg.master.lufsAlign = cfg.master.lufsAlign === false;
      commit(true);
    });

    root.querySelector('#osfMixLazyPresetBtn').onclick = () => {
      activePresetModalOpen = true;
      activeTagPopoverTrack = null;
      renderMixStep(container, s);
    };
    root.querySelector('#osfDawRewindBtn').onclick = () => {
      if (typeof state !== 'undefined') state.currentTimeSec = 0;
      if (typeof seekPlaybackToSec === 'function') seekPlaybackToSec(0);
      commit(false);
    };
    root.querySelector('#osfDawPlayBtn').onclick = () => {
      if (typeof ensureAudio === 'function') ensureAudio();
      if (typeof audioCtx !== 'undefined' && audioCtx) {
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
        eng.LiveMixBus.ensure(audioCtx, s);
      }
      if (typeof state !== 'undefined' && state.isPlaying) {
        if (typeof stopPlayback === 'function') stopPlayback();
      } else if (typeof startPlayback === 'function') {
        startPlayback();
      }
      setTimeout(() => {
        const btn = root.querySelector('#osfDawPlayBtn');
        if (btn && typeof state !== 'undefined') btn.textContent = state.isPlaying ? '⏸ 暂停' : '▶ 播放';
      }, 60);
    };
    root.querySelector('#osfMixAbOrig').onclick = () => {
      if (!cfg.bypassAB) {
        cfg.bypassAB = true;
        commit(true);
        showToast?.('已切至 原声 A（全部混音插件旁通）');
      }
    };
    root.querySelector('#osfMixAbWet').onclick = () => {
      if (cfg.bypassAB) {
        cfg.bypassAB = false;
        commit(true);
        showToast?.('已切至 混音 B（多轨插件链生效）');
      }
    };
    root.querySelector('#osfDawPrevBtn').onclick = () => {
      stopMeters();
      window.WorkbenchShell?.goStep?.('sync', { skipPrompt: true });
    };
    root.querySelector('#osfDawNextBtn').onclick = () => {
      stopMeters();
      window.WorkbenchShell?.goStep?.('export');
    };

    if (activePresetModalOpen) {
      const closePreset = () => { activePresetModalOpen = false; renderMixStep(container, s); };
      root.querySelector('#osfMixPresetClose')?.addEventListener('click', closePreset);
      root.querySelector('#osfMixPresetCancel')?.addEventListener('click', closePreset);
      root.querySelector('#osfMixPresetBackdrop')?.addEventListener('click', (e) => {
        if (e.target.id === 'osfMixPresetBackdrop') closePreset();
      });
      root.querySelector('#osfMixPresetDryReset')?.addEventListener('click', () => {
        eng.applyLazyPresetCombo(s, { resetAll: true });
        activePresetModalOpen = false;
        commit(true);
        showToast?.('已恢复原声直通（全部轨道插件已关闭）');
      });
      root.querySelectorAll('[data-preset-flag]').forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.presetFlag;
          cfg.lazyPresetFlags[k] = !cfg.lazyPresetFlags[k];
          renderMixStep(container, s);
        };
      });
      root.querySelector('#osfMixPresetApply')?.addEventListener('click', () => {
        eng.applyLazyPresetCombo(s, cfg.lazyPresetFlags);
        activePresetModalOpen = false;
        commit(true);
        showToast?.('已按轨道乐器标签应用组合预设');
      });
    }

    if (activeTagPopoverTrack) {
      const tid = activeTagPopoverTrack;
      const closeTag = () => { activeTagPopoverTrack = null; commit(true); };
      root.querySelector('#osfMixTagClose')?.addEventListener('click', closeTag);
      root.querySelector('#osfMixTagDone')?.addEventListener('click', closeTag);
      root.querySelector('#osfMixTagBackdrop')?.addEventListener('click', (e) => {
        if (e.target.id === 'osfMixTagBackdrop') closeTag();
      });
      root.querySelectorAll('[data-toggle-tag]').forEach((b) => {
        b.onclick = () => {
          const tagId = b.dataset.toggleTag;
          const tc = cfg.tracks[tid];
          const idx = tc.tags.indexOf(tagId);
          if (idx >= 0) {
            if (tc.tags.length > 1) tc.tags.splice(idx, 1);
          } else {
            tc.tags.push(tagId);
          }
          renderMixStep(container, s);
        };
      });
    }

    if (activeAddPluginModalOpen) {
      const closePicker = () => { activeAddPluginModalOpen = false; renderMixStep(container, s); };
      root.querySelector('#osfMixAddPlugClose')?.addEventListener('click', closePicker);
      root.querySelector('#osfMixAddPlugBackdrop')?.addEventListener('click', (e) => {
        if (e.target.id === 'osfMixAddPlugBackdrop') closePicker();
      });
      root.querySelectorAll('[data-add-plugin-mod]').forEach((b) => {
        b.onclick = () => {
          const mod = b.dataset.addPluginMod;
          eng.addTrackPlugin(s, cfg.selectedTrack, mod, true);
          activeAddPluginModalOpen = false;
          cfg.activeSubview = 'detail';
          commit(true);
          showToast?.(`已挂载「${eng.MODULE_META[mod]?.name || mod}」`);
        };
      });
    }

    bindVerticalFaders(root, s, commit);
    if (cfg.activeSubview === 'tracks') bindTimelineLanes(root, s, commit);
    if (cfg.activeSubview === 'chain') bindRackDragDrop(root, s, cfg, commit);
    if (cfg.activeSubview === 'detail') bindDetailCanvases(root, s, commit);
    bindSmartMixRanges(root);
    bindMixerHeight(root);
    startLiveMeters(root, s);
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => {
      if (lastMobileState !== null && isMobileMix() !== lastMobileState && activeHost && document.contains(activeHost) && window.WorkbenchShell?.getActiveStep?.() === 'mix') {
        renderMixStep(activeHost, getScore());
      }
      wakeMeters?.();
    });
    window.addEventListener('osf:ui-theme-change', () => {
      if (activeHost && document.contains(activeHost) && window.WorkbenchShell?.getActiveStep?.() === 'mix') {
        renderMixStep(activeHost, getScore());
      }
    });
  }

  globalScope.MixStudioPage = {
    renderMixStep,
    stopMeters,
    wakeMeters: () => wakeMeters?.(),
    refreshIfActive() {
      if (activeHost && document.contains(activeHost) && window.WorkbenchShell?.getActiveStep?.() === 'mix') {
        renderMixStep(activeHost, getScore());
      }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
