const scoreSvgNamespace = 'http://www.w3.org/2000/svg';
const svgEscape = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch]);
const svgNumber = value => Math.round(value * 1000) / 1000;
let scoreTextMetrics;
const staticSvgImageUrls = new WeakMap();

class ScoreSvgContext {
  constructor(canvas, prefix) {
    this.canvas = canvas;
    this.prefix = prefix;
    this.defs = [];
    this.elements = [];
    this.stack = [];
    this.paint = { fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1,
      lineCap: 'butt', lineJoin: 'miter', font: '10px Inter', textAlign: 'start',
      textBaseline: 'alphabetic', dash: [], clips: [] };
    this.matrix = new DOMMatrix();
    this.beginPath();
  }

  save() { this.stack.push([this.paint, this.matrix]); this.paint = { ...this.paint }; this.matrix = new DOMMatrix(this.matrix.toString()); }
  restore() { if (this.stack.length) [this.paint, this.matrix] = this.stack.pop(); }
  getTransform() { return this.matrix; }
  setTransform(a, b, c, d, e, f) { this.matrix = new DOMMatrix([a, b, c, d, e, f]); }
  translate(x, y) { this.matrix.translateSelf(x, y); }
  scale(x, y) { this.matrix.scaleSelf(x, y); }
  rotate(angle) { this.matrix.rotateSelf(angle * 180 / Math.PI); }
  setLineDash(dash) { this.paint.dash = [...dash]; }
  beginPath() { this.path = []; this.pathMatrix = null; this.pathInverse = null; this.hasPoint = false; }
  closePath() { this.path.push('Z'); }

  pathCommand(command, ...coords) {
    if (!this.pathMatrix) this.pathMatrix = this.matrix.toString();
    if (this.matrix.toString() !== this.pathMatrix) {
      this.pathInverse ||= new DOMMatrix(this.pathMatrix).inverse();
      const relative = this.pathInverse.multiply(this.matrix);
      for (let i = 0; i < coords.length; i += 2) {
        const point = relative.transformPoint({ x: coords[i], y: coords[i + 1] });
        coords[i] = point.x;
        coords[i + 1] = point.y;
      }
    }
    this.path.push(command + coords.map(svgNumber).join(' '));
    this.hasPoint = true;
  }

  moveTo(x, y) { this.pathCommand('M', x, y); }
  lineTo(x, y) { this.pathCommand(this.hasPoint ? 'L' : 'M', x, y); }
  quadraticCurveTo(...coords) { this.pathCommand('Q', ...coords); }
  bezierCurveTo(...coords) { this.pathCommand('C', ...coords); }

  rect(x, y, w, h) {
    this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath();
  }

  roundRect(x, y, w, h, radius = 0) {
    const r = Math.max(0, Math.min(Number(radius) || 0, Math.abs(w) / 2, Math.abs(h) / 2));
    if (!r || w < 0 || h < 0) { this.rect(x, y, w, h); return; }
    const right = x + w, bottom = y + h;
    this.moveTo(x + r, y); this.lineTo(right - r, y);
    this.quadraticCurveTo(right, y, right, y + r); this.lineTo(right, bottom - r);
    this.quadraticCurveTo(right, bottom, right - r, bottom); this.lineTo(x + r, bottom);
    this.quadraticCurveTo(x, bottom, x, bottom - r); this.lineTo(x, y + r);
    this.quadraticCurveTo(x, y, x + r, y); this.closePath();
  }

  arc(x, y, radius, start, end, reverse) { this.ellipse(x, y, radius, radius, 0, start, end, reverse); }

  ellipse(x, y, rx, ry, rotation, start, end, reverse = false) {
    const turn = Math.PI * 2;
    const raw = end - start;
    const delta = reverse ? (raw <= -turn ? -turn : -(turn - raw % turn) % turn) : (raw >= turn ? turn : (raw % turn + turn) % turn);
    const count = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2)));
    const cos = Math.cos(rotation), sin = Math.sin(rotation);
    const point = (angle, tangent = 0) => {
      const dx = rx * (Math.cos(angle) - tangent * Math.sin(angle));
      const dy = ry * (Math.sin(angle) + tangent * Math.cos(angle));
      return [x + dx * cos - dy * sin, y + dx * sin + dy * cos];
    };
    this.lineTo(...point(start));
    for (let i = 0; i < count; i++) {
      const from = start + delta * i / count, to = start + delta * (i + 1) / count;
      const tangent = 4 / 3 * Math.tan((to - from) / 4);
      this.bezierCurveTo(...point(from, tangent), ...point(to, -tangent), ...point(to));
    }
  }

  addDef(markup) {
    const id = `${this.prefix}-${this.defs.length}`;
    this.defs.push(markup(id));
    return id;
  }

  createLinearGradient(x1, y1, x2, y2) {
    return { kind: 'linear', coordinates: [x1, y1, x2, y2], stops: [], addColorStop(offset, color) { this.stops.push({ offset, color }); } };
  }

  createRadialGradient(x0, y0, r0, x1, y1, r1) {
    return { kind: 'radial', coordinates: [x0, y0, r0, x1, y1, r1], stops: [], addColorStop(offset, color) { this.stops.push({ offset, color }); } };
  }

  color(value) {
    if (!value) return 'none';
    if (typeof value === 'string') return svgEscape(value);
    const stopMarkup = value.stops.map(({ offset, color }) => {
      const rgba = typeof color === 'string' && color.match(/^rgba\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)$/i);
      if (rgba) {
        return `<stop offset="${svgNumber(offset)}" stop-color="rgb(${rgba[1]},${rgba[2]},${rgba[3]})" stop-opacity="${svgNumber(Number(rgba[4]))}"/>`;
      }
      return `<stop offset="${svgNumber(offset)}" stop-color="${svgEscape(color)}"/>`;
    }).join('');
    if (value.kind === 'radial') {
      const [x0, y0, r0, x1, y1, r1] = value.coordinates;
      const id = this.addDef(id => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${svgNumber(x1)}" cy="${svgNumber(y1)}" r="${svgNumber(Math.max(0.001, r1))}" fx="${svgNumber(x0)}" fy="${svgNumber(y0)}" fr="${svgNumber(Math.max(0, r0))}">${stopMarkup}</radialGradient>`);
      return `url(#${id})`;
    }
    const [x1, y1, x2, y2] = value.coordinates;
    const id = this.addDef(id => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${svgNumber(x1)}" y1="${svgNumber(y1)}" x2="${svgNumber(x2)}" y2="${svgNumber(y2)}">${stopMarkup}</linearGradient>`);
    return `url(#${id})`;
  }

  strokeAttributes() {
    const { strokeStyle, lineWidth, lineCap, lineJoin, dash } = this.paint;
    return `fill="none" stroke="${this.color(strokeStyle)}" stroke-width="${lineWidth}" stroke-linecap="${lineCap}" stroke-linejoin="${lineJoin}"${dash.length ? ` stroke-dasharray="${dash.join(' ')}"` : ''}`;
  }

  emit(markup) {
    if (this.globalAlpha !== 1) markup = `<g opacity="${svgNumber(this.globalAlpha)}">${markup}</g>`;
    for (const clip of this.paint.clips) markup = `<g clip-path="url(#${clip})">${markup}</g>`;
    this.elements.push(markup);
  }

  drawPath(attributes) {
    if (this.pathMatrix) this.emit(`<path d="${this.path.join(' ')}" transform="${this.pathMatrix}" ${attributes}/>`);
  }

  fill(rule = 'nonzero') { this.drawPath(`fill="${this.color(this.fillStyle)}" fill-rule="${rule}"`); }
  stroke() { this.drawPath(this.strokeAttributes()); }
  clip(rule = 'nonzero') {
    if (!this.pathMatrix) return;
    const id = this.addDef(id => `<clipPath id="${id}"><path d="${this.path.join(' ')}" transform="${this.pathMatrix}" clip-rule="${rule}"/></clipPath>`);
    this.paint.clips = [id, ...this.paint.clips];
  }

  paintRect(x, y, w, h, attributes) {
    this.emit(`<rect x="${svgNumber(Math.min(x, x + w))}" y="${svgNumber(Math.min(y, y + h))}" width="${svgNumber(Math.abs(w))}" height="${svgNumber(Math.abs(h))}" transform="${this.matrix}" ${attributes}/>`);
  }
  fillRect(x, y, w, h) { this.paintRect(x, y, w, h, `fill="${this.color(this.fillStyle)}"`); }
  strokeRect(x, y, w, h) { this.paintRect(x, y, w, h, this.strokeAttributes()); }
  clearRect(x = 0, y = 0, w = this.canvas.width, h = this.canvas.height) {
    const m = this.matrix;
    const isIdentity = m.a === 1 && m.b === 0 && m.c === 0 && m.d === 1 && m.e === 0 && m.f === 0;
    if (isIdentity && !this.paint.clips.length && x <= 0 && y <= 0 && w >= this.canvas.width - 1 && h >= this.canvas.height - 1) {
      this.elements.length = 0;
      this.defs.length = 0;
    }
  }

  drawImage(source, ...args) {
    const width = source.naturalWidth || source.videoWidth || source.width;
    const height = source.naturalHeight || source.videoHeight || source.height;
    let sx = 0, sy = 0, sw = width, sh = height, dx, dy, dw, dh;
    if (args.length === 2) [dx, dy] = args, dw = sw, dh = sh;
    else if (args.length === 4) [dx, dy, dw, dh] = args;
    else [sx, sy, sw, sh, dx, dy, dw, dh] = args;
    if (source instanceof HTMLImageElement) {
      const href = source.currentSrc || source.src;
      const image = `<image x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none" href="${svgEscape(href)}"/>`;
      const markup = sx === 0 && sy === 0 && sw === width && sh === height
        ? `<image x="${dx}" y="${dy}" width="${dw}" height="${dh}" preserveAspectRatio="none" href="${svgEscape(href)}" transform="${this.matrix}"/>`
        : `<svg x="${dx}" y="${dy}" width="${dw}" height="${dh}" viewBox="${sx} ${sy} ${sw} ${sh}" overflow="hidden" transform="${this.matrix}">${image}</svg>`;
      this.emit(markup);
      return;
    }
    if (source._osfStaticSvgImage && !staticSvgImageUrls.has(source)) {
      staticSvgImageUrls.set(source, source.toDataURL());
    }
    const imageUrl = source._osfStaticSvgImage
      ? staticSvgImageUrls.get(source)
      : (() => {
        const raster = document.createElement('canvas');
        raster.width = width;
        raster.height = height;
        raster.getContext('2d').drawImage(source, 0, 0, width, height);
        return raster.toDataURL();
      })();
    const image = `<image x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none" href="${imageUrl}"/>`;
    const markup = sx === 0 && sy === 0 && sw === width && sh === height
      ? `<image x="${dx}" y="${dy}" width="${dw}" height="${dh}" preserveAspectRatio="none" href="${imageUrl}" transform="${this.matrix}"/>`
      : `<svg x="${dx}" y="${dy}" width="${dw}" height="${dh}" viewBox="${sx} ${sy} ${sw} ${sh}" overflow="hidden" transform="${this.matrix}">${image}</svg>`;
    this.emit(markup);
  }

  measureText(text) {
    scoreTextMetrics ||= document.createElement('canvas').getContext('2d');
    scoreTextMetrics.font = this.font;
    return scoreTextMetrics.measureText(text);
  }

  fillText(text, x, y, maxWidth) {
    const anchor = this.textAlign === 'center' ? 'middle' : (['right', 'end'].includes(this.textAlign) ? 'end' : 'start');
    const align = { top: 'text-before-edge', middle: 'central', bottom: 'text-after-edge', hanging: 'hanging' };
    const baseline = align[this.textBaseline] || 'alphabetic';
    const width = maxWidth > 0 && this.measureText(text).width > maxWidth ? ` textLength="${maxWidth}" lengthAdjust="spacingAndGlyphs"` : '';
    this.emit(`<text x="${svgNumber(x)}" y="${svgNumber(y)}" transform="${this.matrix}" text-anchor="${anchor}" dominant-baseline="${baseline}" xml:space="preserve" style="font:${svgEscape(this.font)}" fill="${this.color(this.fillStyle)}"${width}>${svgEscape(text)}</text>`);
  }

  markup() { return `<defs>${this.defs.join('')}</defs>${this.elements.join('')}`; }
}

for (const key of ['fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'lineCap', 'lineJoin', 'font', 'textAlign', 'textBaseline']) {
  Object.defineProperty(ScoreSvgContext.prototype, key, {
    get() { return this.paint[key]; },
    set(value) { this.paint[key] = value; }
  });
}

function showScoreSvg(canvas, context) {
  let svg = canvas.nextElementSibling;
  if (!svg?.classList.contains('osf-score-svg')) {
    svg = document.createElementNS(scoreSvgNamespace, 'svg');
    svg.setAttribute('class', 'osf-score-svg');
    svg.setAttribute('aria-hidden', 'true');
    canvas.after(svg);
  }
  svg.toggleAttribute('hidden', !context);
  if (context) {
    const viewBox = `0 0 ${canvas.width} ${canvas.height}`;
    if (svg.getAttribute('viewBox') !== viewBox) svg.setAttribute('viewBox', viewBox);
    // emit() contributes exactly one top-level element per drawing command.
    // Keep identical staff, lyric and chord nodes alive while the cursor moves.
    const next = context.elements;
    const prev = svg._commands;
    const defs = context.defs.join('');
    if (!prev || prev.length !== next.length || svg.childElementCount !== next.length + 1) {
      svg.innerHTML = context.markup();
    } else {
      if (defs !== svg._definitions) svg.firstElementChild.innerHTML = defs;
      const changed = [];
      for (let i = 0; i < next.length; i++) {
        if (prev[i] !== next[i]) changed.push(i);
      }
      if (changed.length > next.length / 3) {
        svg.innerHTML = context.markup();
      } else if (changed.length) {
        const patch = document.createElementNS(scoreSvgNamespace, 'svg');
        patch.innerHTML = changed.map(i => next[i]).join('');
        for (const i of changed) svg.children[i + 1].replaceWith(patch.firstElementChild);
      }
    }
    svg._commands = next;
    svg._definitions = defs;
  }
}

const stagePalettes = {
  transparent: ['透明黑墨', null, '#626872', '#1d1d1f', '#0071e3'],
  transparentLight: ['透明白墨', null, '#b8c1cc', '#ffffff', '#83beff'],
  white: ['纯白', '#ffffff', '#626872', '#1d1d1f', '#0071e3'],
  dark: ['深灰', '#20232a', '#a4acb8', '#f3f5f7', '#80b8ff'],
  gold: ['深灰暖金', '#222128', '#b0a58f', '#f3ebde', '#e1b870'],
  paper: ['暖纸', '#faf6ec', '#857668', '#31251d', '#91521e'],
  green: ['绿幕', '#00ff00', '#474b48', '#131713', '#15286d']
};

function _hexToRgbTuple(hex) {
  const m = String(hex || '').trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const raw = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16)];
}

function _relativeLuminance(rgb) {
  const lin = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function _wcagContrast(lumA, lumB) {
  const hi = Math.max(lumA, lumB);
  const lo = Math.min(lumA, lumB);
  return (hi + 0.05) / (lo + 0.05);
}

// Compare effective ink WCAG contrast against light checker (#E8EBF0/#CFD5DF) vs dark checker (#1E2430/#2C3444)
function computeCheckerToneForInk(inkHex, override = 'auto') {
  if (override === 'light' || override === 'dark') return override;
  const rgb = _hexToRgbTuple(inkHex);
  if (!rgb) return 'light';
  const inkL = _relativeLuminance(rgb);
  const lightCheckerL = 0.745;
  const darkCheckerL = 0.025;
  const cLight = _wcagContrast(inkL, lightCheckerL);
  const cDark = _wcagContrast(inkL, darkCheckerL);
  return cDark > cLight ? 'dark' : 'light';
}

function resolveEffectiveInkForChecker(score) {
  const s = score || (typeof getActiveScore === 'function' ? getActiveScore() : null);
  if (s?.stageInk?.mode && StageInk.active(s)) return StageInk.read(s).line;
  const pal = stagePalette(s);
  if (pal?.ink) return pal.ink;
  if (s?.matteOnly && typeof getEffectivePageMatte === 'function') {
    const pm = getEffectivePageMatte(s, 0);
    if (pm?.inkMode === 'white') return '#ffffff';
    if (pm?.inkMode === 'custom' && /^#[0-9a-f]{6}$/i.test(pm.inkColor || '')) return pm.inkColor;
  }
  if (typeof state !== 'undefined') {
    if (state.renderSource === 'raw_alpha_white' || state.theme === 'alpha-light' || state.theme === 'screen-black') return '#ffffff';
    if (state.vidOvBox?.customInkActive && /^#[0-9a-f]{6}$/i.test(state.vidOvBox.inkColor || '')) return state.vidOvBox.inkColor;
  }
  return '#1d1d1f';
}

function syncAdaptiveCheckerTone(score) {
  const s = score || (typeof getActiveScore === 'function' ? getActiveScore() : null);
  const override = s?.stageAppearance?.checkerTone || (typeof state !== 'undefined' ? state.checkerToneOverride : 'auto') || 'auto';
  const stageInk = resolveEffectiveInkForChecker(s);
  const stageTone = computeCheckerToneForInk(stageInk, override);
  const vidInk = (!s?.stageInk?.mode || !StageInk.active(s)) && (typeof state !== 'undefined' && state.vidOvBox?.customInkActive && state.vidOvBox.inkColor)
    ? state.vidOvBox.inkColor
    : stageInk;
  const vidTone = computeCheckerToneForInk(vidInk, override);
  if (typeof document !== 'undefined') {
    const cf = document.getElementById('canvasFrame');
    if (cf) cf.dataset.checkerTone = stageTone;
    const vf = document.getElementById('vidStageFrame');
    if (vf) vf.dataset.checkerTone = vidTone;
    const vc = document.getElementById('videoCompositeCanvas');
    if (vc) vc.dataset.checkerTone = vidTone;
  }
  return stageTone;
}

function stagePalette(score) {
  const appearance = score?.stageAppearance;
  const base = stagePalettes[appearance?.preset];
  if (!Array.isArray(base)) return null;
  const [, background, lines, text, highlight] = base;
  const color = (key, fallback) => /^#[0-9a-f]{6}$/i.test(appearance[key] || '') ? appearance[key] : fallback;
  const bg = background === null ? null : color('bg', background);
  const ink = color('ink', text), accent = color('accent', highlight);
  return { bg, ink, staffLine: color('staffLine', lines), accent,
    inkSub: hexToRgbaStr(ink, 0.78), cursorFill: hexToRgbaStr(accent, 0.09),
    cardBg: bg || 'transparent', cardBorder: hexToRgbaStr(ink, 0.17) };
}

function defaultDynamicColorConfig() {
  return {
    mode: 'off', // 'off' | 'bw_flash' | 'beat_cycle' | 'strong_pulse' | 'by_string' | 'dual_alt'
    amount: 0.75,
    smooth: 0.35,
    rate: 'beat', // 'half' | 'beat' | 'bar' | '2bar'
    colorA: '#0071E3',
    colorB: '#F59E0B'
  };
}

function ensureDynamicColorConfig(score) {
  const def = defaultDynamicColorConfig();
  if (!score || typeof score !== 'object') return def;
  score.stageAppearance ||= { preset: 'transparent' };
  if (!score.stageAppearance.dynamicColor || typeof score.stageAppearance.dynamicColor !== 'object') {
    score.stageAppearance.dynamicColor = { ...def };
  } else {
    for (const k of Object.keys(def)) {
      if (score.stageAppearance.dynamicColor[k] === undefined) score.stageAppearance.dynamicColor[k] = def[k];
    }
  }
  return score.stageAppearance.dynamicColor;
}

function _lerpHex(hexA, hexB, t) {
  const a = _hexToRgbTuple(hexA);
  const b = _hexToRgbTuple(hexB);
  if (!a || !b) return hexA || hexB || '#1d1d1f';
  const k = Math.max(0, Math.min(1, Number(t) || 0));
  const r = Math.round(a[0] + (b[0] - a[0]) * k);
  const g = Math.round(a[1] + (b[1] - a[1]) * k);
  const bl = Math.round(a[2] + (b[2] - a[2]) * k);
  return '#' + [r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('');
}

const _DYN_CYCLE_PALETTE = ['#0071E3', '#0EA5E9', '#10B981', '#F59E0B', '#F97316', '#EF4444'];
const _DYN_STRING_COLORS = ['#0071E3', '#0EA5E9', '#10B981', '#F59E0B', '#F97316', '#EF4444', '#64748B'];

function resolveDynamicStagePalette(basePal, score, barIdx, beatInBar, isCountIn = false) {
  if (!basePal || !score || isCountIn) return basePal;
  const dc = score.stageAppearance?.dynamicColor;
  if (!dc || !dc.mode || dc.mode === 'off') return basePal;
  const amount = Math.max(0.1, Math.min(1, Number(dc.amount ?? 0.75)));
  const smooth = Math.max(0, Math.min(1, Number(dc.smooth ?? 0.35)));
  const bpb = Math.max(1, Number(score.measures?.[barIdx]?.effectiveBeats || score.beatsPerBar) || 4);
  const totalBeats = (Math.max(0, Number(barIdx) || 0) * bpb) + Math.max(0, Number(beatInBar) || 0);
  let stepPos = totalBeats;
  if (dc.rate === 'half') stepPos = totalBeats * 2;
  else if (dc.rate === 'bar') stepPos = totalBeats / bpb;
  else if (dc.rate === '2bar') stepPos = totalBeats / (bpb * 2);
  const idx = Math.floor(stepPos);
  const frac = stepPos - idx;
  const blend = smooth > 0.02 ? Math.pow(frac, Math.max(0.35, 2.2 - smooth * 1.6)) * smooth : 0;
  const baseInk = basePal.ink || '#1d1d1f';
  const baseAcc = basePal.accent || '#0071E3';
  let nextInk = baseInk;
  let nextAcc = baseAcc;
  let stringColors = null;

  if (dc.mode === 'bw_flash') {
    const target = idx % 2 === 0 ? '#111827' : '#FFFFFF';
    const nextTarget = idx % 2 === 0 ? '#FFFFFF' : '#111827';
    const col = _lerpHex(target, nextTarget, blend);
    nextInk = _lerpHex(baseInk, col, amount);
  } else if (dc.mode === 'beat_cycle') {
    const c0 = _DYN_CYCLE_PALETTE[((idx % _DYN_CYCLE_PALETTE.length) + _DYN_CYCLE_PALETTE.length) % _DYN_CYCLE_PALETTE.length];
    const c1 = _DYN_CYCLE_PALETTE[(((idx + 1) % _DYN_CYCLE_PALETTE.length) + _DYN_CYCLE_PALETTE.length) % _DYN_CYCLE_PALETTE.length];
    const col = _lerpHex(c0, c1, blend);
    nextAcc = col;
    nextInk = _lerpHex(baseInk, col, amount * 0.72);
  } else if (dc.mode === 'strong_pulse') {
    const beatIdx = Math.max(0, Math.floor(beatInBar || 0));
    const beatFrac = Math.max(0, (beatInBar || 0) - beatIdx);
    const pulse = beatIdx === 0 ? Math.exp(-beatFrac * (5 + (1 - smooth) * 6)) : 0;
    const colA = /^#[0-9a-f]{6}$/i.test(dc.colorA || '') ? dc.colorA : '#0071E3';
    nextAcc = _lerpHex(baseAcc, colA, pulse * amount);
    nextInk = _lerpHex(baseInk, colA, pulse * amount * 0.85);
  } else if (dc.mode === 'by_string') {
    stringColors = _DYN_STRING_COLORS.slice();
    nextAcc = _DYN_STRING_COLORS[idx % _DYN_STRING_COLORS.length];
  } else if (dc.mode === 'dual_alt') {
    const cA = /^#[0-9a-f]{6}$/i.test(dc.colorA || '') ? dc.colorA : '#0071E3';
    const cB = /^#[0-9a-f]{6}$/i.test(dc.colorB || '') ? dc.colorB : '#F59E0B';
    const col = idx % 2 === 0 ? _lerpHex(cA, cB, blend) : _lerpHex(cB, cA, blend);
    nextAcc = col;
    nextInk = _lerpHex(baseInk, col, amount * 0.78);
  }
  return {
    ...basePal,
    ink: nextInk,
    inkSub: hexToRgbaStr(nextInk, 0.78),
    accent: nextAcc,
    cursorFill: hexToRgbaStr(nextAcc, 0.12),
    stringColors
  };
}

function stageAppearanceControls(score) {
  const preferAlpha = Boolean(typeof window !== 'undefined' && window.WorkbenchShell?.isStageTransparentPreferred?.());
  const selected = score.stageAppearance?.preset || (preferAlpha ? 'transparent' : 'white');
  const palette = stagePalette(score) || { bg: preferAlpha ? null : '#ffffff', staffLine: '#626872', ink: '#1d1d1f', accent: '#0071e3' };
  const checkerTone = score.stageAppearance?.checkerTone || (typeof state !== 'undefined' ? state.checkerToneOverride : 'auto') || 'auto';
  const autoResolved = computeCheckerToneForInk(resolveEffectiveInkForChecker(score) || palette.ink || '#1d1d1f', 'auto');
  const dc = score.stageAppearance?.dynamicColor || defaultDynamicColorConfig();
  const dynModes = [
    ['off', '关闭'],
    ['bw_flash', '黑白闪烁'],
    ['beat_cycle', '按拍轮换'],
    ['strong_pulse', '强拍脉冲'],
    ['by_string', '按弦分色'],
    ['dual_alt', '双色交替']
  ];
  return `<div class="osf-dl-chip-row">${Object.entries(stagePalettes).map(([key, [label]]) =>
    `<button type="button" data-stage-palette="${key}" aria-pressed="${selected === key}">${label}</button>`).join('')}</div>
    <div class="osf-stage-color-fields">${[['bg', '画布'], ['staffLine', '谱线'], ['ink', '音符与文字'], ['accent', '演奏高亮']].map(([key, label]) =>
    `<label>${label}<input type="color" aria-label="${label}" data-stage-color="${key}" value="${palette[key] || '#ffffff'}" ${palette[key] === null ? 'disabled' : ''}></label>`).join('')}</div>
    <div class="osf-dl-chip-row osf-checker-tone-row">
      <span class="osf-dl-row-cap">透明棋盘</span>
      ${[
        ['auto', `自动反差 (${autoResolved === 'dark' ? '深格' : '浅格'})`],
        ['light', '浅银灰格'],
        ['dark', '深炭灰格']
      ].map(([k, lbl]) => `<button type="button" data-checker-tone="${k}" aria-pressed="${checkerTone === k}">${lbl}</button>`).join('')}
    </div>
    <div class="osf-dl-chip-row osf-dyncolor-row">
      <span class="osf-dl-row-cap">动态变色</span>
      ${dynModes.map(([k, lbl]) => `<button type="button" data-dyncolor-mode="${k}" aria-pressed="${(dc.mode || 'off') === k}">${lbl}</button>`).join('')}
    </div>
    ${dc.mode && dc.mode !== 'off' ? `
      <div class="osf-dl-dock-row osf-dyncolor-params">
        <label class="osf-dl-range"><span>幅度</span><input type="range" data-dyncolor-range="amount" min="15" max="100" step="5" value="${Math.round((dc.amount ?? 0.75) * 100)}"><b>${Math.round((dc.amount ?? 0.75) * 100)}%</b></label>
        <label class="osf-dl-range"><span>平滑</span><input type="range" data-dyncolor-range="smooth" min="0" max="100" step="5" value="${Math.round((dc.smooth ?? 0.35) * 100)}"><b>${Math.round((dc.smooth ?? 0.35) * 100)}%</b></label>
        <div class="osf-dl-chip-row" style="margin:0;">
          <span class="osf-dl-row-cap">频率</span>
          ${[['half', '半拍'], ['beat', '每拍'], ['bar', '每小节'], ['2bar', '两小节']].map(([rk, rl]) => `<button type="button" data-dyncolor-rate="${rk}" aria-pressed="${(dc.rate || 'beat') === rk}">${rl}</button>`).join('')}
        </div>
        ${(dc.mode === 'dual_alt' || dc.mode === 'strong_pulse') ? `
          <label class="osf-dl-color-mini"><span>主色 A</span><input type="color" data-dyncolor-hex="colorA" value="${dc.colorA || '#0071E3'}"></label>
          ${dc.mode === 'dual_alt' ? `<label class="osf-dl-color-mini"><span>副色 B</span><input type="color" data-dyncolor-hex="colorB" value="${dc.colorB || '#F59E0B'}"></label>` : ''}
        ` : ''}
      </div>
    ` : ''}
    <button type="button" class="osf-dl-btn-soft" data-stage-reset>还原纯净谱面</button>`;
}

function bindStageAppearanceControls(root, score, onChange) {
  for (const button of root.querySelectorAll('[data-stage-palette], [data-stage-reset]')) {
    button.onclick = () => {
      const prevTone = score.stageAppearance?.checkerTone || 'auto';
      const prevDyn = score.stageAppearance?.dynamicColor;
      const nextPreset = button.hasAttribute('data-stage-reset') ? 'transparent' : (button.dataset.stagePalette || 'transparent');
      score.stageAppearance = { preset: nextPreset, checkerTone: button.hasAttribute('data-stage-reset') ? 'auto' : prevTone };
      if (!button.hasAttribute('data-stage-reset') && prevDyn) score.stageAppearance.dynamicColor = prevDyn;
      if (button.hasAttribute('data-stage-reset')) {
        delete score.stageInk;
        Object.assign(ensureScoreMotionConfig(score), {
          flowMode: score.matteOnly ? 'pointer_scroll' : 'cursor', transitionMode: 'none', playheadStyle: 'line',
          playheadColor: '', backingPlate: 'none', edgeBlurMode: 'hard',
          playedFade: false, nextBarPrelight: false, noteHitPulse: false, barlineSweep: false, downbeatBreath: false
        });
        if (typeof MotionFxEngine.setMetronomePresetMode === 'function') {
          MotionFxEngine.setMetronomePresetMode(score, 'off');
        } else {
          Object.assign(MotionFxEngine.ensureScoreMetronomeVisual(score), { mode: 'off', barlineFlash: false });
        }
        state.standingFxMode = 'off';
        state.stageFreePan = { x: 0, y: 0 };
        score.hitEffect = 'none';
        if (state.cameraMode === 'dof') state.cameraMode = 'page';
        if (typeof state !== 'undefined') state.checkerToneOverride = 'auto';
      }
      if (score.matteOnly && typeof ensureScoreMatteConfig === 'function') {
        const mc = ensureScoreMatteConfig(score);
        const palNow = stagePalette(score);
        const nextInkMode = nextPreset === 'transparentLight' || nextPreset === 'dark' || nextPreset === 'gold' ? 'white' : 'dark';
        mc.defaultConfig.inkMode = nextInkMode;
        mc.defaultConfig.inkColor = palNow?.ink || (nextInkMode === 'white' ? '#ffffff' : '#14171f');
      }
      const backdrops = { transparent: 'checker', transparentLight: 'checker', dark: 'dark', gold: 'dark', green: 'green' };
      window.WorkbenchShell?.applyStagePreviewBackdrop(backdrops[score.stageAppearance.preset] || 'white');
      syncAdaptiveCheckerTone(score);
      onChange();
    };
  }
  for (const button of root.querySelectorAll('[data-checker-tone]')) {
    button.onclick = () => {
      const tone = button.dataset.checkerTone || 'auto';
      score.stageAppearance ||= { preset: 'transparent' };
      score.stageAppearance.checkerTone = tone;
      if (typeof state !== 'undefined') state.checkerToneOverride = tone;
      syncAdaptiveCheckerTone(score);
      onChange();
    };
  }
  for (const input of root.querySelectorAll('[data-stage-color]')) {
    input.onchange = () => {
      score.stageAppearance ||= { preset: 'transparent' };
      if (input.dataset.stageColor !== 'bg' && score.stageInk) StageInk.original(score);
      score.stageAppearance[input.dataset.stageColor] = input.value;
      syncAdaptiveCheckerTone(score);
      onChange();
    };
  }
  for (const btn of root.querySelectorAll('[data-dyncolor-mode]')) {
    btn.onclick = () => {
      const dc = ensureDynamicColorConfig(score);
      dc.mode = btn.dataset.dyncolorMode || 'off';
      if (dc.mode !== 'off' && score.stageInk) StageInk.original(score);
      onChange();
    };
  }
  for (const btn of root.querySelectorAll('[data-dyncolor-rate]')) {
    btn.onclick = () => {
      const dc = ensureDynamicColorConfig(score);
      dc.rate = btn.dataset.dyncolorRate || 'beat';
      onChange();
    };
  }
  for (const inp of root.querySelectorAll('[data-dyncolor-range]')) {
    inp.oninput = () => {
      const dc = ensureDynamicColorConfig(score);
      const v = Number(inp.value) || 0;
      dc[inp.dataset.dyncolorRange] = Math.max(0, Math.min(1, v / 100));
      const b = inp.parentElement?.querySelector('b');
      if (b) b.textContent = `${v}%`;
      if (typeof syncTransportUI === 'function') syncTransportUI();
    };
    inp.onchange = () => onChange();
  }
  for (const inp of root.querySelectorAll('[data-dyncolor-hex]')) {
    inp.oninput = () => {
      const dc = ensureDynamicColorConfig(score);
      dc[inp.dataset.dyncolorHex] = inp.value;
      if (typeof syncTransportUI === 'function') syncTransportUI();
    };
    inp.onchange = () => onChange();
  }
}

async function exportDigitalScoreImage(score, kind, resolution) {
  await loadScoreFonts();
  const canvas = document.createElement('canvas');
  canvas.height = Math.max(1, Number(resolution) || 1080);
  if (state.vidAspectMode === 'score_only' && typeof computeScoreOptimalAspect === 'function') {
    const expAspect = computeScoreOptimalAspect(score);
    canvas.width = Math.round((canvas.height * (16 / 9)) / 2) * 2;
    canvas.height = Math.max(240, Math.round((canvas.width / Math.max(0.65, expAspect)) / 2) * 2);
  } else {
    canvas.width = Math.round(canvas.height * state.ratioW / Math.max(1, state.ratioH));
  }
  const context = canvas.getContext('2d', { alpha: true });
  const vector = kind === 'vector_svg' ? new ScoreSvgContext(canvas, 'score-export') : null;
  const saved = { renderSource: state.renderSource, isExporting: state.isExporting,
    _customPaletteOverride: state._customPaletteOverride, theme: state.theme };
  try {
    state.renderSource = 'engraved';
    state.isExporting = true;
    if (kind === 'white_png') {
      state._customPaletteOverride = { bg: '#ffffff', ink: '#1d1d1f', inkSub: '#515154',
        staffLine: '#626872', accent: '#0071e3', cursorFill: 'rgba(0,113,227,.07)',
        cardBg: '#fafafa', cardBorder: '#dedee2' };
      state.theme = 'paper-white';
    } else if (kind === 'alpha_png') {
      state._customPaletteOverride = { ...stagePalette(score), bg: null, cardBg: 'transparent' };
    }
    withExportFonts(() => renderFrameDeterministic(state.currentTimeSec || 0, canvas, context, vector));
  } finally {
    Object.assign(state, saved);
  }
  const name = score.title || '曲谱';
  if (vector) {
    const fonts = document.getElementById('osfEmbeddedScoreFonts').textContent;
    const markup = `<svg xmlns="${scoreSvgNamespace}" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}"><title>${svgEscape(name)}</title><style>${fonts}</style>${vector.markup()}</svg>`;
    triggerDownload(new Blob([markup], { type: 'image/svg+xml' }), `${name}.svg`);
  } else {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('当前画幅无法编码 PNG');
    triggerDownload(blob, `${name}_${canvas.width}x${canvas.height}.png`);
  }
}
