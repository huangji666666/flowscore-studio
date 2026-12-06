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
    const markup = context.markup();
    if (svg._scoreMarkup !== markup) {
      svg.innerHTML = markup;
      svg._scoreMarkup = markup;
    }
  }
}

const stagePalettes = {
  white: ['纯白', '#ffffff', '#626872', '#1d1d1f', '#0071e3'],
  paper: ['暖纸', '#faf6ec', '#857668', '#31251d', '#91521e'],
  dark: ['深灰', '#20232a', '#a4acb8', '#f3f5f7', '#80b8ff'],
  gold: ['深灰暖金', '#222128', '#b0a58f', '#f3ebde', '#e1b870'],
  transparent: ['透明黑墨', null, '#626872', '#1d1d1f', '#0071e3'],
  transparentLight: ['透明白墨', null, '#b8c1cc', '#ffffff', '#83beff'],
  green: ['绿幕', '#00ff00', '#474b48', '#131713', '#15286d']
};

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

function stageAppearanceControls(score) {
  const selected = score.stageAppearance?.preset || 'white';
  const palette = stagePalette(score) || { bg: '#ffffff', staffLine: '#626872', ink: '#1d1d1f', accent: '#0071e3' };
  return `<div class="osf-dl-chip-row">${Object.entries(stagePalettes).map(([key, [label]]) =>
    `<button type="button" data-stage-palette="${key}" aria-pressed="${selected === key}">${label}</button>`).join('')}</div>
    <div class="osf-stage-color-fields">${[['bg', '画布'], ['staffLine', '谱线'], ['ink', '音符与文字'], ['accent', '演奏高亮']].map(([key, label]) =>
    `<label>${label}<input type="color" aria-label="${label}" data-stage-color="${key}" value="${palette[key] || '#ffffff'}" ${palette[key] === null ? 'disabled' : ''}></label>`).join('')}</div>
    <button type="button" class="osf-dl-btn-soft" data-stage-reset>还原纯净谱面</button>`;
}

function bindStageAppearanceControls(root, score, onChange) {
  for (const button of root.querySelectorAll('[data-stage-palette], [data-stage-reset]')) {
    button.onclick = () => {
      score.stageAppearance = { preset: button.dataset.stagePalette || 'white' };
      if (button.hasAttribute('data-stage-reset')) {
        Object.assign(ensureScoreMotionConfig(score), {
          flowMode: score.matteOnly ? 'pointer_scroll' : 'cursor', transitionMode: 'none', playheadStyle: 'line',
          playheadColor: '', backingPlate: 'none', edgeBlurMode: 'hard'
        });
        Object.assign(MotionFxEngine.ensureScoreMetronomeVisual(score), { mode: 'off', barlineFlash: false });
        state.standingFxMode = 'off';
        state.stageFreePan = { x: 0, y: 0 };
        score.hitEffect = 'none';
        if (state.cameraMode === 'dof') state.cameraMode = 'page';
      }
      const backdrops = { transparent: 'checker', transparentLight: 'checker', dark: 'dark', gold: 'dark', green: 'green' };
      window.WorkbenchShell?.applyStagePreviewBackdrop(backdrops[score.stageAppearance.preset] || 'white');
      onChange();
    };
  }
  for (const input of root.querySelectorAll('[data-stage-color]')) {
    input.onchange = () => {
      score.stageAppearance ||= { preset: 'white' };
      score.stageAppearance[input.dataset.stageColor] = input.value;
      onChange();
    };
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
