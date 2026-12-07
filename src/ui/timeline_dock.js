// OpenScoreFlow v26.0 Jianying-Style Dual-Track Alignment Dock (Video/Audio Waveform + Draggable Score Measure Rail) & 4-Channel Mixer
(function initTimelineDock(globalScope) {
  let activeHost = null;
  let compactMode = false;
  let zoomLevel = 1;
  let scrollNorm = 0;
  let selectedAnchorBar = null;
  let tapToBarActive = false;
  let tapNextBar = 2;
  let livePlayheadSec = 0;
  let isInternalSeek = false;
  let tapTracker = null;
  let waveCanvas = null;
  let waveCtx = null;
  let waveWrap = null;
  let statusEl = null;
  let anchorInfoEl = null;
  let trackSplitY = 66;

  function getScore() {
    return typeof getActiveScore === 'function' ? getActiveScore() : null;
  }

  function getMediaDuration(score) {
    const wave = typeof BgmRuntime !== 'undefined' ? BgmRuntime.getActiveWaveData(score) : null;
    const scoreDur = typeof getExactScoreDurationSec === 'function' ? getExactScoreDurationSec(score) : 16;
    const vidDur = typeof state !== 'undefined' && state.vidTrimOut ? state.vidTrimOut : 0;
    return Math.max(4, wave?.durationSec || 0, scoreDur + 2, vidDur);
  }

  function getCurrentMediaTime(score) {
    if (typeof state !== 'undefined' && state.activeWorkspace === 'videostudio' && typeof getVideoStudioCurrentTime === 'function') {
      return getVideoStudioCurrentTime();
    }
    if (typeof ScoreTimeMap !== 'undefined' && score) {
      return ScoreTimeMap.scoreTimeToMediaTime(score, Math.max(0, state.currentTimeSec || 0));
    }
    return Math.max(0, state.currentTimeSec || 0);
  }

  function seekToMediaTime(score, mediaSec) {
    const dur = getMediaDuration(score);
    const clamped = Math.max(0, Math.min(dur, mediaSec));
    if (typeof state !== 'undefined' && state.activeWorkspace === 'videostudio') {
      state._synthVidTime = clamped;
      if (state.vidElement && !state.vidUsingSynthetic4K && state.vidElement.duration > 0.2) {
        state.vidElement.currentTime = state.vidLoopBgToFullScore ? (clamped % state.vidElement.duration) : Math.min(state.vidElement.duration, clamped);
      }
      if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(clamped, false);
      const lbl = document.getElementById('vidCurTimeLabel');
      if (lbl) lbl.textContent = `${clamped.toFixed(1)}s`;
      const slider = document.getElementById('vidTimelineSlider');
      if (slider) {
        const vidDur = Math.max(1, Number(state.vidTrimOut) || dur);
        slider.value = String(Math.round(Math.min(1, clamped / vidDur) * 1000));
      }
      const scoreSec = typeof alignedScoreTime === 'function'
        ? alignedScoreTime(clamped)
        : (typeof ScoreTimeMap !== 'undefined' ? ScoreTimeMap.mediaTimeToScoreTime(score, clamped) : clamped);
      isInternalSeek = true;
      try {
        window.WorkbenchShell?.updateLcd?.(score, scoreSec);
      } finally {
        isInternalSeek = false;
      }
    } else if (typeof ScoreTimeMap !== 'undefined' && score) {
      const scoreSec = Math.max(0, ScoreTimeMap.mediaTimeToScoreTime(score, clamped));
      state.currentTimeSec = scoreSec;
      state.triggeredKeys.clear();
      if (state.isPlaying && typeof BgmRuntime !== 'undefined' && BgmRuntime.buffers.has(score.id)) {
        BgmRuntime.start(score, clamped, Number(state.speed) || 1.0);
      }
      if (typeof syncTransportUI === 'function') syncTransportUI();
    }
    livePlayheadSec = clamped;
    drawWaveformCanvas();
  }

  function syncLegacyVideoAnchors(score) {
    if (!score || typeof ensureScoreAudioSync !== 'function') return;
    const sync = ensureScoreAudioSync(score);
    score.editStart = sync.downbeatSec || 0;
    score.editAnchors = (sync.anchors || []).map((a) => ({ bar: a.bar, time: a.timeSec, scoreId: score.id }));
    if (typeof state !== 'undefined') {
      state.vidScoreOffsetSec = sync.downbeatSec || 0;
      state.videoAnchors = score.editAnchors;
    }
    if (typeof renderAnchorList === 'function') renderAnchorList();
    if (typeof state !== 'undefined' && state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    }
  }

  function mutateSync(score, label, fn) {
    if (!score || typeof ensureScoreAudioSync !== 'function') return;
    ensureScoreAudioSync(score);
    const before = structuredClone(score.audioSync);
    fn(score.audioSync);
    const after = structuredClone(score.audioSync);
    const applySnap = async (snap) => {
      score.audioSync = structuredClone(snap);
      syncLegacyVideoAnchors(score);
      if (typeof BgmRuntime !== 'undefined') BgmRuntime.updateLiveMix(score, Number(state.speed) || 1.0);
      if (typeof persistScoreToBrowserCache === 'function') await persistScoreToBrowserCache(score);
      refresh();
    };
    syncLegacyVideoAnchors(score);
    if (typeof BgmRuntime !== 'undefined') BgmRuntime.updateLiveMix(score, Number(state.speed) || 1.0);
    if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
    refresh();
    if (window.CommandHistory) {
      window.CommandHistory.push(label, () => applySnap(before), () => applySnap(after));
    }
  }

  function formatSec(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const rem = s - m * 60;
    return `${String(m).padStart(2, '0')}:${rem < 10 ? '0' : ''}${rem.toFixed(2)}`;
  }

  function drawWaveformCanvas() {
    if (!waveCanvas || !waveCtx) return;
    const score = getScore();
    if (!score || typeof ensureScoreAudioSync !== 'function') return;
    const rect = window.OsfViewport?.getLogicalRect ? window.OsfViewport.getLogicalRect(waveCanvas) : waveCanvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(240, Math.round(rect.width || 600));
    const cssH = Math.max(106, Math.round(rect.height || 116));
    if (waveCanvas.width !== Math.round(cssW * dpr) || waveCanvas.height !== Math.round(cssH * dpr)) {
      waveCanvas.width = Math.round(cssW * dpr);
      waveCanvas.height = Math.round(cssH * dpr);
    }
    const c = waveCtx;
    c.save();
    c.scale(dpr, dpr);
    c.clearRect(0, 0, cssW, cssH);

    const sync = ensureScoreAudioSync(score);
    const dur = getMediaDuration(score);
    const visDur = dur / zoomLevel;
    const startSec = Math.max(0, Math.min(dur - visDur, scrollNorm * Math.max(0, dur - visDur)));
    const endSec = startSec + visDur;
    const toX = (sec) => ((sec - startSec) / Math.max(0.05, visDur)) * cssW;

    // Layout: Ruler (0..22), Track 1 Video/Audio Waveform (22..trackSplitY), Track 2 Score Measure Strip (trackSplitY..cssH)
    const rulerH = 22;
    trackSplitY = Math.round(rulerH + (cssH - rulerH) * 0.54);
    c.fillStyle = '#F7F8FA';
    c.fillRect(0, 0, cssW, cssH);
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, cssW, rulerH);
    c.fillStyle = '#F2F4F8';
    c.fillRect(0, trackSplitY, cssW, cssH - trackSplitY);
    c.strokeStyle = 'rgba(20, 23, 31, 0.08)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, rulerH + 0.5);
    c.lineTo(cssW, rulerH + 0.5);
    c.moveTo(0, trackSplitY + 0.5);
    c.lineTo(cssW, trackSplitY + 0.5);
    c.stroke();

    // A-B Loop Region Highlight
    if (sync.loopEnabled && typeof ScoreTimeMap !== 'undefined') {
      const aScore = ScoreTimeMap.getScoreBeatTimeSec(score, sync.loopStartBar || 1, 0);
      const bScore = ScoreTimeMap.getScoreBeatTimeSec(score, (sync.loopEndBar || 4) + 1, 0);
      const aMedia = ScoreTimeMap.scoreTimeToMediaTime(score, aScore);
      const bMedia = ScoreTimeMap.scoreTimeToMediaTime(score, bScore);
      const ax = toX(aMedia);
      const bx = toX(bMedia);
      if (bx > 0 && ax < cssW) {
        c.fillStyle = 'rgba(0, 113, 227, 0.11)';
        c.fillRect(Math.max(0, ax), rulerH, Math.min(cssW, bx) - Math.max(0, ax), cssH - rulerH);
      }
    }

    // Track 1: Waveform Peaks, Transients & First Audio Onset Marker
    const wave = typeof BgmRuntime !== 'undefined' ? BgmRuntime.getActiveWaveData(score) : null;
    const bodyTop = rulerH + 3;
    const bodyH = Math.max(22, trackSplitY - bodyTop - 3);
    const midY = bodyTop + bodyH * 0.5;

    if (wave && wave.peaks && wave.peaks.length) {
      const totalBins = wave.peaks.length;
      const waveDur = Math.max(0.1, wave.durationSec || dur);
      const pxStep = 2;
      c.fillStyle = wave.source === 'bgm' ? 'rgba(0, 113, 227, 0.50)' : 'rgba(40, 167, 69, 0.52)';
      for (let x = 0; x < cssW; x += pxStep) {
        const t = startSec + (x / cssW) * visDur;
        if (t < 0 || t > waveDur) continue;
        const bin = Math.min(totalBins - 1, Math.max(0, Math.floor((t / waveDur) * totalBins)));
        const amp = wave.peaks[bin] || 0;
        const barH = Math.max(2, amp * bodyH * 0.88);
        c.fillRect(x, midY - barH * 0.5, 1.5, barH);
      }
      // Onset transient ticks
      if (Array.isArray(wave.onsetsSec)) {
        c.strokeStyle = 'rgba(245, 158, 11, 0.42)';
        c.lineWidth = 1;
        c.beginPath();
        for (let i = 0; i < wave.onsetsSec.length; i++) {
          const ot = wave.onsetsSec[i];
          if (ot < startSec || ot > endSec) continue;
          const ox = toX(ot);
          c.moveTo(ox, bodyTop + 1);
          c.lineTo(ox, bodyTop + 8);
        }
        c.stroke();
      }
      // First effective audio attack flag
      if (typeof wave.firstOnsetSec === 'number' && wave.firstOnsetSec >= startSec && wave.firstOnsetSec <= endSec) {
        const fx = toX(wave.firstOnsetSec);
        c.strokeStyle = '#16A34A';
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(fx, rulerH);
        c.lineTo(fx, trackSplitY);
        c.stroke();
        c.fillStyle = '#16A34A';
        c.fillRect(fx, bodyTop + 1, 34, 12);
        c.fillStyle = '#FFFFFF';
        c.font = '700 8.5px Inter, sans-serif';
        c.textAlign = 'left';
        c.textBaseline = 'middle';
        c.fillText('首音', fx + 4, bodyTop + 7);
      }
    } else {
      c.fillStyle = '#86868B';
      c.font = '500 10.5px Inter, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const hint = cssW < 420
        ? '导入视频/BGM 显示波形，拖动下方曲谱轨对齐'
        : '音视频波形轨 · 导入实拍视频或 BGM 自动检测首音起拍，拖动下方蓝色曲谱轨整轨对齐';
      c.fillText(hint, cssW * 0.5, midY);
    }

    // Track 2: Jianying-style Draggable Score Measure Strip + Anchors
    const measures = score.measures || [];
    const anchoredBars = new Map((sync.anchors || []).map((a) => [a.bar, a]));
    const stripY = trackSplitY + 6;
    const stripH = Math.max(22, cssH - stripY - 6);
    const curMedia = state.isPlaying ? livePlayheadSec : getCurrentMediaTime(score);

    if (typeof ScoreTimeMap !== 'undefined') {
      c.font = '600 10px Inter, monospace';
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      let lastLabelX = -40;
      for (let i = 0; i < measures.length; i++) {
        const barNum = i + 1;
        const scoreSec = ScoreTimeMap.getScoreBeatTimeSec(score, barNum, 0);
        const nextScoreSec = ScoreTimeMap.getScoreBeatTimeSec(score, barNum + 1, 0);
        const mediaSec = ScoreTimeMap.scoreTimeToMediaTime(score, scoreSec);
        const nextMediaSec = ScoreTimeMap.scoreTimeToMediaTime(score, nextScoreSec);
        if (nextMediaSec < startSec - 0.5 || mediaSec > endSec + 0.5) continue;
        const x = toX(mediaSec);
        const xNext = toX(nextMediaSec);
        const bw = Math.max(3, xNext - x - 1.5);
        const isDownbeat = barNum === 1;
        const isAnchor = anchoredBars.has(barNum);
        const isPlayingBar = curMedia >= mediaSec && curMedia < nextMediaSec;

        // Measure pill block on Track 2
        c.fillStyle = isPlayingBar
          ? 'rgba(0, 113, 227, 0.24)'
          : (i % 2 === 0 ? 'rgba(0, 113, 227, 0.12)' : 'rgba(0, 113, 227, 0.07)');
        c.strokeStyle = isPlayingBar ? '#0071E3' : 'rgba(0, 113, 227, 0.28)';
        c.lineWidth = isPlayingBar ? 1.4 : 0.9;
        c.beginPath();
        if (c.roundRect) c.roundRect(x + 0.75, stripY, bw, stripH, 5);
        else c.rect(x + 0.75, stripY, bw, stripH);
        c.fill();
        c.stroke();
        if (bw >= 24) {
          c.fillStyle = isPlayingBar ? '#0051B4' : '#181B22';
          c.font = '700 9.5px Inter, monospace';
          c.fillText(`M${barNum}`, x + 5, stripY + stripH * 0.5);
        }

        // Vertical barline across Track 1
        c.strokeStyle = isAnchor || isDownbeat ? 'rgba(0, 113, 227, 0.74)' : 'rgba(20, 23, 31, 0.12)';
        c.lineWidth = isAnchor || isDownbeat ? 1.5 : 1;
        c.beginPath();
        c.moveTo(x, rulerH);
        c.lineTo(x, trackSplitY);
        c.stroke();

        if (x - lastLabelX >= 26 || isAnchor || isDownbeat) {
          c.fillStyle = isAnchor || isDownbeat ? '#0071E3' : '#6E6E73';
          c.font = '600 9.5px Inter, monospace';
          c.fillText(`M${barNum}`, x + 3, rulerH * 0.52);
          lastLabelX = x;
        }

        // Diamond anchor pin
        if (isAnchor || isDownbeat) {
          const isSel = selectedAnchorBar === barNum;
          c.fillStyle = isSel ? '#FF3B30' : (isDownbeat ? '#181B22' : '#0071E3');
          c.beginPath();
          c.moveTo(x, rulerH - 2);
          c.lineTo(x + 5, rulerH + 4);
          c.lineTo(x, rulerH + 10);
          c.lineTo(x - 5, rulerH + 4);
          c.closePath();
          c.fill();
        }
      }

      // Segment BPM chips
      const segs = ScoreTimeMap.getSegmentBpms(score);
      c.font = '600 9px Inter, monospace';
      c.textAlign = 'center';
      for (const seg of segs) {
        const x0 = toX(seg.fromSec);
        const x1 = toX(seg.toSec);
        if (x1 - x0 < 54 || x1 < 0 || x0 > cssW) continue;
        const cx = (Math.max(0, x0) + Math.min(cssW, x1)) * 0.5;
        c.fillStyle = 'rgba(255, 255, 255, 0.90)';
        c.fillRect(cx - 24, trackSplitY - 15, 48, 13);
        c.fillStyle = '#1D1D1F';
        c.fillText(`${seg.bpm} BPM`, cx, trackSplitY - 8.5);
      }
    }

    // Track label in top-right corner of audio waveform lane (avoid overlapping right-end measure pills in Track 2)
    const topLbl = wave?.source === 'bgm' ? 'BGM轨' : '视频音轨';
    const topW = 54;
    c.fillStyle = 'rgba(255,255,255,0.92)';
    c.fillRect(Math.max(4, cssW - topW - 4), bodyTop + 1, topW, 13);
    c.fillStyle = '#525866';
    c.font = '600 8.5px Inter, sans-serif';
    c.textAlign = 'right';
    c.textBaseline = 'middle';
    c.fillText(topLbl, cssW - 8, bodyTop + 7.5);

    // Shaded In/Out trim curtains (Step 4 Editroom trim region)
    if (typeof state !== 'undefined') {
      const trimIn = Math.max(0, Number(state.vidTrimIn) || 0);
      const trimOut = Math.max(trimIn, Number(state.vidTrimOut) || dur);
      const inX = toX(trimIn);
      const outX = toX(trimOut);
      if (trimIn > 0.02 && inX > 0) {
        c.fillStyle = 'rgba(15, 23, 42, 0.16)';
        c.fillRect(0, rulerH, Math.min(cssW, inX), cssH - rulerH);
        if (inX >= 0 && inX <= cssW) {
          c.strokeStyle = '#0D9488';
          c.lineWidth = 2;
          c.beginPath(); c.moveTo(inX, rulerH); c.lineTo(inX, cssH); c.stroke();
          c.fillStyle = '#0D9488';
          c.fillRect(inX, rulerH, 20, 12);
          c.fillStyle = '#FFFFFF';
          c.font = '700 8px Inter, monospace';
          c.textAlign = 'left';
          c.fillText('IN', inX + 4, rulerH + 6);
        }
      }
      if (trimOut < dur - 0.05 && outX < cssW) {
        c.fillStyle = 'rgba(15, 23, 42, 0.16)';
        c.fillRect(Math.max(0, outX), rulerH, cssW - Math.max(0, outX), cssH - rulerH);
        if (outX >= 0 && outX <= cssW) {
          c.strokeStyle = '#0D9488';
          c.lineWidth = 2;
          c.beginPath(); c.moveTo(outX, rulerH); c.lineTo(outX, cssH); c.stroke();
          c.fillStyle = '#0D9488';
          c.fillRect(Math.max(0, outX - 24), rulerH, 24, 12);
          c.fillStyle = '#FFFFFF';
          c.font = '700 8px Inter, monospace';
          c.textAlign = 'left';
          c.fillText('OUT', Math.max(2, outX - 21), rulerH + 6);
        }
      }
      if (score?.clipScoreTrim?.enabled && typeof window.getScoreClipTrimBoundsSec === 'function') {
        const sb = window.getScoreClipTrimBoundsSec(score);
        if (sb) {
          const toMedia = (st) => (typeof ScoreTimeMap !== 'undefined' && ScoreTimeMap?.scoreTimeToMediaTime)
            ? ScoreTimeMap.scoreTimeToMediaTime(score, st)
            : (st + (Number(state.vidScoreOffsetSec) || 0));
          const sx0 = toX(toMedia(sb.startSec));
          const sx1 = toX(toMedia(sb.endSec));
          const bandY = Math.max(rulerH + 14, cssH - 22);
          c.fillStyle = 'rgba(245, 158, 11, 0.24)';
          c.fillRect(Math.max(0, sx0), bandY, Math.max(4, Math.min(cssW, sx1) - Math.max(0, sx0)), 18);
          c.strokeStyle = '#D97706';
          c.lineWidth = 1.8;
          c.strokeRect(Math.max(0, sx0), bandY, Math.max(4, Math.min(cssW, sx1) - Math.max(0, sx0)), 18);
          c.fillStyle = '#B45309';
          c.font = '700 8px Inter, sans-serif';
          c.textAlign = 'left';
          c.fillText(`谱 M${sb.startBar}-M${sb.endBar}`, Math.max(4, sx0 + 4), bandY + 9);
        }
      }
    }

    // Live Playhead
    const px = toX(curMedia);
    if (px >= -2 && px <= cssW + 2) {
      c.strokeStyle = '#FF3B30';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(px, 0);
      c.lineTo(px, cssH);
      c.stroke();
      c.fillStyle = '#FF3B30';
      c.beginPath();
      c.moveTo(px - 5, 0);
      c.lineTo(px + 5, 0);
      c.lineTo(px, 7);
      c.closePath();
      c.fill();
    }

    c.restore();
  }

  function hitTestAnchorPin(score, clientX, clientY = 0) {
    if (!waveCanvas || typeof ScoreTimeMap === 'undefined') return null;
    const mp = window.OsfViewport?.mapClientPoint
      ? window.OsfViewport.mapClientPoint(clientX, clientY, waveCanvas)
      : (() => { const r = waveCanvas.getBoundingClientRect(); return { x: clientX - r.left, width: Math.max(1, r.width) }; })();
    const cssW = Math.max(1, mp.width);
    const relX = mp.x;
    const sync = ensureScoreAudioSync(score);
    const dur = getMediaDuration(score);
    const visDur = dur / zoomLevel;
    const startSec = Math.max(0, Math.min(dur - visDur, scrollNorm * Math.max(0, dur - visDur)));
    const toX = (sec) => ((sec - startSec) / Math.max(0.05, visDur)) * cssW;

    const candidates = [{ bar: 1, timeSec: sync.downbeatSec || 0 }, ...(sync.anchors || [])];
    let best = null;
    let bestDist = 14;
    for (const c of candidates) {
      const d = Math.abs(toX(c.timeSec) - relX);
      if (d < bestDist) {
        bestDist = d;
        best = c.bar;
      }
    }
    return best;
  }

  function clientXToMediaSec(score, clientX, clientY = 0) {
    const mp = window.OsfViewport?.mapClientPoint
      ? window.OsfViewport.mapClientPoint(clientX, clientY, waveCanvas)
      : (() => { const r = waveCanvas.getBoundingClientRect(); return { x: clientX - r.left, width: Math.max(1, r.width) }; })();
    const cssW = Math.max(1, mp.width);
    const norm = Math.max(0, Math.min(1, mp.x / cssW));
    const dur = getMediaDuration(score);
    const visDur = dur / zoomLevel;
    const startSec = Math.max(0, Math.min(dur - visDur, scrollNorm * Math.max(0, dur - visDur)));
    return startSec + norm * visDur;
  }

  function setAnchorAtBar(score, bar, rawSec, snapTransient = true) {
    const wave = typeof BgmRuntime !== 'undefined' ? BgmRuntime.getActiveWaveData(score) : null;
    let finalSec = Math.max(0, +rawSec.toFixed(3));
    let snapped = false;
    if (snapTransient && wave?.onsetsSec?.length && typeof ScoreTimeMap !== 'undefined') {
      const res = ScoreTimeMap.snapTimeToNearestOnset(finalSec, wave.onsetsSec, 0.085);
      finalSec = res.timeSec;
      snapped = res.snapped;
    }
    mutateSync(score, `设置第 ${bar} 小节对拍锚点`, (sync) => {
      if (bar === 1) {
        sync.downbeatSec = finalSec;
      } else {
        const others = (sync.anchors || []).filter((a) => a.bar !== bar);
        others.push({ bar, beat: 0, timeSec: finalSec });
        others.sort((a, b) => a.bar - b.bar);
        sync.anchors = others;
      }
      selectedAnchorBar = bar;
    });
    return { finalSec, snapped };
  }

  function nudgeSelectedAnchor(deltaMs) {
    const score = getScore();
    if (!score || typeof ensureScoreAudioSync !== 'function') return;
    const bar = selectedAnchorBar || 1;
    const sync = ensureScoreAudioSync(score);
    const curSec = bar === 1
      ? (sync.downbeatSec || 0)
      : (sync.anchors.find((a) => a.bar === bar)?.timeSec ?? ScoreTimeMap.scoreTimeToMediaTime(score, ScoreTimeMap.getScoreBeatTimeSec(score, bar, 0)));
    const nextSec = Math.max(0, +(curSec + deltaMs / 1000).toFixed(3));
    setAnchorAtBar(score, bar, nextSec, false);
  }

  function triggerTapToBarDrop() {
    const score = getScore();
    if (!score) return;
    const maxBars = Math.max(1, (score.measures || []).length);
    const curMedia = getCurrentMediaTime(score);
    const bar = Math.min(maxBars, Math.max(1, tapNextBar));
    const { finalSec, snapped } = setAnchorAtBar(score, bar, curMedia, true);
    tapNextBar = Math.min(maxBars, bar + 1);
    if (typeof showToast === 'function') {
      showToast(`第 ${bar} 小节已锁定 ${finalSec.toFixed(2)}s${snapped ? '（已吸附瞬态）' : ''}`);
    }
  }

  function autoAlignFirstNote(targetScore, silent = false) {
    const score = targetScore || getScore();
    if (!score || typeof ScoreTimeMap === 'undefined' || typeof ScoreTimeMap.autoAlignFirstNoteToAudio !== 'function') {
      if (!silent && typeof showToast === 'function') showToast('请先导入实拍视频或 BGM 音频');
      return null;
    }
    const res = ScoreTimeMap.autoAlignFirstNoteToAudio(score);
    if (!res) {
      if (!silent && typeof showToast === 'function') showToast('尚未检测到视频或 BGM 音轨波形');
      return null;
    }
    mutateSync(score, '首个有效音自动对齐', (sync) => {
      const delta = res.downbeatSec - (Number(sync.downbeatSec) || 0);
      sync.downbeatSec = res.downbeatSec;
      if (Array.isArray(sync.anchors) && sync.anchors.length) {
        sync.anchors = sync.anchors.map((a) => ({
          ...a,
          timeSec: Math.max(0, +(Number(a.timeSec || 0) + delta).toFixed(3))
        }));
      }
    });
    selectedAnchorBar = 1;
    if (!silent && typeof showToast === 'function') {
      const beatNote = res.firstEffectiveBeat > 0.01 ? `（曲谱第 ${res.firstEffectiveBeat.toFixed(2)} 拍起声）` : '';
      showToast(`首音自动对齐完成：音轨首音 ${res.firstAudioOnsetSec.toFixed(2)}s → 起拍 ${res.downbeatSec.toFixed(2)}s${beatNote}`);
    }
    return res;
  }

  function ensureHiddenBgmInput() {
    let inp = document.getElementById('fileInputBgmAudio');
    if (!inp) {
      inp = document.createElement('input');
      inp.type = 'file';
      inp.id = 'fileInputBgmAudio';
      inp.className = 'hidden';
      inp.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const score = getScore();
        if (!score || typeof BgmRuntime === 'undefined') return;
        try {
          if (typeof setLiveImportBanner === 'function') setLiveImportBanner(true, 55, `正在解码 BGM「${file.name}」…`);
          const decoded = await BgmRuntime.decodeForScore(score, file, file.name, true);
          if (typeof setLiveImportBanner === 'function') setLiveImportBanner(false);
          const sync = ensureScoreAudioSync(score);
          if ((sync.downbeatSec || 0) === 0 && (!sync.anchors || !sync.anchors.length) && decoded?.firstOnsetSec > 0.02) {
            autoAlignFirstNote(score, true);
          }
          refresh();
          window.WorkbenchShell?.refresh?.();
          const bpmTip = decoded?.estimatedBpm ? ` · 估算 ${decoded.estimatedBpm} BPM` : '';
          const onsetTip = decoded?.firstOnsetSec > 0.02 ? ` · 首音已对齐 ${decoded.firstOnsetSec.toFixed(2)}s` : '';
          showToast(`已导入 BGM「${file.name}」(${decoded.durationSec.toFixed(1)}s${bpmTip}${onsetTip})`);
        } catch (err) {
          if (typeof setLiveImportBanner === 'function') setLiveImportBanner(false);
          showToast(`BGM 解码失败：${err.message || '不支持的音频格式'}`);
        }
      });
      document.body.appendChild(inp);
    }
    return inp;
  }

  function renderInto(container, isCompact = false) {
    if (!container) return;
    activeHost = container;
    compactMode = Boolean(isCompact);
    const score = getScore();
    if (!score || typeof ensureScoreAudioSync !== 'function') return;
    const sync = ensureScoreAudioSync(score);
    const wave = typeof BgmRuntime !== 'undefined' ? BgmRuntime.getActiveWaveData(score) : null;
    const hasBgm = typeof BgmRuntime !== 'undefined' && BgmRuntime.buffers.has(score.id);
    const speedNow = Number(state.speed) || 1.0;
    const maxBars = Math.max(1, (score.measures || []).length);

    container.replaceChildren();
    const root = document.createElement('div');
    root.className = compactMode ? 'osf-timeline-root is-compact' : 'osf-timeline-root';

    // Top Toolbar Row
    const barTop = document.createElement('div');
    barTop.className = 'osf-tl-toolbar';
    const bgmLabel = hasBgm
      ? `${sync.bgmName || 'BGM 伴奏'} (${(sync.bgmDurationSec || 0).toFixed(1)}s)`
      : (wave?.source === 'video' ? `实拍视频音轨 (${wave.durationSec.toFixed(1)}s)` : '未载入 BGM 伴奏');
    const tempoCmp = (wave?.estimatedBpm && typeof ScoreTimeMap !== 'undefined' && typeof ScoreTimeMap.compareAudioBpmWithScore === 'function')
      ? ScoreTimeMap.compareAudioBpmWithScore(wave.rawBpm ?? wave.estimatedBpm, score.bpm || 96, wave.confidence ?? 0.6)
      : null;
    const estTargetBpm = tempoCmp?.normalizedBpm || wave?.estimatedBpm;
    const estBtnLabel = tempoCmp?.status === 'harmonic_match'
      ? `实测 ${tempoCmp.rawBpm} (倍频一致)`
      : (tempoCmp?.status === 'matched'
          ? `实测 ${estTargetBpm} BPM (一致)`
          : (tempoCmp?.status === 'mismatch'
              ? `同步实测 ${estTargetBpm} BPM (${tempoCmp.diffBpm > 0 ? '+' : ''}${tempoCmp.diffBpm})`
              : `同步估算 ${estTargetBpm} BPM`));
    barTop.innerHTML = `
      <div class="osf-tl-group">
        <button type="button" class="osf-btn-primary osf-tl-import-bgm">导入 BGM</button>
        <button type="button" class="osf-btn-primary osf-tl-auto-first" title="自动检测音视频第一声并对齐曲谱首个有效音符">首音自动对齐</button>
        <button type="button" id="osfTlVarTempoBtn" class="osf-tl-var-tempo" title="采用 Editroom FFT 频谱通量 + 低频重拍追踪，自动生成变速小节锚点">自动变速对拍</button>
        ${hasBgm ? '<button type="button" class="osf-tl-clear-bgm">移除</button>' : ''}
        <span class="osf-tl-meta" title="${bgmLabel}">${bgmLabel}</span>
        ${estTargetBpm ? `<button type="button" class="osf-tl-apply-est ${tempoCmp?.status === 'mismatch' ? 'is-warn' : ''}" data-est-bpm="${estTargetBpm}" title="${tempoCmp ? tempoCmp.harmonicLabel : '一键应用估算速度'}">${estBtnLabel}</button>` : ''}
      </div>
      <div class="osf-tl-group">
        <button type="button" id="osfTlSetInBtn" class="osf-tl-trim-in" title="将当前播放头设为剪辑入点 (IN)">设入点</button>
        <button type="button" id="osfTlSetOutBtn" class="osf-tl-trim-out" title="将当前播放头设为剪辑出点 (OUT)">设出点</button>
        <button type="button" id="osfTlResetTrimBtn" class="osf-tl-trim-reset" title="恢复完整时长区间">重置区间</button>
        <button type="button" class="osf-tl-tap-bpm">Tap 测速</button>
        <button type="button" class="osf-tl-downbeat">当前设第1拍</button>
        <button type="button" class="osf-tl-live-tap" aria-pressed="${tapToBarActive}">空格打拍</button>
        <button type="button" class="osf-tl-reset-anchors">重置</button>
      </div>
    `;

    // Waveform Canvas Block
    const waveBox = document.createElement('div');
    waveBox.className = 'osf-tl-wave-wrap';
    waveBox.innerHTML = `<canvas class="osf-tl-canvas" aria-label="BGM 波形与小节对拍时间轴"></canvas>`;
    waveWrap = waveBox;
    waveCanvas = waveBox.querySelector('canvas');
    waveCtx = waveCanvas.getContext('2d');

    const nBarsAll = Math.max(1, score.measures?.length || 1);
    const ct = typeof ensureScoreClipTrim === 'function'
      ? ensureScoreClipTrim(score)
      : (score.clipScoreTrim ||= { enabled: false, startBar: 1, endBar: nBarsAll, startSec: 0, endSec: 0, locked: false });
    const durNow = Math.max(1, getMediaDuration(score));
    const dualTrimBar = document.createElement('div');
    dualTrimBar.className = 'osf-tl-dualtrim';
    dualTrimBar.innerHTML = `
      <div class="osf-tl-dt-row">
        <span class="osf-tl-dt-tag is-vid">视频/伴奏轨</span>
        <label>IN <input type="range" id="osfDtVidIn" min="0" max="${Math.max(0.5, durNow - 0.5).toFixed(1)}" step="0.1" value="${(Number(state?.vidTrimIn) || 0).toFixed(1)}"><b>${(Number(state?.vidTrimIn) || 0).toFixed(1)}s</b></label>
        <label>OUT <input type="range" id="osfDtVidOut" min="0.5" max="${durNow.toFixed(1)}" step="0.1" value="${Math.min(durNow, Number(state?.vidTrimOut) || durNow).toFixed(1)}"><b>${Math.min(durNow, Number(state?.vidTrimOut) || durNow).toFixed(1)}s</b></label>
      </div>
      <div class="osf-tl-dt-row">
        <span class="osf-tl-dt-tag is-score">曲谱轨裁切</span>
        <button type="button" id="osfDtScoreToggle" aria-pressed="${Boolean(ct.enabled)}">${ct.enabled ? '已启用' : '全曲'}</button>
        <label>起 <input type="range" id="osfDtBarIn" min="1" max="${nBarsAll}" step="1" value="${ct.startBar}" ${ct.locked ? 'disabled' : ''}><b>M${ct.startBar}</b></label>
        <label>止 <input type="range" id="osfDtBarOut" min="1" max="${nBarsAll}" step="1" value="${ct.endBar}" ${ct.locked ? 'disabled' : ''}><b>M${ct.endBar}</b></label>
        <button type="button" id="osfDtScoreLock" aria-pressed="${Boolean(ct.locked)}">${ct.locked ? '已锁定' : '锁定'}</button>
        <button type="button" id="osfDtScoreReset">重置</button>
      </div>
    `;

    // Precision Nudge, Zoom, A-B Loop & Speed Row
    const subBar = document.createElement('div');
    subBar.className = 'osf-tl-subbar';
    const selBar = selectedAnchorBar || 1;
    const selTime = selBar === 1
      ? (sync.downbeatSec || 0)
      : (sync.anchors.find((a) => a.bar === selBar)?.timeSec ?? 0);
    subBar.innerHTML = `
      <div class="osf-tl-group">
        <span class="osf-tl-anchor-tag">选中 M${selBar} · ${formatSec(selTime)}</span>
        <button type="button" data-nudge="-50">-50ms</button>
        <button type="button" data-nudge="-10">-10ms</button>
        <button type="button" data-nudge="10">+10ms</button>
        <button type="button" data-nudge="50">+50ms</button>
        <button type="button" class="osf-tl-snap-now">吸附瞬态</button>
      </div>
      <div class="osf-tl-group">
        <label class="osf-tl-mini-field">缩放<input type="range" class="osf-tl-zoom" min="1" max="8" step="0.5" value="${zoomLevel}"></label>
        <label class="osf-tl-mini-field"><input type="checkbox" class="osf-tl-loop-chk" ${sync.loopEnabled ? 'checked' : ''}>A-B循环</label>
        <input type="number" class="osf-tl-loop-a" min="1" max="${maxBars}" value="${sync.loopStartBar || 1}" aria-label="循环起始小节">
        <span>~</span>
        <input type="number" class="osf-tl-loop-b" min="1" max="${maxBars}" value="${Math.min(maxBars, sync.loopEndBar || 4)}" aria-label="循环结束小节">
        <div class="osf-speed-pills">
          ${[0.5, 0.75, 1.0, 1.25].map((sp) => `<button type="button" data-spd="${sp}" aria-pressed="${Math.abs(speedNow - sp) < 0.04}">${sp}x</button>`).join('')}
        </div>
      </div>
    `;
    anchorInfoEl = subBar.querySelector('.osf-tl-anchor-tag');
    statusEl = barTop.querySelector('.osf-tl-meta');

    // 4-Channel Mixer Strip
    const mixerBox = document.createElement('div');
    mixerBox.className = 'osf-tl-mixer';
    const channels = [
      { key: 'bgm', label: 'BGM 伴奏', hasOffset: true },
      { key: 'video', label: '原片音轨' },
      { key: 'synth', label: '乐谱合成' },
      { key: 'metro', label: '节拍器' }
    ];
    for (const ch of channels) {
      const volVal = Math.round((sync.mix[`${ch.key}Vol`] ?? 1) * 100);
      const muted = Boolean(sync.mix[`${ch.key}Muted`]);
      const solo = Boolean(sync.mix[`${ch.key}Solo`]);
      const chEl = document.createElement('div');
      chEl.className = 'osf-mix-ch';
      chEl.innerHTML = `
        <span class="osf-mix-name">${ch.label}</span>
        <input type="range" class="osf-mix-vol" data-ch="${ch.key}" min="0" max="150" value="${volVal}" aria-label="${ch.label}音量">
        <button type="button" class="osf-mix-m" data-ch="${ch.key}" aria-pressed="${muted}" title="静音">M</button>
        <button type="button" class="osf-mix-s" data-ch="${ch.key}" aria-pressed="${solo}" title="独奏">S</button>
        ${ch.hasOffset ? `<label class="osf-mix-off" title="BGM 偏移毫秒"><span>偏移</span><input type="number" class="osf-bgm-offset" min="-1000" max="1000" step="10" value="${sync.mix.bgmOffsetMs || 0}"><span>ms</span></label>` : ''}
      `;
      mixerBox.append(chEl);
    }

    root.append(barTop, dualTrimBar, waveBox, subBar, mixerBox);
    container.append(root);

    // Bind Toolbar Actions
    barTop.querySelector('.osf-tl-import-bgm').onclick = () => ensureHiddenBgmInput().click();
    barTop.querySelector('.osf-tl-auto-first').onclick = () => autoAlignFirstNote(score, false);
    const varTempoBtn = barTop.querySelector('#osfTlVarTempoBtn');
    if (varTempoBtn) {
      varTempoBtn.onclick = async () => {
        if (typeof ScoreTimeMap === 'undefined' || !ScoreTimeMap.autoTrackVariableTempoAnchors) return;
        const label = varTempoBtn.textContent;
        varTempoBtn.disabled = true;
        varTempoBtn.textContent = '正在分析节拍…';
        let res;
        try {
          res = await ScoreTimeMap.autoTrackVariableTempoAnchors(score);
        } catch (err) {
          showToast?.(`节拍分析失败：${err.message}`);
          return;
        } finally {
          varTempoBtn.disabled = false;
          varTempoBtn.textContent = label;
        }
        if (getScore() !== score) return;
        if (!res || !res.ok) {
          showToast?.(res?.reason === 'no_beats' ? '未找到稳定拍点，请手动校准' : '请先导入伴奏或实拍视频');
          return;
        }
        if (res.bpm && res.source === 'editroom_fft' && typeof applyUnifiedScoreBpm === 'function') {
          applyUnifiedScoreBpm(res.bpm, `自动变速对拍完成：约 ${res.bpm} BPM，已生成 ${res.anchorsCount} 个小节锚点`);
        } else {
          showToast?.(`自动变速对拍完成：首拍 ${res.downbeatSec.toFixed(2)}s，已落锚 ${res.anchorsCount} 个小节`);
        }
        syncLegacyVideoAnchors(score);
        if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
        refresh();
      };
    }
    const setInBtn = barTop.querySelector('#osfTlSetInBtn');
    const setOutBtn = barTop.querySelector('#osfTlSetOutBtn');
    const resetTrimBtn = barTop.querySelector('#osfTlResetTrimBtn');
    const syncTrimInputs = () => {
      const inEl = document.getElementById('vidTrimInInput');
      const outEl = document.getElementById('vidTrimOutInput');
      if (inEl && typeof state !== 'undefined') inEl.value = (Number(state.vidTrimIn) || 0).toFixed(1);
      if (outEl && typeof state !== 'undefined') outEl.value = (Number(state.vidTrimOut) || getMediaDuration(score)).toFixed(1);
      if (typeof saveClipPlacement === 'function') saveClipPlacement();
      drawWaveformCanvas();
    };
    if (setInBtn) {
      setInBtn.onclick = () => {
        const t = getCurrentMediaTime(score);
        const curOut = Math.max(t + 0.5, Number(state?.vidTrimOut) || getMediaDuration(score));
        if (typeof state !== 'undefined') {
          state.vidTrimIn = +Math.max(0, Math.min(curOut - 0.5, t)).toFixed(2);
          state.vidTrimOut = +curOut.toFixed(2);
        }
        syncTrimInputs();
        showToast?.(`已设剪辑入点 IN = ${(state?.vidTrimIn || 0).toFixed(2)}s`);
      };
    }
    if (setOutBtn) {
      setOutBtn.onclick = () => {
        const t = getCurrentMediaTime(score);
        const curIn = Math.max(0, Number(state?.vidTrimIn) || 0);
        if (typeof state !== 'undefined') {
          state.vidTrimOut = +Math.max(curIn + 0.5, t).toFixed(2);
        }
        syncTrimInputs();
        showToast?.(`已设剪辑出点 OUT = ${(state?.vidTrimOut || 0).toFixed(2)}s`);
      };
    }
    if (resetTrimBtn) {
      resetTrimBtn.onclick = () => {
        const dur = getMediaDuration(score);
        if (typeof state !== 'undefined') {
          state.vidTrimIn = 0;
          state.vidTrimOut = +dur.toFixed(2);
        }
        syncTrimInputs();
        showToast?.(`已恢复完整裁剪区间 (0.0s ~ ${dur.toFixed(1)}s)`);
      };
    }
    const dtVidIn = dualTrimBar.querySelector('#osfDtVidIn');
    const dtVidOut = dualTrimBar.querySelector('#osfDtVidOut');
    if (dtVidIn) {
      dtVidIn.oninput = () => {
        const v = Number(dtVidIn.value) || 0;
        const out = Number(state?.vidTrimOut) || durNow;
        state.vidTrimIn = +Math.max(0, Math.min(out - 0.5, v)).toFixed(2);
        const b = dtVidIn.parentElement?.querySelector('b');
        if (b) b.textContent = `${state.vidTrimIn.toFixed(1)}s`;
        syncTrimInputs();
      };
    }
    if (dtVidOut) {
      dtVidOut.oninput = () => {
        const v = Number(dtVidOut.value) || durNow;
        const inn = Number(state?.vidTrimIn) || 0;
        state.vidTrimOut = +Math.max(inn + 0.5, Math.min(durNow, v)).toFixed(2);
        const b = dtVidOut.parentElement?.querySelector('b');
        if (b) b.textContent = `${state.vidTrimOut.toFixed(1)}s`;
        syncTrimInputs();
      };
    }
    const commitScoreTrim = (reRender = false) => {
      ct.startSec = 0;
      ct.endSec = 0;
      if (typeof persistScoreToBrowserCache === 'function' && !score.isPublicDemo) persistScoreToBrowserCache(score);
      if (state?.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
        renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
      }
      drawWaveformCanvas();
      if (reRender) renderInto(container, isCompact);
    };
    const dtScTog = dualTrimBar.querySelector('#osfDtScoreToggle');
    if (dtScTog) dtScTog.onclick = () => { ct.enabled = !ct.enabled; commitScoreTrim(true); };
    const dtScLock = dualTrimBar.querySelector('#osfDtScoreLock');
    if (dtScLock) dtScLock.onclick = () => { ct.locked = !ct.locked; commitScoreTrim(true); };
    const dtScRst = dualTrimBar.querySelector('#osfDtScoreReset');
    if (dtScRst) dtScRst.onclick = () => { ct.enabled = false; ct.locked = false; ct.startBar = 1; ct.endBar = nBarsAll; commitScoreTrim(true); };
    const dtBarIn = dualTrimBar.querySelector('#osfDtBarIn');
    const dtBarOut = dualTrimBar.querySelector('#osfDtBarOut');
    if (dtBarIn) {
      dtBarIn.oninput = () => {
        if (ct.locked) return;
        ct.enabled = true;
        ct.startBar = Math.max(1, Math.min(ct.endBar, Math.round(Number(dtBarIn.value) || 1)));
        const b = dtBarIn.parentElement?.querySelector('b');
        if (b) b.textContent = `M${ct.startBar}`;
        commitScoreTrim(false);
      };
    }
    if (dtBarOut) {
      dtBarOut.oninput = () => {
        if (ct.locked) return;
        ct.enabled = true;
        ct.endBar = Math.max(ct.startBar, Math.min(nBarsAll, Math.round(Number(dtBarOut.value) || nBarsAll)));
        const b = dtBarOut.parentElement?.querySelector('b');
        if (b) b.textContent = `M${ct.endBar}`;
        commitScoreTrim(false);
      };
    }
    const clearBtn = barTop.querySelector('.osf-tl-clear-bgm');
    if (clearBtn) {
      clearBtn.onclick = async () => {
        await BgmRuntime.deleteBlob(score.id);
        mutateSync(score, '移除 BGM 伴奏', (s) => {
          s.bgmName = '';
          s.bgmMime = '';
          s.bgmDurationSec = 0;
        });
        showToast('已移除当前曲谱的 BGM 伴奏');
      };
    }
    const applyEstBtn = barTop.querySelector('.osf-tl-apply-est');
    if (applyEstBtn && wave?.estimatedBpm) {
      applyEstBtn.onclick = () => {
        const targetBpm = Number(applyEstBtn.dataset.estBpm) || wave.estimatedBpm;
        if (tempoCmp && tempoCmp.status !== 'mismatch' && window.OsfTempoSync?.openPopover) {
          window.OsfTempoSync.openPopover(applyEstBtn);
          return;
        }
        if (typeof applyUnifiedScoreBpm === 'function') applyUnifiedScoreBpm(targetBpm, `已将谱面速度同步为实测 ${targetBpm} BPM`);
        refresh();
      };
    }
    barTop.querySelector('.osf-tl-tap-bpm').onclick = () => {
      if (!tapTracker && typeof ScoreTimeMap !== 'undefined') tapTracker = ScoreTimeMap.createTapTempoTracker();
      const bpm = tapTracker ? tapTracker.tap(performance.now()) : null;
      if (bpm && typeof applyUnifiedScoreBpm === 'function') {
        applyUnifiedScoreBpm(bpm, `Tap 测速已设定为 ${bpm} BPM`);
      } else {
        showToast('请按节拍连续点击 Tap 测速');
      }
    };
    barTop.querySelector('.osf-tl-downbeat').onclick = () => {
      const t = getCurrentMediaTime(score);
      const { finalSec, snapped } = setAnchorAtBar(score, 1, t, true);
      showToast(`已将第 1 小节第 1 拍对齐至 ${finalSec.toFixed(2)}s${snapped ? '（瞬态吸附）' : ''}`);
    };
    const liveTapBtn = barTop.querySelector('.osf-tl-live-tap');
    liveTapBtn.onclick = () => {
      if (!tapToBarActive) {
        tapToBarActive = true;
        tapNextBar = 2;
        liveTapBtn.setAttribute('aria-pressed', 'true');
        showToast('实时打拍已开启：播放时按空格或点击此按钮可逐小节落锚');
      } else if (state.isPlaying) {
        triggerTapToBarDrop();
      } else {
        tapToBarActive = false;
        liveTapBtn.setAttribute('aria-pressed', 'false');
        showToast('已关闭实时打拍模式');
      }
    };
    barTop.querySelector('.osf-tl-reset-anchors').onclick = () => {
      mutateSync(score, '重置对拍锚点', (s) => {
        s.downbeatSec = 0;
        s.anchors = [];
      });
      selectedAnchorBar = 1;
      showToast('已重置全部小节对拍锚点');
    };

    // Bind Nudge / Zoom / Loop / Speed
    for (const b of subBar.querySelectorAll('[data-nudge]')) {
      b.onclick = () => nudgeSelectedAnchor(Number(b.dataset.nudge) || 0);
    }
    subBar.querySelector('.osf-tl-snap-now').onclick = () => {
      const bar = selectedAnchorBar || 1;
      const curSec = bar === 1 ? (sync.downbeatSec || 0) : (sync.anchors.find((a) => a.bar === bar)?.timeSec ?? 0);
      const { finalSec, snapped } = setAnchorAtBar(score, bar, curSec, true);
      showToast(snapped ? `M${bar} 已吸附至最近瞬态 ${finalSec.toFixed(3)}s` : '附近 85ms 内无明显瞬态峰值');
    };
    subBar.querySelector('.osf-tl-zoom').oninput = (e) => {
      zoomLevel = Math.max(1, Math.min(8, Number(e.target.value) || 1));
      drawWaveformCanvas();
    };
    const loopChk = subBar.querySelector('.osf-tl-loop-chk');
    const loopA = subBar.querySelector('.osf-tl-loop-a');
    const loopB = subBar.querySelector('.osf-tl-loop-b');
    const updateLoop = () => {
      const aVal = Math.max(1, Math.min(maxBars, Number(loopA.value) || 1));
      const bVal = Math.max(aVal, Math.min(maxBars, Number(loopB.value) || aVal));
      mutateSync(score, '调整 A-B 循环区间', (s) => {
        s.loopEnabled = loopChk.checked;
        s.loopStartBar = aVal;
        s.loopEndBar = bVal;
      });
    };
    loopChk.onchange = updateLoop;
    loopA.onchange = updateLoop;
    loopB.onchange = updateLoop;
    for (const b of subBar.querySelectorAll('[data-spd]')) {
      b.onclick = () => {
        state.speed = Number(b.dataset.spd) || 1.0;
        if (typeof BgmRuntime !== 'undefined') BgmRuntime.updateLiveMix(score, state.speed);
        const spdSel = document.getElementById('speedSelect');
        if (spdSel) spdSel.value = String(state.speed);
        refresh();
        window.WorkbenchShell?.refresh?.();
      };
    }

    // Bind Mixer Controls
    for (const rng of mixerBox.querySelectorAll('.osf-mix-vol')) {
      rng.oninput = () => {
        sync.mix[`${rng.dataset.ch}Vol`] = Number(rng.value) / 100;
        if (typeof BgmRuntime !== 'undefined') BgmRuntime.updateLiveMix(score, Number(state.speed) || 1.0);
      };
      rng.onchange = () => {
        if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
      };
    }
    for (const btn of mixerBox.querySelectorAll('.osf-mix-m')) {
      btn.onclick = () => {
        const k = btn.dataset.ch;
        const next = !sync.mix[`${k}Muted`];
        mutateSync(score, `切换 ${k} 静音`, (s) => { s.mix[`${k}Muted`] = next; });
        if (k === 'metro') {
          state.metronomeEnabled = !next;
          if (typeof syncAllMetronomeUI === 'function') syncAllMetronomeUI();
        }
      };
    }
    for (const btn of mixerBox.querySelectorAll('.osf-mix-s')) {
      btn.onclick = () => {
        const k = btn.dataset.ch;
        mutateSync(score, `切换 ${k} 独奏`, (s) => { s.mix[`${k}Solo`] = !s.mix[`${k}Solo`]; });
      };
    }
    const offInp = mixerBox.querySelector('.osf-bgm-offset');
    if (offInp) {
      offInp.onchange = () => {
        const ms = Math.max(-1000, Math.min(1000, Number(offInp.value) || 0));
        mutateSync(score, '调整 BGM 偏移', (s) => { s.mix.bgmOffsetMs = ms; });
      };
    }

    // Interactive Dual-Track Pointer Drag (Anchor pin drag, Track 2 Whole-Score-Track drag, OR Playhead scrub)
    let draggingBar = null;
    let draggingWholeTrack = false;
    let dragStartX = 0;
    let origDownbeat = 0;
    let origAnchors = [];
    let scrubbing = false;
    waveCanvas.addEventListener('pointerdown', (e) => {
      try { waveCanvas.setPointerCapture(e.pointerId); } catch (_) {}
      const mp = window.OsfViewport?.mapClientPoint
        ? window.OsfViewport.mapClientPoint(e.clientX, e.clientY, waveCanvas)
        : (() => { const r = waveCanvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, width: r.width }; })();
      const relY = mp.y;
      const hitBar = hitTestAnchorPin(score, e.clientX, e.clientY);
      if (hitBar !== null && relY < trackSplitY) {
        draggingBar = hitBar;
        selectedAnchorBar = hitBar;
        drawWaveformCanvas();
        return;
      }
      if (relY >= trackSplitY) {
        draggingWholeTrack = true;
        dragStartX = window.OsfViewport?.isForcedLandscape?.() ? e.clientY : e.clientX;
        origDownbeat = Number(sync.downbeatSec) || 0;
        origAnchors = (sync.anchors || []).map((a) => ({ ...a }));
        waveCanvas.style.cursor = 'grabbing';
        return;
      }
      scrubbing = true;
      seekToMediaTime(score, clientXToMediaSec(score, e.clientX, e.clientY));
    });
    waveCanvas.addEventListener('pointermove', (e) => {
      if (draggingBar !== null) {
        const t = Math.max(0, +clientXToMediaSec(score, e.clientX, e.clientY).toFixed(3));
        if (draggingBar === 1) sync.downbeatSec = t;
        else {
          const found = sync.anchors.find((a) => a.bar === draggingBar);
          if (found) found.timeSec = t;
          else sync.anchors.push({ bar: draggingBar, beat: 0, timeSec: t });
          sync.anchors.sort((a, b) => a.bar - b.bar);
        }
        if (anchorInfoEl) anchorInfoEl.textContent = `选中 M${draggingBar} · ${formatSec(t)}`;
        drawWaveformCanvas();
      } else if (draggingWholeTrack) {
        const rect = window.OsfViewport?.getLogicalRect ? window.OsfViewport.getLogicalRect(waveCanvas) : waveCanvas.getBoundingClientRect();
        const dur = getMediaDuration(score);
        const visDur = dur / zoomLevel;
        const curCoord = window.OsfViewport?.isForcedLandscape?.() ? e.clientY : e.clientX;
        const dt = ((curCoord - dragStartX) / Math.max(1, rect.width)) * visDur;
        const nextDown = Math.max(0, +(origDownbeat + dt).toFixed(3));
        const actualDt = nextDown - origDownbeat;
        sync.downbeatSec = nextDown;
        sync.anchors = origAnchors.map((a) => ({
          ...a,
          timeSec: Math.max(0, +(Number(a.timeSec || 0) + actualDt).toFixed(3))
        }));
        syncLegacyVideoAnchors(score);
        if (anchorInfoEl) anchorInfoEl.textContent = `整轨偏移 · 起拍 ${formatSec(nextDown)}`;
        drawWaveformCanvas();
      } else if (scrubbing) {
        seekToMediaTime(score, clientXToMediaSec(score, e.clientX));
      }
    });
    const finishWaveDrag = (e) => {
      if (draggingBar !== null) {
        const t = Math.max(0, +clientXToMediaSec(score, e.clientX).toFixed(3));
        const bar = draggingBar;
        draggingBar = null;
        setAnchorAtBar(score, bar, t, true);
      }
      if (draggingWholeTrack) {
        draggingWholeTrack = false;
        waveCanvas.style.cursor = '';
        const finalDown = Number(sync.downbeatSec) || 0;
        const finalAnchors = (sync.anchors || []).map((a) => ({ ...a }));
        sync.downbeatSec = origDownbeat;
        sync.anchors = origAnchors.map((a) => ({ ...a }));
        mutateSync(score, '拖动曲谱轨整体对拍', (s) => {
          s.downbeatSec = finalDown;
          s.anchors = finalAnchors;
        });
      }
      scrubbing = false;
    };
    waveCanvas.addEventListener('pointerup', finishWaveDrag);
    waveCanvas.addEventListener('pointercancel', () => {
      draggingBar = null;
      draggingWholeTrack = false;
      waveCanvas.style.cursor = '';
      scrubbing = false;
    });
    waveCanvas.addEventListener('dblclick', (e) => {
      const hitBar = hitTestAnchorPin(score, e.clientX);
      if (hitBar && hitBar > 1) {
        mutateSync(score, `移除第 ${hitBar} 小节锚点`, (s) => {
          s.anchors = (s.anchors || []).filter((a) => a.bar !== hitBar);
        });
        showToast(`已移除第 ${hitBar} 小节锚点`);
      } else {
        // Double-clicking open ruler adds an anchor for the nearest bar
        const t = clientXToMediaSec(score, e.clientX);
        if (typeof ScoreTimeMap !== 'undefined') {
          const scoreSec = ScoreTimeMap.mediaTimeToScoreTime(score, t);
          const barIdx = typeof locateMeasureAtTotalBeats === 'function'
            ? locateMeasureAtTotalBeats(score, Math.max(0, scoreSec) / getSecPerBeat(score)).barIdx
            : 0;
          const barNum = Math.max(1, barIdx + 1);
          setAnchorAtBar(score, barNum, t, true);
          showToast(`已为第 ${barNum} 小节添加锚点`);
        }
      }
    });
    waveCanvas.addEventListener('wheel', (e) => {
      if (zoomLevel <= 1) return;
      e.preventDefault();
      scrollNorm = Math.max(0, Math.min(1, scrollNorm + (e.deltaX + e.deltaY) * 0.0008));
      drawWaveformCanvas();
    }, { passive: false });

    requestAnimationFrame(drawWaveformCanvas);
  }

  function refresh() {
    if (activeHost && document.contains(activeHost)) {
      renderInto(activeHost, compactMode);
    }
  }

  function updatePlayhead(scoreSec) {
    if (isInternalSeek) return;
    const score = getScore();
    if (!score || !waveCanvas) return;
    livePlayheadSec = typeof ScoreTimeMap !== 'undefined'
      ? ScoreTimeMap.scoreTimeToMediaTime(score, Math.max(0, scoreSec))
      : Math.max(0, scoreSec);
    drawWaveformCanvas();
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', (event) => {
      if (!tapToBarActive || event.code !== 'Space') return;
      const tag = event.target && event.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (typeof state !== 'undefined' && state.isPlaying) {
        event.preventDefault();
        triggerTapToBarDrop();
      }
    });
  }

  globalScope.TimelineDock = {
    renderInto,
    refresh,
    updatePlayhead,
    autoAlignFirstNote,
    importBgm: () => ensureHiddenBgmInput().click()
  };
})(typeof window !== 'undefined' ? window : globalThis);
