// Brush geometry lives in score space. A moving note keeps the same grain at any frame rate.
const StageInk = (() => {
  const presets = {
    original: ['原彩'],
    graphite: ['石墨铅笔', '#363532', '#47443f', '#171714', 78],
    chalk: ['白粉笔', '#faf7ed', '#ede9dd', '#ffffff', 92],
    black: ['纯黑', '#000000', '#000000', '#000000', 0],
    white: ['纯白', '#ffffff', '#ffffff', '#ffffff', 0],
    sepia: ['暖褐', '#684939', '#83604a', '#39291f', 45],
    custom: ['自定', '#284342', '#426863', '#172b2b', 55]
  };
  const colors = [['line','线条'],['note','落点'],['hit','击中']];
  const opposite = {graphite:'chalk', chalk:'graphite', white:'black', black:'white'};
  function read(score) {
    const saved = score?.stageInk;
    const mode = Object.hasOwn(presets, saved?.mode) ? saved.mode : 'original';
    const custom = saved?.custom || {};
    const preset = presets[mode === 'original' ? 'custom' : mode];
    const result = {mode, grain:preset[4]};
    for (const [i,[key]] of colors.entries()) {
      result[key] = (mode === 'custom' || mode === 'original') && /^#[0-9a-f]{6}$/i.test(custom[key]) ? custom[key] : preset[i+1];
    }
    if ((mode === 'custom' || mode === 'original') && Number.isFinite(custom.grain)) result.grain = Math.max(0, Math.min(100, custom.grain));
    return result;
  }
  function active(score) {
    const mode = score?.stageInk?.mode;
    return Object.hasOwn(presets,mode) && mode !== 'original' && !score.matteOnly && !state.renderSource?.startsWith('raw');
  }
  function contrast(color) {
    return _relativeLuminance(_hexToRgbTuple(color)) > .179 ? '#101010' : '#ffffff';
  }
  function fitToPaper(ink, bg) {
    if (!bg) return false;
    const paper = _relativeLuminance(_hexToRgbTuple(bg));
    const legible = color => _wcagContrast(paper, _relativeLuminance(_hexToRgbTuple(color))) >= 3;
    let adjusted = false;
    const pair = presets[opposite[ink.mode]];
    for (const [index,[key]] of colors.entries()) {
      const original = ink[key];
      if (legible(original)) continue;
      adjusted = true;
      const candidate = pair ? pair[index+1] : _lerpHex(original, contrast(bg), .8);
      ink[key] = legible(candidate) ? candidate : contrast(bg);
    }
    return adjusted;
  }
  function palette(score, pal) {
    if (!active(score)) return pal;
    const ink = read(score);
    // The clip draws its paper behind a transparent score layer. Never tint the saved swatches.
    fitToPaper(ink, pal.inkBackdrop || (!state._stageVideoBackdropActive && pal.bg));
    const brush = {...ink, light:contrast(ink.line) !== '#ffffff', contrast, stroke, shade, point};
    return {...pal, brush, ink:ink.line, staffLine:hexToRgbaStr(ink.line,.65), inkSub:hexToRgbaStr(ink.line,.84),
      accent:ink.hit, cursorFill:hexToRgbaStr(ink.hit,.09), cardBg:'transparent', cardBorder:hexToRgbaStr(ink.line,.24)};
  }
  // Two incomplete passes along the tangent leave a narrow dry edge. No frame-time noise.
  function stroke(c, x, y, x2, y2, seed = 0) {
    const grain = this.grain / 100;
    const dx=x2-x, dy=y2-y, length=Math.hypot(dx,dy);
    if (!grain || length < 3) return;
    c.save();
    const spread = Math.min(length * .025, c.lineWidth * .98) * grain;
    c.globalAlpha *= .55 * grain;
    c.lineWidth *= .4;
    c.lineCap = 'round';
    c.beginPath();
    for (let pass = -1; pass <= 1; pass+=2) {
      for (let k=0; k<=18; k++) {
        const t = (k-.18)/17.64;
        const off = spread * (pass * .7 + Math.sin(k*1.43 + seed*3 + pass)*.23 + Math.sin(k*4.05 + seed)*.19);
        const px = x + dx*t - dy/length*off, py = y + dy*t + dx/length*off;
        if (!k || (k+seed+pass)%7 === 0) c.moveTo(px,py);
        else c.lineTo(px,py);
      }
    }
    c.stroke();
    c.restore();
  }
  // Clip against the caller's finished note path. Both SVG and video use the same strokes.
  function shade(c,x,y,rx,ry,color) {
    const grain = this.grain / 100;
    if (!grain || Math.min(rx,ry) < 2) return;
    c.save();
    c.clip();
    c.globalAlpha *= .26 * grain;
    c.strokeStyle = contrast(color);
    c.lineWidth = Math.max(.36, Math.min(rx,ry)*.085);
    c.beginPath();
    for (let i=-12;i<=12;i++) {
      const t = (i + .28*Math.sin(i*4.38)) / 8;
      c.moveTo(x-rx*1.25, y+ry*(t+.60));
      c.lineTo(x+rx*(i%4 ? 1.25 : .38), y+ry*(t-.6 + .1*Math.cos(i)));
    }
    c.stroke();
    c.restore();
  }
  function point(c,x,y,r,hit,harmonic,played,secondary) {
    const color = hit ? this.hit : this.note;
    const grain = this.grain / 100;
    c.save();
    c.beginPath();
    for (let k=0;k<36;k++) {
      const a=k*Math.PI/18;
      const radius=r*(1+grain*(.026*Math.cos(3*a)+.031*Math.sin(7*a)+.016*Math.cos(13*a)));
      const px=x+Math.cos(a)*radius, py=y+Math.sin(a)*radius;
      if (!k) c.moveTo(px,py); else c.lineTo(px,py);
    }
    c.closePath();
    c.lineWidth = r * (hit ? .19 : .14);
    c.strokeStyle = color;
    c.fillStyle = !hit || harmonic ? contrast(color) : color;
    c.save();
    c.globalAlpha *= hit ? 1 : played ? .76 : .93;
    c.fill();
    c.restore();
    if (harmonic) c.setLineDash([r*.42,r*.23]);
    c.stroke();
    this.shade(c,x,y,r,r,c.fillStyle);
    if (hit || secondary) {
      c.lineWidth = r * .095;
      c.beginPath(); c.arc(x,y,r*1.27,secondary ? Math.PI*.8 : 0,secondary ? Math.PI*1.85 : 2*Math.PI); c.stroke();
    }
    c.restore();
    return hit && !harmonic ? contrast(color) : color;
  }
  function colorControl(key,label,value) {
    return `<label class="osf-ink-picker"><i style="background:${value}" aria-hidden="true"></i>${label}
      <input type="color" aria-label="${label}颜色" data-ink-field="${key}" value="${value}" maxlength="7" spellcheck="false"></label>`;
  }
  function controls(score) {
    const v = read(score);
    const bg = getPalette().bg;
    const lowContrast = active(score) && !state.stageVideoBackdrop && fitToPaper({...v}, bg);
    return `<div class="osf-ink-tools">
      <div class="osf-ink-presets">${Object.entries(presets).map(([id,[name,color]])=>{
        const line = id==='custom' ? read({stageInk:{...score.stageInk,mode:'custom'}}).line : color;
        const sample = line ? `<svg viewBox="0 0 44 15" aria-hidden="true" style="background:${contrast(line)==='#ffffff'?'#efeee9':'#34363b'};color:${line}"><path d="M5 10Q16 5 39 5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.4"/>${presets[id][4] ? '<path d="M3 9L19 5 34 5M6 12L27 7 41 6" stroke="currentColor" opacity=".75" fill="none"/>' : ''}</svg>` : '<svg viewBox="0 0 44 15" aria-hidden="true"><circle fill="#2781d4" cx="11" cy="8" r="5"/><circle fill="#32a68b" cx="22" cy="8" r="5"/><circle fill="#ed9f3b" cx="33" cy="8" r="5"/></svg>';
        return `<button type="button" data-ink-mode="${id}" aria-pressed="${id===v.mode}">${sample}${name}</button>`;
      }).join('')}</div>
      <div class="osf-ink-edit">${colors.map(([key,label])=>colorControl(key,label,v[key])).join('')}
      <label class="osf-ink-grain">笔触<input type="range" min="0" max="100" value="${v.grain}" data-ink-field="grain"><output>${v.grain}%</output></label></div>
      ${lowContrast ? '<div class="osf-dl-chip-row"><span>已按底色调整笔迹明暗</span><button type="button" data-ink-transparent>换成透明底</button></div>' : ''}
      <p>${v.mode === 'original' ? '调色或拖动笔触即可自定。' : '选「原彩」恢复舞台配色。'}浅景用石墨，深景用白粉笔。</p>
    </div>`;
  }
  function bind(root,score,commit) {
    const transparent = root.querySelector('[data-ink-transparent]');
    if (transparent) transparent.onclick = () => {
      score.stageAppearance = {...score.stageAppearance,preset:'transparent',checkerTone:'auto'};
      WorkbenchShell.applyStagePreviewBackdrop('checker');
      commit();
    };
    const options = root.querySelectorAll('[data-ink-mode]');
    for (const button of options) button.onclick = () => {
      score.stageInk = {...score.stageInk,mode:button.dataset.inkMode};
      syncAdaptiveCheckerTone(score);
      commit();
    };
    for (const input of root.querySelectorAll('[data-ink-field]')) {
      const key = input.dataset.inkField;
      if (input.type === 'text') {
        input.closest('label').classList.add('is-hex');
        input.onfocus = () => input.select();
      }
      input.oninput = () => {
        const {mode,...custom} = read(score);
        if (key === 'grain') custom.grain = input.valueAsNumber;
        else {
          if (!/^#?[0-9a-f]{6}$/i.test(input.value)) return;
          custom[key] = '#' + input.value.slice(-6);
          input.parentElement.querySelector('i').style.background = custom[key];
        }
        score.stageInk = {mode:'custom',custom};
        for (const button of options) button.setAttribute('aria-pressed',button.dataset.inkMode==='custom');
        if (key==='grain') input.nextElementSibling.textContent = `${custom.grain}%`;
        syncAdaptiveCheckerTone(score);
        syncTransportUI();
      };
      input.onchange = () => {
        if (input.type === 'text' && !/^#?[0-9a-f]{6}$/i.test(input.value)) {
          input.value = read(score)[key];
          showToast('请输入六位色号，例如 #695442');
          return;
        }
        commit();
      };
    }
  }
  function tint(score,color) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return;
    score.stageInk = {mode:'custom', custom:{line:color, note:color, hit:color, grain:read(score).grain}};
  }
  function original(score) {
    if (!active(score)) return;
    score.stageInk.mode = 'original';
    syncAdaptiveCheckerTone(score);
  }
  return {active,read,palette,controls,bind,original,tint,label:score=>presets[read(score).mode][0]};
})();
