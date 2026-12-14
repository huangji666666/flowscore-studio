;(function (runtime) {
  'use strict';
  const { React, ReactDOM } = runtime;
  const h = React.createElement;
  const material = { type: 'clear', refraction: 44, spring: 30.42 };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const lightDevice = navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2;
  const mounts = new WeakMap();
  const storageKey = 'osf:surface';
  let choice = lightDevice ? 'static' : 'liquid';
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'liquid' || saved === 'static') choice = saved;
  } catch {}
  function selectMaterial(next) {
    if (next !== 'liquid' && next !== 'static') return;
    choice = next;
    try { localStorage.setItem(storageKey, choice); } catch {}
    window.dispatchEvent(new Event('osf:material'));
  }
  const paths = {
    import: 'M12 15V3m-5 5 5-5 5 5M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6',
    new: 'M12 4v16M4 12h16',
    library: 'M4 4v16m4-16v16m4-16v16m4-15 4 14',
  };
  function icon(name) {
    return h('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2,
      strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, h('path', { d: paths[name] }));
  }

  const vertex = `#version 300 es
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position = vec4(p * 2.0 - 1.0, 0., 1.);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    uniform sampler2D uArt;
    uniform vec2 uSize, uPixel;
    uniform vec4 uBox;
    uniform vec3 uDrop;
    uniform float uPeriod, uPhase, uRefraction, uTab;
    out vec4 color;

    float roundedBox(vec2 p, vec2 halfSize, float r) {
      vec2 q = abs(p) - halfSize + r;
      return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
    }
    float field(vec2 p) {
      float radius = min(uBox.z, uBox.w);
      float body = roundedBox(p - uBox.xy, uBox.zw, radius);
      float drop = length(p - uDrop.xy) - uDrop.z;
      return min(body, drop);
    }
    vec2 uv(vec2 p) { return vec2(p.x + uPhase, p.y) / vec2(uPeriod, uSize.y); }
    void main() {
      vec2 p = gl_FragCoord.xy * uPixel;
      p.y = uSize.y - p.y;
      float d = field(p);
      if (d > 9.) { color = vec4(0.); return; }
      float aa = max(.45 * max(uPixel.x,uPixel.y), .32);
      float cover = 1. - smoothstep(-aa, aa, d);
      float shadow = .23 * exp(-.43 * max(field(p - vec2(0., 2.)), 0.));
      vec3 ink = mix(vec3(.035,.075,.15), vec3(.04,.28,.69), uTab);
      if (cover == 0.) { color = vec4(ink, shadow); return; }

      // Keep each lens independent, with its own rim and optical center.
      vec2 e = vec2(.35, 0.);
      vec2 grad = vec2(field(p+e.xy)-field(p-e.xy), field(p+e.yx)-field(p-e.yx));
      vec2 normal = grad / max(length(grad), .0001);
      float bevel = min(16., uBox.w * .52);
      float slope = clamp(1. + d / bevel, 0., 1.);
      vec3 N = vec3(normal * slope, sqrt(max(0., 1. - slope*slope)));
      vec3 ray = refract(vec3(0., 0., -1.), N, 1. / 1.46);
      float depth = uRefraction * min(1., uBox.w / 34.);
      vec2 shift = depth * ray.xy / max(-ray.z, .1);
      vec2 center = length(p-uDrop.xy) < uDrop.z ? uDrop.xy : uBox.xy;
      vec2 sampleAt = p + shift + (center-p) * vec2(.035,.105) * (1. - slope);
      vec2 prism = normal * slope*slope * depth * .083;
      vec3 glass = vec3(texture(uArt, uv(sampleAt+prism)).r,
                        texture(uArt, uv(sampleAt)).g,
                        texture(uArt, uv(sampleAt-prism)).b);
      float fresnel = .035 + .965 * pow(1. - N.z, 5.);
      float highlight = dot(normal, vec2(-.54,-.84));
      float rim = 1. - smoothstep(.42, 1.65, abs(d));
      glass = mix(glass, vec3(.45,.76,1.), uTab * .22);
      glass = mix(glass, ink, .28*rim*max(-highlight,0.));
      glass = mix(glass, vec3(1.), clamp(fresnel + rim*(.56+.36*highlight) + .26*slope*max(highlight,0.), 0., 1.));
      float alpha = mix(shadow, 1., cover);
      color = vec4(mix(ink, glass, cover / alpha), alpha);
    }`;

  function createLens(canvas, width, height, scale) {
    // A fixed backing store avoids losing the composited WebGL layer on WebKit rotation.
    // The CSS size, optical coordinates and input texture still follow the host.
    canvas.width = Math.round(Math.max(width, 420) * scale);
    canvas.height = Math.round(height * scale);
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false,
      depth: false, stencil: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getAttachedShaders(program).map(s => gl.getShaderInfoLog(s)).join('\n');
      const error = new Error(log || gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      throw error;
    }
    gl.useProgram(program);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const location = name => gl.getUniformLocation(program, name);
    const box = location('uBox'), drop = location('uDrop'), scroll = location('uPhase');
    gl.uniform1f(location('uRefraction'), material.refraction);
    gl.uniform1f(location('uTab'), 1);
    return {
      resize(tile, width, height, period) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(location('uSize'), width, height);
        gl.uniform2f(location('uPixel'), width/canvas.width, height/canvas.height);
        gl.uniform1f(location('uPeriod'), period);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tile);
      },
      draw({ x, y, w, r, cx, cr }, phase) {
        gl.uniform4f(box, x+w/2, y, w/2, r);
        gl.uniform3f(drop, cx, y, cr);
        gl.uniform1f(scroll, phase);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      destroy(releaseContext = false) {
        gl.deleteTexture(texture);
        gl.useProgram(null);
        gl.deleteProgram(program);
        if (releaseContext) gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    };
  }

  // Paint once per size. The visible strip and GL texture use exactly these pixels.
  function makeArt(period, height, scale, dark) {
    const tile = document.createElement('canvas');
    tile.width = Math.round(period * scale);
    tile.height = Math.round(height * scale);
    const ctx = tile.getContext('2d');
    ctx.scale(tile.width/period, tile.height/height);
    {
      const wash = ctx.createLinearGradient(0, height, period, 0);
      const palette = dark ? ['#172334','#214268','#233456','#173746','#172334'] : ['#f1f6ff','#c9e7ff','#e2edff','#ccf5f6','#f1f6ff'];
      palette.forEach((c,i) => wash.addColorStop(i/4, c));
      ctx.fillStyle = wash;
      ctx.fillRect(0,0,period,height);
      for (let i=0; i<5; i++) {
        ctx.lineWidth = i === 0 ? 2.5 : 1;
        ctx.strokeStyle = dark ? 'rgba(164,211,255,.18)' : 'rgba(255,255,255,.72)';
        ctx.beginPath();
        for (let x=0; x<=period; x++) {
          const t = x/period*2*Math.PI;
          ctx.lineTo(x, height*.36 + i*4 + 20*Math.sin(2*t+i*.16) + 8*Math.sin(3*t));
        }
        ctx.stroke();
      }
    }
    return tile;
  }

  function attachSurface(root, { count, index, navigation }) {
    const canvas = root.querySelector(navigation ? '.osfg-nav-lens' : '.osfg-lens');
    const strips = [...root.querySelectorAll('.osfg-art')];
    const view = canvas.parentElement;
    let width, height, period, lens, reason, frame, previous;
    let visible = true, dirty = true;
    let position = index, target = index, velocity = 0;

    function updateStatus() {
      root.dataset.renderer = reason ? 'css' : 'webgl2';
      root.dataset.reason = reason || '';
      root.dataset.motion = reason ? 'static' : !visible || document.hidden ? 'hidden' :
        target === position ? 'idle' : 'spring';
      if (navigation) navigation.status(reason);
    }
    function geometry() {
      const y = height/2;
      if (navigation) return navigation.shape(position);
      const cell = width/count;
      const inset = Math.min(43, cell*.374);
      const left = Math.max(0, Math.min(count-1,position))*cell;
      const cr = Math.min(17, inset*.41);
      const cx = left + inset/2;
      const x = cx + cr + 6;
      return { x, y, w: left+cell-x-3, r: 20, cx, cr };
    }
    function render() {
      if (!lens) return;
      const shape = geometry();
      lens.draw(shape, 0);
      dirty = false;
    }
    function tick(now) {
      frame = 0;
      const dt = previous ? Math.min(.05, (now-previous)/1000) : 0;
      previous = now;
      {
        // Analytic damped spring keeps velocity continuous on fast reversals.
        const omega = material.spring, damping = .74 * omega;
        const f = Math.sqrt(omega*omega - damping*damping);
        const a = position-target, b = (velocity + damping*a)/f;
        const decay = Math.exp(-damping*dt), c = Math.cos(f*dt), s = Math.sin(f*dt);
        position = target + decay*(a*c+b*s);
        velocity = decay*(velocity*c - (damping*b + a*f)*s);
        if (Math.abs(position-target) < .0005 && Math.abs(velocity) < .015) {
          position = target;
          velocity = 0;
          updateStatus();
        }
      }
      render();
      if (velocity || position !== target) frame = requestAnimationFrame(tick);
    }
    function schedule() {
      cancelAnimationFrame(frame);
      previous = 0;
      if (reason || !visible || document.hidden) {
        position = target;
        velocity = 0;
        dirty = true;
      }
      updateStatus();
      if (!width || !height || !visible || document.hidden) return;
      if (lens && (position !== target || velocity)) frame = requestAnimationFrame(tick);
      else if (dirty && lens) {
        // WebKit can present the previous frame after a layout change.
        frame = requestAnimationFrame(() => {
          render();
          frame = requestAnimationFrame(render);
        });
      } else if (dirty) render();
    }
    function layout() {
      width = view.clientWidth;
      height = view.clientHeight;
      if (!width || !height) return schedule();
      period = width;
      const dark = ['dark','obsidian'].includes(document.documentElement.dataset.uiTheme);
      const scale = Math.min(devicePixelRatio || 1, 2);
      const tile = makeArt(period, height, scale, dark);
      for (const strip of strips) {
        strip.width = tile.width;
        strip.height = tile.height;
        strip.getContext('2d').drawImage(tile, 0, 0);
      }
      if (!reason && !lens) {
        try {
          lens = createLens(canvas, width, height, scale);
          if (!lens) reason = 'unavailable';
        } catch (error) {
          reason = 'shader';
          console.warn('LiquidGlass', error);
        }
      }
      if (lens && navigation) {
        navigation.paintControls(lens, canvas, dark);
        canvas.width = Math.ceil(width*scale);
        canvas.height = Math.ceil(height*scale);
      }
      lens?.resize(tile, width, height, period);
      dirty = true;
      schedule();
    }
    function configure() {
      reason = choice === 'static' ? 'static' : reduced.matches ? 'reduced' : '';
      if (reason) {
        lens?.destroy();
        lens = null;
      }
      layout();
    }
    function lost(event) {
      event.preventDefault();
      lens = null;
      reason = 'lost';
      schedule();
    }
    const resize = new ResizeObserver(() => {
      if (width !== view.clientWidth || height !== view.clientHeight) layout();
    });
    const watchTheme = new MutationObserver(layout);
    const visibility = new IntersectionObserver(([entry]) => {
      if (visible === entry.isIntersecting) return;
      visible = entry.isIntersecting;
      dirty = true;
      schedule();
    });
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', configure);
    reduced.addEventListener('change', configure);
    window.addEventListener('osf:material', configure);
    document.addEventListener('visibilitychange', schedule);
    resize.observe(view);
    visibility.observe(view);
    watchTheme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ui-theme'] });
    configure();
    return {
      layout,
      select(next) {
        if (target === next) return;
        target = next;
        schedule();
      },
      destroy() {
        cancelAnimationFrame(frame);
        resize.disconnect();
        visibility.disconnect();
        watchTheme.disconnect();
        reduced.removeEventListener('change', configure);
        window.removeEventListener('osf:material', configure);
        document.removeEventListener('visibilitychange', schedule);
        canvas.removeEventListener('webglcontextlost', lost);
        canvas.removeEventListener('webglcontextrestored', configure);
        lens?.destroy(true);
      }
    };
  }

  function layers() {
    return h(React.Fragment, null,
      h('canvas', { className: 'osfg-art', 'aria-hidden': true }),
      h('canvas', { className: 'osfg-lens', 'aria-hidden': true }));
  }
  function Tabs({ items, active, change }) {
    const el = React.useRef(null), surface = React.useRef(null);
    const index = items.findIndex(item => item.id === active);
    React.useLayoutEffect(() => {
      surface.current = attachSurface(el.current, { count: items.length, index });
      return () => surface.current.destroy();
    }, []);
    React.useLayoutEffect(() => surface.current.select(index), [index]);
    function navigate(event) {
      const next = { ArrowRight: (index+1)%items.length, ArrowLeft: (index+items.length-1)%items.length,
        Home: 0, End: items.length-1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      el.current.querySelectorAll('button')[next].focus();
      change(items[next].id);
    }
    return h('div', { className: 'osfg-tabs', ref: el, role: 'tablist', 'aria-label': '乐谱工作区',
      'data-material': material.type, 'data-refraction': material.refraction, 'data-spring': material.spring,
      onKeyDown: navigate }, layers(),
      items.map(({ id, label }, i) => h('button', { type: 'button', role: 'tab', key: id,
        'aria-selected': index === i, tabIndex: index === i ? 0 : -1, 'data-id': id, onClick: () => change(id) },
        h('span', { className: 'osfg-icon' }, icon(['import','new','library'][i])), h('span', null, label))));
  }
  function mountTabs(host, { items, active, onChange }) {
    mounts.get(host)?.destroy();
    const root = ReactDOM.createRoot(host);
    if (!items.some(item => item.id === active)) active = items[0].id;
    function render() {
      ReactDOM.flushSync(() => root.render(h(Tabs, { items, active, change(id) {
        if (active === id) return;
        api.setActive(id);
        onChange(id);
      } })));
    }
    const api = {
      setActive(id) {
        if (mounts.get(host) !== api || active === id || !items.some(item => item.id === id)) return;
        active = id;
        render();
      },
      destroy() {
        if (mounts.get(host) !== api) return;
        mounts.delete(host);
        root.unmount();
      }
    };
    mounts.set(host, api);
    render();
    return api;
  }

  const reasons = { static: 'CSS 磨砂玻璃', reduced: '已启用减少动态效果', device: '设备性能受限', unavailable: 'WebGL2 不可用',
    shader: '着色器初始化失败', lost: '图形上下文已丢失' };
  // A single travelling lens gives pointer and touch feedback even on controls
  // rebuilt by the inspector. Its idle state is the cached material below.
  function bindControlLens() {
    const canvas = document.createElement('canvas');
    canvas.className = 'osfg-touch';
    canvas.setAttribute('aria-hidden','true');
    let frame, lens, failed = false;
    function stop() {
      cancelAnimationFrame(frame);
      canvas.remove();
    }
    function disable() {
      stop();
      lens?.destroy();
      lens = null;
    }
    function pulse(event) {
      if (failed || document.documentElement.dataset.glass !== 'webgl2') return;
      const button = event.target.closest?.('button,.osf-win-drag-bar');
      if (!button || button.disabled || button.contains(event.relatedTarget)) return;
      const host = button.closest('.osf-dl-element-box,.osf-appmode-group,.osf-frel-pill') || button;
      const style = getComputedStyle(host);
      if (!style.getPropertyValue('--osfg-skin') || host.closest('.osfg-tabs')) return;
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      stop();
      const scale = Math.min(devicePixelRatio || 1, 2);
      if (!lens) {
        try { lens = createLens(canvas,w,h,scale); }
        catch (error) { console.warn('Control lens',error); }
        if (!lens) { failed = true; return; }
      }
      canvas.width = Math.ceil(w*scale);
      canvas.height = Math.ceil(h*scale);
      const dark = document.documentElement.dataset.uiScheme === 'dark';
      lens.resize(makeArt(w,h,scale,dark),w,h,w);
      const rect = host.getBoundingClientRect();
      const direction = event.clientX < rect.left + rect.width/2 ? -1 : 1;
      host.append(canvas);
      const start = performance.now();
      function draw(now) {
        const t = Math.max(0,(now-start)/1000);
        if (t >= .36 || !canvas.isConnected || document.hidden) return stop();
        const shift = direction * Math.sin(t*material.spring) * Math.exp(-t*11);
        canvas.style.opacity = String(.58 * Math.min(1,t*38) * (1-t/.36));
        lens.draw({ x:0, y:h/2, w, r:h/2, cx:-100, cr:1 }, w*.36*shift);
        frame = requestAnimationFrame(draw);
      }
      frame = requestAnimationFrame(draw);
    }
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); stop(); lens = null; failed = true; });
    canvas.addEventListener('webglcontextrestored', () => { failed = false; });
    document.addEventListener('pointerover', event => { if (event.pointerType === 'mouse') pulse(event); });
    document.addEventListener('pointerdown', pulse, true);
    document.addEventListener('visibilitychange', stop);
    return disable;
  }
  // Both navigation layouts share one live lens. Small controls reuse its rendered
  // pixels at two aspect ratios, so a mixer repaint never allocates GL contexts.
  function mountWorkbench(desktop, mobile, menu) {
    const doc = document.documentElement;
    const view = document.createElement('div');
    view.className = 'osfg-nav';
    view.setAttribute('aria-hidden', 'true');
    view.innerHTML = '<canvas class="osfg-art"></canvas><canvas class="osfg-nav-lens"></canvas>';
    let surface, current, buttons, skinTheme;
    const disableFeedback = bindControlLens();
    function status(reason) {
      if (reason) disableFeedback();
      const actual = reason ? 'static' : 'webgl2';
      if (doc.dataset.glass !== actual) doc.dataset.glass = actual;
      for (const b of menu.querySelectorAll('[data-material-choice]')) {
        b.setAttribute('aria-pressed', String(b.dataset.materialChoice === choice));
      }
      const text = reason ? (reason === 'static' ? 'CSS 磨砂玻璃' : `${reasons[reason]}，已切换为 CSS 玻璃`) : 'WebGL2 液态玻璃已启用';
      const label = menu.querySelector('[data-material-status]');
      if (label.textContent !== text) label.textContent = text;
    }
    function paintControls(lens, canvas, dark) {
      if (skinTheme === dark) return;
      for (const [name,w] of [['pill',114],['round',42]]) {
        canvas.width = w*2;
        canvas.height = 84;
        lens.resize(makeArt(w,42,2,dark), w,42,w);
        lens.draw({ x:0, y:21, w, r:21, cx:-100, cr:1 },0);
        doc.style.setProperty(`--osfg-${name}`, `url("${canvas.toDataURL()}")`);
      }
      skinTheme = dark;
    }
    function shape(value) {
      const pos = Math.max(0, Math.min(buttons.length-1, value));
      const a = buttons[Math.floor(pos)], b = buttons[Math.ceil(pos)];
      const lerp = key => a[key] + (b[key]-a[key])*(pos%1);
      return { x:lerp('x'), y:lerp('y'), w:lerp('w'), r:lerp('r'), cx:-100, cr:1 };
    }
    function sync() {
      const nav = mobile.offsetWidth ? mobile : desktop;
      if (!nav.offsetWidth || !nav.offsetHeight) return;
      const items = [...nav.querySelectorAll('button')];
      const active = Math.max(0, items.findIndex(b=>b.matches('[aria-pressed=true],[aria-current=page]')));
      const changed = current !== nav;
      if (changed) {
        current = nav;
        nav.prepend(view);
      }
      buttons = items.map(b=>({ x:b.offsetLeft, y:b.offsetTop+b.offsetHeight/2, w:b.offsetWidth, r:b.offsetHeight/2 }));
      if (!surface) surface = attachSurface(view, { index:active, navigation:{ shape, status, paintControls } });
      else {
        if (changed) surface.layout();
        surface.select(active);
      }
    }
    const resize = new ResizeObserver(sync);
    const active = new MutationObserver(sync);
    for (const el of [desktop,mobile]) {
      resize.observe(el);
      active.observe(el,{subtree:true,attributes:true,attributeFilter:['aria-current','aria-pressed']});
    }
    menu.addEventListener('click', e => {
      const next = e.target.closest('[data-material-choice]');
      if (next) selectMaterial(next.dataset.materialChoice);
    });
    sync();
  }
  window.LiquidGlass = { mountTabs, mountWorkbench, selectMaterial };
})(osfLiquidGlassRuntime);
