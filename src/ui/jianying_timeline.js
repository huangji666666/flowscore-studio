// FlowScore Studio v29.7.0 — Jianying-Style Always-On Multi-Track Timeline & Bottom Tool Workbench
// Responsive 3-tier editor active across phone portrait/landscape, tablet, split-screen & desktop.
// Pure inline SVG icons, zero Unicode emojis, zero horizontal page overflow.
(function initJianyingTimeline(globalScope) {
  const SVG_ICONS = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
    rewind: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
    redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 14 20 9 15 4"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/></svg>',
    snap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 15V7a6 6 0 0 1 12 0v8"/><path d="M6 15h4v4H6zM14 15h4v4h-4z"/></svg>',
    zoomIn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>',
    zoomOut: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>',
    soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="14" height="14" rx="2"/><polygon points="16 10 22 7 22 17 16 14"/></svg>',
    videoOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="2" y="5" width="13" height="14" rx="2"/><line x1="17" y1="9" x2="23" y2="15"/><line x1="23" y1="9" x2="17" y2="15"/></svg>',
    audioWave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="10" x2="4" y2="14"/><line x1="8" y1="6" x2="8" y2="18"/><line x1="12" y1="3" x2="12" y2="21"/><line x1="16" y1="7" x2="16" y2="17"/><line x1="20" y1="10" x2="20" y2="14"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    score: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="3" y1="7" x2="21" y2="7"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="17" x2="21" y2="17"/><circle cx="9" cy="14.5" r="2" fill="currentColor"/><path d="M11 14.5V5l6-1.5V12"/></svg>',
    layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>',
    pip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><rect x="6" y="12" width="12" height="5" rx="1.2" fill="currentColor" fill-opacity="0.22"/></svg>',
    text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="8" y1="20" x2="16" y2="20"/></svg>',
    subtitle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="2" y="5" width="20" height="14" rx="2.5"/><line x1="6" y1="12" x2="11" y2="12"/><line x1="14" y1="12" x2="18" y2="12"/><line x1="6" y1="15.5" x2="18" y2="15.5"/></svg>',
    sticker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><polygon points="12 3 14.9 8.9 21.4 9.8 16.7 14.4 17.8 20.8 12 17.8 6.2 20.8 7.3 14.4 2.6 9.8 9.1 8.9 12 3"/></svg>',
    template: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="3" y="3" width="8" height="8" rx="1.8"/><rect x="13" y="3" width="8" height="5" rx="1.8"/><rect x="13" y="10" width="8" height="11" rx="1.8"/><rect x="3" y="13" width="8" height="8" rx="1.8"/></svg>',
    aspect: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><polyline points="8 9 6 9 6 11"/><polyline points="16 15 18 15 18 13"/></svg>',
    background: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18" stroke-opacity="0.45"/></svg>',
    adjust: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><circle cx="9" cy="7" r="2.2" fill="currentColor"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2.2" fill="currentColor"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="10" cy="17" r="2.2" fill="currentColor"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
    split: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><rect x="3" y="7" width="6" height="10" rx="1.5"/><rect x="15" y="7" width="6" height="10" rx="1.5"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
    detach: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="3" y="4" width="18" height="7" rx="1.8"/><path d="M4 17h2l2-3 2 6 2-5 2 3 2-2h4"/><path d="M12 11v2"/></svg>',
    speed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 20a8 8 0 1 0-8-8"/><path d="M12 12l4-4"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>',
    crop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>',
    reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><polyline points="3 3 3 8 8 8"/></svg>',
    fade: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 19L9 7h6l6 12"/><line x1="3" y1="19" x2="21" y2="19"/></svg>',
    nudge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="7 8 3 12 7 16"/><polyline points="17 8 21 12 17 16"/><line x1="3" y1="12" x2="21" y2="12"/></svg>',
    align: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="5" y1="4" x2="5" y2="20"/><rect x="9" y="6" width="11" height="4" rx="1"/><rect x="9" y="14" width="8" height="4" rx="1"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    center: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><rect x="6" y="8" width="12" height="8" rx="1.5"/></svg>',
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
    panel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="15" y1="4" x2="15" y2="20"/></svg>',
    loop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>'
  };

  const INK_SWATCHES = [
    { id: 'auto', label: '自动', color: 'conic-gradient(#1D1D1F 0 180deg, #FFFFFF 180deg 360deg)' },
    { id: '#1D1D1F', label: '墨黑', color: '#1D1D1F' },
    { id: '#FFFFFF', label: '纯白', color: '#FFFFFF' },
    { id: '#F3D089', label: '暖金', color: '#F3D089' },
    { id: '#0071E3', label: '宝石蓝', color: '#0071E3' },
    { id: '#34C759', label: '翡翠绿', color: '#34C759' },
    { id: '#FF9F0A', label: '琥珀橙', color: '#FF9F0A' }
  ];

  const TEXT_SWATCHES = ['#FFFFFF', '#1D1D1F', '#F3D089', '#FF9F0A', '#0071E3', '#30B0C7', '#34C759', '#FF3B30'];

  let hostEl = null;
  let rootEl = null;
  let cnvEl = null;
  let gutterEl = null;
  let tipEl = null;
  let sheetEl = null;
  let toolbarEl = null;
  let subFileInput = null;
  let lutFileInput = null;

  let pxPerSec = 52;
  let scrollSec = 0;
  let playheadSec = 0;
  let snapEnabled = true;
  let activeSnapSec = null;
  let adjustSubTab = 'crop'; // 'crop' | 'blur' | 'color'
  let activeTool = null; // null | 'pip' | 'text' | 'subtitle' | 'sticker' | 'template' | 'aspect' | 'background' | 'adjust' | 'ctx_vol' | 'ctx_speed' | 'ctx_fade' | 'ctx_nudge' | 'ctx_score_range' | 'ctx_end'
  let selection = null; // null | { kind: 'video'|'audio'|'score'|'bgm'|'overlay', id?: string }
  let drawRaf = 0;
  let layoutLanes = [];
  let lastCanvasW = 300;
  let lastCanvasH = 150;
  let dragState = null;
  let pinchState = null;
  let activeTouches = new Map();
  let lastRulerClickAt = 0;
  let lastRulerClickX = 0;
  let resizeObs = null;
  let pulsePhase = 0;

  const RULER_H = 22;
  const PAD_LEFT = 10;
  const HANDLE_W = 13;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function round3(v) { return Math.round((Number(v) || 0) * 1000) / 1000; }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function getScore() { return typeof getActiveScore === 'function' ? getActiveScore() : null; }
  function getTCE() { return globalScope.TimelineClipEngine || null; }
  function getOLE() { return globalScope.OverlayLayersEngine || null; }

  function isDarkTheme() {
    if (document.documentElement.dataset.uiScheme === 'dark') return true;
    const th = document.documentElement.dataset.uiTheme || document.documentElement.dataset.osfTheme || '';
    return th === 'dark' || th === 'obsidian';
  }

  function isCompactLandscape() {
    const h = window.innerHeight || 720;
    const w = window.innerWidth || 1280;
    return h <= 460 && w > h;
  }

  function fmtTimecode(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = s - m * 60;
    const rInt = Math.floor(r);
    const tenth = Math.floor((r - rInt) * 10);
    return `${String(m).padStart(2, '0')}:${String(rInt).padStart(2, '0')}.${tenth}`;
  }

  function getTotalDur(score) {
    const tce = getTCE();
    if (tce?.getTotalTimelineDuration) return Math.max(4, tce.getTotalTimelineDuration(score));
    if (typeof getVideoStudioTotalTimelineDuration === 'function') return Math.max(4, getVideoStudioTotalTimelineDuration());
    return 16;
  }

  function secToX(t) { return PAD_LEFT + (t - scrollSec) * pxPerSec; }
  function xToSec(x) { return Math.max(0, scrollSec + (x - PAD_LEFT) / Math.max(6, pxPerSec)); }

  function maxScrollSec(score) {
    const total = getTotalDur(score) + 2.5;
    const visDur = Math.max(1, (lastCanvasW - PAD_LEFT * 2) / Math.max(6, pxPerSec));
    return Math.max(0, total - visDur * 0.6);
  }

  function autoFitZoom(score) {
    const total = getTotalDur(score);
    const availW = Math.max(200, (cnvEl?.clientWidth || 320) - PAD_LEFT * 2 - 20);
    pxPerSec = clamp(availW / Math.max(6, Math.min(total + 1, 28)), 22, 110);
    scrollSec = clamp(scrollSec, 0, maxScrollSec(score));
  }

  function seekTo(tSec, fromDrag = false) {
    const score = getScore();
    const total = getTotalDur(score);
    playheadSec = clamp(Number(tSec) || 0, 0, total);
    if (typeof globalScope.seekVideoStudioTo === 'function') {
      globalScope.seekVideoStudioTo(playheadSec, { skipJy: true });
    } else if (typeof state !== 'undefined') {
      state._synthVidTime = playheadSec;
      if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
    }
    updateTimecodeDom(score);
    scheduleDraw();
    if (!fromDrag && activeTool === 'subtitle') renderSheet();
  }

  function updateTimecodeDom(score) {
    if (!rootEl) return;
    const el = rootEl.querySelector('#osfJyTimecode');
    if (el) el.textContent = `${fmtTimecode(playheadSec)} / ${fmtTimecode(getTotalDur(score))}`;
  }

  function showDragTip(text, canvasX, canvasY) {
    if (!tipEl) return;
    tipEl.textContent = text;
    tipEl.hidden = false;
    const gutterW = gutterEl?.offsetWidth || 58;
    const maxX = Math.max(12, (rootEl?.clientWidth || 340) - 150);
    tipEl.style.left = `${clamp(gutterW + canvasX - 42, 8, maxX)}px`;
    tipEl.style.top = `${Math.max(2, canvasY - 26)}px`;
  }

  function hideDragTip() {
    if (tipEl) tipEl.hidden = true;
    activeSnapSec = null;
  }

  function collectSnapTargets(score, excludeSec = null) {
    const pts = [0, playheadSec];
    const tce = getTCE();
    if (score && tce) {
      const tc = tce.ensureScoreTimelineClip(score);
      for (const s of tc.videoSegments) { pts.push(s.timelineStart, tce.segTimelineEnd(s)); }
      if (tc.audioDetached) {
        for (const s of tc.audioSegments) { pts.push(s.timelineStart, tce.segTimelineEnd(s)); }
      }
      const sb = tce.getScoreTrackBounds(score);
      pts.push(sb.startSec, sb.endSec);
    }
    const wave = (score && typeof BgmRuntime !== 'undefined' && BgmRuntime?.getActiveWaveData) ? BgmRuntime.getActiveWaveData(score) : null;
    if (wave?.firstOnsetSec > 0.02) pts.push(wave.firstOnsetSec);
    if (Array.isArray(wave?.onsetsSec)) {
      const step = Math.max(1, Math.floor(wave.onsetsSec.length / 80));
      for (let i = 0; i < wave.onsetsSec.length; i += step) pts.push(wave.onsetsSec[i]);
    }
    return excludeSec == null ? pts : pts.filter((p) => Math.abs(p - excludeSec) > 0.0005);
  }

  function snapTime(score, rawSec, excludeSec = null) {
    if (!snapEnabled) { activeSnapSec = null; return rawSec; }
    const tolSec = 9 / Math.max(10, pxPerSec);
    let best = rawSec;
    let bestD = tolSec;
    let snapped = null;
    for (const p of collectSnapTargets(score, excludeSec)) {
      const d = Math.abs(p - rawSec);
      if (d < bestD) { bestD = d; best = p; snapped = p; }
    }
    activeSnapSec = snapped;
    return snapped !== null ? round3(best) : round3(rawSec);
  }

  function buildLaneLayout(score) {
    const tce = getTCE();
    const ole = getOLE();
    const compact = isCompactLandscape();
    const hasVid = Boolean(tce?.hasRealVideo?.());
    const tc = score && tce ? tce.ensureScoreTimelineClip(score) : { audioDetached: false, videoSegments: [], audioSegments: [] };
    const hasBgm = Boolean(score && typeof BgmRuntime !== 'undefined' && BgmRuntime?.buffers?.has?.(score.id));
    const ovItems = score && ole ? ole.ensureScoreOverlayLayers(score).items : [];

    const lanes = [];
    let y = RULER_H + 4;
    const gap = compact ? 3 : 5;

    const vidH = hasVid ? (tc.audioDetached ? (compact ? 30 : 38) : (compact ? 40 : 52)) : (compact ? 26 : 34);
    lanes.push({ id: 'video', label: '视频', sub: hasVid && !tc.audioDetached ? '含原声' : '', icon: SVG_ICONS.video, y, h: vidH, color: '#3A3A44' });
    y += vidH + gap;

    if (hasVid && tc.audioDetached) {
      const audH = compact ? 28 : 36;
      lanes.push({ id: 'audio', label: '原片音', sub: '混音同轨', bound: true, icon: SVG_ICONS.audioWave, y, h: audH, color: '#10B981' });
      y += audH + gap;
    }

    const scH = compact ? 26 : 32;
    lanes.push({ id: 'score', label: '曲谱', sub: `${Math.round(score?.editBpm || score?.bpm || 96)} BPM`, icon: SVG_ICONS.score, y, h: scH, color: '#0071E3' });
    y += scH + gap;

    if (hasBgm) {
      const bgmH = compact ? 24 : 28;
      lanes.push({ id: 'bgm', label: '伴奏', sub: 'BGM', icon: SVG_ICONS.audioWave, y, h: bgmH, color: '#5E5CE6' });
      y += bgmH + gap;
    }

    if (ovItems.length > 0) {
      const rows = packOverlayRows(ovItems);
      const rowH = compact ? 22 : 25;
      for (let r = 0; r < rows.length; r++) {
        lanes.push({
          id: 'overlay',
          rowIdx: r,
          items: rows[r],
          label: r === 0 ? '图层' : `图层${r + 1}`,
          sub: r === 0 ? `${ovItems.length}项` : '',
          icon: SVG_ICONS.layers,
          y,
          h: rowH,
          color: '#FF9F0A'
        });
        y += rowH + (gap - 1);
      }
    }

    return { lanes, totalH: y + 4, tc, hasVid };
  }

  function packOverlayRows(items) {
    const sorted = [...items].sort((a, b) => a.startSec - b.startSec);
    const rows = [];
    for (const it of sorted) {
      let placed = false;
      for (const row of rows) {
        const last = row[row.length - 1];
        if (it.startSec >= last.endSec - 0.02) {
          row.push(it);
          placed = true;
          break;
        }
      }
      if (!placed) {
        if (rows.length < 3) rows.push([it]);
        else rows[rows.length - 1].push(it);
      }
    }
    return rows;
  }

  function renderGutter(lanes) {
    if (!gutterEl) return;
    const key = lanes.map((l) => `${l.id}:${l.rowIdx || 0}:${l.h}:${l.sub}:${l.bound ? 1 : 0}`).join('|');
    if (gutterEl.dataset.key === key) return;
    gutterEl.dataset.key = key;
    const parts = [`<div class="osf-jy-gutter-ruler" style="height:${RULER_H + 4}px"><span>时间</span></div>`];
    for (let i = 0; i < lanes.length; i++) {
      const l = lanes[i];
      const nextY = i + 1 < lanes.length ? lanes[i + 1].y : (l.y + l.h + 4);
      const mb = Math.max(0, nextY - (l.y + l.h));
      parts.push(`
        <div class="osf-jy-gutter-row ${l.bound ? 'is-bound' : ''}" data-glane="${l.id}" style="height:${l.h}px;margin-bottom:${mb}px;--lane-col:${l.color}">
          <div class="osf-jy-g-top">
            <span class="osf-jy-g-ico">${l.icon}</span>
            <span class="osf-jy-g-name">${esc(l.label)}</span>
          </div>
          ${l.bound
            ? `<span class="osf-jy-g-lock" title="已从视频分离，仍强绑定混音台「原片」单轨">${SVG_ICONS.link}<span>同轨</span></span>`
            : (l.sub ? `<span class="osf-jy-g-sub">${esc(l.sub)}</span>` : '')}
        </div>
      `);
    }
    gutterEl.innerHTML = parts.join('');
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, Math.max(0, w * 0.5), Math.max(0, h * 0.5));
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, rad);
    else {
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    }
  }

  function drawTrimHandles(ctx, x, y, w, h, accent) {
    if (w < 16) return;
    const hw = Math.min(HANDLE_W, w * 0.3);
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    drawRoundRect(ctx, x + 1, y + 1, w - 2, h - 2, 6);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    drawRoundRect(ctx, x, y, hw, h, 5);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    drawRoundRect(ctx, x + w - hw, y, hw, h, 5);
    ctx.fill();
    ctx.stroke();

    // Grip bars
    ctx.fillStyle = accent;
    const gh = Math.min(14, h * 0.44);
    ctx.fillRect(x + hw * 0.5 - 1, y + (h - gh) * 0.5, 2, gh);
    ctx.fillRect(x + w - hw * 0.5 - 1, y + (h - gh) * 0.5, 2, gh);
    ctx.restore();
  }

  function computeLiveBounce(trackId, peaks, rawDur, sampleSec, isPlaying) {
    if (!isPlaying) return 0;
    const tce = getTCE();
    const meter = tce?.getLiveTrackMeter ? tce.getLiveTrackMeter(trackId) : 0;
    if (meter > 0.02) return clamp(meter, 0, 1);
    if (peaks && peaks.length && rawDur > 0.05 && sampleSec >= 0 && sampleSec <= rawDur) {
      const idx = clamp(Math.floor((sampleSec / rawDur) * peaks.length), 0, peaks.length - 1);
      const p = Math.abs(peaks[idx] || 0);
      return clamp(p * (0.72 + 0.28 * Math.sin(pulsePhase * 4.5)), 0, 1);
    }
    return 0;
  }

  function drawWaveformBars(ctx, peaks, srcDur, seg, x, y, w, h, color, activeColor, isPlaying, liveBounce) {
    if (!peaks || !peaks.length || srcDur <= 0.05 || w < 2) return;
    const midY = y + h * 0.52;
    const maxAmp = Math.max(2, h * 0.42);
    const gain = clamp(seg.gain !== undefined ? Number(seg.gain) : 1, 0, 2);
    const sp = Math.max(0.25, Number(seg.speed) || 1);
    const segDurTl = Math.max(0.05, (seg.srcOut - seg.srcIn) / sp);
    const fi = clamp(Number(seg.fadeIn) || 0, 0, segDurTl * 0.5);
    const fo = clamp(Number(seg.fadeOut) || 0, 0, segDurTl * 0.5);
    const phX = secToX(playheadSec);

    const vx0 = Math.max(0, Math.floor(x));
    const vx1 = Math.min(lastCanvasW, Math.ceil(x + w));
    const step = 3;
    for (let px = vx0; px < vx1; px += step) {
      const localFrac = (px - x) / Math.max(1, w);
      const localTl = localFrac * segDurTl;
      const srcT = seg.srcIn + localTl * sp;
      const idx = clamp(Math.floor((srcT / srcDur) * peaks.length), 0, peaks.length - 1);
      let env = seg.muted ? 0.22 : Math.min(1.4, gain);
      if (fi > 0.01 && localTl < fi) env *= localTl / fi;
      if (fo > 0.01 && localTl > segDurTl - fo) env *= Math.max(0, (segDurTl - localTl) / fo);
      const distPh = Math.abs(px - phX);
      const nearPh = isPlaying && !seg.muted && distPh < 28 ? (1 - distPh / 28) * (0.35 + liveBounce * 0.65) : 0;
      const v = clamp(Math.abs(peaks[idx] || 0) * env * (1 + nearPh * 0.55), 0.05, 1.15);
      const bh = Math.max(2, Math.min(h - 3, v * maxAmp * 2));
      ctx.fillStyle = nearPh > 0.14 ? activeColor : color;
      ctx.fillRect(px, midY - bh * 0.5, 2, bh);
    }

    // Fade-in / Fade-out ramp triangles
    if (!seg.muted && fi > 0.04) {
      const fw = Math.min(w * 0.45, fi * pxPerSec);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + fw, y); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
    }
    if (!seg.muted && fo > 0.04) {
      const fw = Math.min(w * 0.45, fo * pxPerSec);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.moveTo(x + w, y); ctx.lineTo(x + w - fw, y); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
    }
  }

  function drawTimeline() {
    drawRaf = 0;
    if (!cnvEl || !hostEl || hostEl.hidden) return;
    const score = getScore();
    if (!score) return;
    const tce = getTCE();
    const dark = isDarkTheme();
    const isPlaying = Boolean(globalScope.isVideoStudioPlaying?.());
    if (isPlaying) pulsePhase += 0.18;

    const { lanes, totalH, tc, hasVid } = buildLaneLayout(score);
    layoutLanes = lanes;
    renderGutter(lanes);

    const cssW = Math.max(180, cnvEl.parentElement?.clientWidth || 300);
    const cssH = Math.max(106, totalH);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cnvEl.width !== Math.round(cssW * dpr) || cnvEl.height !== Math.round(cssH * dpr)) {
      cnvEl.width = Math.round(cssW * dpr);
      cnvEl.height = Math.round(cssH * dpr);
      cnvEl.style.width = `${cssW}px`;
      cnvEl.style.height = `${cssH}px`;
    }
    lastCanvasW = cssW;
    lastCanvasH = cssH;

    const ctx = cnvEl.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);

    // Background surface
    ctx.fillStyle = dark ? '#14161D' : '#F4F5F8';
    ctx.fillRect(0, 0, cssW, cssH);

    // Ruler strip
    ctx.fillStyle = dark ? '#1B1E28' : '#ECEEF3';
    ctx.fillRect(0, 0, cssW, RULER_H);
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, RULER_H + 0.5);
    ctx.lineTo(cssW, RULER_H + 0.5);
    ctx.stroke();

    // Adaptive ruler ticks
    const rawStep = 72 / Math.max(10, pxPerSec);
    const stepChoices = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60];
    const majorStep = stepChoices.find((c) => c >= rawStep) || 60;
    const minorStep = majorStep / 4;
    const totalDur = getTotalDur(score);
    const visStart = Math.max(0, xToSec(0) - majorStep);
    const visEnd = Math.min(totalDur + 20, xToSec(cssW) + majorStep);

    ctx.font = '500 9.5px Inter, ui-monospace, SFMono-Regular, monospace';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const firstMinor = Math.floor(visStart / minorStep) * minorStep;
    for (let t = firstMinor; t <= visEnd; t += minorStep) {
      const x = secToX(t);
      if (x < -20 || x > cssW + 20) continue;
      const isMajor = Math.abs((t / majorStep) - Math.round(t / majorStep)) < 0.01;
      ctx.strokeStyle = isMajor
        ? (dark ? 'rgba(226,232,240,0.34)' : 'rgba(15,23,42,0.28)')
        : (dark ? 'rgba(226,232,240,0.12)' : 'rgba(15,23,42,0.10)');
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, isMajor ? RULER_H - 9 : RULER_H - 4);
      ctx.lineTo(Math.round(x) + 0.5, RULER_H);
      ctx.stroke();
      if (isMajor && t >= -0.001) {
        ctx.fillStyle = dark ? 'rgba(203,213,225,0.78)' : 'rgba(51,65,85,0.75)';
        const m = Math.floor(t / 60);
        const s = t - m * 60;
        const lbl = m > 0 ? `${m}:${String(Math.floor(s)).padStart(2, '0')}` : (majorStep < 1 ? `${s.toFixed(1)}s` : `${Math.round(s)}s`);
        ctx.fillText(lbl, x + 3, 3);
        // Subtle grid hairline
        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.035)';
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, RULER_H + 1);
        ctx.lineTo(Math.round(x) + 0.5, cssH);
        ctx.stroke();
      }
    }

    // Draw tempo anchor diamonds on ruler
    const sync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(score) : null;
    if (Array.isArray(sync?.anchors)) {
      for (const a of sync.anchors) {
        const ax = secToX(Number(a.timeSec) || 0);
        if (ax < -8 || ax > cssW + 8) continue;
        ctx.fillStyle = '#FF9F0A';
        ctx.beginPath();
        ctx.moveTo(ax, RULER_H - 11);
        ctx.lineTo(ax + 4.5, RULER_H - 6.5);
        ctx.lineTo(ax, RULER_H - 2);
        ctx.lineTo(ax - 4.5, RULER_H - 6.5);
        ctx.closePath();
        ctx.fill();
      }
    }

    const vidAudioEntry = tce?.getVideoAudioEntry?.(score) || null;
    const vidPeaks = vidAudioEntry?.peaks || null;
    const vidAudioDur = vidAudioEntry?.durationSec || tce?.getRawVideoDuration?.(score) || 0;
    const vidBounce = computeLiveBounce('video', vidPeaks, vidAudioDur, playheadSec, isPlaying);

    // Draw each lane
    for (const lane of lanes) {
      // Lane track trough
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.04)';
      drawRoundRect(ctx, 2, lane.y, cssW - 4, lane.h, 6);
      ctx.fill();

      if (lane.id === 'video') {
        if (!hasVid) {
          ctx.save();
          ctx.strokeStyle = dark ? 'rgba(148,163,184,0.35)' : 'rgba(100,116,139,0.38)';
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1.2;
          drawRoundRect(ctx, PAD_LEFT, lane.y + 2, Math.max(120, cssW - PAD_LEFT * 2), lane.h - 4, 6);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = dark ? 'rgba(203,213,225,0.72)' : 'rgba(71,85,105,0.78)';
          ctx.font = '500 11px Inter, system-ui, sans-serif';
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'center';
          ctx.fillText('+ 点击导入实拍视频（保留完整原长，不自动裁切）', cssW * 0.5, lane.y + lane.h * 0.5);
          ctx.restore();
        } else {
          const attachedWaveH = !tc.audioDetached ? Math.round(lane.h * 0.34) : 0;
          const filmH = lane.h - attachedWaveH;
          for (let i = 0; i < tc.videoSegments.length; i++) {
            const seg = tc.videoSegments[i];
            const sDur = tce.segTimelineDuration(seg);
            const sx = secToX(seg.timelineStart);
            const sw = Math.max(6, sDur * pxPerSec);
            if (sx + sw < -4 || sx > cssW + 4) continue;
            const isSel = selection?.kind === 'video' && selection.id === seg.id;

            ctx.save();
            drawRoundRect(ctx, sx, lane.y, sw, lane.h, 6);
            ctx.clip();

            // Filmstrip gradient base
            const grad = ctx.createLinearGradient(sx, lane.y, sx, lane.y + filmH);
            grad.addColorStop(0, '#2B3040');
            grad.addColorStop(1, '#1A1E29');
            ctx.fillStyle = grad;
            ctx.fillRect(sx, lane.y, sw, filmH);

            // Filmstrip keyframe tiles
            const tileW = Math.max(28, Math.round(filmH * 1.45));
            const sp = Math.max(0.25, Number(seg.speed) || 1);
            const tileStart = Math.max(0, Math.floor((-sx) / tileW) * tileW);
            for (let tx = tileStart; tx < sw; tx += tileW) {
              if (sx + tx > cssW) break;
              const srcT = seg.srcIn + ((tx + tileW * 0.5) / Math.max(1, pxPerSec)) * sp;
              const thumb = tce.getNearestThumb?.(srcT);
              if (thumb) {
                ctx.drawImage(thumb, sx + tx, lane.y, Math.min(tileW, sw - tx), filmH);
              }
            }

            // Subtle label scrim
            ctx.fillStyle = 'rgba(11,13,18,0.44)';
            ctx.fillRect(sx, lane.y, sw, 14);
            if (sw > 42) {
              ctx.fillStyle = '#FFFFFF';
              ctx.font = '600 9px Inter, ui-monospace, sans-serif';
              ctx.textBaseline = 'top';
              ctx.textAlign = 'left';
              const spTag = Math.abs(sp - 1) > 0.02 ? ` · ${sp.toFixed(1)}x` : '';
              ctx.fillText(`${sDur.toFixed(1)}s${spTag}`, sx + (isSel ? 15 : 5), lane.y + 2.5);
            }

            // Attached linked audio waveform sub-strip
            if (attachedWaveH > 0) {
              const wy = lane.y + filmH;
              ctx.fillStyle = dark ? 'rgba(16,185,129,0.20)' : 'rgba(16,185,129,0.18)';
              ctx.fillRect(sx, wy, sw, attachedWaveH);
              ctx.strokeStyle = 'rgba(16,185,129,0.45)';
              ctx.lineWidth = 0.8;
              ctx.beginPath(); ctx.moveTo(sx, wy + 0.5); ctx.lineTo(sx + sw, wy + 0.5); ctx.stroke();
              const aSeg = tc.audioSegments[i] || seg;
              const vidMuted = Boolean(sync?.mix?.videoMuted || aSeg.muted);
              if (vidPeaks) {
                drawWaveformBars(
                  ctx, vidPeaks, vidAudioDur, { ...aSeg, muted: vidMuted },
                  sx, wy, sw, attachedWaveH,
                  vidMuted ? 'rgba(148,163,184,0.45)' : 'rgba(16,185,129,0.88)',
                  '#34D399', isPlaying && !vidMuted, vidBounce
                );
              } else if (sw > 60) {
                ctx.fillStyle = 'rgba(226,232,240,0.7)';
                ctx.font = '500 8.5px Inter, sans-serif';
                ctx.textBaseline = 'middle';
                ctx.fillText(state._lastVideoSkippedDecode ? '>220MB 未解码波形' : '原片音轨', sx + 6, wy + attachedWaveH * 0.5);
              }
            }
            ctx.restore();

            if (isSel) {
              drawTrimHandles(ctx, sx, lane.y, sw, lane.h, '#0071E3');
            } else {
              ctx.strokeStyle = 'rgba(255,255,255,0.24)';
              ctx.lineWidth = 1;
              drawRoundRect(ctx, sx + 0.5, lane.y + 0.5, sw - 1, lane.h - 1, 6);
              ctx.stroke();
            }
          }

          // End mode ghost tail if score is longer than video
          const vidEnd = tce.getVideoTrackEnd(score);
          if (vidEnd > 0.1 && totalDur > vidEnd + 0.4) {
            const gx = secToX(vidEnd);
            const gw = (totalDur - vidEnd) * pxPerSec;
            if (gx < cssW && gx + gw > 0) {
              ctx.save();
              ctx.fillStyle = dark ? 'rgba(148,163,184,0.08)' : 'rgba(100,116,139,0.09)';
              ctx.strokeStyle = dark ? 'rgba(148,163,184,0.24)' : 'rgba(100,116,139,0.25)';
              ctx.setLineDash([4, 3]);
              drawRoundRect(ctx, gx + 1, lane.y + 3, Math.max(12, gw - 2), lane.h - 6, 5);
              ctx.fill(); ctx.stroke();
              ctx.setLineDash([]);
              if (gw > 48) {
                const modeTxt = tc.videoEndMode === 'loop' ? '循环续播' : (tc.videoEndMode === 'blank' ? '结尾黑场' : '定格末帧');
                ctx.fillStyle = dark ? 'rgba(203,213,225,0.62)' : 'rgba(71,85,105,0.68)';
                ctx.font = '500 9px Inter, sans-serif';
                ctx.textBaseline = 'middle';
                ctx.textAlign = 'left';
                ctx.fillText(modeTxt, gx + 7, lane.y + lane.h * 0.5);
              }
              ctx.restore();
            }
          }
        }
      } else if (lane.id === 'audio') {
        const vidMutedGlobal = Boolean(sync?.mix?.videoMuted);
        for (const seg of tc.audioSegments) {
          const sDur = tce.segTimelineDuration(seg);
          const sx = secToX(seg.timelineStart);
          const sw = Math.max(6, sDur * pxPerSec);
          if (sx + sw < -4 || sx > cssW + 4) continue;
          const isSel = selection?.kind === 'audio' && selection.id === seg.id;
          const isM = vidMutedGlobal || Boolean(seg.muted);

          ctx.save();
          drawRoundRect(ctx, sx, lane.y, sw, lane.h, 6);
          ctx.clip();
          ctx.fillStyle = isM
            ? (dark ? 'rgba(100,116,139,0.25)' : 'rgba(148,163,184,0.28)')
            : (dark ? 'rgba(16,185,129,0.22)' : 'rgba(16,185,129,0.16)');
          ctx.fillRect(sx, lane.y, sw, lane.h);

          if (vidPeaks) {
            drawWaveformBars(
              ctx, vidPeaks, vidAudioDur, { ...seg, muted: isM },
              sx, lane.y + 8, sw, lane.h - 10,
              isM ? 'rgba(148,163,184,0.5)' : (dark ? 'rgba(52,211,153,0.92)' : 'rgba(5,150,105,0.88)'),
              dark ? '#A7F3D0' : '#047857', isPlaying && !isM, vidBounce
            );
          }
          // Live bouncing level indicator line at bottom of clip during playback
          if (isPlaying && !isM && playheadSec >= seg.timelineStart && playheadSec <= seg.timelineStart + sDur) {
            ctx.fillStyle = '#10B981';
            ctx.fillRect(sx, lane.y + lane.h - 2.5, sw * clamp(0.18 + vidBounce * 0.82, 0.1, 1), 2.5);
          }
          if (sw > 52) {
            ctx.fillStyle = isM ? (dark ? '#CBD5E1' : '#475569') : (dark ? '#A7F3D0' : '#065F46');
            ctx.font = '600 8.5px Inter, ui-monospace, sans-serif';
            ctx.textBaseline = 'top';
            ctx.textAlign = 'left';
            const gainPct = Math.round((seg.gain ?? 1) * 100);
            const tag = isM ? '已静音' : `${sDur.toFixed(1)}s${gainPct !== 100 ? ` · ${gainPct}%` : ''}`;
            ctx.fillText(tag, sx + (isSel ? 15 : 5), lane.y + 2);
          }
          ctx.restore();

          if (isSel) drawTrimHandles(ctx, sx, lane.y, sw, lane.h, '#10B981');
          else {
            ctx.strokeStyle = isM ? 'rgba(148,163,184,0.4)' : 'rgba(16,185,129,0.52)';
            ctx.lineWidth = 1;
            drawRoundRect(ctx, sx + 0.5, lane.y + 0.5, sw - 1, lane.h - 1, 6);
            ctx.stroke();
          }
        }
      } else if (lane.id === 'score') {
        const sb = tce ? tce.getScoreTrackBounds(score) : { startSec: 0, endSec: totalDur, durSec: totalDur };
        const sx = secToX(sb.startSec);
        const sw = Math.max(12, sb.durSec * pxPerSec);
        const isSel = selection?.kind === 'score';
        const nBars = Math.max(1, score.measures?.length || 1);
        const trim = score.clipScoreTrim?.enabled ? score.clipScoreTrim : null;
        const trimA = trim ? clamp(Math.round(Number(trim.startBar) || 1), 1, nBars) : 1;
        const trimB = trim ? clamp(Math.round(Number(trim.endBar) || nBars), trimA, nBars) : nBars;

        ctx.save();
        drawRoundRect(ctx, sx, lane.y, sw, lane.h, 6);
        ctx.clip();
        ctx.fillStyle = dark ? 'rgba(0,113,227,0.24)' : 'rgba(0,113,227,0.14)';
        ctx.fillRect(sx, lane.y, sw, lane.h);

        // Measure cells
        const baseSpb = typeof getSecPerBeat === 'function' ? getSecPerBeat(score) : (60 / Math.max(20, score.bpm || 96));
        const ratio = (Number(score.bpm) || 96) / Math.max(20, Number(score.editBpm || score.bpm) || 96);
        let accBeat = 0;
        for (let b = 0; b < nBars; b++) {
          const mBeats = typeof getMeasureEffectiveBeats === 'function' ? getMeasureEffectiveBeats(score.measures[b], score) : (score.beatsPerBar || 4);
          const bStart = sb.startSec + accBeat * baseSpb * ratio;
          const bDur = mBeats * baseSpb * ratio;
          accBeat += mBeats;
          const bx = secToX(bStart);
          const bw = bDur * pxPerSec;
          if (bx + bw < -2 || bx > cssW + 2) continue;
          const inTrim = (b + 1) >= trimA && (b + 1) <= trimB;
          if (!inTrim) {
            ctx.fillStyle = dark ? 'rgba(15,23,42,0.58)' : 'rgba(148,163,184,0.42)';
            ctx.fillRect(bx, lane.y, bw, lane.h);
          } else if (b % 2 === 1) {
            ctx.fillStyle = dark ? 'rgba(56,189,248,0.08)' : 'rgba(0,113,227,0.07)';
            ctx.fillRect(bx, lane.y, bw, lane.h);
          }
          ctx.strokeStyle = dark ? 'rgba(147,197,253,0.28)' : 'rgba(0,113,227,0.24)';
          ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.moveTo(Math.round(bx) + 0.5, lane.y); ctx.lineTo(Math.round(bx) + 0.5, lane.y + lane.h); ctx.stroke();
          if (bw >= 22 || (bw >= 11 && b % 2 === 0) || (bw >= 6 && b % 4 === 0)) {
            ctx.fillStyle = inTrim ? (dark ? '#DBEAFE' : '#0051A8') : (dark ? 'rgba(148,163,184,0.55)' : 'rgba(71,85,105,0.55)');
            ctx.font = '600 9.5px Inter, ui-monospace, sans-serif';
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'left';
            ctx.fillText(`M${b + 1}`, bx + 4, lane.y + lane.h * 0.52);
          }
        }
        ctx.restore();

        if (isSel) drawTrimHandles(ctx, sx, lane.y, sw, lane.h, '#0071E3');
        else {
          ctx.strokeStyle = dark ? 'rgba(96,165,250,0.55)' : 'rgba(0,113,227,0.48)';
          ctx.lineWidth = 1;
          drawRoundRect(ctx, sx + 0.5, lane.y + 0.5, sw - 1, lane.h - 1, 6);
          ctx.stroke();
        }
      } else if (lane.id === 'bgm') {
        const bb = tce?.getBgmTrackBounds?.(score);
        const bEntry = typeof BgmRuntime !== 'undefined' ? BgmRuntime.buffers.get(score.id) : null;
        if (bb && bEntry) {
          const sx = secToX(bb.startSec);
          const sw = Math.max(12, bb.durSec * pxPerSec);
          const isSel = selection?.kind === 'bgm';
          const isM = Boolean(sync?.mix?.bgmMuted);
          const bgmBounce = computeLiveBounce('bgm', bEntry.peaks, bb.durSec, playheadSec - bb.startSec, isPlaying);
          ctx.save();
          drawRoundRect(ctx, sx, lane.y, sw, lane.h, 6);
          ctx.clip();
          ctx.fillStyle = dark ? 'rgba(94,92,230,0.24)' : 'rgba(94,92,230,0.14)';
          ctx.fillRect(sx, lane.y, sw, lane.h);
          drawWaveformBars(
            ctx, bEntry.peaks, bb.durSec,
            { srcIn: 0, srcOut: bb.durSec, speed: 1, gain: 1, muted: isM, fadeIn: 0, fadeOut: 0 },
            sx, lane.y + 2, sw, lane.h - 4,
            isM ? 'rgba(148,163,184,0.45)' : 'rgba(94,92,230,0.85)',
            '#A5B4FC', isPlaying && !isM, bgmBounce
          );
          ctx.restore();
          ctx.strokeStyle = isSel ? '#5E5CE6' : 'rgba(94,92,230,0.5)';
          ctx.lineWidth = isSel ? 2 : 1;
          drawRoundRect(ctx, sx + 0.5, lane.y + 0.5, sw - 1, lane.h - 1, 6);
          ctx.stroke();
        }
      } else if (lane.id === 'overlay' && Array.isArray(lane.items)) {
        for (const it of lane.items) {
          const sx = secToX(it.startSec);
          const sw = Math.max(12, (it.endSec - it.startSec) * pxPerSec);
          if (sx + sw < -4 || sx > cssW + 4) continue;
          const isSel = selection?.kind === 'overlay' && selection.id === it.id;
          const col = it.kind === 'subtitle' ? '#0891B2' : (it.kind === 'sticker' ? '#D97706' : '#0071E3');
          ctx.save();
          drawRoundRect(ctx, sx, lane.y, sw, lane.h, 5);
          ctx.fillStyle = isSel ? col : (dark ? `${col}55` : `${col}26`);
          ctx.fill();
          ctx.clip();
          if (sw > 24) {
            ctx.fillStyle = isSel ? '#FFFFFF' : (dark ? '#F1F5F9' : '#0F172A');
            ctx.font = '600 9.5px Inter, system-ui, sans-serif';
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'left';
            const tag = it.kind === 'subtitle' ? '词' : (it.kind === 'sticker' ? '贴' : '文');
            const lbl = it.text ? `${tag} · ${it.text}` : `${tag} · ${it.stickerType || ''}`;
            ctx.fillText(lbl.slice(0, 22), sx + (isSel ? 14 : 6), lane.y + lane.h * 0.5);
          }
          ctx.restore();
          if (isSel) drawTrimHandles(ctx, sx, lane.y, sw, lane.h, col);
          else {
            ctx.strokeStyle = `${col}99`;
            ctx.lineWidth = 1;
            drawRoundRect(ctx, sx + 0.5, lane.y + 0.5, sw - 1, lane.h - 1, 5);
            ctx.stroke();
          }
        }
      }
    }

    // Active magnetic snap line
    if (activeSnapSec !== null) {
      const snapX = Math.round(secToX(activeSnapSec)) + 0.5;
      ctx.save();
      ctx.strokeStyle = '#FF9F0A';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(snapX, RULER_H); ctx.lineTo(snapX, cssH); ctx.stroke();
      ctx.restore();
    }

    // Playhead needle (always crisp on top)
    const phX = secToX(playheadSec);
    if (phX >= -8 && phX <= cssW + 8) {
      ctx.save();
      ctx.fillStyle = '#FF3B30';
      ctx.beginPath();
      ctx.moveTo(phX - 6, 1);
      ctx.lineTo(phX + 6, 1);
      ctx.lineTo(phX + 6, 9);
      ctx.lineTo(phX, 16);
      ctx.lineTo(phX - 6, 9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FF3B30';
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      ctx.moveTo(phX, 14);
      ctx.lineTo(phX, cssH);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  function scheduleDraw() {
    if (drawRaf || !hostEl || hostEl.hidden) return;
    drawRaf = requestAnimationFrame(drawTimeline);
  }

  // =========================================================================
  // Pointer Hit Testing & Direct Manipulation on Canvas Timeline
  // =========================================================================
  function hitTestTimeline(cx, cy, score) {
    const phX = secToX(playheadSec);
    if (cy <= RULER_H + 3 || (Math.abs(cx - phX) <= 10 && cy <= RULER_H + 14)) {
      return { type: 'ruler' };
    }
    const tce = getTCE();
    const tc = score && tce ? tce.ensureScoreTimelineClip(score) : null;
    for (const lane of layoutLanes) {
      if (cy < lane.y - 2 || cy > lane.y + lane.h + 2) continue;
      if (lane.id === 'video') {
        if (!tce?.hasRealVideo?.()) return { type: 'empty_video' };
        for (const seg of tc.videoSegments) {
          const sx = secToX(seg.timelineStart);
          const sw = Math.max(10, tce.segTimelineDuration(seg) * pxPerSec);
          if (cx >= sx - 6 && cx <= sx + sw + 6) {
            const isSel = selection?.kind === 'video' && selection.id === seg.id;
            const hw = isSel ? Math.min(HANDLE_W + 6, sw * 0.36) : Math.min(8, sw * 0.2);
            if (cx <= sx + hw) return { type: 'trim_seg', kind: 'video', id: seg.id, edge: 'in', seg };
            if (cx >= sx + sw - hw) return { type: 'trim_seg', kind: 'video', id: seg.id, edge: 'out', seg };
            return { type: 'move_seg', kind: 'video', id: seg.id, seg };
          }
        }
      } else if (lane.id === 'audio' && tc?.audioDetached) {
        for (const seg of tc.audioSegments) {
          const sx = secToX(seg.timelineStart);
          const sw = Math.max(10, tce.segTimelineDuration(seg) * pxPerSec);
          if (cx >= sx - 6 && cx <= sx + sw + 6) {
            const isSel = selection?.kind === 'audio' && selection.id === seg.id;
            const hw = isSel ? Math.min(HANDLE_W + 6, sw * 0.36) : Math.min(8, sw * 0.2);
            if (cx <= sx + hw) return { type: 'trim_seg', kind: 'audio', id: seg.id, edge: 'in', seg };
            if (cx >= sx + sw - hw) return { type: 'trim_seg', kind: 'audio', id: seg.id, edge: 'out', seg };
            return { type: 'move_seg', kind: 'audio', id: seg.id, seg };
          }
        }
      } else if (lane.id === 'score') {
        const sb = tce ? tce.getScoreTrackBounds(score) : { startSec: 0, durSec: getTotalDur(score) };
        const sx = secToX(sb.startSec);
        const sw = Math.max(12, sb.durSec * pxPerSec);
        if (cx >= sx - 6 && cx <= sx + sw + 6) {
          const isSel = selection?.kind === 'score';
          if (isSel && cx <= sx + HANDLE_W + 4) return { type: 'trim_score', edge: 'in' };
          if (isSel && cx >= sx + sw - HANDLE_W - 4) return { type: 'trim_score', edge: 'out' };
          return { type: 'move_score', startSec: sb.startSec };
        }
      } else if (lane.id === 'bgm') {
        const bb = tce?.getBgmTrackBounds?.(score);
        if (bb) {
          const sx = secToX(bb.startSec);
          const sw = Math.max(12, bb.durSec * pxPerSec);
          if (cx >= sx - 4 && cx <= sx + sw + 4) return { type: 'move_bgm' };
        }
      } else if (lane.id === 'overlay' && Array.isArray(lane.items)) {
        for (const it of lane.items) {
          const sx = secToX(it.startSec);
          const sw = Math.max(12, (it.endSec - it.startSec) * pxPerSec);
          if (cx >= sx - 5 && cx <= sx + sw + 5) {
            const isSel = selection?.kind === 'overlay' && selection.id === it.id;
            const hw = isSel ? Math.min(HANDLE_W + 5, sw * 0.35) : Math.min(7, sw * 0.18);
            if (cx <= sx + hw) return { type: 'trim_overlay', id: it.id, edge: 'in', item: it };
            if (cx >= sx + sw - hw) return { type: 'trim_overlay', id: it.id, edge: 'out', item: it };
            return { type: 'move_overlay', id: it.id, item: it };
          }
        }
      }
    }
    return { type: 'pan' };
  }

  function toggleRulerTempoAnchor(score, mediaSec) {
    if (!score || typeof ensureScoreAudioSync !== 'function' || typeof ScoreTimeMap === 'undefined') return;
    const sync = ensureScoreAudioSync(score);
    const before = JSON.stringify(sync);
    sync.anchors ||= [];
    const existingIdx = sync.anchors.findIndex((a) => Math.abs((Number(a.timeSec) || 0) - mediaSec) < 0.35);
    let label = '';
    if (existingIdx >= 0) {
      const rm = sync.anchors.splice(existingIdx, 1)[0];
      label = `删除第 ${rm.bar} 小节变速锚点`;
    } else {
      const scT = ScoreTimeMap.mediaTimeToScoreTime(score, mediaSec);
      const spb = typeof getSecPerBeat === 'function' ? getSecPerBeat(score) : (60 / Math.max(20, score.bpm || 96));
      const loc = typeof locateMeasureAtTotalBeats === 'function'
        ? locateMeasureAtTotalBeats(score, Math.max(0, scT) / spb)
        : { barIdx: 0, beatInBar: 0 };
      const bar = (loc.barIdx || 0) + 1;
      sync.anchors = sync.anchors.filter((a) => a.bar !== bar);
      sync.anchors.push({ bar, beat: 0, timeSec: round3(Math.max(0, mediaSec)) });
      sync.anchors.sort((a, b) => a.bar - b.bar);
      label = `添加第 ${bar} 小节变速锚点 (${mediaSec.toFixed(2)}s)`;
    }
    const after = JSON.stringify(sync);
    if (globalScope.CommandHistory?.push) {
      globalScope.CommandHistory.push(label, () => { score.audioSync = JSON.parse(before); refresh(); }, () => { score.audioSync = JSON.parse(after); refresh(); });
    }
    if (!score.isPublicDemo && typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
    if (typeof showToast === 'function') showToast(label);
    scheduleDraw();
  }

  function getLocalPt(ev) {
    const r = cnvEl.getBoundingClientRect();
    if (globalScope.OsfViewport?.mapClientPoint) {
      const mp = globalScope.OsfViewport.mapClientPoint(ev.clientX, ev.clientY, cnvEl);
      return { x: mp.nx * lastCanvasW, y: mp.ny * lastCanvasH };
    }
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  function bindCanvasEvents() {
    cnvEl.addEventListener('pointerdown', (ev) => {
      const score = getScore();
      if (!score) return;
      activeTouches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      try { cnvEl.setPointerCapture(ev.pointerId); } catch (_) {}

      // 2-finger pinch zoom
      if (activeTouches.size === 2) {
        const pts = [...activeTouches.values()];
        const dist = Math.max(12, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        const midClient = (pts[0].x + pts[1].x) * 0.5;
        const r = cnvEl.getBoundingClientRect();
        const midX = midClient - r.left;
        pinchState = { dist, startPxPerSec: pxPerSec, anchorSec: xToSec(midX), midX };
        dragState = null;
        hideDragTip();
        return;
      }

      const pt = getLocalPt(ev);
      const hit = hitTestTimeline(pt.x, pt.y, score);
      if (hit.type === 'empty_video') {
        document.getElementById('fileInputLocalVideo')?.click();
        return;
      }
      const tce = getTCE();
      const ole = getOLE();
      const base = {
        pointerId: ev.pointerId,
        hit,
        startX: pt.x,
        startY: pt.y,
        startClientX: ev.clientX,
        startScrollSec: scrollSec,
        moved: false
      };
      if (hit.type === 'ruler') {
        const now = Date.now();
        if (now - lastRulerClickAt < 340 && Math.abs(pt.x - lastRulerClickX) < 14) {
          toggleRulerTempoAnchor(score, xToSec(pt.x));
          lastRulerClickAt = 0;
          return;
        }
        lastRulerClickAt = now;
        lastRulerClickX = pt.x;
        seekTo(xToSec(pt.x), true);
      } else if (hit.type === 'trim_seg' || hit.type === 'move_seg') {
        base.beforeJson = JSON.stringify(tce.ensureScoreTimelineClip(score));
        base.origStart = hit.seg.timelineStart;
        base.origEnd = tce.segTimelineEnd(hit.seg);
      } else if (hit.type === 'move_score') {
        const sync = ensureScoreAudioSync(score);
        base.beforeSync = JSON.stringify(sync);
        base.origDownbeat = Number(sync.downbeatSec) || 0;
      } else if (hit.type === 'trim_score') {
        base.beforeTrim = JSON.stringify(score.clipScoreTrim || null);
      } else if (hit.type === 'move_bgm') {
        const sync = ensureScoreAudioSync(score);
        base.beforeSync = JSON.stringify(sync);
        base.origOffsetMs = Number(sync.mix.bgmOffsetMs) || 0;
      } else if (hit.type === 'move_overlay' || hit.type === 'trim_overlay') {
        base.beforeOv = JSON.stringify(ole.ensureScoreOverlayLayers(score));
        base.origStart = hit.item.startSec;
        base.origEnd = hit.item.endSec;
      }
      dragState = base;
    });

    cnvEl.addEventListener('pointermove', (ev) => {
      const score = getScore();
      if (!score) return;
      if (activeTouches.has(ev.pointerId)) {
        activeTouches.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      }
      if (pinchState && activeTouches.size === 2) {
        const pts = [...activeTouches.values()];
        const dist = Math.max(12, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        pxPerSec = clamp(pinchState.startPxPerSec * (dist / pinchState.dist), 14, 260);
        scrollSec = clamp(pinchState.anchorSec - (pinchState.midX - PAD_LEFT) / pxPerSec, 0, maxScrollSec(score));
        scheduleDraw();
        return;
      }

      const pt = getLocalPt(ev);
      if (!dragState || dragState.pointerId !== ev.pointerId) {
        const h = hitTestTimeline(pt.x, pt.y, score);
        cnvEl.style.cursor = (h.type === 'trim_seg' || h.type === 'trim_score' || h.type === 'trim_overlay')
          ? 'ew-resize'
          : (h.type === 'ruler' ? 'col-resize' : (h.type === 'empty_video' ? 'pointer' : (h.type === 'pan' ? 'grab' : 'move')));
        return;
      }
      const dx = pt.x - dragState.startX;
      if (Math.abs(dx) > 4 || Math.abs(pt.y - dragState.startY) > 4) dragState.moved = true;
      const dt = dx / Math.max(6, pxPerSec);
      const tce = getTCE();
      const ole = getOLE();
      const h = dragState.hit;

      if (h.type === 'ruler') {
        seekTo(xToSec(pt.x), true);
        showDragTip(fmtTimecode(playheadSec), pt.x, 22);
      } else if (h.type === 'pan') {
        if (dragState.moved) {
          scrollSec = clamp(dragState.startScrollSec - dt, 0, maxScrollSec(score));
          scheduleDraw();
        }
      } else if (h.type === 'trim_seg' && dragState.moved) {
        const rawT = h.edge === 'in' ? dragState.origStart + dt : dragState.origEnd + dt;
        const targetT = snapTime(score, rawT, h.edge === 'in' ? dragState.origStart : dragState.origEnd);
        tce.trimSegmentLive(score, h.kind, h.id, h.edge, targetT);
        const tc = tce.ensureScoreTimelineClip(score);
        const arr = (h.kind === 'audio' && tc.audioDetached) ? tc.audioSegments : tc.videoSegments;
        const cur = arr.find((s) => s.id === h.id);
        if (cur) showDragTip(`${h.edge === 'in' ? '入点' : '出点'} ${targetT.toFixed(2)}s · 长 ${tce.segTimelineDuration(cur).toFixed(2)}s`, pt.x, pt.y);
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
        scheduleDraw();
      } else if (h.type === 'move_seg' && dragState.moved) {
        const targetStart = snapTime(score, Math.max(0, dragState.origStart + dt), dragState.origStart);
        tce.moveSegmentLive(score, h.kind, h.id, targetStart);
        showDragTip(`起点 ${targetStart.toFixed(2)}s`, pt.x, pt.y);
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
        scheduleDraw();
      } else if (h.type === 'move_score' && dragState.moved) {
        const sync = ensureScoreAudioSync(score);
        const target = snapTime(score, Math.max(0, dragState.origDownbeat + dt), dragState.origDownbeat);
        const delta = target - (Number(sync.downbeatSec) || 0);
        sync.downbeatSec = target;
        if (typeof state !== 'undefined') state.vidScoreOffsetSec = target;
        if (Array.isArray(sync.anchors) && sync.anchors.length) {
          sync.anchors = sync.anchors.map((a) => ({ ...a, timeSec: round3(Math.max(0, (Number(a.timeSec) || 0) + delta)) }));
        }
        showDragTip(`曲谱起拍 ${target.toFixed(2)}s`, pt.x, pt.y);
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
        scheduleDraw();
      } else if (h.type === 'trim_score' && dragState.moved) {
        const nBars = Math.max(1, score.measures?.length || 1);
        const sb = tce.getScoreTrackBounds(score);
        const frac = clamp((xToSec(pt.x) - sb.startSec) / Math.max(0.2, sb.durSec), 0, 1);
        const bar = clamp(Math.round(frac * nBars) + (h.edge === 'in' ? 1 : 0), 1, nBars);
        const ct = typeof ensureScoreClipTrim === 'function' ? ensureScoreClipTrim(score) : (score.clipScoreTrim ||= { enabled: true, startBar: 1, endBar: nBars });
        ct.enabled = true;
        if (h.edge === 'in') ct.startBar = clamp(bar, 1, ct.endBar || nBars);
        else ct.endBar = clamp(bar, ct.startBar || 1, nBars);
        if (ct.startBar === 1 && ct.endBar === nBars) ct.enabled = false;
        showDragTip(`显示小节 M${ct.startBar}–M${ct.endBar}`, pt.x, pt.y);
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
        scheduleDraw();
      } else if (h.type === 'move_bgm' && dragState.moved) {
        const sync = ensureScoreAudioSync(score);
        // Moving clip right by +dt means bgmOffsetMs decreases by dt*1000
        const nextMs = Math.round(clamp(dragState.origOffsetMs - dt * 1000, -120000, 120000));
        sync.mix.bgmOffsetMs = nextMs;
        showDragTip(`BGM 偏移 ${(-nextMs / 1000).toFixed(2)}s`, pt.x, pt.y);
        scheduleDraw();
      } else if (h.type === 'move_overlay' && dragState.moved) {
        const dur = dragState.origEnd - dragState.origStart;
        const ns = snapTime(score, Math.max(0, dragState.origStart + dt), dragState.origStart);
        ole.updateItemLive(score, h.id, { startSec: ns, endSec: round3(ns + dur) });
        showDragTip(`${ns.toFixed(2)}s – ${(ns + dur).toFixed(2)}s`, pt.x, pt.y);
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
        scheduleDraw();
      } else if (h.type === 'trim_overlay' && dragState.moved) {
        const rawT = h.edge === 'in' ? dragState.origStart + dt : dragState.origEnd + dt;
        const tt = snapTime(score, Math.max(0, rawT));
        const patch = h.edge === 'in'
          ? { startSec: clamp(tt, 0, dragState.origEnd - ole.MIN_ITEM_DUR) }
          : { endSec: Math.max(dragState.origStart + ole.MIN_ITEM_DUR, tt) };
        ole.updateItemLive(score, h.id, patch);
        showDragTip(`${h.edge === 'in' ? '开始' : '结束'} ${tt.toFixed(2)}s`, pt.x, pt.y);
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
        scheduleDraw();
      }
    });

    const finishPointer = (ev) => {
      activeTouches.delete(ev.pointerId);
      if (activeTouches.size < 2) pinchState = null;
      if (!dragState || dragState.pointerId !== ev.pointerId) return;
      const ds = dragState;
      dragState = null;
      hideDragTip();
      const score = getScore();
      if (!score) return;
      const h = ds.hit;
      const tce = getTCE();
      const ole = getOLE();

      if (!ds.moved) {
        if (h.type === 'pan') {
          const pt = getLocalPt(ev);
          seekTo(xToSec(pt.x));
          if (selection) { setSelection(null); }
        } else if (h.type === 'move_seg' || h.type === 'trim_seg') {
          setSelection({ kind: h.kind, id: h.id });
        } else if (h.type === 'move_score' || h.type === 'trim_score') {
          setSelection({ kind: 'score' });
        } else if (h.type === 'move_bgm') {
          setSelection({ kind: 'bgm' });
        } else if (h.type === 'move_overlay' || h.type === 'trim_overlay') {
          setSelection({ kind: 'overlay', id: h.id });
        }
        return;
      }

      if (h.type === 'trim_seg' || h.type === 'move_seg') {
        tce.commitSnapshotUndo(score, h.type === 'trim_seg' ? '裁切片段长度' : '移动片段位置', ds.beforeJson);
        setSelection({ kind: h.kind, id: h.id }, false);
      } else if (h.type === 'move_score') {
        const after = JSON.stringify(ensureScoreAudioSync(score));
        if (after !== ds.beforeSync) {
          if (globalScope.CommandHistory?.push) {
            globalScope.CommandHistory.push('拖动曲谱起拍对齐', () => { score.audioSync = JSON.parse(ds.beforeSync); state.vidScoreOffsetSec = score.audioSync.downbeatSec || 0; tce?.notifyChanged?.(score); }, () => { score.audioSync = JSON.parse(after); state.vidScoreOffsetSec = score.audioSync.downbeatSec || 0; tce?.notifyChanged?.(score); });
          }
          if (!score.isPublicDemo && typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
          tce?.notifyChanged?.(score);
        }
      } else if (h.type === 'trim_score') {
        const after = JSON.stringify(score.clipScoreTrim || null);
        if (after !== ds.beforeTrim && globalScope.CommandHistory?.push) {
          globalScope.CommandHistory.push('裁切曲谱显示区间', () => { score.clipScoreTrim = JSON.parse(ds.beforeTrim); refresh(); }, () => { score.clipScoreTrim = JSON.parse(after); refresh(); });
        }
        if (!score.isPublicDemo && typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
        renderSheet();
      } else if (h.type === 'move_bgm') {
        const after = JSON.stringify(ensureScoreAudioSync(score));
        if (after !== ds.beforeSync && globalScope.CommandHistory?.push) {
          globalScope.CommandHistory.push('调整 BGM 伴奏偏移', () => { score.audioSync = JSON.parse(ds.beforeSync); refresh(); }, () => { score.audioSync = JSON.parse(after); refresh(); });
        }
        if (!score.isPublicDemo && typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
      } else if (h.type === 'move_overlay' || h.type === 'trim_overlay') {
        ole.commitSnapshotUndo(score, h.type === 'trim_overlay' ? '调整图层时长' : '移动图层时间', ds.beforeOv);
        setSelection({ kind: 'overlay', id: h.id }, false);
      }
      updateTimecodeDom(score);
      scheduleDraw();
    };
    cnvEl.addEventListener('pointerup', finishPointer);
    cnvEl.addEventListener('pointercancel', finishPointer);

    // Mouse wheel: zoom (Ctrl/Meta/on ruler/vertical wheel) or horizontal pan
    cnvEl.addEventListener('wheel', (ev) => {
      const score = getScore();
      if (!score) return;
      ev.preventDefault();
      const pt = getLocalPt(ev);
      const isZoom = ev.ctrlKey || ev.metaKey || ev.altKey || pt.y <= RULER_H + 4 || (Math.abs(ev.deltaY) > Math.abs(ev.deltaX) && !ev.shiftKey);
      if (isZoom) {
        const anchor = xToSec(pt.x);
        const factor = ev.deltaY < 0 ? 1.16 : 0.86;
        pxPerSec = clamp(pxPerSec * factor, 14, 260);
        scrollSec = clamp(anchor - (pt.x - PAD_LEFT) / pxPerSec, 0, maxScrollSec(score));
      } else {
        const deltaPx = Math.abs(ev.deltaX) > 0 ? ev.deltaX : ev.deltaY;
        scrollSec = clamp(scrollSec + deltaPx / Math.max(10, pxPerSec), 0, maxScrollSec(score));
      }
      scheduleDraw();
    }, { passive: false });
  }

  // =========================================================================
  // Selection & Bottom Toolbar (Primary 8 + Contextual Per-Track Sub-Bars)
  // =========================================================================
  function setSelection(next, resetTool = true) {
    selection = next;
    if (resetTool) activeTool = null;
    renderToolbar();
    renderSheet();
    scheduleDraw();
    if (typeof state !== 'undefined' && state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
      renderVideoCompositeFrame(playheadSec, false);
    }
  }

  function toggleTool(toolId) {
    activeTool = activeTool === toolId ? null : toolId;
    renderToolbar();
    renderSheet();
  }

  function getSelectedSegment(score) {
    const tce = getTCE();
    if (!score || !tce || !selection) return null;
    const tc = tce.ensureScoreTimelineClip(score);
    if (selection.kind === 'video') return tc.videoSegments.find((s) => s.id === selection.id) || null;
    if (selection.kind === 'audio' && tc.audioDetached) return tc.audioSegments.find((s) => s.id === selection.id) || null;
    return null;
  }

  function getSelectedOverlay(score) {
    const ole = getOLE();
    if (!score || !ole || selection?.kind !== 'overlay') return null;
    return ole.ensureScoreOverlayLayers(score).items.find((x) => x.id === selection.id) || null;
  }

  function renderToolbar() {
    if (!toolbarEl) return;
    const score = getScore();
    const tce = getTCE();
    const tc = score && tce ? tce.ensureScoreTimelineClip(score) : null;

    // Validate stale selection
    if (selection?.kind === 'video' && !getSelectedSegment(score)) selection = null;
    if (selection?.kind === 'audio' && (!tc?.audioDetached || !getSelectedSegment(score))) selection = null;
    if (selection?.kind === 'overlay' && !getSelectedOverlay(score)) selection = null;
    if (selection?.kind === 'bgm' && !(score && typeof BgmRuntime !== 'undefined' && BgmRuntime.buffers.has(score.id))) selection = null;

    const btn = (id, icon, label, opts = {}) => `
      <button type="button" class="osf-jy-tbtn ${opts.active ? 'is-active' : ''} ${opts.back ? 'is-back' : ''} ${opts.danger ? 'is-danger' : ''} ${opts.accent ? 'is-accent' : ''}" data-jy-act="${id}" title="${esc(opts.title || label)}" aria-pressed="${Boolean(opts.active)}">
        <span class="osf-jy-tbtn-ico">${icon}</span>
        <span class="osf-jy-tbtn-lbl">${esc(label)}</span>
      </button>
    `;

    if (!selection) {
      toolbarEl.className = 'osf-jy-toolbar is-primary';
      toolbarEl.innerHTML = [
        btn('tool:pip', SVG_ICONS.pip, '画中画', { active: activeTool === 'pip', title: '谱面叠层样式、大小与淡入淡出' }),
        btn('tool:text', SVG_ICONS.text, '文本', { active: activeTool === 'text', title: '添加与编辑矢量文字图层' }),
        btn('tool:subtitle', SVG_ICONS.subtitle, '字幕', { active: activeTool === 'subtitle', title: '添加或导入 SRT / LRC 字幕' }),
        btn('tool:sticker', SVG_ICONS.sticker, '贴纸', { active: activeTool === 'sticker', title: '纯矢量音乐标注与高亮贴纸' }),
        btn('tool:template', SVG_ICONS.template, '模板', { active: activeTool === 'template', title: '一键叠谱、模糊与调色版式预设' }),
        btn('tool:aspect', SVG_ICONS.aspect, '比例', { active: activeTool === 'aspect', title: '切换成片画幅比例' }),
        btn('tool:background', SVG_ICONS.background, '背景', { active: activeTool === 'background', title: '背景底色与曲谱墨水配色' }),
        btn('tool:adjust', SVG_ICONS.adjust, '调节', { active: activeTool === 'adjust', title: '画面裁剪、背景模糊、调色与 LUT' })
      ].join('');
      return;
    }

    toolbarEl.className = 'osf-jy-toolbar is-context';
    if (selection.kind === 'video') {
      const detached = Boolean(tc?.audioDetached);
      toolbarEl.innerHTML = [
        btn('back', SVG_ICONS.back, '返回', { back: true }),
        btn('seg:split', SVG_ICONS.split, '分割'),
        btn('seg:delete', SVG_ICONS.trash, '删除', { danger: true }),
        btn('seg:ripple_delete', SVG_ICONS.trash, '波纹删', { danger: true, title: '删除并将后方片段左移补齐空隙' }),
        btn(detached ? 'aud:reattach' : 'aud:detach', detached ? SVG_ICONS.link : SVG_ICONS.detach, detached ? '恢复绑定' : '分离音频', { accent: !detached }),
        btn('tool:ctx_vol', SVG_ICONS.soundOn, '音量', { active: activeTool === 'ctx_vol' }),
        btn('tool:ctx_speed', SVG_ICONS.speed, '变速', { active: activeTool === 'ctx_speed' }),
        btn('tool:adjust_crop', SVG_ICONS.crop, '裁剪', { active: activeTool === 'adjust' && adjustSubTab === 'crop' }),
        btn('tool:ctx_end', SVG_ICONS.loop, '结尾', { active: activeTool === 'ctx_end' }),
        btn('seg:reset', SVG_ICONS.reset, '原长'),
        btn('vid:replace', SVG_ICONS.video, '换片')
      ].join('');
    } else if (selection.kind === 'audio') {
      toolbarEl.innerHTML = [
        btn('back', SVG_ICONS.back, '返回', { back: true }),
        btn('seg:split', SVG_ICONS.split, '分割'),
        btn('seg:delete', SVG_ICONS.trash, '删除', { danger: true }),
        btn('seg:ripple_delete', SVG_ICONS.trash, '波纹删', { danger: true, title: '删除并将后方音频片段左移补齐空隙' }),
        btn('tool:ctx_vol', SVG_ICONS.soundOn, '音量', { active: activeTool === 'ctx_vol' }),
        btn('tool:ctx_fade', SVG_ICONS.fade, '淡入出', { active: activeTool === 'ctx_fade' }),
        btn('tool:ctx_nudge', SVG_ICONS.nudge, '微调', { active: activeTool === 'ctx_nudge' }),
        btn('bpm:reanalyze', SVG_ICONS.speed, '重测BPM'),
        btn('aud:reattach', SVG_ICONS.link, '恢复绑定', { accent: true })
      ].join('');
    } else if (selection.kind === 'score') {
      toolbarEl.innerHTML = [
        btn('back', SVG_ICONS.back, '返回', { back: true }),
        btn('tool:ctx_score_range', SVG_ICONS.split, '区间', { active: activeTool === 'ctx_score_range' }),
        btn('score:align_first', SVG_ICONS.align, '首音对齐'),
        btn('score:auto_beat', SVG_ICONS.audioWave, '自动对拍'),
        btn('score:tempo_pop', SVG_ICONS.speed, '调速BPM', { accent: true }),
        btn('tool:ctx_nudge', SVG_ICONS.nudge, '微调', { active: activeTool === 'ctx_nudge' }),
        btn('tool:pip', SVG_ICONS.pip, '叠层样式', { active: activeTool === 'pip' }),
        btn('score:reset_full', SVG_ICONS.reset, '恢复全曲')
      ].join('');
    } else if (selection.kind === 'bgm') {
      toolbarEl.innerHTML = [
        btn('back', SVG_ICONS.back, '返回', { back: true }),
        btn('tool:ctx_vol', SVG_ICONS.soundOn, '音量', { active: activeTool === 'ctx_vol' }),
        btn('tool:ctx_nudge', SVG_ICONS.nudge, '微调', { active: activeTool === 'ctx_nudge' }),
        btn('bpm:reanalyze', SVG_ICONS.speed, '重测BPM'),
        btn('bgm:import', SVG_ICONS.upload, '换伴奏'),
        btn('bgm:remove', SVG_ICONS.trash, '移除', { danger: true })
      ].join('');
    } else if (selection.kind === 'overlay') {
      const ov = getSelectedOverlay(score);
      const editTool = ov?.kind === 'subtitle' ? 'subtitle' : (ov?.kind === 'sticker' ? 'sticker' : 'text');
      toolbarEl.innerHTML = [
        btn('back', SVG_ICONS.back, '返回', { back: true }),
        btn(`tool:${editTool}`, SVG_ICONS.edit, '编辑', { active: activeTool === editTool, accent: true }),
        btn('ov:split', SVG_ICONS.split, '分割'),
        btn('ov:dup', SVG_ICONS.copy, '复制'),
        btn('ov:delete', SVG_ICONS.trash, '删除', { danger: true }),
        btn('ov:center', SVG_ICONS.center, '居中'),
        btn('ov:full', SVG_ICONS.expand, '全片时长')
      ].join('');
    }
  }

  async function handleToolbarAction(act, triggerEl) {
    const score = getScore();
    const tce = getTCE();
    const ole = getOLE();
    if (!score) return;

    if (act === 'back') { setSelection(null); return; }
    if (act === 'tool:adjust_crop') {
      adjustSubTab = 'crop';
      activeTool = activeTool === 'adjust' ? null : 'adjust';
      renderToolbar(); renderSheet();
      return;
    }
    if (act.startsWith('tool:')) {
      toggleTool(act.slice(5));
      return;
    }
    if (act === 'vid:replace') { document.getElementById('fileInputLocalVideo')?.click(); return; }
    if (act === 'seg:split' && selection && tce) {
      const res = tce.splitSegmentAt(score, selection.kind, playheadSec);
      if (res.ok) {
        setSelection({ kind: selection.kind, id: res.rightId }, false);
        showToast?.(`已在 ${playheadSec.toFixed(2)}s 处分割片段`);
      } else {
        showToast?.('请将红色播放头移到该片段内部再点分割');
      }
      return;
    }
    if (act === 'seg:delete' && selection && tce) {
      tce.deleteSegment(score, selection.kind, selection.id, false);
      setSelection(null);
      showToast?.('已删除选中片段（可撤销）');
      return;
    }
    if (act === 'seg:ripple_delete' && selection && tce) {
      tce.deleteSegment(score, selection.kind, selection.id, true);
      setSelection(null);
      showToast?.('已波纹删除并左移后段（可撤销）');
      return;
    }
    if (act === 'seg:reset' && tce) {
      tce.resetSegments(score, false);
      setSelection(null);
      showToast?.('已恢复视频与音频完整原始长度');
      return;
    }
    if (act === 'aud:detach' && tce) {
      const res = tce.detachVideoAudio(score);
      if (res.ok) {
        const tc = tce.ensureScoreTimelineClip(score);
        const firstAud = tc.audioSegments[0];
        if (firstAud) setSelection({ kind: 'audio', id: firstAud.id });
        showToast?.('已分离原片音频轨（仍强绑定混音台「原片」通道，不新增轨）');
      } else if (res.reason === 'large_undecoded') {
        showToast?.('当前视频超过 220MB 未解码 PCM，暂不支持片段级音频分离；请直接拖动曲谱轨或微调对轨');
      } else {
        showToast?.('当前视频未检出可解码音轨，无法分离音频');
      }
      return;
    }
    if (act === 'aud:reattach' && tce) {
      tce.reattachVideoAudio(score);
      const tc = tce.ensureScoreTimelineClip(score);
      setSelection(tc.videoSegments[0] ? { kind: 'video', id: tc.videoSegments[0].id } : null);
      showToast?.('已恢复音画合并同步');
      return;
    }
    if (act === 'bpm:reanalyze') {
      const res = typeof BgmRuntime !== 'undefined' ? BgmRuntime.reanalyzeScoreAudio?.(score) : null;
      if (res?.estimatedBpm) {
        showToast?.(`重新测速完成：${res.estimatedBpm} BPM（置信度 ${Math.round((res.confidence || 0) * 100)}%）`);
        globalScope.OsfTempoSync?.refreshAlert?.({ force: true });
      } else {
        showToast?.('未能检出稳定节拍，可点击调速使用 Tap 点拍');
      }
      return;
    }
    if (act === 'score:align_first') {
      globalScope.TimelineDock?.autoAlignFirstNote?.(score, false);
      refresh();
      return;
    }
    if (act === 'score:auto_beat') {
      const wave = typeof BgmRuntime !== 'undefined' ? BgmRuntime.getActiveWaveData?.(score) : null;
      if (!wave?.buffer || typeof ScoreTimeMap?.buildVariableTempoAnchors !== 'function') {
        showToast?.('请先导入带音轨的视频或 BGM 伴奏');
        return;
      }
      try {
        const mono = wave.buffer.getChannelData(0);
        const anchors = ScoreTimeMap.buildVariableTempoAnchors(score, mono, wave.buffer.sampleRate);
        if (anchors && anchors.length) {
          const sync = ensureScoreAudioSync(score);
          const before = JSON.stringify(sync);
          sync.anchors = anchors;
          const after = JSON.stringify(sync);
          globalScope.CommandHistory?.push?.('自动变速对拍', () => { score.audioSync = JSON.parse(before); refresh(); }, () => { score.audioSync = JSON.parse(after); refresh(); });
          if (!score.isPublicDemo && typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
          showToast?.(`已生成 ${anchors.length} 个小节变速锚点（未裁剪视频）`);
          scheduleDraw();
        } else {
          showToast?.('未检测到足够的瞬态重拍，可双击时间标尺手动加锚点');
        }
      } catch (err) {
        showToast?.(`自动对拍失败：${err?.message || '未知错误'}`);
      }
      return;
    }
    if (act === 'score:tempo_pop') {
      globalScope.OsfTempoSync?.openPopover?.(triggerEl);
      return;
    }
    if (act === 'score:reset_full') {
      const sync = ensureScoreAudioSync(score);
      const prevSync = JSON.stringify(sync);
      const prevTrim = JSON.stringify(score.clipScoreTrim || null);
      sync.downbeatSec = 0;
      sync.anchors = [];
      if (typeof state !== 'undefined') state.vidScoreOffsetSec = 0;
      score.clipScoreTrim = { enabled: false, startBar: 1, endBar: Math.max(1, score.measures?.length || 1) };
      const nextSync = JSON.stringify(sync);
      const nextTrim = JSON.stringify(score.clipScoreTrim);
      globalScope.CommandHistory?.push?.('恢复曲谱完整起拍与区间', () => { score.audioSync = JSON.parse(prevSync); score.clipScoreTrim = JSON.parse(prevTrim); tce?.notifyChanged?.(score); }, () => { score.audioSync = JSON.parse(nextSync); score.clipScoreTrim = JSON.parse(nextTrim); tce?.notifyChanged?.(score); });
      tce?.notifyChanged?.(score);
      showToast?.('已恢复曲谱全曲显示与 0.00s 起拍');
      return;
    }
    if (act === 'bgm:import') { globalScope.TimelineDock?.importBgm?.(); return; }
    if (act === 'bgm:remove') {
      if (typeof BgmRuntime !== 'undefined') {
        BgmRuntime.stop?.();
        BgmRuntime.buffers?.delete?.(score.id);
      }
      const sync = ensureScoreAudioSync(score);
      sync.bgmName = '';
      setSelection(null);
      showToast?.('已移除 BGM 伴奏');
      return;
    }
    if (act === 'ov:split' && selection?.kind === 'overlay' && ole) {
      const rid = ole.splitItemAt(score, selection.id, playheadSec);
      if (rid) { setSelection({ kind: 'overlay', id: rid }, false); showToast?.('已分割图层'); }
      else showToast?.('请将红色播放头移到该图层内部再分割');
      return;
    }
    if (act === 'ov:dup' && selection?.kind === 'overlay' && ole) {
      const cid = ole.duplicateItem(score, selection.id);
      if (cid) { setSelection({ kind: 'overlay', id: cid }, false); showToast?.('已复制图层'); }
      return;
    }
    if (act === 'ov:delete' && selection?.kind === 'overlay' && ole) {
      ole.deleteItem(score, selection.id);
      setSelection(null);
      showToast?.('已删除图层');
      return;
    }
    if (act === 'ov:center' && selection?.kind === 'overlay' && ole) {
      ole.updateItem(score, selection.id, { cx: 0.5 }, '图层水平居中');
      return;
    }
    if (act === 'ov:full' && selection?.kind === 'overlay' && ole) {
      ole.updateItem(score, selection.id, { startSec: 0, endSec: round3(getTotalDur(score)) }, '图层铺满全片时长');
      return;
    }
  }

  // =========================================================================
  // Floating Compact Frosted Tool Sheet (Above Bottom Bar)
  // =========================================================================
  function mutateVidBox(label, fn) {
    if (typeof state === 'undefined' || !state.vidOvBox) return;
    const prev = JSON.stringify(state.vidOvBox);
    fn(state.vidOvBox);
    const next = JSON.stringify(state.vidOvBox);
    if (prev !== next) {
      if (typeof saveClipPlacement === 'function') saveClipPlacement();
      if (typeof syncVideoOverlayControlsUI === 'function') syncVideoOverlayControlsUI();
      if (typeof refreshClipControls === 'function') refreshClipControls();
      if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
      globalScope.WindowController?.refresh?.();
      globalScope.CommandHistory?.push?.(label, () => {
        state.vidOvBox = JSON.parse(prev);
        if (typeof saveClipPlacement === 'function') saveClipPlacement();
        if (typeof syncVideoOverlayControlsUI === 'function') syncVideoOverlayControlsUI();
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
        renderSheet();
      }, () => {
        state.vidOvBox = JSON.parse(next);
        if (typeof saveClipPlacement === 'function') saveClipPlacement();
        if (typeof syncVideoOverlayControlsUI === 'function') syncVideoOverlayControlsUI();
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
        renderSheet();
      });
    }
  }

  function renderSheet() {
    if (!sheetEl) return;
    const score = getScore();
    if (!activeTool || !score) {
      sheetEl.hidden = true;
      sheetEl.innerHTML = '';
      return;
    }
    const box = state.vidOvBox || {};
    const va = (box.vidAdjust ||= { brightness: 100, contrast: 100, saturate: 100, exposure: 0, temperature: 0, tint: 0, cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0, fitMode: 'contain' });
    const blur = (va.blur ||= { mode: 'off', radius: 14, dim: 22, feather: 22 });
    const tce = getTCE();
    const ole = getOLE();
    const sync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(score) : { mix: {} };
    let title = '';
    let body = '';

    if (activeTool === 'pip') {
      title = '画中画 · 谱面叠层';
      const vis = score.layoutConfig?.modules?.scoreOverlay?.visible !== false;
      const cam = state.vidOverlayKind === 'standing'
        ? 'standing'
        : (score.designOverlayExplicit === 'ribbon' ? 'ribbon' : 'follow_stage');
      body = `
        <div class="osf-jy-row-chips">
          <button type="button" data-pip-vis="${vis ? '0' : '1'}" aria-pressed="${vis}">${vis ? '叠谱显示：开' : '叠谱显示：关'}</button>
          <button type="button" data-pip-style="pure-alpha" aria-pressed="${box.style === 'pure-alpha' || box.style === 'pure-white'}">纯透明</button>
          <button type="button" data-pip-style="frosted-light" aria-pressed="${box.style === 'frosted-light'}">浅磨砂</button>
          <button type="button" data-pip-style="frosted-dark" aria-pressed="${box.style === 'frosted-dark'}">深磨砂</button>
          <button type="button" data-pip-pos="top">靠顶</button>
          <button type="button" data-pip-pos="mid">居中</button>
          <button type="button" data-pip-pos="bot">靠底</button>
          <button type="button" data-pip-neck="1" aria-pressed="${Boolean(box.neck)}">横向指板</button>
        </div>
        <div class="osf-jy-sliders">
          <label><span>谱面宽度</span><input type="range" data-box-rng="widthPct" min="25" max="100" step="1" value="${Math.round(box.widthPct || 94)}"><output>${Math.round(box.widthPct || 94)}%</output></label>
          <label><span>谱面高度</span><input type="range" data-box-rng="heightPct" min="10" max="85" step="1" value="${Math.round(box.heightPct || 26)}"><output>${Math.round(box.heightPct || 26)}%</output></label>
          <label><span>谱面透明</span><input type="range" data-box-rng="scoreOpacity" min="10" max="100" step="1" value="${Math.round((box.scoreOpacity ?? 1) * 100)}"><output>${Math.round((box.scoreOpacity ?? 1) * 100)}%</output></label>
          <label><span>底板浓度</span><input type="range" data-box-rng="alpha" min="0" max="98" step="1" value="${Math.round((box.alpha ?? 0) * 100)}"><output>${Math.round((box.alpha ?? 0) * 100)}%</output></label>
          <label><span>谱面对比</span><input type="range" data-box-rng="scoreContrast" min="60" max="180" step="1" value="${Math.round(box.scoreContrast ?? 100)}"><output>${Math.round(box.scoreContrast ?? 100)}%</output></label>
          <label><span>描边晕染</span><input type="range" data-box-rng="scoreStroke" min="0" max="4" step="0.2" value="${Number(box.scoreStroke ?? 0).toFixed(1)}"><output>${Number(box.scoreStroke ?? 0).toFixed(1)}px</output></label>
          <label><span>淡入 (秒)</span><input type="range" data-box-rng="fadeIn" min="0" max="5" step="0.1" value="${Number(box.fadeIn || 0).toFixed(1)}"><output>${Number(box.fadeIn || 0).toFixed(1)}s</output></label>
          <label><span>淡出 (秒)</span><input type="range" data-box-rng="fadeOut" min="0" max="5" step="0.1" value="${Number(box.fadeOut || 0).toFixed(1)}"><output>${Number(box.fadeOut || 0).toFixed(1)}s</output></label>
        </div>
        <div class="osf-jy-row-chips">
          <span class="osf-jy-cap">滚动</span>
          ${[['follow_stage', '随谱面页'], ['ribbon', '连续履带'], ['standing', '立式舞台']].map(([k, l]) => `<button type="button" data-pip-flow="${k}" aria-pressed="${cam === k}">${l}</button>`).join('')}
        </div>
      `;
    } else if (activeTool === 'aspect') {
      title = '画幅比例';
      const hasVid = Boolean(tce?.hasRealVideo?.());
      const cur = state.vidAspectMode || 'sync_stage';
      const opts = [
        ...(hasVid ? [['native_vid', '贴合原片']] : []),
        ['score_only', '仅有谱面'],
        ['sync_stage', '随谱面设计'],
        ['16:9', '16:9 横屏'],
        ['9:16', '9:16 竖屏'],
        ['3:4', '3:4 小红书'],
        ['4:3', '4:3 经典'],
        ['1:1', '1:1 方形'],
        ['21:9', '21:9 电影']
      ];
      body = `<div class="osf-jy-row-chips">${opts.map(([k, l]) => `<button type="button" data-jy-aspect="${k}" aria-pressed="${cur === k}">${l}</button>`).join('')}</div>`;
    } else if (activeTool === 'background') {
      title = '背景与谱面墨色';
      const hasVid = Boolean(tce?.hasRealVideo?.());
      const bg = typeof clipBackground === 'function' ? clipBackground() : (box.background || 'alpha');
      const curInk = box.customInkActive && box.inkColor ? box.inkColor : (score.designPalette?.ink || 'auto');
      const bgOpts = [
        ...(hasVid ? [['video', '原视频']] : []),
        ['alpha', '透明 Alpha'],
        ['white', '纯白底'],
        ['black', '黑底白谱'],
        ['green', '绿幕']
      ];
      body = `
        <div class="osf-jy-row-chips">
          <span class="osf-jy-cap">背景</span>
          ${bgOpts.map(([k, l]) => `<button type="button" data-jy-bg="${k}" aria-pressed="${bg === k}">${l}</button>`).join('')}
        </div>
        <div class="osf-jy-row-chips" style="margin-top:6px;">
          <span class="osf-jy-cap">墨色</span>
          ${INK_SWATCHES.map((sw) => `<button type="button" class="osf-jy-swatch-btn" data-jy-ink="${sw.id}" aria-pressed="${curInk === sw.id}" title="${sw.label}"><span class="osf-jy-dot" style="background:${sw.color}"></span><span>${sw.label}</span></button>`).join('')}
        </div>
      `;
    } else if (activeTool === 'adjust') {
      title = '画面调节（含裁剪 · 模糊 · 调色）';
      const presets = globalScope.StudioColorGrade?.STUDIO_COLOR_PRESETS || {};
      body = `
        <div class="osf-jy-subtabs">
          <button type="button" data-adj-tab="crop" aria-pressed="${adjustSubTab === 'crop'}">画面裁剪</button>
          <button type="button" data-adj-tab="blur" aria-pressed="${adjustSubTab === 'blur'}">背景模糊</button>
          <button type="button" data-adj-tab="color" aria-pressed="${adjustSubTab === 'color'}">调色 / LUT</button>
          <button type="button" class="osf-jy-mini-reset" data-adj-reset="1">全部复位</button>
        </div>
        ${adjustSubTab === 'crop' ? `
          <div class="osf-jy-row-chips">
            <button type="button" data-adj-fit="contain" aria-pressed="${va.fitMode !== 'cover'}">完整显示（默认不裁边）</button>
            <button type="button" data-adj-fit="cover" aria-pressed="${va.fitMode === 'cover'}">铺满画幅</button>
            <button type="button" data-adj-reset-crop="1">清零裁剪</button>
          </div>
          <div class="osf-jy-sliders">
            <label><span>上裁</span><input type="range" data-va-rng="cropTop" min="0" max="35" step="1" value="${Math.round(va.cropTop || 0)}"><output>${Math.round(va.cropTop || 0)}%</output></label>
            <label><span>下裁</span><input type="range" data-va-rng="cropBottom" min="0" max="35" step="1" value="${Math.round(va.cropBottom || 0)}"><output>${Math.round(va.cropBottom || 0)}%</output></label>
            <label><span>左裁</span><input type="range" data-va-rng="cropLeft" min="0" max="35" step="1" value="${Math.round(va.cropLeft || 0)}"><output>${Math.round(va.cropLeft || 0)}%</output></label>
            <label><span>右裁</span><input type="range" data-va-rng="cropRight" min="0" max="35" step="1" value="${Math.round(va.cropRight || 0)}"><output>${Math.round(va.cropRight || 0)}%</output></label>
          </div>
        ` : adjustSubTab === 'blur' ? `
          <div class="osf-jy-row-chips">
            ${[['off', '关闭'], ['score_band', '叠谱底带'], ['bottom', '底部柔焦'], ['top_bottom', '上下渐变'], ['full', '全局模糊']].map(([k, l]) => `<button type="button" data-blur-mode="${k}" aria-pressed="${(blur.mode || 'off') === k}">${l}</button>`).join('')}
          </div>
          <div class="osf-jy-sliders">
            <label><span>模糊强度</span><input type="range" data-blur-rng="radius" min="0" max="42" step="1" value="${Math.round(blur.radius ?? 14)}"><output>${Math.round(blur.radius ?? 14)}px</output></label>
            <label><span>背景压暗</span><input type="range" data-blur-rng="dim" min="0" max="75" step="1" value="${Math.round(blur.dim ?? 22)}"><output>${Math.round(blur.dim ?? 22)}%</output></label>
            <label><span>边缘羽化</span><input type="range" data-blur-rng="feather" min="0" max="60" step="1" value="${Math.round(blur.feather ?? 22)}"><output>${Math.round(blur.feather ?? 22)}%</output></label>
          </div>
        ` : `
          <div class="osf-jy-row-chips">
            ${Object.entries(presets).map(([k, p]) => `<button type="button" data-clr-preset="${k}" aria-pressed="${(va.colorPreset || 'none') === k}">${esc(p.label)}</button>`).join('')}
            <button type="button" data-lut-pick="1">导入 .cube LUT</button>
            ${va.lutName ? `<button type="button" data-lut-clear="1">清除 ${esc(va.lutName.slice(0, 12))}</button>` : ''}
          </div>
          <div class="osf-jy-sliders">
            <label><span>亮度</span><input type="range" data-va-rng="brightness" min="50" max="150" step="1" value="${Math.round(va.brightness ?? 100)}"><output>${Math.round(va.brightness ?? 100)}%</output></label>
            <label><span>对比度</span><input type="range" data-va-rng="contrast" min="50" max="160" step="1" value="${Math.round(va.contrast ?? 100)}"><output>${Math.round(va.contrast ?? 100)}%</output></label>
            <label><span>饱和度</span><input type="range" data-va-rng="saturate" min="0" max="180" step="1" value="${Math.round(va.saturate ?? 100)}"><output>${Math.round(va.saturate ?? 100)}%</output></label>
            <label><span>曝光</span><input type="range" data-va-rng="exposure" min="-1.5" max="1.5" step="0.05" value="${Number(va.exposure || 0).toFixed(2)}"><output>${Number(va.exposure || 0).toFixed(2)}</output></label>
            <label><span>色温</span><input type="range" data-va-rng="temperature" min="-40" max="40" step="1" value="${Math.round(va.temperature || 0)}"><output>${Math.round(va.temperature || 0)}</output></label>
            <label><span>色调</span><input type="range" data-va-rng="tint" min="-40" max="40" step="1" value="${Math.round(va.tint || 0)}"><output>${Math.round(va.tint || 0)}</output></label>
          </div>
        `}
      `;
    } else if (activeTool === 'text' && ole) {
      title = '文本图层（可直接在视频画布拖动定位）';
      const ol = ole.ensureScoreOverlayLayers(score);
      const texts = ol.items.filter((x) => x.kind === 'text');
      const cur = (selection?.kind === 'overlay' && texts.find((x) => x.id === selection.id)) || texts[texts.length - 1] || null;
      const miss = cur ? ole.getMissingExportChars(cur.text) : [];
      body = `
        <div class="osf-jy-row-chips">
          <button type="button" class="is-primary-chip" data-txt-add="1">${SVG_ICONS.plus}<span>新建文字</span></button>
          ${texts.map((t, i) => `<button type="button" data-ov-pick="${t.id}" aria-pressed="${cur?.id === t.id}">${esc((t.text || `文字${i + 1}`).slice(0, 10))}</button>`).join('')}
        </div>
        ${cur ? `
          <div class="osf-jy-text-editor">
            <input type="text" id="osfJyTextInput" class="osf-jy-input" value="${esc(cur.text)}" placeholder="输入标题或说明文字…" data-ov-id="${cur.id}" />
            ${miss.length ? `<div class="osf-jy-warn">提示：离线商用字体暂缺「${esc(miss.join(''))}」，导出时请替换为常用字。</div>` : ''}
            <div class="osf-jy-row-chips">
              <button type="button" data-ov-font="sans" aria-pressed="${cur.fontFamily !== 'serif'}">无衬线 Inter</button>
              <button type="button" data-ov-font="serif" aria-pressed="${cur.fontFamily === 'serif'}">衬线 Garamond</button>
              <button type="button" data-ov-bold="1" aria-pressed="${cur.bold !== false}">加粗</button>
              <button type="button" data-ov-stroke="1" aria-pressed="${cur.stroke !== false}">描边</button>
              ${[['none', '无动效'], ['fade', '淡入'], ['rise', '上滑'], ['pop', '弹入']].map(([k, l]) => `<button type="button" data-ov-anim="${k}" aria-pressed="${cur.anim === k}">${l}</button>`).join('')}
            </div>
            <div class="osf-jy-row-chips">
              <span class="osf-jy-cap">字色</span>
              ${TEXT_SWATCHES.map((c) => `<button type="button" class="osf-jy-clr-dot ${cur.color.toUpperCase() === c ? 'is-on' : ''}" data-ov-color="${c}" style="background:${c}" title="${c}"></button>`).join('')}
            </div>
            <div class="osf-jy-sliders">
              <label><span>字号</span><input type="range" data-ov-rng="fontSize" min="14" max="88" step="1" value="${Math.round(cur.fontSize || 34)}"><output>${Math.round(cur.fontSize || 34)}</output></label>
              <label><span>底框浓度</span><input type="range" data-ov-rng="bgAlpha" min="0" max="92" step="2" value="${Math.round((cur.bgAlpha ?? 0.44) * 100)}"><output>${Math.round((cur.bgAlpha ?? 0.44) * 100)}%</output></label>
              <label><span>透明度</span><input type="range" data-ov-rng="opacity" min="10" max="100" step="2" value="${Math.round((cur.opacity ?? 1) * 100)}"><output>${Math.round((cur.opacity ?? 1) * 100)}%</output></label>
              <label><span>旋转</span><input type="range" data-ov-rng="rotation" min="-45" max="45" step="1" value="${Math.round(cur.rotation || 0)}"><output>${Math.round(cur.rotation || 0)}°</output></label>
            </div>
          </div>
        ` : '<p class="osf-jy-hint">点击「新建文字」在当前播放头添加矢量标题，全部采用 SIL OFL 1.1 免费商用字体。</p>'}
      `;
    } else if (activeTool === 'subtitle' && ole) {
      title = '字幕（支持 SRT / LRC 导入导出）';
      const ol = ole.ensureScoreOverlayLayers(score);
      const subs = ol.items.filter((x) => x.kind === 'subtitle').sort((a, b) => a.startSec - b.startSec);
      const st = ol.subtitleStyle;
      const cur = (selection?.kind === 'overlay' && subs.find((x) => x.id === selection.id))
        || subs.find((x) => playheadSec >= x.startSec && playheadSec <= x.endSec)
        || subs[0] || null;
      const miss = cur ? ole.getMissingExportChars(cur.text) : [];
      body = `
        <div class="osf-jy-row-chips">
          <button type="button" class="is-primary-chip" data-sub-add="1">${SVG_ICONS.plus}<span>当前位置加字幕</span></button>
          <button type="button" data-sub-import="1">${SVG_ICONS.upload}<span>导入 SRT / LRC</span></button>
          ${subs.length ? `<button type="button" data-sub-export="1">${SVG_ICONS.download}<span>导出 SRT</span></button>` : ''}
          ${subs.length ? `<button type="button" class="is-danger-chip" data-sub-clear="1">清空 (${subs.length})</button>` : ''}
        </div>
        ${cur ? `
          <input type="text" id="osfJySubInput" class="osf-jy-input" value="${esc(cur.text)}" placeholder="编辑当前字幕…" data-ov-id="${cur.id}" style="margin-top:5px;" />
          ${miss.length ? `<div class="osf-jy-warn">离线字体暂缺「${esc(miss.join(''))}」</div>` : ''}
        ` : ''}
        ${subs.length ? `
          <div class="osf-jy-sub-list">
            ${subs.slice(0, 24).map((s) => `
              <button type="button" class="osf-jy-sub-row ${cur?.id === s.id ? 'is-on' : ''}" data-sub-jump="${s.id}">
                <span class="osf-jy-sub-tm">${fmtTimecode(s.startSec)}</span>
                <span class="osf-jy-sub-tx">${esc(s.text)}</span>
              </button>
            `).join('')}
            ${subs.length > 24 ? `<div class="osf-jy-hint">还有 ${subs.length - 24} 条字幕，可在时间轴点击编辑。</div>` : ''}
          </div>
        ` : '<p class="osf-jy-hint">点击「当前位置加字幕」或导入 <code>.srt</code> / <code>.lrc</code> 歌词文件。</p>'}
        <div class="osf-jy-sliders" style="margin-top:4px;">
          <label><span>统一字号</span><input type="range" data-subst-rng="fontSize" min="16" max="64" step="1" value="${Math.round(st.fontSize || 30)}"><output>${Math.round(st.fontSize || 30)}</output></label>
          <label><span>垂直位置</span><input type="range" data-subst-rng="yPct" min="12" max="95" step="1" value="${Math.round(st.yPct || 89)}"><output>${Math.round(st.yPct || 89)}%</output></label>
          <label><span>底条浓度</span><input type="range" data-subst-rng="bgAlpha" min="0" max="90" step="2" value="${Math.round((st.bgAlpha ?? 0.58) * 100)}"><output>${Math.round((st.bgAlpha ?? 0.58) * 100)}%</output></label>
        </div>
      `;
    } else if (activeTool === 'sticker' && ole) {
      title = '纯矢量贴纸与音乐标注';
      const cur = getSelectedOverlay(score);
      const isStk = cur?.kind === 'sticker';
      body = `
        <div class="osf-jy-stk-grid">
          ${ole.STICKER_DEFS.map((d) => `
            <button type="button" class="osf-jy-stk-btn" data-stk-add="${d.id}" style="--stk-col:${d.defaultColor}">
              <span class="osf-jy-stk-ico">${ole.getStickerSvgIcon(d.id)}</span>
              <span>${esc(d.label)}</span>
            </button>
          `).join('')}
        </div>
        ${isStk ? `
          <div class="osf-jy-stk-edit">
            <input type="text" id="osfJyStkText" class="osf-jy-input" value="${esc(cur.text || '')}" placeholder="标注文字（留空为纯图形）" data-ov-id="${cur.id}" />
            <div class="osf-jy-row-chips">
              <span class="osf-jy-cap">配色</span>
              ${TEXT_SWATCHES.map((c) => `<button type="button" class="osf-jy-clr-dot ${cur.color.toUpperCase() === c ? 'is-on' : ''}" data-ov-color="${c}" style="background:${c}"></button>`).join('')}
            </div>
            <div class="osf-jy-sliders">
              <label><span>缩放</span><input type="range" data-ov-rng="scale" min="40" max="240" step="5" value="${Math.round((cur.scale || 1) * 100)}"><output>${Math.round((cur.scale || 1) * 100)}%</output></label>
              <label><span>旋转</span><input type="range" data-ov-rng="rotation" min="-180" max="180" step="5" value="${Math.round(cur.rotation || 0)}"><output>${Math.round(cur.rotation || 0)}°</output></label>
              <label><span>透明度</span><input type="range" data-ov-rng="opacity" min="10" max="100" step="2" value="${Math.round((cur.opacity ?? 1) * 100)}"><output>${Math.round((cur.opacity ?? 1) * 100)}%</output></label>
            </div>
          </div>
        ` : ''}
      `;
    } else if (activeTool === 'template' && ole) {
      title = '一键版式模板（不改动画面裁剪与片段）';
      const activeTpl = ole.ensureScoreOverlayLayers(score).activeTemplate || 'none';
      body = `
        <div class="osf-jy-tpl-grid">
          ${ole.TEMPLATE_DEFS.map((t) => `
            <button type="button" class="osf-jy-tpl-card ${activeTpl === t.id ? 'is-on' : ''}" data-tpl-apply="${t.id}" style="--tpl-col:${t.accent}">
              <div class="osf-jy-tpl-bar"></div>
              <strong>${esc(t.name)}</strong>
              <span>${esc(t.desc)}</span>
            </button>
          `).join('')}
        </div>
      `;
    } else if (activeTool === 'ctx_vol') {
      const isBgm = selection?.kind === 'bgm';
      const seg = getSelectedSegment(score);
      const chKey = isBgm ? 'bgm' : 'video';
      const chVol = Math.round(clamp(Number(sync.mix[`${chKey}Vol`] ?? 1), 0, 1.5) * 100);
      const chMuted = Boolean(sync.mix[`${chKey}Muted`]);
      title = isBgm ? 'BGM 伴奏音量' : '原片音轨音量（与混音台同轨联动）';
      body = `
        <div class="osf-jy-sliders">
          <label><span>轨道音量</span><input type="range" data-ch-vol="${chKey}" min="0" max="150" step="1" value="${chVol}"><output>${chVol}%</output></label>
          ${seg && selection?.kind === 'audio' ? `<label><span>片段增益</span><input type="range" data-seg-gain="1" min="0" max="200" step="2" value="${Math.round((seg.gain ?? 1) * 100)}"><output>${Math.round((seg.gain ?? 1) * 100)}%</output></label>` : ''}
        </div>
        <div class="osf-jy-row-chips">
          <button type="button" data-ch-mute="${chKey}" aria-pressed="${chMuted}">${chMuted ? '已静音（点此取消）' : '整轨静音'}</button>
          ${seg ? `<button type="button" data-seg-mute="1" aria-pressed="${Boolean(seg.muted)}">${seg.muted ? '取消片段静音' : '仅此片段静音'}</button>` : ''}
        </div>
      `;
    } else if (activeTool === 'ctx_speed') {
      const seg = getSelectedSegment(score);
      const sp = Number(seg?.speed || 1);
      title = '视频片段变速';
      body = `
        <div class="osf-jy-row-chips">
          ${[0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => `<button type="button" data-seg-spd="${v}" aria-pressed="${Math.abs(sp - v) < 0.02}">${v}×</button>`).join('')}
        </div>
        <div class="osf-jy-sliders">
          <label><span>精细倍速</span><input type="range" data-seg-spd-rng="1" min="0.25" max="3" step="0.05" value="${sp.toFixed(2)}"><output>${sp.toFixed(2)}×</output></label>
        </div>
      `;
    } else if (activeTool === 'ctx_fade') {
      const seg = getSelectedSegment(score);
      title = '分离音频淡入 / 淡出';
      body = `
        <div class="osf-jy-sliders">
          <label><span>淡入时长</span><input type="range" data-seg-fade="fadeIn" min="0" max="5" step="0.05" value="${Number(seg?.fadeIn || 0).toFixed(2)}"><output>${Number(seg?.fadeIn || 0).toFixed(2)}s</output></label>
          <label><span>淡出时长</span><input type="range" data-seg-fade="fadeOut" min="0" max="5" step="0.05" value="${Number(seg?.fadeOut || 0).toFixed(2)}"><output>${Number(seg?.fadeOut || 0).toFixed(2)}s</output></label>
        </div>
      `;
    } else if (activeTool === 'ctx_nudge') {
      const kind = selection?.kind || 'score';
      const curVal = kind === 'score'
        ? `当前起拍 ${(Number(sync.downbeatSec) || 0).toFixed(3)}s`
        : (kind === 'bgm' ? `当前偏移 ${(-(Number(sync.mix.bgmOffsetMs) || 0))}ms` : `已选片段起点 ${(getSelectedSegment(score)?.timelineStart || 0).toFixed(3)}s`);
      title = `精准对轨微调 · ${curVal}`;
      body = `
        <div class="osf-jy-row-chips">
          ${[-200, -50, -10, 10, 50, 200].map((ms) => `<button type="button" data-nudge-ms="${ms}">${ms > 0 ? `+${ms}` : ms}ms</button>`).join('')}
        </div>
      `;
    } else if (activeTool === 'ctx_end') {
      const tc = tce?.ensureScoreTimelineClip?.(score);
      const em = tc?.videoEndMode || 'hold';
      title = '视频短于曲谱时的结尾处理';
      body = `
        <div class="osf-jy-row-chips">
          <button type="button" data-vid-end="hold" aria-pressed="${em === 'hold'}">定格末帧（默认）</button>
          <button type="button" data-vid-end="blank" aria-pressed="${em === 'blank'}">黑场 / 透明</button>
          <button type="button" data-vid-end="loop" aria-pressed="${em === 'loop'}">循环续播</button>
        </div>
      `;
    } else if (activeTool === 'ctx_score_range') {
      const nBars = Math.max(1, score.measures?.length || 1);
      const ct = typeof ensureScoreClipTrim === 'function' ? ensureScoreClipTrim(score) : (score.clipScoreTrim ||= { enabled: false, startBar: 1, endBar: nBars });
      title = `曲谱显示区间（共 ${nBars} 小节 · 非破坏性）`;
      body = `
        <div class="osf-jy-sliders">
          <label><span>起始小节</span><input type="range" data-sc-bar="startBar" min="1" max="${nBars}" step="1" value="${ct.startBar || 1}"><output>M${ct.startBar || 1}</output></label>
          <label><span>结束小节</span><input type="range" data-sc-bar="endBar" min="1" max="${nBars}" step="1" value="${ct.endBar || nBars}"><output>M${ct.endBar || nBars}</output></label>
        </div>
        <div class="osf-jy-row-chips">
          <button type="button" data-sc-bar-reset="1">恢复全曲 (M1–M${nBars})</button>
        </div>
      `;
    }

    sheetEl.hidden = false;
    sheetEl.innerHTML = `
      <div class="osf-jy-sheet-head">
        <strong>${esc(title)}</strong>
        <button type="button" class="osf-jy-sheet-close" id="osfJySheetClose" aria-label="收起面板">×</button>
      </div>
      <div class="osf-jy-sheet-body clean-scroll">${body}</div>
    `;
    bindSheetEvents(score);
  }

  function bindSheetEvents(score) {
    if (!sheetEl) return;
    const tce = getTCE();
    const ole = getOLE();
    sheetEl.querySelector('#osfJySheetClose')?.addEventListener('click', () => {
      activeTool = null; renderToolbar(); renderSheet();
    });

    // PIP
    sheetEl.querySelectorAll('[data-pip-vis]').forEach((b) => {
      b.onclick = () => {
        score.layoutConfig ||= { modules: {} };
        score.layoutConfig.modules ||= {};
        score.layoutConfig.modules.scoreOverlay = { ...(score.layoutConfig.modules.scoreOverlay || {}), visible: b.dataset.pipVis === '1' };
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
        renderSheet();
      };
    });
    sheetEl.querySelectorAll('[data-pip-style]').forEach((b) => {
      b.onclick = () => {
        const st = b.dataset.pipStyle;
        mutateVidBox('切换叠谱底板样式', (bx) => {
          bx.style = st;
          if (st === 'pure-alpha') bx.alpha = 0;
          else if ((bx.alpha || 0) < 0.25) bx.alpha = st === 'frosted-dark' ? 0.58 : 0.86;
        });
        renderSheet();
      };
    });
    sheetEl.querySelectorAll('[data-pip-pos]').forEach((b) => {
      b.onclick = () => {
        const cy = b.dataset.pipPos === 'top' ? 0.16 : (b.dataset.pipPos === 'mid' ? 0.5 : 0.82);
        mutateVidBox('调整叠谱位置', (bx) => { bx.cx = 0.5; bx.cy = cy; });
      };
    });
    sheetEl.querySelector('[data-pip-neck]')?.addEventListener('click', () => {
      mutateVidBox('切换横向指板', (bx) => { bx.neck = !bx.neck; });
      renderSheet();
    });
    sheetEl.querySelectorAll('[data-pip-flow]').forEach((b) => {
      b.onclick = () => {
        const mode = b.dataset.pipFlow;
        if (mode === 'standing') {
          state.vidOverlayKind = 'standing';
          delete score.designOverlayExplicit;
        } else if (mode === 'ribbon') {
          state.vidOverlayKind = 'ribbon';
          score.designOverlayExplicit = 'ribbon';
        } else {
          state.vidOverlayKind = 'ribbon';
          delete score.designOverlayExplicit;
        }
        if (!score.isPublicDemo && typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
        renderSheet();
      };
    });
    sheetEl.querySelectorAll('[data-box-rng]').forEach((inp) => {
      const k = inp.dataset.boxRng;
      let snap = null;
      inp.oninput = () => {
        if (!snap) snap = JSON.stringify(state.vidOvBox);
        const v = Number(inp.value);
        const out = inp.parentElement.querySelector('output');
        if (k === 'scoreOpacity' || k === 'alpha') {
          state.vidOvBox[k] = +(v / 100).toFixed(2);
          if (out) out.textContent = `${Math.round(v)}%`;
        } else if (k === 'scoreStroke') {
          state.vidOvBox[k] = v;
          if (out) out.textContent = `${v.toFixed(1)}px`;
        } else if (k === 'fadeIn' || k === 'fadeOut') {
          state.vidOvBox[k] = v;
          if (out) out.textContent = `${v.toFixed(1)}s`;
        } else {
          state.vidOvBox[k] = Math.round(v);
          if (out) out.textContent = `${Math.round(v)}%`;
        }
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
      };
      inp.onchange = () => {
        if (!snap) return;
        const after = JSON.stringify(state.vidOvBox);
        const before = snap; snap = null;
        if (before !== after) {
          if (typeof saveClipPlacement === 'function') saveClipPlacement();
          globalScope.CommandHistory?.push?.('调节叠谱参数', () => { state.vidOvBox = JSON.parse(before); renderVideoCompositeFrame?.(playheadSec, false); renderSheet(); }, () => { state.vidOvBox = JSON.parse(after); renderVideoCompositeFrame?.(playheadSec, false); renderSheet(); });
        }
      };
    });

    // Aspect
    sheetEl.querySelectorAll('[data-jy-aspect]').forEach((b) => {
      b.onclick = () => {
        if (typeof applyVideoStudioAspectRatioSync === 'function') applyVideoStudioAspectRatioSync(b.dataset.jyAspect, true);
        if (typeof saveClipPlacement === 'function') saveClipPlacement();
        renderSheet();
      };
    });

    // Background & Ink
    sheetEl.querySelectorAll('[data-jy-bg]').forEach((b) => {
      b.onclick = () => {
        const v = b.dataset.jyBg;
        mutateVidBox('切换背景底色', (bx) => { bx.background = v; });
        const sel = document.getElementById('clipBg');
        if (sel) sel.value = v;
        if (typeof refreshClipControls === 'function') refreshClipControls();
        if (typeof syncAdaptiveCheckerTone === 'function') syncAdaptiveCheckerTone(score);
        renderSheet();
      };
    });
    sheetEl.querySelectorAll('[data-jy-ink]').forEach((b) => {
      b.onclick = () => {
        const c = b.dataset.jyInk;
        mutateVidBox('切换谱面墨色', (bx) => {
          if (c === 'auto') {
            bx.customInkActive = false;
            if (score.designPalette) delete score.designPalette.ink;
          } else {
            bx.customInkActive = true;
            bx.inkColor = c;
            score.designPalette = { ...(score.designPalette || {}), ink: c };
          }
        });
        if (!score.isPublicDemo && typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
        if (typeof syncAdaptiveCheckerTone === 'function') syncAdaptiveCheckerTone(score);
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
        renderSheet();
      };
    });

    // Adjust tabs / Crop / Blur / Color
    sheetEl.querySelectorAll('[data-adj-tab]').forEach((b) => {
      b.onclick = () => { adjustSubTab = b.dataset.adjTab; renderSheet(); };
    });
    sheetEl.querySelector('[data-adj-reset]')?.addEventListener('click', () => {
      globalScope.StudioColorGrade?.setActiveCubeLut?.(null);
      mutateVidBox('复位视频调节', (bx) => {
        bx.vidAdjust = { brightness: 100, contrast: 100, saturate: 100, exposure: 0, temperature: 0, tint: 0, colorPreset: 'none', lutName: '', cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0, fitMode: 'contain', blur: { mode: 'off', radius: 14, dim: 22, feather: 22 } };
      });
      renderSheet();
    });
    sheetEl.querySelector('[data-adj-reset-crop]')?.addEventListener('click', () => {
      mutateVidBox('清零画面裁剪', (bx) => {
        bx.vidAdjust = { ...(bx.vidAdjust || {}), cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0, fitMode: 'contain' };
      });
      renderSheet();
    });
    sheetEl.querySelectorAll('[data-adj-fit]').forEach((b) => {
      b.onclick = () => {
        mutateVidBox('切换画面适配', (bx) => { bx.vidAdjust = { ...(bx.vidAdjust || {}), fitMode: b.dataset.adjFit }; });
        renderSheet();
      };
    });
    sheetEl.querySelectorAll('[data-va-rng]').forEach((inp) => {
      const k = inp.dataset.vaRng;
      let snap = null;
      inp.oninput = () => {
        if (!snap) snap = JSON.stringify(state.vidOvBox);
        const v = Number(inp.value);
        state.vidOvBox.vidAdjust ||= {};
        state.vidOvBox.vidAdjust[k] = v;
        const out = inp.parentElement.querySelector('output');
        if (out) out.textContent = k === 'exposure' ? v.toFixed(2) : (k === 'temperature' || k === 'tint' ? `${Math.round(v)}` : `${Math.round(v)}%`);
        if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(playheadSec, false);
      };
      inp.onchange = () => {
        if (!snap) return;
        const before = snap, after = JSON.stringify(state.vidOvBox); snap = null;
        if (before !== after) {
          saveClipPlacement?.();
          globalScope.CommandHistory?.push?.('调节视频画面', () => { state.vidOvBox = JSON.parse(before); renderVideoCompositeFrame?.(playheadSec, false); renderSheet(); }, () => { state.vidOvBox = JSON.parse(after); renderVideoCompositeFrame?.(playheadSec, false); renderSheet(); });
        }
      };
    });
    sheetEl.querySelectorAll('[data-blur-mode]').forEach((b) => {
      b.onclick = () => {
        mutateVidBox('切换背景模糊', (bx) => {
          bx.vidAdjust ||= {};
          bx.vidAdjust.blur = { ...(bx.vidAdjust.blur || { radius: 14, dim: 22, feather: 22 }), mode: b.dataset.blurMode };
        });
        renderSheet();
      };
    });
    sheetEl.querySelectorAll('[data-blur-rng]').forEach((inp) => {
      const k = inp.dataset.blurRng;
      inp.oninput = () => {
        state.vidOvBox.vidAdjust ||= {};
        state.vidOvBox.vidAdjust.blur ||= { mode: 'score_band', radius: 14, dim: 22, feather: 22 };
        if (state.vidOvBox.vidAdjust.blur.mode === 'off' && Number(inp.value) > 0) state.vidOvBox.vidAdjust.blur.mode = 'score_band';
        state.vidOvBox.vidAdjust.blur[k] = Number(inp.value);
        const out = inp.parentElement.querySelector('output');
        if (out) out.textContent = k === 'radius' ? `${Math.round(Number(inp.value))}px` : `${Math.round(Number(inp.value))}%`;
        renderVideoCompositeFrame?.(playheadSec, false);
      };
      inp.onchange = () => saveClipPlacement?.();
    });
    sheetEl.querySelectorAll('[data-clr-preset]').forEach((b) => {
      b.onclick = () => {
        const pid = b.dataset.clrPreset;
        const p = globalScope.StudioColorGrade?.STUDIO_COLOR_PRESETS?.[pid];
        if (!p) return;
        mutateVidBox(`套用调色：${p.label}`, (bx) => {
          bx.vidAdjust = { ...(bx.vidAdjust || {}), colorPreset: pid, brightness: p.brightness, contrast: p.contrast, saturate: p.saturate, exposure: p.exposure, temperature: p.temperature, tint: p.tint };
        });
        renderSheet();
      };
    });
    sheetEl.querySelector('[data-lut-pick]')?.addEventListener('click', () => lutFileInput?.click());
    sheetEl.querySelector('[data-lut-clear]')?.addEventListener('click', () => {
      globalScope.StudioColorGrade?.setActiveCubeLut?.(null);
      mutateVidBox('清除 3D LUT', (bx) => { if (bx.vidAdjust) bx.vidAdjust.lutName = ''; });
      renderSheet();
    });

    // Text / Subtitle / Sticker (Phase 2)
    sheetEl.querySelector('[data-txt-add]')?.addEventListener('click', () => {
      const it = ole.addTextItem(score, playheadSec);
      if (it) { selection = { kind: 'overlay', id: it.id }; renderToolbar(); renderSheet(); scheduleDraw(); }
    });
    sheetEl.querySelectorAll('[data-ov-pick]').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.ovPick;
        const it = ole.ensureScoreOverlayLayers(score).items.find((x) => x.id === id);
        selection = { kind: 'overlay', id };
        if (it && (playheadSec < it.startSec || playheadSec > it.endSec)) seekTo(it.startSec + 0.05);
        renderToolbar(); renderSheet(); scheduleDraw();
      };
    });
    const bindOvTextInp = (selId) => {
      const inp = sheetEl.querySelector(selId);
      if (!inp) return;
      const id = inp.dataset.ovId;
      let before = null;
      inp.oninput = () => {
        if (!before) before = JSON.stringify(ole.ensureScoreOverlayLayers(score));
        ole.updateItemLive(score, id, { text: inp.value });
        renderVideoCompositeFrame?.(playheadSec, false);
        scheduleDraw();
      };
      inp.onchange = () => {
        if (before) { ole.commitSnapshotUndo(score, '修改文字内容', before); before = null; }
        renderSheet();
      };
    };
    bindOvTextInp('#osfJyTextInput');
    bindOvTextInp('#osfJySubInput');
    bindOvTextInp('#osfJyStkText');

    const activeOvId = () => sheetEl.querySelector('[data-ov-id]')?.dataset.ovId || (selection?.kind === 'overlay' ? selection.id : null);
    sheetEl.querySelectorAll('[data-ov-font]').forEach((b) => {
      b.onclick = () => { const id = activeOvId(); if (id) { ole.updateItem(score, id, { fontFamily: b.dataset.ovFont }, '切换字体'); renderSheet(); } };
    });
    sheetEl.querySelector('[data-ov-bold]')?.addEventListener('click', () => {
      const id = activeOvId(); const it = ole.ensureScoreOverlayLayers(score).items.find((x) => x.id === id);
      if (it) { ole.updateItem(score, id, { bold: it.bold === false }, '切换粗体'); renderSheet(); }
    });
    sheetEl.querySelector('[data-ov-stroke]')?.addEventListener('click', () => {
      const id = activeOvId(); const it = ole.ensureScoreOverlayLayers(score).items.find((x) => x.id === id);
      if (it) { ole.updateItem(score, id, { stroke: it.stroke === false }, '切换描边'); renderSheet(); }
    });
    sheetEl.querySelectorAll('[data-ov-anim]').forEach((b) => {
      b.onclick = () => { const id = activeOvId(); if (id) { ole.updateItem(score, id, { anim: b.dataset.ovAnim }, '切换入场动效'); renderSheet(); } };
    });
    sheetEl.querySelectorAll('[data-ov-color]').forEach((b) => {
      b.onclick = () => { const id = activeOvId(); if (id) { ole.updateItem(score, id, { color: b.dataset.ovColor }, '切换图层配色'); renderSheet(); } };
    });
    sheetEl.querySelectorAll('[data-ov-rng]').forEach((inp) => {
      const k = inp.dataset.ovRng;
      let before = null;
      inp.oninput = () => {
        const id = activeOvId(); if (!id) return;
        if (!before) before = JSON.stringify(ole.ensureScoreOverlayLayers(score));
        const v = Number(inp.value);
        const out = inp.parentElement.querySelector('output');
        const patch = {};
        if (k === 'bgAlpha' || k === 'opacity' || k === 'scale') {
          patch[k] = +(v / 100).toFixed(2);
          if (out) out.textContent = `${Math.round(v)}%`;
        } else if (k === 'rotation') {
          patch[k] = Math.round(v);
          if (out) out.textContent = `${Math.round(v)}°`;
        } else {
          patch[k] = Math.round(v);
          if (out) out.textContent = `${Math.round(v)}`;
        }
        ole.updateItemLive(score, id, patch);
        renderVideoCompositeFrame?.(playheadSec, false);
      };
      inp.onchange = () => {
        if (before) { ole.commitSnapshotUndo(score, '调整图层样式', before); before = null; }
      };
    });

    // Subtitles
    sheetEl.querySelector('[data-sub-add]')?.addEventListener('click', () => {
      const it = ole.addSubtitleCue(score, playheadSec);
      if (it) { selection = { kind: 'overlay', id: it.id }; renderToolbar(); renderSheet(); scheduleDraw(); }
    });
    sheetEl.querySelector('[data-sub-import]')?.addEventListener('click', () => subFileInput?.click());
    sheetEl.querySelector('[data-sub-export]')?.addEventListener('click', () => {
      const srt = ole.exportSrt(score);
      if (!srt) return;
      const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
      if (typeof triggerDownload === 'function') triggerDownload(blob, `${score.title || 'flowscore'}_字幕.srt`);
      showToast?.('已导出 SRT 字幕文件');
    });
    sheetEl.querySelector('[data-sub-clear]')?.addEventListener('click', () => {
      ole.clearSubtitles(score);
      if (selection?.kind === 'overlay') selection = null;
      renderToolbar(); renderSheet(); scheduleDraw();
    });
    sheetEl.querySelectorAll('[data-sub-jump]').forEach((b) => {
      b.onclick = () => {
        const it = ole.ensureScoreOverlayLayers(score).items.find((x) => x.id === b.dataset.subJump);
        if (!it) return;
        selection = { kind: 'overlay', id: it.id };
        seekTo(it.startSec + 0.05);
        renderToolbar(); renderSheet();
      };
    });
    sheetEl.querySelectorAll('[data-subst-rng]').forEach((inp) => {
      const k = inp.dataset.substRng;
      inp.onchange = () => {
        const v = Number(inp.value);
        ole.updateSubtitleStyle(score, { [k]: k === 'bgAlpha' ? +(v / 100).toFixed(2) : Math.round(v) });
      };
      inp.oninput = () => {
        const out = inp.parentElement.querySelector('output');
        if (out) out.textContent = k === 'fontSize' ? `${Math.round(Number(inp.value))}` : `${Math.round(Number(inp.value))}%`;
      };
    });

    // Stickers
    sheetEl.querySelectorAll('[data-stk-add]').forEach((b) => {
      b.onclick = () => {
        const it = ole.addStickerItem(score, b.dataset.stkAdd, playheadSec);
        if (it) { selection = { kind: 'overlay', id: it.id }; renderToolbar(); renderSheet(); scheduleDraw(); }
      };
    });

    // Templates
    sheetEl.querySelectorAll('[data-tpl-apply]').forEach((b) => {
      b.onclick = () => {
        const ok = ole.applyTemplate(score, b.dataset.tplApply, true);
        if (ok) {
          const tpl = ole.TEMPLATE_DEFS.find((t) => t.id === b.dataset.tplApply);
          showToast?.(`已套用「${tpl?.name || ''}」模板（可 Ctrl+Z 撤销）`);
          renderSheet();
          scheduleDraw();
        }
      };
    });

    // Context: Volume / Speed / Fade / Nudge / End / Score range
    sheetEl.querySelectorAll('[data-ch-vol]').forEach((inp) => {
      const ch = inp.dataset.chVol;
      inp.oninput = () => {
        const sync = ensureScoreAudioSync(score);
        sync.mix[`${ch}Vol`] = +(Number(inp.value) / 100).toFixed(2);
        const out = inp.parentElement.querySelector('output');
        if (out) out.textContent = `${Math.round(Number(inp.value))}%`;
        BgmRuntime?.updateLiveMix?.(score, Number(state.speed) || 1);
      };
      inp.onchange = () => { if (!score.isPublicDemo) persistScoreToBrowserCache?.(score); };
    });
    sheetEl.querySelectorAll('[data-ch-mute]').forEach((b) => {
      b.onclick = () => {
        const ch = b.dataset.chMute;
        const sync = ensureScoreAudioSync(score);
        sync.mix[`${ch}Muted`] = !Boolean(sync.mix[`${ch}Muted`]);
        BgmRuntime?.updateLiveMix?.(score, Number(state.speed) || 1);
        if (!score.isPublicDemo) persistScoreToBrowserCache?.(score);
        renderSheet(); scheduleDraw();
      };
    });
    sheetEl.querySelector('[data-seg-gain]')?.addEventListener('change', (e) => {
      if (selection?.id) tce?.updateSegmentProps(score, selection.kind, selection.id, { gain: +(Number(e.target.value) / 100).toFixed(2) }, '调整音频片段增益');
    });
    sheetEl.querySelector('[data-seg-gain]')?.addEventListener('input', (e) => {
      const out = e.target.parentElement.querySelector('output');
      if (out) out.textContent = `${Math.round(Number(e.target.value))}%`;
    });
    sheetEl.querySelector('[data-seg-mute]')?.addEventListener('click', () => {
      const seg = getSelectedSegment(score);
      if (seg && selection) { tce?.updateSegmentProps(score, selection.kind, selection.id, { muted: !seg.muted }, '切换片段静音'); renderSheet(); }
    });
    sheetEl.querySelectorAll('[data-seg-spd]').forEach((b) => {
      b.onclick = () => {
        if (selection?.id) { tce?.updateSegmentProps(score, selection.kind, selection.id, { speed: Number(b.dataset.segSpd) }, '调整片段倍速'); renderSheet(); }
      };
    });
    sheetEl.querySelector('[data-seg-spd-rng]')?.addEventListener('change', (e) => {
      if (selection?.id) { tce?.updateSegmentProps(score, selection.kind, selection.id, { speed: Number(e.target.value) }, '调整片段倍速'); renderSheet(); }
    });
    sheetEl.querySelector('[data-seg-spd-rng]')?.addEventListener('input', (e) => {
      const out = e.target.parentElement.querySelector('output');
      if (out) out.textContent = `${Number(e.target.value).toFixed(2)}×`;
    });
    sheetEl.querySelectorAll('[data-seg-fade]').forEach((inp) => {
      const k = inp.dataset.segFade;
      inp.oninput = () => {
        const out = inp.parentElement.querySelector('output');
        if (out) out.textContent = `${Number(inp.value).toFixed(2)}s`;
      };
      inp.onchange = () => {
        if (selection?.id) tce?.updateSegmentProps(score, 'audio', selection.id, { [k]: Number(inp.value) }, '调整音频淡入淡出');
      };
    });
    sheetEl.querySelectorAll('[data-nudge-ms]').forEach((b) => {
      b.onclick = () => {
        const ms = Number(b.dataset.nudgeMs);
        if (selection?.kind === 'audio') {
          tce?.nudgeAudioMs(score, ms, selection.id);
        } else if (selection?.kind === 'bgm') {
          const sync = ensureScoreAudioSync(score);
          const before = JSON.stringify(sync);
          sync.mix.bgmOffsetMs = Math.round((Number(sync.mix.bgmOffsetMs) || 0) - ms);
          const after = JSON.stringify(sync);
          globalScope.CommandHistory?.push?.(`BGM 微调 ${ms > 0 ? '+' : ''}${ms}ms`, () => { score.audioSync = JSON.parse(before); refresh(); }, () => { score.audioSync = JSON.parse(after); refresh(); });
        } else {
          const sync = ensureScoreAudioSync(score);
          const before = JSON.stringify(sync);
          const next = round3(Math.max(0, (Number(sync.downbeatSec) || 0) + ms / 1000));
          const delta = next - (Number(sync.downbeatSec) || 0);
          sync.downbeatSec = next;
          state.vidScoreOffsetSec = next;
          if (Array.isArray(sync.anchors)) sync.anchors = sync.anchors.map((a) => ({ ...a, timeSec: round3(Math.max(0, (Number(a.timeSec) || 0) + delta)) }));
          const after = JSON.stringify(sync);
          globalScope.CommandHistory?.push?.(`曲谱起拍微调 ${ms > 0 ? '+' : ''}${ms}ms`, () => { score.audioSync = JSON.parse(before); state.vidScoreOffsetSec = score.audioSync.downbeatSec || 0; tce?.notifyChanged?.(score); }, () => { score.audioSync = JSON.parse(after); state.vidScoreOffsetSec = score.audioSync.downbeatSec || 0; tce?.notifyChanged?.(score); });
          tce?.notifyChanged?.(score);
        }
        renderSheet(); scheduleDraw();
      };
    });
    sheetEl.querySelectorAll('[data-vid-end]').forEach((b) => {
      b.onclick = () => { tce?.setVideoEndMode(score, b.dataset.vidEnd); renderSheet(); scheduleDraw(); };
    });
    sheetEl.querySelectorAll('[data-sc-bar]').forEach((inp) => {
      const k = inp.dataset.scBar;
      inp.oninput = () => {
        const nBars = Math.max(1, score.measures?.length || 1);
        const ct = typeof ensureScoreClipTrim === 'function' ? ensureScoreClipTrim(score) : (score.clipScoreTrim ||= { enabled: true, startBar: 1, endBar: nBars });
        const v = clamp(Math.round(Number(inp.value)), 1, nBars);
        if (k === 'startBar') ct.startBar = Math.min(v, ct.endBar || nBars);
        else ct.endBar = Math.max(v, ct.startBar || 1);
        ct.enabled = ct.startBar > 1 || ct.endBar < nBars;
        const out = inp.parentElement.querySelector('output');
        if (out) out.textContent = `M${ct[k]}`;
        renderVideoCompositeFrame?.(playheadSec, false);
        scheduleDraw();
      };
      inp.onchange = () => { if (!score.isPublicDemo) persistScoreToBrowserCache?.(score); };
    });
    sheetEl.querySelector('[data-sc-bar-reset]')?.addEventListener('click', () => {
      const nBars = Math.max(1, score.measures?.length || 1);
      score.clipScoreTrim = { enabled: false, startBar: 1, endBar: nBars };
      renderVideoCompositeFrame?.(playheadSec, false);
      renderSheet(); scheduleDraw();
    });
  }

  // =========================================================================
  // Mount & Public Lifecycle
  // =========================================================================
  function ensureMounted() {
    hostEl = document.getElementById('osfJyHost');
    if (!hostEl) return false;
    if (rootEl && rootEl.parentElement === hostEl) return true;

    rootEl = document.createElement('div');
    rootEl.id = 'osfJyTimelineRoot';
    rootEl.className = 'osf-jy-root';
    rootEl.innerHTML = `
      <div class="osf-jy-transport">
        <div class="osf-jy-tr-group is-left">
          <button type="button" id="osfJyUndo" class="osf-jy-ibtn" title="撤销 (Ctrl+Z)" aria-label="撤销" disabled>${SVG_ICONS.undo}</button>
          <button type="button" id="osfJyRedo" class="osf-jy-ibtn" title="重做 (Ctrl+Y)" aria-label="重做" disabled>${SVG_ICONS.redo}</button>
          <button type="button" id="osfJySynthAud" class="osf-jy-aud-pill is-on" aria-pressed="true" title="开关谱面合成音">${SVG_ICONS.soundOn}<span>谱面</span></button>
          <button type="button" id="osfJyVidAud" class="osf-jy-aud-pill" aria-pressed="false" title="开关原视频音" hidden>${SVG_ICONS.video}<span>原片</span></button>
        </div>
        <div class="osf-jy-tr-group is-center">
          <button type="button" id="osfJyRewind" class="osf-jy-ibtn" title="回到开头" aria-label="回到开头">${SVG_ICONS.rewind}</button>
          <button type="button" id="osfJyPlay" class="osf-jy-play" title="播放 / 暂停" aria-label="播放或暂停">${SVG_ICONS.play}</button>
          <span id="osfJyTimecode" class="osf-jy-timecode" title="当前时间 / 多轨总时长">00:00.0 / 00:16.0</span>
        </div>
        <div class="osf-jy-tr-group is-right">
          <button type="button" id="osfJySnap" class="osf-jy-ibtn is-on" aria-pressed="true" title="瞬态与片段磁吸">${SVG_ICONS.snap}</button>
          <button type="button" id="osfJyZoomOut" class="osf-jy-ibtn osf-jy-hide-xs" title="缩小时间轴" aria-label="缩小时间轴">${SVG_ICONS.zoomOut}</button>
          <button type="button" id="osfJyZoomIn" class="osf-jy-ibtn osf-jy-hide-xs" title="放大时间轴" aria-label="放大时间轴">${SVG_ICONS.zoomIn}</button>
          <button type="button" id="osfJyImportVid" class="osf-jy-chip-btn" title="导入或替换本地实拍视频">${SVG_ICONS.video}<span>视频</span></button>
          <button type="button" id="osfJyNextMix" class="osf-jy-next-btn" title="进入第 5 步简易混音">混音 ›</button>
        </div>
      </div>
      <div class="osf-jy-tl-wrap">
        <div id="osfJyDragTip" class="osf-jy-drag-tip" hidden></div>
        <div class="osf-jy-tl-scroll clean-scroll">
          <div id="osfJyGutter" class="osf-jy-gutter"></div>
          <div class="osf-jy-cnv-wrap">
            <canvas id="osfJyCanvas" class="osf-jy-canvas" aria-label="剪映式多轨时间轴"></canvas>
          </div>
        </div>
      </div>
      <div id="osfJySheet" class="osf-jy-sheet apple-glass" hidden></div>
      <div id="osfJyToolbar" class="osf-jy-toolbar is-primary"></div>
    `;
    hostEl.replaceChildren(rootEl);

    cnvEl = rootEl.querySelector('#osfJyCanvas');
    gutterEl = rootEl.querySelector('#osfJyGutter');
    tipEl = rootEl.querySelector('#osfJyDragTip');
    sheetEl = rootEl.querySelector('#osfJySheet');
    toolbarEl = rootEl.querySelector('#osfJyToolbar');

    // Unrestricted file inputs (no accept="..." per mobile WebView guardrail)
    subFileInput = document.createElement('input');
    subFileInput.type = 'file';
    subFileInput.id = 'osfJySubFileInput';
    subFileInput.className = 'hidden';
    subFileInput.onchange = async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      const sc = getScore();
      if (!f || !sc) return;
      try {
        const text = await f.text();
        const res = getOLE()?.importSubtitles(sc, text, true);
        if (res?.ok) {
          showToast?.(`已导入 ${res.count} 条 ${res.format.toUpperCase()} 字幕`);
          renderSheet(); scheduleDraw();
        } else {
          showToast?.('未识别到有效 SRT / LRC 字幕时间轴');
        }
      } catch (err) {
        showToast?.(`字幕读取失败：${err?.message || ''}`);
      }
    };
    rootEl.append(subFileInput);

    lutFileInput = document.createElement('input');
    lutFileInput.type = 'file';
    lutFileInput.id = 'osfJyLutFileInput';
    lutFileInput.className = 'hidden';
    lutFileInput.onchange = async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f || !globalScope.StudioColorGrade?.parseCubeLut) return;
      try {
        const lut = globalScope.StudioColorGrade.parseCubeLut(await f.text());
        globalScope.StudioColorGrade.setActiveCubeLut(lut);
        mutateVidBox(`导入 LUT ${f.name}`, (bx) => { bx.vidAdjust = { ...(bx.vidAdjust || {}), lutName: f.name }; });
        showToast?.(`已加载 3D LUT：${f.name} (${lut.size}³)`);
        renderSheet();
      } catch (err) {
        showToast?.(`LUT 解析失败：${err?.message || ''}`);
      }
    };
    rootEl.append(lutFileInput);

    // Transport bindings
    rootEl.querySelector('#osfJyPlay').onclick = () => document.getElementById('btnVidPlayPause')?.click();
    rootEl.querySelector('#osfJyRewind').onclick = () => seekTo(0);
    rootEl.querySelector('#osfJyUndo').onclick = () => globalScope.CommandHistory?.undo?.();
    rootEl.querySelector('#osfJyRedo').onclick = () => globalScope.CommandHistory?.redo?.();
    rootEl.querySelector('#osfJySynthAud').onclick = () => globalScope.toggleStageSynthAudio?.();
    rootEl.querySelector('#osfJyVidAud').onclick = () => globalScope.toggleStageVideoAudio?.();
    rootEl.querySelector('#osfJyImportVid').onclick = () => document.getElementById('fileInputLocalVideo')?.click();
    rootEl.querySelector('#osfJyNextMix').onclick = () => globalScope.WorkbenchShell?.goStep?.('mix');
    const snapBtn = rootEl.querySelector('#osfJySnap');
    snapBtn.onclick = () => {
      snapEnabled = !snapEnabled;
      snapBtn.classList.toggle('is-on', snapEnabled);
      snapBtn.setAttribute('aria-pressed', String(snapEnabled));
      showToast?.(snapEnabled ? '已开启磁吸对齐' : '已关闭磁吸对齐');
    };
    rootEl.querySelector('#osfJyZoomIn').onclick = () => {
      const sc = getScore();
      pxPerSec = clamp(pxPerSec * 1.35, 14, 260);
      if (sc) scrollSec = clamp(playheadSec - (lastCanvasW * 0.4) / pxPerSec, 0, maxScrollSec(sc));
      scheduleDraw();
    };
    rootEl.querySelector('#osfJyZoomOut').onclick = () => {
      const sc = getScore();
      pxPerSec = clamp(pxPerSec * 0.74, 14, 260);
      if (sc) scrollSec = clamp(playheadSec - (lastCanvasW * 0.4) / pxPerSec, 0, maxScrollSec(sc));
      scheduleDraw();
    };

    toolbarEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-jy-act]');
      if (b) handleToolbarAction(b.dataset.jyAct, b);
    });

    gutterEl.addEventListener('click', (e) => {
      const row = e.target.closest('[data-glane]');
      if (!row) return;
      const id = row.dataset.glane;
      const sc = getScore();
      const tce = getTCE();
      if (!sc || !tce) return;
      const tc = tce.ensureScoreTimelineClip(sc);
      if (id === 'video') {
        if (!tce.hasRealVideo()) document.getElementById('fileInputLocalVideo')?.click();
        else if (tc.videoSegments[0]) setSelection({ kind: 'video', id: tc.videoSegments[0].id });
      } else if (id === 'audio' && tc.audioDetached && tc.audioSegments[0]) {
        setSelection({ kind: 'audio', id: tc.audioSegments[0].id });
      } else if (id === 'score') {
        setSelection({ kind: 'score' });
      } else if (id === 'bgm') {
        setSelection({ kind: 'bgm' });
      }
    });

    if (globalScope.CommandHistory?.subscribe) {
      globalScope.CommandHistory.subscribe((st) => {
        const u = rootEl?.querySelector('#osfJyUndo');
        const r = rootEl?.querySelector('#osfJyRedo');
        if (u) u.disabled = !st.canUndo;
        if (r) r.disabled = !st.canRedo;
      });
    }

    bindCanvasEvents();
    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(() => scheduleDraw());
      resizeObs.observe(hostEl);
    }
    if (!globalScope.__osfJyThemeListenerBound) {
      globalScope.__osfJyThemeListenerBound = true;
      globalScope.addEventListener('osf:ui-theme-change', () => scheduleDraw());
    }
    return true;
  }

  function syncAudioPills(targetScore = null) {
    if (!rootEl) return;
    const sc = targetScore || getScore();
    const sync = (sc && typeof ensureScoreAudioSync === 'function') ? ensureScoreAudioSync(sc) : null;
    const synthOn = sync?.mix ? !sync.mix.synthMuted : Boolean(typeof state !== 'undefined' ? state.audioEnabled : true);
    const hasVid = Boolean(typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K);
    const vidOn = hasVid && !(sync?.mix?.videoMuted);

    const bs = rootEl.querySelector('#osfJySynthAud');
    if (bs) {
      bs.classList.toggle('is-on', synthOn);
      bs.classList.toggle('is-muted', !synthOn);
      bs.setAttribute('aria-pressed', String(synthOn));
      bs.innerHTML = `${synthOn ? SVG_ICONS.soundOn : SVG_ICONS.soundOff}<span>谱面</span>`;
    }
    const bv = rootEl.querySelector('#osfJyVidAud');
    if (bv) {
      bv.hidden = !hasVid;
      bv.classList.toggle('is-on', vidOn);
      bv.classList.toggle('is-muted', !vidOn);
      bv.setAttribute('aria-pressed', String(vidOn));
      bv.innerHTML = `${vidOn ? SVG_ICONS.video : SVG_ICONS.videoOff}<span>原片</span>`;
    }
  }

  function syncPlayState(playing) {
    const btn = rootEl?.querySelector('#osfJyPlay');
    if (btn) btn.innerHTML = playing ? SVG_ICONS.pause : SVG_ICONS.play;
  }

  function setVisible(visible) {
    hostEl = document.getElementById('osfJyHost');
    if (!hostEl) return;
    if (visible) {
      const first = !rootEl;
      ensureMounted();
      hostEl.hidden = false;
      const sc = getScore();
      if (sc && first) autoFitZoom(sc);
      refresh();
      if (cnvEl?.parentElement?.clientWidth > 40) {
        if (drawRaf) { cancelAnimationFrame(drawRaf); drawRaf = 0; }
        drawTimeline();
      }
      requestAnimationFrame(() => {
        if (sc && first) autoFitZoom(sc);
        scheduleDraw();
        if (typeof resizeVideoStudioStage === 'function') resizeVideoStudioStage();
      });
    } else {
      hostEl.hidden = true;
    }
  }

  function refresh() {
    if (!hostEl || hostEl.hidden) return;
    if (!ensureMounted()) return;
    const sc = getScore();
    playheadSec = typeof getVideoStudioCurrentTime === 'function' ? getVideoStudioCurrentTime() : (playheadSec || 0);
    if (sc && typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K) {
      getTCE()?.ensureVideoThumbnails?.(state.vidElement, () => scheduleDraw());
    }
    syncAudioPills(sc);
    syncPlayState(Boolean(globalScope.isVideoStudioPlaying?.()));
    updateTimecodeDom(sc);
    renderToolbar();
    if (activeTool) renderSheet();
    scheduleDraw();
  }

  function updatePlayhead(tSec, autoFollow = false) {
    playheadSec = Math.max(0, Number(tSec) || 0);
    if (!hostEl || hostEl.hidden || !rootEl) return;
    const sc = getScore();
    if (autoFollow && !dragState && lastCanvasW > 60) {
      const phX = secToX(playheadSec);
      if (phX > lastCanvasW - 24 || phX < PAD_LEFT) {
        scrollSec = clamp(playheadSec - (lastCanvasW * 0.25) / Math.max(10, pxPerSec), 0, maxScrollSec(sc));
      }
    }
    updateTimecodeDom(sc);
    scheduleDraw();
  }

  function selectOverlayItem(itemId, openEditor = false) {
    if (!itemId) { setSelection(null); return; }
    const sc = getScore();
    const it = getOLE()?.ensureScoreOverlayLayers(sc)?.items?.find((x) => x.id === itemId);
    if (!it) return;
    selection = { kind: 'overlay', id: itemId };
    if (openEditor) {
      activeTool = it.kind === 'subtitle' ? 'subtitle' : (it.kind === 'sticker' ? 'sticker' : 'text');
    }
    renderToolbar();
    renderSheet();
    scheduleDraw();
  }

  function openTool(toolId, subTab = '') {
    if (toolId === 'adjust' && subTab) adjustSubTab = subTab;
    activeTool = toolId;
    renderToolbar();
    renderSheet();
  }

  globalScope.JianyingTimeline = {
    setVisible,
    refresh,
    scheduleDraw,
    updatePlayhead,
    syncAudioPills,
    syncPlayState,
    selectOverlayItem,
    openTool,
    getSelectedOverlayId: () => (selection?.kind === 'overlay' ? selection.id : null),
    getSelection: () => selection
  };
})(typeof window !== 'undefined' ? window : globalThis);
