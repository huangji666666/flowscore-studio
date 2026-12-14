// OpenScoreFlow v26.0 Motion FX, Barline Cutting/Feathering, Cropped Chord Window & Graphical Metronome Engine
// Deterministic frame renderer shared by Live Stage Preview, Video Overlay Studio, and 4K Alpha Export.

(function initMotionFxEngine(globalScope) {
  let scratchCanvas = null;
  let scratchCtx = null;
  let blurCanvas = null;
  let blurCtx = null;

  function getScratch(w, h) {
    const rw = Math.max(1, Math.ceil(w));
    const rh = Math.max(1, Math.ceil(h));
    if (!scratchCanvas) {
      scratchCanvas = document.createElement('canvas');
      scratchCtx = scratchCanvas.getContext('2d');
    }
    if (scratchCanvas.width !== rw || scratchCanvas.height !== rh) {
      scratchCanvas.width = rw;
      scratchCanvas.height = rh;
    } else {
      scratchCtx.clearRect(0, 0, rw, rh);
    }
    return { canvas: scratchCanvas, ctx: scratchCtx };
  }

  function getBlurScratch(w, h) {
    const rw = Math.max(1, Math.ceil(w));
    const rh = Math.max(1, Math.ceil(h));
    if (!blurCanvas) {
      blurCanvas = document.createElement('canvas');
      blurCtx = blurCanvas.getContext('2d');
    }
    if (blurCanvas.width !== rw || blurCanvas.height !== rh) {
      blurCanvas.width = rw;
      blurCanvas.height = rh;
    } else {
      blurCtx.clearRect(0, 0, rw, rh);
    }
    return { canvas: blurCanvas, ctx: blurCtx };
  }

  function defaultMotionConfig() {
    return {
      flowMode: 'pointer_scroll', // 'pointer_scroll' | 'conveyor_flow' | 'cinema_focus' | 'sweep_dissolve' | 'beat_coalesce' | 'cinema_dissolve' | 'karaoke_highlight' | 'spotlight_follow' | 'beat_bounce' | 'dual_relay'
      segmentMode: 'auto', // 'auto' | '1bar' | '2bar' | '4bar' | 'row' | 'page' | 'beat_chunk' | 'custom_phrase'
      beatsPerChunk: 2, // 1 | 2 (for beat_chunk)
      customBreaks: [], // 1-based measure numbers where custom phrases start
      transitionMode: 'crossfade', // 'none' | 'crossfade' | 'slide_left' | 'slide_up' | 'zoom_pop' | 'page_curl'
      transitionMs: 260,
      playheadStyle: 'line', // 'line' | 'glow_beam' | 'karaoke_bar' | 'triangle_drop' | 'underline' | 'none'
      playheadColor: '',
      playheadWidth: 2.5,
      barlineCutMode: 'trim_ends', // 'keep' | 'trim_ends' | 'trim_all'
      barlineTrimPx: 4,
      seamOverlapPx: 0, // -48 .. +24 px: negative values overlap/fuse row-wrap seams
      trimRowClef: false, // trim repeated row-leading clef/number on row-wrap joins
      edgeBlurMode: 'feather', // 'hard' | 'feather' | 'cinema_blur'
      edgeFeatherPx: 26,
      dissolveStrength: 0.85,
      conveyorAnchorX: 0.08,
      backingPlate: 'none', // 'none' | 'frosted_light' | 'frosted_dark' | 'soft_card'
      backingAlpha: 0.82,
      playedFade: false, // 已弹渐隐
      nextBarPrelight: false, // 下小节预亮
      noteHitPulse: false, // 逐音符脉冲
      barlineSweep: false, // 小节线扫光
      downbeatBreath: false // 重拍微呼吸
    };
  }

  function ensureScoreMotionConfig(score) {
    const base = defaultMotionConfig();
    if (!score || typeof score !== 'object') return base;
    if (!score.motionConfig || typeof score.motionConfig !== 'object') {
      score.motionConfig = base;
    } else {
      for (const k of Object.keys(base)) {
        if (score.motionConfig[k] === undefined) score.motionConfig[k] = base[k];
      }
    }
    return score.motionConfig;
  }

  function defaultMetronomeVisual() {
    return {
      mode: 'off', // 'off' | 'barline_pulse' | 'corner_dots' | 'conducting' | 'corner_pendulum' | 'both'
      barlineFlash: false,
      corner: 'top-right', // 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left'
      scale: 1.0,
      opacity: 0.92,
      layers: {
        barlineFlash: false,
        playheadFlash: false,
        cornerDots: false,
        pendulum: false,
        conducting: false
      },
      _multiActive: false,
      strongColor: '#FF3B30',
      weakColor: '',
      barlineColor: '',
      playheadColor: '',
      offsetX: 0,
      offsetY: 0
    };
  }

  function ensureScoreMetronomeVisual(score) {
    const base = defaultMetronomeVisual();
    if (!score || typeof score !== 'object') return base;
    if (!score.metronomeVisual || typeof score.metronomeVisual !== 'object') {
      score.metronomeVisual = base;
    } else {
      for (const k of Object.keys(base)) {
        if (score.metronomeVisual[k] === undefined) {
          score.metronomeVisual[k] = k === 'layers' ? { ...base.layers } : base[k];
        }
      }
      if (!score.metronomeVisual.layers || typeof score.metronomeVisual.layers !== 'object') {
        score.metronomeVisual.layers = { ...base.layers };
      } else {
        for (const lk of Object.keys(base.layers)) {
          if (typeof score.metronomeVisual.layers[lk] !== 'boolean') {
            score.metronomeVisual.layers[lk] = false;
          }
        }
      }
    }
    return score.metronomeVisual;
  }

  function resolveMetronomeLayers(mv) {
    if (!mv) return { barlineFlash: false, playheadFlash: false, cornerDots: false, pendulum: false, conducting: false };
    if (mv._multiActive && mv.layers && typeof mv.layers === 'object') {
      return {
        barlineFlash: Boolean(mv.layers.barlineFlash),
        playheadFlash: Boolean(mv.layers.playheadFlash),
        cornerDots: Boolean(mv.layers.cornerDots),
        pendulum: Boolean(mv.layers.pendulum),
        conducting: Boolean(mv.layers.conducting)
      };
    }
    const m = mv.mode || 'off';
    if (m === 'off') {
      return {
        barlineFlash: Boolean(mv.barlineFlash),
        playheadFlash: Boolean(mv.layers?.playheadFlash),
        cornerDots: false,
        pendulum: false,
        conducting: false
      };
    }
    return {
      barlineFlash: m === 'barline_pulse' || m === 'both' || Boolean(mv.barlineFlash),
      playheadFlash: Boolean(mv.layers?.playheadFlash),
      cornerDots: m === 'corner_dots',
      pendulum: m === 'corner_pendulum' || m === 'both',
      conducting: m === 'conducting'
    };
  }

  function syncMetronomeModeFromLayers(mv) {
    if (!mv || !mv.layers) return 'off';
    const l = mv.layers;
    mv.barlineFlash = Boolean(l.barlineFlash);
    if (l.barlineFlash && l.pendulum && !l.cornerDots && !l.conducting) mv.mode = 'both';
    else if (l.pendulum) mv.mode = 'corner_pendulum';
    else if (l.cornerDots) mv.mode = 'corner_dots';
    else if (l.conducting) mv.mode = 'conducting';
    else if (l.barlineFlash || l.playheadFlash) mv.mode = 'barline_pulse';
    else mv.mode = 'off';
    return mv.mode;
  }

  function setMetronomeLayer(score, key, enabled) {
    const mv = ensureScoreMetronomeVisual(score);
    if (!mv._multiActive) {
      const cur = resolveMetronomeLayers(mv);
      Object.assign(mv.layers, cur);
      mv._multiActive = true;
    }
    if (Object.prototype.hasOwnProperty.call(mv.layers, key)) {
      mv.layers[key] = Boolean(enabled);
    }
    syncMetronomeModeFromLayers(mv);
    return mv;
  }

  function setMetronomePresetMode(score, mode) {
    const mv = ensureScoreMetronomeVisual(score);
    mv._multiActive = false;
    mv.mode = mode || 'off';
    mv.barlineFlash = mode === 'barline_pulse' || mode === 'both';
    mv.layers.barlineFlash = mv.barlineFlash;
    mv.layers.playheadFlash = mode === 'barline_pulse' || mode === 'both';
    mv.layers.cornerDots = mode === 'corner_dots';
    mv.layers.pendulum = mode === 'corner_pendulum' || mode === 'both';
    mv.layers.conducting = mode === 'conducting';
    return mv;
  }

  function hash01(seed) {
    const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function parseColorRgba(hex, alpha) {
    if (typeof hexToRgbaStr === 'function') return hexToRgbaStr(hex, alpha);
    return `rgba(0, 113, 227, ${alpha})`;
  }

  function computeCumulativeBeats(score, barIdx, beatInBar) {
    const measures = score?.measures || [];
    const fallbackBpb = Math.max(1, Number(score?.beatsPerBar) || 4);
    const limit = Math.max(0, Math.min(measures.length, Math.floor(barIdx || 0)));
    let sum = 0;
    for (let i = 0; i < limit; i++) {
      const eb = Number(measures[i]?.effectiveBeats);
      sum += Number.isFinite(eb) && eb > 0 ? eb : fallbackBpb;
    }
    return sum + Math.max(0, Number(beatInBar) || 0);
  }

  function resolveSegmentBars(measures, barIdx, score, cfg) {
    const list = Array.isArray(measures) ? measures : [];
    if (!list.length) return { bars: [], startIdx: 0, endIdx: 0, nextBars: [], effectiveMode: 'row', label: '' };
    const idx = Math.max(0, Math.min(list.length - 1, barIdx || 0));
    const m = list[idx];
    const rawMode = cfg?.segmentMode || 'auto';
    const flowMode = cfg?.flowMode || 'pointer_scroll';
    let effMode = rawMode;
    if (rawMode === 'auto') {
      if (flowMode === 'cinema_focus' || flowMode === 'cinema_dissolve') effMode = '1bar';
      else effMode = 'row';
    }

    let startIdx = idx;
    let endIdx = idx + 1;
    let nextBars = [];

    if (effMode === '1bar' || effMode === 'beat_chunk') {
      startIdx = idx;
      endIdx = idx + 1;
      if (idx + 1 < list.length) nextBars = [list[idx + 1]];
    } else if (effMode === '2bar' || effMode === '4bar') {
      const span = effMode === '2bar' ? 2 : 4;
      startIdx = Math.floor(idx / span) * span;
      endIdx = Math.min(list.length, startIdx + span);
      if (endIdx < list.length) nextBars = list.slice(endIdx, Math.min(list.length, endIdx + span));
    } else if (effMode === 'custom_phrase') {
      const rawBreaks = Array.isArray(cfg?.customBreaks) ? cfg.customBreaks : [];
      const breaks = [...new Set([1, ...rawBreaks.map((n) => Math.max(1, Math.min(list.length, Math.round(Number(n) || 1))))])].sort((a, b) => a - b);
      let segStart = 0;
      let segEnd = list.length;
      for (let bi = 0; bi < breaks.length; bi++) {
        const bStart = breaks[bi] - 1;
        const bEnd = bi + 1 < breaks.length ? breaks[bi + 1] - 1 : list.length;
        if (idx >= bStart && idx < bEnd) {
          segStart = bStart;
          segEnd = bEnd;
          if (bi + 1 < breaks.length) {
            const nEnd = bi + 2 < breaks.length ? breaks[bi + 2] - 1 : list.length;
            nextBars = list.slice(bEnd, nEnd);
          }
          break;
        }
      }
      startIdx = segStart;
      endIdx = Math.max(segStart + 1, segEnd);
    } else if (effMode === 'page') {
      const pIdx = m?.origBox?.pageIdx || 0;
      const pageIndices = [];
      for (let i = 0; i < list.length; i++) {
        if ((list[i]?.origBox?.pageIdx || 0) === pIdx) pageIndices.push(i);
      }
      startIdx = pageIndices.length ? pageIndices[0] : idx;
      endIdx = pageIndices.length ? pageIndices[pageIndices.length - 1] + 1 : idx + 1;
      if (endIdx < list.length) {
        const nextP = list[endIdx]?.origBox?.pageIdx || (pIdx + 1);
        nextBars = list.filter((x) => (x?.origBox?.pageIdx || 0) === nextP);
      }
    } else {
      const pIdx = m?.origBox?.pageIdx || 0;
      const rNum = m?.row || 0;
      const rowIndices = [];
      for (let i = 0; i < list.length; i++) {
        if ((list[i]?.origBox?.pageIdx || 0) === pIdx && (list[i]?.row || 0) === rNum) rowIndices.push(i);
      }
      startIdx = rowIndices.length ? rowIndices[0] : idx;
      endIdx = rowIndices.length ? rowIndices[rowIndices.length - 1] + 1 : idx + 1;
      if (endIdx < list.length) {
        const nm = list[endIdx];
        const np = nm?.origBox?.pageIdx || 0;
        const nr = nm?.row || 0;
        nextBars = list.filter((x) => (x?.origBox?.pageIdx || 0) === np && (x?.row || 0) === nr);
      }
    }

    const bars = list.slice(startIdx, endIdx).filter((x) => x && x.origBox);
    const firstBar = bars[0]?.bar || (startIdx + 1);
    const lastBar = bars[bars.length - 1]?.bar || endIdx;
    const label = bars.length > 1 ? `第${firstBar}-${lastBar}小节` : `第${firstBar}小节`;
    return {
      bars: bars.length ? bars : [m],
      startIdx,
      endIdx,
      nextBars: nextBars.filter((x) => x && x.origBox),
      effectiveMode: effMode,
      label
    };
  }

  function computeTransitionState(score, barIdx, beatInBar, segStartIdx, cfg, isCountIn, customElapsedBeats = null) {
    const tMode = cfg?.transitionMode || 'none';
    if (isCountIn || tMode === 'none') {
      return { alpha: 1, dxFrac: 0, dyFrac: 0, scale: 1, curlProgress: 1 };
    }
    const isFirstEver = segStartIdx <= 0 && customElapsedBeats === null;
    if (isFirstEver) {
      return { alpha: 1, dxFrac: 0, dyFrac: 0, scale: 1, curlProgress: 1 };
    }
    const bpm = Math.max(24, Number(score?.bpm) || 96);
    const transSec = Math.max(0.08, Math.min(0.8, (Number(cfg?.transitionMs) || 260) / 1000));
    let elapsedBeats = customElapsedBeats;
    if (elapsedBeats === null) {
      const segStartBeats = computeCumulativeBeats(score, segStartIdx, 0);
      const curBeats = computeCumulativeBeats(score, barIdx, beatInBar);
      elapsedBeats = Math.max(0, curBeats - segStartBeats);
    }
    const elapsedSec = elapsedBeats * (60 / bpm);
    if (elapsedSec >= transSec) {
      return { alpha: 1, dxFrac: 0, dyFrac: 0, scale: 1, curlProgress: 1 };
    }
    const rawT = Math.max(0, Math.min(1, elapsedSec / transSec));
    const ease = 1 - Math.pow(1 - rawT, 3);
    if (tMode === 'crossfade') return { alpha: 0.15 + 0.85 * ease, dxFrac: 0, dyFrac: 0, scale: 1, curlProgress: 1 };
    if (tMode === 'slide_left') return { alpha: 0.25 + 0.75 * ease, dxFrac: (1 - ease) * 0.14, dyFrac: 0, scale: 1, curlProgress: 1 };
    if (tMode === 'slide_up') return { alpha: 0.25 + 0.75 * ease, dxFrac: 0, dyFrac: (1 - ease) * 0.20, scale: 1, curlProgress: 1 };
    if (tMode === 'zoom_pop') return { alpha: 0.20 + 0.80 * ease, dxFrac: 0, dyFrac: 0, scale: 0.91 + 0.09 * ease, curlProgress: 1 };
    if (tMode === 'page_curl') return { alpha: 0.45 + 0.55 * ease, dxFrac: (1 - ease) * 0.05, dyFrac: 0, scale: 1, curlProgress: ease };
    return { alpha: 1, dxFrac: 0, dyFrac: 0, scale: 1, curlProgress: 1 };
  }

  function drawBackingPlate(c, x, y, w, h, cfg) {
    const plate = cfg?.backingPlate || 'none';
    if (plate === 'none' || w <= 4 || h <= 4) return;
    const alpha = Math.max(0.15, Math.min(1, Number(cfg?.backingAlpha) || 0.82));
    c.save();
    if (plate === 'frosted_dark') {
      c.fillStyle = `rgba(16, 19, 27, ${alpha.toFixed(2)})`;
      c.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    } else if (plate === 'soft_card') {
      c.fillStyle = `rgba(248, 250, 252, ${alpha.toFixed(2)})`;
      c.strokeStyle = 'rgba(15, 23, 42, 0.10)';
    } else {
      c.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      c.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    }
    c.lineWidth = 1;
    const pad = 8;
    const rx = Math.max(2, x - pad);
    const ry = Math.max(2, y - pad);
    const rw = Math.max(12, w + pad * 2);
    const rh = Math.max(12, h + pad * 2);
    c.beginPath();
    if (c.roundRect) c.roundRect(rx, ry, rw, rh, 12);
    else c.rect(rx, ry, rw, rh);
    c.fill();
    c.stroke();
    c.restore();
  }

  function computeSafeVerticalWindow(topN, botN, pageIdx, allMeasures, score) {
    const padT = ((typeof state !== 'undefined' && state.rowPadOffsets && state.rowPadOffsets.top !== undefined) ? state.rowPadOffsets.top : 3) * 0.0068;
    const padB = ((typeof state !== 'undefined' && state.rowPadOffsets && state.rowPadOffsets.bottom !== undefined) ? state.rowPadOffsets.bottom : 3) * 0.0068;
    const shiftN = ((typeof state !== 'undefined' && state.rowShiftY) || 0) * 0.0045;

    let effPadT = padT;
    let effPadB = padB;
    let prevRowBot = null;
    let nextRowTop = null;
    const isolate = typeof state === 'undefined' || state.origIsolateSingleRow !== false;
    if (isolate && Array.isArray(allMeasures) && allMeasures.length > 1) {
      for (let i = 0; i < allMeasures.length; i++) {
        const ob = allMeasures[i]?.origBox;
        if (!ob || (ob.pageIdx || 0) !== pageIdx) continue;
        if (ob.sysY0 < topN - 0.008 && ob.sysY1 <= topN + 0.006) {
          if (prevRowBot === null || ob.sysY1 > prevRowBot) prevRowBot = ob.sysY1;
        }
        if (ob.sysY1 > botN + 0.008 && ob.sysY0 >= botN - 0.006) {
          if (nextRowTop === null || ob.sysY0 < nextRowTop) nextRowTop = ob.sysY0;
        }
      }
      if (prevRowBot !== null) {
        const gapAbove = Math.max(0, topN - prevRowBot);
        effPadT = Math.min(padT, gapAbove * 0.48);
      }
      if (nextRowTop !== null) {
        const gapBelow = Math.max(0, nextRowTop - botN);
        effPadB = Math.min(padB, gapBelow * 0.30);
      }
    }

    let y0 = Math.max(0, topN - effPadT + shiftN);
    let y1 = Math.min(1, botN + effPadB + shiftN);
    if (isolate && prevRowBot === null && score?.zones?.headerBotNorm > 0.04 && score.zones.headerBotNorm < topN) {
      const rawPadTop = (typeof state !== 'undefined' && state.rowPadOffsets && state.rowPadOffsets.top !== undefined) ? state.rowPadOffsets.top : 3;
      if (rawPadTop <= 9) y0 = Math.max(y0, score.zones.headerBotNorm + 0.002 + shiftN);
    }
    if (y1 <= y0 + 0.012) y1 = Math.min(1, y0 + 0.04);
    return { y0, y1 };
  }

  function computeBarSourceBounds(measure, rowBars, sourceW, sourceH, cfg, staffFilter, allMeasures, score) {
    const b = measure.origBox || { x0: 0.05, x1: 0.95, sysY0: 0.15, sysY1: 0.55 };
    let topN = b.sysY0;
    let botN = b.sysY1;
    if (staffFilter && staffFilter !== 'all' && b.s5Y1 != null && b.tabY0 != null && b.tabY0 > b.s5Y1) {
      const mid = (b.s5Y1 + b.tabY0) * 0.5;
      if (staffFilter === 'tab') topN = mid;
      if (staffFilter === 'staff') botN = mid;
    }
    const vWin = computeSafeVerticalWindow(topN, botN, b.pageIdx || 0, allMeasures, score);
    const sy0 = Math.max(0, vWin.y0 * sourceH);
    const sy1 = Math.min(sourceH, vWin.y1 * sourceH);

    const rawX0 = b.x0 * sourceW;
    const rawX1 = b.x1 * sourceW;
    const trimPx = Math.max(0, Number(cfg.barlineTrimPx) || 0) * (sourceW / 1200);
    const isFirstInRow = !rowBars || rowBars[0] === measure;
    const isLastInRow = !rowBars || rowBars[rowBars.length - 1] === measure;

    let trimL = 0;
    let trimR = 0;
    if (cfg.barlineCutMode === 'trim_all') {
      trimL = trimPx;
      trimR = trimPx;
    } else if (cfg.barlineCutMode === 'trim_ends') {
      if (isFirstInRow) trimL = trimPx;
      if (isLastInRow || measure.isFinalBar) trimR = trimPx * 1.15;
    }

    const maxTrim = Math.max(0, (rawX1 - rawX0) * 0.22);
    const sx0 = Math.min(rawX1 - 2, rawX0 + Math.min(trimL, maxTrim));
    const sx1 = Math.max(sx0 + 2, rawX1 - Math.min(trimR, maxTrim));
    return { sx: sx0, sy: sy0, sw: Math.max(2, sx1 - sx0), sh: Math.max(2, sy1 - sy0), rawX0, rawX1 };
  }

  // Cache per-row 5-line / 6-line staff vertical anchors so row-wrap stitching aligns
  // all horizontal staff lines at the exact same screen Y (0.0px vertical jump).
  const rowStaffAnchorCache = new Map();

  function resolveRowStaffAnchor(score, pageIdx, rowBars, srcImg, staffFilter, sy0, sy1) {
    const srcW = Math.max(1, srcImg?.width || 1);
    const srcH = Math.max(1, srcImg?.height || 1);
    const sampleBar = (rowBars && rowBars[0]) || null;
    const ob = sampleBar?.origBox;
    if (ob) {
      if (staffFilter === 'tab' && ob.tabY0 != null && ob.sysStaffBotNorm != null && ob.sysStaffBotNorm > ob.tabY0 + 0.01) {
        return { topPx: ob.tabY0 * srcH, botPx: ob.sysStaffBotNorm * srcH };
      }
      if (ob.staffTopNorm != null && ob.staffBotNorm != null && ob.staffBotNorm > ob.staffTopNorm + 0.01) {
        return { topPx: ob.staffTopNorm * srcH, botPx: ob.staffBotNorm * srcH };
      }
    }
    const rKey = `${score?.id || 'sc'}:${pageIdx}:${sampleBar?.row ?? 0}:${staffFilter || 'all'}:${srcW}x${srcH}`;
    if (rowStaffAnchorCache.has(rKey)) {
      const cached = rowStaffAnchorCache.get(rKey);
      return { topPx: cached.topNorm * srcH, botPx: cached.botNorm * srcH };
    }
    let topNorm = (sy0 + (sy1 - sy0) * 0.26) / srcH;
    let botNorm = (sy0 + (sy1 - sy0) * 0.74) / srcH;
    if (typeof document !== 'undefined' && srcImg && typeof srcImg === 'object' && ob && srcH >= 24) {
      try {
        const rx0 = Math.min(...rowBars.map((b) => b.origBox?.x0 ?? 0.05));
        const rx1 = Math.max(...rowBars.map((b) => b.origBox?.x1 ?? 0.95));
        const cropX = Math.max(0, Math.round(rx0 * srcW));
        const cropW = Math.max(24, Math.min(srcW - cropX, Math.round((rx1 - rx0) * srcW)));
        const cropY = Math.max(0, Math.floor(sy0));
        const cropH = Math.max(16, Math.min(srcH - cropY, Math.ceil(sy1 - sy0)));
        const probeW = Math.min(320, cropW);
        const probeCnv = document.createElement('canvas');
        probeCnv.width = probeW;
        probeCnv.height = cropH;
        const pCtx = probeCnv.getContext('2d', { willReadFrequently: true });
        pCtx.drawImage(srcImg, cropX, cropY, cropW, cropH, 0, 0, probeW, cropH);
        const rgba = pCtx.getImageData(0, 0, probeW, cropH).data;
        probeCnv.width = probeCnv.height = 0;
        let transCnt = 0;
        for (let i = 3; i < rgba.length; i += 16) if (rgba[i] < 40) transCnt++;
        const isAlphaMatte = transCnt > (rgba.length / 16) * 0.25;
        const isInk = (x, y) => {
          const idx = (y * probeW + x) * 4;
          const a = rgba[idx + 3];
          if (isAlphaMatte) return a > 95;
          return a > 80 && (rgba[idx] * 0.299 + rgba[idx + 1] * 0.587 + rgba[idx + 2] * 0.114) < 182;
        };
        const rowDensity = new Float32Array(cropH);
        const maxThin = Math.max(3, Math.round(srcH / 280));
        for (let y = 1; y < cropH - 1; y++) {
          let hits = 0;
          let tot = 0;
          for (let x = 2; x < probeW - 2; x += 2) {
            tot++;
            if (!isInk(x, y)) continue;
            let run = 1;
            for (let d = 1; d <= maxThin + 1 && y - d >= 0; d++) { if (isInk(x, y - d)) run++; else break; }
            for (let d = 1; d <= maxThin + 1 && y + d < cropH; d++) { if (isInk(x, y + d)) run++; else break; }
            hits += run <= maxThin ? 1.0 : 0.2;
          }
          rowDensity[y] = hits / Math.max(1, tot);
        }
        let best = null;
        const minG = Math.max(3, cropH * 0.045);
        const maxG = Math.min(36, cropH / 3.8);
        for (const nLines of [5, 6]) {
          for (let g = minG; g <= maxG; g += 0.5) {
            const span = g * (nLines - 1);
            if (span >= cropH - 2) break;
            for (let ty = 1; ty + span < cropH - 1; ty++) {
              let sum = 0;
              let minT = 1;
              for (let k = 0; k < nLines; k++) {
                const yy = Math.round(ty + k * g);
                const v = Math.max(rowDensity[yy] || 0, ((rowDensity[yy - 1] || 0) + (rowDensity[yy + 1] || 0)) * 0.48);
                sum += v;
                if (v < minT) minT = v;
              }
              let sc = (sum / nLines) * 0.72 + minT * 0.28;
              if (nLines === 6 && minT < 0.24) sc *= 0.85;
              if (!best || sc > best.sc) best = { ty, by: ty + span, sc };
            }
          }
        }
        if (best && best.sc >= 0.16) {
          topNorm = (cropY + best.ty) / srcH;
          botNorm = (cropY + best.by) / srcH;
          if (staffFilter !== 'tab') {
            for (const rb of rowBars) {
              if (rb?.origBox && rb.origBox.staffTopNorm == null) {
                rb.origBox.staffTopNorm = topNorm;
                rb.origBox.staffBotNorm = botNorm;
              }
            }
          }
        }
      } catch (_) {}
    }
    if (rowStaffAnchorCache.size > 256) rowStaffAnchorCache.clear();
    rowStaffAnchorCache.set(rKey, { topNorm, botNorm });
    return { topPx: topNorm * srcH, botPx: botNorm * srcH };
  }

  function drawSeamlessSliceWithLeftBlend(ctx, src, sx, sy, sw, sh, dx, dy, dw, dh, blendLeftPx = 0) {
    const drawSrc = (c2, s2, x0, y0, w0, h0, x1, y1, w1, h1) => {
      if (globalScope.ImageSharpPdf && typeof globalScope.ImageSharpPdf.drawCrispDownscaled === 'function') {
        globalScope.ImageSharpPdf.drawCrispDownscaled(c2, s2, x0, y0, w0, h0, x1, y1, w1, h1, { crispAlpha: true });
      } else {
        c2.drawImage(s2, x0, y0, w0, h0, x1, y1, w1, h1);
      }
    };
    if (blendLeftPx <= 1.5 || dw <= 12) {
      drawSrc(ctx, src, sx, sy, sw, sh, dx, dy, dw, dh);
      return;
    }
    const bPx = Math.min(dw * 0.32, blendLeftPx);
    const srcBlendW = (bPx / Math.max(1, dw)) * sw;
    // Draw main non-blended body cleanly
    drawSrc(ctx, src, sx + srcBlendW, sy, Math.max(1, sw - srcBlendW), sh, dx + bPx, dy, Math.max(1, dw - bPx), dh);
    // Soft-ramp left overlap strip in 4 micro-bands so staff lines fuse without sharp seam cut
    const steps = 4;
    for (let k = 0; k < steps; k++) {
      const f0 = k / steps;
      const f1 = (k + 1) / steps;
      ctx.save();
      ctx.globalAlpha *= (k + 1) / (steps + 0.3);
      drawSrc(
        ctx,
        src,
        sx + srcBlendW * f0,
        sy,
        Math.max(0.5, srcBlendW * (f1 - f0)),
        sh,
        dx + bPx * f0,
        dy,
        Math.max(0.5, bPx * (f1 - f0) + 0.4),
        dh
      );
      ctx.restore();
    }
  }

  function applyHorizontalFeatherMask(ctx, w, h, leftPx, rightPx) {
    if (leftPx <= 0 && rightPx <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    const lStop = Math.min(0.45, Math.max(0, leftPx / Math.max(1, w)));
    const rStop = Math.max(0.55, Math.min(1, 1 - rightPx / Math.max(1, w)));
    if (lStop > 0.001) {
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(lStop, 'rgba(0,0,0,1)');
    } else {
      grad.addColorStop(0, 'rgba(0,0,0,1)');
    }
    if (rStop < 0.999) {
      grad.addColorStop(rStop, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      grad.addColorStop(1, 'rgba(0,0,0,1)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Apply sweep-dissolve (played ink behind playhead dissolves + emits deterministic ink dust)
  // or beat-coalesce (upcoming ink ahead of playhead condenses from soft mist into sharp focus)
  function applyPlayheadInkMaskAndParticles(ctx, w, h, playheadX, mode, cfg, seedBase, inkHex, accHex, bandY0, bandY1) {
    const strength = Math.max(0.15, Math.min(1.0, Number(cfg.dissolveStrength) || 0.85));
    const px = Math.max(-40, Math.min(w + 40, playheadX));
    const yMin = Number.isFinite(bandY0) ? Math.max(0, bandY0) : h * 0.16;
    const yMax = Number.isFinite(bandY1) ? Math.min(h, Math.max(yMin + 12, bandY1)) : h * 0.84;
    const ySpan = Math.max(12, yMax - yMin);

    if (mode === 'sweep_dissolve' || mode === 'cinema_dissolve') {
      const fadeSpan = Math.max(36, Math.min(w * 0.28, 120 * strength));
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      const g = ctx.createLinearGradient(px - fadeSpan, 0, px + 8, 0);
      const residual = Math.max(0.02, 0.24 * (1 - strength));
      g.addColorStop(0, `rgba(0,0,0,${residual.toFixed(3)})`);
      g.addColorStop(0.65, `rgba(0,0,0,${(0.38 + (1 - strength) * 0.35).toFixed(3)})`);
      g.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      // Deterministic ink-dust motes drifting gently behind playhead
      const moteCount = Math.round(28 * strength);
      ctx.save();
      for (let i = 0; i < moteCount; i++) {
        const u = hash01(seedBase * 19.3 + i * 7.13);
        const v = hash01(seedBase * 31.7 + i * 11.41);
        const phase = (u + (px / Math.max(120, w)) * 1.45) % 1;
        const mx = px - phase * fadeSpan * 1.05;
        if (mx < 0 || mx > w) continue;
        const my = yMin + v * ySpan - phase * (8 + u * 18);
        const r = Math.max(1.0, (1 - phase) * (2.6 + (i % 3) * 0.9));
        const alpha = Math.sin(phase * Math.PI) * 0.58 * strength;
        if (alpha <= 0.02) continue;
        ctx.fillStyle = i % 4 === 0 ? parseColorRgba(accHex, alpha) : parseColorRgba(inkHex, alpha * 0.85);
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (mode === 'beat_coalesce') {
      const leadSpan = Math.max(44, Math.min(w * 0.34, 150 * strength));
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      const g = ctx.createLinearGradient(px - 6, 0, px + leadSpan, 0);
      const ghostAlpha = Math.max(0.08, 0.36 * (1 - strength * 0.65));
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.28, 'rgba(0,0,0,1)');
      g.addColorStop(0.75, `rgba(0,0,0,${(0.45 + ghostAlpha * 0.4).toFixed(3)})`);
      g.addColorStop(1, `rgba(0,0,0,${ghostAlpha.toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      // Converging focus particles pulling toward upcoming beat
      const moteCount = Math.round(24 * strength);
      ctx.save();
      for (let i = 0; i < moteCount; i++) {
        const u = hash01(seedBase * 23.1 + i * 5.7);
        const v = hash01(seedBase * 13.7 + i * 9.3);
        const distFrac = (u + 0.15) % 1;
        const mx = px + 8 + distFrac * leadSpan * 0.92;
        if (mx < 0 || mx > w) continue;
        const spread = distFrac * 16;
        const my = yMin + v * ySpan + (i % 2 === 0 ? -spread : spread);
        const alpha = (1 - distFrac) * 0.45 * strength;
        if (alpha <= 0.02) continue;
        ctx.fillStyle = i % 3 === 0 ? parseColorRgba(accHex, alpha) : parseColorRgba(inkHex, alpha * 0.72);
        ctx.beginPath();
        ctx.arc(mx, my, 1.3 + (1 - distFrac) * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (mode === 'karaoke_highlight') {
      const span = Math.max(10, Math.min(48, 24 * strength));
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      const g = ctx.createLinearGradient(px - span, 0, px + 6, 0);
      g.addColorStop(0, parseColorRgba(accHex, Math.min(1, 0.78 + strength * 0.22)));
      g.addColorStop(0.82, parseColorRgba(accHex, Math.min(1, 0.85 + strength * 0.15)));
      g.addColorStop(1, parseColorRgba(accHex, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, Math.max(0, Math.min(w, px + 6)), h);
      ctx.restore();
    } else if (mode === 'spotlight_follow') {
      const spotHalf = Math.max(48, Math.min(w * 0.28, w * (0.11 + strength * 0.13)));
      const floorA = Math.max(0.14, 0.42 * (1 - strength * 0.55));
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      const g = ctx.createLinearGradient(0, 0, w, 0);
      const pNorm = Math.max(0, Math.min(1, px / Math.max(1, w)));
      const hNorm = Math.max(0.04, Math.min(0.45, spotHalf / Math.max(1, w)));
      const l0 = Math.max(0, pNorm - hNorm);
      const l1 = Math.max(0, pNorm - hNorm * 0.38);
      const r1 = Math.min(1, pNorm + hNorm * 0.38);
      const r0 = Math.min(1, pNorm + hNorm);
      g.addColorStop(0, `rgba(0,0,0,${floorA.toFixed(3)})`);
      if (l0 > 0.001) g.addColorStop(l0, `rgba(0,0,0,${floorA.toFixed(3)})`);
      g.addColorStop(l1, 'rgba(0,0,0,1)');
      g.addColorStop(r1, 'rgba(0,0,0,1)');
      if (r0 < 0.999) g.addColorStop(r0, `rgba(0,0,0,${floorA.toFixed(3)})`);
      g.addColorStop(1, `rgba(0,0,0,${floorA.toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  function drawCroppedChordOverlay(c, cw, ch, score, barIdx, imgs, matteColorArg, isWhiteInk, isTransparentBg, accHex, topOffset = 0) {
    const crops = Array.isArray(score?.chordCrops) ? score.chordCrops : [];
    const mode = score?.chordCropMode || 'off';
    if (!crops.length || mode === 'off' || !imgs || !imgs.length) return 0;

    const curBarNum = barIdx + 1;
    let activeCrops = crops;
    if (mode === 'sync_bar') {
      const matched = crops.filter((cr) => {
        if (cr.scope === 'global') return false;
        const sB = Number(cr.startBar) || 1;
        const eB = Number(cr.endBar) || sB;
        return curBarNum >= sB && curBarNum <= eB;
      });
      activeCrops = matched.length ? matched : crops.filter((cr) => cr.scope === 'global').slice(0, 4);
      if (!activeCrops.length) activeCrops = [crops[Math.min(crops.length - 1, barIdx % crops.length)]];
    } else {
      const globals = crops.filter((cr) => cr.scope === 'global');
      activeCrops = (globals.length ? globals : crops).slice(0, 8);
    }

    const pct = Math.max(12, Math.min(38, Number(score.chordCropHeightPct) || 22));
    const minStripH = ch < 240 ? Math.max(24, Math.round(ch * 0.16)) : 42;
    const stripH = Math.max(minStripH, Math.round(ch * (pct / 100)));
    const padX = ch < 240 ? 8 : 12;
    const padY = ch < 240 ? 3 : 6;
    const gap = ch < 240 ? 6 : 8;
    const innerH = Math.max(18, stripH - padY * 2);
    const maxSlotW = Math.max(46, (cw - padX * 2 - gap * (activeCrops.length - 1)) / Math.max(1, activeCrops.length));

    // Measure each crop aspect ratio to center the strip neatly
    const items = [];
    let totalW = 0;
    for (const cr of activeCrops) {
      const pIdx = Math.min(imgs.length - 1, Math.max(0, Number(cr.pageIdx) || 0));
      const srcImg = imgs[pIdx];
      if (!srcImg) continue;
      const srcMatte = isTransparentBg && typeof getOrBuildTransparentScoreMatte === 'function'
        ? getOrBuildTransparentScoreMatte(score.id, pIdx, srcImg, matteColorArg, typeof state !== 'undefined' ? state.matteCleanStrength : 38, true)
        : srcImg;
      if (!srcMatte) continue;
      const sw = Math.max(4, (cr.x1 - cr.x0) * srcMatte.width);
      const sh = Math.max(4, (cr.y1 - cr.y0) * srcMatte.height);
      const scale = Math.min(maxSlotW / sw, innerH / sh);
      const minCardSide = ch < 240 ? 14 : 20;
      const dw = Math.max(minCardSide, sw * scale);
      const dh = Math.max(minCardSide, sh * scale);
      items.push({ cr, srcMatte, sx: cr.x0 * srcMatte.width, sy: cr.y0 * srcMatte.height, sw, sh, dw, dh });
      totalW += dw;
    }
    if (!items.length) return 0;
    totalW += gap * (items.length - 1);

    c.save();
    let curX = (cw - totalW) * 0.5;
    for (const it of items) {
      const cardY = topOffset + padY + (innerH - it.dh) * 0.5;
      if (!isTransparentBg) {
        c.fillStyle = isWhiteInk ? 'rgba(20, 23, 31, 0.58)' : 'rgba(255, 255, 255, 0.88)';
        c.strokeStyle = isWhiteInk ? 'rgba(255, 255, 255, 0.16)' : 'rgba(20, 23, 31, 0.10)';
        c.lineWidth = 1;
        c.beginPath();
        if (c.roundRect) c.roundRect(curX - 4, cardY - 3, it.dw + 8, it.dh + 6, 8);
        else c.rect(curX - 4, cardY - 3, it.dw + 8, it.dh + 6);
        c.fill();
        c.stroke();
      } else if (mode === 'sync_bar') {
        c.strokeStyle = parseColorRgba(accHex, 0.42);
        c.lineWidth = 1.4;
        c.beginPath();
        if (c.roundRect) c.roundRect(curX - 4, cardY - 3, it.dw + 8, it.dh + 6, 8);
        else c.rect(curX - 4, cardY - 3, it.dw + 8, it.dh + 6);
        c.stroke();
      }
      drawSeamlessSliceWithLeftBlend(c, it.srcMatte, it.sx, it.sy, it.sw, it.sh, curX, cardY, it.dw, it.dh, 0);
      curX += it.dw + gap;
    }
    c.restore();
    return stripH + 4;
  }

  function maskOutCroppedChordBoxes(ctx, score, pageIdx, drawX, drawY, drawW, drawH) {
    if (!score || score.chordCropMode === 'off' || score.chordCropStripHide === false) return;
    const crops = (score.chordCrops || []).filter((cr) => (Number(cr.pageIdx) || 0) === pageIdx);
    if (!crops.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    for (const cr of crops) {
      const rx = drawX + cr.x0 * drawW;
      const ry = drawY + cr.y0 * drawH;
      const rw = Math.max(1, (cr.x1 - cr.x0) * drawW);
      const rh = Math.max(1, (cr.y1 - cr.y0) * drawH);
      ctx.fillRect(rx, ry, rw, rh);
    }
    ctx.restore();
  }

  // Main motion renderer for original matted score pages.
  // Returns { px, my0, my1, handled: true } when it renders the page, or null to fall back.
  function renderMotionMattedScore(params) {
    const {
      c, foreground = c, cw, ch, score, barIdx, beatInBar, isCountIn,
      imgs, mode, customInkHex, customAccHex, zoomMul,
      showBarNum, showPlayhead, showSongTitle, showTempoTime,
      isTransparentBg, isWhiteInk
    } = params;
    const fillScoreText = (context, ...args) => {
      if (typeof scoreFillText === 'function') scoreFillText(context, ...args);
    };

    const cfg = ensureScoreMotionConfig(score);
    const flowMode = cfg.flowMode || 'pointer_scroll';
    const accHex = customAccHex || cfg.playheadColor || (isWhiteInk ? '#38BDF8' : '#0071E3');
    const inkHex = customInkHex || (isWhiteInk ? '#FFFFFF' : '#14171F');
    const matteColorArg = customInkHex ? customInkHex : (isWhiteInk ? 'white' : 'dark');
    const cleanStrength = typeof state !== 'undefined' ? state.matteCleanStrength : 38;

    const topHeaderReserve = (showSongTitle || showTempoTime) ? Math.min(28, ch * 0.14) : 0;
    const chordReserve = drawCroppedChordOverlay(
      c, cw, ch - topHeaderReserve, score, barIdx, imgs, matteColorArg, isWhiteInk, isTransparentBg, accHex, topHeaderReserve
    );
    const regionTop = topHeaderReserve + chordReserve;
    const regionH = Math.max(48, ch - regionTop);

    if (topHeaderReserve > 0) {
      const parts = [];
      if (showSongTitle && score.title) parts.push(score.title);
      if (showTempoTime) parts.push(`♩=${score.bpm} (${score.beatsPerBar}/${score.beatUnit})`);
      if (parts.length) {
        foreground.save();
        foreground.font = `700 ${Math.max(11, Math.round(topHeaderReserve * 0.56))}px "Inter", "OpenScoreFlow CJK", "OpenScoreFlow Music"`;
        foreground.fillStyle = inkHex;
        foreground.textAlign = 'center';
        foreground.textBaseline = 'middle';
        fillScoreText(foreground, parts.join('  ·  '), cw * 0.5, topHeaderReserve * 0.52);
        foreground.restore();
      }
    }

    const measures = score.measures || [];
    const m = measures[barIdx] || measures[0];
    if (!m || !m.origBox) return null;
    const drawBarLabel = (text, x, y) => {
      foreground.save();
      foreground.fillStyle = accHex;
      foreground.font = '700 11px "Inter", "OpenScoreFlow CJK", "OpenScoreFlow Music"';
      foreground.textAlign = 'left';
      foreground.textBaseline = 'bottom';
      fillScoreText(foreground, text, x, y);
      foreground.restore();
    };

    const getSourceForPage = (pIdx) => {
      const clamped = Math.min(imgs.length - 1, Math.max(0, pIdx || 0));
      const img = imgs[clamped];
      if (!img) return { src: null, pageIdx: clamped, staffFilter: 'all' };
      const pageCfg = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(score, clamped) : null;
      const src = mode === 'opaque'
        ? img
        : getOrBuildTransparentScoreMatte(score.id, clamped, img, matteColorArg, cleanStrength, true);
      if (!src || !src.width || !src.height) return { src: null, pageIdx: clamped, staffFilter: 'all' };
      return { src, pageIdx: clamped, staffFilter: pageCfg?.staff || 'all' };
    };

    const getRowBars = (measure) => {
      const pIdx = measure.origBox?.pageIdx || 0;
      return measures.filter((x) => x.origBox && (x.origBox.pageIdx || 0) === pIdx && (x.row || 0) === (measure.row || 0));
    };

    const beatsPerBar = Math.max(0.5, Number(m.effectiveBeats || score.beatsPerBar) || 4);
    const barProgress = isCountIn ? 0 : Math.max(0, Math.min(1, beatInBar / beatsPerBar));
    const featherPx = cfg.edgeBlurMode === 'hard' ? 0 : Math.max(6, Number(cfg.edgeFeatherPx) || 26);
    const beatIdxNow = Math.max(0, Math.floor(beatInBar));
    const beatFracNow = Math.max(0, beatInBar - beatIdxNow);
    const beatPulse = isCountIn ? 0 : Math.exp(-beatFracNow * (beatIdxNow === 0 ? 7.0 : 10.0));
    const bounceScale = flowMode === 'beat_bounce'
      ? (1 + beatPulse * (beatIdxNow === 0 ? 0.042 : 0.020) * Math.max(0.3, Number(cfg.dissolveStrength) || 0.85))
      : 1.0;
    const seg = resolveSegmentBars(measures, barIdx, score, cfg);

    const applyTransitionWrapper = (ctxTarget, centerX, centerY, trans, drawFn) => {
      ctxTarget.save();
      ctxTarget.globalAlpha *= trans.alpha;
      if (trans.curlProgress < 0.999) {
        const clipW = cw * (0.18 + 0.82 * trans.curlProgress);
        ctxTarget.beginPath();
        ctxTarget.rect(0, 0, clipW, ch);
        ctxTarget.clip();
      }
      const totalScale = trans.scale * bounceScale;
      if (trans.dxFrac || trans.dyFrac || Math.abs(totalScale - 1) > 0.001) {
        ctxTarget.translate(centerX + trans.dxFrac * cw, centerY + trans.dyFrac * ch);
        ctxTarget.scale(totalScale, totalScale);
        ctxTarget.translate(-centerX, -centerY);
      }
      drawFn();
      if (trans.curlProgress < 0.995) {
        const foldX = cw * (0.18 + 0.82 * trans.curlProgress);
        const foldW = Math.max(14, cw * 0.045 * (1 - trans.curlProgress * 0.6));
        const fg = ctxTarget.createLinearGradient(foldX - foldW, 0, foldX, 0);
        fg.addColorStop(0, 'rgba(0,0,0,0)');
        fg.addColorStop(0.7, 'rgba(0,0,0,0.10)');
        fg.addColorStop(1, 'rgba(0,0,0,0.22)');
        ctxTarget.fillStyle = fg;
        ctxTarget.fillRect(foldX - foldW, regionTop, foldW, regionH);
      }
      ctxTarget.restore();
    };

    const drawStitchedBarList = (targetCtx, barList, boxX, boxY, boxW, boxH, optsRender = {}) => {
      const forcePerBarCut = cfg.barlineCutMode === 'trim_all' || cfg.edgeBlurMode === 'cinema_blur';
      const groups = [];
      for (const bm of barList) {
        if (!bm || !bm.origBox) continue;
        const mIdx = measures.indexOf(bm);
        const pIdx = bm.origBox.pageIdx || 0;
        const rId = bm.row || 0;
        const prev = groups.length ? groups[groups.length - 1] : null;
        if (
          !forcePerBarCut &&
          prev &&
          prev.pageIdx === pIdx &&
          prev.row === rId &&
          mIdx >= 0 &&
          prev.lastIdx === mIdx - 1
        ) {
          prev.bars.push(bm);
          prev.lastIdx = mIdx;
        } else {
          groups.push({ pageIdx: pIdx, row: rId, bars: [bm], firstIdx: mIdx, lastIdx: mIdx });
        }
      }

      const slices = [];
      for (let gi = 0; gi < groups.length; gi++) {
        const grp = groups[gi];
        const info = getSourceForPage(grp.pageIdx);
        if (!info.src) continue;
        const firstBar = grp.bars[0];
        const lastBar = grp.bars[grp.bars.length - 1];
        const rb = getRowBars(firstBar);
        const slFirst = computeBarSourceBounds(firstBar, rb, info.src.width, info.src.height, cfg, info.staffFilter, measures, score);
        const slLast = lastBar === firstBar
          ? slFirst
          : computeBarSourceBounds(lastBar, rb, info.src.width, info.src.height, cfg, info.staffFilter, measures, score);
        let sx0 = slFirst.sx;
        const sx1 = Math.max(sx0 + 2, slLast.sx + slLast.sw);
        // Optional clef trim on row-wrap joins (when stitching end of Row A -> start of Row B)
        if (gi > 0 && cfg.trimRowClef && rb[0] === firstBar && firstBar.origBox.innerX0 > firstBar.origBox.x0 + 0.004) {
          sx0 = Math.min(sx1 - 6, Math.max(sx0, firstBar.origBox.innerX0 * info.src.width));
        }
        const sy = Math.min(slFirst.sy, slLast.sy);
        const syEnd = Math.max(slFirst.sy + slFirst.sh, slLast.sy + slLast.sh);
        const sh = Math.max(4, syEnd - sy);
        const sw = Math.max(4, sx1 - sx0);
        const anchor = resolveRowStaffAnchor(score, grp.pageIdx, rb, info.src, info.staffFilter, sy, syEnd);
        const staffSpanPx = Math.max(8, anchor.botPx - anchor.topPx);
        slices.push({
          bars: grp.bars,
          src: info.src,
          pageIdx: info.pageIdx,
          sx: sx0,
          sy,
          sw,
          sh,
          staffTopPx: anchor.topPx,
          staffBotPx: anchor.botPx,
          staffSpanPx,
          normWByStaff: sw / staffSpanPx,
          aboveStaffNorm: (anchor.topPx - sy) / staffSpanPx,
          belowStaffNorm: (syEnd - anchor.botPx) / staffSpanPx
        });
      }
      if (!slices.length) return null;

      const rawSeamPx = Number(cfg.seamOverlapPx) || 0;
      const seamPx = slices.length > 1 ? Math.max(-48, Math.min(28, rawSeamPx)) : 0;
      let totalNormWByStaff = 0;
      let maxAboveNorm = 0.35;
      let maxBelowNorm = 0.35;
      for (const it of slices) {
        totalNormWByStaff += it.normWByStaff;
        if (it.aboveStaffNorm > maxAboveNorm) maxAboveNorm = it.aboveStaffNorm;
        if (it.belowStaffNorm > maxBelowNorm) maxBelowNorm = it.belowStaffNorm;
      }
      const totalHeightUnits = Math.max(1.4, 1.0 + maxAboveNorm + maxBelowNorm);
      const availW = Math.max(24, boxW - seamPx * (slices.length - 1));
      const maxStaffHByHeight = (boxH * 0.92) / totalHeightUnits;
      const maxStaffHByWidth = availW / Math.max(0.25, totalNormWByStaff);
      const targetStaffSpanH = Math.min(maxStaffHByHeight, maxStaffHByWidth) * Math.min(1.35, zoomMul);

      const totalDrawW = Math.max(12, totalNormWByStaff * targetStaffSpanH + seamPx * (slices.length - 1));
      const totalEnvH = totalHeightUnits * targetStaffSpanH;
      const startX = boxX + (boxW - totalDrawW) * 0.5;
      const envTopY = boxY + (boxH - totalEnvH) * 0.5;
      // Exact screen Y for top staff line across ALL stitched rows!
      const screenStaffTopY = envTopY + maxAboveNorm * targetStaffSpanH;

      let cursorX = startX;
      let activeGeom = null;
      const se = score.stageElements || {};
      for (let si = 0; si < slices.length; si++) {
        const item = slices[si];
        const rowKey = item.bars && item.bars[0] ? (item.bars[0].row || 0) : si;
        const rowOff = (se.rowOffsets && se.rowOffsets[rowKey]) ? se.rowOffsets[rowKey] : { dx: 0, dy: 0 };
        const hasCur = item.bars.includes(m);
        const barZ = hasCur ? Math.max(0.70, Math.min(2.1, Number(se.barZoomMap && se.barZoomMap[m.bar]) || 1.0)) : 1.0;
        const scale = (targetStaffSpanH / item.staffSpanPx) * barZ;
        const dw = item.sw * scale;
        const dh = item.sh * scale;
        const drawX = cursorX + (Number(rowOff.dx) || 0);
        const dy = screenStaffTopY - (item.staffTopPx - item.sy) * scale + (Number(rowOff.dy) || 0);
        targetCtx.save();
        if (optsRender.dimAlpha != null) {
          targetCtx.globalAlpha *= optsRender.dimAlpha;
        } else if (!hasCur && cfg.edgeBlurMode === 'cinema_blur') {
          targetCtx.globalAlpha *= 0.60;
        }
        const blendLeft = (si > 0 && seamPx < -1.5) ? Math.min(18, -seamPx * 0.65) : 0;
        drawSeamlessSliceWithLeftBlend(targetCtx, item.src, item.sx, item.sy, item.sw, item.sh, drawX, dy, dw, dh, blendLeft);
        targetCtx.restore();
        if (hasCur) {
          // Map active bar `m` accurately inside this intact span
          const bBox = m.origBox;
          const barSrcX0 = Math.max(item.sx, bBox.x0 * item.src.width);
          const barSrcX1 = Math.min(item.sx + item.sw, bBox.x1 * item.src.width);
          const bLeft = drawX + (barSrcX0 - item.sx) * scale;
          const bRight = Math.max(bLeft + 6, drawX + (barSrcX1 - item.sx) * scale);
          activeGeom = {
            barLeft: bLeft,
            barRight: bRight,
            my0: dy,
            my1: dy + dh,
            px: bLeft + barProgress * (bRight - bLeft)
          };
        }
        cursorX += dw + seamPx;
      }
      return {
        left: startX,
        top: envTopY,
        width: totalDrawW,
        height: totalEnvH,
        activeGeom: activeGeom || { barLeft: startX, barRight: startX + totalDrawW, my0: envTopY, my1: envTopY + totalEnvH, px: startX + barProgress * totalDrawW }
      };
    };

    // ---- MODE 0A: FULL-PAGE SEGMENT MODE (按整页切分 + 翻页转场) ----
    if (seg.effectiveMode === 'page' && flowMode !== 'conveyor_flow') {
      const { src, pageIdx } = getSourceForPage(m.origBox.pageIdx || 0);
      if (!src) return null;
      const trans = computeTransitionState(score, barIdx, beatInBar, seg.startIdx, cfg, isCountIn);
      const pad = 12;
      const fit = Math.min((cw - pad * 2) / Math.max(1, src.width), (regionH - pad) / Math.max(1, src.height)) * Math.min(1.6, zoomMul);
      const dw = src.width * fit;
      const dh = src.height * fit;
      const dx = (cw - dw) * 0.5;
      const dy = regionTop + (regionH - dh) * 0.5;
      drawBackingPlate(c, dx, dy, dw, dh, cfg);
      const mx0 = dx + m.origBox.x0 * dw;
      const mx1 = dx + m.origBox.x1 * dw;
      const my0 = dy + m.origBox.sysY0 * dh;
      const my1 = dy + m.origBox.sysY1 * dh;
      const ptrNormX = typeof computeExactPointerNormX === 'function'
        ? computeExactPointerNormX(m, isCountIn ? 0 : beatInBar, beatsPerBar)
        : (m.origBox.x0 + barProgress * (m.origBox.x1 - m.origBox.x0));
      const px = dx + ptrNormX * dw;
      const sc = getScratch(cw, ch);
      const scx = sc.ctx;
      drawSeamlessSliceWithLeftBlend(scx, src, 0, 0, src.naturalWidth || src.width, src.naturalHeight || src.height, dx, dy, dw, dh, 0);
      maskOutCroppedChordBoxes(scx, score, pageIdx, dx, dy, dw, dh);
      if (flowMode === 'sweep_dissolve' || flowMode === 'beat_coalesce' || flowMode === 'karaoke_highlight' || flowMode === 'spotlight_follow') {
        applyPlayheadInkMaskAndParticles(scx, cw, ch, px, flowMode, cfg, barIdx + 1, inkHex, accHex, my0, my1);
      }
      applyTransitionWrapper(c, cw * 0.5, regionTop + regionH * 0.5, trans, () => {
        c.drawImage(sc.canvas, 0, 0);
      });
      if (showPlayhead) {
        c.save();
        c.fillStyle = parseColorRgba(accHex, 0.07);
        c.strokeStyle = parseColorRgba(accHex, 0.34);
        c.lineWidth = 1.4;
        c.beginPath();
        if (c.roundRect) c.roundRect(mx0, my0, Math.max(8, mx1 - mx0), Math.max(18, my1 - my0), 6);
        else c.rect(mx0, my0, Math.max(8, mx1 - mx0), Math.max(18, my1 - my0));
        c.fill();
        c.stroke();
        c.restore();
        drawStyledPlayhead(foreground, px, my0, my1, mx0, mx1, accHex, cfg);
      }
      if (showBarNum) {
        const txt = `第${pageIdx + 1}/${imgs.length}页 · 第${m.bar}小节`;
        drawBarLabel(txt, Math.max(12, dx + 4), Math.max(regionTop + 12, dy + 14));
      }
      return { px, my0, my1, barLeft: mx0, barRight: mx1, handled: true };
    }

    // ---- MODE 0B: BEAT-CHUNK SEGMENT MODE (按拍 / 半小节切分特写) ----
    if (seg.effectiveMode === 'beat_chunk' && flowMode !== 'conveyor_flow') {
      const { src, staffFilter } = getSourceForPage(m.origBox.pageIdx || 0);
      if (!src) return null;
      const rowBars = getRowBars(m);
      const fullSl = computeBarSourceBounds(m, rowBars, src.width, src.height, cfg, staffFilter, measures, score);
      const chunkBeats = Math.max(1, Math.min(beatsPerBar, Number(cfg.beatsPerChunk) || 2));
      const chunkCount = Math.max(1, Math.ceil(beatsPerBar / chunkBeats));
      const chunkIdx = isCountIn ? 0 : Math.min(chunkCount - 1, Math.floor(beatInBar / chunkBeats));
      const cStartFrac = (chunkIdx * chunkBeats) / beatsPerBar;
      const cEndFrac = Math.min(1, ((chunkIdx + 1) * chunkBeats) / beatsPerBar);
      const padFrac = 0.04;
      const sx0 = Math.max(fullSl.sx, fullSl.sx + (cStartFrac - padFrac) * fullSl.sw);
      const sx1 = Math.min(fullSl.sx + fullSl.sw, fullSl.sx + (cEndFrac + padFrac) * fullSl.sw);
      const sl = { sx: sx0, sy: fullSl.sy, sw: Math.max(4, sx1 - sx0), sh: fullSl.sh };
      const elapsedInChunk = Math.max(0, beatInBar - chunkIdx * chunkBeats);
      const trans = computeTransitionState(score, barIdx, beatInBar, barIdx === 0 && chunkIdx === 0 ? 0 : 1, cfg, isCountIn, elapsedInChunk);
      const fitScale = Math.min((cw - 48) / sl.sw, (regionH * 0.84) / sl.sh) * Math.min(1.4, zoomMul);
      const dw = sl.sw * fitScale;
      const dh = sl.sh * fitScale;
      const dx = (cw - dw) * 0.5;
      const dy = regionTop + (regionH - dh) * 0.5;
      drawBackingPlate(c, dx, dy, dw, dh, cfg);
      const localProg = Math.max(0, Math.min(1, (barProgress - cStartFrac) / Math.max(0.05, cEndFrac - cStartFrac)));
      const px = dx + localProg * dw;
      const sc = getScratch(cw, ch);
      const scx = sc.ctx;
      drawSeamlessSliceWithLeftBlend(scx, src, sl.sx, sl.sy, sl.sw, sl.sh, dx, dy, dw, dh, 0);
      if (flowMode === 'sweep_dissolve' || flowMode === 'beat_coalesce' || flowMode === 'karaoke_highlight' || flowMode === 'spotlight_follow' || flowMode === 'cinema_dissolve') {
        applyPlayheadInkMaskAndParticles(scx, cw, ch, px, flowMode, cfg, barIdx * 10 + chunkIdx + 1, inkHex, accHex, dy, dy + dh);
      }
      applyTransitionWrapper(c, cw * 0.5, regionTop + regionH * 0.5, trans, () => {
        if (featherPx > 0) {
          const bsc = getBlurScratch(Math.ceil(dw + 8), Math.ceil(dh + 8));
          bsc.ctx.drawImage(sc.canvas, Math.floor(dx - 4), Math.floor(dy - 4), bsc.canvas.width, bsc.canvas.height, 0, 0, bsc.canvas.width, bsc.canvas.height);
          applyHorizontalFeatherMask(bsc.ctx, bsc.canvas.width, bsc.canvas.height, featherPx, featherPx);
          c.drawImage(bsc.canvas, Math.floor(dx - 4), Math.floor(dy - 4));
        } else {
          c.drawImage(sc.canvas, 0, 0);
        }
      });
      if (showPlayhead) drawStyledPlayhead(foreground, px, dy, dy + dh, dx, dx + dw, accHex, cfg);
      if (showBarNum) {
        const txt = `第${m.bar}小节 · 第${chunkIdx + 1}/${chunkCount}拍段`;
        drawBarLabel(txt, dx + 4, Math.max(regionTop + 12, dy - 4));
      }
      return { px, my0: dy, my1: dy + dh, barLeft: dx, barRight: dx + dw, handled: true };
    }

    // ---- MODE 0C: DUAL RELAY (双段接力预读：上行当前演奏 + 下行预告下一段) ----
    if (flowMode === 'dual_relay') {
      const trans = computeTransitionState(score, barIdx, beatInBar, seg.startIdx, cfg, isCountIn);
      const topH = Math.round(regionH * 0.54);
      const botTop = regionTop + topH + 6;
      const botH = Math.max(36, regionH - topH - 8);
      const sc = getScratch(cw, ch);
      const scx = sc.ctx;
      const topGeom = drawStitchedBarList(scx, seg.bars, 14, regionTop + 6, cw - 28, topH - 10);
      if (!topGeom) return null;
      drawBackingPlate(c, topGeom.left, topGeom.top, topGeom.width, topGeom.height, cfg);
      applyTransitionWrapper(c, cw * 0.5, regionTop + topH * 0.5, trans, () => {
        if (featherPx > 0) {
          const bsc = getBlurScratch(cw, ch);
          bsc.ctx.drawImage(sc.canvas, 0, 0);
          applyHorizontalFeatherMask(bsc.ctx, cw, ch, featherPx, featherPx);
          c.drawImage(bsc.canvas, 0, 0);
        } else {
          c.drawImage(sc.canvas, 0, 0);
        }
      });
      if (seg.nextBars.length) {
        const nextGeom = drawStitchedBarList(c, seg.nextBars, 22, botTop + 12, cw - 44, botH - 14, { dimAlpha: 0.48 });
        if (nextGeom) {
          c.save();
          c.fillStyle = parseColorRgba(accHex, 0.72);
          c.font = '600 10px Inter, "OpenScoreFlow CJK"';
          c.textAlign = 'left';
          c.textBaseline = 'top';
          fillScoreText(c, `下一段预读 · 第${seg.nextBars[0].bar}小节起`, Math.max(16, nextGeom.left), Math.max(botTop, nextGeom.top - 12));
          c.restore();
        }
      }
      const ag = topGeom.activeGeom;
      if (showPlayhead) drawStyledPlayhead(foreground, ag.px, ag.my0, ag.my1, ag.barLeft, ag.barRight, accHex, cfg);
      if (showBarNum) {
        const txt = `${seg.label}（当前第${m.bar}小节）`;
        drawBarLabel(txt, Math.max(12, ag.barLeft), Math.max(regionTop + 11, ag.my0 - 2));
      }
      return { px: ag.px, my0: ag.my0, my1: ag.my1, barLeft: ag.barLeft, barRight: ag.barRight, handled: true };
    }

    // ---- MODE 1: CONVEYOR FLOW (谱面匀速流动，指针居中不动) ----
    if (flowMode === 'conveyor_flow') {
      const anchorX = Math.max(0.18, Math.min(0.62, Number(cfg.conveyorAnchorX) || 0.30)) * cw;
      const { src, pageIdx, staffFilter } = getSourceForPage(m.origBox.pageIdx || 0);
      if (!src) return null;
      const rowBars = getRowBars(m);
      const activeSlice = computeBarSourceBounds(m, rowBars, src.width, src.height, cfg, staffFilter, measures, score);
      const activeAnchor = resolveRowStaffAnchor(score, pageIdx, rowBars, src, staffFilter, activeSlice.sy, activeSlice.sy + activeSlice.sh);
      const activeStaffSpanPx = Math.max(8, activeAnchor.botPx - activeAnchor.topPx);
      // Compute canonical score-level vertical proportions so crossing row boundaries has 0.0px vertical/scale jump
      const aboveRatios = [];
      const belowRatios = [];
      const seenRowKeys = new Set();
      for (const bm of measures) {
        if (!bm?.origBox) continue;
        const rk = `${bm.origBox.pageIdx || 0}:${bm.row || 0}`;
        if (seenRowKeys.has(rk)) continue;
        seenRowKeys.add(rk);
        const pInfo = getSourceForPage(bm.origBox.pageIdx || 0);
        if (!pInfo.src) continue;
        const rbs = getRowBars(bm);
        const rSl = computeBarSourceBounds(bm, rbs, pInfo.src.width, pInfo.src.height, cfg, pInfo.staffFilter, measures, score);
        const rAnc = resolveRowStaffAnchor(score, pInfo.pageIdx, rbs, pInfo.src, pInfo.staffFilter, rSl.sy, rSl.sy + rSl.sh);
        const rSpan = Math.max(8, rAnc.botPx - rAnc.topPx);
        aboveRatios.push(Math.max(0.15, (rAnc.topPx - rSl.sy) / rSpan));
        belowRatios.push(Math.max(0.15, (rSl.sy + rSl.sh - rAnc.botPx) / rSpan));
        if (seenRowKeys.size >= 12) break;
      }
      aboveRatios.sort((a, b) => a - b);
      belowRatios.sort((a, b) => a - b);
      const canonAbove = aboveRatios.length
        ? aboveRatios[Math.min(aboveRatios.length - 1, Math.floor(aboveRatios.length * 0.65))]
        : Math.max(0.25, (activeAnchor.topPx - activeSlice.sy) / activeStaffSpanPx);
      const canonBelow = belowRatios.length
        ? belowRatios[Math.min(belowRatios.length - 1, Math.floor(belowRatios.length * 0.65))]
        : Math.max(0.25, (activeSlice.sy + activeSlice.sh - activeAnchor.botPx) / activeStaffSpanPx);
      const canonUnits = Math.max(1.5, 1.0 + canonAbove + canonBelow);
      const targetH = Math.min(regionH * 0.88, Math.max(60, regionH * 0.78 * Math.min(1.4, zoomMul)));
      const targetStaffSpanH = targetH / canonUnits;
      const dstY = regionTop + (regionH - canonUnits * targetStaffSpanH) * 0.5;
      const screenStaffTopY = dstY + canonAbove * targetStaffSpanH;
      const seamPx = Math.max(-48, Math.min(28, Number(cfg.seamOverlapPx) || 0));
      const keepSameRowIntact = cfg.barlineCutMode !== 'trim_all';

      const buildConveyorBarGeom = (idx, neighborRowRef, isRowWrapStart) => {
        const bar = measures[idx];
        if (!bar || !bar.origBox) return null;
        const info = getSourceForPage(bar.origBox.pageIdx || 0);
        if (!info.src) return null;
        const rb = getRowBars(bar);
        const sl = computeBarSourceBounds(bar, rb, info.src.width, info.src.height, cfg, info.staffFilter, measures, score);
        let sx0 = keepSameRowIntact ? sl.rawX0 : sl.sx;
        let sx1 = keepSameRowIntact ? sl.rawX1 : (sl.sx + sl.sw);
        if (keepSameRowIntact && cfg.barlineCutMode === 'trim_ends') {
          const trimPx = Math.max(0, Number(cfg.barlineTrimPx) || 0) * (info.src.width / 1200);
          if (rb[0] === bar) sx0 = Math.min(sx1 - 4, sx0 + trimPx);
          if (rb[rb.length - 1] === bar || bar.isFinalBar) sx1 = Math.max(sx0 + 4, sx1 - trimPx * 1.1);
        }
        if (isRowWrapStart && cfg.trimRowClef && rb[0] === bar && bar.origBox.innerX0 > bar.origBox.x0 + 0.004) {
          sx0 = Math.min(sx1 - 6, Math.max(sx0, bar.origBox.innerX0 * info.src.width));
        }
        const sw = Math.max(2, sx1 - sx0);
        const anc = resolveRowStaffAnchor(score, info.pageIdx, rb, info.src, info.staffFilter, sl.sy, sl.sy + sl.sh);
        const spanPx = Math.max(8, anc.botPx - anc.topPx);
        const scale = targetStaffSpanH / spanPx;
        const dw = sw * scale;
        const dh = sl.sh * scale;
        const dy = screenStaffTopY - (anc.topPx - sl.sy) * scale;
        const isSameRow = neighborRowRef && neighborRowRef.pageIdx === info.pageIdx && neighborRowRef.row === (bar.row || 0);
        return { bar, info, sx: sx0, sy: sl.sy, sw, sh: sl.sh, dw, dh, dy, pageIdx: info.pageIdx, row: bar.row || 0, isSameRow };
      };

      const curG = buildConveyorBarGeom(barIdx, null, Boolean(barIdx > 0 && (measures[barIdx - 1]?.row !== m.row || (measures[barIdx - 1]?.origBox?.pageIdx || 0) !== (m.origBox?.pageIdx || 0))));
      if (!curG) return null;

      // Render measure strip onto scratch canvas so we can feather/blur viewport edges cleanly
      const sc = getScratch(cw, ch);
      const scx = sc.ctx;
      const activeW = curG.dw;
      const activeDstX = anchorX - barProgress * activeW;

      // Collect visible strip left -> right so row-wrap overlap blends forward cleanly
      const stripItems = [{ idx: barIdx, g: curG, dx: activeDstX, rowWrapLeft: false }];
      let cursorL = activeDstX;
      let refL = curG;
      for (let i = barIdx - 1; i >= Math.max(0, barIdx - 5) && cursorL > -24; i--) {
        const prevWrap = i > 0 && (measures[i - 1]?.row !== measures[i]?.row || (measures[i - 1]?.origBox?.pageIdx || 0) !== (measures[i]?.origBox?.pageIdx || 0));
        const g = buildConveyorBarGeom(i, refL, prevWrap);
        if (!g) break;
        const join = g.isSameRow ? 0 : seamPx;
        const dx = cursorL - join - g.dw;
        if ( stripItems.length ) stripItems[0].rowWrapLeft = !g.isSameRow;
        stripItems.unshift({ idx: i, g, dx, rowWrapLeft: false });
        cursorL = dx;
        refL = g;
      }
      let cursorR = activeDstX + activeW;
      let refR = curG;
      for (let i = barIdx + 1; i <= Math.min(measures.length - 1, barIdx + 6) && cursorR < cw + 24; i++) {
        const isWrap = (measures[i]?.row !== refR.row) || ((measures[i]?.origBox?.pageIdx || 0) !== refR.pageIdx);
        const g = buildConveyorBarGeom(i, refR, isWrap);
        if (!g) break;
        const join = g.isSameRow ? 0 : seamPx;
        const dx = cursorR + join;
        stripItems.push({ idx: i, g, dx, rowWrapLeft: !g.isSameRow });
        cursorR = dx + g.dw;
        refR = g;
      }

      for (const item of stripItems) {
        const { idx, g, dx, rowWrapLeft } = item;
        if (dx + g.dw < -24 || dx > cw + 24) continue;
        scx.save();
        if (idx !== barIdx && cfg.edgeBlurMode === 'cinema_blur') {
          scx.globalAlpha = 0.60;
        }
        const blendLeft = (rowWrapLeft && seamPx < -1.5) ? Math.min(18, -seamPx * 0.65) : 0;
        // Add 0.4px subpixel seal on same-row joins to prevent hairline antialiasing cracks
        const sealW = (!rowWrapLeft && keepSameRowIntact) ? g.dw + 0.45 : g.dw;
        drawSeamlessSliceWithLeftBlend(scx, g.info.src, g.sx, g.sy, g.sw, g.sh, dx, g.dy, sealW, g.dh, blendLeft);
        scx.restore();
      }

      if (featherPx > 0) {
        applyHorizontalFeatherMask(scx, cw, ch, featherPx * 1.4, featherPx * 1.4);
      }
      c.drawImage(sc.canvas, 0, 0);

      if (showBarNum) {
        const txt = `第${m.bar}小节`;
        drawBarLabel(txt, Math.max(12, activeDstX + 4), Math.max(regionTop + 12, curG.dy - 3));
      }
      if (showPlayhead) {
        drawStyledPlayhead(foreground, anchorX, curG.dy, curG.dy + curG.dh, activeDstX, activeDstX + activeW, accHex, cfg);
      }
      return { px: anchorX, my0: curG.dy, my1: curG.dy + curG.dh, barLeft: activeDstX, barRight: activeDstX + activeW, handled: true };
    }

    // ---- MODE 2: CINEMA FOCUS / CINEMA DISSOLVE (逐小节电影虚化切换) ----
    if ((flowMode === 'cinema_focus' || flowMode === 'cinema_dissolve') && (seg.effectiveMode === '1bar' || seg.bars.length <= 1)) {
      const { src, pageIdx, staffFilter } = getSourceForPage(m.origBox.pageIdx || 0);
      if (!src) return null;
      const rowBars = getRowBars(m);
      const sl = computeBarSourceBounds(m, rowBars, src.width, src.height, cfg, staffFilter, measures, score);
      const padX = Math.max(24, cw * 0.08);
      const fitScale = Math.min((cw - padX * 2) / Math.max(1, sl.sw), (regionH * 0.84) / Math.max(1, sl.sh)) * Math.min(1.35, zoomMul);
      const dw = sl.sw * fitScale;
      const dh = sl.sh * fitScale;
      const dx = (cw - dw) * 0.5;
      const dy = regionTop + (regionH - dh) * 0.5;
      drawBackingPlate(c, dx, dy, dw, dh, cfg);

      // Rack-focus transition envelope at start (enter) and end (exit) of each bar
      const enterT = smoothstep(0, 0.16, barProgress);
      const exitT = barIdx < measures.length - 1 ? smoothstep(0.84, 1.0, barProgress) : 0;
      const curAlpha = (0.38 + 0.62 * enterT) * (1 - exitT * 0.55);
      const curScale = 1 + (1 - enterT) * 0.03 - exitT * 0.025;

      // Optional softly blurred flanking preview of previous / next measure
      if (cfg.edgeBlurMode !== 'hard') {
        const drawFlank = (fIdx, side) => {
          const fm = measures[fIdx];
          if (!fm || !fm.origBox) return;
          const fi = getSourceForPage(fm.origBox.pageIdx || 0);
          if (!fi.src) return;
          const fsl = computeBarSourceBounds(fm, getRowBars(fm), fi.src.width, fi.src.height, cfg, fi.staffFilter, measures, score);
          const fScale = fitScale * 0.82;
          const fw = fsl.sw * fScale;
          const fh = fsl.sh * fScale;
          const fx = side < 0 ? dx - fw - 14 : dx + dw + 14;
          const fy = regionTop + (regionH - fh) * 0.5;
          if (fx + fw < -10 || fx > cw + 10) return;
          c.save();
          c.globalAlpha = side > 0 ? (0.24 + exitT * 0.42) : (0.22 * (1 - enterT * 0.4));
          drawSeamlessSliceWithLeftBlend(c, fi.src, fsl.sx, fsl.sy, fsl.sw, fsl.sh, fx, fy, fw, fh, 0);
          c.restore();
        };
        if (barIdx > 0) drawFlank(barIdx - 1, -1);
        if (barIdx < measures.length - 1) drawFlank(barIdx + 1, 1);
      }

      // Render active measure on scratch canvas (for feathering + optional dissolve)
      const sc = getScratch(cw, ch);
      const scx = sc.ctx;
      const px = dx + barProgress * dw;
      scx.save();
      scx.translate(dx + dw * 0.5, dy + dh * 0.5);
      scx.scale(curScale, curScale);
      scx.globalAlpha = curAlpha;
      drawSeamlessSliceWithLeftBlend(scx, src, sl.sx, sl.sy, sl.sw, sl.sh, -dw * 0.5, -dh * 0.5, dw, dh, 0);
      scx.restore();

      if (flowMode === 'cinema_dissolve') {
        applyPlayheadInkMaskAndParticles(scx, cw, ch, px, 'cinema_dissolve', cfg, barIdx + 1, inkHex, accHex, dy, dy + dh);
      }
      if (featherPx > 0) {
        const bsc = getBlurScratch(Math.ceil(dw + 8), Math.ceil(dh + 8));
        bsc.ctx.drawImage(sc.canvas, Math.floor(dx - 4), Math.floor(dy - 4), bsc.canvas.width, bsc.canvas.height, 0, 0, bsc.canvas.width, bsc.canvas.height);
        applyHorizontalFeatherMask(bsc.ctx, bsc.canvas.width, bsc.canvas.height, featherPx, featherPx);
        c.drawImage(bsc.canvas, Math.floor(dx - 4), Math.floor(dy - 4));
      } else {
        c.drawImage(sc.canvas, 0, 0);
      }

      if (showBarNum) {
        const txt = `第${m.bar}小节 / 共${measures.length}小节`;
        drawBarLabel(txt, dx + 4, Math.max(regionTop + 12, dy - 4));
      }
      if (showPlayhead) {
        drawStyledPlayhead(foreground, px, dy, dy + dh, dx, dx + dw, accHex, cfg);
      }
      return { px, my0: dy, my1: dy + dh, barLeft: dx, barRight: dx + dw, handled: true };
    }

    // ---- MODE 2B: MULTI-BAR SEGMENT STITCHING (1bar / 2bar / 4bar / custom_phrase) ----
    if (seg.effectiveMode === '1bar' || seg.effectiveMode === '2bar' || seg.effectiveMode === '4bar' || seg.effectiveMode === 'custom_phrase') {
      const trans = computeTransitionState(score, barIdx, beatInBar, seg.startIdx, cfg, isCountIn);
      const sc = getScratch(cw, ch);
      const scx = sc.ctx;
      const geom = drawStitchedBarList(scx, seg.bars, 16, regionTop + 8, cw - 32, regionH - 16);
      if (!geom) return null;
      drawBackingPlate(c, geom.left, geom.top, geom.width, geom.height, cfg);
      const ag = geom.activeGeom;
      if (flowMode === 'sweep_dissolve' || flowMode === 'beat_coalesce' || flowMode === 'cinema_dissolve' || flowMode === 'karaoke_highlight' || flowMode === 'spotlight_follow') {
        applyPlayheadInkMaskAndParticles(scx, cw, ch, ag.px, flowMode, cfg, barIdx + 1, inkHex, accHex, ag.my0, ag.my1);
      }
      applyTransitionWrapper(c, cw * 0.5, regionTop + regionH * 0.5, trans, () => {
        if (featherPx > 0) {
          const rowLeftPx = Math.max(0, Math.floor(geom.left - 4));
          const rowRightPx = Math.min(cw, Math.ceil(geom.left + geom.width + 4));
          const rowW = Math.max(4, rowRightPx - rowLeftPx);
          const bsc = getBlurScratch(rowW, ch);
          bsc.ctx.drawImage(sc.canvas, rowLeftPx, 0, rowW, ch, 0, 0, rowW, ch);
          applyHorizontalFeatherMask(bsc.ctx, rowW, ch, featherPx, featherPx);
          c.drawImage(bsc.canvas, rowLeftPx, 0);
        } else {
          c.drawImage(sc.canvas, 0, 0);
        }
      });
      if (showPlayhead) {
        c.save();
        c.fillStyle = parseColorRgba(accHex, 0.06);
        c.strokeStyle = parseColorRgba(accHex, 0.28);
        c.lineWidth = 1.2;
        c.beginPath();
        if (c.roundRect) c.roundRect(ag.barLeft, ag.my0, Math.max(8, ag.barRight - ag.barLeft), Math.max(18, ag.my1 - ag.my0), 6);
        else c.rect(ag.barLeft, ag.my0, Math.max(8, ag.barRight - ag.barLeft), Math.max(18, ag.my1 - ag.my0));
        c.fill();
        c.stroke();
        c.restore();
        drawStyledPlayhead(foreground, ag.px, ag.my0, ag.my1, ag.barLeft, ag.barRight, accHex, cfg);
      }
      if (showBarNum) {
        const txt = seg.bars.length > 1 ? `${seg.label} · 当前第${m.bar}小节` : `第${m.bar}小节 / 共${measures.length}小节`;
        drawBarLabel(txt, Math.max(12, ag.barLeft + 2), Math.max(regionTop + 11, ag.my0 - 2));
      }
      return { px: ag.px, my0: ag.my0, my1: ag.my1, barLeft: ag.barLeft, barRight: ag.barRight, handled: true };
    }

    // ---- MODE 3: ROW-LOCKED POINTER / SWEEP DISSOLVE / BEAT COALESCE ----
    const { src, pageIdx, staffFilter } = getSourceForPage(m.origBox.pageIdx || 0);
    if (!src) return null;
    const rowBars = getRowBars(m);
    const cropL = (typeof state !== 'undefined' && state.cropMargins?.left) ? state.cropMargins.left / 100 : 0;
    const cropR = (typeof state !== 'undefined' && state.cropMargins?.right) ? state.cropMargins.right / 100 : 0;

    const rowX0 = Math.max(cropL, Math.min(...rowBars.map((x) => x.origBox.x0)));
    const rowX1 = Math.min(1 - cropR, Math.max(...rowBars.map((x) => x.origBox.x1)));
    const rawRowY0 = Math.min(...rowBars.map((x) => x.origBox.sysY0));
    const rawRowY1 = Math.max(...rowBars.map((x) => x.origBox.sysY1));
    const rowVWin = computeSafeVerticalWindow(rawRowY0, rawRowY1, pageIdx, measures, score);
    const rowY0 = rowVWin.y0;
    const rowY1 = rowVWin.y1;

    const srcRowW = Math.max(4, (rowX1 - rowX0) * src.width);
    const srcRowH = Math.max(4, (rowY1 - rowY0) * src.height);
    const fitScale = Math.min((cw - 16) / srcRowW, (regionH * 0.90) / srcRowH) * zoomMul;
    const drawW = src.width * fitScale;
    const drawH = src.height * fitScale;
    const drawX = cw * 0.5 - ((rowX0 + rowX1) * 0.5) * drawW;
    const drawY = regionTop + regionH * 0.5 - ((rowY0 + rowY1) * 0.5) * drawH;

    const ptrNormX = typeof computeExactPointerNormX === 'function'
      ? computeExactPointerNormX(m, isCountIn ? 0 : beatInBar, score.beatsPerBar)
      : (m.origBox.x0 + barProgress * (m.origBox.x1 - m.origBox.x0));
    const px = drawX + ptrNormX * drawW;
    const my0 = drawY + m.origBox.sysY0 * drawH;
    const my1 = drawY + m.origBox.sysY1 * drawH;
    const mx0 = drawX + m.origBox.x0 * drawW;
    const mx1 = drawX + m.origBox.x1 * drawW;

    const sc = getScratch(cw, ch);
    const scx = sc.ctx;
    const rowTrans = computeTransitionState(score, barIdx, beatInBar, seg.startIdx, cfg, isCountIn);
    drawBackingPlate(c, Math.max(4, drawX + rowX0 * drawW), Math.max(regionTop + 2, drawY + rowY0 * drawH), Math.min(cw - 8, (rowX1 - rowX0) * drawW), (rowY1 - rowY0) * drawH, cfg);

    // Draw each measure slice in this row honoring barlineCutMode & cinema_blur on non-active bars
    if (cfg.barlineCutMode !== 'trim_all' && cfg.edgeBlurMode !== 'cinema_blur' && rowBars.length > 0) {
      const slFirst = computeBarSourceBounds(rowBars[0], rowBars, src.width, src.height, cfg, staffFilter, measures, score);
      const slLast = rowBars.length > 1
        ? computeBarSourceBounds(rowBars[rowBars.length - 1], rowBars, src.width, src.height, cfg, staffFilter, measures, score)
        : slFirst;
      const rx0 = slFirst.sx;
      const rx1 = Math.max(rx0 + 2, slLast.sx + slLast.sw);
      const ry0 = Math.min(slFirst.sy, slLast.sy);
      const ry1 = Math.max(slFirst.sy + slFirst.sh, slLast.sy + slLast.sh);
      drawSeamlessSliceWithLeftBlend(
        scx,
        src,
        rx0,
        ry0,
        rx1 - rx0,
        ry1 - ry0,
        drawX + (rx0 / src.width) * drawW,
        drawY + (ry0 / src.height) * drawH,
        ((rx1 - rx0) / src.width) * drawW,
        ((ry1 - ry0) / src.height) * drawH,
        0
      );
    } else {
      for (const bar of rowBars) {
        const sl = computeBarSourceBounds(bar, rowBars, src.width, src.height, cfg, staffFilter, measures, score);
        const ddx = drawX + (sl.sx / src.width) * drawW;
        const ddy = drawY + (sl.sy / src.height) * drawH;
        const ddw = (sl.sw / src.width) * drawW;
        const ddh = (sl.sh / src.height) * drawH;
        const isCurrent = bar === m;
        scx.save();
        if (!isCurrent && cfg.edgeBlurMode === 'cinema_blur') {
          scx.globalAlpha = 0.34;
        }
        drawSeamlessSliceWithLeftBlend(scx, src, sl.sx, sl.sy, sl.sw, sl.sh, ddx, ddy, ddw, ddh, 0);
        scx.restore();
      }
    }

    maskOutCroppedChordBoxes(scx, score, pageIdx, drawX, drawY, drawW, drawH);

    if (flowMode === 'sweep_dissolve' || flowMode === 'beat_coalesce' || flowMode === 'karaoke_highlight' || flowMode === 'spotlight_follow') {
      applyPlayheadInkMaskAndParticles(scx, cw, ch, px, flowMode, cfg, barIdx + 1, inkHex, accHex, my0, my1);
    }

    applyTransitionWrapper(c, cw * 0.5, regionTop + regionH * 0.5, rowTrans, () => {
      if (featherPx > 0) {
        const rowLeftPx = Math.max(0, Math.floor(drawX + rowX0 * drawW));
        const rowRightPx = Math.min(cw, Math.ceil(drawX + rowX1 * drawW));
        const rowW = Math.max(4, rowRightPx - rowLeftPx);
        const bsc = getBlurScratch(rowW, ch);
        bsc.ctx.drawImage(sc.canvas, rowLeftPx, 0, rowW, ch, 0, 0, rowW, ch);
        applyHorizontalFeatherMask(bsc.ctx, rowW, ch, featherPx, featherPx);
        c.drawImage(bsc.canvas, rowLeftPx, 0);
      } else {
        c.drawImage(sc.canvas, 0, 0);
      }
    });

    if (showPlayhead) {
      c.save();
      c.fillStyle = parseColorRgba(accHex, 0.06);
      c.strokeStyle = parseColorRgba(accHex, 0.28);
      c.lineWidth = 1.2;
      c.beginPath();
      if (c.roundRect) c.roundRect(mx0, my0, Math.max(8, mx1 - mx0), Math.max(18, my1 - my0), 6);
      else c.rect(mx0, my0, Math.max(8, mx1 - mx0), Math.max(18, my1 - my0));
      c.fill();
      c.stroke();
      c.restore();
      drawStyledPlayhead(foreground, px, my0, my1, mx0, mx1, accHex, cfg);
    }
    if (showBarNum) {
      const txt = `第${m.bar}小节`;
      drawBarLabel(txt, mx0 + 2, Math.max(regionTop + 11, my0 - 2));
    }
    if (typeof origCanvas !== 'undefined' && origCanvas) {
      origCanvas._lastHitMap = { pageIdx, drawX, drawY, drawW, drawH };
    }
    return { px, my0, my1, barLeft: mx0, barRight: mx1, handled: true };
  }

  function drawCleanPlayhead(c, px, y0, y1, accHex, lw = 2.4) {
    const lineW = Math.max(1.5, Math.min(8, Number(lw) || 2.4));
    c.save();
    c.strokeStyle = parseColorRgba(accHex, 0.24);
    c.lineWidth = Math.max(6, lineW * 3.2);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(px, y0 - 3);
    c.lineTo(px, y1 + 3);
    c.stroke();
    c.strokeStyle = accHex;
    c.lineWidth = lineW;
    c.beginPath();
    c.moveTo(px, y0 - 4);
    c.lineTo(px, y1 + 4);
    c.stroke();
    c.fillStyle = accHex;
    c.beginPath();
    c.arc(px, y0 - 4, Math.max(3.2, lineW * 1.45), 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.arc(px, y1 + 4, Math.max(2.8, lineW * 1.3), 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawStyledPlayhead(c, px, y0, y1, barLeft, barRight, accHex, cfg) {
    const style = cfg?.playheadStyle || 'line';
    if (style === 'none') return;
    const lw = Math.max(1.5, Math.min(8, Number(cfg?.playheadWidth) || 2.5));
    if (style === 'line') {
      drawCleanPlayhead(c, px, y0, y1, accHex, lw);
      return;
    }
    c.save();
    if (style === 'glow_beam') {
      const bw = Math.max(14, lw * 6.5);
      const g = c.createLinearGradient(px - bw, 0, px + bw, 0);
      g.addColorStop(0, parseColorRgba(accHex, 0));
      g.addColorStop(0.5, parseColorRgba(accHex, 0.34));
      g.addColorStop(1, parseColorRgba(accHex, 0));
      c.fillStyle = g;
      c.fillRect(px - bw, y0 - 6, bw * 2, (y1 - y0) + 12);
      c.strokeStyle = accHex;
      c.lineWidth = lw;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(px, y0 - 5);
      c.lineTo(px, y1 + 5);
      c.stroke();
    } else if (style === 'karaoke_bar') {
      const rw = Math.max(14, lw * 5);
      c.fillStyle = parseColorRgba(accHex, 0.22);
      c.fillRect(px - rw * 0.5, y0 - 2, rw, (y1 - y0) + 4);
      c.strokeStyle = accHex;
      c.lineWidth = Math.max(1.5, lw * 0.75);
      c.beginPath();
      c.moveTo(px, y0 - 2);
      c.lineTo(px, y1 + 2);
      c.stroke();
    } else if (style === 'triangle_drop') {
      c.strokeStyle = parseColorRgba(accHex, 0.45);
      c.lineWidth = Math.max(1.2, lw * 0.65);
      c.beginPath();
      c.moveTo(px, y0);
      c.lineTo(px, y1);
      c.stroke();
      c.fillStyle = accHex;
      const sz = Math.max(6, lw * 2.6);
      c.beginPath();
      c.moveTo(px, y0 + 1);
      c.lineTo(px - sz, y0 - sz * 1.45);
      c.lineTo(px + sz, y0 - sz * 1.45);
      c.closePath();
      c.fill();
    } else if (style === 'underline') {
      const left = Number.isFinite(barLeft) ? barLeft : px - 24;
      const right = Number.isFinite(barRight) ? barRight : px + 24;
      const uy = y1 + 5;
      c.strokeStyle = parseColorRgba(accHex, 0.18);
      c.lineWidth = Math.max(3, lw * 1.4);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(left, uy);
      c.lineTo(right, uy);
      c.stroke();
      c.strokeStyle = accHex;
      c.beginPath();
      c.moveTo(left, uy);
      c.lineTo(Math.max(left, Math.min(right, px)), uy);
      c.stroke();
      c.fillStyle = accHex;
      c.beginPath();
      c.arc(Math.max(left, Math.min(right, px)), uy, Math.max(3.5, lw * 1.4), 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function getConductingNodes(beatsPerBar) {
    if (beatsPerBar === 2) {
      return [
        { x: 0.42, y: 0.86 },
        { x: 0.64, y: 0.22 }
      ];
    }
    if (beatsPerBar === 3) {
      return [
        { x: 0.26, y: 0.86 },
        { x: 0.82, y: 0.72 },
        { x: 0.44, y: 0.16 }
      ];
    }
    if (beatsPerBar === 4) {
      return [
        { x: 0.50, y: 0.88 },
        { x: 0.18, y: 0.62 },
        { x: 0.84, y: 0.62 },
        { x: 0.50, y: 0.16 }
      ];
    }
    if (beatsPerBar === 5) {
      return [
        { x: 0.48, y: 0.88 },
        { x: 0.24, y: 0.66 },
        { x: 0.14, y: 0.46 },
        { x: 0.84, y: 0.60 },
        { x: 0.52, y: 0.16 }
      ];
    }
    if (beatsPerBar === 6) {
      return [
        { x: 0.48, y: 0.88 },
        { x: 0.26, y: 0.72 },
        { x: 0.14, y: 0.50 },
        { x: 0.84, y: 0.66 },
        { x: 0.74, y: 0.42 },
        { x: 0.50, y: 0.16 }
      ];
    }
    const pts = [];
    for (let i = 0; i < beatsPerBar; i++) {
      const ang = Math.PI * 0.5 - (i / beatsPerBar) * Math.PI * 2;
      pts.push({ x: 0.5 + Math.cos(ang) * 0.36, y: 0.52 + Math.sin(ang) * 0.36 });
    }
    return pts;
  }

  // Graphical Metronome Overlay (Barline Pulse Flash + Electronic Dots / Conducting Pattern / Mechanical Pendulum)
  function drawGraphicalMetronomeOverlay(c, cw, ch, score, barIdx, beatInBar, isCountIn, opts = {}) {
    if (!score) return null;
    const mv = ensureScoreMetronomeVisual(score);
    const layers = resolveMetronomeLayers(mv);
    const anyOn = layers.barlineFlash || layers.playheadFlash || layers.cornerDots || layers.pendulum || layers.conducting;
    const scale = Math.max(0.65, Math.min(1.7, Number(mv?.scale) || 1.0)) * Math.max(0.48, Math.min(1.45, Math.min(cw, ch) / 560));
    const offX = (Number(mv?.offsetX) || 0) * scale;
    const offY = (Number(mv?.offsetY) || 0) * scale;
    const margin = Math.round(14 * scale);
    const isLeft = mv?.corner === 'top-left' || mv?.corner === 'bottom-left';
    const isBottom = mv?.corner === 'bottom-left' || mv?.corner === 'bottom-right';
    const ghostW = Math.round(126 * scale);
    const ghostH = Math.round(46 * scale);
    const ghostRect = {
      x: Math.max(4, Math.min(cw - ghostW - 4, (isLeft ? margin : cw - ghostW - margin) + offX)),
      y: Math.max(4, Math.min(ch - ghostH - 4, (isBottom ? ch - ghostH - margin : margin) + offY)),
      w: ghostW,
      h: ghostH,
      active: false
    };
    if (!mv || !anyOn) return { cornerRect: ghostRect, active: false };

    const beatsPerBar = Math.max(1, Math.round(Number(score.measures?.[barIdx]?.effectiveBeats || score.beatsPerBar) || 4));
    const beatIdx = Math.max(0, Math.floor(beatInBar));
    const beatFrac = Math.max(0, beatInBar - beatIdx);
    const isStrong = beatIdx === 0;
    const pulse = Math.exp(-beatFrac * (isStrong ? 7.5 : 10.5));
    const validHex = (h) => (typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h)) ? h : '';
    const brush = opts.brush;
    const accHex = validHex(mv.weakColor) || brush?.note || opts.accentHex || '#0071E3';
    const strongHex = brush && mv.strongColor === '#FF3B30' ? brush.hit : validHex(mv.strongColor) || '#FF3B30';
    const barlineHex = validHex(mv.barlineColor) || (isStrong ? strongHex : accHex);
    const playheadHex = validHex(mv.playheadColor) || (isStrong ? strongHex : accHex);
    const isDark = brush ? brush.light : Boolean(opts.isDarkBg);
    const opacity = Math.max(0.25, Math.min(1, Number(mv.opacity) || 0.92));
    let unionRect = null;
    const trackCornerRect = (rx, ry, rw, rh) => {
      if (!unionRect) {
        unionRect = { x: rx, y: ry, w: rw, h: rh, active: true };
      } else {
        const x0 = Math.min(unionRect.x, rx);
        const y0 = Math.min(unionRect.y, ry);
        const x1 = Math.max(unionRect.x + unionRect.w, rx + rw);
        const y1 = Math.max(unionRect.y + unionRect.h, ry + rh);
        unionRect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, active: true };
      }
    };

    c.save();
    c.globalAlpha *= opacity;

    // 1. Barline pulse flash
    if (!opts.skipBarlinePulse && layers.barlineFlash && opts.barGeom) {
      const { barLeft, barRight, my0, my1 } = opts.barGeom;
      if (barLeft != null && barRight != null && my0 != null && my1 != null && pulse > 0.04) {
        c.save();
        c.strokeStyle = barlineHex;
        c.globalAlpha *= pulse * (isStrong ? 0.92 : 0.62);
        c.lineWidth = Math.max(1.4, (isStrong ? 3.2 : 2.0) * scale);
        c.beginPath();
        c.moveTo(barLeft, my0);
        c.lineTo(barLeft, my1);
        c.stroke();
        if (isStrong) {
          c.strokeStyle = parseColorRgba(barlineHex, 0.34);
          c.lineWidth = Math.max(4, 7.5 * scale);
          c.beginPath();
          c.moveTo(barLeft, my0);
          c.lineTo(barLeft, my1);
          c.stroke();
        }
        c.restore();
      }
    }

    // 1b. Playhead flash pulse overlay
    if (!opts.skipBarlinePulse && layers.playheadFlash && opts.barGeom && pulse > 0.04) {
      const { barLeft, barRight, my0, my1, playheadX } = opts.barGeom;
      const px = playheadX != null ? playheadX : (barLeft != null && barRight != null ? barLeft + (barRight - barLeft) * Math.max(0, Math.min(1, beatInBar / Math.max(1, beatsPerBar))) : null);
      if (px != null && my0 != null && my1 != null) {
        c.save();
        c.strokeStyle = parseColorRgba(playheadHex, pulse * (isStrong ? 0.42 : 0.26));
        c.lineWidth = Math.max(5, (isStrong ? 12 : 8) * scale);
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(px, my0 - 6 * scale);
        c.lineTo(px, my1 + 6 * scale);
        c.stroke();
        c.strokeStyle = playheadHex;
        c.globalAlpha *= pulse * (isStrong ? 0.95 : 0.72);
        c.lineWidth = Math.max(1.8, (isStrong ? 3.2 : 2.4) * scale);
        c.beginPath();
        c.moveTo(px, my0 - 8 * scale);
        c.lineTo(px, my1 + 8 * scale);
        c.stroke();
        c.restore();
      }
    }

    // 2. Corner graphical metronome widgets (supports multi-select stacking)
    const cornerWidgets = [];
    if (!opts.skipCorner) {
      if (layers.cornerDots) cornerWidgets.push('corner_dots');
      if (layers.pendulum) cornerWidgets.push('corner_pendulum');
      if (layers.conducting) cornerWidgets.push('conducting');
    }
    if (cornerWidgets.length > 0) {
      const stackGap = Math.round(8 * scale);
      let stackOffset = 0;
      const resolveCornerXY = (boxW, boxH) => {
        const baseX = isLeft ? margin : cw - boxW - margin;
        const baseY = isBottom
          ? Math.max(margin, ch - boxH - margin - stackOffset)
          : margin + stackOffset;
        stackOffset += boxH + stackGap;
        const pt = {
          x: Math.max(4, Math.min(cw - boxW - 4, baseX + offX)),
          y: Math.max(4, Math.min(ch - boxH - 4, baseY + offY))
        };
        trackCornerRect(pt.x, pt.y, boxW, boxH);
        return pt;
      };
      for (const wKind of cornerWidgets) {
      if (wKind === 'conducting') {
        const boxW = Math.round(132 * scale);
        const boxH = Math.round(74 * scale);
        const { x, y } = resolveCornerXY(boxW, boxH);

        c.fillStyle = isDark ? 'rgba(20, 23, 31, 0.82)' : 'rgba(255, 255, 255, 0.90)';
        c.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(20, 23, 31, 0.12)';
        c.lineWidth = 1;
        c.beginPath();
        if (c.roundRect) c.roundRect(x, y, boxW, boxH, 12 * scale);
        else c.rect(x, y, boxW, boxH);
        c.fill();
        c.stroke();

        const padX = x + 10 * scale;
        const padY = y + 8 * scale;
        const areaW = 54 * scale;
        const areaH = boxH - 16 * scale;
        const nodes = getConductingNodes(beatsPerBar);
        const activeIdx = beatIdx % nodes.length;
        const nextIdx = (activeIdx + 1) % nodes.length;

        c.strokeStyle = isDark ? 'rgba(255,255,255,0.20)' : 'rgba(20,23,31,0.16)';
        c.lineWidth = 1.4 * scale;
        c.beginPath();
        nodes.forEach((pt, idx) => {
          const gx = padX + pt.x * areaW;
          const gy = padY + pt.y * areaH;
          if (idx === 0) c.moveTo(gx, gy);
          else c.lineTo(gx, gy);
        });
        c.closePath();
        c.stroke();

        nodes.forEach((pt, idx) => {
          const gx = padX + pt.x * areaW;
          const gy = padY + pt.y * areaH;
          const isOne = idx === 0;
          const isCur = idx === activeIdx;
          c.fillStyle = isOne ? strongHex : (isCur ? accHex : (isDark ? 'rgba(255,255,255,0.34)' : 'rgba(20,23,31,0.25)'));
          c.beginPath();
          c.arc(gx, gy, (isCur ? 3.8 : (isOne ? 3.2 : 2.3)) * scale, 0, Math.PI * 2);
          c.fill();
        });

        const pA = nodes[activeIdx];
        const pB = nodes[nextIdx];
        const easeT = smoothstep(0, 1, beatFrac);
        const ctrlX = (pA.x + pB.x) * 0.5;
        const ctrlY = Math.min(0.96, Math.max(pA.y, pB.y) + (nextIdx === 0 ? -0.18 : 0.14));
        const omt = 1 - easeT;
        const bx = padX + (omt * omt * pA.x + 2 * omt * easeT * ctrlX + easeT * easeT * pB.x) * areaW;
        const by = padY + (omt * omt * pA.y + 2 * omt * easeT * ctrlY + easeT * easeT * pB.y) * areaH;
        const curCol = isStrong ? strongHex : accHex;
        if (pulse > 0.12) {
          c.fillStyle = parseColorRgba(curCol, pulse * 0.34);
          c.beginPath();
          c.arc(padX + pA.x * areaW, padY + pA.y * areaH, (5 + pulse * 6) * scale, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = curCol;
        c.beginPath();
        c.arc(bx, by, (4.3 + pulse * 1.8) * scale, 0, Math.PI * 2);
        c.fill();

        const tx = x + 70 * scale;
        const drawMetroText = (txt, mx, my) => { if (typeof scoreFillText === 'function') scoreFillText(c, txt, mx, my); };
        c.fillStyle = brush?.line || (isDark ? '#FFFFFF' : '#14171F');
        c.font = `700 ${Math.round(16 * scale)}px Inter`;
        c.textAlign = 'left';
        c.textBaseline = 'top';
        drawMetroText(`${(beatIdx % beatsPerBar) + 1}/${beatsPerBar}`, tx, y + 11 * scale);
        c.fillStyle = isDark ? 'rgba(255,255,255,0.68)' : '#525866';
        c.font = `600 ${Math.round(10 * scale)}px Inter`;
        drawMetroText(`${Math.round(score.bpm || 96)} BPM`, tx, y + 34 * scale);
        c.fillStyle = parseColorRgba(curCol, 0.85);
        c.font = `600 ${Math.round(9 * scale)}px Inter, "OpenScoreFlow CJK"`;
        drawMetroText(beatsPerBar === 3 ? '指挥·三角' : '指挥拍图', tx, y + 51 * scale);
      } else if (wKind === 'corner_pendulum') {
        const boxW = Math.round(118 * scale);
        const boxH = Math.round(64 * scale);
        const { x, y } = resolveCornerXY(boxW, boxH);

        c.fillStyle = isDark ? 'rgba(20, 23, 31, 0.78)' : 'rgba(255, 255, 255, 0.86)';
        c.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(20, 23, 31, 0.12)';
        c.lineWidth = 1;
        c.beginPath();
        if (c.roundRect) c.roundRect(x, y, boxW, boxH, 12 * scale);
        else c.rect(x, y, boxW, boxH);
        c.fill();
        c.stroke();

        // Swinging pendulum arc on left half
        const pivX = x + 30 * scale;
        const pivY = y + boxH - 12 * scale;
        const armLen = 36 * scale;
        const cumBeats = computeCumulativeBeats(score, barIdx, beatInBar);
        const angle = Math.cos(Math.PI * cumBeats) * 0.58;

        c.strokeStyle = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(20,23,31,0.16)';
        c.lineWidth = 1.5 * scale;
        c.beginPath();
        c.arc(pivX, pivY, armLen, -Math.PI * 0.5 - 0.62, -Math.PI * 0.5 + 0.62);
        c.stroke();
        for (const endAng of [-0.58, 0.58]) {
          c.fillStyle = isDark ? 'rgba(255,255,255,0.34)' : 'rgba(20,23,31,0.26)';
          c.beginPath();
          c.arc(pivX + Math.sin(endAng) * armLen, pivY - Math.cos(endAng) * armLen, 2.0 * scale, 0, Math.PI * 2);
          c.fill();
        }

        const tipX = pivX + Math.sin(angle) * armLen;
        const tipY = pivY - Math.cos(angle) * armLen;
        if (isStrong && pulse > 0.15) {
          c.fillStyle = parseColorRgba(strongHex, pulse * 0.30);
          c.beginPath();
          c.arc(tipX, tipY, (6 + pulse * 5) * scale, 0, Math.PI * 2);
          c.fill();
        }
        c.strokeStyle = isStrong && pulse > 0.2 ? strongHex : accHex;
        c.lineWidth = 2.4 * scale;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(pivX, pivY);
        c.lineTo(tipX, tipY);
        c.stroke();

        c.fillStyle = isStrong && pulse > 0.2 ? strongHex : accHex;
        c.beginPath();
        c.arc(tipX, tipY, (4.2 + pulse * 2.2) * scale, 0, Math.PI * 2);
        c.fill();

        // Beat readout & BPM on right half
        const tx = x + 60 * scale;
        const drawMetroText = (txt, mx, my) => { if (typeof scoreFillText === 'function') scoreFillText(c, txt, mx, my); };
        c.fillStyle = brush?.line || (isDark ? '#FFFFFF' : '#14171F');
        c.font = `700 ${Math.round(16 * scale)}px Inter`;
        c.textAlign = 'left';
        c.textBaseline = 'top';
        drawMetroText(`${(beatIdx % beatsPerBar) + 1}/${beatsPerBar}`, tx, y + 11 * scale);

        c.fillStyle = isDark ? 'rgba(255,255,255,0.68)' : '#525866';
        c.font = `600 ${Math.round(10 * scale)}px Inter`;
        drawMetroText(`${Math.round(score.bpm || 96)} BPM`, tx, y + 34 * scale);

        // Beat pulse jewel
        c.fillStyle = parseColorRgba(isStrong ? strongHex : accHex, 0.22 + pulse * 0.78);
        c.beginPath();
        c.arc(x + boxW - 12 * scale, y + 14 * scale, (3.4 + pulse * 1.8) * scale, 0, Math.PI * 2);
        c.fill();
      } else {
        // Electronic beat-lamp rail (Fixed 1..N left-to-right order, Beat 1 ALWAYS fixed red on the left)
        const dots = Math.min(12, beatsPerBar);
        const dotGap = Math.round(20 * scale);
        const padX = Math.round(16 * scale);
        const boxW = padX * 2 + (dots - 1) * dotGap + Math.round(54 * scale);
        const boxH = Math.round(40 * scale);
        const { x, y } = resolveCornerXY(boxW, boxH);

        c.fillStyle = isDark ? 'rgba(20, 23, 31, 0.80)' : 'rgba(255, 255, 255, 0.90)';
        c.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(20, 23, 31, 0.12)';
        c.lineWidth = 1;
        c.beginPath();
        if (c.roundRect) c.roundRect(x, y, boxW, boxH, 12 * scale);
        else c.rect(x, y, boxW, boxH);
        c.fill();
        c.stroke();

        const drawMetroText = (txt, mx, my) => { if (typeof scoreFillText === 'function') scoreFillText(c, txt, mx, my); };
        const activeDot = beatIdx % dots;
        for (let i = 0; i < dots; i++) {
          const cx = x + padX + i * dotGap;
          const cy = y + boxH * 0.44;
          const on = i === activeDot;
          const isSecondary = (dots === 6 && i === 3) || (dots === 12 && (i === 3 || i === 6 || i === 9));
          const col = i === 0 ? strongHex : (isSecondary ? '#F59E0B' : accHex);
          const r = (on ? 6.8 + pulse * 1.6 : 5.4) * scale;
          if (on && pulse > 0.1) {
            c.fillStyle = parseColorRgba(col, pulse * 0.30);
            c.beginPath();
            c.arc(cx, cy, r + 4 * scale, 0, Math.PI * 2);
            c.fill();
          }
          c.fillStyle = on ? col : (isDark ? 'rgba(255,255,255,0.18)' : 'rgba(20,23,31,0.12)');
          c.beginPath();
          c.arc(cx, cy, r, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = on ? (brush?.contrast(col) || '#FFFFFF') : (isDark ? 'rgba(255,255,255,0.72)' : '#525866');
          c.font = `700 ${Math.round(8.5 * scale)}px Inter`;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          drawMetroText(String(i + 1), cx, cy + 0.5 * scale);
        }
        const barTrackX = x + 10 * scale;
        const barTrackW = boxW - 20 * scale;
        const barTrackY = y + boxH - 6 * scale;
        const barProgFrac = Math.max(0, Math.min(1, beatInBar / Math.max(1, dots)));
        c.fillStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(20,23,31,0.08)';
        c.fillRect(barTrackX, barTrackY, barTrackW, 2.5 * scale);
        c.fillStyle = isStrong ? strongHex : accHex;
        c.fillRect(barTrackX, barTrackY, barTrackW * barProgFrac, 2.5 * scale);

        c.fillStyle = isDark ? 'rgba(255,255,255,0.82)' : '#14171F';
        c.font = `700 ${Math.round(10.5 * scale)}px Inter`;
        c.textAlign = 'right';
        c.textBaseline = 'middle';
        drawMetroText(`${Math.round(score.bpm || 96)}`, x + boxW - 10 * scale, y + boxH * 0.44);
      }
      }
    }
    c.restore();
    return { cornerRect: unionRect || ghostRect, active: Boolean(unionRect) };
  }

  globalScope.defaultMotionConfig = defaultMotionConfig;
  globalScope.ensureScoreMotionConfig = ensureScoreMotionConfig;
  globalScope.defaultMetronomeVisual = defaultMetronomeVisual;
  globalScope.ensureScoreMetronomeVisual = ensureScoreMetronomeVisual;
  globalScope.resolveMetronomeLayers = resolveMetronomeLayers;
  globalScope.setMetronomeLayer = setMetronomeLayer;
  globalScope.setMetronomePresetMode = setMetronomePresetMode;
  globalScope.MotionFxEngine = {
    defaultMotionConfig,
    ensureScoreMotionConfig,
    defaultMetronomeVisual,
    ensureScoreMetronomeVisual,
    resolveMetronomeLayers,
    syncMetronomeModeFromLayers,
    setMetronomeLayer,
    setMetronomePresetMode,
    computeCumulativeBeats,
    resolveSegmentBars,
    getConductingNodes,
    renderMotionMattedScore,
    drawCroppedChordOverlay,
    drawGraphicalMetronomeOverlay
  };
})(typeof window !== 'undefined' ? window : globalThis);
