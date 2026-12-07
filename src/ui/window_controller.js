// OpenScoreFlow v25.0 Unified Stage Window Controller, Snap & Platform Safe-Zone Engine
(function initWindowController(globalScope) {
  const PRESETS_LS_KEY = 'osf_v25_layout_presets';
  let activeHost = null;
  let compactMode = false;
  let activeSnapLines = { v: null, h: null };

  const BUILTIN_PRESETS = [
    {
      id: 'douyin_9_16',
      label: '抖音竖屏底部叠谱',
      aspect: '9:16',
      safeZone: 'douyin',
      box: { cx: 0.5, cy: 0.72, widthPct: 92, heightPct: 26, scale: 1.0, scoreOpacity: 1.0, fadeIn: 0.3, fadeOut: 0.4, style: 'pure-alpha' }
    },
    {
      id: 'bili_16_9',
      label: 'B站横屏双栏教学',
      aspect: '16:9',
      safeZone: 'bilibili',
      box: { cx: 0.5, cy: 0.80, widthPct: 94, heightPct: 28, scale: 1.0, scoreOpacity: 1.0, fadeIn: 0.2, fadeOut: 0.3, style: 'frosted-light' }
    },
    {
      id: 'xhs_3_4',
      label: '小红书 3:4 清爽透明',
      aspect: '3:4',
      safeZone: 'xhs',
      box: { cx: 0.5, cy: 0.78, widthPct: 92, heightPct: 25, scale: 1.0, scoreOpacity: 0.96, fadeIn: 0.2, fadeOut: 0.2, style: 'pure-alpha' }
    },
    {
      id: 'alpha_strip',
      label: '纯透明大字长条',
      aspect: '16:9',
      safeZone: 'none',
      box: { cx: 0.5, cy: 0.50, widthPct: 98, heightPct: 34, scale: 1.15, scoreOpacity: 1.0, fadeIn: 0, fadeOut: 0, style: 'pure-alpha' }
    }
  ];

  const SAFE_ZONES = {
    none: { label: '关闭安全区', regions: [] },
    douyin: {
      label: '抖音 9:16 安全区',
      regions: [
        { x: 0, y: 0, w: 1, h: 0.11, label: '顶部搜索/关注区' },
        { x: 0.84, y: 0.42, w: 0.16, h: 0.44, label: '右侧互动栏' },
        { x: 0, y: 0.83, w: 1, h: 0.17, label: '底部标题与进度区' }
      ]
    },
    bilibili: {
      label: 'B站 16:9 安全区',
      regions: [
        { x: 0, y: 0, w: 1, h: 0.08, label: '顶部弹幕/标题区' },
        { x: 0, y: 0.88, w: 1, h: 0.12, label: '底部播放控件区' }
      ]
    },
    xhs: {
      label: '小红书 3:4 安全区',
      regions: [
        { x: 0, y: 0, w: 1, h: 0.09, label: '顶部返回/作者栏' },
        { x: 0, y: 0.82, w: 1, h: 0.18, label: '底部笔记描述栏' }
      ]
    }
  };

  const MODULE_DEFS = [
    { key: 'scoreOverlay', label: '谱面主窗' },
    { key: 'standingCard', label: '立式舞台' },
    { key: 'fretboard', label: '底部指板' },
    { key: 'chordHud', label: '和弦图/胶囊' },
    { key: 'tempoTime', label: '速度 / 拍号' },
    { key: 'metronome', label: '图形节拍器' },
    { key: 'titleCaption', label: '曲名题字' }
  ];

  function getScore() {
    return typeof getActiveScore === 'function' ? getActiveScore() : null;
  }

  function ensureLayoutConfig(score) {
    if (!score) return null;
    if (!score.layoutConfig || typeof score.layoutConfig !== 'object') {
      score.layoutConfig = {
        modules: {
          scoreOverlay: { visible: true, locked: false },
          standingCard: { visible: true, locked: false },
          fretboard: { visible: false, locked: false },
          chordHud: { visible: true, locked: false },
          tempoTime: { visible: true, locked: false },
          metronome: { visible: false, locked: false },
          titleCaption: { visible: false, locked: false, explicit: false }
        },
        safeZone: 'none',
        activePreset: ''
      };
    }
    if (!score.layoutConfig.modules || typeof score.layoutConfig.modules !== 'object') {
      score.layoutConfig.modules = {};
    }
    for (const def of MODULE_DEFS) {
      if (!score.layoutConfig.modules[def.key]) {
        score.layoutConfig.modules[def.key] = {
          visible: def.key !== 'fretboard' && def.key !== 'titleCaption' && def.key !== 'metronome',
          locked: false,
          ...(def.key === 'titleCaption' ? { explicit: false } : {})
        };
      }
    }
    if (score.layoutConfig.modules.titleCaption && score.layoutConfig.modules.titleCaption.explicit === undefined) {
      score.layoutConfig.modules.titleCaption.visible = false;
      score.layoutConfig.modules.titleCaption.explicit = false;
    }
    return score.layoutConfig;
  }

  function loadCustomPresets() {
    try {
      const raw = localStorage.getItem(PRESETS_LS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveCustomPresets(list) {
    try {
      localStorage.setItem(PRESETS_LS_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  function syncFromScore(score) {
    const cfg = ensureLayoutConfig(score);
    if (!cfg || typeof state === 'undefined') return;
    const fretVis = cfg.modules.fretboard.visible === true;
    state.showFretboard = fretVis;
    if (state.vidOvBox) state.vidOvBox.neck = fretVis;
    const chordVis = cfg.modules.chordHud.visible !== false;
    state.showChordDiagrams = chordVis;
    if (!score.stageElements || typeof score.stageElements !== 'object') score.stageElements = {};
    if (!score.stageElements.visibility || typeof score.stageElements.visibility !== 'object') score.stageElements.visibility = {};
    score.stageElements.hideHeaderChords = !chordVis;
    score.stageElements.visibility.showChordDiagrams = chordVis;
    const tempoVis = cfg.modules.tempoTime ? cfg.modules.tempoTime.visible !== false : true;
    score.stageElements.visibility.showTempoTime = tempoVis;
    if (cfg.modules.titleCaption?.explicit === true) {
      score.stageElements.visibility.showTitle = cfg.modules.titleCaption.visible === true;
    }
    if (state.overlayShowFlags) {
      state.overlayShowFlags.songTitle = cfg.modules.titleCaption.visible === true && cfg.modules.titleCaption.explicit === true;
      state.overlayShowFlags.tempoTime = tempoVis;
      state.overlayShowFlags.chordDiagrams = chordVis;
    }
  }

  function applyBoxMutation(label, mutator) {
    const score = getScore();
    if (!score || typeof state === 'undefined') return;
    ensureLayoutConfig(score);
    const beforeBox = structuredClone(state.vidOvBox);
    const beforeLayout = structuredClone(score.layoutConfig);
    mutator(state.vidOvBox, score.layoutConfig);
    const afterBox = structuredClone(state.vidOvBox);
    const afterLayout = structuredClone(score.layoutConfig);

    const applyState = (b, l) => {
      Object.assign(state.vidOvBox, structuredClone(b));
      score.layoutConfig = structuredClone(l);
      syncFromScore(score);
      if (typeof saveClipPlacement === 'function') saveClipPlacement();
      if (typeof syncVideoOverlayControlsUI === 'function') syncVideoOverlayControlsUI();
      if (typeof syncTransportUI === 'function') syncTransportUI();
      if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
        renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
      }
      if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
      refresh();
    };

    applyState(afterBox, afterLayout);
    if (window.CommandHistory) {
      window.CommandHistory.push(label, () => applyState(beforeBox, beforeLayout), () => applyState(afterBox, afterLayout));
    }
  }

  function snapOverlayDrag(rawCx, rawCy, box) {
    const thresh = 0.018;
    let cx = rawCx;
    let cy = rawCy;
    activeSnapLines = { v: null, h: null };

    const halfW = (box.widthPct || 94) / 200;
    const halfH = (box.heightPct || 26) / 200;

    const vTargets = [0.5, 0.04 + halfW, 0.96 - halfW];
    for (const vt of vTargets) {
      if (Math.abs(rawCx - vt) < thresh) {
        cx = vt;
        activeSnapLines.v = vt === 0.5 ? 0.5 : (vt < 0.5 ? 0.04 : 0.96);
        break;
      }
    }
    const hTargets = [0.5, 0.11 + halfH, 0.82 - halfH, 0.88 - halfH];
    for (const ht of hTargets) {
      if (Math.abs(rawCy - ht) < thresh) {
        cy = ht;
        activeSnapLines.h = ht === 0.5 ? 0.5 : (ht < 0.5 ? 0.11 : (ht + halfH));
        break;
      }
    }
    return { cx: +cx.toFixed(3), cy: +cy.toFixed(3) };
  }

  function clearSnapGuides() {
    activeSnapLines = { v: null, h: null };
  }

  function drawStageGuides(ctx, cw, ch) {
    const score = getScore();
    const cfg = ensureLayoutConfig(score);
    const zone = SAFE_ZONES[cfg?.safeZone || 'none'];

    ctx.save();
    ctx.globalAlpha = 1;
    if (zone && zone.regions.length) {
      ctx.font = `600 ${Math.max(10, Math.round(cw * 0.011))}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const r of zone.regions) {
        const rx = r.x * cw;
        const ry = r.y * ch;
        const rw = r.w * cw;
        const rh = r.h * ch;
        ctx.fillStyle = 'rgba(255, 59, 48, 0.10)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = 'rgba(255, 59, 48, 0.55)';
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255, 59, 48, 0.88)';
        scoreFillText(ctx, r.label, rx + rw * 0.5, ry + rh * 0.5);
      }
    }

    if (activeSnapLines.v !== null) {
      const vx = activeSnapLines.v * cw;
      ctx.strokeStyle = '#0071E3';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx, ch);
      ctx.stroke();
    }
    if (activeSnapLines.h !== null) {
      const hy = activeSnapLines.h * ch;
      ctx.strokeStyle = '#0071E3';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(0, hy);
      ctx.lineTo(cw, hy);
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderInto(container, isCompact = false, focusSection = '') {
    if (!container) return;
    activeHost = container;
    compactMode = Boolean(isCompact);
    const score = getScore();
    if (!score || typeof state === 'undefined') return;
    const cfg = ensureLayoutConfig(score);
    const box = state.vidOvBox || {};
    if (!box.vidAdjust || typeof box.vidAdjust !== 'object') {
      box.vidAdjust = { brightness: 100, contrast: 100, saturate: 100, cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0, fitMode: 'contain' };
    }
    const va = box.vidAdjust;
    const hasRealVid = Boolean(state.vidElement && !state.vidUsingSynthetic4K);
    const customPresets = loadCustomPresets();

    container.replaceChildren();
    const root = document.createElement('div');
    root.className = 'osf-win-root';

    // 0. Compact Video/Audio Auto-BPM Sync Card
    const tempoInfo = (typeof BgmRuntime !== 'undefined' && typeof BgmRuntime.getTempoComparison === 'function')
      ? BgmRuntime.getTempoComparison(score)
      : null;
    const tempoCmp = tempoInfo ? (tempoInfo.hasSeparateEditBpm ? tempoInfo.editComparison : tempoInfo.comparison) : null;
    const tempoCard = document.createElement('section');
    tempoCard.className = `studio-subcard osf-clip-tempo-card ${tempoCmp?.status === 'mismatch' ? 'is-warn' : ((tempoCmp?.status === 'matched' || tempoCmp?.status === 'harmonic_match') ? 'is-ok' : '')}`;
    const curBaseBpm = typeof formatBpmDisplay === 'function' ? formatBpmDisplay(score.bpm || 96) : Math.round(score.bpm || 96);
    const curEditBpm = typeof formatBpmDisplay === 'function' ? formatBpmDisplay(score.editBpm || curBaseBpm) : curBaseBpm;
    tempoCard.innerHTML = `
      <div class="osf-card-head">
        <span>速度对拍 · 音视频测速</span>
        <button type="button" class="osf-mini-reset" id="osfClipOpenTempoPop" data-open-tempo="1">调速面板</button>
      </div>
      <div class="osf-clip-tempo-line">
        <span>谱面 <b>${curBaseBpm} BPM</b>${Math.abs(curEditBpm - curBaseBpm) > 0.05 ? ` · 对轨 <b>${curEditBpm}</b>` : ''}</span>
        ${tempoCmp && tempoCmp.normalizedBpm
          ? `<span class="osf-tempo-status-pill ${tempoCmp.status === 'mismatch' ? 'is-warn' : 'is-ok'}">${tempoCmp.status === 'mismatch' ? `实测 ${tempoCmp.normalizedBpm} (${tempoCmp.diffBpm > 0 ? '+' : ''}${tempoCmp.diffBpm})` : (tempoCmp.status === 'harmonic_match' ? `实测 ${tempoCmp.rawBpm} · 倍频一致` : `实测 ${tempoCmp.normalizedBpm} · 一致`)}</span>`
          : `<span class="osf-tempo-status-pill">${hasRealVid ? '未检出稳定拍' : '待传视频/伴奏'}</span>`}
      </div>
      ${tempoCmp?.status === 'mismatch' && tempoCmp.normalizedBpm ? `
        <div class="osf-seg-row" style="margin-top:6px;">
          <button type="button" id="osfClipSyncBpmScore" aria-pressed="true">同步谱面 ${tempoCmp.normalizedBpm}</button>
          <button type="button" id="osfClipSyncBpmEdit">仅对轨 ${tempoCmp.speedRatio.toFixed(2)}×</button>
        </div>
      ` : ''}
    `;
    tempoCard.querySelector('#osfClipOpenTempoPop').onclick = (e) => window.OsfTempoSync?.openPopover?.(e.currentTarget);
    tempoCard.querySelector('#osfClipSyncBpmScore')?.addEventListener('click', () => {
      if (typeof applyUnifiedScoreBpm === 'function') applyUnifiedScoreBpm(tempoCmp.normalizedBpm, `已同步谱面速度至 ${tempoCmp.normalizedBpm} BPM`);
      refresh();
    });
    tempoCard.querySelector('#osfClipSyncBpmEdit')?.addEventListener('click', () => {
      if (typeof applyVideoSyncEditBpm === 'function') applyVideoSyncEditBpm(tempoCmp.normalizedBpm, `已启用对轨变速 ${tempoCmp.normalizedBpm} BPM`);
      refresh();
    });
    root.append(tempoCard);

    // 1. Minimalist PiP Score Layer Card
    const pipCard = document.createElement('section');
    pipCard.className = 'studio-subcard';
    const curStyle = box.style || 'pure-alpha';
    pipCard.innerHTML = `
      <div class="osf-card-head">
        <span>谱面画中画叠层</span>
        <button type="button" class="osf-mini-reset" id="osfClipResetPip">重置叠层</button>
      </div>
      <div class="osf-seg-row" data-pippos>
        <button type="button" data-cy="0.16" aria-pressed="${(box.cy ?? 0.8) <= 0.28}">靠顶</button>
        <button type="button" data-cy="0.50" aria-pressed="${(box.cy ?? 0.8) > 0.28 && (box.cy ?? 0.8) < 0.66}">居中</button>
        <button type="button" data-cy="0.82" aria-pressed="${(box.cy ?? 0.8) >= 0.66}">靠底</button>
      </div>
      <div class="osf-seg-row" data-pipstyle style="margin-top:6px;">
        <button type="button" data-bstyle="pure-alpha" aria-pressed="${curStyle === 'pure-alpha' || curStyle === 'pure-white'}">纯透明底</button>
        <button type="button" data-bstyle="frosted-light" aria-pressed="${curStyle === 'frosted-light'}">浅磨砂底</button>
        <button type="button" data-bstyle="frosted-dark" aria-pressed="${curStyle === 'frosted-dark'}">深磨砂底</button>
      </div>
      <label class="osf-slider-row"><span>谱面宽度</span><input type="range" data-pip="widthPct" min="30" max="100" step="1" value="${Math.round(box.widthPct ?? 94)}"><output>${Math.round(box.widthPct ?? 94)}%</output></label>
      <label class="osf-slider-row"><span>谱面高度</span><input type="range" data-pip="heightPct" min="12" max="75" step="1" value="${Math.round(box.heightPct ?? 26)}"><output>${Math.round(box.heightPct ?? 26)}%</output></label>
      <label class="osf-slider-row"><span>内容缩放</span><input type="range" data-pip="scale" min="60" max="200" step="5" value="${Math.round((box.scale ?? 1.15) * 100)}"><output>${Math.round((box.scale ?? 1.15) * 100)}%</output></label>
      <label class="osf-slider-row"><span>谱面透明度</span><input type="range" data-pip="scoreOpacity" min="15" max="100" step="5" value="${Math.round((box.scoreOpacity ?? 1) * 100)}"><output>${Math.round((box.scoreOpacity ?? 1) * 100)}%</output></label>
      <label class="osf-slider-row"><span>谱面对比度</span><input type="range" data-pip="scoreContrast" min="60" max="200" step="5" value="${Math.round(box.scoreContrast ?? 100)}"><output>${Math.round(box.scoreContrast ?? 100)}%</output></label>
      <label class="osf-slider-row"><span>反差描边</span><input type="range" data-pip="scoreStroke" min="0" max="4" step="0.5" value="${Number(box.scoreStroke ?? 0).toFixed(1)}"><output>${Number(box.scoreStroke ?? 0).toFixed(1)}px</output></label>
      ${curStyle !== 'pure-alpha' && curStyle !== 'pure-white' ? `<label class="osf-slider-row"><span>底板透明</span><input type="range" data-pip="alpha" min="0" max="100" step="5" value="${Math.round((box.alpha ?? 0.82) * 100)}"><output>${Math.round((box.alpha ?? 0.82) * 100)}%</output></label>` : ''}
      <div class="osf-inline-pair">
        <label><span>淡入 (秒)</span><input type="number" data-pip="fadeIn" min="0" max="30" step="0.1" value="${Number(box.fadeIn || 0).toFixed(1)}"></label>
        <label><span>淡出 (秒)</span><input type="number" data-pip="fadeOut" min="0" max="30" step="0.1" value="${Number(box.fadeOut || 0).toFixed(1)}"></label>
      </div>
    `;
    pipCard.querySelector('#osfClipResetPip').onclick = () => {
      applyBoxMutation('重置谱面叠层', (bx) => {
        Object.assign(bx, { cx: 0.5, cy: 0.80, widthPct: 94, heightPct: 26, scale: 1.0, scoreOpacity: 1.0, scoreContrast: 100, scoreStroke: 0, fadeIn: 0, fadeOut: 0 });
      });
    };
    for (const b of pipCard.querySelectorAll('[data-cy]')) {
      b.onclick = () => {
        const cy = Number(b.dataset.cy);
        applyBoxMutation('调整叠谱垂直位置', (bx) => { bx.cx = 0.5; bx.cy = cy; });
      };
    }
    for (const b of pipCard.querySelectorAll('[data-bstyle]')) {
      b.onclick = () => {
        const st = b.dataset.bstyle;
        applyBoxMutation('切换谱面叠层底板', (bx) => {
          bx.style = st;
          bx.alpha = st === 'pure-alpha' ? 0 : (bx.alpha > 0.05 ? bx.alpha : 0.82);
        });
      };
    }
    for (const inp of pipCard.querySelectorAll('[data-pip]')) {
      const k = inp.dataset.pip;
      const out = inp.parentElement?.querySelector('output');
      const commit = (record) => {
        const val = Number(inp.value);
        if (!Number.isFinite(val)) return;
        const applyVal = (bx) => {
          if (k === 'scale') bx.scale = Math.max(0.6, Math.min(2.0, val / 100));
          else if (k === 'scoreOpacity' || k === 'alpha') bx[k] = Math.max(0, Math.min(1.0, val / 100));
          else if (k === 'scoreContrast') bx.scoreContrast = Math.max(60, Math.min(200, Math.round(val)));
          else if (k === 'scoreStroke') bx.scoreStroke = Math.max(0, Math.min(4, Number(val.toFixed(1))));
          else if (k === 'fadeIn' || k === 'fadeOut') bx[k] = Math.max(0, Math.min(30, val));
          else bx[k] = Math.max(10, Math.min(100, Math.round(val)));
        };
        if (record) {
          applyBoxMutation('调节谱面画中画参数', applyVal);
        } else {
          applyVal(state.vidOvBox);
          if (out) out.textContent = k === 'scoreStroke' ? `${val.toFixed(1)}px` : `${Math.round(val)}%`;
          if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
            renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
          }
        }
      };
      inp.oninput = () => commit(false);
      inp.onchange = () => commit(true);
    }

    // 2. Minimalist Video Color Adjust, Aspect & Crop Card
    const vidCard = document.createElement('section');
    vidCard.className = 'studio-subcard';
    const curAspect = state.vidAspectMode || 'sync_stage';
    const aspectOptions = [
      hasRealVid ? { id: 'native_vid', label: '原片' } : { id: 'score_only', label: '仅谱面' },
      { id: '16:9', label: '16:9' },
      { id: '9:16', label: '9:16' },
      { id: '4:3', label: '4:3' },
      { id: '3:4', label: '3:4' },
      { id: '1:1', label: '1:1' }
    ];
    vidCard.innerHTML = `
      <div class="osf-card-head">
        <span>视频画面调节与裁剪</span>
        <div class="osf-inline-mini-acts">
          <button type="button" class="osf-mini-reset" id="osfClipPickVid">${hasRealVid ? '换视频' : '传视频'}</button>
          <button type="button" class="osf-mini-reset" id="osfClipResetVid">重置画面</button>
        </div>
      </div>
      <div class="osf-seg-grid-3" data-vaspect>
        ${aspectOptions.map((a) => `<button type="button" data-aspect="${a.id}" aria-pressed="${curAspect === a.id}">${a.label}</button>`).join('')}
      </div>
      <div class="osf-seg-row" data-vfit style="margin-top:6px;">
        <button type="button" data-fit="contain" aria-pressed="${va.fitMode !== 'cover'}">画面完整显示</button>
        <button type="button" data-fit="cover" aria-pressed="${va.fitMode === 'cover'}">铺满画幅无黑边</button>
      </div>
      <label class="osf-slider-row"><span>画面亮度</span><input type="range" data-va="brightness" min="50" max="150" step="1" value="${Math.round(va.brightness ?? 100)}"><output>${Math.round(va.brightness ?? 100)}%</output></label>
      <label class="osf-slider-row"><span>画面对比度</span><input type="range" data-va="contrast" min="50" max="160" step="1" value="${Math.round(va.contrast ?? 100)}"><output>${Math.round(va.contrast ?? 100)}%</output></label>
      <label class="osf-slider-row"><span>画面饱和度</span><input type="range" data-va="saturate" min="0" max="180" step="1" value="${Math.round(va.saturate ?? 100)}"><output>${Math.round(va.saturate ?? 100)}%</output></label>
      <label class="osf-slider-row"><span>曝光 EV</span><input type="range" data-va="exposure" min="-1.5" max="1.5" step="0.05" value="${Number(va.exposure ?? 0).toFixed(2)}"><output>${Number(va.exposure ?? 0) >= 0 ? '+' : ''}${Number(va.exposure ?? 0).toFixed(2)}</output></label>
      <div class="osf-subdivider" data-clip-sec="blur">背景模糊与压暗</div>
      ${(() => {
        const bl = va.blur || { mode: 'off', radius: 14, dim: 22, feather: 22, rectRadius: 14, customX: 0, customY: 66, customW: 100, customH: 34 };
        const bModes = [
          ['off', '关闭'],
          ['full', '全画面'],
          ['score_glass', '谱底毛玻璃'],
          ['vignette_tb', '上下渐隐'],
          ['custom_rect', '自定义区域']
        ];
        return `
          <div class="osf-seg-grid-3" data-blurmodes>
            ${bModes.map(([mk, ml]) => `<button type="button" data-vblur="${mk}" aria-pressed="${(bl.mode || 'off') === mk}">${ml}</button>`).join('')}
          </div>
          ${bl.mode && bl.mode !== 'off' ? `
            <label class="osf-slider-row" style="margin-top:6px;"><span>模糊半径</span><input type="range" data-vblur-num="radius" data-unit="px" min="0" max="32" step="1" value="${Math.round(bl.radius ?? 14)}"><output>${Math.round(bl.radius ?? 14)}px</output></label>
            <label class="osf-slider-row"><span>背景压暗</span><input type="range" data-vblur-num="dim" data-unit="%" min="0" max="65" step="1" value="${Math.round(bl.dim ?? 22)}"><output>${Math.round(bl.dim ?? 22)}%</output></label>
            ${bl.mode !== 'full' ? `<label class="osf-slider-row"><span>边缘羽化</span><input type="range" data-vblur-num="feather" data-unit="px" min="0" max="60" step="2" value="${Math.round(bl.feather ?? 22)}"><output>${Math.round(bl.feather ?? 22)}px</output></label>` : ''}
            ${(bl.mode === 'score_glass' || bl.mode === 'custom_rect') ? `<label class="osf-slider-row"><span>圆角</span><input type="range" data-vblur-num="rectRadius" data-unit="px" min="0" max="36" step="2" value="${Math.round(bl.rectRadius ?? 14)}"><output>${Math.round(bl.rectRadius ?? 14)}px</output></label>` : ''}
            ${bl.mode === 'custom_rect' ? `
              <div class="osf-crop-grid-2">
                <label class="osf-slider-row"><span>区域 X</span><input type="range" data-vblur-num="customX" data-unit="%" min="0" max="90" step="1" value="${Math.round(bl.customX ?? 0)}"><output>${Math.round(bl.customX ?? 0)}%</output></label>
                <label class="osf-slider-row"><span>区域 Y</span><input type="range" data-vblur-num="customY" data-unit="%" min="0" max="90" step="1" value="${Math.round(bl.customY ?? 66)}"><output>${Math.round(bl.customY ?? 66)}%</output></label>
                <label class="osf-slider-row"><span>区域宽</span><input type="range" data-vblur-num="customW" data-unit="%" min="10" max="100" step="1" value="${Math.round(bl.customW ?? 100)}"><output>${Math.round(bl.customW ?? 100)}%</output></label>
                <label class="osf-slider-row"><span>区域高</span><input type="range" data-vblur-num="customH" data-unit="%" min="8" max="100" step="1" value="${Math.round(bl.customH ?? 34)}"><output>${Math.round(bl.customH ?? 34)}%</output></label>
              </div>
            ` : ''}
          ` : ''}
        `;
      })()}
      <div class="osf-subdivider" data-clip-sec="crop">画面边缘裁剪</div>
      <div class="osf-crop-grid-2">
        <label class="osf-slider-row"><span>上裁</span><input type="range" data-va="cropTop" min="0" max="35" step="1" value="${Math.round(va.cropTop || 0)}"><output>${Math.round(va.cropTop || 0)}%</output></label>
        <label class="osf-slider-row"><span>下裁</span><input type="range" data-va="cropBottom" min="0" max="35" step="1" value="${Math.round(va.cropBottom || 0)}"><output>${Math.round(va.cropBottom || 0)}%</output></label>
        <label class="osf-slider-row"><span>左裁</span><input type="range" data-va="cropLeft" min="0" max="35" step="1" value="${Math.round(va.cropLeft || 0)}"><output>${Math.round(va.cropLeft || 0)}%</output></label>
        <label class="osf-slider-row"><span>右裁</span><input type="range" data-va="cropRight" min="0" max="35" step="1" value="${Math.round(va.cropRight || 0)}"><output>${Math.round(va.cropRight || 0)}%</output></label>
      </div>
    `;
    vidCard.querySelector('#osfClipPickVid').onclick = () => document.getElementById('fileInputLocalVideo')?.click();
    vidCard.querySelector('#osfClipResetVid').onclick = () => {
      if (typeof StudioColorGrade !== 'undefined' && StudioColorGrade?.setActiveCubeLut) StudioColorGrade.setActiveCubeLut(null);
      applyBoxMutation('重置视频画面与裁剪', (bx) => {
        bx.vidAdjust = { brightness: 100, contrast: 100, saturate: 100, exposure: 0, temperature: 0, tint: 0, colorPreset: 'neutral', lutName: '', cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0, fitMode: 'contain', blur: { mode: 'off', radius: 14, dim: 22, feather: 22, rectRadius: 14, customX: 0, customY: 66, customW: 100, customH: 34 } };
      });
    };
    const ensureBlur = (bx) => {
      bx.vidAdjust ||= {};
      bx.vidAdjust.blur ||= { mode: 'off', radius: 14, dim: 22, feather: 22, rectRadius: 14, customX: 0, customY: 66, customW: 100, customH: 34 };
      return bx.vidAdjust.blur;
    };
    for (const b of vidCard.querySelectorAll('[data-vblur]')) {
      b.onclick = () => {
        const nextM = b.dataset.vblur || 'off';
        applyBoxMutation('切换背景模糊模式', (bx) => { ensureBlur(bx).mode = nextM; });
      };
    }
    for (const inp of vidCard.querySelectorAll('[data-vblur-num]')) {
      const bk = inp.dataset.vblurNum;
      const unit = inp.dataset.unit || '';
      const out = inp.parentElement?.querySelector('output');
      inp.oninput = () => {
        const v = Number(inp.value);
        ensureBlur(state.vidOvBox)[bk] = v;
        if (out) out.textContent = `${Math.round(v)}${unit}`;
        if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
          renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
        }
      };
      inp.onchange = () => {
        const v = Number(inp.value);
        applyBoxMutation('调节背景模糊参数', (bx) => { ensureBlur(bx)[bk] = v; });
      };
    }
    for (const b of vidCard.querySelectorAll('[data-cpreset]')) {
      b.onclick = () => {
        const pid = b.dataset.cpreset;
        const p = (typeof StudioColorGrade !== 'undefined' && StudioColorGrade?.STUDIO_COLOR_PRESETS?.[pid]) || null;
        applyBoxMutation(`应用调色预设 ${p?.label || pid}`, (bx) => {
          bx.vidAdjust = {
            ...(bx.vidAdjust || {}),
            colorPreset: pid,
            exposure: p ? p.exposure : 0,
            temperature: p ? p.temperature : 0,
            tint: p ? p.tint : 0,
            contrast: p ? p.contrast : 100,
            saturate: p ? p.saturate : 100
          };
        });
      };
    }
    const loadLutBtn = vidCard.querySelector('#osfClipLoadLut');
    if (loadLutBtn) {
      loadLutBtn.onclick = () => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.cube,text/plain';
        inp.onchange = async () => {
          const f = inp.files && inp.files[0];
          if (!f) return;
          try {
            const txt = await f.text();
            const lut = typeof StudioColorGrade !== 'undefined' ? StudioColorGrade.parseCubeLut(txt) : null;
            if (!lut) { showToast?.('无法解析该 .cube LUT 文件'); return; }
            StudioColorGrade.setActiveCubeLut(lut);
            applyBoxMutation(`导入 3D LUT ${f.name}`, (bx) => {
              bx.vidAdjust = { ...(bx.vidAdjust || {}), lutName: f.name };
            });
            showToast?.(`已加载 3D LUT：${f.name} (${lut.size}³)`);
          } catch (err) {
            showToast?.(`LUT 加载失败：${err.message || ''}`);
          }
        };
        inp.click();
      };
    }
    const clearLutBtn = vidCard.querySelector('#osfClipClearLut');
    if (clearLutBtn) {
      clearLutBtn.onclick = () => {
        if (typeof StudioColorGrade !== 'undefined' && StudioColorGrade?.setActiveCubeLut) StudioColorGrade.setActiveCubeLut(null);
        applyBoxMutation('清除 3D LUT', (bx) => {
          bx.vidAdjust = { ...(bx.vidAdjust || {}), lutName: '' };
        });
        showToast?.('已移除 3D LUT');
      };
    }
    for (const b of vidCard.querySelectorAll('[data-aspect]')) {
      b.onclick = () => {
        if (typeof applyVideoStudioAspectRatioSync === 'function') {
          applyVideoStudioAspectRatioSync(b.dataset.aspect, true);
        }
        if (typeof saveClipPlacement === 'function') saveClipPlacement();
        refresh();
      };
    }
    for (const b of vidCard.querySelectorAll('[data-fit]')) {
      b.onclick = () => {
        const fm = b.dataset.fit;
        applyBoxMutation('切换视频画面适配方式', (bx) => {
          bx.vidAdjust = { ...(bx.vidAdjust || {}), fitMode: fm };
        });
      };
    }
    for (const inp of vidCard.querySelectorAll('[data-va]')) {
      const k = inp.dataset.va;
      const out = inp.parentElement?.querySelector('output');
      inp.oninput = () => {
        const val = Number(inp.value);
        if (!state.vidOvBox.vidAdjust) state.vidOvBox.vidAdjust = {};
        state.vidOvBox.vidAdjust[k] = val;
        if (out) {
          if (k === 'exposure') out.textContent = `${val >= 0 ? '+' : ''}${val.toFixed(2)}`;
          else if (k === 'temperature' || k === 'tint') out.textContent = `${Math.round(val)}`;
          else out.textContent = `${Math.round(val)}%`;
        }
        if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
          renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
        }
      };
      inp.onchange = () => {
        const val = Number(inp.value);
        applyBoxMutation('调节视频画面参数', (bx) => {
          bx.vidAdjust = { ...(bx.vidAdjust || {}), [k]: val };
        });
      };
    }

    // 3. Collapsible Platform Presets & Safe-Zone
    const presetCard = document.createElement('details');
    presetCard.className = 'studio-subcard osf-more-details';
    presetCard.innerHTML = `
      <summary>平台预设与安全区参考线</summary>
      <div class="osf-card-head" style="margin-top:8px;">
        <span>安全区辅助线</span>
        <select class="osf-safezone-sel" aria-label="平台安全区辅助线">
          ${Object.entries(SAFE_ZONES).map(([k, z]) => `<option value="${k}" ${cfg.safeZone === k ? 'selected' : ''}>${z.label}</option>`).join('')}
        </select>
      </div>
      <div class="osf-preset-grid"></div>
      <div class="osf-custom-presets"></div>
      <div class="osf-batch-row">
        <button type="button" class="osf-save-preset">保存当前为预设</button>
        <button type="button" class="osf-reset-layout">重置默认窗口</button>
      </div>
    `;
    const presetGrid = presetCard.querySelector('.osf-preset-grid');
    for (const p of BUILTIN_PRESETS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = p.label;
      b.setAttribute('aria-pressed', String(cfg.activePreset === p.id));
      b.onclick = () => {
        applyBoxMutation(`应用布局预设 ${p.label}`, (bx, lc) => {
          Object.assign(bx, p.box);
          lc.safeZone = p.safeZone;
          lc.activePreset = p.id;
        });
        if (typeof applyVideoStudioAspectRatioSync === 'function' && p.aspect) {
          applyVideoStudioAspectRatioSync(p.aspect, true);
        }
      };
      presetGrid.append(b);
    }

    const customBox = presetCard.querySelector('.osf-custom-presets');
    if (customPresets.length) {
      customPresets.forEach((cp, idx) => {
        const wrap = document.createElement('div');
        wrap.className = 'osf-custom-preset-chip';
        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.textContent = cp.label;
        applyBtn.onclick = () => {
          applyBoxMutation(`应用自定义布局 ${cp.label}`, (bx, lc) => {
            Object.assign(bx, cp.box);
            lc.safeZone = cp.safeZone || 'none';
            lc.activePreset = cp.id;
          });
        };
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'osf-chip-del';
        delBtn.textContent = '×';
        delBtn.setAttribute('aria-label', `删除预设 ${cp.label}`);
        delBtn.onclick = () => {
          const next = loadCustomPresets().filter((_, i) => i !== idx);
          saveCustomPresets(next);
          refresh();
        };
        wrap.append(applyBtn, delBtn);
        customBox.append(wrap);
      });
    }

    presetCard.querySelector('.osf-safezone-sel').onchange = (e) => {
      applyBoxMutation('切换安全区参考线', (_, lc) => { lc.safeZone = e.target.value; });
    };
    presetCard.querySelector('.osf-save-preset').onclick = () => {
      const name = `自定义布局 ${loadCustomPresets().length + 1}`;
      const next = [...loadCustomPresets(), {
        id: `custom_${Date.now()}`,
        label: name,
        safeZone: cfg.safeZone || 'none',
        box: {
          cx: box.cx, cy: box.cy, widthPct: box.widthPct, heightPct: box.heightPct,
          scale: box.scale, scoreOpacity: box.scoreOpacity, fadeIn: box.fadeIn || 0, fadeOut: box.fadeOut || 0, style: box.style
        }
      }];
      saveCustomPresets(next);
      showToast(`已保存预设「${name}」`);
      refresh();
    };
    presetCard.querySelector('.osf-reset-layout').onclick = () => {
      applyBoxMutation('重置窗口排布', (bx, lc) => {
        Object.assign(bx, { cx: 0.5, cy: 0.80, widthPct: 94, heightPct: 26, scale: 1.0, scoreOpacity: 1.0, fadeIn: 0, fadeOut: 0 });
        lc.safeZone = 'none';
        lc.activePreset = '';
      });
    };

    // 2. Module Visibility & Lock Matrix
    const modCard = document.createElement('section');
    modCard.className = 'studio-subcard';
    modCard.innerHTML = '<div class="osf-card-head"><span>舞台模块显隐与锁定</span></div><div class="osf-mod-matrix"></div>';
    const modMatrix = modCard.querySelector('.osf-mod-matrix');
    for (const def of MODULE_DEFS) {
      const st = cfg.modules[def.key] || { visible: true, locked: false };
      const mvCur = (def.key === 'metronome' && typeof MotionFxEngine !== 'undefined') ? MotionFxEngine.ensureScoreMetronomeVisual(score) : null;
      const mvOn = mvCur && typeof MotionFxEngine.resolveMetronomeLayers === 'function'
        ? Object.values(MotionFxEngine.resolveMetronomeLayers(mvCur)).some(Boolean)
        : Boolean(mvCur && mvCur.mode && mvCur.mode !== 'off');
      const isShown = def.key === 'metronome' ? mvOn : (def.key === 'titleCaption' ? st.visible === true : st.visible !== false);
      const row = document.createElement('div');
      row.className = 'osf-mod-row';
      row.innerHTML = `
        <span class="osf-mod-label">${def.label}</span>
        <div class="osf-mod-actions">
          <button type="button" class="osf-mod-vis" aria-pressed="${isShown}">${isShown ? '显示' : '隐藏'}</button>
          <button type="button" class="osf-mod-lock" aria-pressed="${Boolean(st.locked)}">${st.locked ? '已锁定' : '可拖拽'}</button>
        </div>
      `;
      row.querySelector('.osf-mod-vis').onclick = () => {
        if (def.key === 'metronome' && typeof MotionFxEngine !== 'undefined') {
          if (MotionFxEngine.setMetronomePresetMode) {
            MotionFxEngine.setMetronomePresetMode(score, isShown ? 'off' : 'both');
          } else if (mvCur) {
            mvCur.mode = isShown ? 'off' : 'both';
          }
          cfg.modules.metronome.visible = !isShown;
          persistScoreToBrowserCache?.(score);
          if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
            renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
          }
          window.StageDirectEditor?.renderDirectOverlay?.();
          refresh();
          return;
        }
        applyBoxMutation(`切换 ${def.label} 显示`, (_, lc) => {
          const curVis = def.key === 'titleCaption' ? (lc.modules[def.key].visible === true) : (lc.modules[def.key].visible !== false);
          lc.modules[def.key].visible = !curVis;
          if (def.key === 'titleCaption') lc.modules[def.key].explicit = true;
        });
        window.StageDirectEditor?.renderDirectOverlay?.();
        if (def.key === 'standingCard') {
          state.cameraMode = cfg.modules.standingCard.visible ? 'standing' : 'page';
          syncTransportUI();
        }
      };
      row.querySelector('.osf-mod-lock').onclick = () => {
        applyBoxMutation(`切换 ${def.label} 锁定`, (_, lc) => {
          lc.modules[def.key].locked = !lc.modules[def.key].locked;
        });
      };
      modMatrix.append(row);
    }

    // 3. Exact Numeric Geometry & 9-Point Quick Align
    const geomInner = document.createElement('div');
    geomInner.className = 'osf-field-stack';
    geomInner.innerHTML = `
      <div class="osf-num-grid">
        <label><span>中心 X%</span><input type="number" data-g="cx" min="5" max="95" step="1" value="${Math.round((box.cx ?? 0.5) * 100)}"></label>
        <label><span>中心 Y%</span><input type="number" data-g="cy" min="6" max="94" step="1" value="${Math.round((box.cy ?? 0.8) * 100)}"></label>
        <label><span>宽度 %</span><input type="number" data-g="widthPct" min="25" max="100" step="1" value="${Math.round(box.widthPct ?? 94)}"></label>
        <label><span>高度 %</span><input type="number" data-g="heightPct" min="10" max="85" step="1" value="${Math.round(box.heightPct ?? 26)}"></label>
        <label><span>缩放 %</span><input type="number" data-g="scale" min="60" max="200" step="5" value="${Math.round((box.scale ?? 1) * 100)}"></label>
        <label><span>透明 %</span><input type="number" data-g="scoreOpacity" min="10" max="100" step="5" value="${Math.round((box.scoreOpacity ?? 1) * 100)}"></label>
        <label><span>淡入 秒</span><input type="number" data-g="fadeIn" min="0" max="30" step="0.1" value="${Number(box.fadeIn || 0).toFixed(1)}"></label>
        <label><span>淡出 秒</span><input type="number" data-g="fadeOut" min="0" max="30" step="0.1" value="${Number(box.fadeOut || 0).toFixed(1)}"></label>
      </div>
      <div class="osf-align-head">九宫格一键贴边对齐</div>
      <div class="osf-align-9"></div>
    `;

    const alignGrid = geomInner.querySelector('.osf-align-9');
    const alignPoints = [
      ['左上', 0.28, 0.16], ['中上', 0.50, 0.16], ['右上', 0.72, 0.16],
      ['左中', 0.28, 0.50], ['居中', 0.50, 0.50], ['右中', 0.72, 0.50],
      ['左下', 0.28, 0.82], ['中下', 0.50, 0.82], ['右下', 0.72, 0.82]
    ];
    for (const [label, cx, cy] of alignPoints) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.onclick = () => {
        applyBoxMutation(`九宫格对齐 ${label}`, (bx) => {
          bx.cx = cx;
          bx.cy = cy;
        });
      };
      alignGrid.append(b);
    }

    for (const inp of geomInner.querySelectorAll('[data-g]')) {
      inp.onchange = () => {
        const k = inp.dataset.g;
        const val = Number(inp.value);
        if (!Number.isFinite(val)) return;
        applyBoxMutation('微调窗口数值', (bx) => {
          if (k === 'cx' || k === 'cy') bx[k] = Math.max(0.05, Math.min(0.95, val / 100));
          else if (k === 'scale') bx.scale = Math.max(0.6, Math.min(2.0, val / 100));
          else if (k === 'scoreOpacity') bx.scoreOpacity = Math.max(0.1, Math.min(1.0, val / 100));
          else if (k === 'fadeIn' || k === 'fadeOut') bx[k] = Math.max(0, Math.min(30, val));
          else bx[k] = Math.max(10, Math.min(100, Math.round(val)));
        });
      };
    }

    let geomCard;
    geomCard = document.createElement('details');
    geomCard.className = 'studio-subcard osf-more-details';
    geomCard.innerHTML = '<summary>图层显隐与九宫格坐标精调</summary>';
    geomCard.append(modCard, geomInner);

    // Highlighted Instrument Low-Cut Quick Card (HPF) synced with Step 5 Mix Studio
    const mixCfg = (typeof MixMasterEngine !== 'undefined' && MixMasterEngine?.ensureScoreMixConfig)
      ? MixMasterEngine.ensureScoreMixConfig(score)
      : { hpf: { enabled: true, freqHz: 80 } };
    const hpfCard = document.createElement('section');
    hpfCard.id = 'osfClipHpfQuickCard';
    hpfCard.className = 'studio-subcard osf-clip-hpf-highlight';
    hpfCard.innerHTML = `
      <div class="osf-card-head">
        <span class="osf-hpf-hl-title">乐器低切快捷卡 (HPF)</span>
        <label class="osf-hpf-switch"><input type="checkbox" id="osfClipHpfToggle" ${mixCfg.hpf.enabled ? 'checked' : ''}><span>${mixCfg.hpf.enabled ? `${Math.round(mixCfg.hpf.freqHz)} Hz 已开` : '已关闭'}</span></label>
      </div>
      <div class="osf-seg-grid-4">
        ${[
          { hz: 0, label: '关闭' },
          { hz: 50, label: '50 Hz' },
          { hz: 80, label: '80 Hz' },
          { hz: 125, label: '125 Hz' }
        ].map((p) => `<button type="button" data-clip-hpf="${p.hz}" aria-pressed="${(p.hz === 0 && !mixCfg.hpf.enabled) || (mixCfg.hpf.enabled && Math.abs((mixCfg.hpf.freqHz || 0) - p.hz) <= 2)}">${p.label}</button>`).join('')}
      </div>
      <div class="osf-hpf-foot-row">
        <label class="osf-mix-hz-input"><span>手动</span><input type="number" id="osfClipHpfInput" min="20" max="250" step="5" value="${Math.round(mixCfg.hpf.freqHz || 80)}"><span>Hz</span></label>
        <button type="button" class="osf-btn-primary osf-hpf-go-mix" id="osfClipGoMixStep">前往第 5 步简易混音 →</button>
      </div>
    `;
    const syncHpf = (rerender = true) => {
      if (typeof MixMasterEngine !== 'undefined' && MixMasterEngine?.LiveMixBus) {
        if (typeof audioCtx !== 'undefined' && audioCtx) MixMasterEngine.LiveMixBus.ensure(audioCtx, score);
        MixMasterEngine.LiveMixBus.syncFromScore(score);
      }
      if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
      if (rerender) refresh();
    };
    hpfCard.querySelector('#osfClipHpfToggle').onchange = (e) => {
      const nextFreq = mixCfg.hpf.freqHz < 20 ? 80 : mixCfg.hpf.freqHz;
      if (typeof MixMasterEngine !== 'undefined' && typeof MixMasterEngine.syncLegacyHpfFromStep4 === 'function') {
        MixMasterEngine.syncLegacyHpfFromStep4(score, e.target.checked, nextFreq);
      } else {
        mixCfg.hpf.enabled = e.target.checked;
        if (mixCfg.hpf.enabled && mixCfg.hpf.freqHz < 20) mixCfg.hpf.freqHz = 80;
      }
      syncHpf(true);
    };
    for (const b of hpfCard.querySelectorAll('[data-clip-hpf]')) {
      b.onclick = () => {
        const hz = Number(b.dataset.clipHpf) || 0;
        if (typeof MixMasterEngine !== 'undefined' && typeof MixMasterEngine.syncLegacyHpfFromStep4 === 'function') {
          MixMasterEngine.syncLegacyHpfFromStep4(score, hz > 0, hz > 0 ? hz : mixCfg.hpf.freqHz);
        } else if (hz === 0) {
          mixCfg.hpf.enabled = false;
        } else {
          mixCfg.hpf.enabled = true;
          mixCfg.hpf.freqHz = hz;
        }
        syncHpf(true);
      };
    }
    hpfCard.querySelector('#osfClipHpfInput').onchange = (e) => {
      const clampedHz = Math.max(20, Math.min(250, Number(e.target.value) || 80));
      if (typeof MixMasterEngine !== 'undefined' && typeof MixMasterEngine.syncLegacyHpfFromStep4 === 'function') {
        MixMasterEngine.syncLegacyHpfFromStep4(score, true, clampedHz);
      } else {
        mixCfg.hpf.freqHz = clampedHz;
        mixCfg.hpf.enabled = true;
      }
      syncHpf(true);
    };
    hpfCard.querySelector('#osfClipGoMixStep').onclick = () => window.WorkbenchShell?.goStep?.('mix');

    if (focusSection === 'blur' || focusSection === 'crop') {
      root.append(vidCard, pipCard, hpfCard, presetCard, geomCard);
    } else {
      root.append(pipCard, vidCard, hpfCard, presetCard, geomCard);
    }
    container.append(root);
    if (focusSection) {
      const targetEl = root.querySelector(`[data-clip-sec="${focusSection}"]`);
      if (targetEl) requestAnimationFrame(() => targetEl.scrollIntoView({ behavior: 'auto', block: 'start' }));
    }
  }

  function refresh() {
    if (activeHost && document.contains(activeHost)) {
      renderInto(activeHost, compactMode);
    }
  }

  globalScope.WindowController = {
    ensureLayoutConfig,
    renderInto,
    refresh,
    syncFromScore,
    snapOverlayDrag,
    clearSnapGuides,
    drawStageGuides
  };
})(typeof window !== 'undefined' ? window : globalThis);
