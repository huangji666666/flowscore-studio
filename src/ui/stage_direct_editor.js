(function initStageDirectEditor(globalScope) {
  const MODE_LS_KEY = 'osf_v27_app_mode';
  const WELCOME_LS_KEY = 'osf_v27_welcome_dismissed';
  const BRAND_SQ = 'M 58 4 L 134 4 C 158 4 170 4 179 13 C 188 22 188 34 188 58 L 188 134 C 188 158 188 170 179 179 C 170 188 158 188 134 188 L 58 188 C 34 188 22 188 13 179 C 4 170 4 158 4 134 L 4 58 C 4 34 4 22 13 13 C 22 4 34 4 58 4 Z';

  function renderFlowScoreBrandSvg(prefix = 'fs17_') {
    const p = String(prefix || 'fs17_').replace(/[^a-zA-Z0-9_-]/g, '');
    return `<svg class="osf-brand-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192" width="100%" height="100%" role="img" aria-label="流动谱面工作箱">
      <defs>
        <clipPath id="${p}clip"><path d="${BRAND_SQ}"/></clipPath>
        <linearGradient id="${p}l_bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="#E7EEF8"/></linearGradient>
        <linearGradient id="${p}l_rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="rgba(255,255,255,0.95)"/><stop offset="50%" stop-color="rgba(15,23,42,0.06)"/><stop offset="100%" stop-color="rgba(15,23,42,0.16)"/></linearGradient>
        <radialGradient id="${p}l_gloss" cx="50%" cy="0%" r="75%"><stop offset="0%" stop-color="rgba(255,255,255,0.78)"/><stop offset="100%" stop-color="rgba(255,255,255,0)"/></radialGradient>
        <linearGradient id="${p}d_bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#18202F"/><stop offset="100%" stop-color="#0A0E17"/></linearGradient>
        <linearGradient id="${p}d_rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="rgba(255,255,255,0.34)"/><stop offset="45%" stop-color="rgba(255,255,255,0.10)"/><stop offset="100%" stop-color="rgba(255,255,255,0.28)"/></linearGradient>
        <radialGradient id="${p}d_gloss" cx="50%" cy="0%" r="75%"><stop offset="0%" stop-color="rgba(255,255,255,0.14)"/><stop offset="100%" stop-color="rgba(255,255,255,0)"/></radialGradient>
      </defs>
      <g class="osf-logo-light">
        <g clip-path="url(#${p}clip)">
          <rect x="0" y="0" width="192" height="192" fill="url(#${p}l_bg)"/>
          <rect x="26" y="34" width="140" height="124" rx="20" fill="#F8FAFD" stroke="rgba(15,23,42,0.14)" stroke-width="2"/>
          <g fill="rgba(15,23,42,0.22)"><rect x="34" y="42" width="10" height="6" rx="2"/><rect x="52" y="42" width="10" height="6" rx="2"/><rect x="130" y="42" width="10" height="6" rx="2"/><rect x="148" y="42" width="10" height="6" rx="2"/></g>
          <g stroke="#0071E3" stroke-width="3.2" stroke-linecap="round"><line x1="44" y1="84" x2="44" y2="68"/><line x1="56" y1="90" x2="56" y2="62"/><line x1="68" y1="82" x2="68" y2="70"/><line x1="80" y1="94" x2="80" y2="58"/><line x1="92" y1="86" x2="92" y2="66"/><line x1="104" y1="96" x2="104" y2="56"/><line x1="116" y1="84" x2="116" y2="68"/><line x1="128" y1="92" x2="128" y2="60"/><line x1="140" y1="82" x2="140" y2="70"/><line x1="152" y1="88" x2="152" y2="64"/></g>
          <rect x="36" y="108" width="120" height="36" rx="10" fill="rgba(0,113,227,0.09)" stroke="rgba(0,113,227,0.34)" stroke-width="1.5"/>
          <g stroke="#1E293B" stroke-opacity="0.56" stroke-width="1.6"><line x1="46" y1="119" x2="146" y2="119"/><line x1="46" y1="126" x2="146" y2="126"/><line x1="46" y1="133" x2="146" y2="133"/></g>
          <rect x="94" y="54" width="3.5" height="94" rx="1.8" fill="#14171F" class="osf-brand-sweep"/>
          <ellipse cx="96" cy="24" rx="76" ry="34" fill="url(#${p}l_gloss)" pointer-events="none"/>
        </g>
        <path d="${BRAND_SQ}" fill="none" stroke="url(#${p}l_rim)" stroke-width="2.2"/>
        <path d="${BRAND_SQ}" fill="none" stroke="rgba(15,23,42,0.12)" stroke-width="1"/>
      </g>
      <g class="osf-logo-dark">
        <g clip-path="url(#${p}clip)">
          <rect x="0" y="0" width="192" height="192" fill="url(#${p}d_bg)"/>
          <rect x="26" y="34" width="140" height="124" rx="20" fill="#101622" stroke="rgba(255,255,255,0.18)" stroke-width="2"/>
          <g fill="rgba(255,255,255,0.25)"><rect x="34" y="42" width="10" height="6" rx="2"/><rect x="52" y="42" width="10" height="6" rx="2"/><rect x="130" y="42" width="10" height="6" rx="2"/><rect x="148" y="42" width="10" height="6" rx="2"/></g>
          <g stroke="#38BDF8" stroke-width="3.2" stroke-linecap="round"><line x1="44" y1="84" x2="44" y2="68"/><line x1="56" y1="90" x2="56" y2="62"/><line x1="68" y1="82" x2="68" y2="70"/><line x1="80" y1="94" x2="80" y2="58"/><line x1="92" y1="86" x2="92" y2="66"/><line x1="104" y1="96" x2="104" y2="56"/><line x1="116" y1="84" x2="116" y2="68"/><line x1="128" y1="92" x2="128" y2="60"/><line x1="140" y1="82" x2="140" y2="70"/><line x1="152" y1="88" x2="152" y2="64"/></g>
          <rect x="36" y="108" width="120" height="36" rx="10" fill="rgba(56,189,248,0.14)" stroke="rgba(56,189,248,0.45)" stroke-width="1.5"/>
          <g stroke="#E2E8F0" stroke-opacity="0.55" stroke-width="1.6"><line x1="46" y1="119" x2="146" y2="119"/><line x1="46" y1="126" x2="146" y2="126"/><line x1="46" y1="133" x2="146" y2="133"/></g>
          <rect x="94" y="54" width="3.5" height="94" rx="1.8" fill="#FFFFFF" class="osf-brand-sweep"/>
          <ellipse cx="96" cy="24" rx="76" ry="34" fill="url(#${p}d_gloss)" pointer-events="none"/>
        </g>
        <path d="${BRAND_SQ}" fill="none" stroke="url(#${p}d_rim)" stroke-width="2.2"/>
        <path d="${BRAND_SQ}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
      </g>
    </svg>`;
  }
  function getFlowScoreFaviconDataUri(scheme = 'light') {
    const isDark = scheme === 'dark';
    const svg = isDark
      ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192" width="192" height="192"><defs><clipPath id="fdc"><path d="${BRAND_SQ}"/></clipPath><linearGradient id="fdb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#18202F"/><stop offset="100%" stop-color="#0A0E17"/></linearGradient></defs><g clip-path="url(#fdc)"><rect width="192" height="192" fill="url(#fdb)"/><rect x="26" y="34" width="140" height="124" rx="20" fill="#101622" stroke="rgba(255,255,255,0.18)" stroke-width="2"/><g fill="rgba(255,255,255,0.25)"><rect x="34" y="42" width="10" height="6" rx="2"/><rect x="52" y="42" width="10" height="6" rx="2"/><rect x="130" y="42" width="10" height="6" rx="2"/><rect x="148" y="42" width="10" height="6" rx="2"/></g><g stroke="#38BDF8" stroke-width="3.2" stroke-linecap="round"><line x1="44" y1="84" x2="44" y2="68"/><line x1="56" y1="90" x2="56" y2="62"/><line x1="68" y1="82" x2="68" y2="70"/><line x1="80" y1="94" x2="80" y2="58"/><line x1="92" y1="86" x2="92" y2="66"/><line x1="104" y1="96" x2="104" y2="56"/><line x1="116" y1="84" x2="116" y2="68"/><line x1="128" y1="92" x2="128" y2="60"/><line x1="140" y1="82" x2="140" y2="70"/><line x1="152" y1="88" x2="152" y2="64"/></g><rect x="36" y="108" width="120" height="36" rx="10" fill="rgba(56,189,248,0.14)" stroke="rgba(56,189,248,0.45)" stroke-width="1.5"/><g stroke="#E2E8F0" stroke-opacity="0.55" stroke-width="1.6"><line x1="46" y1="119" x2="146" y2="119"/><line x1="46" y1="126" x2="146" y2="126"/><line x1="46" y1="133" x2="146" y2="133"/></g><rect x="94" y="54" width="3.5" height="94" rx="1.8" fill="#FFFFFF"/></g><path d="${BRAND_SQ}" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.6"/></svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192" width="192" height="192"><defs><clipPath id="flc"><path d="${BRAND_SQ}"/></clipPath><linearGradient id="flb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="#E7EEF8"/></linearGradient></defs><g clip-path="url(#flc)"><rect width="192" height="192" fill="url(#flb)"/><rect x="26" y="34" width="140" height="124" rx="20" fill="#F8FAFD" stroke="rgba(15,23,42,0.14)" stroke-width="2"/><g fill="rgba(15,23,42,0.22)"><rect x="34" y="42" width="10" height="6" rx="2"/><rect x="52" y="42" width="10" height="6" rx="2"/><rect x="130" y="42" width="10" height="6" rx="2"/><rect x="148" y="42" width="10" height="6" rx="2"/></g><g stroke="#0071E3" stroke-width="3.2" stroke-linecap="round"><line x1="44" y1="84" x2="44" y2="68"/><line x1="56" y1="90" x2="56" y2="62"/><line x1="68" y1="82" x2="68" y2="70"/><line x1="80" y1="94" x2="80" y2="58"/><line x1="92" y1="86" x2="92" y2="66"/><line x1="104" y1="96" x2="104" y2="56"/><line x1="116" y1="84" x2="116" y2="68"/><line x1="128" y1="92" x2="128" y2="60"/><line x1="140" y1="82" x2="140" y2="70"/><line x1="152" y1="88" x2="152" y2="64"/></g><rect x="36" y="108" width="120" height="36" rx="10" fill="rgba(0,113,227,0.09)" stroke="rgba(0,113,227,0.34)" stroke-width="1.5"/><g stroke="#1E293B" stroke-opacity="0.56" stroke-width="1.6"><line x1="46" y1="119" x2="146" y2="119"/><line x1="46" y1="126" x2="146" y2="126"/><line x1="46" y1="133" x2="146" y2="133"/></g><rect x="94" y="54" width="3.5" height="94" rx="1.8" fill="#14171F"/></g><path d="${BRAND_SQ}" fill="none" stroke="rgba(15,23,42,0.14)" stroke-width="1.4"/></svg>`;
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }
  globalScope.renderFlowScoreBrandSvg = renderFlowScoreBrandSvg;
  globalScope.getFlowScoreFaviconDataUri = getFlowScoreFaviconDataUri;

  let appMode = 'standard'; // 'standard' | 'advanced'
  let directLayerEl = null;
  let knobDockEl = null;
  let measureBarEl = null;
  let activePopover = null; // 'chords' | 'metronome' | 'fretboard' | 'rows' | 'fx' | 'meta' | null
  let showDirectOverlays = true;
  let copiedMeasureJson = null;
  let copiedMeasureBar = null;
  let syncRafId = 0;
  let outsideClickBound = false;

  function requestRefitStage() {
    requestAnimationFrame(() => {
      if (typeof _lastStageFw !== 'undefined') _lastStageFw = 0;
      if (typeof resizeStage === 'function') resizeStage();
    });
  }

  try {
    const saved = localStorage.getItem(MODE_LS_KEY);
    if (saved === 'advanced' || saved === 'standard') appMode = saved;
  } catch (_) {}

  function getScore() {
    return typeof getActiveScore === 'function' ? getActiveScore() : null;
  }

  function ensureStageElements(score) {
    if (!score) return {};
    if (!score.stageElements || typeof score.stageElements !== 'object') {
      score.stageElements = {
        chordOffsetY: 0,
        chordScale: 1.0,
        chordOpacity: 1.0,
        hideHeaderChords: false,
        fretScale: 1.0,
        fretOpacity: 1.0,
        fretMinimized: false,
        staffStackGap: 1.0,
        rowOffsets: {},
        barZoomMap: {}
      };
    }
    if (!score.stageElements.rowOffsets) score.stageElements.rowOffsets = {};
    if (!score.stageElements.barZoomMap) score.stageElements.barZoomMap = {};
    return score.stageElements;
  }

  function getCurrentBarNumber(score) {
    if (!score || !score.measures || !score.measures.length) return 1;
    const spb = typeof getSecPerBeat === 'function' ? getSecPerBeat(score) : (60 / (score.bpm || 96));
    if (typeof locateMeasureAtTotalBeats === 'function') {
      const loc = locateMeasureAtTotalBeats(score, (Number(state?.currentTimeSec) || 0) / spb);
      const m = score.measures[loc.barIdx];
      if (m) return m.bar || (loc.barIdx + 1);
    }
    return score.measures[0].bar || 1;
  }

  function getCurrentBarIndex(score) {
    if (!score || !score.measures || !score.measures.length) return 0;
    const spb = typeof getSecPerBeat === 'function' ? getSecPerBeat(score) : (60 / (score.bpm || 96));
    if (typeof locateMeasureAtTotalBeats === 'function') {
      const loc = locateMeasureAtTotalBeats(score, (Number(state?.currentTimeSec) || 0) / spb);
      return Math.max(0, Math.min(score.measures.length - 1, loc.barIdx || 0));
    }
    return 0;
  }

  function redrawStageNow(score) {
    if (!score) return;
    if (typeof syncTransportUI === 'function') syncTransportUI();
    if (typeof persistScoreToBrowserCache === 'function' && !score.isPublicDemo) persistScoreToBrowserCache(score);
  }

  function cloneMeasuresSnapshot(score) {
    return JSON.stringify({
      measures: score.measures || [],
      stageElements: score.stageElements || {}
    });
  }

  function restoreMeasuresSnapshot(score, snapStr) {
    try {
      const parsed = JSON.parse(snapStr);
      if (Array.isArray(parsed.measures) && parsed.measures.length) {
        score.measures = parsed.measures;
        if (parsed.stageElements) score.stageElements = parsed.stageElements;
        reindexMeasures(score);
        redrawStageNow(score);
        if (window.WorkbenchShell?.refreshAll) window.WorkbenchShell.refreshAll();
      }
    } catch (_) {}
  }

  function reindexMeasures(score) {
    if (!score || !Array.isArray(score.measures)) return;
    score.measures.forEach((m, idx) => {
      m.bar = idx + 1;
      m.isFinalBar = idx === score.measures.length - 1;
      if (!score.matteOnly && !Number.isFinite(Number(m.row))) {
        m.row = Math.floor(idx / 4);
      }
    });
    if (typeof refreshAllScoreChordsAndDiagrams === 'function' && !score.matteOnly) {
      try { refreshAllScoreChordsAndDiagrams(score); } catch (_) {}
    }
  }

  function pushMeasureHistory(label, score, mutateFn) {
    const before = cloneMeasuresSnapshot(score);
    mutateFn();
    reindexMeasures(score);
    const after = cloneMeasuresSnapshot(score);
    if (typeof CommandHistory !== 'undefined' && CommandHistory && typeof CommandHistory.push === 'function') {
      CommandHistory.push(
        label,
        () => restoreMeasuresSnapshot(score, before),
        () => restoreMeasuresSnapshot(score, after)
      );
    }
    redrawStageNow(score);
    if (window.WorkbenchShell?.refreshAll) window.WorkbenchShell.refreshAll();
  }

  function copyCurrentMeasure() {
    const score = getScore();
    if (!score || !score.measures?.length) return;
    const idx = getCurrentBarIndex(score);
    const m = score.measures[idx];
    if (!m) return;
    copiedMeasureJson = JSON.stringify(m);
    copiedMeasureBar = m.bar || (idx + 1);
    if (typeof showToast === 'function') showToast(`已复制第 ${copiedMeasureBar} 小节，移动指针到目标处点击「插入」即可粘贴`);
    renderMeasureBar();
  }

  function cutCurrentMeasure() {
    const score = getScore();
    if (!score || !score.measures || score.measures.length <= 1) {
      if (typeof showToast === 'function') showToast('至少保留 1 个小节，无法继续剪切');
      return;
    }
    const idx = getCurrentBarIndex(score);
    const m = score.measures[idx];
    copiedMeasureJson = JSON.stringify(m);
    copiedMeasureBar = m.bar || (idx + 1);
    pushMeasureHistory(`剪切第 ${copiedMeasureBar} 小节`, score, () => {
      score.measures.splice(idx, 1);
    });
    if (typeof showToast === 'function') showToast(`已剪切第 ${copiedMeasureBar} 小节（可随时撤销或在任意位置插入）`);
    renderMeasureBar();
  }

  function insertMeasureAtPlayhead() {
    const score = getScore();
    if (!score || !score.measures?.length) return;
    const idx = getCurrentBarIndex(score);
    let newBarObj;
    if (copiedMeasureJson) {
      newBarObj = JSON.parse(copiedMeasureJson);
    } else {
      const ref = score.measures[idx] || score.measures[0];
      newBarObj = JSON.parse(JSON.stringify(ref));
      if (!score.matteOnly) {
        newBarObj.events = [{ beat: 0, dur: score.beatsPerBar || 4, isRestEvent: true, notes: [] }];
      }
    }
    const insertPos = Math.min(score.measures.length, idx + 1);
    pushMeasureHistory(`在第 ${insertPos + 1} 小节处插入`, score, () => {
      score.measures.splice(insertPos, 0, newBarObj);
    });
    if (typeof showToast === 'function') {
      showToast(copiedMeasureJson
        ? `已将复制的小节插入至第 ${insertPos + 1} 小节位置（共 ${score.measures.length} 小节）`
        : `已在当前指针后新增第 ${insertPos + 1} 小节（共 ${score.measures.length} 小节）`);
    }
    renderMeasureBar();
  }

  function deleteCurrentMeasure() {
    const score = getScore();
    if (!score || !score.measures || score.measures.length <= 1) {
      if (typeof showToast === 'function') showToast('至少保留 1 个小节，无法删除最后一个小节');
      return;
    }
    const idx = getCurrentBarIndex(score);
    const barNum = score.measures[idx]?.bar || (idx + 1);
    pushMeasureHistory(`删除第 ${barNum} 小节`, score, () => {
      score.measures.splice(idx, 1);
    });
    if (typeof showToast === 'function') showToast(`已删除第 ${barNum} 小节（剩余 ${score.measures.length} 小节，支持撤销）`);
    renderMeasureBar();
  }

  function adjustSingleBarZoom(delta) {
    const score = getScore();
    if (!score) return;
    const se = ensureStageElements(score);
    const barNum = getCurrentBarNumber(score);
    const cur = Number(se.barZoomMap[barNum]) || 1.0;
    const next = delta === 0 ? 1.0 : Math.max(0.70, Math.min(2.0, Number((cur + delta).toFixed(2))));
    se.barZoomMap[barNum] = next;
    redrawStageNow(score);
    renderMeasureBar();
  }

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  function togglePopover(kind) {
    activePopover = activePopover === kind ? null : kind;
    renderDirectOverlay();
    requestRefitStage();
  }

  function renderDirectOverlay() {
    const outer = document.getElementById('canvasOuterBounds');
    const stack = document.getElementById('stageCenterStack') || outer?.parentElement;
    if (!outer || !stack) return;
    const score = getScore();
    const isStageStep = !window.WorkbenchShell?.getActiveStep || window.WorkbenchShell.getActiveStep() === 'stage';

    if (!directLayerEl || directLayerEl.parentElement !== stack) {
      directLayerEl = document.createElement('div');
      directLayerEl.id = 'osfDirectCanvasLayer';
      directLayerEl.className = 'osf-direct-edge-bar clean-scroll';
      stack.insertBefore(directLayerEl, outer);
    }
    if (!knobDockEl || knobDockEl.parentElement !== stack) {
      knobDockEl = document.createElement('div');
      knobDockEl.id = 'osfDirectKnobDock';
      knobDockEl.className = 'osf-direct-knob-dock';
      knobDockEl.hidden = true;
      stack.insertBefore(knobDockEl, outer);
    }
    if (!outsideClickBound && typeof document !== 'undefined') {
      outsideClickBound = true;
      document.addEventListener('pointerdown', (e) => {
        if (!activePopover) return;
        if (knobDockEl && knobDockEl.contains(e.target)) return;
        if (directLayerEl && directLayerEl.contains(e.target)) return;
        activePopover = null;
        renderDirectOverlay();
        requestRefitStage();
      });
    }
    if (!score || !isStageStep) {
      directLayerEl.hidden = true;
      knobDockEl.hidden = true;
      knobDockEl.innerHTML = '';
      if (measureBarEl) measureBarEl.hidden = true;
      return;
    }
    directLayerEl.hidden = false;
    ensureStageElements(score);

    const se = score.stageElements;
    const mv = (typeof MotionFxEngine !== 'undefined' && MotionFxEngine.ensureScoreMetronomeVisual)
      ? MotionFxEngine.ensureScoreMetronomeVisual(score)
      : { mode: 'off', scale: 1, opacity: 0.92 };
    const isMetroOn = mv.mode !== 'off';
    const isChordOn = score.matteOnly
      ? (score.chordCropMode && score.chordCropMode !== 'off' && (score.chordCrops?.length || 0) > 0)
      : Boolean(state?.showChordDiagrams && !se.hideHeaderChords);
    const isStanding = state?.cameraMode === 'standing';
    const standingMode = isStanding ? resolveActiveStandingVisualizerKind(score) : '';
    const drumStage = isDrumStageMode(standingMode);
    const drumTrack = isDrumTrack(score);
    const isFretOn = !score.matteOnly && (isStanding || (Boolean(state?.showFretboard) && !se.fretMinimized));
    const isFretMin = !score.matteOnly && Boolean(state?.showFretboard) && Boolean(se.fretMinimized) && !isStanding;

    const barNum = getCurrentBarNumber(score);
    const barZ = Math.round((Number(se.barZoomMap[barNum]) || 1.0) * 100);

    if (!showDirectOverlays) {
      activePopover = null;
      knobDockEl.hidden = true;
      knobDockEl.innerHTML = '';
      directLayerEl.innerHTML = `
        <div class="osf-dl-clean-toggle">
          <button type="button" class="osf-dl-pill" id="osfDlToggleShow" title="显示画布直点编辑与元素虚影">显示画布直编控件</button>
        </div>
      `;
      directLayerEl.querySelector('#osfDlToggleShow').onclick = () => {
        showDirectOverlays = true;
        renderDirectOverlay();
        requestRefitStage();
      };
      renderMeasureBar();
      return;
    }

    const activeRowIdx = Math.max(0, Number(score.measures?.[getCurrentBarIndex(score)]?.row) || 0);
    const rowOff = se.rowOffsets[activeRowIdx] || { dx: 0, dy: 0 };

    let popHtml = '';
    if (activePopover === 'meta') {
      popHtml = `
        <div class="osf-dl-dock-card" data-pop="meta">
          <div class="osf-dl-pop-head"><strong>原地编辑曲谱核心信息</strong><button type="button" class="osf-dl-close" aria-label="关闭">×</button></div>
          <div class="osf-dl-dock-grid">
            <label class="osf-dl-field"><span>曲谱名称</span><input type="text" id="osfDlTitleInp" value="${esc(score.title || '')}"></label>
            <label class="osf-dl-field"><span>速度 BPM</span><input type="number" id="osfDlBpmInp" min="30" max="240" value="${Math.round(score.bpm || 96)}"></label>
            <label class="osf-dl-field"><span>拍号</span>
              <select id="osfDlTsSel">
                ${['4/4', '3/4', '6/8', '2/4', '5/4', '3/8', '12/8'].map((ts) => `<option value="${ts}" ${ts === `${score.beatsPerBar || 4}/${score.beatUnit || 4}` ? 'selected' : ''}>${ts}</option>`).join('')}
              </select>
            </label>
          ${!score.matteOnly ? `
            <label class="osf-dl-field"><span>变调夹 Capo</span>
              <select id="osfDlCapoSel">
                ${Array.from({ length: 13 }, (_, i) => `<option value="${i}" ${(score.capo || 0) === i ? 'selected' : ''}>${i === 0 ? '不使用变调夹' : `第 ${i} 品`}</option>`).join('')}
              </select>
            </label>
          ` : ''}
          </div>
        </div>
      `;
    } else if (activePopover === 'chords') {
      popHtml = `
        <div class="osf-dl-dock-card" data-pop="chords">
          <div class="osf-dl-pop-head"><strong>和弦图元素精调</strong><button type="button" class="osf-dl-close" aria-label="关闭">×</button></div>
          <div class="osf-dl-dock-row">
            <div class="osf-dl-toggle-row">
              <button type="button" class="osf-dl-btn-accent" id="osfDlChordToggle">${isChordOn ? '熄灭隐藏（退回虚影）' : '✓ 点亮和弦图'}</button>
              ${score.matteOnly ? '<button type="button" class="osf-dl-btn-soft" id="osfDlChordCropGo">去框选和弦</button>' : ''}
            </div>
            <label class="osf-dl-range"><span>垂直高度</span><input type="range" id="osfDlChordY" min="-36" max="36" step="2" value="${Math.round(se.chordOffsetY || 0)}"><b>${Math.round(se.chordOffsetY || 0)}px</b></label>
            <label class="osf-dl-range"><span>缩放</span><input type="range" id="osfDlChordSc" min="65" max="150" step="5" value="${Math.round((se.chordScale || 1) * 100)}"><b>${Math.round((se.chordScale || 1) * 100)}%</b></label>
            <label class="osf-dl-range"><span>透明度</span><input type="range" id="osfDlChordOp" min="20" max="100" step="5" value="${Math.round((se.chordOpacity ?? 1) * 100)}"><b>${Math.round((se.chordOpacity ?? 1) * 100)}%</b></label>
          </div>
        </div>
      `;
    } else if (activePopover === 'metronome') {
      popHtml = `
        <div class="osf-dl-dock-card" data-pop="metronome">
          <div class="osf-dl-pop-head"><strong>图形化节拍器与小节线闪烁</strong><button type="button" class="osf-dl-close" aria-label="关闭">×</button></div>
          <div class="osf-dl-chip-row">
            ${[
              { id: 'both', label: '闪烁+摆锤' },
              { id: 'barline_pulse', label: '小节线闪烁' },
              { id: 'corner_dots', label: '电子节拍灯' },
              { id: 'conducting', label: '指挥拍轨迹' },
              { id: 'corner_pendulum', label: '机械摆锤' },
              { id: 'off', label: '熄灭隐藏' }
            ].map((it) => `<button type="button" data-dl-mv="${it.id}" aria-pressed="${mv.mode === it.id}">${it.label}</button>`).join('')}
            <button type="button" class="osf-dl-btn-soft" id="osfDlMvTest">试听两拍</button>
          </div>
          <div class="osf-dl-dock-row">
            <label class="osf-dl-range"><span>尺寸</span><input type="range" id="osfDlMvSc" min="65" max="155" step="5" value="${Math.round((mv.scale || 1) * 100)}"><b>${Math.round((mv.scale || 1) * 100)}%</b></label>
            <label class="osf-dl-range"><span>透明度</span><input type="range" id="osfDlMvOp" min="25" max="100" step="5" value="${Math.round((mv.opacity ?? 0.92) * 100)}"><b>${Math.round((mv.opacity ?? 0.92) * 100)}%</b></label>
          </div>
        </div>
      `;
    } else if (activePopover === 'fretboard') {
      const dv = ensureScoreDrumVisual(score);
      popHtml = `
        <div class="osf-dl-dock-card" data-pop="fretboard">
          <div class="osf-dl-pop-head"><strong>指板与立式动态舞台直编</strong><button type="button" class="osf-dl-close" aria-label="关闭">×</button></div>
          <div class="osf-dl-chip-row">
            ${!drumTrack ? `<button type="button" data-dl-stage="page_fret" aria-pressed="${!isStanding && isFretOn}">多行谱＋底指板</button>
            <button type="button" data-dl-stage="guitar_grid" aria-pressed="${standingMode === 'guitar_grid'}">立式双卡指板</button>` : ''}
            ${Object.entries(drumStageModes).map(([id, label]) => `<button type="button" data-dl-stage="${id}" aria-pressed="${standingMode === id}">${label}</button>`).join('')}
            <button type="button" data-dl-stage="piano_waterfall" aria-pressed="${isStanding && state?.standingInstrumentMode === 'piano_waterfall'}">钢琴瀑布流</button>
            ${!drumTrack ? `<button type="button" data-dl-stage="minimize" aria-pressed="${isFretMin}">收起指板</button>` : ''}
            <button type="button" data-dl-stage="off" aria-pressed="${!isStanding && !state?.showFretboard}">返回平面谱</button>
          </div>
          <div class="osf-dl-dock-row">
            ${drumStage ? `
              <label class="osf-dl-range"><span>${standingMode === 'drum_lanes' ? '落点大小' : '鼓组大小'}</span><input type="range" id="osfDlDrumScale" min="55" max="125" step="5" value="${Math.round(dv.scale * 100)}"><b>${Math.round(dv.scale * 100)}%</b></label>
              <label class="osf-dl-range"><span>舞台不透明度</span><input type="range" id="osfDlDrumOpacity" min="25" max="100" step="5" value="${Math.round(dv.opacity * 100)}"><b>${Math.round(dv.opacity * 100)}%</b></label>` : !drumTrack ? `
              <label class="osf-dl-range"><span>指板缩放</span><input type="range" id="osfDlFretSc" min="70" max="155" step="5" value="${Math.round((se.fretScale || 1) * 100)}"><b>${Math.round((se.fretScale || 1) * 100)}%</b></label>
              <label class="osf-dl-range"><span>指板透明度</span><input type="range" id="osfDlFretOp" min="25" max="100" step="5" value="${Math.round((se.fretOpacity ?? 1) * 100)}"><b>${Math.round((se.fretOpacity ?? 1) * 100)}%</b></label>` : ''}
          </div>
        </div>
      `;
    } else if (activePopover === 'rows') {
      popHtml = `
        <div class="osf-dl-dock-card" data-pop="rows">
          <div class="osf-dl-pop-head"><strong>逐行对齐与多乐器堆叠（当前第 ${activeRowIdx + 1} 行 · M${barNum}）</strong><button type="button" class="osf-dl-close" aria-label="关闭">×</button></div>
          <div class="osf-dl-dock-row">
            <label class="osf-dl-range"><span>左右对齐 X</span><input type="range" id="osfDlRowDx" min="-60" max="60" step="2" value="${Math.round(rowOff.dx || 0)}"><b>${Math.round(rowOff.dx || 0)}px</b></label>
            <label class="osf-dl-range"><span>上下对齐 Y</span><input type="range" id="osfDlRowDy" min="-60" max="60" step="2" value="${Math.round(rowOff.dy || 0)}"><b>${Math.round(rowOff.dy || 0)}px</b></label>
            ${!score.matteOnly ? `
              <label class="osf-dl-range"><span>五六线堆叠间距</span><input type="range" id="osfDlStackGap" min="60" max="210" step="5" value="${Math.round((se.staffStackGap || 1) * 100)}"><b>${Math.round((se.staffStackGap || 1) * 100)}%</b></label>
            ` : `
              <label class="osf-dl-range"><span>跨行接缝重合度</span><input type="range" id="osfDlSeamPx" min="-44" max="24" step="2" value="${Math.round(score.motionConfig?.seamOverlapPx || 0)}"><b>${Math.round(score.motionConfig?.seamOverlapPx || 0)}px</b></label>
            `}
            <button type="button" class="osf-dl-btn-soft" id="osfDlResetRowAlign">重置本行与堆叠</button>
          </div>
        </div>
      `;
    } else if (activePopover === 'fx') {
      popHtml = `
        <div class="osf-dl-dock-card" data-pop="fx">
          <div class="osf-dl-pop-head"><strong>谱面配色</strong><button type="button" class="osf-dl-close" aria-label="关闭">×</button></div>
          ${stageAppearanceControls(score)}
        </div>
      `;
    }

    directLayerEl.innerHTML = `
      <div class="osf-dl-edge-row">
        <button type="button" class="osf-dl-hotspot is-meta ${activePopover === 'meta' ? 'is-open' : ''}" data-dl-open="meta" title="点击原地修改曲名、BPM、拍号与变调夹">
          <span class="osf-dl-dot"></span>
          <span>${esc((score.title || '未命名').slice(0, 14))} · ${Math.round(score.bpm || 96)} BPM · ${score.beatsPerBar || 4}/${score.beatUnit || 4}${score.capo ? ` · Capo ${score.capo}` : ''}</span>
          <em>改</em>
        </button>

        ${!drumTrack && !drumStage ? `<div class="osf-dl-element-box ${isChordOn ? 'is-lit' : 'is-ghost'} ${activePopover === 'chords' ? 'is-open' : ''}" data-el="chords">
          <button type="button" class="osf-dl-el-check" data-dl-quick="chords" title="${isChordOn ? '点击展开和弦图属性或熄灭' : '点击点亮和弦图'}">${isChordOn ? '✓ 和弦图' : '✓ 点亮和弦图'}</button>
          <button type="button" class="osf-dl-el-gear" data-dl-open="chords" title="调整和弦图位置、缩放与透明度">调</button>
        </div>` : ''}

        <button type="button" class="osf-dl-fx-badge ${activePopover === 'fx' ? 'is-open' : ''}" data-dl-open="fx" aria-expanded="${activePopover === 'fx'}">谱面配色</button>

        <div class="osf-dl-element-box ${isMetroOn ? 'is-lit' : 'is-ghost'} is-metro ${activePopover === 'metronome' ? 'is-open' : ''}" data-el="metronome">
          <button type="button" class="osf-dl-el-check" data-dl-quick="metronome" title="${isMetroOn ? '图形化节拍器与小节线闪烁已点亮' : '点击点亮右上角节拍器与小节线闪烁'}">${isMetroOn ? '✓ 节拍闪烁' : '✓ 点亮节拍器'}</button>
          <button type="button" class="osf-dl-el-gear" data-dl-open="metronome" title="设置节拍器形态、尺寸与透明度">调</button>
        </div>

        ${!score.matteOnly ? `
          ${isFretMin ? `
            <div class="osf-dl-fret-min-bar">
              <span>指板已收起</span>
              <button type="button" class="osf-dl-el-check is-expand" data-dl-quick="fret-expand">展开</button>
              <button type="button" class="osf-dl-el-gear" data-dl-open="fretboard">舞台</button>
            </div>
          ` : `
            <div class="osf-dl-element-box is-fret-box ${isFretOn ? 'is-lit' : 'is-ghost'} ${activePopover === 'fretboard' ? 'is-open' : ''}">
              <button type="button" class="osf-dl-el-check" data-dl-quick="fretboard">${isFretOn ? (isStanding ? '✓ 立式舞台' : '✓ 底部指板') : '✓ 点亮指板'}</button>
              ${isFretOn && !isStanding ? '<button type="button" class="osf-dl-el-gear" data-dl-quick="fret-min" title="收起为紧凑文字指板">收起</button>' : ''}
              <button type="button" class="osf-dl-el-gear" data-dl-open="fretboard" title="切换立式双卡/简笔画架子鼓/钢琴瀑布流与缩放透明">形态</button>
            </div>
          `}
        ` : ''}

        ${!drumStage ? `<button type="button" class="osf-dl-pill ${activePopover === 'rows' ? 'is-open' : ''}" data-dl-open="rows" title="手动微调当前行上下左右对齐与多乐器堆叠间距">⇕ 行对齐</button>` : ''}
        <button type="button" class="osf-dl-pill" id="osfDlToggleShow" title="收起画布直编条，查看纯画面">收起</button>
      </div>
    `;

    if (popHtml) {
      knobDockEl.innerHTML = popHtml;
      knobDockEl.hidden = false;
    } else {
      knobDockEl.innerHTML = '';
      knobDockEl.hidden = true;
    }

    bindDirectOverlayEvents(score);
    renderMeasureBar();
  }

  function bindDirectOverlayEvents(score) {
    if (!directLayerEl) return;
    const se = ensureStageElements(score);

    const toggleHideBtn = directLayerEl.querySelector('#osfDlToggleShow');
    if (toggleHideBtn) {
      toggleHideBtn.onclick = () => {
        showDirectOverlays = false;
        activePopover = null;
        renderDirectOverlay();
        requestRefitStage();
      };
    }

    directLayerEl.querySelectorAll('[data-dl-open]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        togglePopover(b.dataset.dlOpen);
      };
    });

    directLayerEl.querySelectorAll('[data-dl-quick]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const act = b.dataset.dlQuick;
        if (act === 'chords') {
          if (score.matteOnly) {
            if (!score.chordCrops?.length) {
              window.WorkbenchShell?.goStep?.('confirm', { tool: 'chords' });
              return;
            }
            score.chordCropMode = score.chordCropMode === 'off' ? 'pinned_header' : 'off';
          } else {
            if (!state.showChordDiagrams || se.hideHeaderChords) {
              state.showChordDiagrams = true;
              se.hideHeaderChords = false;
            } else {
              state.showChordDiagrams = false;
            }
          }
          redrawStageNow(score);
          renderDirectOverlay();
        } else if (act === 'metronome') {
          const mv = MotionFxEngine.ensureScoreMetronomeVisual(score);
          if (mv.mode === 'off') {
            mv.mode = 'both';
            mv.barlineFlash = true;
          } else {
            mv.mode = 'off';
            mv.barlineFlash = false;
          }
          redrawStageNow(score);
          renderDirectOverlay();
        } else if (act === 'fretboard') {
          if (state.cameraMode === 'standing') {
            togglePopover('fretboard');
          } else if (!state.showFretboard || se.fretMinimized) {
            state.showFretboard = true;
            se.fretMinimized = false;
            redrawStageNow(score);
            renderDirectOverlay();
          } else {
            togglePopover('fretboard');
          }
        } else if (act === 'fret-min') {
          se.fretMinimized = true;
          redrawStageNow(score);
          renderDirectOverlay();
        } else if (act === 'fret-expand') {
          state.showFretboard = true;
          se.fretMinimized = false;
          redrawStageNow(score);
          renderDirectOverlay();
        }
      };
    });

    if (!knobDockEl || knobDockEl.hidden) return;
    const popRoot = knobDockEl;

    const closeBtn = popRoot.querySelector('.osf-dl-close');
    if (closeBtn) closeBtn.onclick = () => { activePopover = null; renderDirectOverlay(); requestRefitStage(); };

    // Popover: Meta inline editing
    const titleInp = popRoot.querySelector('#osfDlTitleInp');
    if (titleInp) {
      titleInp.onchange = () => {
        const v = titleInp.value.trim();
        if (!v) return;
        score.title = v;
        score.badge = v;
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }
    const bpmInp = popRoot.querySelector('#osfDlBpmInp');
    if (bpmInp) {
      bpmInp.onchange = () => {
        const v = Math.max(30, Math.min(240, Number(bpmInp.value) || 96));
        score.bpm = v;
        if (score.audioSync) score.audioSync.baseBpm = v;
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }
    const tsSel = popRoot.querySelector('#osfDlTsSel');
    if (tsSel) {
      tsSel.onchange = () => {
        const [num, den] = tsSel.value.split('/').map(Number);
        if (num > 0 && den > 0) {
          score.beatsPerBar = num;
          score.beatUnit = den;
          redrawStageNow(score);
          renderDirectOverlay();
        }
      };
    }
    const capoSel = popRoot.querySelector('#osfDlCapoSel');
    if (capoSel) {
      capoSel.onchange = () => {
        const v = Number(capoSel.value) || 0;
        score.capo = v;
        const orig = document.getElementById('capoSelect');
        if (orig) { orig.value = String(v); orig.dispatchEvent(new Event('change')); }
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }

    // Popover: Chords
    const chToggle = popRoot.querySelector('#osfDlChordToggle');
    if (chToggle) {
      chToggle.onclick = () => {
        if (score.matteOnly) score.chordCropMode = score.chordCropMode === 'off' ? 'pinned_header' : 'off';
        else { state.showChordDiagrams = !state.showChordDiagrams; se.hideHeaderChords = !state.showChordDiagrams; }
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }
    const chCropGo = popRoot.querySelector('#osfDlChordCropGo');
    if (chCropGo) chCropGo.onclick = () => window.WorkbenchShell?.goStep?.('confirm', { tool: 'chords' });
    const bindSlider = (id, fn) => {
      const el = popRoot.querySelector(id);
      if (!el) return;
      el.oninput = () => {
        const v = Number(el.value);
        fn(v);
        const b = el.parentElement?.querySelector('b');
        if (b) b.textContent = el.id.endsWith('Y') || el.id.endsWith('Dx') || el.id.endsWith('Dy') || el.id.endsWith('Px') ? `${v}px` : `${v}%`;
        redrawStageNow(score);
      };
    };
    bindSlider('#osfDlChordY', (v) => { se.chordOffsetY = v; });
    bindSlider('#osfDlChordSc', (v) => { se.chordScale = v / 100; });
    bindSlider('#osfDlChordOp', (v) => { se.chordOpacity = v / 100; });

    // Popover: Metronome
    popRoot.querySelectorAll('[data-dl-mv]').forEach((b) => {
      b.onclick = () => {
        const mv = MotionFxEngine.ensureScoreMetronomeVisual(score);
        mv.mode = b.dataset.dlMv;
        mv.barlineFlash = mv.mode === 'barline_pulse' || mv.mode === 'both';
        redrawStageNow(score);
        renderDirectOverlay();
      };
    });
    bindSlider('#osfDlMvSc', (v) => { MotionFxEngine.ensureScoreMetronomeVisual(score).scale = v / 100; });
    bindSlider('#osfDlMvOp', (v) => { MotionFxEngine.ensureScoreMetronomeVisual(score).opacity = v / 100; });
    const mvTest = popRoot.querySelector('#osfDlMvTest');
    if (mvTest) mvTest.onclick = () => { if (typeof window.previewMetroTick === 'function') window.previewMetroTick(); };

    // Popover: Fretboard / Standing Stage
    popRoot.querySelectorAll('[data-dl-stage]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.dlStage;
        if (k === 'page_fret') {
          state.cameraMode = 'page';
          state.showFretboard = true;
          se.fretMinimized = false;
        } else if (k === 'minimize') {
          state.cameraMode = 'page';
          state.showFretboard = true;
          se.fretMinimized = true;
        } else if (k === 'off') {
          state.cameraMode = 'page';
          state.showFretboard = false;
          se.fretMinimized = false;
        } else if (isDrumStageMode(k)) {
          setStandingDrumMode(score, k);
        } else {
          state.cameraMode = 'standing';
          state.standingInstrumentMode = k;
        }
        score.designCamera = state.cameraMode;
        score.designStandingInstrument = state.standingInstrumentMode;
        score.designOverlay = state.vidOverlayKind = state.cameraMode === 'standing' ? 'standing' : 'ribbon';
        redrawStageNow(score);
        window.WorkbenchShell?.refreshAppearancePanels();
      };
    });
    bindSlider('#osfDlFretSc', (v) => { se.fretScale = v / 100; });
    bindSlider('#osfDlFretOp', (v) => { se.fretOpacity = v / 100; });
    bindSlider('#osfDlDrumScale', (v) => { ensureScoreDrumVisual(score).scale = v / 100; });
    bindSlider('#osfDlDrumOpacity', (v) => { ensureScoreDrumVisual(score).opacity = v / 100; });

    // Popover: Row Alignment & Stack Gap
    const activeRowIdx = Math.max(0, Number(score.measures?.[getCurrentBarIndex(score)]?.row) || 0);
    const ensureRowOff = () => {
      if (!se.rowOffsets[activeRowIdx]) se.rowOffsets[activeRowIdx] = { dx: 0, dy: 0 };
      return se.rowOffsets[activeRowIdx];
    };
    bindSlider('#osfDlRowDx', (v) => { ensureRowOff().dx = v; });
    bindSlider('#osfDlRowDy', (v) => { ensureRowOff().dy = v; });
    bindSlider('#osfDlStackGap', (v) => { se.staffStackGap = v / 100; });
    bindSlider('#osfDlSeamPx', (v) => {
      if (typeof MotionFxEngine !== 'undefined') MotionFxEngine.ensureScoreMotionConfig(score).seamOverlapPx = v;
    });
    const resetRowBtn = popRoot.querySelector('#osfDlResetRowAlign');
    if (resetRowBtn) {
      resetRowBtn.onclick = () => {
        delete se.rowOffsets[activeRowIdx];
        se.staffStackGap = 1.0;
        if (score.motionConfig) score.motionConfig.seamOverlapPx = 0;
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }

    bindStageAppearanceControls(popRoot, score, () => {
      redrawStageNow(score);
      window.WorkbenchShell?.refreshAppearancePanels();
    });
  }

  function renderMeasureBar() {
    const ovHost = document.getElementById('osfOverviewMeasureHost');
    const stageArea = document.getElementById('stageViewportArea');
    const mountHost = ovHost || stageArea;
    if (!mountHost) return;
    const score = getScore();
    const isStageStep = !window.WorkbenchShell?.getActiveStep || window.WorkbenchShell.getActiveStep() === 'stage';

    if (!measureBarEl) {
      measureBarEl = document.createElement('div');
      measureBarEl.id = 'osfDirectMeasureBar';
      measureBarEl.className = 'osf-measure-edit-strip';
    }
    if (ovHost) {
      if (measureBarEl.parentElement !== ovHost) ovHost.append(measureBarEl);
      measureBarEl.classList.add('is-in-overview');
    } else if (stageArea && measureBarEl.parentElement !== stageArea) {
      const transport = document.getElementById('mainTransportCard');
      if (transport && transport.parentElement === stageArea) {
        stageArea.insertBefore(measureBarEl, transport);
      } else {
        stageArea.append(measureBarEl);
      }
      measureBarEl.classList.remove('is-in-overview');
    }
    if (!score || !isStageStep) {
      measureBarEl.hidden = true;
      return;
    }
    measureBarEl.hidden = false;
    const se = ensureStageElements(score);
    const barNum = getCurrentBarNumber(score);
    const totalBars = score.measures?.length || 1;
    const barZ = Math.round((Number(se.barZoomMap[barNum]) || 1.0) * 100);
    const canUndo = typeof CommandHistory !== 'undefined' && CommandHistory.canUndo ? CommandHistory.canUndo() : false;
    const canRedo = typeof CommandHistory !== 'undefined' && CommandHistory.canRedo ? CommandHistory.canRedo() : false;

    measureBarEl.innerHTML = `
      <div class="osf-me-group is-bar-info">
        <span class="osf-me-tag">指针第 <b id="osfMeBarNum">${barNum}</b> / <span id="osfMeBarTotal">${totalBars}</span> 小节</span>
        <button type="button" class="osf-me-btn" id="osfMePrevBar" title="跳至上一小节">◀</button>
        <button type="button" class="osf-me-btn" id="osfMeNextBar" title="跳至下一小节">▶</button>
      </div>
      <div class="osf-me-group is-bar-ops">
        <button type="button" class="osf-me-btn" id="osfMeCopy" title="复制当前小节">复制小节</button>
        <button type="button" class="osf-me-btn" id="osfMeCut" title="剪切当前小节">剪切</button>
        <button type="button" class="osf-me-btn" id="osfMeInsert" title="在播放指针位置插入小节">${copiedMeasureBar ? `插入(M${copiedMeasureBar})` : '指针处插入'}</button>
        <button type="button" class="osf-me-btn is-rose" id="osfMeDelete" title="删除当前多余小节">删除小节</button>
      </div>
      ${!(state.cameraMode === 'standing' && isDrumStageMode(resolveActiveStandingVisualizerKind(score))) ? `<div class="osf-me-group is-bar-zoom">
        <span class="osf-me-sub">单小节缩放</span>
        <button type="button" class="osf-me-btn" id="osfMeZOut" title="缩小本小节">−</button>
        <button type="button" class="osf-me-btn is-val" id="osfMeZReset" title="点击复位本小节 100%">${barZ}%</button>
        <button type="button" class="osf-me-btn" id="osfMeZIn" title="放大本小节（画幅不变）">+</button>
      </div>` : ''}
      <div class="osf-me-group is-bar-undo">
        <button type="button" class="osf-me-btn" id="osfMeUndo" ${canUndo ? '' : 'disabled'} title="撤销上一步小节操作">↶ 撤销</button>
        <button type="button" class="osf-me-btn" id="osfMeRedo" ${canRedo ? '' : 'disabled'} title="重做">↷ 重做</button>
      </div>
    `;

    const jumpBarDelta = (d) => {
      const idx = Math.max(0, Math.min(score.measures.length - 1, getCurrentBarIndex(score) + d));
      const spb = typeof getSecPerBeat === 'function' ? getSecPerBeat(score) : (60 / (score.bpm || 96));
      const startBeat = typeof getMeasureStartBeat === 'function' ? getMeasureStartBeat(score, idx) : idx * (score.beatsPerBar || 4);
      state.currentTimeSec = startBeat * spb;
      redrawStageNow(score);
      renderMeasureBar();
    };
    measureBarEl.querySelector('#osfMePrevBar').onclick = () => jumpBarDelta(-1);
    measureBarEl.querySelector('#osfMeNextBar').onclick = () => jumpBarDelta(1);
    measureBarEl.querySelector('#osfMeCopy').onclick = copyCurrentMeasure;
    measureBarEl.querySelector('#osfMeCut').onclick = cutCurrentMeasure;
    measureBarEl.querySelector('#osfMeInsert').onclick = insertMeasureAtPlayhead;
    measureBarEl.querySelector('#osfMeDelete').onclick = deleteCurrentMeasure;
    for (const [id, delta] of [['osfMeZOut', -0.15], ['osfMeZReset', 0], ['osfMeZIn', 0.15]]) {
      const button = measureBarEl.querySelector(`#${id}`);
      if (button) button.onclick = () => adjustSingleBarZoom(delta);
    }
    measureBarEl.querySelector('#osfMeUndo').onclick = async () => {
      if (typeof CommandHistory !== 'undefined' && CommandHistory.undo) {
        await CommandHistory.undo();
        renderMeasureBar();
      }
    };
    measureBarEl.querySelector('#osfMeRedo').onclick = async () => {
      if (typeof CommandHistory !== 'undefined' && CommandHistory.redo) {
        await CommandHistory.redo();
        renderMeasureBar();
      }
    };
  }

  let needsOverlayRender = false;
  const overlayPointers = new Set();
  document.addEventListener('pointerdown', e => {
    if ([directLayerEl, knobDockEl, measureBarEl].some(el => el?.contains(e.target))) overlayPointers.add(e.pointerId);
  }, true);
  for (const type of ['pointerup', 'pointercancel']) {
    document.addEventListener(type, e => { overlayPointers.delete(e.pointerId); }, true);
  }
  window.addEventListener('blur', () => overlayPointers.clear());

  function scheduleSyncOverlay(playbackFrame = false) {
    needsOverlayRender ||= !playbackFrame;
    if (syncRafId) return;
    syncRafId = requestAnimationFrame(() => {
      syncRafId = 0;
      const rebuild = needsOverlayRender;
      needsOverlayRender = false;
      const score = getScore();
      const focused = [directLayerEl, knobDockEl, measureBarEl].some(el => el?.contains(document.activeElement));
      if (rebuild && !state.isPlaying && activePopover === null && !focused && !overlayPointers.size) {
        renderDirectOverlay();
      } else if (score && measureBarEl) {
        const bar = getCurrentBarNumber(score);
        const zoom = Math.round((Number(ensureStageElements(score).barZoomMap[bar]) || 1) * 100);
        const fields = [['#osfMeBarNum', bar], ['#osfMeBarTotal', score.measures?.length || 1], ['#osfMeZReset', `${zoom}%`]];
        for (const [sel, value] of fields) {
          const el = measureBarEl.querySelector(sel);
          if (el && el.textContent !== String(value)) el.textContent = String(value);
        }
      }
    });
  }

  // App Mode Controller (Standard vs Advanced) + First-Visit Welcome Modal
  function applyAppMode(nextMode, opts = {}) {
    appMode = nextMode === 'advanced' ? 'advanced' : 'standard';
    try { localStorage.setItem(MODE_LS_KEY, appMode); } catch (_) {}
    if (typeof document !== 'undefined' && document.body) {
      document.body.dataset.osfMode = appMode;
    }
    if (appMode === 'advanced' && opts.autoEnableLab && typeof WorkflowPrefs !== 'undefined' && !WorkflowPrefs.getLabBetaEnabled()) {
      WorkflowPrefs.setLabBetaEnabled(true);
      if (document.body) document.body.dataset.osfLab = 'on';
    } else if (appMode === 'standard' && opts.syncLabOff && typeof WorkflowPrefs !== 'undefined' && WorkflowPrefs.getLabBetaEnabled()) {
      WorkflowPrefs.setLabBetaEnabled(false);
      if (document.body) document.body.dataset.osfLab = 'off';
    }
    const badgeBtn = document.getElementById('osfBtnAppMode');
    if (badgeBtn) {
      badgeBtn.dataset.mode = appMode;
      badgeBtn.innerHTML = appMode === 'advanced'
        ? '<span class="osf-mode-dot is-adv"></span><span>高级布局</span>'
        : '<span class="osf-mode-dot is-std"></span><span>标准布局</span>';
    }
    if (!opts.silent && typeof showToast === 'function') {
      showToast(appMode === 'advanced'
        ? '已切换至高级布局'
        : '已切换至标准布局');
    }
    if (window.WorkbenchShell?.refreshAll) window.WorkbenchShell.refreshAll();
    renderDirectOverlay();
  }

  function openWelcomeModal(forceShow = false) {
    if (typeof document === 'undefined') return;
    if (!forceShow) {
      try {
        if (localStorage.getItem(WELCOME_LS_KEY) === '1') return;
      } catch (_) {}
    }
    let modal = document.getElementById('osfWelcomeNoticeModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'osfWelcomeNoticeModal';
      modal.className = 'osf-welcome-backdrop';
      modal.innerHTML = `
        <div class="osf-welcome-card" role="dialog" aria-modal="true" aria-label="欢迎使用流动谱面工作箱 v29.3.1">
          <div class="osf-welcome-head">
            <div class="osf-welcome-brand-row">
              <div class="osf-welcome-logo">${renderFlowScoreBrandSvg('osf_wel_')}</div>
              <div>
                <span class="osf-welcome-kicker">流动谱面工作箱 v29.3.1 · 动态曲谱、音画对轨与混音工作站</span>
                <h2>选择工作模式</h2>
              </div>
            </div>
            <button type="button" class="osf-welcome-close" id="osfWelClose" aria-label="关闭公告">×</button>
          </div>
          <p class="osf-welcome-lead">专为动态曲谱与演奏视频创作打造：一步导入透明抠图、画幅三方联动、极简剪辑、库乐队风简易混音与 A4 分页 PDF / 视频直出。</p>
          <div class="osf-welcome-modes">
            <button type="button" class="osf-wel-mode-card is-std" id="osfWelPickStd">
              <span class="osf-wel-tag">推荐日常快速出片</span>
              <strong>标准模式（极速清爽）</strong>
              <p>直入 6 步流水线：极简导入、单行画幅比例、透明谱面设计、剪辑对轨、简易混音与一站式导出。</p>
            </button>
            <button type="button" class="osf-wel-mode-card is-adv" id="osfWelPickAdv">
              <strong>实验性功能（Beta）</strong>
              <p>开启内置开源识谱算法与乐器谱型转换，支持开源类 GP 播放编谱、导出 GP / MusicXML / MIDI 及专属动态舞台。</p>
            </button>
          </div>
          <div class="osf-welcome-tips">
            <div><b>画布即界面</b> 在预览页直接点改曲名/BPM，点亮虚影和弦图/节拍器/指板，支持复制/剪切/插入/删除小节。</div>
            <div><b>自由缩放</b> 剪辑页悬停画幅空白处滚轮/双指缩放整个画幅，悬停谱面框直接缩放谱面大小。</div>
          </div>
          <div class="osf-welcome-foot">
            <label class="osf-wel-noshow"><input type="checkbox" id="osfWelDontShow"> 下次打开不再自动弹出（可随时点击顶栏公告重看）</label>
            <button type="button" class="osf-wel-skip" id="osfWelDismiss">先随便看看 →</button>
          </div>
        </div>
      `;
      document.body.append(modal);
      const closeFn = () => {
        const chk = modal.querySelector('#osfWelDontShow');
        if (chk && chk.checked) {
          try { localStorage.setItem(WELCOME_LS_KEY, '1'); } catch (_) {}
        }
        modal.hidden = true;
      };
      modal.querySelector('#osfWelClose').onclick = closeFn;
      modal.querySelector('#osfWelDismiss').onclick = closeFn;
      modal.onclick = (e) => { if (e.target === modal) closeFn(); };
      modal.querySelector('#osfWelPickStd').onclick = () => {
        try { localStorage.setItem(WELCOME_LS_KEY, '1'); } catch (_) {}
        applyAppMode('standard', { syncLabOff: true });
        modal.hidden = true;
      };
      modal.querySelector('#osfWelPickAdv').onclick = () => {
        try { localStorage.setItem(WELCOME_LS_KEY, '1'); } catch (_) {}
        applyAppMode('advanced', { autoEnableLab: true });
        modal.hidden = true;
      };
    }
    modal.hidden = false;
  }

  // Universal Viewport Tracker (handles mobile address bar shrink, foldable screens, portrait desktops)
  function initVisualViewportSync() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const applyVv = () => {
      const vv = window.visualViewport;
      const w = Math.round(vv ? vv.width : window.innerWidth);
      const h = Math.round(vv ? vv.height : window.innerHeight);
      document.documentElement.style.setProperty('--osf-vw', `${w}px`);
      document.documentElement.style.setProperty('--osf-vh', `${h}px`);
      const ratio = w / Math.max(1, h);
      let formFactor = 'desktop-wide';
      if (w < 360) formFactor = 'fold-narrow';
      else if (h <= 480 && w <= 960) formFactor = 'phone-landscape';
      else if (w < 768) formFactor = 'phone-portrait';
      else if (ratio < 0.88) formFactor = 'desktop-portrait';
      else if (w < 1180) formFactor = 'tablet-compact';
      document.documentElement.dataset.osfForm = formFactor;
    };
    applyVv();
    window.addEventListener('resize', applyVv, { passive: true });
    window.addEventListener('orientationchange', applyVv, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', applyVv, { passive: true });
    }
  }

  function boot() {
    initVisualViewportSync();
    applyAppMode(appMode, { silent: true });
    renderDirectOverlay();
    setTimeout(() => openWelcomeModal(false), 320);
  }

  globalScope.StageDirectEditor = {
    boot,
    renderDirectOverlay,
    renderMeasureBar,
    scheduleSyncOverlay,
    getMode: () => appMode,
    setMode: applyAppMode,
    openWelcomeModal,
    copyCurrentMeasure,
    cutCurrentMeasure,
    insertMeasureAtPlayhead,
    deleteCurrentMeasure
  };
})(typeof window !== 'undefined' ? window : globalThis);
