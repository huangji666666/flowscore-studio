// OpenScoreFlow v26.0 Guided Workflow Pages:
// Step 1 Import Hub (Parallel Score + Video/BGM Intake + History + Prefs Reuse)
// Step 2 Confirmation Canvas (Interactive Barlines, Free-Drag Chord Crops, Smart BPM/Meta, Collapsed Lab OMR)
// Step 3/4 Motion FX, Barline Cut/Blur, Cropped Chord Window & Graphical Metronome Inspector

(function initWorkflowPages(globalScope) {
  const PREFS_KEY = 'osf_workflow_prefs_v26';

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function svgIcon(pathHtml, cls = 'osf-ic') {
    return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${pathHtml}</svg>`;
  }

  const W_ICONS = {
    upload: '<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
    video: '<rect x="2" y="5" width="15" height="14" rx="2"/><path d="m17 10 5-3v10l-5-3z"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
    bars: '<line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><line x1="10" y1="4" x2="10" y2="20" stroke-width="2.2"/><line x1="16" y1="4" x2="16" y2="20" stroke-width="2.2"/>',
    spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    fast: '<polygon points="13 19 22 12 13 5 13 19"/><polygon points="2 19 11 12 2 5 2 19"/>'
  };

  // -------- Persistent Workflow Preferences (Reuse Across Sessions) --------
  const WorkflowPrefs = {
    load() {
      try {
        const raw = localStorage.getItem(PREFS_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (_) {
        return null;
      }
    },
    save(patch) {
      const cur = this.load() || {};
      const next = Object.assign({}, cur, patch, { updatedAt: Date.now() });
      try {
        localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      } catch (_) {}
      return next;
    },
    hasSavedPrefs() {
      const p = this.load();
      return Boolean(p && p.updatedAt);
    },
    getLabAutoOcr() {
      const p = this.load();
      return Boolean(p && p.labAutoOcr);
    },
    setLabAutoOcr(flag) {
      return this.save({ labAutoOcr: Boolean(flag) });
    },
    getLabBetaEnabled() {
      const p = this.load();
      return Boolean(p && p.labBetaEnabled);
    },
    setLabBetaEnabled(flag) {
      const res = this.save({ labBetaEnabled: Boolean(flag) });
      if (typeof window !== 'undefined' && window.WorkbenchShell?.syncLabBetaUI) {
        window.WorkbenchShell.syncLabBetaUI();
      }
      return res;
    },
    saveFromScore(score) {
      if (!score) return;
      const mc = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(score) : score.motionConfig;
      const mv = typeof ensureScoreMetronomeVisual === 'function' ? ensureScoreMetronomeVisual(score) : score.metronomeVisual;
      const dv = typeof ensureScoreDrumVisual === 'function' ? ensureScoreDrumVisual(score) : score.drumVisual;
      const matteSrc = typeof getEffectivePageMatte === 'function'
        ? getEffectivePageMatte(score, 0)
        : (score.matteConfig?.defaultConfig || score.matteConfig || null);
      const matte = matteSrc ? {
        preset: matteSrc.preset,
        enhanceMode: matteSrc.enhanceMode,
        cleanStrength: matteSrc.cleanStrength,
        watermarkCut: matteSrc.watermarkCut,
        removeColorStamps: matteSrc.removeColorStamps,
        stampSensitivity: matteSrc.stampSensitivity,
        strokeBoost: matteSrc.strokeBoost,
        unsharpAmount: matteSrc.unsharpAmount,
        shadowLift: matteSrc.shadowLift,
        morphBoost: matteSrc.morphBoost,
        cleanEdges: matteSrc.cleanEdges,
        inkMode: matteSrc.inkMode,
        inkColor: matteSrc.inkColor,
        haloWidth: matteSrc.haloWidth,
        haloColor: matteSrc.haloColor,
        haloOpacity: matteSrc.haloOpacity
      } : null;
      const ovBox = (typeof state !== 'undefined' && state.vidOvBox) ? {
        style: state.vidOvBox.style,
        alpha: state.vidOvBox.alpha,
        scoreOpacity: state.vidOvBox.scoreOpacity,
        scale: state.vidOvBox.scale,
        cx: state.vidOvBox.cx,
        cy: state.vidOvBox.cy,
        widthPct: state.vidOvBox.widthPct,
        heightPct: state.vidOvBox.heightPct,
        fadeIn: state.vidOvBox.fadeIn,
        fadeOut: state.vidOvBox.fadeOut,
        background: state.vidOvBox.background,
        alphaPlate: state.vidOvBox.alphaPlate,
        neck: state.vidOvBox.neck
      } : null;
      this.save({
        motionConfig: mc ? Object.assign({}, mc) : undefined,
        metronomeVisual: mv ? Object.assign({}, mv) : undefined,
        drumVisual: dv ? Object.assign({}, dv) : undefined,
        chordCropMode: (Array.isArray(score.chordCrops) && score.chordCrops.length > 0)
          ? (score.chordCropMode || 'off')
          : (score.chordCropMode && score.chordCropMode !== 'off' ? score.chordCropMode : undefined),
        chordCropExplicitOff: Boolean(Array.isArray(score.chordCrops) && score.chordCrops.length > 0 && score.chordCropMode === 'off'),
        chordCropHeightPct: Number(score.chordCropHeightPct) || 24,
        chordCropStripHide: score.chordCropStripHide !== false,
        matteConfig: matte || undefined,
        vidOvBox: ovBox || undefined
      });
    },
    applyToScore(score) {
      if (!score) return;
      const p = this.load();
      if (!p) return;
      if (p.motionConfig && typeof ensureScoreMotionConfig === 'function') {
        score.motionConfig = Object.assign(ensureScoreMotionConfig(score), p.motionConfig);
      }
      if (p.metronomeVisual && typeof ensureScoreMetronomeVisual === 'function') {
        score.metronomeVisual = Object.assign(ensureScoreMetronomeVisual(score), p.metronomeVisual);
      }
      if (p.drumVisual && typeof ensureScoreDrumVisual === 'function') {
        score.drumVisual = Object.assign(ensureScoreDrumVisual(score), p.drumVisual);
      }
      const hasCrops = Array.isArray(score.chordCrops) && score.chordCrops.length > 0;
      if (p.chordCropMode && (p.chordCropMode !== 'off' || p.chordCropExplicitOff || !hasCrops)) {
        score.chordCropMode = p.chordCropMode;
      } else if (hasCrops && (!score.chordCropMode || score.chordCropMode === 'off')) {
        score.chordCropMode = 'pinned_header';
      }
      if (Number.isFinite(Number(p.chordCropHeightPct))) score.chordCropHeightPct = Number(p.chordCropHeightPct);
      if (typeof p.chordCropStripHide === 'boolean') score.chordCropStripHide = p.chordCropStripHide;
      if (p.matteConfig && typeof ensureScoreMatteConfig === 'function') {
        const mc = ensureScoreMatteConfig(score);
        const cleanPatch = {};
        for (const [k, v] of Object.entries(p.matteConfig)) {
          if (v !== undefined) cleanPatch[k] = v;
        }
        if (mc && mc.defaultConfig && typeof mc.defaultConfig === 'object') {
          Object.assign(mc.defaultConfig, cleanPatch);
        } else if (mc) {
          Object.assign(mc, cleanPatch);
        }
      }
      if (p.vidOvBox && typeof state !== 'undefined' && state.vidOvBox) {
        for (const [k, v] of Object.entries(p.vidOvBox)) {
          if (v !== undefined) state.vidOvBox[k] = v;
        }
      }
    }
  };

  function getScore() {
    return typeof getActiveScore === 'function' ? getActiveScore() : null;
  }

  function redrawLivePreview(score) {
    if (typeof syncTransportUI === 'function') syncTransportUI();
    if (typeof state !== 'undefined' && state.activeWorkspace === 'videostudio' && typeof renderVideoCompositeFrame === 'function') {
      const t = typeof getVideoStudioCurrentTime === 'function' ? getVideoStudioCurrentTime() : 0;
      renderVideoCompositeFrame(t, false);
    }
    if (score && typeof persistScoreToBrowserCache === 'function') {
      persistScoreToBrowserCache(score);
    }
  }

  // =========================================================================
  // STEP 1: IMPORT LANDING PAGE (Parallel Score + Video/BGM + History)
  // =========================================================================
  function ensureParallelVideoAudioInput() {
    let inp = document.getElementById('fileInputParallelMedia');
    if (!inp) {
      inp = document.createElement('input');
      inp.type = 'file';
      inp.id = 'fileInputParallelMedia';
      inp.multiple = true;
      inp.className = 'hidden';
      inp.addEventListener('change', (e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (!files.length) return;
        if (typeof handleUserImportedFiles === 'function') handleUserImportedFiles(files);
      });
      document.body.appendChild(inp);
    }
    return inp;
  }

  function renderImportStep(container) {
    if (!container) return;
    const active = getScore();
    const hasVideo = Boolean(typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K);
    const hasBgm = Boolean(active && typeof BgmRuntime !== 'undefined' && BgmRuntime.buffers.has(active.id));
    const labOn = WorkflowPrefs.getLabBetaEnabled();
    const showAnalysis = Boolean(active && (!active.isPublicDemo || active._justImported || hasVideo || hasBgm));

    container.replaceChildren();
    const wrap = document.createElement('div');
    wrap.className = 'osf-step-page osf-import-v28';

    const routeText = !active
      ? ''
      : (active.matteOnly
          ? (hasVideo ? '透明谱抠图 + 实拍视频同步' : '原谱自动透明抠图')
          : (hasVideo ? '开源数字谱 + 实拍视频同步' : (active.pageDataUrls?.length ? '实验性 Beta 已转开源数字谱' : '原生数字曲谱直读')));
    const defaultFrameLabel = hasVideo ? '贴合原片画幅' : '仅有谱面（默认透明条）';
    const thumbUrl = (active && Array.isArray(active.pageDataUrls) && active.pageDataUrls[0]) ? active.pageDataUrls[0] : '';
    const gpCompat = (active && !active.matteOnly && window.ScoreExporter?.getGpCompatSummary)
      ? window.ScoreExporter.getGpCompatSummary(active).summary
      : '';

    wrap.innerHTML = `
      <div class="osf-import-v28-card">
        <div class="osf-import-v28-head">
          <h1>导入曲谱或实拍视频</h1>
          <p>拖入图片或 PDF 自动完成透明抠图与小节切分，同时拖入实拍视频即进入同步编辑，导入 GP / MusicXML / MIDI 直接保留原生数字谱轨。</p>
        </div>

        <div class="osf-dropzone osf-dropzone-v28" id="osfMainDropzone" role="button" tabindex="0" aria-label="拖入或点击选择曲谱与视频文件">
          <div class="osf-dropzone-icon">${svgIcon(W_ICONS.upload)}</div>
          <div class="osf-dropzone-title">拖入曲谱图片、PDF、GP 文件，或搭配实拍视频一起导入</div>
          <div class="osf-dropzone-desc">PNG / JPG / WEBP / PDF · GP3–GP8 / GPX / MusicXML / MIDI · MP4 / MOV / WebM / BGM</div>
          <div class="osf-dropzone-actions">
            <button type="button" class="osf-btn-primary osf-dz-pick-all">选择曲谱或视频文件</button>
            <button type="button" class="osf-dz-pick-video">${hasVideo ? '更换实拍视频' : '附带实拍视频'}</button>
            <button type="button" class="osf-dz-pick-bgm">${hasBgm ? '更换伴奏音频' : '附带伴奏 BGM'}</button>
          </div>
        </div>

        ${showAnalysis && active ? `
          <div class="osf-analysis-card" id="osfImportAnalysisCard">
            <div class="osf-analysis-main">
              ${thumbUrl ? `<img class="osf-analysis-thumb" src="${thumbUrl}" alt="导入谱面缩略图">` : `<div class="osf-analysis-badge-box">${svgIcon(W_ICONS.music)}</div>`}
              <div class="osf-analysis-info">
                <div class="osf-analysis-top">
                  <strong>${escHtml(active.title || '已导入曲谱')}</strong>
                  <span class="osf-analysis-pill">${escHtml(routeText)}</span>
                </div>
                <div class="osf-analysis-metrics">
                  <span>${active.measures?.length || 0} 小节</span>
                  <span>${Math.round(active.bpm || 96)} BPM</span>
                  <span>${active.beatsPerBar || 4}/${active.beatUnit || 4} 拍</span>
                  <span>默认画幅 ${escHtml(defaultFrameLabel)}</span>
                  ${hasVideo ? `<span>视频 ${escHtml(state.loadedVideoName || '已就绪')}</span>` : ''}
                  ${gpCompat ? `<span>${escHtml(gpCompat)}</span>` : ''}
                </div>
              </div>
            </div>
            <div class="osf-analysis-cta-row">
              ${active.matteOnly && active.pageDataUrls?.length ? `
                <button type="button" class="osf-btn-beta-soft" id="osfImpConvertGp">切换到内置开源识谱算法 (Beta)</button>
              ` : ''}
              ${active.betaAlgoActive && active.pageDataUrls?.length && !active.matteOnly ? `
                <span class="osf-beta-active-pill" id="osfImpBetaActiveBadge">已切换至内置开源识谱算法 · 开源矢量重绘与合成器播放已就绪</span>
                <button type="button" class="osf-mini-btn" id="osfImpBackToMatte">切回原图抠图</button>
              ` : ''}
              <button type="button" class="osf-btn-confirm-big" id="osfImportConfirmNext">确认，进入画幅与比例 →</button>
            </div>
          </div>
        ` : ''}

        <div class="osf-beta-bar-v28 ${labOn ? 'is-on' : ''}">
          <div class="osf-beta-bar-text">
            <div class="osf-beta-bar-title">
              <span>实验性功能</span>
              <span class="osf-beta-tag">Beta</span>
            </div>
            <p>开启后支持将图片谱转为开源数字谱（GP / MusicXML / MIDI），并解锁专属器乐动态舞台与粒子特效。纯图片识别精准度受清晰度影响，建议转谱后按需校对。</p>
          </div>
          <label class="osf-switch-pill" aria-label="开启实验性功能 Beta">
            <input type="checkbox" id="osfImportBetaSwitch" ${labOn ? 'checked' : ''}>
            <span>${labOn ? 'Beta 已开启' : '开启 Beta'}</span>
          </label>
        </div>

        ${(typeof BUILTIN_DEMO_PACK !== 'undefined' && Array.isArray(BUILTIN_DEMO_PACK) && BUILTIN_DEMO_PACK.length) ? `
          <div class="osf-demo-test-strip">
            <span class="osf-demo-test-label">内置无版权示范谱</span>
            <div class="osf-demo-test-pills">
              ${BUILTIN_DEMO_PACK.map((d) => `
                <button type="button" class="osf-demo-test-btn ${active && active.id === d.id && showAnalysis ? 'is-active' : ''}" data-demoid="${escHtml(d.id)}">${escHtml(d.badge || d.title || '示范谱')}</button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${(typeof state !== 'undefined' && Array.isArray(state.cachedVault) && state.cachedVault.length > 0) ? `
          <div class="osf-demo-test-strip osf-local-vault-strip" id="osfImportLocalVaultStrip">
            <span class="osf-demo-test-label">本地导入缓存（仅存本机浏览器）</span>
            <div class="osf-demo-test-pills">
              ${state.cachedVault.map((it) => `
                <span class="osf-local-vault-chip ${active && active.id === it.id && showAnalysis ? 'is-active' : ''}">
                  <button type="button" class="osf-local-vault-open" data-localid="${escHtml(it.id)}">${escHtml(it.badge || it.title || '本地曲谱')}</button>
                  <button type="button" class="osf-local-vault-del" data-localdel="${escHtml(it.id)}" title="从此浏览器移除" aria-label="移除本地缓存">×</button>
                </span>
              `).join('')}
              <button type="button" class="osf-local-vault-clear" id="osfImportClearVault">清空本地缓存</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    const dz = wrap.querySelector('#osfMainDropzone');
    const triggerMultiPick = () => ensureParallelVideoAudioInput().click();
    dz.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      triggerMultiPick();
    });
    dz.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerMultiPick();
      }
    });
    dz.addEventListener('dragover', (e) => {
      e.preventDefault();
      dz.classList.add('is-dragover');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('is-dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('is-dragover');
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length && typeof handleUserImportedFiles === 'function') {
        handleUserImportedFiles(files);
      }
    });

    wrap.querySelector('.osf-dz-pick-all').onclick = triggerMultiPick;
    wrap.querySelector('.osf-dz-pick-video').onclick = () => document.getElementById('fileInputLocalVideo')?.click();
    wrap.querySelector('.osf-dz-pick-bgm').onclick = () => window.TimelineDock?.importBgm?.();

    const confirmNextBtn = wrap.querySelector('#osfImportConfirmNext');
    if (confirmNextBtn) {
      confirmNextBtn.onclick = () => {
        window.WorkbenchShell?.goStep?.('confirm', { mode: 'frame' });
      };
    }

    const convertGpBtn = wrap.querySelector('#osfImpConvertGp');
    if (convertGpBtn && active) {
      convertGpBtn.onclick = async () => {
        if (typeof switchRasterView !== 'function') return;
        if (!WorkflowPrefs.getLabBetaEnabled()) {
          WorkflowPrefs.setLabBetaEnabled(true);
          window.WorkbenchShell?.syncLabBetaUI?.(false);
        }
        convertGpBtn.disabled = true;
        convertGpBtn.textContent = '正在运行内置开源识谱算法…';
        try {
          await switchRasterView(active, 'both');
          renderImportStep(container);
          showToast?.('已切换至内置开源识谱算法：支持开源类 GP 播放、乐器谱型转换与导出 GP / MusicXML / MIDI');
        } catch (err) {
          showToast?.(`识谱切换失败：${err.message || ''}`);
          renderImportStep(container);
        }
      };
    }
    const backToMatteBtn = wrap.querySelector('#osfImpBackToMatte');
    if (backToMatteBtn && active) {
      backToMatteBtn.onclick = () => {
        active.matteOnly = true;
        active.betaAlgoActive = false;
        if (typeof state !== 'undefined') {
          const pm0 = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(active, 0) : null;
          const rawKey = pm0?.inkMode === 'white' ? 'raw_alpha_white' : 'raw_alpha_dark';
          state.renderSource = rawKey;
          active.designSource = rawKey;
          active.designOverlay = 'orig_alpha';
          state.vidOverlayKind = 'orig_alpha';
        }
        if (typeof syncTransportUI === 'function') syncTransportUI();
        if (typeof persistScoreToBrowserCache === 'function' && !active.isPublicDemo) persistScoreToBrowserCache(active);
        renderImportStep(container);
        showToast?.('已切回透明原图抠图模式');
      };
    }

    for (const dBtn of wrap.querySelectorAll('[data-demoid]')) {
      dBtn.onclick = async () => {
        const targetId = dBtn.dataset.demoid;
        if (typeof selectScoreById === 'function') await selectScoreById(targetId);
        const cur = getScore();
        if (cur) {
          cur._justImported = true;
          if (!cur.frameSetup) cur.frameSetup = { mode: hasVideo ? 'native_vid' : 'score_only' };
        }
        if (typeof state !== 'undefined' && !hasVideo) {
          state.vidAspectMode = 'score_only';
        }
        renderImportStep(container);
      };
    }

    for (const lBtn of wrap.querySelectorAll('[data-localid]')) {
      lBtn.onclick = async () => {
        const targetId = lBtn.dataset.localid;
        if (typeof selectScoreById === 'function') await selectScoreById(targetId);
        const cur = getScore();
        if (cur) {
          cur._justImported = true;
          if (!cur.frameSetup) cur.frameSetup = { mode: hasVideo ? 'native_vid' : 'score_only' };
        }
        renderImportStep(container);
      };
    }
    for (const delBtn of wrap.querySelectorAll('[data-localdel]')) {
      delBtn.onclick = async (e) => {
        e.stopPropagation();
        const sid = delBtn.dataset.localdel;
        if (typeof state !== 'undefined' && Array.isArray(state.cachedVault)) {
          state.cachedVault = state.cachedVault.filter((x) => x.id !== sid);
        }
        if (typeof loadedPageImagesMap !== 'undefined') loadedPageImagesMap.delete(sid);
        if (typeof deleteScoreFromBrowserCache === 'function') await deleteScoreFromBrowserCache(sid);
        if (typeof state !== 'undefined' && state.activeScoreId === sid && typeof selectScoreById === 'function') {
          await selectScoreById('public_domain_romance');
        }
        if (typeof renderVaultBar === 'function') renderVaultBar();
        renderImportStep(container);
        showToast?.('已从本机浏览器缓存移除该曲谱');
      };
    }
    const clrVaultBtn = wrap.querySelector('#osfImportClearVault');
    if (clrVaultBtn) {
      clrVaultBtn.onclick = async () => {
        if (typeof clearAllBrowserCacheVault === 'function') await clearAllBrowserCacheVault();
        renderImportStep(container);
        showToast?.('已清空本机浏览器导入缓存');
      };
    }

    const betaSw = wrap.querySelector('#osfImportBetaSwitch');
    if (betaSw) {
      betaSw.onchange = () => {
        const nextOn = betaSw.checked;
        WorkflowPrefs.setLabBetaEnabled(nextOn);
        WorkflowPrefs.setLabAutoOcr(nextOn);
        renderImportStep(container);
        if (typeof showToast === 'function') {
          showToast(nextOn ? '已开启实验性功能 (Beta)，解锁图片谱转 GP 与高阶动态舞台' : '已关闭实验性功能 (Beta)');
        }
      };
    }

    container.append(wrap);
  }

  // =========================================================================
  // STEP 2: FRAME & RATIO STUDIO + COLLAPSED BPM/BARLINE/CHORD MICRO-TUNE
  // =========================================================================
  let confirmViewMode = 'frame'; // 'frame' | 'calibrate'
  let confirmPageIdx = 0;
  let confirmTool = 'barlines'; // 'barlines' | 'chords'
  let confirmSensitivity = 0.55;
  let confirmTapTracker = null;
  let microTuneOpen = false;

  function renumberScoreMeasures(score) {
    if (!score || !Array.isArray(score.measures)) return;
    score.measures.sort((a, b) => {
      const pa = a.origBox?.pageIdx || 0;
      const pb = b.origBox?.pageIdx || 0;
      if (pa !== pb) return pa - pb;
      if ((a.row || 0) !== (b.row || 0)) return (a.row || 0) - (b.row || 0);
      return (a.origBox?.x0 || 0) - (b.origBox?.x0 || 0);
    });
    score.measures.forEach((m, idx) => {
      m.bar = idx + 1;
      m.isFinalBar = idx === score.measures.length - 1;
    });
  }

  let confirmZoom = 1.0;

  function parseAspectRatioValue(mode, hasVideo) {
    if (mode === 'native_vid' && hasVideo && state?.vidElement?.videoWidth && state?.vidElement?.videoHeight) {
      return state.vidElement.videoWidth / Math.max(1, state.vidElement.videoHeight);
    }
    if (mode === 'score_only') {
      const activeSc = typeof getActiveScore === 'function' ? getActiveScore() : null;
      if (typeof computeScoreOptimalAspect === 'function') {
        return computeScoreOptimalAspect(activeSc);
      }
      const hlp = typeof window !== 'undefined' ? window.ScoreSplitHelper : null;
      if (typeof hlp?.computeScoreOptimalAspect === 'function') {
        return hlp.computeScoreOptimalAspect(activeSc);
      }
      const fs = activeSc?.frameSetup;
      if (fs && fs.ratioMode === 'custom' && Number(fs.customAspect) > 0.4) {
        return Math.max(0.65, Math.min(5.2, Number(fs.customAspect)));
      }
      const box = state?.vidOvBox || {};
      const wPct = Math.max(25, Math.min(100, Number(box.widthPct) || 96));
      const hPct = Math.max(14, Math.min(85, Number(box.heightPct) || 34));
      return Math.max(1.5, Math.min(4.6, (16 / 9) * (wPct / hPct) * 0.52));
    }
    const p = String(mode || '16:9').split(':').map(Number);
    if (p.length === 2 && p[0] > 0 && p[1] > 0) return p[0] / p[1];
    return 16 / 9;
  }

  function renderFrameSetupStep(container, score) {
    const hasVideo = Boolean(typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K);
    const hasPages = Array.isArray(score.pageDataUrls) && score.pageDataUrls.length > 0;
    const tracks = Array.isArray(score.tracks) ? score.tracks : [];
    if (!score.confirmMeta || typeof score.confirmMeta !== 'object') {
      score.confirmMeta = { bpmSource: 'manual', scoreType: 'auto', confirmed: false };
    }
    if (!score.frameSetup || typeof score.frameSetup !== 'object') {
      score.frameSetup = { mode: hasVideo ? 'native_vid' : 'score_only' };
    }
    if (score.frameSetup.ratioMode !== 'custom') {
      score.frameSetup.ratioMode = 'auto';
    }
    const activeMode = score.frameSetup.mode || (hasVideo ? 'native_vid' : 'score_only');
    if (typeof state !== 'undefined') {
      state.vidAspectMode = activeMode;
    }
    const box = (typeof state !== 'undefined' && state.vidOvBox) ? state.vidOvBox : { cx: 0.5, cy: 0.80, widthPct: 94, heightPct: 26, scale: 1.0, scoreOpacity: 1.0 };
    const timeSigStr = `${score.beatsPerBar || 4}/${score.beatUnit || 4}`;
    const labOn = WorkflowPrefs.getLabBetaEnabled();
    const isScoreOnly = activeMode === 'score_only';
    const splitHlp = (typeof window !== 'undefined' && window.ScoreSplitHelper) ? window.ScoreSplitHelper : null;
    const canSplit = Boolean(!score.matteOnly && !score.onlyDrums && splitHlp);
    const splitInfo = canSplit ? splitHlp.getScoreSplitSources(score) : null;
    const vsCfg = canSplit ? splitHlp.ensureVoiceSplitConfig(score) : null;
    const splitActive = canSplit ? splitHlp.isParallelSplitActive(score) : false;
    const splitStaffModes = splitHlp?.SPLIT_STAFF_MODES || [
      { id: 'follow', label: '跟随全局' },
      { id: 'both', label: '五线+六线' },
      { id: 'tab', label: '仅六线谱' },
      { id: 'standard', label: '仅五线谱' },
      { id: 'jianpu', label: '仅简谱' },
      { id: 'tab_jianpu', label: '六线+简谱' },
      { id: 'std_jianpu', label: '五线+简谱' },
      { id: 'all3', label: '三谱同显' }
    ];
    const staffShortLabel = (md) => ({
      both: '五+六',
      tab: '仅六线',
      standard: '仅五线',
      jianpu: '仅简谱',
      tab_jianpu: '六+简',
      std_jianpu: '五+简',
      all3: '三谱同显'
    }[md] || '五+六');
    const getFreeRatioStats = () => {
      const ratio = parseAspectRatioValue('score_only', hasVideo);
      const baseH = Number(typeof state !== 'undefined' ? state.exportRes : 1080) || 1080;
      const estW = Math.round((baseH * (16 / 9)) / 2) * 2;
      const estH = Math.max(240, Math.round((estW / Math.max(0.65, ratio)) / 2) * 2);
      return { ratio, estW, estH };
    };
    const ratioMode = score.frameSetup.ratioMode || 'auto';
    const freeStats = getFreeRatioStats();
    if (!(Number(score.frameSetup.customAspect) > 0.4)) {
      score.frameSetup.customAspect = +Math.max(0.80, Math.min(4.50, freeStats.ratio)).toFixed(2);
    }
    const detectedVoiceHint = splitInfo
      ? (splitInfo.trackCount >= 2
          ? `已检出 ${splitInfo.trackCount} 轨`
          : (splitInfo.voiceCount >= 2 ? `已检出 ${splitInfo.voiceCount} 声部` : '支持高低音拆分'))
      : '';

    const aspectOptions = [
      { id: 'score_only', label: '仅有谱面' },
      { id: 'native_vid', label: hasVideo ? '贴合原片' : '贴合原片(传视频)' },
      { id: '16:9', label: '16:9 横屏' },
      { id: '9:16', label: '9:16 竖屏' },
      { id: '4:3', label: '4:3 传统' },
      { id: '3:4', label: '3:4 小红书' },
      { id: '1:1', label: '1:1 方屏' },
      { id: '21:9', label: '21:9 电影' }
    ];
    const scoreTypes = [
      { id: 'fingerstyle', label: '吉他指弹' },
      { id: 'strum_chord', label: '弹唱和弦谱' },
      { id: 'dual_5_6', label: '五线+六线' },
      { id: 'piano', label: '钢琴谱' },
      { id: 'drum', label: '架子鼓谱' },
      { id: 'jianpu', label: '简谱/通用' }
    ];

    container.replaceChildren();
    const root = document.createElement('div');
    root.className = 'osf-step-page osf-frame-studio-page';
    let selectedFrameEl = score._lastFrameSelectedEl || null; // null | 'title' | 'tempo' | 'chords' | 'metronome' | 'fretboard' | 'score'
    const frameElHits = {};
    const ensureSe = () => {
      if (!score.stageElements || typeof score.stageElements !== 'object') score.stageElements = {};
      if (!score.stageElements.visibility || typeof score.stageElements.visibility !== 'object') score.stageElements.visibility = {};
      if (!Number.isFinite(Number(score.stageElements.titleOffsetX))) score.stageElements.titleOffsetX = 0;
      if (!Number.isFinite(Number(score.stageElements.titleOffsetY))) score.stageElements.titleOffsetY = 0;
      if (!Number.isFinite(Number(score.stageElements.titleOpacity))) score.stageElements.titleOpacity = 1;
      if (!Number.isFinite(Number(score.stageElements.chordOffsetX))) score.stageElements.chordOffsetX = 0;
      if (!Number.isFinite(Number(score.stageElements.chordOffsetY))) score.stageElements.chordOffsetY = 0;
      if (!Number.isFinite(Number(score.stageElements.chordScale))) score.stageElements.chordScale = 1;
      if (!Number.isFinite(Number(score.stageElements.chordOpacity))) score.stageElements.chordOpacity = 1;
      if (!Number.isFinite(Number(score.stageElements.fretScale))) score.stageElements.fretScale = 1;
      if (!Number.isFinite(Number(score.stageElements.fretOpacity))) score.stageElements.fretOpacity = 1;
      return score.stageElements;
    };
    const getElStates = () => {
      const se = ensureSe();
      const vis = typeof getStageElementVisibility === 'function' ? getStageElementVisibility(score) : {};
      const isDrum = Boolean(score.onlyDrums || score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit');
      const chordOn = score.matteOnly
        ? Boolean(score.chordCropMode && score.chordCropMode !== 'off' && score.chordCrops?.length)
        : Boolean(state?.showChordDiagrams && !se.hideHeaderChords && vis.showChordDiagrams !== false);
      const mv = (typeof MotionFxEngine !== 'undefined' && MotionFxEngine.ensureScoreMetronomeVisual)
        ? MotionFxEngine.ensureScoreMetronomeVisual(score)
        : { mode: 'off', corner: 'top-right', scale: 1, opacity: 0.92, offsetX: 0, offsetY: 0 };
      const mvLayers = (typeof MotionFxEngine !== 'undefined' && MotionFxEngine.resolveMetronomeLayers)
        ? MotionFxEngine.resolveMetronomeLayers(mv)
        : { barlineFlash: mv.mode !== 'off', playheadFlash: false, cornerDots: false, pendulum: false, conducting: false };
      const metroOn = Boolean(mvLayers.barlineFlash || mvLayers.playheadFlash || mvLayers.cornerDots || mvLayers.pendulum || mvLayers.conducting);
      const fretOn = Boolean(!score.matteOnly && !isDrum && state?.showFretboard && !se.fretMinimized);
      const titleOn = Boolean(vis.showTitle && score.title);
      const tempoOn = vis.showTempoTime !== false;
      const bpmDisp = typeof formatBpmDisplay === 'function' ? formatBpmDisplay(score.bpm || 96) : Math.round(score.bpm || 96);
      const tInfo = (typeof BgmRuntime !== 'undefined' && BgmRuntime.getTempoComparison) ? BgmRuntime.getTempoComparison(score) : null;
      const tCmp = tInfo ? (tInfo.hasSeparateEditBpm ? tInfo.editComparison : tInfo.comparison) : null;
      return { se, vis, isDrum, chordOn, mv, mvLayers, metroOn, fretOn, titleOn, tempoOn, bpmDisp, tInfo, tCmp };
    };
    const syncElToLayout = (opts = {}) => {
      if (window.StageDirectEditor?.syncElementVisibilityToLayout) {
        window.StageDirectEditor.syncElementVisibilityToLayout(score, opts);
      }
      redrawLivePreview(score);
      persistScoreToBrowserCache?.(score);
    };

    const previewCol = document.createElement('div');
    previewCol.className = 'osf-frame-preview-pane';
    previewCol.innerHTML = `
      <div class="osf-frame-preview-bar">
        <div class="osf-frame-bar-info">
          <button type="button" id="osfFrInlineTitleBtn" class="osf-frame-title-trigger" title="点击直接编辑曲谱名称">${escHtml(score.title || '未命名曲谱（点击编辑）')}</button>
          <span id="osfFrBarSub">${isScoreOnly ? `自由原比例 · 无固定外框${splitActive ? ' · 双声部并行' : ''} · 约 ${freeStats.estW}×${freeStats.estH}` : `模拟 ${activeMode === 'native_vid' ? '实拍原片' : activeMode} 画幅${splitActive ? ' · 双声部并行' : ''} · 可直接拖动谱面位置`}</span>
        </div>
        ${hasPages ? `
          <div class="osf-frame-bar-tools">
            <button type="button" id="osfFrGoBarCalib" class="osf-mini-btn">小节线核对</button>
            <button type="button" id="osfFrGoChordCrop" class="osf-mini-btn">框选和弦图 (${score.chordCrops?.length || 0})</button>
          </div>
        ` : ''}
      </div>
      <div class="osf-frame-el-strip" id="osfFrameElStrip" role="toolbar" aria-label="画幅元素直编"></div>
      <div class="osf-frame-el-editor apple-glass" id="osfFrameElEditor" hidden></div>
      <div class="osf-frame-canvas-stage" id="osfFrameCanvasHost">
        <canvas id="osfFramePreviewCanvas" class="osf-frame-preview-canvas"></canvas>
      </div>
      <div class="osf-frame-link-banner" id="osfFrameLinkageBanner">
        <strong>三方联动提示：</strong>此处选定的画幅与声部排版将实时同步至 <b>第3步谱面</b>、<b>第4步剪辑</b> 与 <b>第6步导出</b>——选「仅有谱面」无固定画幅框，按曲谱最佳原比例自由输出透明谱面；选 16:9 / 9:16 / 4:3 等画幅则按画中画位置直接合成成品。
      </div>
      <div class="osf-frame-preview-tip">
        ${isScoreOnly ? `当前为「仅有谱面」无框自由模式：直接点击画面上的曲名、BPM、和弦图、节拍器或指板即可高亮开关与修改；拖边手柄可自由拉动宽高比。` : '提示：点击画幅内任意元素（曲名/BPM/和弦图/节拍器/指板）可高亮直改；拖拽谱面框与 8 手柄可调叠放位置与尺寸，滚轮缩放。'}
      </div>
    `;

    const ctrlCol = document.createElement('aside');
    ctrlCol.className = 'osf-frame-ctrl-pane';
    ctrlCol.innerHTML = `
      <section class="osf-cf-card">
        <div class="osf-card-head">
          <span>画幅与谱面比例</span>
          <button type="button" class="osf-mini-link" id="osfFrPickVideo">${hasVideo ? '更换实拍视频' : '导入实拍视频'}</button>
        </div>
        <div class="osf-frame-aspect-grid">
          ${aspectOptions.map((o) => `<button type="button" data-faspect="${o.id}" aria-pressed="${activeMode === o.id}">${o.label}</button>`).join('')}
        </div>
        ${!isScoreOnly ? `
          <div class="osf-subdivider">谱面在画幅中的摆位</div>
          <div class="osf-seg-grid-3">
            <button type="button" data-fpos="0.16" aria-pressed="${box.cy < 0.34}">靠顶</button>
            <button type="button" data-fpos="0.50" aria-pressed="${box.cy >= 0.34 && box.cy <= 0.66}">居中</button>
            <button type="button" data-fpos="0.82" aria-pressed="${box.cy > 0.66}">靠底</button>
          </div>
          <label class="osf-slider-row"><span>谱面宽度</span><input type="range" data-fbox="widthPct" min="36" max="100" step="1" value="${Math.round(box.widthPct || 94)}"><output>${Math.round(box.widthPct || 94)}%</output></label>
          <label class="osf-slider-row"><span>谱面高度</span><input type="range" data-fbox="heightPct" min="14" max="76" step="1" value="${Math.round(box.heightPct || 26)}"><output>${Math.round(box.heightPct || 26)}%</output></label>
          <label class="osf-slider-row"><span>上下位置</span><input type="range" data-fbox="cy" min="10" max="90" step="1" value="${Math.round((box.cy ?? 0.80) * 100)}"><output>${Math.round((box.cy ?? 0.80) * 100)}%</output></label>
        ` : `
          <div class="osf-subdivider">纯谱面比例（无固定视频外框）</div>
          <div class="osf-seg-grid-2">
            <button type="button" data-fratiomode="auto" aria-pressed="${ratioMode === 'auto'}">自动最佳原比例</button>
            <button type="button" data-fratiomode="custom" aria-pressed="${ratioMode === 'custom'}">手动自由比例</button>
          </div>
          <div class="osf-frame-ratio-meta" id="osfFrFreeRatioReadout">
            <span>当前比例 <b>${freeStats.ratio.toFixed(2)}:1</b></span>
            <span>预计导出 <b>${freeStats.estW} × ${freeStats.estH}</b></span>
          </div>
          ${ratioMode === 'custom' ? `
            <label class="osf-slider-row"><span>自由宽高比</span><input type="range" id="osfFrCustomAspect" min="0.80" max="4.50" step="0.05" value="${Number(score.frameSetup.customAspect || freeStats.ratio).toFixed(2)}"><output>${Number(score.frameSetup.customAspect || freeStats.ratio).toFixed(2)}:1</output></label>
          ` : ''}
        `}
        <label class="osf-slider-row"><span>谱面缩放</span><input type="range" data-fbox="scale" min="65" max="180" step="5" value="${Math.round((box.scale ?? 1.0) * 100)}"><output>${Math.round((box.scale ?? 1.0) * 100)}%</output></label>
        <label class="osf-slider-row"><span>谱面不透明度</span><input type="range" data-fbox="scoreOpacity" min="25" max="100" step="2" value="${Math.round((box.scoreOpacity ?? 1.0) * 100)}"><output>${Math.round((box.scoreOpacity ?? 1.0) * 100)}%</output></label>
        ${canSplit && vsCfg && splitInfo ? `
          <div class="osf-subdivider osf-frame-split-head">
            <span>声部 / 音轨排版</span>
            <small class="${splitInfo.hasNativeMulti ? 'is-accent' : ''}">${escHtml(detectedVoiceHint)}</small>
          </div>
          <div class="osf-seg-grid-2">
            <button type="button" data-fsplit="merged" aria-pressed="${!splitActive}">合并单行</button>
            <button type="button" data-fsplit="dual_row" aria-pressed="${splitActive}">${vsCfg.layout === 'side_by_side' && splitActive ? '左右并行分声部' : '双行并行分声部'}</button>
          </div>
          ${splitActive ? `
            <div class="osf-frame-split-lanes">
              <div class="osf-frame-lane-row">
                <span class="osf-frame-lane-tag is-a">${vsCfg.layout === 'side_by_side' ? '左轨' : '上行'}</span>
                <select id="osfFrLaneASrc" aria-label="上行轨道或声部">${splitInfo.sources.map((s) => `<option value="${escHtml(s.id)}" ${vsCfg.laneA.source === s.id ? 'selected' : ''}>${escHtml(s.label)}</option>`).join('')}</select>
                <select id="osfFrLaneAMode" aria-label="上行谱型">${splitStaffModes.map((m) => `<option value="${m.id}" ${vsCfg.laneA.staffMode === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}</select>
              </div>
              <div class="osf-frame-lane-row">
                <span class="osf-frame-lane-tag is-b">${vsCfg.layout === 'side_by_side' ? '右轨' : '下行'}</span>
                <select id="osfFrLaneBSrc" aria-label="下行轨道或声部">${splitInfo.sources.map((s) => `<option value="${escHtml(s.id)}" ${vsCfg.laneB.source === s.id ? 'selected' : ''}>${escHtml(s.label)}</option>`).join('')}</select>
                <select id="osfFrLaneBMode" aria-label="下行谱型">${splitStaffModes.map((m) => `<option value="${m.id}" ${vsCfg.laneB.staffMode === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}</select>
              </div>
            </div>
          ` : ''}
        ` : ''}
      </section>

      <details class="osf-cf-card osf-cf-accordion" id="osfCfMicroTuneAccordion" ${microTuneOpen ? 'open' : ''}>
        <summary class="osf-cf-accordion-sum">
          <span>BPM、小节线与曲谱微调</span>
          <small>${Math.round(score.bpm || 96)} BPM · ${timeSigStr} · ${score.measures?.length || 0} 小节</small>
        </summary>
        <div class="osf-cf-accordion-body">
          <div class="osf-field-stack">
            <label class="osf-field-row">
              <span>曲谱名称</span>
              <input type="text" id="osfCfTitle" value="${escHtml(score.title || '')}" placeholder="输入歌曲名">
            </label>
            <div class="osf-field-row">
              <span>速度 (BPM)</span>
              <div class="osf-bpm-inline">
                <input type="number" id="osfCfBpm" min="30" max="240" step="0.5" value="${typeof formatBpmDisplay === 'function' ? formatBpmDisplay(score.bpm || 96) : Math.round(score.bpm || 96)}">
                <button type="button" id="osfCfTapBpm">Tap 测速</button>
              </div>
            </div>
            <div class="osf-inline-pair">
              <label class="osf-field-row">
                <span>拍号</span>
                <select id="osfCfTimeSig">
                  ${['4/4', '3/4', '6/8', '2/4', '5/4', '3/8', '12/8'].map((ts) => `<option value="${ts}" ${ts === timeSigStr ? 'selected' : ''}>${ts}</option>`).join('')}
                </select>
              </label>
              <label class="osf-field-row">
                <span>变调夹</span>
                <select id="osfCfCapo">
                  ${Array.from({ length: 13 }, (_, i) => `<option value="${i}" ${(score.capo || 0) === i ? 'selected' : ''}>${i === 0 ? '无变调夹' : `第 ${i} 品`}</option>`).join('')}
                </select>
              </label>
            </div>
          </div>
          ${tracks.length > 1 ? `
            <div class="osf-subdivider">主显示音轨（共 ${tracks.length} 轨）</div>
            <div class="osf-track-pill-list">
              ${tracks.map((t) => `<button type="button" data-tid="${escHtml(t.id)}" aria-pressed="${String(score.activeTrackId) === String(t.id)}">${escHtml(t.name || ('音轨 ' + t.id))}</button>`).join('')}
            </div>
          ` : ''}
          <div class="osf-subdivider">谱面类型</div>
          <div class="osf-type-grid">
            ${scoreTypes.map((st) => `<button type="button" data-stype="${st.id}" aria-pressed="${score.confirmMeta.scoreType === st.id}">${st.label}</button>`).join('')}
          </div>
          ${hasPages ? `
            <div class="osf-batch-row" style="margin-top:8px;">
              <button type="button" id="osfFrOpenBarCalib">精调小节线</button>
              <button type="button" id="osfFrOpenChordCalib">框选和弦图 (${score.chordCrops?.length || 0})</button>
            </div>
          ` : ''}
          ${hasPages && score.matteOnly ? `
            <button type="button" class="osf-btn-beta-soft" id="osfCfRunLabOcr" style="width:100%;margin-top:8px;">
              ${labOn ? '实验性 Beta · 转为开源数字谱 (GP)' : '开启实验性 Beta 并转为开源数字谱'}
            </button>
          ` : ''}
        </div>
      </details>

      <div class="osf-frame-cta-foot">
        <button type="button" class="osf-btn-confirm-big" id="osfFrameGoStage">确认画幅，进入谱面设计 →</button>
      </div>
    `;

    root.append(previewCol, ctrlCol);
    container.append(root);

    // Render live interactive Frame & Ratio Preview Canvas (Pure Single-Strip Schematic — Never Embeds Real Multi-Row Bitmap)
    const cnv = previewCol.querySelector('#osfFramePreviewCanvas');
    const host = previewCol.querySelector('#osfFrameCanvasHost');
    const elStrip = previewCol.querySelector('#osfFrameElStrip');
    const elEditor = previewCol.querySelector('#osfFrameElEditor');
    let dragMode = null; // null | 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e' | 'free-e' | 'free-w' | 'free-s' | 'free-n' | 'el-title' | 'el-chords' | 'el-metronome'
    let dragStart = null;
    let dragMovedPx = 0;
    let snapLines = { v: false, h: false };
    let lastOvRect = null;
    const HANDLE_HIT_R = 12;
    const getCanvasLocalPt = (e) => {
      if (window.OsfViewport && typeof window.OsfViewport.mapClientPoint === 'function' && window.OsfViewport.isForcedLandscape?.()) {
        const mp = window.OsfViewport.mapClientPoint(e.clientX, e.clientY, host);
        return { x: mp.x, y: mp.y, w: mp.width, h: mp.height };
      }
      const rect = host.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top, w: Math.max(1, rect.width), h: Math.max(1, rect.height) };
    };
    const pulseFramePill = (key) => {
      if (!elStrip || !key) return;
      elStrip.querySelectorAll('.is-el-pulse').forEach((n) => n.classList.remove('is-el-pulse'));
      const btn = elStrip.querySelector(`[data-frel-chip="${key}"]`);
      if (btn) {
        btn.classList.add('is-el-pulse');
        try { btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' }); } catch (_) {}
        setTimeout(() => btn.classList.remove('is-el-pulse'), 1100);
      }
    };
    const syncHeaderAndAccordion = () => {
      const st = getElStates();
      const tBtn = previewCol.querySelector('#osfFrInlineTitleBtn');
      if (tBtn) tBtn.textContent = score.title || '未命名曲谱（点击编辑）';
      const cTitle = ctrlCol.querySelector('#osfCfTitle');
      if (cTitle && document.activeElement !== cTitle) cTitle.value = score.title || '';
      const cBpm = ctrlCol.querySelector('#osfCfBpm');
      if (cBpm && document.activeElement !== cBpm) cBpm.value = String(st.bpmDisp);
      const cTs = ctrlCol.querySelector('#osfCfTimeSig');
      if (cTs) cTs.value = `${score.beatsPerBar || 4}/${score.beatUnit || 4}`;
      const cCapo = ctrlCol.querySelector('#osfCfCapo');
      if (cCapo) cCapo.value = String(score.capo || 0);
      const sum = ctrlCol.querySelector('.osf-cf-accordion-sum small');
      if (sum) sum.textContent = `${st.bpmDisp} BPM · ${score.beatsPerBar || 4}/${score.beatUnit || 4} · ${score.measures?.length || 0} 小节`;
      window.WorkbenchShell?.updateLcd?.(score, state?.currentTimeSec || 0);
    };
    const drawInteractiveElementSlots = (ctx, containerRect, ovRect, isDarkUi, metroDark = isDarkUi) => {
      for (const k of Object.keys(frameElHits)) delete frameElHits[k];
      const st = getElStates();
      const drawChip = (key, rx, ry, rw, rh, opts = {}) => {
        const { on, label, sub, warn, dark = isDarkUi } = opts;
        const isSel = selectedFrameEl === key;
        const x = Math.max(containerRect.x + 4, Math.min(containerRect.x + containerRect.w - rw - 4, rx));
        const y = Math.max(containerRect.y + 4, Math.min(containerRect.y + containerRect.h - rh - 4, ry));
        frameElHits[key] = { x, y, w: rw, h: rh, on };
        ctx.save();
        drawRoundedBoxPath(ctx, x, y, rw, rh, 7);
        if (isSel) {
          ctx.fillStyle = dark ? 'rgba(0, 113, 227, 0.34)' : 'rgba(0, 113, 227, 0.14)';
          ctx.strokeStyle = '#0071E3';
          ctx.lineWidth = 2;
        } else if (warn) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
          ctx.strokeStyle = '#D97706';
          ctx.lineWidth = 1.4;
        } else if (on) {
          ctx.fillStyle = dark ? 'rgba(15, 23, 42, 0.84)' : 'rgba(255, 255, 255, 0.94)';
          ctx.strokeStyle = dark ? 'rgba(148, 163, 184, 0.45)' : 'rgba(20, 23, 31, 0.22)';
          ctx.lineWidth = 1.1;
        } else {
          ctx.fillStyle = dark ? 'rgba(15, 23, 42, 0.46)' : 'rgba(255, 255, 255, 0.62)';
          ctx.strokeStyle = dark ? 'rgba(148, 163, 184, 0.42)' : 'rgba(100, 116, 139, 0.48)';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 3]);
        }
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.rect(x + 2, y + 1, Math.max(1, rw - 4), Math.max(1, rh - 2));
        ctx.clip();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isSel
          ? (dark ? '#FFFFFF' : '#0051A8')
          : (warn ? (dark ? '#FDE68A' : '#92400E') : (on ? (dark ? '#F1F5F9' : '#14171F') : (dark ? 'rgba(226,232,240,0.76)' : '#475569')));
        const fSize = Math.max(9, Math.min(11, Math.round(rh * 0.46)));
        ctx.font = `700 ${fSize}px "Inter", "OpenScoreFlow CJK", sans-serif`;
        ctx.fillText(label, x + rw * 0.5, sub && rh >= 26 ? y + rh * 0.38 : y + rh * 0.52);
        if (sub && rh >= 26) {
          ctx.font = `600 ${Math.max(8, fSize - 1.5)}px "Inter", "OpenScoreFlow CJK", sans-serif`;
          ctx.globalAlpha = 0.82;
          ctx.fillText(sub, x + rw * 0.5, y + rh * 0.74);
        }
        ctx.restore();
      };
      const compactStrip = ovRect.h < 82 || ovRect.w < 250;
      const chipH = compactStrip ? 18 : 22;
      const topY = ovRect.y >= containerRect.y + chipH + 8 && compactStrip ? ovRect.y - chipH - 4 : ovRect.y + 6;
      const tOffX = Math.max(-60, Math.min(60, (Number(st.se.titleOffsetX) || 0) * 0.25));
      const tOffY = Math.max(-24, Math.min(24, (Number(st.se.titleOffsetY) || 0) * 0.25));
      const cOffX = Math.max(-60, Math.min(60, (Number(st.se.chordOffsetX) || 0) * 0.25));
      const cOffY = Math.max(-24, Math.min(24, (Number(st.se.chordOffsetY) || 0) * 0.25));
      const titleLbl = st.titleOn ? String(score.title || '曲名').slice(0, 12) : '曲名 (关)';
      ctx.font = '700 10px "Inter", "OpenScoreFlow CJK", sans-serif';
      const titleW = Math.max(66, Math.min(ovRect.w * 0.36, ctx.measureText(titleLbl).width + 18));
      drawChip('title', ovRect.x + (ovRect.w - titleW) * 0.5 + tOffX, topY + tOffY, titleW, chipH, { on: st.titleOn, label: titleLbl });

      const bpmWarn = st.tCmp?.status === 'mismatch';
      const tempoLbl = bpmWarn ? `♩=${st.bpmDisp} · 测${st.tCmp.normalizedBpm}` : `♩=${st.bpmDisp} · ${score.beatsPerBar || 4}/${score.beatUnit || 4}`;
      const tempoW = Math.max(68, Math.min(ovRect.w * 0.36, ctx.measureText(tempoLbl).width + 16));
      drawChip('tempo', ovRect.x + 8, topY, tempoW, chipH, { on: st.tempoOn, label: st.tempoOn ? tempoLbl : '速度 (关)', warn: bpmWarn });

      if (!st.isDrum && ovRect.w >= 210) {
        const chW = compactStrip ? 56 : 64;
        const chH = compactStrip ? 18 : 26;
        drawChip('chords', ovRect.x + ovRect.w - chW - 8 + cOffX, topY + cOffY, chW, chH, {
          on: st.chordOn,
          label: st.chordOn ? '和弦图' : '和弦 (关)',
          sub: !compactStrip && st.chordOn ? `${Math.round((st.se.chordScale || 1) * 100)}%` : ''
        });
      }

      // Metronome corner badge matching mv.corner
      const mW = 64;
      const mH = 20;
      const mLeft = st.mv.corner === 'top-left' || st.mv.corner === 'bottom-left';
      const mBot = st.mv.corner === 'bottom-left' || st.mv.corner === 'bottom-right';
      const mOffX = Math.max(-70, Math.min(70, (Number(st.mv.offsetX) || 0) * 0.25));
      const mOffY = Math.max(-50, Math.min(50, (Number(st.mv.offsetY) || 0) * 0.25));
      const mx = (mLeft ? containerRect.x + 10 : containerRect.x + containerRect.w - mW - 10) + mOffX;
      const my = (mBot ? containerRect.y + containerRect.h - mH - 10 : containerRect.y + (isScoreOnly ? 36 : 10)) + mOffY;
      drawChip('metronome', mx, my, mW, mH, { on: st.metroOn, label: st.metroOn ? '节拍器 ●' : '节拍 (关)', dark: metroDark });

      if (!score.matteOnly && !st.isDrum && ovRect.h >= 66) {
        const fbW = Math.min(ovRect.w - 24, Math.max(96, ovRect.w * 0.62));
        const fbH = 16;
        drawChip('fretboard', ovRect.x + (ovRect.w - fbW) * 0.5, ovRect.y + ovRect.h - fbH - 5, fbW, fbH, {
          on: st.fretOn,
          label: st.fretOn ? '底部指板 · 已开启' : '底部指板 (关)'
        });
      }
    };
    const hitTestFrameElement = (mx, my) => {
      const order = ['metronome', 'chords', 'tempo', 'title', 'fretboard'];
      for (const k of order) {
        const r = frameElHits[k];
        if (r && mx >= r.x - 3 && mx <= r.x + r.w + 3 && my >= r.y - 3 && my <= r.y + r.h + 3) return k;
      }
      return null;
    };
    const renderFrameElControls = (pulseKey = '') => {
      if (!elStrip || !elEditor) return;
      const st = getElStates();
      const items = [
        { k: 'title', label: st.titleOn ? `曲名: ${String(score.title || '').slice(0, 8)}` : '曲名', on: st.titleOn },
        { k: 'tempo', label: `${st.bpmDisp} BPM${st.tCmp?.status === 'mismatch' ? ` · 测${st.tCmp.normalizedBpm}` : ''}`, on: st.tempoOn, warn: st.tCmp?.status === 'mismatch', ok: st.tCmp?.status === 'matched' || st.tCmp?.status === 'harmonic_match' },
        ...(!st.isDrum ? [{ k: 'chords', label: '和弦图', on: st.chordOn }] : []),
        { k: 'metronome', label: '节拍器', on: st.metroOn },
        ...(!score.matteOnly && !st.isDrum ? [{ k: 'fretboard', label: '指板', on: st.fretOn }] : []),
        { k: 'score', label: isScoreOnly ? '谱面比例' : '谱面框', on: true }
      ];
      elStrip.innerHTML = `<span class="osf-frel-cap">点选元素</span>` + items.map((it) => `
        <div class="osf-frel-pill ${it.on ? 'is-lit' : 'is-ghost'} ${it.warn ? 'is-warn' : ''} ${it.ok ? 'is-ok' : ''} ${selectedFrameEl === it.k ? 'is-selected' : ''}" data-frel-chip="${it.k}">
          <button type="button" class="osf-frel-main" data-frel-sel="${it.k}" aria-pressed="${selectedFrameEl === it.k}">${escHtml(it.label)}</button>
          ${it.k !== 'score' ? `<button type="button" class="osf-frel-tog" data-frel-tog="${it.k}" title="${it.on ? '点击关闭' : '点击开启'}" aria-pressed="${it.on}">${it.on ? '开' : '关'}</button>` : ''}
        </div>
      `).join('');
      elStrip.querySelectorAll('[data-frel-sel]').forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.frelSel;
          selectedFrameEl = selectedFrameEl === k ? null : k;
          score._lastFrameSelectedEl = selectedFrameEl;
          renderFrameElControls();
          requestAnimationFrame(drawFramePreview);
        };
      });
      elStrip.querySelectorAll('[data-frel-tog]').forEach((b) => {
        b.onclick = (ev) => {
          ev.stopPropagation();
          const k = b.dataset.frelTog;
          if (k === 'title') {
            st.se.visibility.showTitle = !st.titleOn;
            if (!st.titleOn && !score.title) { score.title = '未命名曲谱'; score.hasAuthoredTitle = true; }
            syncElToLayout({ explicitTitle: true });
          } else if (k === 'tempo') {
            st.se.visibility.showTempoTime = !st.tempoOn;
            syncElToLayout();
          } else if (k === 'chords') {
            if (score.matteOnly) score.chordCropMode = st.chordOn ? 'off' : 'pinned_header';
            else {
              state.showChordDiagrams = !st.chordOn;
              st.se.hideHeaderChords = !state.showChordDiagrams;
              st.se.visibility.showChordDiagrams = state.showChordDiagrams;
            }
            syncElToLayout();
          } else if (k === 'metronome' && typeof MotionFxEngine !== 'undefined') {
            if (MotionFxEngine.setMetronomePresetMode) MotionFxEngine.setMetronomePresetMode(score, st.metroOn ? 'off' : 'both');
            else st.mv.mode = st.metroOn ? 'off' : 'both';
            syncElToLayout();
          } else if (k === 'fretboard') {
            state.showFretboard = !st.fretOn;
            st.se.fretMinimized = false;
            syncElToLayout({ syncNeck: true });
          }
          selectedFrameEl = k;
          score._lastFrameSelectedEl = k;
          syncHeaderAndAccordion();
          renderFrameElControls(k);
          requestAnimationFrame(drawFramePreview);
        };
      });
      if (!selectedFrameEl) {
        elEditor.hidden = true;
        elEditor.innerHTML = '';
        return;
      }
      elEditor.hidden = false;
      if (selectedFrameEl === 'title') {
        elEditor.innerHTML = `
          <div class="osf-frel-ed-head"><strong>曲谱名称与标题元素</strong><div class="osf-inline-mini-acts"><button type="button" class="osf-mini-btn" id="osfFrElTitleTog">${st.titleOn ? '隐藏标题' : '显示标题'}</button><button type="button" class="osf-dl-close" id="osfFrElClose" aria-label="关闭">×</button></div></div>
          <div class="osf-frel-ed-grid">
            <label><span>曲谱名称</span><input type="text" id="osfFrElTitleInp" value="${escHtml(score.title || '')}" placeholder="输入歌曲名，留空隐藏"></label>
            <label><span>副标题 / 编配</span><input type="text" id="osfFrElSubInp" value="${escHtml(score.subtitle || '')}" placeholder="可选"></label>
          </div>
          <div class="osf-frel-ed-sliders">
            <label><span>水平 X</span><input type="range" id="osfFrElTitleX" min="-180" max="180" step="2" value="${Math.round(st.se.titleOffsetX || 0)}"><output>${Math.round(st.se.titleOffsetX || 0)}px</output></label>
            <label><span>垂直 Y</span><input type="range" id="osfFrElTitleY" min="-48" max="80" step="2" value="${Math.round(st.se.titleOffsetY || 0)}"><output>${Math.round(st.se.titleOffsetY || 0)}px</output></label>
            <label><span>透明度</span><input type="range" id="osfFrElTitleOp" min="20" max="100" step="5" value="${Math.round((st.se.titleOpacity ?? 1) * 100)}"><output>${Math.round((st.se.titleOpacity ?? 1) * 100)}%</output></label>
            <button type="button" class="osf-mini-btn" id="osfFrElTitleRst">归位</button>
          </div>
        `;
        const tInp = elEditor.querySelector('#osfFrElTitleInp');
        tInp.oninput = () => {
          const v = tInp.value.trim();
          score.title = v;
          score.badge = v || '未命名曲谱';
          score.hasAuthoredTitle = Boolean(v);
          st.se.visibility.showTitle = Boolean(v);
          syncHeaderAndAccordion();
          drawFramePreview();
        };
        tInp.onchange = () => { syncElToLayout({ explicitTitle: true }); renderFrameElControls(); };
        elEditor.querySelector('#osfFrElSubInp').onchange = (ev) => {
          const v = ev.target.value.trim();
          score.subtitle = v;
          score.hasAuthoredSubtitle = Boolean(v);
          if (v) st.se.visibility.showSubtitle = true;
          syncElToLayout();
        };
        elEditor.querySelector('#osfFrElTitleTog').onclick = () => {
          const next = !st.titleOn;
          if (next && !score.title) {
            score.title = '未命名曲谱';
            score.badge = '未命名曲谱';
            score.hasAuthoredTitle = true;
          }
          st.se.visibility.showTitle = next;
          syncElToLayout({ explicitTitle: true });
          syncHeaderAndAccordion();
          renderFrameElControls();
          drawFramePreview();
        };
        const bindS = (sel, fn, unit) => {
          const el = elEditor.querySelector(sel);
          if (!el) return;
          el.oninput = () => {
            const v = Number(el.value);
            fn(v);
            const out = el.parentElement?.querySelector('output');
            if (out) out.textContent = `${v}${unit}`;
            drawFramePreview();
          };
          el.onchange = () => syncElToLayout();
        };
        bindS('#osfFrElTitleX', (v) => { st.se.titleOffsetX = v; }, 'px');
        bindS('#osfFrElTitleY', (v) => { st.se.titleOffsetY = v; }, 'px');
        bindS('#osfFrElTitleOp', (v) => { st.se.titleOpacity = v / 100; }, '%');
        elEditor.querySelector('#osfFrElTitleRst').onclick = () => {
          st.se.titleOffsetX = 0; st.se.titleOffsetY = 0; st.se.titleOpacity = 1;
          syncElToLayout(); renderFrameElControls(); drawFramePreview();
        };
      } else if (selectedFrameEl === 'tempo') {
        const tpHtml = window.OsfTempoSync?.buildPanelHtml ? window.OsfTempoSync.buildPanelHtml(score, 'osfFrElTp') : '';
        elEditor.innerHTML = `
          <div class="osf-frel-ed-head"><strong>速度 BPM、拍号与音视频测速</strong><div class="osf-inline-mini-acts"><button type="button" class="osf-mini-btn" id="osfFrElTempoTog">${st.tempoOn ? '隐藏速度' : '显示速度'}</button><button type="button" class="osf-dl-close" id="osfFrElClose" aria-label="关闭">×</button></div></div>
          ${tpHtml}
          <div class="osf-frel-ed-grid" style="margin-top:6px;">
            <label><span>拍号</span><select id="osfFrElTs">${['4/4', '3/4', '6/8', '2/4', '5/4', '3/8', '12/8'].map((ts) => `<option value="${ts}" ${ts === `${score.beatsPerBar || 4}/${score.beatUnit || 4}` ? 'selected' : ''}>${ts}</option>`).join('')}</select></label>
            <label><span>变调夹 Capo</span><select id="osfFrElCapo">${Array.from({ length: 13 }, (_, i) => `<option value="${i}" ${(score.capo || 0) === i ? 'selected' : ''}>${i === 0 ? '无变调夹' : `第 ${i} 品`}</option>`).join('')}</select></label>
          </div>
        `;
        if (window.OsfTempoSync?.bindPanelEvents) {
          window.OsfTempoSync.bindPanelEvents(elEditor, score, 'osfFrElTp', () => {
            syncHeaderAndAccordion();
            renderFrameElControls();
            drawFramePreview();
          });
        }
        elEditor.querySelector('#osfFrElTempoTog').onclick = () => {
          st.se.visibility.showTempoTime = !st.tempoOn;
          syncElToLayout(); renderFrameElControls(); drawFramePreview();
        };
        elEditor.querySelector('#osfFrElTs').onchange = (ev) => {
          const [num, den] = ev.target.value.split('/').map(Number);
          if (num > 0 && den > 0) {
            score.beatsPerBar = num; score.beatUnit = den;
            for (const m of score.measures || []) m.effectiveBeats = num;
            syncElToLayout(); syncHeaderAndAccordion(); drawFramePreview();
          }
        };
        elEditor.querySelector('#osfFrElCapo').onchange = (ev) => {
          const v = Math.max(0, Math.min(12, Number(ev.target.value) || 0));
          score.capo = v;
          const orig = document.getElementById('capoSelect');
          if (orig) { orig.value = String(v); orig.dispatchEvent(new Event('change')); }
          syncElToLayout(); syncHeaderAndAccordion(); drawFramePreview();
        };
      } else if (selectedFrameEl === 'chords') {
        elEditor.innerHTML = `
          <div class="osf-frel-ed-head"><strong>和弦图独立设置</strong><div class="osf-inline-mini-acts"><button type="button" class="osf-mini-btn is-accent" id="osfFrElChTog">${st.chordOn ? '关闭和弦图' : '开启和弦图'}</button><button type="button" class="osf-dl-close" id="osfFrElClose" aria-label="关闭">×</button></div></div>
          <div class="osf-frel-ed-sliders">
            <label><span>缩放</span><input type="range" id="osfFrElChSc" min="65" max="150" step="5" value="${Math.round((st.se.chordScale || 1) * 100)}"><output>${Math.round((st.se.chordScale || 1) * 100)}%</output></label>
            <label><span>水平 X</span><input type="range" id="osfFrElChX" min="-140" max="140" step="2" value="${Math.round(st.se.chordOffsetX || 0)}"><output>${Math.round(st.se.chordOffsetX || 0)}px</output></label>
            <label><span>垂直 Y</span><input type="range" id="osfFrElChY" min="-60" max="60" step="2" value="${Math.round(st.se.chordOffsetY || 0)}"><output>${Math.round(st.se.chordOffsetY || 0)}px</output></label>
            <label><span>透明度</span><input type="range" id="osfFrElChOp" min="20" max="100" step="5" value="${Math.round((st.se.chordOpacity ?? 1) * 100)}"><output>${Math.round((st.se.chordOpacity ?? 1) * 100)}%</output></label>
            <button type="button" class="osf-mini-btn" id="osfFrElChRst">归位</button>
          </div>
        `;
        elEditor.querySelector('#osfFrElChTog').onclick = () => {
          if (score.matteOnly) score.chordCropMode = st.chordOn ? 'off' : 'pinned_header';
          else {
            state.showChordDiagrams = !st.chordOn;
            st.se.hideHeaderChords = !state.showChordDiagrams;
            st.se.visibility.showChordDiagrams = state.showChordDiagrams;
          }
          syncElToLayout(); renderFrameElControls(); drawFramePreview();
        };
        const bindC = (sel, fn, unit) => {
          const el = elEditor.querySelector(sel);
          el.oninput = () => { const v = Number(el.value); fn(v); el.parentElement.querySelector('output').textContent = `${v}${unit}`; drawFramePreview(); };
          el.onchange = () => syncElToLayout();
        };
        bindC('#osfFrElChSc', (v) => { st.se.chordScale = v / 100; }, '%');
        bindC('#osfFrElChX', (v) => { st.se.chordOffsetX = v; }, 'px');
        bindC('#osfFrElChY', (v) => { st.se.chordOffsetY = v; }, 'px');
        bindC('#osfFrElChOp', (v) => { st.se.chordOpacity = v / 100; }, '%');
        elEditor.querySelector('#osfFrElChRst').onclick = () => {
          st.se.chordScale = 1; st.se.chordOffsetX = 0; st.se.chordOffsetY = 0; st.se.chordOpacity = 1;
          syncElToLayout(); renderFrameElControls(); drawFramePreview();
        };
      } else if (selectedFrameEl === 'metronome') {
        const cNow = st.mv.corner || 'top-right';
        elEditor.innerHTML = `
          <div class="osf-frel-ed-head"><strong>节拍器独立设置</strong><div class="osf-inline-mini-acts"><button type="button" class="osf-mini-btn is-accent" id="osfFrElMvTog">${st.metroOn ? '关闭节拍器' : '开启节拍器'}</button><button type="button" class="osf-dl-close" id="osfFrElClose" aria-label="关闭">×</button></div></div>
          <div class="osf-dl-chip-row">
            <span class="osf-dl-row-cap">停靠角</span>
            ${[['top-left', '左上'], ['top-right', '右上'], ['bottom-left', '左下'], ['bottom-right', '右下']].map(([ck, cl]) => `<button type="button" data-frmv-corner="${ck}" aria-pressed="${cNow === ck}">${cl}</button>`).join('')}
          </div>
          <div class="osf-dl-chip-row" style="margin-top:5px;">
            <span class="osf-dl-row-cap">形态</span>
            ${[['barlineFlash', '小节闪烁'], ['playheadFlash', '指针闪烁'], ['cornerDots', '节拍灯'], ['pendulum', '摆锤'], ['conducting', '指挥拍']].map(([mk, ml]) => `<button type="button" data-frmv-layer="${mk}" aria-pressed="${Boolean(st.mvLayers[mk])}">${ml}</button>`).join('')}
          </div>
        `;
        elEditor.querySelector('#osfFrElMvTog').onclick = () => {
          if (MotionFxEngine?.setMetronomePresetMode) MotionFxEngine.setMetronomePresetMode(score, st.metroOn ? 'off' : 'both');
          else st.mv.mode = st.metroOn ? 'off' : 'both';
          syncElToLayout(); renderFrameElControls(); drawFramePreview();
        };
        elEditor.querySelectorAll('[data-frmv-corner]').forEach((b) => {
          b.onclick = () => { st.mv.corner = b.dataset.frmvCorner; st.mv.offsetX = 0; st.mv.offsetY = 0; syncElToLayout(); renderFrameElControls(); drawFramePreview(); };
        });
        elEditor.querySelectorAll('[data-frmv-layer]').forEach((b) => {
          b.onclick = () => {
            const mk = b.dataset.frmvLayer;
            if (!st.mv.layers || typeof st.mv.layers !== 'object') st.mv.layers = { ...st.mvLayers };
            st.mv.layers[mk] = !st.mvLayers[mk];
            if (mk === 'barlineFlash') st.mv.barlineFlash = st.mv.layers[mk];
            const anyL = Object.values(st.mv.layers).some(Boolean);
            st.mv.mode = anyL ? 'custom' : 'off';
            syncElToLayout(); renderFrameElControls(); drawFramePreview();
          };
        });
      } else if (selectedFrameEl === 'fretboard') {
        elEditor.innerHTML = `
          <div class="osf-frel-ed-head"><strong>底部指板独立设置</strong><div class="osf-inline-mini-acts"><button type="button" class="osf-mini-btn is-accent" id="osfFrElFbTog">${st.fretOn ? '关闭指板' : '开启指板'}</button><button type="button" class="osf-dl-close" id="osfFrElClose" aria-label="关闭">×</button></div></div>
          <div class="osf-frel-ed-sliders">
            <label><span>缩放</span><input type="range" id="osfFrElFbSc" min="65" max="150" step="5" value="${Math.round((st.se.fretScale || 1) * 100)}"><output>${Math.round((st.se.fretScale || 1) * 100)}%</output></label>
            <label><span>透明度</span><input type="range" id="osfFrElFbOp" min="20" max="100" step="5" value="${Math.round((st.se.fretOpacity ?? 1) * 100)}"><output>${Math.round((st.se.fretOpacity ?? 1) * 100)}%</output></label>
          </div>
        `;
        elEditor.querySelector('#osfFrElFbTog').onclick = () => {
          state.showFretboard = !st.fretOn; st.se.fretMinimized = false;
          syncElToLayout({ syncNeck: true }); renderFrameElControls(); drawFramePreview();
        };
        elEditor.querySelector('#osfFrElFbSc').oninput = (ev) => { st.se.fretScale = Number(ev.target.value) / 100; ev.target.parentElement.querySelector('output').textContent = `${ev.target.value}%`; };
        elEditor.querySelector('#osfFrElFbSc').onchange = () => syncElToLayout();
        elEditor.querySelector('#osfFrElFbOp').oninput = (ev) => { st.se.fretOpacity = Number(ev.target.value) / 100; ev.target.parentElement.querySelector('output').textContent = `${ev.target.value}%`; };
        elEditor.querySelector('#osfFrElFbOp').onchange = () => syncElToLayout();
      } else if (selectedFrameEl === 'score') {
        const curStats = getFreeRatioStats();
        elEditor.innerHTML = isScoreOnly ? `
          <div class="osf-frel-ed-head"><strong>纯谱面自由比例（可拖画布边缘手柄）</strong><button type="button" class="osf-dl-close" id="osfFrElClose" aria-label="关闭">×</button></div>
          <div class="osf-frel-ed-sliders">
            <label><span>宽高比</span><input type="range" id="osfFrElAspect" min="0.80" max="4.50" step="0.05" value="${Number(score.frameSetup.customAspect || curStats.ratio).toFixed(2)}"><output>${Number(score.frameSetup.customAspect || curStats.ratio).toFixed(2)}:1</output></label>
            <label><span>透明度</span><input type="range" id="osfFrElOp" min="20" max="100" step="5" value="${Math.round((box.scoreOpacity ?? 1) * 100)}"><output>${Math.round((box.scoreOpacity ?? 1) * 100)}%</output></label>
            <button type="button" class="osf-mini-btn" id="osfFrElAutoR">恢复最佳比例</button>
          </div>
        ` : `
          <div class="osf-frel-ed-head"><strong>谱面主框位置与比例（支持画布拖拽）</strong><button type="button" class="osf-dl-close" id="osfFrElClose" aria-label="关闭">×</button></div>
          <div class="osf-frel-ed-sliders">
            <label><span>宽度</span><input type="range" id="osfFrElW" min="36" max="100" step="1" value="${Math.round(box.widthPct || 94)}"><output>${Math.round(box.widthPct || 94)}%</output></label>
            <label><span>高度</span><input type="range" id="osfFrElH" min="14" max="76" step="1" value="${Math.round(box.heightPct || 26)}"><output>${Math.round(box.heightPct || 26)}%</output></label>
            <label><span>上下 Y</span><input type="range" id="osfFrElY" min="10" max="90" step="1" value="${Math.round((box.cy ?? 0.8) * 100)}"><output>${Math.round((box.cy ?? 0.8) * 100)}%</output></label>
            <label><span>缩放</span><input type="range" id="osfFrElSc" min="65" max="180" step="5" value="${Math.round((box.scale ?? 1) * 100)}"><output>${Math.round((box.scale ?? 1) * 100)}%</output></label>
          </div>
        `;
        if (isScoreOnly) {
          elEditor.querySelector('#osfFrElAspect').oninput = (ev) => {
            score.frameSetup.ratioMode = 'custom';
            score.frameSetup.customAspect = +Number(ev.target.value).toFixed(2);
            ev.target.parentElement.querySelector('output').textContent = `${score.frameSetup.customAspect.toFixed(2)}:1`;
            updateFreeRatioReadouts();
            drawFramePreview();
          };
          elEditor.querySelector('#osfFrElAspect').onchange = () => persistFrameChanges();
          elEditor.querySelector('#osfFrElOp').oninput = (ev) => {
            box.scoreOpacity = Number(ev.target.value) / 100;
            ev.target.parentElement.querySelector('output').textContent = `${ev.target.value}%`;
            drawFramePreview();
          };
          elEditor.querySelector('#osfFrElOp').onchange = () => persistFrameChanges();
          elEditor.querySelector('#osfFrElAutoR').onclick = () => {
            score.frameSetup.ratioMode = 'auto';
            persistFrameChanges();
            renderFrameSetupStep(container, score);
          };
        } else {
          const bindB = (sel, prop, scaleDiv = 1) => {
            const el = elEditor.querySelector(sel);
            el.oninput = () => {
              const v = Number(el.value);
              box[prop] = scaleDiv === 1 ? Math.round(v) : +(v / scaleDiv).toFixed(3);
              el.parentElement.querySelector('output').textContent = `${Math.round(v)}%`;
              syncFrameBoxOutputs();
              drawFramePreview();
            };
            el.onchange = () => persistFrameChanges();
          };
          bindB('#osfFrElW', 'widthPct', 1);
          bindB('#osfFrElH', 'heightPct', 1);
          bindB('#osfFrElY', 'cy', 100);
          bindB('#osfFrElSc', 'scale', 100);
        }
      }
      elEditor.querySelector('#osfFrElClose')?.addEventListener('click', () => {
        selectedFrameEl = null;
        score._lastFrameSelectedEl = null;
        renderFrameElControls();
        requestAnimationFrame(drawFramePreview);
      });
      if (pulseKey) pulseFramePill(pulseKey);
    };
    previewCol.querySelector('#osfFrInlineTitleBtn')?.addEventListener('click', () => {
      selectedFrameEl = 'title';
      score._lastFrameSelectedEl = 'title';
      renderFrameElControls('title');
      requestAnimationFrame(() => {
        drawFramePreview();
        const inp = elEditor.querySelector('#osfFrElTitleInp');
        if (inp) { inp.focus(); inp.select(); }
      });
    });

    const drawRoundedBoxPath = (ctx, x, y, w, h, r) => {
      const rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, w, h, rr);
      } else {
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + w, y, x + w, y + h, rr);
        ctx.arcTo(x + w, y + h, x, y + h, rr);
        ctx.arcTo(x, y + h, x, y, rr);
        ctx.arcTo(x, y, x + w, y, rr);
        ctx.closePath();
      }
    };

    const drawSchematicStaveLines = (ctx, x, y, w, h, staffMode, lineCol) => {
      const padX = Math.max(8, Math.min(20, w * 0.035));
      const x0 = x + padX;
      const x1 = x + w - padX;
      if (x1 <= x0 + 12 || h < 18) return;
      ctx.save();
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = 1;
      const drawGroup = (topY, botY, count) => {
        if (botY <= topY + 2) return;
        for (let i = 0; i < count; i++) {
          const yy = Math.round(topY + ((botY - topY) * i) / Math.max(1, count - 1)) + 0.5;
          ctx.beginPath();
          ctx.moveTo(x0, yy);
          ctx.lineTo(x1, yy);
          ctx.stroke();
        }
      };
      if (staffMode === 'standard') {
        drawGroup(y + h * 0.28, y + h * 0.72, 5);
      } else if (staffMode === 'tab') {
        drawGroup(y + h * 0.24, y + h * 0.76, 6);
      } else if (staffMode === 'jianpu') {
        const yy = Math.round(y + h * 0.56) + 0.5;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(x0, yy);
        ctx.lineTo(x1, yy);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (staffMode === 'tab_jianpu') {
        drawGroup(y + h * 0.18, y + h * 0.62, 6);
        const yy = Math.round(y + h * 0.80) + 0.5;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(x0, yy);
        ctx.lineTo(x1, yy);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (staffMode === 'std_jianpu') {
        drawGroup(y + h * 0.18, y + h * 0.60, 5);
        const yy = Math.round(y + h * 0.80) + 0.5;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(x0, yy);
        ctx.lineTo(x1, yy);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        drawGroup(y + h * 0.16, y + h * 0.42, 5);
        drawGroup(y + h * 0.55, y + h * 0.85, 6);
      }
      ctx.restore();
    };

    const drawFreeLaneStrip = (ctx, x, y, w, h, opts) => {
      const { accent, alpha, staffMode, title, sub, badge, muted, isDarkUi } = opts;
      ctx.save();
      const effAlpha = Math.max(0.24, Math.min(0.92, alpha * (muted ? 0.50 : 0.84)));
      drawRoundedBoxPath(ctx, x, y, w, h, 10);
      ctx.fillStyle = isDarkUi
        ? `rgba(24, 29, 40, ${effAlpha})`
        : `rgba(255, 255, 255, ${effAlpha})`;
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 2, y + 2, Math.max(1, w - 4), Math.max(1, h - 4));
      ctx.clip();
      drawSchematicStaveLines(
        ctx, x, y, w, h, staffMode,
        isDarkUi ? 'rgba(203, 213, 225, 0.16)' : 'rgba(20, 23, 31, 0.11)'
      );
      if (badge && w >= 120 && h >= 34) {
        ctx.font = '700 10px "Inter", "OpenScoreFlow CJK", sans-serif';
        const bw = Math.min(w - 20, ctx.measureText(badge).width + 14);
        drawRoundedBoxPath(ctx, x + 10, y + 7, bw, 18, 9);
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge, x + 17, y + 16);
      }
      const titleSize = Math.max(12, Math.min(18, Math.round(Math.min(w * 0.065, h * 0.30))));
      const subSize = Math.max(10, Math.min(12, Math.round(titleSize * 0.70)));
      const showSub = Boolean(sub && h >= 44 && w >= 130);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isDarkUi ? '#F1F5F9' : '#14171F';
      ctx.font = `700 ${titleSize}px "Inter", "OpenScoreFlow CJK", sans-serif`;
      ctx.fillText(title, x + w * 0.5, showSub ? (y + h * 0.5 - subSize * 0.68) : (y + h * 0.5));
      if (showSub) {
        ctx.fillStyle = isDarkUi ? '#CBD5E1' : accent;
        ctx.font = `600 ${subSize}px "Inter", "OpenScoreFlow CJK", sans-serif`;
        ctx.fillText(sub, x + w * 0.5, y + h * 0.5 + titleSize * 0.62);
      }
      ctx.restore();
      ctx.restore();
    };

    const drawProportionExampleCard = (ctx, x, y, w, h, isFullStrip, alpha = 1) => {
      ctx.save();
      const rootCs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
      const isDarkUi = typeof document !== 'undefined' && document.documentElement.getAttribute('data-ui-scheme') === 'dark';
      const accentCol = rootCs?.getPropertyValue('--osf-accent')?.trim() || '#0071E3';
      const curSplit = Boolean(canSplit && splitHlp.isParallelSplitActive(score));
      const curVs = curSplit ? splitHlp.ensureVoiceSplitConfig(score) : null;
      const scPct = Math.round((box.scale ?? 1) * 100);

      if (isFullStrip) {
        const stats = getFreeRatioStats();
        if (curSplit && curVs) {
          const ctxA = splitHlp.resolveSplitLaneContext(score, curVs.laneA, 0);
          const ctxB = splitHlp.resolveSplitLaneContext(score, curVs.laneB, 1);
          const modeA = staffShortLabel(ctxA.effStaffMode);
          const modeB = staffShortLabel(ctxB.effStaffMode);
          const colA = accentCol;
          const colB = '#0D9488';
          if (curVs.layout === 'side_by_side') {
            const gap = Math.max(8, Math.min(24, w * 0.028 * (curVs.gapScale || 1)));
            const splitFrac = Math.max(0.35, Math.min(0.65, (curVs.splitPct || 50) / 100));
            const wA = Math.max(40, (w - gap) * splitFrac);
            const wB = Math.max(40, w - gap - wA);
            drawFreeLaneStrip(ctx, x, y, wA, h, {
              accent: colA, alpha, staffMode: ctxA.effStaffMode, isDarkUi,
              badge: `左 · ${modeA}`,
              title: ctxA.fullLabel,
              sub: `${ctxA.isDrumLane ? '鼓谱' : modeA}${curVs.laneA.muted ? ' · 已静音' : ''}`,
              muted: curVs.laneA.muted
            });
            drawFreeLaneStrip(ctx, x + wA + gap, y, wB, h, {
              accent: colB, alpha, staffMode: ctxB.effStaffMode, isDarkUi,
              badge: `右 · ${modeB}`,
              title: ctxB.fullLabel,
              sub: `${ctxB.isDrumLane ? '鼓谱' : modeB}${curVs.laneB.muted ? ' · 已静音' : ''}`,
              muted: curVs.laneB.muted
            });
          } else {
            const brkW = 12;
            const sx = x + brkW;
            const sw = Math.max(60, w - brkW);
            const gap = Math.max(8, Math.min(28, h * 0.08 * (curVs.gapScale || 1)));
            const bal = Math.max(0.35, Math.min(0.65, (curVs.balancePct || 50) / 100));
            const hA = Math.max(32, (h - gap) * bal);
            const hB = Math.max(32, h - gap - hA);
            ctx.save();
            ctx.strokeStyle = isDarkUi ? 'rgba(226, 232, 240, 0.72)' : 'rgba(20, 23, 31, 0.62)';
            ctx.lineWidth = 2.4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(x + 9, y + 6);
            ctx.lineTo(x + 2, y + 10);
            ctx.lineTo(x + 2, y + h - 10);
            ctx.lineTo(x + 9, y + h - 6);
            ctx.stroke();
            ctx.restore();
            drawFreeLaneStrip(ctx, sx, y, sw, hA, {
              accent: colA, alpha, staffMode: ctxA.effStaffMode, isDarkUi,
              badge: `上行 · ${ctxA.shortLabel}`,
              title: `${ctxA.fullLabel} (${ctxA.isDrumLane ? '鼓谱' : modeA})`,
              sub: curVs.laneA.muted ? '已静音 · 仅作画面参考' : `权重 ${Math.round(bal * 100)}% · 缩放 ${Math.round((curVs.laneA.scale || 1) * 100)}%`,
              muted: curVs.laneA.muted
            });
            drawFreeLaneStrip(ctx, sx, y + hA + gap, sw, hB, {
              accent: colB, alpha, staffMode: ctxB.effStaffMode, isDarkUi,
              badge: `下行 · ${ctxB.shortLabel}`,
              title: `${ctxB.fullLabel} (${ctxB.isDrumLane ? '鼓谱' : modeB})`,
              sub: curVs.laneB.muted ? '已静音 · 仅作画面参考' : `权重 ${Math.round((1 - bal) * 100)}% · 缩放 ${Math.round((curVs.laneB.scale || 1) * 100)}%`,
              muted: curVs.laneB.muted
            });
          }
        } else {
          const curStaff = score.onlyDrums ? 'standard' : (typeof state !== 'undefined' ? (state.staffMode || 'both') : 'both');
          const modeLbl = score.matteOnly ? '原图抠图' : (score.onlyDrums ? '架子鼓谱' : staffShortLabel(curStaff));
          drawFreeLaneStrip(ctx, x, y, w, h, {
            accent: accentCol, alpha, staffMode: curStaff, isDarkUi,
            badge: score.frameSetup.ratioMode === 'custom' ? '手动自由比例' : '自动最佳原比例',
            title: '谱面示例',
            sub: `${modeLbl} · ${stats.ratio.toFixed(2)}:1 · 约 ${stats.estW}×${stats.estH} · 缩放 ${scPct}%`,
            muted: false
          });
        }
        ctx.restore();
        return;
      }

      const rad = 10;
      const fillAlpha = Math.max(0.28, Math.min(0.92, alpha * 0.86));
      drawRoundedBoxPath(ctx, x, y, w, h, rad);
      ctx.fillStyle = `rgba(255, 255, 255, ${fillAlpha})`;
      ctx.fill();
      ctx.strokeStyle = accentCol;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Subtle dashed horizontal center guide
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 2, y + 2, Math.max(1, w - 4), Math.max(1, h - 4));
      ctx.clip();
      if (curSplit && curVs && curVs.layout === 'side_by_side') {
        const divX = Math.round(x + w * Math.max(0.35, Math.min(0.65, (curVs.splitPct || 50) / 100))) + 0.5;
        drawSchematicStaveLines(ctx, x, y, divX - x, h, 'tab', 'rgba(0, 113, 227, 0.14)');
        drawSchematicStaveLines(ctx, divX, y, x + w - divX, h, 'tab', 'rgba(13, 148, 136, 0.14)');
        ctx.strokeStyle = 'rgba(0, 113, 227, 0.42)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(divX, y + 6);
        ctx.lineTo(divX, y + h - 6);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (curSplit && curVs) {
        const bal = Math.max(0.35, Math.min(0.65, (curVs.balancePct || 50) / 100));
        const divY = Math.round(y + h * bal) + 0.5;
        drawSchematicStaveLines(ctx, x + 8, y + 2, w - 12, divY - y - 3, 'tab', 'rgba(0, 113, 227, 0.15)');
        drawSchematicStaveLines(ctx, x + 8, divY + 2, w - 12, y + h - divY - 4, 'tab', 'rgba(13, 148, 136, 0.15)');
        ctx.strokeStyle = 'rgba(0, 113, 227, 0.42)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(x + 12, divY);
        ctx.lineTo(x + w - 12, divY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(20, 23, 31, 0.48)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + 6);
        ctx.lineTo(x + 8, y + h - 6);
        ctx.stroke();
      } else {
        const midY = Math.round(y + h * 0.5) + 0.5;
        ctx.strokeStyle = isDarkUi ? 'rgba(51, 65, 85, 0.28)' : 'rgba(0, 113, 227, 0.24)';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(x + 12, midY);
        ctx.lineTo(x + w - 12, midY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Crisp center typography: "谱面示例" + live proportion readout
      const wPct = Math.round(box.widthPct || 94);
      const hPct = Math.round(box.heightPct || 26);
      const titleSize = Math.max(13, Math.min(20, Math.round(Math.min(w * 0.08, h * 0.34))));
      const subSize = Math.max(10, Math.min(12.5, Math.round(titleSize * 0.68)));
      const showSub = h >= 44 && w >= 120;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#14171F';
      ctx.font = `700 ${titleSize}px "Inter", "OpenScoreFlow CJK", sans-serif`;
      ctx.fillText(curSplit ? '双声部并行谱面' : '谱面示例', x + w * 0.5, showSub ? (y + h * 0.5 - subSize * 0.72) : (y + h * 0.5));
      if (showSub) {
        ctx.fillStyle = isDarkUi ? '#334155' : accentCol;
        ctx.font = `600 ${subSize}px "Inter", "OpenScoreFlow CJK", sans-serif`;
        const subTxt = `宽 ${wPct}% × 高 ${hPct}% · 缩放 ${scPct}% · 拖边微调`;
        ctx.fillText(subTxt, x + w * 0.5, y + h * 0.5 + titleSize * 0.64);
      }
      ctx.restore();

      // Sleek Apple-style resize handles on corners & edges (framed composite mode)
      const pts = [
        [x, y], [x + w * 0.5, y], [x + w, y],
        [x, y + h * 0.5], [x + w, y + h * 0.5],
        [x, y + h], [x + w * 0.5, y + h], [x + w, y + h]
      ];
      for (const [hx, hy] of pts) {
        ctx.beginPath();
        ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = accentCol;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    };

    const hitTestOvHandle = (mx, my, ov) => {
      if (!ov) return null;
      const handles = [
        ['nw', ov.x, ov.y],
        ['ne', ov.x + ov.w, ov.y],
        ['sw', ov.x, ov.y + ov.h],
        ['se', ov.x + ov.w, ov.y + ov.h],
        ['n', ov.x + ov.w * 0.5, ov.y],
        ['s', ov.x + ov.w * 0.5, ov.y + ov.h],
        ['w', ov.x, ov.y + ov.h * 0.5],
        ['e', ov.x + ov.w, ov.y + ov.h * 0.5]
      ];
      for (const [key, hx, hy] of handles) {
        if (Math.hypot(mx - hx, my - hy) <= HANDLE_HIT_R) return key;
      }
      if (mx >= ov.x && mx <= ov.x + ov.w && my >= ov.y && my <= ov.y + ov.h) return 'move';
      return 'move';
    };
    const cursorForDragMode = (mode) => {
      if (mode === 'nw' || mode === 'se') return 'nwse-resize';
      if (mode === 'ne' || mode === 'sw') return 'nesw-resize';
      if (mode === 'n' || mode === 's') return 'ns-resize';
      if (mode === 'w' || mode === 'e') return 'ew-resize';
      return 'grab';
    };

    const drawChecker = (ctx, x, y, w, h, cell = 14) => {
      ctx.save();
      const effInk = typeof resolveEffectiveInkForChecker === 'function' ? resolveEffectiveInkForChecker(score) : '#1d1d1f';
      const toneOv = score?.stageAppearance?.checkerTone || (typeof state !== 'undefined' ? state.checkerToneOverride : 'auto') || 'auto';
      const tone = typeof computeCheckerToneForInk === 'function'
        ? computeCheckerToneForInk(effInk, toneOv)
        : ((typeof document !== 'undefined' && document.documentElement.getAttribute('data-ui-scheme') === 'dark') ? 'dark' : 'light');
      const isDarkChecker = tone === 'dark';
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillStyle = isDarkChecker ? '#1E2430' : '#E8EBF0';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = isDarkChecker ? '#2C3444' : '#CFD5DF';
      for (let yy = y; yy < y + h; yy += cell) {
        for (let xx = x; xx < x + w; xx += cell) {
          if ((((xx - x) / cell + (yy - y) / cell) | 0) % 2 === 0) {
            ctx.fillRect(xx, yy, cell, cell);
          }
        }
      }
      ctx.restore();
    };

    const computeFrameRect = (cw, ch) => {
      const aspect = parseAspectRatioValue(activeMode, hasVideo);
      const pad = 22;
      const availW = Math.max(120, cw - pad * 2);
      const availH = Math.max(120, ch - pad * 2);
      let fw = availW;
      let fh = fw / aspect;
      if (fh > availH) {
        fh = availH;
        fw = fh * aspect;
      }
      return { x: (cw - fw) / 2, y: (ch - fh) / 2, w: fw, h: fh, aspect };
    };

    const drawFramePreview = () => {
      if (!cnv || !host) return;
      const rect = host.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.max(280, Math.round(rect.width || 620));
      const ch = Math.max(240, Math.round(rect.height || 400));
      if (cnv.width !== Math.round(cw * dpr) || cnv.height !== Math.round(ch * dpr)) {
        cnv.width = Math.round(cw * dpr);
        cnv.height = Math.round(ch * dpr);
      }
      const ctx = cnv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      const rootCs = typeof document !== 'undefined' ? getComputedStyle(document.documentElement) : null;
      ctx.fillStyle = rootCs?.getPropertyValue('--osf-bg')?.trim() || '#E9ECF1';
      ctx.fillRect(0, 0, cw, ch);

      if (isScoreOnly) {
        // Full-bleed borderless transparent checkerboard — no fixed video frame rectangle
        drawChecker(ctx, 0, 0, cw, ch, 14);
        const isDarkUi = typeof document !== 'undefined' && document.documentElement.getAttribute('data-ui-scheme') === 'dark';
        const stats = getFreeRatioStats();
        const padX = Math.max(18, Math.round(cw * 0.055));
        const padTop = 38;
        const padBot = Math.max(20, Math.round(ch * 0.08));
        const availW = Math.max(120, cw - padX * 2);
        const availH = Math.max(90, ch - padTop - padBot);
        let sw = availW;
        let sh = sw / stats.ratio;
        if (sh > availH) {
          sh = availH;
          sw = sh * stats.ratio;
        }
        const sx = (cw - sw) / 2;
        const sy = padTop + (availH - sh) / 2;
        lastOvRect = { x: sx, y: sy, w: sw, h: sh };
        drawProportionExampleCard(ctx, sx, sy, sw, sh, true, box.scoreOpacity ?? 1);
        const freeAccent = rootCs?.getPropertyValue('--osf-accent')?.trim() || '#0071E3';
        for (const [hx, hy] of [[sx, sy + sh * 0.5], [sx + sw, sy + sh * 0.5], [sx + sw * 0.5, sy], [sx + sw * 0.5, sy + sh]]) {
          ctx.beginPath();
          ctx.arc(hx, hy, 4.4, 0, Math.PI * 2);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.strokeStyle = freeAccent;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        drawInteractiveElementSlots(ctx, { x: 0, y: 0, w: cw, h: ch }, lastOvRect, isDarkUi);

        const label = `无固定框 · 透明底 · ${score.frameSetup.ratioMode === 'custom' ? '手动' : '最佳原比例'} ${stats.ratio.toFixed(2)}:1`;
        ctx.save();
        ctx.font = '600 11px "Inter", "OpenScoreFlow CJK", sans-serif';
        const pw = Math.min(cw - 24, ctx.measureText(label).width + 18);
        drawRoundedBoxPath(ctx, 12, 10, pw, 22, 11);
        ctx.fillStyle = isDarkUi ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.88)';
        ctx.fill();
        ctx.strokeStyle = isDarkUi ? 'rgba(148, 163, 184, 0.28)' : 'rgba(20, 23, 31, 0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = isDarkUi ? '#E2E8F0' : '#334155';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, 21, 21);
        ctx.restore();
        return;
      }

      const fr = computeFrameRect(cw, ch);
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = '#111827';
      ctx.fillRect(fr.x, fr.y, fr.w, fr.h);
      ctx.restore();

      // Video / framed composite preview
      ctx.save();
      ctx.beginPath();
      ctx.rect(fr.x, fr.y, fr.w, fr.h);
      ctx.clip();
      if (hasVideo && state.vidElement && state.vidElement.readyState >= 2) {
        const vw = state.vidElement.videoWidth || 16;
        const vh = state.vidElement.videoHeight || 9;
        const vFit = Math.max(fr.w / vw, fr.h / vh);
        const dw = vw * vFit;
        const dh = vh * vFit;
        ctx.drawImage(state.vidElement, fr.x + (fr.w - dw) / 2, fr.y + (fr.h - dh) / 2, dw, dh);
      } else {
        const grad = ctx.createLinearGradient(fr.x, fr.y, fr.x + fr.w, fr.y + fr.h);
        grad.addColorStop(0, '#181C24');
        grad.addColorStop(1, '#262C38');
        ctx.fillStyle = grad;
        ctx.fillRect(fr.x, fr.y, fr.w, fr.h);
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.font = '600 12px "Inter", "OpenScoreFlow CJK", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`实拍视频画幅示意 (${activeMode === 'native_vid' ? '原片比例' : activeMode})`, fr.x + fr.w / 2, fr.y + Math.min(32, fr.h * 0.16));
      }

      // Subtle short-video safe-area guides for vertical frames (9:16 / 3:4)
      if (fr.aspect < 0.88) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        const topSafe = fr.y + fr.h * 0.10;
        const botSafe = fr.y + fr.h * 0.84;
        const rightSafe = fr.x + fr.w * 0.86;
        ctx.beginPath();
        ctx.moveTo(fr.x, topSafe); ctx.lineTo(fr.x + fr.w, topSafe);
        ctx.moveTo(fr.x, botSafe); ctx.lineTo(fr.x + fr.w, botSafe);
        ctx.moveTo(rightSafe, topSafe); ctx.lineTo(rightSafe, botSafe);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.font = '500 9.5px "Inter", "OpenScoreFlow CJK", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('短视频安全区参考', fr.x + fr.w - 8, topSafe - 5);
        ctx.restore();
      }

      // Draw score overlay rectangle
      const ovW = Math.max(48, fr.w * ((box.widthPct || 94) / 100));
      const ovH = Math.max(30, fr.h * ((box.heightPct || 26) / 100));
      const ovX = fr.x + Math.max(0, Math.min(fr.w - ovW, (box.cx ?? 0.5) * fr.w - ovW / 2));
      const ovY = fr.y + Math.max(0, Math.min(fr.h - ovH, (box.cy ?? 0.80) * fr.h - ovH / 2));
      lastOvRect = { x: ovX, y: ovY, w: ovW, h: ovH };

      drawProportionExampleCard(ctx, ovX, ovY, ovW, ovH, false, box.scoreOpacity ?? 1);
      const chipAboveStrip = lastOvRect.h < 82 || lastOvRect.w < 250;
      drawInteractiveElementSlots(ctx, fr, lastOvRect, chipAboveStrip, true);

      if (snapLines.v) {
        ctx.strokeStyle = 'rgba(0, 113, 227, 0.85)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(fr.x + fr.w / 2, fr.y);
        ctx.lineTo(fr.x + fr.w / 2, fr.y + fr.h);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (snapLines.h) {
        ctx.strokeStyle = 'rgba(0, 113, 227, 0.85)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(fr.x, fr.y + fr.h / 2);
        ctx.lineTo(fr.x + fr.w, fr.y + fr.h / 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    };

    const persistFrameChanges = () => {
      if (typeof saveClipPlacement === 'function') saveClipPlacement();
      else if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
    };

    const syncFrameBoxOutputs = () => {
      const mapping = {
        widthPct: [Math.round(box.widthPct || 94), `${Math.round(box.widthPct || 94)}%`],
        heightPct: [Math.round(box.heightPct || 26), `${Math.round(box.heightPct || 26)}%`],
        cy: [Math.round((box.cy ?? 0.80) * 100), `${Math.round((box.cy ?? 0.80) * 100)}%`]
      };
      for (const [k, [val, label]] of Object.entries(mapping)) {
        const inp = ctrlCol.querySelector(`[data-fbox="${k}"]`);
        if (inp) {
          inp.value = String(val);
          const out = inp.parentElement?.querySelector('output');
          if (out) out.textContent = label;
        }
      }
    };

    cnv.addEventListener('pointerdown', (e) => {
      const pt = getCanvasLocalPt(e);
      const mx = pt.x;
      const my = pt.y;
      dragMovedPx = 0;
      const hitEl = hitTestFrameElement(mx, my);
      if (hitEl) {
        if (hitEl === 'title' || hitEl === 'chords' || hitEl === 'metronome') {
          const st = getElStates();
          dragMode = `el-${hitEl}`;
          cnv.setPointerCapture?.(e.pointerId);
          dragStart = {
            x: e.clientX,
            y: e.clientY,
            elKey: hitEl,
            offX: hitEl === 'title' ? (Number(st.se.titleOffsetX) || 0) : (hitEl === 'chords' ? (Number(st.se.chordOffsetX) || 0) : (Number(st.mv.offsetX) || 0)),
            offY: hitEl === 'title' ? (Number(st.se.titleOffsetY) || 0) : (hitEl === 'chords' ? (Number(st.se.chordOffsetY) || 0) : (Number(st.mv.offsetY) || 0))
          };
          cnv.style.cursor = 'grabbing';
          return;
        }
        selectedFrameEl = hitEl;
        score._lastFrameSelectedEl = hitEl;
        renderFrameElControls(hitEl);
        requestAnimationFrame(drawFramePreview);
        return;
      }
      if (isScoreOnly) {
        if (lastOvRect) {
          const nearE = Math.abs(mx - (lastOvRect.x + lastOvRect.w)) <= HANDLE_HIT_R && my >= lastOvRect.y && my <= lastOvRect.y + lastOvRect.h;
          const nearW = Math.abs(mx - lastOvRect.x) <= HANDLE_HIT_R && my >= lastOvRect.y && my <= lastOvRect.y + lastOvRect.h;
          const nearS = Math.abs(my - (lastOvRect.y + lastOvRect.h)) <= HANDLE_HIT_R && mx >= lastOvRect.x && mx <= lastOvRect.x + lastOvRect.w;
          const nearN = Math.abs(my - lastOvRect.y) <= HANDLE_HIT_R && mx >= lastOvRect.x && mx <= lastOvRect.x + lastOvRect.w;
          const fMode = nearE ? 'free-e' : (nearW ? 'free-w' : (nearS ? 'free-s' : (nearN ? 'free-n' : null)));
          if (fMode) {
            dragMode = fMode;
            cnv.setPointerCapture?.(e.pointerId);
            dragStart = { x: e.clientX, y: e.clientY, ratio: getFreeRatioStats().ratio, w: lastOvRect.w, h: lastOvRect.h };
            return;
          }
          if (mx >= lastOvRect.x && mx <= lastOvRect.x + lastOvRect.w && my >= lastOvRect.y && my <= lastOvRect.y + lastOvRect.h) {
            selectedFrameEl = 'score';
            score._lastFrameSelectedEl = 'score';
            renderFrameElControls('score');
            requestAnimationFrame(drawFramePreview);
          }
        }
        return;
      }
      dragMode = hitTestOvHandle(mx, my, lastOvRect) || 'move';
      cnv.setPointerCapture?.(e.pointerId);
      dragStart = {
        x: e.clientX,
        y: e.clientY,
        cx: box.cx ?? 0.5,
        cy: box.cy ?? 0.80,
        widthPct: box.widthPct || 94,
        heightPct: box.heightPct || 26
      };
      cnv.style.cursor = dragMode === 'move' ? 'grabbing' : cursorForDragMode(dragMode);
    });
    cnv.addEventListener('pointermove', (e) => {
      const pt = getCanvasLocalPt(e);
      if (!dragMode || !dragStart) {
        const hEl = hitTestFrameElement(pt.x, pt.y);
        if (hEl) {
          cnv.style.cursor = (hEl === 'title' || hEl === 'chords' || hEl === 'metronome') ? 'grab' : 'pointer';
          return;
        }
        if (isScoreOnly && lastOvRect) {
          const nearEW = (Math.abs(pt.x - lastOvRect.x) <= HANDLE_HIT_R || Math.abs(pt.x - (lastOvRect.x + lastOvRect.w)) <= HANDLE_HIT_R) && pt.y >= lastOvRect.y && pt.y <= lastOvRect.y + lastOvRect.h;
          const nearNS = (Math.abs(pt.y - lastOvRect.y) <= HANDLE_HIT_R || Math.abs(pt.y - (lastOvRect.y + lastOvRect.h)) <= HANDLE_HIT_R) && pt.x >= lastOvRect.x && pt.x <= lastOvRect.x + lastOvRect.w;
          cnv.style.cursor = nearEW ? 'ew-resize' : (nearNS ? 'ns-resize' : 'pointer');
          return;
        }
        if (!isScoreOnly && lastOvRect) {
          const hover = hitTestOvHandle(pt.x, pt.y, lastOvRect);
          cnv.style.cursor = cursorForDragMode(hover);
        } else {
          cnv.style.cursor = 'default';
        }
        return;
      }
      const md = window.OsfViewport?.mapClientDelta ? window.OsfViewport.mapClientDelta(e.clientX - dragStart.x, e.clientY - dragStart.y) : { dx: e.clientX - dragStart.x, dy: e.clientY - dragStart.y };
      dragMovedPx = Math.max(dragMovedPx, Math.hypot(md.dx, md.dy));
      if (dragMode.startsWith('el-')) {
        if (dragMovedPx < 4) return;
        const st = getElStates();
        const dxV = Math.round(md.dx * 3.2);
        const dyV = Math.round(md.dy * 3.2);
        if (dragStart.elKey === 'title') {
          st.se.titleOffsetX = Math.max(-180, Math.min(180, dragStart.offX + dxV));
          st.se.titleOffsetY = Math.max(-48, Math.min(80, dragStart.offY + dyV));
        } else if (dragStart.elKey === 'chords') {
          st.se.chordOffsetX = Math.max(-140, Math.min(140, dragStart.offX + dxV));
          st.se.chordOffsetY = Math.max(-60, Math.min(60, dragStart.offY + dyV));
        } else if (dragStart.elKey === 'metronome') {
          st.mv.offsetX = Math.max(-200, Math.min(200, dragStart.offX + dxV));
          st.mv.offsetY = Math.max(-140, Math.min(140, dragStart.offY + dyV));
        }
        drawFramePreview();
        return;
      }
      if (dragMode.startsWith('free-')) {
        let nw = dragStart.w;
        let nh = dragStart.h;
        if (dragMode === 'free-e') nw = Math.max(80, dragStart.w + md.dx * 2);
        else if (dragMode === 'free-w') nw = Math.max(80, dragStart.w - md.dx * 2);
        else if (dragMode === 'free-s') nh = Math.max(40, dragStart.h + md.dy * 2);
        else if (dragMode === 'free-n') nh = Math.max(40, dragStart.h - md.dy * 2);
        score.frameSetup.ratioMode = 'custom';
        score.frameSetup.customAspect = +Math.max(0.80, Math.min(4.50, nw / Math.max(30, nh))).toFixed(2);
        updateFreeRatioReadouts();
        drawFramePreview();
        return;
      }
      const fr = computeFrameRect(pt.w || 620, pt.h || 400);
      const dxNorm = md.dx / Math.max(40, fr.w);
      const dyNorm = md.dy / Math.max(40, fr.h);
      if (dragMode === 'move') {
        let ncx = Math.max(0.08, Math.min(0.92, dragStart.cx + dxNorm));
        let ncy = Math.max(0.08, Math.min(0.92, dragStart.cy + dyNorm));
        snapLines = { v: Math.abs(ncx - 0.5) < 0.025, h: Math.abs(ncy - 0.5) < 0.025 };
        if (snapLines.v) ncx = 0.5;
        if (snapLines.h) ncy = 0.5;
        box.cx = +ncx.toFixed(3);
        box.cy = +ncy.toFixed(3);
      } else {
        let wP = dragStart.widthPct;
        let hP = dragStart.heightPct;
        let ncx = dragStart.cx;
        let ncy = dragStart.cy;
        if (dragMode.includes('e')) {
          wP = Math.max(30, Math.min(100, dragStart.widthPct + dxNorm * 100));
          ncx = dragStart.cx + (wP - dragStart.widthPct) / 200;
        } else if (dragMode.includes('w')) {
          wP = Math.max(30, Math.min(100, dragStart.widthPct - dxNorm * 100));
          ncx = dragStart.cx - (wP - dragStart.widthPct) / 200;
        }
        if (dragMode.includes('s')) {
          hP = Math.max(12, Math.min(82, dragStart.heightPct + dyNorm * 100));
          ncy = dragStart.cy + (hP - dragStart.heightPct) / 200;
        } else if (dragMode.includes('n')) {
          hP = Math.max(12, Math.min(82, dragStart.heightPct - dyNorm * 100));
          ncy = dragStart.cy - (hP - dragStart.heightPct) / 200;
        }
        box.widthPct = Math.round(wP);
        box.heightPct = Math.round(hP);
        box.cx = +Math.max(0.08, Math.min(0.92, ncx)).toFixed(3);
        box.cy = +Math.max(0.08, Math.min(0.92, ncy)).toFixed(3);
        snapLines = { v: Math.abs(box.cx - 0.5) < 0.015, h: Math.abs(box.cy - 0.5) < 0.015 };
      }
      syncFrameBoxOutputs();
      drawFramePreview();
    });
    const endDrag = () => {
      if (!dragMode) return;
      const finishedMode = dragMode;
      const finishedStart = dragStart;
      const wasClick = dragMovedPx < 5;
      dragMode = null;
      dragStart = null;
      snapLines = { v: false, h: false };
      cnv.style.cursor = 'grab';
      if (finishedMode.startsWith('el-') && finishedStart?.elKey) {
        selectedFrameEl = finishedStart.elKey;
        score._lastFrameSelectedEl = selectedFrameEl;
        if (!wasClick) syncElToLayout();
        renderFrameElControls(selectedFrameEl);
        if (wasClick && selectedFrameEl === 'title') {
          requestAnimationFrame(() => {
            const inp = elEditor.querySelector('#osfFrElTitleInp');
            if (inp) { inp.focus(); inp.select(); }
          });
        }
      } else if (finishedMode.startsWith('free-')) {
        selectedFrameEl = 'score';
        score._lastFrameSelectedEl = 'score';
        persistFrameChanges();
        renderFrameElControls();
      } else {
        if (wasClick) {
          selectedFrameEl = 'score';
          score._lastFrameSelectedEl = 'score';
          renderFrameElControls('score');
        } else {
          persistFrameChanges();
          if (selectedFrameEl === 'score') renderFrameElControls();
        }
      }
      requestAnimationFrame(drawFramePreview);
    };
    cnv.addEventListener('pointerup', endDrag);
    cnv.addEventListener('pointercancel', endDrag);
    cnv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const nextScale = Math.max(0.65, Math.min(1.8, (box.scale ?? 1) * (e.deltaY < 0 ? 1.05 : 0.95)));
      box.scale = +nextScale.toFixed(2);
      const scInp = ctrlCol.querySelector('[data-fbox="scale"]');
      if (scInp) {
        scInp.value = String(Math.round(box.scale * 100));
        const out = scInp.parentElement?.querySelector('output');
        if (out) out.textContent = `${Math.round(box.scale * 100)}%`;
      }
      persistFrameChanges();
      drawFramePreview();
    }, { passive: false });

    // Aspect buttons
    for (const b of ctrlCol.querySelectorAll('[data-faspect]')) {
      b.onclick = () => {
        const m = b.dataset.faspect;
        if (m === 'native_vid' && !hasVideo) {
          showToast?.('请先导入实拍视频，系统将自动贴合原片比例');
          document.getElementById('fileInputLocalVideo')?.click();
          return;
        }
        score.frameSetup.mode = m;
        if (typeof applyVideoStudioAspectRatioSync === 'function') {
          applyVideoStudioAspectRatioSync(m, false);
        } else if (typeof state !== 'undefined') {
          state.vidAspectMode = m;
        }
        window.WorkbenchShell?.syncFrameModeToExport?.(m);
        persistFrameChanges();
        renderFrameSetupStep(container, score);
      };
    }
    for (const b of ctrlCol.querySelectorAll('[data-fpos]')) {
      b.onclick = () => {
        box.cx = 0.5;
        box.cy = Number(b.dataset.fpos);
        persistFrameChanges();
        renderFrameSetupStep(container, score);
      };
    }
    for (const inp of ctrlCol.querySelectorAll('[data-fbox]')) {
      const key = inp.dataset.fbox;
      const out = inp.parentElement?.querySelector('output');
      inp.oninput = () => {
        const val = Number(inp.value);
        if (key === 'cy' || key === 'scale' || key === 'scoreOpacity') box[key] = +(val / 100).toFixed(3);
        else box[key] = Math.round(val);
        if (out) out.textContent = `${Math.round(val)}%`;
        drawFramePreview();
      };
      inp.onchange = () => {
        persistFrameChanges();
      };
    }

    const updateFreeRatioReadouts = () => {
      const st = getFreeRatioStats();
      const ro = ctrlCol.querySelector('#osfFrFreeRatioReadout');
      if (ro) {
        ro.innerHTML = `<span>当前比例 <b>${st.ratio.toFixed(2)}:1</b></span><span>预计导出 <b>${st.estW} × ${st.estH}</b></span>`;
      }
      const sub = previewCol.querySelector('#osfFrBarSub');
      if (sub && isScoreOnly) {
        const sp = Boolean(canSplit && splitHlp.isParallelSplitActive(score));
        sub.textContent = `自由原比例 · 无固定外框${sp ? ' · 双声部并行' : ''} · 约 ${st.estW}×${st.estH}`;
      }
    };
    for (const b of ctrlCol.querySelectorAll('[data-fratiomode]')) {
      b.onclick = () => {
        const m = b.dataset.fratiomode === 'custom' ? 'custom' : 'auto';
        score.frameSetup.ratioMode = m;
        if (m === 'custom' && !(Number(score.frameSetup.customAspect) > 0.4)) {
          score.frameSetup.customAspect = +Math.max(0.80, Math.min(4.50, getFreeRatioStats().ratio)).toFixed(2);
        }
        if (typeof resizeStage === 'function') resizeStage();
        persistFrameChanges();
        renderFrameSetupStep(container, score);
      };
    }
    const customAspInp = ctrlCol.querySelector('#osfFrCustomAspect');
    if (customAspInp) {
      const out = customAspInp.parentElement?.querySelector('output');
      customAspInp.oninput = () => {
        const val = +Math.max(0.80, Math.min(4.50, Number(customAspInp.value) || 2.2)).toFixed(2);
        score.frameSetup.ratioMode = 'custom';
        score.frameSetup.customAspect = val;
        if (out) out.textContent = `${val.toFixed(2)}:1`;
        updateFreeRatioReadouts();
        drawFramePreview();
      };
      customAspInp.onchange = () => {
        if (typeof resizeStage === 'function') resizeStage();
        persistFrameChanges();
      };
    }
    const syncSplitChangeFromStep2 = (rerenderStep) => {
      if (typeof syncScoreActiveVoiceEvents === 'function') syncScoreActiveVoiceEvents(score);
      if (typeof resizeStage === 'function') resizeStage();
      window.StageDirectEditor?.renderDirectOverlay?.();
      if (typeof renderFrameDeterministic === 'function' && typeof state !== 'undefined') {
        renderFrameDeterministic(state.currentTimeSec || 0);
      }
      persistFrameChanges();
      if (rerenderStep) {
        renderFrameSetupStep(container, score);
      } else {
        updateFreeRatioReadouts();
        drawFramePreview();
      }
    };
    for (const b of ctrlCol.querySelectorAll('[data-fsplit]')) {
      b.onclick = () => {
        if (!canSplit || !vsCfg) return;
        const wantSplit = b.dataset.fsplit === 'dual_row';
        vsCfg.enabled = wantSplit;
        if (wantSplit && vsCfg.layout !== 'side_by_side') vsCfg.layout = 'dual_row';
        const nextVoiceMode = wantSplit ? vsCfg.layout : 'merged';
        if (typeof applyVoiceDisplayMode === 'function') {
          applyVoiceDisplayMode(nextVoiceMode, false);
        } else if (typeof state !== 'undefined') {
          state.voiceDisplayMode = nextVoiceMode;
        }
        syncSplitChangeFromStep2(true);
      };
    }
    const bindSplitSel = (id, laneKey, prop) => {
      const el = ctrlCol.querySelector(id);
      if (!el || !vsCfg) return;
      el.onchange = () => {
        vsCfg[laneKey][prop] = el.value;
        syncSplitChangeFromStep2(false);
      };
    };
    bindSplitSel('#osfFrLaneASrc', 'laneA', 'source');
    bindSplitSel('#osfFrLaneAMode', 'laneA', 'staffMode');
    bindSplitSel('#osfFrLaneBSrc', 'laneB', 'source');
    bindSplitSel('#osfFrLaneBMode', 'laneB', 'staffMode');

    const acc = ctrlCol.querySelector('#osfCfMicroTuneAccordion');
    if (acc) {
      acc.ontoggle = () => { microTuneOpen = acc.open; };
    }
    ctrlCol.querySelector('#osfFrPickVideo').onclick = () => document.getElementById('fileInputLocalVideo')?.click();
    ctrlCol.querySelector('#osfFrameGoStage').onclick = () => window.WorkbenchShell?.goStep?.('stage');

    const openCalib = (tool) => {
      confirmViewMode = 'calibrate';
      confirmTool = tool || 'barlines';
      renderConfirmStep(container, { mode: 'calibrate', tool: confirmTool });
    };
    previewCol.querySelector('#osfFrGoBarCalib')?.addEventListener('click', () => openCalib('barlines'));
    previewCol.querySelector('#osfFrGoChordCrop')?.addEventListener('click', () => openCalib('chords'));
    ctrlCol.querySelector('#osfFrOpenBarCalib')?.addEventListener('click', () => openCalib('barlines'));
    ctrlCol.querySelector('#osfFrOpenChordCalib')?.addEventListener('click', () => openCalib('chords'));
    if (typeof window !== 'undefined') {
      if (window._osfFrameThemeRedraw) window.removeEventListener('osf:ui-theme-change', window._osfFrameThemeRedraw);
      window._osfFrameThemeRedraw = () => { if (cnv.isConnected) drawFramePreview(); };
      window.addEventListener('osf:ui-theme-change', window._osfFrameThemeRedraw);
    }

    // Bind collapsed micro-tune fields
    const titleInp = ctrlCol.querySelector('#osfCfTitle');
    if (titleInp) {
      titleInp.onchange = () => {
        const v = titleInp.value.trim();
        score.title = v;
        score.badge = v || '未命名曲谱';
        score.hasAuthoredTitle = Boolean(v);
        ensureSe().visibility.showTitle = Boolean(v);
        syncElToLayout({ explicitTitle: true });
        syncHeaderAndAccordion();
        renderFrameElControls();
        drawFramePreview();
      };
    }
    const bpmInp = ctrlCol.querySelector('#osfCfBpm');
    if (bpmInp) {
      bpmInp.onchange = () => {
        const raw = Number(bpmInp.value) || 96;
        const v = Math.max(30, Math.min(240, typeof formatBpmDisplay === 'function' ? formatBpmDisplay(raw) : Math.round(raw)));
        bpmInp.value = String(v);
        score.confirmMeta.bpmSource = 'manual';
        if (typeof applyUnifiedScoreBpm === 'function') applyUnifiedScoreBpm(v);
        else score.bpm = v;
        persistScoreToBrowserCache?.(score);
        syncHeaderAndAccordion();
        renderFrameElControls();
        drawFramePreview();
      };
    }
    const tapBtn = ctrlCol.querySelector('#osfCfTapBpm');
    if (tapBtn) {
      tapBtn.onclick = () => {
        if (!confirmTapTracker && typeof MatteStructure !== 'undefined') confirmTapTracker = MatteStructure.createTapTempoTracker();
        if (!confirmTapTracker) return;
        const res = confirmTapTracker.tap();
        if (res.bpm) {
          if (bpmInp) bpmInp.value = String(res.bpm);
          score.confirmMeta.bpmSource = 'tap';
          if (typeof applyUnifiedScoreBpm === 'function') applyUnifiedScoreBpm(res.bpm);
          else score.bpm = res.bpm;
          tapBtn.textContent = `Tap ${res.bpm}`;
        } else {
          tapBtn.textContent = '继续点拍…';
        }
      };
    }
    const tsSel = ctrlCol.querySelector('#osfCfTimeSig');
    if (tsSel) {
      tsSel.onchange = () => {
        const [num, den] = tsSel.value.split('/').map(Number);
        if (num > 0 && den > 0) {
          score.beatsPerBar = num;
          score.beatUnit = den;
          for (const m of score.measures || []) m.effectiveBeats = num;
          persistScoreToBrowserCache?.(score);
          window.WorkbenchShell?.updateLcd?.(score, state?.currentTimeSec || 0);
        }
      };
    }
    const capoSel = ctrlCol.querySelector('#osfCfCapo');
    if (capoSel) {
      capoSel.onchange = () => {
        const v = Math.max(0, Math.min(12, Number(capoSel.value) || 0));
        score.capo = v;
        const orig = document.getElementById('capoSelect');
        if (orig) { orig.value = String(v); orig.dispatchEvent(new Event('change')); }
        persistScoreToBrowserCache?.(score);
      };
    }
    for (const tb of ctrlCol.querySelectorAll('[data-tid]')) {
      tb.onclick = () => {
        const sel = document.getElementById('scoreTrack');
        if (sel) { sel.value = tb.dataset.tid; sel.dispatchEvent(new Event('change')); }
        renderFrameSetupStep(container, score);
      };
    }
    for (const btn of ctrlCol.querySelectorAll('[data-stype]')) {
      btn.onclick = () => {
        score.confirmMeta.scoreType = btn.dataset.stype;
        for (const b of ctrlCol.querySelectorAll('[data-stype]')) b.setAttribute('aria-pressed', String(b === btn));
        persistScoreToBrowserCache?.(score);
      };
    }
    const labOcrBtn = ctrlCol.querySelector('#osfCfRunLabOcr');
    if (labOcrBtn) {
      labOcrBtn.onclick = async () => {
        if (typeof switchRasterView !== 'function') return;
        const runNow = async () => {
          labOcrBtn.disabled = true;
          labOcrBtn.textContent = '正在转开源数字谱…';
          try {
            await switchRasterView(score, 'both');
            renderFrameSetupStep(container, score);
            showToast?.('图片谱已转为开源数字谱，可进入导出页保存 GP / MusicXML / MIDI');
          } catch (err) {
            showToast?.(`转谱失败：${err.message || ''}`);
            renderFrameSetupStep(container, score);
          }
        };
        if (!WorkflowPrefs.getLabBetaEnabled() && window.WorkbenchShell?.promptEnableLabBeta) {
          window.WorkbenchShell.promptEnableLabBeta(runNow);
          return;
        }
        await runNow();
      };
    }

    renderFrameElControls();
    requestAnimationFrame(() => {
      drawFramePreview();
    });
  }

  function renderConfirmStep(container, opts = {}) {
    if (!container) return;
    const score = getScore();
    if (!score) return;
    if (opts.mode === 'calibrate') {
      confirmViewMode = 'calibrate';
    } else if (opts.mode === 'frame') {
      confirmViewMode = 'frame';
    } else if (opts.tool === 'chords' || opts.tool === 'barlines' || opts.tool === 'bars') {
      confirmViewMode = 'calibrate';
    } else {
      confirmViewMode = 'frame';
    }
    if (opts.tool === 'chords' || opts.tool === 'barlines') confirmTool = opts.tool;
    else if (opts.tool === 'bars') confirmTool = 'barlines';

    if (confirmViewMode === 'frame') {
      renderFrameSetupStep(container, score);
      return;
    }

    const imgs = (typeof loadedPageImagesMap !== 'undefined' && loadedPageImagesMap.get(score.id)) || [];
    const hasPages = Array.isArray(score.pageDataUrls) && score.pageDataUrls.length > 0;
    if (confirmPageIdx >= Math.max(1, score.pageDataUrls?.length || 1)) confirmPageIdx = 0;
    if (!Array.isArray(score.chordCrops)) score.chordCrops = [];
    if (!score.confirmMeta || typeof score.confirmMeta !== 'object') {
      score.confirmMeta = { bpmSource: 'manual', scoreType: 'auto', confirmed: false };
    }

    const bpmSrcMap = {
      pdf_text: '来自 PDF 文本',
      header_ocr: '来自谱头识别',
      filename: '来自文件名',
      tap: 'Tap 测速',
      manual: '手动确认',
      default: '默认估算（建议确认）'
    };
    const bpmSrcText = bpmSrcMap[score.confirmMeta.bpmSource] || (score.matteOnly ? '请核对速度' : '数字谱原速');
    const timeSigStr = `${score.beatsPerBar || 4}/${score.beatUnit || 4}`;
    const hasVideo = Boolean(typeof state !== 'undefined' && state.vidElement && !state.vidUsingSynthetic4K);
    const hasBgm = Boolean(typeof BgmRuntime !== 'undefined' && BgmRuntime.buffers.has(score.id));

    container.replaceChildren();
    const root = document.createElement('div');
    root.className = 'osf-step-page osf-confirm-page';

    const leftPane = document.createElement('div');
    leftPane.className = 'osf-confirm-canvas-pane';

    if (hasPages) {
      const pageBars = (score.measures || []).filter((m) => m.origBox && (m.origBox.pageIdx || 0) === confirmPageIdx);
      const pageRows = [...new Set(pageBars.map((m) => m.row || 0))].sort((a, b) => a - b);
      const calibNums = Array.isArray(score.confirmMeta?.calibRowNums) ? score.confirmMeta.calibRowNums : [];
      const calibBadgeHtml = calibNums.length >= 2
        ? ` · <strong class="osf-calib-tag">行首小节号差值自校准 (${calibNums.slice(0, 8).join('→')}${calibNums.length > 8 ? '…' : ''})</strong>`
        : '';

      leftPane.innerHTML = `
        <div class="osf-confirm-toolbar">
          <div class="osf-ct-group">
            <button type="button" id="osfBackToFrameSetup" class="osf-mini-btn">← 返回画幅与比例</button>
            <div class="osf-seg-mini" role="tablist" aria-label="确认工具">
              <button type="button" data-ctool="barlines" aria-pressed="${confirmTool === 'barlines'}">${svgIcon(W_ICONS.bars)}<span>小节线核对</span></button>
              <button type="button" data-ctool="chords" aria-pressed="${confirmTool === 'chords'}">${svgIcon(W_ICONS.crop)}<span>框选和弦图</span></button>
              <button type="button" data-ctool="pan" aria-pressed="${confirmTool === 'pan'}"><span>抓手平移</span></button>
            </div>
            ${score.pageDataUrls.length > 1 ? `
              <div class="osf-page-pills">
                ${score.pageDataUrls.map((_, i) => `<button type="button" data-pidx="${i}" aria-pressed="${i === confirmPageIdx}">第${i + 1}页</button>`).join('')}
              </div>
            ` : ''}
          </div>
          <div class="osf-ct-group osf-ct-tools">
            ${confirmTool === 'barlines' ? `
              <label class="osf-inline-range">灵敏度<input type="range" id="osfBarSens" min="0.15" max="0.9" step="0.05" value="${confirmSensitivity}"></label>
              <button type="button" id="osfBtnRescanBars">智能重切本页</button>
              <div class="osf-even-split" title="将本页每行按固定小节数均分">
                <span>每行均分</span>
                ${[2, 3, 4, 5].map((n) => `<button type="button" data-even="${n}">${n}</button>`).join('')}
              </div>
            ` : confirmTool === 'chords' ? `
              <button type="button" id="osfBtnAutoChords" class="osf-btn-primary">自动检测和弦图</button>
              <button type="button" id="osfBtnClearChords">清空和弦框</button>
            ` : `
              <span class="osf-pan-tip">按住谱面可上下左右自由拖动查看</span>
            `}
            <div class="osf-inline-zoom" title="滚轮或双指捏合可直接等比缩放整张谱面">
              <span>缩放</span>
              <input type="range" id="osfCfZoomSlider" min="50" max="400" step="5" value="${Math.round(confirmZoom * 100)}">
              <button type="button" id="osfCfZoomReset">${Math.round(confirmZoom * 100)}%</button>
            </div>
          </div>
        </div>
        <div class="osf-confirm-hint">
          ${confirmTool === 'barlines'
            ? `当前页识别到 ${pageRows.length} 行、${pageBars.length} 小节（全谱共 ${score.measures.length} 小节）${calibBadgeHtml}。滚轮/双指等比放大可超出视口，按住中键或切换「抓手平移」自由拖动，拖动蓝线微调位置，右键合并。`
            : confirmTool === 'chords'
              ? `在原谱图上按住鼠标或手指自由拉框即可裁切出独立和弦图（当前已框选 ${score.chordCrops.length} 个），可在右侧设置顶部常驻或按小节独立切换。`
              : `当前为抓手浏览模式：滚轮或双指等比放大后，按住画面任意位置即可上下左右自由平移细看谱面。`}
        </div>
        <div class="osf-confirm-stage-wrap" id="osfConfirmStageWrap">
          <canvas id="osfConfirmCanvas" class="osf-confirm-canvas"></canvas>
        </div>
      `;
    } else {
      const tracks = Array.isArray(score.tracks) ? score.tracks : [];
      const scoreTypesDig = [
        { id: 'fingerstyle', label: '吉他指弹' },
        { id: 'strum_chord', label: '弹唱和弦谱' },
        { id: 'dual_5_6', label: '五线+六线双谱' },
        { id: 'piano', label: '钢琴谱' },
        { id: 'drum', label: '架子鼓/打击乐' },
        { id: 'jianpu', label: '简谱/通用' }
      ];
      if (!score.confirmMeta.scoreType || score.confirmMeta.scoreType === 'auto') {
        const isDrum = typeof isDrumTrack === 'function' ? isDrumTrack(score) : Boolean(score.onlyDrums || score.notationKind === 'drum');
        if (isDrum) score.confirmMeta.scoreType = 'drum';
        else if (score.notationKind === 'jianpu_grand' || score.notationKind === 'piano') score.confirmMeta.scoreType = 'piano';
        else if (score.notationKind === 'jianpu') score.confirmMeta.scoreType = 'jianpu';
        else if (score.chordDiagrams && score.chordDiagrams.length >= 2) score.confirmMeta.scoreType = 'strum_chord';
        else if (typeof state !== 'undefined' && state.staffMode === 'both') score.confirmMeta.scoreType = 'dual_5_6';
        else score.confirmMeta.scoreType = 'fingerstyle';
      }
      const activeDigType = score.confirmMeta.scoreType;
      leftPane.innerHTML = `
        <div class="osf-digital-summary-card is-unified">
          <div class="osf-digital-head-row">
            <div>
              <div class="osf-step-kicker">数字工程谱已完整解析 · 核心参数可直接修改</div>
              <h2>${escHtml(score.title)}</h2>
            </div>
            <div class="osf-digital-pill-stats">
              <span><b>${score.measures.length}</b> 小节</span>
              <span><b>${Math.max(1, tracks.length)}</b> 音轨</span>
              <span class="osf-src-badge">${escHtml(bpmSrcText)}</span>
            </div>
          </div>
          <div class="osf-unified-edit-grid">
            <label class="osf-field-row">
              <span>曲谱名称</span>
              <input type="text" id="osfCfTitle" value="${escHtml(score.title || '')}" placeholder="输入歌曲名">
            </label>
            <div class="osf-field-row">
              <span>速度 (BPM)</span>
              <div class="osf-bpm-inline">
                <input type="number" id="osfCfBpm" min="36" max="240" step="1" value="${Math.round(score.bpm || 96)}">
                <button type="button" id="osfCfTapBpm">Tap 测速</button>
              </div>
            </div>
            <label class="osf-field-row">
              <span>拍号</span>
              <select id="osfCfTimeSig">
                ${['4/4', '3/4', '6/8', '2/4', '5/4', '3/8', '12/8'].map((ts) => `<option value="${ts}" ${ts === timeSigStr ? 'selected' : ''}>${ts}</option>`).join('')}
              </select>
            </label>
            <label class="osf-field-row">
              <span>变调夹 (Capo)</span>
              <select id="osfCfCapo">
                ${Array.from({ length: 13 }, (_, i) => `<option value="${i}" ${(score.capo || 0) === i ? 'selected' : ''}>${i === 0 ? '不使用变调夹' : `第 ${i} 品`}</option>`).join('')}
              </select>
            </label>
          </div>
          ${tracks.length > 1 ? `
            <div class="osf-confirm-tracks">
              <div class="osf-card-head"><span>选择主显示音轨（共 ${tracks.length} 轨）</span></div>
              <div class="osf-track-pill-list">
                ${tracks.map((t) => `<button type="button" data-tid="${escHtml(t.id)}" aria-pressed="${String(score.activeTrackId) === String(t.id)}">${escHtml(t.name || ('音轨 ' + t.id))}</button>`).join('')}
              </div>
            </div>
          ` : ''}
          <div class="osf-confirm-tracks">
            <div class="osf-card-head"><span>谱面类型（已自动匹配最合适形态，可手动切换）</span></div>
            <div class="osf-type-grid">
              ${scoreTypesDig.map((st) => `<button type="button" data-stype="${st.id}" aria-pressed="${activeDigType === st.id}">${st.label}</button>`).join('')}
            </div>
          </div>
        </div>
      `;
    }

    const rightPane = document.createElement('aside');
    rightPane.className = 'osf-confirm-form-pane';
    const scoreTypes = [
      { id: 'fingerstyle', label: '吉他指弹' },
      { id: 'strum_chord', label: '弹唱和弦谱' },
      { id: 'dual_5_6', label: '五线+六线双谱' },
      { id: 'piano', label: '钢琴谱' },
      { id: 'drum', label: '架子鼓/打击乐' },
      { id: 'jianpu', label: '简谱/通用' }
    ];
    if (hasPages && (!score.confirmMeta.scoreType || score.confirmMeta.scoreType === 'auto')) {
      score.confirmMeta.scoreType = (score.chordCrops && score.chordCrops.length > 0) ? 'strum_chord' : 'dual_5_6';
    }
    const activeType = score.confirmMeta.scoreType || 'dual_5_6';

    rightPane.innerHTML = `
      ${hasPages ? `
        <div class="osf-cf-card">
          <div class="osf-card-head"><span>核心信息确认</span><span class="osf-src-badge">${escHtml(bpmSrcText)}</span></div>
          <div class="osf-field-stack">
            <label class="osf-field-row">
              <span>曲谱名称</span>
              <input type="text" id="osfCfTitle" value="${escHtml(score.title || '')}" placeholder="输入歌曲名">
            </label>
            <div class="osf-field-row">
              <span>速度 (BPM)</span>
              <div class="osf-bpm-inline">
                <input type="number" id="osfCfBpm" min="36" max="240" step="1" value="${Math.round(score.bpm || 96)}">
                <button type="button" id="osfCfTapBpm">Tap 测速</button>
              </div>
            </div>
            <label class="osf-field-row">
              <span>拍号</span>
              <select id="osfCfTimeSig">
                ${['4/4', '3/4', '6/8', '2/4', '5/4', '3/8', '12/8'].map((ts) => `<option value="${ts}" ${ts === timeSigStr ? 'selected' : ''}>${ts}</option>`).join('')}
              </select>
            </label>
          </div>
        </div>

        <div class="osf-cf-card">
          <div class="osf-card-head"><span>谱面类型标注</span><span class="osf-src-badge">已自动预选</span></div>
          <div class="osf-type-grid">
            ${scoreTypes.map((st) => `<button type="button" data-stype="${st.id}" aria-pressed="${activeType === st.id}">${st.label}</button>`).join('')}
          </div>
        </div>

        <div class="osf-cf-card">
          <div class="osf-card-head">
            <span>和弦图裁切框</span>
            <span>${score.chordCrops.length} 个</span>
          </div>
          <div class="osf-crop-list" id="osfCfCropList"></div>
        </div>
      ` : ''}

      <div class="osf-cf-card">
        <div class="osf-card-head"><span>参考视频与伴奏音频</span></div>
        <div class="osf-media-attach-status">
          <div>视频：${hasVideo ? escHtml(state.loadedVideoName || '已就绪') : '未导入（可在剪辑页补导）'}</div>
          <div>音频：${hasBgm ? escHtml(score.audioSync?.bgmName || '已就绪') : '未导入'}</div>
        </div>
        <div class="osf-batch-row">
          <button type="button" id="osfCfPickVideo">导入实拍视频</button>
          <button type="button" id="osfCfPickBgm">导入 BGM</button>
        </div>
      </div>

      <div class="osf-cf-card osf-lab-crimson-card" id="osfCfLabBetaCard">
        <div class="osf-card-head">
          <span class="osf-lab-crimson-title">实验性功能（Beta）</span>
          <span class="osf-lab-pill-tag">${WorkflowPrefs.getLabBetaEnabled() ? '已开启' : '未开启'}</span>
        </div>
        <p class="osf-muted-note">可尝试把图片或 PDF 转成能逐音编辑的数字谱，并使用更多舞台样式。自动识别可能有误，可在「校谱」中修正。</p>
        <div class="osf-batch-row">
          <button type="button" class="osf-btn-lab-crimson" id="osfCfToggleLabBeta">
            ${WorkflowPrefs.getLabBetaEnabled() ? '关闭实验性功能' : '开启实验性功能'}
          </button>
          ${hasPages ? `
            <button type="button" class="osf-btn-lab-outline" id="osfCfRunLabOcr">
              ${score.matteOnly ? '启动端侧智能识谱' : '已转换为可发声数字谱'}
            </button>
          ` : ''}
        </div>
      </div>
    `;

    root.append(leftPane, rightPane);
    container.append(root);

    const titleInp = root.querySelector('#osfCfTitle');
    if (titleInp) {
      titleInp.onchange = () => {
        const v = titleInp.value.trim();
        if (!v) return;
        score.title = v;
        score.badge = v;
        const h2 = leftPane.querySelector('h2');
        if (h2) h2.textContent = v;
        if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
        window.WorkbenchShell?.updateLcd?.(score, state.currentTimeSec || 0);
      };
    }

    const bpmInp = root.querySelector('#osfCfBpm');
    if (bpmInp) {
      bpmInp.onchange = () => {
        const val = Math.max(36, Math.min(240, Math.round(Number(bpmInp.value) || 96)));
        bpmInp.value = String(val);
        score.confirmMeta.bpmSource = 'manual';
        if (typeof applyUnifiedScoreBpm === 'function') applyUnifiedScoreBpm(val);
        else score.bpm = val;
        if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
        window.WorkbenchShell?.updateLcd?.(score, state.currentTimeSec || 0);
      };
    }

    const tapBpmBtn = root.querySelector('#osfCfTapBpm');
    if (tapBpmBtn && bpmInp) {
      tapBpmBtn.onclick = () => {
        if (!confirmTapTracker && typeof ScoreTimeMap !== 'undefined') {
          confirmTapTracker = ScoreTimeMap.createTapTempoTracker();
        }
        const tapped = confirmTapTracker ? confirmTapTracker.tap(performance.now()) : null;
        if (tapped) {
          bpmInp.value = String(tapped);
          score.confirmMeta.bpmSource = 'tap';
          if (typeof applyUnifiedScoreBpm === 'function') applyUnifiedScoreBpm(tapped, `Tap 测速设定为 ${tapped} BPM`);
          else score.bpm = tapped;
          window.WorkbenchShell?.updateLcd?.(score, state.currentTimeSec || 0);
        } else if (typeof showToast === 'function') {
          showToast('请按节拍连续点击 Tap 测速');
        }
      };
    }

    const tsSel = root.querySelector('#osfCfTimeSig');
    if (tsSel) {
      tsSel.onchange = () => {
        const parts = tsSel.value.split('/');
        const num = Math.max(1, Number(parts[0]) || 4);
        const den = Math.max(2, Number(parts[1]) || 4);
        score.beatsPerBar = num;
        score.beatUnit = den;
        for (const m of score.measures || []) m.effectiveBeats = num;
        if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
        window.WorkbenchShell?.updateLcd?.(score, state.currentTimeSec || 0);
        if (typeof showToast === 'function') showToast(`拍号已更新为 ${num}/${den}`);
      };
    }

    const capoSel = root.querySelector('#osfCfCapo');
    if (capoSel) {
      capoSel.onchange = () => {
        const v = Math.max(0, Math.min(12, Number(capoSel.value) || 0));
        score.capo = v;
        const orig = document.getElementById('capoSelect');
        if (orig) { orig.value = String(v); orig.dispatchEvent(new Event('change')); }
        if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
        if (typeof showToast === 'function') showToast(v === 0 ? '已取消变调夹' : `变调夹已设为第 ${v} 品`);
      };
    }

    for (const btn of root.querySelectorAll('[data-stype]')) {
      btn.onclick = () => {
        score.confirmMeta.scoreType = btn.dataset.stype;
        for (const b of root.querySelectorAll('[data-stype]')) {
          b.setAttribute('aria-pressed', String(b === btn));
        }
        if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
      };
    }

    rightPane.querySelector('#osfCfPickVideo').onclick = () => document.getElementById('fileInputLocalVideo')?.click();
    rightPane.querySelector('#osfCfPickBgm').onclick = () => window.TimelineDock?.importBgm?.();

    const labToggleBtn = rightPane.querySelector('#osfCfToggleLabBeta');
    if (labToggleBtn) {
      labToggleBtn.onclick = () => {
        if (WorkflowPrefs.getLabBetaEnabled()) {
          WorkflowPrefs.setLabBetaEnabled(false);
          renderConfirmStep(container);
        } else if (window.WorkbenchShell?.promptEnableLabBeta) {
          window.WorkbenchShell.promptEnableLabBeta(() => renderConfirmStep(container));
        } else {
          WorkflowPrefs.setLabBetaEnabled(true);
          renderConfirmStep(container);
        }
      };
    }

    const labOcrBtn = rightPane.querySelector('#osfCfRunLabOcr');
    if (labOcrBtn) {
      labOcrBtn.onclick = async () => {
        if (typeof switchRasterView !== 'function') return;
        const runNow = async () => {
          if (!score.matteOnly) {
            if (typeof showToast === 'function') showToast('当前曲谱已完成数字音符转换，可直接进入动效页开启指板/鼓组舞台');
            return;
          }
          labOcrBtn.disabled = true;
          labOcrBtn.textContent = '正在智能识谱…';
          try {
            await switchRasterView(score, 'both');
            renderConfirmStep(container);
            if (typeof showToast === 'function') showToast('实验室自动识谱完成！已解锁发声与指板/鼓垫特效舞台');
          } catch (err) {
            if (typeof showToast === 'function') showToast(`实验室识别失败：${err.message || ''}`);
          } finally {
            labOcrBtn.disabled = false;
          }
        };
        if (!WorkflowPrefs.getLabBetaEnabled() && window.WorkbenchShell?.promptEnableLabBeta) {
          window.WorkbenchShell.promptEnableLabBeta(runNow);
          return;
        }
        await runNow();
      };
    }

    for (const tb of leftPane.querySelectorAll('[data-tid]')) {
      tb.onclick = () => {
        const sel = document.getElementById('scoreTrack');
        if (sel) {
          sel.value = tb.dataset.tid;
          sel.dispatchEvent(new Event('change'));
        }
        renderConfirmStep(container);
      };
    }

    function renderCropList() {
      const host = rightPane.querySelector('#osfCfCropList');
      if (!host) return;
      host.replaceChildren();
      if (!score.chordCrops.length) {
        host.innerHTML = '<div class="osf-muted-note">尚未框选和弦图。点击左侧「框选和弦图」即可在谱面上自由拉框裁切。</div>';
        return;
      }
      score.chordCrops.forEach((cr, idx) => {
        const row = document.createElement('div');
        row.className = 'osf-crop-item';
        const isGlobal = cr.scope !== 'bars';
        row.innerHTML = `
          <div class="osf-crop-top">
            <input type="text" class="osf-crop-lbl" value="${escHtml(cr.label || ('和弦 ' + (idx + 1)))}" aria-label="和弦名称">
            <select class="osf-crop-scope" aria-label="显示范围">
              <option value="global" ${isGlobal ? 'selected' : ''}>顶部常驻</option>
              <option value="bars" ${!isGlobal ? 'selected' : ''}>指定小节</option>
            </select>
            <button type="button" class="osf-crop-del" title="删除框选">×</button>
          </div>
          ${!isGlobal ? `
            <div class="osf-crop-bars">
              <span>第</span>
              <input type="number" class="osf-cr-s" min="1" max="${score.measures.length}" value="${cr.startBar || 1}">
              <span>至</span>
              <input type="number" class="osf-cr-e" min="1" max="${score.measures.length}" value="${cr.endBar || Math.min(score.measures.length, (cr.startBar || 1) + 3)}">
              <span>小节</span>
            </div>
          ` : ''}
        `;
        row.querySelector('.osf-crop-lbl').onchange = (e) => {
          cr.label = e.target.value.trim() || ('和弦 ' + (idx + 1));
          persistScoreToBrowserCache?.(score);
          drawConfirmCanvas();
        };
        row.querySelector('.osf-crop-scope').onchange = (e) => {
          cr.scope = e.target.value;
          if (cr.scope === 'bars') {
            if (!cr.startBar) cr.startBar = 1;
            if (!cr.endBar) cr.endBar = Math.min(score.measures.length, cr.startBar + 3);
            if (!score.chordCropMode || score.chordCropMode === 'off') score.chordCropMode = 'sync_bar';
          } else if (!score.chordCropMode || score.chordCropMode === 'off') {
            score.chordCropMode = 'pinned_header';
          }
          persistScoreToBrowserCache?.(score);
          renderCropList();
          drawConfirmCanvas();
        };
        const sInp = row.querySelector('.osf-cr-s');
        const eInp = row.querySelector('.osf-cr-e');
        if (sInp && eInp) {
          const updateRange = () => {
            cr.startBar = Math.max(1, Math.min(score.measures.length, Number(sInp.value) || 1));
            cr.endBar = Math.max(cr.startBar, Math.min(score.measures.length, Number(eInp.value) || cr.startBar));
            persistScoreToBrowserCache?.(score);
          };
          sInp.onchange = updateRange;
          eInp.onchange = updateRange;
        }
        row.querySelector('.osf-crop-del').onclick = () => {
          score.chordCrops.splice(idx, 1);
          persistScoreToBrowserCache?.(score);
          renderConfirmStep(container);
        };
        host.append(row);
      });
    }
    if (hasPages) renderCropList();

    let drawConfirmCanvas = () => {};
    if (hasPages) {
      const cnv = leftPane.querySelector('#osfConfirmCanvas');
      const ctx2 = cnv.getContext('2d');
      let imgObj = imgs[confirmPageIdx] || null;
      let geom = { dx: 0, dy: 0, dw: 600, dh: 800, cssW: 600, cssH: 800 };
      let dragLine = null;
      let drawBox = null;

      const ensurePageImg = () => {
        if (imgObj && (imgObj.naturalWidth || imgObj.width)) {
          drawConfirmCanvas();
          return;
        }
        const url = score.pageDataUrls[confirmPageIdx];
        if (!url) return;
        const im = new Image();
        im.onload = () => {
          imgObj = im;
          drawConfirmCanvas();
        };
        im.src = url;
      };

      drawConfirmCanvas = () => {
        const wrapEl = cnv.parentElement;
        const availW = Math.max(280, Math.round((wrapEl?.clientWidth || 680) - 16));
        const iw = imgObj ? (imgObj.naturalWidth || imgObj.width || 1000) : 1000;
        const ih = imgObj ? (imgObj.naturalHeight || imgObj.height || 1300) : 1300;
        const baseScale = availW / Math.max(1, iw);
        const scale = baseScale * Math.max(0.5, Math.min(4.0, confirmZoom));
        const cssW = Math.max(280, Math.round(iw * scale));
        const cssH = Math.max(180, Math.round(ih * scale));
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        cnv.style.width = `${cssW}px`;
        cnv.style.height = `${cssH}px`;
        if (wrapEl) {
          wrapEl.classList.toggle('is-zoomed', confirmZoom > 1.02);
        }
        if (cnv.width !== Math.round(cssW * dpr) || cnv.height !== Math.round(cssH * dpr)) {
          cnv.width = Math.round(cssW * dpr);
          cnv.height = Math.round(cssH * dpr);
        }
        geom = { dx: 0, dy: 0, dw: cssW, dh: cssH, cssW, cssH };

        ctx2.save();
        ctx2.scale(dpr, dpr);
        ctx2.clearRect(0, 0, cssW, cssH);
        ctx2.fillStyle = '#FFFFFF';
        ctx2.fillRect(0, 0, cssW, cssH);
        if (imgObj) ctx2.drawImage(imgObj, 0, 0, cssW, cssH);

        const pageBars = (score.measures || []).filter((m) => m.origBox && (m.origBox.pageIdx || 0) === confirmPageIdx);
        const rowMap = new Map();
        for (const m of pageBars) {
          const r = m.row || 0;
          if (!rowMap.has(r)) rowMap.set(r, []);
          rowMap.get(r).push(m);
        }
        for (const [, bars] of rowMap) {
          bars.sort((a, b) => a.origBox.x0 - b.origBox.x0);
          const ry0 = Math.min(...bars.map((b) => b.origBox.sysY0)) * cssH;
          const ry1 = Math.max(...bars.map((b) => b.origBox.sysY1)) * cssH;
          const rx0 = bars[0].origBox.x0 * cssW;
          const rx1 = bars[bars.length - 1].origBox.x1 * cssW;
          ctx2.fillStyle = confirmTool === 'barlines' ? 'rgba(0, 113, 227, 0.05)' : 'rgba(0, 113, 227, 0.02)';
          ctx2.fillRect(rx0, ry0, Math.max(4, rx1 - rx0), Math.max(10, ry1 - ry0));
          ctx2.strokeStyle = 'rgba(0, 113, 227, 0.25)';
          ctx2.lineWidth = 1;
          ctx2.strokeRect(rx0, ry0, Math.max(4, rx1 - rx0), Math.max(10, ry1 - ry0));

          bars.forEach((b, idx) => {
            const x0 = b.origBox.x0 * cssW;
            const x1 = b.origBox.x1 * cssW;
            const y0 = b.origBox.sysY0 * cssH;
            const y1 = b.origBox.sysY1 * cssH;
            ctx2.fillStyle = 'rgba(0, 113, 227, 0.88)';
            ctx2.fillRect(x0 + 2, y0 + 2, 24, 14);
            ctx2.fillStyle = '#FFFFFF';
            ctx2.font = '700 9.5px Inter, monospace';
            ctx2.textAlign = 'left';
            ctx2.textBaseline = 'middle';
            ctx2.fillText(`M${b.bar}`, x0 + 5, y0 + 9);

            if (idx < bars.length - 1) {
              ctx2.strokeStyle = confirmTool === 'barlines' ? '#0071E3' : 'rgba(0, 113, 227, 0.35)';
              ctx2.lineWidth = confirmTool === 'barlines' ? 2.2 : 1;
              ctx2.beginPath();
              ctx2.moveTo(x1, y0 - 3);
              ctx2.lineTo(x1, y1 + 3);
              ctx2.stroke();
              if (confirmTool === 'barlines') {
                ctx2.fillStyle = '#0071E3';
                ctx2.beginPath();
                ctx2.arc(x1, y0 - 3, 4.5, 0, Math.PI * 2);
                ctx2.fill();
              }
            }
          });
        }

        const crops = (score.chordCrops || []).filter((cr) => (cr.pageIdx || 0) === confirmPageIdx);
        for (const cr of crops) {
          const x = cr.x0 * cssW;
          const y = cr.y0 * cssH;
          const w = Math.max(4, (cr.x1 - cr.x0) * cssW);
          const h = Math.max(4, (cr.y1 - cr.y0) * cssH);
          ctx2.fillStyle = 'rgba(245, 158, 11, 0.14)';
          ctx2.fillRect(x, y, w, h);
          ctx2.strokeStyle = '#D97706';
          ctx2.lineWidth = 2;
          ctx2.setLineDash([5, 3]);
          ctx2.strokeRect(x, y, w, h);
          ctx2.setLineDash([]);
          ctx2.fillStyle = '#D97706';
          ctx2.fillRect(x, Math.max(0, y - 15), Math.max(38, (cr.label || '和弦').length * 9 + 12), 15);
          ctx2.fillStyle = '#FFFFFF';
          ctx2.font = '700 9.5px Inter, sans-serif';
          ctx2.textAlign = 'left';
          ctx2.textBaseline = 'middle';
          ctx2.fillText(cr.label || '和弦', x + 4, Math.max(7.5, y - 7.5));
        }

        if (drawBox) {
          const x = Math.min(drawBox.x0, drawBox.x1) * cssW;
          const y = Math.min(drawBox.y0, drawBox.y1) * cssH;
          const w = Math.abs(drawBox.x1 - drawBox.x0) * cssW;
          const h = Math.abs(drawBox.y1 - drawBox.y0) * cssH;
          ctx2.fillStyle = 'rgba(217, 119, 6, 0.22)';
          ctx2.fillRect(x, y, w, h);
          ctx2.strokeStyle = '#B45309';
          ctx2.lineWidth = 2;
          ctx2.strokeRect(x, y, w, h);
        }

        ctx2.restore();
      };

      const toNorm = (e) => {
        const rect = cnv.getBoundingClientRect();
        return {
          nx: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
          ny: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)))
        };
      };

      const findInteriorBarlineHit = (nx, ny) => {
        const pageBars = (score.measures || []).filter((m) => m.origBox && (m.origBox.pageIdx || 0) === confirmPageIdx);
        const byRow = new Map();
        for (const m of pageBars) {
          const r = m.row || 0;
          if (!byRow.has(r)) byRow.set(r, []);
          byRow.get(r).push(m);
        }
        const tolX = 12 / Math.max(200, geom.cssW);
        for (const [, bars] of byRow) {
          bars.sort((a, b) => a.origBox.x0 - b.origBox.x0);
          for (let i = 0; i < bars.length - 1; i++) {
            const left = bars[i];
            const right = bars[i + 1];
            const y0 = Math.min(left.origBox.sysY0, right.origBox.sysY0) - 0.018;
            const y1 = Math.max(left.origBox.sysY1, right.origBox.sysY1) + 0.012;
            if (ny >= y0 && ny <= y1 && Math.abs(nx - left.origBox.x1) <= tolX) {
              return { left, right };
            }
          }
        }
        return null;
      };

      let downPt = null;
      let moved = false;
      let panDrag = null;
      const stageWrap = leftPane.querySelector('#osfConfirmStageWrap');

      cnv.addEventListener('contextmenu', (e) => {
        if (confirmTool !== 'barlines') return;
        e.preventDefault();
        const { nx, ny } = toNorm(e);
        const hit = findInteriorBarlineHit(nx, ny);
        if (hit) {
          hit.left.origBox.x1 = hit.right.origBox.x1;
          score.measures = score.measures.filter((m) => m !== hit.right);
          renumberScoreMeasures(score);
          persistScoreToBrowserCache?.(score);
          renderConfirmStep(container);
          showToast?.('已合并相邻小节');
        }
      });

      cnv.addEventListener('pointerdown', (e) => {
        if (e.button === 2) return;
        if (confirmTool === 'pan' || e.button === 1 || e.altKey) {
          if (!stageWrap) return;
          e.preventDefault();
          try { cnv.setPointerCapture(e.pointerId); } catch (_) {}
          panDrag = { x: e.clientX, y: e.clientY, sl: stageWrap.scrollLeft, st: stageWrap.scrollTop };
          cnv.style.cursor = 'grabbing';
          return;
        }
        try { cnv.setPointerCapture(e.pointerId); } catch (_) {}
        const { nx, ny } = toNorm(e);
        downPt = { nx, ny };
        moved = false;
        if (confirmTool === 'chords') {
          drawBox = { x0: nx, y0: ny, x1: nx, y1: ny };
          drawConfirmCanvas();
          return;
        }
        const hit = findInteriorBarlineHit(nx, ny);
        if (hit) {
          if (e.shiftKey) {
            hit.left.origBox.x1 = hit.right.origBox.x1;
            score.measures = score.measures.filter((m) => m !== hit.right);
            renumberScoreMeasures(score);
            persistScoreToBrowserCache?.(score);
            renderConfirmStep(container);
            showToast?.('已合并相邻小节');
            return;
          }
          dragLine = hit;
          cnv.style.cursor = 'col-resize';
        }
      });

      cnv.addEventListener('pointermove', (e) => {
        if (panDrag && stageWrap) {
          stageWrap.scrollLeft = panDrag.sl - (e.clientX - panDrag.x);
          stageWrap.scrollTop = panDrag.st - (e.clientY - panDrag.y);
          return;
        }
        const { nx, ny } = toNorm(e);
        if (drawBox) {
          drawBox.x1 = nx;
          drawBox.y1 = ny;
          moved = true;
          drawConfirmCanvas();
          return;
        }
        if (dragLine) {
          moved = true;
          const minX = dragLine.left.origBox.x0 + 0.028;
          const maxX = dragLine.right.origBox.x1 - 0.028;
          const clamped = Math.max(minX, Math.min(maxX, nx));
          dragLine.left.origBox.x1 = clamped;
          dragLine.right.origBox.x0 = clamped;
          dragLine.right.origBox.innerX0 = clamped + Math.min(0.015, (dragLine.right.origBox.x1 - clamped) * 0.06);
          drawConfirmCanvas();
          return;
        }
        if (confirmTool === 'pan') {
          cnv.style.cursor = 'grab';
        } else if (confirmTool === 'barlines') {
          cnv.style.cursor = findInteriorBarlineHit(nx, ny) ? 'col-resize' : 'crosshair';
        } else {
          cnv.style.cursor = 'crosshair';
        }
      });

      const finishPointer = (e) => {
        if (panDrag) {
          panDrag = null;
          cnv.style.cursor = confirmTool === 'pan' ? 'grab' : '';
          return;
        }
        if (drawBox) {
          const x0 = Math.min(drawBox.x0, drawBox.x1);
          const x1 = Math.max(drawBox.x0, drawBox.x1);
          const y0 = Math.min(drawBox.y0, drawBox.y1);
          const y1 = Math.max(drawBox.y0, drawBox.y1);
          drawBox = null;
          if (x1 - x0 >= 0.025 && y1 - y0 >= 0.018) {
            score.chordCrops.push({
              id: `crop_${Date.now().toString(36)}_${score.chordCrops.length}`,
              pageIdx: confirmPageIdx,
              x0, y0, x1, y1,
              label: `和弦 ${score.chordCrops.length + 1}`,
              scope: 'global',
              startBar: 1,
              endBar: score.measures.length
            });
            if (!score.chordCropMode || score.chordCropMode === 'off') {
              score.chordCropMode = 'pinned_header';
            }
            persistScoreToBrowserCache?.(score);
            renderConfirmStep(container);
            showToast?.('已新增和弦图裁切框');
          } else {
            drawConfirmCanvas();
          }
          return;
        }
        if (dragLine) {
          dragLine = null;
          cnv.style.cursor = '';
          persistScoreToBrowserCache?.(score);
          drawConfirmCanvas();
          return;
        }
        if (confirmTool === 'barlines' && downPt && !moved) {
          const { nx, ny } = toNorm(e);
          const target = (score.measures || []).find((m) =>
            m.origBox &&
            (m.origBox.pageIdx || 0) === confirmPageIdx &&
            ny >= m.origBox.sysY0 && ny <= m.origBox.sysY1 &&
            nx > m.origBox.x0 + 0.025 && nx < m.origBox.x1 - 0.025
          );
          if (target) {
            const oldX1 = target.origBox.x1;
            target.origBox.x1 = nx;
            const newBar = {
              row: target.row,
              bar: target.bar + 1,
              events: [],
              effectiveBeats: target.effectiveBeats || score.beatsPerBar || 4,
              origBox: {
                ...target.origBox,
                x0: nx,
                x1: oldX1,
                innerX0: nx + Math.min(0.015, (oldX1 - nx) * 0.06)
              }
            };
            score.measures.push(newBar);
            renumberScoreMeasures(score);
            persistScoreToBrowserCache?.(score);
            renderConfirmStep(container);
            showToast?.(`已在第 ${target.bar} 小节处新增小节线`);
          }
        }
        downPt = null;
      };
      cnv.addEventListener('pointerup', finishPointer);
      cnv.addEventListener('pointercancel', () => { panDrag = null; dragLine = null; drawBox = null; downPt = null; });

      // Wheel zoom + two-finger pinch zoom on Confirm canvas wrapper
      const zSlider = leftPane.querySelector('#osfCfZoomSlider');
      const zReset = leftPane.querySelector('#osfCfZoomReset');
      const applyConfirmZoom = (nextZ, anchorClientX = null, anchorClientY = null) => {
        const prevW = geom.cssW || cnv.clientWidth || 1;
        const prevH = geom.cssH || cnv.clientHeight || 1;
        let relX = 0.5;
        let relY = 0.5;
        let viewOffX = 0;
        let viewOffY = 0;
        if (stageWrap && anchorClientX !== null && anchorClientY !== null) {
          const wr = stageWrap.getBoundingClientRect();
          const cr = cnv.getBoundingClientRect();
          viewOffX = anchorClientX - wr.left;
          viewOffY = anchorClientY - wr.top;
          relX = Math.max(0, Math.min(1, (anchorClientX - cr.left) / Math.max(1, prevW)));
          relY = Math.max(0, Math.min(1, (anchorClientY - cr.top) / Math.max(1, prevH)));
        }
        confirmZoom = Math.max(0.5, Math.min(4.0, Number(nextZ) || 1.0));
        if (zSlider) zSlider.value = String(Math.round(confirmZoom * 100));
        if (zReset) zReset.textContent = `${Math.round(confirmZoom * 100)}%`;
        drawConfirmCanvas();
        if (stageWrap && anchorClientX !== null && anchorClientY !== null) {
          stageWrap.scrollLeft = Math.max(0, relX * geom.cssW - viewOffX);
          stageWrap.scrollTop = Math.max(0, relY * geom.cssH - viewOffY);
        }
      };
      if (zSlider) zSlider.oninput = () => applyConfirmZoom(Number(zSlider.value) / 100);
      if (zReset) zReset.onclick = () => {
        applyConfirmZoom(1.0);
        if (stageWrap) { stageWrap.scrollLeft = 0; stageWrap.scrollTop = 0; }
      };
      if (stageWrap) {
        stageWrap.addEventListener('wheel', (e) => {
          if (Math.abs(e.deltaY) < 1) return;
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.12 : (1 / 1.12);
          applyConfirmZoom(confirmZoom * factor, e.clientX, e.clientY);
        }, { passive: false });
        let pinchStartDist = 0;
        let pinchStartZoom = 1.0;
        stageWrap.addEventListener('touchstart', (e) => {
          if (e.touches && e.touches.length === 2) {
            pinchStartDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
            pinchStartZoom = confirmZoom;
          }
        }, { passive: true });
        stageWrap.addEventListener('touchmove', (e) => {
          if (e.touches && e.touches.length === 2 && pinchStartDist > 12) {
            e.preventDefault();
            const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
            const midX = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
            const midY = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;
            applyConfirmZoom(pinchStartZoom * (dist / pinchStartDist), midX, midY);
          }
        }, { passive: false });
      }

      for (const b of leftPane.querySelectorAll('[data-ctool]')) {
        b.onclick = () => {
          confirmTool = b.dataset.ctool;
          renderConfirmStep(container);
        };
      }
      for (const b of leftPane.querySelectorAll('[data-pidx]')) {
        b.onclick = () => {
          confirmPageIdx = Number(b.dataset.pidx) || 0;
          renderConfirmStep(container);
        };
      }
      const sensInp = leftPane.querySelector('#osfBarSens');
      if (sensInp) {
        sensInp.oninput = () => { confirmSensitivity = Number(sensInp.value) || 0.55; };
      }
      const rescanBtn = leftPane.querySelector('#osfBtnRescanBars');
      if (rescanBtn) {
        rescanBtn.onclick = () => {
          if (!imgObj || typeof MatteStructure === 'undefined') return;
          const tmp = document.createElement('canvas');
          tmp.width = imgObj.naturalWidth || imgObj.width || 1000;
          tmp.height = imgObj.naturalHeight || imgObj.height || 1300;
          tmp.getContext('2d').drawImage(imgObj, 0, 0, tmp.width, tmp.height);
          const refined = MatteStructure.refineRowBarlines(tmp, confirmPageIdx, score.measures, confirmSensitivity);
          score.measures = refined;
          if (Array.isArray(refined._barCalibNums) && refined._barCalibNums.length) {
            score.confirmMeta.calibRowNums = refined._barCalibNums;
          }
          tmp.width = tmp.height = 0;
          persistScoreToBrowserCache?.(score);
          renderConfirmStep(container);
          const calibInfo = refined._barCalibNums?.length >= 2
            ? ` · 已结合行首小节号 (${refined._barCalibNums.join('→')}) 校准`
            : '';
          showToast?.(`已智能重切本页小节线（共 ${score.measures.length} 小节${calibInfo}）`);
        };
      }
      for (const b of leftPane.querySelectorAll('[data-even]')) {
        b.onclick = () => {
          const perRow = Math.max(1, Number(b.dataset.even) || 4);
          const otherBars = score.measures.filter((m) => !m.origBox || (m.origBox.pageIdx || 0) !== confirmPageIdx);
          const pageBars = score.measures.filter((m) => m.origBox && (m.origBox.pageIdx || 0) === confirmPageIdx);
          const byRow = new Map();
          for (const m of pageBars) {
            const r = m.row || 0;
            if (!byRow.has(r)) byRow.set(r, []);
            byRow.get(r).push(m);
          }
          const rebuilt = [];
          for (const [rId, bars] of [...byRow.entries()].sort((a, b) => a[0] - b[0])) {
            const rx0 = Math.min(...bars.map((x) => x.origBox.x0));
            const rx1 = Math.max(...bars.map((x) => x.origBox.x1));
            const ry0 = Math.min(...bars.map((x) => x.origBox.sysY0));
            const ry1 = Math.max(...bars.map((x) => x.origBox.sysY1));
            const step = (rx1 - rx0) / perRow;
            const sample = bars[0] || {};
            for (let k = 0; k < perRow; k++) {
              const bx0 = rx0 + k * step;
              const bx1 = rx0 + (k + 1) * step;
              rebuilt.push({
                row: rId,
                bar: 1,
                events: [],
                effectiveBeats: sample.effectiveBeats || score.beatsPerBar || 4,
                origBox: {
                  ...(sample.origBox || {}),
                  pageIdx: confirmPageIdx,
                  x0: bx0,
                  x1: bx1,
                  innerX0: bx0 + Math.min(0.015, step * 0.06),
                  sysY0: ry0,
                  sysY1: ry1
                }
              });
            }
          }
          score.measures = [...otherBars, ...rebuilt];
          renumberScoreMeasures(score);
          persistScoreToBrowserCache?.(score);
          renderConfirmStep(container);
          showToast?.(`已将本页每行均分为 ${perRow} 小节`);
        };
      }

      const autoChBtn = leftPane.querySelector('#osfBtnAutoChords');
      if (autoChBtn) {
        autoChBtn.onclick = () => {
          if (!imgObj || typeof MatteStructure === 'undefined') return;
          const tmp = document.createElement('canvas');
          tmp.width = imgObj.naturalWidth || imgObj.width || 1000;
          tmp.height = imgObj.naturalHeight || imgObj.height || 1300;
          tmp.getContext('2d').drawImage(imgObj, 0, 0, tmp.width, tmp.height);
          const found = MatteStructure.detectCandidateChordCrops(tmp, confirmPageIdx, score.measures);
          tmp.width = tmp.height = 0;
          const others = (score.chordCrops || []).filter((c) => (c.pageIdx || 0) !== confirmPageIdx);
          score.chordCrops = [...others, ...found];
          if (found.length && (!score.chordCropMode || score.chordCropMode === 'off')) {
            score.chordCropMode = 'pinned_header';
          }
          persistScoreToBrowserCache?.(score);
          renderConfirmStep(container);
          showToast?.(found.length ? `已自动检测到 ${found.length} 个候选和弦图` : '未自动检测到明显和弦网格，可直接在图上自由拉框');
        };
      }

      const clearChBtn = leftPane.querySelector('#osfBtnClearChords');
      if (clearChBtn) {
        clearChBtn.onclick = () => {
          score.chordCrops = [];
          score.chordCropMode = 'off';
          persistScoreToBrowserCache?.(score);
          renderConfirmStep(container);
          showToast?.('已清空全部和弦图裁切框');
        };
      }

      requestAnimationFrame(ensurePageImg);
    }
    const backFrameBtn = root.querySelector('#osfBackToFrameSetup');
    if (backFrameBtn) {
      backFrameBtn.onclick = () => {
        confirmViewMode = 'frame';
        renderConfirmStep(container, { mode: 'frame' });
      };
    }
  }

  // =========================================================================
  // STEP 3 & 4: MOTION FX, BARLINE CUT/BLUR, CHORD CROP & METRONOME INSPECTOR
  // =========================================================================
  function renderFxInspectorInto(container, score, isCompact = false) {
    if (!container) return;
    const s = score || getScore();
    container.replaceChildren();
    if (!s) return;

    const cfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : {};
    const mv = typeof ensureScoreMetronomeVisual === 'function' ? ensureScoreMetronomeVisual(s) : {};
    const cropsCount = Array.isArray(s.chordCrops) ? s.chordCrops.length : 0;
    const hasPages = Array.isArray(s.pageDataUrls) && s.pageDataUrls.length > 0;
    const drumStage = state.cameraMode === 'standing' && isDrumStageMode(resolveActiveStandingVisualizerKind(s));
    const drumTrack = isDrumTrack(s);

    const flowModes = [
      { id: 'pointer_scroll', name: '指针跟拍', desc: '谱面不动，指针随拍走' },
      { id: 'conveyor_flow', name: '履带流动', desc: '指针固定，谱面横向连续滚动' },
      { id: 'cinema_focus', name: '逐小节聚焦', desc: '突出当前小节，相邻小节降低透明度' },
      { id: 'sweep_dissolve', name: '扫过消散', desc: '指针扫过的原谱笔迹渐隐消散' },
      { id: 'beat_coalesce', name: '随拍凝聚', desc: '原谱笔迹随节拍渐显凝聚' },
      { id: 'cinema_dissolve', name: '逐小节消散', desc: '指针经过后逐步淡出当前小节' },
      { id: 'karaoke_highlight', name: '卡拉OK染色', desc: '扫过笔迹同步高亮变色' },
      { id: 'spotlight_follow', name: '聚光灯跟随', desc: '指针中心聚光，两侧自然压暗' },
      { id: 'beat_bounce', name: '律动弹性缩放', desc: '随节拍强弱呈现呼吸缩放律动' },
      { id: 'dual_relay', name: '双行上下接力', desc: '当前句与下句预告双行接力显示' }
    ];

    const segmentModes = hasPages
      ? [
          { id: 'auto', label: '自动' },
          { id: '1bar', label: '单小节' },
          { id: '2bar', label: '双小节' },
          { id: '4bar', label: '四小节' },
          { id: 'row', label: '整行' },
          { id: 'page', label: '整页' },
          { id: 'beat_chunk', label: '按拍切片' },
          { id: 'custom_phrase', label: '自定义', title: '自定义断句小节' }
        ]
      : [
          { id: 'auto', label: '自动' },
          { id: '1bar', label: '单小节' },
          { id: '2bar', label: '双小节' },
          { id: '4bar', label: '四小节' },
          { id: 'page', label: '整页多行' },
          { id: 'custom_phrase', label: '自定义', title: '自定义断句小节' }
        ];

    const transitionModes = [
      { id: 'none', label: '无转场' },
      { id: 'crossfade', label: '平滑叠化' },
      { id: 'slide_left', label: '左滑切入' },
      { id: 'slide_up', label: '上滑切入' },
      { id: 'zoom_pop', label: '缩放弹出' },
      { id: 'page_curl', label: '翻页卷角' }
    ];

    const playheadStyles = [
      { id: 'line', label: '极细指针' },
      { id: 'glow_beam', label: '霓虹光束' },
      { id: 'karaoke_bar', label: '进度高亮条' },
      { id: 'triangle_drop', label: '顶部三角' },
      { id: 'underline', label: '底部进度线' },
      { id: 'none', label: '隐藏指针' }
    ];

    const backingPlates = [
      { id: 'none', label: '无底板' },
      { id: 'frosted_light', label: '浅色磨砂' },
      { id: 'frosted_dark', label: '深色磨砂' },
      { id: 'soft_card', label: '柔边卡片' }
    ];

    const curSegMode = cfg.segmentMode || 'auto';
    const curTransMode = cfg.transitionMode || 'crossfade';
    const curPhStyle = cfg.playheadStyle || 'line';
    const curPlate = cfg.backingPlate || 'none';
    const customBreaksText = Array.isArray(cfg.customBreaks) && cfg.customBreaks.length
      ? cfg.customBreaks.join(', ')
      : '';
    const phColorHex = /^#[0-9a-fA-F]{6}$/.test(cfg.playheadColor || '') ? cfg.playheadColor : '#0071e3';
    const showDissolveSlider = ['sweep_dissolve', 'beat_coalesce', 'cinema_dissolve', 'karaoke_highlight', 'spotlight_follow'].includes(cfg.flowMode);

    const wrap = document.createElement('div');
    wrap.className = isCompact ? 'osf-fx-inspector is-compact' : 'osf-fx-inspector';

    wrap.innerHTML = `
      ${hasPages ? `
        <section class="studio-subcard">
          <div class="osf-card-head"><span>谱面流动与换小节动效</span></div>
          <div class="osf-fx-mode-grid">
            ${flowModes.map((m) => `
              <button type="button" class="osf-fx-mode-card" data-flow="${m.id}" aria-pressed="${cfg.flowMode === m.id}">
                <strong>${m.name}</strong>
                <span>${m.desc}</span>
              </button>
            `).join('')}
          </div>
          ${showDissolveSlider ? `
            <label class="osf-slider-row">
              <span>动效着色/消散强度</span>
              <input type="range" id="osfFxDissolve" min="0.2" max="1" step="0.05" value="${cfg.dissolveStrength ?? 0.85}">
              <output>${Math.round((cfg.dissolveStrength ?? 0.85) * 100)}%</output>
            </label>
          ` : ''}
          ${cfg.flowMode === 'conveyor_flow' ? `
            <label class="osf-slider-row">
              <span>固定指针位置</span>
              <input type="range" id="osfFxAnchorX" min="0.15" max="0.65" step="0.02" value="${cfg.conveyorAnchorX ?? 0.30}">
              <output>${Math.round((cfg.conveyorAnchorX ?? 0.30) * 100)}%</output>
            </label>
          ` : ''}
        </section>
      ` : ''}

      ${!drumStage ? `<section class="studio-subcard">
        <div class="osf-card-head"><span>分段切片${hasPages ? '与换段转场' : '与行布局'}</span></div>
        <div class="osf-seg-grid-4">
          ${segmentModes.map((sm) => `<button type="button" data-segmode="${sm.id}"${sm.title ? ` title="${sm.title}"` : ''} aria-pressed="${curSegMode === sm.id}">${sm.label}</button>`).join('')}
        </div>
        ${hasPages && curSegMode === 'beat_chunk' ? `
          <div class="osf-seg-row" style="margin-top:8px;">
            <button type="button" data-bchunk="1" aria-pressed="${Number(cfg.beatsPerChunk || 2) === 1}">每 1 拍切片</button>
            <button type="button" data-bchunk="2" aria-pressed="${Number(cfg.beatsPerChunk || 2) === 2}">每 2 拍切片</button>
          </div>
        ` : ''}
        ${curSegMode === 'custom_phrase' ? `
          <div class="osf-phrase-row">
            <input type="text" id="osfFxCustomBreaks" class="osf-text-input" placeholder="起始小节号，如 1, 5, 9, 13" value="${escHtml(customBreaksText)}">
            <button type="button" id="osfFxApplyBreaks">应用</button>
          </div>
        ` : ''}
        ${hasPages ? `
          <div class="osf-subdivider">换段转场动画</div>
          <div class="osf-seg-grid-3">
            ${transitionModes.map((tm) => `<button type="button" data-trans="${tm.id}" aria-pressed="${curTransMode === tm.id}">${tm.label}</button>`).join('')}
          </div>
          ${curTransMode !== 'none' ? `
            <label class="osf-slider-row">
              <span>转场时长</span>
              <input type="range" id="osfFxTransMs" min="80" max="800" step="20" value="${cfg.transitionMs ?? 260}">
              <output>${cfg.transitionMs ?? 260}ms</output>
            </label>
          ` : ''}
        ` : ''}
      </section>` : ''}

      ${hasPages ? `
        <section class="studio-subcard">
          <div class="osf-card-head"><span>播放指针样式与谱面底板</span></div>
          <div class="osf-seg-grid-3">
            ${playheadStyles.map((ps) => `<button type="button" data-phstyle="${ps.id}" aria-pressed="${curPhStyle === ps.id}">${ps.label}</button>`).join('')}
          </div>
          ${curPhStyle !== 'none' ? `
            <label class="osf-slider-row">
              <span>指针粗细</span>
              <input type="range" id="osfFxPhWidth" min="1.5" max="8" step="0.5" value="${cfg.playheadWidth ?? 2.5}">
              <output>${Number(cfg.playheadWidth ?? 2.5).toFixed(1)}px</output>
            </label>
            <div class="osf-fx-color-row">
              <span>指针颜色</span>
              <div class="osf-fx-color-acts">
                <input type="color" id="osfFxPhColor" value="${phColorHex}" aria-label="自定义指针颜色">
                <button type="button" id="osfFxPhColorReset" ${cfg.playheadColor ? '' : 'disabled'}>随主题色</button>
              </div>
            </div>
          ` : ''}
          <div class="osf-subdivider">谱面独立背板</div>
          <div class="osf-seg-grid-4">
            ${backingPlates.map((bp) => `<button type="button" data-plate="${bp.id}" aria-pressed="${curPlate === bp.id}">${bp.label}</button>`).join('')}
          </div>
          ${curPlate !== 'none' ? `
            <label class="osf-slider-row">
              <span>底板不透明度</span>
              <input type="range" id="osfFxPlateAlpha" min="0.15" max="1" step="0.05" value="${cfg.backingAlpha ?? 0.82}">
              <output>${Math.round((cfg.backingAlpha ?? 0.82) * 100)}%</output>
            </label>
          ` : ''}
        </section>

        <section class="studio-subcard">
          <div class="osf-card-head"><span>同行无损保留、跨行五线对齐与边缘虚化</span></div>
          <div class="osf-seg-row" data-group="barcut">
            <button type="button" data-barcut="trim_ends" aria-pressed="${cfg.barlineCutMode === 'trim_ends'}">同行不断开</button>
            <button type="button" data-barcut="keep" aria-pressed="${cfg.barlineCutMode === 'keep'}">完全原边</button>
            <button type="button" data-barcut="trim_all" aria-pressed="${cfg.barlineCutMode === 'trim_all'}">逐小节裁开</button>
          </div>
          ${cfg.barlineCutMode !== 'keep' ? `
            <label class="osf-slider-row">
              <span>小节线内缩裁切</span>
              <input type="range" id="osfFxTrimPx" min="1" max="14" step="1" value="${cfg.barlineTrimPx ?? 4}">
              <output>${cfg.barlineTrimPx ?? 4}px</output>
            </label>
          ` : ''}
          <label class="osf-slider-row" title="负值可让转行接缝处五线谱横向叠合融为一体，0px 为无缝紧贴">
            <span>转行接缝叠合/边距</span>
            <input type="range" id="osfFxSeamOverlap" min="-44" max="24" step="1" value="${cfg.seamOverlapPx ?? 0}">
            <output>${(cfg.seamOverlapPx ?? 0) < 0 ? `叠合 ${cfg.seamOverlapPx}px` : ((cfg.seamOverlapPx ?? 0) === 0 ? '紧贴 0px' : `+${cfg.seamOverlapPx}px`)}</output>
          </label>
          <label class="osf-check-row" style="margin-top:4px;">
            <input type="checkbox" id="osfFxTrimRowClef" ${cfg.trimRowClef ? 'checked' : ''}>
            <span>转行拼接时自动裁除新行开头的谱号与行首小节号</span>
          </label>
          <div class="osf-seg-row" data-group="edgeblur" style="margin-top:8px;">
            <button type="button" data-edgeblur="hard" aria-pressed="${cfg.edgeBlurMode === 'hard'}">边缘硬切</button>
            <button type="button" data-edgeblur="feather" aria-pressed="${cfg.edgeBlurMode === 'feather'}">左右羽化</button>
            <button type="button" data-edgeblur="cinema_blur" aria-pressed="${cfg.edgeBlurMode === 'cinema_blur'}">相邻小节淡出</button>
          </div>
          ${cfg.edgeBlurMode !== 'hard' ? `
            <label class="osf-slider-row">
              <span>羽化宽度</span>
              <input type="range" id="osfFxFeather" min="8" max="72" step="2" value="${cfg.edgeFeatherPx ?? 26}">
              <output>${cfg.edgeFeatherPx ?? 26}px</output>
            </label>
          ` : ''}
        </section>

        <section class="studio-subcard">
          <div class="osf-card-head">
            <span>独立和弦图裁切窗口</span>
            <button type="button" class="osf-mini-link" id="osfFxGoChordCrop">去框选 (${cropsCount})</button>
          </div>
          <div class="osf-seg-row">
            <button type="button" data-chmode="off" aria-pressed="${(s.chordCropMode || 'off') === 'off'}">关闭</button>
            <button type="button" data-chmode="pinned_header" aria-pressed="${s.chordCropMode === 'pinned_header'}">顶部固定</button>
            <button type="button" data-chmode="sync_bar" aria-pressed="${s.chordCropMode === 'sync_bar'}">按小节切换</button>
          </div>
          ${s.chordCropMode && s.chordCropMode !== 'off' ? `
            <label class="osf-slider-row">
              <span>和弦区高度占比</span>
              <input type="range" id="osfFxChordH" min="14" max="38" step="1" value="${s.chordCropHeightPct || 24}">
              <output>${s.chordCropHeightPct || 24}%</output>
            </label>
            <label class="osf-check-row">
              <input type="checkbox" id="osfFxChordHide" ${s.chordCropStripHide !== false ? 'checked' : ''}>
              <span>下方流动谱面自动隐藏已被裁切的原和弦</span>
            </label>
          ` : ''}
        </section>
      ` : `
        <section class="studio-subcard">
          ${!drumStage ? `<div class="osf-card-head"><span>数字谱镜头流动与分镜</span></div>
          <div class="osf-seg-grid-4">
            ${[
              { id: 'cursor', label: '指针跟拍' },
              { id: 'conveyor', label: '履带流动' },
              { id: 'cinematic_dof', label: '小节聚焦' },
              { id: 'beat_bounce', label: '重拍弹跳' }
            ].map((gm) => `<button type="button" data-flow="${gm.id}" aria-pressed="${(cfg.flowMode || 'cursor') === gm.id}">${gm.label}</button>`).join('')}
          </div>
          <div class="osf-subdivider">演奏动效叠加</div>
          <div class="osf-seg-grid-3 osf-fx-addon-grid">
            ${[
              { k: 'playedFade', label: '已弹渐隐' },
              { k: 'nextBarPrelight', label: '下小节预亮' },
              { k: 'noteHitPulse', label: '逐音符脉冲' },
              { k: 'barlineSweep', label: '小节线扫光' },
              { k: 'downbeatBreath', label: '重拍微呼吸' }
            ].map((fx) => `<button type="button" data-fxflag="${fx.k}" aria-pressed="${Boolean(cfg[fx.k])}">${fx.label}</button>`).join('')}
          </div>` : ''}
          ${(() => {
            const isScrollAnchorMode = !drumStage && (
              cfg.flowMode === 'conveyor' ||
              cfg.flowMode === 'cinematic_dof' ||
              (typeof state !== 'undefined' && (state.cameraMode === 'ribbon' || state.cameraMode === 'dof'))
            );
            if (!isScrollAnchorMode) return '';
            const ancPct = Math.round(Math.max(0.04, Math.min(0.60, Number(cfg.conveyorAnchorX ?? 0.08))) * 100);
            return `
              <div class="osf-subdivider">履带起始锚点</div>
              <div class="osf-seg-grid-3">
                ${[
                  { v: 8, label: '左起 8%' },
                  { v: 36, label: '1/3 处 36%' },
                  { v: 50, label: '居中 50%' }
                ].map((a) => `<button type="button" data-anchorpct="${a.v}" aria-pressed="${Math.abs(ancPct - a.v) <= 1}">${a.label}</button>`).join('')}
              </div>
              <label class="osf-slider-row" style="margin-top:6px;">
                <span>起始位置</span>
                <input type="range" id="osfFxAnchorX" min="4" max="60" step="1" value="${ancPct}">
                <output>${ancPct}%</output>
              </label>
            `;
          })()}
          <div class="osf-top-quick-row">
            <button type="button" class="osf-mini-link" data-open-dlpop="fretboard">叠加舞台 / 形态</button>
            <button type="button" class="osf-mini-link" data-open-dlpop="fx">谱面配色</button>
            <button type="button" class="osf-mini-link" data-open-dlpop="metronome">节拍器与试听</button>
            <button type="button" class="osf-mini-link" id="osfFxOpenTypoQuick">字体与配色精调</button>
          </div>
        </section>
      `}

      ${(() => {
        const activeVisKind = typeof resolveActiveStandingVisualizerKind === 'function' ? resolveActiveStandingVisualizerKind(s) : '';
        const showDrumVisualCard = Boolean(
          (typeof isDrumTrack === 'function' && isDrumTrack(s)) ||
          ['drum_hybrid', 'drum_pad', 'drum_lanes'].includes(activeVisKind) ||
          ['drum_hybrid', 'drum_pad', 'drum_lanes'].includes(typeof state !== 'undefined' ? state.standingInstrumentMode : '')
        );
        const dv = typeof ensureScoreDrumVisual === 'function'
          ? ensureScoreDrumVisual(s)
          : { mode: 'drum_hybrid', palette: 'studio_blue', customColor: '#0071E3', lookaheadBeats: 2.2, showGuides: true };
        const drumPalItems = [
          { id: 'studio_blue', label: '苹果澄蓝', swatch: '#0071E3' },
          { id: 'ember_gold', label: '琥珀暖金', swatch: '#D97706' },
          { id: 'emerald_mint', label: '清翠森绿', swatch: '#059669' },
          { id: 'crimson_pulse', label: '律动朱红', swatch: '#E11D48' },
          { id: 'monochrome', label: '极简黑白', swatch: '#14171F' }
        ];
        const drumStageCardHtml = showDrumVisualCard ? `
        <section class="studio-subcard" id="osfDrumVisualCard">
          <div class="osf-card-head">
            <span>架子鼓矢量舞台与落点配色</span>
            <span class="osf-src-badge">高清贝塞尔矢量</span>
          </div>
          <div class="osf-seg-grid-3">
            ${Object.entries(drumStageModes).map(([id, label]) => `<button type="button" data-drummode="${id}" aria-pressed="${drumStage && activeVisKind === id}">${label}</button>`).join('')}
          </div>
          ${drumStage ? `
            <label class="osf-slider-row">
              <span>${activeVisKind === 'drum_lanes' ? '落点大小' : '鼓组大小'}</span>
              <input type="range" id="osfDrumSize" min="55" max="125" step="5" value="${Math.round(dv.scale * 100)}">
              <output>${Math.round(dv.scale * 100)}%</output>
            </label>` : ''}
          <div class="osf-subdivider">落点与击打光环配色</div>
          <div class="osf-drum-pal-row">
            ${drumPalItems.map((dp) => `
              <button type="button" class="osf-drum-pal-btn" data-drumpal="${dp.id}" aria-pressed="${dv.palette === dp.id}">
                <span class="osf-drum-swatch" style="background:${dp.swatch};"></span>
                <span>${dp.label}</span>
              </button>
            `).join('')}
            <label class="osf-drum-custom-color" title="自定义主色调">
              <input type="color" id="osfDrumCustomColor" value="${/^#[0-9a-fA-F]{6}$/.test(dv.customColor || '') ? dv.customColor : '#0071E3'}">
              <span>自定义</span>
            </label>
          </div>
          ${dv.mode !== 'drum_pad' ? `
            <label class="osf-slider-row" style="margin-top:6px;">
              <span>下落提前拍数</span>
              <input type="range" id="osfDrumLookahead" min="1.2" max="4.0" step="0.2" value="${Number(dv.lookaheadBeats || 2.2).toFixed(1)}">
              <output>${Number(dv.lookaheadBeats || 2.2).toFixed(1)} 拍</output>
            </label>
            <label class="osf-check-row" style="margin-top:4px;">
              <input type="checkbox" id="osfDrumShowGuides" ${dv.showGuides !== false ? 'checked' : ''}>
              <span>显示顶部渐显轨道引导线</span>
            </label>
          ` : ''}
        </section>` : '';
        const revCfg = (typeof StudioSampler !== 'undefined' && StudioSampler.getReverbConfig) ? StudioSampler.getReverbConfig() : { mode: 'hall', mix: 0.24 };
        return `
        ${drumStageCardHtml}
        <section class="studio-subcard">
          <div class="osf-card-head"><span>谱面配色</span></div>
          ${stageAppearanceControls(s)}
        </section>
        <section class="studio-subcard">
          <div class="osf-card-head"><span>乐器混响</span></div>
          <div class="osf-seg-grid-4">
            ${[
              { id: 'hall', label: '音乐厅' },
              { id: 'livehouse', label: 'Livehouse' },
              { id: 'plate', label: '金属板' },
              { id: 'off', label: '纯干声' }
            ].map((rv) => `<button type="button" data-revmode="${rv.id}" aria-pressed="${revCfg.mode === rv.id}">${rv.label}</button>`).join('')}
          </div>
          ${revCfg.mode !== 'off' ? `
            <label class="osf-slider-row" style="margin-top:6px;">
              <span>混响空间湿度</span>
              <input type="range" id="osfRevMix" min="5" max="60" step="5" value="${Math.round((revCfg.mix ?? 0.24) * 100)}">
              <output>${Math.round((revCfg.mix ?? 0.24) * 100)}%</output>
            </label>
          ` : ''}
        </section>`;
      })()}
      <section class="studio-subcard osf-compact-link-card">
        <div class="osf-card-head">
          <span>节拍器与舞台层已统一至顶栏</span>
          <span class="osf-src-badge">${Math.round(s.bpm || 96)} BPM · ${s.beatsPerBar || 4}/${s.beatUnit || 4}</span>
        </div>
        <div class="osf-batch-row">
          <button type="button" class="osf-mini-link" data-open-dlpop="metronome">打开节拍器设置</button>
          <button type="button" class="osf-mini-link" data-open-dlpop="fretboard">打开叠加舞台</button>
          <button type="button" class="osf-mini-link" data-open-dlpop="videobg">实时视频叠加</button>
        </div>
      </section>

      <section class="studio-subcard osf-lab-crimson-card">
        <div class="osf-card-head">
          <span class="osf-lab-crimson-title">实验性功能 (Beta) · 开源识谱、谱型转换与专属动效</span>
          <span class="osf-lab-pill-tag">${WorkflowPrefs.getLabBetaEnabled() ? '已开启' : '未开启'}</span>
        </div>
        ${s.matteOnly && hasPages ? `
          <div class="osf-lab-unlock-banner">
            <span>当前为透明底图谱面，一键切换至内置开源识谱算法后即可用开源类 GP 播放编谱并转换谱型</span>
            <button type="button" class="osf-btn-lab-crimson" id="osfFxRunLabOcrNow">切换到内置开源识谱算法 (Beta)</button>
          </div>
        ` : ''}
        ${s.betaAlgoActive && hasPages && !s.matteOnly ? `
          <div class="osf-lab-active-banner" id="osfFxBetaActiveBanner">
            <div class="osf-lab-active-head">已切换至内置开源识谱算法 · 开源矢量重绘与合成器播放已启用</div>
            <div class="osf-batch-row">
              <button type="button" class="osf-btn-primary" id="osfFxOpenNoteReview">打开开源编谱 / 校谱</button>
              <button type="button" class="osf-mini-btn" id="osfFxRevertRawMatte">切回原图抠图</button>
            </div>
          </div>
        ` : ''}
        ${!WorkflowPrefs.getLabBetaEnabled() ? `
          <p class="osf-muted-note">开启实验性功能 (Beta) 后，解锁吉他/钢琴/简谱/鼓谱互转，以及立式指板、简笔画八垫鼓组、钢琴瀑布流和打击粒子特效（纯开源 MIT / SIL OFL 1.1 渲染与 WebAudio 合成器，无商业版权风险）。</p>
          <button type="button" class="osf-btn-lab-crimson" id="osfFxEnableLabBeta" style="width:100%;">开启实验性功能 (Beta)</button>
        ` : `
          <div class="osf-subdivider">乐器谱型一键转换（开源类 GP 渲染）</div>
          <div class="osf-seg-grid-3 osf-lab-instconv-grid" id="osfFxInstrumentConvertGrid">
            ${[
              { id: 'raw_matte', label: '原图抠图', on: Boolean(typeof state !== 'undefined' && String(state.renderSource || '').startsWith('raw')), dis: !hasPages },
              { id: 'guitar_tab', label: '吉他六线', on: Boolean(!s.matteOnly && typeof state !== 'undefined' && !String(state.renderSource || '').startsWith('raw') && state.cameraMode === 'page' && s.notationKind === 'tab_6'), dis: s.matteOnly },
              { id: 'guitar_dual', label: '五线+六线', on: Boolean(!s.matteOnly && typeof state !== 'undefined' && !String(state.renderSource || '').startsWith('raw') && state.cameraMode === 'page' && s.notationKind === 'dual'), dis: s.matteOnly },
              { id: 'piano_staff', label: '钢琴五线', on: Boolean(!s.matteOnly && typeof state !== 'undefined' && !String(state.renderSource || '').startsWith('raw') && state.cameraMode === 'page' && s.notationKind === 'staff_5'), dis: s.matteOnly },
              { id: 'jianpu', label: '简谱模式', on: Boolean(!s.matteOnly && typeof state !== 'undefined' && !String(state.renderSource || '').startsWith('raw') && state.cameraMode === 'page' && s.notationKind === 'jianpu'), dis: s.matteOnly },
              { id: 'drum_kit', label: '矢量鼓组+落点', on: Boolean(!s.matteOnly && typeof state !== 'undefined' && !String(state.renderSource || '').startsWith('raw') && state.cameraMode === 'standing' && ['drum_hybrid', 'drum_pad', 'drum_lanes'].includes(state.standingInstrumentMode)), dis: s.matteOnly }
            ].map((it) => `<button type="button" data-instconv="${it.id}" aria-pressed="${it.on}" ${it.dis ? 'disabled' : ''}>${it.label}</button>`).join('')}
          </div>
          <div class="osf-subdivider">演奏可视化舞台形态</div>
          <div class="osf-seg-grid-4">
            <button type="button" data-labstage="raw_matte" aria-pressed="${Boolean(typeof state !== 'undefined' && String(state.renderSource || '').startsWith('raw'))}" ${hasPages ? '' : 'disabled'}>透明原图谱</button>
            <button type="button" data-labstage="page_engraved" aria-pressed="${Boolean(typeof state !== 'undefined' && !String(state.renderSource || '').startsWith('raw') && state.cameraMode === 'page')}" ${s.matteOnly ? 'disabled' : ''}>重排多行谱</button>
            <button type="button" data-labinst="guitar_grid" aria-pressed="${Boolean(typeof state !== 'undefined' && !String(state.renderSource || '').startsWith('raw') && state.cameraMode === 'standing' && state.standingInstrumentMode === 'guitar_grid')}" ${s.matteOnly ? 'disabled' : ''}>吉他双卡指板</button>
            ${Object.entries(drumStageModes).map(([id, label]) => `<button type="button" data-labinst="${id}" aria-pressed="${drumStage && resolveActiveStandingVisualizerKind(s) === id}" ${s.matteOnly ? 'disabled' : ''}>${label}</button>`).join('')}
            <button type="button" data-labinst="piano_waterfall" aria-pressed="${Boolean(typeof state !== 'undefined' && !String(state.renderSource || '').startsWith('raw') && state.cameraMode === 'standing' && state.standingInstrumentMode === 'piano_waterfall')}" ${s.matteOnly ? 'disabled' : ''}>钢琴双向瀑布</button>
            <button type="button" data-labinst="staff5_stage" aria-pressed="${Boolean(typeof state !== 'undefined' && !String(state.renderSource || '').startsWith('raw') && state.cameraMode === 'standing' && state.standingInstrumentMode === 'staff5_stage')}" ${s.matteOnly ? 'disabled' : ''}>五线动态视奏</button>
            <button type="button" data-labinst="jianpu_stage" aria-pressed="${Boolean(typeof state !== 'undefined' && !String(state.renderSource || '').startsWith('raw') && state.cameraMode === 'standing' && state.standingInstrumentMode === 'jianpu_stage')}" ${s.matteOnly ? 'disabled' : ''}>简谱叠音视奏</button>
          </div>
          <div class="osf-subdivider">打击感粒子特效（游戏汁水反馈）</div>
          <div class="osf-seg-row">
            ${[
              { id: 'combo_cinema', label: '合奏回弹' },
              { id: 'shatter', label: '击点火花' },
              { id: 'glow', label: '余振光晕' },
              { id: 'fade_ripple', label: '单圈余波' },
              { id: 'condense', label: '入拍预示' },
              { id: 'off', label: '无粒子' }
            ].map((fx) => `<button type="button" data-labfx="${fx.id}" aria-pressed="${(typeof state !== 'undefined' ? (state.standingFxMode || 'combo_cinema') : 'combo_cinema') === fx.id}" ${s.matteOnly ? 'disabled' : ''}>${fx.label}</button>`).join('')}
          </div>
          ${!drumStage ? `<div class="osf-seg-row" style="margin-top:6px;">
            ${[
              { id: 'dual_deck', label: '双卡交接' },
              { id: 'monolith_3d', label: '立体单卡' },
              { id: 'imprint_pure', label: '简洁网格' }
            ].map((st) => `<button type="button" data-labststyle="${st.id}" aria-pressed="${(typeof state !== 'undefined' ? (state.standingStyle || 'dual_deck') : 'dual_deck') === st.id}" ${s.matteOnly ? 'disabled' : ''}>${st.label}</button>`).join('')}
          </div>
          <label class="osf-slider-row" style="margin-top:6px;">
            <span>立式把位大小</span>
            <input type="range" id="osfLabStandingScale" min="0.8" max="3.6" step="0.1" value="${typeof state !== 'undefined' ? (state.standingScale ?? 1.8) : 1.8}" ${s.matteOnly ? 'disabled' : ''}>
            <output>${Math.round(((typeof state !== 'undefined' ? (state.standingScale ?? 1.8) : 1.8)) * 100)}%</output>
          </label>` : ''}
          <div class="osf-batch-row" style="margin-top:6px;">
            ${!drumTrack && !drumStage ? `<button type="button" id="osfLabToggle3DFret" aria-pressed="${Boolean(typeof state !== 'undefined' && state.showFretboard)}" ${s.matteOnly ? 'disabled' : ''}>
              ${(typeof state !== 'undefined' && state.showFretboard) ? '底部3D动态指板：开' : '开启底部3D动态指板'}
            </button>` : ''}
            <button type="button" id="osfFxDisableLabBeta" class="osf-text-btn">退出 Beta</button>
          </div>
        `}
      </section>
    `;

    container.append(wrap);

    const commitFx = (reRenderPanel = false) => {
      WorkflowPrefs.saveFromScore(s);
      redrawLivePreview(s);
      if (typeof window !== 'undefined' && window.StageDirectEditor && window.StageDirectEditor.scheduleSyncOverlay) {
        window.StageDirectEditor.scheduleSyncOverlay();
      }
      if (reRenderPanel) renderFxInspectorInto(container, s, isCompact);
    };

    for (const b of wrap.querySelectorAll('[data-flow]')) {
      b.onclick = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.flowMode = b.dataset.flow;
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-fxflag]')) {
      b.onclick = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        const k = b.dataset.fxflag;
        curCfg[k] = !curCfg[k];
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-segmode]')) {
      b.onclick = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.segmentMode = b.dataset.segmode;
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-topstage]')) {
      b.onclick = () => {
        if (typeof state === 'undefined') return;
        const k = b.dataset.topstage;
        state.renderSource = 'engraved';
        s.designSource = 'engraved';
        if (k === 'page') {
          state.cameraMode = 'page';
          s.designCamera = 'page';
          s.designOverlay = 'follow_stage';
          state.vidOverlayKind = 'follow_stage';
        } else {
          state.cameraMode = 'standing';
          state.standingInstrumentMode = k;
          s.designCamera = 'standing';
          s.designStandingInstrument = k;
          s.designOverlay = 'standing';
          state.vidOverlayKind = 'standing';
          if (['drum_hybrid', 'drum_pad', 'drum_lanes'].includes(k) && typeof ensureScoreDrumVisual === 'function') {
            ensureScoreDrumVisual(s).mode = k;
          }
        }
        if (typeof resizeStage === 'function') resizeStage();
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-drummode]')) {
      b.onclick = () => {
        setStandingDrumMode(s, b.dataset.drummode);
        if (typeof resizeStage === 'function') resizeStage();
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-drumpal]')) {
      b.onclick = () => {
        const dvCur = typeof ensureScoreDrumVisual === 'function' ? ensureScoreDrumVisual(s) : null;
        if (dvCur) dvCur.palette = b.dataset.drumpal || 'studio_blue';
        commitFx(true);
      };
    }
    const drumColInp = wrap.querySelector('#osfDrumCustomColor');
    if (drumColInp) {
      drumColInp.oninput = () => {
        const dvCur = typeof ensureScoreDrumVisual === 'function' ? ensureScoreDrumVisual(s) : null;
        if (dvCur) {
          dvCur.customColor = drumColInp.value;
          dvCur.palette = 'custom';
        }
        commitFx(false);
      };
    }
    const drumLookInp = wrap.querySelector('#osfDrumLookahead');
    if (drumLookInp) {
      drumLookInp.oninput = () => {
        const dvCur = typeof ensureScoreDrumVisual === 'function' ? ensureScoreDrumVisual(s) : null;
        const v = Math.max(1.2, Math.min(4.0, Number(drumLookInp.value) || 2.2));
        if (dvCur) dvCur.lookaheadBeats = v;
        const out = drumLookInp.parentElement?.querySelector('output');
        if (out) out.textContent = `${v.toFixed(1)} 拍`;
        commitFx(false);
      };
    }
    const drumGuidesChk = wrap.querySelector('#osfDrumShowGuides');
    if (drumGuidesChk) {
      drumGuidesChk.onchange = () => {
        const dvCur = typeof ensureScoreDrumVisual === 'function' ? ensureScoreDrumVisual(s) : null;
        if (dvCur) dvCur.showGuides = drumGuidesChk.checked;
        commitFx(false);
      };
    }
    for (const b of wrap.querySelectorAll('[data-fxratio]')) {
      b.onclick = () => {
        const orig = document.querySelector(`.ratio-stage-pill[data-ratio="${b.dataset.fxratio}"]`);
        if (orig) orig.click();
        commitFx(true);
      };
    }
    const fxCapoSel = wrap.querySelector('#osfFxCapoSel');
    if (fxCapoSel) {
      fxCapoSel.onchange = () => {
        const origCapo = document.getElementById('capoSelect');
        if (origCapo) {
          origCapo.value = fxCapoSel.value;
          origCapo.dispatchEvent(new Event('change'));
        } else {
          s.capo = Math.max(0, Math.min(12, parseInt(fxCapoSel.value, 10) || 0));
        }
        commitFx(false);
      };
    }
    const fxTypoQuick = wrap.querySelector('#osfFxOpenTypoQuick');
    if (fxTypoQuick) {
      fxTypoQuick.onclick = () => {
        if (typeof showFlowTools === 'function') showFlowTools('字体与配色');
      };
    }
    for (const b of wrap.querySelectorAll('[data-open-dlpop]')) {
      b.onclick = () => {
        window.StageDirectEditor?.openPopover?.(b.dataset.openDlpop);
      };
    }
    for (const b of wrap.querySelectorAll('[data-anchorpct]')) {
      b.onclick = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.conveyorAnchorX = Math.max(0.04, Math.min(0.60, (Number(b.dataset.anchorpct) || 8) / 100));
        commitFx(true);
      };
    }
    const fxAnchorInp = wrap.querySelector('#osfFxAnchorX');
    if (fxAnchorInp) {
      fxAnchorInp.oninput = () => {
        const v = Math.max(4, Math.min(60, Number(fxAnchorInp.value) || 8));
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.conveyorAnchorX = v / 100;
        const out = fxAnchorInp.parentElement?.querySelector('output');
        if (out) out.textContent = `${v}%`;
        redrawLivePreview(s);
      };
      fxAnchorInp.onchange = () => WorkflowPrefs.saveFromScore(s);
    }
    for (const b of wrap.querySelectorAll('[data-bchunk]')) {
      b.onclick = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.beatsPerChunk = Number(b.dataset.bchunk) === 1 ? 1 : 2;
        commitFx(true);
      };
    }
    const applyCustomBreaks = () => {
      const inp = wrap.querySelector('#osfFxCustomBreaks');
      if (!inp) return;
      const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
      const totalBars = Math.max(1, s.measures?.length || 1);
      const parsed = [...new Set(
        inp.value
          .split(/[,，\s;；/]+/)
          .map((t) => Math.round(Number(t)))
          .filter((n) => Number.isFinite(n) && n >= 1 && n <= totalBars)
      )].sort((a, b) => a - b);
      curCfg.customBreaks = parsed;
      inp.value = parsed.join(', ');
      commitFx(false);
      if (typeof showToast === 'function') {
        showToast(parsed.length ? `已设置自定义断句起点：第 ${parsed.join(' / ')} 小节` : '已清空自定义断句，将整曲按单段显示');
      }
    };
    const breaksBtn = wrap.querySelector('#osfFxApplyBreaks');
    const breaksInp = wrap.querySelector('#osfFxCustomBreaks');
    if (breaksBtn) breaksBtn.onclick = applyCustomBreaks;
    if (breaksInp) {
      breaksInp.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          applyCustomBreaks();
        }
      };
    }
    for (const b of wrap.querySelectorAll('[data-trans]')) {
      b.onclick = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.transitionMode = b.dataset.trans;
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-phstyle]')) {
      b.onclick = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.playheadStyle = b.dataset.phstyle;
        commitFx(true);
      };
    }
    const phColorInp = wrap.querySelector('#osfFxPhColor');
    if (phColorInp) {
      phColorInp.oninput = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.playheadColor = phColorInp.value;
        const resetBtn = wrap.querySelector('#osfFxPhColorReset');
        if (resetBtn) resetBtn.disabled = false;
        redrawLivePreview(s);
      };
      phColorInp.onchange = () => WorkflowPrefs.saveFromScore(s);
    }
    const phColorReset = wrap.querySelector('#osfFxPhColorReset');
    if (phColorReset) {
      phColorReset.onclick = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.playheadColor = '';
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-plate]')) {
      b.onclick = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.backingPlate = b.dataset.plate;
        window.WorkbenchShell?.syncStageToVideoBackdrop?.();
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-barcut]')) {
      b.onclick = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.barlineCutMode = b.dataset.barcut;
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-edgeblur]')) {
      b.onclick = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.edgeBlurMode = b.dataset.edgeblur;
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-chmode]')) {
      b.onclick = () => {
        s.chordCropMode = b.dataset.chmode;
        if (s.chordCropMode !== 'off' && !cropsCount && typeof showToast === 'function') {
          showToast('尚未框选和弦图，点击「去框选」即可在谱面上拉框');
        }
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-mvmode]')) {
      b.onclick = () => {
        const curMv = typeof ensureScoreMetronomeVisual === 'function' ? ensureScoreMetronomeVisual(s) : mv;
        curMv.mode = b.dataset.mvmode;
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-mvcorner]')) {
      b.onclick = () => {
        const curMv = typeof ensureScoreMetronomeVisual === 'function' ? ensureScoreMetronomeVisual(s) : mv;
        curMv.corner = b.dataset.mvcorner;
        commitFx(true);
      };
    }
    const mvFlashChk = wrap.querySelector('#osfMvBarlineFlash');
    if (mvFlashChk) {
      mvFlashChk.onchange = () => {
        const curMv = typeof ensureScoreMetronomeVisual === 'function' ? ensureScoreMetronomeVisual(s) : mv;
        curMv.barlineFlash = mvFlashChk.checked;
        commitFx(false);
      };
    }

    const bindSlider = (sel, setter, fmt) => {
      const el = wrap.querySelector(sel);
      if (!el) return;
      const out = el.parentElement?.querySelector('output');
      el.oninput = () => {
        const val = Number(el.value);
        setter(val);
        if (out) out.textContent = fmt(val);
        redrawLivePreview(s);
      };
      el.onchange = () => WorkflowPrefs.saveFromScore(s);
    };
    bindSlider('#osfFxDissolve', (v) => { (typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg).dissolveStrength = v; }, (v) => `${Math.round(v * 100)}%`);
    bindSlider('#osfFxAnchorX', (v) => { (typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg).conveyorAnchorX = v; }, (v) => `${Math.round(v * 100)}%`);
    bindSlider('#osfFxTransMs', (v) => { (typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg).transitionMs = v; }, (v) => `${v}ms`);
    bindSlider('#osfFxPhWidth', (v) => { (typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg).playheadWidth = v; }, (v) => `${Number(v).toFixed(1)}px`);
    bindSlider('#osfFxPlateAlpha', (v) => { (typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg).backingAlpha = v; }, (v) => `${Math.round(v * 100)}%`);
    bindSlider('#osfFxTrimPx', (v) => { (typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg).barlineTrimPx = v; }, (v) => `${v}px`);
    bindSlider(
      '#osfFxSeamOverlap',
      (v) => { (typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg).seamOverlapPx = v; },
      (v) => (v < 0 ? `叠合 ${v}px` : (v === 0 ? '紧贴 0px' : `+${v}px`))
    );
    bindSlider('#osfFxFeather', (v) => { (typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg).edgeFeatherPx = v; }, (v) => `${v}px`);
    bindSlider('#osfFxChordH', (v) => { s.chordCropHeightPct = v; }, (v) => `${v}%`);
    bindSlider('#osfMvScale', (v) => { (typeof ensureScoreMetronomeVisual === 'function' ? ensureScoreMetronomeVisual(s) : mv).scale = v; }, (v) => `${Math.round(v * 100)}%`);
    bindSlider('#osfMvAlpha', (v) => { (typeof ensureScoreMetronomeVisual === 'function' ? ensureScoreMetronomeVisual(s) : mv).opacity = v; }, (v) => `${Math.round(v * 100)}%`);
    bindSlider('#osfMvAudioVol', (v) => {
      if (typeof state !== 'undefined') state.metroVolume = v;
      if (typeof ensureScoreAudioSync === 'function') {
        ensureScoreAudioSync(s).mix.metroVol = Math.max(0.05, Math.min(1.0, v * 0.65));
      }
    }, (v) => `${Math.round(v * 100)}%`);
    bindSlider('#osfLabStandingScale', (v) => {
      if (typeof state !== 'undefined') state.standingScale = v;
    }, (v) => `${Math.round(v * 100)}%`);
    bindSlider('#osfDrumSize', (v) => { ensureScoreDrumVisual(s).scale = v / 100; }, (v) => `${v}%`);

    const trimClefChk = wrap.querySelector('#osfFxTrimRowClef');
    if (trimClefChk) {
      trimClefChk.onchange = () => {
        const curCfg = typeof ensureScoreMotionConfig === 'function' ? ensureScoreMotionConfig(s) : cfg;
        curCfg.trimRowClef = trimClefChk.checked;
        commitFx(false);
      };
    }

    const mvPlayBtn = wrap.querySelector('#osfMvPlayFollow');
    if (mvPlayBtn) {
      mvPlayBtn.onclick = () => {
        document.getElementById('osfBtnPlay')?.click();
        setTimeout(() => renderFxInspectorInto(container, s, isCompact), 40);
      };
    }
    const mvSoundBtn = wrap.querySelector('#osfMvSoundToggle');
    if (mvSoundBtn) {
      mvSoundBtn.onclick = () => {
        document.getElementById('btnMetronomeToggle')?.click();
        renderFxInspectorInto(container, s, isCompact);
      };
    }
    const mvToneBtn = wrap.querySelector('#osfMvToneToggle');
    if (mvToneBtn) {
      mvToneBtn.onclick = () => {
        if (typeof state !== 'undefined') {
          state.metroTone = state.metroTone === 'sine' ? 'wood' : 'sine';
          window.previewMetroTick?.();
        }
        renderFxInspectorInto(container, s, isCompact);
      };
    }
    const mvPreviewBtn = wrap.querySelector('#osfMvPreviewClick');
    if (mvPreviewBtn) {
      mvPreviewBtn.onclick = () => window.previewMetroTick?.();
    }

    // Lab Beta controls in FX inspector
    const enableLabBtn = wrap.querySelector('#osfFxEnableLabBeta');
    if (enableLabBtn) {
      enableLabBtn.onclick = () => {
        if (window.WorkbenchShell?.promptEnableLabBeta) {
          window.WorkbenchShell.promptEnableLabBeta(() => renderFxInspectorInto(container, s, isCompact));
        } else {
          WorkflowPrefs.setLabBetaEnabled(true);
          renderFxInspectorInto(container, s, isCompact);
        }
      };
    }
    const disableLabBtn = wrap.querySelector('#osfFxDisableLabBeta');
    if (disableLabBtn) {
      disableLabBtn.onclick = () => {
        WorkflowPrefs.setLabBetaEnabled(false);
        renderFxInspectorInto(container, s, isCompact);
      };
    }
    const runLabOcrNow = wrap.querySelector('#osfFxRunLabOcrNow');
    if (runLabOcrNow) {
      runLabOcrNow.onclick = async () => {
        if (typeof switchRasterView !== 'function') return;
        if (!WorkflowPrefs.getLabBetaEnabled()) {
          WorkflowPrefs.setLabBetaEnabled(true);
          window.WorkbenchShell?.syncLabBetaUI?.(false);
        }
        runLabOcrNow.disabled = true;
        runLabOcrNow.textContent = '正在切换内置开源识谱算法…';
        try {
          await switchRasterView(s, 'both');
          renderFxInspectorInto(container, s, isCompact);
          showToast?.('已切换至内置开源识谱算法：支持开源类 GP 播放、乐器谱型转换与导出 GP / MusicXML');
        } catch (err) {
          showToast?.(`切换失败：${err.message || ''}`);
          runLabOcrNow.disabled = false;
          runLabOcrNow.textContent = '切换到内置开源识谱算法 (Beta)';
        }
      };
    }
    const openNoteRevBtn = wrap.querySelector('#osfFxOpenNoteReview');
    if (openNoteRevBtn) {
      openNoteRevBtn.onclick = () => {
        window.WorkbenchShell?.openInspectorTab?.('review');
      };
    }
    const revertMatteBtn = wrap.querySelector('#osfFxRevertRawMatte');
    if (revertMatteBtn) {
      revertMatteBtn.onclick = () => {
        s.matteOnly = true;
        s.betaAlgoActive = false;
        if (typeof state !== 'undefined') {
          const pm0 = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(s, 0) : null;
          const rawKey = pm0?.inkMode === 'white' ? 'raw_alpha_white' : 'raw_alpha_dark';
          state.renderSource = rawKey;
          s.designSource = rawKey;
          s.designOverlay = 'orig_alpha';
          state.vidOverlayKind = 'orig_alpha';
        }
        if (typeof syncTransportUI === 'function') syncTransportUI();
        commitFx(true);
        showToast?.('已切回透明原图抠图');
      };
    }
    for (const b of wrap.querySelectorAll('[data-instconv]')) {
      b.onclick = () => {
        if (typeof state === 'undefined') return;
        const k = b.dataset.instconv;
        if (k === 'raw_matte') {
          const pageMatte0 = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(s, 0) : null;
          state.renderSource = pageMatte0?.inkMode === 'white' ? 'raw_alpha_white' : 'raw_alpha_dark';
          s.designSource = state.renderSource;
          s.designOverlay = 'orig_alpha';
          state.vidOverlayKind = 'orig_alpha';
        } else {
          state.renderSource = 'engraved';
          s.designSource = 'engraved';
          if (k === 'guitar_tab') {
            s.notationKind = 'tab_6';
            state.cameraMode = 'page';
            s.designCamera = 'page';
            s.designOverlay = 'ribbon';
            state.vidOverlayKind = 'ribbon';
            state.showNotationLayers = { staff5: false, tab6: true, jianpu: false };
          } else if (k === 'guitar_dual') {
            s.notationKind = 'dual';
            state.cameraMode = 'page';
            s.designCamera = 'page';
            s.designOverlay = 'ribbon';
            state.vidOverlayKind = 'ribbon';
            state.showNotationLayers = { staff5: true, tab6: true, jianpu: false };
          } else if (k === 'piano_staff') {
            s.notationKind = 'staff_5';
            state.cameraMode = 'page';
            s.designCamera = 'page';
            s.designOverlay = 'ribbon';
            state.vidOverlayKind = 'ribbon';
            state.showNotationLayers = { staff5: true, tab6: false, jianpu: false };
            state.timbre = 'bell';
          } else if (k === 'jianpu') {
            s.notationKind = 'jianpu';
            state.cameraMode = 'page';
            s.designCamera = 'page';
            s.designOverlay = 'ribbon';
            state.vidOverlayKind = 'ribbon';
            state.showNotationLayers = { staff5: false, tab6: false, jianpu: true };
          } else if (k === 'drum_kit') {
            s.notationKind = 'drum_5';
            state.cameraMode = 'standing';
            state.standingInstrumentMode = 'drum_hybrid';
            s.designCamera = 'standing';
            s.designStandingInstrument = 'drum_hybrid';
            if (typeof ensureScoreDrumVisual === 'function') ensureScoreDrumVisual(s).mode = 'drum_hybrid';
            s.designOverlay = 'standing';
            state.vidOverlayKind = 'standing';
          }
          if (typeof syncStandingInstUI === 'function') syncStandingInstUI();
          if (typeof syncStandingAndFxUI === 'function') syncStandingAndFxUI();
        }
        if (typeof syncTransportUI === 'function') syncTransportUI();
        if (typeof resizeStage === 'function') resizeStage();
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-labstage]')) {
      b.onclick = () => {
        if (typeof state === 'undefined') return;
        if (b.dataset.labstage === 'raw_matte') {
          const pageMatte0 = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(s, 0) : null;
          state.renderSource = pageMatte0?.inkMode === 'white' ? 'raw_alpha_white' : 'raw_alpha_dark';
          s.designSource = state.renderSource;
          s.designOverlay = 'orig_alpha';
          state.vidOverlayKind = 'orig_alpha';
        } else {
          state.renderSource = 'engraved';
          state.cameraMode = 'page';
          s.designSource = 'engraved';
          s.designCamera = 'page';
          s.designOverlay = 'ribbon';
          state.vidOverlayKind = 'ribbon';
        }
        if (typeof syncTransportUI === 'function') syncTransportUI();
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-labinst]')) {
      b.onclick = () => {
        if (typeof state === 'undefined') return;
        state.renderSource = 'engraved';
        state.cameraMode = 'standing';
        state.standingInstrumentMode = b.dataset.labinst;
        s.designSource = 'engraved';
        s.designCamera = 'standing';
        s.designStandingInstrument = b.dataset.labinst;
        if (['drum_hybrid', 'drum_pad', 'drum_lanes'].includes(b.dataset.labinst) && typeof ensureScoreDrumVisual === 'function') {
          ensureScoreDrumVisual(s).mode = b.dataset.labinst;
        }
        s.designOverlay = 'standing';
        state.vidOverlayKind = 'standing';
        if (b.dataset.labinst === 'guitar_grid') state.showFretboard = true;
        if (typeof syncStandingInstUI === 'function') syncStandingInstUI();
        if (typeof syncStandingAndFxUI === 'function') syncStandingAndFxUI();
        if (typeof syncTransportUI === 'function') syncTransportUI();
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-labfx]')) {
      b.onclick = () => {
        if (typeof state === 'undefined') return;
        state.standingFxMode = b.dataset.labfx;
        if (typeof syncStandingAndFxUI === 'function') syncStandingAndFxUI();
        commitFx(true);
      };
    }
    for (const b of wrap.querySelectorAll('[data-labststyle]')) {
      b.onclick = () => {
        if (typeof state === 'undefined') return;
        state.standingStyle = b.dataset.labststyle;
        if (typeof syncStandingAndFxUI === 'function') syncStandingAndFxUI();
        commitFx(true);
      };
    }
    const fret3dBtn = wrap.querySelector('#osfLabToggle3DFret');
    if (fret3dBtn) {
      fret3dBtn.onclick = () => {
        document.getElementById('btnToggleFretVisible')?.click();
        commitFx(true);
      };
    }

    const hideChk = wrap.querySelector('#osfFxChordHide');
    if (hideChk) {
      hideChk.onchange = () => {
        s.chordCropStripHide = hideChk.checked;
        commitFx(false);
      };
    }

    const goCropBtn = wrap.querySelector('#osfFxGoChordCrop');
    if (goCropBtn) {
      goCropBtn.onclick = () => {
        window.WorkbenchShell?.goStep?.('confirm', { tool: 'chords' });
      };
    }

    bindStageAppearanceControls(wrap, s, () => {
      commitFx(false);
      window.WorkbenchShell?.refreshAppearancePanels();
    });
    for (const b of wrap.querySelectorAll('[data-revmode]')) {
      b.onclick = () => {
        if (typeof StudioSampler !== 'undefined' && StudioSampler.setReverbConfig) {
          StudioSampler.setReverbConfig(b.dataset.revmode);
          renderFxInspectorInto(container, s, isCompact);
        }
      };
    }
    const revMixInp = wrap.querySelector('#osfRevMix');
    if (revMixInp) {
      revMixInp.oninput = () => {
        if (typeof StudioSampler !== 'undefined' && StudioSampler.setReverbConfig) {
          const cur = StudioSampler.getReverbConfig();
          StudioSampler.setReverbConfig(cur.mode, Number(revMixInp.value) / 100);
          const out = revMixInp.parentElement?.querySelector('output');
          if (out) out.textContent = `${Math.round(Number(revMixInp.value))}%`;
        }
      };
    }
  }

  globalScope.WorkflowPrefs = WorkflowPrefs;
  globalScope.WorkflowPages = {
    renderImportStep,
    renderConfirmStep,
    renderFxInspectorInto
  };
})(typeof window !== 'undefined' ? window : globalThis);
