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
  let stagePanel = 'layers';
  let activeGame3dTab = 'camera'; // 'camera' | 'flow' | 'notes' | 'fx'
  let activeStageLayerSel = 'game3d';

  const SVG_IC = {
    gear: '<svg class="osf-dl-svg-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.47 3.47l1.13 1.13M11.4 11.4l1.13 1.13M12.53 3.47L11.4 4.6M4.6 11.4l-1.13 1.13"/></svg>',
    metro: '<svg class="osf-dl-svg-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.2 2.2h5.6l2.4 11.6H2.8L5.2 2.2Z"/><path d="M8 11.2 11.6 4.4"/><circle cx="8" cy="11.4" r="1.1" fill="currentColor" stroke="none"/></svg>',
    video: '<svg class="osf-dl-svg-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.8" y="3.6" width="8.8" height="8.8" rx="1.8"/><path d="M10.6 6.7 14.2 4.6v6.8l-3.6-2.1"/></svg>',
    layers: '<svg class="osf-dl-svg-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.2 14 5.5 8 8.8 2 5.5 8 2.2Z"/><path d="M2 8.4 8 11.7 14 8.4"/><path d="M2 11.2 8 14.2 14 11.2"/></svg>',
    game: '<svg class="osf-dl-svg-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.2 2.5h5.6L14 13.5H2L5.2 2.5Z"/><path d="M8 2.5v11M3.8 10.2h8.4M4.8 6.4h6.4"/></svg>',
    rows: '<svg class="osf-dl-svg-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v12M5.4 4.6 8 2l2.6 2.6M5.4 11.4 8 14l2.6-2.6"/><path d="M2.2 8h2.2M11.6 8h2.2"/></svg>',
    check: '<svg class="osf-dl-svg-ic is-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 8.4 6.5 11.7 13 4.6"/></svg>',
    edit: '<svg class="osf-dl-svg-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.1 2.4a1.5 1.5 0 0 1 2.1 2.1L5.7 12l-3.1.8.8-3.1 7.7-7.3Z"/></svg>',
    modeStd: '<svg class="osf-dl-svg-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.2" y="2.8" width="11.6" height="10.4" rx="2"/><path d="M2.2 6.4h11.6"/></svg>',
    modeAdv: '<svg class="osf-dl-svg-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.8" y="3.2" width="12.4" height="9.6" rx="1.8"/><path d="M5.4 3.2v9.6M10.6 3.2v9.6M5.4 8h5.2"/></svg>'
  };

  const UI_SCALE_LS_KEY = 'osf_ui_scale_pct_v1';
  let forcedLandscapeActive = false;
  let uiScalePct = 100;
  let modePopEl = null;
  let advPortraitBannerEl = null;
  let advPortraitDismissed = false;
  let tempoAlertEl = null;
  let globalTempoPopEl = null;
  let dismissedTempoKeys = new Set();
  let tempoTapTracker = null;
  let canvasElJustDragged = false;
  let canvasDragBound = false;
  let pulseTimerId = 0;
  let pulsedElKey = null;

  const OsfViewport = {
    isForcedLandscape() {
      return Boolean(typeof document !== 'undefined' && document.documentElement.classList.contains('osf-force-landscape'));
    },
    getPhysicalSize() {
      if (typeof window === 'undefined') return { w: 1280, h: 720 };
      const vv = window.visualViewport;
      return {
        w: Math.max(1, Math.round(vv ? vv.width : window.innerWidth)),
        h: Math.max(1, Math.round(vv ? vv.height : window.innerHeight))
      };
    },
    getLogicalSize() {
      const { w, h } = OsfViewport.getPhysicalSize();
      return OsfViewport.isForcedLandscape() ? { w: h, h: w } : { w, h };
    },
    getLogicalRect(el) {
      if (!el || typeof el.getBoundingClientRect !== 'function') return { width: 1, height: 1, left: 0, top: 0 };
      const r = el.getBoundingClientRect();
      if (OsfViewport.isForcedLandscape()) {
        const physW = OsfViewport.getPhysicalSize().w;
        return { width: Math.max(1, r.height), height: Math.max(1, r.width), left: r.top, top: physW - r.right, _raw: r };
      }
      return { width: Math.max(1, r.width), height: Math.max(1, r.height), left: r.left, top: r.top, _raw: r };
    },
    mapClientPoint(clientX, clientY, targetEl) {
      const r = targetEl && typeof targetEl.getBoundingClientRect === 'function'
        ? targetEl.getBoundingClientRect()
        : { left: 0, top: 0, right: 1, bottom: 1, width: 1, height: 1 };
      if (OsfViewport.isForcedLandscape()) {
        const width = Math.max(1, r.height);
        const height = Math.max(1, r.width);
        const x = clientY - r.top;
        const y = r.right - clientX;
        return { x, y, nx: x / width, ny: y / height, width, height };
      }
      const width = Math.max(1, r.width);
      const height = Math.max(1, r.height);
      const x = clientX - r.left;
      const y = clientY - r.top;
      return { x, y, nx: x / width, ny: y / height, width, height };
    },
    mapClientDelta(dx, dy) {
      if (OsfViewport.isForcedLandscape()) {
        return { dx: dy, dy: -dx };
      }
      return { dx, dy };
    },
    detectDeviceProfile() {
      const { w, h } = OsfViewport.getPhysicalSize();
      const shortEdge = Math.min(w, h);
      const longEdge = Math.max(w, h);
      const isPortrait = h > w + 20;
      const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
      const maxTouch = typeof navigator !== 'undefined' ? (Number(navigator.maxTouchPoints) || 0) : 0;
      const coarse = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)').matches
        : false;
      const noHover = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: none)').matches
        : false;
      const isIpad = /Macintosh/i.test(ua) && maxTouch > 1;
      const uaMobile = /iPhone|iPod|Android.*Mobile|Windows Phone|Mobile Safari|HarmonyOS/i.test(ua);
      const uaTablet = /iPad|Android(?!.*Mobile)|Tablet/i.test(ua) || isIpad;
      const isTouchMobile = Boolean(uaMobile || (coarse && noHover && maxTouch > 0 && shortEdge <= 540));
      const isTablet = Boolean(!isTouchMobile && (uaTablet || (coarse && maxTouch > 0 && shortEdge <= 1024)));
      const isDesktop = !isTouchMobile && !isTablet;
      const isDesktopNarrow = Boolean(isDesktop && (isPortrait || w < 900));
      const label = isTouchMobile
        ? (isPortrait ? '手机竖屏' : '手机横屏')
        : (isTablet ? (isPortrait ? '平板竖屏' : '平板横屏') : (isPortrait ? '电脑窄窗竖屏' : '电脑横屏'));
      return { isTouchMobile, isTablet, isDesktop, isDesktopNarrow, isPortrait, isLandscape: !isPortrait, shortEdge, longEdge, w, h, label };
    },
    recommendUiScale() {
      const { w, h } = OsfViewport.getPhysicalSize();
      const shortEdge = Math.min(w, h);
      const dpr = (typeof window !== 'undefined' && Number(window.devicePixelRatio)) || 1;
      if (shortEdge < 360) return 85;
      if (shortEdge <= 395 && dpr >= 3) return 92;
      if (shortEdge <= 430) return 95;
      return 100;
    },
    getUiScale: () => uiScalePct,
    applyUiScale(pct, save = true) {
      const { w, h } = OsfViewport.getLogicalSize();
      const maxSafe = Math.min(w, h) < 420 ? 105 : 115;
      const clamped = Math.max(75, Math.min(maxSafe, Math.round(Number(pct) || 100)));
      uiScalePct = clamped;
      if (typeof document !== 'undefined') {
        document.documentElement.style.setProperty('--osf-ui-scale', String((clamped / 100).toFixed(3)));
        document.documentElement.style.fontSize = clamped === 100 ? '' : `${(16 * (clamped / 100)).toFixed(2)}px`;
      }
      if (save) {
        try { localStorage.setItem(UI_SCALE_LS_KEY, String(clamped)); } catch (_) {}
      }
      return clamped;
    }
  };
  globalScope.OsfViewport = OsfViewport;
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
        chordOffsetX: 0,
        chordOffsetY: 0,
        chordScale: 1.0,
        chordOpacity: 1.0,
        hideHeaderChords: false,
        titleOffsetX: 0,
        titleOffsetY: 0,
        titleOpacity: 1.0,
        visibility: {},
        fretScale: 1.0,
        fretOpacity: 1.0,
        fretMinimized: false,
        staffStackGap: 1.0,
        rowOffsets: {},
        barZoomMap: {}
      };
    }
    if (!Number.isFinite(Number(score.stageElements.chordOffsetX))) score.stageElements.chordOffsetX = 0;
    if (!Number.isFinite(Number(score.stageElements.titleOffsetX))) score.stageElements.titleOffsetX = 0;
    if (!Number.isFinite(Number(score.stageElements.titleOffsetY))) score.stageElements.titleOffsetY = 0;
    if (!Number.isFinite(Number(score.stageElements.titleOpacity))) score.stageElements.titleOpacity = 1.0;
    if (!score.stageElements.visibility || typeof score.stageElements.visibility !== 'object') score.stageElements.visibility = {};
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

  function useNotationSource(score) {
    state.renderSource = score.designSource = 'engraved';
    state.vidOverlayKind = score.designOverlay = 'follow_stage';
  }

  function gameVisible(score) {
    const sl = score.stageLayers;
    return !score.matteOnly && !state.renderSource?.startsWith('raw') && Boolean((sl?.customActive && sl.game3d?.on) || (state?.cameraMode === 'standing' && state?.standingInstrumentMode === 'game3d'));
  }

  function enterGame(score) {
    if (score !== getScore()) return;
    if (score.matteOnly) return ScoreDesk.recognize(score,'game');
    if (!hasScoreNotes(score.measures)) return showToast('当前轨道还没有音符，请先写入音符或切换轨道');
    useNotationSource(score);
    const layers = ensureScoreStageLayers(score);
    layers.customActive = false;
    score.designCamera = 'standing';
    score.designStandingInstrument = state.standingInstrumentMode = 'game3d';
    score.designOverlay = 'standing';
    state.vidOverlayKind = 'standing';
    WorkbenchShell.goStep('stage');
    redrawStageNow(score);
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
      if (score.creationTemplate==='ensemble') ScoreTracks.updateBar(score,m);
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
    if (score.creationTemplate==='ensemble') {
      if (!copiedMeasureJson) newBarObj=ScoreTracks.measure(score.tracks,idx+1,score.beatsPerBar);
      else if (newBarObj.voiceStreams?.length!==score.tracks.length) return showToast('复制的小节与当前乐谱轨道不匹配');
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

  function fmtBpm(val) {
    if (typeof formatBpmDisplay === 'function') return formatBpmDisplay(val);
    const n = Math.max(30, Math.min(260, Number(val) || 96));
    const one = Math.round(n * 10) / 10;
    return Math.abs(one - Math.round(one)) < 0.05 ? Math.round(one) : one;
  }

  function syncElementVisibilityToLayout(score, opts = {}) {
    if (!score || typeof state === 'undefined') return;
    const se = ensureStageElements(score);
    const vis = typeof getStageElementVisibility === 'function' ? getStageElementVisibility(score) : {};
    if (window.WindowController && typeof window.WindowController.ensureLayoutConfig === 'function') {
      const lc = window.WindowController.ensureLayoutConfig(score);
      if (lc && lc.modules) {
        if (opts.explicitTitle && lc.modules.titleCaption) {
          lc.modules.titleCaption.visible = Boolean(vis.showTitle && score.title);
          lc.modules.titleCaption.explicit = true;
        }
        if (lc.modules.chordHud) {
          lc.modules.chordHud.visible = Boolean(state.showChordDiagrams && !se.hideHeaderChords && vis.showChordDiagrams !== false);
        }
        if (lc.modules.fretboard) {
          lc.modules.fretboard.visible = Boolean(state.showFretboard && !se.fretMinimized);
        }
        if (lc.modules.tempoTime) {
          lc.modules.tempoTime.visible = vis.showTempoTime !== false;
        }
      }
    }
    if (state.overlayShowFlags) {
      if (opts.explicitTitle) {
        state.overlayShowFlags.songTitle = Boolean(vis.showTitle && score.title);
      }
      state.overlayShowFlags.tempoTime = vis.showTempoTime !== false;
      state.overlayShowFlags.chordName = vis.showChordName !== false;
      state.overlayShowFlags.chordDiagrams = Boolean(state.showChordDiagrams && !se.hideHeaderChords && vis.showChordDiagrams !== false);
    }
    if (state.vidOvBox && opts.syncNeck) {
      state.vidOvBox.neck = Boolean(state.showFretboard && !se.fretMinimized);
    }
  }

  function popoverToStageEl(kind) {
    if (kind === 'meta') return 'title';
    if (kind === 'tempo') return 'tempo';
    if (kind === 'chords') return 'chords';
    if (kind === 'metronome') return 'metronome';
    if (kind === 'fretboard') return 'fretboard';
    return null;
  }

  function pulseToolbarElement(elKey) {
    pulsedElKey = elKey || null;
    if (pulseTimerId) clearTimeout(pulseTimerId);
    if (!directLayerEl || !elKey) return;
    directLayerEl.querySelectorAll('.is-el-pulse').forEach((n) => n.classList.remove('is-el-pulse'));
    const selMap = {
      title: '[data-el="title"]',
      tempo: '[data-el="tempo"]',
      chords: '[data-el="chords"]',
      metronome: '[data-el="metronome"]',
      fretboard: '.is-fret-box, .osf-dl-fret-min-bar',
      game3d: '[data-el="game3d"]'
    };
    const target = directLayerEl.querySelector(selMap[elKey] || `[data-el="${elKey}"]`);
    if (target) {
      target.classList.add('is-el-pulse');
      try { target.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' }); } catch (_) {}
      pulseTimerId = setTimeout(() => {
        target.classList.remove('is-el-pulse');
        pulsedElKey = null;
      }, 1400);
    }
  }

  function setActiveStageElement(elKey) {
    if (typeof state === 'undefined') return;
    const prev = state._activeStageElement || null;
    const next = elKey || null;
    if (prev !== next) {
      state._activeStageElement = next;
      const sc = getScore();
      if (sc && typeof renderFrameDeterministic === 'function') {
        renderFrameDeterministic(state.currentTimeSec || 0);
      }
    }
  }

  function hitTestCanvasElement(cx, cy, opts = {}) {
    const cnv = typeof document !== 'undefined' ? document.getElementById('scoreCanvas') : null;
    const hits = cnv && cnv._stageHitBoxes;
    if (!hits) return null;
    const keys = Array.isArray(opts.onlyKeys) && opts.onlyKeys.length
      ? opts.onlyKeys
      : ['metronome', 'chords', 'tempo', 'title', 'fretboard'];
    const pad = Number(opts.pad ?? 6);
    for (const k of keys) {
      const r = hits[k];
      if (!r || !(r.w > 4 && r.h > 4)) continue;
      if (opts.requireActive && r.active === false) continue;
      if (cx >= r.x - pad && cx <= r.x + r.w + pad && cy >= r.y - pad && cy <= r.y + r.h + pad) {
        return k;
      }
    }
    return null;
  }

  function focusCanvasElement(elKey, opts = {}) {
    if (!elKey) return false;
    const popMap = {
      title: 'meta',
      tempo: 'tempo',
      chords: 'chords',
      metronome: 'metronome',
      fretboard: 'fretboard',
      game3d: 'fretboard'
    };
    const popKind = popMap[elKey];
    if (!popKind) return false;
    if (popKind === 'fretboard') stagePanel = elKey === 'game3d' ? 'game' : 'layers';
    if (elKey === 'game3d') activeStageLayerSel = 'game3d';
    showDirectOverlays = true;
    activePopover = popKind;
    if (typeof state !== 'undefined') {
      state._stageCropEditing = false;
      state._activeStageElement = elKey;
    }
    renderDirectOverlay();
    pulseToolbarElement(elKey);
    const sc = getScore();
    if (sc && typeof renderFrameDeterministic === 'function') {
      renderFrameDeterministic(state.currentTimeSec || 0);
    }
    if (opts.focusInput !== false && knobDockEl) {
      requestAnimationFrame(() => {
        if (elKey === 'title') {
          const inp = knobDockEl.querySelector('#osfDlTitleInp');
          if (inp && !OsfViewport.detectDeviceProfile().isTouchMobile) { inp.focus(); inp.select(); }
        } else if (elKey === 'tempo') {
          const inp = knobDockEl.querySelector('#osfDlTempoBpmInp');
          if (inp && !OsfViewport.detectDeviceProfile().isTouchMobile) { inp.focus(); inp.select(); }
        }
      });
    }
    requestRefitStage();
    return true;
  }

  function initCanvasElementDrag() {
    if (canvasDragBound || typeof document === 'undefined') return;
    const cnv = document.getElementById('scoreCanvas');
    if (!cnv) return;
    canvasDragBound = true;
    let dragEl = null; // 'title' | 'chords' | 'metronome'
    let startClientX = 0;
    let startClientY = 0;
    let startOffX = 0;
    let startOffY = 0;
    let moved = false;
    const clientToCanvas = (clientX, clientY) => {
      if (OsfViewport.isForcedLandscape()) {
        const mp = OsfViewport.mapClientPoint(clientX, clientY, cnv);
        return { cx: mp.nx * cnv.width, cy: mp.ny * cnv.height, w: mp.width, h: mp.height };
      }
      const r = cnv.getBoundingClientRect();
      return {
        cx: (clientX - r.left) * (cnv.width / Math.max(1, r.width)),
        cy: (clientY - r.top) * (cnv.height / Math.max(1, r.height)),
        w: Math.max(1, r.width),
        h: Math.max(1, r.height)
      };
    };
    cnv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (window.WorkbenchShell?.getActiveStep && window.WorkbenchShell.getActiveStep() !== 'stage') return;
      if (typeof state !== 'undefined' && state._stageCropEditing) return;
      const sc = getScore();
      if (!sc) return;
      const pt = clientToCanvas(e.clientX, e.clientY);
      const hit = hitTestCanvasElement(pt.cx, pt.cy, { onlyKeys: ['metronome', 'chords', 'title'], requireActive: true, pad: 4 });
      if (!hit) return;
      const se = ensureStageElements(sc);
      dragEl = hit;
      moved = false;
      startClientX = e.clientX;
      startClientY = e.clientY;
      if (hit === 'title') {
        startOffX = Number(se.titleOffsetX) || 0;
        startOffY = Number(se.titleOffsetY) || 0;
      } else if (hit === 'chords') {
        startOffX = Number(se.chordOffsetX) || 0;
        startOffY = Number(se.chordOffsetY) || 0;
      } else if (hit === 'metronome' && typeof MotionFxEngine !== 'undefined') {
        const mv = MotionFxEngine.ensureScoreMetronomeVisual(sc);
        startOffX = Number(mv.offsetX) || 0;
        startOffY = Number(mv.offsetY) || 0;
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragEl) {
        if (e.target === cnv && (!window.WorkbenchShell?.getActiveStep || window.WorkbenchShell.getActiveStep() === 'stage')) {
          const pt = clientToCanvas(e.clientX, e.clientY);
          const hoverDrag = hitTestCanvasElement(pt.cx, pt.cy, { onlyKeys: ['metronome', 'chords', 'title'], requireActive: true, pad: 4 });
          const hoverClick = hoverDrag || hitTestCanvasElement(pt.cx, pt.cy, { onlyKeys: ['tempo', 'fretboard'], requireActive: true, pad: 4 });
          if (hoverDrag) cnv.style.cursor = 'grab';
          else if (hoverClick) cnv.style.cursor = 'pointer';
          else if (cnv.style.cursor === 'grab' || cnv.style.cursor === 'pointer') cnv.style.cursor = '';
        }
        return;
      }
      const md = OsfViewport.mapClientDelta(e.clientX - startClientX, e.clientY - startClientY);
      if (!moved && Math.hypot(md.dx, md.dy) < 6) return;
      moved = true;
      canvasElJustDragged = true;
      const sc = getScore();
      if (!sc) return;
      const se = ensureStageElements(sc);
      const r = OsfViewport.getLogicalRect(cnv);
      const vs = cnv._currentVirtScale || 1;
      const pxToVirtX = (cnv.width / Math.max(1, r.width)) / Math.max(0.25, vs);
      const pxToVirtY = (cnv.height / Math.max(1, r.height)) / Math.max(0.25, vs);
      if (typeof state !== 'undefined') state._activeStageElement = dragEl;
      if (dragEl === 'title') {
        se.titleOffsetX = Math.max(-220, Math.min(220, Math.round(startOffX + md.dx * pxToVirtX)));
        se.titleOffsetY = Math.max(-60, Math.min(120, Math.round(startOffY + md.dy * pxToVirtY)));
      } else if (dragEl === 'chords') {
        se.chordOffsetX = Math.max(-220, Math.min(220, Math.round(startOffX + md.dx * pxToVirtX)));
        se.chordOffsetY = Math.max(-80, Math.min(120, Math.round(startOffY + md.dy * pxToVirtY)));
      } else if (dragEl === 'metronome' && typeof MotionFxEngine !== 'undefined') {
        const mv = MotionFxEngine.ensureScoreMetronomeVisual(sc);
        const mScale = Math.max(0.65, Math.min(1.7, Number(mv.scale) || 1.0)) * Math.max(0.48, Math.min(1.45, Math.min(cnv.width, cnv.height) / 560));
        const pxX = (cnv.width / Math.max(1, r.width)) / mScale;
        const pxY = (cnv.height / Math.max(1, r.height)) / mScale;
        mv.offsetX = Math.max(-260, Math.min(260, Math.round(startOffX + md.dx * pxX)));
        mv.offsetY = Math.max(-200, Math.min(200, Math.round(startOffY + md.dy * pxY)));
      }
      cnv.style.cursor = 'grabbing';
      redrawStageNow(sc);
    });
    const endElDrag = () => {
      if (!dragEl) return;
      const finishedEl = dragEl;
      const didMove = moved;
      dragEl = null;
      moved = false;
      cnv.style.cursor = '';
      if (didMove) {
        const sc = getScore();
        if (sc) {
          if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(sc);
          focusCanvasElement(finishedEl, { focusInput: false });
        }
        setTimeout(() => { canvasElJustDragged = false; }, 120);
      }
    };
    window.addEventListener('pointerup', endElDrag);
    window.addEventListener('pointercancel', endElDrag);
  }

  function buildTempoPanelInnerHtml(score, prefix = 'osfDlTempo') {
    const baseBpm = fmtBpm(score?.bpm || 96);
    const editBpm = fmtBpm(score?.editBpm || baseBpm);
    const hasSepEdit = Math.abs(editBpm - baseBpm) > 0.05;
    const info = (typeof BgmRuntime !== 'undefined' && typeof BgmRuntime.getTempoComparison === 'function')
      ? BgmRuntime.getTempoComparison(score)
      : null;
    const cmp = info?.comparison || null;
    const srcLabel = info ? (info.source === 'video' ? '视频音轨' : '伴奏 BGM') : '';
    const confPct = cmp ? Math.round((cmp.confidence || 0) * 100) : 0;
    const isMatched = cmp && (cmp.status === 'matched' || cmp.status === 'harmonic_match');
    const isMismatch = cmp && cmp.status === 'mismatch';
    const badgeCls = isMismatch ? 'is-warn' : (isMatched ? 'is-ok' : '');
    const badgeTxt = !cmp
      ? '未载入音视频'
      : (cmp.status === 'matched'
          ? '节拍一致'
          : (cmp.status === 'harmonic_match'
              ? (cmp.harmonicKind === 'double' ? '2× 倍频一致' : '倍频一致')
              : (cmp.status === 'mismatch' ? `偏差 ${cmp.diffBpm > 0 ? '+' : ''}${cmp.diffBpm} BPM` : '节拍不明显')));
    return `
      <div class="osf-tempo-main-row">
        <div class="osf-tempo-input-wrap">
          <button type="button" data-tp-delta="-5">−5</button>
          <button type="button" data-tp-delta="-1">−1</button>
          <button type="button" data-tp-delta="-0.5">−0.5</button>
          <input type="number" id="${prefix}BpmInp" min="30" max="240" step="0.5" value="${baseBpm}" aria-label="曲谱速度 BPM">
          <span class="osf-tempo-unit">BPM</span>
          <button type="button" data-tp-delta="0.5">+0.5</button>
          <button type="button" data-tp-delta="1">+1</button>
          <button type="button" data-tp-delta="5">+5</button>
        </div>
        <div class="osf-tempo-quick-ops">
          <button type="button" data-tp-mul="0.5" title="半速（÷2）">÷2</button>
          <button type="button" data-tp-mul="2" title="倍速（×2）">×2</button>
          <button type="button" id="${prefix}TapBtn">Tap 敲拍</button>
        </div>
      </div>
      ${hasSepEdit ? `
        <div class="osf-tempo-edit-note">
          <span>当前剪辑对轨独立速度：<b>${editBpm} BPM</b>（原谱标注 ${baseBpm} BPM · ${(editBpm / Math.max(1, baseBpm)).toFixed(3)}×）</span>
          <button type="button" id="${prefix}ApplyEditToScore">合并为谱面速度</button>
          <button type="button" id="${prefix}ResetEdit">恢复同步</button>
        </div>
      ` : ''}
      <div class="osf-tempo-detect-card ${badgeCls}">
        <div class="osf-tempo-detect-head">
          <strong>${info ? `${srcLabel}自动测速` : '视频 / 音频自动测速'}</strong>
          <span class="osf-tempo-status-pill ${badgeCls}">${badgeTxt}</span>
        </div>
        ${info && cmp && cmp.normalizedBpm ? `
          <div class="osf-tempo-detect-body">
            <div class="osf-tempo-readout">
              <span>实测归算 <b>${cmp.normalizedBpm} BPM</b>${cmp.factor !== 1 ? ` <small>(原始 ${cmp.rawBpm} BPM)</small>` : ''}</span>
              <small>来源：${esc(String(info.sourceName || '').slice(0, 24))} · 置信度 ${confPct}% · ${esc(cmp.harmonicLabel)}</small>
            </div>
            <div class="osf-tempo-target-box" data-tp-target-group style="margin-top:6px;">
              <label class="osf-tempo-radio">
                <input type="radio" name="${prefix}TpTarget" value="score" checked>
                <span>调整曲谱速度（推荐）</span>
              </label>
              <label class="osf-tempo-radio">
                <input type="radio" name="${prefix}TpTarget" value="edit">
                <span>仅对轨变速（保留标注 BPM）</span>
              </label>
              <label class="osf-tempo-radio">
                <input type="radio" name="${prefix}TpTarget" value="keep">
                <span>保持原速，稍后手动对齐</span>
              </label>
              <p class="osf-dl-subnote" style="margin:3px 0 0;">仅改变曲谱节奏，完整保留视频与曲谱原始长度，不自动偏移起拍或裁剪画面。</p>
            </div>
            <div class="osf-dl-chip-row" style="margin-top:6px;">
              ${isMismatch ? `
                <button type="button" class="osf-dl-btn-accent" data-tp-apply-selected="${cmp.normalizedBpm}">应用所选至 ${cmp.normalizedBpm} BPM</button>
                <button type="button" class="osf-dl-btn-soft" data-tp-apply-edit="${cmp.normalizedBpm}">仅对轨变速 (${cmp.speedRatio.toFixed(2)}×)</button>
              ` : `
                <button type="button" class="osf-dl-btn-soft" data-tp-apply-selected="${cmp.normalizedBpm}">精确套用 ${cmp.normalizedBpm} BPM</button>
              `}
              <button type="button" class="osf-dl-btn-soft" data-tp-align-only="1" title="仅调整曲谱起拍位置，不裁剪视频或谱面（可撤销）">手动首音对齐</button>
              <button type="button" class="osf-dl-btn-mini" id="${prefix}Reanalyze">重新测速</button>
            </div>
            ${cmp.candidates && cmp.candidates.length > 1 ? `
              <div class="osf-dl-chip-row" style="margin-top:5px;">
                <span class="osf-dl-row-cap">候选倍频</span>
                ${cmp.candidates.map((c) => `<button type="button" data-tp-apply-selected="${c.bpm}" aria-pressed="${Math.abs(c.bpm - baseBpm) < 0.2}">${c.bpm} <small>${c.tag}</small></button>`).join('')}
              </div>
            ` : ''}
          </div>
        ` : `
          <div class="osf-tempo-detect-body">
            <p class="osf-dl-subnote" style="margin:0;">${info ? '当前音轨未检出稳定节拍（可能为无声/纯对话/自由散板），可使用上方 Tap 敲拍或手动输入。' : '导入实拍视频或 BGM 伴奏后会自动测速；倍频（如 180 vs 90 BPM）自动判定一致，出现偏差（如 95 vs 90）将主动提醒一键加速对轨。'}</p>
            <div class="osf-dl-chip-row" style="margin-top:6px;">
              ${info ? `<button type="button" class="osf-dl-btn-soft" id="${prefix}Reanalyze">重新测速</button>` : '<button type="button" class="osf-dl-btn-soft" id="' + prefix + 'PickVid">导入视频自动测速</button>'}
            </div>
          </div>
        `}
      </div>
    `;
  }

  function bindTempoPanelEvents(root, score, prefix, onUpdated) {
    if (!root || !score) return;
    const applyBase = (val, msg) => {
      const next = Math.max(30, Math.min(240, fmtBpm(val)));
      if (typeof applyUnifiedScoreBpm === 'function') applyUnifiedScoreBpm(next, msg || '');
      else { score.bpm = next; score.editBpm = next; redrawStageNow(score); }
      if (typeof onUpdated === 'function') onUpdated(next);
    };
    const inp = root.querySelector(`#${prefix}BpmInp`);
    if (inp) {
      inp.onchange = () => applyBase(Number(inp.value) || score.bpm || 96);
      inp.onkeydown = (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          applyBase(Number(inp.value) || score.bpm || 96, `已将速度设为 ${fmtBpm(inp.value)} BPM`);
        }
      };
    }
    root.querySelectorAll('[data-tp-delta]').forEach((b) => {
      b.onclick = () => applyBase((Number(score.bpm) || 96) + Number(b.dataset.tpDelta));
    });
    root.querySelectorAll('[data-tp-mul]').forEach((b) => {
      b.onclick = () => {
        const next = fmtBpm((Number(score.bpm) || 96) * Number(b.dataset.tpMul));
        applyBase(next, `已按 ${Number(b.dataset.tpMul) < 1 ? '半速 ÷2' : '倍速 ×2'} 调整为 ${next} BPM`);
      };
    });
    const tapBtn = root.querySelector(`#${prefix}TapBtn`);
    if (tapBtn) {
      tapBtn.onclick = () => {
        if (!tempoTapTracker && typeof ScoreTimeMap !== 'undefined' && ScoreTimeMap.createTapTempoTracker) {
          tempoTapTracker = ScoreTimeMap.createTapTempoTracker();
        }
        const tapped = tempoTapTracker ? tempoTapTracker.tap() : null;
        if (tapped) {
          applyBase(tapped);
          tapBtn.textContent = `Tap ${tapped}`;
        } else {
          tapBtn.textContent = '继续点拍…';
        }
      };
    }
    root.querySelectorAll('[data-tp-apply-score]').forEach((b) => {
      b.onclick = () => {
        const v = Number(b.dataset.tpApplyScore);
        if (v > 0) applyBase(v, `已将曲谱速度调整为 ${fmtBpm(v)} BPM（保留视频与曲谱完整原长）`);
      };
    });
    root.querySelectorAll('[data-tp-apply-selected]').forEach((b) => {
      b.onclick = () => {
        const v = Number(b.dataset.tpApplySelected);
        const mode = root.querySelector(`input[name="${prefix}TpTarget"]:checked`)?.value || 'score';
        if (mode === 'keep') {
          if (typeof showToast === 'function') showToast('已保持原速，未改动视频与曲谱；可在剪辑页手动对轨');
          if (typeof onUpdated === 'function') onUpdated(score.bpm);
          return;
        }
        if (mode === 'edit') {
          if (v > 0) {
            if (typeof applyVideoSyncEditBpm === 'function') {
              applyVideoSyncEditBpm(v, `已开启对轨变速 ${fmtBpm(v)} BPM（保留原谱标注 ${fmtBpm(score.bpm)} BPM，不裁剪）`);
            } else {
              score.editBpm = fmtBpm(v);
            }
            if (typeof onUpdated === 'function') onUpdated(score.bpm);
          }
          return;
        }
        if (v > 0) applyBase(v, `已调整曲谱速度为 ${fmtBpm(v)} BPM（保留视频与曲谱完整原长，不裁剪）`);
      };
    });
    root.querySelectorAll('[data-tp-align-only]').forEach((b) => {
      b.onclick = () => {
        if (window.TimelineDock && typeof window.TimelineDock.autoAlignFirstNote === 'function') {
          window.TimelineDock.autoAlignFirstNote(score, false);
        }
        window.JianyingTimeline?.refresh?.();
        if (typeof onUpdated === 'function') onUpdated(score.bpm);
      };
    });
    root.querySelectorAll('[data-tp-apply-edit]').forEach((b) => {
      b.onclick = () => {
        const v = Number(b.dataset.tpApplyEdit);
        if (v > 0) {
          if (typeof applyVideoSyncEditBpm === 'function') {
            applyVideoSyncEditBpm(v, `已开启对轨变速 ${fmtBpm(v)} BPM（保留原谱标注 ${fmtBpm(score.bpm)} BPM）`);
          } else {
            score.editBpm = fmtBpm(v);
          }
          if (typeof onUpdated === 'function') onUpdated(score.bpm);
        }
      };
    });
    const applyEditToScore = root.querySelector(`#${prefix}ApplyEditToScore`);
    if (applyEditToScore) {
      applyEditToScore.onclick = () => applyBase(score.editBpm || score.bpm, `已将谱面速度合并为 ${fmtBpm(score.editBpm || score.bpm)} BPM`);
    }
    const resetEdit = root.querySelector(`#${prefix}ResetEdit`);
    if (resetEdit) {
      resetEdit.onclick = () => applyBase(score.bpm, `已恢复对轨速度与谱面一致（${fmtBpm(score.bpm)} BPM）`);
    }
    const reBtn = root.querySelector(`#${prefix}Reanalyze`);
    if (reBtn) {
      reBtn.onclick = () => {
        if (typeof BgmRuntime !== 'undefined' && BgmRuntime.reanalyzeScoreAudio) {
          const res = BgmRuntime.reanalyzeScoreAudio(score);
          if (res?.estimatedBpm && typeof showToast === 'function') {
            showToast(`重新测速完成：检出 ${res.estimatedBpm} BPM（置信度 ${Math.round((res.confidence || 0) * 100)}%）`);
          }
          if (typeof onUpdated === 'function') onUpdated(score.bpm);
        }
      };
    }
    const pickVid = root.querySelector(`#${prefix}PickVid`);
    if (pickVid) {
      pickVid.onclick = () => document.getElementById('fileInputLocalVideo')?.click();
    }
  }

  function refreshTempoAlertBanner(opts = {}) {
    if (typeof document === 'undefined') return;
    const wb = document.getElementById('osfWorkbenchBody');
    const shell = wb?.parentElement || document.body;
    const score = getScore();
    const info = (score && typeof BgmRuntime !== 'undefined' && BgmRuntime.getTempoComparison)
      ? BgmRuntime.getTempoComparison(score)
      : null;
    const activeCmp = info ? (info.hasSeparateEditBpm ? info.editComparison : info.comparison) : null;
    if (!info || !activeCmp || activeCmp.status !== 'mismatch' || !activeCmp.normalizedBpm) {
      if (tempoAlertEl && !tempoAlertEl.hidden) { tempoAlertEl.hidden = true; requestRefitStage(); }
      return;
    }
    const dismissKey = `${score.id}|${info.source}|${info.sourceName}|${activeCmp.rawBpm}|${fmtBpm(info.hasSeparateEditBpm ? info.editBpm : score.bpm)}`;
    if (!opts.force && dismissedTempoKeys.has(dismissKey)) {
      if (tempoAlertEl && !tempoAlertEl.hidden) { tempoAlertEl.hidden = true; requestRefitStage(); }
      return;
    }
    if (!tempoAlertEl) {
      tempoAlertEl = document.createElement('div');
      tempoAlertEl.id = 'osfTempoAlertBar';
      tempoAlertEl.className = 'osf-tempo-alert-bar apple-glass';
      tempoAlertEl.setAttribute('role', 'status');
    }
    if (wb && tempoAlertEl.parentElement !== shell) {
      shell.insertBefore(tempoAlertEl, wb);
    } else if (!wb && !tempoAlertEl.parentElement) {
      shell.append(tempoAlertEl);
    }
    const srcLabel = info.source === 'video' ? '视频音频' : '伴奏 BGM';
    const signStr = activeCmp.diffBpm > 0 ? `+${activeCmp.diffBpm}` : `${activeCmp.diffBpm}`;
    const foldNote = activeCmp.factor !== 1 ? `（原测 ${activeCmp.rawBpm} BPM，已按${activeCmp.factor === 0.5 ? ' ½ ' : '倍频'}归算）` : '';
    const actionVerb = activeCmp.diffBpm > 0 ? '加速' : '放慢';
    tempoAlertEl.innerHTML = `
      <div class="osf-tab-msg">
        <span class="osf-tab-dot" aria-hidden="true"></span>
        <span><strong>${srcLabel}实测 ${activeCmp.normalizedBpm} BPM</strong>${foldNote}，当前谱面 <b>${activeCmp.scoreBpm} BPM</b>（${signStr} BPM · ${activeCmp.speedRatio.toFixed(2)}×）· <em style="font-style:normal;opacity:.82;">默认调整曲谱速度，不裁剪视频与画面</em></span>
      </div>
      <div class="osf-tab-acts">
        <select id="osfTabTargetMode" class="osf-tab-select" aria-label="选择调整对象">
          <option value="score" selected>调整曲谱速度（推荐）</option>
          <option value="edit">仅对轨变速（保留标注 BPM）</option>
          <option value="keep">保持原速，稍后手动对齐</option>
        </select>
        <button type="button" class="osf-tab-btn-primary" id="osfTabApplyScore">${actionVerb}曲谱至 ${activeCmp.normalizedBpm} BPM</button>
        <button type="button" class="osf-tab-btn-soft" id="osfTabOpenPop">调速…</button>
        <button type="button" class="osf-tab-close" id="osfTabDismiss" aria-label="忽略提示">×</button>
      </div>
    `;
    const targetSel = tempoAlertEl.querySelector('#osfTabTargetMode');
    const applyBtn = tempoAlertEl.querySelector('#osfTabApplyScore');
    if (targetSel && applyBtn) {
      targetSel.onchange = () => {
        if (targetSel.value === 'edit') applyBtn.textContent = `对轨变速至 ${activeCmp.normalizedBpm} BPM`;
        else if (targetSel.value === 'keep') applyBtn.textContent = '保持原速';
        else applyBtn.textContent = `${actionVerb}曲谱至 ${activeCmp.normalizedBpm} BPM`;
      };
    }
    tempoAlertEl.querySelector('#osfTabApplyScore').onclick = () => {
      const mode = targetSel ? targetSel.value : 'score';
      if (mode === 'keep') {
        dismissedTempoKeys.add(dismissKey);
        tempoAlertEl.hidden = true;
        requestRefitStage();
        if (typeof showToast === 'function') showToast('已保持原速，视频与曲谱均完整保留原长');
        return;
      }
      if (mode === 'edit') {
        if (typeof applyVideoSyncEditBpm === 'function') {
          applyVideoSyncEditBpm(activeCmp.normalizedBpm, `已开启对轨变速 ${activeCmp.normalizedBpm} BPM（原谱保持 ${fmtBpm(score.bpm)} BPM，不裁剪）`);
        } else {
          score.editBpm = activeCmp.normalizedBpm;
        }
      } else if (typeof applyUnifiedScoreBpm === 'function') {
        applyUnifiedScoreBpm(activeCmp.normalizedBpm, `已调整曲谱速度至 ${activeCmp.normalizedBpm} BPM（不偏移起拍、不裁剪视频）`);
      } else {
        score.bpm = activeCmp.normalizedBpm;
        score.editBpm = activeCmp.normalizedBpm;
      }
      window.JianyingTimeline?.refresh?.();
      if (window.WorkbenchShell?.getActiveStep?.() === 'confirm') window.WorkbenchShell.refresh?.();
      tempoAlertEl.hidden = true;
    };
    tempoAlertEl.querySelector('#osfTabOpenPop').onclick = (e) => openGlobalTempoPopover(e.currentTarget);
    tempoAlertEl.querySelector('#osfTabDismiss').onclick = () => {
      dismissedTempoKeys.add(dismissKey);
      tempoAlertEl.hidden = true;
      requestRefitStage();
    };
    tempoAlertEl.hidden = false;
    requestRefitStage();
  }

  function openGlobalTempoPopover(anchorEl) {
    if (typeof document === 'undefined') return;
    const score = getScore();
    if (!score) return;
    const stepNow = window.WorkbenchShell?.getActiveStep?.();
    if (stepNow === 'stage' && !anchorEl?.closest?.('#osfTempoAlertBar')) {
      focusCanvasElement('tempo');
      return;
    }
    if (!globalTempoPopEl) {
      globalTempoPopEl = document.createElement('div');
      globalTempoPopEl.id = 'osfGlobalTempoPop';
      globalTempoPopEl.className = 'osf-global-tempo-pop apple-glass';
      document.body.append(globalTempoPopEl);
      document.addEventListener('pointerdown', (e) => {
        if (!globalTempoPopEl || globalTempoPopEl.hidden) return;
        if (globalTempoPopEl.contains(e.target)) return;
        if (e.target.closest('#osfLcdBpm, #vidBpmReadout, #osfMobTransportInfo, #osfTabOpenPop, [data-open-tempo]')) return;
        globalTempoPopEl.hidden = true;
      });
    }
    const renderPop = () => {
      const cur = getScore();
      if (!cur) { globalTempoPopEl.hidden = true; return; }
      globalTempoPopEl.innerHTML = `
        <div class="osf-dl-pop-head">
          <strong>速度 BPM 与音视频测速对齐</strong>
          <button type="button" class="osf-dl-close" aria-label="关闭">×</button>
        </div>
        ${buildTempoPanelInnerHtml(cur, 'osfGtTempo')}
      `;
      globalTempoPopEl.querySelector('.osf-dl-close').onclick = () => { globalTempoPopEl.hidden = true; };
      bindTempoPanelEvents(globalTempoPopEl, cur, 'osfGtTempo', () => {
        renderPop();
        if (window.WorkbenchShell?.getActiveStep?.() === 'confirm') {
          window.WorkbenchShell.refresh?.();
        }
      });
    };
    renderPop();
    globalTempoPopEl.hidden = false;
    if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function' && !OsfViewport.isForcedLandscape()) {
      const r = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const popW = Math.min(420, vw - 16);
      const left = Math.max(8, Math.min(vw - popW - 8, r.left + r.width * 0.5 - popW * 0.5));
      const belowY = r.bottom + 8;
      globalTempoPopEl.style.width = `${popW}px`;
      globalTempoPopEl.style.left = `${Math.round(left)}px`;
      if (belowY + 280 <= vh || r.top < 240) {
        globalTempoPopEl.style.top = `${Math.round(Math.min(vh - 220, Math.max(52, belowY)))}px`;
        globalTempoPopEl.style.bottom = 'auto';
      } else {
        globalTempoPopEl.style.top = 'auto';
        globalTempoPopEl.style.bottom = `${Math.round(Math.max(12, vh - r.top + 8))}px`;
      }
      globalTempoPopEl.style.transform = '';
    } else {
      globalTempoPopEl.style.width = 'min(420px, calc(100% - 16px))';
      globalTempoPopEl.style.left = '50%';
      globalTempoPopEl.style.top = '58px';
      globalTempoPopEl.style.bottom = 'auto';
      globalTempoPopEl.style.transform = 'translateX(-50%)';
    }
  }

  function syncAdvPortraitBanner() {
    if (typeof document === 'undefined') return;
    const prof = OsfViewport.detectDeviceProfile();
    const isFL = OsfViewport.isForcedLandscape();
    if (!prof.isPortrait) {
      advPortraitDismissed = false;
      if (advPortraitBannerEl) advPortraitBannerEl.hidden = true;
      return;
    }
    if (appMode !== 'advanced' || isFL || advPortraitDismissed) {
      if (advPortraitBannerEl) advPortraitBannerEl.hidden = true;
      return;
    }
    const wb = document.getElementById('osfWorkbenchBody');
    const shell = wb?.parentElement || document.body;
    if (!advPortraitBannerEl) {
      advPortraitBannerEl = document.createElement('div');
      advPortraitBannerEl.id = 'osfAdvPortraitBanner';
      advPortraitBannerEl.className = 'osf-adv-portrait-banner apple-glass';
    }
    if (wb && advPortraitBannerEl.parentElement !== shell) {
      shell.insertBefore(advPortraitBannerEl, wb);
    } else if (!wb && !advPortraitBannerEl.parentElement) {
      shell.append(advPortraitBannerEl);
    }
    const tipTxt = prof.isTouchMobile
      ? '高级模式推荐横屏使用，当前已按竖屏自然渲染（不强行歪屏）。'
      : (prof.isTablet
          ? '高级模式推荐横屏使用，当前已自动适配竖屏渲染。'
          : '检测到当前为电脑窄窗/竖屏视图，高级模式已自动按竖屏正常渲染；拉宽窗口可获得完整横屏布局。');
    advPortraitBannerEl.innerHTML = `
      <span class="osf-apb-txt">${tipTxt}</span>
      <div class="osf-apb-acts">
        ${prof.isTouchMobile ? '<button type="button" id="osfApbSimLand">模拟横屏</button>' : ''}
        <button type="button" id="osfApbToStd">切回普通</button>
        <button type="button" id="osfApbClose" aria-label="收起提示">×</button>
      </div>
    `;
    const simBtn = advPortraitBannerEl.querySelector('#osfApbSimLand');
    if (simBtn) simBtn.onclick = () => syncForcedLandscapeState(true, { forceVirtual: true });
    advPortraitBannerEl.querySelector('#osfApbToStd').onclick = () => applyAppMode('standard');
    advPortraitBannerEl.querySelector('#osfApbClose').onclick = () => {
      advPortraitDismissed = true;
      advPortraitBannerEl.hidden = true;
      requestRefitStage();
    };
    advPortraitBannerEl.hidden = false;
    requestRefitStage();
  }

  function togglePopover(kind) {
    const prev = activePopover;
    activePopover = activePopover === kind ? null : kind;
    if (typeof state !== 'undefined') {
      state._stageCropEditing = activePopover === 'crop';
      state._activeStageElement = popoverToStageEl(activePopover);
    }
    renderDirectOverlay();
    const sc = getScore();
    if (sc && (prev === 'crop' || activePopover === 'crop' || popoverToStageEl(prev) !== popoverToStageEl(activePopover))) {
      redrawStageNow(sc);
    }
    requestRefitStage();
  }

  function openPopover(kind) {
    if (!kind) return;
    showDirectOverlays = true;
    const prev = activePopover;
    activePopover = kind;
    if (typeof state !== 'undefined') {
      state._stageCropEditing = activePopover === 'crop';
      state._activeStageElement = popoverToStageEl(activePopover);
    }
    renderDirectOverlay();
    const sc = getScore();
    if (sc && (prev === 'crop' || activePopover === 'crop' || popoverToStageEl(prev) !== popoverToStageEl(activePopover))) {
      redrawStageNow(sc);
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
        const mapped = OsfViewport.mapClientDelta(ev.clientX - startX, ev.clientY - startY);
        const dy = -mapped.dy;
        const dx = mapped.dx * 0.45;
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
        const rect = OsfViewport.getLogicalRect(frame);
        const cr = ensureStageCrop(sc);
        const startX = e.clientX;
        const startY = e.clientY;
        const base = { top: cr.top, bottom: cr.bottom, left: cr.left, right: cr.right };
        const onMove = (ev) => {
          const md = OsfViewport.mapClientDelta(ev.clientX - startX, ev.clientY - startY);
          const dxPct = (md.dx / Math.max(40, rect.width)) * 100;
          const dyPct = (md.dy / Math.max(40, rect.height)) * 100;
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
    if (txt) txt.textContent = on ? `裁剪 ${100 - cr.left - cr.right}×${100 - cr.top - cr.bottom}%` : '画面裁剪';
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
        const scoreCnv = document.getElementById('scoreCanvas');
        if (scoreCnv && e.target === scoreCnv && activePopover !== 'crop') {
          const r = scoreCnv.getBoundingClientRect();
          const mp = OsfViewport.isForcedLandscape()
            ? OsfViewport.mapClientPoint(e.clientX, e.clientY, scoreCnv)
            : { nx: (e.clientX - r.left) / Math.max(1, r.width), ny: (e.clientY - r.top) / Math.max(1, r.height) };
          if (hitTestCanvasElement(mp.nx * scoreCnv.width, mp.ny * scoreCnv.height, { requireActive: true })) {
            return;
          }
        }
        const wasCrop = activePopover === 'crop';
        const hadEl = typeof state !== 'undefined' && Boolean(state._activeStageElement);
        activePopover = null;
        if (typeof state !== 'undefined') {
          state._stageCropEditing = false;
          state._activeStageElement = null;
        }
        renderDirectOverlay();
        if (wasCrop || hadEl) {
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
    initCanvasElementDrag();
    directLayerEl.hidden = false;
    ensureStageElements(score);
    const cropCfg = typeof ensureStageCrop === 'function' ? ensureStageCrop(score) : { top: 0, bottom: 0, left: 0, right: 0, fit: true };
    const isCropped = typeof hasActiveStageCrop === 'function' && hasActiveStageCrop(score);
    const splitInfo = (!score.matteOnly && typeof getScoreSplitSources === 'function') ? getScoreSplitSources(score) : null;
    const vsCfg = (!score.matteOnly && typeof ensureVoiceSplitConfig === 'function') ? ensureVoiceSplitConfig(score) : null;
    const isSplitOn = Boolean(!score.matteOnly && typeof isParallelSplitActive === 'function' && isParallelSplitActive(score));
    const voiceModeNow = state?.voiceDisplayMode || (isSplitOn ? (vsCfg?.layout || 'dual_row') : 'merged');
    const canSplitVoices = Boolean((score.creationTemplate==='ensemble' && score.tracks.length>1) || !score.matteOnly && !(score.onlyDrums || score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit'));
    const staffModeNow = state?.staffMode || 'both';

    const se = score.stageElements;
    const mv = (typeof MotionFxEngine !== 'undefined' && MotionFxEngine.ensureScoreMetronomeVisual)
      ? MotionFxEngine.ensureScoreMetronomeVisual(score)
      : { mode: 'off', scale: 1, opacity: 0.92 };
    const mvLayers = (typeof MotionFxEngine !== 'undefined' && MotionFxEngine.resolveMetronomeLayers)
      ? MotionFxEngine.resolveMetronomeLayers(mv)
      : { barlineFlash: mv.barlineFlash, playheadFlash: false, cornerDots: mv.mode === 'corner_dots', pendulum: mv.mode === 'corner_pendulum' || mv.mode === 'both', conducting: mv.mode === 'conducting' };
    const isMetroOn = Boolean(mvLayers.barlineFlash || mvLayers.playheadFlash || mvLayers.cornerDots || mvLayers.pendulum || mvLayers.conducting);
    const sl = (!score.matteOnly && typeof ensureScoreStageLayers === 'function') ? ensureScoreStageLayers(score) : null;
    const isGame3dOn = gameVisible(score);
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
    const elVis = typeof getStageElementVisibility === 'function'
      ? getStageElementVisibility(score)
      : { showTitle: true, showSubtitle: false, showTempoTime: true, showTuning: true, showBarNum: true, showChordName: true, showChordDiagrams: true };
    const hasRealVid = Boolean(typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K);
    const isVidBgOn = Boolean(hasRealVid && state?.stageVideoBackdrop);
    const vidBgOpPct = Math.round(((typeof state !== 'undefined' ? (state.stageVideoOpacity ?? 1) : 1)) * 100);
    const metaTitleText = elVis.showTitle && score.title ? String(score.title).slice(0, 14) : '谱面信息';
    const tempoInfo = (typeof BgmRuntime !== 'undefined' && BgmRuntime.getTempoComparison) ? BgmRuntime.getTempoComparison(score) : null;
    const tempoCmp = tempoInfo ? (tempoInfo.hasSeparateEditBpm ? tempoInfo.editComparison : tempoInfo.comparison) : null;
    const shownBpmVal = fmtBpm(score.bpm || 96);

    let popHtml = '';
    if (activePopover === 'tempo') {
      popHtml = `
        <div class="osf-dl-dock-card" data-pop="tempo">
          <div class="osf-dl-pop-head">
            <div class="osf-dl-pop-title-group">
              <strong>速度 BPM 与音视频测速对齐</strong>
              <span class="osf-dl-meta-tag">${score.beatsPerBar || 4}/${score.beatUnit || 4}</span>
            </div>
            <div class="osf-inline-mini-acts">
              <button type="button" class="osf-dl-btn-mini" id="osfDlTempoVisBtn" aria-pressed="${Boolean(elVis.showTempoTime)}">${elVis.showTempoTime ? '谱面显示：开' : '谱面显示：关'}</button>
              <button type="button" class="osf-dl-close" aria-label="关闭">×</button>
            </div>
          </div>
          ${buildTempoPanelInnerHtml(score, 'osfDlTempo')}
        </div>
      `;
    } else if (activePopover === 'meta') {
      popHtml = `
        <div class="osf-dl-dock-card" data-pop="meta">
          <div class="osf-dl-pop-head"><strong>原地编辑曲谱核心信息</strong><button type="button" class="osf-dl-close" aria-label="关闭">×</button></div>
          <div class="osf-dl-dock-grid">
            <label class="osf-dl-field">
              <span>曲谱名称</span>
              <div class="osf-dl-inline-input">
                <input type="text" id="osfDlTitleInp" value="${esc(score.title || '')}" placeholder="留空或隐藏不显示">
                <button type="button" class="osf-dl-btn-mini" id="osfDlHideTitleBtn" title="${elVis.showTitle ? '在谱面上隐藏曲名' : '在谱面上显示曲名'}">${elVis.showTitle ? '隐藏' : '显示'}</button>
              </div>
            </label>
            <label class="osf-dl-field"><span>副标题 / 编配</span><input type="text" id="osfDlSubInp" value="${esc(score.subtitle || '')}" placeholder="可选"></label>
            <label class="osf-dl-field"><span>速度 BPM</span><input type="number" id="osfDlBpmInp" min="30" max="240" step="0.5" value="${shownBpmVal}"></label>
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
          <div class="osf-dl-chip-row" style="margin-top:8px;">
            <span class="osf-dl-row-cap">元素显隐</span>
            ${[
              { k: 'showTitle', label: '曲名' },
              { k: 'showSubtitle', label: '副标题' },
              { k: 'showTempoTime', label: '速度/拍号' },
              { k: 'showTuning', label: '调弦/Capo' },
              { k: 'showBarNum', label: '小节号' },
              { k: 'showChordName', label: '和弦名' },
              { k: 'showChordDiagrams', label: '和弦图' }
            ].map((it) => `<button type="button" data-dl-elvis="${it.k}" aria-pressed="${Boolean(elVis[it.k])}">${it.label}</button>`).join('')}
          </div>
          ${elVis.showTitle ? `
            <div class="osf-dl-dock-row" style="margin-top:6px;">
              <label class="osf-dl-range"><span>标题水平 X</span><input type="range" id="osfDlTitleX" min="-180" max="180" step="2" value="${Math.round(se.titleOffsetX || 0)}"><b>${Math.round(se.titleOffsetX || 0)}px</b></label>
              <label class="osf-dl-range"><span>标题垂直 Y</span><input type="range" id="osfDlTitleY" min="-48" max="80" step="2" value="${Math.round(se.titleOffsetY || 0)}"><b>${Math.round(se.titleOffsetY || 0)}px</b></label>
              <label class="osf-dl-range"><span>标题透明度</span><input type="range" id="osfDlTitleOp" min="20" max="100" step="5" value="${Math.round((se.titleOpacity ?? 1) * 100)}"><b>${Math.round((se.titleOpacity ?? 1) * 100)}%</b></label>
              <button type="button" class="osf-dl-btn-soft" id="osfDlResetTitlePos">归位</button>
            </div>
          ` : ''}
        </div>
      `;
    } else if (activePopover === 'chords') {
      popHtml = `
        <div class="osf-dl-dock-card" data-pop="chords">
          <div class="osf-dl-pop-head"><strong>和弦图元素精调</strong><button type="button" class="osf-dl-close" aria-label="关闭">×</button></div>
          <div class="osf-dl-dock-row">
            <div class="osf-dl-toggle-row">
              <button type="button" class="osf-dl-btn-accent" id="osfDlChordToggle">${isChordOn ? '熄灭隐藏' : '点亮和弦图'}</button>
              ${score.matteOnly ? '<button type="button" class="osf-dl-btn-soft" id="osfDlChordCropGo">去框选和弦</button>' : ''}
            </div>
            <label class="osf-dl-range"><span>水平位置 X</span><input type="range" id="osfDlChordX" min="-140" max="140" step="2" value="${Math.round(se.chordOffsetX || 0)}"><b>${Math.round(se.chordOffsetX || 0)}px</b></label>
            <label class="osf-dl-range"><span>垂直高度 Y</span><input type="range" id="osfDlChordY" min="-60" max="60" step="2" value="${Math.round(se.chordOffsetY || 0)}"><b>${Math.round(se.chordOffsetY || 0)}px</b></label>
            <label class="osf-dl-range"><span>缩放</span><input type="range" id="osfDlChordSc" min="65" max="150" step="5" value="${Math.round((se.chordScale || 1) * 100)}"><b>${Math.round((se.chordScale || 1) * 100)}%</b></label>
            <label class="osf-dl-range"><span>透明度</span><input type="range" id="osfDlChordOp" min="20" max="100" step="5" value="${Math.round((se.chordOpacity ?? 1) * 100)}"><b>${Math.round((se.chordOpacity ?? 1) * 100)}%</b></label>
            <button type="button" class="osf-dl-btn-soft" id="osfDlResetChordPos">归位</button>
          </div>
        </div>
      `;
    } else if (activePopover === 'metronome') {
      const soundOn = typeof state === 'undefined' || state.metronomeEnabled !== false;
      const metroTone = typeof state !== 'undefined' && state.metroTone === 'sine' ? 'sine' : 'wood';
      const metroVol = typeof state !== 'undefined' ? (state.metroVolume ?? 0.85) : 0.85;
      const cornerNow = mv.corner || 'top-right';
      popHtml = `
        <div class="osf-dl-dock-card" data-pop="metronome">
          <div class="osf-dl-pop-head">
            <div class="osf-dl-pop-title-group">
              <strong>节拍器（多选叠加 · 配色 · 试听）</strong>
              <span class="osf-dl-meta-tag">${Math.round(score.bpm || 96)} BPM · ${score.beatsPerBar || 4}/${score.beatUnit || 4}</span>
            </div>
            <button type="button" class="osf-dl-close" aria-label="关闭">×</button>
          </div>
          <div class="osf-dl-chip-row">
            <span class="osf-dl-row-cap">声音</span>
            <button type="button" id="osfDlMvSound" aria-pressed="${soundOn}">${soundOn ? '节拍声：开' : '节拍声：静音'}</button>
            <button type="button" id="osfDlMvTone" title="切换节拍器音色">${metroTone === 'sine' ? '电子 Click' : '木鱼强拍'}</button>
            <button type="button" class="osf-dl-btn-soft" id="osfDlMvTest">试听两拍</button>
            <label class="osf-dl-range" style="margin-left:auto;"><span>音量</span><input type="range" id="osfDlMvAudioVol" min="10" max="140" step="5" value="${Math.round(metroVol * 100)}"><b>${Math.round(metroVol * 100)}%</b></label>
          </div>
          <div class="osf-dl-chip-row" style="margin-top:6px;">
            <span class="osf-dl-row-cap">多选叠加</span>
            ${[
              { k: 'barlineFlash', label: '小节线闪烁' },
              { k: 'playheadFlash', label: '指针闪烁' },
              { k: 'cornerDots', label: '电子节拍灯' },
              { k: 'pendulum', label: '机械摆锤' },
              { k: 'conducting', label: '指挥拍轨迹' }
            ].map((it) => `<button type="button" data-dl-mvlayer="${it.k}" aria-pressed="${Boolean(mvLayers[it.k])}">${mvLayers[it.k] ? SVG_IC.check : ''}<span>${it.label}</span></button>`).join('')}
            <button type="button" class="osf-dl-btn-soft" data-dl-mv="off">全部关闭</button>
          </div>
          <div class="osf-dl-chip-row" style="margin-top:6px;">
            <span class="osf-dl-row-cap">停靠角</span>
            ${[
              ['top-left', '左上'],
              ['top-right', '右上'],
              ['bottom-left', '左下'],
              ['bottom-right', '右下']
            ].map(([ck, cl]) => `<button type="button" data-dl-mvcorner="${ck}" aria-pressed="${cornerNow === ck}">${cl}</button>`).join('')}
            <span class="osf-dl-row-cap" style="margin-left:8px;">配色</span>
            <label class="osf-dl-color-mini"><span>强拍</span><input type="color" data-dl-mvcol="strongColor" value="${mv.strongColor || '#FF3B30'}"></label>
            <label class="osf-dl-color-mini"><span>弱拍</span><input type="color" data-dl-mvcol="weakColor" value="${mv.weakColor || '#0071E3'}"></label>
            <label class="osf-dl-color-mini"><span>小节线</span><input type="color" data-dl-mvcol="barlineColor" value="${mv.barlineColor || '#FF3B30'}"></label>
            <label class="osf-dl-color-mini"><span>指针</span><input type="color" data-dl-mvcol="playheadColor" value="${mv.playheadColor || '#0071E3'}"></label>
            <button type="button" class="osf-dl-btn-mini" id="osfDlMvResetCol">默认色</button>
          </div>
          <div class="osf-dl-dock-row">
            <label class="osf-dl-range"><span>尺寸</span><input type="range" id="osfDlMvSc" min="65" max="155" step="5" value="${Math.round((mv.scale || 1) * 100)}"><b>${Math.round((mv.scale || 1) * 100)}%</b></label>
            <label class="osf-dl-range"><span>透明度</span><input type="range" id="osfDlMvOp" min="25" max="100" step="5" value="${Math.round((mv.opacity ?? 0.92) * 100)}"><b>${Math.round((mv.opacity ?? 0.92) * 100)}%</b></label>
            <label class="osf-dl-range"><span>水平 X</span><input type="range" id="osfDlMvX" min="-260" max="260" step="4" value="${Math.round(mv.offsetX || 0)}"><b>${Math.round(mv.offsetX || 0)}px</b></label>
            <label class="osf-dl-range"><span>垂直 Y</span><input type="range" id="osfDlMvY" min="-200" max="200" step="4" value="${Math.round(mv.offsetY || 0)}"><b>${Math.round(mv.offsetY || 0)}px</b></label>
            <button type="button" class="osf-dl-btn-soft" id="osfDlMvResetPos">归位</button>
          </div>
        </div>
      `;
    } else if (activePopover === 'videobg') {
      popHtml = `
        <div class="osf-dl-dock-card" data-pop="videobg">
          <div class="osf-dl-pop-head">
            <div class="osf-dl-pop-title-group">
              <strong>实时视频叠加预览</strong>
              <span class="osf-dl-meta-tag">${hasRealVid ? (isVidBgOn ? '已叠加实拍' : '已载入 · 未开启') : '未导入视频'}</span>
            </div>
            <button type="button" class="osf-dl-close" aria-label="关闭">×</button>
          </div>
          <div class="osf-dl-dock-row">
            ${hasRealVid ? `
              <button type="button" class="osf-dl-btn-accent" id="osfDlVidBgToggle">${isVidBgOn ? '关闭视频叠加' : '开启视频叠加'}</button>
              <label class="osf-dl-range"><span>视频亮度/不透明</span><input type="range" id="osfDlVidBgOp" min="15" max="100" step="5" value="${vidBgOpPct}"><b>${vidBgOpPct}%</b></label>
              <button type="button" class="osf-dl-btn-soft" id="osfDlVidBgPick">更换视频</button>
              <button type="button" class="osf-dl-btn-soft" id="osfDlVidBgGoSync">去剪辑台调模糊/对拍</button>
            ` : `
              <button type="button" class="osf-dl-btn-accent" id="osfDlVidBgPick">导入实拍视频并叠加</button>
              <span class="osf-dl-subnote" style="margin:0;">导入后可直接在谱面页对照实拍播放，边看边调和弦图、墨色与动效。</span>
            `}
          </div>
        </div>
      `;
    } else if (activePopover === 'fretboard') {
      const dv = ensureScoreDrumVisual(score);
      const slCur = sl || { layout: 'stack', customActive: false, notation: { on: true, heightPct: 58, scale: 1, opacity: 1, offsetY: 0 }, miniFret: { on: Boolean(state?.showFretboard), heightPct: 18, scale: 1, opacity: 1, offsetY: 0 }, standingDual: { on: false, heightPct: 42, scale: 1, opacity: 1, offsetY: 0 }, pianoWaterfall: { on: false, heightPct: 42, scale: 1, opacity: 1, offsetY: 0 }, drumStage: { on: false, heightPct: 46, scale: 1, opacity: 1, offsetY: 0 }, game3d: { on: false, heightPct: 46, scale: 1, opacity: 1, offsetY: 0 } };
      const layerDefs = [
        { k: 'notation', label: '平面曲谱', on: slCur.customActive ? slCur.notation.on : !isStanding },
        ...(!drumTrack ? [{ k: 'miniFret', label: '底部指板', on: slCur.customActive ? slCur.miniFret.on : (!isStanding && isFretOn) }] : []),
        ...(!drumTrack ? [{ k: 'standingDual', label: '立式双卡', on: slCur.customActive ? slCur.standingDual.on : (standingMode === 'guitar_grid') }] : []),
        { k: 'pianoWaterfall', label: '钢琴瀑布流', on: slCur.customActive ? slCur.pianoWaterfall.on : (isStanding && state?.standingInstrumentMode === 'piano_waterfall') },
        { k: 'drumStage', label: '矢量鼓组', on: slCur.customActive ? slCur.drumStage.on : drumStage },
        { k: 'game3d', label: '3D 游戏模式', on: isGame3dOn }
      ];
      if (!layerDefs.some((d) => d.k === activeStageLayerSel)) activeStageLayerSel = layerDefs[0].k;
      const selLayerObj = slCur[activeStageLayerSel] || { heightPct: 45, scale: 1, opacity: 1, offsetY: 0 };
      const g3 = typeof ensureScoreGame3DConfig === 'function' ? ensureScoreGame3DConfig(score) : null;
      const showG3Panel = g3 && stagePanel === 'game';
      const flatView = g3?.projection === 'flat';
      let g3Html = '';
      if (showG3Panel) {
        const modeEntries = Object.entries(typeof GAME3D_MODES !== 'undefined' ? GAME3D_MODES : { highway_3d: '3D 经典公路', rocksmith_neck: '3D 把位指板', curved_tunnel: '3D 弧面星环', side_ribbon_3d: '3D 侧飞弹幕' });
        const presetEntries = Object.entries(typeof GAME3D_PRESETS !== 'undefined' ? GAME3D_PRESETS : {});
        const palEntries = Object.values(typeof GAME3D_PALETTES !== 'undefined' ? GAME3D_PALETTES : {});
        let tabBody = '';
        if (activeGame3dTab === 'camera') {
          tabBody = `
            <div class="osf-dl-dock-row">
              ${flatView ? '' : `
              <label class="osf-dl-range"><span>俯仰角</span><input type="range" data-g3-num="pitch" data-unit="°" min="0" max="88" step="1" value="${Math.round(g3.pitch)}"><b>${Math.round(g3.pitch)}°</b></label>
              <label class="osf-dl-range"><span>纵深强度</span><input type="range" data-g3-pct="fov" min="45" max="185" step="5" value="${Math.round(g3.fov * 100)}"><b>${Math.round(g3.fov * 100)}%</b></label>
              `}
              <label class="osf-dl-range"><span>轨宽</span><input type="range" data-g3-pct="trackWidth" min="42" max="98" step="2" value="${Math.round(g3.trackWidth * 100)}"><b>${Math.round(g3.trackWidth * 100)}%</b></label>
              <label class="osf-dl-range"><span>判定线</span><input type="range" data-g3-num="hitLinePct" data-unit="%" min="58" max="90" step="1" value="${Math.round(g3.hitLinePct)}"><b>${Math.round(g3.hitLinePct)}%</b></label>
              <label class="osf-dl-range"><span>水平偏移</span><input type="range" data-g3-pct="vpX" min="-35" max="35" step="1" value="${Math.round(g3.vpX * 100)}"><b>${Math.round(g3.vpX * 100)}%</b></label>
              <label class="osf-dl-range"><span>垂直偏移</span><input type="range" data-g3-pct="vpY" min="-25" max="35" step="1" value="${Math.round(g3.vpY * 100)}"><b>${Math.round(g3.vpY * 100)}%</b></label>
              ${!flatView && g3.mode === 'curved_tunnel' ? `<label class="osf-dl-range"><span>弧面曲率</span><input type="range" data-g3-num="curvature" data-unit="" min="-100" max="100" step="4" value="${Math.round(g3.curvature)}"><b>${Math.round(g3.curvature)}</b></label>` : ''}
            </div>
            <div class="osf-dl-chip-row" style="margin-top:4px;">
              <button type="button" data-g3-bool="leftHanded" aria-pressed="${g3.leftHanded}">左手镜像</button>
              <button type="button" data-g3-bool="flipStrings" aria-pressed="${g3.flipStrings}">弦序翻转 (1-6)</button>
            </div>
          `;
        } else if (activeGame3dTab === 'flow') {
          tabBody = `
            <div class="osf-dl-dock-row">
              <label class="osf-dl-range"><span>基础拍数</span><input type="range" data-g3-float="lookaheadBeats" data-unit="拍" min="1.5" max="12" step="0.5" value="${g3.lookaheadBeats}"><b>${g3.lookaheadBeats.toFixed(1)}拍</b></label>
              <label class="osf-dl-range"><span>网格透明</span><input type="range" data-g3-pct="gridOpacity" min="0" max="100" step="5" value="${Math.round(g3.gridOpacity * 100)}"><b>${Math.round(g3.gridOpacity * 100)}%</b></label>
            </div>
            <div class="osf-dl-chip-row" style="margin-top:4px;">
              ${flatView ? '' : `
              <span class="osf-dl-row-cap">速度曲线</span>
              ${[['perspective', '透视'], ['linear', '匀速'], ['accel', '加速']].map(([k, l]) => `<button type="button" data-g3-set="speedCurve:${k}" aria-pressed="${g3.speedCurve === k}">${l}</button>`).join('')}
              `}
              <span class="osf-dl-row-cap" style="margin-left:6px;">细分</span>
              ${[['off', '关'], ['bar', '小节'], ['4th', '4分'], ['8th', '8分'], ['16th', '16分'], ['triplet', '三连']].map(([k, l]) => `<button type="button" data-g3-set="gridSubdiv:${k}" aria-pressed="${g3.gridSubdiv === k}">${l}</button>`).join('')}
            </div>
            <div class="osf-dl-chip-row" style="margin-top:4px;">
              <span class="osf-dl-row-cap">弦头标注</span>
              ${[['off', '隐藏'], ['num', '1~6弦'], ['note', '音名'], ['both', '弦+音']].map(([k, l]) => `<button type="button" data-g3-set="stringLabelMode:${k}" aria-pressed="${g3.stringLabelMode === k}">${l}</button>`).join('')}
              ${g3.mode === 'rocksmith_neck' ? `
                <span class="osf-dl-row-cap" style="margin-left:6px;">把位窗</span>
                <button type="button" data-g3-set="neckFollowMode:auto" aria-pressed="${g3.neckFollowMode === 'auto'}">自动跟随</button>
                <button type="button" data-g3-set="neckFollowMode:lock" aria-pressed="${g3.neckFollowMode === 'lock'}">锁定</button>
              ` : ''}
            </div>
            ${g3.mode === 'rocksmith_neck' ? `
              <div class="osf-dl-dock-row" style="margin-top:4px;">
                ${g3.neckFollowMode === 'lock' ? `<label class="osf-dl-range"><span>起始品</span><input type="range" data-g3-num="neckLockFret" data-unit="品" min="1" max="18" step="1" value="${g3.neckLockFret}"><b>${g3.neckLockFret}品</b></label>` : ''}
                <label class="osf-dl-range"><span>显示跨度</span><input type="range" data-g3-num="neckSpan" data-unit="品" min="4" max="12" step="1" value="${g3.neckSpan}"><b>${g3.neckSpan}品</b></label>
              </div>
            ` : ''}
          `;
        } else if (activeGame3dTab === 'notes') {
          tabBody = `
            <div class="osf-dl-chip-row">
              <span class="osf-dl-row-cap">造型</span>
              ${[['capsule', '胶囊'], ['gem', '宝石'], ['flat', '扁条'], ['disc', '圆碟']].map(([k, l]) => `<button type="button" data-g3-set="noteShape:${k}" aria-pressed="${g3.noteShape === k}">${l}</button>`).join('')}
              <span class="osf-dl-row-cap" style="margin-left:6px;">字标</span>
              ${[['fret', '品格'], ['jianpu', '简谱'], ['note', '音名'], ['off', '无']].map(([k, l]) => `<button type="button" data-g3-set="noteLabel:${k}" aria-pressed="${g3.noteLabel === k}">${l}</button>`).join('')}
              <span class="osf-dl-row-cap" style="margin-left:6px;">分色</span>
              ${[['string', '按弦'], ['voice', '按声部'], ['mono', '单色']].map(([k, l]) => `<button type="button" data-g3-set="colorBy:${k}" aria-pressed="${g3.colorBy === k}">${l}</button>`).join('')}
            </div>
            <div class="osf-dl-dock-row" style="margin-top:4px;">
              <label class="osf-dl-range"><span>音符尺寸</span><input type="range" data-g3-pct="noteSize" min="60" max="150" step="5" value="${Math.round(g3.noteSize * 100)}"><b>${Math.round(g3.noteSize * 100)}%</b></label>
            </div>
            <div class="osf-dl-chip-row" style="margin-top:4px;">
              <span class="osf-dl-row-cap">技巧标记</span>
              ${[
                ['showSustain', '延音尾条'], ['showSlide', '滑音'], ['showHammerPull', '击勾 H/P'],
                ['showBend', '推弦'], ['showMute', '闷音 X'], ['showHarmonic', '泛音'], ['showTie', '连音']
              ].map(([k, l]) => `<button type="button" data-g3-bool="${k}" aria-pressed="${Boolean(g3[k])}">${l}</button>`).join('')}
            </div>
          `;
        } else {
          const curPalCols = (typeof GAME3D_PALETTES !== 'undefined' && GAME3D_PALETTES[g3.palette]?.colors) || ['#0071E3', '#0EA5E9', '#10B981', '#F59E0B', '#F97316', '#EF4444'];
          tabBody = `
            <div class="osf-dl-chip-row">
              <span class="osf-dl-row-cap">配色</span>
              ${palEntries.map((p) => `<button type="button" data-g3-set="palette:${p.id}" aria-pressed="${g3.palette === p.id}">${p.label}</button>`).join('')}
              <span class="osf-dl-row-cap" style="margin-left:6px;">底板</span>
              ${[['transparent', '透明'], ['frosted', '磨砂'], ['dark', '深暗']].map(([k, l]) => `<button type="button" data-g3-set="plateStyle:${k}" aria-pressed="${g3.plateStyle === k}">${l}</button>`).join('')}
            </div>
            <div class="osf-dl-chip-row" style="margin-top:4px;">
              <span class="osf-dl-row-cap">逐弦取色</span>
              ${[0, 1, 2, 3, 4, 5].map((si) => `<input type="color" class="osf-g3-strcol" data-g3-strcol="${si}" value="${/^#[0-9a-f]{6}$/i.test(g3.customColors?.[si] || '') ? g3.customColors[si] : curPalCols[si]}" title="第 ${si + 1} 轨颜色">`).join('')}
              <button type="button" class="osf-dl-btn-mini" id="osfG3ClearCols">恢复色板</button>
            </div>
            <div class="osf-dl-dock-row" style="margin-top:4px;">
              <label class="osf-dl-range"><span>底板透明</span><input type="range" data-g3-pct="plateOpacity" min="0" max="100" step="5" value="${Math.round(g3.plateOpacity * 100)}"><b>${Math.round(g3.plateOpacity * 100)}%</b></label>
              <label class="osf-dl-range"><span>远端雾化</span><input type="range" data-g3-pct="farFog" min="0" max="100" step="5" value="${Math.round(g3.farFog * 100)}"><b>${Math.round(g3.farFog * 100)}%</b></label>
              <label class="osf-dl-range"><span>重拍微震</span><input type="range" data-g3-pct="downbeatShake" min="0" max="100" step="5" value="${Math.round(g3.downbeatShake * 100)}"><b>${Math.round(g3.downbeatShake * 100)}%</b></label>
            </div>
            <div class="osf-dl-chip-row" style="margin-top:4px;">
              <span class="osf-dl-row-cap">击中反馈</span>
              ${[['ring', '光环'], ['vibrate', '弦振'], ['flash', '闪光'], ['bounce', '弹跳'], ['spark', '火花']].map(([fk, fl]) => `<button type="button" data-g3-fx="${fk}" aria-pressed="${Boolean(g3.hitFx?.[fk])}">${fl}</button>`).join('')}
            </div>
          `;
        }
        g3Html = `
          <div class="osf-g3-panel">
            <div class="osf-dl-chip-row osf-game-camera">
              <select class="osf-dl-mini-sel" aria-label="游戏模式" data-game-mode>${modeEntries.map(([k,l])=>`<option value="${k}" ${g3.mode===k?'selected':''}>${l}</option>`).join('')}</select>
              ${[['depth','纵深'],['flat','纯平面']].map(([k,l])=>`<button type="button" data-g3-set="projection:${k}" aria-pressed="${g3.projection===k}">${l}</button>`).join('')}
              <button type="button" data-game-center>回正</button>
            </div>
            <label class="osf-dl-range osf-game-rate"><span>视觉流速</span><input type="range" data-g3-pct="scrollRate" min="25" max="200" step="5" value="${Math.round(g3.scrollRate*100)}"><b>${Math.round(g3.scrollRate*100)}%</b></label>
            <div class="osf-game-guide"><span data-game-window>提前 ${(g3.lookaheadBeats/g3.scrollRate).toFixed(1)} 拍</span> · 音乐速度和落点不变</div>
            <div class="osf-dl-chip-row" style="margin-top:4px;">
              <span class="osf-dl-row-cap">快捷预设</span>
              ${presetEntries.map(([pk, pv]) => `<button type="button" data-g3-preset="${pk}" aria-pressed="${g3.preset === pk}">${pv.label}</button>`).join('')}
              <button type="button" class="osf-dl-btn-mini" id="osfG3Reset">恢复默认</button>
            </div>
            <div class="osf-g3-tabs">
              ${[['camera', '视角纵深'], ['flow', '流速网格'], ['notes', '音符技巧'], ['fx', '配色打击']].map(([tk, tl]) => `<button type="button" data-g3-tab="${tk}" aria-pressed="${activeGame3dTab === tk}">${tl}</button>`).join('')}
            </div>
            ${tabBody}
          </div>
        `;
      }
      popHtml = `
        <div class="osf-dl-dock-card is-stage-layers-card" data-pop="fretboard">
          <div class="osf-dl-chip-row osf-stage-switch">
            <button type="button" data-stage-view="layers" aria-pressed="${stagePanel==='layers'}">叠加舞台</button>
            <button type="button" data-stage-view="game" aria-pressed="${showG3Panel}">游戏设置</button>
            <button type="button" data-stage-view="ink" aria-pressed="${stagePanel==='ink'}">笔触材质</button>
            ${showG3Panel ? `<button type="button" data-sl-toggle="game3d" aria-pressed="${isGame3dOn}">${isGame3dOn ? '已叠加' : '开启游戏'}</button>` : ''}
            <button type="button" class="osf-dl-close" aria-label="关闭">×</button>
          </div>
          <div class="osf-stage-settings">
          ${stagePanel==='ink' ? StageInk.controls(score) : showG3Panel ? g3Html : `
          <div class="osf-dl-pop-head">
            <strong>图层布局</strong>
            <div class="osf-dl-head-acts">
              <button type="button" class="osf-dl-btn-mini" data-sl-layout="stack" aria-pressed="${slCur.layout !== 'pip'}">上下堆叠</button>
              <button type="button" class="osf-dl-btn-mini" data-sl-layout="pip" aria-pressed="${slCur.layout === 'pip'}">画中画</button>

            </div>
          </div>
          <div class="osf-dl-chip-row">
            <span class="osf-dl-row-cap">多选图层</span>
            ${layerDefs.map((ld) => `<button type="button" data-sl-toggle="${ld.k}" class="${activeStageLayerSel === ld.k ? 'is-layer-focus' : ''}" aria-pressed="${Boolean(ld.on)}">${ld.on ? SVG_IC.check : ''}<span>${ld.label}</span></button>`).join('')}
          </div>
          <div class="osf-dl-chip-row" style="margin-top:4px;">
            <span class="osf-dl-row-cap">快速组合</span>
            <button type="button" data-dl-stage="off">纯平面谱</button>
            ${!drumTrack ? `<button type="button" data-dl-stage="page_fret">谱面＋底指板</button>` : ''}
            ${!drumTrack ? `<button type="button" data-dl-stage="guitar_grid">纯立式双卡</button>` : ''}
            <button type="button" data-dl-stage="score_plus_g3">谱面＋3D游戏</button>
            <button type="button" data-dl-stage="game3d">纯3D游戏舞台</button>
            ${Object.entries(drumStageModes).map(([id, label]) => `<button type="button" data-dl-stage="${id}" aria-pressed="${!slCur.customActive && standingMode === id}">${label}</button>`).join('')}
            ${!drumTrack ? `<button type="button" data-dl-stage="minimize" aria-pressed="${isFretMin}">收起指板</button>` : ''}
          </div>
          ${slCur.customActive ? `
            <div class="osf-dl-dock-row" style="margin-top:6px;">
              <span class="osf-dl-row-cap">精调层</span>
              <select id="osfSlSel" class="osf-dl-mini-sel">${layerDefs.map((ld) => `<option value="${ld.k}" ${ld.k === activeStageLayerSel ? 'selected' : ''}>${ld.label}${ld.on ? ' (开)' : ''}</option>`).join('')}</select>
              <label class="osf-dl-range"><span>高度</span><input type="range" id="osfSlH" min="16" max="82" step="2" value="${Math.round(selLayerObj.heightPct || 45)}"><b>${Math.round(selLayerObj.heightPct || 45)}%</b></label>
              <label class="osf-dl-range"><span>缩放</span><input type="range" id="osfSlSc" min="60" max="150" step="5" value="${Math.round((selLayerObj.scale || 1) * 100)}"><b>${Math.round((selLayerObj.scale || 1) * 100)}%</b></label>
              <label class="osf-dl-range"><span>透明</span><input type="range" id="osfSlOp" min="20" max="100" step="5" value="${Math.round((selLayerObj.opacity ?? 1) * 100)}"><b>${Math.round((selLayerObj.opacity ?? 1) * 100)}%</b></label>
              <label class="osf-dl-range"><span>偏移 Y</span><input type="range" id="osfSlY" min="-60" max="60" step="2" value="${Math.round(selLayerObj.offsetY || 0)}"><b>${Math.round(selLayerObj.offsetY || 0)}px</b></label>
            </div>
          ` : `
            <div class="osf-dl-dock-row" style="margin-top:6px;">
            ${drumStage ? `
              <label class="osf-dl-range"><span>${standingMode === 'drum_lanes' ? '落点大小' : '鼓组大小'}</span><input type="range" id="osfDlDrumScale" min="55" max="125" step="5" value="${Math.round(dv.scale * 100)}"><b>${Math.round(dv.scale * 100)}%</b></label>
              <label class="osf-dl-range"><span>舞台不透明度</span><input type="range" id="osfDlDrumOpacity" min="25" max="100" step="5" value="${Math.round(dv.opacity * 100)}"><b>${Math.round(dv.opacity * 100)}%</b></label>` : !drumTrack ? `
              <label class="osf-dl-range"><span>指板缩放</span><input type="range" id="osfDlFretSc" min="70" max="155" step="5" value="${Math.round((se.fretScale || 1) * 100)}"><b>${Math.round((se.fretScale || 1) * 100)}%</b></label>
              <label class="osf-dl-range"><span>指板透明度</span><input type="range" id="osfDlFretOp" min="25" max="100" step="5" value="${Math.round((se.fretOpacity ?? 1) * 100)}"><b>${Math.round((se.fretOpacity ?? 1) * 100)}%</b></label>` : ''}
            </div>
          `}
          `}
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
          ${score.matteOnly ? '' : `<div class="osf-dl-chip-row"><button type="button" data-ink-open>笔触材质 · ${StageInk.label(score)}</button>${StageInk.active(score) ? '<span class="osf-dl-row-cap">切回原彩可使用下方谱色</span>' : ''}</div>`}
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
              { id: 'merged', label: score.creationTemplate==='ensemble'?'按轨排版':'合并单行' },
              { id: 'dual_row', label: '上下双行并行' },
              { id: 'side_by_side', label: '左右对照' },
              { id: 'v1_only', label: '仅看上行' },
              { id: 'v2_only', label: '仅看下行' }
            ].map((it) => `<button type="button" data-dl-vmode="${it.id}" aria-pressed="${voiceModeNow === it.id}">${it.label}</button>`).join('')}
          </div>
          <div class="osf-dl-chip-row">
            ${score.creationTemplate==='ensemble'?`<span class="osf-dl-row-cap">演示轨道</span>
              ${[{id:'',name:'总谱'},...score.tracks].map(t=>`<button type="button" data-written-track="${esc(t.id)}" aria-pressed="${(score.activeTrackId||'')===t.id}">${esc(t.name)}</button>`).join('')}</div><div class="osf-dl-chip-row">`:''}
            <span class="osf-dl-row-cap">${score.creationTemplate==='ensemble'?esc(ScoreTracks.leadTrack(score).name):'全局谱型'}</span>
            ${globalNotationChips.map((it) => `<button type="button" data-dl-gstaff="${it.id}" aria-pressed="${staffModeNow === it.id}">${it.label}</button>`).join('')}
          </div>
          <div class="osf-voice-lanes-grid">
            <div class="osf-voice-lane-box is-lane-a">
              <div class="osf-voice-lane-head">
                <span><i class="osf-lane-dot is-a"></i>${isSide ? '左侧 · 声部 A' : '上行 · 声部 A'}</span>
                <button type="button" class="osf-lane-mute" data-dl-vmute="laneA" aria-pressed="${vsCfg.laneA.muted}">${vsCfg.laneA.muted ? '已静音' : '发声中'}</button>
              </div>
              <div class="osf-voice-lane-sels">
                ${OsfViewport.isForcedLandscape()
                  ? `<div class="osf-dl-chip-row"><span class="osf-dl-row-cap">轨道/声部</span>${splitInfo.sources.map((s) => `<button type="button" data-dl-vsrc="laneA:${esc(s.id)}" aria-pressed="${vsCfg.laneA.source === s.id}">${esc(s.label)}</button>`).join('')}</div>
                     <div class="osf-dl-chip-row"><span class="osf-dl-row-cap">谱面显示</span>${staffModes.map((m) => `<button type="button" data-dl-vmode="laneA:${m.id}" aria-pressed="${vsCfg.laneA.staffMode === m.id}">${m.label}</button>`).join('')}</div>`
                  : `<label><span>轨道/声部</span><select id="osfDlLaneASrc">${splitInfo.sources.map((s) => `<option value="${esc(s.id)}" ${vsCfg.laneA.source === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>
                     <label><span>谱面显示</span><select id="osfDlLaneAMode">${staffModes.map((m) => `<option value="${m.id}" ${vsCfg.laneA.staffMode === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>`}
              </div>
            </div>
            <div class="osf-voice-lane-box is-lane-b">
              <div class="osf-voice-lane-head">
                <span><i class="osf-lane-dot is-b"></i>${isSide ? '右侧 · 声部 B' : '下行 · 声部 B'}</span>
                <button type="button" class="osf-lane-mute" data-dl-vmute="laneB" aria-pressed="${vsCfg.laneB.muted}">${vsCfg.laneB.muted ? '已静音' : '发声中'}</button>
              </div>
              <div class="osf-voice-lane-sels">
                ${OsfViewport.isForcedLandscape()
                  ? `<div class="osf-dl-chip-row"><span class="osf-dl-row-cap">轨道/声部</span>${splitInfo.sources.map((s) => `<button type="button" data-dl-vsrc="laneB:${esc(s.id)}" aria-pressed="${vsCfg.laneB.source === s.id}">${esc(s.label)}</button>`).join('')}</div>
                     <div class="osf-dl-chip-row"><span class="osf-dl-row-cap">谱面显示</span>${staffModes.map((m) => `<button type="button" data-dl-vmode="laneB:${m.id}" aria-pressed="${vsCfg.laneB.staffMode === m.id}">${m.label}</button>`).join('')}</div>`
                  : `<label><span>轨道/声部</span><select id="osfDlLaneBSrc">${splitInfo.sources.map((s) => `<option value="${esc(s.id)}" ${vsCfg.laneB.source === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>
                     <label><span>谱面显示</span><select id="osfDlLaneBMode">${staffModes.map((m) => `<option value="${m.id}" ${vsCfg.laneB.staffMode === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>`}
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
    const writtenGroup = score.creationTemplate==='ensemble' && score.tracks.length>1;
    const voiceQuickLabel = writtenGroup && !isSplitOn && voiceModeNow==='merged'
      ? (score.activeTrackId ? ScoreTracks.leadTrack(score).name : `总谱 · ${score.tracks.length}轨`)
      : isSplitOn
      ? (vsCfg?.layout === 'side_by_side' ? '左右分声部' : '双行分声部')
      : (voiceModeNow === 'v1_only' ? '仅上行' : (voiceModeNow === 'v2_only' ? '仅下行' : `声部分离${voiceBadge ? ` · ${voiceBadge}` : ''}`));
    const isVoiceLit = writtenGroup || isSplitOn || voiceModeNow === 'v1_only' || voiceModeNow === 'v2_only';
    const paletteActive = Boolean(score.stageAppearance?.preset && score.stageAppearance.preset !== 'transparent');
    const tempoPillCls = tempoCmp?.status === 'mismatch' ? 'is-tempo-warn' : ((tempoCmp?.status === 'matched' || tempoCmp?.status === 'harmonic_match') ? 'is-tempo-ok' : '');
    directLayerEl.innerHTML = `
      <div class="osf-dl-edge-row">
        <button type="button" class="osf-dl-hotspot is-meta ${activePopover === 'meta' ? 'is-open' : ''} ${pulsedElKey === 'title' ? 'is-el-pulse' : ''}" data-el="title" data-dl-open="meta" title="点击原地修改曲名、副标题、拍号、变调夹与各元素显隐（也可直接点击/拖动谱面标题）">
          <span class="osf-dl-dot"></span>
          <span>${esc(metaTitleText)} · ${score.beatsPerBar || 4}/${score.beatUnit || 4}${score.capo ? ` · Capo ${score.capo}` : ''}</span>
          ${SVG_IC.edit}
        </button>

        <button type="button" class="osf-dl-hotspot is-tempo ${tempoPillCls} ${activePopover === 'tempo' ? 'is-open' : ''} ${pulsedElKey === 'tempo' ? 'is-el-pulse' : ''}" data-el="tempo" data-dl-open="tempo" title="${tempoCmp?.status === 'mismatch' ? `视频/音频实测 ${tempoCmp.normalizedBpm} BPM，点击一键加速对轨` : '点击调整速度 BPM、Tap 测速或对比视频/音频实测速度'}">
          <span class="osf-dl-dot"></span>
          <span>${shownBpmVal} BPM${tempoCmp?.status === 'mismatch' ? ` · 测 ${tempoCmp.normalizedBpm}` : ''}</span>
        </button>

        ${canSplitVoices && (!drumStage || score.creationTemplate==='ensemble') ? `<div class="osf-dl-element-box is-voice ${isVoiceLit ? 'is-lit' : (splitInfo?.hasNativeMulti ? 'is-suggest' : 'is-ghost')} ${activePopover === 'voices' ? 'is-open' : ''}" data-el="voices">
          <button type="button" class="osf-dl-el-check" data-dl-quick="voices" title="${writtenGroup?'选择总谱或单轨':'一键拆分双声部 / 双轨并行显示'}">${isVoiceLit ? SVG_IC.check : ''}<span>${esc(voiceQuickLabel)}</span></button>
          <button type="button" class="osf-dl-el-gear is-icon-gear" data-dl-open="voices" aria-label="声部与多轨设置" title="设置上下轨道、各自谱型（五线/六线/简谱）与旋钮微调">${SVG_IC.gear}</button>
        </div>` : ''}

        ${!drumTrack && !drumStage ? `<div class="osf-dl-element-box ${isChordOn ? 'is-lit' : 'is-ghost'} ${activePopover === 'chords' ? 'is-open' : ''}" data-el="chords">
          <button type="button" class="osf-dl-el-check" data-dl-quick="chords" title="${isChordOn ? '点击熄灭隐藏和弦图' : '点击点亮和弦图'}">${isChordOn ? SVG_IC.check : ''}<span>和弦图</span></button>
          <button type="button" class="osf-dl-el-gear is-icon-gear" data-dl-open="chords" aria-label="和弦图设置" title="调整和弦图水平/垂直位置、缩放与透明度">${SVG_IC.gear}</button>
        </div>` : ''}

        <button type="button" class="osf-dl-fx-badge is-palette ${paletteActive ? 'is-lit' : ''} ${activePopover === 'fx' ? 'is-open' : ''}" data-dl-open="fx" aria-expanded="${activePopover === 'fx'}" title="切换透明黑墨/透明白墨/纯白/深灰/黑金/绿幕、棋盘格反差与自定义谱线配色"><i class="osf-fx-swatch-dot" aria-hidden="true"></i><span>谱面配色</span>${SVG_IC.gear}</button>

        <button type="button" class="osf-dl-crop-btn ${isCropped ? 'is-active-crop' : ''} ${activePopover === 'crop' ? 'is-open' : ''}" data-dl-open="crop" aria-expanded="${activePopover === 'crop'}" title="四边自由裁剪谱面画面（支持画布拖拽黄框与自动铺满）"><svg class="osf-crop-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 1.5v10h10"/><path d="M1.5 4.5h10v10"/></svg><span class="osf-crop-btn-txt">${isCropped ? `裁剪 ${100 - cropCfg.left - cropCfg.right}×${100 - cropCfg.top - cropCfg.bottom}%` : '画面裁剪'}</span></button>

        <div class="osf-dl-element-box ${isMetroOn ? 'is-lit' : 'is-ghost'} is-metro ${activePopover === 'metronome' ? 'is-open' : ''}" data-el="metronome">
          <button type="button" class="osf-dl-el-check" data-dl-quick="metronome" title="${isMetroOn ? '图形化节拍器已点亮，点击关闭' : '点击点亮节拍器与小节线闪烁'}">${SVG_IC.metro}<span>节拍器</span></button>
          <button type="button" class="osf-dl-el-gear is-icon-gear" data-dl-open="metronome" aria-label="节拍器设置" title="设置节拍器形态、声音、音量、尺寸与透明度">${SVG_IC.gear}</button>
        </div>

        ${!score.matteOnly ? `
          ${isFretMin ? `
            <div class="osf-dl-fret-min-bar">
              <span>指板已收起</span>
              <button type="button" class="osf-dl-el-check is-expand" data-dl-quick="fret-expand">展开</button>
              <button type="button" class="osf-dl-el-gear is-icon-gear" data-dl-open="fretboard" aria-label="舞台层设置">${SVG_IC.gear}</button>
            </div>
          ` : `
            <div class="osf-dl-element-box is-fret-box ${isFretOn ? 'is-lit' : 'is-ghost'} ${activePopover === 'fretboard' ? 'is-open' : ''}">
              <button type="button" class="osf-dl-el-check" data-dl-quick="fretboard" title="开关底部指板或打开叠加舞台">${SVG_IC.layers}<span>${sl?.customActive ? '叠加舞台' : (isFretOn ? (isStanding ? '立式舞台' : '指板') : '叠加舞台')}</span></button>
              ${isFretOn && !isStanding ? '<button type="button" class="osf-dl-el-gear" data-dl-quick="fret-min" title="收起为紧凑文字指板">收起</button>' : ''}
              <button type="button" class="osf-dl-el-gear is-icon-gear" data-dl-open="fretboard" aria-label="舞台与指板设置" title="切换叠加舞台、立式双卡、鼓组、瀑布流与缩放透明">${SVG_IC.gear}</button>
            </div>
          `}
        ` : `<button class="osf-dl-pill" data-dl-quick="recognize">${score.noteMeasures ? '恢复音符' : '识别音符'}</button>`}
          <div class="osf-dl-element-box is-game3d-box ${isGame3dOn ? 'is-lit' : 'is-ghost'} ${activePopover === 'fretboard' && activeStageLayerSel === 'game3d' ? 'is-open' : ''}" data-el="game3d">
            <button type="button" class="osf-dl-el-check" data-dl-quick="game3d" title="一键叠加/关闭 3D 纵深节奏游戏轨">${SVG_IC.game}<span>3D游戏</span></button>
            ${score.matteOnly ? '' : `<button type="button" class="osf-dl-el-gear is-icon-gear" data-dl-quick="game3d-cfg" aria-label="3D游戏参数" title="展开 4 模式 3D 纵深游戏参数（视角/流速/技巧/配色）">${SVG_IC.gear}</button>`}
          </div>

        <div class="osf-dl-element-box is-vid-bg ${isVidBgOn ? 'is-lit' : (hasRealVid ? 'is-ghost' : 'is-ghost')} ${activePopover === 'videobg' ? 'is-open' : ''}" data-el="videobg">
          <button type="button" class="osf-dl-el-check" data-dl-quick="videobg" title="${hasRealVid ? (isVidBgOn ? '关闭实时视频叠加' : '在谱面背后实时叠加已导入视频') : '导入实拍视频并直接叠加在谱面下层'}">${SVG_IC.video}<span>视频叠加</span></button>
          <button type="button" class="osf-dl-el-gear is-icon-gear" data-dl-open="videobg" aria-label="视频叠加设置" title="调整实时视频叠加不透明度或更换视频">${SVG_IC.gear}</button>
        </div>

        ${!drumStage ? `<button type="button" class="osf-dl-pill ${activePopover === 'rows' ? 'is-open' : ''}" data-dl-open="rows" title="手动微调当前行上下左右对齐与多乐器堆叠间距">${SVG_IC.rows}<span>行对齐</span></button>` : ''}
        <button type="button" class="osf-dl-pill" id="osfDlToggleShow" title="收起画布直编条，查看纯画面">收起</button>
      </div>
    `;

    if (popHtml) {
      const oldScroll = knobDockEl.querySelector('.osf-stage-settings')?.scrollTop || 0;
      knobDockEl.innerHTML = popHtml;
      const settings = knobDockEl.querySelector('.osf-stage-settings');
      if (settings) settings.scrollTop = oldScroll;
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
        if (b.dataset.dlOpen === 'fretboard') stagePanel = 'layers';
        togglePopover(b.dataset.dlOpen);
      };
    });

    directLayerEl.querySelectorAll('[data-dl-quick]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const act = b.dataset.dlQuick;
        if (act === 'recognize') return ScoreDesk.recognize(score,'write');
        if (act === 'game3d' && score.matteOnly) return enterGame(score);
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
              se.visibility.showChordDiagrams = true;
            } else {
              state.showChordDiagrams = false;
              se.visibility.showChordDiagrams = false;
            }
          }
          syncElementVisibilityToLayout(score);
          redrawStageNow(score);
          renderDirectOverlay();
        } else if (act === 'metronome') {
          const mv = MotionFxEngine.ensureScoreMetronomeVisual(score);
          const ml = MotionFxEngine.resolveMetronomeLayers ? MotionFxEngine.resolveMetronomeLayers(mv) : { barlineFlash: mv.mode !== 'off' };
          const curOn = Boolean(ml.barlineFlash || ml.playheadFlash || ml.cornerDots || ml.pendulum || ml.conducting);
          if (!curOn) {
            if (MotionFxEngine.setMetronomePresetMode) MotionFxEngine.setMetronomePresetMode(score, 'both');
            else { mv.mode = 'both'; mv.barlineFlash = true; }
          } else {
            if (MotionFxEngine.setMetronomePresetMode) MotionFxEngine.setMetronomePresetMode(score, 'off');
            else { mv.mode = 'off'; mv.barlineFlash = false; }
          }
          redrawStageNow(score);
          renderDirectOverlay();
        } else if (act === 'game3d' && typeof ensureScoreStageLayers === 'function') {
          const slNow = ensureScoreStageLayers(score);
          const wasOn = gameVisible(score);
          if (wasOn) {
            slNow.game3d.on = false;
            if (state.cameraMode === 'standing' && state.standingInstrumentMode === 'game3d') {
              state.cameraMode = 'page';
              score.designCamera = 'page';
            }
            const anyExtra = slNow.standingDual.on || slNow.pianoWaterfall.on || slNow.drumStage.on || slNow.game3d.on;
            if (!anyExtra) slNow.customActive = false;
          } else {
            if (!hasScoreNotes(score.measures)) return showToast('当前轨道还没有音符，请先写入音符或切换轨道');
            useNotationSource(score);
            if (!slNow.customActive) {
              slNow.notation.on = true;
              slNow.miniFret.on = Boolean(state.showFretboard && !se.fretMinimized);
              slNow.standingDual.on = false;
              slNow.pianoWaterfall.on = false;
              slNow.drumStage.on = false;
            }
            slNow.customActive = true;
            slNow.game3d.on = true;
            activeStageLayerSel = 'game3d';
            state.cameraMode = 'page';
            score.designCamera = 'page';
          }
          redrawStageNow(score);
          renderDirectOverlay();
          requestRefitStage();
        } else if (act === 'game3d-cfg') {
          stagePanel = 'game';
          activeStageLayerSel = 'game3d';
          openPopover('fretboard');
        } else if (act === 'fretboard') {
          if (state.cameraMode === 'standing') {
            togglePopover('fretboard');
          } else if (!state.showFretboard || se.fretMinimized) {
            state.showFretboard = true;
            se.fretMinimized = false;
            syncElementVisibilityToLayout(score, { syncNeck: true });
            redrawStageNow(score);
            renderDirectOverlay();
          } else {
            state.showFretboard = false;
            syncElementVisibilityToLayout(score, { syncNeck: true });
            redrawStageNow(score);
            renderDirectOverlay();
          }
        } else if (act === 'videobg') {
          const hasReal = Boolean(typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K);
          if (!hasReal) {
            if (typeof state !== 'undefined') state._stageVideoPendingAuto = true;
            const inp = document.getElementById('fileInputLocalVideo');
            if (inp) inp.click();
            else togglePopover('videobg');
          } else {
            state.stageVideoBackdrop = !state.stageVideoBackdrop;
            if (state.stageVideoBackdrop && typeof syncStageBackdropVideoTime === 'function') {
              syncStageBackdropVideoTime(score, state.currentTimeSec || 0, Boolean(state.isPlaying));
            } else if (!state.stageVideoBackdrop && state.vidElement && !state.vidElement.paused) {
              try { state.vidElement.pause(); } catch (_) {}
            }
            redrawStageNow(score);
            renderDirectOverlay();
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
          if (score.creationTemplate==='ensemble' && score.tracks.length>1) {
            togglePopover('voices');
            return;
          }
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
          if (typeof showToast === 'function') showToast(turnOn ? '已开启双行并行分声部（点右侧齿轮可分轨与选谱型）' : '已恢复默认排版');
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
      const hadEl = typeof state !== 'undefined' && Boolean(state._activeStageElement);
      activePopover = null;
      if (typeof state !== 'undefined') {
        state._stageCropEditing = false;
        state._activeStageElement = null;
      }
      renderDirectOverlay();
      if (wasCrop || hadEl) redrawStageNow(score);
      requestRefitStage();
    };

    // Popover: Meta inline editing
    if (activePopover === 'tempo') {
      const tvBtn = popRoot.querySelector('#osfDlTempoVisBtn');
      if (tvBtn) {
        tvBtn.onclick = () => {
          const cur = typeof getStageElementVisibility === 'function' ? getStageElementVisibility(score).showTempoTime : true;
          se.visibility.showTempoTime = !cur;
          syncElementVisibilityToLayout(score);
          redrawStageNow(score);
          renderDirectOverlay();
        };
      }
      bindTempoPanelEvents(popRoot, score, 'osfDlTempo', () => {
        redrawStageNow(score);
        renderDirectOverlay();
      });
    }
    const titleInp = popRoot.querySelector('#osfDlTitleInp');
    if (titleInp) {
      titleInp.onchange = () => {
        const v = titleInp.value.trim();
        if (!v) {
          score.title = '';
          score.badge = '未命名曲谱';
          se.visibility.showTitle = false;
          score.hasAuthoredTitle = false;
        } else {
          score.title = v;
          score.badge = v;
          score.hasAuthoredTitle = true;
          se.visibility.showTitle = true;
        }
        syncElementVisibilityToLayout(score, { explicitTitle: true });
        if (typeof updateLcd === 'function') updateLcd(score, state.currentTimeSec || 0);
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }
    const hideTitleBtn = popRoot.querySelector('#osfDlHideTitleBtn');
    if (hideTitleBtn) {
      hideTitleBtn.onclick = () => {
        const cur = typeof getStageElementVisibility === 'function' ? getStageElementVisibility(score).showTitle : true;
        const next = !(cur && score.title);
        if (next && !score.title) {
          score.title = '未命名曲谱';
          score.badge = '未命名曲谱';
          score.hasAuthoredTitle = true;
        }
        se.visibility.showTitle = next;
        syncElementVisibilityToLayout(score, { explicitTitle: true });
        if (typeof updateLcd === 'function') updateLcd(score, state.currentTimeSec || 0);
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }
    const subInp = popRoot.querySelector('#osfDlSubInp');
    if (subInp) {
      subInp.onchange = () => {
        const v = subInp.value.trim();
        score.subtitle = v;
        score.hasAuthoredSubtitle = Boolean(v);
        if (v) se.visibility.showSubtitle = true;
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }
    popRoot.querySelectorAll('[data-dl-elvis]').forEach((b) => {
      b.onclick = () => {
        const key = b.dataset.dlElvis;
        const curVis = typeof getStageElementVisibility === 'function' ? getStageElementVisibility(score) : {};
        const next = !curVis[key];
        se.visibility[key] = next;
        if (key === 'showChordDiagrams' && typeof state !== 'undefined') {
          state.showChordDiagrams = next;
          se.hideHeaderChords = !next;
        }
        syncElementVisibilityToLayout(score, { explicitTitle: key === 'showTitle' });
        redrawStageNow(score);
        renderDirectOverlay();
      };
    });
    const bpmInp = popRoot.querySelector('#osfDlBpmInp');
    if (bpmInp) {
      bpmInp.onchange = () => {
        const v = Math.max(30, Math.min(240, fmtBpm(Number(bpmInp.value) || 96)));
        if (typeof applyUnifiedScoreBpm === 'function') applyUnifiedScoreBpm(v);
        else {
          score.bpm = v;
          score.editBpm = v;
          if (score.audioSync) score.audioSync.baseBpm = v;
        }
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
        else {
          state.showChordDiagrams = !state.showChordDiagrams;
          se.hideHeaderChords = !state.showChordDiagrams;
          se.visibility.showChordDiagrams = state.showChordDiagrams;
        }
        syncElementVisibilityToLayout(score);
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
        if (b) b.textContent = el.id.endsWith('X') || el.id.endsWith('Y') || el.id.endsWith('Dx') || el.id.endsWith('Dy') || el.id.endsWith('Px') ? `${v}px` : `${v}%`;
        redrawStageNow(score);
      };
    };
    bindSlider('#osfDlTitleX', (v) => { se.titleOffsetX = v; });
    bindSlider('#osfDlTitleY', (v) => { se.titleOffsetY = v; });
    bindSlider('#osfDlTitleOp', (v) => { se.titleOpacity = v / 100; });
    const resetTitlePos = popRoot.querySelector('#osfDlResetTitlePos');
    if (resetTitlePos) {
      resetTitlePos.onclick = () => {
        se.titleOffsetX = 0;
        se.titleOffsetY = 0;
        se.titleOpacity = 1.0;
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }
    bindSlider('#osfDlChordX', (v) => { se.chordOffsetX = v; });
    bindSlider('#osfDlChordY', (v) => { se.chordOffsetY = v; });
    bindSlider('#osfDlChordSc', (v) => { se.chordScale = v / 100; });
    bindSlider('#osfDlChordOp', (v) => { se.chordOpacity = v / 100; });
    const resetChordPos = popRoot.querySelector('#osfDlResetChordPos');
    if (resetChordPos) {
      resetChordPos.onclick = () => {
        se.chordOffsetX = 0;
        se.chordOffsetY = 0;
        se.chordScale = 1.0;
        se.chordOpacity = 1.0;
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }

    // Popover: Metronome
    popRoot.querySelectorAll('[data-dl-mv]').forEach((b) => {
      b.onclick = () => {
        if (MotionFxEngine.setMetronomePresetMode) MotionFxEngine.setMetronomePresetMode(score, b.dataset.dlMv);
        else {
          const mv = MotionFxEngine.ensureScoreMetronomeVisual(score);
          mv.mode = b.dataset.dlMv;
          mv.barlineFlash = mv.mode === 'barline_pulse' || mv.mode === 'both';
        }
        redrawStageNow(score);
        renderDirectOverlay();
      };
    });
    popRoot.querySelectorAll('[data-dl-mvlayer]').forEach((b) => {
      b.onclick = () => {
        const key = b.dataset.dlMvlayer;
        const mv = MotionFxEngine.ensureScoreMetronomeVisual(score);
        const cur = MotionFxEngine.resolveMetronomeLayers ? MotionFxEngine.resolveMetronomeLayers(mv) : mv.layers;
        if (MotionFxEngine.setMetronomeLayer) MotionFxEngine.setMetronomeLayer(score, key, !cur[key]);
        redrawStageNow(score);
        renderDirectOverlay();
      };
    });
    popRoot.querySelectorAll('[data-dl-mvcorner]').forEach((b) => {
      b.onclick = () => {
        MotionFxEngine.ensureScoreMetronomeVisual(score).corner = b.dataset.dlMvcorner || 'top-right';
        redrawStageNow(score);
        renderDirectOverlay();
      };
    });
    popRoot.querySelectorAll('[data-dl-mvcol]').forEach((inp) => {
      inp.oninput = () => {
        MotionFxEngine.ensureScoreMetronomeVisual(score)[inp.dataset.dlMvcol] = inp.value;
        redrawStageNow(score);
      };
    });
    const mvResetCol = popRoot.querySelector('#osfDlMvResetCol');
    if (mvResetCol) {
      mvResetCol.onclick = () => {
        const mv = MotionFxEngine.ensureScoreMetronomeVisual(score);
        mv.strongColor = '#FF3B30';
        mv.weakColor = '';
        mv.barlineColor = '';
        mv.playheadColor = '';
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }
    bindSlider('#osfDlMvSc', (v) => { MotionFxEngine.ensureScoreMetronomeVisual(score).scale = v / 100; });
    bindSlider('#osfDlMvOp', (v) => { MotionFxEngine.ensureScoreMetronomeVisual(score).opacity = v / 100; });
    bindSlider('#osfDlMvX', (v) => { MotionFxEngine.ensureScoreMetronomeVisual(score).offsetX = v; });
    bindSlider('#osfDlMvY', (v) => { MotionFxEngine.ensureScoreMetronomeVisual(score).offsetY = v; });
    const mvResetPos = popRoot.querySelector('#osfDlMvResetPos');
    if (mvResetPos) {
      mvResetPos.onclick = () => {
        const mv = MotionFxEngine.ensureScoreMetronomeVisual(score);
        mv.offsetX = 0;
        mv.offsetY = 0;
        mv.scale = 1.0;
        mv.opacity = 0.92;
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }
    bindSlider('#osfDlMvAudioVol', (v) => { if (typeof state !== 'undefined') state.metroVolume = Math.max(0.1, Math.min(1.4, v / 100)); });
    const mvSoundBtn = popRoot.querySelector('#osfDlMvSound');
    if (mvSoundBtn) {
      mvSoundBtn.onclick = () => {
        if (typeof state !== 'undefined') state.metronomeEnabled = state.metronomeEnabled === false;
        const orig = document.getElementById('chkMetronome');
        if (orig && typeof state !== 'undefined') orig.checked = Boolean(state.metronomeEnabled);
        renderDirectOverlay();
      };
    }
    const mvToneBtn = popRoot.querySelector('#osfDlMvTone');
    if (mvToneBtn) {
      mvToneBtn.onclick = () => {
        if (typeof state !== 'undefined') state.metroTone = state.metroTone === 'sine' ? 'wood' : 'sine';
        if (typeof window.previewMetroTick === 'function') window.previewMetroTick();
        renderDirectOverlay();
      };
    }
    const mvTest = popRoot.querySelector('#osfDlMvTest');
    if (mvTest) mvTest.onclick = () => { if (typeof window.previewMetroTick === 'function') window.previewMetroTick(); };

    // Popover: Live Video Backdrop Overlay
    const vidBgToggle = popRoot.querySelector('#osfDlVidBgToggle');
    if (vidBgToggle) {
      vidBgToggle.onclick = () => {
        if (typeof state === 'undefined') return;
        state.stageVideoBackdrop = !state.stageVideoBackdrop;
        if (state.stageVideoBackdrop && typeof syncStageBackdropVideoTime === 'function') {
          syncStageBackdropVideoTime(score, state.currentTimeSec || 0, Boolean(state.isPlaying));
        } else if (!state.stageVideoBackdrop && state.vidElement && !state.vidElement.paused) {
          try { state.vidElement.pause(); } catch (_) {}
        }
        redrawStageNow(score);
        renderDirectOverlay();
      };
    }
    bindSlider('#osfDlVidBgOp', (v) => { if (typeof state !== 'undefined') state.stageVideoOpacity = Math.max(0.15, Math.min(1, v / 100)); });
    const vidBgPick = popRoot.querySelector('#osfDlVidBgPick');
    if (vidBgPick) {
      vidBgPick.onclick = () => {
        if (typeof state !== 'undefined') state._stageVideoPendingAuto = true;
        document.getElementById('fileInputLocalVideo')?.click();
      };
    }
    const vidBgGoSync = popRoot.querySelector('#osfDlVidBgGoSync');
    if (vidBgGoSync) {
      vidBgGoSync.onclick = () => {
        activePopover = null;
        window.WorkbenchShell?.goStep?.('sync');
      };
    }

    const inkOpen = popRoot.querySelector('[data-ink-open]');
    if (inkOpen) inkOpen.onclick = () => { stagePanel = 'ink'; openPopover('fretboard'); };
    StageInk.bind(popRoot, score, () => { redrawStageNow(score); renderDirectOverlay(); });
    popRoot.querySelectorAll('[data-stage-view]').forEach(b => {
      b.onclick = () => {
        stagePanel = b.dataset.stageView;
        popRoot.querySelector('.osf-stage-settings').scrollTop = 0;
        renderDirectOverlay();
      };
    });
    // Popover: Fretboard / Standing Stage
    popRoot.querySelectorAll('[data-sl-layout]').forEach((b) => {
      b.onclick = () => {
        if (typeof ensureScoreStageLayers !== 'function') return;
        const slNow = ensureScoreStageLayers(score);
        slNow.layout = b.dataset.slLayout === 'pip' ? 'pip' : 'stack';
        slNow.customActive = true;
        redrawStageNow(score);
        renderDirectOverlay();
      };
    });
    popRoot.querySelectorAll('[data-sl-toggle]').forEach((b) => {
      b.onclick = () => {
        if (typeof ensureScoreStageLayers !== 'function') return;
        const key = b.dataset.slToggle;
        if (key === 'game3d' && !hasScoreNotes(score.measures)) return showToast('请先写入音符或切换轨道');
        useNotationSource(score);
        const slNow = ensureScoreStageLayers(score);
        if (!slNow.customActive) {
          slNow.notation.on = state.cameraMode !== 'standing';
          slNow.miniFret.on = Boolean(state.cameraMode !== 'standing' && state.showFretboard && !se.fretMinimized);
          const sm = typeof resolveActiveStandingVisualizerKind === 'function' ? resolveActiveStandingVisualizerKind(score) : '';
          slNow.standingDual.on = state.cameraMode === 'standing' && sm === 'guitar_grid';
          slNow.pianoWaterfall.on = state.cameraMode === 'standing' && state.standingInstrumentMode === 'piano_waterfall';
          slNow.drumStage.on = state.cameraMode === 'standing' && isDrumStageMode(sm);
          slNow.game3d.on = state.cameraMode === 'standing' && state.standingInstrumentMode === 'game3d';
          slNow.customActive = true;
        }
        slNow[key].on = !slNow[key].on;
        const anyOn = ['notation', 'miniFret', 'standingDual', 'pianoWaterfall', 'drumStage', 'game3d'].some((k) => slNow[k].on);
        if (!anyOn) slNow.notation.on = true;
        if (slNow[key].on) activeStageLayerSel = key;
        state.showFretboard = Boolean(slNow.miniFret.on);
        state.cameraMode = 'page';
        score.designCamera = 'page';
        score.designOverlay = state.vidOverlayKind = 'follow_stage';
        redrawStageNow(score);
        renderDirectOverlay();
        requestRefitStage();
      };
    });
    const slSelEl = popRoot.querySelector('#osfSlSel');
    if (slSelEl) {
      slSelEl.onchange = () => {
        activeStageLayerSel = slSelEl.value;
        renderDirectOverlay();
      };
    }
    if (typeof ensureScoreStageLayers === 'function') {
      const slNow = ensureScoreStageLayers(score);
      const curL = slNow[activeStageLayerSel];
      if (curL) {
        bindSlider('#osfSlH', (v) => { curL.heightPct = v; });
        bindSlider('#osfSlSc', (v) => { curL.scale = v / 100; });
        bindSlider('#osfSlOp', (v) => { curL.opacity = v / 100; });
        bindSlider('#osfSlY', (v) => { curL.offsetY = v; });
      }
    }
    popRoot.querySelectorAll('[data-dl-stage]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.dlStage;
        if ((k === 'game3d' || k === 'score_plus_g3') && !hasScoreNotes(score.measures)) return showToast('请先写入音符或切换轨道');
        useNotationSource(score);
        const slNow = typeof ensureScoreStageLayers === 'function' ? ensureScoreStageLayers(score) : null;
        if (k === 'score_plus_g3' && slNow) {
          slNow.customActive = true;
          slNow.layout = 'stack';
          slNow.notation.on = true;
          slNow.notation.heightPct = 52;
          slNow.miniFret.on = false;
          slNow.standingDual.on = false;
          slNow.pianoWaterfall.on = false;
          slNow.drumStage.on = false;
          slNow.game3d.on = true;
          slNow.game3d.heightPct = 48;
          activeStageLayerSel = 'game3d';
          state.cameraMode = 'page';
          state.showFretboard = false;
        } else if (k === 'game3d') {
          if (slNow) slNow.customActive = false;
          state.cameraMode = 'standing';
          state.standingInstrumentMode = 'game3d';
          activeStageLayerSel = 'game3d';
        } else if (k === 'page_fret') {
          if (slNow) slNow.customActive = false;
          state.cameraMode = 'page';
          state.showFretboard = true;
          se.fretMinimized = false;
        } else if (k === 'minimize') {
          if (slNow) slNow.customActive = false;
          state.cameraMode = 'page';
          state.showFretboard = true;
          se.fretMinimized = true;
        } else if (k === 'off') {
          if (slNow) { slNow.customActive = false; slNow.game3d.on = false; slNow.standingDual.on = false; slNow.pianoWaterfall.on = false; slNow.drumStage.on = false; slNow.miniFret.on = false; slNow.notation.on = true; }
          state.cameraMode = 'page';
          state.showFretboard = false;
          se.fretMinimized = false;
        } else if (isDrumStageMode(k)) {
          if (slNow) slNow.customActive = false;
          setStandingDrumMode(score, k);
        } else {
          if (slNow) slNow.customActive = false;
          state.cameraMode = 'standing';
          if (k === 'guitar_grid') { state.standingStyle = 'dual_deck'; state.barsPerRowMode = 'auto'; }
          state.standingInstrumentMode = k;
        }
        score.designCamera = state.cameraMode;
        score.designStandingInstrument = state.standingInstrumentMode;
        score.designOverlay = state.vidOverlayKind = state.cameraMode === 'standing' ? 'standing' : 'follow_stage';
        redrawStageNow(score);
        renderDirectOverlay();
        window.WorkbenchShell?.refreshAppearancePanels();
      };
    });
    if (typeof ensureScoreGame3DConfig === 'function') {
      const g3 = ensureScoreGame3DConfig(score);
      const mode = popRoot.querySelector('[data-game-mode]');
      if (mode) mode.onchange = () => {
        g3.mode = mode.value;
        g3.preset = 'custom';
        redrawStageNow(score);
        renderDirectOverlay();
      };
      const center = popRoot.querySelector('[data-game-center]');
      if (center) center.onclick = () => {
        Object.assign(g3, { vpX: 0, vpY: 0, hitLinePct: 79, preset: 'custom' });
        redrawStageNow(score);
        renderDirectOverlay();
      };
      popRoot.querySelectorAll('[data-g3-tab]').forEach((b) => {
        b.onclick = () => { activeGame3dTab = b.dataset.g3Tab || 'camera'; renderDirectOverlay(); };
      });
      popRoot.querySelectorAll('[data-g3-preset]').forEach((b) => {
        b.onclick = () => {
          if (typeof applyGame3DPreset === 'function') applyGame3DPreset(score, b.dataset.g3Preset);
          redrawStageNow(score);
          renderDirectOverlay();
        };
      });
      const g3Reset = popRoot.querySelector('#osfG3Reset');
      if (g3Reset) {
        g3Reset.onclick = () => {
          if (typeof resetScoreGame3DConfig === 'function') resetScoreGame3DConfig(score);
          redrawStageNow(score);
          renderDirectOverlay();
        };
      }
      popRoot.querySelectorAll('[data-g3-set]').forEach((b) => {
        b.onclick = () => {
          const [prop, val] = String(b.dataset.g3Set || '').split(':');
          if (['palette','colorBy','plateStyle'].includes(prop)) StageInk.original(score);
          if (prop === 'projection' && val === 'depth' && !g3.pitch) g3.pitch = 32;
          if (prop) { g3[prop] = val; g3.preset = 'custom'; }
          redrawStageNow(score);
          renderDirectOverlay();
        };
      });
      popRoot.querySelectorAll('[data-g3-bool]').forEach((b) => {
        b.onclick = () => {
          const prop = b.dataset.g3Bool;
          if (prop) { g3[prop] = !g3[prop]; g3.preset = 'custom'; }
          redrawStageNow(score);
          renderDirectOverlay();
        };
      });
      popRoot.querySelectorAll('[data-g3-fx]').forEach((b) => {
        b.onclick = () => {
          const fk = b.dataset.g3Fx;
          if (fk && g3.hitFx) { g3.hitFx[fk] = !g3.hitFx[fk]; g3.preset = 'custom'; }
          redrawStageNow(score);
          renderDirectOverlay();
        };
      });
      // Preview once per animation frame and persist once per completed gesture.
      let previewFrame = 0;
      popRoot.querySelectorAll('.osf-g3-panel input').forEach(input => {
        input.oninput = () => {
          const {g3Num, g3Float, g3Pct, g3Strcol, unit} = input.dataset;
          if (g3Strcol !== undefined) { StageInk.original(score); g3.customColors[Number(g3Strcol)] = input.value; }
          else {
            const value = Number(input.value);
            g3[g3Num || g3Float || g3Pct] = g3Pct ? value / 100 : value;
            input.parentElement.querySelector('b').textContent = value.toFixed(g3Float ? 1 : 0) + (g3Pct ? '%' : unit || '');
          }
          g3.preset = 'custom';
          popRoot.querySelector('[data-g3-preset][aria-pressed=true]')?.setAttribute('aria-pressed','false');
          popRoot.querySelector('[data-game-window]').textContent = `提前 ${(g3.lookaheadBeats/g3.scrollRate).toFixed(1)} 拍`;
          if (!previewFrame && !state.isPlaying) previewFrame = requestAnimationFrame(() => {
            previewFrame = 0;
            if (getScore() === score && !state.isPlaying) renderFrameDeterministic(state.currentTimeSec);
          });
        };
        input.onchange = () => {
          cancelAnimationFrame(previewFrame);
          previewFrame = 0;
          redrawStageNow(score);
        };
      });
      const g3ClearCols = popRoot.querySelector('#osfG3ClearCols');
      if (g3ClearCols) {
        g3ClearCols.onclick = () => {
          StageInk.original(score);
          g3.customColors = [];
          redrawStageNow(score);
          renderDirectOverlay();
        };
      }
    }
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
      popRoot.querySelectorAll('[data-dl-vmode]:not([data-dl-vmode*=":"])').forEach((b) => {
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
      popRoot.querySelectorAll('[data-written-track]').forEach(b=>{
        b.onclick=()=>{
          vs.enabled=false;
          state.voiceDisplayMode='merged';
          ScoreTracks.select(score,b.dataset.writtenTrack);
          syncNotationLayers();
          commitVoice(true,true);
        };
      });
      popRoot.querySelectorAll('[data-dl-gstaff]').forEach((b) => {
        if (score.creationTemplate==='ensemble') {
          const track=ScoreTracks.leadTrack(score);
          if (track.drums || (!track.tuning.length && (notationModes.indexOf(b.dataset.dlGstaff)&2))) b.hidden=true;
          if (track.tuning.length===4) b.textContent=b.textContent.replace('六','四');
        }
        b.onclick = () => {
          state.staffMode = b.dataset.dlGstaff;
          score.displayMode = state.staffMode;
          if (score.creationTemplate==='ensemble') {
            ScoreTracks.leadTrack(score).displayMode=state.staffMode;
            ScoreTracks.describe(score);
          }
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
      popRoot.querySelectorAll('[data-dl-vsrc]').forEach((b) => {
        b.onclick = () => {
          const idx = b.dataset.dlVsrc.indexOf(':');
          const key = b.dataset.dlVsrc.slice(0, idx);
          vs[key].source = b.dataset.dlVsrc.slice(idx + 1);
          vs.enabled = true; state.voiceDisplayMode = vs.layout;
          commitVoice(true, true);
        };
      });
      popRoot.querySelectorAll('[data-dl-vmode*=":"]').forEach((b) => {
        b.onclick = () => {
          const idx = b.dataset.dlVmode.indexOf(':');
          const key = b.dataset.dlVmode.slice(0, idx);
          vs[key].staffMode = b.dataset.dlVmode.slice(idx + 1);
          commitVoice(true, false);
        };
      });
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
  function syncForcedLandscapeState(enable, opts = {}) {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const phys = OsfViewport.getPhysicalSize();
    const isPortraitNow = phys.h > phys.w + 20;
    const exitBtn = document.getElementById('osfBtnExitLandscape');
    const applyVirtual = (on) => {
      forcedLandscapeActive = Boolean(on);
      document.documentElement.classList.toggle('osf-force-landscape', forcedLandscapeActive);
      if (exitBtn) exitBtn.hidden = !forcedLandscapeActive;
      if (typeof _applyViewportVars === 'function') _applyViewportVars();
      syncAdvPortraitBanner();
      if (window.WorkbenchShell?.refreshAll) window.WorkbenchShell.refreshAll();
      requestRefitStage();
    };
    // Never auto-rotate desktop panes or portrait phones on mode switch;
    // only enter 90deg virtual landscape when explicitly requested via opts.forceVirtual.
    if (enable && opts.forceVirtual) {
      if (isPortraitNow) {
        applyVirtual(true);
      } else {
        applyVirtual(false);
      }
    } else {
      if (typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.unlock === 'function') {
        try { screen.orientation.unlock(); } catch (_) {}
      }
      if (forcedLandscapeActive) applyVirtual(false);
      else {
        if (exitBtn) exitBtn.hidden = true;
        syncAdvPortraitBanner();
      }
    }
  }

  function openAppModePopover(anchorEl) {
    if (typeof document === 'undefined') return;
    if (modePopEl && !modePopEl.hidden) {
      modePopEl.hidden = true;
      return;
    }
    if (!modePopEl) {
      modePopEl = document.createElement('div');
      modePopEl.id = 'osfAppModePopover';
      modePopEl.className = 'osf-mode-scale-pop apple-glass';
      document.body.append(modePopEl);
      document.addEventListener('pointerdown', (e) => {
        if (!modePopEl || modePopEl.hidden) return;
        if (modePopEl.contains(e.target)) return;
        if (e.target.closest('#osfBtnUiScale') || e.target.closest('#osfBtnAppMode')) return;
        modePopEl.hidden = true;
      });
    }
    const rec = OsfViewport.recommendUiScale();
    const isFL = OsfViewport.isForcedLandscape();
    const dev = OsfViewport.detectDeviceProfile();
    modePopEl.innerHTML = `
      <div class="osf-msp-head">
        <strong>工作模式与界面比例</strong>
        <span class="osf-dl-meta-tag" style="margin-left:auto;margin-right:6px;">${dev.label}</span>
        <button type="button" class="osf-dl-close" aria-label="关闭">×</button>
      </div>
      <div class="osf-dl-chip-row">
        <button type="button" data-msp-mode="standard" aria-pressed="${appMode === 'standard'}">${SVG_IC.modeStd}<span>普通模式</span></button>
        <button type="button" data-msp-mode="advanced" aria-pressed="${appMode === 'advanced'}">${SVG_IC.modeAdv}<span>高级模式（推荐横屏）</span></button>
      </div>
      <label class="osf-dl-range" style="margin-top:8px;width:100%;">
        <span>界面比例</span>
        <input type="range" id="osfMspScaleInp" min="75" max="115" step="1" value="${uiScalePct}">
        <b>${uiScalePct}%</b>
      </label>
      <div class="osf-dl-chip-row" style="margin-top:6px;">
        <button type="button" id="osfMspAutoScale">自动推荐 (${rec}%)</button>
        ${dev.isPortrait || isFL ? `<button type="button" id="osfMspToggleLand" aria-pressed="${isFL}">${isFL ? '退出虚拟横屏' : '手动模拟横屏'}</button>` : ''}
      </div>
      <p class="osf-dl-subnote" style="margin:6px 0 0;">高级模式推荐横屏使用；若当前为竖屏（包括手机竖屏或电脑窄窗），会直接以竖屏正常渲染，不再自动歪屏旋转。</p>
    `;
    const aRect = anchorEl ? anchorEl.getBoundingClientRect() : null;
    if (aRect && !OsfViewport.isForcedLandscape()) {
      modePopEl.style.top = `${Math.round(aRect.bottom + 8)}px`;
      modePopEl.style.right = `${Math.max(8, Math.round(window.innerWidth - aRect.right))}px`;
      modePopEl.style.left = 'auto';
    } else {
      modePopEl.style.top = '52px';
      modePopEl.style.right = '12px';
      modePopEl.style.left = 'auto';
    }
    modePopEl.querySelector('.osf-dl-close').onclick = () => { modePopEl.hidden = true; };
    modePopEl.querySelectorAll('[data-msp-mode]').forEach((b) => {
      b.onclick = () => {
        applyAppMode(b.dataset.mspMode);
        modePopEl.hidden = true;
      };
    });
    const scInp = modePopEl.querySelector('#osfMspScaleInp');
    if (scInp) {
      scInp.oninput = () => {
        const applied = OsfViewport.applyUiScale(Number(scInp.value), true);
        scInp.value = String(applied);
        const b = scInp.parentElement?.querySelector('b');
        if (b) b.textContent = `${applied}%`;
        requestRefitStage();
      };
    }
    modePopEl.querySelector('#osfMspAutoScale').onclick = () => {
      const applied = OsfViewport.applyUiScale(rec, true);
      if (scInp) {
        scInp.value = String(applied);
        const b = scInp.parentElement?.querySelector('b');
        if (b) b.textContent = `${applied}%`;
      }
      requestRefitStage();
    };
    const landBtn = modePopEl.querySelector('#osfMspToggleLand');
    if (landBtn) {
      landBtn.onclick = () => {
        syncForcedLandscapeState(!OsfViewport.isForcedLandscape(), { forceVirtual: !OsfViewport.isForcedLandscape() });
        modePopEl.hidden = true;
      };
    }
    modePopEl.hidden = false;
  }

  function applyAppMode(nextMode, opts = {}) {
    appMode = nextMode === 'advanced' ? 'advanced' : 'standard';
    if (appMode === 'advanced') advPortraitDismissed = false;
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
        ? `${SVG_IC.modeAdv}<span>高级</span>`
        : `${SVG_IC.modeStd}<span>普通</span>`;
      badgeBtn.title = appMode === 'advanced' ? '当前：高级模式（推荐横屏，竖屏自动自然渲染；点击切回普通）' : '当前：普通模式（点击切换高级模式）';
    }
    if (!opts.skipOrientation) {
      syncForcedLandscapeState(Boolean(opts.forceVirtualLandscape), { forceVirtual: Boolean(opts.forceVirtualLandscape) });
    } else {
      syncAdvPortraitBanner();
    }
    if (!opts.silent && typeof showToast === 'function') {
      const dev = OsfViewport.detectDeviceProfile();
      showToast(appMode === 'advanced'
        ? (dev.isPortrait ? '已切换至高级模式（推荐横屏，当前已按竖屏自然渲染）' : '已切换至高级模式')
        : '已切换至普通模式');
    }
    if (window.WorkbenchShell?.refreshAll) window.WorkbenchShell.refreshAll();
    renderDirectOverlay();
  }

  function renderChangelogHtml() {
    let entries = [];
    try {
      const el = typeof document !== 'undefined' ? document.getElementById('osfChangelogData') : null;
      if (el && el.textContent) entries = JSON.parse(el.textContent);
    } catch (_) {}
    if (!Array.isArray(entries) || !entries.length) {
      return '<p class="osf-dl-subnote">暂无内联更新日志。</p>';
    }
    const fmtInline = (txt) => esc(txt)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
    return entries.map((e, idx) => {
      const isRecent = idx < 2;
      const body = `<ul>${(e.items || []).map((it) => `<li>${fmtInline(it)}</li>`).join('')}</ul>`;
      if (isRecent) {
        return `
          <article class="osf-wel-log-entry is-open">
            <div class="osf-wel-log-head">
              <span class="osf-wel-log-ver">${esc(e.version || '')}</span>
              <span class="osf-wel-log-title">${esc(e.title || e.heading)}</span>
              ${e.date ? `<span class="osf-wel-log-date">${esc(e.date)}</span>` : ''}
            </div>
            ${body}
          </article>
        `;
      }
      return `
        <details class="osf-wel-log-entry">
          <summary class="osf-wel-log-head">
            <span class="osf-wel-log-ver">${esc(e.version || '')}</span>
            <span class="osf-wel-log-title">${esc(e.title || e.heading)}</span>
            ${e.date ? `<span class="osf-wel-log-date">${esc(e.date)}</span>` : ''}
          </summary>
          ${body}
        </details>
      `;
    }).join('');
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
      const labOn = typeof WorkflowPrefs !== 'undefined' && WorkflowPrefs.getLabBetaEnabled();
      modal = document.createElement('div');
      modal.id = 'osfWelcomeNoticeModal';
      modal.className = 'osf-welcome-backdrop';
      modal.innerHTML = `
        <div class="osf-welcome-card is-v295" role="dialog" aria-modal="true" aria-label="公告 · 流动谱面工作箱 v__OSF_APP_VERSION__">
          <div class="osf-welcome-head">
            <div class="osf-welcome-brand-row">
              <div class="osf-welcome-logo">${renderFlowScoreBrandSvg('osf_wel_')}</div>
              <div>
                <span class="osf-welcome-kicker">流动谱面工作箱 v__OSF_APP_VERSION__ · 更新公告与模式选择</span>
                <h2>三端离线动态曲谱工作站</h2>
              </div>
            </div>
            <button type="button" class="osf-welcome-close" id="osfWelClose" aria-label="关闭公告">×</button>
          </div>

          <section class="osf-wel-top-modes">
            <div class="osf-welcome-modes">
              <button type="button" class="osf-wel-mode-card is-std" id="osfWelPickStd" aria-pressed="${appMode === 'standard'}">
                <span class="osf-wel-tag">日常快速出片</span>
                <strong>普通模式</strong>
                <p>清爽直观 6 步流程，竖屏/横屏自适应，即导即用。</p>
              </button>
              <button type="button" class="osf-wel-mode-card is-adv" id="osfWelPickAdv" aria-pressed="${appMode === 'advanced'}">
                <span class="osf-wel-tag">推荐横屏 · 竖屏直用</span>
                <strong>高级模式</strong>
                <p>完整专业参数面板；竖屏/窄窗自动正向渲染，不再强制歪屏。</p>
              </button>
              <label class="osf-wel-beta-pill" title="解锁图片谱转开源 GP / MusicXML 与高阶舞台">
                <input type="checkbox" id="osfWelBetaChk" ${labOn ? 'checked' : ''}>
                <span><strong>实验性 Beta</strong><small>图片转开源谱</small></span>
              </label>
            </div>
          </section>

          <div class="osf-wel-scroll clean-scroll">
            <div class="osf-welcome-tips">
              <div><b>从零写谱</b> 在「开始」选择「新建」，按拍输入并试听。下次从「乐谱库」打开即可续写。</div>
              <div><b>高级模式智能适配</b> 识别电脑窄窗与手机触控，竖屏进入高级模式直接正向渲染，仅提示推荐横屏，不再强行 90° 旋转。</div>
              <div><b>视频/音频自动测速对轨</b> 导入视频或伴奏自动 FFT 测速，自动识别倍频/半频一致（如 180 vs 90），速度偏差（如 95 vs 90）主动提醒一键加速对轨。</div>
              <div><b>全画布元素直点高亮</b> 画幅页、谱面页、剪辑页均可直点/拖动曲名、BPM、和弦图、节拍器与指板，对应按钮即时高亮并独立开关。</div>
            </div>
            <section class="osf-wel-changelog">
              <div class="osf-wel-log-banner">历代更新日志（默认展开近 2 版，点击可查阅更早记录）</div>
              ${renderChangelogHtml()}
            </section>
          </div>

          <div class="osf-wel-bottom-dock">
            <section class="osf-wel-install-card is-compact">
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
                <b>开发者初衷声明：</b>并非不想上线独立 APP，而是为了先用一套纯网页工具打通<strong>手机、平板、电脑三端与全部操作系统</strong>、兼顾手机端算力并降低运营成本。目前整个项目<strong>纯为爱发电、免费开源</strong>；等后续有稳定付费支持需求时，再正式推进原生 APP 上架。
              </div>
            </section>
            <div class="osf-welcome-foot">
              <label class="osf-wel-noshow"><input type="checkbox" id="osfWelDontShow"> 下次打开不再自动弹出（每次进入顶栏黄色「公告」仍会提醒）</label>
              <button type="button" class="osf-wel-skip" id="osfWelDismiss">知道了，开始使用 →</button>
            </div>
          </div>
        </div>
      `;
      document.body.append(modal);
      const betaChk = modal.querySelector('#osfWelBetaChk');
      if (betaChk) {
        betaChk.onchange = () => {
          if (typeof WorkflowPrefs !== 'undefined') WorkflowPrefs.setLabBetaEnabled(betaChk.checked);
          if (document.body) document.body.dataset.osfLab = betaChk.checked ? 'on' : 'off';
          window.WorkbenchShell?.syncLabBetaUI?.();
        };
      }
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
        applyAppMode('standard');
        modal.hidden = true;
      };
      modal.querySelector('#osfWelPickAdv').onclick = () => {
        try { localStorage.setItem(WELCOME_LS_KEY, '1'); } catch (_) {}
        applyAppMode('advanced');
        modal.hidden = true;
      };
    }
    const bChk = modal.querySelector('#osfWelBetaChk');
    if (bChk && typeof WorkflowPrefs !== 'undefined') bChk.checked = WorkflowPrefs.getLabBetaEnabled();
    modal.querySelector('#osfWelPickStd')?.setAttribute('aria-pressed', String(appMode === 'standard'));
    modal.querySelector('#osfWelPickAdv')?.setAttribute('aria-pressed', String(appMode === 'advanced'));
    refreshWelcomeInstallState();
    modal.hidden = false;
  }

  // Universal Viewport Tracker (handles mobile address bar shrink, foldable screens, portrait desktops)
  let _applyViewportVars = null;
  function initVisualViewportSync() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const applyVv = () => {
      const vv = window.visualViewport;
      const w = Math.round(vv ? vv.width : window.innerWidth);
      const h = Math.round(vv ? vv.height : window.innerHeight);
      document.documentElement.style.setProperty('--osf-vw', `${w}px`);
      document.documentElement.style.setProperty('--osf-vh', `${h}px`);
      const isFL = OsfViewport.isForcedLandscape();
      if (isFL && w > h + 20) {
        forcedLandscapeActive = false;
        document.documentElement.classList.remove('osf-force-landscape');
        const exitBtn = document.getElementById('osfBtnExitLandscape');
        if (exitBtn) exitBtn.hidden = true;
      }
      const effFL = OsfViewport.isForcedLandscape();
      const lw = effFL ? h : w;
      const lh = effFL ? w : h;
      const ratio = lw / Math.max(1, lh);
      let formFactor = 'desktop-wide';
      if (effFL) formFactor = 'phone-landscape';
      else if (lw < 360) formFactor = 'fold-narrow';
      else if (lh <= 480 && lw <= 960) formFactor = 'phone-landscape';
      else if (lw < 768) formFactor = 'phone-portrait';
      else if (ratio < 0.88) formFactor = 'desktop-portrait';
      else if (lw < 1180) formFactor = 'tablet-compact';
      document.documentElement.dataset.osfForm = formFactor;
      const prof = OsfViewport.detectDeviceProfile();
      document.documentElement.dataset.osfDevice = prof.isTouchMobile ? 'mobile' : (prof.isTablet ? 'tablet' : 'desktop');
      syncAdvPortraitBanner();
    };
    _applyViewportVars = applyVv;
    applyVv();
    window.addEventListener('resize', applyVv, { passive: true });
    window.addEventListener('orientationchange', applyVv, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', applyVv, { passive: true });
    }
  }

  function boot() {
    initVisualViewportSync();
    try {
      const savedScale = Number(localStorage.getItem(UI_SCALE_LS_KEY));
      if (Number.isFinite(savedScale) && savedScale >= 75 && savedScale <= 115) {
        OsfViewport.applyUiScale(savedScale, false);
      } else {
        OsfViewport.applyUiScale(OsfViewport.recommendUiScale(), false);
      }
    } catch (_) {}
    syncGuideButtonAttention();
    applyAppMode(appMode, { silent: true });
    renderDirectOverlay();
    initCanvasElementDrag();
    if (typeof window !== 'undefined') {
      window.addEventListener('osf:audio-tempo-analyzed', (ev) => {
        const d = ev?.detail || {};
        const sc = getScore();
        if (!sc) return;
        const info = typeof BgmRuntime !== 'undefined' && BgmRuntime.getTempoComparison ? BgmRuntime.getTempoComparison(sc) : null;
        const cmp = info?.comparison;
        if (cmp && cmp.normalizedBpm && typeof showToast === 'function' && !d.manual) {
          const srcLabel = d.source === 'bgm' ? '伴奏' : '视频音频';
          if (cmp.status === 'matched') {
            showToast(`${srcLabel}自动测速 ${cmp.normalizedBpm} BPM，与当前谱面一致`);
          } else if (cmp.status === 'harmonic_match') {
            const relTxt = cmp.harmonicKind === 'double' ? '2× 倍频' : (cmp.harmonicKind === 'half' ? '½ 半频' : '倍频');
            showToast(`${srcLabel}实测 ${cmp.rawBpm} BPM，与谱面 ${cmp.scoreBpm} BPM 为 ${relTxt}关系，节拍一致`);
          } else if (cmp.status === 'mismatch') {
            const signStr = cmp.diffBpm > 0 ? `+${cmp.diffBpm}` : `${cmp.diffBpm}`;
            showToast(`${srcLabel}实测 ${cmp.normalizedBpm} BPM（与谱面相差 ${signStr} BPM），可在顶部提示条一键对轨`);
          }
        }
        refreshTempoAlertBanner({ force: true });
        renderDirectOverlay();
        if (window.WorkbenchShell?.getActiveStep?.() === 'confirm') {
          window.WorkbenchShell.refresh?.();
        }
      });
    }
    setTimeout(() => openWelcomeModal(false), 320);
  }

  globalScope.OsfTempoSync = {
    refreshBanner: refreshTempoAlertBanner,
    openPopover: openGlobalTempoPopover,
    buildPanelHtml: buildTempoPanelInnerHtml,
    bindPanelEvents: bindTempoPanelEvents,
    clearDismissed: () => dismissedTempoKeys.clear()
  };

  globalScope.StageDirectEditor = {
    boot,
    renderDirectOverlay,
    enterGame,
    renderMeasureBar,
    scheduleSyncOverlay,
    openPopover,
    togglePopover,
    hitTestCanvasElement,
    focusCanvasElement,
    pulseToolbarElement,
    setActiveStageElement,
    syncElementVisibilityToLayout,
    consumeCanvasDragFlag: () => {
      if (!canvasElJustDragged) return false;
      canvasElJustDragged = false;
      return true;
    },
    openAppModePopover,
    syncForcedLandscapeState,
    syncAdvPortraitBanner,
    getMode: () => appMode,
    setMode: applyAppMode,
    openWelcomeModal,
    copyCurrentMeasure,
    cutCurrentMeasure,
    insertMeasureAtPlayhead,
    deleteCurrentMeasure
  };
})(typeof window !== 'undefined' ? window : globalThis);
