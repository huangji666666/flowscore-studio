// OpenScoreFlow v25.0 Dual-Form-Factor Workbench Shell
// Desktop (>=1024px): Unified 48px LCD Top Bar + Left Chat/Outline Sidebar + Center Fluid Stage + Collapsible Bottom BGM Timeline Dock + Right Context Inspector
// Tablet (768px-1023px): Slide-over Left Drawer + Fluid Stage + Toggleable Right Inspector & Bottom Dock
// Mobile (<768px): Minimalist 44px Safe-Area Top Bar + Fullscreen Stage + Compact Floating Transport + Half-Height Frosted Sheet + 4-Tab Bottom Nav (Right Rail in Landscape)
(function initWorkbenchShell(globalScope) {
  const UI_STATE_KEY = 'osf_v25_shell_prefs';
  let initialized = false;
  let activeStep = 'import'; // 'import' | 'confirm' | 'stage' | 'sync' | 'mix' | 'export'
  let activeMode = 'matte'; // legacy alias synced from activeStep
  let leftTab = 'projects'; // 'projects' | 'structure'
  let rightTab = 'fx'; // 'fx' | 'matte' | 'notation' | 'review' | 'window' | 'sync' | 'export'
  let leftOpen = typeof window !== 'undefined' ? window.innerWidth >= 1640 : true;
  let rightOpen = true;
  let bottomOpen = false;
  let desktopPrefs = { leftOpen: typeof window !== 'undefined' ? window.innerWidth >= 1640 : true, rightOpen: true, bottomOpen: false };
  let mobileSheetOpen = false;
  let mobileSheetFolded = false;
  let mobileSheetKind = 'fx'; // 'fx' | 'matte' | 'review' | 'sync' | 'overlay' | 'projects' | 'export'
  let projectSearch = '';
  let lastFormFactor = '';
  let confirmStepOpts = {};
  let overviewOpen = false;
  let overviewViewMode = 'bars'; // 'bars' (逐小节卡片) | 'row' (单行高清看)
  let overviewManualPage = null;
  let overviewManualRow = null;
  let overviewRowCount = 0;
  let overviewLastRowIdx = 0;
  let overviewHitMap = null;
  let overviewLastScoreKey = '';
  let overviewLastScoreId = '';
  let overviewLastBarIdx = -1;
  let stagePreviewBg = 'checker'; // 'checker' | 'white' | 'dark' | 'green'
  let uiTheme = 'pure'; // 'pure' | 'paper' | 'slate' | 'mint' | 'dark' | 'obsidian'
  let syncBgUserExplicit = '';
  let syncWheelTarget = 'auto'; // 'auto' | 'video' | 'overlay'
  let syncWheelOverlayAction = 'bars'; // 'bars' | 'zoom'
  let _lastBarWheelTs = 0;
  let mobileOverlayFocus = ''; // '' | 'blur' | 'crop' | 'score'
  let syncQuickBarEl = null;
  let syncBannerDismissed = false;
  let expState = {
    row1Format: 'alpha_webm', // 'alpha_webm' | 'white_mp4' | 'black_mp4' | 'green_mp4' | 'alpha_png' | 'a4_pdf' | 'vector_svg'
    row1Res: 1080,
    row1Range: 'strip', // 'strip' | 'frame'
    row1Quality: 'lanczos_std', // 'bypass' | 'lanczos_std' | 'zscale_dither'
    row1Open: false,
    row2Tier: 'lanczos_std', // 'bypass' | 'lanczos_std' | 'zscale_dither'
    row2Res: 2160,
    row2Open: false,
    row3Formats: { gp: true, musicxml: false, midi: false },
    row3PreserveNative: true,
    row3Open: false
  };
  let expProgressTimer = null;

  const THEME_DEFS = [
    { id: 'pure', label: '简约亮白', sub: '苹果纯净浅灰 · 标准蓝', swatch: 'linear-gradient(135deg,#F3F4F7 0%,#FFFFFF 48%,#0071E3 100%)', dark: false },
    { id: 'dark', label: '深空暗夜', sub: 'Apple Pro 深石墨 · 澄明蓝', swatch: 'linear-gradient(135deg,#0E1117 0%,#222836 55%,#4C9AFF 100%)', dark: true },
    { id: 'paper', label: '暖纸护眼', sub: '温润象牙宣纸 · 琥珀胡桃', swatch: 'linear-gradient(135deg,#EDE4D3 0%,#FAF5E9 52%,#A14807 100%)', dark: false },
    { id: 'slate', label: '冷雾银灰', sub: '工业冷银工作台 · 深钴蓝', swatch: 'linear-gradient(135deg,#D7E0EB 0%,#EFF4FA 50%,#1D4ED8 100%)', dark: false },
    { id: 'mint', label: '清润松绿', sub: '柔和松烟青灰 · 翡翠深青', swatch: 'linear-gradient(135deg,#D8EBE4 0%,#F2FAF7 50%,#0D6B63 100%)', dark: false },
    { id: 'obsidian', label: '黑金演播', sub: '曜石深黑 · 香槟暖金', swatch: 'linear-gradient(135deg,#0B0B0F 0%,#202029 55%,#DDA94B 100%)', dark: true }
  ];

  const STEP_ORDER = ['import', 'confirm', 'stage', 'sync', 'mix', 'export'];
  const STEP_META = {
    import: { num: '1', short: '开始', nextLabel: '下一步：画幅与比例' },
    confirm: { num: '2', short: '画幅', nextLabel: '下一步：谱面设计' },
    stage: { num: '3', short: '谱面', nextLabel: '下一步：剪辑与对轨' },
    sync: { num: '4', short: '剪辑', nextLabel: '下一步：简易混音' },
    mix: { num: '5', short: '混音', nextLabel: '下一步：导出成片' },
    export: { num: '6', short: '导出', nextLabel: '' }
  };

  let els = {};

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(UI_STATE_KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (typeof p.leftOpen === 'boolean') desktopPrefs.leftOpen = p.leftOpen;
      if (typeof p.rightOpen === 'boolean') desktopPrefs.rightOpen = p.rightOpen;
      if (typeof p.bottomOpen === 'boolean') desktopPrefs.bottomOpen = p.bottomOpen;
      if (typeof p.uiTheme === 'string') {
        const mapped = p.uiTheme === 'sky' ? 'pure' : (p.uiTheme === 'coral' ? 'paper' : (p.uiTheme === 'aurora' ? 'slate' : p.uiTheme));
        if (THEME_DEFS.some((t) => t.id === mapped)) uiTheme = mapped;
      }
      leftOpen = desktopPrefs.leftOpen;
      rightOpen = desktopPrefs.rightOpen;
      bottomOpen = desktopPrefs.bottomOpen;
    } catch (_) {}
  }

  function savePrefs() {
    if (isDesktop()) {
      desktopPrefs = { leftOpen, rightOpen, bottomOpen, uiTheme };
    } else {
      desktopPrefs = { ...desktopPrefs, uiTheme };
    }
    try {
      localStorage.setItem(UI_STATE_KEY, JSON.stringify(desktopPrefs));
    } catch (_) {}
  }

  function _getLogVP() {
    if (typeof window !== 'undefined' && window.OsfViewport?.getLogicalSize) return window.OsfViewport.getLogicalSize();
    return { w: window.innerWidth || 1280, h: window.innerHeight || 720 };
  }
  function isMobile() {
    const { w, h } = _getLogVP();
    if (window.OsfViewport?.isForcedLandscape?.()) return true;
    return w < 768 || (h <= 540 && w <= 960 && w > h);
  }
  function isDesktop() {
    if (isMobile()) return false;
    const { w, h } = _getLogVP();
    const aspect = w / Math.max(1, h);
    return w >= 1080 && aspect >= 0.86;
  }

  function getScore() {
    return typeof getActiveScore === 'function' ? getActiveScore() : null;
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function svgEl(pathHtml, cls = 'osf-ic') {
    return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${pathHtml}</svg>`;
  }

  const ICONS = {
    logo: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    sidebarL: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/>',
    sidebarR: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="15" y1="4" x2="15" y2="20"/>',
    dockB: '<rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="15" x2="21" y2="15"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="4" width="4" height="16" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" fill="currentColor" stroke="none"/>',
    rewind: '<polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M4 20v-7a4 4 0 0 1 4-4h12"/>',
    import: '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    export: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    matte: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 15l5-5 4 4 3-3 6 6"/><circle cx="8.5" cy="8.5" r="1.5"/>',
    review: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    sync: '<path d="M2 12h3l2-6 4 12 3-8 2 4h6"/>',
    overlay: '<rect x="2" y="4" width="20" height="16" rx="3"/><rect x="5" y="12" width="14" height="5" rx="1"/>',
    metro: '<path d="M12 3 5 20h14L12 3Z"/><path d="M12 14l4-7"/>',
    confirm: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    fx: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
    flask: '<path d="M9 3h6"/><path d="M10 3v5.4L5.2 17a2 2 0 0 0 1.75 3h10.1a2 2 0 0 0 1.75-3L14 8.4V3"/><path d="M7.5 14h9"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1.2" fill="currentColor"/><circle cx="17.5" cy="10.5" r="1.2" fill="currentColor"/><circle cx="8.5" cy="7.5" r="1.2" fill="currentColor"/><circle cx="6.5" cy="12.5" r="1.2" fill="currentColor"/><path d="M12 2a10 10 0 1 0 0 20 2.5 2.5 0 0 0 2.5-2.5c0-.6-.2-1.1-.6-1.5-.4-.4-.6-.9-.6-1.5A2.5 2.5 0 0 1 15.8 14H18a4 4 0 0 0 4-4c0-4.4-4.5-8-10-8Z"/>',
    video: '<rect x="2" y="5" width="14" height="14" rx="2.5"/><path d="m16 10 5-3v10l-5-3v-4Z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="m21 15-4.8-4.8a1.5 1.5 0 0 0-2.1 0L6 18.3"/>',
    spark4k: '<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="M7 9.5v3h3m0-3v5.5"/><path d="M13.5 9.5v5.5m3.5-5.5-3.2 2.8 3.4 2.7"/>',
    mixer: '<line x1="6" y1="4" x2="6" y2="20"/><circle cx="6" cy="14" r="2.2" fill="currentColor"/><line x1="12" y1="4" x2="12" y2="20"/><circle cx="12" cy="9" r="2.2" fill="currentColor"/><line x1="18" y1="4" x2="18" y2="20"/><circle cx="18" cy="15" r="2.2" fill="currentColor"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>'
  };

  function triggerCurrentPlayToggle() {
    if (activeStep === 'import' && ScoreDesk.isEditing()) return ScoreDesk.play();
    if (state.activeWorkspace === 'videostudio') {
      document.getElementById('btnVidPlayPause')?.click();
    } else if (state.isPlaying) {
      stopPlayback();
    } else {
      startPlayback();
    }
    syncPlayButtons(state.isPlaying || (typeof isVidPlaying !== 'undefined' && isVidPlaying));
  }

  function triggerRewind() {
    if (activeStep === 'import' && ScoreDesk.isEditing()) return ScoreDesk.rewind();
    if (state.activeWorkspace === 'videostudio') {
      state._synthVidTime = state.vidTrimIn || 0;
      if (state.vidElement && !state.vidUsingSynthetic4K) state.vidElement.currentTime = state.vidTrimIn || 0;
      if (typeof renderVideoCompositeFrame === 'function') renderVideoCompositeFrame(state._synthVidTime, false);
    } else {
      stopPlayback();
      state.currentTimeSec = 0;
      state.triggeredKeys.clear();
      syncTransportUI();
    }
    updateLcd(getScore(), 0);
  }

  function triggerStageResize() {
    requestAnimationFrame(() => {
      if (typeof _lastStageFw !== 'undefined') _lastStageFw = 0;
      if (typeof resizeStage === 'function') {
        resizeStage();
      } else {
        window.dispatchEvent(new Event('resize'));
      }
      if (activeStep === 'sync' && typeof resizeVideoStudioStage === 'function') {
        resizeVideoStudioStage();
      }
      if (bottomOpen && window.TimelineDock) window.TimelineDock.refresh();
      if (overviewOpen && !isFullCenterStep()) {
        renderTopOverview(getScore(), getCurrentOverviewScoreSec());
      }
    });
  }

  function goStep(step, opts = {}) {
    if (!STEP_META[step]) return;
    const prevStep = activeStep;
    if (prevStep === 'mix' && step !== 'mix') {
      window.MixStudioPage?.stopMeters?.();
    }
    const score = getScore();
    const fromWriter = prevStep === 'import' && ScoreDesk.isEditing();
    if (prevStep === 'import' && step !== 'import') ScoreDesk.leave();
    activeStep = step;
    if (step === 'confirm') confirmStepOpts = opts || {};
    if (prevStep === 'confirm' && score && score.confirmMeta) {
      score.confirmMeta.confirmed = true;
      if (window.WorkflowPrefs) window.WorkflowPrefs.saveFromScore(score);
      if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
    }

    if (step === 'import') {
      ScoreDesk.choose(opts.page || 'import');
      activeMode = 'matte';
      mobileSheetOpen = false;
      stopPlayback?.();
      pauseVideoStudioPlayback?.();
    } else if (step === 'confirm') {
      activeMode = 'matte';
      mobileSheetOpen = false;
      stopPlayback?.();
      pauseVideoStudioPlayback?.();
    } else if (step === 'stage') {
      if (prevStep === 'sync' && score && typeof state !== 'undefined') {
        if (typeof getVideoStudioCurrentTime === 'function' && typeof alignedScoreTime === 'function') {
          state.currentTimeSec = Math.max(0, Number(alignedScoreTime(getVideoStudioCurrentTime())) || 0);
        }
      }
      activeMode = score?.matteOnly ? 'matte' : 'edit';
      if (score?.pageDataUrls?.length && score.matteOnly && !score.designSource) {
        const pageMatte0 = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(score, 0) : null;
        score.designSource = pageMatte0?.inkMode === 'white' ? 'raw_alpha_white' : 'raw_alpha_dark';
      }
      bottomOpen = false;
      goWorkspace(score?.matteOnly ? 'design' : (opts.tab === 'review' ? 'editor' : 'design'));
      if (prevStep === 'sync' && typeof syncTransportUI === 'function') syncTransportUI();
      rightTab = opts.tab || 'fx';
      if (isDesktop()) rightOpen = true;
      mobileSheetKind = 'fx';
      if (isMobile() && opts.openSheet) {
        mobileSheetOpen = true;
        mobileSheetFolded = false;
      } else if (isMobile()) {
        mobileSheetOpen = false;
      }
      const frame = document.getElementById('canvasFrame');
      if (frame) frame.dataset.stageBg = stagePreviewBg;
    } else if (step === 'sync') {
      activeMode = 'sync';
      stopPlayback?.();
      const carryScoreSec = ((prevStep === 'stage' || fromWriter) && typeof state !== 'undefined')
        ? Math.max(0, Number(state.currentTimeSec) || 0)
        : null;
      if (score && typeof state !== 'undefined') {
        const useRaw = Boolean(score.matteOnly || String(state.renderSource || '').startsWith('raw'));
        const nextOv = useRaw ? 'orig_alpha' : (state.cameraMode === 'standing' ? 'standing' : 'follow_stage');
        state.vidOverlayKind = nextOv;
        score.designOverlay = nextOv;
      }
      syncStageToVideoBackdrop();
      goWorkspace('videostudio');
      syncStageToVideoBackdrop();
      if (carryScoreSec !== null && score && typeof state !== 'undefined') {
        let mediaT = carryScoreSec + (Number(state.vidScoreOffsetSec) || 0);
        if (typeof ScoreTimeMap !== 'undefined' && ScoreTimeMap && typeof ScoreTimeMap.scoreTimeToMediaTime === 'function') {
          mediaT = ScoreTimeMap.scoreTimeToMediaTime(score, carryScoreSec);
        }
        mediaT = Math.max(0, Number(mediaT) || 0);
        state._synthVidTime = mediaT;
        if (state.vidElement && !state.vidUsingSynthetic4K && state.vidElement.duration > 0.2) {
          try {
            state.vidElement.currentTime = state.vidLoopBgToFullScore
              ? (mediaT % state.vidElement.duration)
              : Math.min(state.vidElement.duration, mediaT);
          } catch (_) {}
        }
        const dur = Math.max(1, Number(state.vidTrimOut) || 1);
        const vidSlider = document.getElementById('vidTimelineSlider');
        if (vidSlider) vidSlider.value = String(Math.round(Math.min(1, mediaT / dur) * 1000));
        const vidTimeLbl = document.getElementById('vidCurTimeLabel');
        if (vidTimeLbl) vidTimeLbl.textContent = `${mediaT.toFixed(1)}s`;
        if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
          renderVideoCompositeFrame(mediaT, false);
        }
        updateLcd(score, carryScoreSec);
      }
      if (isDesktop()) {
        bottomOpen = false;
        rightOpen = Boolean(opts.openInspector);
      }
      rightTab = opts.tab || 'window';
      mobileSheetKind = opts.sheet || 'sync';
      if (isMobile() && opts.openSheet) {
        mobileSheetOpen = true;
        mobileSheetFolded = false;
      } else if (isMobile()) {
        mobileSheetOpen = false;
      }
    } else if (step === 'mix') {
      activeMode = 'sync';
      mobileSheetOpen = false;
      pauseVideoStudioPlayback?.();
    } else if (step === 'export') {
      activeMode = 'sync';
      mobileSheetOpen = false;
      stopPlayback?.();
      pauseVideoStudioPlayback?.();
      if (score?.frameSetup?.mode) {
        expState.row1Range = score.frameSetup.mode === 'score_only' ? 'strip' : 'frame';
      }
    }

    applyLayoutVisibility();
    renderCurrentStepViews();
    if (!isMobile()) {
      if (leftOpen && !isFullCenterStep()) renderLeftSidebar();
      if (rightOpen && !isFullCenterStep()) renderRightInspector();
      if (bottomOpen && !isFullCenterStep() && window.TimelineDock && els.bottomBody) {
        window.TimelineDock.renderInto(els.bottomBody, false);
      }
    } else if (mobileSheetOpen) {
      renderMobileSheet();
    }
    updateWizardBar();
    savePrefs();
    triggerStageResize();
    if (window.StageDirectEditor?.renderDirectOverlay) {
      window.StageDirectEditor.renderDirectOverlay();
    }
    if (window.OsfTempoSync?.refreshBanner) {
      window.OsfTempoSync.refreshBanner();
    }
  }

  function isFullCenterStep() {
    return activeStep === 'import' || activeStep === 'confirm' || activeStep === 'mix' || activeStep === 'export';
  }

  function renderCurrentStepViews() {
    if (activeStep === 'import' && els.stepImportView && window.WorkflowPages) {
      ScoreDesk.render(els.stepImportView);
    } else if (activeStep === 'confirm' && els.stepConfirmView && window.WorkflowPages) {
      window.WorkflowPages.renderConfirmStep(els.stepConfirmView, confirmStepOpts);
    } else if (activeStep === 'mix' && els.stepMixView && window.MixStudioPage) {
      window.MixStudioPage.renderMixStep(els.stepMixView, getScore());
    } else if (activeStep === 'export' && els.stepExportBody) {
      renderExportPanelInto(els.stepExportBody);
    }
  }

  function updateWizardBar() {
    if (!els.wizardBar) return;
    if (activeStep === 'import' || activeStep === 'export' || activeStep === 'mix' || activeStep === 'sync') {
      els.wizardBar.hidden = true;
      if (els.wizardSyncBar) els.wizardSyncBar.hidden = true;
      return;
    }
    els.wizardBar.hidden = false;
    const idx = STEP_ORDER.indexOf(activeStep);
    const meta = STEP_META[activeStep] || STEP_META.import;
    const prevBtn = els.wizardPrev;
    const nextBtn = els.wizardNext;
    const fastBtn = els.wizardFast;
    const toolsBtn = els.wizardMobTools;
    const score = getScore();

    if (prevBtn) {
      prevBtn.hidden = idx <= 0;
      const prevStep = STEP_ORDER[idx - 1];
      prevBtn.textContent = isMobile()
        ? '上一步'
        : (prevStep ? `上一步：${STEP_META[prevStep].short}` : '上一步');
    }
    if (nextBtn) {
      if (meta.nextLabel) {
        const nextStep = STEP_ORDER[idx + 1];
        nextBtn.textContent = isMobile() && nextStep
          ? `下一步：${STEP_META[nextStep].short} →`
          : `${meta.nextLabel} →`;
        nextBtn.dataset.target = nextStep;
      } else {
        nextBtn.textContent = '导入新曲谱';
        nextBtn.dataset.target = 'import';
      }
    }
    if (fastBtn) {
      const canFast = Boolean(score && (activeStep === 'import' || activeStep === 'confirm'));
      fastBtn.hidden = !canFast;
    }
    if (toolsBtn) {
      toolsBtn.hidden = !isMobile() || isFullCenterStep() || activeStep === 'sync';
      toolsBtn.textContent = '动效';
    }
    if (els.wizardMobNotation) {
      els.wizardMobNotation.hidden = !isMobile() || activeStep !== 'stage';
      els.wizardMobNotation.textContent = '谱式/乐器';
    }
    if (els.wizardSyncBar) {
      els.wizardSyncBar.hidden = true;
    }
  }

  function onImportCompleted(info = {}) {
    if (!initialized) return;
    const score = getScore();
    const hasRealVid = Boolean(typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K);
    if (score) {
      score._justImported = true;
      const nextFrameMode = hasRealVid ? 'native_vid' : 'score_only';
      if (!score.frameSetup) score.frameSetup = { mode: nextFrameMode };
      else if (hasRealVid) score.frameSetup.mode = 'native_vid';
      if (typeof state !== 'undefined') {
        state.vidAspectMode = score.frameSetup.mode;
      }
    }
    if (info.scoreCount > 0 && score) ScoreDesk.edit(score);
    else refresh();
  }

  function switchMode(mode) {
    if (mode === 'matte') return goStep('stage', { tab: 'matte' });
    if (mode === 'edit') return goStep('stage', { tab: 'review' });
    if (mode === 'sync') return goStep('sync');
    if (STEP_META[mode]) return goStep(mode);
  }

  function openInspectorTab(tab) {
    if (tab === 'export') {
      goStep('export');
      return;
    }
    if (isFullCenterStep()) {
      goStep(tab === 'window' || tab === 'sync' ? 'sync' : 'stage', { tab });
      return;
    }
    rightTab = tab;
    if (isMobile()) {
      const map = { fx: 'fx', matte: 'matte', review: 'review', notation: 'review', sync: 'sync', window: 'overlay', export: 'export' };
      openMobileSheet(map[tab] || 'fx');
      return;
    }
    if (!isDesktop()) leftOpen = false;
    rightOpen = true;
    applyLayoutVisibility();
    renderRightInspector();
    savePrefs();
    triggerStageResize();
  }

  function openMobileSheet(kind, toggleIfSame = false, focusSec = '') {
    if (toggleIfSame && mobileSheetOpen && mobileSheetKind === kind && !mobileSheetFolded && (!focusSec || mobileOverlayFocus === focusSec)) {
      mobileSheetOpen = false;
      applyLayoutVisibility();
      triggerStageResize();
      return;
    }
    mobileSheetKind = kind;
    if (kind === 'overlay') mobileOverlayFocus = focusSec || '';
    mobileSheetOpen = true;
    mobileSheetFolded = false;
    applyLayoutVisibility();
    renderMobileSheet();
    triggerStageResize();
  }

  function applyLayoutVisibility() {
    if (!els.shell) return;
    if (!window.innerWidth || !window.innerHeight) return;
    const desktop = isDesktop();
    const mobile = isMobile();
    const formFactor = mobile ? 'mobile' : (desktop ? 'desktop' : 'tablet');
    if (formFactor !== lastFormFactor) {
      if (formFactor === 'tablet' || formFactor === 'mobile') {
        leftOpen = false;
        rightOpen = false;
        bottomOpen = false;
      } else if (formFactor === 'desktop') {
        leftOpen = desktopPrefs.leftOpen;
        rightOpen = desktopPrefs.rightOpen;
        bottomOpen = desktopPrefs.bottomOpen;
      }
      lastFormFactor = formFactor;
    }
    els.shell.dataset.v25Mode = activeMode;
    els.shell.dataset.v26Step = activeStep;
    const fullStep = isFullCenterStep();
    els.shell.classList.toggle('osf-full-step', fullStep);
    els.shell.classList.toggle('osf-left-open', leftOpen && !mobile && !fullStep);
    els.shell.classList.toggle('osf-right-open', rightOpen && !mobile && !fullStep);
    els.shell.classList.toggle('osf-bottom-open', bottomOpen && !mobile && !fullStep);
    els.shell.classList.toggle('osf-tablet-drawer', !desktop && !mobile);
    els.shell.classList.toggle('osf-mob-sheet-open', mobile && !fullStep && mobileSheetOpen && !mobileSheetFolded);

    if (els.stepImportView) els.stepImportView.hidden = activeStep !== 'import';
    if (els.stepConfirmView) els.stepConfirmView.hidden = activeStep !== 'confirm';
    if (els.stepMixView) els.stepMixView.hidden = activeStep !== 'mix';
    if (els.stepExportView) els.stepExportView.hidden = activeStep !== 'export';
    if (els.mainEl) els.mainEl.hidden = fullStep;
    const isSyncStep = activeStep === 'sync';
    if (els.mobTransport) els.mobTransport.hidden = fullStep || isSyncStep;
    if (els.stageCompareBar) {
      const editor = els.stageCompareBar.querySelector('#osfWriteScore');
      editor.hidden = false;
      editor.textContent = getScore()?.creationTemplate ? '写谱' : '编辑乐谱';
    }
    if (els.stageCompareBar) els.stageCompareBar.hidden = fullStep || isSyncStep;
    if (els.topOverviewStrip) els.topOverviewStrip.hidden = fullStep || !overviewOpen;
    els.shell.classList.toggle('osf-overview-open', !fullStep && overviewOpen);

    if (els.leftSidebar) els.leftSidebar.hidden = mobile || fullStep || !leftOpen;
    if (els.rightInspector) els.rightInspector.hidden = mobile || fullStep || !rightOpen;
    if (els.bottomDock) els.bottomDock.hidden = mobile || fullStep || isSyncStep || !bottomOpen;
    els.shell.classList.toggle('osf-jy-active', isSyncStep);
    if (window.JianyingTimeline && typeof window.JianyingTimeline.setVisible === 'function') {
      window.JianyingTimeline.setVisible(isSyncStep);
    }

    if (els.btnToggleLeft) els.btnToggleLeft.setAttribute('aria-pressed', String(leftOpen && !mobile && !fullStep));
    if (els.btnToggleRight) els.btnToggleRight.setAttribute('aria-pressed', String(rightOpen && !mobile && !fullStep));
    if (els.btnToggleBottom) els.btnToggleBottom.setAttribute('aria-pressed', String(bottomOpen && !mobile && !fullStep));

    if (els.modeSwitch) {
      for (const b of els.modeSwitch.querySelectorAll('[data-step]')) {
        b.setAttribute('aria-pressed', String(b.dataset.step === activeStep));
      }
    }

    if (els.mobileSheet) {
      els.mobileSheet.hidden = !mobile || fullStep || !mobileSheetOpen;
      els.mobileSheet.classList.toggle('is-folded', mobileSheetFolded);
    }
    if (els.mobileNav) {
      for (const b of els.mobileNav.querySelectorAll('[data-mstep]')) {
        b.setAttribute('aria-current', b.dataset.mstep === activeStep ? 'page' : 'false');
      }
    }
    if (els.drawerBackdrop) {
      els.drawerBackdrop.hidden = true;
    }
    syncLabBetaUI(false);
    updateWizardBar();
    refreshStageCompareBar();
    refreshSyncNoVidBanner();
  }

  function refreshSyncNoVidBanner() {
    if (!els.syncNoVidBanner) return;
    const score = getScore();
    const hasRealVid = Boolean(typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K);
    const hasBgm = Boolean(score && typeof BgmRuntime !== 'undefined' && BgmRuntime.buffers.has(score.id));
    const show = activeStep === 'sync' && !hasRealVid && !hasBgm && !syncBannerDismissed;
    els.syncNoVidBanner.hidden = !show;
  }

  // -------- Top Full-Score Overview & Real-Scene Comparison Toggle Bar --------
  function seekUnifiedScoreTime(score, targetSec) {
    if (!score || typeof state === 'undefined') return;
    const clamped = Math.max(0, Number(targetSec) || 0);
    state.currentTimeSec = clamped;
    if (state.triggeredKeys && typeof state.triggeredKeys.clear === 'function') state.triggeredKeys.clear();
    if (activeStep === 'sync') {
      let mediaT = clamped + (Number(state.vidScoreOffsetSec) || 0);
      if (typeof ScoreTimeMap !== 'undefined' && ScoreTimeMap && typeof ScoreTimeMap.scoreTimeToMediaTime === 'function') {
        mediaT = ScoreTimeMap.scoreTimeToMediaTime(score, clamped);
      }
      mediaT = Math.max(0, mediaT);
      state._synthVidTime = mediaT;
      if (state.vidElement && !state.vidUsingSynthetic4K) {
        try { state.vidElement.currentTime = Math.min(state.vidElement.duration || mediaT, mediaT); } catch (_) {}
      }
      const dur = Math.max(1, Number(state.vidTrimOut) || 1);
      const vidSlider = document.getElementById('vidTimelineSlider');
      if (vidSlider) vidSlider.value = String(Math.round(Math.min(1, mediaT / dur) * 1000));
      const vidTimeLbl = document.getElementById('vidCurTimeLabel');
      if (vidTimeLbl) vidTimeLbl.textContent = `${mediaT.toFixed(1)}s`;
      if (typeof renderVideoCompositeFrame === 'function') {
        renderVideoCompositeFrame(mediaT, false);
      }
      updateLcd(score, clamped);
    } else if (typeof syncTransportUI === 'function') {
      syncTransportUI();
    }
  }

  function applyStagePreviewBackdrop(bgKey) {
    stagePreviewBg = bgKey || 'checker';
    if (stagePreviewBg === 'checker') syncBgUserExplicit = '';
    else if (stagePreviewBg === 'white') syncBgUserExplicit = 'white';
    else if (stagePreviewBg === 'dark') syncBgUserExplicit = 'black';
    else if (stagePreviewBg === 'green') syncBgUserExplicit = 'green';

    const expFmtByBg = { checker: 'alpha_webm', white: 'white_mp4', dark: 'black_mp4', green: 'green_mp4' };
    if (expFmtByBg[stagePreviewBg]) expState.row1Format = expFmtByBg[stagePreviewBg];

    const frame = document.getElementById('canvasFrame');
    if (frame) frame.dataset.stageBg = stagePreviewBg;
    const score = getScore();
    if (score && typeof state !== 'undefined') {
      const isRaster = Boolean(score.matteOnly || String(state.renderSource || '').startsWith('raw'));
      if (isRaster) {
        const presetNow = score.stageAppearance?.preset || '';
        const nextInk = (stagePreviewBg === 'dark' || presetNow === 'transparentLight' || presetNow === 'gold') ? 'white' : 'dark';
        if (typeof ensureScoreMatteConfig === 'function') {
          const mc = ensureScoreMatteConfig(score);
          mc.defaultConfig.inkMode = nextInk;
          mc.defaultConfig.inkColor = nextInk === 'white' ? '#ffffff' : '#14171f';
          for (const k of Object.keys(mc.pages || {})) {
            if (mc.pages[k]) {
              mc.pages[k].inkMode = nextInk;
              mc.pages[k].inkColor = mc.defaultConfig.inkColor;
            }
          }
        }
        state.renderSource = nextInk === 'white' ? 'raw_alpha_white' : 'raw_alpha_dark';
        score.designSource = state.renderSource;
        if (typeof transparentMatteCache !== 'undefined' && transparentMatteCache && typeof transparentMatteCache.delete === 'function') {
          for (const key of Array.from(transparentMatteCache.keys())) {
            if (String(key).startsWith(`${score.id}_`)) transparentMatteCache.delete(key);
          }
        }
      } else {
        const targetTheme = stagePreviewBg === 'dark'
          ? 'alpha-light'
          : (stagePreviewBg === 'checker' || stagePreviewBg === 'green' ? 'alpha-ink' : 'paper-white');
        state.theme = targetTheme;
      }
    }
    if (score && activeStep === 'stage') syncTransportUI();
    if (typeof syncAdaptiveCheckerTone === 'function') syncAdaptiveCheckerTone(score);
    syncStageToVideoBackdrop();
    refreshStageCompareBar();
  }

  function syncFrameModeToExport(mode) {
    expState.row1Range = mode === 'score_only' ? 'strip' : 'frame';
    if (activeStep === 'export' && els.stepExportBody) {
      renderExportPanelInto(els.stepExportBody);
    }
  }

  function isStageTransparentPreferred() {
    if (stagePreviewBg === 'green' || stagePreviewBg === 'white' || stagePreviewBg === 'dark') return false;
    if (syncBgUserExplicit === 'white' || syncBgUserExplicit === 'green' || syncBgUserExplicit === 'black') return false;
    const score = getScore();
    const palette = stagePalette(score);
    if (palette) return palette.bg === null;
    if (stagePreviewBg === 'checker') return true;
    const cfg = score?.motionConfig;
    if (cfg && cfg.backingPlate && cfg.backingPlate !== 'none') return false;
    return true;
  }

  function syncStageToVideoBackdrop() {
    if (typeof state === 'undefined' || !state.vidOvBox) return;
    const score = getScore();
    const cfg = score && typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(score) : score?.motionConfig;
    const plate = cfg?.backingPlate || 'none';
    if (plate === 'none') {
      state.vidOvBox.style = 'pure-alpha';
      state.vidOvBox.alpha = 0;
      state.vidOvBox.alphaPlate = false;
    } else if (plate === 'frosted_dark') {
      state.vidOvBox.style = 'frosted-dark';
      state.vidOvBox.alpha = Math.max(0.15, Math.min(1, Number(cfg?.backingAlpha) || 0.82));
      state.vidOvBox.alphaPlate = true;
    } else {
      state.vidOvBox.style = 'frosted-light';
      state.vidOvBox.alpha = score?.matteOnly ? 0 : Math.max(0.15, Math.min(1, Number(cfg?.backingAlpha) || 0.82));
      state.vidOvBox.alphaPlate = true;
    }
    const hasRealVid = Boolean(state.vidElement && !state.vidUsingSynthetic4K);
    const hasAnyVid = hasRealVid || Boolean(state.clipDemo);
    let nextBg = state.vidOvBox.background || '';
    if (hasAnyVid) {
      nextBg = 'video';
    } else if (syncBgUserExplicit === 'white' || syncBgUserExplicit === 'black' || syncBgUserExplicit === 'green' || syncBgUserExplicit === 'alpha') {
      nextBg = syncBgUserExplicit;
    } else if (stagePreviewBg === 'green') {
      nextBg = 'green';
    } else if (stagePreviewBg === 'dark') {
      nextBg = 'black';
    } else if (stagePreviewBg === 'white') {
      nextBg = 'white';
    } else if (isStageTransparentPreferred()) {
      nextBg = 'alpha';
    } else {
      nextBg = 'white';
    }
    state.vidOvBox.background = nextBg;
    const bgSel = document.getElementById('clipBg');
    if (bgSel) {
      const opt = bgSel.querySelector(`[value="${nextBg}"]`);
      if (opt) opt.disabled = false;
      bgSel.value = nextBg;
    }
    const vFrame = document.getElementById('vidStageFrame');
    if (vFrame) vFrame.dataset.vidBg = nextBg;
    if (typeof syncAdaptiveCheckerTone === 'function') syncAdaptiveCheckerTone(score);
    if (typeof refreshClipControls === 'function' && document.getElementById('clipAspect')) {
      refreshClipControls();
    }
    if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
      renderVideoCompositeFrame(typeof getVideoStudioCurrentTime === 'function' ? getVideoStudioCurrentTime() : 0, false);
    }
  }

  function applySyncBackdrop(modeKey) {
    if (typeof state === 'undefined' || !state.vidOvBox) return;
    const hasRealVid = Boolean(state.vidElement && !state.vidUsingSynthetic4K);
    if (modeKey === 'real_video' && hasRealVid) {
      state.clipDemo = false;
      state.vidUsingSynthetic4K = false;
      state.vidOvBox.background = 'video';
      syncBgUserExplicit = '';
    } else if (modeKey === 'demo_video') {
      state.clipDemo = false;
      state.vidUsingSynthetic4K = !hasRealVid;
      state.vidOvBox.background = 'black';
      syncBgUserExplicit = 'black';
    } else {
      state.clipDemo = false;
      state.vidOvBox.background = modeKey;
      syncBgUserExplicit = modeKey;
    }
    const bgSel = document.getElementById('clipBg');
    if (bgSel) {
      const targetVal = modeKey === 'real_video' ? 'video' : (modeKey === 'demo_video' ? 'black' : modeKey);
      const opt = bgSel.querySelector(`[value="${targetVal}"]`);
      if (opt) opt.disabled = false;
      bgSel.value = targetVal;
    }
    const vFrame = document.getElementById('vidStageFrame');
    if (vFrame) vFrame.dataset.vidBg = state.vidOvBox.background;
    if (typeof syncAdaptiveCheckerTone === 'function') syncAdaptiveCheckerTone(getScore());
    if (typeof saveClipPlacement === 'function') saveClipPlacement();
    if (typeof refreshClipControls === 'function') refreshClipControls();
    if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
      renderVideoCompositeFrame(typeof getVideoStudioCurrentTime === 'function' ? getVideoStudioCurrentTime() : 0, false);
    }
    refreshStageCompareBar();
  }

  function switchToLiveCompositeCompare() {
    const hasRealVid = Boolean(typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K);
    if (!hasRealVid && typeof state !== 'undefined') {
      state.clipDemo = false;
      state.vidUsingSynthetic4K = true;
      if (state.vidOvBox) state.vidOvBox.background = 'black';
      syncBgUserExplicit = 'black';
    } else if (typeof state !== 'undefined' && state.vidOvBox) {
      state.clipDemo = false;
      state.vidOvBox.background = 'video';
    }
    goStep('sync');
    setTimeout(() => {
      if (typeof refreshClipControls === 'function') refreshClipControls();
      if (typeof state !== 'undefined' && state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
        renderVideoCompositeFrame(typeof getVideoStudioCurrentTime === 'function' ? getVideoStudioCurrentTime() : 0, false);
      }
      refreshStageCompareBar();
    }, 90);
  }

  function refreshStageCompareBar() {
    if (!els.stageCompareBar || isFullCenterStep()) return;
    const score = getScore();
    if (els.btnToggleOverview) {
      const nBars = Array.isArray(score?.measures) ? score.measures.length : 0;
      els.btnToggleOverview.setAttribute('aria-pressed', String(overviewOpen));
      els.btnToggleOverview.textContent = overviewOpen
        ? '收起小节编排 ▴'
        : (nBars ? `小节编排与总览 (${nBars}) ▾` : '小节编排与总览 ▾');
    }
    if (els.scbBackdrop) {
      if (activeStep === 'sync') {
        const hasRealVid = Boolean(typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K);
        const curBg = typeof clipBackground === 'function' ? clipBackground() : (state?.vidOvBox?.background || 'white');
        const isRealOn = curBg === 'video' && hasRealVid;
        const box = state?.vidOvBox || {};
        const activeInk = StageInk.active(score) ? StageInk.read(score).line.toUpperCase() : (box.customInkActive && box.inkColor) ? String(box.inkColor).toUpperCase() : (curBg === 'black' ? '#FFFFFF' : String(stagePalette(score)?.ink || '#1D1D1F').toUpperCase());
        const opPct = Math.round((box.scoreOpacity ?? 1) * 100);
        const bgSelectVal = isRealOn ? 'real_video' : (curBg === 'video' ? 'black' : curBg);
        const bgChoices = [];
        if (hasRealVid) bgChoices.push(['real_video', '原片实景']);
        bgChoices.push(['alpha', '透明通道'], ['white', '纯白底'], ['black', '黑底白谱'], ['green', '绿幕']);
        els.scbBackdrop.innerHTML = `
          <div class="osf-sync-ink-strip">
            <span class="osf-sync-cap">谱面墨色</span>
            <button type="button" data-syncink="#FFFFFF" aria-pressed="${activeInk === '#FFFFFF'}"><i class="osf-ink-dot is-w"></i>白墨</button>
            <button type="button" data-syncink="#1D1D1F" aria-pressed="${activeInk === '#1D1D1F'}"><i class="osf-ink-dot is-k"></i>黑墨</button>
            <button type="button" data-syncink="#F5C451" aria-pressed="${activeInk === '#F5C451'}"><i class="osf-ink-dot is-g"></i>金墨</button>
            <label class="osf-sync-ink-pick" title="自定义谱面墨色"><input type="color" id="osfSyncInkPicker" value="${/^#[0-9A-F]{6}$/.test(activeInk) ? activeInk : '#FFFFFF'}"></label>
            <span class="osf-sync-sep"></span>
            ${[100, 85, 70].map((pv) => `<button type="button" data-syncop="${pv}" aria-pressed="${Math.abs(opPct - pv) <= 2}">${pv}%</button>`).join('')}
            <select id="osfSyncBgCompact" class="osf-sync-bg-sel" aria-label="背景模式">
              ${bgChoices.map(([k, l]) => `<option value="${k}" ${bgSelectVal === k ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
        `;
      } else {
        els.scbBackdrop.innerHTML = '';
        const frame = document.getElementById('canvasFrame');
        if (frame && !frame.dataset.stageBg) frame.dataset.stageBg = stagePreviewBg;
        if (typeof syncAdaptiveCheckerTone === 'function') syncAdaptiveCheckerTone(score);
      }
    }
    if (els.scbZoomBox && typeof state !== 'undefined') {
      if (activeStep === 'sync') {
        const vzPct = Math.round((Number(state.vidViewportZoom) || 1) * 100);
        const ozPct = Math.round((Number(state.vidOvBox?.scale) || 1.15) * 100);
        const wheelLabel = syncWheelOverlayAction === 'bars' ? '切小节' : '缩放';
        els.scbZoomBox.innerHTML = `
          <button type="button" class="osf-scb-zmode" data-ztarget="${syncWheelOverlayAction}" title="悬停谱面框滚轮动作：切小节(1/2/4/整行) 或 缩放叠谱（按住 Ctrl+滚轮始终缩放）">
            滚轮:${wheelLabel}
          </button>
          <label class="osf-scb-zitem" title="缩放整个视频预览窗口">
            <span>视频窗</span>
            <input type="range" id="osfScbVidZoomRange" min="50" max="240" step="5" value="${vzPct}">
            <button type="button" class="osf-scb-zval" data-zreset="vid" title="点击复位 100%">${vzPct}%</button>
          </label>
          <label class="osf-scb-zitem" title="缩放剪辑画面内的动态谱面">
            <span>叠谱</span>
            <input type="range" id="osfScbOvZoomRange" min="55" max="280" step="5" value="${ozPct}">
            <button type="button" class="osf-scb-zval" data-zreset="ov" title="点击复位 115%">${ozPct}%</button>
          </label>
        `;
      } else {
        const szPct = Math.round((Number(state.stageViewportZoom) || 1) * 100);
        els.scbZoomBox.innerHTML = `
          <label class="osf-scb-zitem" title="支持鼠标滚轮、手机双指捏合或拉杆放大缩小视窗">
            <span>视窗缩放</span>
            <input type="range" id="osfScbStageZoomRange" min="60" max="260" step="5" value="${szPct}">
            <button type="button" class="osf-scb-zval" data-zreset="stage" title="点击复位 100%">${szPct}%</button>
          </label>
        `;
      }
    }
    const pageCount = Array.isArray(score?.pageDataUrls) ? score.pageDataUrls.length : 0;
    if (els.scbPageNav) {
      els.scbPageNav.hidden = true;
    }
    refreshSyncNoVidBanner();
  }

  function getCurrentOverviewScoreSec() {
    if (activeStep === 'sync' && typeof alignedScoreTime === 'function' && typeof getVideoStudioCurrentTime === 'function') {
      return alignedScoreTime(getVideoStudioCurrentTime());
    }
    return typeof state !== 'undefined' ? (state.currentTimeSec || 0) : 0;
  }

  function renderTopOverview(score, sec) {
    if (!overviewOpen || isFullCenterStep() || !els.topOverviewStrip || !score) return;
    if (score.id !== overviewLastScoreId) {
      overviewLastScoreId = score.id || '';
      overviewManualPage = null;
      overviewManualRow = null;
      overviewLastScoreKey = '';
    }
    const spb = typeof getSecPerBeat === 'function' ? getSecPerBeat(score) : (60 / (score.bpm || 96));
    const t = Math.max(0, Number(sec) || 0);
    let barIdx = 0;
    let beatInBar = 0;
    const isCountIn = Number(sec) < 0;
    if (typeof locateMeasureAtTotalBeats === 'function' && !isCountIn) {
      const pos = locateMeasureAtTotalBeats(score, t / spb);
      barIdx = pos.barIdx || 0;
      beatInBar = pos.beatInBar || 0;
    }
    const measures = Array.isArray(score.measures) ? score.measures : [];
    const hasPages = Array.isArray(score.pageDataUrls) && score.pageDataUrls.length > 0;
    if (els.scbStatus) {
      const barLabel = measures.length ? `第 ${Math.min(measures.length, barIdx + 1)}/${measures.length} 小节` : '谱面总览';
      els.scbStatus.textContent = barLabel;
    }

    const effectiveMode = hasPages ? overviewViewMode : 'bars';
    if (els.ovModeSwitch) {
      const rowBtn = els.ovModeSwitch.querySelector('[data-ovmode="row"]');
      if (rowBtn) rowBtn.hidden = !hasPages;
      els.ovModeSwitch.querySelectorAll('[data-ovmode]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.ovmode === effectiveMode));
      });
    }

    const jumpToBarIdx = (idx) => {
      const beats = typeof ScoreTimeMap !== 'undefined' && ScoreTimeMap?.getScoreBeatTimeSec
        ? ScoreTimeMap.getScoreBeatTimeSec(score, idx + 1, 0)
        : idx * (score.beatsPerBar || 4) * spb;
      seekUnifiedScoreTime(score, beats);
      if (window.StageDirectEditor?.renderMeasureBar) window.StageDirectEditor.renderMeasureBar();
    };

    if (hasPages && effectiveMode === 'row' && els.overviewCanvasWrap && els.overviewCanvas) {
      els.overviewCanvasWrap.hidden = false;
      if (els.overviewBarRibbon) els.overviewBarRibbon.hidden = true;
      const imgs = (typeof loadedPageImagesMap !== 'undefined' && loadedPageImagesMap.get(score.id)) || [];
      if (!imgs.length && typeof hydrateScoreImages === 'function') {
        hydrateScoreImages(score).then(() => renderTopOverview(score, sec));
        return;
      }
      const allRowMap = new Map();
      for (let i = 0; i < measures.length; i++) {
        const mm = measures[i];
        const b = mm?.origBox;
        if (!b || !Number.isFinite(b.x0) || !Number.isFinite(b.x1) || !Number.isFinite(b.sysY0) || !Number.isFinite(b.sysY1)) continue;
        if (b.x1 <= b.x0 || b.sysY1 <= b.sysY0) continue;
        const pIdx = Math.max(0, Number(b.pageIdx) || 0);
        const rKey = Number.isFinite(Number(mm.row)) ? Number(mm.row) : 0;
        const key = `${pIdx}_${rKey}`;
        if (!allRowMap.has(key)) allRowMap.set(key, { pageIdx: pIdx, rowKey: rKey, list: [] });
        allRowMap.get(key).list.push({ mm, idx: i, b });
      }
      const allRows = [...allRowMap.values()]
        .sort((a, b) => (a.pageIdx - b.pageIdx) || (a.rowKey - b.rowKey))
        .map((grp, rIdx) => {
          const img = imgs[grp.pageIdx] || imgs[0];
          const iw = img?.naturalWidth || img?.width || 1;
          const ih = img?.naturalHeight || img?.height || 1;
          grp.list.sort((a, b) => a.b.x0 - b.b.x0);
          const minX0 = Math.min(...grp.list.map((x) => x.b.x0));
          const maxX1 = Math.max(...grp.list.map((x) => x.b.x1));
          const minY0 = Math.min(...grp.list.map((x) => x.b.sysY0));
          const maxY1 = Math.max(...grp.list.map((x) => x.b.sysY1));
          const spanY = Math.max(0.02, maxY1 - minY0);
          const sx0 = Math.max(0, minX0 - 0.012);
          const sx1 = Math.min(1, maxX1 + 0.012);
          const sy0 = Math.max(0, minY0 - Math.max(0.012, spanY * 0.16));
          const sy1 = Math.min(1, maxY1 + Math.max(0.012, spanY * 0.16));
          return {
            ...grp,
            rIdx,
            img,
            iw,
            ih,
            sx0, sx1, sy0, sy1,
            sw: Math.max(4, (sx1 - sx0) * iw),
            sh: Math.max(4, (sy1 - sy0) * ih)
          };
        });
      overviewRowCount = allRows.length;
      if (els.ovRowNav) els.ovRowNav.hidden = allRows.length === 0;
      if (!allRows.length) return;
      const autoRowIdx = Math.max(0, allRows.findIndex((rg) => rg.list.some((x) => x.idx === barIdx)));
      const targetRowIdx = overviewManualRow !== null
        ? Math.max(0, Math.min(allRows.length - 1, overviewManualRow))
        : autoRowIdx;
      overviewLastRowIdx = targetRowIdx;
      const rg = allRows[targetRowIdx];
      if (els.ovRowLabel) {
        const firstBar = rg.list[0]?.mm?.bar ?? (rg.list[0]?.idx + 1);
        const lastBar = rg.list[rg.list.length - 1]?.mm?.bar ?? (rg.list[rg.list.length - 1]?.idx + 1);
        els.ovRowLabel.textContent = `第 ${targetRowIdx + 1}/${allRows.length} 行 · M${firstBar}-${lastBar}`;
      }
      if (els.ovFollowRow) els.ovFollowRow.hidden = overviewManualRow === null;

      const canvasRect = els.overviewCanvas.getBoundingClientRect();
      const rect = (canvasRect.width >= 24 && canvasRect.height >= 24)
        ? canvasRect
        : els.overviewCanvasWrap.getBoundingClientRect();
      if (rect.width < 24 || rect.height < 24) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.round(rect.width * dpr);
      const th = Math.round(rect.height * dpr);
      if (els.overviewCanvas.width !== tw || els.overviewCanvas.height !== th) {
        els.overviewCanvas.width = tw;
        els.overviewCanvas.height = th;
      }
      const octx = els.overviewCanvas.getContext('2d');
      if (!octx || !rg.img || rg.iw < 16 || rg.ih < 16) return;
      octx.save();
      octx.clearRect(0, 0, tw, th);
      octx.fillStyle = '#FFFFFF';
      octx.fillRect(0, 0, tw, th);

      const padX = Math.round(10 * dpr);
      const padY = Math.round(8 * dpr);
      const availW = Math.max(24, tw - padX * 2);
      const availH = Math.max(24, th - padY * 2);
      const scale = Math.min(availW / rg.sw, availH / rg.sh);
      const drawW = rg.sw * scale;
      const drawH = rg.sh * scale;
      const imgX = Math.round((tw - drawW) * 0.5);
      const imgY = Math.round((th - drawH) * 0.5);
      octx.drawImage(rg.img, rg.sx0 * rg.iw, rg.sy0 * rg.ih, rg.sw, rg.sh, imgX, imgY, drawW, drawH);

      const accHex = '#0071E3';
      const mapX = (normX) => imgX + ((normX - rg.sx0) / Math.max(0.001, rg.sx1 - rg.sx0)) * drawW;
      const hitBars = [];
      for (const item of rg.list) {
        const bx0 = mapX(item.b.x0);
        const bx1 = mapX(item.b.x1);
        const innerX0 = mapX(item.b.innerX0 ?? item.b.x0);
        hitBars.push({ idx: item.idx, bx0, bx1, innerX0 });

        octx.strokeStyle = item.idx === barIdx ? 'rgba(0, 113, 227, 0.72)' : 'rgba(15, 23, 42, 0.14)';
        octx.lineWidth = (item.idx === barIdx ? 1.8 : 1) * dpr;
        if (item.idx === barIdx) {
          octx.fillStyle = 'rgba(0, 113, 227, 0.10)';
          octx.fillRect(bx0, imgY, Math.max(4, bx1 - bx0), drawH);
        }
        octx.strokeRect(bx0, imgY, Math.max(4, bx1 - bx0), drawH);

        octx.fillStyle = item.idx === barIdx ? accHex : '#6E6E73';
        octx.font = `700 ${Math.round(10 * dpr)}px Inter, "Noto Sans SC", sans-serif`;
        octx.textAlign = 'left';
        octx.textBaseline = 'top';
        octx.fillText(`M${item.mm.bar || (item.idx + 1)}`, bx0 + 4 * dpr, imgY + 3 * dpr);

        if (item.idx === barIdx) {
          const ptrNormX = typeof computeExactPointerNormX === 'function'
            ? computeExactPointerNormX(item.mm, isCountIn ? 0 : beatInBar, score.beatsPerBar)
            : (item.b.innerX0 ?? item.b.x0);
          const px = mapX(ptrNormX);
          octx.strokeStyle = 'rgba(0, 113, 227, 0.26)';
          octx.lineWidth = 5 * dpr;
          octx.beginPath();
          octx.moveTo(px, imgY);
          octx.lineTo(px, imgY + drawH);
          octx.stroke();
          octx.strokeStyle = accHex;
          octx.lineWidth = 2 * dpr;
          octx.beginPath();
          octx.moveTo(px, imgY);
          octx.lineTo(px, imgY + drawH);
          octx.stroke();
        }
      }
      octx.restore();
      overviewHitMap = { mode: 'rows', pageIdx: rg.pageIdx, rows: [{ rx: imgX, ry: imgY, rw: drawW, rh: drawH, bars: hitBars }] };
      return;
    }

    if (els.overviewCanvasWrap) els.overviewCanvasWrap.hidden = true;
    if (els.ovRowNav) els.ovRowNav.hidden = true;
    if (els.overviewBarRibbon) {
      els.overviewBarRibbon.hidden = false;
      const imgs = hasPages ? ((typeof loadedPageImagesMap !== 'undefined' && loadedPageImagesMap.get(score.id)) || []) : [];
      if (hasPages && !imgs.length && typeof hydrateScoreImages === 'function') {
        hydrateScoreImages(score).then(() => renderTopOverview(score, sec));
      }
      const scoreKey = `${score.id}_${measures.length}_${imgs.length}_${effectiveMode}`;
      if (overviewLastScoreKey !== scoreKey) {
        overviewLastScoreKey = scoreKey;
        overviewLastBarIdx = -1;
        els.overviewBarRibbon.replaceChildren();
        measures.forEach((m, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.bidx = String(idx);
          const chord = m.chord || (typeof inferMeasureChordSymbol === 'function' ? inferMeasureChordSymbol(m, score) : '') || '';
          if (hasPages && m.origBox && imgs.length) {
            btn.className = 'osf-ov-bar-card is-image';
            const rowTag = Number.isFinite(Number(m.row)) ? `L${Number(m.row) + 1}` : '';
            btn.innerHTML = `
              <div class="osf-ov-card-meta"><strong>M${m.bar || (idx + 1)}</strong><span>${chord || rowTag}</span></div>
              <canvas class="osf-ov-bar-thumb" width="320" height="124"></canvas>
            `;
            const cnv = btn.querySelector('canvas');
            const b = m.origBox;
            const img = imgs[b.pageIdx || 0] || imgs[0];
            const iw = img?.naturalWidth || img?.width || 0;
            const ih = img?.naturalHeight || img?.height || 0;
            if (cnv && img && iw > 16 && ih > 16 && b.x1 > b.x0 && b.sysY1 > b.sysY0) {
              const c2 = cnv.getContext('2d');
              const padX = Math.max(0.004, (b.x1 - b.x0) * 0.04);
              const padY = Math.max(0.008, (b.sysY1 - b.sysY0) * 0.14);
              const sx0 = Math.max(0, b.x0 - padX);
              const sx1 = Math.min(1, b.x1 + padX);
              const sy0 = Math.max(0, b.sysY0 - padY);
              const sy1 = Math.min(1, b.sysY1 + padY);
              const sw = Math.max(4, (sx1 - sx0) * iw);
              const sh = Math.max(4, (sy1 - sy0) * ih);
              c2.fillStyle = '#FFFFFF';
              c2.fillRect(0, 0, cnv.width, cnv.height);
              const sc = Math.min((cnv.width - 8) / sw, (cnv.height - 6) / sh);
              const dw = sw * sc;
              const dh = sh * sc;
              c2.drawImage(img, sx0 * iw, sy0 * ih, sw, sh, (cnv.width - dw) * 0.5, (cnv.height - dh) * 0.5, dw, dh);
            }
          } else {
            btn.className = 'osf-ov-bar-card is-digital';
            const evCnt = Array.isArray(m.events) ? m.events.filter((ev) => !ev.isRestEvent && (ev.notes?.length || ev.drumHits?.length)).length : 0;
            btn.innerHTML = `
              <div class="osf-ov-card-meta"><strong>M${m.bar || (idx + 1)}</strong><span>${score.beatsPerBar || 4}/${score.beatUnit || 4}</span></div>
              <div class="osf-ov-card-chord">${chord || (evCnt ? `${evCnt} 击/音` : '休止')}</div>
            `;
          }
          btn.onclick = () => jumpToBarIdx(idx);
          els.overviewBarRibbon.append(btn);
        });
      }
      if (overviewLastBarIdx !== barIdx) {
        const prevEl = els.overviewBarRibbon.querySelector('.osf-ov-bar-card.is-active');
        if (prevEl) prevEl.classList.remove('is-active');
        const curEl = els.overviewBarRibbon.querySelector(`.osf-ov-bar-card[data-bidx="${barIdx}"]`);
        if (curEl) {
          curEl.classList.add('is-active');
          if (typeof curEl.scrollIntoView === 'function') {
            curEl.scrollIntoView({ inline: 'nearest', block: 'nearest' });
          }
        }
        overviewLastBarIdx = barIdx;
      }
    }
  }

  function toggleOverview(forceVal = null) {
    overviewOpen = typeof forceVal === 'boolean' ? forceVal : !overviewOpen;
    if (!overviewOpen) {
      overviewManualPage = null;
      overviewManualRow = null;
    }
    applyLayoutVisibility();
    if (overviewOpen) {
      const s = getScore();
      const t = getCurrentOverviewScoreSec();
      if (window.StageDirectEditor?.renderMeasureBar) window.StageDirectEditor.renderMeasureBar();
      requestAnimationFrame(() => renderTopOverview(s, t));
    }
    triggerStageResize();
  }

  // -------- Left Sidebar Rendering (Tab 1: Projects / Tab 2: Structure & Tools) --------
  function renderProjectsListInto(container, closeAfterSelect = false) {
    if (!container) return;
    const active = getScore();
    const demoList = (typeof BUILTIN_DEMO_PACK !== 'undefined' && Array.isArray(BUILTIN_DEMO_PACK))
      ? BUILTIN_DEMO_PACK
      : (typeof PUBLIC_DOMAIN_DEMO_SCORE !== 'undefined' ? [PUBLIC_DOMAIN_DEMO_SCORE] : []);
    const vaultIds = new Set((state.cachedVault || []).map((x) => x.id));
    const allScores = [...(state.cachedVault || []), ...demoList.filter((d) => !vaultIds.has(d.id))];
    const q = projectSearch.trim().toLowerCase();
    const filtered = q ? allScores.filter((s) => (s.title || '').toLowerCase().includes(q) || (s.subtitle || '').toLowerCase().includes(q)) : allScores;

    container.replaceChildren();
    const actions = document.createElement('div');
    actions.className = 'osf-side-actions';
    actions.innerHTML = `
      <button type="button" class="osf-btn-primary osf-act-import-score">+ 导入曲谱/图片/PDF</button>
      <button type="button" class="osf-act-import-bgm">+ 导入 BGM</button>
    `;
    actions.querySelector('.osf-act-import-score').onclick = () => flowId('fileInputScore')?.click();
    actions.querySelector('.osf-act-import-bgm').onclick = () => window.TimelineDock?.importBgm?.();

    actions.append(flowButton('新建乐谱', () => goStep('import', {page:'create'})), flowButton('乐谱库', () => goStep('import', {page:'library'})));
    const searchBox = document.createElement('input');
    searchBox.type = 'search';
    searchBox.className = 'osf-side-search';
    searchBox.placeholder = '搜索本地工程库…';
    searchBox.value = projectSearch;
    searchBox.oninput = (e) => {
      projectSearch = e.target.value;
      renderProjectsListInto(container, closeAfterSelect);
    };

    const list = document.createElement('div');
    list.className = 'osf-project-list';

    const localItems = filtered.filter((s) => !s.isPublicDemo);
    const demoItems = filtered.filter((s) => Boolean(s.isPublicDemo));

    const appendScoreCard = (item) => {
      const isCur = active && item.id === active.id;
      const hasBgm = Boolean(item.audioSync?.bgmName || (typeof BgmRuntime !== 'undefined' && BgmRuntime.buffers.has(item.id)));
      const card = document.createElement('div');
      card.className = isCur ? 'osf-proj-card is-active' : 'osf-proj-card';
      const kindBadge = item.isPublicDemo ? '公版示范' : (item.matteOnly ? `${item.pageDataUrls?.length || 1}页底图` : (item.staffKindLabel || '数字谱'));
      card.innerHTML = `
        <button type="button" class="osf-proj-main">
          <div class="osf-proj-title">${escHtml(item.title || '未命名曲谱')}</div>
          <div class="osf-proj-meta">
            <span>${escHtml(kindBadge)}</span>
            <span>${item.measures?.length || 0} 小节</span>
            <span>${item.bpm || 96} BPM</span>
            ${hasBgm ? '<span class="osf-badge-bgm">BGM</span>' : ''}
          </div>
        </button>
        ${!item.isPublicDemo ? '<button type="button" class="osf-proj-del" title="移除本地缓存" aria-label="移除曲谱">×</button>' : ''}
      `;
      card.querySelector('.osf-proj-main').onclick = async () => {
        await selectScoreById(item.id);
        if (closeAfterSelect) {
          mobileSheetOpen = false;
          applyLayoutVisibility();
        }
      };
      const delBtn = card.querySelector('.osf-proj-del');
      if (delBtn) {
        delBtn.onclick = async (e) => {
          e.stopPropagation();
          state.cachedVault = state.cachedVault.filter((x) => x.id !== item.id);
          loadedPageImagesMap.delete(item.id);
          await deleteScoreFromBrowserCache(item.id);
          if (state.activeScoreId === item.id) {
            const nextId = state.cachedVault[0] ? state.cachedVault[0].id : 'public_domain_romance';
            await selectScoreById(nextId);
          } else {
            renderVaultBar();
            refresh();
          }
          showToast('已从本地工程库移除曲谱');
        };
      }
      list.append(card);
    };

    if (localItems.length > 0) {
      const secHead = document.createElement('div');
      secHead.className = 'osf-proj-sec-head';
      secHead.innerHTML = `<span>本地导入（仅存本机缓存 · ${localItems.length}）</span><button type="button" class="osf-proj-clear-all">清空全部</button>`;
      secHead.querySelector('.osf-proj-clear-all').onclick = async () => {
        if (typeof clearAllBrowserCacheVault === 'function') await clearAllBrowserCacheVault();
        showToast('已清空全部本地导入缓存');
      };
      list.append(secHead);
      for (const item of localItems) appendScoreCard(item);
    }
    if (demoItems.length > 0) {
      const demoHead = document.createElement('div');
      demoHead.className = 'osf-proj-sec-head';
      demoHead.innerHTML = `<span>内置无版权示范谱（${demoItems.length}）</span>`;
      list.append(demoHead);
      for (const item of demoItems) appendScoreCard(item);
    }

    container.append(actions, searchBox, list);
  }

  function renderStructureInto(container) {
    if (!container) return;
    const score = getScore();
    container.replaceChildren();
    if (!score) return;

    // 1. Multi-track / Voice selector
    if (Array.isArray(score.tracks) && score.tracks.length > 1) {
      const trCard = document.createElement('section');
      trCard.className = 'studio-subcard';
      trCard.innerHTML = '<div class="osf-card-head"><span>声部与音轨</span></div><div class="osf-track-list"></div>';
      const tList = trCard.querySelector('.osf-track-list');
      const list = score.creationTemplate==='ensemble' ? [{id:'',name:'总谱'},...score.tracks] : score.tracks;
      for (const t of list) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = t.name || `音轨 ${t.id}`;
        b.setAttribute('aria-pressed', String(String(score.activeTrackId??'') === String(t.id)));
        b.onclick = () => {
          const sel = flowId('scoreTrack');
          if (sel) {
            sel.value = String(t.id);
            sel.dispatchEvent(new Event('change'));
          }
          refresh();
        };
        tList.append(b);
      }
      container.append(trCard);
    }

    // 2. Pending Review Queue
    const flagged = (score.measures || []).map((m, idx) => (m.recognitionReview ? { idx, bar: m.bar || idx + 1, reason: m.recognitionReview } : null)).filter(Boolean);
    if (flagged.length) {
      const revCard = document.createElement('section');
      revCard.className = 'studio-subcard';
      revCard.innerHTML = `<div class="osf-card-head"><span>待复核小节</span><span class="osf-warn-pill">${flagged.length} 处</span></div><div class="osf-flag-list"></div>`;
      const fList = revCard.querySelector('.osf-flag-list');
      for (const item of flagged) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'osf-flag-item';
        b.innerHTML = `<strong>第 ${item.bar} 小节</strong><span>${item.reason}</span>`;
        b.onclick = () => {
          if (state.activeWorkspace !== 'editor' && !score.matteOnly) goWorkspace('editor');
          if (typeof setReviewMode === 'function') setReviewMode(score.pageDataUrls?.length ? 'compare' : 'single');
          if (typeof reviewSeek === 'function') reviewSeek(item.idx);
        };
        fList.append(b);
      }
      container.append(revCard);
    }

    // 3. Measure Navigator Grid
    const navCard = document.createElement('section');
    navCard.className = 'studio-subcard';
    const curBarIdx = typeof locateMeasureAtTotalBeats === 'function'
      ? locateMeasureAtTotalBeats(score, Math.max(0, state.currentTimeSec || 0) / getSecPerBeat(score)).barIdx
      : 0;
    navCard.innerHTML = `<div class="osf-card-head"><span>小节快速跳转</span><span>共 ${score.measures.length} 小节</span></div><div class="osf-bar-grid"></div>`;
    const bGrid = navCard.querySelector('.osf-bar-grid');
    score.measures.forEach((m, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = String(m.bar || idx + 1);
      b.className = idx === curBarIdx ? 'is-current' : (m.recognitionReview ? 'is-flagged' : '');
      b.onclick = () => {
        const targetSec = getMeasureStartBeat(score, idx) * getSecPerBeat(score);
        state.currentTimeSec = targetSec;
        state.triggeredKeys.clear();
        if (state.activeWorkspace === 'videostudio' && typeof ScoreTimeMap !== 'undefined') {
          const mediaT = ScoreTimeMap.scoreTimeToMediaTime(score, targetSec);
          state._synthVidTime = mediaT;
          renderVideoCompositeFrame(mediaT, false);
        } else {
          syncTransportUI();
        }
        renderStructureInto(container);
      };
      bGrid.append(b);
    });
    container.append(navCard);

    // 4. Mode & Maintenance Tools
    const toolCard = document.createElement('section');
    toolCard.className = 'studio-subcard';
    toolCard.innerHTML = '<div class="osf-card-head"><span>工程工具与离线维护</span></div><div class="osf-tool-stack"></div>';
    const tStack = toolCard.querySelector('.osf-tool-stack');
    const addTool = (label, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.onclick = fn;
      tStack.append(b);
    };
    if (score.pageDataUrls?.length) {
      addTool('切换图谱模式（底图 / 识谱 / 对照）', () => openRasterChoice(score));
      addTool('整理与重排谱页顺序', () => openPageOrder(score));
      addTool('手动切分或合并小节线', () => editMatteBars(score));
      addTool('追加新谱页到当前工程', () => flowId('fileInputAppendPages')?.click());
    }
    addTool('清理本应用缓存（保留本地谱库）', () => clearAppCacheOnly());
    container.append(toolCard);
  }

  function renderLeftSidebar() {
    if (!els.leftBody) return;
    for (const b of els.leftTabs.querySelectorAll('[data-ltab]')) {
      b.setAttribute('aria-pressed', String(b.dataset.ltab === leftTab));
    }
    if (leftTab === 'projects') renderProjectsListInto(els.leftBody, !isDesktop());
    else renderStructureInto(els.leftBody);
  }

  // -------- Right Context-Sensitive Inspector Tabs --------
  function renderNotationPanelInto(container, isCompact = false) {
    const score = getScore();
    if (!score) return;
    container.replaceChildren();

    const layerCard = document.createElement('section');
    layerCard.className = 'studio-subcard';
    layerCard.innerHTML = '<div class="osf-card-head"><span>显示谱种自由组合</span></div><div class="osf-preset-grid osf-layer-btns"></div>';
    const layerHost = layerCard.querySelector('.osf-layer-btns');
    if (score.creationTemplate==='ensemble') {
      layerHost.className='score-notation-list';
      for (const track of score.tracks) {
        const name=document.createElement('strong');
        name.textContent=track.name;
        layerHost.append(name,ScoreTracks.notationPicker(track,()=>{
          ScoreTracks.select(score,score.activeTrackId);
          syncNotationLayers();
          resizeStage();
          syncTransportUI();
          persistScoreToBrowserCache(score);
        }));
      }
    }
    const layers = [
      ['standard', '五线谱'],
      ['tab', '六线谱'],
      ['jianpu', '数字简谱'],
      ['drum', '鼓谱']
    ];
    const drumOnly = isDrumTrack(score);
    const curBits = drumOnly ? 0 : Math.max(0, notationModes.indexOf(state.staffMode));
    for (const [k, label] of score.creationTemplate==='ensemble'?[]:layers) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.disabled = Boolean(score.matteOnly || (drumOnly && k !== 'drum') || (k === 'drum' && !drumOnly && !score.tracks?.some(t => t.drums)));
      const pressed = k === 'drum'
        ? (drumOnly || Boolean(score.showDrums))
        : Boolean(typeof layerBits !== 'undefined' && (curBits & layerBits[k]));
      b.setAttribute('aria-pressed', String(pressed));
      b.onclick = () => {
        const origBtn = document.querySelector(`[data-layer="${k === 'drum' ? 'drums' : k}"]`);
        if (origBtn) origBtn.click();
        else if (typeof layerBits !== 'undefined' && layerBits[k]) {
          const nextBits = (Math.max(0, notationModes.indexOf(state.staffMode)) ^ layerBits[k]) || layerBits[k];
          state.staffMode = notationModes[nextBits] || 'tab';
          if (typeof syncNotationLayers === 'function') syncNotationLayers();
        }
        renderNotationPanelInto(container, isCompact);
      };
      layerHost.append(b);
    }

    const stageCard = document.createElement('section');
    stageCard.className = 'studio-subcard';
    stageCard.innerHTML = `
      <div class="osf-card-head"><span>舞台形态与演奏可视化</span></div>
      <div class="osf-preset-grid">
        <button type="button" data-cam="page" aria-pressed="${state.cameraMode === 'page'}">多行乐谱</button>
        <button type="button" data-cam="standing" aria-pressed="${state.cameraMode === 'standing'}">立式动态舞台</button>
        <button type="button" class="osf-act-cycle-inst">切换乐器形态</button>
        <button type="button" class="osf-act-chords" aria-pressed="${Boolean(state.showChordDiagrams)}">和弦指型图</button>
        <button type="button" class="osf-act-fret" aria-pressed="${Boolean(state.showFretboard)}">横向指板</button>
        <button type="button" class="osf-act-source">${state.renderSource.startsWith('raw') ? '切回重排谱' : '切换透明原图'}</button>
      </div>
    `;
    for (const b of stageCard.querySelectorAll('[data-cam]')) {
      b.onclick = () => {
        state.cameraMode = b.dataset.cam;
        score.designCamera = state.cameraMode;
        if (!score.matteOnly && !String(state.renderSource || '').startsWith('raw')) {
          score.designOverlay = state.cameraMode === 'standing' ? 'standing' : 'follow_stage';
          state.vidOverlayKind = score.designOverlay;
        }
        syncTransportUI();
        persistScoreToBrowserCache(score);
        renderNotationPanelInto(container, isCompact);
      };
    }
    stageCard.querySelector('.osf-act-cycle-inst').onclick = () => {
      flowId('btnCycleStandingInstrument')?.click();
      renderNotationPanelInto(container, isCompact);
    };
    stageCard.querySelector('.osf-act-chords').onclick = () => {
      flowId('btnToggleChordDiagrams')?.click();
      renderNotationPanelInto(container, isCompact);
    };
    stageCard.querySelector('.osf-act-fret').onclick = () => {
      flowId('btnToggleFretVisible')?.click();
      renderNotationPanelInto(container, isCompact);
    };
    stageCard.querySelector('.osf-act-source').onclick = () => {
      if (!score.pageDataUrls?.length) { showToast('当前曲谱不含位图原页'); return; }
      const pageMatte0 = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(score, 0) : null;
      const rawKey = pageMatte0?.inkMode === 'white' ? 'raw_alpha_white' : 'raw_alpha_dark';
      state.renderSource = state.renderSource.startsWith('raw') ? 'engraved' : rawKey;
      score.designSource = state.renderSource;
      score.designOverlay = state.renderSource.startsWith('raw')
        ? 'orig_alpha'
        : (state.cameraMode === 'standing' ? 'standing' : 'follow_stage');
      state.vidOverlayKind = score.designOverlay;
      syncTransportUI();
      persistScoreToBrowserCache(score);
      refreshStageCompareBar();
      renderNotationPanelInto(container, isCompact);
    };

    const tuneCard = document.createElement('section');
    tuneCard.className = 'studio-subcard';
    tuneCard.innerHTML = `
      <div class="osf-card-head"><span>排版与快捷入口</span></div>
      <div class="osf-field-stack">
        <div class="osf-batch-row">
          <button type="button" class="osf-open-meta">曲名与变调夹</button>
          <button type="button" class="osf-open-palette">谱面配色</button>
        </div>
        <div class="osf-batch-row">
          <button type="button" class="osf-open-typo">字体与配色精调</button>
          <button type="button" class="osf-open-fx">动效与题字</button>
        </div>
      </div>
    `;
    tuneCard.querySelector('.osf-open-meta').onclick = () => window.StageDirectEditor?.openPopover?.('meta');
    tuneCard.querySelector('.osf-open-palette').onclick = () => window.StageDirectEditor?.openPopover?.('fx');
    tuneCard.querySelector('.osf-open-typo').onclick = () => showFlowTools('字体与配色');
    tuneCard.querySelector('.osf-open-fx').onclick = () => showFlowTools('演奏动效');

    container.append(layerCard, stageCard, tuneCard);
  }

  function renderReviewPanelInto(container, isCompact = false) {
    const score = getScore();
    if (!score) return;
    container.replaceChildren();

    if (score.matteOnly) {
      const card = document.createElement('section');
      card.className = 'studio-subcard';
      card.innerHTML = '<p class="osf-muted-note">当前曲谱处于纯透明底图模式。如需逐音校对与编辑数字音符，请先切换为「识别音符」或「原图与音符同步」。</p>';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'osf-btn-primary';
      btn.textContent = '切换图谱识别模式';
      btn.onclick = () => openRasterChoice(score);
      card.append(btn);
      container.append(card);
      return;
    }

    const viewCard = document.createElement('section');
    viewCard.className = 'studio-subcard';
    const hasCompare = Boolean(score.pageDataUrls?.length || score.sourceBars);
    const curRev = typeof reviewMode !== 'undefined' ? reviewMode : 'all';
    viewCard.innerHTML = `
      <div class="osf-card-head"><span>校谱视图与快捷精修</span></div>
      <div class="osf-preset-grid">
        <button type="button" data-rm="all" aria-pressed="${curRev === 'all'}">全谱总览</button>
        <button type="button" data-rm="single" aria-pressed="${curRev === 'single'}">单小节精修</button>
        <button type="button" data-rm="compare" ${hasCompare ? '' : 'disabled'} aria-pressed="${curRev === 'compare'}">原谱切片对照</button>
      </div>
      <div class="osf-batch-row">
        <button type="button" class="osf-btn-primary osf-rev-edit-note">编辑当前选中音</button>
        <button type="button" class="osf-rev-prev-bar">上一小节</button>
        <button type="button" class="osf-rev-next-bar">下一小节</button>
      </div>
      <div class="osf-batch-row">
        <button type="button" class="osf-rev-manual">同拍多音列表编辑</button>
        <button type="button" class="osf-rev-chords">编辑和弦拍点</button>
      </div>
    `;
    for (const b of viewCard.querySelectorAll('[data-rm]')) {
      b.onclick = () => {
        if (state.activeWorkspace !== 'editor') goWorkspace('editor');
        if (typeof setReviewMode === 'function') setReviewMode(b.dataset.rm);
        renderReviewPanelInto(container, isCompact);
      };
    }
    viewCard.querySelector('.osf-rev-edit-note').onclick = () => {
      if (state.activeWorkspace !== 'editor') goWorkspace('editor');
      if (typeof reviewMove === 'function') reviewMove('edit');
    };
    viewCard.querySelector('.osf-rev-prev-bar').onclick = () => flowSeek(-1);
    viewCard.querySelector('.osf-rev-next-bar').onclick = () => flowSeek(1);
    viewCard.querySelector('.osf-rev-manual').onclick = () => showFlowTools('逐音编辑');
    viewCard.querySelector('.osf-rev-chords').onclick = () => { if (typeof editChordMarks === 'function') editChordMarks(); };

    const flagged = (score.measures || []).map((m, i) => (m.recognitionReview ? { i, bar: m.bar || i + 1, reason: m.recognitionReview } : null)).filter(Boolean);
    const queueCard = document.createElement('section');
    queueCard.className = 'studio-subcard';
    queueCard.innerHTML = `<div class="osf-card-head"><span>待复核队列</span><span>${flagged.length ? `${flagged.length} 小节待确认` : '全部拍数守恒'}</span></div><div class="osf-flag-list"></div>`;
    const qList = queueCard.querySelector('.osf-flag-list');
    if (!flagged.length) {
      qList.innerHTML = '<p class="osf-muted-note">当前曲谱所有小节节拍守恒且未发现可疑识别项。</p>';
    } else {
      for (const item of flagged) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'osf-flag-item';
        b.innerHTML = `<strong>M${item.bar}</strong><span>${item.reason}</span>`;
        b.onclick = () => {
          if (state.activeWorkspace !== 'editor') goWorkspace('editor');
          if (typeof setReviewMode === 'function') setReviewMode(score.pageDataUrls?.length ? 'compare' : 'single');
          if (typeof reviewSeek === 'function') reviewSeek(item.i);
        };
        qList.append(b);
      }
    }

    const keysCard = document.createElement('section');
    keysCard.className = 'studio-subcard';
    keysCard.innerHTML = '<div class="osf-card-head"><span>键盘高效校谱快捷键</span></div><div class="osf-kbd-grid"><span>← / → 切换拍点</span><span>↑ / ↓ 同拍选音</span><span>Enter 编辑音符</span><span>Ctrl+Z / Y 撤销重做</span></div>';

    container.append(viewCard, queueCard);
    if (!isCompact) container.append(keysCard);
  }

  function renderExportPanelInto(container) {
    const score = getScore();
    if (!score) return;
    if (container === els.stepExportBody) {
      renderOneScreenExportStudio(container, score);
      return;
    }
    container.replaceChildren();

    // 1. Video Overlay Export Card
    const vidCard = document.createElement('section');
    vidCard.className = 'studio-subcard';
    const curBg = state.vidOvBox?.background || 'white';
    const curRes = String(state.vidOutRes || 1080);
    vidCard.innerHTML = `
      <div class="osf-card-head"><span>视频与透明叠谱导出</span></div>
      <div class="osf-field-stack">
        <label class="osf-select-row"><span>背景模式</span>
          <select class="osf-exp-bg">
            <option value="alpha" ${curBg === 'alpha' ? 'selected' : ''}>纯透明通道 (WebM Alpha)</option>
            <option value="video" ${curBg === 'video' ? 'selected' : ''}>合成实拍视频素材</option>
            <option value="white" ${curBg === 'white' ? 'selected' : ''}>纯净白底</option>
            <option value="green" ${curBg === 'green' ? 'selected' : ''}>绿幕抠像</option>
          </select>
        </label>
        <label class="osf-select-row"><span>导出分辨率</span>
          <select class="osf-exp-res">
            <option value="720" ${curRes === '720' ? 'selected' : ''}>720p 快速预览</option>
            <option value="1080" ${curRes === '1080' ? 'selected' : ''}>1080p 高清成片</option>
            <option value="2160" ${curRes === '2160' ? 'selected' : ''}>4K 超清母带</option>
          </select>
        </label>
        <div class="osf-batch-row">
          <button type="button" class="osf-exp-pick-vid">导入实拍视频</button>
          <button type="button" class="osf-btn-primary osf-exp-run-vid">开始导出叠谱视频</button>
        </div>
      </div>
    `;
    vidCard.querySelector('.osf-exp-bg').onchange = (e) => {
      const orig = flowId('clipBg');
      if (orig) { orig.value = e.target.value; orig.dispatchEvent(new Event('change')); }
    };
    vidCard.querySelector('.osf-exp-res').onchange = (e) => {
      const orig = flowId('vidOutResSelect');
      if (orig) { orig.value = e.target.value; orig.dispatchEvent(new Event('change')); }
    };
    vidCard.querySelector('.osf-exp-pick-vid').onclick = () => {
      if (state.activeWorkspace !== 'videostudio') switchMode('sync');
      flowId('fileInputLocalVideo')?.click();
    };
    vidCard.querySelector('.osf-exp-run-vid').onclick = async () => {
      if (state.activeWorkspace !== 'videostudio') {
        goWorkspace('videostudio');
        await lazyInitVideoSupersampleStudio();
      }
      flowId('btnExportCompositeVideo')?.click();
    };

    // 2. Clean Matte PNG & Score Formats Card
    const fileCard = document.createElement('section');
    fileCard.className = 'studio-subcard';
    const canExpSym = Boolean(window.ScoreExporter?.canExportSymbolicScore?.(score));
    fileCard.innerHTML = `
      <div class="osf-card-head"><span>透明底图与数字谱文件</span></div>
      <div class="osf-preset-grid">
        <button type="button" class="osf-exp-png" ${score.pageDataUrls?.length ? '' : 'disabled'}>导出透明底图 PNG</button>
        <button type="button" class="osf-exp-gp" ${canExpSym ? '' : 'disabled'}>导出 Guitar Pro (.gp)</button>
        <button type="button" class="osf-exp-mxl" ${canExpSym ? '' : 'disabled'}>导出 MusicXML</button>
        <button type="button" class="osf-exp-mid" ${canExpSym ? '' : 'disabled'}>导出 MIDI</button>
        <button type="button" class="osf-exp-json">备份工程 JSON</button>
      </div>
    `;
    fileCard.querySelector('.osf-exp-png').onclick = () => exportCleanMattePagePng(score, score._lastMattePageIdx || 0);
    fileCard.querySelector('.osf-exp-gp').onclick = async () => {
      try {
        const res = await window.ScoreExporter.exportGp(score, { preserveNative: true });
        showToast?.(`已导出 ${res.filename}`);
      } catch (err) {
        showToast?.(`导出失败：${err.message || ''}`);
      }
    };
    fileCard.querySelector('.osf-exp-mxl').onclick = () => {
      try {
        const res = window.ScoreExporter.exportMusicXml(score);
        showToast?.(`已导出 ${res.filename}`);
      } catch (err) {
        showToast?.(`导出失败：${err.message || ''}`);
      }
    };
    fileCard.querySelector('.osf-exp-mid').onclick = () => {
      try {
        const res = window.ScoreExporter.exportMidi(score);
        showToast?.(`已导出 ${res.filename}`);
      } catch (err) {
        showToast?.(`导出失败：${err.message || ''}`);
      }
    };
    fileCard.querySelector('.osf-exp-json').onclick = () => {
      const blob = new Blob([JSON.stringify(score, null, 2)], { type: 'application/json' });
      triggerDownload(blob, `${score.title}_v26_工程备份.json`);
      showToast('已导出工程 JSON 备份');
    };

    // 3. Offline PWA Cache & Safe Repair Card (or Local Single-File Maintenance)
    const isHttpOrigin = typeof location !== 'undefined' && /^https?:$/.test(location.protocol);
    const pwaCard = document.createElement('section');
    pwaCard.className = 'studio-subcard';
    if (isHttpOrigin) {
      pwaCard.innerHTML = `
        <div class="osf-card-head"><span>离线应用更新与缓存修复</span></div>
        <p class="osf-muted-note">清理本应用缓存仅刷新程序代码与离线包，不会删除已保存的本地曲谱与 BGM 音频。</p>
        <div class="osf-batch-row">
          <button type="button" class="osf-pwa-clear">仅清理应用缓存并重载</button>
          <a class="osf-link-btn" href="./repair.html" target="_blank" rel="noopener">打开独立修复页</a>
        </div>
      `;
      pwaCard.querySelector('.osf-pwa-clear').onclick = () => clearAppCacheOnly();
    } else {
      pwaCard.innerHTML = `
        <div class="osf-card-head"><span>本地单文件运行与布局维护</span></div>
        <p class="osf-muted-note">当前以本地 HTML 单文件运行，已导入曲谱保存在本机浏览器缓存中。</p>
        <div class="osf-batch-row">
          <button type="button" class="osf-reset-layout">重置面板布局</button>
          <button type="button" class="osf-open-cache">曲谱缓存管理</button>
        </div>
      `;
      pwaCard.querySelector('.osf-reset-layout').onclick = () => resetWorkbenchLayout();
      pwaCard.querySelector('.osf-open-cache').onclick = () => document.getElementById('btnCacheModal')?.click();
    }

    container.append(vidCard, fileCard, pwaCard);
  }

  async function exportScoreImageAsset(score, kind, outRes, superEnabled) {
    const pageIdx = score._lastMattePageIdx || 0;
    if (!score.matteOnly || !score.pageDataUrls?.length) {
      await exportDigitalScoreImage(score, kind, superEnabled ? outRes : 1080);
      return;
    }
    if (kind === 'vector_svg') {
      await exportCleanMattePageSvg(score, pageIdx, { pad: 24, frame: false, ink: stagePalette(score)?.ink });
      return;
    }
    let srcCanvas = null;
    if (score.pageDataUrls?.length && typeof hydrateScoreImages === 'function') {
      const imgs = await hydrateScoreImages(score);
      const img = imgs[Math.min(imgs.length - 1, Math.max(0, pageIdx))];
      if (img) {
        const cfg = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(score, pageIdx) : { inkMode: 'dark', cleanStrength: 55 };
        const inkArg = kind === 'white_png'
          ? 'dark'
          : (stagePalette(score)?.ink || (cfg.inkMode === 'custom' ? cfg.inkColor : (cfg.inkMode === 'white' ? 'white' : 'dark')));
        srcCanvas = getOrBuildTransparentScoreMatte(score.id, pageIdx, img, inkArg, cfg.cleanStrength);
      }
    }
    if (!srcCanvas) {
      if (typeof showToast === 'function') showToast('当前没有可导出的谱面图像');
      return;
    }
    const sw = srcCanvas.width || 1600;
    const sh = srcCanvas.height || 1200;
    const targetShort = superEnabled ? Math.max(Number(outRes) || 2160, Math.min(sw, sh)) : Math.min(sw, sh);
    const scale = Math.max(1, Math.min(3.5, targetShort / Math.max(1, Math.min(sw, sh))));
    const dw = Math.max(2, Math.round(sw * scale));
    const dh = Math.max(2, Math.round(sh * scale));
    const outCnv = document.createElement('canvas');
    outCnv.width = dw;
    outCnv.height = dh;
    const ctx = outCnv.getContext('2d');
    if (kind === 'white_png') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, dw, dh);
    } else {
      ctx.clearRect(0, 0, dw, dh);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(srcCanvas, 0, 0, dw, dh);
    outCnv.toBlob((blob) => {
      if (!blob) return;
      const tag = kind === 'white_png' ? '高清白底谱图' : '透明抠图谱面';
      triggerDownload(blob, `${score.title}_${dw}x${dh}_${tag}.png`);
      if (typeof showToast === 'function') showToast(`已导出 ${dw}×${dh} ${tag} PNG`);
    }, 'image/png');
  }

  function renderOneScreenExportStudio(container, score) {
    container.replaceChildren();
    const hasRealVid = Boolean(typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K);
    const canSymbolic = Boolean(window.ScoreExporter?.canExportSymbolicScore?.(score));
    const rawGpInfo = window.ScoreExporter?.getGpCompatSummary?.(score);
    const gpSummaryText = typeof rawGpInfo === 'string'
      ? rawGpInfo
      : (rawGpInfo?.summary || '标准 GP7 开源结构');
    const labOn = Boolean(window.WorkflowPrefs?.getLabBetaEnabled?.());

    const row1FmtMeta = {
      alpha_webm: { label: '透明 WebM', short: '透明通道视频', cta: '导出透明视频' },
      white_mp4: { label: '白底 MP4', short: '纯白底视频', cta: '导出白底视频' },
      black_mp4: { label: '黑底白谱', short: '黑底反白视频', cta: '导出黑底白谱' },
      green_mp4: { label: '绿幕 MP4', short: '绿幕抠像视频', cta: '导出绿幕视频' },
      alpha_png: { label: '透明 PNG', short: '高清透明图', cta: '导出透明 PNG' },
      a4_pdf: { label: 'A4 分页 PDF', short: '标准 A4 分页高清打印稿', cta: '导出 A4 PDF' }
    };
    const qualMeta = {
      bypass: '普通直出',
      lanczos_std: '超采 Lanczos-3',
      zscale_dither: '超采样 · 抗色带'
    };
    const resText = (r) => (r === 2160 ? '4K' : (r === 1440 ? '2K' : '1080p'));
    if (!row1FmtMeta[expState.row1Format]) expState.row1Format = 'alpha_webm';
    const curR1Meta = row1FmtMeta[expState.row1Format];
    const row1IsImage = expState.row1Format === 'alpha_png' || expState.row1Format === 'a4_pdf';
    const frameModeVal = score?.frameSetup?.mode || (typeof state !== 'undefined' ? state.vidAspectMode : 'score_only') || 'score_only';
    const frameLabelMap = {
      score_only: '仅有谱面（自由原比例 · 无固定框）',
      native_vid: '贴合原视频比例',
      '16:9': '16:9 横屏',
      '9:16': '9:16 竖屏',
      '4:3': '4:3 竖/经典',
      '3:4': '3:4 竖屏',
      '1:1': '1:1 方形'
    };
    const frameBadgeText = frameLabelMap[frameModeVal] || frameModeVal;
    const bgLabelMap = { checker: '透明棋盘', white: '白底', dark: '黑底白谱', green: '绿幕' };
    const bgBadgeText = bgLabelMap[stagePreviewBg] || '透明棋盘';
    const mixCfg = (typeof MixMasterEngine !== 'undefined' && MixMasterEngine?.ensureScoreMixConfig)
      ? MixMasterEngine.ensureScoreMixConfig(score)
      : null;
    const activeFxCnt = (mixCfg && typeof MixMasterEngine?.getActivePluginCount === 'function')
      ? MixMasterEngine.getActivePluginCount(score)
      : 0;
    const mixBadgeText = mixCfg
      ? (mixCfg.bypassAB
        ? '混音已旁通 (原声)'
        : (activeFxCnt === 0
          ? `原声直通${mixCfg.master.lufsAlign ? ' · -14 LUFS' : ''}`
          : `已启 ${activeFxCnt} 插件 · ${mixCfg.hpf.enabled ? `低切 ${mixCfg.hpf.freqHz}Hz · ` : ''}${mixCfg.trackspacer.enabled ? `避让 ${Math.round(mixCfg.trackspacer.depth)}%` : '无避让'}${mixCfg.master.lufsAlign ? ' · -14 LUFS' : ''}`))
      : '默认音频直通';

    const row1Preview = expState.row1Format === 'a4_pdf'
      ? `标准 A4 (210×297mm) 自动分页 · ${expState.row1Res >= 2160 ? '220 DPI' : '180 DPI'} · 纯 JS 离线生成`
      : (row1IsImage
        ? `${curR1Meta.short} · ${resText(expState.row1Res)} · 无系统字体回退`
        : `${curR1Meta.short} · ${resText(expState.row1Res)} · ${expState.row1Range === 'strip' ? '仅谱面长条' : `完整画幅 (${frameBadgeText})`} · ${qualMeta[expState.row1Quality]}`);

    const row2Preview = `${hasRealVid ? (state.loadedVideoName || '已载入实拍视频') : frameBadgeText} · ${resText(expState.row2Res)} · ${qualMeta[expState.row2Tier]}`;
    const selectedRow3 = Object.entries(expState.row3Formats).filter(([, on]) => on).map(([k]) => k);

    const studio = document.createElement('div');
    studio.className = 'osf-exp-v28';

    studio.innerHTML = `
      <div class="osf-exp-link-strip" id="osfExpLinkStrip">
        <div class="osf-exp-link-item">
          <span>画幅联动</span>
          <strong>${escHtml(frameBadgeText)}</strong>
          <button type="button" data-exp-jump="confirm">改画幅</button>
        </div>
        <div class="osf-exp-link-item">
          <span>谱面底色</span>
          <strong>${escHtml(bgBadgeText)}</strong>
          <button type="button" data-exp-jump="stage">改底色</button>
        </div>
        <div class="osf-exp-link-item">
          <span>混音链路</span>
          <strong>${escHtml(mixBadgeText)}</strong>
          <button type="button" data-exp-jump="mix">改混音</button>
        </div>
      </div>
      <div class="osf-exp-3rows">
        <section class="osf-exp-row osf-exp-row-video osf-exp-row-primary">
          <div class="osf-exp-row-main">
            <div class="osf-exp-row-left">
              <div class="osf-exp-row-head">
                <h2>谱面与视频同步导出 <span class="osf-exp-primary-tag">核心推荐</span></h2>
                <span class="osf-exp-preview-txt">${escHtml(row2Preview)}</span>
              </div>
              <div class="osf-exp-inline-bar">
                <button type="button" class="osf-exp-tier-btn" data-r2-tier="bypass" aria-pressed="${expState.row2Tier === 'bypass'}">普通导出</button>
                <button type="button" class="osf-exp-tier-btn" data-r2-tier="lanczos_std" aria-pressed="${expState.row2Tier === 'lanczos_std'}">超采导出</button>
                <button type="button" class="osf-exp-tier-btn" data-r2-tier="zscale_dither" aria-pressed="${expState.row2Tier === 'zscale_dither'}">母带超采</button>
                <button type="button" class="osf-exp-more-btn" id="osfR2Toggle" aria-expanded="${expState.row2Open}">精细设置 ${expState.row2Open ? '▴' : '▾'}</button>
              </div>
            </div>
            <button type="button" class="osf-exp-cta osf-exp-cta-green" id="osfBtnExportRow2">同步导出视频</button>
          </div>
          <div class="osf-exp-drawer" id="osfR2Drawer" ${expState.row2Open ? '' : 'hidden'}>
            <div class="osf-exp-drawer-grid">
              <div class="osf-exp-dgroup">
                <span>输出分辨率</span>
                <div class="osf-exp-pills">
                  ${[1080, 1440, 2160].map((r) => `<button type="button" data-r2-res="${r}" aria-pressed="${expState.row2Res === r}">${resText(r)}</button>`).join('')}
                </div>
              </div>
              <div class="osf-exp-dgroup">
                <span>实拍底片</span>
                <button type="button" class="osf-exp-inline-btn" id="osfExpPickLocalVid">${hasRealVid ? `更换视频 (${escHtml(state.loadedVideoName || '已就绪')})` : '补传实拍视频 (MP4/MOV)'}</button>
              </div>
            </div>
            <div class="osf-exp-tier-note">
              ${expState.row2Tier === 'bypass'
                ? '普通导出按目标分辨率直接合成，编码速度最快，适合手机端快速成片。'
                : (expState.row2Tier === 'lanczos_std'
                  ? '超采导出以 2 倍高分辨绘制谱面再经 WebGL2 Lanczos-3 卷积核下采样，消除品格数字毛边与压缩发虚。'
                  : '母带超采在 16-bit 线性色彩空间执行 ZScale 高精度重采样与抖动抗色带，适合 B站 / YouTube 4K 精品投稿。')}
            </div>
          </div>
        </section>

        <section class="osf-exp-row osf-exp-row-score">
          <div class="osf-exp-row-main">
            <div class="osf-exp-row-left">
              <div class="osf-exp-row-head">
                <h2>仅导出谱面（视频 / 静图 / A4 PDF）</h2>
                <span class="osf-exp-preview-txt">${escHtml(row1Preview)}</span>
              </div>
              <div class="osf-exp-inline-bar">
                ${Object.entries(row1FmtMeta).map(([k, m]) => `
                  <button type="button" class="osf-exp-chip" data-r1-fmt="${k}" aria-pressed="${expState.row1Format === k}">${m.label}</button>
                `).join('')}
                <button type="button" class="osf-exp-more-btn" id="osfR1Toggle" aria-expanded="${expState.row1Open}">精细设置 ${expState.row1Open ? '▴' : '▾'}</button>
              </div>
            </div>
            <button type="button" class="osf-exp-cta osf-exp-cta-blue" id="osfBtnExportRow1">${escHtml(curR1Meta.cta)}</button>
          </div>
          <div class="osf-exp-drawer" id="osfR1Drawer" ${expState.row1Open ? '' : 'hidden'}>
            <div class="osf-exp-drawer-grid">
              <div class="osf-exp-dgroup">
                <span>${expState.row1Format === 'a4_pdf' ? '打印清晰度' : '分辨率'}</span>
                <div class="osf-exp-pills">
                  ${[1080, 1440, 2160].map((r) => `<button type="button" data-r1-res="${r}" aria-pressed="${expState.row1Res === r}">${resText(r)}</button>`).join('')}
                </div>
              </div>
              ${!row1IsImage ? `
                <div class="osf-exp-dgroup">
                  <span>裁切范围</span>
                  <div class="osf-exp-pills">
                    <button type="button" data-r1-range="strip" aria-pressed="${expState.row1Range === 'strip'}">仅谱面长条</button>
                    <button type="button" data-r1-range="frame" aria-pressed="${expState.row1Range === 'frame'}">完整画幅</button>
                  </div>
                </div>
                <div class="osf-exp-dgroup">
                  <span>画质引擎</span>
                  <div class="osf-exp-pills">
                    <button type="button" data-r1-qual="bypass" aria-pressed="${expState.row1Quality === 'bypass'}">普通直出</button>
                    <button type="button" data-r1-qual="lanczos_std" aria-pressed="${expState.row1Quality === 'lanczos_std'}">超采 Lanczos-3</button>
                    <button type="button" data-r1-qual="zscale_dither" aria-pressed="${expState.row1Quality === 'zscale_dither'}">超采样 · 抗色带</button>
                  </div>
                </div>
              ` : `
                <div class="osf-exp-dgroup">
                  <span>附加矢量格式</span>
                  <div class="osf-exp-pills">
                    <button type="button" id="osfBtnExportVectorSvg">导出无损矢量 SVG</button>
                  </div>
                </div>
              `}
            </div>
          </div>
        </section>

        <section class="osf-exp-row osf-exp-row-symbolic ${canSymbolic ? '' : 'is-disabled-row'}">
          <div class="osf-exp-row-main">
            <div class="osf-exp-row-left">
              <div class="osf-exp-row-head">
                <h2>曲谱文件导出</h2>
                <span class="osf-exp-preview-txt">${canSymbolic ? escHtml(gpSummaryText) : '仅原生 GP/数字谱或开启实验性功能转谱后可用'}</span>
              </div>
              <div class="osf-exp-inline-bar">
                ${canSymbolic ? `
                  <label class="osf-exp-check-pill ${expState.row3Formats.gp ? 'is-on' : ''}"><input type="checkbox" data-r3-fmt="gp" ${expState.row3Formats.gp ? 'checked' : ''}><span>Guitar Pro (.gp)</span></label>
                  <label class="osf-exp-check-pill ${expState.row3Formats.musicxml ? 'is-on' : ''}"><input type="checkbox" data-r3-fmt="musicxml" ${expState.row3Formats.musicxml ? 'checked' : ''}><span>MusicXML</span></label>
                  <label class="osf-exp-check-pill ${expState.row3Formats.midi ? 'is-on' : ''}"><input type="checkbox" data-r3-fmt="midi" ${expState.row3Formats.midi ? 'checked' : ''}><span>MIDI</span></label>
                  <button type="button" class="osf-exp-more-btn" id="osfR3Toggle" aria-expanded="${expState.row3Open}">精细设置 ${expState.row3Open ? '▴' : '▾'}</button>
                ` : `
                  <span class="osf-exp-muted-tag">Guitar Pro (.gp)</span>
                  <span class="osf-exp-muted-tag">MusicXML</span>
                  <span class="osf-exp-muted-tag">MIDI</span>
                  <button type="button" class="osf-exp-unlock-btn" id="osfR3UnlockBeta">${labOn ? '去转换图片谱 →' : '开启实验性功能 (Beta) →'}</button>
                `}
              </div>
            </div>
            <button type="button" class="osf-exp-cta osf-exp-cta-dark" id="osfBtnExportRow3" ${canSymbolic && selectedRow3.length ? '' : 'disabled'}>导出曲谱</button>
          </div>
          ${canSymbolic ? `
            <div class="osf-exp-drawer" id="osfR3Drawer" ${expState.row3Open ? '' : 'hidden'}>
              <div class="osf-exp-drawer-grid">
                <label class="osf-check-row">
                  <input type="checkbox" id="osfR3PreserveNative" ${expState.row3PreserveNative ? 'checked' : ''}>
                  <span>尽量保留原 GP 文件格式与样式表，仅写回已修改的元信息或小节，保障高兼容性</span>
                </label>
                <div class="osf-exp-pills">
                  <button type="button" id="osfExpQuickJson">备份工程 JSON</button>
                  <button type="button" id="osfExpQuickCache">清理应用缓存</button>
                </div>
              </div>
            </div>
          ` : ''}
        </section>
      </div>

      <div class="osf-exp-live-prog" id="osfExpLiveProgress" hidden>
        <div class="osf-exp-prog-track"><div class="osf-exp-prog-fill" id="osfExpProgFill"></div></div>
        <span id="osfExpProgText">准备导出…</span>
        <button type="button" class="osf-exp-cancel-btn" id="osfExpCancelBtn">取消</button>
      </div>

      <div class="osf-exp-compliance-bar">
        <span class="osf-comp-badge">商用安全合规</span>
        <span>内置离线 SIL OFL 1.1 字体（Inter · EB Garamond · Noto Sans CJK SC 子集 · Bravura 音乐符号子集）与 MIT / Apache-2.0 开源引擎，断网导出绝不回退系统字体，无字体与权重商用版权风险。请自行确认导入曲谱的音乐播映授权。</span>
      </div>
    `;

    container.append(studio);

    const runCompositePipeline = async ({ outRes, algo, bgMode, rangeMode, useCompositeVideo }) => {
      if (typeof state !== 'undefined') {
        state.vidSupersampleAlgo = algo || 'lanczos_std';
        state.vidOutRes = outRes || 1080;
        const resSel = flowId('vidOutResSelect');
        if (resSel) {
          if (!resSel.querySelector(`[value="${state.vidOutRes}"]`)) {
            const opt = document.createElement('option');
            opt.value = String(state.vidOutRes);
            opt.textContent = `${state.vidOutRes}p`;
            resSel.append(opt);
          }
          resSel.value = String(state.vidOutRes);
        }
        const rangeSel = flowId('clipRange');
        if (!useCompositeVideo) {
          state.clipDemo = false;
          state.vidOvBox.background = bgMode;
          syncBgUserExplicit = bgMode;
          if (bgMode === 'alpha') {
            state.vidOvBox.alpha = 0;
            state.vidOvBox.style = 'pure-alpha';
          }
          if (rangeSel) rangeSel.value = rangeMode || 'strip';
        } else {
          if (!hasRealVid) {
            state.clipDemo = false;
            state.vidUsingSynthetic4K = true;
            state.vidOvBox.background = 'black';
          } else {
            state.vidOvBox.background = 'video';
          }
          if (rangeSel) rangeSel.value = 'frame';
        }
        const bgSel = flowId('clipBg');
        if (bgSel) {
          const opt = bgSel.querySelector(`[value="${state.vidOvBox.background}"]`);
          if (opt) opt.disabled = false;
          bgSel.value = state.vidOvBox.background;
        }
      }
      if (typeof lazyInitVideoSupersampleStudio === 'function') {
        await lazyInitVideoSupersampleStudio();
      }
      const progBox = studio.querySelector('#osfExpLiveProgress');
      const progFill = studio.querySelector('#osfExpProgFill');
      const progTxt = studio.querySelector('#osfExpProgText');
      if (progBox) progBox.hidden = false;
      if (expProgressTimer) clearInterval(expProgressTimer);
      expProgressTimer = setInterval(() => {
        const srcPct = document.getElementById('compExportPctText')?.textContent || '0%';
        const srcTxt = document.getElementById('compExportStatusText')?.textContent || '';
        if (progFill) progFill.style.width = srcPct;
        if (progTxt) progTxt.textContent = srcTxt ? `${srcPct} · ${srcTxt.slice(0, 32)}` : `正在合成 ${srcPct}`;
        if (typeof state !== 'undefined' && !state.isExporting) {
          clearInterval(expProgressTimer);
          expProgressTimer = null;
          setTimeout(() => { if (progBox) progBox.hidden = true; }, 1600);
        }
      }, 160);
      flowId('btnExportCompositeVideo')?.click();
    };

    studio.querySelectorAll('[data-exp-jump]').forEach((b) => {
      b.onclick = () => goStep(b.dataset.expJump);
    });
    const vecSvgBtn = studio.querySelector('#osfBtnExportVectorSvg');
    if (vecSvgBtn) {
      vecSvgBtn.onclick = async () => {
        try {
          await exportScoreImageAsset(score, 'vector_svg', expState.row1Res, true);
        } catch (err) {
          showToast?.(`SVG 导出失败：${err.message || ''}`);
        }
      };
    }
    studio.querySelectorAll('[data-r1-fmt]').forEach((b) => {
      b.onclick = () => {
        expState.row1Format = b.dataset.r1Fmt;
        const fmtToBg = { alpha_webm: 'checker', white_mp4: 'white', black_mp4: 'dark', green_mp4: 'green' };
        if (fmtToBg[expState.row1Format] && stagePreviewBg !== fmtToBg[expState.row1Format]) {
          applyStagePreviewBackdrop(fmtToBg[expState.row1Format]);
        }
        renderOneScreenExportStudio(container, score);
      };
    });
    studio.querySelector('#osfR1Toggle').onclick = () => {
      expState.row1Open = !expState.row1Open;
      if (expState.row1Open) { expState.row2Open = false; expState.row3Open = false; }
      renderOneScreenExportStudio(container, score);
    };
    studio.querySelectorAll('[data-r1-res]').forEach((b) => {
      b.onclick = () => { expState.row1Res = Number(b.dataset.r1Res) || 1080; renderOneScreenExportStudio(container, score); };
    });
    studio.querySelectorAll('[data-r1-range]').forEach((b) => {
      b.onclick = () => { expState.row1Range = b.dataset.r1Range; renderOneScreenExportStudio(container, score); };
    });
    studio.querySelectorAll('[data-r1-qual]').forEach((b) => {
      b.onclick = () => { expState.row1Quality = b.dataset.r1Qual; renderOneScreenExportStudio(container, score); };
    });
    studio.querySelector('#osfBtnExportRow1').onclick = async () => {
      if (expState.row1Format === 'a4_pdf') {
        const btn = studio.querySelector('#osfBtnExportRow1');
        if (btn) { btn.disabled = true; btn.textContent = '生成 A4 PDF…'; }
        try {
          if (!window.ImageSharpPdf?.exportScoreA4PaginatedPdf) {
            throw new Error('A4 分页 PDF 引擎未就绪');
          }
          const res = await window.ImageSharpPdf.exportScoreA4PaginatedPdf(score, {
            dpi: expState.row1Res >= 2160 ? 220 : 180,
            includeHeader: true
          });
          showToast?.(`已导出标准 A4 分页 PDF（共 ${res.pageCount || 1} 页）`);
        } catch (err) {
          showToast?.(`PDF 导出失败：${err.message || ''}`);
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = curR1Meta.cta; }
        }
        return;
      }
      if (row1IsImage) {
        try {
          await exportScoreImageAsset(score, expState.row1Format, expState.row1Res, expState.row1Quality !== 'bypass');
        } catch (err) {
          showToast?.(`导出失败：${err.message || ''}`);
        }
        return;
      }
      const bgMode = expState.row1Format === 'white_mp4'
        ? 'white'
        : (expState.row1Format === 'black_mp4' ? 'black' : (expState.row1Format === 'green_mp4' ? 'green' : 'alpha'));
      await runCompositePipeline({
        outRes: expState.row1Res,
        algo: expState.row1Quality,
        bgMode,
        rangeMode: expState.row1Range,
        useCompositeVideo: false
      });
    };

    studio.querySelectorAll('[data-r2-tier]').forEach((b) => {
      b.onclick = () => {
        expState.row2Tier = b.dataset.r2Tier;
        if (typeof state !== 'undefined') state.vidSupersampleAlgo = expState.row2Tier;
        renderOneScreenExportStudio(container, score);
      };
    });
    studio.querySelector('#osfR2Toggle').onclick = () => {
      expState.row2Open = !expState.row2Open;
      if (expState.row2Open) { expState.row1Open = false; expState.row3Open = false; }
      renderOneScreenExportStudio(container, score);
    };
    studio.querySelectorAll('[data-r2-res]').forEach((b) => {
      b.onclick = () => {
        expState.row2Res = Number(b.dataset.r2Res) || 2160;
        if (typeof state !== 'undefined') state.vidOutRes = expState.row2Res;
        renderOneScreenExportStudio(container, score);
      };
    });
    const pickVid = studio.querySelector('#osfExpPickLocalVid');
    if (pickVid) {
      pickVid.onclick = () => {
        const inp = document.getElementById('fileInputLocalVideo');
        if (!inp) return;
        inp.addEventListener('change', () => setTimeout(() => renderOneScreenExportStudio(container, score), 300), { once: true });
        inp.click();
      };
    }
    studio.querySelector('#osfBtnExportRow2').onclick = async () => {
      await runCompositePipeline({
        outRes: expState.row2Res,
        algo: expState.row2Tier,
        bgMode: 'video',
        rangeMode: 'frame',
        useCompositeVideo: true
      });
    };

    studio.querySelectorAll('[data-r3-fmt]').forEach((chk) => {
      chk.onchange = () => {
        expState.row3Formats[chk.dataset.r3Fmt] = chk.checked;
        renderOneScreenExportStudio(container, score);
      };
    });
    const r3Toggle = studio.querySelector('#osfR3Toggle');
    if (r3Toggle) {
      r3Toggle.onclick = () => {
        expState.row3Open = !expState.row3Open;
        if (expState.row3Open) { expState.row1Open = false; expState.row2Open = false; }
        renderOneScreenExportStudio(container, score);
      };
    }
    const preserveChk = studio.querySelector('#osfR3PreserveNative');
    if (preserveChk) {
      preserveChk.onchange = () => { expState.row3PreserveNative = preserveChk.checked; };
    }
    const unlockBtn = studio.querySelector('#osfR3UnlockBeta');
    if (unlockBtn) {
      unlockBtn.onclick = async () => {
        const runConvert = async () => {
          if (score.matteOnly && score.pageDataUrls?.length && typeof switchRasterView === 'function') {
            unlockBtn.disabled = true;
            unlockBtn.textContent = '正在转开源数字谱…';
            try {
              await switchRasterView(score, 'both');
              renderOneScreenExportStudio(container, score);
              showToast?.('图片谱已转为开源数字谱，现已解锁 GP / MusicXML / MIDI 导出');
            } catch (err) {
              showToast?.(`转谱失败：${err.message || ''}`);
              renderOneScreenExportStudio(container, score);
            }
          } else {
            goStep('import');
          }
        };
        if (!labOn) {
          promptEnableLabBeta(runConvert);
        } else {
          await runConvert();
        }
      };
    }
    const btnRow3 = studio.querySelector('#osfBtnExportRow3');
    if (btnRow3) {
      btnRow3.onclick = async () => {
        if (!canSymbolic || !selectedRow3.length) return;
        btnRow3.disabled = true;
        btnRow3.textContent = '导出中…';
        try {
          const results = await window.ScoreExporter.exportSelectedFormats(score, selectedRow3, {
            preserveNative: expState.row3PreserveNative
          });
          showToast?.(`已导出 ${results.map((r) => r.filename).join('、')}`);
        } catch (err) {
          showToast?.(`曲谱导出失败：${err.message || ''}`);
        } finally {
          btnRow3.disabled = false;
          btnRow3.textContent = '导出曲谱';
        }
      };
    }
    studio.querySelector('#osfExpQuickJson')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(score, null, 2)], { type: 'application/json' });
      triggerDownload(blob, `${score.title || '曲谱'}.flowscore.json`);
      showToast?.('已导出工程 JSON 备份');
    });
    studio.querySelector('#osfExpQuickCache')?.addEventListener('click', () => clearAppCacheOnly());

    const cancelBtn = studio.querySelector('#osfExpCancelBtn');
    if (cancelBtn) {
      cancelBtn.onclick = () => {
        if (typeof state !== 'undefined') state.vidCancelExport = true;
        flowId('btnCancelCompExport')?.click();
      };
    }
  }

  function applyUiTheme(nextTheme) {
    if (THEME_DEFS.some((t) => t.id === nextTheme)) uiTheme = nextTheme;
    const def = THEME_DEFS.find((t) => t.id === uiTheme) || THEME_DEFS[0];
    const scheme = def.dark ? 'dark' : 'light';
    if (typeof document !== 'undefined') {
      if (document.documentElement) {
        document.documentElement.dataset.uiTheme = uiTheme;
        document.documentElement.dataset.uiScheme = scheme;
        document.documentElement.style.colorScheme = scheme;
      }
      if (document.body) {
        document.body.dataset.uiTheme = uiTheme;
        document.body.dataset.uiScheme = scheme;
      }
    }
    if (els.shell) {
      els.shell.dataset.uiTheme = uiTheme;
      els.shell.dataset.uiScheme = scheme;
    }
    if (typeof document !== 'undefined') {
      const fav = document.getElementById('osfAppFavicon') || document.querySelector('link[rel="icon"]');
      if (fav && typeof globalScope.getFlowScoreFaviconDataUri === 'function') {
        fav.setAttribute('href', globalScope.getFlowScoreFaviconDataUri(scheme));
      }
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        const themeHexMap = { pure: '#F3F4F7', dark: '#0E1117', paper: '#FAF5E9', slate: '#EFF4FA', mint: '#F2FAF7', obsidian: '#0B0B0F' };
        metaTheme.setAttribute('content', themeHexMap[uiTheme] || (def.dark ? '#0E1117' : '#F3F4F7'));
      }
    }
    const dotEl = document.getElementById('osfThemeBtnDot');
    if (dotEl) dotEl.style.background = def.swatch;
    const lblEl = document.getElementById('osfThemeBtnLabel');
    if (lblEl) lblEl.textContent = def.label;
    if (els.themePopover) {
      els.themePopover.querySelectorAll('[data-uitheme]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.uitheme === uiTheme));
      });
    }
    savePrefs();
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        window.dispatchEvent(new CustomEvent('osf:ui-theme-change', { detail: { theme: uiTheme, dark: def.dark, scheme } }));
      } catch (_) {}
    }
  }

  function syncLabBetaUI(rerenderPanels = true) {
    const on = Boolean(window.WorkflowPrefs?.getLabBetaEnabled?.());
    if (els.shell) els.shell.classList.toggle('osf-lab-beta-active', on);
    if (typeof document !== 'undefined' && document.body) {
      document.body.setAttribute('data-osf-lab', on ? 'on' : 'off');
    }
    if (els.labViewportFrame) els.labViewportFrame.hidden = !on;
    if (els.btnLabBeta) {
      els.btnLabBeta.setAttribute('aria-pressed', String(on));
      const span = els.btnLabBeta.querySelector('span');
      if (span) span.textContent = on ? 'Beta 已开启' : '实验性 Beta';
    }
    if (rerenderPanels) {
      if (activeStep === 'import' && els.stepImportView && window.WorkflowPages) {
        ScoreDesk.render(els.stepImportView);
      } else if (activeStep === 'confirm' && els.stepConfirmView && window.WorkflowPages) {
        window.WorkflowPages.renderConfirmStep(els.stepConfirmView, confirmStepOpts);
      } else if (activeStep === 'export' && els.stepExportBody) {
        renderExportPanelInto(els.stepExportBody);
      } else if (!isMobile() && rightOpen && rightTab === 'fx') {
        renderRightInspector();
      } else if (isMobile() && mobileSheetOpen && mobileSheetKind === 'fx') {
        renderMobileSheet();
      }
    }
  }

  function promptEnableLabBeta(onConfirmed) {
    if (!els.labDialog) {
      window.WorkflowPrefs?.setLabBetaEnabled?.(true, {recognize:!onConfirmed});
      if (typeof onConfirmed === 'function') onConfirmed();
      return;
    }
    els.labDialog._onConfirmed = onConfirmed || null;
    if (typeof els.labDialog.showModal === 'function' && !els.labDialog.open) {
      els.labDialog.showModal();
    } else {
      els.labDialog.setAttribute('open', '');
    }
  }

  function resetWorkbenchLayout() {
    try { localStorage.removeItem(UI_STATE_KEY); } catch (_) {}
    desktopPrefs = { leftOpen: true, rightOpen: true, bottomOpen: false };
    leftOpen = isDesktop();
    rightOpen = isDesktop();
    bottomOpen = false;
    if (els.leftSidebar) els.leftSidebar.style.width = '';
    if (els.rightInspector) els.rightInspector.style.width = '';
    if (els.bottomDock) els.bottomDock.style.height = '';
    if (els.shell) els.shell.style.removeProperty('--osf-dock-h');
    applyLayoutVisibility();
    refresh();
    triggerStageResize();
    if (typeof showToast === 'function') showToast('已恢复默认工作台面板布局');
  }

  async function clearAppCacheOnly() {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        for (const k of keys) {
          if (k.startsWith('openscoreflow:')) await caches.delete(k);
        }
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const r of regs) await r.unregister();
      }
      showToast('已清理应用缓存（本地曲谱与 BGM 已保留），正在刷新…');
      setTimeout(() => location.reload(), 600);
    } catch (err) {
      showToast(`缓存清理失败：${err.message || '请打开独立修复页'}`);
    }
  }

  function renderRightInspector() {
    if (!els.rightBody || !els.rightTabs) return;
    const allowedTabs = activeStep === 'sync'
      ? ['window', 'sync', 'fx']
      : ['fx', 'matte', 'notation', 'review'];
    if (!allowedTabs.includes(rightTab)) {
      rightTab = allowedTabs[0];
    }
    for (const b of els.rightTabs.querySelectorAll('[data-rtab]')) {
      const k = b.dataset.rtab;
      const show = allowedTabs.includes(k);
      b.hidden = !show;
      if (k === 'fx') b.textContent = activeStep === 'sync' ? '谱面配色' : '动效版式';
      b.setAttribute('aria-pressed', String(k === rightTab));
    }
    const score = getScore();
    if (rightTab === 'matte') {
      if (typeof renderMatteCleanroomInto === 'function') renderMatteCleanroomInto(els.rightBody, score, false);
    } else if (rightTab === 'fx') {
      if (window.WorkflowPages) window.WorkflowPages.renderFxInspectorInto(els.rightBody, score, false);
    } else if (rightTab === 'notation') {
      renderNotationPanelInto(els.rightBody, false);
    } else if (rightTab === 'review') {
      renderReviewPanelInto(els.rightBody, false);
    } else if (rightTab === 'window') {
      if (window.WindowController) window.WindowController.renderInto(els.rightBody, false);
    } else if (rightTab === 'sync') {
      if (window.TimelineDock) window.TimelineDock.renderInto(els.rightBody, true);
    } else if (rightTab === 'export') {
      renderExportPanelInto(els.rightBody);
    }
  }

  // -------- Mobile Minimalist Bottom Sheet Rendering --------
  function renderMobileSheet() {
    if (!els.mobileSheetBody || !els.mobileSheetTitle) return;
    const score = getScore();
    const titles = {
      fx: '谱面动效、小节线与图形节拍器',
      matte: '透明抠图与水印精修',
      notation: '谱式、乐器与舞台形态',
      review: '校谱与谱种组合',
      sync: '剪映式双轨对拍与混音',
      overlay: '叠谱窗口与平台预设',
      projects: '本地工程库',
      export: '导出作品与缓存维护'
    };
    els.mobileSheetTitle.textContent = titles[mobileSheetKind] || '工具面板';
    if (els.mobileSheetTabs) {
      const tabs = activeStep === 'sync'
        ? [
            { k: 'overlay', label: '画幅叠谱' },
            { k: 'sync', label: '对拍混音' },
            { k: 'fx', label: '谱面配色' }
          ]
        : [
            { k: 'fx', label: '动效版式' },
            { k: 'matte', label: '抠图净边' },
            { k: 'notation', label: '谱式乐器' },
            { k: 'review', label: '谱式/校谱' }
          ];
      els.mobileSheetTabs.hidden = mobileSheetKind === 'projects' || mobileSheetKind === 'export';
      els.mobileSheetTabs.innerHTML = tabs.map((t) =>
        `<button type="button" data-skind="${t.k}" aria-pressed="${t.k === mobileSheetKind}">${t.label}</button>`
      ).join('');
    }
    if (mobileSheetKind === 'fx') {
      if (window.WorkflowPages) window.WorkflowPages.renderFxInspectorInto(els.mobileSheetBody, score, true);
    } else if (mobileSheetKind === 'matte') {
      if (typeof renderMatteCleanroomInto === 'function') renderMatteCleanroomInto(els.mobileSheetBody, score, true);
    } else if (mobileSheetKind === 'notation') {
      renderNotationPanelInto(els.mobileSheetBody, true);
    } else if (mobileSheetKind === 'review') {
      els.mobileSheetBody.replaceChildren();
      renderReviewPanelInto(els.mobileSheetBody, true);
    } else if (mobileSheetKind === 'sync') {
      if (window.TimelineDock) window.TimelineDock.renderInto(els.mobileSheetBody, true);
    } else if (mobileSheetKind === 'overlay') {
      els.mobileSheetBody.replaceChildren();
      const topActs = document.createElement('div');
      topActs.className = 'osf-batch-row osf-mob-ov-acts';
      topActs.innerHTML = '<button type="button" class="osf-mob-pick-vid">导入实拍视频</button><button type="button" class="osf-btn-primary osf-mob-go-exp">导出叠谱视频</button>';
      topActs.querySelector('.osf-mob-pick-vid').onclick = () => flowId('fileInputLocalVideo')?.click();
      topActs.querySelector('.osf-mob-go-exp').onclick = () => openMobileSheet('export');
      const winHost = document.createElement('div');
      if (window.WindowController) window.WindowController.renderInto(winHost, true, mobileOverlayFocus);
      els.mobileSheetBody.append(topActs, winHost);
    } else if (mobileSheetKind === 'projects') {
      renderProjectsListInto(els.mobileSheetBody, true);
    } else if (mobileSheetKind === 'export') {
      renderExportPanelInto(els.mobileSheetBody);
    }
  }

  function updateLcd(score, sec, playbackFrame = false) {
    if (!score || !els.lcdBar) return;
    if (activeStep === 'import' && playbackFrame && state.isPlaying) ScoreDesk.move(sec);
    const spb = typeof getSecPerBeat === 'function' ? getSecPerBeat(score) : (60 / (score.bpm || 96));
    const t = Math.max(0, Number(sec) || 0);
    let barNum = 1;
    let beatNum = 1;
    if (typeof locateMeasureAtTotalBeats === 'function') {
      const pos = locateMeasureAtTotalBeats(score, t / spb);
      barNum = (pos.barIdx || 0) + 1;
      beatNum = Math.floor(pos.beatInBar || 0) + 1;
    }
    const mins = Math.floor(t / 60);
    const rem = t - mins * 60;
    const timeTxt = `${String(mins).padStart(2, '0')}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
    const barStr = `M${String(barNum).padStart(2, '0')}:${beatNum}`;
    els.lcdBar.textContent = barStr;
    if (els.lcdTime) els.lcdTime.textContent = timeTxt;
    if (els.lcdBpm) els.lcdBpm.textContent = `${score.bpm || 96}`;
    if (els.lcdMeta) els.lcdMeta.textContent = `${score.beatsPerBar || 4}/${score.beatUnit || 4}${score.capo ? ` · Capo ${score.capo}` : ''}`;
    if (els.mobTitle) els.mobTitle.textContent = score.title || '未命名曲谱';
    if (els.mobTransportInfo) els.mobTransportInfo.textContent = `${barStr} · ${score.bpm || 96} BPM · ${(Number(state.speed) || 1).toFixed(2).replace(/\.00$/, '')}x`;
    if (els.scbStatus && !isFullCenterStep()) {
      const totalBars = Array.isArray(score.measures) ? score.measures.length : 0;
      els.scbStatus.textContent = totalBars ? `第 ${barNum}/${totalBars} 小节` : barStr;
    }
    if (overviewOpen && !isFullCenterStep()) {
      renderTopOverview(score, sec);
    }
    if (bottomOpen && !isFullCenterStep() && window.TimelineDock && typeof window.TimelineDock.updatePlayhead === 'function') {
      window.TimelineDock.updatePlayhead(t);
    }
    if (activeStep === 'stage' && window.StageDirectEditor?.scheduleSyncOverlay) {
      window.StageDirectEditor.scheduleSyncOverlay(playbackFrame);
    }
  }

  function syncPlayButtons(playing) {
    ScoreDesk.playback(playing);
    const html = svgEl(playing ? ICONS.pause : ICONS.play);
    if (els.btnPlay) els.btnPlay.innerHTML = html;
    if (els.mobBtnPlay) els.mobBtnPlay.innerHTML = html;
  }

  function setupResizeHandle(handle, targetEl, side, minW, maxW) {
    let startX = 0;
    let startW = 0;
    const onMove = (e) => {
      const dx = e.clientX - startX;
      const nextW = Math.max(minW, Math.min(maxW, side === 'left' ? startW + dx : startW - dx));
      targetEl.style.width = `${nextW}px`;
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      triggerStageResize();
    };
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      startX = e.clientX;
      startW = targetEl.getBoundingClientRect().width;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  function setupBottomResizeHandle(handle, dockEl) {
    let startY = 0;
    let startH = 0;
    const onMove = (e) => {
      const dy = startY - e.clientY;
      const nextH = Math.max(168, Math.min(360, startH + dy));
      dockEl.style.height = `${nextH}px`;
      if (els.shell) els.shell.style.setProperty('--osf-dock-h', `${nextH}px`);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      triggerStageResize();
    };
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      startY = e.clientY;
      startH = dockEl.getBoundingClientRect().height;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  function refresh() {
    if (!initialized) return;
    const score = getScore();
    updateLcd(score, state.currentTimeSec || 0);
    if (els.btnMetro) els.btnMetro.setAttribute('aria-pressed', String(Boolean(state.metronomeEnabled)));
    applyLayoutVisibility();
    if (isFullCenterStep()) {
      renderCurrentStepViews();
    } else if (!isMobile()) {
      if (leftOpen) renderLeftSidebar();
      if (rightOpen) renderRightInspector();
      if (bottomOpen && window.TimelineDock && els.bottomBody) window.TimelineDock.renderInto(els.bottomBody, false);
    } else if (mobileSheetOpen) {
      renderMobileSheet();
    }
    if (window.StageDirectEditor?.renderDirectOverlay) {
      window.StageDirectEditor.renderDirectOverlay();
    }
    if (activeStep === 'sync' && window.JianyingTimeline?.refresh) {
      window.JianyingTimeline.refresh();
    }
    if (typeof window.syncStageAudioToggleUI === 'function') {
      window.syncStageAudioToggleUI(score);
    }
  }

  function install() {
    if (initialized) return;
    const shell = document.getElementById('appShell');
    const mainEl = shell?.querySelector('main.osf-main');
    if (!shell || !mainEl) return;
    initialized = true;
    loadPrefs();
    if (window.innerWidth > 0 && !isDesktop()) {
      leftOpen = false;
      rightOpen = false;
      bottomOpen = false;
    }

    shell.dataset.v25Shell = '1';

    // 1. Unified Top Bar (Desktop 48px Studio Bar + Mobile 44px Minimalist Bar)
    const topBar = document.createElement('header');
    topBar.id = 'osfTopBar';
    topBar.className = 'osf-v25-topbar apple-glass';
    topBar.innerHTML = `
      <div class="osf-tb-left">
        <div class="osf-brand-badge" title="流动谱面工作箱 · 动态曲谱与音画混音工作站">${typeof globalScope.renderFlowScoreBrandSvg === 'function' ? globalScope.renderFlowScoreBrandSvg('osf_tb_') : svgEl(ICONS.logo)}</div>
          <span class="osf-brand-name">流动谱面工作箱 <small>v__OSF_APP_VERSION__</small></span>
        <button type="button" id="osfBtnToggleLeft" class="osf-icon-btn osf-desk-only" title="工程库与结构栏" aria-label="切换左侧栏">${svgEl(ICONS.sidebarL)}</button>
        <button type="button" id="osfMobScoreBtn" class="osf-mob-score-pill osf-mob-only" aria-label="切换曲谱工程">
          <span id="osfMobScoreTitle">曲谱工程</span>${svgEl(ICONS.chevron)}
        </button>
        <div id="osfModeSwitch" class="osf-mode-seg osf-step-seg osf-desk-only" role="tablist" aria-label="制作流程">
          <button type="button" data-step="import" aria-pressed="true">1 开始</button>
          <button type="button" data-step="confirm" aria-pressed="false">2 画幅</button>
          <button type="button" data-step="stage" aria-pressed="false">3 谱面</button>
          <button type="button" data-step="sync" aria-pressed="false">4 剪辑</button>
          <button type="button" data-step="mix" aria-pressed="false">5 混音</button>
          <button type="button" data-step="export" aria-pressed="false">6 导出</button>
        </div>
      </div>
      <div class="osf-tb-center osf-desk-xl">
        <button type="button" id="osfBtnRewind" class="osf-icon-btn" title="回到开头" aria-label="回到开头">${svgEl(ICONS.rewind)}</button>
        <button type="button" id="osfBtnPlay" class="osf-play-btn" title="播放/暂停" aria-label="播放或暂停">${svgEl(ICONS.play)}</button>
        <div class="osf-lcd-box" aria-label="演奏状态读数">
          <span id="osfLcdBar" class="osf-lcd-bar">M01:1</span>
          <span id="osfLcdTime" class="osf-lcd-time">00:00.0</span>
          <div class="osf-lcd-bpm-ctrl">
            <button type="button" id="osfLcdBpmMinus" aria-label="减速">−</button>
            <span id="osfLcdBpm">96</span><small>BPM</small>
            <button type="button" id="osfLcdBpmPlus" aria-label="加速">+</button>
          </div>
          <span id="osfLcdMeta" class="osf-lcd-meta">4/4</span>
        </div>
        <button type="button" id="osfBtnMetro" class="osf-icon-btn" title="节拍器" aria-label="节拍器" aria-pressed="true">${svgEl(ICONS.metro)}</button>
      </div>
      <div class="osf-tb-right">
        <button type="button" id="osfBtnUndo" class="osf-icon-btn osf-desk-only" title="撤销 (Ctrl+Z)" aria-label="撤销" disabled>${svgEl(ICONS.undo)}</button>
        <button type="button" id="osfBtnRedo" class="osf-icon-btn osf-desk-only" title="重做 (Ctrl+Y)" aria-label="重做" disabled>${svgEl(ICONS.redo)}</button>
        <button type="button" id="osfBtnToggleBottom" class="osf-icon-btn osf-desk-only" title="BGM 对拍时间轴" aria-label="切换底部时间轴">${svgEl(ICONS.dockB)}</button>
        <button type="button" id="osfBtnToggleRight" class="osf-icon-btn osf-desk-only" title="属性检查器" aria-label="切换右侧栏">${svgEl(ICONS.sidebarR)}</button>
        <div class="osf-appmode-group">
          <button type="button" id="osfBtnAppMode" class="osf-appmode-btn" data-mode="standard" title="当前：普通模式（点击切换高级模式 · 推荐横屏，竖屏自动自然渲染）">
            <svg class="osf-dl-svg-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.2" y="2.8" width="11.6" height="10.4" rx="2"/><path d="M2.2 6.4h11.6"/></svg><span>普通</span>
          </button>
          <button type="button" id="osfBtnUiScale" class="osf-appmode-gear" aria-label="模式与界面比例设置" title="切换普通/高级模式、调节界面比例 (75%–115%) 与手动横屏视图">
            <svg class="osf-dl-svg-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.47 3.47l1.13 1.13M11.4 11.4l1.13 1.13M12.53 3.47L11.4 4.6M4.6 11.4l-1.13 1.13"/></svg>
          </button>
        </div>
        <button type="button" id="osfBtnExitLandscape" class="osf-exit-land-btn" hidden title="退出虚拟横屏并恢复正向竖屏渲染">退回竖屏</button>
        <button type="button" id="osfBtnWelcomeGuide" class="osf-guide-btn is-attention" title="查看公告 · 添加到桌面与版本说明">公告</button>
        <button type="button" id="osfBtnLabBeta" class="osf-lab-top-btn" aria-pressed="false" title="开启或关闭实验性功能 Beta（图片谱转 GP 与高阶器乐舞台）">${svgEl(ICONS.flask)}<span>实验性 Beta</span></button>
        <div class="osf-theme-wrap">
          <button type="button" id="osfBtnThemeSwitch" class="osf-theme-btn" aria-haspopup="true" aria-expanded="false" title="外观设置" aria-label="外观设置"><i class="osf-theme-btn-dot" id="osfThemeBtnDot" aria-hidden="true"></i><span id="osfThemeBtnLabel">简约亮白</span></button>
          <div id="osfThemePopover" class="osf-theme-popover apple-glass" hidden>
            <div class="osf-theme-pop-head">玻璃材质</div>
            <div class="osfg-choice" role="group" aria-label="玻璃材质">
              <button type="button" data-material-choice="static">CSS 磨砂</button>
              <button type="button" data-material-choice="liquid">WebGL2 液态</button>
            </div>
            <div class="osfg-status" role="status" data-material-status></div>
            <div class="osf-theme-pop-head">界面配色</div>
            ${THEME_DEFS.map((t) => `
              <button type="button" class="osf-theme-item" data-uitheme="${t.id}" aria-pressed="${t.id === uiTheme}">
                <span class="osf-theme-swatch" style="background:${t.swatch}"></span>
                <span class="osf-theme-txt"><strong>${t.label}</strong><small>${t.sub}</small></span>
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    // 2. 3-Pane Workbench Body wrapping existing <main class="osf-main">
    const wbBody = document.createElement('div');
    wbBody.id = 'osfWorkbenchBody';
    wbBody.className = 'osf-v25-body';

    const drawerBackdrop = document.createElement('div');
    drawerBackdrop.className = 'osf-drawer-backdrop';
    drawerBackdrop.hidden = true;

    const leftSidebar = document.createElement('aside');
    leftSidebar.id = 'osfLeftSidebar';
    leftSidebar.className = 'osf-v25-left';
    leftSidebar.innerHTML = `
      <div id="osfLeftTabs" class="osf-pane-tabs">
        <button type="button" data-ltab="projects" aria-pressed="true">工程库</button>
        <button type="button" data-ltab="structure" aria-pressed="false">结构与工具</button>
      </div>
      <div id="osfLeftBody" class="osf-pane-body clean-scroll"></div>
      <div class="osf-resize-handle is-right" aria-hidden="true"></div>
    `;

    const centerCol = document.createElement('div');
    centerCol.id = 'osfCenterColumn';
    centerCol.className = 'osf-v25-center';

    // Step 1 Import View, Step 2 Confirm View, Step 5 Export View
    const stepImportView = document.createElement('section');
    stepImportView.id = 'osfStepImportView';
    stepImportView.className = 'osf-step-host clean-scroll';

    const stepConfirmView = document.createElement('section');
    stepConfirmView.id = 'osfStepConfirmView';
    stepConfirmView.className = 'osf-step-host clean-scroll';
    stepConfirmView.hidden = true;

    const stepMixView = document.createElement('section');
    stepMixView.id = 'osfStepMixView';
    stepMixView.className = 'osf-step-host osf-step-mix-host';
    stepMixView.hidden = true;

    const stepExportView = document.createElement('section');
    stepExportView.id = 'osfStepExportView';
    stepExportView.className = 'osf-step-host osf-step-export-host';
    stepExportView.hidden = true;
    stepExportView.innerHTML = `
      <div id="osfStepExportBody" class="osf-export-studio-mount"></div>
    `;

    // Top Overview & Real-Scene Comparison Bar (Steps 3 & 4)
    const stageCompareBar = document.createElement('div');
    stageCompareBar.id = 'osfStageCompareBar';
    stageCompareBar.className = 'osf-stage-compare-bar';
    stageCompareBar.hidden = true;
    stageCompareBar.innerHTML = `
      <div class="osf-scb-left">
        <div id="osfScbBackdrop" class="osf-scb-pills" aria-label="舞台与合成背景切换"></div>
      </div>
      <div class="osf-scb-right">
        <div id="osfScbZoomBox" class="osf-scb-zoom-box"></div>
        <span id="osfScbStatus" class="osf-scb-status">第 1 小节</span>
        <div id="osfScbPageNav" class="osf-scb-pagenav" hidden>
          <button type="button" id="osfOvPrevPage" title="上一页" aria-label="上一页">‹</button>
          <span id="osfOvPageLabel">1/1</span>
          <button type="button" id="osfOvNextPage" title="下一页" aria-label="下一页">›</button>
          <button type="button" id="osfOvFollowPage" class="osf-scb-follow" hidden>跟随</button>
        </div>
        <button type="button" id="osfWriteScore" class="osf-scb-overview-btn" hidden>写谱</button>
        <button type="button" id="osfBtnToggleOverview" class="osf-scb-overview-btn" aria-pressed="false">小节编排与总览 ▾</button>
      </div>
    `;

    // Non-blocking slim inline banner in Step 4 when no real video / BGM is loaded
    const syncNoVidBanner = document.createElement('div');
    syncNoVidBanner.id = 'osfSyncNoVidBanner';
    syncNoVidBanner.className = 'osf-sync-novid-banner';
    syncNoVidBanner.hidden = true;
    syncNoVidBanner.innerHTML = `
      <span class="osf-sync-novid-msg">未导入实拍视频 · 当前处于透明谱面微调</span>
      <div class="osf-sync-novid-acts">
        <button type="button" id="osfSyncBannerPickVid" class="osf-sync-novid-btn is-primary">补传视频</button>
        <button type="button" id="osfSyncBannerPickBgm" class="osf-sync-novid-btn">导入 BGM</button>
        <button type="button" id="osfSyncBannerClose" class="osf-sync-novid-x" aria-label="收起提示">×</button>
      </div>
    `;

    const topOverviewStrip = document.createElement('div');
    topOverviewStrip.id = 'osfTopOverviewStrip';
    topOverviewStrip.className = 'osf-top-overview-strip';
    topOverviewStrip.hidden = true;
    topOverviewStrip.innerHTML = `
      <div class="osf-ov-head">
        <div id="osfOvModeSwitch" class="osf-ov-mode-seg" role="tablist" aria-label="总览查看方式">
          <button type="button" data-ovmode="bars" aria-pressed="true">逐小节卡片</button>
          <button type="button" data-ovmode="row" aria-pressed="false">单行高清看</button>
        </div>
        <div id="osfOvRowNav" class="osf-ov-row-nav" hidden>
          <button type="button" id="osfOvPrevRow" aria-label="上一行">‹ 上一行</button>
          <span id="osfOvRowLabel">第 1/1 行</span>
          <button type="button" id="osfOvNextRow" aria-label="下一行">下一行 ›</button>
          <button type="button" id="osfOvFollowRow" class="osf-scb-follow" hidden>跟随当前</button>
        </div>
        <button type="button" id="osfOvCloseBtn" class="osf-ov-close-btn">收起 ▴</button>
      </div>
      <div id="osfOverviewBarRibbon" class="osf-overview-bars clean-scroll"></div>
      <div id="osfOverviewCanvasWrap" class="osf-overview-canvas-wrap" hidden>
        <canvas id="osfTopOverviewCanvas" class="osf-overview-canvas" title="点击当前行任意小节快速跳转"></canvas>
      </div>
      <div id="osfOverviewMeasureHost" class="osf-overview-measure-host"></div>
      <div class="osf-overview-resize" title="拖动调整顶部总览高度" aria-hidden="true"><span></span></div>
    `;

    // Persistent Floating Bottom-Right Guided Step Pill
    const wizardBar = document.createElement('div');
    wizardBar.id = 'osfStepWizardBar';
    wizardBar.className = 'osf-wizard-bar apple-glass';
    wizardBar.innerHTML = `
      <div id="osfWizardSyncBar" class="osf-wizard-sync-row" hidden>
        <button type="button" data-syncmob="blur">画面/模糊</button>
        <button type="button" data-syncmob="crop">裁剪</button>
        <button type="button" data-syncmob="sync">对拍</button>
        <button type="button" data-syncmob="score">谱面</button>
      </div>
      <button type="button" id="osfWizardMobNotation" class="osf-wiz-notation" hidden>谱式 / 乐器</button>
      <button type="button" id="osfWizardMobTools" class="osf-wiz-tools" hidden>动效 / 抠图</button>
      <button type="button" id="osfWizardPrev" class="osf-wiz-prev" hidden>上一步</button>
      <button type="button" id="osfWizardFast" class="osf-wiz-fast" hidden>直达剪辑</button>
      <button type="button" id="osfWizardNext" class="osf-btn-primary osf-wiz-next">下一步：确认信息 →</button>
    `;

    // Compact Floating Transport Strip for Mobile / Tablet (<1024px)
    const mobTransport = document.createElement('div');
    mobTransport.id = 'osfMobileTransport';
    mobTransport.className = 'osf-mob-transport apple-glass';
    mobTransport.innerHTML = `
      <button type="button" id="osfMobRewind" class="osf-icon-btn" aria-label="回到开头">${svgEl(ICONS.rewind)}</button>
      <button type="button" id="osfMobPlay" class="osf-play-btn" aria-label="播放或暂停">${svgEl(ICONS.play)}</button>
      <span id="osfMobTransportInfo" class="osf-mob-tinfo">M01:1 · 96 BPM</span>
      <button type="button" id="osfMobSynthAudio" class="osf-mob-aud-pill is-on" aria-pressed="true" aria-label="开关谱面合成音" title="谱面音：开">
        <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
        <span>谱</span>
      </button>
      <button type="button" id="osfMobVideoAudio" class="osf-mob-aud-pill" aria-pressed="false" aria-label="开关原视频音" title="原片音" hidden>
        <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="13" height="14" rx="2"/><path d="M15 10l5-3v10l-5-3z"/></svg>
        <span>片</span>
      </button>
      <button type="button" id="osfMobUndo" class="osf-icon-btn" aria-label="撤销" disabled>${svgEl(ICONS.undo)}</button>
    `;

    // Collapsible Bottom Timeline Dock (Desktop / Tablet)
    const bottomDock = document.createElement('section');
    bottomDock.id = 'osfBottomDock';
    bottomDock.className = 'osf-v25-bottom';
    bottomDock.hidden = true;
    bottomDock.innerHTML = `
      <div class="osf-resize-handle is-top" aria-hidden="true"></div>
      <div class="osf-dock-head">
        <span>双轨对拍时间轴（拖动曲谱轨对齐首音）与 4 通道混音台</span>
        <button type="button" id="osfBtnCloseBottom" class="osf-text-btn">收起</button>
      </div>
      <div id="osfBottomBody" class="osf-dock-body clean-scroll"></div>
    `;

    // Right Context-Sensitive Inspector
    const rightInspector = document.createElement('aside');
    rightInspector.id = 'osfRightInspector';
    rightInspector.className = 'osf-v25-right';
    rightInspector.innerHTML = `
      <div class="osf-resize-handle is-left" aria-hidden="true"></div>
      <div id="osfRightTabs" class="osf-pane-tabs is-inspector">
        <button type="button" data-rtab="fx" aria-pressed="true">动效版式</button>
        <button type="button" data-rtab="matte" aria-pressed="false">抠图净边</button>
        <button type="button" data-rtab="notation" aria-pressed="false">谱式样式</button>
        <button type="button" data-rtab="review" aria-pressed="false">校谱编辑</button>
        <button type="button" data-rtab="window" aria-pressed="false">画幅叠谱</button>
        <button type="button" data-rtab="sync" aria-pressed="false">对拍混音</button>
      </div>
      <div id="osfRightBody" class="osf-pane-body clean-scroll"></div>
    `;

    // Mobile Half-Height Frosted Bottom Sheet
    const mobileSheet = document.createElement('section');
    mobileSheet.id = 'osfMobileSheet';
    mobileSheet.className = 'osf-mob-sheet apple-glass';
    mobileSheet.hidden = true;
    mobileSheet.innerHTML = `
      <div class="osf-sheet-grab" aria-hidden="true"><span></span></div>
      <div class="osf-sheet-head">
        <strong id="osfMobileSheetTitle">工具面板</strong>
        <div class="osf-sheet-head-acts">
          <button type="button" id="osfMobSheetFold" class="osf-text-btn">收起透视</button>
          <button type="button" id="osfMobSheetClose" class="osf-icon-btn" aria-label="关闭面板">×</button>
        </div>
      </div>
      <div id="osfMobileSheetTabs" class="osf-mob-sheet-tabs"></div>
      <div id="osfMobileSheetBody" class="osf-sheet-body clean-scroll"></div>
    `;

    // Mobile 6-Step Pipeline Bottom Navigation Bar
    const mobileNav = document.createElement('nav');
    mobileNav.id = 'osfMobileNav';
    mobileNav.className = 'osf-v25-mobnav apple-glass';
    mobileNav.setAttribute('aria-label', '主导航');
    mobileNav.innerHTML = `
      <button type="button" data-mstep="import" aria-current="page">${svgEl(ICONS.import)}<span>开始</span></button>
      <button type="button" data-mstep="confirm" aria-current="false">${svgEl(ICONS.confirm)}<span>画幅</span></button>
      <button type="button" data-mstep="stage" aria-current="false">${svgEl(ICONS.fx)}<span>谱面</span></button>
      <button type="button" data-mstep="sync" aria-current="false">${svgEl(ICONS.overlay)}<span>剪辑</span></button>
      <button type="button" data-mstep="mix" aria-current="false">${svgEl(ICONS.mixer)}<span>混音</span></button>
      <button type="button" data-mstep="export" aria-current="false">${svgEl(ICONS.export)}<span>导出</span></button>
    `;

    // Mount everything without breaking original elements
    const labViewportFrame = document.createElement('div');
    labViewportFrame.id = 'osfLabViewportFrame';
    labViewportFrame.className = 'osf-lab-viewport-frame';
    labViewportFrame.hidden = true;
    labViewportFrame.innerHTML = '<span class="osf-lab-frame-badge">实验性功能 BETA · 图片转开源 GP 与专属舞台已开启</span>';

    const labDialog = document.createElement('dialog');
    labDialog.id = 'osfLabBetaDialog';
    labDialog.className = 'osf-lab-dialog';
    labDialog.innerHTML = `
      <div class="osf-lab-dlg-inner">
        <div class="osf-lab-dlg-kicker">EXPERIMENTAL FEATURES · BETA</div>
        <h3>确认开启实验性功能（Beta）？</h3>
        <p>开启后会在本机识别当前图片谱和新导入的图片、PDF。</p>
        <ul class="osf-lab-dlg-list">
          <li>原图会保留，识别出的弦品和节拍请试听校对。</li>
          <li>识别出音符后，可进入 3D 跟弹、立式指板或导出数字谱。</li>
          <li>GP、MusicXML 和 MIDI 可以直接编辑和播放。</li>
        </ul>
        <div class="osf-lab-dlg-acts">
          <button type="button" id="osfLabDlgCancel" class="osf-pill-btn">暂不开启</button>
          <button type="button" id="osfLabDlgConfirm" class="osf-btn-lab-crimson">确认开启实验性 Beta</button>
        </div>
      </div>
    `;

    const skipSyncDialog = document.createElement('dialog');
    skipSyncDialog.id = 'osfSkipSyncDialog';
    skipSyncDialog.className = 'osf-skip-dialog';
    skipSyncDialog.innerHTML = `
      <div class="osf-skip-dlg-inner">
        <h3>当前未导入实拍视频</h3>
        <p>没有实拍视频或伴奏时可直接跳过剪辑对轨步骤，立即前往导出页面输出透明谱面视频、高清静图或曲谱文件。</p>
        <div class="osf-skip-dlg-acts">
          <button type="button" id="osfSkipStayBtn" class="osf-pill-btn">留在此页微调</button>
          <button type="button" id="osfSkipPickVidBtn" class="osf-pill-btn">补传实拍视频</button>
          <button type="button" id="osfSkipGoExportBtn" class="osf-btn-primary">跳过，直接前往导出 →</button>
        </div>
      </div>
    `;

    mainEl.before(topBar, wbBody);
    centerCol.append(stepImportView, stepConfirmView, stepMixView, stepExportView, stageCompareBar, syncNoVidBanner, topOverviewStrip, mainEl, mobTransport, wizardBar, bottomDock);
    wbBody.append(drawerBackdrop, leftSidebar, centerCol, rightInspector, mobileSheet);
    wbBody.after(mobileNav, labViewportFrame, labDialog, skipSyncDialog);

    els = {
      shell,
      topBar,
      wbBody,
      mainEl,
      stageCompareBar,
      syncNoVidBanner,
      scbBackdrop: document.getElementById('osfScbBackdrop'),
      scbZoomBox: document.getElementById('osfScbZoomBox'),
      scbStatus: document.getElementById('osfScbStatus'),
      scbPageNav: document.getElementById('osfScbPageNav'),
      ovPageLabel: document.getElementById('osfOvPageLabel'),
      ovFollowPage: document.getElementById('osfOvFollowPage'),
      btnToggleOverview: document.getElementById('osfBtnToggleOverview'),
      topOverviewStrip,
      ovModeSwitch: document.getElementById('osfOvModeSwitch'),
      ovRowNav: document.getElementById('osfOvRowNav'),
      ovRowLabel: document.getElementById('osfOvRowLabel'),
      ovFollowRow: document.getElementById('osfOvFollowRow'),
      overviewCanvasWrap: document.getElementById('osfOverviewCanvasWrap'),
      overviewCanvas: document.getElementById('osfTopOverviewCanvas'),
      overviewBarRibbon: document.getElementById('osfOverviewBarRibbon'),
      mobTransport,
      stepImportView,
      stepConfirmView,
      stepMixView,
      stepExportView,
      stepExportBody: document.getElementById('osfStepExportBody'),
      wizardBar,
      wizardPrev: document.getElementById('osfWizardPrev'),
      wizardNext: document.getElementById('osfWizardNext'),
      wizardFast: document.getElementById('osfWizardFast'),
      wizardMobNotation: document.getElementById('osfWizardMobNotation'),
      wizardMobTools: document.getElementById('osfWizardMobTools'),
      wizardSyncBar: document.getElementById('osfWizardSyncBar'),
      drawerBackdrop,
      leftSidebar,
      leftTabs: document.getElementById('osfLeftTabs'),
      leftBody: document.getElementById('osfLeftBody'),
      rightInspector,
      rightTabs: document.getElementById('osfRightTabs'),
      rightBody: document.getElementById('osfRightBody'),
      bottomDock,
      bottomBody: document.getElementById('osfBottomBody'),
      modeSwitch: document.getElementById('osfModeSwitch'),
      btnToggleLeft: document.getElementById('osfBtnToggleLeft'),
      btnToggleRight: document.getElementById('osfBtnToggleRight'),
      btnToggleBottom: document.getElementById('osfBtnToggleBottom'),
      btnPlay: document.getElementById('osfBtnPlay'),
      btnRewind: document.getElementById('osfBtnRewind'),
      btnMetro: document.getElementById('osfBtnMetro'),
      btnUndo: document.getElementById('osfBtnUndo'),
      btnRedo: document.getElementById('osfBtnRedo'),
      lcdBar: document.getElementById('osfLcdBar'),
      lcdTime: document.getElementById('osfLcdTime'),
      lcdBpm: document.getElementById('osfLcdBpm'),
      lcdMeta: document.getElementById('osfLcdMeta'),
      mobTitle: document.getElementById('osfMobScoreTitle'),
      mobBtnPlay: document.getElementById('osfMobPlay'),
      mobBtnUndo: document.getElementById('osfMobUndo'),
      mobTransportInfo: document.getElementById('osfMobTransportInfo'),
      mobileSheet,
      mobileSheetTitle: document.getElementById('osfMobileSheetTitle'),
      mobileSheetTabs: document.getElementById('osfMobileSheetTabs'),
      mobileSheetBody: document.getElementById('osfMobileSheetBody'),
      mobileNav,
      btnLabBeta: document.getElementById('osfBtnLabBeta'),
      btnThemeSwitch: document.getElementById('osfBtnThemeSwitch'),
      themePopover: document.getElementById('osfThemePopover'),
      labViewportFrame,
      labDialog,
      skipSyncDialog
    };

    applyUiTheme(uiTheme);
    window.LiquidGlass.mountWorkbench(els.modeSwitch, els.mobileNav, els.themePopover);
    syncLabBetaUI(false);

    // Wire Events
    let stageZoomResizeTimer = null;
    const setStageZoomVal = (val) => {
      if (typeof state === 'undefined') return;
      state.stageViewportZoom = Math.max(0.55, Math.min(2.8, Number(val) || 1));
      if (typeof applySmartStageAndVideoTransform === 'function') applySmartStageAndVideoTransform();
      refreshStageCompareBar();
      if (stageZoomResizeTimer) clearTimeout(stageZoomResizeTimer);
      stageZoomResizeTimer = setTimeout(() => {
        if (typeof resizeStage === 'function') resizeStage();
      }, 110);
    };
    const setVidZoomVal = (val) => {
      if (typeof state === 'undefined') return;
      state.vidViewportZoom = Math.max(0.45, Math.min(2.5, Number(val) || 1));
      if (typeof applySmartStageAndVideoTransform === 'function') applySmartStageAndVideoTransform();
      refreshStageCompareBar();
    };
    const setOverlayScaleVal = (val) => {
      if (typeof state === 'undefined' || !state.vidOvBox) return;
      state.vidOvBox.scale = Math.max(0.55, Math.min(2.8, Number(val) || 1.15));
      if (typeof syncVideoOverlayControlsUI === 'function') syncVideoOverlayControlsUI();
      if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
        renderVideoCompositeFrame(typeof getVideoStudioCurrentTime === 'function' ? getVideoStudioCurrentTime() : 0, false);
      }
      refreshStageCompareBar();
    };

    stageCompareBar.querySelector('#osfWriteScore').onclick = () => goStep('import', {page: 'write'});
    stageCompareBar.addEventListener('click', (e) => {
      const zModeBtn = e.target.closest('[data-ztarget]');
      if (zModeBtn) {
        syncWheelOverlayAction = syncWheelOverlayAction === 'bars' ? 'zoom' : 'bars';
        refreshStageCompareBar();
        showToast?.(syncWheelOverlayAction === 'bars' ? '悬停谱面框滚轮：切换小节密度（Ctrl+滚轮缩放）' : '悬停谱面框滚轮：缩放叠谱');
        return;
      }
      const inkBtn = e.target.closest('[data-syncink]');
      if (inkBtn && state?.vidOvBox) {
        const hex = inkBtn.dataset.syncink;
        const sc = getScore();
        if (StageInk.active(sc)) StageInk.tint(sc,hex);
        else if (sc) {
          state.vidOvBox.inkColor = hex;
          state.vidOvBox.customInkActive = true;
          sc.stageAppearance ||= { preset: 'transparent' };
          sc.stageAppearance.ink = hex;
          if (hex.toUpperCase() === '#FFFFFF' && sc.stageAppearance.preset === 'transparent') sc.stageAppearance.preset = 'transparentLight';
          else if (hex.toUpperCase() === '#1D1D1F' && sc.stageAppearance.preset === 'transparentLight') sc.stageAppearance.preset = 'transparent';
        }
        if (typeof syncAdaptiveCheckerTone === 'function') syncAdaptiveCheckerTone(sc);
        if (typeof saveClipPlacement === 'function') saveClipPlacement();
        if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
          renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
        }
        refreshStageCompareBar();
        return;
      }
      const opBtn = e.target.closest('[data-syncop]');
      if (opBtn && state?.vidOvBox) {
        state.vidOvBox.scoreOpacity = Math.max(0.15, Math.min(1, Number(opBtn.dataset.syncop) / 100));
        if (typeof syncVideoOverlayControlsUI === 'function') syncVideoOverlayControlsUI();
        if (typeof saveClipPlacement === 'function') saveClipPlacement();
        if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
          renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
        }
        refreshStageCompareBar();
        return;
      }
      const zResetBtn = e.target.closest('[data-zreset]');
      if (zResetBtn) {
        const k = zResetBtn.dataset.zreset;
        if (k === 'stage') {
          if (state?.stageFreePan) { state.stageFreePan.x = 0; state.stageFreePan.y = 0; }
          setStageZoomVal(1);
        } else if (k === 'vid') {
          if (state?.vidWindowPan) { state.vidWindowPan.x = 0; state.vidWindowPan.y = 0; }
          setVidZoomVal(1);
        } else if (k === 'ov') {
          setOverlayScaleVal(1.15);
        }
        return;
      }
      const viewBtn = e.target.closest('[data-scview]');
      if (viewBtn) {
        if (viewBtn.dataset.scview === 'live') switchToLiveCompositeCompare();
        else goStep('stage');
        return;
      }
      const stBgBtn = e.target.closest('[data-stagebg]');
      if (stBgBtn) {
        const score = getScore();
        if (score?.stageAppearance) {
          const preset = { white: 'white', dark: 'dark', checker: 'transparent', green: 'green' }[stBgBtn.dataset.stagebg];
          score.stageAppearance = { preset };
          if (!score.isPublicDemo) persistScoreToBrowserCache(score);
        }
        applyStagePreviewBackdrop(stBgBtn.dataset.stagebg);
        window.WorkbenchShell.refreshAppearancePanels();
        return;
      }
      const syBgBtn = e.target.closest('[data-syncbg]');
      if (syBgBtn) {
        applySyncBackdrop(syBgBtn.dataset.syncbg);
      }
    });
    stageCompareBar.addEventListener('input', (e) => {
      const t = e.target;
      if (t.id === 'osfScbStageZoomRange') {
        setStageZoomVal(Number(t.value) / 100);
      } else if (t.id === 'osfScbVidZoomRange') {
        setVidZoomVal(Number(t.value) / 100);
      } else if (t.id === 'osfScbOvZoomRange') {
        setOverlayScaleVal(Number(t.value) / 100);
      } else if (t.id === 'osfSyncInkPicker' && state?.vidOvBox) {
        const sc = getScore();
        if (StageInk.active(sc)) StageInk.tint(sc,t.value);
        else if (sc) {
          state.vidOvBox.inkColor = t.value;
          state.vidOvBox.customInkActive = true;
          sc.stageAppearance ||= {preset:'transparent'};
          sc.stageAppearance.ink = t.value;
        }
        if (typeof syncAdaptiveCheckerTone === 'function') syncAdaptiveCheckerTone(sc);
        if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
          renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
        }
      }
    });
    stageCompareBar.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'osfSyncInkPicker') {
        saveClipPlacement();
        refreshStageCompareBar();
      } else if (t.id === 'osfSyncBgCompact') {
        applySyncBackdrop(t.value);
      }
    });

    const bindWheelAndPinchZoom = (hostEl, mode) => {
      if (!hostEl) return;
      const isPointOverOverlay = (cx, cy) => {
        const cnv = document.getElementById('videoCompositeCanvas');
        const box = state?.vidOvBox;
        if (!cnv || !box) return false;
        const mapped = window.OsfViewport?.mapClientPoint
          ? window.OsfViewport.mapClientPoint(cx, cy, cnv)
          : (() => { const r = cnv.getBoundingClientRect(); return { nx: (cx - r.left) / Math.max(1, r.width), ny: (cy - r.top) / Math.max(1, r.height), width: r.width, height: r.height }; })();
        if (mapped.width < 12 || mapped.height < 12) return false;
        const nx = mapped.nx;
        const ny = mapped.ny;
        const hw = (Number(box.widthPct) || 90) / 200;
        const hh = (Number(box.heightPct) || 26) / 200;
        return Math.abs(nx - (Number(box.cx) || 0.5)) <= hw + 0.035 && Math.abs(ny - (Number(box.cy) || 0.8)) <= hh + 0.035;
      };
      const resolveSyncTarget = (cx, cy, forceOverlay) => {
        if (forceOverlay || syncWheelTarget === 'overlay') return 'overlay';
        if (syncWheelTarget === 'video') return 'video';
        return isPointOverOverlay(cx, cy) ? 'overlay' : 'video';
      };
      hostEl.addEventListener('wheel', (e) => {
        if (isFullCenterStep()) return;
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.07 : (1 / 1.07);
        if (mode === 'stage') {
          setStageZoomVal((Number(state?.stageViewportZoom) || 1) * factor);
        } else {
          const ctrlOverlay = resolveSyncTarget(e.clientX, e.clientY, e.altKey || e.shiftKey) === 'overlay';
          if (ctrlOverlay && syncWheelOverlayAction === 'bars' && !e.ctrlKey && !e.metaKey) {
            const now = performance.now();
            if (now - _lastBarWheelTs < 120) return;
            _lastBarWheelTs = now;
            const sc = getScore();
            if (sc && typeof ensureScoreMotionConfig === 'function') {
              const order = ['1bar', '2bar', '4bar', 'row'];
              const labels = { '1bar': '单小节', '2bar': '2 小节', '4bar': '4 小节', 'row': '整行' };
              const cfg = ensureScoreMotionConfig(sc);
              const curKey = order.includes(cfg.segmentMode) ? cfg.segmentMode : 'row';
              const dir = e.deltaY > 0 ? 1 : -1;
              const nextKey = order[Math.max(0, Math.min(order.length - 1, order.indexOf(curKey) + dir))];
              if (nextKey !== curKey) {
                cfg.segmentMode = nextKey;
                state.barsPerRowMode = (nextKey === '1bar' || nextKey === '2bar') ? nextKey : 'auto';
                if (!sc.isPublicDemo && typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(sc);
                if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
                  renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
                }
                showToast?.(`叠谱密度：${labels[nextKey]}（Ctrl+滚轮可缩放）`);
              }
            }
          } else if (ctrlOverlay) {
            setOverlayScaleVal((Number(state?.vidOvBox?.scale) || 1.15) * factor);
          } else {
            setVidZoomVal((Number(state?.vidViewportZoom) || 1) * factor);
          }
        }
      }, { passive: false });

      let pinchDist0 = 0;
      let pinchBase = 1;
      let pinchTarget = 'video';
      hostEl.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches.length === 2) {
          pinchDist0 = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          if (mode === 'stage') {
            pinchBase = Number(state?.stageViewportZoom) || 1;
          } else {
            const midX = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
            const midY = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;
            pinchTarget = resolveSyncTarget(midX, midY, false);
            pinchBase = pinchTarget === 'overlay' ? (Number(state?.vidOvBox?.scale) || 1.15) : (Number(state?.vidViewportZoom) || 1);
          }
        }
      }, { passive: true });
      hostEl.addEventListener('touchmove', (e) => {
        if (e.touches && e.touches.length === 2 && pinchDist0 > 12) {
          if (e.cancelable) e.preventDefault();
          const d = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          const ratio = d / pinchDist0;
          if (mode === 'stage') setStageZoomVal(pinchBase * ratio);
          else if (pinchTarget === 'overlay') setOverlayScaleVal(pinchBase * ratio);
          else setVidZoomVal(pinchBase * ratio);
        }
      }, { passive: false });
      hostEl.addEventListener('touchend', () => { pinchDist0 = 0; }, { passive: true });
    };
    bindWheelAndPinchZoom(document.getElementById('canvasOuterBounds'), 'stage');
    bindWheelAndPinchZoom(document.getElementById('vidPreviewOuter'), 'sync');
    if (els.btnToggleOverview) {
      els.btnToggleOverview.onclick = () => toggleOverview();
    }
    if (els.ovModeSwitch) {
      els.ovModeSwitch.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ovmode]');
        if (!b) return;
        overviewViewMode = b.dataset.ovmode === 'row' ? 'row' : 'bars';
        overviewManualRow = null;
        overviewLastScoreKey = '';
        renderTopOverview(getScore(), getCurrentOverviewScoreSec());
        triggerStageResize();
      });
    }
    const ovPrevRow = document.getElementById('osfOvPrevRow');
    const ovNextRow = document.getElementById('osfOvNextRow');
    const ovCloseBtn = document.getElementById('osfOvCloseBtn');
    if (ovPrevRow) {
      ovPrevRow.onclick = () => {
        if (overviewRowCount <= 1) return;
        const s = getScore();
        const cur = overviewManualRow !== null ? overviewManualRow : overviewLastRowIdx;
        overviewManualRow = Math.max(0, cur - 1);
        renderTopOverview(s, getCurrentOverviewScoreSec());
      };
    }
    if (ovNextRow) {
      ovNextRow.onclick = () => {
        if (overviewRowCount <= 1) return;
        const s = getScore();
        const cur = overviewManualRow !== null ? overviewManualRow : overviewLastRowIdx;
        overviewManualRow = Math.min(overviewRowCount - 1, cur + 1);
        renderTopOverview(s, getCurrentOverviewScoreSec());
      };
    }
    if (els.ovFollowRow) {
      els.ovFollowRow.onclick = () => {
        overviewManualRow = null;
        renderTopOverview(getScore(), getCurrentOverviewScoreSec());
      };
    }
    if (ovCloseBtn) {
      ovCloseBtn.onclick = () => toggleOverview(false);
    }
    if (els.overviewBarRibbon) {
      els.overviewBarRibbon.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          els.overviewBarRibbon.scrollLeft += e.deltaY;
        }
      }, { passive: false });
    }
    const ovPrevBtn = document.getElementById('osfOvPrevPage');
    const ovNextBtn = document.getElementById('osfOvNextPage');
    if (ovPrevBtn) {
      ovPrevBtn.onclick = () => {
        const s = getScore();
        const total = Array.isArray(s?.pageDataUrls) ? s.pageDataUrls.length : 0;
        if (total <= 1) return;
        const cur = overviewManualPage !== null ? overviewManualPage : (overviewHitMap?.pageIdx || 0);
        overviewManualPage = Math.max(0, cur - 1);
        refreshStageCompareBar();
        renderTopOverview(s, getCurrentOverviewScoreSec());
      };
    }
    if (ovNextBtn) {
      ovNextBtn.onclick = () => {
        const s = getScore();
        const total = Array.isArray(s?.pageDataUrls) ? s.pageDataUrls.length : 0;
        if (total <= 1) return;
        const cur = overviewManualPage !== null ? overviewManualPage : (overviewHitMap?.pageIdx || 0);
        overviewManualPage = Math.min(total - 1, cur + 1);
        refreshStageCompareBar();
        renderTopOverview(s, getCurrentOverviewScoreSec());
      };
    }
    if (els.ovFollowPage) {
      els.ovFollowPage.onclick = () => {
        overviewManualPage = null;
        refreshStageCompareBar();
        renderTopOverview(getScore(), getCurrentOverviewScoreSec());
      };
    }
    if (els.overviewCanvas) {
      els.overviewCanvas.addEventListener('click', (e) => {
        const score = getScore();
        if (!score || !overviewHitMap || !score.measures?.length) return;
        const rect = els.overviewCanvas.getBoundingClientRect();
        const dprX = els.overviewCanvas.width / Math.max(1, rect.width);
        const dprY = els.overviewCanvas.height / Math.max(1, rect.height);
        const cx = (e.clientX - rect.left) * dprX;
        const cy = (e.clientY - rect.top) * dprY;
        const jumpToMeasureFrac = (bestIdx, frac) => {
          const m = score.measures[bestIdx];
          if (!m) return;
          const spb = typeof getSecPerBeat === 'function' ? getSecPerBeat(score) : (60 / (score.bpm || 96));
          const barBeats = Number.isFinite(Number(m.effectiveBeats)) && Number(m.effectiveBeats) > 0 ? Number(m.effectiveBeats) : (score.beatsPerBar || 4);
          let targetSec = null;
          if (typeof ScoreTimeMap !== 'undefined' && ScoreTimeMap && typeof ScoreTimeMap.getScoreBeatTimeSec === 'function') {
            targetSec = ScoreTimeMap.getScoreBeatTimeSec(score, bestIdx + 1, frac * barBeats);
          }
          if (!Number.isFinite(targetSec)) {
            let beatsBefore = 0;
            for (let i = 0; i < bestIdx; i++) {
              const eb = Number(score.measures[i]?.effectiveBeats);
              beatsBefore += Number.isFinite(eb) && eb > 0 ? eb : (score.beatsPerBar || 4);
            }
            targetSec = (beatsBefore + frac * barBeats) * spb;
          }
          seekUnifiedScoreTime(score, targetSec);
        };

        if (overviewHitMap.mode === 'rows' && Array.isArray(overviewHitMap.rows) && overviewHitMap.rows.length) {
          let bestRow = null;
          let bestRowDist = Infinity;
          for (const row of overviewHitMap.rows) {
            const dx = cx < row.rx ? (row.rx - cx) : (cx > row.rx + row.rw ? (cx - (row.rx + row.rw)) : 0);
            const dy = cy < row.ry ? (row.ry - cy) : (cy > row.ry + row.rh ? (cy - (row.ry + row.rh)) : 0);
            const dist = dx + dy * 2.5;
            if (dist < bestRowDist) {
              bestRowDist = dist;
              bestRow = row;
            }
          }
          if (bestRow && bestRow.bars?.length) {
            let bestBar = bestRow.bars[0];
            let bestBarDist = Infinity;
            for (const bar of bestRow.bars) {
              const dx = cx < bar.bx0 ? (bar.bx0 - cx) : (cx > bar.bx1 ? (cx - bar.bx1) : 0);
              if (dx < bestBarDist) {
                bestBarDist = dx;
                bestBar = bar;
              }
            }
            const left = bestBar.innerX0 ?? bestBar.bx0;
            const frac = Math.max(0, Math.min(0.98, (cx - left) / Math.max(4, bestBar.bx1 - left)));
            jumpToMeasureFrac(bestBar.idx, frac);
          }
          return;
        }

        const normX = (cx - overviewHitMap.drawX) / Math.max(1, overviewHitMap.drawW);
        const normY = (cy - overviewHitMap.drawY) / Math.max(1, overviewHitMap.drawH);
        let bestIdx = -1;
        let bestDist = 999;
        score.measures.forEach((m, idx) => {
          const b = m.origBox;
          if (!b || (b.pageIdx || 0) !== overviewHitMap.pageIdx) return;
          const inX = normX >= b.x0 - 0.01 && normX <= b.x1 + 0.01;
          const midY = (b.sysY0 + b.sysY1) * 0.5;
          const dy = Math.abs(normY - midY);
          const pen = inX ? dy : (dy + Math.min(Math.abs(normX - b.x0), Math.abs(normX - b.x1)) * 2.5);
          if (pen < bestDist) {
            bestDist = pen;
            bestIdx = idx;
          }
        });
        if (bestIdx >= 0) {
          const m = score.measures[bestIdx];
          const b = m.origBox;
          const frac = Math.max(0, Math.min(0.98, (normX - (b.innerX0 ?? b.x0)) / Math.max(0.02, b.x1 - (b.innerX0 ?? b.x0))));
          jumpToMeasureFrac(bestIdx, frac);
        }
      });
    }
    const ovResizeHandle = topOverviewStrip.querySelector('.osf-overview-resize');
    if (ovResizeHandle) {
      let startY = 0;
      let startH = 190;
      const onOvMove = (e) => {
        const nextH = Math.max(84, Math.min(420, startH + (e.clientY - startY)));
        topOverviewStrip.style.height = `${nextH}px`;
        renderTopOverview(getScore(), getCurrentOverviewScoreSec());
      };
      const onOvUp = () => {
        window.removeEventListener('pointermove', onOvMove);
        window.removeEventListener('pointerup', onOvUp);
        triggerStageResize();
      };
      ovResizeHandle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        startY = e.clientY;
        startH = topOverviewStrip.getBoundingClientRect().height || 190;
        window.addEventListener('pointermove', onOvMove);
        window.addEventListener('pointerup', onOvUp);
      });
    }
    els.modeSwitch.addEventListener('click', (e) => {
      const b = e.target.closest('[data-step]');
      if (b) goStep(b.dataset.step);
    });
    els.wizardPrev.onclick = () => {
      const idx = STEP_ORDER.indexOf(activeStep);
      if (idx > 0) goStep(STEP_ORDER[idx - 1]);
    };
    els.wizardNext.onclick = () => {
      const target = els.wizardNext.dataset.target;
      if (target) goStep(target);
    };
    els.wizardFast.onclick = () => {
      const s = getScore();
      if (s && window.WorkflowPrefs) window.WorkflowPrefs.applyToScore(s);
      goStep('sync');
    };
    els.wizardMobTools.onclick = () => {
      openMobileSheet(activeStep === 'sync' ? 'sync' : 'fx', true);
    };
    if (els.wizardMobNotation) {
      els.wizardMobNotation.onclick = () => {
        openMobileSheet('notation', true);
      };
    }
    if (els.wizardSyncBar) {
      els.wizardSyncBar.addEventListener('click', (e) => {
        const b = e.target.closest('[data-syncmob]');
        if (!b) return;
        const k = b.dataset.syncmob;
        if (k === 'sync') openMobileSheet('sync', true);
        else if (k === 'blur') openMobileSheet('overlay', true, 'blur');
        else if (k === 'crop') openMobileSheet('overlay', true, 'crop');
        else if (k === 'score') openMobileSheet('overlay', true, 'score');
      });
    }
    els.mobileSheetTabs.addEventListener('click', (e) => {
      const b = e.target.closest('[data-skind]');
      if (b) openMobileSheet(b.dataset.skind, false);
    });
    els.leftTabs.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ltab]');
      if (!b) return;
      leftTab = b.dataset.ltab;
      renderLeftSidebar();
    });
    els.rightTabs.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rtab]');
      if (!b) return;
      rightTab = b.dataset.rtab;
      renderRightInspector();
    });
    els.btnToggleLeft.onclick = () => {
      leftOpen = !leftOpen;
      if (!isDesktop() && leftOpen) rightOpen = false;
      applyLayoutVisibility();
      if (leftOpen) renderLeftSidebar();
      savePrefs();
      triggerStageResize();
    };
    els.btnToggleRight.onclick = () => {
      rightOpen = !rightOpen;
      if (!isDesktop() && rightOpen) leftOpen = false;
      applyLayoutVisibility();
      if (rightOpen) renderRightInspector();
      savePrefs();
      triggerStageResize();
    };
    els.btnToggleBottom.onclick = () => {
      bottomOpen = !bottomOpen;
      applyLayoutVisibility();
      if (bottomOpen && window.TimelineDock) window.TimelineDock.renderInto(els.bottomBody, false);
      savePrefs();
      triggerStageResize();
    };
    document.getElementById('osfBtnCloseBottom').onclick = () => {
      bottomOpen = false;
      applyLayoutVisibility();
      savePrefs();
      triggerStageResize();
    };
    drawerBackdrop.onclick = () => {
      leftOpen = false;
      rightOpen = false;
      applyLayoutVisibility();
    };

    els.btnPlay.onclick = triggerCurrentPlayToggle;
    els.btnRewind.onclick = triggerRewind;
    els.mobBtnPlay.onclick = triggerCurrentPlayToggle;
    document.getElementById('osfMobRewind').onclick = triggerRewind;
    els.btnMetro.onclick = () => document.getElementById('btnMetronomeToggle')?.click();
    document.getElementById('osfLcdBpmMinus').onclick = () => {
      const s = getScore();
      if (s && typeof applyUnifiedScoreBpm === 'function') applyUnifiedScoreBpm((s.bpm || 96) - 2);
      updateLcd(s, state.currentTimeSec);
    };
    document.getElementById('osfLcdBpmPlus').onclick = () => {
      const s = getScore();
      if (s && typeof applyUnifiedScoreBpm === 'function') applyUnifiedScoreBpm((s.bpm || 96) + 2);
      updateLcd(s, state.currentTimeSec);
    };
    if (els.btnLabBeta) {
      els.btnLabBeta.onclick = () => {
        if (window.WorkflowPrefs?.getLabBetaEnabled?.()) {
          window.WorkflowPrefs.setLabBetaEnabled(false);
          syncLabBetaUI(true);
          if (typeof showToast === 'function') showToast('已关闭实验性功能 (Beta)');
        } else {
          promptEnableLabBeta();
        }
      };
    }
    document.getElementById('osfLabDlgCancel').onclick = () => {
      if (els.labDialog?.open) els.labDialog.close();
      else els.labDialog?.removeAttribute('open');
    };
    document.getElementById('osfLabDlgConfirm').onclick = () => {
      window.WorkflowPrefs?.setLabBetaEnabled?.(true, {recognize:!els.labDialog?._onConfirmed});
      if (els.labDialog?.open) els.labDialog.close();
      else els.labDialog?.removeAttribute('open');
      const cb = els.labDialog?._onConfirmed;
      if (els.labDialog) els.labDialog._onConfirmed = null;
      if (typeof cb === 'function') cb();
      if (typeof showToast === 'function') showToast('已开启图片和 PDF 自动识谱');
    };
    labDialog.addEventListener('click', (e) => {
      if (e.target === labDialog) {
        if (labDialog.open) labDialog.close();
        else labDialog.removeAttribute('open');
      }
    });
    const closeSkipDialog = () => {
      if (skipSyncDialog.open) skipSyncDialog.close();
      else skipSyncDialog.removeAttribute('open');
    };
    document.getElementById('osfSkipStayBtn').onclick = () => {
      closeSkipDialog();
      goStep('sync', { skipPrompt: true });
    };
    document.getElementById('osfSkipPickVidBtn').onclick = () => {
      closeSkipDialog();
      goStep('sync', { skipPrompt: true });
      document.getElementById('fileInputLocalVideo')?.click();
    };
    document.getElementById('osfSkipGoExportBtn').onclick = () => {
      closeSkipDialog();
      goStep('export');
    };
    skipSyncDialog.addEventListener('click', (e) => {
      if (e.target === skipSyncDialog) closeSkipDialog();
    });
    const bannerPickVid = document.getElementById('osfSyncBannerPickVid');
    const bannerPickBgm = document.getElementById('osfSyncBannerPickBgm');
    const bannerClose = document.getElementById('osfSyncBannerClose');
    if (bannerPickVid) bannerPickVid.onclick = () => document.getElementById('fileInputLocalVideo')?.click();
    if (bannerPickBgm) bannerPickBgm.onclick = () => window.TimelineDock?.importBgm?.();
    if (bannerClose) bannerClose.onclick = () => {
      syncBannerDismissed = true;
      refreshSyncNoVidBanner();
    };
    if (els.btnThemeSwitch && els.themePopover) {
      els.btnThemeSwitch.onclick = (e) => {
        e.stopPropagation();
        const willOpen = els.themePopover.hidden;
        els.themePopover.hidden = !willOpen;
        els.btnThemeSwitch.setAttribute('aria-expanded', String(willOpen));
      };
      els.themePopover.addEventListener('click', (e) => {
        const b = e.target.closest('[data-uitheme]');
        if (!b) return;
        applyUiTheme(b.dataset.uitheme);
        els.themePopover.hidden = true;
        els.btnThemeSwitch.setAttribute('aria-expanded', 'false');
      });
      document.addEventListener('pointerdown', (e) => {
        if (els.themePopover.hidden) return;
        if (!e.target.closest('.osf-theme-wrap')) {
          els.themePopover.hidden = true;
          els.btnThemeSwitch.setAttribute('aria-expanded', 'false');
        }
      });
    }
    document.getElementById('osfMobScoreBtn').onclick = () => {
      if (isFullCenterStep()) goStep('import', {page:'library'});
      else openMobileSheet('projects', true);
    };

    els.btnUndo.onclick = () => window.CommandHistory?.undo();
    els.btnRedo.onclick = () => window.CommandHistory?.redo();
    els.mobBtnUndo.onclick = () => window.CommandHistory?.undo();
    document.getElementById('osfMobSynthAudio')?.addEventListener('click', () => window.toggleStageSynthAudio?.());
    document.getElementById('osfMobVideoAudio')?.addEventListener('click', () => window.toggleStageVideoAudio?.());
    if (typeof window.syncStageAudioToggleUI === 'function') window.syncStageAudioToggleUI(getScore());
    if (window.CommandHistory) {
      window.CommandHistory.subscribe((st) => {
        els.btnUndo.disabled = !st.canUndo;
        els.btnRedo.disabled = !st.canRedo;
        els.mobBtnUndo.disabled = !st.canUndo;
        els.btnUndo.title = st.canUndo ? `撤销：${st.undoLabel} (Ctrl+Z)` : '撤销 (Ctrl+Z)';
        els.btnRedo.title = st.canRedo ? `重做：${st.redoLabel} (Ctrl+Y)` : '重做 (Ctrl+Y)';
      });
    }

    // Mobile 5-Step Nav
    els.mobileNav.addEventListener('click', (e) => {
      const b = e.target.closest('[data-mstep]');
      if (!b) return;
      const step = b.dataset.mstep;
      if (step === activeStep && (step === 'stage' || step === 'sync')) {
        openMobileSheet(step === 'sync' ? 'sync' : 'fx', true);
      } else {
        goStep(step);
      }
    });

    const foldBtn = document.getElementById('osfMobSheetFold');
    foldBtn.onclick = () => {
      mobileSheetFolded = !mobileSheetFolded;
      foldBtn.textContent = mobileSheetFolded ? '展开面板' : '收起透视';
      applyLayoutVisibility();
      triggerStageResize();
    };
    document.getElementById('osfMobSheetClose').onclick = () => {
      mobileSheetOpen = false;
      applyLayoutVisibility();
      triggerStageResize();
    };

    // Resizable Panes
    setupResizeHandle(leftSidebar.querySelector('.osf-resize-handle'), leftSidebar, 'left', 220, 340);
    setupResizeHandle(rightInspector.querySelector('.osf-resize-handle'), rightInspector, 'right', 280, 390);
    setupBottomResizeHandle(bottomDock.querySelector('.osf-resize-handle'), bottomDock);

    window.addEventListener('resize', () => {
      applyLayoutVisibility();
      triggerStageResize();
    });

    const btnAppMode = document.getElementById('osfBtnAppMode');
    if (btnAppMode) {
      btnAppMode.onclick = () => {
        if (!window.StageDirectEditor) return;
        const next = window.StageDirectEditor.getMode() === 'advanced' ? 'standard' : 'advanced';
        window.StageDirectEditor.setMode(next);
      };
    }
    const btnUiScale = document.getElementById('osfBtnUiScale');
    if (btnUiScale) {
      btnUiScale.onclick = (e) => {
        e.stopPropagation();
        window.StageDirectEditor?.openAppModePopover?.(btnUiScale);
      };
    }
    const btnExitLand = document.getElementById('osfBtnExitLandscape');
    if (btnExitLand) {
      btnExitLand.onclick = () => {
        window.StageDirectEditor?.syncForcedLandscapeState?.(false);
        if (typeof showToast === 'function') showToast('已退回正向竖屏渲染');
      };
    }
    if (els.lcdBpm) {
      els.lcdBpm.style.cursor = 'pointer';
      els.lcdBpm.title = '点击打开速度 BPM 与音视频自动测速面板';
      els.lcdBpm.onclick = (e) => {
        e.stopPropagation();
        window.OsfTempoSync?.openPopover?.(els.lcdBpm);
      };
    }
    if (els.mobTransportInfo) {
      els.mobTransportInfo.style.cursor = 'pointer';
      els.mobTransportInfo.title = '点击打开速度 BPM 与音视频自动测速面板';
      els.mobTransportInfo.onclick = (e) => {
        e.stopPropagation();
        window.OsfTempoSync?.openPopover?.(els.mobTransportInfo);
      };
    }
    const btnWelcomeGuide = document.getElementById('osfBtnWelcomeGuide');
    if (btnWelcomeGuide) {
      btnWelcomeGuide.onclick = () => window.StageDirectEditor?.openWelcomeModal?.(true);
    }

    // v27.0 Guided Flow: Land cleanly on Step 1 Import Hub + Boot Direct Canvas Editor & Universal Viewport Sync
    goStep('import');
    if (window.StageDirectEditor?.boot) {
      window.StageDirectEditor.boot();
    }
  }

  globalScope.WorkbenchShell = {
    install,
    refresh,
    refreshAll: refresh,
    getActiveStep: () => activeStep,
    goStep,
    onImportCompleted,
    switchMode,
    openInspectorTab,
    openMobileSheet,
    updateLcd,
    syncPlayButtons,
    toggleOverview,
    refreshStageCompareBar,
    applyStagePreviewBackdrop,
    getStagePreviewBg: () => stagePreviewBg,
    refreshAppearancePanels() {
      if (rightOpen) renderRightInspector();
      if (mobileSheetOpen) renderMobileSheet();
      window.StageDirectEditor?.renderDirectOverlay();
      if (state.videoStudioInitialized) renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    },
    isStageTransparentPreferred,
    syncStageToVideoBackdrop,
    syncFrameModeToExport,
    syncLabBetaUI,
    recognizeCurrentImage:()=>recognizeActiveImage(getScore()),
    promptEnableLabBeta,
    applyUiTheme,
    clearAppCacheOnly,
    closeSyncOverlayQuickBar() {
      if (syncQuickBarEl) syncQuickBarEl.hidden = true;
    },
    toggleSyncOverlayQuickBar(lastRect, focusEl = '') {
      const host = document.getElementById('vidPreviewOuter');
      const score = getScore();
      if (!host || !score || activeStep !== 'sync') return;
      if (!syncQuickBarEl || syncQuickBarEl.parentElement !== host) {
        syncQuickBarEl = document.createElement('div');
        syncQuickBarEl.id = 'osfSyncOverlayQuickBar';
        syncQuickBarEl.className = 'osf-sync-quickbar apple-glass';
        syncQuickBarEl.hidden = true;
        host.append(syncQuickBarEl);
        document.addEventListener('pointerdown', (ev) => {
          if (!syncQuickBarEl || syncQuickBarEl.hidden) return;
          if (syncQuickBarEl.contains(ev.target)) return;
          if (ev.target && ev.target.id === 'videoCompositeCanvas') return;
          syncQuickBarEl.hidden = true;
        });
      }
      if (!syncQuickBarEl.hidden && !focusEl) {
        syncQuickBarEl.hidden = true;
        return;
      }
      const cfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(score) : (score.motionConfig || {});
      const curSeg = ['1bar', '2bar', '4bar', 'row'].includes(cfg.segmentMode) ? cfg.segmentMode : 'row';
      const curFlow = cfg.flowMode || 'cursor';
      const curVoice = state?.voiceDisplayMode || 'merged';
      const curStyle = state?.vidOvBox?.style || 'pure-alpha';
      const lc = window.WindowController?.ensureLayoutConfig ? window.WindowController.ensureLayoutConfig(score) : (score.layoutConfig || {});
      const se = score.stageElements || (score.stageElements = {});
      if (!se.visibility || typeof se.visibility !== 'object') se.visibility = {};
      const vis = typeof getStageElementVisibility === 'function' ? getStageElementVisibility(score) : {};
      const isTitleOn = lc?.modules?.titleCaption?.explicit === true
        ? lc.modules.titleCaption.visible === true
        : Boolean(state?.overlayShowFlags?.songTitle);
      const isTempoOn = vis.showTempoTime !== false && (lc?.modules?.tempoTime ? lc.modules.tempoTime.visible !== false : true);
      const isChordOn = Boolean(state?.showChordDiagrams && !se.hideHeaderChords && vis.showChordDiagrams !== false && (lc?.modules?.chordHud ? lc.modules.chordHud.visible !== false : true));
      const mv = typeof MotionFxEngine !== 'undefined' ? MotionFxEngine.ensureScoreMetronomeVisual(score) : null;
      const isMetroOn = mv && typeof MotionFxEngine.resolveMetronomeLayers === 'function'
        ? Object.values(MotionFxEngine.resolveMetronomeLayers(mv)).some(Boolean)
        : Boolean(mv && mv.mode && mv.mode !== 'off');
      const isNeckOn = Boolean(state?.vidOvBox?.neck);
      const shownBpm = typeof formatBpmDisplay === 'function' ? formatBpmDisplay(score.editBpm || score.bpm || 96) : Math.round(score.bpm || 96);
      const tInfo = typeof BgmRuntime !== 'undefined' && BgmRuntime.getTempoComparison ? BgmRuntime.getTempoComparison(score) : null;
      const tCmp = tInfo ? (tInfo.hasSeparateEditBpm ? tInfo.editComparison : tInfo.comparison) : null;
      const safeTitleVal = String(score.title || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
      const placeTop = (state?.vidOvBox?.cy ?? 0.8) >= 0.48;
      syncQuickBarEl.classList.toggle('is-above', placeTop);
      syncQuickBarEl.classList.toggle('is-below', !placeTop);
      syncQuickBarEl.innerHTML = `
        <div class="osf-sqb-head">
          <span>${focusEl === 'metronome' ? '节拍器已选中 · 可直接拖动位置' : '叠谱与元素直编（与第 2/3 步同步）'}</span>
          <button type="button" class="osf-sqb-close" aria-label="关闭">×</button>
        </div>
        <div class="osf-sqb-row">
          <span class="osf-sqb-cap">元素</span>
          <button type="button" data-sqb-el="title" aria-pressed="${isTitleOn}">曲名</button>
          <button type="button" data-sqb-el="tempo" aria-pressed="${isTempoOn}">速度</button>
          <button type="button" data-sqb-el="chords" aria-pressed="${isChordOn}">和弦图</button>
          <button type="button" data-sqb-el="metronome" class="${focusEl === 'metronome' ? 'is-el-pulse' : ''}" aria-pressed="${isMetroOn}">节拍器</button>
          ${!score.matteOnly ? `<button type="button" data-sqb-el="neck" aria-pressed="${isNeckOn}">指板</button>` : ''}
        </div>
        <div class="osf-sqb-row osf-sqb-meta-edit">
          <span class="osf-sqb-cap">名称</span>
          <input type="text" id="osfSqbTitleInp" class="osf-sqb-input" value="${safeTitleVal}" placeholder="输入曲名（留空隐藏）">
          <button type="button" id="osfSqbBpmBtn" class="osf-sqb-bpm-btn ${tCmp?.status === 'mismatch' ? 'is-warn' : ''}" data-open-tempo="1">${shownBpm} BPM${tCmp?.status === 'mismatch' ? ` · 测${tCmp.normalizedBpm}` : ''}</button>
        </div>
        ${tCmp?.status === 'mismatch' && tCmp.normalizedBpm ? `
          <div class="osf-sqb-row">
            <span class="osf-sqb-cap">测速</span>
            <button type="button" id="osfSqbSyncBpm" aria-pressed="true">同步谱面至 ${tCmp.normalizedBpm} BPM</button>
            <button type="button" id="osfSqbSyncEdit">仅对轨 ${tCmp.speedRatio.toFixed(2)}×</button>
          </div>
        ` : ''}
        <div class="osf-sqb-row">
          <span class="osf-sqb-cap">声部</span>
          ${[['merged', '合并'], ['dual_row', '双行'], ['v1_only', '上行'], ['v2_only', '下行']].map(([k, l]) => `<button type="button" data-sqb-voice="${k}" aria-pressed="${curVoice === k}">${l}</button>`).join('')}
        </div>
        <div class="osf-sqb-row">
          <span class="osf-sqb-cap">密度</span>
          ${[['1bar', '1小节'], ['2bar', '2小节'], ['4bar', '4小节'], ['row', '整行']].map(([k, l]) => `<button type="button" data-sqb-seg="${k}" aria-pressed="${curSeg === k}">${l}</button>`).join('')}
        </div>
        <div class="osf-sqb-row">
          <span class="osf-sqb-cap">动效</span>
          ${[['cursor', '跟拍'], ['conveyor', '履带'], ['cinematic_dof', '聚焦'], ['beat_bounce', '弹跳']].map(([k, l]) => `<button type="button" data-sqb-flow="${k}" aria-pressed="${curFlow === k}">${l}</button>`).join('')}
        </div>
        <div class="osf-sqb-row">
          <span class="osf-sqb-cap">底板</span>
          ${[['pure-alpha', '纯透明'], ['frosted-light', '浅磨砂'], ['frosted-dark', '深磨砂']].map(([k, l]) => `<button type="button" data-sqb-bstyle="${k}" aria-pressed="${curStyle === k || (k === 'pure-alpha' && curStyle === 'pure-white')}">${l}</button>`).join('')}
        </div>
      `;
      const redrawSync = (keepFocus = '') => {
        if (!score.isPublicDemo && typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
        if (typeof saveClipPlacement === 'function') saveClipPlacement();
        if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
          renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
        }
        window.WindowController?.refresh?.();
        window.StageDirectEditor?.renderDirectOverlay?.();
        syncQuickBarEl.hidden = true;
        globalScope.WorkbenchShell.toggleSyncOverlayQuickBar(lastRect, keepFocus || 'keep');
      };
      syncQuickBarEl.querySelector('.osf-sqb-close').onclick = () => { syncQuickBarEl.hidden = true; };
      syncQuickBarEl.querySelectorAll('[data-sqb-el]').forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.sqbEl;
          if (k === 'title') {
            const next = !isTitleOn;
            if (next && !score.title) {
              score.title = '未命名曲谱';
              score.badge = '未命名曲谱';
              score.hasAuthoredTitle = true;
            }
            se.visibility.showTitle = next;
            if (lc?.modules?.titleCaption) { lc.modules.titleCaption.visible = next; lc.modules.titleCaption.explicit = true; }
            if (state.overlayShowFlags) state.overlayShowFlags.songTitle = next;
          } else if (k === 'tempo') {
            const next = !isTempoOn;
            se.visibility.showTempoTime = next;
            if (lc?.modules?.tempoTime) lc.modules.tempoTime.visible = next;
            if (state.overlayShowFlags) state.overlayShowFlags.tempoTime = next;
          } else if (k === 'chords') {
            const next = !isChordOn;
            state.showChordDiagrams = next;
            se.hideHeaderChords = !next;
            se.visibility.showChordDiagrams = next;
            if (lc?.modules?.chordHud) lc.modules.chordHud.visible = next;
            if (state.overlayShowFlags) state.overlayShowFlags.chordDiagrams = next;
          } else if (k === 'metronome' && typeof MotionFxEngine !== 'undefined') {
            if (MotionFxEngine.setMetronomePresetMode) MotionFxEngine.setMetronomePresetMode(score, isMetroOn ? 'off' : 'both');
            else if (mv) mv.mode = isMetroOn ? 'off' : 'both';
            if (lc?.modules?.metronome) lc.modules.metronome.visible = !isMetroOn;
          } else if (k === 'neck') {
            const next = !isNeckOn;
            state.vidOvBox.neck = next;
            state.showFretboard = next;
            if (lc?.modules?.fretboard) lc.modules.fretboard.visible = next;
            const chk = document.getElementById('clipNeck');
            if (chk) chk.checked = next;
          }
          redrawSync(k === 'metronome' ? 'metronome' : '');
        };
      });
      const sqbTitle = syncQuickBarEl.querySelector('#osfSqbTitleInp');
      if (sqbTitle) {
        sqbTitle.onchange = () => {
          const v = sqbTitle.value.trim();
          if (!v) {
            score.title = '';
            score.badge = '未命名曲谱';
            score.hasAuthoredTitle = false;
            se.visibility.showTitle = false;
            if (lc?.modules?.titleCaption) { lc.modules.titleCaption.visible = false; lc.modules.titleCaption.explicit = true; }
            if (state.overlayShowFlags) state.overlayShowFlags.songTitle = false;
          } else {
            score.title = v;
            score.badge = v;
            score.hasAuthoredTitle = true;
            se.visibility.showTitle = true;
            if (lc?.modules?.titleCaption) { lc.modules.titleCaption.visible = true; lc.modules.titleCaption.explicit = true; }
            if (state.overlayShowFlags) state.overlayShowFlags.songTitle = true;
          }
          updateLcd(score, state.currentTimeSec || 0);
          redrawSync();
        };
      }
      syncQuickBarEl.querySelector('#osfSqbBpmBtn')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        window.OsfTempoSync?.openPopover?.(ev.currentTarget);
      });
      syncQuickBarEl.querySelector('#osfSqbSyncBpm')?.addEventListener('click', () => {
        if (typeof applyUnifiedScoreBpm === 'function') applyUnifiedScoreBpm(tCmp.normalizedBpm, `已同步谱面速度至 ${tCmp.normalizedBpm} BPM`);
        redrawSync();
      });
      syncQuickBarEl.querySelector('#osfSqbSyncEdit')?.addEventListener('click', () => {
        if (typeof applyVideoSyncEditBpm === 'function') applyVideoSyncEditBpm(tCmp.normalizedBpm, `已启用对轨变速 ${tCmp.normalizedBpm} BPM`);
        redrawSync();
      });
      syncQuickBarEl.querySelectorAll('[data-sqb-bstyle]').forEach((b) => {
        b.onclick = () => {
          const st = b.dataset.sqbBstyle;
          state.vidOvBox.style = st;
          state.vidOvBox.alpha = st === 'pure-alpha' ? 0 : (state.vidOvBox.alpha > 0.05 ? state.vidOvBox.alpha : 0.82);
          redrawSync();
        };
      });
      syncQuickBarEl.querySelectorAll('[data-sqb-voice]').forEach((b) => {
        b.onclick = () => {
          const md = b.dataset.sqbVoice;
          state.voiceDisplayMode = md;
          if (typeof ensureVoiceSplitConfig === 'function') {
            const vs = ensureVoiceSplitConfig(score);
            vs.enabled = md === 'dual_row';
            if (md === 'dual_row') vs.layout = 'dual_row';
          }
          if (typeof syncScoreActiveVoiceEvents === 'function') syncScoreActiveVoiceEvents(score);
          redrawSync();
        };
      });
      syncQuickBarEl.querySelectorAll('[data-sqb-seg]').forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.sqbSeg;
          cfg.segmentMode = k;
          state.barsPerRowMode = (k === '1bar' || k === '2bar') ? k : 'auto';
          redrawSync();
        };
      });
      syncQuickBarEl.querySelectorAll('[data-sqb-flow]').forEach((b) => {
        b.onclick = () => {
          cfg.flowMode = b.dataset.sqbFlow;
          redrawSync();
        };
      });
      syncQuickBarEl.hidden = false;
    }
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(install, 0));
    } else {
      setTimeout(install, 0);
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
