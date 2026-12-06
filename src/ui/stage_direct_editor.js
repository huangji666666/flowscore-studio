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
  let cropOverlayEl = null;
  let activePopover = null; // 'chords' | 'metronome' | 'fretboard' | 'rows' | 'fx' | 'meta' | 'voices' | 'crop' | null
  let showDirectOverlays = true;
  let copiedMeasureJson = null;
  let copiedMeasureBar = null;
  let syncRafId = 0;
  let outsideClickBound = false;
  let noticeClickedThisVisit = false;
  let deferredInstallPrompt = null;
  let installTabKey = 'desktop';

  function detectInstallPlatform() {
    if (typeof navigator === 'undefined') return 'desktop';
    const ua = navigator.userAgent || '';
    const isIpad = /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
    if (/iPhone|iPad|iPod/i.test(ua) || isIpad) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'desktop';
  }
  installTabKey = detectInstallPlatform();

  function isStandaloneApp() {
    if (typeof window === 'undefined') return false;
    return Boolean(window.matchMedia?.('(display-mode: standalone)').matches || window.navigator?.standalone === true);
  }

  function syncGuideButtonAttention() {
    const btn = typeof document !== 'undefined' ? document.getElementById('osfBtnWelcomeGuide') : null;
    if (!btn) return;
    btn.classList.toggle('is-attention', !noticeClickedThisVisit);
    btn.classList.toggle('is-seen', noticeClickedThisVisit);
  }

  function refreshWelcomeInstallState() {
    const modal = typeof document !== 'undefined' ? document.getElementById('osfWelcomeNoticeModal') : null;
    if (!modal) return;
    const btn = modal.querySelector('#osfWelInstallBtn');
    const status = modal.querySelector('#osfWelInstallStatus');
    const installed = isStandaloneApp();
    if (btn) {
      btn.hidden = installed || !deferredInstallPrompt;
    }
    if (status) {
      if (installed) {
        status.textContent = '✓ 已以桌面应用模式离线运行';
        status.className = 'osf-wel-install-badge is-done';
      } else if (deferredInstallPrompt) {
        status.textContent = '支持一键添加到桌面（离线全屏打开）';
        status.className = 'osf-wel-install-badge is-ready';
      } else {
        status.textContent = '按下方步骤即可一键固定到主屏幕 / 桌面';
        status.className = 'osf-wel-install-badge';
      }
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      refreshWelcomeInstallState();
    });
    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      refreshWelcomeInstallState();
      if (typeof showToast === 'function') showToast('已添加到桌面，离线即可全屏启动');
    });
  }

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
    const prev = activePopover;
    activePopover = activePopover === kind ? null : kind;
    if (typeof state !== 'undefined') state._stageCropEditing = activePopover === 'crop';
    renderDirectOverlay();
    if (prev === 'crop' || activePopover === 'crop') {
      const sc = getScore();
      if (sc) redrawStageNow(sc);
    }
    requestRefitStage();
  }

  function renderRotaryKnob(id, label, value, min, max, step, defVal, suffix = '%') {
    const norm = Math.max(0, Math.min(1, (value - min) / Math.max(1e-6, max - min)));
    const r = 17;
    const circ = 2 * Math.PI * r;
    const arcLen = circ * 0.75; // 270 deg sweep
    const dashFill = arcLen * norm;
    const angleRad = ((-225 + norm * 270) * Math.PI) / 180;
    const dotX = (22 + Math.cos(angleRad) * 12).toFixed(2);
    const dotY = (22 + Math.sin(angleRad) * 12).toFixed(2);
    return `
      <div class="osf-knob" data-knob-id="${id}" data-min="${min}" data-max="${max}" data-step="${step}" data-def="${defVal}" data-val="${value}" data-suffix="${esc(suffix)}" tabindex="0" role="slider" aria-label="${esc(label)}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${value}" title="${esc(label)}：上下拖动或滚轮微调，双击复位">
        <svg class="osf-knob-svg" viewBox="0 0 44 44" aria-hidden="true">
          <circle class="osf-knob-track" cx="22" cy="22" r="${r}" stroke-dasharray="${arcLen.toFixed(2)} ${circ.toFixed(2)}" transform="rotate(135 22 22)"/>
          <circle class="osf-knob-fill" cx="22" cy="22" r="${r}" stroke-dasharray="${dashFill.toFixed(2)} ${circ.toFixed(2)}" transform="rotate(135 22 22)"/>
          <circle class="osf-knob-cap" cx="22" cy="22" r="11.5"/>
          <circle class="osf-knob-dot" cx="${dotX}" cy="${dotY}" r="2.2"/>
        </svg>
        <b class="osf-knob-val">${Math.round(value)}${esc(suffix)}</b>
        <span class="osf-knob-lbl">${esc(label)}</span>
      </div>
    `;
  }

  function updateKnobVisual(el, val) {
    const min = Number(el.dataset.min);
    const max = Number(el.dataset.max);
    const suffix = el.dataset.suffix || '';
    const norm = Math.max(0, Math.min(1, (val - min) / Math.max(1e-6, max - min)));
    const r = 17;
    const circ = 2 * Math.PI * r;
    const arcLen = circ * 0.75;
    const fill = el.querySelector('.osf-knob-fill');
    if (fill) fill.setAttribute('stroke-dasharray', `${(arcLen * norm).toFixed(2)} ${circ.toFixed(2)}`);
    const angleRad = ((-225 + norm * 270) * Math.PI) / 180;
    const dot = el.querySelector('.osf-knob-dot');
    if (dot) {
      dot.setAttribute('cx', (22 + Math.cos(angleRad) * 12).toFixed(2));
      dot.setAttribute('cy', (22 + Math.sin(angleRad) * 12).toFixed(2));
    }
    const txt = el.querySelector('.osf-knob-val');
    if (txt) txt.textContent = `${Math.round(val)}${suffix}`;
    el.dataset.val = String(val);
    el.setAttribute('aria-valuenow', String(val));
  }

  function bindRotaryKnob(root, id, onValue, onCommit) {
    const el = root.querySelector(`[data-knob-id="${id}"]`);
    if (!el) return;
    const min = Number(el.dataset.min);
    const max = Number(el.dataset.max);
    const step = Number(el.dataset.step) || 1;
    const defVal = Number(el.dataset.def);
    const clampStep = (v) => {
      const q = Math.round(v / step) * step;
      return Math.max(min, Math.min(max, Number(q.toFixed(4))));
    };
    const apply = (v, commit = false) => {
      const nv = clampStep(v);
      if (nv !== Number(el.dataset.val)) {
        updateKnobVisual(el, nv);
        onValue(nv);
      }
      if (commit && onCommit) onCommit(nv);
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      e.stopPropagation();
      el.focus();
      el.setPointerCapture?.(e.pointerId);
      el.classList.add('is-dragging');
      const startY = e.clientY;
      const startX = e.clientX;
      const startV = Number(el.dataset.val);
      const span = max - min;
      const onMove = (ev) => {
        const dy = startY - ev.clientY;
        const dx = (ev.clientX - startX) * 0.45;
        const sens = ev.shiftKey ? 260 : 125;
        apply(startV + ((dy + dx) / sens) * span, false);
      };
      const onUp = (ev) => {
        el.classList.remove('is-dragging');
        el.releasePointerCapture?.(ev.pointerId);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (onCommit) onCommit(Number(el.dataset.val));
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const dir = e.deltaY < 0 ? 1 : -1;
      apply(Number(el.dataset.val) + dir * step * (e.shiftKey ? 1 : 2), true);
    }, { passive: false });
    el.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      apply(defVal, true);
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); apply(Number(el.dataset.val) + step, true); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); apply(Number(el.dataset.val) - step, true); }
      else if (e.key === 'Home') { e.preventDefault(); apply(defVal, true); }
    });
  }

  function syncStageCropOverlay(score, isStageStep) {
    const frame = typeof document !== 'undefined' ? document.getElementById('canvasFrame') : null;
    const active = Boolean(score && isStageStep && activePopover === 'crop' && frame && typeof ensureStageCrop === 'function');
    if (typeof state !== 'undefined') state._stageCropEditing = active;
    if (!active) {
      if (cropOverlayEl) cropOverlayEl.hidden = true;
      return;
    }
    if (!cropOverlayEl || cropOverlayEl.parentElement !== frame) {
      cropOverlayEl = document.createElement('div');
      cropOverlayEl.id = 'osfStageCropOverlay';
      cropOverlayEl.className = 'osf-crop-stage-overlay';
      cropOverlayEl.innerHTML = `
        <div class="osf-crop-veil is-t"></div>
        <div class="osf-crop-veil is-b"></div>
        <div class="osf-crop-veil is-l"></div>
        <div class="osf-crop-veil is-r"></div>
        <div class="osf-crop-frame">
          <span class="osf-crop-dim-pill"></span>
          <i class="osf-crop-edge is-n" data-ch="n"></i>
          <i class="osf-crop-edge is-s" data-ch="s"></i>
          <i class="osf-crop-edge is-w" data-ch="w"></i>
          <i class="osf-crop-edge is-e" data-ch="e"></i>
          <i class="osf-crop-corner is-nw" data-ch="nw"></i>
          <i class="osf-crop-corner is-ne" data-ch="ne"></i>
          <i class="osf-crop-corner is-sw" data-ch="sw"></i>
          <i class="osf-crop-corner is-se" data-ch="se"></i>
        </div>
      `;
      frame.append(cropOverlayEl);
      cropOverlayEl.addEventListener('pointerdown', (e) => {
        const handle = e.target.closest('[data-ch]');
        if (!handle) return;
        const sc = getScore();
        if (!sc) return;
        e.preventDefault();
        e.stopPropagation();
        const ch = handle.dataset.ch;
        const rect = frame.getBoundingClientRect();
        const cr = ensureStageCrop(sc);
        const startX = e.clientX;
        const startY = e.clientY;
        const base = { top: cr.top, bottom: cr.bottom, left: cr.left, right: cr.right };
        const onMove = (ev) => {
          const dxPct = ((ev.clientX - startX) / Math.max(40, rect.width)) * 100;
          const dyPct = ((ev.clientY - startY) / Math.max(40, rect.height)) * 100;
          if (ch.includes('n')) cr.top = Math.max(0, Math.min(42, 72 - base.bottom, Math.round(base.top + dyPct)));
          if (ch.includes('s')) cr.bottom = Math.max(0, Math.min(42, 72 - base.top, Math.round(base.bottom - dyPct)));
          if (ch.includes('w')) cr.left = Math.max(0, Math.min(42, 72 - base.right, Math.round(base.left + dxPct)));
          if (ch.includes('e')) cr.right = Math.max(0, Math.min(42, 72 - base.left, Math.round(base.right - dxPct)));
          updateCropOverlayRect(sc);
          syncCropPopoverInputs(sc);
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          if (typeof persistScoreToBrowserCache === 'function' && !sc.isPublicDemo) persistScoreToBrowserCache(sc);
          updateCropPillLabel(sc);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });
    }
    cropOverlayEl.hidden = false;
    updateCropOverlayRect(score);
  }

  function updateCropOverlayRect(score) {
    if (!cropOverlayEl || cropOverlayEl.hidden || typeof ensureStageCrop !== 'function') return;
    const cr = ensureStageCrop(score);
    const t = cr.top, b = cr.bottom, l = cr.left, r = cr.right;
    const vt = cropOverlayEl.querySelector('.is-t');
    const vb = cropOverlayEl.querySelector('.is-b');
    const vl = cropOverlayEl.querySelector('.is-l');
    const vr = cropOverlayEl.querySelector('.is-r');
    const box = cropOverlayEl.querySelector('.osf-crop-frame');
    const pill = cropOverlayEl.querySelector('.osf-crop-dim-pill');
    if (vt) vt.style.cssText = `top:0;left:0;right:0;height:${t}%;`;
    if (vb) vb.style.cssText = `bottom:0;left:0;right:0;height:${b}%;`;
    if (vl) vl.style.cssText = `top:${t}%;bottom:${b}%;left:0;width:${l}%;`;
    if (vr) vr.style.cssText = `top:${t}%;bottom:${b}%;right:0;width:${r}%;`;
    if (box) box.style.cssText = `top:${t}%;bottom:${b}%;left:${l}%;right:${r}%;`;
    if (pill) pill.textContent = `保留 ${100 - l - r}% × ${100 - t - b}% · 拖黄边微调`;
  }

  function syncCropPopoverInputs(score) {
    if (!knobDockEl || knobDockEl.hidden || typeof ensureStageCrop !== 'function') return;
    const cr = ensureStageCrop(score);
    for (const [k, id] of [['top', 'osfDlCropT'], ['bottom', 'osfDlCropB'], ['left', 'osfDlCropL'], ['right', 'osfDlCropR']]) {
      const inp = knobDockEl.querySelector(`#${id}`);
      if (inp) {
        inp.value = String(cr[k]);
        const b = inp.parentElement?.querySelector('b');
        if (b) b.textContent = `${cr[k]}%`;
      }
    }
    const badge = knobDockEl.querySelector('#osfDlCropSummary');
    if (badge) badge.textContent = `保留 ${100 - cr.left - cr.right}% × ${100 - cr.top - cr.bottom}%`;
  }

  function updateCropPillLabel(score) {
    const btn = directLayerEl?.querySelector('[data-dl-open="crop"]');
    if (!btn || typeof ensureStageCrop !== 'function') return;
    const cr = ensureStageCrop(score);
    const on = hasActiveStageCrop(score);
    btn.classList.toggle('is-active-crop', on);
    const txt = btn.querySelector('.osf-crop-btn-txt');
    if (txt) txt.textContent = on ? `裁剪 ${100 - cr.left - cr.right}×${100 - cr.top - cr.bottom}%` : '裁剪';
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
        if (cropOverlayEl && cropOverlayEl.contains(e.target)) return;
        const wasCrop = activePopover === 'crop';
        activePopover = null;
        if (typeof state !== 'undefined') state._stageCropEditing = false;
        renderDirectOverlay();
        if (wasCrop) {
          const sc = getScore();
          if (sc) redrawStageNow(sc);
        }
        requestRefitStage();
      });
    }
    if (!score || !isStageStep) {
      directLayerEl.hidden = true;
      knobDockEl.hidden = true;
      knobDockEl.innerHTML = '';
      syncStageCropOverlay(null, false);
      if (measureBarEl) measureBarEl.hidden = true;
      return;
    }
    directLayerEl.hidden = false;
    ensureStageElements(score);
    const cropCfg = typeof ensureStageCrop === 'function' ? ensureStageCrop(score) : { top: 0, bottom: 0, left: 0, right: 0, fit: true };
    const isCropped = typeof hasActiveStageCrop === 'function' && hasActiveStageCrop(score);
    const splitInfo = (!score.matteOnly && typeof getScoreSplitSources === 'function') ? getScoreSplitSources(score) : null;
    const vsCfg = (!score.matteOnly && typeof ensureVoiceSplitConfig === 'function') ? ensureVoiceSplitConfig(score) : null;
    const isSplitOn = Boolean(!score.matteOnly && typeof isParallelSplitActive === 'function' && isParallelSplitActive(score));
    const voiceModeNow = state?.voiceDisplayMode || (isSplitOn ? (vsCfg?.layout || 'dual_row') : 'merged');
    const canSplitVoices = Boolean(!score.matteOnly && !(score.onlyDrums || score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit'));
    const staffModeNow = state?.staffMode || 'both';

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
    } else if (activePopover === 'voices' && vsCfg && splitInfo) {
      const staffModes = window.ScoreSplitHelper?.SPLIT_STAFF_MODES || [
        { id: 'follow', label: '跟随全局' }, { id: 'both', label: '五线+六线' }, { id: 'tab', label: '仅六线谱' },
        { id: 'standard', label: '仅五线谱' }, { id: 'jianpu', label: '仅简谱' }, { id: 'tab_jianpu', label: '六线+简谱' },
        { id: 'std_jianpu', label: '五线+简谱' }, { id: 'all3', label: '三谱同显' }
      ];
      const globalNotationChips = [
        { id: 'both', label: '五+六' }, { id: 'tab', label: '仅六线' }, { id: 'standard', label: '仅五线' },
        { id: 'jianpu', label: '简谱' }, { id: 'tab_jianpu', label: '六+简' }, { id: 'std_jianpu', label: '五+简' },
        { id: 'all3', label: '三谱' }
      ];
      const badgeText = splitInfo.trackCount >= 2
        ? `检出 ${splitInfo.trackCount} 轨${splitInfo.voiceCount >= 2 ? ` · ${splitInfo.voiceCount} 声部` : ''}`
        : (splitInfo.voiceCount >= 2 ? `检出 ${splitInfo.voiceCount} 个独立声部 (Voice)` : '单声部 · 支持高低音拆分');
      const isSide = vsCfg.layout === 'side_by_side';
      popHtml = `
        <div class="osf-dl-dock-card is-voice-card" data-pop="voices">
          <div class="osf-dl-pop-head">
            <div class="osf-dl-pop-title-group">
              <strong>声部分离与多轨并行</strong>
              <span class="osf-dl-meta-tag">${esc(badgeText)}</span>
            </div>
            <button type="button" class="osf-dl-close" aria-label="关闭">×</button>
          </div>
          <div class="osf-dl-chip-row">
            <span class="osf-dl-row-cap">排版</span>
            ${[
              { id: 'merged', label: '合并单行' },
              { id: 'dual_row', label: '上下双行并行' },
              { id: 'side_by_side', label: '左右对照' },
              { id: 'v1_only', label: '仅看上行' },
              { id: 'v2_only', label: '仅看下行' }
            ].map((it) => `<button type="button" data-dl-vmode="${it.id}" aria-pressed="${voiceModeNow === it.id}">${it.label}</button>`).join('')}
          </div>
          <div class="osf-dl-chip-row">
            <span class="osf-dl-row-cap">全局谱型</span>
            ${globalNotationChips.map((it) => `<button type="button" data-dl-gstaff="${it.id}" aria-pressed="${staffModeNow === it.id}">${it.label}</button>`).join('')}
          </div>
          <div class="osf-voice-lanes-grid">
            <div class="osf-voice-lane-box is-lane-a">
              <div class="osf-voice-lane-head">
                <span><i class="osf-lane-dot is-a"></i>${isSide ? '左侧 · 声部 A' : '上行 · 声部 A'}</span>
                <button type="button" class="osf-lane-mute" data-dl-vmute="laneA" aria-pressed="${vsCfg.laneA.muted}">${vsCfg.laneA.muted ? '已静音' : '发声中'}</button>
              </div>
              <div class="osf-voice-lane-sels">
                <label><span>轨道/声部</span><select id="osfDlLaneASrc">${splitInfo.sources.map((s) => `<option value="${esc(s.id)}" ${vsCfg.laneA.source === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>
                <label><span>谱面显示</span><select id="osfDlLaneAMode">${staffModes.map((m) => `<option value="${m.id}" ${vsCfg.laneA.staffMode === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>
              </div>
            </div>
            <div class="osf-voice-lane-box is-lane-b">
              <div class="osf-voice-lane-head">
                <span><i class="osf-lane-dot is-b"></i>${isSide ? '右侧 · 声部 B' : '下行 · 声部 B'}</span>
                <button type="button" class="osf-lane-mute" data-dl-vmute="laneB" aria-pressed="${vsCfg.laneB.muted}">${vsCfg.laneB.muted ? '已静音' : '发声中'}</button>
              </div>
              <div class="osf-voice-lane-sels">
                <label><span>轨道/声部</span><select id="osfDlLaneBSrc">${splitInfo.sources.map((s) => `<option value="${esc(s.id)}" ${vsCfg.laneB.source === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>
                <label><span>谱面显示</span><select id="osfDlLaneBMode">${staffModes.map((m) => `<option value="${m.id}" ${vsCfg.laneB.staffMode === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>
              </div>
            </div>
          </div>
          <div class="osf-knob-strip">
            ${renderRotaryKnob('gap', '并行行距', Math.round(vsCfg.gapScale * 100), 55, 180, 5, 100, '%')}
            ${renderRotaryKnob('balance', isSide ? '左右分屏' : '上下权重', Math.round(isSide ? vsCfg.splitPct : vsCfg.balancePct), 35, 65, 1, 50, '%')}
            ${renderRotaryKnob('scaleA', isSide ? '左侧缩放' : '上行缩放', Math.round(vsCfg.laneA.scale * 100), 70, 130, 2, 100, '%')}
            ${renderRotaryKnob('scaleB', isSide ? '右侧缩放' : '下行缩放', Math.round(vsCfg.laneB.scale * 100), 70, 130, 2, 100, '%')}
            <div class="osf-knob-actions">
              <button type="button" class="osf-dl-btn-soft" id="osfDlSwapLanes">${isSide ? '交换左右' : '交换上下'}</button>
              <button type="button" class="osf-dl-btn-soft" id="osfDlResetVoices">复位旋钮</button>
            </div>
          </div>
        </div>
      `;
    } else if (activePopover === 'crop') {
      const keepW = 100 - cropCfg.left - cropCfg.right;
      const keepH = 100 - cropCfg.top - cropCfg.bottom;
      const curPageMatte = (score.matteOnly && typeof getEffectivePageMatte === 'function')
        ? getEffectivePageMatte(score, score.measures?.[getCurrentBarIndex(score)]?.origBox?.pageIdx || 0)
        : null;
      const curStaffFilter = curPageMatte?.staffFilter || 'all';
      popHtml = `
        <div class="osf-dl-dock-card is-crop-card" data-pop="crop">
          <div class="osf-dl-pop-head">
            <div class="osf-dl-pop-title-group">
              <strong>谱面画面裁剪</strong>
              <span class="osf-dl-meta-tag is-warn" id="osfDlCropSummary">保留 ${keepW}% × ${keepH}%</span>
            </div>
            <div class="osf-dl-head-acts">
              <button type="button" class="osf-dl-btn-warn" id="osfDlCropDone">✓ 完成应用</button>
              <button type="button" class="osf-dl-close" aria-label="关闭">×</button>
            </div>
          </div>
          <div class="osf-dl-chip-row">
            <button type="button" data-dl-cpreset="reset">还原不裁</button>
            <button type="button" data-dl-cpreset="notitle">去标题留白</button>
            <button type="button" data-dl-cpreset="top">裁去顶部</button>
            <button type="button" data-dl-cpreset="bottom">裁去底部</button>
            <button type="button" data-dl-cpreset="tight">紧凑居中</button>
            ${score.matteOnly ? `
              <span class="osf-dl-row-cap">谱表</span>
              <button type="button" data-dl-mstaff="all" aria-pressed="${curStaffFilter === 'all'}">全部保留</button>
              <button type="button" data-dl-mstaff="tab" aria-pressed="${curStaffFilter === 'tab'}">仅六线谱</button>
              <button type="button" data-dl-mstaff="staff" aria-pressed="${curStaffFilter === 'staff'}">仅五线谱</button>
            ` : ''}
            <label class="osf-dl-check-inline"><input type="checkbox" id="osfDlCropFit" ${cropCfg.fit ? 'checked' : ''}><span>裁后自动铺满</span></label>
          </div>
          <div class="osf-dl-crop-sliders">
            <label class="osf-dl-range is-warn"><span>上裁</span><input type="range" id="osfDlCropT" min="0" max="42" step="1" value="${cropCfg.top}"><b>${cropCfg.top}%</b></label>
            <label class="osf-dl-range is-warn"><span>下裁</span><input type="range" id="osfDlCropB" min="0" max="42" step="1" value="${cropCfg.bottom}"><b>${cropCfg.bottom}%</b></label>
            <label class="osf-dl-range is-warn"><span>左裁</span><input type="range" id="osfDlCropL" min="0" max="42" step="1" value="${cropCfg.left}"><b>${cropCfg.left}%</b></label>
            <label class="osf-dl-range is-warn"><span>右裁</span><input type="range" id="osfDlCropR" min="0" max="42" step="1" value="${cropCfg.right}"><b>${cropCfg.right}%</b></label>
          </div>
          <p class="osf-dl-subnote">提示：可直接拖拽下方画布上的黄色四边与四角手柄实时框选；关闭面板后立即输出干净裁剪画面，并同步至剪辑与导出。</p>
        </div>
      `;
    }

    const voiceBadge = splitInfo && splitInfo.hasNativeMulti
      ? (splitInfo.trackCount >= 2 ? `${splitInfo.trackCount}轨` : `${splitInfo.voiceCount}声部`)
      : '';
    const voiceQuickLabel = isSplitOn
      ? (vsCfg?.layout === 'side_by_side' ? '✓ 左右分声部' : '✓ 双行分声部')
      : (voiceModeNow === 'v1_only' ? '✓ 仅上行' : (voiceModeNow === 'v2_only' ? '✓ 仅下行' : `声部分离${voiceBadge ? ` · ${voiceBadge}` : ''}`));
    const paletteActive = Boolean(score.stageAppearance?.preset && score.stageAppearance.preset !== 'white');
    directLayerEl.innerHTML = `
      <div class="osf-dl-edge-row">
        <button type="button" class="osf-dl-hotspot is-meta ${activePopover === 'meta' ? 'is-open' : ''}" data-dl-open="meta" title="点击原地修改曲名、BPM、拍号与变调夹">
          <span class="osf-dl-dot"></span>
          <span>${esc((score.title || '未命名').slice(0, 14))} · ${Math.round(score.bpm || 96)} BPM · ${score.beatsPerBar || 4}/${score.beatUnit || 4}${score.capo ? ` · Capo ${score.capo}` : ''}</span>
          <em>改</em>
        </button>

        ${canSplitVoices && !drumStage ? `<div class="osf-dl-element-box is-voice ${isSplitOn || voiceModeNow === 'v1_only' || voiceModeNow === 'v2_only' ? 'is-lit' : (splitInfo?.hasNativeMulti ? 'is-suggest' : 'is-ghost')} ${activePopover === 'voices' ? 'is-open' : ''}" data-el="voices">
          <button type="button" class="osf-dl-el-check" data-dl-quick="voices" title="一键拆分双声部 / 双轨并行显示">${esc(voiceQuickLabel)}</button>
          <button type="button" class="osf-dl-el-gear" data-dl-open="voices" title="设置上下轨道、各自谱型（五线/六线/简谱）与旋钮微调">旋钮</button>
        </div>` : ''}

        ${!drumTrack && !drumStage ? `<div class="osf-dl-element-box ${isChordOn ? 'is-lit' : 'is-ghost'} ${activePopover === 'chords' ? 'is-open' : ''}" data-el="chords">
          <button type="button" class="osf-dl-el-check" data-dl-quick="chords" title="${isChordOn ? '点击熄灭隐藏和弦图' : '点击点亮和弦图'}">${isChordOn ? '✓ 和弦图' : '和弦图'}</button>
          <button type="button" class="osf-dl-el-gear" data-dl-open="chords" title="调整和弦图位置、缩放与透明度">调</button>
        </div>` : ''}

        <button type="button" class="osf-dl-fx-badge ${paletteActive ? 'is-lit' : ''} ${activePopover === 'fx' ? 'is-open' : ''}" data-dl-open="fx" aria-expanded="${activePopover === 'fx'}" title="高亮切换透明/亮白/暗夜/黑金/绿幕与自定义谱线配色"><i class="osf-fx-swatch-dot" aria-hidden="true"></i><span>谱面配色</span></button>

        <button type="button" class="osf-dl-crop-btn ${isCropped ? 'is-active-crop' : ''} ${activePopover === 'crop' ? 'is-open' : ''}" data-dl-open="crop" aria-expanded="${activePopover === 'crop'}" title="四边自由裁剪谱面画面（支持画布拖拽黄框与自动铺满）"><svg class="osf-crop-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 1.5v10h10"/><path d="M1.5 4.5h10v10"/></svg><span class="osf-crop-btn-txt">${isCropped ? `裁剪 ${100 - cropCfg.left - cropCfg.right}×${100 - cropCfg.top - cropCfg.bottom}%` : '裁剪'}</span></button>

        <div class="osf-dl-element-box ${isMetroOn ? 'is-lit' : 'is-ghost'} is-metro ${activePopover === 'metronome' ? 'is-open' : ''}" data-el="metronome">
          <button type="button" class="osf-dl-el-check" data-dl-quick="metronome" title="${isMetroOn ? '图形化节拍器与小节线闪烁已点亮' : '点击点亮右上角节拍器与小节线闪烁'}">${isMetroOn ? '✓ 节拍闪烁' : '节拍器'}</button>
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
              <button type="button" class="osf-dl-el-check" data-dl-quick="fretboard">${isFretOn ? (isStanding ? '✓ 立式舞台' : '✓ 底部指板') : '指板'}</button>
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

    syncStageCropOverlay(score, isStageStep);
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
        } else if (act === 'voices' && typeof ensureVoiceSplitConfig === 'function') {
          const vs = ensureVoiceSplitConfig(score);
          const turnOn = !isParallelSplitActive(score);
          vs.enabled = turnOn;
          if (turnOn) {
            state.voiceDisplayMode = vs.layout || 'dual_row';
            state.multiVoiceGapScale = vs.gapScale;
            state.multiVoiceSplitPct = vs.splitPct;
          } else {
            state.voiceDisplayMode = 'merged';
          }
          if (typeof syncScoreActiveVoiceEvents === 'function') syncScoreActiveVoiceEvents(score);
          if (typeof syncMultiVoiceButtonsUI === 'function') syncMultiVoiceButtonsUI();
          if (typeof showToast === 'function') showToast(turnOn ? '已开启双行并行分声部（点「旋钮」可分轨与选谱型）' : '已切换为合并单行谱面');
          redrawStageNow(score);
          renderDirectOverlay();
          requestRefitStage();
        }
      };
    });

    if (!knobDockEl || knobDockEl.hidden) return;
    const popRoot = knobDockEl;

    const closeBtn = popRoot.querySelector('.osf-dl-close');
    if (closeBtn) closeBtn.onclick = () => {
      const wasCrop = activePopover === 'crop';
      activePopover = null;
      if (typeof state !== 'undefined') state._stageCropEditing = false;
      renderDirectOverlay();
      if (wasCrop) redrawStageNow(score);
      requestRefitStage();
    };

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

    // Popover: Voices / Multi-track parallel split + rotary knobs
    if (activePopover === 'voices' && typeof ensureVoiceSplitConfig === 'function') {
      const vs = ensureVoiceSplitConfig(score);
      const commitVoice = (refit = false, rebuildPop = false) => {
        state.multiVoiceGapScale = vs.gapScale;
        state.multiVoiceSplitPct = vs.splitPct;
        if (typeof syncScoreActiveVoiceEvents === 'function') syncScoreActiveVoiceEvents(score);
        if (typeof syncMultiVoiceButtonsUI === 'function') syncMultiVoiceButtonsUI();
        redrawStageNow(score);
        if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
          renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
        }
        if (rebuildPop) renderDirectOverlay();
        if (refit) requestRefitStage();
      };
      popRoot.querySelectorAll('[data-dl-vmode]').forEach((b) => {
        b.onclick = () => {
          const md = b.dataset.dlVmode;
          state.voiceDisplayMode = md;
          if (md === 'dual_row' || md === 'side_by_side') {
            vs.enabled = true;
            vs.layout = md;
          } else {
            vs.enabled = false;
          }
          commitVoice(true, true);
        };
      });
      popRoot.querySelectorAll('[data-dl-gstaff]').forEach((b) => {
        b.onclick = () => {
          state.staffMode = b.dataset.dlGstaff;
          score.displayMode = state.staffMode;
          if (typeof syncNotationLayers === 'function') syncNotationLayers();
          commitVoice(true, true);
          window.WorkbenchShell?.refreshAppearancePanels?.();
        };
      });
      const selASrc = popRoot.querySelector('#osfDlLaneASrc');
      const selBSrc = popRoot.querySelector('#osfDlLaneBSrc');
      const selAMode = popRoot.querySelector('#osfDlLaneAMode');
      const selBMode = popRoot.querySelector('#osfDlLaneBMode');
      if (selASrc) selASrc.onchange = () => { vs.laneA.source = selASrc.value; vs.enabled = true; state.voiceDisplayMode = vs.layout; commitVoice(true, true); };
      if (selBSrc) selBSrc.onchange = () => { vs.laneB.source = selBSrc.value; vs.enabled = true; state.voiceDisplayMode = vs.layout; commitVoice(true, true); };
      if (selAMode) selAMode.onchange = () => { vs.laneA.staffMode = selAMode.value; commitVoice(true, false); };
      if (selBMode) selBMode.onchange = () => { vs.laneB.staffMode = selBMode.value; commitVoice(true, false); };
      popRoot.querySelectorAll('[data-dl-vmute]').forEach((b) => {
        b.onclick = () => {
          const key = b.dataset.dlVmute;
          vs[key].muted = !vs[key].muted;
          b.setAttribute('aria-pressed', String(vs[key].muted));
          b.textContent = vs[key].muted ? '已静音' : '发声中';
          redrawStageNow(score);
        };
      });
      bindRotaryKnob(popRoot, 'gap', (v) => { vs.gapScale = +(v / 100).toFixed(2); state.multiVoiceGapScale = vs.gapScale; redrawStageNow(score); }, () => commitVoice(true, false));
      bindRotaryKnob(popRoot, 'balance', (v) => {
        if (vs.layout === 'side_by_side') { vs.splitPct = v; state.multiVoiceSplitPct = v; }
        else vs.balancePct = v;
        redrawStageNow(score);
      }, () => commitVoice(false, false));
      bindRotaryKnob(popRoot, 'scaleA', (v) => { vs.laneA.scale = +(v / 100).toFixed(2); redrawStageNow(score); }, () => commitVoice(true, false));
      bindRotaryKnob(popRoot, 'scaleB', (v) => { vs.laneB.scale = +(v / 100).toFixed(2); redrawStageNow(score); }, () => commitVoice(true, false));
      const swapBtn = popRoot.querySelector('#osfDlSwapLanes');
      if (swapBtn) swapBtn.onclick = () => {
        const tmp = vs.laneA;
        vs.laneA = vs.laneB;
        vs.laneB = tmp;
        commitVoice(true, true);
      };
      const rstVoice = popRoot.querySelector('#osfDlResetVoices');
      if (rstVoice) rstVoice.onclick = () => {
        vs.gapScale = 1.0;
        vs.splitPct = 50;
        vs.balancePct = 50;
        vs.laneA.scale = 1.0;
        vs.laneB.scale = 1.0;
        vs.laneA.muted = false;
        vs.laneB.muted = false;
        vs.laneA.staffMode = 'follow';
        vs.laneB.staffMode = 'follow';
        commitVoice(true, true);
      };
    }

    // Popover: Yellow Stage Crop
    if (activePopover === 'crop' && typeof ensureStageCrop === 'function') {
      const cr = ensureStageCrop(score);
      const syncCropAll = (persist = false) => {
        ensureStageCrop(score);
        updateCropOverlayRect(score);
        syncCropPopoverInputs(score);
        updateCropPillLabel(score);
        if (persist && typeof persistScoreToBrowserCache === 'function' && !score.isPublicDemo) persistScoreToBrowserCache(score);
      };
      for (const [k, id] of [['top', 'osfDlCropT'], ['bottom', 'osfDlCropB'], ['left', 'osfDlCropL'], ['right', 'osfDlCropR']]) {
        const inp = popRoot.querySelector(`#${id}`);
        if (!inp) continue;
        inp.oninput = () => {
          cr[k] = Number(inp.value) || 0;
          if (k === 'top' && cr.top + cr.bottom > 72) cr.bottom = 72 - cr.top;
          if (k === 'bottom' && cr.top + cr.bottom > 72) cr.top = 72 - cr.bottom;
          if (k === 'left' && cr.left + cr.right > 72) cr.right = 72 - cr.left;
          if (k === 'right' && cr.left + cr.right > 72) cr.left = 72 - cr.right;
          syncCropAll(false);
        };
        inp.onchange = () => syncCropAll(true);
      }
      const fitChk = popRoot.querySelector('#osfDlCropFit');
      if (fitChk) fitChk.onchange = () => { cr.fit = fitChk.checked; syncCropAll(true); };
      popRoot.querySelectorAll('[data-dl-cpreset]').forEach((b) => {
        b.onclick = () => {
          const p = b.dataset.dlCpreset;
          if (p === 'reset') Object.assign(cr, { top: 0, bottom: 0, left: 0, right: 0 });
          else if (p === 'notitle') Object.assign(cr, { top: 15, bottom: 2, left: 2, right: 2 });
          else if (p === 'top') Object.assign(cr, { top: 24, bottom: 0, left: 0, right: 0 });
          else if (p === 'bottom') Object.assign(cr, { top: 0, bottom: 24, left: 0, right: 0 });
          else if (p === 'tight') Object.assign(cr, { top: 12, bottom: 12, left: 4, right: 4 });
          syncCropAll(true);
        };
      });
      popRoot.querySelectorAll('[data-dl-mstaff]').forEach((b) => {
        b.onclick = () => {
          const pIdx = score.measures?.[getCurrentBarIndex(score)]?.origBox?.pageIdx || 0;
          if (typeof setPageMattePatch === 'function') {
            setPageMattePatch(score, pIdx, { staffFilter: b.dataset.dlMstaff });
          } else if (typeof getEffectivePageMatte === 'function') {
            score.pageMattes ||= {};
            score.pageMattes[pIdx] = { ...getEffectivePageMatte(score, pIdx), staffFilter: b.dataset.dlMstaff };
          }
          if (typeof invalidateAlphaMatteCache === 'function') invalidateAlphaMatteCache(score.id);
          redrawStageNow(score);
          renderDirectOverlay();
        };
      });
      const doneBtn = popRoot.querySelector('#osfDlCropDone');
      if (doneBtn) doneBtn.onclick = () => {
        activePopover = null;
        state._stageCropEditing = false;
        renderDirectOverlay();
        redrawStageNow(score);
        requestRefitStage();
        if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
          renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
        }
        if (typeof showToast === 'function') {
          showToast(hasActiveStageCrop(score) ? `已应用谱面裁剪（保留 ${100 - cr.left - cr.right}% × ${100 - cr.top - cr.bottom}%）` : '已还原完整谱面画面');
        }
      };
    }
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
      } else {
        if (rebuild) needsOverlayRender = true;
        if (score && measureBarEl) {
        const bar = getCurrentBarNumber(score);
        const zoom = Math.round((Number(ensureStageElements(score).barZoomMap[bar]) || 1) * 100);
        const fields = [['#osfMeBarNum', bar], ['#osfMeBarTotal', score.measures?.length || 1], ['#osfMeZReset', `${zoom}%`]];
        for (const [sel, value] of fields) {
          const el = measureBarEl.querySelector(sel);
          if (el && el.textContent !== String(value)) el.textContent = String(value);
        }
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
    if (forceShow) {
      noticeClickedThisVisit = true;
      syncGuideButtonAttention();
    }
    if (!forceShow) {
      try {
        if (localStorage.getItem(WELCOME_LS_KEY) === '1') return;
      } catch (_) {}
    }
    const guideSteps = {
      ios: '在 Safari 点击底部（或顶部）<strong>分享图标</strong> → 向下滑动选择<strong>「添加到主屏幕」</strong> → 点击右上角<strong>「添加」</strong>，即可全屏离线打开。',
      android: '在 Chrome / Edge / 系统浏览器点击右上角<strong>菜单（⋮）</strong> → 选择<strong>「安装应用」或「添加到主屏幕」</strong>，即可生成桌面图标。',
      desktop: '在 Chrome / Edge 地址栏最右侧点击<strong>安装图标</strong>（或右上角菜单 → 投放、保存和分享 → <strong>安装流动谱面工作箱</strong>），即可像本地软件一样独立窗口运行。'
    };
    let modal = document.getElementById('osfWelcomeNoticeModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'osfWelcomeNoticeModal';
      modal.className = 'osf-welcome-backdrop';
      modal.innerHTML = `
        <div class="osf-welcome-card" role="dialog" aria-modal="true" aria-label="公告 · 流动谱面工作箱 v29.4.0">
          <div class="osf-welcome-head">
            <div class="osf-welcome-brand-row">
              <div class="osf-welcome-logo">${renderFlowScoreBrandSvg('osf_wel_')}</div>
              <div>
                <span class="osf-welcome-kicker">流动谱面工作箱 v29.4.0 · 公告与桌面安装</span>
                <h2>添加到桌面 · 三端离线直用</h2>
              </div>
            </div>
            <button type="button" class="osf-welcome-close" id="osfWelClose" aria-label="关闭公告">×</button>
          </div>

          <section class="osf-wel-install-card">
            <div class="osf-wel-install-top">
              <div>
                <strong>把网页添加到桌面（免商店 · 纯离线全屏）</strong>
                <span id="osfWelInstallStatus" class="osf-wel-install-badge">按下方步骤即可一键固定到主屏幕 / 桌面</span>
              </div>
              <button type="button" class="osf-wel-install-btn" id="osfWelInstallBtn" hidden>立即添加到桌面</button>
            </div>
            <div class="osf-wel-os-tabs" role="tablist" aria-label="选择设备系统">
              <button type="button" data-wel-os="ios" aria-pressed="${installTabKey === 'ios'}">iPhone / iPad</button>
              <button type="button" data-wel-os="android" aria-pressed="${installTabKey === 'android'}">Android 手机</button>
              <button type="button" data-wel-os="desktop" aria-pressed="${installTabKey === 'desktop'}">电脑桌面</button>
            </div>
            <p class="osf-wel-os-step" id="osfWelOsStep">${guideSteps[installTabKey]}</p>
            <div class="osf-wel-story-box">
              <b>关于为什么暂未上架 APP（开发者声明）：</b>
              不是不想上线独立 APP，而是我们的初衷是先用一套工具打通<strong>手机、平板、电脑三端与所有操作系统</strong>，兼顾手机端算力，同时把运营和维护成本降到最低——免安装包、打开即用、全部处理在本地离线完成。目前整个项目<strong>纯为爱发电、免费开源</strong>；等以后有更多人使用、或者有人愿意为此付费支持时，再正式推进各平台原生 APP 上架。
            </div>
          </section>

          <div class="osf-welcome-modes">
            <button type="button" class="osf-wel-mode-card is-std" id="osfWelPickStd">
              <span class="osf-wel-tag">推荐日常快速出片</span>
              <strong>标准模式（极速清爽）</strong>
              <p>直入 6 步流水线：极简导入、自由原比例画幅、透明谱面设计、双声部拆分、剪辑混音与一站式导出。</p>
            </button>
            <button type="button" class="osf-wel-mode-card is-adv" id="osfWelPickAdv">
              <strong>实验性功能（Beta）</strong>
              <p>开启内置开源识谱算法与乐器谱型转换，支持开源类 GP 播放编谱、导出 GP / MusicXML / MIDI 及专属动态舞台。</p>
            </button>
          </div>
          <div class="osf-welcome-tips">
            <div><b>双声部分离</b> 在谱面页顶栏点击「声部分离 / 旋钮」，可将双声部或双轨并行显示，并独立选择五线谱、六线谱或简谱。</div>
            <div><b>黄色裁剪框</b> 点击谱面页黄色「裁剪」按钮即可四边自由拖拽去留白，并同步到剪辑与导出。</div>
          </div>
          <div class="osf-welcome-foot">
            <label class="osf-wel-noshow"><input type="checkbox" id="osfWelDontShow"> 下次打开不再自动弹出（每次进入顶栏黄色「公告」仍会提醒）</label>
            <button type="button" class="osf-wel-skip" id="osfWelDismiss">知道了，开始使用 →</button>
          </div>
        </div>
      `;
      document.body.append(modal);
      const osStepEl = modal.querySelector('#osfWelOsStep');
      modal.querySelectorAll('[data-wel-os]').forEach((b) => {
        b.onclick = () => {
          installTabKey = b.dataset.welOs;
          modal.querySelectorAll('[data-wel-os]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
          if (osStepEl) osStepEl.innerHTML = guideSteps[installTabKey] || guideSteps.desktop;
        };
      });
      const instBtn = modal.querySelector('#osfWelInstallBtn');
      if (instBtn) {
        instBtn.onclick = async () => {
          if (!deferredInstallPrompt) return;
          try {
            deferredInstallPrompt.prompt();
            const choice = await deferredInstallPrompt.userChoice;
            if (choice?.outcome === 'accepted') deferredInstallPrompt = null;
          } catch (_) {}
          refreshWelcomeInstallState();
        };
      }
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
    refreshWelcomeInstallState();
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
    syncGuideButtonAttention();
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
