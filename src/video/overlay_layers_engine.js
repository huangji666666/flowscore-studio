// FlowScore Studio v29.7.0 — Commercial-Safe Vector Overlay Layers Engine
// Handles Text, Subtitles (.srt / .lrc), Pure Vector Stickers & Creator Layout Templates.
// Strictly routes all canvas typography through scoreFillText / scoreMeasureText (zero raw .fillText).
(function initOverlayLayersEngine(globalScope) {
  const MIN_ITEM_DUR = 0.25;
  let layerSeq = 1;

  function nextId(prefix) {
    layerSeq += 1;
    return `${prefix}_${Date.now().toString(36)}_${layerSeq}`;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function round3(v) {
    return Math.round((Number(v) || 0) * 1000) / 1000;
  }

  function getDefaultSubtitleStyle() {
    return {
      fontSize: 30,
      yPct: 89,
      color: '#FFFFFF',
      bgColor: '#0B0D12',
      bgAlpha: 0.58,
      stroke: true,
      fontFamily: 'sans',
      bold: true
    };
  }

  const STICKER_DEFS = [
    { id: 'box_highlight', label: '高亮框', defaultText: '', defaultColor: '#FF9F0A', w: 190, h: 78 },
    { id: 'circle_focus', label: '聚焦圆', defaultText: '', defaultColor: '#FF3B30', w: 96, h: 96 },
    { id: 'arrow_right', label: '右箭头', defaultText: '', defaultColor: '#0071E3', w: 112, h: 48 },
    { id: 'arrow_down', label: '下箭头', defaultText: '', defaultColor: '#FF3B30', w: 54, h: 98 },
    { id: 'badge_section', label: '段落牌', defaultText: '副歌', defaultColor: '#0071E3', w: 120, h: 44 },
    { id: 'star_focus', label: '难点星', defaultText: '重点小节', defaultColor: '#FF9F0A', w: 146, h: 46 },
    { id: 'capo_tag', label: '变调夹', defaultText: 'CAPO 2', defaultColor: '#34C759', w: 132, h: 44 },
    { id: 'bpm_tag', label: '速度牌', defaultText: 'BPM 96', defaultColor: '#1D1D1F', w: 132, h: 44 },
    { id: 'accent_diamond', label: '拍点菱', defaultText: '', defaultColor: '#0A84FF', w: 66, h: 66 },
    { id: 'bracket_double', label: '双线括', defaultText: '换把', defaultColor: '#30B0C7', w: 158, h: 64 },
    { id: 'repeat_badge', label: '反复标', defaultText: '反复', defaultColor: '#5E5CE6', w: 116, h: 44 },
    { id: 'corner_frame', label: '取景框', defaultText: 'LIVE', defaultColor: '#FFFFFF', w: 184, h: 98 }
  ];

  const TEMPLATE_DEFS = [
    {
      id: 'clean',
      name: '纯净极简',
      desc: '底部透明叠谱 · 原片直出无模糊',
      accent: '#0071E3',
      box: { cx: 0.5, cy: 0.80, widthPct: 94, heightPct: 26, style: 'pure-alpha', alpha: 0, scoreOpacity: 1, scoreStroke: 0, scoreContrast: 100 },
      adjust: { brightness: 100, contrast: 100, saturate: 100, exposure: 0, temperature: 0, tint: 0, colorPreset: 'none', blur: { mode: 'off', radius: 12, dim: 0, feather: 20 } },
      ink: 'auto'
    },
    {
      id: 'cinema_blur',
      name: '电影暗角',
      desc: '底带柔焦压暗 · 浅白墨水高对比',
      accent: '#1D1D1F',
      box: { cx: 0.5, cy: 0.82, widthPct: 92, heightPct: 25, style: 'frosted-dark', alpha: 0.52, scoreOpacity: 1, scoreStroke: 0.6, scoreContrast: 112 },
      adjust: { brightness: 96, contrast: 108, saturate: 92, exposure: -0.08, temperature: -4, tint: 0, colorPreset: 'stage_punch', blur: { mode: 'score_band', radius: 18, dim: 34, feather: 28 } },
      ink: '#FFFFFF',
      addTitle: { text: '演奏示范', cx: 0.5, cy: 0.085, fontSize: 28, fontFamily: 'serif', color: '#FFFFFF', bgAlpha: 0, anim: 'fade' }
    },
    {
      id: 'vlog_portrait',
      name: '弹唱博主',
      desc: '中下轻磨砂卡片 · 适配竖屏口播弹唱',
      accent: '#30B0C7',
      box: { cx: 0.5, cy: 0.77, widthPct: 94, heightPct: 28, style: 'frosted-light', alpha: 0.86, scoreOpacity: 1, scoreStroke: 0, scoreContrast: 104 },
      adjust: { brightness: 104, contrast: 103, saturate: 108, exposure: 0.06, temperature: 5, tint: 0, colorPreset: 'film_warm', blur: { mode: 'bottom', radius: 12, dim: 14, feather: 24 } },
      ink: '#1D1D1F',
      addTitle: { text: '弹唱演示', cx: 0.5, cy: 0.09, fontSize: 26, fontFamily: 'sans', color: '#FFFFFF', bgColor: '#0B0D12', bgAlpha: 0.48, anim: 'rise' }
    },
    {
      id: 'warm_fingerstyle',
      name: '指弹暖胶片',
      desc: '暖色调色 + 顶部微距白谱 + 淡入',
      accent: '#C98A2E',
      box: { cx: 0.5, cy: 0.19, widthPct: 92, heightPct: 24, style: 'pure-alpha', alpha: 0, scoreOpacity: 0.98, scoreStroke: 1.4, scoreContrast: 108, fadeIn: 0.6, fadeOut: 0.6 },
      adjust: { brightness: 102, contrast: 106, saturate: 112, exposure: 0.05, temperature: 14, tint: 2, colorPreset: 'film_warm', blur: { mode: 'top_bottom', radius: 14, dim: 22, feather: 30 } },
      ink: '#FFF7E6',
      addTitle: { text: '指弹演奏', cx: 0.18, cy: 0.90, fontSize: 24, fontFamily: 'serif', color: '#FFF7E6', bgAlpha: 0, anim: 'fade' }
    },
    {
      id: 'teach_focus',
      name: '教学高光',
      desc: '大幅清晰白底卡片 · 突出指法与细节',
      accent: '#34C759',
      box: { cx: 0.5, cy: 0.78, widthPct: 96, heightPct: 34, style: 'frosted-light', alpha: 0.94, scoreOpacity: 1, scoreStroke: 0, scoreContrast: 110 },
      adjust: { brightness: 102, contrast: 104, saturate: 100, exposure: 0, temperature: 0, tint: 0, colorPreset: 'none', blur: { mode: 'score_band', radius: 10, dim: 12, feather: 16 } },
      ink: '#1D1D1F',
      addSticker: { stickerType: 'badge_section', text: '重点小节', cx: 0.14, cy: 0.56, color: '#0071E3' }
    },
    {
      id: 'obsidian_stage',
      name: '黑金舞台',
      desc: '暗场压低背景 · 暖金矢量曲谱',
      accent: '#D4A54A',
      box: { cx: 0.5, cy: 0.81, widthPct: 92, heightPct: 26, style: 'frosted-dark', alpha: 0.68, scoreOpacity: 1, scoreStroke: 0.8, scoreContrast: 112 },
      adjust: { brightness: 88, contrast: 114, saturate: 88, exposure: -0.18, temperature: 8, tint: 0, colorPreset: 'dark_gold', blur: { mode: 'full', radius: 6, dim: 36, feather: 20 } },
      ink: '#F3D089',
      addSticker: { stickerType: 'corner_frame', text: 'LIVE', cx: 0.85, cy: 0.12, color: '#F3D089' }
    }
  ];

  function normalizeItem(it, opts = null) {
    const kind = it?.kind === 'subtitle' || it?.kind === 'sticker' ? it.kind : 'text';
    const startSec = round3(Math.max(0, Number(it?.startSec) || 0));
    const rawEnd = Number(it?.endSec);
    const endSec = opts?.preserveExactTiming && Number.isFinite(rawEnd) && rawEnd > startSec
      ? round3(rawEnd)
      : round3(Math.max(startSec + MIN_ITEM_DUR, Number.isFinite(rawEnd) ? rawEnd : (startSec + 3.5)));
    return {
      id: String(it?.id || nextId(kind === 'subtitle' ? 'sub' : (kind === 'sticker' ? 'stk' : 'txt'))),
      kind,
      text: String(it?.text ?? (kind === 'subtitle' ? '双击输入字幕' : (kind === 'text' ? '点击编辑文字' : ''))),
      stickerType: kind === 'sticker' ? String(it?.stickerType || 'box_highlight') : '',
      startSec,
      endSec,
      cx: clamp(it?.cx !== undefined ? Number(it.cx) : 0.5, 0.04, 0.96),
      cy: clamp(it?.cy !== undefined ? Number(it.cy) : (kind === 'subtitle' ? 0.89 : (kind === 'sticker' ? 0.42 : 0.22)), 0.04, 0.96),
      fontSize: clamp(Number(it?.fontSize) || (kind === 'subtitle' ? 30 : 34), 14, 96),
      fontFamily: it?.fontFamily === 'serif' ? 'serif' : 'sans',
      bold: it?.bold !== false,
      color: String(it?.color || '#FFFFFF'),
      bgColor: String(it?.bgColor || '#0B0D12'),
      bgAlpha: clamp(it?.bgAlpha !== undefined ? Number(it.bgAlpha) : (kind === 'subtitle' ? 0.58 : 0.44), 0, 0.95),
      stroke: it?.stroke !== false,
      align: it?.align === 'left' || it?.align === 'right' ? it.align : 'center',
      scale: clamp(Number(it?.scale) || 1, 0.35, 3.0),
      rotation: clamp(Number(it?.rotation) || 0, -180, 180),
      opacity: clamp(it?.opacity !== undefined ? Number(it.opacity) : 1, 0.05, 1),
      fadeIn: round3(clamp(Number(it?.fadeIn) || 0.18, 0, 5)),
      fadeOut: round3(clamp(Number(it?.fadeOut) || 0.18, 0, 5)),
      anim: ['none', 'fade', 'rise', 'pop'].includes(it?.anim) ? it.anim : (kind === 'subtitle' ? 'fade' : 'rise'),
      visible: it?.visible !== false,
      locked: Boolean(it?.locked),
      fromTemplate: Boolean(it?.fromTemplate)
    };
  }

  function ensureScoreOverlayLayers(score) {
    const blank = { version: 1, activeTemplate: 'none', subtitleStyle: getDefaultSubtitleStyle(), items: [] };
    if (!score) return blank;
    if (!score.overlayLayers || typeof score.overlayLayers !== 'object') {
      score.overlayLayers = blank;
      return score.overlayLayers;
    }
    const ol = score.overlayLayers;
    ol.version = 1;
    if (!ol.activeTemplate) ol.activeTemplate = 'none';
    if (!ol.subtitleStyle || typeof ol.subtitleStyle !== 'object') {
      ol.subtitleStyle = getDefaultSubtitleStyle();
    } else {
      const d = getDefaultSubtitleStyle();
      for (const k of Object.keys(d)) {
        if (ol.subtitleStyle[k] === undefined) ol.subtitleStyle[k] = d[k];
      }
    }
    if (!Array.isArray(ol.items)) ol.items = [];
    return ol;
  }

  function notifyLayersChanged(score) {
    if (typeof syncVideoStudioDurationToActiveScore === 'function') {
      syncVideoStudioDurationToActiveScore(false);
    }
    if (typeof state !== 'undefined' && state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function' && typeof getVideoStudioCurrentTime === 'function') {
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    }
    globalScope.JianyingTimeline?.refresh?.();
  }

  function pushLayerUndo(score, label, mutator) {
    if (!score) return null;
    const ol = ensureScoreOverlayLayers(score);
    const before = JSON.stringify(ol);
    const res = mutator(ol);
    if (res === false) return false;
    const after = JSON.stringify(ol);
    if (before === after) return res;
    if (typeof persistScoreToBrowserCache === 'function' && !score.isPublicDemo) {
      persistScoreToBrowserCache(score);
    }
    if (globalScope.CommandHistory?.push) {
      globalScope.CommandHistory.push(
        label,
        () => {
          score.overlayLayers = JSON.parse(before);
          notifyLayersChanged(score);
        },
        () => {
          score.overlayLayers = JSON.parse(after);
          notifyLayersChanged(score);
        }
      );
    }
    notifyLayersChanged(score);
    return res;
  }

  function getDefaultTimelineDur(score) {
    if (globalScope.TimelineClipEngine?.getTotalTimelineDuration) {
      return globalScope.TimelineClipEngine.getTotalTimelineDuration(score);
    }
    if (typeof getVideoStudioTotalTimelineDuration === 'function') {
      return getVideoStudioTotalTimelineDuration();
    }
    return 16;
  }

  function addTextItem(score, startSec = 0, overrides = {}) {
    const total = Math.max(4, getDefaultTimelineDur(score));
    const s0 = round3(clamp(Number(startSec) || 0, 0, Math.max(0, total - 0.5)));
    const dur = Math.min(4.0, Math.max(1.2, total - s0));
    let created = null;
    pushLayerUndo(score, '添加文字图层', (ol) => {
      created = normalizeItem({
        kind: 'text',
        text: '点击编辑文字',
        startSec: s0,
        endSec: round3(s0 + dur),
        cx: 0.5,
        cy: 0.22,
        fontSize: 34,
        fontFamily: 'sans',
        bold: true,
        color: '#FFFFFF',
        bgColor: '#0B0D12',
        bgAlpha: 0.46,
        stroke: true,
        anim: 'rise',
        ...overrides
      });
      ol.items.push(created);
      return true;
    });
    return created;
  }

  function addSubtitleCue(score, startSec = 0, text = '双击输入字幕', durSec = 2.6) {
    const total = Math.max(4, getDefaultTimelineDur(score));
    const ol0 = ensureScoreOverlayLayers(score);
    const st = ol0.subtitleStyle;
    const s0 = round3(clamp(Number(startSec) || 0, 0, Math.max(0, total - 0.3)));
    let created = null;
    pushLayerUndo(score, '添加字幕条', (ol) => {
      created = normalizeItem({
        kind: 'subtitle',
        text,
        startSec: s0,
        endSec: round3(s0 + Math.max(0.4, Number(durSec) || 2.6)),
        cx: 0.5,
        cy: clamp((Number(st.yPct) || 89) / 100, 0.1, 0.96),
        fontSize: st.fontSize,
        fontFamily: st.fontFamily,
        bold: st.bold,
        color: st.color,
        bgColor: st.bgColor,
        bgAlpha: st.bgAlpha,
        stroke: st.stroke,
        fadeIn: 0.1,
        fadeOut: 0.1,
        anim: 'fade'
      });
      ol.items.push(created);
      return true;
    });
    return created;
  }

  function addStickerItem(score, stickerType, startSec = 0, overrides = {}) {
    const def = STICKER_DEFS.find((d) => d.id === stickerType) || STICKER_DEFS[0];
    const total = Math.max(4, getDefaultTimelineDur(score));
    const s0 = round3(clamp(Number(startSec) || 0, 0, Math.max(0, total - 0.4)));
    const dur = Math.min(3.5, Math.max(1.2, total - s0));
    let text = def.defaultText;
    if (def.id === 'bpm_tag' && score) text = `BPM ${Math.round(score.editBpm || score.bpm || 96)}`;
    if (def.id === 'capo_tag' && score) text = score.capo > 0 ? `CAPO ${score.capo}` : 'CAPO 0';
    let created = null;
    pushLayerUndo(score, `添加贴纸 ${def.label}`, (ol) => {
      created = normalizeItem({
        kind: 'sticker',
        stickerType: def.id,
        text,
        startSec: s0,
        endSec: round3(s0 + dur),
        cx: 0.5,
        cy: 0.42,
        color: def.defaultColor,
        scale: 1,
        rotation: 0,
        opacity: 1,
        fadeIn: 0.15,
        fadeOut: 0.15,
        anim: 'pop',
        ...overrides
      });
      ol.items.push(created);
      return true;
    });
    return created;
  }

  function updateItem(score, itemId, patch, label = '更新图层') {
    if (!score || !itemId) return false;
    return Boolean(pushLayerUndo(score, label, (ol) => {
      const idx = ol.items.findIndex((x) => x.id === itemId);
      if (idx < 0) return false;
      ol.items[idx] = normalizeItem({ ...ol.items[idx], ...patch, id: ol.items[idx].id, kind: ol.items[idx].kind });
      return true;
    }));
  }

  function updateItemLive(score, itemId, patch) {
    if (!score || !itemId) return false;
    const ol = ensureScoreOverlayLayers(score);
    const idx = ol.items.findIndex((x) => x.id === itemId);
    if (idx < 0) return false;
    ol.items[idx] = normalizeItem({ ...ol.items[idx], ...patch, id: ol.items[idx].id, kind: ol.items[idx].kind });
    return true;
  }

  function commitSnapshotUndo(score, label, beforeJson) {
    if (!score) return;
    const ol = ensureScoreOverlayLayers(score);
    const afterJson = JSON.stringify(ol);
    if (beforeJson === afterJson) return;
    if (typeof persistScoreToBrowserCache === 'function' && !score.isPublicDemo) {
      persistScoreToBrowserCache(score);
    }
    if (globalScope.CommandHistory?.push) {
      globalScope.CommandHistory.push(
        label,
        () => {
          score.overlayLayers = JSON.parse(beforeJson);
          notifyLayersChanged(score);
        },
        () => {
          score.overlayLayers = JSON.parse(afterJson);
          notifyLayersChanged(score);
        }
      );
    }
    notifyLayersChanged(score);
  }

  function updateSubtitleStyle(score, patch) {
    if (!score) return false;
    return Boolean(pushLayerUndo(score, '调整字幕统一样式', (ol) => {
      ol.subtitleStyle = { ...ol.subtitleStyle, ...patch };
      const st = ol.subtitleStyle;
      for (const it of ol.items) {
        if (it.kind !== 'subtitle') continue;
        it.fontSize = clamp(Number(st.fontSize) || 30, 14, 96);
        it.cy = clamp((Number(st.yPct) || 89) / 100, 0.1, 0.96);
        it.color = st.color;
        it.bgColor = st.bgColor;
        it.bgAlpha = clamp(Number(st.bgAlpha ?? 0.58), 0, 0.95);
        it.stroke = Boolean(st.stroke);
        it.fontFamily = st.fontFamily === 'serif' ? 'serif' : 'sans';
        it.bold = st.bold !== false;
      }
      return true;
    }));
  }

  function splitItemAt(score, itemId, timelineSec) {
    const t = round3(Number(timelineSec) || 0);
    let rightId = null;
    pushLayerUndo(score, '分割图层', (ol) => {
      const idx = ol.items.findIndex((x) => x.id === itemId);
      if (idx < 0) return false;
      const cur = ol.items[idx];
      if (t <= cur.startSec + MIN_ITEM_DUR || t >= cur.endSec - MIN_ITEM_DUR) return false;
      const left = { ...cur, endSec: t };
      rightId = nextId(cur.kind === 'subtitle' ? 'sub' : (cur.kind === 'sticker' ? 'stk' : 'txt'));
      const right = { ...cur, id: rightId, startSec: t };
      ol.items.splice(idx, 1, left, right);
      return true;
    });
    return rightId;
  }

  function duplicateItem(score, itemId) {
    let copyId = null;
    pushLayerUndo(score, '复制图层', (ol) => {
      const cur = ol.items.find((x) => x.id === itemId);
      if (!cur) return false;
      const dur = cur.endSec - cur.startSec;
      copyId = nextId(cur.kind === 'subtitle' ? 'sub' : (cur.kind === 'sticker' ? 'stk' : 'txt'));
      ol.items.push(normalizeItem({
        ...cur,
        id: copyId,
        startSec: round3(cur.endSec + 0.1),
        endSec: round3(cur.endSec + 0.1 + dur),
        cy: cur.kind === 'subtitle' ? cur.cy : clamp(cur.cy + 0.04, 0.06, 0.94)
      }));
      return true;
    });
    return copyId;
  }

  function deleteItem(score, itemId) {
    return Boolean(pushLayerUndo(score, '删除图层', (ol) => {
      const idx = ol.items.findIndex((x) => x.id === itemId);
      if (idx < 0) return false;
      ol.items.splice(idx, 1);
      return true;
    }));
  }

  function clearSubtitles(score) {
    return Boolean(pushLayerUndo(score, '清空字幕', (ol) => {
      const next = ol.items.filter((x) => x.kind !== 'subtitle');
      if (next.length === ol.items.length) return false;
      ol.items = next;
      return true;
    }));
  }

  // =========================================================================
  // SRT & LRC Subtitle Parsers / Exporter
  // =========================================================================
  function parseSrtTimestamp(str) {
    const m = String(str || '').trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
    if (!m) return NaN;
    const h = Number(m[1]), mn = Number(m[2]), s = Number(m[3]);
    const ms = Number(m[4].padEnd(3, '0'));
    return h * 3600 + mn * 60 + s + ms / 1000;
  }

  function formatSrtTimestamp(sec) {
    const totalMs = Math.max(0, Math.round((Number(sec) || 0) * 1000));
    const ms = totalMs % 1000;
    const totalS = Math.floor(totalMs / 1000);
    const s = totalS % 60;
    const totalM = Math.floor(totalS / 60);
    const m = totalM % 60;
    const h = Math.floor(totalM / 60);
    const pad = (n, w = 2) => String(n).padStart(w, '0');
    return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
  }

  function parseSrt(rawText) {
    const blocks = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/);
    const cues = [];
    for (const blk of blocks) {
      const lines = blk.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) continue;
      const timeIdx = lines.findIndex((l) => l.includes('-->'));
      if (timeIdx < 0) continue;
      const parts = lines[timeIdx].split('-->');
      if (parts.length < 2) continue;
      const t0 = parseSrtTimestamp(parts[0].trim().split(/\s+/)[0]);
      const t1 = parseSrtTimestamp(parts[1].trim().split(/\s+/)[0]);
      if (!Number.isFinite(t0) || !Number.isFinite(t1)) continue;
      const text = lines.slice(timeIdx + 1).join('\n').replace(/<[^>]+>/g, '').trim();
      if (!text) continue;
      const safeStart = round3(Math.max(0, t0));
      const safeEnd = t1 > safeStart ? round3(t1) : round3(safeStart + MIN_ITEM_DUR);
      cues.push({ startSec: safeStart, endSec: safeEnd, text });
    }
    return cues.sort((a, b) => a.startSec - b.startSec);
  }

  function parseLrc(rawText, fallbackDur = 180) {
    const lines = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
    const rows = [];
    const tagRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
    for (const line of lines) {
      const times = [];
      let m;
      tagRe.lastIndex = 0;
      while ((m = tagRe.exec(line)) !== null) {
        const mn = Number(m[1]), s = Number(m[2]);
        const frac = m[3] ? Number(m[3].padEnd(3, '0')) / 1000 : 0;
        times.push(mn * 60 + s + frac);
      }
      if (!times.length) continue;
      const text = line.replace(tagRe, '').trim();
      if (!text) continue;
      for (const t of times) rows.push({ startSec: round3(Math.max(0, t)), text });
    }
    rows.sort((a, b) => a.startSec - b.startSec);
    const cues = [];
    for (let i = 0; i < rows.length; i++) {
      const cur = rows[i];
      const nextStart = i + 1 < rows.length ? rows[i + 1].startSec : Math.max(cur.startSec + 3.0, Math.min(cur.startSec + 4.5, fallbackDur));
      const endSec = round3(Math.max(cur.startSec + MIN_ITEM_DUR, Math.min(cur.startSec + 8.0, nextStart - 0.04)));
      cues.push({ startSec: cur.startSec, endSec, text: cur.text });
    }
    return cues;
  }

  function parseSubtitlesAuto(rawText, fallbackDur = 180) {
    const s = String(rawText || '');
    if (s.includes('-->')) {
      const srt = parseSrt(s);
      if (srt.length) return { format: 'srt', cues: srt };
    }
    const lrc = parseLrc(s, fallbackDur);
    if (lrc.length) return { format: 'lrc', cues: lrc };
    return { format: 'unknown', cues: [] };
  }

  function importSubtitles(score, rawText, replaceExisting = true) {
    const parsed = parseSubtitlesAuto(rawText, getDefaultTimelineDur(score));
    if (!parsed.cues.length) return { ok: false, count: 0, format: parsed.format };
    pushLayerUndo(score, `导入 ${parsed.format.toUpperCase()} 字幕 (${parsed.cues.length} 条)`, (ol) => {
      const st = ol.subtitleStyle;
      if (replaceExisting) {
        ol.items = ol.items.filter((x) => x.kind !== 'subtitle');
      }
      for (const c of parsed.cues) {
        ol.items.push(normalizeItem({
          kind: 'subtitle',
          text: c.text,
          startSec: c.startSec,
          endSec: c.endSec,
          cx: 0.5,
          cy: clamp((Number(st.yPct) || 89) / 100, 0.1, 0.96),
          fontSize: st.fontSize,
          fontFamily: st.fontFamily,
          bold: st.bold,
          color: st.color,
          bgColor: st.bgColor,
          bgAlpha: st.bgAlpha,
          stroke: st.stroke,
          fadeIn: 0.08,
          fadeOut: 0.08,
          anim: 'fade'
        }, { preserveExactTiming: true }));
      }
      return true;
    });
    return { ok: true, count: parsed.cues.length, format: parsed.format };
  }

  function exportSrt(score) {
    const ol = ensureScoreOverlayLayers(score);
    const subs = ol.items.filter((x) => x.kind === 'subtitle').sort((a, b) => a.startSec - b.startSec);
    return subs.map((c, idx) => `${idx + 1}\n${formatSrtTimestamp(c.startSec)} --> ${formatSrtTimestamp(c.endSec)}\n${c.text}\n`).join('\n');
  }

  // =========================================================================
  // Commercial-Safe SIL OFL Glyph Coverage Check
  // =========================================================================
  function getMissingExportChars(text) {
    if (typeof scoreFontCoverage === 'undefined' || !scoreFontCoverage || !scoreFontCoverage.size) return [];
    const miss = [];
    const seen = new Set();
    for (const ch of String(text || '').normalize('NFC').replace(/[\t\r\n]/g, ' ')) {
      if (!scoreFontCoverage.has(ch) && !seen.has(ch)) {
        seen.add(ch);
        miss.push(ch);
      }
    }
    return miss;
  }

  // =========================================================================
  // One-Click Creator Layout Templates (Undoable)
  // =========================================================================
  function applyTemplate(score, templateId, includeDecor = true) {
    const tpl = TEMPLATE_DEFS.find((t) => t.id === templateId);
    if (!tpl || !score || typeof state === 'undefined' || !state.vidOvBox) return false;
    const prevBox = JSON.stringify(state.vidOvBox);
    const prevLayers = JSON.stringify(ensureScoreOverlayLayers(score));
    const prevInk = score.designPalette?.ink || '';

    const applyState = () => {
      Object.assign(state.vidOvBox, tpl.box);
      const curAdj = state.vidOvBox.vidAdjust || {};
      state.vidOvBox.vidAdjust = {
        ...curAdj,
        ...tpl.adjust,
        // Never overwrite user's crop/fitMode silently when applying style template!
        cropTop: curAdj.cropTop || 0,
        cropBottom: curAdj.cropBottom || 0,
        cropLeft: curAdj.cropLeft || 0,
        cropRight: curAdj.cropRight || 0,
        fitMode: curAdj.fitMode || 'contain',
        blur: { ...(curAdj.blur || {}), ...(tpl.adjust.blur || {}) }
      };
      if (tpl.ink === 'auto') {
        state.vidOvBox.customInkActive = false;
        if (score.designPalette) delete score.designPalette.ink;
      } else {
        state.vidOvBox.customInkActive = true;
        state.vidOvBox.inkColor = tpl.ink;
        score.designPalette = { ...(score.designPalette || {}), ink: tpl.ink };
      }
      const ol = ensureScoreOverlayLayers(score);
      ol.activeTemplate = tpl.id;
      ol.items = ol.items.filter((x) => !x.fromTemplate);
      const total = getDefaultTimelineDur(score);
      if (includeDecor && tpl.addTitle) {
        const titleText = (score.hasAuthoredTitle && score.title && !getMissingExportChars(score.title).length)
          ? score.title
          : tpl.addTitle.text;
        ol.items.push(normalizeItem({
          kind: 'text',
          ...tpl.addTitle,
          text: titleText,
          startSec: 0,
          endSec: round3(Math.min(total, 5.0)),
          fromTemplate: true
        }));
      }
      if (includeDecor && tpl.addSticker) {
        ol.items.push(normalizeItem({
          kind: 'sticker',
          ...tpl.addSticker,
          startSec: 0,
          endSec: round3(Math.min(total, 4.5)),
          fromTemplate: true
        }));
      }
      if (typeof saveClipPlacement === 'function') saveClipPlacement();
      if (typeof syncVideoOverlayControlsUI === 'function') syncVideoOverlayControlsUI();
      if (typeof refreshClipControls === 'function') refreshClipControls();
      notifyLayersChanged(score);
      globalScope.WindowController?.refresh?.();
    };

    applyState();
    const nextBox = JSON.stringify(state.vidOvBox);
    const nextLayers = JSON.stringify(ensureScoreOverlayLayers(score));
    const nextInk = score.designPalette?.ink || '';

    if (globalScope.CommandHistory?.push) {
      globalScope.CommandHistory.push(
        `套用版式模板：${tpl.name}`,
        () => {
          state.vidOvBox = JSON.parse(prevBox);
          score.overlayLayers = JSON.parse(prevLayers);
          if (prevInk) score.designPalette = { ...(score.designPalette || {}), ink: prevInk };
          else if (score.designPalette) delete score.designPalette.ink;
          if (typeof saveClipPlacement === 'function') saveClipPlacement();
          if (typeof syncVideoOverlayControlsUI === 'function') syncVideoOverlayControlsUI();
          notifyLayersChanged(score);
        },
        () => {
          state.vidOvBox = JSON.parse(nextBox);
          score.overlayLayers = JSON.parse(nextLayers);
          if (nextInk) score.designPalette = { ...(score.designPalette || {}), ink: nextInk };
          else if (score.designPalette) delete score.designPalette.ink;
          if (typeof saveClipPlacement === 'function') saveClipPlacement();
          if (typeof syncVideoOverlayControlsUI === 'function') syncVideoOverlayControlsUI();
          notifyLayersChanged(score);
        }
      );
    }
    return true;
  }

  // =========================================================================
  // Vector Canvas / ScoreSvgContext Renderer (100% scoreFillText, ZERO raw .fillText)
  // =========================================================================
  function safeTextMeasure(ctx, text) {
    if (typeof scoreMeasureText === 'function') {
      try {
        const m = scoreMeasureText(ctx, text);
        if (m && Number.isFinite(m.width)) return m.width;
      } catch (_) {}
    }
    const fontPx = parseFloat(ctx.font) || 24;
    let w = 0;
    for (const ch of String(text || '')) w += ch.charCodeAt(0) > 255 ? fontPx * 0.96 : fontPx * 0.56;
    return w;
  }

  function safeDrawText(ctx, text, x, y) {
    if (!text) return;
    if (typeof scoreFillText === 'function') {
      scoreFillText(ctx, text, x, y);
    }
  }

  function hexToRgba(hex, alpha) {
    const h = String(hex || '#000000').replace('#', '');
    const norm = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
    const r = parseInt(norm.slice(0, 2), 16) || 0;
    const g = parseInt(norm.slice(2, 4), 16) || 0;
    const b = parseInt(norm.slice(4, 6), 16) || 0;
    return `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, rad);
    } else {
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

  function computeAnimTransform(it, tSec) {
    const dur = Math.max(MIN_ITEM_DUR, it.endSec - it.startSec);
    const local = tSec - it.startSec;
    const remain = it.endSec - tSec;
    const fi = clamp(Number(it.fadeIn) || 0, 0, dur * 0.45);
    const fo = clamp(Number(it.fadeOut) || 0, 0, dur * 0.45);
    let alpha = it.opacity ?? 1;
    let dy = 0;
    let sc = 1;
    if (fi > 0.005 && local < fi) {
      const p = clamp(local / fi, 0, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      if (it.anim !== 'none') alpha *= ease;
      if (it.anim === 'rise') dy = (1 - ease) * 18;
      if (it.anim === 'pop') sc = 0.72 + ease * 0.28;
    }
    if (fo > 0.005 && remain < fo) {
      const p = clamp(remain / fo, 0, 1);
      alpha *= p;
    }
    return { alpha: clamp(alpha, 0, 1), dy, sc };
  }

  function drawTextOrSubtitle(ctx, it, cw, ch, unit, anim) {
    const px = it.cx * cw;
    const py = it.cy * ch + anim.dy * unit;
    const fs = Math.max(10, Math.round((it.fontSize || 30) * unit * (it.scale || 1)));
    const fam = it.fontFamily === 'serif' ? 'EB Garamond' : 'Inter';
    const weight = it.bold !== false ? '700' : '500';
    const lines = String(it.text || '').split(/\r?\n/).filter((l, i, a) => l.length > 0 || a.length === 1);
    ctx.save();
    ctx.translate(px, py);
    if (it.rotation) ctx.rotate((it.rotation * Math.PI) / 180);
    ctx.scale(anim.sc, anim.sc);
    ctx.font = `${weight} ${fs}px ${fam}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = it.align === 'left' ? 'left' : (it.align === 'right' ? 'right' : 'center');

    const maxW = Math.max(fs * 1.4, ...lines.map((l) => safeTextMeasure(ctx, l)));
    const lineH = fs * 1.28;
    const padX = fs * 0.48;
    const padY = fs * 0.28;
    const boxW = Math.min(cw * 0.94, maxW + padX * 2);
    const boxH = lines.length * lineH + padY * 2;
    const bx = it.align === 'left' ? -padX : (it.align === 'right' ? -boxW + padX : -boxW * 0.5);
    const by = -boxH * 0.5;

    ctx.globalAlpha = anim.alpha;
    if ((it.bgAlpha || 0) > 0.02) {
      ctx.fillStyle = hexToRgba(it.bgColor || '#0B0D12', it.bgAlpha);
      drawRoundedRectPath(ctx, bx, by, boxW, boxH, Math.min(18 * unit, boxH * 0.42));
      ctx.fill();
    }

    const isLightText = /^#(f|e|d|fff)/i.test(String(it.color || '#FFFFFF'));
    const shadowCol = isLightText ? 'rgba(0,0,0,0.68)' : 'rgba(255,255,255,0.75)';
    const tx = 0;
    for (let i = 0; i < lines.length; i++) {
      const ly = by + padY + lineH * (i + 0.5);
      if (it.stroke) {
        const off = Math.max(1, fs * 0.045);
        ctx.fillStyle = shadowCol;
        safeDrawText(ctx, lines[i], tx - off, ly);
        safeDrawText(ctx, lines[i], tx + off, ly);
        safeDrawText(ctx, lines[i], tx, ly - off);
        safeDrawText(ctx, lines[i], tx, ly + off);
      }
      ctx.fillStyle = it.color || '#FFFFFF';
      safeDrawText(ctx, lines[i], tx, ly);
    }
    ctx.restore();
    return { x: px + bx * anim.sc, y: py + by * anim.sc, w: boxW * anim.sc, h: boxH * anim.sc };
  }

  function drawSticker(ctx, it, cw, ch, unit, anim) {
    const def = STICKER_DEFS.find((d) => d.id === it.stickerType) || STICKER_DEFS[0];
    const sc = (it.scale || 1) * unit * anim.sc;
    const w = def.w * sc;
    const h = def.h * sc;
    const px = it.cx * cw;
    const py = it.cy * ch + anim.dy * unit;
    const col = it.color || def.defaultColor;
    const lw = Math.max(2, 3.2 * sc);

    ctx.save();
    ctx.globalAlpha = anim.alpha;
    ctx.translate(px, py);
    if (it.rotation) ctx.rotate((it.rotation * Math.PI) / 180);

    switch (def.id) {
      case 'box_highlight': {
        ctx.fillStyle = hexToRgba(col, 0.14);
        drawRoundedRectPath(ctx, -w * 0.5, -h * 0.5, w, h, 10 * sc);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.stroke();
        break;
      }
      case 'circle_focus': {
        const r = Math.min(w, h) * 0.44;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(col, 0.12);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw * 1.1;
        ctx.stroke();
        break;
      }
      case 'arrow_right': {
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = lw * 1.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-w * 0.44, 0);
        ctx.lineTo(w * 0.24, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(w * 0.44, 0);
        ctx.lineTo(w * 0.14, -h * 0.38);
        ctx.lineTo(w * 0.14, h * 0.38);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'arrow_down': {
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = lw * 1.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -h * 0.44);
        ctx.lineTo(0, h * 0.22);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, h * 0.44);
        ctx.lineTo(-w * 0.38, h * 0.14);
        ctx.lineTo(w * 0.38, h * 0.14);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'accent_diamond': {
        const r = Math.min(w, h) * 0.42;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.fillStyle = hexToRgba(col, 0.22);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.stroke();
        break;
      }
      case 'bracket_double': {
        const bw = w * 0.46, bh = h * 0.34, arm = 12 * sc;
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-bw + arm, -bh); ctx.lineTo(-bw, -bh); ctx.lineTo(-bw, bh); ctx.lineTo(-bw + arm, bh);
        ctx.moveTo(bw - arm, -bh); ctx.lineTo(bw, -bh); ctx.lineTo(bw, bh); ctx.lineTo(bw - arm, bh);
        ctx.stroke();
        if (it.text) {
          ctx.font = `700 ${Math.max(10, Math.round(18 * sc))}px Inter`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = col;
          safeDrawText(ctx, it.text, 0, 0);
        }
        break;
      }
      case 'corner_frame': {
        const bw = w * 0.46, bh = h * 0.42, leg = 18 * sc;
        ctx.strokeStyle = col;
        ctx.lineWidth = lw * 0.9;
        ctx.lineCap = 'square';
        ctx.beginPath();
        ctx.moveTo(-bw, -bh + leg); ctx.lineTo(-bw, -bh); ctx.lineTo(-bw + leg, -bh);
        ctx.moveTo(bw - leg, -bh); ctx.lineTo(bw, -bh); ctx.lineTo(bw, -bh + leg);
        ctx.moveTo(-bw, bh - leg); ctx.lineTo(-bw, bh); ctx.lineTo(-bw + leg, bh);
        ctx.moveTo(bw - leg, bh); ctx.lineTo(bw, bh); ctx.lineTo(bw, bh - leg);
        ctx.stroke();
        if (it.text) {
          ctx.beginPath();
          ctx.arc(-bw + 24 * sc, -bh + 20 * sc, 4.5 * sc, 0, Math.PI * 2);
          ctx.fillStyle = '#FF3B30';
          ctx.fill();
          ctx.font = `700 ${Math.max(9, Math.round(15 * sc))}px Inter`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = col;
          safeDrawText(ctx, it.text, -bw + 34 * sc, -bh + 20 * sc);
        }
        break;
      }
      case 'star_focus': {
        ctx.fillStyle = hexToRgba('#0B0D12', 0.72);
        drawRoundedRectPath(ctx, -w * 0.5, -h * 0.5, w, h, h * 0.48);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw * 0.85;
        ctx.stroke();
        // 5-point vector star on left
        const sx = -w * 0.5 + h * 0.48, sy = 0, rOut = h * 0.28, rIn = rOut * 0.46;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
          const rr = i % 2 === 0 ? rOut : rIn;
          const vx = sx + Math.cos(a) * rr, vy = sy + Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
        ctx.font = `700 ${Math.max(9, Math.round(16 * sc))}px Inter`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFFFFF';
        safeDrawText(ctx, it.text || '重点小节', sx + rOut + 8 * sc, 0);
        break;
      }
      default: {
        // Pill badges: badge_section, capo_tag, bpm_tag, repeat_badge
        ctx.fillStyle = col;
        drawRoundedRectPath(ctx, -w * 0.5, -h * 0.5, w, h, h * 0.46);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = Math.max(1, 1.5 * sc);
        ctx.stroke();
        ctx.font = `700 ${Math.max(9, Math.round(17 * sc))}px Inter`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = /^#(fff|f3|e)/i.test(col) ? '#1D1D1F' : '#FFFFFF';
        safeDrawText(ctx, it.text || def.defaultText || def.label, 0, 0);
        break;
      }
    }
    ctx.restore();
    return { x: px - w * 0.5, y: py - h * 0.5, w, h };
  }

  const lastHitRects = new WeakMap();

  function drawAll(ctx, cw, ch, tSec, score, opts = {}) {
    if (!ctx || !score) return [];
    const ol = ensureScoreOverlayLayers(score);
    if (!ol.items.length) {
      if (opts.canvasEl) lastHitRects.set(opts.canvasEl, []);
      return [];
    }
    const unit = Math.min(cw, ch) / 720;
    const isExport = Boolean(opts.isExport);
    const selectedId = !isExport ? (opts.selectedId || null) : null;
    const rects = [];

    for (const it of ol.items) {
      if (it.visible === false) continue;
      if (tSec < it.startSec - 0.001 || tSec > it.endSec + 0.001) continue;
      const anim = computeAnimTransform(it, tSec);
      if (anim.alpha <= 0.004) continue;
      const rect = it.kind === 'sticker'
        ? drawSticker(ctx, it, cw, ch, unit, anim)
        : drawTextOrSubtitle(ctx, it, cw, ch, unit, anim);
      rects.push({ id: it.id, kind: it.kind, ...rect, cw, ch });
      if (selectedId && it.id === selectedId) {
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = it.kind === 'subtitle' ? '#30B0C7' : (it.kind === 'sticker' ? '#FF9F0A' : '#0071E3');
        ctx.lineWidth = Math.max(1.5, 2 * unit);
        ctx.setLineDash([5 * unit, 4 * unit]);
        ctx.strokeRect(rect.x - 4 * unit, rect.y - 4 * unit, rect.w + 8 * unit, rect.h + 8 * unit);
        ctx.setLineDash([]);
        ctx.restore();
      }
    }
    if (opts.canvasEl) lastHitRects.set(opts.canvasEl, rects);
    return rects;
  }

  function hitTest(canvasEl, nx, ny) {
    const rects = canvasEl ? lastHitRects.get(canvasEl) : null;
    if (!rects || !rects.length) return null;
    for (let i = rects.length - 1; i >= 0; i--) {
      const r = rects[i];
      const px = nx * r.cw;
      const py = ny * r.ch;
      const pad = 10;
      if (px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad) {
        return r;
      }
    }
    return null;
  }

  function getStickerSvgIcon(id) {
    switch (id) {
      case 'box_highlight': return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="6" width="18" height="12" rx="3"/></svg>';
      case 'circle_focus': return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/></svg>';
      case 'arrow_right': return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h14"/><path d="M13 6l6 6-6 6"/></svg>';
      case 'arrow_down': return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v14"/><path d="M6 13l6 6 6-6"/></svg>';
      case 'star_focus': return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><polygon points="12 3 14.9 8.9 21.4 9.8 16.7 14.4 17.8 20.8 12 17.8 6.2 20.8 7.3 14.4 2.6 9.8 9.1 8.9 12 3"/></svg>';
      case 'accent_diamond': return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 3 21 12 12 21 3 12"/></svg>';
      case 'bracket_double': return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M8 5H4v14h4"/><path d="M16 5h4v14h-4"/></svg>';
      case 'corner_frame': return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9V4h5"/><path d="M15 4h5v5"/><path d="M4 15v5h5"/><path d="M15 20h5v-5"/></svg>';
      case 'repeat_badge': return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 014-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 01-4 4H3"/></svg>';
      default: return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="7" width="18" height="10" rx="5"/><path d="M8 12h8"/></svg>';
    }
  }

  globalScope.ensureScoreOverlayLayers = ensureScoreOverlayLayers;
  globalScope.OverlayLayersEngine = {
    MIN_ITEM_DUR,
    STICKER_DEFS,
    TEMPLATE_DEFS,
    ensureScoreOverlayLayers,
    addTextItem,
    addSubtitleCue,
    addStickerItem,
    updateItem,
    updateItemLive,
    commitSnapshotUndo,
    updateSubtitleStyle,
    splitItemAt,
    duplicateItem,
    deleteItem,
    clearSubtitles,
    parseSrt,
    parseLrc,
    parseSubtitlesAuto,
    importSubtitles,
    exportSrt,
    getMissingExportChars,
    applyTemplate,
    drawAll,
    hitTest,
    getStickerSvgIcon
  };
})(typeof window !== 'undefined' ? window : globalThis);
