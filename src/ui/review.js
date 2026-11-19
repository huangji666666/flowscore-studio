const glyphPaths = {
  frame: 'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5',
  layers: 'm3 8 9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  type: 'M3 18 9 5l6 13M5 14h8m2-5h6m-3 0v9',
  fx: 'm13 2-8 12h6l-1 8 9-13h-6z',
  trim: 'M3 6h18M3 18h18M7 3v18m10-18v18',
  align: 'M2 12h3l2-7 3 14 3-12 2 8 2-3h5',
  film: 'M3 5h18v14H3zM3 9h18M8 5v4m5-4v4m5-4v4',
  note: 'M8 16V6l10-2v10M8 16c0 4-6 5-6 2s6-5 6-2m10-2c0 4-6 5-6 2s6-5 6-2',
  edit: 'm4 16-1 5 5-1L20 8l-4-4z M13 7l4 4',
  cache: 'M4 11a8 8 0 1 1 2 7M4 4v7h7',
  bars: 'M3 5h18v14H3z M9 5v14m6-14v14',
  compare: 'M3 4h18v6H3z M3 14h18v6H3z',
  left: 'm14 5-7 7 7 7',
  right: 'm10 5 7 7-7 7',
  up: 'm5 14 7-7 7 7',
  down: 'm5 10 7 7 7-7',
  play: 'm7 4 13 8-13 8z',
  settings: 'M3 6h18M3 12h18M3 18h18M8 3v6m8 0v6m-6 0v6',
  input: 'M12 3v12m-5-5 5 5 5-5M3 16v5h18v-5',
  export: 'M12 16V3m-5 5 5-5 5 5M3 16v5h18v-5',
  library: 'M3 4h4v16H3zm6 0h4v16H9zm6 2 4-1 3 14-4 1z',
};
const menuIcons = {
  缓存与更新: 'cache',
  画幅与排版: 'frame',
  谱种与和弦: 'layers',
  字体与配色: 'type',
  演奏动效: 'fx',
  底图裁切: 'trim',
  添加视频: 'film',
  图层与画幅: 'layers',
  对轨: 'align',
  时间与淡变: 'trim',
  全谱: 'bars',
  单小节: 'frame',
  原谱对照: 'compare',
  校谱工具: 'settings',
  上一小节: 'left',
  下一小节: 'right',
  和弦拍点: 'note',
  逐音编辑: 'edit',
  调弦与校准: 'settings',
  去校谱: 'edit',
  去设计底图: 'layers',
  整理页面: 'library',
  调整小节线: 'bars',
  追加谱页: 'input',
  管理谱库: 'library',
  导入: 'input',
  校谱: 'edit',
  谱面设计: 'layers',
  剪辑: 'film',
  导出: 'export',
  收起时间线: 'down',
  展开时间线: 'up',
};
function studioIcon(key) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    p = document.createElementNS(svg.namespaceURI, 'path');
  for (const [k, v] of Object.entries({
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.65',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    class: 'tool-icon',
  }))
    svg.setAttribute(k, v);
  p.setAttribute('d', glyphPaths[key]);
  svg.append(p);
  return svg;
}
let reviewMode = 'single',
  reviewNote = 0,
  overviewObserver;
function reviewMoment() {
  const s = getActiveScore(),
    info = locateMeasureAtTotalBeats(s, Math.max(0, state.currentTimeSec / getSecPerBeat(s)) + 0.000001),
    m = s.measures[info.barIdx];
  const index = Math.max(
      0,
      m.events.findLastIndex((e) => e.beat <= info.beatInBar + 0.0001),
    ),
    event = m.events[index];
  return { s, m, bar: info.barIdx, index, event };
}
function reviewSeek(bar, index = 0, note = 0) {
  const s = getActiveScore(),
    m = s.measures[bar];
  stopPlayback();
  reviewNote = note;
  state.currentTimeSec =
    (getMeasureStartBeat(s, bar) + (m.events[index]?.beat || 0) + 0.000001) * getSecPerBeat(s);
  state.triggeredKeys.clear();
  syncTransportUI();
}
function reviewMove(action) {
  const { s, m, bar, index, event } = reviewMoment();
  if (!event) return;
  if (reviewMode === 'all') setReviewMode('single');
  if (action === 'left' || action === 'right') {
    const next = index + (action === 'left' ? -1 : 1);
    if (next < 0 && bar > 0) reviewSeek(bar - 1, Math.max(0, s.measures[bar - 1].events.length - 1));
    else if (next >= m.events.length && bar + 1 < s.measures.length) reviewSeek(bar + 1);
    else reviewSeek(bar, Math.max(0, Math.min(m.events.length - 1, next)));
    return;
  }
  const count = event.notes?.length || 0;
  if (action === 'up' || action === 'down') {
    reviewSeek(bar, index, Math.max(0, Math.min(count - 1, reviewNote + (action === 'up' ? -1 : 1))));
    return;
  }
  const note = event.notes?.[Math.min(reviewNote, count - 1)];
  if (action === 'play') {
    if (note) {
      ensureAudio();
      playGuitarNotes({ ...event, notes: [note] }, s);
    }
    return;
  }
  const hit = reviewHit() || {
    mIdx: bar,
    eIdx: index,
    event,
    note,
    kind: note?.drumRole
      ? 'drum'
      : state.staffMode === 'jianpu'
        ? 'jianpu'
        : state.staffMode === 'standard'
          ? 'staff'
          : 'tab',
  };
  openDirectNoteEditor(hit);
}
function reviewHit() {
  const { bar, event } = reviewMoment();
  if (!event) return;
  const note = event.notes?.[Math.min(reviewNote, event.notes.length - 1)];
  return (mainCanvas._hitNotes || []).find(
    (h) =>
      h.mIdx === bar &&
      Math.abs(h.event?.beat - event.beat) < 0.01 &&
      (h.note === note ||
        (h.note?.str === note?.str && h.note?.fret === note?.fret && h.note?.voiceIdx === note?.voiceIdx)),
  );
}
function drawReviewSelection() {
  const { bar, event } = reviewMoment(),
    label = flowId('reviewSelected');
  if (!label) return;
  const n = event?.notes?.[Math.min(reviewNote, event.notes.length - 1)];
  label.textContent = `第 ${bar + 1} 小节 · 第 ${+(1 + (event?.beat || 0)).toFixed(2)} 拍 · ${n ? n.drumName || n.drumRole || `${n.str} 弦 ${n.fret} 品` : '休止'}`;
  const h = reviewHit();
  if (!h || state.isPlaying) return;
  mainCtx.save();
  mainCtx.setTransform(1, 0, 0, 1, 0, 0);
  mainCtx.strokeStyle = '#0071e3';
  mainCtx.lineWidth = 2;
  mainCtx.strokeRect(h.x0 - 2, h.y0 - 2, h.x1 - h.x0 + 4, h.y1 - h.y0 + 4);
  mainCtx.restore();
}
function setReviewMode(mode) {
  const s = getActiveScore();
  reviewMode = mode;
  state.showCompareSplit = mode === 'compare' && !!s.pageDataUrls?.length;
  state.origZoomMode = 'rowlock';
  state.barsPerRowMode = '1bar';
  flowId('stageViewportArea').dataset.review = mode;
  flowId('liveOriginalCompareBar').classList.toggle('hidden', !state.showCompareSplit);
  flowId('sourceBeatStrip').hidden = mode !== 'compare' || !s.sourceBars;
  const grid = flowId('reviewOverview');
  grid.hidden = mode !== 'all';
  overviewObserver?.disconnect();
  grid.replaceChildren();
  if (mode === 'all') {
    overviewObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const cv = entry.target,
            bar = +cv.dataset.bar;
          cv.width = 520;
          cv.height = 220;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, 520, 220);
          drawStandardMeasureEngraving(
            ctx,
            s,
            s.measures[bar],
            14,
            45,
            492,
            35,
            38,
            54,
            getPalette(),
            0,
            false,
            1,
            true,
          );
          overviewObserver.unobserve(cv);
        }
      },
      { root: grid, rootMargin: '120px' },
    );
    s.measures.forEach((m, i) => {
      const b = flowButton(`第 ${i + 1} 小节`, () => {
        setReviewMode('single');
        reviewSeek(i);
      });
      const cv = document.createElement('canvas');
      cv.dataset.bar = i;
      b.append(cv);
      grid.append(b);
      overviewObserver.observe(cv);
    });
    const bar = reviewMoment().bar;
    requestAnimationFrame(() => grid.children[bar]?.scrollIntoView({ block: 'nearest' }));
  }
  for (const b of flowId('flowTools').children)
    if (b.dataset.view) b.setAttribute('aria-pressed', String(b.dataset.view === mode));
  updateFlowReference();
  requestAnimationFrame(() => {
    _lastStageFw = 0;
    resizeStage();
    syncTransportUI();
  });
}
function editChordMarks() {
  const { s, m, bar } = reviewMoment(),
    track = s.activeTrackId ?? '',
    g = flowGroups.get('和弦拍点');
  g.replaceChildren();
  const draft = guitarSegments(m, s).map(({ beat, name }) => ({ beat, name }));
  function paint() {
    g.replaceChildren();
    const title = document.createElement('strong');
    title.textContent = `第 ${bar + 1} 小节`;
    g.append(title);
    for (const mark of draft) {
      const row = document.createElement('div');
      row.className = 'chord-mark';
      const beat = document.createElement('input'),
        name = document.createElement('input');
      beat.type = 'number';
      beat.step = 'any';
      beat.min = 1;
      beat.value = mark.beat + 1;
      beat.setAttribute('aria-label', '换和弦拍点');
      name.placeholder = '和弦名';
      name.value = mark.name;
      name.maxLength = 24;
      name.setAttribute('aria-label', '和弦名');
      beat.oninput = () => (mark.beat = beat.valueAsNumber - 1);
      name.oninput = () => (mark.name = name.value.trim());
      row.append(
        beat,
        name,
        flowButton('删除', () => {
          draft.splice(draft.indexOf(mark), 1);
          paint();
        }),
      );
      g.append(row);
    }
    g.append(
      flowButton('添加拍点', () => {
        draft.push({
          beat: Math.min(getMeasureEffectiveBeats(m, s) - 0.25, (draft.at(-1)?.beat ?? -1) + 1),
          name: '',
        });
        paint();
      }),
      flowButton('保存', () => {
        if (
          draft.some(
            (a) => !Number.isFinite(a.beat) || a.beat < 0 || a.beat >= getMeasureEffectiveBeats(m, s),
          ) ||
          new Set(draft.map((a) => a.beat)).size !== draft.length
        ) {
          showToast('请检查拍点范围和重复位置');
          return;
        }
        (m.editedChords ||= {})[track] = draft;
        persistScoreToBrowserCache(s);
        flowId('flowSheet').close();
        syncTransportUI();
      }),
      flowButton('恢复谱面拍点', () => {
        if (m.editedChords) delete m.editedChords[track];
        segmentCache.delete(m);
        persistScoreToBrowserCache(s);
        editChordMarks();
      }),
    );
  }
  paint();
  showFlowTools('和弦拍点');
}
function installReviewControls() {
  const grid = document.createElement('div');
  grid.id = 'reviewOverview';
  grid.hidden = true;
  flowId('stageCenterStack').append(grid);
  const pane = document.createElement('div');
  pane.id = 'reviewDock';
  pane.innerHTML = '<output id="reviewSelected"></output><div id="reviewPad"></div>';
  flowId('mainTransportCard').before(pane);
  const pad = flowId('reviewPad');
  for (const [key, label] of Object.entries({
    left: '上一拍点',
    right: '下一拍点',
    up: '同拍上一音',
    down: '同拍下一音',
    play: '试听所选音',
  })) {
    const b = flowButton('', () => reviewMove(key));
    b.append(studioIcon(key));
    b.className = key;
    b.setAttribute('aria-label', label);
    b.title = label;
    pad.append(b);
  }
  pane.append(flowButton('修改所选音', () => reviewMove('edit')));
  const toggle = flowButton('收起选音键', () => {
    const closed = pane.toggleAttribute('data-folded');
    toggle.textContent = closed ? '展开选音键' : '收起选音键';
  });
  pane.append(toggle);
  const g = flowGroup('校谱工具');
  for (const label of ['上一小节', '下一小节', '逐音编辑', '调弦与校准', '和弦拍点'])
    g.append(
      flowButton(label, () => {
        if (label.endsWith('小节')) {
          flowId('flowSheet').close();
          flowSeek(label === '上一小节' ? -1 : 1);
        } else if (label === '和弦拍点') editChordMarks();
        else showFlowTools(label);
      }),
    );
  flowGroup('和弦拍点');
}
function balanceSheetButtons() {
  for (const [title, g] of flowGroups) {
    const arrange = (buttons) => {
      if (!buttons.length) return;
      const row = document.createElement('div');
      row.className = 'balanced-actions';
      const columns = buttons.length <= 3 ? buttons.length : Math.ceil(buttons.length / 2);
      row.style.setProperty('--columns', columns);
      buttons[0].before(row);
      row.append(...buttons);
    };
    let adjacent = [];
    for (const child of [...g.children]) {
      if (child.tagName === 'BUTTON') adjacent.push(child);
      else {
        arrange(adjacent);
        adjacent = [];
      }
    }
    arrange(adjacent);
    for (const grid of g.querySelectorAll('.grid')) {
      const bs = [...grid.children];
      if (bs.length > 1 && bs.every((b) => b.tagName === 'BUTTON')) {
        grid.classList.add('balanced-actions');
        grid.style.setProperty('--columns', bs.length <= 3 ? bs.length : Math.ceil(bs.length / 2));
      }
    }
    for (const b of g.querySelectorAll('.balanced-actions button')) {
      if (b.querySelector('svg')) continue;
      const key = menuIcons[b.textContent.trim()] || menuIcons[title];
      if (!key) continue;
      const svg = studioIcon(key);
      svg.setAttribute('stroke', 'black');
      b.style.setProperty(
        '--action-icon',
        `url("data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}")`,
      );
      b.dataset.actionIcon = '';
    }
  }
}
