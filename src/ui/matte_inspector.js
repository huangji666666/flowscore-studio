// OpenScoreFlow v26.0 Transparent Alpha Matte, Watermark Cleanroom & Single-Bar Export Inspector
// Shared by Desktop Right Inspector and Mobile Bottom Sheet.

const MATTE_PRESETS = {
  auto: {
    label: '智能自适应',
    enhanceMode: 'adaptive',
    cleanStrength: 38,
    watermarkCut: 22,
    removeColorStamps: true,
    stampSensitivity: 24,
    strokeBoost: 0,
    unsharpAmount: 0,
    shadowLift: 0,
    morphBoost: 0,
    cleanEdges: true,
    inkMode: 'dark',
    inkColor: '#14171f',
    haloWidth: 0,
    haloColor: '#ffffff',
    haloOpacity: 0.78
  },
  shadow: {
    label: '去拍照阴影',
    enhanceMode: 'sauvola',
    cleanStrength: 54,
    watermarkCut: 28,
    removeColorStamps: true,
    stampSensitivity: 26,
    strokeBoost: 8,
    unsharpAmount: 18,
    shadowLift: 68,
    morphBoost: 0,
    cleanEdges: true,
    inkMode: 'dark',
    inkColor: '#14171f',
    haloWidth: 0,
    haloColor: '#ffffff',
    haloOpacity: 0.78
  },
  stamp: {
    label: '去红蓝彩章',
    enhanceMode: 'adaptive',
    cleanStrength: 42,
    watermarkCut: 36,
    removeColorStamps: true,
    stampSensitivity: 14,
    strokeBoost: 6,
    unsharpAmount: 12,
    shadowLift: 16,
    morphBoost: 0,
    cleanEdges: true,
    inkMode: 'dark',
    inkColor: '#14171f',
    haloWidth: 0,
    haloColor: '#ffffff',
    haloOpacity: 0.78
  },
  sharp_blur: {
    label: '模糊图超清锐化',
    enhanceMode: 'sharp_print',
    cleanStrength: 36,
    watermarkCut: 24,
    removeColorStamps: true,
    stampSensitivity: 24,
    strokeBoost: 16,
    unsharpAmount: 72,
    shadowLift: 32,
    morphBoost: 1,
    cleanEdges: true,
    inkMode: 'dark',
    inkColor: '#14171f',
    haloWidth: 0,
    haloColor: '#ffffff',
    haloOpacity: 0.78
  },
  white_ink: {
    label: '白字描边',
    enhanceMode: 'adaptive',
    cleanStrength: 42,
    watermarkCut: 26,
    removeColorStamps: true,
    stampSensitivity: 24,
    strokeBoost: 12,
    unsharpAmount: 22,
    shadowLift: 12,
    morphBoost: 0,
    cleanEdges: true,
    inkMode: 'white',
    inkColor: '#ffffff',
    haloWidth: 2,
    haloColor: '#0c1018',
    haloOpacity: 0.85
  },
  black_ink: {
    label: '纯黑印刷',
    enhanceMode: 'sharp_print',
    cleanStrength: 30,
    watermarkCut: 16,
    removeColorStamps: true,
    stampSensitivity: 24,
    strokeBoost: 10,
    unsharpAmount: 24,
    shadowLift: 0,
    morphBoost: 0,
    cleanEdges: true,
    inkMode: 'dark',
    inkColor: '#14171f',
    haloWidth: 0,
    haloColor: '#ffffff',
    haloOpacity: 0.78
  }
};

function defaultMatteConfig() {
  return {
    preset: 'auto',
    enhanceMode: 'adaptive',
    cleanStrength: 38,
    watermarkCut: 22,
    removeColorStamps: true,
    stampSensitivity: 24,
    strokeBoost: 0,
    unsharpAmount: 0,
    shadowLift: 0,
    morphBoost: 0,
    cleanEdges: true,
    inkMode: 'dark',
    inkColor: '#14171f',
    haloWidth: 0,
    haloColor: '#ffffff',
    haloOpacity: 0.78,
    staff: 'all',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    removeColors: [],
    eraseRects: [],
    eraseStrokes: [],
    restoreStrokes: [],
    _rev: 1
  };
}

function ensureScoreMatteConfig(score) {
  if (!score) return { defaultConfig: defaultMatteConfig(), pages: {} };
  if (!score.matteConfig || typeof score.matteConfig !== 'object') {
    const base = defaultMatteConfig();
    if (typeof state !== 'undefined') {
      if (typeof state.matteCleanStrength === 'number') base.cleanStrength = state.matteCleanStrength;
      if (typeof state.eraseColorStamps === 'boolean') base.removeColorStamps = state.eraseColorStamps;
      if (state.cropMargins) {
        base.top = Number(state.cropMargins.top) || 0;
        base.bottom = Number(state.cropMargins.bottom) || 0;
        base.left = Number(state.cropMargins.left) || 0;
        base.right = Number(state.cropMargins.right) || 0;
      }
    }
    score.matteConfig = { defaultConfig: base, pages: {} };
  } else {
    score.matteConfig.defaultConfig = {
      ...defaultMatteConfig(),
      ...(score.matteConfig.defaultConfig || {})
    };
    if (!score.matteConfig.pages || typeof score.matteConfig.pages !== 'object') {
      score.matteConfig.pages = {};
    }
  }
  return score.matteConfig;
}

function getEffectivePageMatte(score, pageIdx = 0) {
  const mc = ensureScoreMatteConfig(score);
  const pageOv = mc.pages[String(pageIdx)] || {};
  return {
    ...mc.defaultConfig,
    ...pageOv,
    removeColors: Array.isArray(pageOv.removeColors)
      ? pageOv.removeColors
      : (Array.isArray(mc.defaultConfig.removeColors) ? mc.defaultConfig.removeColors : []),
    eraseRects: Array.isArray(pageOv.eraseRects) ? pageOv.eraseRects : [],
    eraseStrokes: Array.isArray(pageOv.eraseStrokes) ? pageOv.eraseStrokes : [],
    restoreStrokes: Array.isArray(pageOv.restoreStrokes) ? pageOv.restoreStrokes : []
  };
}

function notifyMatteVisualRefresh(score, pageIdx = 0) {
  if (!score) return;
  if (typeof invalidateMatteCache === 'function') invalidateMatteCache(score.id);
  const refIdx = Number.isFinite(Number(pageIdx)) ? Number(pageIdx) : (score._lastMattePageIdx || 0);
  const eff = getEffectivePageMatte(score, refIdx);
  if (typeof state !== 'undefined') {
    state.matteCleanStrength = eff.cleanStrength;
    state.eraseColorStamps = eff.removeColorStamps;
    if (eff.inkMode === 'white' && state.renderSource === 'raw_alpha_dark') {
      state.renderSource = 'raw_alpha_white';
    } else if (eff.inkMode !== 'white' && state.renderSource === 'raw_alpha_white') {
      state.renderSource = 'raw_alpha_dark';
    }
  }
  if (typeof syncTransportUI === 'function') syncTransportUI();
  if (typeof state !== 'undefined' && state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function') {
    renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
  }
  if (typeof window !== 'undefined' && window.WorkbenchShell && typeof window.WorkbenchShell.refreshStageAuxViews === 'function') {
    window.WorkbenchShell.refreshStageAuxViews();
  }
}

function applyMatteMutation(score, undoLabel, mutatorFn, onApplied, pageIdx = 0) {
  if (!score) return;
  ensureScoreMatteConfig(score);
  const beforeSnap = structuredClone(score.matteConfig);
  mutatorFn(score.matteConfig);
  const afterSnap = structuredClone(score.matteConfig);
  const applySnap = async (snap) => {
    score.matteConfig = structuredClone(snap);
    notifyMatteVisualRefresh(score, pageIdx);
    if (typeof persistScoreToBrowserCache === 'function') await persistScoreToBrowserCache(score);
    if (typeof onApplied === 'function') onApplied();
  };
  notifyMatteVisualRefresh(score, pageIdx);
  if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
  if (typeof onApplied === 'function') onApplied();
  if (window.CommandHistory) {
    window.CommandHistory.push(
      undoLabel || '抠图精修',
      () => applySnap(beforeSnap),
      () => applySnap(afterSnap)
    );
  }
}

async function exportCleanMattePagePng(score, pageIdx = 0) {
  if (!score || !score.pageDataUrls?.length) {
    showToast('当前曲谱不含原图页面');
    return;
  }
  const imgs = await hydrateScoreImages(score);
  const img = imgs[Math.min(imgs.length - 1, Math.max(0, pageIdx))];
  if (!img) return;
  const cfg = getEffectivePageMatte(score, pageIdx);
  const inkArg = cfg.inkMode === 'custom' ? cfg.inkColor : (cfg.inkMode === 'white' ? 'white' : 'dark');
  const matteCnv = getOrBuildTransparentScoreMatte(score.id, pageIdx, img, inkArg, cfg.cleanStrength);
  matteCnv.toBlob((blob) => {
    if (!blob) return;
    triggerDownload(blob, `${score.title}_第${pageIdx + 1}页_透明底图.png`);
    showToast(`已导出第 ${pageIdx + 1} 页透明底图 PNG`);
  }, 'image/png');
}

async function exportCleanMattePageSvg(score, pageIdx = 0, opts = {}) {
  if (!score || !score.pageDataUrls?.length) {
    showToast('当前曲谱不含原图页面');
    return;
  }
  if (typeof buildAlphaVectorSvg !== 'function') {
    showToast('矢量 SVG 导出引擎未就绪');
    return;
  }
  const imgs = await hydrateScoreImages(score);
  const img = imgs[Math.min(imgs.length - 1, Math.max(0, pageIdx))];
  if (!img) return;
  const cfg = getEffectivePageMatte(score, pageIdx);
  const inkArg = cfg.inkMode === 'custom' ? cfg.inkColor : (cfg.inkMode === 'white' ? 'white' : 'dark');
  const matteCnv = getOrBuildTransparentScoreMatte(score.id, pageIdx, img, inkArg, cfg.cleanStrength);
  const mctx = matteCnv.getContext('2d', { willReadFrequently: true });
  const imgData = mctx.getImageData(0, 0, matteCnv.width, matteCnv.height);
  const inkHex = opts.ink || (cfg.inkMode === 'white' ? '#ffffff' : (cfg.inkColor || '#14171f'));
  const svgStr = buildAlphaVectorSvg(imgData.data, matteCnv.width, matteCnv.height, {
    pad: Number(opts.pad) || 0,
    frame: Boolean(opts.frame),
    ink: inkHex
  });
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `${score.title}_第${pageIdx + 1}页_矢量无损.svg`);
  showToast(`已导出第 ${pageIdx + 1} 页无损矢量 SVG`);
}

async function exportSingleMatteBar(score, barIdx = 0, format = 'png', opts = {}) {
  if (!score || !score.pageDataUrls?.length || !score.measures?.length) {
    showToast('当前曲谱不含可切分的小节底图');
    return;
  }
  const idx = Math.max(0, Math.min(score.measures.length - 1, Math.floor(barIdx || 0)));
  const m = score.measures[idx];
  if (!m || !m.origBox) {
    showToast('该小节缺少原图坐标区域');
    return;
  }
  const pageIdx = m.origBox.pageIdx || 0;
  const imgs = await hydrateScoreImages(score);
  const img = imgs[Math.min(imgs.length - 1, Math.max(0, pageIdx))];
  if (!img) return;
  const cfg = getEffectivePageMatte(score, pageIdx);
  const inkArg = cfg.inkMode === 'custom' ? cfg.inkColor : (cfg.inkMode === 'white' ? 'white' : 'dark');
  const matteCnv = getOrBuildTransparentScoreMatte(score.id, pageIdx, img, inkArg, cfg.cleanStrength);
  const mw = matteCnv.width;
  const mh = matteCnv.height;
  const pad = Math.max(0, Math.min(40, Math.round(Number(opts.pad) || 0)));
  const frame = Boolean(opts.frame);
  const padT = ((typeof state !== 'undefined' && state.rowPadOffsets && state.rowPadOffsets.top !== undefined) ? state.rowPadOffsets.top : 4) * 0.0068;
  const padB = ((typeof state !== 'undefined' && state.rowPadOffsets && state.rowPadOffsets.bottom !== undefined) ? state.rowPadOffsets.bottom : 4) * 0.0068;
  const shiftN = ((typeof state !== 'undefined' ? state.rowShiftY : 0) || 0) * 0.0045;
  const sx = Math.max(0, Math.floor((m.origBox.x0 || 0) * mw));
  const sy = Math.max(0, Math.floor(Math.max(0, (m.origBox.sysY0 || 0) - padT + shiftN) * mh));
  const ex = Math.min(mw, Math.ceil((m.origBox.x1 || 1) * mw));
  const ey = Math.min(mh, Math.ceil(Math.min(1, (m.origBox.sysY1 || 1) + padB + shiftN) * mh));
  const sw = Math.max(8, ex - sx);
  const sh = Math.max(8, ey - sy);
  const barNum = m.bar || (idx + 1);
  const inkHex = cfg.inkMode === 'white' ? '#ffffff' : (cfg.inkColor || '#14171f');

  if (format === 'svg' && typeof buildAlphaVectorSvg === 'function') {
    const mctx = matteCnv.getContext('2d', { willReadFrequently: true });
    const cropData = mctx.getImageData(sx, sy, sw, sh);
    const svgStr = buildAlphaVectorSvg(cropData.data, sw, sh, { pad, frame, ink: inkHex });
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    triggerDownload(blob, `${score.title}_第${barNum}小节_矢量无损.svg`);
    showToast(`已导出第 ${barNum} 小节无损矢量 SVG`);
    return;
  }
  const outCnv = document.createElement('canvas');
  outCnv.width = sw + pad * 2;
  outCnv.height = sh + pad * 2;
  const octx = outCnv.getContext('2d');
  octx.drawImage(matteCnv, sx, sy, sw, sh, pad, pad, sw, sh);
  if (frame) {
    octx.strokeStyle = inkHex;
    octx.lineWidth = 1.5;
    octx.strokeRect(0.75, 0.75, outCnv.width - 1.5, outCnv.height - 1.5);
  }
  outCnv.toBlob((blob) => {
    if (!blob) return;
    triggerDownload(blob, `${score.title}_第${barNum}小节_透明底图.png`);
    showToast(`已导出第 ${barNum} 小节透明 PNG`);
  }, 'image/png');
}

function rgbToHexStr(r, g, b) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function renderMatteCleanroomInto(container, score, compactMobile = false) {
  if (!container) return;
  container.replaceChildren();
  if (!score || !score.pageDataUrls || !score.pageDataUrls.length) {
    const empty = document.createElement('div');
    empty.className = 'studio-subcard matte-empty-state';
    empty.innerHTML = '<p class="osf-muted-note">当前曲谱为数字乐谱，无位图谱页。导入图片或 PDF 曲谱后即可在此进行透明抠图、去彩章水印与边缘精修。</p>';
    const importBtn = document.createElement('button');
    importBtn.type = 'button';
    importBtn.className = 'osf-btn-primary';
    importBtn.textContent = '导入图片或 PDF 谱页';
    importBtn.onclick = () => flowId('fileInputScore')?.click();
    empty.append(importBtn);
    container.append(empty);
    return;
  }

  ensureScoreMatteConfig(score);
  const totalPages = score.pageDataUrls.length;
  let activePageIdx = Math.min(totalPages - 1, Math.max(0, score._lastMattePageIdx || 0));
  let activeTool = 'rect';
  let brushRadiusPct = 2.0;
  let eyedropTol = 44;
  let previewBg = 'checker'; // 'checker' | 'dark' | 'light' | 'green' | 'split'
  let splitPos = 0.5;
  let previewZoom = 1;
  let holdingCompare = false;
  let draggingSplit = false;
  let previewSrcCanvas = null;
  let previewSrcRgba = null;
  let previewW = 0;
  let previewH = 0;
  let liveRefreshTimer = 0;
  const opLogByPage = new Map();
  let selectedBarIdx = 0;
  let barExportPad = 8;
  let barExportFrame = false;

  function scheduleLiveRefresh() {
    clearTimeout(liveRefreshTimer);
    liveRefreshTimer = setTimeout(() => {
      if (root.isConnected && getActiveScore() === score) notifyMatteVisualRefresh(score, activePageIdx);
    }, 100);
  }

  function recordPageOp(kind) {
    const list = opLogByPage.get(activePageIdx) || [];
    list.push(kind);
    opLogByPage.set(activePageIdx, list);
  }

  const root = document.createElement('div');
  root.className = 'osf-cleanroom-root';

  const presetCard = document.createElement('section');
  presetCard.className = 'studio-subcard';
  presetCard.innerHTML = '<div class="osf-card-head"><span>一键抠图预设</span><span class="osf-page-tag"></span></div><div class="osf-preset-grid"></div>';
  const presetGrid = presetCard.querySelector('.osf-preset-grid');
  const pageTag = presetCard.querySelector('.osf-page-tag');

  const canvasCard = document.createElement('section');
  canvasCard.className = 'studio-subcard';
  canvasCard.innerHTML = `
    <div class="osf-card-head">
      <span>透明底图预览与局部精修</span>
      <select class="osf-page-select" aria-label="选择谱页"></select>
    </div>
    <div class="osf-tool-strip">
      <button type="button" data-tool="rect" aria-pressed="true">矩形擦除</button>
      <button type="button" data-tool="brush" aria-pressed="false">局部橡皮</button>
      <button type="button" data-tool="restore" aria-pressed="false">恢复笔刷</button>
      <button type="button" data-tool="eyedrop" aria-pressed="false">吸管去色</button>
    </div>
    <div class="osf-matte-bg-strip">
      <button type="button" data-pbg="checker" aria-pressed="true">棋盘格</button>
      <button type="button" data-pbg="dark" aria-pressed="false">黑底</button>
      <button type="button" data-pbg="light" aria-pressed="false">白底</button>
      <button type="button" data-pbg="green" aria-pressed="false">绿幕</button>
      <button type="button" data-pbg="split" aria-pressed="false">拉杆对比</button>
      <button type="button" class="osf-zoom-toggle" aria-pressed="false">1×</button>
    </div>
    <div class="osf-matte-canvas-wrap is-bg-checker">
      <canvas class="matte-preview" aria-label="透明底图交互画布"></canvas>
    </div>
    <div class="osf-split-bar" hidden>
      <label class="osf-slider-row"><span>对比原图拉杆</span><input type="range" class="osf-split-range" min="5" max="95" step="1" value="50"><output>50%</output></label>
    </div>
    <div class="osf-canvas-foot">
      <button type="button" class="osf-compare-hold">按住对比原图</button>
      <label class="osf-inline-range">笔刷<input type="range" class="osf-brush-size" min="0.8" max="6" step="0.2" value="2.0"></label>
      <label class="osf-inline-range">容差<input type="range" class="osf-eyedrop-tol" min="18" max="90" step="2" value="44"></label>
      <button type="button" class="osf-undo-stroke">撤一步</button>
      <button type="button" class="osf-clear-erases">清空涂抹</button>
    </div>
    <div class="osf-color-chips"></div>
  `;

  const coreCard = document.createElement('section');
  coreCard.className = 'studio-subcard';
  coreCard.innerHTML = `
    <div class="osf-card-head"><span>墨色、清晰化与水印净化</span></div>
    <div class="osf-ink-row">
      <button type="button" data-ink="dark">墨黑</button>
      <button type="button" data-ink="white">纯白</button>
      <button type="button" data-ink="custom">自定义</button>
      <input type="color" class="osf-ink-picker" aria-label="自定义墨色" value="#14171f">
    </div>
    <div class="osf-field-stack">
      <label class="osf-select-row"><span>抠图增强算法</span>
        <select data-k="enhanceMode">
          <option value="adaptive">智能自适应均衡</option>
          <option value="sharp_print">清晰印刷超锐化</option>
          <option value="sauvola">Sauvola 局部去阴影</option>
        </select>
      </label>
      <label class="osf-slider-row"><span>底色去灰</span><input type="range" data-k="cleanStrength" min="0" max="100" step="1"><output></output></label>
      <label class="osf-slider-row"><span>浅灰水印切除</span><input type="range" data-k="watermarkCut" min="0" max="100" step="1"><output></output></label>
      <label class="osf-slider-row"><span>模糊清晰化</span><input type="range" data-k="unsharpAmount" min="0" max="100" step="1"><output></output></label>
      <label class="osf-slider-row"><span>拍照阴影均衡</span><input type="range" data-k="shadowLift" min="0" max="100" step="1"><output></output></label>
      <label class="osf-check-row"><input type="checkbox" data-k="removeColorStamps"><span>自动去除红/蓝/绿印章（保黑线）</span></label>
      <label class="osf-slider-row"><span>笔画加粗/锐度</span><input type="range" data-k="strokeBoost" min="-25" max="45" step="1"><output></output></label>
      <label class="osf-slider-row"><span>形态膨胀/细化</span><input type="range" data-k="morphBoost" min="-2" max="2" step="1"><output></output></label>
      <label class="osf-slider-row"><span>文字外描边</span><input type="range" data-k="haloWidth" min="0" max="4" step="1"><output></output></label>
      <div class="osf-halo-detail">
        <label class="osf-inline-color"><span>描边色</span><input type="color" data-k="haloColor" value="#ffffff"></label>
        <label class="osf-slider-row"><span>描边透明度</span><input type="range" data-k="haloOpacity" min="0.15" max="1" step="0.05"><output></output></label>
      </div>
    </div>
  `;

  const advInner = document.createElement('div');
  advInner.className = 'osf-field-stack';
  const curRowPadTop = (typeof state !== 'undefined' && state.rowPadOffsets && state.rowPadOffsets.top !== undefined) ? state.rowPadOffsets.top : 4;
  const curRowPadBot = (typeof state !== 'undefined' && state.rowPadOffsets && state.rowPadOffsets.bottom !== undefined) ? state.rowPadOffsets.bottom : 4;
  const curRowShiftY = (typeof state !== 'undefined' && state.rowShiftY !== undefined) ? state.rowShiftY : 0;
  advInner.innerHTML = `
    <label class="osf-slider-row"><span>彩章识别灵敏度</span><input type="range" data-k="stampSensitivity" min="8" max="80" step="1"><output></output></label>
    <label class="osf-check-row"><input type="checkbox" data-k="cleanEdges"><span>边缘自动去碎点杂边</span></label>
    <label class="osf-select-row"><span>谱表分离</span>
      <select data-k="staff">
        <option value="all">保留完整谱面</option>
        <option value="tab">仅保留六线谱</option>
        <option value="staff">仅保留五线谱</option>
      </select>
    </label>
    <div class="osf-subdivider">行框扩展与纵向偏移（保护和弦图与歌词）</div>
    <label class="osf-slider-row"><span>单行上扩(保和弦图)</span><input type="range" class="osf-rowpad-top" min="-6" max="24" step="1" value="${curRowPadTop}"><output>${curRowPadTop}</output></label>
    <label class="osf-slider-row"><span>单行下扩(保歌词)</span><input type="range" class="osf-rowpad-bot" min="-6" max="24" step="1" value="${curRowPadBot}"><output>${curRowPadBot}</output></label>
    <label class="osf-slider-row"><span>行纵向偏移</span><input type="range" class="osf-row-shifty" min="-20" max="20" step="1" value="${curRowShiftY}"><output>${curRowShiftY}</output></label>
    <div class="osf-batch-row">
      <button type="button" class="osf-rowpad-reset">重置行边距</button>
      <button type="button" class="osf-edit-barlines">调整小节线</button>
    </div>
    <div class="osf-subdivider">整页四边裁切与跨页批量</div>
    <div class="osf-crop-grid">
      <label class="osf-slider-row"><span>上裁 %</span><input type="range" data-k="top" min="0" max="45" step="1"><output></output></label>
      <label class="osf-slider-row"><span>下裁 %</span><input type="range" data-k="bottom" min="0" max="45" step="1"><output></output></label>
      <label class="osf-slider-row"><span>左裁 %</span><input type="range" data-k="left" min="0" max="45" step="1"><output></output></label>
      <label class="osf-slider-row"><span>右裁 %</span><input type="range" data-k="right" min="0" max="45" step="1"><output></output></label>
    </div>
    <div class="osf-batch-row">
      <button type="button" data-batch="all">参数应用全部页</button>
      <button type="button" data-batch="odd">仅奇数页</button>
      <button type="button" data-batch="even">仅偶数页</button>
    </div>
    <div class="osf-batch-row">
      <button type="button" class="osf-export-png osf-btn-primary">导出当前页透明 PNG</button>
      <button type="button" class="osf-export-svg">导出整页矢量 SVG</button>
    </div>
    <div class="osf-subdivider">单小节精修与无损导出</div>
    <div class="osf-field-stack osf-bar-export-box">
      <label class="osf-select-row"><span>目标小节</span><select class="osf-bar-select"></select></label>
      <label class="osf-slider-row"><span>导出留白</span><input type="range" class="osf-bar-pad" min="0" max="36" step="2" value="8"><output>8px</output></label>
      <label class="osf-check-row"><input type="checkbox" class="osf-bar-frame"><span>附加单小节细线外框</span></label>
      <div class="osf-batch-row">
        <button type="button" class="osf-export-bar-png">导出单小节透明 PNG</button>
        <button type="button" class="osf-export-bar-svg">导出单小节矢量 SVG</button>
      </div>
    </div>
  `;

  let advContainer;
  if (compactMobile) {
    advContainer = document.createElement('details');
    advContainer.className = 'studio-subcard osf-more-details';
    advContainer.innerHTML = '<summary>行边距扩展、四边裁切、跨页批量与单小节 SVG/PNG 导出</summary>';
    advContainer.append(advInner);
  } else {
    advContainer = document.createElement('section');
    advContainer.className = 'studio-subcard';
    advContainer.innerHTML = '<div class="osf-card-head"><span>行边距、四边裁切与单小节导出</span></div>';
    advContainer.append(advInner);
  }

  root.append(presetCard, canvasCard, coreCard, advContainer);
  container.append(root);

  const pageSelect = canvasCard.querySelector('.osf-page-select');
  for (let i = 0; i < totalPages; i++) {
    pageSelect.add(new Option(`第 ${i + 1} / ${totalPages} 页`, String(i)));
  }
  pageSelect.value = String(activePageIdx);

  const barSelect = advInner.querySelector('.osf-bar-select');
  const measures = Array.isArray(score.measures) ? score.measures : [];
  if (barSelect) {
    if (!measures.length) {
      barSelect.add(new Option('暂无小节切分', '0'));
      barSelect.disabled = true;
    } else {
      measures.forEach((m, idx) => {
        const pNum = (m?.origBox?.pageIdx || 0) + 1;
        barSelect.add(new Option(`第 ${m.bar || (idx + 1)} 小节 (第${pNum}页)`, String(idx)));
      });
      barSelect.value = String(selectedBarIdx);
      barSelect.onchange = () => { selectedBarIdx = Number(barSelect.value) || 0; };
    }
  }

  const canvasWrap = canvasCard.querySelector('.osf-matte-canvas-wrap');
  const cv = canvasCard.querySelector('canvas.matte-preview');
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const chipsBox = canvasCard.querySelector('.osf-color-chips');
  const inkPicker = coreCard.querySelector('.osf-ink-picker');
  const splitBar = canvasCard.querySelector('.osf-split-bar');
  const splitRange = canvasCard.querySelector('.osf-split-range');
  const zoomBtn = canvasCard.querySelector('.osf-zoom-toggle');

  function getPageStore(mc, idx) {
    const key = String(idx);
    if (!mc.pages[key]) mc.pages[key] = {};
    return mc.pages[key];
  }

  function formatSliderOut(key, val) {
    if (key === 'haloWidth') return `${val}px`;
    if (key === 'haloOpacity') return `${Math.round(Number(val) * 100)}%`;
    if (key === 'morphBoost') return Number(val) > 0 ? `+${val}px` : `${val}px`;
    if (key === 'top' || key === 'bottom' || key === 'left' || key === 'right') return `${val}%`;
    return String(val);
  }

  function renderChips(eff) {
    chipsBox.replaceChildren();
    const list = eff.removeColors || [];
    if (!list.length) return;
    const lbl = document.createElement('span');
    lbl.className = 'osf-chips-label';
    lbl.textContent = '已吸取去除色';
    chipsBox.append(lbl);
    list.forEach((col, idx) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'osf-color-chip';
      const hex = col.hex || rgbToHexStr(col.r, col.g, col.b);
      chip.innerHTML = `<i style="background:${hex}"></i><span>${hex} ×</span>`;
      chip.onclick = () => {
        applyMatteMutation(score, '移除吸管色', (mc) => {
          const pg = getPageStore(mc, activePageIdx);
          const cur = Array.isArray(pg.removeColors) ? [...pg.removeColors] : [...(mc.defaultConfig.removeColors || [])];
          cur.splice(idx, 1);
          pg.removeColors = cur;
          pg._rev = (pg._rev || 1) + 1;
        }, syncControlsAndPreview, activePageIdx);
      };
      chipsBox.append(chip);
    });
  }

  async function loadPageSourceBitmap() {
    const page = activePageIdx;
    const imgs = await hydrateScoreImages(score);
    if (page !== activePageIdx || !root.isConnected) return;
    const img = imgs[page];
    if (!img) return;
    const iw = img.naturalWidth || img.width || 1000;
    const ih = img.naturalHeight || img.height || 700;
    const maxW = compactMobile ? 540 : 760;
    const scale = Math.min(1, maxW / iw);
    previewW = Math.max(1, Math.round(iw * scale));
    previewH = Math.max(1, Math.round(ih * scale));
    if (!previewSrcCanvas) previewSrcCanvas = document.createElement('canvas');
    previewSrcCanvas.width = previewW;
    previewSrcCanvas.height = previewH;
    const sctx = previewSrcCanvas.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(img, 0, 0, previewW, previewH);
    previewSrcRgba = sctx.getImageData(0, 0, previewW, previewH).data;
    cv.width = previewW;
    cv.height = previewH;
    paintPreview();
  }

  let previewResult;
  let previewJob;
  let nextRect;
  function paintPreview(tempRect = null) {
    nextRect = tempRect;
    if (!previewSrcRgba || !previewW || !previewH) return;
    if (holdingCompare) {
      ctx.clearRect(0, 0, previewW, previewH);
      ctx.drawImage(previewSrcCanvas, 0, 0);
      return;
    }
    const eff = getEffectivePageMatte(score, activePageIdx);
    const pixels = previewSrcRgba;
    const key = JSON.stringify(eff);
    if (previewResult?.pixels !== pixels || previewResult.key !== key) {
      if (previewJob) return;
      previewJob = processMatteInBackground(pixels, previewW, previewH, eff).then(rgba => {
        previewResult = { pixels, key, rgba };
      }).catch(err => {
        if (root.isConnected) showToast(`抠图预览失败：${err.message}`);
      }).finally(() => {
        previewJob = null;
        if (root.isConnected && previewResult?.pixels === pixels && previewResult.key === key) paintPreview(nextRect);
      });
      return;
    }
    const imgData = new ImageData(previewResult.rgba, previewW, previewH);
    ctx.clearRect(0, 0, previewW, previewH);
    ctx.putImageData(imgData, 0, 0);
    if (previewBg === 'split') {
      const splitX = Math.round(splitPos * previewW);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, previewH);
      ctx.clip();
      ctx.drawImage(previewSrcCanvas, 0, 0);
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = '#0071E3';
      ctx.lineWidth = Math.max(2, previewW / 240);
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, previewH);
      ctx.stroke();
      const knobY = previewH * 0.5;
      const knobR = Math.max(9, previewW / 44);
      ctx.fillStyle = '#0071E3';
      ctx.beginPath();
      ctx.arc(splitX, knobY, knobR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.round(knobR * 1.05)}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('↔', splitX, knobY + 0.5);
      ctx.fillStyle = 'rgba(20, 23, 31, 0.72)';
      ctx.fillRect(6, 6, 48, 20);
      ctx.fillRect(previewW - 62, 6, 56, 20);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 11px Inter, sans-serif';
      ctx.fillText('原图', 30, 16);
      ctx.fillText('抠图', previewW - 34, 16);
      ctx.restore();
    }
    if (tempRect) {
      ctx.save();
      ctx.strokeStyle = '#0071E3';
      ctx.fillStyle = 'rgba(0, 113, 227, 0.14)';
      ctx.lineWidth = 2;
      const x = Math.min(tempRect[0], tempRect[2]) * previewW;
      const y = Math.min(tempRect[1], tempRect[3]) * previewH;
      const w = Math.abs(tempRect[2] - tempRect[0]) * previewW;
      const h = Math.abs(tempRect[3] - tempRect[1]) * previewH;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }
  }

  function syncControlsAndPreview() {
    const eff = getEffectivePageMatte(score, activePageIdx);
    pageTag.textContent = `第 ${activePageIdx + 1} 页`;
    for (const btn of presetGrid.querySelectorAll('button')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.preset === eff.preset));
    }
    for (const btn of coreCard.querySelectorAll('[data-ink]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.ink === eff.inkMode));
    }
    inkPicker.value = /^#[0-9a-fA-F]{6}$/.test(eff.inkColor || '') ? eff.inkColor : '#14171f';
    for (const inp of root.querySelectorAll('[data-k]')) {
      const k = inp.dataset.k;
      if (inp.type === 'checkbox') inp.checked = Boolean(eff[k]);
      else inp.value = String(eff[k] ?? (k === 'haloColor' ? '#ffffff' : 0));
      if (inp.nextElementSibling && inp.nextElementSibling.tagName === 'OUTPUT') {
        inp.nextElementSibling.value = formatSliderOut(k, eff[k] ?? 0);
      }
    }
    renderChips(eff);
    paintPreview();
  }

  for (const [key, preset] of Object.entries(MATTE_PRESETS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.preset = key;
    b.textContent = preset.label;
    b.onclick = () => {
      applyMatteMutation(score, `应用预设 ${preset.label}`, (mc) => {
        const pg = getPageStore(mc, activePageIdx);
        Object.assign(pg, { ...preset, preset: key, _rev: (pg._rev || 1) + 1 });
        Object.assign(mc.defaultConfig, { ...preset, preset: key });
      }, syncControlsAndPreview, activePageIdx);
    };
    presetGrid.append(b);
  }

  for (const btn of canvasCard.querySelectorAll('[data-tool]')) {
    btn.onclick = () => {
      activeTool = btn.dataset.tool;
      for (const b of canvasCard.querySelectorAll('[data-tool]')) {
        b.setAttribute('aria-pressed', String(b === btn));
      }
      cv.style.cursor = activeTool === 'eyedrop' ? 'copy' : 'crosshair';
    };
  }

  for (const btn of canvasCard.querySelectorAll('[data-pbg]')) {
    btn.onclick = () => {
      previewBg = btn.dataset.pbg;
      for (const b of canvasCard.querySelectorAll('[data-pbg]')) {
        b.setAttribute('aria-pressed', String(b === btn));
      }
      canvasWrap.classList.remove('is-bg-checker', 'is-bg-dark', 'is-bg-light', 'is-bg-green', 'is-bg-split');
      canvasWrap.classList.add(`is-bg-${previewBg}`);
      if (splitBar) splitBar.hidden = previewBg !== 'split';
      paintPreview();
    };
  }
  if (splitRange) {
    splitRange.oninput = () => {
      const pct = Number(splitRange.value) || 50;
      splitPos = Math.max(0.05, Math.min(0.95, pct / 100));
      if (splitRange.nextElementSibling) splitRange.nextElementSibling.value = `${pct}%`;
      paintPreview();
    };
  }
  if (zoomBtn) {
    zoomBtn.onclick = () => {
      previewZoom = previewZoom === 1 ? 2 : 1;
      zoomBtn.textContent = `${previewZoom}×`;
      zoomBtn.setAttribute('aria-pressed', String(previewZoom > 1));
      canvasWrap.classList.toggle('is-zoomed', previewZoom > 1);
    };
  }

  canvasCard.querySelector('.osf-brush-size').oninput = (e) => {
    brushRadiusPct = Number(e.target.value) || 2.0;
  };
  const tolInp = canvasCard.querySelector('.osf-eyedrop-tol');
  if (tolInp) {
    tolInp.oninput = (e) => {
      eyedropTol = Math.max(18, Math.min(90, Number(e.target.value) || 44));
      const pg = getPageStore(score.matteConfig, activePageIdx);
      if (Array.isArray(pg.removeColors) && pg.removeColors.length) {
        pg.removeColors = pg.removeColors.map((c) => ({ ...c, tol: eyedropTol }));
        pg._rev = (pg._rev || 1) + 1;
        paintPreview();
        scheduleLiveRefresh();
      }
    };
  }

  const cmpBtn = canvasCard.querySelector('.osf-compare-hold');
  const startHold = () => { holdingCompare = true; paintPreview(); };
  const endHold = () => { if (!holdingCompare) return; holdingCompare = false; paintPreview(); };
  cmpBtn.addEventListener('pointerdown', startHold);
  cmpBtn.addEventListener('pointerup', endHold);
  cmpBtn.addEventListener('pointerleave', endHold);
  cmpBtn.addEventListener('pointercancel', endHold);

  const undoStrokeBtn = canvasCard.querySelector('.osf-undo-stroke');
  if (undoStrokeBtn) {
    undoStrokeBtn.onclick = () => {
      const list = opLogByPage.get(activePageIdx) || [];
      const pgCheck = getPageStore(score.matteConfig, activePageIdx);
      const lastKind = list.pop()
        || (pgCheck.restoreStrokes?.length ? 'restore'
          : (pgCheck.eraseStrokes?.length ? 'brush'
            : (pgCheck.eraseRects?.length ? 'rect'
              : (pgCheck.removeColors?.length ? 'color' : null))));
      if (!lastKind) {
        showToast('当前页没有可撤销的局部涂抹');
        return;
      }
      applyMatteMutation(score, '撤销一步抠图涂抹', (mc) => {
        const pg = getPageStore(mc, activePageIdx);
        if (lastKind === 'restore' && pg.restoreStrokes?.length) pg.restoreStrokes = pg.restoreStrokes.slice(0, -1);
        else if (lastKind === 'brush' && pg.eraseStrokes?.length) pg.eraseStrokes = pg.eraseStrokes.slice(0, -1);
        else if (lastKind === 'rect' && pg.eraseRects?.length) pg.eraseRects = pg.eraseRects.slice(0, -1);
        else if (lastKind === 'color' && pg.removeColors?.length) pg.removeColors = pg.removeColors.slice(0, -1);
        pg._rev = (pg._rev || 1) + 1;
      }, syncControlsAndPreview, activePageIdx);
    };
  }

  canvasCard.querySelector('.osf-clear-erases').onclick = () => {
    opLogByPage.set(activePageIdx, []);
    applyMatteMutation(score, '清空局部涂抹', (mc) => {
      const pg = getPageStore(mc, activePageIdx);
      pg.eraseRects = [];
      pg.eraseStrokes = [];
      pg.restoreStrokes = [];
      pg._rev = (pg._rev || 1) + 1;
    }, syncControlsAndPreview, activePageIdx);
  };

  for (const btn of coreCard.querySelectorAll('[data-ink]')) {
    btn.onclick = () => {
      const mode = btn.dataset.ink;
      applyMatteMutation(score, '切换墨色', (mc) => {
        const pg = getPageStore(mc, activePageIdx);
        pg.inkMode = mode;
        if (mode === 'white') {
          pg.inkColor = '#ffffff';
          pg.haloColor = '#0c1018';
        } else if (mode === 'dark') {
          pg.inkColor = '#14171f';
          pg.haloColor = '#ffffff';
        } else {
          pg.inkColor = inkPicker.value || '#0071e3';
        }
        pg._rev = (pg._rev || 1) + 1;
      }, syncControlsAndPreview, activePageIdx);
    };
  }
  inkPicker.onchange = () => {
    applyMatteMutation(score, '设置自定义墨色', (mc) => {
      const pg = getPageStore(mc, activePageIdx);
      pg.inkMode = 'custom';
      pg.inkColor = inkPicker.value;
      pg._rev = (pg._rev || 1) + 1;
    }, syncControlsAndPreview, activePageIdx);
  };

  let sliderBefore = null;
  for (const inp of root.querySelectorAll('[data-k]')) {
    const key = inp.dataset.k;
    if (inp.type === 'range') {
      inp.addEventListener('pointerdown', () => {
        sliderBefore = structuredClone(score.matteConfig);
      });
      inp.addEventListener('input', () => {
        const val = Number(inp.value);
        const pg = getPageStore(score.matteConfig, activePageIdx);
        pg[key] = val;
        pg._rev = (pg._rev || 1) + 1;
        if (inp.nextElementSibling) inp.nextElementSibling.value = formatSliderOut(key, val);
        paintPreview();
        scheduleLiveRefresh();
      });
      inp.addEventListener('change', () => {
        clearTimeout(liveRefreshTimer);
        const val = Number(inp.value);
        const before = sliderBefore || structuredClone(score.matteConfig);
        sliderBefore = null;
        const pg = getPageStore(score.matteConfig, activePageIdx);
        pg[key] = val;
        pg._rev = (pg._rev || 1) + 1;
        const after = structuredClone(score.matteConfig);
        notifyMatteVisualRefresh(score, activePageIdx);
        persistScoreToBrowserCache(score);
        if (window.CommandHistory) {
          window.CommandHistory.push(
            '调节抠图滑块',
            async () => {
              score.matteConfig = structuredClone(before);
              notifyMatteVisualRefresh(score, activePageIdx);
              await persistScoreToBrowserCache(score);
              syncControlsAndPreview();
            },
            async () => {
              score.matteConfig = structuredClone(after);
              notifyMatteVisualRefresh(score, activePageIdx);
              await persistScoreToBrowserCache(score);
              syncControlsAndPreview();
            }
          );
        }
      });
    } else {
      inp.addEventListener('change', () => {
        const val = inp.type === 'checkbox' ? inp.checked : inp.value;
        applyMatteMutation(score, '更新抠图选项', (mc) => {
          const pg = getPageStore(mc, activePageIdx);
          pg[key] = val;
          pg._rev = (pg._rev || 1) + 1;
        }, syncControlsAndPreview, activePageIdx);
      });
    }
  }

  // Row padding & vertical shift controls (restored from v24)
  const rowPadTopInp = advInner.querySelector('.osf-rowpad-top');
  const rowPadBotInp = advInner.querySelector('.osf-rowpad-bot');
  const rowShiftInp = advInner.querySelector('.osf-row-shifty');
  const bindRowPad = (el, applyFn) => {
    if (!el) return;
    el.oninput = () => {
      const v = Number(el.value) || 0;
      if (el.nextElementSibling) el.nextElementSibling.value = String(v);
      applyFn(v);
      scheduleLiveRefresh();
    };
    el.onchange = () => {
      notifyMatteVisualRefresh(score, activePageIdx);
      if (typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(score);
    };
  };
  bindRowPad(rowPadTopInp, (v) => {
    if (typeof state !== 'undefined') {
      if (!state.rowPadOffsets) state.rowPadOffsets = { top: 4, bottom: 4 };
      state.rowPadOffsets.top = v;
    }
  });
  bindRowPad(rowPadBotInp, (v) => {
    if (typeof state !== 'undefined') {
      if (!state.rowPadOffsets) state.rowPadOffsets = { top: 4, bottom: 4 };
      state.rowPadOffsets.bottom = v;
    }
  });
  bindRowPad(rowShiftInp, (v) => {
    if (typeof state !== 'undefined') state.rowShiftY = v;
  });
  const resetRowBtn = advInner.querySelector('.osf-rowpad-reset');
  if (resetRowBtn) {
    resetRowBtn.onclick = () => {
      if (typeof state !== 'undefined') {
        state.rowPadOffsets = { top: 4, bottom: 4 };
        state.rowShiftY = 0;
      }
      if (rowPadTopInp) { rowPadTopInp.value = '4'; if (rowPadTopInp.nextElementSibling) rowPadTopInp.nextElementSibling.value = '4'; }
      if (rowPadBotInp) { rowPadBotInp.value = '4'; if (rowPadBotInp.nextElementSibling) rowPadBotInp.nextElementSibling.value = '4'; }
      if (rowShiftInp) { rowShiftInp.value = '0'; if (rowShiftInp.nextElementSibling) rowShiftInp.nextElementSibling.value = '0'; }
      notifyMatteVisualRefresh(score, activePageIdx);
      showToast('已重置行扩展边距与纵向偏移');
    };
  }

  const sharedKeys = ['preset', 'enhanceMode', 'cleanStrength', 'watermarkCut', 'removeColorStamps', 'stampSensitivity', 'strokeBoost', 'unsharpAmount', 'shadowLift', 'morphBoost', 'cleanEdges', 'inkMode', 'inkColor', 'haloWidth', 'haloColor', 'haloOpacity', 'staff', 'top', 'bottom', 'left', 'right', 'removeColors'];
  for (const btn of advInner.querySelectorAll('[data-batch]')) {
    btn.onclick = () => {
      const scope = btn.dataset.batch;
      const eff = getEffectivePageMatte(score, activePageIdx);
      applyMatteMutation(score, `跨页批量应用(${btn.textContent})`, (mc) => {
        for (let i = 0; i < totalPages; i++) {
          if (scope === 'odd' && i % 2 !== 0) continue;
          if (scope === 'even' && i % 2 !== 1) continue;
          const pg = getPageStore(mc, i);
          for (const k of sharedKeys) pg[k] = structuredClone(eff[k]);
          pg._rev = (pg._rev || 1) + 1;
        }
        if (scope === 'all') {
          for (const k of sharedKeys) mc.defaultConfig[k] = structuredClone(eff[k]);
        }
      }, () => {
        syncControlsAndPreview();
        showToast(`已将当前抠图参数应用到${btn.textContent}`);
      }, activePageIdx);
    };
  }

  advInner.querySelector('.osf-export-png').onclick = () => exportCleanMattePagePng(score, activePageIdx);
  const expSvgBtn = advInner.querySelector('.osf-export-svg');
  if (expSvgBtn) expSvgBtn.onclick = () => exportCleanMattePageSvg(score, activePageIdx);
  const barPadInp = advInner.querySelector('.osf-bar-pad');
  if (barPadInp) {
    barPadInp.oninput = () => {
      barExportPad = Number(barPadInp.value) || 0;
      if (barPadInp.nextElementSibling) barPadInp.nextElementSibling.value = `${barExportPad}px`;
    };
  }
  const barFrameChk = advInner.querySelector('.osf-bar-frame');
  if (barFrameChk) barFrameChk.onchange = () => { barExportFrame = barFrameChk.checked; };
  const expBarPng = advInner.querySelector('.osf-export-bar-png');
  if (expBarPng) expBarPng.onclick = () => exportSingleMatteBar(score, selectedBarIdx, 'png', { pad: barExportPad, frame: barExportFrame });
  const expBarSvg = advInner.querySelector('.osf-export-bar-svg');
  if (expBarSvg) expBarSvg.onclick = () => exportSingleMatteBar(score, selectedBarIdx, 'svg', { pad: barExportPad, frame: barExportFrame });
  advInner.querySelector('.osf-edit-barlines').onclick = () => {
    if (window.WorkbenchShell && typeof window.WorkbenchShell.goStep === 'function') {
      window.WorkbenchShell.goStep('confirm', { tool: 'barlines' });
    } else if (typeof editMatteBars === 'function') {
      editMatteBars(score);
    }
  };

  pageSelect.onchange = () => {
    activePageIdx = Math.max(0, Math.min(totalPages - 1, Number(pageSelect.value) || 0));
    score._lastMattePageIdx = activePageIdx;
    loadPageSourceBitmap().then(syncControlsAndPreview);
  };

  let dragStart = null;
  let activeStroke = null;
  const toNorm = (e) => {
    const r = cv.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width))),
      Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height)))
    ];
  };

  cv.addEventListener('pointerdown', (e) => {
    if (!previewSrcRgba) return;
    const pt = toNorm(e);
    if (previewBg === 'split' && Math.abs(pt[0] - splitPos) <= 0.045) {
      draggingSplit = true;
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
      return;
    }
    if (activeTool === 'eyedrop') {
      const px = Math.min(previewW - 1, Math.max(0, Math.floor(pt[0] * previewW)));
      const py = Math.min(previewH - 1, Math.max(0, Math.floor(pt[1] * previewH)));
      const off = (py * previewW + px) * 4;
      const r = previewSrcRgba[off];
      const g = previewSrcRgba[off + 1];
      const b = previewSrcRgba[off + 2];
      const hex = rgbToHexStr(r, g, b);
      recordPageOp('color');
      applyMatteMutation(score, `吸管去色 ${hex}`, (mc) => {
        const pg = getPageStore(mc, activePageIdx);
        const cur = Array.isArray(pg.removeColors) ? [...pg.removeColors] : [...(mc.defaultConfig.removeColors || [])];
        if (cur.length >= 6) cur.shift();
        cur.push({ r, g, b, hex, tol: eyedropTol });
        pg.removeColors = cur;
        pg._rev = (pg._rev || 1) + 1;
      }, () => {
        syncControlsAndPreview();
        showToast(`已吸取并消除 ${hex} 色域`);
      }, activePageIdx);
      return;
    }
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    dragStart = pt;
    if (activeTool === 'brush' || activeTool === 'restore') {
      activeStroke = { radiusNorm: brushRadiusPct / 100, points: [pt] };
    }
  });

  cv.addEventListener('pointermove', (e) => {
    if (draggingSplit) {
      const pt = toNorm(e);
      splitPos = Math.max(0.05, Math.min(0.95, pt[0]));
      if (splitRange) {
        const pct = Math.round(splitPos * 100);
        splitRange.value = String(pct);
        if (splitRange.nextElementSibling) splitRange.nextElementSibling.value = `${pct}%`;
      }
      paintPreview();
      return;
    }
    if (!dragStart) return;
    const pt = toNorm(e);
    if (activeTool === 'rect') {
      paintPreview([dragStart[0], dragStart[1], pt[0], pt[1]]);
    } else if (activeStroke) {
      activeStroke.points.push(pt);
      ctx.save();
      ctx.strokeStyle = activeTool === 'restore' ? 'rgba(52, 199, 89, 0.7)' : 'rgba(255, 59, 48, 0.65)';
      ctx.lineWidth = Math.max(4, (brushRadiusPct / 100) * Math.hypot(previewW, previewH) * 2);
      ctx.lineCap = 'round';
      ctx.beginPath();
      const prev = activeStroke.points[activeStroke.points.length - 2] || pt;
      ctx.moveTo(prev[0] * previewW, prev[1] * previewH);
      ctx.lineTo(pt[0] * previewW, pt[1] * previewH);
      ctx.stroke();
      ctx.restore();
    }
  });

  const finishGesture = (e) => {
    if (draggingSplit) {
      draggingSplit = false;
      return;
    }
    if (!dragStart) return;
    const pt = toNorm(e);
    if (activeTool === 'rect') {
      const dx = Math.abs(pt[0] - dragStart[0]);
      const dy = Math.abs(pt[1] - dragStart[1]);
      if (dx > 0.006 && dy > 0.006) {
        const rect = [Math.min(dragStart[0], pt[0]), Math.min(dragStart[1], pt[1]), Math.max(dragStart[0], pt[0]), Math.max(dragStart[1], pt[1])];
        recordPageOp('rect');
        applyMatteMutation(score, '矩形擦除', (mc) => {
          const pg = getPageStore(mc, activePageIdx);
          pg.eraseRects = [...(pg.eraseRects || []), rect];
          pg._rev = (pg._rev || 1) + 1;
        }, syncControlsAndPreview, activePageIdx);
      } else {
        paintPreview();
      }
    } else if (activeStroke) {
      const stroke = activeStroke;
      const isRestore = activeTool === 'restore';
      recordPageOp(isRestore ? 'restore' : 'brush');
      applyMatteMutation(score, isRestore ? '恢复笔刷' : '局部橡皮', (mc) => {
        const pg = getPageStore(mc, activePageIdx);
        if (isRestore) pg.restoreStrokes = [...(pg.restoreStrokes || []), stroke];
        else pg.eraseStrokes = [...(pg.eraseStrokes || []), stroke];
        pg._rev = (pg._rev || 1) + 1;
      }, syncControlsAndPreview, activePageIdx);
    }
    dragStart = null;
    activeStroke = null;
  };

  cv.addEventListener('pointerup', finishGesture);
  cv.addEventListener('pointercancel', () => {
    draggingSplit = false;
    dragStart = null;
    activeStroke = null;
    paintPreview();
  });

  loadPageSourceBitmap().then(syncControlsAndPreview);
}

function openMatteInspector(score) {
  const targetScore = score || getActiveScore();
  if (window.WorkbenchShell && window.innerWidth >= 1024) {
    window.WorkbenchShell.openInspectorTab('matte');
    return;
  }
  const g = flowGroups.get('底图精修') || flowGroup('底图精修');
  renderMatteCleanroomInto(g, targetScore, window.innerWidth < 768);
  showFlowTools('底图精修');
}
