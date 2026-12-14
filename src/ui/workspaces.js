// Locate printed staves and vertical bar lines without classifying a single note.
function locateMatteBars(canvas, pageIdx, source) {
  const full = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  const gray = new Float32Array(full.length / 4),
    color = new Float32Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    const r = full[i * 4],
      g = full[i * 4 + 1],
      b = full[i * 4 + 2];
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    color[i] = Math.max(r, g, b) - Math.min(r, g, b);
  }
  const detected = scanPrintedScore(gray, color, canvas.width, canvas.height, pageIdx, 1, 0, null, [], true, source);
  if (detected.length) return detected;
  const scale = Math.min(1, 1100 / canvas.width),
    small = document.createElement('canvas');
  small.width = Math.max(1, Math.round(canvas.width * scale));
  small.height = Math.max(1, Math.round(canvas.height * scale));
  const w = small.width,
    h = small.height,
    ctx = small.getContext('2d');
  ctx.drawImage(canvas, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const dark = (x, y) => {
    const i = 4 * (y * w + x);
    return pixels[i + 3] > 90 && pixels[i] + pixels[i + 1] + pixels[i + 2] < 530;
  };
  const lines = [];
  let start = -1;
  for (let y = 0; y <= h; y++) {
    let count = 0;
    if (y < h) for (let x = 0; x < w; x += 2) if (dark(x, y)) count++;
    if (count > w * 0.23) {
      if (start < 0) start = y;
    } else if (start >= 0) {
      lines.push(Math.floor((start + y - 1) / 2));
      start = -1;
    }
  }
  const systems = [];
  for (let i = 0; i + 4 < lines.length; ) {
    const gap = (lines[i + 4] - lines[i]) / 4;
    if (
      gap < 2 ||
      gap > 35 ||
      lines.slice(i + 1, i + 5).some((y, j) => Math.abs(y - lines[i + j] - gap) > Math.max(1.5, gap * 0.24))
    ) {
      i++;
      continue;
    }
    const top = lines[i];
    i += 5;
    if (i < lines.length && Math.abs(lines[i] - lines[i - 1] - gap) < Math.max(1.5, gap * 0.24)) i++;
    const bottom = lines[i - 1],
      cuts = [];
    let edge = -10,
      left = w,
      right = 0;
    for (let x = 0; x < w; x++) {
      if (dark(x, top) && dark(x, bottom)) {
        left = Math.min(left, x);
        right = x;
      }
      let ink = 0;
      for (let y = top; y <= bottom; y++) if (dark(x, y)) ink++;
      if (ink >= (bottom - top + 1) * 0.9) {
        if (x - edge > 2 * gap) cuts.push(x);
        edge = x;
      }
    }
    if (right - left < w * 0.25) continue;
    const ticks = [left, ...cuts.filter((x) => x > left + 4 * gap && x < right - 4 * gap), right];
    const last = systems.at(-1);
    if (
      last &&
      top - last.bottom < gap * 5 &&
      ticks.length === last.ticks.length &&
      ticks.every((x, j) => Math.abs(x - last.ticks[j]) < gap * 2)
    ) {
      last.bottom = bottom;
      continue;
    }
    systems.push({ top, bottom, gap, ticks });
  }
  const boxes = systems.flatMap(({ top, bottom, gap, ticks }, row) =>
    ticks
      .slice(1)
      .map((end, i) => ({
        row,
        origBox: {
          pageIdx,
          x0: ticks[i] / w,
          x1: end / w,
          innerX0: ticks[i] / w,
          sysY0: Math.max(0, top - gap * 2) / h,
          sysY1: Math.min(h, bottom + gap * 2) / h,
        },
      })),
  );
  return boxes.length
    ? boxes
    : [{ row: 0, wholePage: true, origBox: { pageIdx, x0: 0, x1: 1, innerX0: 0, sysY0: 0, sysY1: 1 } }];
}
async function saveMattePages(name, layouts, urls, appendTo, pdfText) {
  const measures = [];
  let row = 0;
  layouts.forEach((boxes) => {
    for (const box of boxes)
      measures.push({ ...box, row: row + box.row, bar: measures.length + 1, events: [], effectiveBeats: 4 });
    row += boxes.at(-1).row + 1;
  });
  measures.at(-1).isFinalBar = true;
  let firstCanvas = null;
  let refinedMeasures = measures;
  const calibRowNums = [];
  if (!appendTo && urls && urls[0] && typeof document !== 'undefined' && typeof Image !== 'undefined') {
    for (let pIdx = 0; pIdx < urls.length; pIdx++) {
      try {
        const imgP = await new Promise((res, rej) => {
          const im = new Image();
          im.onload = () => res(im);
          im.onerror = rej;
          im.src = urls[pIdx];
        });
        const scale = Math.min(1, 1300 / Math.max(1, imgP.naturalWidth || imgP.width || 1));
        const pageCnv = document.createElement('canvas');
        pageCnv.width = Math.max(64, Math.round((imgP.naturalWidth || imgP.width || 1000) * scale));
        pageCnv.height = Math.max(64, Math.round((imgP.naturalHeight || imgP.height || 1000) * scale));
        pageCnv.getContext('2d').drawImage(imgP, 0, 0, pageCnv.width, pageCnv.height);
        if (typeof MatteStructure !== 'undefined' && MatteStructure && typeof MatteStructure.refineRowBarlines === 'function') {
          const pageWhole = refinedMeasures.some((m) => m.wholePage && (m.origBox?.pageIdx || 0) === pIdx);
          if (!pageWhole) {
            refinedMeasures = MatteStructure.refineRowBarlines(pageCnv, pIdx, refinedMeasures, 0.5);
            if (Array.isArray(refinedMeasures._barCalibNums) && refinedMeasures._barCalibNums.length) {
              calibRowNums.push(...refinedMeasures._barCalibNums);
            }
          }
        }
        if (pIdx === 0) firstCanvas = pageCnv;
        else pageCnv.width = pageCnv.height = 0;
      } catch (_) {
        if (pIdx === 0) firstCanvas = null;
      }
    }
  }
  if (refinedMeasures !== measures && refinedMeasures.length) {
    measures.length = 0;
    measures.push(...refinedMeasures);
  }
  let smartMeta = {
    title: name.replace(/\.[^.]+$/, ''),
    bpm: 90,
    bpmSource: 'default',
    beatsPerBar: 4,
    beatUnit: 4
  };
  let detectedChordCrops = [];
  if (!appendTo && typeof MatteStructure !== 'undefined' && MatteStructure) {
    try {
      smartMeta = MatteStructure.extractSmartScoreMetadata(firstCanvas, name, pdfText, measures);
      if (firstCanvas) {
        detectedChordCrops = MatteStructure.detectCandidateChordCrops(firstCanvas, 0, measures) || [];
      }
    } catch (_) {}
  }
  if (firstCanvas) firstCanvas.width = firstCanvas.height = 0;
  const title = smartMeta.title || name.replace(/\.[^.]+$/, '');
  for (const m of measures) m.effectiveBeats = smartMeta.beatsPerBar || 4;
  if (appendTo) {
    const pageOffset = appendTo.pageDataUrls.length,
      rowOffset = appendTo.measures.at(-1).row + 1,
      barOffset = appendTo.measures.length;
    for (const m of measures) {
      m.origBox.pageIdx += pageOffset;
      m.row += rowOffset;
      m.bar += barOffset;
    }
    if (appendTo.measures.length) appendTo.measures.at(-1).isFinalBar = false;
    appendTo.measures.push(...measures);
    if (!Array.isArray(appendTo.pageDataUrls)) appendTo.pageDataUrls = [];
    appendTo.pageDataUrls.push(...urls);
    if(pdfText)appendTo.pdfText=(appendTo.pdfText||'')+' '+pdfText;
    loadedPageImagesMap.delete(appendTo.id);
    await persistScoreToBrowserCache(appendTo);
    await selectScoreById(appendTo.id);
    showToast(`已追加 ${urls.length} 页底图`);
    return appendTo.title;
  }
  const score = {
    id: `matte_${typeof osfRandomId === 'function' ? osfRandomId() : Date.now().toString(36)}`,
    matteOnly: true,
    rasterView: 'matte',
    pdfText,
    title,
    badge: title,
    subtitle: '原谱透明底图',
    staffKindLabel: '原谱底图',
    tuningKey: 'standard',
    capo: 0,
    bpm: smartMeta.bpm || 90,
    beatsPerBar: smartMeta.beatsPerBar || 4,
    beatUnit: smartMeta.beatUnit || 4,
    measures,
    pageDataUrls: urls,
    debugPages: [],
    chordDiagrams: [],
    chordCrops: detectedChordCrops,
    chordCropMode: detectedChordCrops.length ? 'pinned_header' : 'off',
    chordCropHeightPct: 24,
    chordCropStripHide: true,
    confirmMeta: {
      bpmSource: smartMeta.bpmSource || 'default',
      scoreType: 'auto',
      confirmed: false,
      calibRowNums: calibRowNums.slice(0, 24)
    },
    savedAt: Date.now(),
  };
  if (typeof window !== 'undefined' && window.WorkflowPrefs && typeof window.WorkflowPrefs.applyToScore === 'function') {
    window.WorkflowPrefs.applyToScore(score);
  }
  state.cachedVault.unshift(score);
  await persistScoreToBrowserCache(score);
  await selectScoreById(score.id);
  const bpmHint = smartMeta.bpmSource && smartMeta.bpmSource !== 'default' ? ` · 识别 ${score.bpm} BPM` : '';
  const chordHint = detectedChordCrops.length ? ` · 发现 ${detectedChordCrops.length} 个和弦框` : '';
  showToast(`已导入 ${urls.length} 页透明底图（${measures.length} 小节${bpmHint}${chordHint}）`);
  return title;
}

const flowId = (id) => document.getElementById(id);
const flowNames = {
  recognize: '导入',
  editor: '校谱',
  design: '谱面设计',
  videostudio: '剪辑',
  publish: '导出',
};
const flowGroups = new Map();
let flowReady = false,
  activeSheet = null;
const designKeys = [
  'theme',
  'ratioKey',
  'ratioW',
  'ratioH',
  'standingStyle',
  'standingFxMode',
  'standingScale',
  'standingInstrumentMode',
  'barsPerRowMode',
  'titleFontKey',
  'tabFontKey',
  'tabFontSize',
  'scoreScale',
  'titleScale',
  'showFretboard',
  'showChordDiagrams',
  'showAnnotations',
  'cropMargins',
  'rowPadOffsets',
  'rowShiftY',
  'matteCleanStrength',
  'eraseColorStamps',
  'overlayShowFlags',
  'vidOvBox',
  'vidAspectMode',
  'neck3DMode',
];
const defaultDesign = Object.fromEntries(
  designKeys.filter((k) => state[k] !== undefined).map((k) => [k, structuredClone(state[k])]),
);
function flowButton(label, handler) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if(menuIcons[label]) b.prepend(studioIcon(menuIcons[label]));
  b.onclick = handler;
  return b;
}
function flowGroup(name, ...nodes) {
  const box = document.createElement('div');
  box.className = 'flow-group';
  box.hidden = true;
  flowId('sheetBody').append(box);
  nodes.filter(Boolean).forEach((n) => box.append(n));
  flowGroups.set(name, box);
  return box;
}
function showFlowTools(name) {
  const dlg = flowId('flowSheet');
  activeSheet = name;
  flowId('sheetTitle').textContent = name;
  for (const [k, g] of flowGroups) g.hidden = k !== name;
  if (name === '逐音编辑') renderManualEditorPanel();
  if(name==='画幅与排版')syncLayoutSelection();
  if (!dlg.open) dlg.show();
}
function syncLayoutSelection(){
  for(const b of document.querySelectorAll('.ratio-stage-pill')) b.setAttribute('aria-pressed',String(b.dataset.ratio===state.ratioKey));
}
function goWorkspace(key) {
  if (!flowReady || !flowNames[key]) return;
  const s = getActiveScore();
  if (key === 'editor' && s.matteOnly) {
    showToast('没有使用音符识别模式，无需校谱');
    return;
  }
  stopPlayback();
  pauseVideoStudioPlayback();
  closeSecondaryDrawer();
  setVidInspectorDrawerOpen(false);
  flowId('flowSheet').close();
  flowId('noteEditor').close();
  flowId('onScoreQuickPad').classList.add('hidden');
  state.activeWorkspace = key;
  flowId('appShell').dataset.page = key;
  const design = key === 'design',
    editor = key === 'editor';
  flowId('intakePage').hidden = key !== 'recognize';
  flowId('publishPage').hidden = key !== 'publish';
  flowId('stageViewportArea').hidden = !(editor || design);
  flowId('videoOverlayStudioView').hidden = key !== 'videostudio';
  flowId('videoOverlayStudioView').classList.toggle('hidden', key !== 'videostudio');
  flowId('stageViewportArea').classList.remove('hidden');
  setDirectTapEditActive(editor, false);
  flowId('onScoreQuickPad').classList.add('hidden');
  if (editor) {
    state.renderSource = 'engraved';
    state.cameraMode = 'page';
    const drum=s.onlyDrums||s.notationKind==='drum_5';
    const target=flowId('reviewTarget');target.querySelector('[value=drum]').hidden=!drum;
    if(drum)target.value='drum';else if(target.value==='drum')target.value='tab';
    if(!drum)target.closest('.review-options').dispatchEvent(new Event('change',{bubbles:true}));
  }
  if (design) {
    state.barsPerRowMode=s.designSettings?.barsPerRowMode || 'auto';
    const pageMatte0 = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(s, 0) : null;
    const rawDefault = pageMatte0?.inkMode === 'white' ? 'raw_alpha_white' : 'raw_alpha_dark';
    state.renderSource = s.matteOnly ? rawDefault : s.designSource || 'engraved';
    state.cameraMode = s.designCamera || 'page';
  }
  state.showCompareSplit = editor && !!s.pageDataUrls?.length && s.compareEnabled !== false;
  flowId('liveOriginalCompareBar').classList.toggle('hidden', !state.showCompareSplit);
  syncCompareButtonUI();
  for (const b of flowId('mobileBottomNav').children)
    b.setAttribute('aria-current', b.dataset.page === key ? 'page' : 'false');
  refreshProjectWorkspace(false);
  if(editor)setReviewMode(reviewMode==='compare' && !(s.pageDataUrls?.length || s.sourceBars)?'single':reviewMode);
  if (key === 'videostudio' || (key === 'publish' && flowId('publishKind').value === 'video'))
    lazyInitVideoSupersampleStudio();
  requestAnimationFrame(() => {
    if (editor || design) {
      _lastStageFw = 0;
      resizeStage();
    } else if (key === 'videostudio') resizeVideoStudioStage();
  });
}
function refreshProjectWorkspace(changed) {
  if (!flowReady) return;
  const s = getActiveScore(),
    key = state.activeWorkspace;
  if (changed) {
    reviewNote=0;
    const baseDesign = structuredClone(defaultDesign);
    const savedDesign = s.designSettings && typeof s.designSettings === 'object' ? structuredClone(s.designSettings) : {};
    Object.assign(state, baseDesign, savedDesign);
    if (!savedDesign.theme && !s.stageAppearance && window.WorkbenchShell?.getStagePreviewBg() === 'checker') {
      state.theme = 'alpha-ink';
    }
    for (const objKey of ['vidOvBox', 'overlayShowFlags', 'cropMargins', 'rowPadOffsets']) {
      const baseObj = baseDesign[objKey];
      const savedObj = savedDesign[objKey];
      if (baseObj && typeof baseObj === 'object') {
        state[objKey] = savedObj && typeof savedObj === 'object' && !Array.isArray(savedObj)
          ? Object.assign({}, baseObj, savedObj)
          : structuredClone(baseObj);
      }
    }
    if (!(Number(state.ratioW) > 0) || !(Number(state.ratioH) > 0)) {
      state.ratioKey = baseDesign.ratioKey;
      state.ratioW = baseDesign.ratioW;
      state.ratioH = baseDesign.ratioH;
    }
    state.mixPreviousTime = null;
    resetVideoAnchors();
    state.vidScoreOffsetSec = s.editStart || 0;
    state.videoAnchors = s.editAnchors || [];
    renderAnchorList();
    if (!savedDesign.cameraMode) {
      state.cameraMode = s.designCamera || 'page';
    }
    if (!savedDesign.standingInstrumentMode && (s.isPublicDemo || s.designCamera === 'standing')) {
      state.standingInstrumentMode = s.designStandingInstrument || 'auto';
    }
    state.renderSource = s.matteOnly ? (getEffectivePageMatte(s,0)?.inkMode === 'white' ? 'raw_alpha_white' : 'raw_alpha_dark') : s.designSource || 'engraved';
    state.vidOverlayKind = s.matteOnly ? 'orig_alpha' : (s.designOverlay === 'ribbon' && s.designOverlayExplicit !== 'ribbon' ? 'follow_stage' : (s.designOverlay || 'follow_stage'));
  }
  if (changed && s.matteOnly && key === 'editor') {
    goWorkspace('design');
    return;
  }
  if (changed) {
    state.showCompareSplit = key === 'editor' && !!s.pageDataUrls?.length && s.compareEnabled !== false;
    flowId('liveOriginalCompareBar').classList.toggle('hidden', !state.showCompareSplit);
  }
  const library = flowId('flowLibrary');
  library.replaceChildren();
  for (const song of [...state.cachedVault, ...(s.isPublicDemo ? [s] : [])]) {
    const b = flowButton(song.title, () => selectScoreById(song.id));
    const meta = document.createElement('small');
    meta.textContent = song.matteOnly
      ? `${(song.pageDataUrls || []).length} 页 · 透明底图`
      : `${(song.measures || []).length} 小节 · ${song.staffKindLabel || '数字谱'}`;
    b.append(meta);
    b.setAttribute('aria-pressed', String(s.id === song.id));
    library.append(b);
  }
  flowId('publishScore').textContent = s.title;
  flowId('flowTitle').textContent = s.title;
  flowId('reviewNav').setAttribute('aria-disabled', String(!!s.matteOnly));
  flowId('intakeActions').replaceChildren(
    flowButton(s.matteOnly ? '去设计底图' : '去校谱', () => goWorkspace(s.matteOnly ? 'design' : 'editor')),
  );
  if (s.pageDataUrls?.length) flowId('intakeActions').append(flowButton('整理页面', () => openPageOrder(s)));
  if (s.pageDataUrls?.length) flowId('intakeActions').prepend(flowButton('图谱处理方式', () => openRasterChoice(s)));
  if (s.matteOnly) flowId('intakeActions').append(flowButton('调整小节线', () => editMatteBars(s)));
  const tools = flowId('flowTools');
  tools.replaceChildren();
  const add = (name, handler, disabled = false) => {
    const b = flowButton(name, handler || (() => showFlowTools(name)));
    b.setAttribute('aria-label',name);
    if (!handler || name==='底图精修') {
      b.setAttribute('aria-haspopup', 'dialog');
      b.setAttribute('aria-controls', 'flowSheet');
    }
    b.disabled = disabled;
    tools.append(b);
    return b;
  };
  if (key === 'editor') {
    for(const [mode,label] of [['all','全谱'],['single','单小节'],['compare','原谱对照']]) {
      const b=add(label,()=>setReviewMode(mode),mode==='compare' && !(s.pageDataUrls?.length || s.sourceBars));b.dataset.view=mode;
    }
    add('校谱工具');
    const flagged=s.measures.map((m,i)=>m.recognitionReview?i:-1).filter(i=>i>=0);
    if(flagged.length){
      const button=add(`待复核 ${flagged.length}`,()=>{
        const bar=reviewMoment().bar;
        const next=flagged.find(i=>i>bar)??flagged[0];
        setReviewMode(s.pageDataUrls?.length?'compare':'single');
        reviewSeek(next);
        showToast(`第 ${next+1} 小节 · ${s.measures[next].recognitionReview}`);
      });
      button.prepend(studioIcon('compare'));
      button.classList.add('review-pending');
    }
  } else if (key === 'design') {
    add('画幅与排版');
    add('谱种与和弦', null, !!s.matteOnly);
    add('字体与配色');
    add('演奏动效');
    if (s.pageDataUrls?.length) {add('底图精修', () => openMatteInspector(s));add('底图裁切');}
  } else if (key === 'videostudio') {
    add('添加视频', () => flowId('fileInputLocalVideo').click());
    add('对轨');
    add('图层与画幅');
    add('时间与淡变');
  }
  if(changed && key==='editor')setReviewMode(reviewMode);
  syncLayoutSelection();
  flowId('designCaption').value = s.caption || '';
  flowId('designAccent').value = s.hitColor || '#0071e3';
  flowId('hitEffect').value = s.hitEffect || 'none';
  flowId('flowSound').disabled = !!s.matteOnly;
  flowId('flowSound').checked = !s.matteOnly && s.mixSound !== false;
  for (const elem of document.querySelectorAll('[data-needs-notes]')) elem.disabled = !!s.matteOnly;
  updateFlowReference();
  renderMixTracks(s);
  refreshClipControls();
  updatePublish();
}
function flowSeek(delta) {
  const s = getActiveScore(),
    bar = locateMeasureAtTotalBeats(s, state.currentTimeSec / getSecPerBeat(s)).barIdx;
  state.currentTimeSec =
    getMeasureStartBeat(s, Math.max(0, Math.min(s.measures.length - 1, bar + delta))) * getSecPerBeat(s);
  state.triggeredKeys.clear();
  syncTransportUI();
}
function updateFlowReference(index) {
  if (!flowReady) return;
  const s = getActiveScore(),
    el = flowId('sourceBeatStrip');
  el.hidden = state.activeWorkspace !== 'editor' || !s.sourceBars || reviewMode !== 'compare';
  if (el.hidden) return;
  const i = index ?? locateMeasureAtTotalBeats(s, state.currentTimeSec / getSecPerBeat(s)).barIdx;
  const text = (s.sourceBars[i] || [])
    .map((e) => {
      const chord = (e.notes || [])
        .filter((n) => s.activeTrackId == null || String(n.trackId) === String(s.activeTrackId))
        .map((n) => (n.drumRole ? `${n.drumRole}` : `${n.str}弦${n.fret}品`))
        .join('+');
      return chord ? `${Number((1 + e.beat).toFixed(2))}拍 ${chord}` : '';
    })
    .filter(Boolean)
    .join('　');
  el.textContent = `原始数字谱 · 第 ${i + 1} 小节　${text || '休止'}`;
}
function updatePublish() {
  const video = flowId('publishKind').value === 'video';
  flowId('publishScoreTools').hidden = video;
  flowId('publishVideoTools').hidden = !video;
}
function editMatteBars(s) {
  const group = flowGroups.get('调整小节线');
  group.replaceChildren();
  const pages = document.createElement('select');
  pages.setAttribute('aria-label', '原谱页码');
  s.pageDataUrls.forEach((_, i) => pages.add(new Option(`第 ${i + 1} 页`, i)));
  const mode = document.createElement('select');
  mode.add(new Option('点原图加小节线', 'split'));
  mode.add(new Option('点小节合并到左侧', 'join'));
  const cv = document.createElement('canvas');
  cv.style.cssText = 'width:100%;height:auto;cursor:crosshair';
  const ctx = cv.getContext('2d'),
    images = loadedPageImagesMap.get(s.id);
  function paint() {
    const i = Number(pages.value),
      img = images[i];
    cv.width = Math.min(1100, img.naturalWidth);
    cv.height = Math.round((cv.width * img.naturalHeight) / img.naturalWidth);
    ctx.drawImage(img, 0, 0, cv.width, cv.height);
    ctx.strokeStyle = '#0071e3';
    ctx.lineWidth = 2;
    for (const m of s.measures) {
      const box = m.origBox;
      if (box.pageIdx !== i) continue;
      ctx.strokeRect(
        box.x0 * cv.width,
        box.sysY0 * cv.height,
        (box.x1 - box.x0) * cv.width,
        (box.sysY1 - box.sysY0) * cv.height,
      );
    }
  }
  pages.onchange = paint;
  cv.onclick = async (e) => {
    const r = cv.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width,
      y = (e.clientY - r.top) / r.height,
      i = s.measures.findIndex((m) => {
        const b = m.origBox;
        return b.pageIdx === Number(pages.value) && x > b.x0 && x < b.x1 && y >= b.sysY0 && y <= b.sysY1;
      });
    if (i < 0) {
      showToast('请点蓝框内的小节');
      return;
    }
    const m = s.measures[i],
      b = m.origBox;
    if (mode.value === 'split') {
      if (Math.min(x - b.x0, b.x1 - x) < 0.009) return;
      const next = { ...m, wholePage: false, origBox: { ...b, x0: x, innerX0: x } };
      m.wholePage = false;
      b.innerX1 = b.x1 = x;
      s.measures.splice(i + 1, 0, next);
    } else {
      const prev = s.measures[i - 1];
      if (!prev || prev.row !== m.row || prev.origBox.pageIdx !== b.pageIdx) {
        showToast('只能合并同一行内的相邻小节');
        return;
      }
      prev.origBox.innerX1 = prev.origBox.x1 = b.x1;
      s.measures.splice(i, 1);
    }
    s.measures.forEach((m, j) => {
      m.bar = j + 1;
      m.isFinalBar = j === s.measures.length - 1;
    });
    s.editAnchors = [];
    resetVideoAnchors();
    state.currentTimeSec = 0;
    await persistScoreToBrowserCache(s);
    syncVideoStudioDurationToActiveScore(true);
    paint();
  };
  group.append(pages, mode, cv);
  paint();
  showFlowTools('调整小节线');
}
function openPageOrder(s) {
  const g = flowGroups.get('整理页面');
  g.replaceChildren();
  const order = s.pageDataUrls.map((_, i) => i);
  function paint() {
    g.replaceChildren();
    order.forEach((original, i) => {
      const row = document.createElement('p');
      row.textContent = `第 ${i + 1} 页　原页 ${original + 1}　`;
      for (const [d, label] of [
        [-1, '上移'],
        [1, '下移'],
      ]) {
        const b = flowButton(label, () => {
          [order[i], order[i + d]] = [order[i + d], order[i]];
          paint();
        });
        b.disabled = i + d < 0 || i + d >= order.length;
        row.append(b);
      }
      g.append(row);
    });
    g.append(
      flowButton('应用页序', async () => {
        const urls = s.pageDataUrls;
        s.pageDataUrls = order.map((i) => urls[i]);
        const debug = s.debugPages || [];
        s.debugPages = order.map((i) => debug[i]);
        for(const key of ['measures','matteMeasures','noteMeasures']){
        const bars=s[key];if(!bars)continue;
        s[key] = order.flatMap((i) => bars.filter((m) => m.origBox?.pageIdx === i));
        let row = -1,
          last = '';
        s[key].forEach((m, i) => {
          const tag = `${m.origBox.pageIdx}/${m.row}`;
          if (tag !== last) row++;
          last = tag;
          m.row = row;
          m.origBox.pageIdx = order.indexOf(m.origBox.pageIdx);
          m.bar = i + 1;
          m.isFinalBar = i === s[key].length - 1;
        });
        }
        loadedPageImagesMap.delete(s.id);
        transparentMatteCache.clear();
        await persistScoreToBrowserCache(s);
        await selectScoreById(s.id);
        flowId('flowSheet').close();
      }),
    );
  }
  paint();
  showFlowTools('整理页面');
}
function renderMixTracks(s) {
  const g = flowId('mixTracks');
  g.replaceChildren();
  if (s.matteOnly) return;
  for (const t of s.tracks || []) {
    const row = document.createElement('label'),
      n = document.createElement('input');
    n.type = 'number';
    n.step = '0.01';
    n.min = '-10';
    n.max = '10';
    n.value = s.mixOffsets?.[t.id] || 0;
    n.onchange = () => {
      if (!s.mixOffsets) s.mixOffsets = {};
      s.mixOffsets[t.id] = Math.min(10, Math.max(-10, Number(n.value) || 0));
      n.value = s.mixOffsets[t.id];
      persistScoreToBrowserCache(s);
    };
    row.append(`${t.name} · 偏移秒 `, n);
    g.append(row);
  }
}
function monitorMix(time) {
  const s = getActiveScore(),
    previous = state.mixPreviousTime;
  state.mixPreviousTime = time;
  if (s.matteOnly || s.mixSound === false || time < 0) return;
  if (typeof window !== 'undefined' && typeof window.isScoreTimeInsideClipTrim === 'function' && !window.isScoreTimeInsideClipTrim(s, time)) return;
  const from = previous == null || time < previous || time - previous > 0.35 ? time - 0.04 : previous;
  const seconds = getSecPerBeat(s);
  let start = 0;
  for (const m of s.measures) {
    for (const e of m.mergedEvents || m.events) {
      if (e.isRestEvent) continue;
      const notes = e.notes.filter((n) => {
        const t = (start + e.beat) * seconds + (s.mixOffsets?.[n.trackId] || 0);
        return t >= from && t < time;
      });
      if (notes.length) playGuitarNotes({ ...e, notes }, s);
    }
    start += getMeasureEffectiveBeats(m, s);
  }
}

function installProjectWorkspaces() {
  const shell = flowId('appShell'),
    header = shell.querySelector('.osf-header'),
    nav = flowId('mobileBottomNav');
  const brand = header.firstElementChild.firstElementChild;
  const oldHeader = document.createElement('div');
  oldHeader.hidden = true;
  oldHeader.append(...header.children);
  header.append(brand);
  const title = document.createElement('strong');
  title.textContent = '流动谱面工作箱';
  header.append(title);
  const project = document.createElement('span');
  project.id = 'flowTitle';
  header.append(
    project,
    flowButton('缓存与更新', () => flowId('btnCacheModal').click()),
    oldHeader,
  );

  nav.replaceChildren();
  Object.entries(flowNames).forEach(([key, label], i) => {
    const b = flowButton(label, () => goWorkspace(key));
    b.dataset.page = key;
    if (key === 'editor') b.id = 'reviewNav';
    nav.append(b);
  });
  const tools = document.createElement('div');
  tools.id = 'flowTools';
  header.after(tools);
  const ref = document.createElement('div');
  ref.id = 'sourceBeatStrip';
  flowId('stageCenterStack').prepend(ref);
  const from = (id) => flowId(id),
    children = (id) => Array.from(from(id).children);
  const extra = (target, markup) => target.insertAdjacentHTML('afterbegin', markup);
  const nativeButtons = (selector) => Array.from(document.querySelectorAll(selector));
  const [drop, pipeline, sources, motion, ocr] = children('tabPanel-recognize');
  const videoCards = children('vidAdvancedSecondaryWrap');
  const exportCards = children('tabPanel-export');
  const panels = children('vidTransportCard');
  const trim = flowGroup('时间与淡变', panels[1].firstElementChild, videoCards[0]);
  const align = flowGroup('对轨', ...panels[1].children);
  extra(
    align,
    '<label><input id="flowSound" type="checkbox" checked> 试听曲谱音轨</label><div id="mixTracks"></div>',
  );
  const move = flowGroup('图层与画幅', videoCards[3]);
  const opacity = from('sliderVidScoreOpacity').parentElement;
  move.prepend(opacity);
  flowGroup('整理页面');
  flowGroup('调整小节线');
  const edit = flowGroup('逐音编辑', ...children('tabPanel-editor'));
  const calibration = flowGroup('调弦与校准', pipeline, ocr, ...children('tabPanel-tuning'));
  calibration.prepend(
    flowButton('逐小节校验', () => {
      from('flowSheet').close();
      openCalibrationWorkbench();
    }),
  );
  const layouts = flowGroup(
    '画幅与排版',
    ...nativeButtons('.ratio-stage-pill'),
    from('btnAutoMatchScreenRatio'),
    from('btnToggleGiant1Bar'),
  );
  layouts.addEventListener('click',syncLayoutSelection);
  const layerBox = from('selectJianpuKeyMode').parentElement.parentElement;
  const notation = flowGroup(
    '谱种与和弦',
    ...nativeButtons('[data-layer]'),
    layerBox,
    from('scoreTrackField').parentElement,
    from('btnToggleChordDiagrams'),
    from('btnToggleFretVisible'),
    from('btnLiveChordHud'),
    from('btnCycleVoiceMode'),
  );
  flowGroup('底图裁切', sources, videoCards[4]);
  flowGroup('字体与配色', ...children('tabPanel-typography'), videoCards[2], videoCards[1]);
  const effects = flowGroup(
    '演奏动效',
    motion,
    videoCards[5],
    from('btnToggleStandingMode'),
    from('btnCycleStandingInstrument'),
    from('btnCycleVisualFX'),
    from('btnCycleNeck3D'),
  );
  extra(
    effects,
    '<label>随拍效果<select id="hitEffect"><option value="none">无附加效果</option><option value="ripple">击点双环</option><option value="trail">节拍流光</option><option value="spark">弦音火花</option></select></label><label>动效颜色<input type="color" id="designAccent" value="#0071e3"></label>',
  );
  extra(
    layouts,
    '<label>谱面题字<input id="designCaption" maxlength="80" placeholder="标题或演奏者"></label>',
  );
  from('intakeExtras').append(
    flowButton('追加谱页', () => from('fileInputAppendPages').click()),
    flowButton('管理谱库', () => {
      from('btnToggleVaultBar').click();
    }),
  );
  from('chooseSource').onclick = () => from('fileInputScore').click();
  from('publishScoreTools').append(...exportCards.slice(1));
  from('publishVideoTools').append(videoCards[6], videoCards[7]);
  extra(
    from('publishVideoTools'),
    '<label>合成格式 <select id="mixFormat"><option value="">设备推荐格式</option><option value="video/webm">WebM</option><option value="video/mp4">MP4</option></select></label>',
  );
  for (const opt of from('mixFormat').options)
    if (opt.value) opt.disabled = !window.MediaRecorder?.isTypeSupported(opt.value);
  from('publishKind').onchange = () => {
    updatePublish();
    if (from('publishKind').value === 'video') lazyInitVideoSupersampleStudio();
  };
  from('sheetClose').onclick = () => from('flowSheet').close();
  const sheet = from('flowSheet');
  document.addEventListener('pointerdown', (event) => {
    if (sheet.open && !sheet.contains(event.target) && !event.target.closest('[aria-controls="flowSheet"]')) sheet.close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && sheet.open && !from('noteEditor').open) sheet.close();
  });
  from('flowSound').onchange = (e) => {
    const s = getActiveScore();
    s.mixSound = e.target.checked;
    ensureAudio();
    persistScoreToBrowserCache(s);
  };
  const storeDesign = () => {
    const s = getActiveScore();
    s.caption = from('designCaption').value;
    s.hitColor = from('designAccent').value;
    s.hitEffect = from('hitEffect').value;
    syncTransportUI();
    persistScoreToBrowserCache(s);
  };
  for (const id of ['designCaption', 'designAccent', 'hitEffect'])
    from(id).addEventListener('input', storeDesign);
  from('sheetBody').addEventListener('click', (e) => {
    if (state.activeWorkspace !== 'design' || !e.target.closest('button')) return;
    const s = getActiveScore();
    s.designSource = state.renderSource;
    s.designCamera = state.cameraMode;
    s.designOverlay =
      s.matteOnly || state.renderSource.startsWith('raw')
        ? 'orig_alpha'
        : state.cameraMode === 'standing'
          ? 'standing'
          : 'follow_stage';
    state.vidOverlayKind = s.designOverlay;
    persistScoreToBrowserCache(s);
  });
  for (const event of ['click', 'change'])
    from('sheetBody').addEventListener(event, (e) => {
      if (
        !['design', 'videostudio'].includes(state.activeWorkspace) ||
        !e.target.closest('input,select,button')
      )
        return;
      const s = getActiveScore();
      s.designSettings = Object.fromEntries(
        designKeys.filter((k) => state[k] !== undefined).map((k) => [k, structuredClone(state[k])]),
      );
      persistScoreToBrowserCache(s);
    });
  for (const b of motion.querySelectorAll('button,select,input')) b.dataset.needsNotes = '';
  for (const id of ['btnToggleStandingMode', 'btnCycleStandingInstrument', 'btnCycleNeck3D'])
    from(id).dataset.needsNotes = '';
  // Advanced controls stay connected to their original listeners when moved between panels.
  edit.append(from('btnToggleTapEdit'));
  trim.append(from('btnGen4KDemoClip'));
  installReviewControls();
  installClipControls(move,trim);
  balanceSheetButtons();
  flowReady = true;
  goWorkspace('recognize');
}
installProjectWorkspaces();
