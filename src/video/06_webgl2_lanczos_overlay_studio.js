    // 15. LAZY-CACHED WEBGL2 4K SUPERSAMPLING ENGINE (scale=lanczos vs zscale + Dither)
    let glSupersampler = null;
    let vidRafId = null;
    let isVidPlaying = false;
    let scoreOverlayCanvas = null;
    let vidCropScratch = null;
    let vidGradeScratch = null;

    const STUDIO_COLOR_PRESETS = {
     none: { label: '原片', exposure: 0, temperature: 0, tint: 0, brightness: 100, contrast: 100, saturate: 100 },
     film_warm: { label: '胶片暖调', exposure: 0.12, temperature: 16, tint: 3, brightness: 102, contrast: 108, saturate: 112 },
     clean_jp: { label: '清透日系', exposure: 0.25, temperature: -10, tint: -2, brightness: 106, contrast: 96, saturate: 94 },
     stage_punch: { label: '舞台高对比', exposure: 0.05, temperature: -4, tint: 2, brightness: 100, contrast: 120, saturate: 118 },
     dark_gold: { label: '柔光黑金', exposure: -0.18, temperature: 14, tint: -4, brightness: 94, contrast: 114, saturate: 88 }
    };

    function parseCubeLut(text) {
     if (typeof text !== 'string' || !text.trim()) throw new Error('LUT 文件内容为空');
     const lines = text.split(/\r?\n/);
     let size = 0;
     let title = 'Custom LUT';
     let domainMin = [0, 0, 0];
     let domainMax = [1, 1, 1];
     const vals = [];
     for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      if (line.startsWith('TITLE')) {
       title = line.replace(/^TITLE\s+/, '').replace(/^"|"$/g, '') || title;
       continue;
      }
      if (line.startsWith('LUT_3D_SIZE')) {
       size = parseInt(line.split(/\s+/)[1], 10) || 0;
       continue;
      }
      if (line.startsWith('DOMAIN_MIN')) {
       const p = line.split(/\s+/).slice(1).map(Number);
       if (p.length >= 3 && p.every(Number.isFinite)) domainMin = p.slice(0, 3);
       continue;
      }
      if (line.startsWith('DOMAIN_MAX')) {
       const p = line.split(/\s+/).slice(1).map(Number);
       if (p.length >= 3 && p.every(Number.isFinite)) domainMax = p.slice(0, 3);
       continue;
      }
      const parts = line.split(/\s+/);
      if (parts.length >= 3) {
       const r = Number(parts[0]), g = Number(parts[1]), b = Number(parts[2]);
       if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        vals.push(r, g, b);
       }
      }
     }
     if (size < 2 || size > 65) throw new Error('仅支持标准 3D .cube LUT (尺寸 2..65)');
     const expected = size * size * size * 3;
     if (vals.length < expected) throw new Error(`LUT 采样点不足 (${Math.floor(vals.length / 3)}/${size * size * size})`);
     return { title, size, domainMin, domainMax, data: new Float32Array(vals.slice(0, expected)) };
    }

    function sampleCubeLut(lut, r, g, b) {
     const s = lut.size;
     const dMin = lut.domainMin || [0, 0, 0];
     const dMax = lut.domainMax || [1, 1, 1];
     const rn = Math.max(0, Math.min(1, (r - dMin[0]) / Math.max(1e-5, dMax[0] - dMin[0]))) * (s - 1);
     const gn = Math.max(0, Math.min(1, (g - dMin[1]) / Math.max(1e-5, dMax[1] - dMin[1]))) * (s - 1);
     const bn = Math.max(0, Math.min(1, (b - dMin[2]) / Math.max(1e-5, dMax[2] - dMin[2]))) * (s - 1);
     const r0 = Math.floor(rn), g0 = Math.floor(gn), b0 = Math.floor(bn);
     const r1 = Math.min(s - 1, r0 + 1), g1 = Math.min(s - 1, g0 + 1), b1 = Math.min(s - 1, b0 + 1);
     const fr = rn - r0, fg = gn - g0, fb = bn - b0;
     const D = lut.data;
     const idx = (ri, gi, bi) => ((bi * s + gi) * s + ri) * 3;
     const out = [0, 0, 0];
     const c000 = idx(r0, g0, b0), c100 = idx(r1, g0, b0), c010 = idx(r0, g1, b0), c110 = idx(r1, g1, b0);
     const c001 = idx(r0, g0, b1), c101 = idx(r1, g0, b1), c011 = idx(r0, g1, b1), c111 = idx(r1, g1, b1);
     for (let k = 0; k < 3; k++) {
      const x00 = D[c000 + k] * (1 - fr) + D[c100 + k] * fr;
      const x10 = D[c010 + k] * (1 - fr) + D[c110 + k] * fr;
      const x01 = D[c001 + k] * (1 - fr) + D[c101 + k] * fr;
      const x11 = D[c011 + k] * (1 - fr) + D[c111 + k] * fr;
      const y0 = x00 * (1 - fg) + x10 * fg;
      const y1 = x01 * (1 - fg) + x11 * fg;
      out[k] = y0 * (1 - fb) + y1 * fb;
     }
     return out;
    }

    function applyColorGradeAndLutCanvas(srcCanvas, w, h, va) {
     const expStops = Math.max(-2, Math.min(2, Number(va?.exposure || 0)));
     const temp = Math.max(-50, Math.min(50, Number(va?.temperature || 0)));
     const tint = Math.max(-50, Math.min(50, Number(va?.tint || 0)));
     const lut = state?._activeCubeLut || null;
     const lutMix = Math.max(0, Math.min(1, Number(va?.lutIntensity ?? 0.85)));
     if (Math.abs(expStops) < 0.01 && Math.abs(temp) < 0.5 && Math.abs(tint) < 0.5 && !(lut && lutMix > 0.01)) {
      return srcCanvas;
     }
     if (!vidGradeScratch) vidGradeScratch = document.createElement('canvas');
     const gw = Math.max(2, Math.min(1280, Math.round(w)));
     const gh = Math.max(2, Math.min(720, Math.round(h)));
     if (vidGradeScratch.width !== gw || vidGradeScratch.height !== gh) {
      vidGradeScratch.width = gw;
      vidGradeScratch.height = gh;
     }
     const gctx = vidGradeScratch.getContext('2d', { willReadFrequently: true });
     gctx.clearRect(0, 0, gw, gh);
     gctx.drawImage(srcCanvas, 0, 0, gw, gh);
     try {
      const img = gctx.getImageData(0, 0, gw, gh);
      const d = img.data;
      const expGain = Math.pow(2, expStops);
      const rMul = expGain * (1 + temp * 0.0042 + tint * 0.0014);
      const gMul = expGain * (1 - tint * 0.0036);
      const bMul = expGain * (1 - temp * 0.0042 + tint * 0.0014);
      for (let i = 0; i < d.length; i += 4) {
       let r = Math.max(0, Math.min(1, (d[i] / 255) * rMul));
       let g = Math.max(0, Math.min(1, (d[i + 1] / 255) * gMul));
       let b = Math.max(0, Math.min(1, (d[i + 2] / 255) * bMul));
       if (lut && lutMix > 0.01) {
        const sampled = sampleCubeLut(lut, r, g, b);
        r = r * (1 - lutMix) + sampled[0] * lutMix;
        g = g * (1 - lutMix) + sampled[1] * lutMix;
        b = b * (1 - lutMix) + sampled[2] * lutMix;
       }
       d[i] = Math.max(0, Math.min(255, Math.round(r * 255)));
       d[i + 1] = Math.max(0, Math.min(255, Math.round(g * 255)));
       d[i + 2] = Math.max(0, Math.min(255, Math.round(b * 255)));
      }
      gctx.putImageData(img, 0, 0);
      return vidGradeScratch;
     } catch (_) {
      return srcCanvas;
     }
    }

    if (typeof window !== 'undefined') {
     window.StudioColorGrade = {
      STUDIO_COLOR_PRESETS,
      parseCubeLut,
      sampleCubeLut,
      setActiveCubeLut(lutObj) {
       if (typeof state !== 'undefined') state._activeCubeLut = lutObj || null;
      },
      getActiveCubeLut() {
       return typeof state !== 'undefined' ? (state._activeCubeLut || null) : null;
      }
     };
    }
    function createWebGL2Supersampler() {
     const cnv = document.createElement('canvas');
     const gl = cnv.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: false });
     if (!gl) return null;
     const floatExt = gl.getExtension('EXT_color_buffer_float');
     gl.getExtension('OES_texture_float_linear');
     const vsSrc = `#version 300 es
      in vec2 aPos;
      out vec2 vUv;
      void main() {
       vUv = aPos * 0.5 + 0.5;
       gl_Position = vec4(aPos, 0.0, 1.0);
      }`;
     const fsSrc = `#version 300 es
      precision highp float;
      in vec2 vUv;
      uniform sampler2D uTex;
      uniform vec2 uStep;      // (1/srcW, 0) for pass 1, (0, 1/srcH) for pass 2
      uniform int uLinearMode; // 0 = standard scale=lanczos, 1 = zscale linear-light EOTF/OETF
      uniform int uPassIndex;  // 0 = horizontal pass, 1 = vertical output pass
      uniform float uSeed;
      out vec4 fragColor;
      const float PI = 3.141592653589793;
      vec3 toLinear709(vec3 c) {
       bvec3 cutoff = lessThanEqual(c, vec3(0.081));
       vec3 lo = c / 4.5;
       vec3 hi = pow((c + 0.099) / 1.099, vec3(1.0 / 0.45));
       return mix(hi, lo, cutoff);
      }
      vec3 fromLinear709(vec3 l) {
       l = max(l, vec3(0.0));
       bvec3 cutoff = lessThanEqual(l, vec3(0.018));
       vec3 lo = l * 4.5;
       vec3 hi = 1.099 * pow(l, vec3(0.45)) - 0.099;
       return mix(hi, lo, cutoff);
      }
      float sinc(float x) {
       if (abs(x) < 1e-5) return 1.0;
       float px = PI * x;
       return sin(px) / px;
      }
      float lanczos3(float x) {
       float ax = abs(x);
       if (ax >= 3.0) return 0.0;
       return sinc(x) * sinc(x / 3.0);
      }
      float tpdfDither(vec2 co) {
       float r1 = fract(sin(dot(co + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
       float r2 = fract(sin(dot(co + uSeed + 1.37, vec2(39.3468, 11.135))) * 24634.6345);
       return (r1 - r2) / 255.0;
      }
      void main() {
       vec3 sum = vec3(0.0);
       float wSum = 0.0;
       for (int k = -3; k <= 3; k++) {
        float fk = float(k);
        float w = lanczos3(fk * 0.86);
        vec3 s = texture(uTex, clamp(vUv + uStep * fk, vec2(0.0005), vec2(0.9995))).rgb;
        if (uLinearMode == 1 && uPassIndex == 0) {
         s = toLinear709(s);
        }
        sum += s * w;
        wSum += w;
       }
       vec3 col = sum / max(1e-5, wSum);
       if (uLinearMode == 1 && uPassIndex == 1) {
        col = fromLinear709(col);
        col += vec3(tpdfDither(gl_FragCoord.xy));
       }
       fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }`;
     const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
      return sh;
     };
     const vs = compile(gl.VERTEX_SHADER, vsSrc);
     const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
     if (!vs || !fs) return null;
     const prog = gl.createProgram();
     gl.attachShader(prog, vs); gl.attachShader(prog, fs);
     gl.linkProgram(prog);
     if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
     const quadBuf = gl.createBuffer();
     gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
     gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
     const srcTex = gl.createTexture();
     const midTex = gl.createTexture();
     const fbo = gl.createFramebuffer();
     const setupTex = (t) => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
     };
     setupTex(srcTex);
     setupTex(midTex);
     let cachedMidW = 0, cachedMidH = 0, cachedLinear = -1;
     return {
      canvas: cnv,
      hasFloat16: Boolean(floatExt),
      renderSupersampled(sourceElem, srcW, srcH, dstW, dstH, useZscaleLinearDither) {
       if (cnv.width !== dstW || cnv.height !== dstH) {
        cnv.width = dstW; cnv.height = dstH;
       }
       gl.useProgram(prog);
       const posLoc = gl.getAttribLocation(prog, 'aPos');
       gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
       gl.enableVertexAttribArray(posLoc);
       gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
       gl.activeTexture(gl.TEXTURE0);
       gl.bindTexture(gl.TEXTURE_2D, srcTex);
       gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
       gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceElem);
       const linFlag = useZscaleLinearDither ? 1 : 0;
       if (cachedMidW !== dstW || cachedMidH !== srcH || cachedLinear !== linFlag) {
        gl.bindTexture(gl.TEXTURE_2D, midTex);
        const internalFmt = (useZscaleLinearDither && floatExt) ? gl.RGBA16F : gl.RGBA8;
        const typeFmt = (useZscaleLinearDither && floatExt) ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
        gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, dstW, srcH, 0, gl.RGBA, typeFmt, null);
        cachedMidW = dstW; cachedMidH = srcH; cachedLinear = linFlag;
       }
       gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
       gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, midTex, 0);
       gl.viewport(0, 0, dstW, srcH);
       gl.bindTexture(gl.TEXTURE_2D, srcTex);
       gl.uniform1i(gl.getUniformLocation(prog, 'uTex'), 0);
       gl.uniform2f(gl.getUniformLocation(prog, 'uStep'), 1.0 / Math.max(1, srcW), 0.0);
       gl.uniform1i(gl.getUniformLocation(prog, 'uLinearMode'), linFlag);
       gl.uniform1i(gl.getUniformLocation(prog, 'uPassIndex'), 0);
       gl.uniform1f(gl.getUniformLocation(prog, 'uSeed'), 0.13);
       gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
       gl.bindFramebuffer(gl.FRAMEBUFFER, null);
       gl.viewport(0, 0, dstW, dstH);
       gl.bindTexture(gl.TEXTURE_2D, midTex);
       gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
       gl.uniform2f(gl.getUniformLocation(prog, 'uStep'), 0.0, 1.0 / Math.max(1, srcH));
       gl.uniform1i(gl.getUniformLocation(prog, 'uPassIndex'), 1);
       gl.uniform1f(gl.getUniformLocation(prog, 'uSeed'), (performance.now() % 1000) * 0.001);
       gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
       return cnv;
      }
     };
    }
    let synthetic4KCanvas = null;
    function getOrBuildSynthetic4KFrame(simTimeSec, targetAspect = 16 / 9) {
     const isPortrait = targetAspect < 0.95;
     const wantW = isPortrait ? Math.max(2, Math.round((64 * targetAspect) / 2) * 2) : 64;
     const wantH = isPortrait ? 64 : Math.max(2, Math.round((64 / Math.max(0.5, targetAspect)) / 2) * 2);
     if (!synthetic4KCanvas) synthetic4KCanvas = document.createElement('canvas');
     if (synthetic4KCanvas.width !== wantW || synthetic4KCanvas.height !== wantH) {
      synthetic4KCanvas.width = wantW;
      synthetic4KCanvas.height = wantH;
     }
     const sc = synthetic4KCanvas.getContext('2d');
     sc.fillStyle = '#000000';
     sc.fillRect(0, 0, synthetic4KCanvas.width, synthetic4KCanvas.height);
     return synthetic4KCanvas;
    }
    function getEffectiveVideoStudioAspect() {
     const mode = state.vidAspectMode || 'sync_stage';
     if (mode === 'native_vid' && state.vidElement && !state.vidUsingSynthetic4K && state.vidElement.videoWidth) {
      return state.vidElement.videoWidth / Math.max(1, state.vidElement.videoHeight);
     }
     if (mode === 'score_only') {
      if (typeof computeScoreOptimalAspect === 'function') {
       return computeScoreOptimalAspect(getActiveScore());
      }
      const box = state.vidOvBox || {};
      const wPct = Math.max(25, Math.min(100, Number(box.widthPct) || 96));
      const hPct = Math.max(14, Math.min(85, Number(box.heightPct) || 34));
      return Math.max(1.4, Math.min(5.2, (16 / 9) * (wPct / hPct) * 0.52));
     }
     if (mode === 'sync_stage') {
      return (state.ratioW || 16) / Math.max(0.1, state.ratioH || 9);
     }
     const parts = String(mode).split(':').map(Number);
     if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) return parts[0] / parts[1];
     return 16 / 9;
    }
    function applyVideoStudioAspectRatioSync(modeKey, renderNow = true) {
     state.vidAspectMode = modeKey || 'sync_stage';
     if (modeKey && modeKey !== 'sync_stage' && modeKey !== 'native_vid') {
      const parts = modeKey.split(':').map(Number);
      if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
       state.ratioKey = modeKey;
       state.ratioW = parts[0];
       state.ratioH = parts[1];
       document.querySelectorAll('.ratio-stage-pill').forEach(x => {
        x.className = x.dataset.ratio === modeKey
         ? 'ratio-stage-pill h-6 px-2 rounded-full bg-[#1D1D1F] text-white text-[10px] font-mono font-semibold apple-transition'
         : 'ratio-stage-pill h-6 px-2 rounded-full text-[#1D1D1F] hover:bg-black/[0.05] text-[10px] font-mono font-medium apple-transition';
       });
      }
     }
     const aspect = getEffectiveVideoStudioAspect();
     const compCnv = document.getElementById('videoCompositeCanvas');
     if (compCnv) {
      if (aspect < 1.0) {
       compCnv.width = 720;
       compCnv.height = Math.round((720 / aspect) / 2) * 2;
      } else {
       compCnv.height = 720;
       compCnv.width = Math.round((720 * aspect) / 2) * 2;
      }
     }
     document.querySelectorAll('.vid-aspect-btn').forEach((b) => {
      const on = b.dataset.vidaspect === state.vidAspectMode;
      const isTopPill = b.classList.contains('rounded-full');
      if (isTopPill) {
       b.className = on
        ? 'vid-aspect-btn h-6 px-2 rounded-full bg-[#0071E3] text-white text-[10px] font-semibold apple-transition'
        : 'vid-aspect-btn h-6 px-1.5 rounded-full text-[#1D1D1F] text-[10px] font-mono font-medium apple-transition';
      } else {
       b.className = on
        ? 'vid-aspect-btn py-1.5 rounded-lg bg-[#0071E3] text-white text-[10.5px] font-semibold'
        : 'vid-aspect-btn py-1.5 rounded-lg bg-white border border-black/[0.08] text-[#1D1D1F] text-[10.5px] font-medium';
      }
     });
     resizeVideoStudioStage();
     if (renderNow && state.videoStudioInitialized) {
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     }
    }
    function getVideoStudioTotalTimelineDuration() {
     const s = getActiveScore();
     if (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.getTotalTimelineDuration) {
      const engineDur = TimelineClipEngine.getTotalTimelineDuration(s);
      return Math.max(2, engineDur, state._userManuallyTrimmedOut ? (state.vidTrimOut || 0) : engineDur);
     }
     const scoreDur = Math.max(4, +getExactScoreDurationSec(s).toFixed(1));
     if (state.vidElement && !state.vidUsingSynthetic4K) {
      const rawVidDur = Math.max(1, +(state.vidElement.duration || 15).toFixed(2));
      return Math.max(rawVidDur, scoreDur, state.vidTrimOut || 0);
     }
     return Math.max(2, state.vidTrimOut || scoreDur);
    }
    function syncVideoStudioDurationToActiveScore(forceResetTrim = false) {
     const s = getActiveScore();
     if (!s) return;
     const fullScoreDur = Math.max(4, +getExactScoreDurationSec(s).toFixed(1));
     const engineTotal = (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.getTotalTimelineDuration)
      ? Math.max(4, +TimelineClipEngine.getTotalTimelineDuration(s).toFixed(2))
      : fullScoreDur;
     const vb = document.getElementById('vidBpmReadout');
     if (vb) vb.textContent = `${s.editBpm||s.bpm} BPM`;
     const badge = document.getElementById('vidFullScoreDurBadge');
     if (badge) badge.textContent = `整曲 ${fullScoreDur.toFixed(1)}s (${s.measures.length}小节)`;
     if (forceResetTrim) state._userManuallyTrimmedOut = false;
     const hasExternalVid = Boolean(state.vidElement && !state.vidUsingSynthetic4K);
     if (!hasExternalVid) {
      if (forceResetTrim || !state._userManuallyTrimmedOut) {
       state.vidTrimIn = 0;
       state.vidTrimOut = engineTotal;
      }
     } else if (forceResetTrim || !state._userManuallyTrimmedOut) {
      const vidDur = +(state.vidElement.duration || 15).toFixed(2);
      state.vidTrimOut = typeof TimelineClipEngine !== 'undefined'
       ? Math.max(engineTotal, TimelineClipEngine.getVideoTrackEnd(s))
       : Math.max(fullScoreDur, vidDur);
     }
     const durLbl = document.getElementById('vidDurTimeLabel');
     const outLbl = document.getElementById('trimOutReadout');
     const inLbl = document.getElementById('trimInReadout');
     const durInp = document.getElementById('vidCustomDurInput');
     if (durLbl) durLbl.textContent = `${state.vidTrimOut.toFixed(1)}s`;
     if (outLbl) outLbl.textContent = `${state.vidTrimOut.toFixed(1)}s`;
     if (inLbl) inLbl.textContent = `${state.vidTrimIn.toFixed(1)}s`;
     if (durInp && document.activeElement !== durInp) durInp.value = state.vidTrimOut.toFixed(1);
    }
    async function lazyInitVideoSupersampleStudio() {
     const s = getActiveScore();
     if (!state.videoStudioInitialized) {
      const statusTxt = document.getElementById('vidEngineStatusText');
      statusTxt.textContent = '正在初始化本地 WebGL2 超采着色器...';
      await new Promise(r => setTimeout(r, 35));
      glSupersampler = createWebGL2Supersampler();
      scoreOverlayCanvas = document.createElement('canvas');
      try {
       localStorage.setItem('openscoreflow_vid_shader_cached_v9', JSON.stringify({
        cachedAt: Date.now(),
        float16: Boolean(glSupersampler && glSupersampler.hasFloat16)
       }));
      } catch (_) {}
      state.videoStudioInitialized = true;
      state.vidUsingSynthetic4K = !state.vidElement;
      statusTxt.textContent = glSupersampler
       ? `WebGL2 超采已就绪 (${glSupersampler.hasFloat16 ? '16-bit线性光抖动' : '双通道Lanczos'})`
       : '本地硬件叠谱已就绪（0上传云端）';
     }
     syncVideoStudioDurationToActiveScore(false);
     applyVideoStudioAspectRatioSync(state.vidAspectMode || 'sync_stage', false);
     syncVideoOverlayControlsUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    }
    function getVideoStudioCurrentTime() {
     return state._synthVidTime || 0;
    }
    function renderVideoCompositeFrame(vidTimeSec, forceSupersample, outTargetCanvas = null) {
     const compCanvas = outTargetCanvas || document.getElementById('videoCompositeCanvas');
     if (!compCanvas) return;
     const cw = compCanvas.width, ch = compCanvas.height;
     const bg=clipBackground();
     const targetAspect = cw / Math.max(1, ch);
     const ctx = compCanvas.getContext('2d');
     const score = getActiveScore();
     const appearance = stagePalette(score);
     const inkBackdrop = bg === 'green' ? '#00ff00' : bg === 'black' ? '#000000'
      : bg === 'white' ? (outTargetCanvas ? '#ffffff' : appearance?.bg || '#ffffff') : null;
     const brush = score.stageInk ? StageInk.palette(score,{inkBackdrop}).brush : null;
     const vector = !outTargetCanvas ? new ScoreSvgContext(compCanvas, 'clip-live') : null;
     const foreground = vector || ctx;
     let srcElem = null, srcW = cw, srcH = ch;
     const hasRealVidEl = Boolean(state.vidElement && !state.vidUsingSynthetic4K);
     if (bg==='video' && hasRealVidEl && state.vidElement.readyState >= 2) {
      const frameRes = (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.resolveVideoFrameAt)
       ? TimelineClipEngine.resolveVideoFrameAt(score, vidTimeSec, state.vidElement.duration, Boolean(state.vidLoopBgToFullScore))
       : { active: true };
      if (frameRes.active) {
       srcElem = state.vidElement;
       srcW = state.vidElement.videoWidth || 1920;
       srcH = state.vidElement.videoHeight || 1080;
      }
     }
     const shouldSupersample = state.vidSupersampleAlgo !== 'bypass' && glSupersampler &&
      (forceSupersample || state.vidSuperTiming === 'realtime');
     const va = (state.vidOvBox && state.vidOvBox.vidAdjust) || {};
     const vaBright = Math.max(50, Math.min(160, Number(va.brightness ?? 100)));
     const vaContrast = Math.max(50, Math.min(170, Number(va.contrast ?? 100)));
     const vaSat = Math.max(0, Math.min(200, Number(va.saturate ?? 100)));
     const cropL = Math.max(0, Math.min(35, Number(va.cropLeft || 0))) / 100;
     const cropR = Math.max(0, Math.min(35, Number(va.cropRight || 0))) / 100;
     const cropT = Math.max(0, Math.min(35, Number(va.cropTop || 0))) / 100;
     const cropB = Math.max(0, Math.min(35, Number(va.cropBottom || 0))) / 100;
     const hasVidCrop = cropL > 0.001 || cropR > 0.001 || cropT > 0.001 || cropB > 0.001;
     const hasVidFilter = Math.abs(vaBright - 100) > 0.5 || Math.abs(vaContrast - 100) > 0.5 || Math.abs(vaSat - 100) > 0.5;
     const vidFilterCss = hasVidFilter ? `brightness(${vaBright}%) contrast(${vaContrast}%) saturate(${vaSat}%)` : 'none';
     const vidFitMode = va.fitMode === 'cover' ? 'cover' : 'contain';
     ctx.save();
     const prevTheme = state.theme;
     const prevCam = state.cameraMode;
     const prevRenderSrc = state.renderSource;
     const prevFret = state.showFretboard;
     const prevZoom = state.origZoomMode;
     const prevScoreScale = state.scoreScale;
     const prevStandingScale = state.standingScale;
     const prevShowChordDiag = state.showChordDiagrams;
     const prevFlags = state._activeOverlayFlags;
     const prevPalOverride = state._customPaletteOverride;
     const prevRawOpts = state._rawOverlayMatteOpts;
     try {
     ctx.clearRect(0, 0, cw, ch);
     if (!srcElem) {
      if (bg !== 'alpha') {
       ctx.fillStyle = inkBackdrop || '#000000';
       ctx.fillRect(0, 0, cw, ch);
      }
     }
     else {
      let drawSrc = srcElem;
      let effW = srcW, effH = srcH;
      if (hasVidCrop) {
       const sx = Math.round(srcW * cropL);
       const sy = Math.round(srcH * cropT);
       const sw = Math.max(16, Math.round(srcW * Math.max(0.2, 1 - cropL - cropR)));
       const sh = Math.max(16, Math.round(srcH * Math.max(0.2, 1 - cropT - cropB)));
       if (!vidCropScratch) vidCropScratch = document.createElement('canvas');
       if (vidCropScratch.width !== sw || vidCropScratch.height !== sh) {
        vidCropScratch.width = sw;
        vidCropScratch.height = sh;
       }
       const scCtx = vidCropScratch.getContext('2d');
       scCtx.clearRect(0, 0, sw, sh);
       scCtx.drawImage(srcElem, sx, sy, sw, sh, 0, 0, sw, sh);
       drawSrc = vidCropScratch;
       effW = sw;
       effH = sh;
      }
      const fit = vidFitMode === 'cover'
       ? Math.max(cw / Math.max(1, effW), ch / Math.max(1, effH))
       : Math.min(cw / Math.max(1, effW), ch / Math.max(1, effH));
      const dw = effW * fit, dh = effH * fit;
      const dx = (cw - dw) * 0.5, dy = (ch - dh) * 0.5;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, cw, ch);
      ctx.save();
      if (hasVidFilter) ctx.filter = vidFilterCss;
      if (shouldSupersample && glSupersampler) {
       const useZscale = state.vidSupersampleAlgo === 'zscale_dither';
       const glOut = glSupersampler.renderSupersampled(drawSrc, effW, effH, Math.max(2, Math.round(dw)), Math.max(2, Math.round(dh)), useZscale);
       const graded = applyColorGradeAndLutCanvas(glOut, Math.max(2, Math.round(dw)), Math.max(2, Math.round(dh)), va);
       ctx.drawImage(graded, dx, dy, dw, dh);
      } else {
       const graded = applyColorGradeAndLutCanvas(drawSrc, Math.max(2, Math.round(dw)), Math.max(2, Math.round(dh)), va);
       ctx.drawImage(graded, dx, dy, dw, dh);
      }
      ctx.restore();
     }
     const scoreTimeSec = alignedScoreTime(vidTimeSec);
     const box = state.vidOvBox;
     const ovKind = state.vidOverlayKind || 'ribbon';
     const isStandingOv = ovKind === 'standing';
     const {x:ovX,y:ovY,width:ovW,height:ovH}=clipRect(cw,ch);
     if (srcElem && va.blur && va.blur.mode && va.blur.mode !== 'off' && typeof applyVideoBackgroundBlurPass === 'function') {
      applyVideoBackgroundBlurPass(ctx, cw, ch, va.blur, { x: ovX, y: ovY, w: ovW, h: ovH });
     }
     const hasNeck=box.neck && !score.matteOnly && !isDrumTrack(score);
     const neckHeight=hasNeck?Math.round(ovH*.32):0, notationHeight=ovH-neckHeight;
     const ovSuper = outTargetCanvas ? 1 : Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
     const ovBackW = Math.max(2, Math.round(ovW * ovSuper));
     const ovBackH = Math.max(2, Math.round(notationHeight * ovSuper));
     if (!scoreOverlayCanvas) scoreOverlayCanvas = document.createElement('canvas');
     if (scoreOverlayCanvas.width !== ovBackW || scoreOverlayCanvas.height !== ovBackH) {
      scoreOverlayCanvas.width = ovBackW;
      scoreOverlayCanvas.height = ovBackH;
     }
     const contentZoom = Math.max(0.50, Math.min(3.50, Number(box.scale) || 1.15));
     state.scoreScale = Math.min(3.8, prevScoreScale * contentZoom);
     state.standingScale = Math.min(4.0, Math.max(0.85, prevStandingScale * contentZoom));
     const isBlackVideoFallback = bg === 'video' && !srcElem;
     const wantWhiteDefault = bg === 'black' || isBlackVideoFallback || box.style === 'pure-white' || box.style === 'frosted-dark';
     const cleanWhite = Boolean(outTargetCanvas && bg === 'white');
     const chosenInk = brush ? brush.line : (bg === 'black' || (isBlackVideoFallback && !box.customInkActive))
      ? '#FFFFFF'
      : (box.customInkActive ? box.inkColor : (cleanWhite ? '#1d1d1f' : appearance?.ink || (wantWhiteDefault ? '#FFFFFF' : '#1D1D1F')));
     const chosenAcc = brush?.hit || appearance?.accent || box.accentColor || (wantWhiteDefault ? '#38BDF8' : '#0071E3');
     state.theme = (brush ? brush.light : chosenInk.toUpperCase() === '#FFFFFF' || wantWhiteDefault) ? 'alpha-light' : 'alpha-ink';
     state.showFretboard = false;
     const elVisOv = typeof getStageElementVisibility === 'function' ? getStageElementVisibility(score) : null;
     const seOv = score?.stageElements || {};
     const lcMods = score?.layoutConfig?.modules || {};
     const effChordDiag = Boolean(
      prevShowChordDiag !== false
      && !seOv.hideHeaderChords
      && (elVisOv ? elVisOv.showChordDiagrams !== false : true)
      && (lcMods.chordHud ? lcMods.chordHud.visible !== false : true)
      && state.overlayShowFlags.chordDiagrams !== false
     );
     const effTempoVis = (elVisOv ? elVisOv.showTempoTime !== false : true)
      && (lcMods.tempoTime ? lcMods.tempoTime.visible !== false : true)
      && state.overlayShowFlags.tempoTime !== false;
     const effTitleVis = Boolean(
      score?.title && (
       (lcMods.titleCaption && lcMods.titleCaption.explicit === true)
        ? lcMods.titleCaption.visible === true
        : (typeof seOv.visibility?.showTitle === 'boolean' ? seOv.visibility.showTitle : Boolean(state.overlayShowFlags.songTitle))
      )
     );
     const effFlags = {
      ...state.overlayShowFlags,
      songTitle: effTitleVis,
      tempoTime: effTempoVis,
      chordName: (elVisOv ? elVisOv.showChordName !== false : true) && state.overlayShowFlags.chordName !== false,
      chordDiagrams: effChordDiag
     };
     state.showChordDiagrams = effChordDiag;
     state._activeOverlayFlags = effFlags;
     state._customPaletteOverride = {
      bg: null,
      inkBackdrop,
      ink: chosenInk,
      inkSub: hexToRgbaStr(chosenInk, 0.75),
      staffLine: (!box.customInkActive && !cleanWhite && appearance?.staffLine) || hexToRgbaStr(chosenInk, 0.45),
      accent: chosenAcc,
      cursorFill: hexToRgbaStr(chosenAcc, 0.14),
      cardBg: box.style === 'frosted-dark' ? 'rgba(18,20,28,0.82)' : 'rgba(255,255,255,0.88)',
      cardBorder: hexToRgbaStr(chosenInk, 0.16)
     };
     const imgsForOv = loadedPageImagesMap.get(score.id) || [];
     if (ovKind === 'orig_alpha' && imgsForOv.length > 0) {
      const pageMatte = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(score, 0) : null;
      const useWhiteInk = wantWhiteDefault || (!box.customInkActive && pageMatte && pageMatte.inkMode === 'white');
      state.renderSource = useWhiteInk ? 'raw_alpha_white' : 'raw_alpha_dark';
      state.origZoomMode = 'rowlock';
      const ovInkHex = (box.customInkActive || wantWhiteDefault || appearance) ? chosenInk : undefined;
      state._rawOverlayMatteOpts = {
       accentHex: chosenAcc,
       zoomMul: contentZoom,
       showFlags: state.overlayShowFlags
      };
      if (ovInkHex) state._rawOverlayMatteOpts.inkHex = ovInkHex;
     } else if (ovKind === 'standing') {
      state.renderSource = 'engraved';
      state.cameraMode = 'standing';
     } else if (ovKind === 'ribbon' && score.designOverlayExplicit === 'ribbon') {
      state.renderSource = 'engraved';
      state.cameraMode = 'ribbon';
     } else {
      // Default follow_stage: strictly preserve Step 3 layout (page / wipe / ribbon / dof / standing)
      state.renderSource = 'engraved';
      state.cameraMode = prevCam || score.designCamera || 'page';
     }
     const fade = clipFade(vidTimeSec);
     const scoreTrimFade = computeScoreClipTrimFade(score, scoreTimeSec);
     const effScoreFade = fade * scoreTrimFade;
     ctx.globalAlpha = effScoreFade;
     if (!isStandingOv && (bg!=='alpha' || box.alphaPlate) && box.alpha > 0.01 && box.style !== 'pure-white' && box.style !== 'pure-alpha') {
      ctx.save();
      ctx.fillStyle = box.style === 'frosted-dark'
       ? `rgba(18, 20, 28, ${box.alpha.toFixed(2)})`
       : `rgba(255, 255, 255, ${box.alpha.toFixed(2)})`;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(ovX, ovY, ovW, ovH, Math.round(14 * (Math.min(cw, ch) / 720)));
      else ctx.rect(ovX, ovY, ovW, ovH);
      ctx.fill();
      ctx.strokeStyle = box.style === 'frosted-dark' ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.08)';
      ctx.lineWidth = Math.max(1, cw / 960);
      ctx.stroke();
      ctx.restore();
     }
     const ovCtx = scoreOverlayCanvas.getContext('2d', { alpha: true });
     ovCtx.clearRect(0, 0, ovBackW, ovBackH);
     const prevSuppressInnerMetro = state._suppressInnerMetronome;
     state._suppressInnerMetronome = true;
     const scoreVector = vector ? new ScoreSvgContext(scoreOverlayCanvas, 'clip-score') : null;
     let frameInfo;
     try {
      frameInfo = renderFrameDeterministic(Math.max(0, scoreTimeSec), scoreOverlayCanvas, ovCtx, scoreVector);
     } finally {
      state._suppressInnerMetronome = prevSuppressInnerMetro;
     }
     const scoreModVis = score.layoutConfig?.modules?.scoreOverlay?.visible !== false;
     if (scoreModVis && effScoreFade > 0.005) {
     ctx.save();
     const scoreOpacity = Math.max(0, Math.min(1.0, Number(box.scoreOpacity ?? 1)));
     const scoreContrast = Math.max(60, Math.min(200, Number(box.scoreContrast ?? 100)));
     const scoreStroke = Math.max(0, Math.min(4, Number(box.scoreStroke ?? 0)));
     const strokeHaloCol = (state.theme === 'alpha-light' || chosenInk.toUpperCase() === '#FFFFFF')
      ? 'rgba(10,14,22,0.86)'
      : 'rgba(255,255,255,0.90)';
     const svgFilterParts = [];
     if (Math.abs(scoreContrast - 100) > 1) svgFilterParts.push(`contrast(${Math.round(scoreContrast)}%)`);
     if (scoreStroke > 0.05) {
      const r = scoreStroke.toFixed(1);
      svgFilterParts.push(`drop-shadow(0 0 ${r}px ${strokeHaloCol})`);
      if (scoreStroke >= 1.5) svgFilterParts.push(`drop-shadow(0 0 ${(scoreStroke * 0.55).toFixed(1)}px ${strokeHaloCol})`);
     }
     const filterCssStr = svgFilterParts.join(' ');
     ctx.globalAlpha *= scoreOpacity;
     if (vector) {
       vector.globalAlpha = effScoreFade * scoreOpacity;
      const fAttr = filterCssStr ? ` style="filter:${filterCssStr}"` : '';
      vector.emit(`<svg x="${ovX}" y="${ovY}" width="${ovW}" height="${notationHeight}" viewBox="0 0 ${ovBackW} ${ovBackH}" overflow="hidden"${fAttr}>${scoreVector.markup()}</svg>`);
      } else {
      if (filterCssStr) ctx.filter = filterCssStr;
      if (typeof ImageSharpPdf !== 'undefined' && typeof ImageSharpPdf.drawCrispDownscaled === 'function' && !filterCssStr) {
       ImageSharpPdf.drawCrispDownscaled(ctx, scoreOverlayCanvas, 0, 0, ovBackW, ovBackH, ovX, ovY, ovW, notationHeight, { crispAlpha: true });
      } else {
       ctx.drawImage(scoreOverlayCanvas, ovX, ovY, ovW, notationHeight);
     }
      if (filterCssStr) ctx.filter = 'none';
     }
     if (hasNeck) renderMiniFretboard(foreground, ovX, ovY + notationHeight, ovW, neckHeight, frameInfo.activeMeasure, frameInfo.beatInBar, score, brush ? StageInk.palette(score,getPalette()) : getPalette());
     if (vector) vector.globalAlpha = fade;
     ctx.restore();
     }
     let clipMetroDrawInfo = null;
     if (typeof MotionFxEngine !== 'undefined' && MotionFxEngine && typeof MotionFxEngine.drawGraphicalMetronomeOverlay === 'function') {
      const metroPos = locateMeasureAtTotalBeats(score, Math.max(0, scoreTimeSec) / getSecPerBeat(score));
      clipMetroDrawInfo = MotionFxEngine.drawGraphicalMetronomeOverlay(foreground, cw, ch, score, metroPos.barIdx, metroPos.beatInBar, false, {
       brush, accentHex: chosenAcc,
       isDarkBg: bg === 'video' || bg === 'black' || wantWhiteDefault,
       skipBarlinePulse: true
      });
     }
     if (typeof OverlayLayersEngine !== 'undefined' && OverlayLayersEngine && typeof OverlayLayersEngine.drawAll === 'function') {
      OverlayLayersEngine.drawAll(foreground, cw, ch, vidTimeSec, score, {
       isExport: Boolean(outTargetCanvas),
       canvasEl: outTargetCanvas ? null : compCanvas,
       selectedId: !outTargetCanvas ? (window.JianyingTimeline?.getSelectedOverlayId?.() || null) : null
      });
     }
     if (!outTargetCanvas) {
      vector.globalAlpha = 1;
      if (scoreModVis) {
       vector.strokeStyle = 'rgba(0, 113, 227, 0.62)';
       vector.setLineDash([6, 4]);
       vector.lineWidth = 1.6;
       vector.strokeRect(ovX + 1, ovY + 1, ovW - 2, ovH - 2);
       vector.setLineDash([]);
       const hPts = [
        [ovX, ovY], [ovX + ovW * 0.5, ovY], [ovX + ovW, ovY],
        [ovX, ovY + ovH * 0.5], [ovX + ovW, ovY + ovH * 0.5],
        [ovX, ovY + ovH], [ovX + ovW * 0.5, ovY + ovH], [ovX + ovW, ovY + ovH]
       ];
       const hr = Math.max(4, Math.min(6, cw * 0.0045));
       for (const [hx, hy] of hPts) {
        vector.beginPath();
        vector.arc(hx, hy, hr, 0, Math.PI * 2);
        vector.fillStyle = '#FFFFFF';
        vector.fill();
        vector.strokeStyle = '#0071E3';
        vector.lineWidth = 1.8;
        vector.stroke();
       }
      }
      if (window.WindowController && typeof window.WindowController.drawStageGuides === 'function') {
       window.WindowController.drawStageGuides(vector, cw, ch, state.vidOvBox);
      }
      showScoreSvg(compCanvas, vector);
      compCanvas._lastOverlayRect = { ovX, ovY, ovW, ovH, cw, ch };
      compCanvas._lastMetroRect = clipMetroDrawInfo?.cornerRect ? { ...clipMetroDrawInfo.cornerRect, cw, ch } : null;
     }
     } finally {
     state.theme = prevTheme;
     state.cameraMode = prevCam;
     state.renderSource = prevRenderSrc;
     state.showFretboard = prevFret;
     state.origZoomMode = prevZoom;
     state.scoreScale = prevScoreScale;
     state.standingScale = prevStandingScale;
     state.showChordDiagrams = prevShowChordDiag;
     state._activeOverlayFlags = prevFlags;
     state._customPaletteOverride = prevPalOverride;
     state._rawOverlayMatteOpts = prevRawOpts;
     ctx.restore();
     }
    }
    function stepVideoStudioLoop(ts) {
     if (!isVidPlaying) return;
     if (!state._lastVidRafTs) state._lastVidRafTs = ts;
     const dt = Math.min(0.06, (ts - state._lastVidRafTs) / 1000);
     state._lastVidRafTs = ts;
     const curScore = getActiveScore();
     const spd = Math.max(0.25, Math.min(2.5, Number(state.speed) || 1.0));
     const trimIn = Math.max(0, Number(state.vidTrimIn) || 0);
     const trimOut = Math.max(trimIn + 0.5, Number(state.vidTrimOut) || getVideoStudioTotalTimelineDuration());
     let tNow = (state._synthVidTime || 0) + dt * spd;
     let wrapped = false;
     if (tNow >= trimOut) {
      tNow = trimIn;
      wrapped = true;
      state.mixPreviousTime = null;
     }
     state._synthVidTime = tNow;
     const hasRealVid = Boolean(state.vidElement && !state.vidUsingSynthetic4K && state.vidElement.duration > 0.15);
     const usePcmVid = Boolean(typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.shouldUsePcmVideoAudio?.(curScore));
     if (wrapped) {
      if (typeof BgmRuntime !== 'undefined' && BgmRuntime?.buffers?.has?.(curScore?.id)) {
       BgmRuntime.start(curScore, tNow, spd);
      }
      if (usePcmVid && typeof TimelineClipEngine !== 'undefined') {
       TimelineClipEngine.startVideoAudioPlayback(curScore, tNow, spd);
      }
     }
     if (hasRealVid) {
      const v = state.vidElement;
      const res = (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.resolveVideoFrameAt)
       ? TimelineClipEngine.resolveVideoFrameAt(curScore, tNow, v.duration, Boolean(state.vidLoopBgToFullScore))
       : { active: tNow <= v.duration, srcTime: Math.min(v.duration - 0.02, tNow), hold: tNow > v.duration, speed: 1 };
      const vidGain = (typeof BgmRuntime !== 'undefined' && BgmRuntime?.getEffectiveMixGains)
       ? Math.max(0, Math.min(1, Number(BgmRuntime.getEffectiveMixGains(curScore).video ?? 1)))
       : 1;
      if (usePcmVid) {
       v.muted = true;
      } else {
       v.volume = vidGain;
       v.muted = vidGain <= 0.001 || !res.active || res.hold;
      }
      if (res.active && !res.hold) {
       const effRate = Math.max(0.25, Math.min(4, spd * (res.speed || 1)));
       if (Math.abs((v.playbackRate || 1) - effRate) > 0.02) v.playbackRate = effRate;
       if (Math.abs((v.currentTime || 0) - res.srcTime) > 0.24) {
        try { v.currentTime = res.srcTime; } catch (_) {}
       }
       if (v.paused) {
        try { const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (_) {}
       }
      } else {
       if (!v.paused) { try { v.pause(); } catch (_) {} }
       if (res.active && res.hold && Math.abs((v.currentTime || 0) - res.srcTime) > 0.06) {
        try { v.currentTime = res.srcTime; } catch (_) {}
       }
      }
     }
     const dur = Math.max(1, trimOut);
     document.getElementById('vidCurTimeLabel').textContent = `${tNow.toFixed(1)}s`;
     document.getElementById('vidTimelineSlider').value = Math.round((tNow / dur) * 1000);
     renderVideoCompositeFrame(tNow, false);
     const alignedT = alignedScoreTime(tNow);
     monitorMix(alignedT);
     if (window.WorkbenchShell && typeof window.WorkbenchShell.updateLcd === 'function') {
      window.WorkbenchShell.updateLcd(curScore, alignedT);
     }
     if (window.JianyingTimeline && typeof window.JianyingTimeline.updatePlayhead === 'function') {
      window.JianyingTimeline.updatePlayhead(tNow, true);
     }
     vidRafId = requestAnimationFrame(stepVideoStudioLoop);
    }
    function pauseVideoStudioPlayback() {
     state.mixPreviousTime=null;
     isVidPlaying = false;
     if (vidRafId) { cancelAnimationFrame(vidRafId); vidRafId = null; }
     if (state.vidElement) { try { state.vidElement.pause(); } catch (_) {} }
     if (typeof BgmRuntime !== 'undefined' && BgmRuntime && typeof BgmRuntime.stop === 'function') BgmRuntime.stop();
     if (typeof TimelineClipEngine !== 'undefined' && typeof TimelineClipEngine.stopVideoAudioPlayback === 'function') {
      TimelineClipEngine.stopVideoAudioPlayback();
     }
     const p1 = document.getElementById('vidIconPlay'), p2 = document.getElementById('vidIconPause');
     if (p1 && p2) { p1.classList.remove('hidden'); p2.classList.add('hidden'); }
     window.WorkbenchShell?.syncPlayButtons?.(false);
     window.JianyingTimeline?.syncPlayState?.(false);
    }
    function syncVideoOverlayControlsUI() {
     const box = state.vidOvBox;
     const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
     const setVal = (id, v) => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = String(v); };
     setVal('sliderVidWidthPct', Math.round(box.widthPct || 94));
     setTxt('vidWidthPctLabel', `${Math.round(box.widthPct || 94)}%`);
     setVal('sliderVidHeightPct', Math.round(box.heightPct || 26));
     setTxt('vidHeightPctLabel', `${Math.round(box.heightPct || 26)}%`);
     setVal('sliderVidOvScale', Math.round((box.scale || 1.15) * 100));
     setTxt('vidOvScaleLabel', `${Math.round((box.scale || 1.15) * 100)}%`);
     setVal('sliderVidOvAlpha', Math.round((box.alpha !== undefined ? box.alpha : 0.88) * 100));
     setTxt('vidOvAlphaLabel', `${Math.round((box.alpha !== undefined ? box.alpha : 0.88) * 100)}%`);
     setVal('sliderVidScoreOpacity', Math.round((box.scoreOpacity !== undefined ? box.scoreOpacity : 1.0) * 100));
     setTxt('vidScoreOpacityLabel', `${Math.round((box.scoreOpacity !== undefined ? box.scoreOpacity : 1.0) * 100)}%`);
     const hp = Math.round((box.cx || 0.5) * 100);
     const vp = Math.round((box.cy ?? 0.8) * 100);
     setVal('sliderVidHorizPos', hp);
     setTxt('vidHorizPosLabel', `${hp === 50 ? '居中 ' : (hp < 50 ? '偏左 ' : '偏右 ')}${hp}%`);
     setVal('sliderVidVertPos', vp);
     setTxt('vidVertPosLabel', `${vp === 50 ? '居中 ' : (vp < 50 ? '偏上 ' : '偏下 ')}${vp}%`);
     const flagNames = {
      songTitle: '歌名标题',
      barNum: '第几小节',
      tempoTime: '速度拍号',
      chordName: '和弦指型',
      lyricsFingering: '歌词指法',
      playhead: '跟拍指针'
     };
     document.querySelectorAll('.vid-ovflag-btn').forEach((b) => {
      const k = b.dataset.ovflag;
      const on = Boolean(state.overlayShowFlags[k]);
      b.textContent = `${flagNames[k] || k}:${on ? '开' : '关'}`;
      b.className = on
       ? 'vid-ovflag-btn py-1.5 px-2 rounded-xl bg-[#0071E3] text-white font-semibold shadow-sm'
       : 'vid-ovflag-btn py-1.5 px-2 rounded-xl bg-white border border-black/[0.08] text-[#6E6E73] font-medium';
     });
     const rt = state.rowPadOffsets ? state.rowPadOffsets.top : 3;
     const rb = state.rowPadOffsets ? state.rowPadOffsets.bottom : 3;
     setVal('sliderVidRowTop', rt);
     setTxt('lblVidRowTop', `${rt >= 0 ? '+' : ''}${rt}`);
     setVal('sliderVidRowBot', rb);
     setTxt('lblVidRowBot', `${rb >= 0 ? '+' : ''}${rb}`);
     setVal('sliderVidRowShift', state.rowShiftY || 0);
     setTxt('lblVidRowShift', `${(state.rowShiftY || 0) >= 0 ? '+' : ''}${state.rowShiftY || 0}`);
     const isoBtn = document.getElementById('toggleOrigSingleRowIsolate');
     if (isoBtn) {
      isoBtn.classList.toggle('active', state.origIsolateSingleRow !== false);
      isoBtn.setAttribute('aria-checked', String(state.origIsolateSingleRow !== false));
     }
     const loopBtn = document.getElementById('toggleVidLoopBg');
     if (loopBtn) {
      loopBtn.classList.toggle('active', Boolean(state.vidLoopBgToFullScore));
      loopBtn.setAttribute('aria-checked', String(Boolean(state.vidLoopBgToFullScore)));
     }
    }
    function loadLocalVideoFile(f) {
     if (!f) return;
     if (!state.videoStudioInitialized && typeof lazyInitVideoSupersampleStudio === 'function') {
      lazyInitVideoSupersampleStudio();
     }
     pauseVideoStudioPlayback();
     if (typeof stopPlayback === 'function' && state.isPlaying) stopPlayback();
     if (typeof TimelineClipEngine !== 'undefined') {
      TimelineClipEngine.stopVideoAudioPlayback?.();
      TimelineClipEngine.clearThumbnailCache?.();
     }
     if (typeof BgmRuntime !== 'undefined' && BgmRuntime) {
      BgmRuntime.lastVideoAudio = null;
      BgmRuntime.videoTrackBuffers?.clear?.();
     }
     state.loadedVideoName = f.name || '本地参考视频';
     if (state.vidElement && state.vidElement._blobUrl) {
      try { state.vidElement.pause(); } catch (_) {}
      try { URL.revokeObjectURL(state.vidElement._blobUrl); } catch (_) {}
     }
     if (state._pendingVidEl) {
      const staleV = state._pendingVidEl;
      state._pendingVidEl = null;
      try { staleV.pause(); staleV.removeAttribute('src'); staleV.load(); } catch (_) {}
      if (staleV._blobUrl) { try { URL.revokeObjectURL(staleV._blobUrl); } catch (_) {} }
     }
     const url = URL.createObjectURL(f);
     const v = document.createElement('video');
     v.playsInline = true;
     v.loop = false;
     v.preload = 'auto';
     state._pendingVidEl = v;
     const wave = document.getElementById('vidWave');
     const generation = (wave ? (wave.generation || 0) : 0) + 1;
     if (wave) { wave.generation = generation; wave.hidden = true; }
     const decodeGen = (state._videoDecodeGen = (state._videoDecodeGen || 0) + 1);
     state._lastVideoSkippedDecode = f.size > 220 * 1024 * 1024;
     if (f.size <= 220 * 1024 * 1024) {
      ensureAudio();
      f.arrayBuffer().then(bytes => audioCtx.decodeAudioData(bytes)).then(audio => {
       if (decodeGen !== state._videoDecodeGen || (wave && generation !== wave.generation)) return;
       if (wave) {
        const samples = audio.getChannelData(0), g = wave.getContext('2d');
        g.clearRect(0, 0, wave.width, wave.height);
        g.fillStyle = '#0071e3';
        for (let x = 0; x < wave.width; x++) {
         const start = Math.floor(x * samples.length / wave.width), end = Math.floor((x + 1) * samples.length / wave.width);
         let peak = 0;
         for (let i = start; i < end; i += Math.max(1, Math.floor((end - start) / 128))) peak = Math.max(peak, Math.abs(samples[i]));
         const height = Math.max(1, wave.height * peak);
         g.fillRect(x, (wave.height - height) / 2, 1, height);
        }
        wave.hidden = false;
        wave.onclick = e => {
         const r = wave.getBoundingClientRect();
         const slider = document.getElementById('vidTimelineSlider');
         slider.value = Math.round(1000 * audio.duration * (e.clientX - r.left) / r.width / Math.max(.01, state.vidTrimOut));
         slider.dispatchEvent(new Event('input'));
        };
       }
       if (typeof BgmRuntime !== 'undefined' && BgmRuntime && typeof BgmRuntime.registerVideoAudioBuffer === 'function') {
        const activeScore = getActiveScore();
        BgmRuntime.registerVideoAudioBuffer(activeScore, audio, f.name || '实拍视频音轨');
        // v29.7.0 Lossless protocol: never silently shift downbeatSec or trim on video import.
        if (typeof TimelineClipEngine !== 'undefined' && activeScore) {
         TimelineClipEngine.ensureScoreTimelineClip(activeScore);
        }
        syncVideoStudioDurationToActiveScore(false);
        if (typeof window.syncStageAudioToggleUI === 'function') window.syncStageAudioToggleUI(activeScore);
        if (window.JianyingTimeline && typeof window.JianyingTimeline.refresh === 'function') window.JianyingTimeline.refresh();
        if (window.TimelineDock && typeof window.TimelineDock.refresh === 'function') window.TimelineDock.refresh();
        if (window.WorkbenchShell && typeof window.WorkbenchShell.refresh === 'function') window.WorkbenchShell.refresh();
        if (window.WindowController && typeof window.WindowController.refresh === 'function') window.WindowController.refresh();
       }
      }).catch(() => {
       if (decodeGen === state._videoDecodeGen && typeof showToast === 'function') showToast('视频已载入（未检出可解码音轨，可点击 BPM 手动/Tap 测速）');
      });
     } else if (typeof showToast === 'function') {
      showToast('视频体积超过 220MB，已跳过音频解码与自动测速（暂不支持 PCM 片段分离，可手动/Tap 测速）');
     }
     v.src = url;
     v._blobUrl = url;
     v.addEventListener('error', () => {
      if (state._pendingVidEl === v) state._pendingVidEl = null;
      if (decodeGen !== state._videoDecodeGen) {
       try { URL.revokeObjectURL(url); } catch (_) {}
      }
     });
     v.addEventListener('loadedmetadata', () => {
      if (decodeGen !== state._videoDecodeGen) {
       try { v.pause(); v.removeAttribute('src'); v.load(); } catch (_) {}
       try { URL.revokeObjectURL(url); } catch (_) {}
       return;
      }
      if (state._pendingVidEl === v) state._pendingVidEl = null;
      state.vidElement = v;
      resetVideoAnchors();
      state.vidUsingSynthetic4K = false;
      state._synthVidTime = 0;
      state._userManuallyTrimmedOut = false;
      state.vidTrimIn = 0;
      const rawVidDur = +(v.duration || 15).toFixed(2);
      state.clipDemo = false; state.vidOvBox.background = 'video';
      if (!state.vidOvBox.vidAdjust || typeof state.vidOvBox.vidAdjust !== 'object') {
       state.vidOvBox.vidAdjust = { brightness: 100, contrast: 100, saturate: 100, cropTop: 0, cropBottom: 0, cropLeft: 0, cropRight: 0, fitMode: 'contain' };
      } else {
       state.vidOvBox.vidAdjust.fitMode = 'contain';
       state.vidOvBox.vidAdjust.cropTop = 0;
       state.vidOvBox.vidAdjust.cropBottom = 0;
       state.vidOvBox.vidAdjust.cropLeft = 0;
       state.vidOvBox.vidAdjust.cropRight = 0;
      }
      if (!state.vidAspectMode || state.vidAspectMode === 'score_only' || state.vidAspectMode === 'sync_stage') {
       state.vidAspectMode = 'native_vid';
      }
      const curScore = getActiveScore();
      if (curScore) {
       curScore.frameSetup = { ...(curScore.frameSetup || {}), mode: 'native_vid' };
       if (typeof TimelineClipEngine !== 'undefined') {
        TimelineClipEngine.clearThumbnailCache?.();
        TimelineClipEngine.initForVideoDuration?.(curScore, rawVidDur, true);
        TimelineClipEngine.ensureVideoThumbnails?.(v, () => window.JianyingTimeline?.scheduleDraw?.());
       }
      }
      syncVideoStudioDurationToActiveScore(true);
      refreshClipControls();
      applyVideoStudioAspectRatioSync(state.vidAspectMode, false);
      syncVideoStudioDurationToActiveScore(false);
      const vw = v.videoWidth || 1920, vh = v.videoHeight || 1080;
      const is4K = vw >= 3000 || vh >= 2000;
      const resTag = document.getElementById('vidResTag');
      if (resTag) {
       resTag.textContent = `本地视频: ${vw}×${vh}${is4K ? ' (4K 原片超采)' : ''} · 原片 ${rawVidDur.toFixed(1)}s / 总轴 ${state.vidTrimOut.toFixed(1)}s`;
      }
      v.currentTime = 0;
      if (typeof window.syncStageAudioToggleUI === 'function') window.syncStageAudioToggleUI(curScore);
      if (window.JianyingTimeline && typeof window.JianyingTimeline.refresh === 'function') window.JianyingTimeline.refresh();
      if (window.WorkbenchShell && typeof window.WorkbenchShell.refresh === 'function') window.WorkbenchShell.refresh();
      if (typeof syncAdaptiveCheckerTone === 'function') syncAdaptiveCheckerTone(curScore);
      if (state._stageVideoPendingAuto) {
       state._stageVideoPendingAuto = false;
       state.stageVideoBackdrop = true;
       if (typeof showToast === 'function') showToast('已载入视频并开启谱面页实时视频叠加');
      }
      if (state.stageVideoBackdrop) {
       if (typeof syncTransportUI === 'function') syncTransportUI();
       window.StageDirectEditor?.renderDirectOverlay?.();
      }
     });
     v.addEventListener('loadeddata', () => {
      if (state.vidElement === v) {
       renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
       if (state.stageVideoBackdrop && typeof syncTransportUI === 'function') syncTransportUI();
      }
     });
     v.addEventListener('seeked', () => {
      if (!isVidPlaying) renderVideoCompositeFrame(state._synthVidTime || v.currentTime, false);
      if (state.stageVideoBackdrop && !state.isPlaying && typeof renderFrameDeterministic === 'function' && window.WorkbenchShell?.getActiveStep?.() === 'stage') {
       renderFrameDeterministic(state.currentTimeSec);
      }
     });
    }
    function drawStageVideoBackdrop(targetCtx, cw, ch, opts = {}) {
     const v = state.vidElement;
     if (!v || state.vidUsingSynthetic4K || v.readyState < 2) return false;
     const srcW = v.videoWidth || 1920;
     const srcH = v.videoHeight || 1080;
     const va = (state.vidOvBox && state.vidOvBox.vidAdjust) || {};
     const vaBright = Math.max(50, Math.min(160, Number(va.brightness ?? 100)));
     const vaContrast = Math.max(50, Math.min(170, Number(va.contrast ?? 100)));
     const vaSat = Math.max(0, Math.min(200, Number(va.saturate ?? 100)));
     const cropL = Math.max(0, Math.min(35, Number(va.cropLeft || 0))) / 100;
     const cropR = Math.max(0, Math.min(35, Number(va.cropRight || 0))) / 100;
     const cropT = Math.max(0, Math.min(35, Number(va.cropTop || 0))) / 100;
     const cropB = Math.max(0, Math.min(35, Number(va.cropBottom || 0))) / 100;
     const sx = Math.round(srcW * cropL);
     const sy = Math.round(srcH * cropT);
     const sw = Math.max(16, Math.round(srcW * Math.max(0.2, 1 - cropL - cropR)));
     const sh = Math.max(16, Math.round(srcH * Math.max(0.2, 1 - cropT - cropB)));
     const fitMode = opts.fitMode || (va.fitMode === 'cover' ? 'cover' : 'contain');
     const fit = fitMode === 'cover'
      ? Math.max(cw / Math.max(1, sw), ch / Math.max(1, sh))
      : Math.min(cw / Math.max(1, sw), ch / Math.max(1, sh));
     const dw = sw * fit, dh = sh * fit;
     const dx = (cw - dw) * 0.5, dy = (ch - dh) * 0.5;
     const opacity = Math.max(0.1, Math.min(1, Number(opts.opacity ?? state.stageVideoOpacity ?? 1)));
     targetCtx.save();
     targetCtx.fillStyle = '#0B0D12';
     targetCtx.fillRect(0, 0, cw, ch);
     targetCtx.globalAlpha = opacity;
     const hasFilter = Math.abs(vaBright - 100) > 0.5 || Math.abs(vaContrast - 100) > 0.5 || Math.abs(vaSat - 100) > 0.5;
     if (hasFilter) targetCtx.filter = `brightness(${vaBright}%) contrast(${vaContrast}%) saturate(${vaSat}%)`;
     targetCtx.drawImage(v, sx, sy, sw, sh, dx, dy, dw, dh);
     targetCtx.restore();
     if (typeof window.applyVideoBackgroundBlurPass === 'function' && va.blur && va.blur.mode && va.blur.mode !== 'off') {
      window.applyVideoBackgroundBlurPass(targetCtx, cw, ch, va.blur, opts.scoreRect || null);
     }
     return true;
    }
    if (typeof window !== 'undefined') window.drawStageVideoBackdrop = drawStageVideoBackdrop;
    let _vidBlurScratch = null;
    let _vidBlurOut = null;
    let _vidMaskScratch = null;
    function _traceRoundRectPath(c, x, y, w, h, r) {
     const rr = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
     c.beginPath();
     if (c.roundRect) c.roundRect(x, y, w, h, rr);
     else c.rect(x, y, w, h);
    }
    function applyVideoBackgroundBlurPass(targetCtx, cw, ch, blurCfg, scoreRect = null) {
     if (!targetCtx || !blurCfg || !blurCfg.mode || blurCfg.mode === 'off' || cw < 16 || ch < 16) return;
     const mode = blurCfg.mode;
     const radius = Math.max(0, Math.min(32, Number(blurCfg.radius ?? 14)));
     const dim = Math.max(0, Math.min(65, Number(blurCfg.dim ?? 22))) / 100;
     const feather = Math.max(0, Math.min(60, Number(blurCfg.feather ?? 22)));
     const rectR = Math.max(0, Math.min(36, Number(blurCfg.rectRadius ?? 14)));
     if (radius <= 0.2 && dim <= 0.005) return;
     const srcCanvas = targetCtx.canvas;
     if (!srcCanvas) return;

     // Downsample to <= 640px wide with edge-clamped pad to prevent dark border halos and keep 60fps
     const scale = Math.min(1, 640 / Math.max(1, cw));
     const dw = Math.max(32, Math.round(cw * scale));
     const dh = Math.max(32, Math.round(ch * scale));
     const scaledR = Math.max(0, radius * scale);
     const pad = Math.min(48, Math.ceil(scaledR * 1.8) + 2);

     if (radius > 0.2) {
      if (!_vidBlurScratch) _vidBlurScratch = document.createElement('canvas');
      if (_vidBlurScratch.width !== dw + pad * 2 || _vidBlurScratch.height !== dh + pad * 2) {
       _vidBlurScratch.width = dw + pad * 2;
       _vidBlurScratch.height = dh + pad * 2;
      }
      const sctx = _vidBlurScratch.getContext('2d');
      sctx.clearRect(0, 0, dw + pad * 2, dh + pad * 2);
      sctx.drawImage(srcCanvas, 0, 0, cw, ch, pad, pad, dw, dh);
      sctx.drawImage(srcCanvas, 0, 0, cw, 2, pad, 0, dw, pad);
      sctx.drawImage(srcCanvas, 0, Math.max(0, ch - 2), cw, 2, pad, pad + dh, dw, pad);
      sctx.drawImage(srcCanvas, 0, 0, 2, ch, 0, pad, pad, dh);
      sctx.drawImage(srcCanvas, Math.max(0, cw - 2), 0, 2, ch, pad + dw, pad, pad, dh);

      if (!_vidBlurOut) _vidBlurOut = document.createElement('canvas');
      if (_vidBlurOut.width !== dw || _vidBlurOut.height !== dh) {
       _vidBlurOut.width = dw;
       _vidBlurOut.height = dh;
      }
      const octx = _vidBlurOut.getContext('2d');
      octx.save();
      octx.clearRect(0, 0, dw, dh);
      octx.filter = `blur(${scaledR.toFixed(2)}px)`;
      octx.drawImage(_vidBlurScratch, pad, pad, dw, dh, 0, 0, dw, dh);
      octx.restore();
     }

     const drawRegionBlur = (rx, ry, rw, rh, useGlassStroke) => {
      if (rw < 8 || rh < 8) return;
      if (feather <= 1 || radius <= 0.2) {
       targetCtx.save();
       _traceRoundRectPath(targetCtx, rx, ry, rw, rh, rectR);
       targetCtx.clip();
       if (radius > 0.2 && _vidBlurOut) targetCtx.drawImage(_vidBlurOut, 0, 0, dw, dh, 0, 0, cw, ch);
       if (dim > 0.005) {
        targetCtx.fillStyle = `rgba(8,11,18,${dim.toFixed(3)})`;
        targetCtx.fillRect(rx, ry, rw, rh);
       }
       targetCtx.restore();
      } else {
       if (!_vidMaskScratch) _vidMaskScratch = document.createElement('canvas');
       if (_vidMaskScratch.width !== dw || _vidMaskScratch.height !== dh) {
        _vidMaskScratch.width = dw;
        _vidMaskScratch.height = dh;
       }
       const mctx = _vidMaskScratch.getContext('2d');
       mctx.save();
       mctx.clearRect(0, 0, dw, dh);
       mctx.filter = `blur(${Math.max(1, feather * scale * 0.65).toFixed(1)}px)`;
       mctx.fillStyle = '#FFFFFF';
       _traceRoundRectPath(mctx, rx * scale, ry * scale, rw * scale, rh * scale, rectR * scale);
       mctx.fill();
       mctx.filter = 'none';
       mctx.globalCompositeOperation = 'source-in';
       if (_vidBlurOut) mctx.drawImage(_vidBlurOut, 0, 0);
       if (dim > 0.005) {
        mctx.fillStyle = `rgba(8,11,18,${dim.toFixed(3)})`;
        mctx.fillRect(0, 0, dw, dh);
       }
       mctx.restore();
       targetCtx.save();
       targetCtx.drawImage(_vidMaskScratch, 0, 0, dw, dh, 0, 0, cw, ch);
       targetCtx.restore();
      }
      if (useGlassStroke) {
       targetCtx.save();
       _traceRoundRectPath(targetCtx, rx, ry, rw, rh, rectR);
       targetCtx.strokeStyle = 'rgba(255,255,255,0.16)';
       targetCtx.lineWidth = Math.max(1, cw / 960);
       targetCtx.stroke();
       targetCtx.restore();
      }
     };

     if (mode === 'full') {
      targetCtx.save();
      if (radius > 0.2 && _vidBlurOut) targetCtx.drawImage(_vidBlurOut, 0, 0, dw, dh, 0, 0, cw, ch);
      if (dim > 0.005) {
       targetCtx.fillStyle = `rgba(8,11,18,${dim.toFixed(3)})`;
       targetCtx.fillRect(0, 0, cw, ch);
      }
      targetCtx.restore();
     } else if (mode === 'score_glass') {
      const sr = scoreRect || { x: cw * 0.04, y: ch * 0.66, w: cw * 0.92, h: ch * 0.28 };
      drawRegionBlur(sr.x, sr.y, sr.w, sr.h, true);
     } else if (mode === 'vignette_tb') {
      const bandH = Math.round(ch * 0.30);
      if (!_vidMaskScratch) _vidMaskScratch = document.createElement('canvas');
      if (_vidMaskScratch.width !== dw || _vidMaskScratch.height !== dh) {
       _vidMaskScratch.width = dw;
       _vidMaskScratch.height = dh;
      }
      const mctx = _vidMaskScratch.getContext('2d');
      const db = Math.max(8, Math.round(bandH * scale));
      const df = Math.max(6, Math.round((feather + 24) * scale));
      mctx.save();
      mctx.clearRect(0, 0, dw, dh);
      const gTop = mctx.createLinearGradient(0, 0, 0, Math.min(dh, db + df));
      gTop.addColorStop(0, 'rgba(255,255,255,1)');
      gTop.addColorStop(db / Math.max(1, db + df), 'rgba(255,255,255,0.85)');
      gTop.addColorStop(1, 'rgba(255,255,255,0)');
      mctx.fillStyle = gTop;
      mctx.fillRect(0, 0, dw, Math.min(dh, db + df));
      const gBot = mctx.createLinearGradient(0, dh, 0, Math.max(0, dh - db - df));
      gBot.addColorStop(0, 'rgba(255,255,255,1)');
      gBot.addColorStop(db / Math.max(1, db + df), 'rgba(255,255,255,0.85)');
      gBot.addColorStop(1, 'rgba(255,255,255,0)');
      mctx.fillStyle = gBot;
      mctx.fillRect(0, Math.max(0, dh - db - df), dw, Math.min(dh, db + df));
      mctx.globalCompositeOperation = 'source-in';
      if (radius > 0.2 && _vidBlurOut) mctx.drawImage(_vidBlurOut, 0, 0);
      if (dim > 0.005) {
       mctx.fillStyle = `rgba(8,11,18,${dim.toFixed(3)})`;
       mctx.fillRect(0, 0, dw, dh);
      }
      mctx.restore();
      targetCtx.save();
      targetCtx.drawImage(_vidMaskScratch, 0, 0, dw, dh, 0, 0, cw, ch);
      targetCtx.restore();
     } else if (mode === 'custom_rect') {
      const rx = cw * (Math.max(0, Math.min(95, Number(blurCfg.customX ?? 0))) / 100);
      const ry = ch * (Math.max(0, Math.min(95, Number(blurCfg.customY ?? 66))) / 100);
      const rw = cw * (Math.max(5, Math.min(100, Number(blurCfg.customW ?? 100))) / 100);
      const rh = ch * (Math.max(5, Math.min(100, Number(blurCfg.customH ?? 34))) / 100);
      drawRegionBlur(rx, ry, rw, rh, false);
     }
    }
    function getScoreClipTrimBoundsSec(score) {
     if (!score || !score.clipScoreTrim || !score.clipScoreTrim.enabled) return null;
     const ct = typeof ensureScoreClipTrim === 'function' ? ensureScoreClipTrim(score) : score.clipScoreTrim;
     const spb = typeof getSecPerBeat === 'function' ? getSecPerBeat(score) : (60 / Math.max(30, score.bpm || 96));
     const nBars = Math.max(1, score.measures?.length || 1);
     const startB = Math.max(1, Math.min(nBars, Math.round(Number(ct.startBar) || 1)));
     const endB = Math.max(startB, Math.min(nBars, Math.round(Number(ct.endBar) || nBars)));
     let bStart = 0;
     let bEnd = 0;
     let acc = 0;
     const defBpb = Math.max(1, Number(score.beatsPerBar) || 4);
     for (let i = 0; i < nBars; i++) {
      if (i === startB - 1) bStart = acc;
      const eb = Number(score.measures?.[i]?.effectiveBeats);
      acc += (Number.isFinite(eb) && eb > 0) ? eb : defBpb;
      if (i === endB - 1) bEnd = acc;
     }
     const sSec = ct.startSec > 0 ? ct.startSec : bStart * spb;
     const eSec = ct.endSec > sSec ? ct.endSec : Math.max(sSec + 0.1, bEnd * spb);
     return { startSec: sSec, endSec: eSec, startBar: startB, endBar: endB };
    }
    function computeScoreClipTrimFade(score, scoreTimeSec) {
     const b = getScoreClipTrimBoundsSec(score);
     if (!b) return 1;
     const fadeW = 0.18;
     if (scoreTimeSec < b.startSec - fadeW || scoreTimeSec > b.endSec + fadeW) return 0;
     if (scoreTimeSec < b.startSec) return Math.max(0, (scoreTimeSec - (b.startSec - fadeW)) / fadeW);
     if (scoreTimeSec > b.endSec) return Math.max(0, ((b.endSec + fadeW) - scoreTimeSec) / fadeW);
     return 1;
    }
    function isScoreTimeInsideClipTrim(score, scoreTimeSec) {
     const b = getScoreClipTrimBoundsSec(score);
     if (!b) return true;
     return scoreTimeSec >= b.startSec && scoreTimeSec <= b.endSec;
    }
    if (typeof window !== 'undefined') {
     window.applyVideoBackgroundBlurPass = applyVideoBackgroundBlurPass;
     window.getScoreClipTrimBoundsSec = getScoreClipTrimBoundsSec;
     window.isScoreTimeInsideClipTrim = isScoreTimeInsideClipTrim;
    }
    if (typeof window !== 'undefined') window.loadLocalVideoFile = loadLocalVideoFile;
    document.getElementById('btnPickLocalVideo').addEventListener('click', () => document.getElementById('fileInputLocalVideo').click());
    document.getElementById('fileInputLocalVideo').addEventListener('change', (e) => {
     const f = e.target.files && e.target.files[0];
     if (f) loadLocalVideoFile(f);
     e.target.value = '';
    });
    document.getElementById('btnGen4KDemoClip').addEventListener('click', () => {
     const wave=document.getElementById('vidWave');wave.generation=(wave.generation||0)+1;wave.hidden=true;resetVideoAnchors();
     pauseVideoStudioPlayback();
     state.vidUsingSynthetic4K = true;state.clipDemo=false;state.vidOvBox.background='black';refreshClipControls();
     state._synthVidTime = 0;
     syncVideoStudioDurationToActiveScore(true);
     applyVideoStudioAspectRatioSync(state.vidAspectMode === 'native_vid' ? 'sync_stage' : state.vidAspectMode, false);
     document.getElementById('vidResTag').textContent = `纯黑底画布 · 整曲 ${state.vidTrimOut.toFixed(1)}s`;
     renderVideoCompositeFrame(0, true);
     showToast(`已切换为纯黑底画布（整曲 ${state.vidTrimOut.toFixed(1)}s）`);
    });
    document.querySelectorAll('.vid-aspect-btn').forEach((b) => {
     b.addEventListener('click', () => {
      applyVideoStudioAspectRatioSync(b.dataset.vidaspect, true);
      showToast(`剪辑画幅已切换为：${b.textContent.trim()}`);
     });
    });
    document.getElementById('btnSyncFullScoreDur').addEventListener('click', () => {
     syncVideoStudioDurationToActiveScore(true);
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     showToast(`已同步整首曲谱完整时长：${state.vidTrimOut.toFixed(1)} 秒`);
    });
    document.getElementById('btnApplyCustomDur').addEventListener('click', () => {
     const val = Math.max(2, Math.min(900, Number(document.getElementById('vidCustomDurInput').value) || 15));
     state.vidTrimOut = +val.toFixed(1);
     state._userManuallyTrimmedOut = true;
     document.getElementById('vidDurTimeLabel').textContent = `${state.vidTrimOut.toFixed(1)}s`;
     document.getElementById('trimOutReadout').textContent = `${state.vidTrimOut.toFixed(1)}s`;
     showToast(`已将剪辑/导出总时长设为 ${state.vidTrimOut.toFixed(1)}s`);
    });
    document.getElementById('toggleVidLoopBg').addEventListener('click', () => {
     const nextLoop = !state.vidLoopBgToFullScore;
     const sc = getActiveScore();
     if (sc && typeof TimelineClipEngine !== 'undefined' && typeof TimelineClipEngine.setVideoEndMode === 'function') {
      TimelineClipEngine.setVideoEndMode(sc, nextLoop ? 'loop' : 'hold');
     } else {
      state.vidLoopBgToFullScore = nextLoop;
      syncVideoOverlayControlsUI();
      syncVideoStudioDurationToActiveScore(false);
     }
    });
    function seekVideoStudioTo(targetSec, opts = {}) {
     const curScore = getActiveScore();
     const totalDur = Math.max(0.5, getVideoStudioTotalTimelineDuration());
     const t = Math.max(0, Math.min(totalDur, Number(targetSec) || 0));
     state._synthVidTime = t;
     state.mixPreviousTime = null;
     const spd = Math.max(0.25, Math.min(2.5, Number(state.speed) || 1.0));
     if (state.vidElement && !state.vidUsingSynthetic4K && state.vidElement.duration > 0.15) {
      const res = (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.resolveVideoFrameAt)
       ? TimelineClipEngine.resolveVideoFrameAt(curScore, t, state.vidElement.duration, Boolean(state.vidLoopBgToFullScore))
       : { active: true, srcTime: Math.min(state.vidElement.duration - 0.02, t), hold: false };
      if (res.active) {
       try {
        if (Math.abs((state.vidElement.currentTime || 0) - res.srcTime) > 0.02) {
         state.vidElement.currentTime = res.srcTime;
        }
       } catch (_) {}
      } else if (!state.vidElement.paused) {
       try { state.vidElement.pause(); } catch (_) {}
      }
     }
     renderVideoCompositeFrame(t, false);
     const dur = Math.max(1, Number(state.vidTrimOut) || totalDur);
     const lbl = document.getElementById('vidCurTimeLabel');
     if (lbl) lbl.textContent = `${t.toFixed(1)}s`;
     const sl = document.getElementById('vidTimelineSlider');
     if (sl) sl.value = Math.round((t / dur) * 1000);
     if (isVidPlaying && curScore) {
      if (typeof BgmRuntime !== 'undefined' && BgmRuntime?.buffers?.has?.(curScore.id)) {
       BgmRuntime.start(curScore, t, spd);
      }
      if (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.shouldUsePcmVideoAudio?.(curScore)) {
       TimelineClipEngine.startVideoAudioPlayback(curScore, t, spd);
      }
     }
     window.WorkbenchShell?.updateLcd?.(curScore, alignedScoreTime(t));
     if (!opts.skipJy) window.JianyingTimeline?.updatePlayhead?.(t, false);
    }
    window.seekVideoStudioTo = seekVideoStudioTo;
    window.isVideoStudioPlaying = () => Boolean(isVidPlaying);
    document.getElementById('btnVidPlayPause').addEventListener('click', async () => {
     if (isVidPlaying) {
      pauseVideoStudioPlayback();
     } else {
      isVidPlaying = true;
      window.MixMasterEngine?.LiveMixBus.startLoop();
      state._lastVidRafTs = 0;
      state.mixPreviousTime = null;
      document.getElementById('vidIconPlay').classList.add('hidden');
      document.getElementById('vidIconPause').classList.remove('hidden');
      window.WorkbenchShell?.syncPlayButtons?.(true);
      window.JianyingTimeline?.syncPlayState?.(true);
      const curScore = getActiveScore();
      const curVidT = getVideoStudioCurrentTime();
      const spd = Math.max(0.25, Math.min(2.5, Number(state.speed) || 1.0));
      if (typeof BgmRuntime !== 'undefined' && BgmRuntime) {
       if (BgmRuntime.buffers.has(curScore.id)) BgmRuntime.start(curScore, curVidT, spd);
       BgmRuntime.updateLiveMix(curScore, spd);
      }
      const usePcmVid = Boolean(typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.shouldUsePcmVideoAudio?.(curScore));
      if (usePcmVid) {
       TimelineClipEngine.startVideoAudioPlayback(curScore, curVidT, spd);
      }
      if (state.vidElement && !state.vidUsingSynthetic4K) {
       if (usePcmVid) {
        state.vidElement.muted = true;
       } else if (!state.isExporting && typeof MixMasterEngine !== 'undefined' && MixMasterEngine?.LiveMixBus) {
        try {
         ensureAudio();
         if (audioCtx) MixMasterEngine.LiveMixBus.attachVideoElement(audioCtx, state.vidElement, curScore);
        } catch (_) {}
        const vg = BgmRuntime?.getEffectiveMixGains ? BgmRuntime.getEffectiveMixGains(curScore).video : 1;
        state.vidElement.volume = Math.max(0, Math.min(1, vg));
        state.vidElement.muted = vg <= 0.001;
       }
       state.vidElement.loop = false;
       const res = (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.resolveVideoFrameAt)
        ? TimelineClipEngine.resolveVideoFrameAt(curScore, curVidT, state.vidElement.duration, Boolean(state.vidLoopBgToFullScore))
        : { active: true, srcTime: curVidT, hold: false, speed: 1 };
       if (res.active && !res.hold) {
        try {
         state.vidElement.currentTime = res.srcTime;
         state.vidElement.playbackRate = Math.max(0.25, Math.min(4, spd * (res.speed || 1)));
         await state.vidElement.play();
        } catch (_) {}
       }
      }
      vidRafId = requestAnimationFrame(stepVideoStudioLoop);
     }
    });
    document.getElementById('vidTimelineSlider').addEventListener('input', (e) => {
     const dur = Math.max(1, state.vidTrimOut);
     const t = (Number(e.target.value) / 1000) * dur;
     seekVideoStudioTo(t);
    });
    document.getElementById('btnSetTrimIn').addEventListener('click', () => {
     const t = getVideoStudioCurrentTime();
     state.vidTrimIn = Math.max(0, Math.min(state.vidTrimOut - 0.5, +t.toFixed(2)));
     document.getElementById('trimInReadout').textContent = `${state.vidTrimIn.toFixed(1)}s`;
     showToast(`已设剪辑入点：${state.vidTrimIn.toFixed(2)}s`);
    });
    document.getElementById('btnSetTrimOut').addEventListener('click', () => {
     const t = getVideoStudioCurrentTime();
     if (t > state.vidTrimIn + 0.4) {
      state.vidTrimOut = +t.toFixed(2);
      state._userManuallyTrimmedOut = true;
      document.getElementById('vidDurTimeLabel').textContent = `${state.vidTrimOut.toFixed(1)}s`;
      document.getElementById('trimOutReadout').textContent = `${state.vidTrimOut.toFixed(1)}s`;
      document.getElementById('vidCustomDurInput').value = state.vidTrimOut.toFixed(1);
      showToast(`已设剪辑出点：${state.vidTrimOut.toFixed(2)}s`);
     }
    });
    document.getElementById('btnResetTrim').addEventListener('click', () => {
     syncVideoStudioDurationToActiveScore(true);
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     showToast(`已重置入出点并恢复整曲时长 ${state.vidTrimOut.toFixed(1)}s`);
    });
    function adjustVideoScoreBpm(delta) {
     const s = getActiveScore();
     s.editBpm = Math.max(30, Math.min(260, +((s.editBpm||s.bpm) + delta).toFixed(1)));
     document.getElementById('vidBpmReadout').textContent = `${s.editBpm} BPM`;
     persistScoreToBrowserCache(s);
     syncVideoStudioDurationToActiveScore(false);
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     if (window.OsfTempoSync && typeof window.OsfTempoSync.refreshBanner === 'function') window.OsfTempoSync.refreshBanner();
    }
    const vbElClick = document.getElementById('vidBpmReadout');
    if (vbElClick) {
     vbElClick.style.cursor = 'pointer';
     vbElClick.title = '点击打开速度 BPM 与视频自动测速对齐面板';
     vbElClick.addEventListener('click', () => {
      if (window.OsfTempoSync && typeof window.OsfTempoSync.openPopover === 'function') {
       window.OsfTempoSync.openPopover(vbElClick);
      }
     });
    }
    document.getElementById('btnVidBpmMinus1').addEventListener('click', () => adjustVideoScoreBpm(-1));
    document.getElementById('btnVidBpmMinusHalf').addEventListener('click', () => adjustVideoScoreBpm(-0.5));
    document.getElementById('btnVidBpmPlusHalf').addEventListener('click', () => adjustVideoScoreBpm(0.5));
    document.getElementById('btnVidBpmPlus1').addEventListener('click', () => adjustVideoScoreBpm(1));
    document.getElementById('btnSyncBeat1Now').addEventListener('click', () => {
     state.vidScoreOffsetSec = +getVideoStudioCurrentTime().toFixed(3);
     const s=getActiveScore();
     const sync = typeof ensureScoreAudioSync === 'function' ? ensureScoreAudioSync(s) : null;
     if (sync) { sync.downbeatSec = state.vidScoreOffsetSec; sync.anchors = []; }
     s.editStart=state.vidScoreOffsetSec;s.editAnchors=[];persistScoreToBrowserCache(s);
     state.videoAnchors=[];renderAnchorList();
     if (window.TimelineDock && typeof window.TimelineDock.refresh === 'function') window.TimelineDock.refresh();
     renderVideoCompositeFrame(state.vidScoreOffsetSec, false);
     showToast(`已将视频 ${state.vidScoreOffsetSec.toFixed(2)}s 对齐为曲谱第 1 小节第 1 拍！`);
    });
    function resetVideoAnchors(){
     state.vidScoreOffsetSec=0;state.videoAnchors=[];
     const s=typeof getActiveScore==='function'?getActiveScore():null;
     if(s&&typeof ensureScoreAudioSync==='function'){const sync=ensureScoreAudioSync(s);sync.downbeatSec=0;sync.anchors=[];}
     renderAnchorList();
     if (window.TimelineDock && typeof window.TimelineDock.refresh === 'function') window.TimelineDock.refresh();
    }
    function renderAnchorList(){
     const list=document.getElementById('vidAnchors');list.replaceChildren();
     const s=typeof getActiveScore==='function'?getActiveScore():null;
     const sync=(s&&typeof ensureScoreAudioSync==='function')?ensureScoreAudioSync(s):null;
     const anchors=sync&&sync.anchors.length?sync.anchors.map(a=>({bar:a.bar,time:a.timeSec,scoreId:s.id})):(state.videoAnchors||[]);
     for(const a of anchors){const b=document.createElement('button');b.textContent=`第 ${a.bar} 小节 · ${(a.time??a.timeSec??0).toFixed(2)}s ×`;b.title='移除此对拍点';b.onclick=()=>{state.videoAnchors=(state.videoAnchors||[]).filter(p=>p.bar!==a.bar);if(sync){sync.anchors=sync.anchors.filter(p=>p.bar!==a.bar);s.editAnchors=sync.anchors.map(x=>({bar:x.bar,time:x.timeSec,scoreId:s.id}));persistScoreToBrowserCache(s);}renderAnchorList();if(window.TimelineDock)window.TimelineDock.refresh();renderVideoCompositeFrame(getVideoStudioCurrentTime(),false);};list.append(b);}
    }
    function alignedScoreTime(time){
     const s=getActiveScore();
     if (typeof ScoreTimeMap !== 'undefined' && ScoreTimeMap && typeof ScoreTimeMap.mediaTimeToScoreTime === 'function') {
      const sync = ensureScoreAudioSync(s);
      if (!sync.anchors.length && state.videoAnchors?.length) {
       sync.downbeatSec = state.vidScoreOffsetSec || 0;
       sync.anchors = state.videoAnchors.filter(p => p.scoreId === s.id).map(p => ({ bar: p.bar, beat: 0, timeSec: p.time }));
      }
      return ScoreTimeMap.mediaTimeToScoreTime(s, time);
     }
     const points=[{time:state.vidScoreOffsetSec||0,scoreTime:0},...(state.videoAnchors||[]).filter(p=>p.scoreId===s.id).map(p=>({time:p.time,scoreTime:getMeasureStartBeat(s,p.bar-1)*getSecPerBeat(s)}))];
     let left=points[0];for(const right of points.slice(1)){if(time<=right.time)return left.scoreTime+(time-left.time)*(right.scoreTime-left.scoreTime)/(right.time-left.time);left=right;}
     return left.scoreTime+(time-left.time)*(s.editBpm||s.bpm)/s.bpm;
    }
    document.getElementById('addVideoAnchor').onclick=()=>{
     const s=getActiveScore(),bar=Number(document.getElementById('vidAnchorBar').value),time=getVideoStudioCurrentTime();
     if(!Number.isInteger(bar)||bar<2||bar>s.measures.length){showToast('请选择工程中的小节');return;}
     const points=(state.videoAnchors||[]).filter(p=>p.bar!==bar && p.scoreId===s.id).concat({bar,time,scoreId:s.id}).sort((a,b)=>a.bar-b.bar);
     if(points.some((p,i)=>p.time<=(i?points[i-1].time:state.vidScoreOffsetSec||0))){showToast('视频时间应按小节顺序递增');return;}
     state.videoAnchors=points;s.editAnchors=points;
     if (typeof ensureScoreAudioSync === 'function') {
      const sync = ensureScoreAudioSync(s);
      sync.downbeatSec = state.vidScoreOffsetSec || 0;
      sync.anchors = points.map(p => ({ bar: p.bar, beat: 0, timeSec: p.time }));
     }
     persistScoreToBrowserCache(s);renderAnchorList();
     if (window.TimelineDock && typeof window.TimelineDock.refresh === 'function') window.TimelineDock.refresh();
     renderVideoCompositeFrame(time,false);
    };
    (() => {
     const vc = document.getElementById('videoCompositeCanvas');
     let dragMode = null; // 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e' | 'metro'
     let downClientX = 0, downClientY = 0, maxMovePx = 0, startedInsideOv = false, startedOnMetro = false;
     let startPt = null, startBox = null;
     let startMetroOff = null;
     let dragLayerId = null, startLayerPos = null, startLayersJson = null;
     const hitTestCompositeMode = (pt) => {
      if (typeof OverlayLayersEngine !== 'undefined' && typeof OverlayLayersEngine.hitTest === 'function') {
       const lh = OverlayLayersEngine.hitTest(vc, pt.nx, pt.ny);
       if (lh) return { mode: 'layer', layerId: lh.id, insideOv: false, onMetro: false };
      }
      const mr = vc._lastMetroRect;
      if (mr && mr.active && mr.cw > 0 && mr.ch > 0) {
       const mpx = pt.nx * mr.cw, mpy = pt.ny * mr.ch;
       if (mpx >= mr.x - 6 && mpx <= mr.x + mr.w + 6 && mpy >= mr.y - 6 && mpy <= mr.y + mr.h + 6) {
        return { mode: 'metro', insideOv: false, onMetro: true };
       }
      }
      const lr = vc._lastOverlayRect;
      if (!lr || !(lr.cw > 0 && lr.ch > 0)) return { mode: 'move', insideOv: true, onMetro: false };
      const px = pt.nx * lr.cw, py = pt.ny * lr.ch;
      const insideOv = px >= lr.ovX - 6 && px <= lr.ovX + lr.ovW + 6 && py >= lr.ovY - 6 && py <= lr.ovY + lr.ovH + 6;
      const tolX = Math.max(16, lr.cw * 0.028);
      const tolY = Math.max(16, lr.ch * 0.032);
      const nearL = Math.abs(px - lr.ovX) <= tolX && py >= lr.ovY - tolY && py <= lr.ovY + lr.ovH + tolY;
      const nearR = Math.abs(px - (lr.ovX + lr.ovW)) <= tolX && py >= lr.ovY - tolY && py <= lr.ovY + lr.ovH + tolY;
      const nearT = Math.abs(py - lr.ovY) <= tolY && px >= lr.ovX - tolX && px <= lr.ovX + lr.ovW + tolX;
      const nearB = Math.abs(py - (lr.ovY + lr.ovH)) <= tolY && px >= lr.ovX - tolX && px <= lr.ovX + lr.ovW + tolX;
      if (nearT && nearL) return { mode: 'nw', insideOv: true, onMetro: false };
      if (nearT && nearR) return { mode: 'ne', insideOv: true, onMetro: false };
      if (nearB && nearL) return { mode: 'sw', insideOv: true, onMetro: false };
      if (nearB && nearR) return { mode: 'se', insideOv: true, onMetro: false };
      if (nearL) return { mode: 'w', insideOv: true, onMetro: false };
      if (nearR) return { mode: 'e', insideOv: true, onMetro: false };
      if (nearT) return { mode: 'n', insideOv: true, onMetro: false };
      if (nearB) return { mode: 's', insideOv: true, onMetro: false };
      return { mode: 'move', insideOv, onMetro: false };
     };
     const cursorForMode = (md) => {
      if (md === 'nw' || md === 'se') return 'nwse-resize';
      if (md === 'ne' || md === 'sw') return 'nesw-resize';
      if (md === 'w' || md === 'e') return 'ew-resize';
      if (md === 'n' || md === 's') return 'ns-resize';
      return 'grab';
     };
     const getPt = (e) => {
      const touch = e.touches && e.touches[0];
      const clientX = touch ? touch.clientX : e.clientX;
      const clientY = touch ? touch.clientY : e.clientY;
      if (window.OsfViewport && typeof window.OsfViewport.mapClientPoint === 'function') {
       const mp = window.OsfViewport.mapClientPoint(clientX, clientY, vc);
       return { nx: mp.nx, ny: mp.ny };
      }
      const r = vc.getBoundingClientRect();
      return {
       nx: (clientX - r.left) / Math.max(1, r.width),
       ny: (clientY - r.top) / Math.max(1, r.height)
      };
     };
     const onDown = (e) => {
      const curScore = getActiveScore();
      if (curScore?.layoutConfig?.modules?.scoreOverlay?.locked) return;
      const srcEv = e.touches && e.touches[0] ? e.touches[0] : e;
      downClientX = srcEv.clientX || 0;
      downClientY = srcEv.clientY || 0;
      maxMovePx = 0;
      const pt = getPt(e);
      startPt = pt;
      startBox = { ...state.vidOvBox };
      const hit = hitTestCompositeMode(pt);
      dragMode = hit.mode;
      startedInsideOv = hit.insideOv;
      startedOnMetro = hit.onMetro;
     dragLayerId = null;
     startLayerPos = null;
     startLayersJson = null;
     if (dragMode === 'layer' && hit.layerId && curScore && typeof OverlayLayersEngine !== 'undefined') {
      const ol = OverlayLayersEngine.ensureScoreOverlayLayers(curScore);
      const it = ol.items.find((x) => x.id === hit.layerId);
      if (it && !it.locked) {
       dragLayerId = it.id;
       startLayerPos = { cx: it.cx, cy: it.cy };
       startLayersJson = JSON.stringify(ol);
       window.JianyingTimeline?.selectOverlayItem?.(it.id, false);
      } else {
       dragMode = null;
      }
     }
      if (dragMode === 'metro' && typeof MotionFxEngine !== 'undefined' && curScore) {
       const mv = MotionFxEngine.ensureScoreMetronomeVisual(curScore);
       startMetroOff = { x: Number(mv.offsetX) || 0, y: Number(mv.offsetY) || 0 };
      }
     };
     const onMove = (e) => {
      if (!dragMode || !startPt || !startBox) {
       if (e.target === vc) {
        const h = hitTestCompositeMode(getPt(e));
       vc.style.cursor = (h.onMetro || h.mode === 'layer') ? 'grab' : (h.insideOv ? cursorForMode(h.mode) : 'default');
       }
       return;
      }
      const srcEv = e.touches && e.touches[0] ? e.touches[0] : e;
      const mvDist = Math.hypot((srcEv.clientX || 0) - downClientX, (srcEv.clientY || 0) - downClientY);
      if (mvDist > maxMovePx) maxMovePx = mvDist;
      if (mvDist < 5 && maxMovePx < 5) return;
      if (e.cancelable) e.preventDefault();
      const pt = getPt(e);
      const dx = pt.nx - startPt.nx;
      const dy = pt.ny - startPt.ny;
     if (dragMode === 'layer' && dragLayerId && startLayerPos && typeof OverlayLayersEngine !== 'undefined') {
      const scL = getActiveScore();
      if (scL) {
       let ncx = Math.max(0.04, Math.min(0.96, startLayerPos.cx + dx));
       let ncy = Math.max(0.04, Math.min(0.96, startLayerPos.cy + dy));
       if (Math.abs(ncx - 0.5) < 0.015) ncx = 0.5;
       if (Math.abs(ncy - 0.5) < 0.015) ncy = 0.5;
       OverlayLayersEngine.updateItemLive(scL, dragLayerId, { cx: +ncx.toFixed(3), cy: +ncy.toFixed(3) });
       renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
      }
      return;
     }
      if (dragMode === 'metro' && startMetroOff && typeof MotionFxEngine !== 'undefined') {
       const scM = getActiveScore();
       if (scM) {
        const mv = MotionFxEngine.ensureScoreMetronomeVisual(scM);
        const mr = vc._lastMetroRect || { cw: 1280, ch: 720 };
        const mSc = Math.max(0.48, Math.min(1.45, Math.min(mr.cw, mr.ch) / 560)) * Math.max(0.65, Math.min(1.7, Number(mv.scale) || 1));
        mv.offsetX = Math.max(-280, Math.min(280, Math.round(startMetroOff.x + (dx * mr.cw) / mSc)));
        mv.offsetY = Math.max(-220, Math.min(220, Math.round(startMetroOff.y + (dy * mr.ch) / mSc)));
        renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
       }
       return;
      }
      if (dragMode === 'move') {
       const rawCx = Math.max(0.05, Math.min(0.95, startBox.cx + dx));
       const rawCy = Math.max(0.06, Math.min(0.94, startBox.cy + dy));
       if (window.WindowController && typeof window.WindowController.snapOverlayDrag === 'function') {
        const snapped = window.WindowController.snapOverlayDrag(rawCx, rawCy, state.vidOvBox);
        state.vidOvBox.cx = snapped.cx;
        state.vidOvBox.cy = snapped.cy;
       } else {
        state.vidOvBox.cx = rawCx;
        state.vidOvBox.cy = rawCy;
       }
      } else {
       let wP = startBox.widthPct;
       let hP = startBox.heightPct;
       let ncx = startBox.cx;
       let ncy = startBox.cy;
       if (dragMode.includes('e')) {
        wP = Math.max(25, Math.min(100, startBox.widthPct + dx * 100));
        ncx = startBox.cx + (wP - startBox.widthPct) / 200;
       } else if (dragMode.includes('w')) {
        wP = Math.max(25, Math.min(100, startBox.widthPct - dx * 100));
        ncx = startBox.cx - (wP - startBox.widthPct) / 200;
       }
       if (dragMode.includes('s')) {
        hP = Math.max(10, Math.min(85, startBox.heightPct + dy * 100));
        ncy = startBox.cy + (hP - startBox.heightPct) / 200;
       } else if (dragMode.includes('n')) {
        hP = Math.max(10, Math.min(85, startBox.heightPct - dy * 100));
        ncy = startBox.cy - (hP - startBox.heightPct) / 200;
       }
       state.vidOvBox.widthPct = Math.round(wP);
       state.vidOvBox.heightPct = Math.round(hP);
       state.vidOvBox.cx = +Math.max(0.05, Math.min(0.95, ncx)).toFixed(3);
       state.vidOvBox.cy = +Math.max(0.06, Math.min(0.94, ncy)).toFixed(3);
      }
      syncVideoOverlayControlsUI();
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     };
     const onUp = () => {
      if (dragMode === 'layer' && dragLayerId && typeof OverlayLayersEngine !== 'undefined') {
       const scL = getActiveScore();
       if (scL && startLayersJson && maxMovePx >= 5) {
        OverlayLayersEngine.commitSnapshotUndo(scL, '移动图文图层', startLayersJson);
       } else if (maxMovePx < 5) {
        window.JianyingTimeline?.selectOverlayItem?.(dragLayerId, true);
       }
       dragMode = null;
       dragLayerId = null;
       startLayerPos = null;
       startLayersJson = null;
       return;
      }
      const wasShortClick = Boolean(dragMode && maxMovePx < 5 && (startedInsideOv || startedOnMetro));
      const wasMetroClick = Boolean(startedOnMetro && maxMovePx < 5);
      const wasMetroDrag = Boolean(dragMode === 'metro' && maxMovePx >= 5);
      if (wasMetroDrag) {
       const scM = getActiveScore();
       if (scM) persistScoreToBrowserCache(scM);
      } else if (dragMode && startBox) {
       const prevBox = { ...startBox };
       const nextBox = { ...state.vidOvBox };
       if (!wasShortClick) saveClipPlacement();
       if (window.WindowController && typeof window.WindowController.clearSnapGuides === 'function') {
        window.WindowController.clearSnapGuides();
        renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
       }
       if (window.CommandHistory && (prevBox.cx !== nextBox.cx || prevBox.cy !== nextBox.cy || prevBox.widthPct !== nextBox.widthPct || prevBox.heightPct !== nextBox.heightPct)) {
        window.CommandHistory.push(
         '调整叠谱窗口',
         () => { Object.assign(state.vidOvBox, prevBox); saveClipPlacement(); syncVideoOverlayControlsUI(); window.WindowController?.refresh?.(); renderVideoCompositeFrame(getVideoStudioCurrentTime(), false); },
         () => { Object.assign(state.vidOvBox, nextBox); saveClipPlacement(); syncVideoOverlayControlsUI(); window.WindowController?.refresh?.(); renderVideoCompositeFrame(getVideoStudioCurrentTime(), false); }
        );
       }
       if (!wasShortClick) window.WindowController?.refresh?.();
      }
      dragMode = null;
      startMetroOff = null;
      startedOnMetro = false;
      if (wasShortClick && window.WorkbenchShell?.toggleSyncOverlayQuickBar) {
       window.WorkbenchShell.toggleSyncOverlayQuickBar(vc._lastOverlayRect || null, wasMetroClick ? 'metronome' : '');
      }
     };
     vc.addEventListener('mousedown', onDown);
     window.addEventListener('mousemove', onMove);
     window.addEventListener('mouseup', onUp);
     vc.addEventListener('touchstart', onDown, { passive: true });
     vc.addEventListener('touchmove', onMove, { passive: false });
     window.addEventListener('touchend', onUp);
    })();
    document.querySelectorAll('.vid-ovpos-btn').forEach((b) => {
     b.addEventListener('click', () => {
      const p = b.dataset.ovpos;
      if (p === 'bottom') { state.vidOvBox.cx = 0.50; state.vidOvBox.cy = 0.80; state.vidOvBox.widthPct = 94; state.vidOvBox.heightPct = 26; }
      else if (p === 'top') { state.vidOvBox.cx = 0.50; state.vidOvBox.cy = 0.16; state.vidOvBox.widthPct = 94; state.vidOvBox.heightPct = 26; }
      else { state.vidOvBox.cx = 0.72; state.vidOvBox.cy = 0.76; state.vidOvBox.widthPct = 52; state.vidOvBox.heightPct = 36; }
      document.querySelectorAll('.vid-ovpos-btn').forEach(x => {
       x.className = x === b
        ? 'vid-ovpos-btn py-1.5 rounded-xl bg-[#1D1D1F] text-white text-[11px] font-semibold'
        : 'vid-ovpos-btn py-1.5 rounded-xl bg-white border border-black/[0.08] text-[#1D1D1F] text-[11px] font-medium';
      });
      syncVideoOverlayControlsUI();
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     });
    });
    document.querySelectorAll('.vid-ovstyle-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.vidOvBox.style = b.dataset.ovstyle;
      if (b.dataset.ovstyle === 'pure-white') {
       state.vidOvBox.inkColor = '#FFFFFF';
       state.vidOvBox.customInkActive = true;
       document.getElementById('pickerVidInkColor').value = '#FFFFFF';
      } else if (b.dataset.ovstyle === 'frosted-light') {
       state.vidOvBox.inkColor = '#1D1D1F';
       state.vidOvBox.customInkActive = false;
       document.getElementById('pickerVidInkColor').value = '#1D1D1F';
      } else if (b.dataset.ovstyle === 'frosted-dark') {
       state.vidOvBox.inkColor = '#FFFFFF';
       state.vidOvBox.customInkActive = true;
       document.getElementById('pickerVidInkColor').value = '#FFFFFF';
      }
      document.querySelectorAll('.vid-ovstyle-btn').forEach(x => {
       x.className = x === b
        ? 'vid-ovstyle-btn py-1.5 rounded-xl bg-[#0071E3] text-white text-[11px] font-semibold'
        : 'vid-ovstyle-btn py-1.5 rounded-xl bg-white border border-black/[0.08] text-[#1D1D1F] text-[11px] font-medium';
      });
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     });
    });
    document.querySelectorAll('.vid-ovflag-btn').forEach((b) => {
     b.addEventListener('click', () => {
      const k = b.dataset.ovflag;
      state.overlayShowFlags[k] = !state.overlayShowFlags[k];
      syncVideoOverlayControlsUI();
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     });
    });
    document.querySelectorAll('.vid-ink-swatch').forEach((sw) => {
     sw.addEventListener('click', () => {
      state.vidOvBox.inkColor = sw.dataset.inkhex;
      state.vidOvBox.customInkActive = true;
      document.getElementById('pickerVidInkColor').value = sw.dataset.inkhex;
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     });
    });
    document.getElementById('pickerVidInkColor').addEventListener('input', (e) => {
     state.vidOvBox.inkColor = e.target.value;
     state.vidOvBox.customInkActive = true;
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.querySelectorAll('.vid-acc-swatch').forEach((sw) => {
     sw.addEventListener('click', () => {
      state.vidOvBox.accentColor = sw.dataset.acchex;
      document.getElementById('pickerVidAccentColor').value = sw.dataset.acchex;
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     });
    });
    document.getElementById('pickerVidAccentColor').addEventListener('input', (e) => {
     state.vidOvBox.accentColor = e.target.value;
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('sliderVidWidthPct').addEventListener('input', (e) => {
     state.vidOvBox.widthPct = Number(e.target.value);
     syncVideoOverlayControlsUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('sliderVidHeightPct').addEventListener('input', (e) => {
     state.vidOvBox.heightPct = Number(e.target.value);
     syncVideoOverlayControlsUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('sliderVidOvScale').addEventListener('input', (e) => {
     state.vidOvBox.scale = Number(e.target.value) / 100;
     syncVideoOverlayControlsUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('sliderVidOvAlpha').addEventListener('input', (e) => {
     state.vidOvBox.alpha = Number(e.target.value) / 100;
     syncVideoOverlayControlsUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('sliderVidScoreOpacity').addEventListener('input', (e) => {
     state.vidOvBox.scoreOpacity = Number(e.target.value) / 100;
     syncVideoOverlayControlsUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('sliderVidHorizPos').addEventListener('input', (e) => {
     state.vidOvBox.cx = Number(e.target.value) / 100;
     syncVideoOverlayControlsUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('sliderVidVertPos').addEventListener('input', (e) => {
     state.vidOvBox.cy = Number(e.target.value) / 100;
     syncVideoOverlayControlsUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('toggleOrigSingleRowIsolate').addEventListener('click', () => {
     state.origIsolateSingleRow = !(state.origIsolateSingleRow !== false);
     syncVideoOverlayControlsUI();
     syncTransportUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('selectVidLockRow').addEventListener('change', (e) => {
     state.origLockedRowIndex = Number(e.target.value);
     state.origSmoothedCamY = null;
     syncTransportUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('sliderVidRowTop').addEventListener('input', (e) => {
     state.rowPadOffsets.top = Number(e.target.value);
     const s1 = document.getElementById('sliderRowPadTop');
     const l1 = document.getElementById('lblRowPadTop');
     if (s1) s1.value = e.target.value;
     if (l1) l1.textContent = `${Number(e.target.value) >= 0 ? '+' : ''}${e.target.value}%`;
     syncVideoOverlayControlsUI();
     syncTransportUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('sliderVidRowBot').addEventListener('input', (e) => {
     state.rowPadOffsets.bottom = Number(e.target.value);
     const s2 = document.getElementById('sliderRowPadBot');
     const l2 = document.getElementById('lblRowPadBot');
     if (s2) s2.value = e.target.value;
     if (l2) l2.textContent = `${Number(e.target.value) >= 0 ? '+' : ''}${e.target.value}%`;
     syncVideoOverlayControlsUI();
     syncTransportUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('sliderVidRowShift').addEventListener('input', (e) => {
     state.rowShiftY = Number(e.target.value);
     syncVideoOverlayControlsUI();
     syncTransportUI();
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    function syncPianoFlowButtonsUI() {
     document.querySelectorAll('.piano-flow-btn').forEach((b) => {
      const on = b.dataset.pflow === (state.pianoFlowDirection || 'down');
      b.className = on
       ? 'piano-flow-btn py-1.5 rounded-lg bg-[#0071E3] text-white text-[10.5px] font-semibold shadow-sm'
       : 'piano-flow-btn py-1.5 rounded-lg bg-white border border-black/[0.08] text-[#1D1D1F] text-[10.5px] font-medium';
     });
    }
    document.querySelectorAll('.piano-flow-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.pianoFlowDirection = b.dataset.pflow;
      syncPianoFlowButtonsUI();
      syncTransportUI();
      if (state.videoStudioInitialized) renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
      showToast(state.pianoFlowDirection === 'up' ? '已切换为：上引浮升瀑布流（琴键置顶，光块向上触键）' : '已切换为：下引落键瀑布流（琴键置底，光块向下落键）');
     });
    });
    const selPLook = document.getElementById('selPianoLookahead');
    if (selPLook) selPLook.addEventListener('change', (e) => {
     state.pianoLookaheadBeats = Number(e.target.value) || 4;
     syncTransportUI();
     if (state.videoStudioInitialized) renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    const selPRange = document.getElementById('selPianoKeyRange');
    if (selPRange) selPRange.addEventListener('change', (e) => {
     state.pianoKeyRangeMode = e.target.value;
     syncTransportUI();
     if (state.videoStudioInitialized) renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    const selPLbl = document.getElementById('selPianoNoteLabel');
    if (selPLbl) selPLbl.addEventListener('change', (e) => {
     state.pianoNoteLabelMode = e.target.value;
     syncTransportUI();
     if (state.videoStudioInitialized) renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.querySelectorAll('.ss-algo-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.vidSupersampleAlgo = b.dataset.ssalgo;
      document.querySelectorAll('.ss-algo-btn').forEach(x => {
       x.className = x === b
        ? 'ss-algo-btn w-full p-2.5 rounded-xl border border-[#0071E3] bg-white text-left shadow-sm'
        : 'ss-algo-btn w-full p-2.5 rounded-xl border border-black/[0.08] bg-white/80 text-left';
      });
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), true);
     });
    });
    document.getElementById('vidOutResSelect').addEventListener('change', e => { state.vidOutRes = Number(e.target.value) || 1080; });
    document.getElementById('vidSuperTimingSelect').addEventListener('change', e => {
     state.vidSuperTiming = e.target.value;
     renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
    });
    document.getElementById('btnCancelCompExport').addEventListener('click', () => { state.vidCancelExport = true; });
    document.getElementById('btnExportCompositeVideo').addEventListener('click', async () => {
     if (state.isExporting) return;
     pauseVideoStudioPlayback();
     const hw = state.hwProfile || detectSmartHardwareProfile();
     const score = getActiveScore();
     const fps = 30;
     const trimDur = Math.max(1/30, state.vidTrimOut - state.vidTrimIn);
     const source=clipBackground()==='video'&&!state.vidUsingSynthetic4K?state.vidElement:null;
     const mixGains = (typeof BgmRuntime !== 'undefined' && BgmRuntime) ? BgmRuntime.getEffectiveMixGains(score) : { bgm: 0, video: 1, synth: 1, metro: 0 };
     const recordScore=!score.matteOnly&&score.mixSound!==false&&(mixGains.synth ?? 1) > 0.001;
     const hasBgmTrack = typeof BgmRuntime !== 'undefined' && BgmRuntime && BgmRuntime.buffers.has(score.id) && mixGains.bgm > 0.001;
     const oldTime=source?.currentTime, oldLoop=source?.loop, oldMuted=source?.muted, oldVol=source?.volume, oldRate=source?.playbackRate;
     let outputStream;
     let {width:outW,height:outH}=clipExportSize();
     const strip=flowId('clipRange').value==='strip';
     const fullCanvas=strip?document.createElement('canvas'):null;
     const crop=clipRect(outW,outH);
     if(strip){fullCanvas.width=outW;fullCanvas.height=outH;outW=Math.max(2,Math.ceil(crop.width/2)*2);outH=Math.max(2,Math.ceil(crop.height/2)*2);}
     const outCnv = document.createElement('canvas');
     function paint(t){
      withExportFonts(() => renderVideoCompositeFrame(t,true,fullCanvas || outCnv));
      if(strip){const g=outCnv.getContext('2d');g.clearRect(0,0,outW,outH);g.drawImage(fullCanvas,crop.x,crop.y,crop.width,crop.height,0,0,crop.width,crop.height);}
     }
     outCnv.width = outW; outCnv.height = outH;
     const pBox = document.getElementById('compExportProgressBox');
     const pBar = document.getElementById('compExportBarFill');
     const pPct = document.getElementById('compExportPctText');
     const pTxt = document.getElementById('compExportStatusText');
     const btnCancel = document.getElementById('btnCancelCompExport');
     const btnRunTxt = document.getElementById('btnExportCompText');
     state.isExporting = true;
     state.vidCancelExport = false;
     pBox.classList.remove('hidden');
     btnCancel.classList.remove('hidden');
     btnRunTxt.textContent = `正在合成全片 (${trimDur.toFixed(1)}s)...`;
     const algoLabel = state.vidSupersampleAlgo === 'zscale_dither'
      ? 'zscale线性光+抖动'
      : (state.vidSupersampleAlgo === 'lanczos_std' ? 'Lanczos超采' : '直出');
     try {
      await loadScoreFonts();
      const totalFrames = Math.max(1, Math.ceil(trimDur * fps));
      if(clipBackground()==='alpha'){
       const _expGains = (typeof BgmRuntime !== 'undefined' && BgmRuntime?.getEffectiveMixGains) ? BgmRuntime.getEffectiveMixGains(score) : { video: 0 };
       const hasVidAudForAlpha = Boolean(state.vidElement && !state.vidUsingSynthetic4K && typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.hasDecodedVideoAudio?.(score) && (_expGains.video || 0) > 0.001 && score.mixSound !== false);
       const blob=await encodeAlphaClip(outCnv,paint,score,recordScore||hasBgmTrack||hasVidAudForAlpha,trimDur,fps,(pct)=>{pPct.textContent=`${pct}%`;pBar.style.width=`${pct}%`;});
       if(blob)triggerDownloadOrShare(blob,`${score.title}_${outW}x${outH}_透明.webm`,'video/webm');
       return;
      }
      if (!source && !recordScore && !hasBgmTrack && document.getElementById('mixFormat').value!=='video/webm' && ('VideoEncoder' in window) && window.Mp4Muxer && (await VideoEncoder.isConfigSupported({codec:'avc1.42001f',width:outW,height:outH,bitrate:5500000,framerate:fps})).supported) {
       const avcList = ['avc1.42001f', 'avc1.4d0028', 'avc1.640028'];
       let chosenCfg = null;
       const br = hw.isIOS ? 5_500_000 : 8_500_000;
       for (const cStr of avcList) {
        try {
         const cand = { codec: cStr, width: outW, height: outH, bitrate: br, framerate: fps };
         const sup = await VideoEncoder.isConfigSupported(cand);
         if (sup && sup.supported) { chosenCfg = cand; break; }
        } catch (_) {}
       }
       if (!chosenCfg) throw new Error('FALLBACK_COMP_REC');
       const muxer = new window.Mp4Muxer.Muxer({
        target: new window.Mp4Muxer.ArrayBufferTarget(),
        video: { codec: 'avc', width: outW, height: outH },
        fastStart: 'in-memory'
       });
       let encErr = null;
       const encoder = new VideoEncoder({
        output: (ch, meta) => { try { muxer.addVideoChunk(ch, meta); } catch (e) { encErr = e; } },
        error: (e) => { encErr = e; }
       });
       encoder.configure(chosenCfg);
       const seekVideoExact = (v, targetSec) => new Promise((res) => {
        const fRes = (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.resolveVideoFrameAt)
         ? TimelineClipEngine.resolveVideoFrameAt(score, targetSec, v.duration, Boolean(state.vidLoopBgToFullScore))
         : null;
        if (fRes && !fRes.active) { res(); return; }
        const effSec = fRes ? fRes.srcTime : ((state.vidLoopBgToFullScore && v.duration > 0.2) ? (targetSec % v.duration) : Math.min(v.duration || targetSec, targetSec));
        if (Math.abs(v.currentTime - effSec) < 0.008) { res(); return; }
        const done = () => { v.removeEventListener('seeked', done); res(); };
        v.addEventListener('seeked', done);
        v.currentTime = effSec;
        setTimeout(done, 180);
       });
       const frameDurUs = Math.round(1_000_000 / fps);
       for (let i = 0; i < totalFrames; i++) {
        if (state.vidCancelExport || encErr) break;
        let wCnt = 0;
        while (encoder.encodeQueueSize > hw.maxSafeQueue && wCnt < 150) {
         await new Promise(r => setTimeout(r, 8));
         wCnt++;
        }
        const tSec = state.vidTrimIn + (i / fps);
        if (state.vidElement && !state.vidUsingSynthetic4K) {
         await seekVideoExact(state.vidElement, tSec);
        }
        paint(tSec);
        const vf = new VideoFrame(outCnv, { timestamp: Math.round(i * (1_000_000 / fps)), duration: frameDurUs });
        encoder.encode(vf, { keyFrame: i % fps === 0 });
        vf.close();
        if (i % 4 === 0 || i === totalFrames - 1) {
         const pct = Math.min(99, Math.max(1, Math.round(((i + 1) / totalFrames) * 100)));
         pBar.style.width = `${pct}%`;
         pPct.textContent = `${pct}%`;
         pTxt.textContent = `[${algoLabel}] 已合成 ${i + 1}/${totalFrames} 帧 (${outW}×${outH} · 共 ${trimDur.toFixed(1)}s)...`;
         await new Promise(r => setTimeout(r, hw.isMobile ? 4 : 0));
        }
       }
       if (!state.vidCancelExport && !encErr) {
        await encoder.flush();
        encoder.close();
        muxer.finalize();
        const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
        pBar.style.width = '100%'; pPct.textContent = '100%';
        triggerDownloadOrShare(blob, `${score.title}_${algoLabel}_${trimDur.toFixed(0)}s.mp4`, 'video/mp4');
        showToast(`导出成功！已完成 ${trimDur.toFixed(1)}s 全片合成 (${outW}×${outH})`);
       } else {
        try { encoder.close(); } catch (_) {}
        if (state.vidCancelExport) showToast('已取消叠谱视频导出');
       }
      } else {
       const stream = outputStream=outCnv.captureStream(fps);
       let bus;
       let liveBusTap = null;
       let mixVideoDest = null;
       let mixBgmDest = null;
      const expMixGains = (typeof BgmRuntime !== 'undefined' && BgmRuntime?.getEffectiveMixGains)
       ? BgmRuntime.getEffectiveMixGains(score)
       : { video: 1, bgm: 1, synth: 1, metro: 0 };
      const usePcmExportVid = Boolean(source && typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.hasDecodedVideoAudio?.(score) && (TimelineClipEngine.shouldUsePcmVideoAudio(score) || expMixGains.video <= 0.001));
      const wantVidAudio = Boolean(source && (expMixGains.video ?? 1) > 0.001);
      if(wantVidAudio||recordScore||hasBgmTrack){
       ensureAudio();await audioCtx.resume();
       bus=audioCtx.createMediaStreamDestination();
       bus.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
       const liveMix = typeof MixMasterEngine !== 'undefined' ? MixMasterEngine?.LiveMixBus : null;
       const mixNodes = liveMix?.ensure ? liveMix.ensure(audioCtx, score) : null;
       if (mixNodes && mixNodes.masterOut) {
        liveMix.startLoop?.();
        mixNodes.masterOut.connect(bus);
        liveBusTap = mixNodes.masterOut;
        state._activeLiveBusTapCleanup = () => { try { mixNodes.masterOut.disconnect(bus); } catch (_) {} };
        mixVideoDest = liveMix.getVideoInput(audioCtx, score) || bus;
        mixBgmDest = liveMix.getBgmInput(audioCtx, score) || bus;
        if (recordScore) { scoreRecordingBus = liveMix.getKeyInput(audioCtx, score) || bus; state.mixPreviousTime = null; }
       } else if (recordScore) {
        scoreRecordingBus = bus; state.mixPreviousTime = null;
       }
      }
       let initRes = null;
       if(source){
        ensureAudio();await audioCtx.resume();
        if (usePcmExportVid || !wantVidAudio) {
         source.muted = true;
        } else {
         source.muted = false;
         source.volume = Math.max(0, Math.min(1, expMixGains.video ?? 1));
         const attachedToMix = Boolean(liveBusTap && typeof MixMasterEngine !== 'undefined' && MixMasterEngine?.LiveMixBus?.attachVideoElement?.(audioCtx, source, score));
         if (!attachedToMix) {
          if(!source._studioAudio){source._studioAudio=audioCtx.createMediaElementSource(source);source._studioAudio.connect(audioCtx.destination);}
          if (bus) { source._studioAudio.connect(bus); source._recordBus=bus; }
         }
        }
        source.loop = false;
        initRes = (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.resolveVideoFrameAt)
         ? TimelineClipEngine.resolveVideoFrameAt(score, state.vidTrimIn, source.duration, Boolean(state.vidLoopBgToFullScore))
         : { active: true, srcTime: isFinite(source.duration) ? Math.min(source.duration, state.vidTrimIn) : state.vidTrimIn, hold: false, speed: 1 };
        if (initRes.active) {
         if(Math.abs(source.currentTime-initRes.srcTime)>.005){await new Promise(resolve=>{source.addEventListener('seeked',resolve,{once:true});source.currentTime=initRes.srcTime;setTimeout(resolve,250);});}
        }
       }
       paint(state.vidTrimIn);
       const chunks = [];
       const mimeType=document.getElementById('mixFormat').value;
       const rec = new MediaRecorder(stream,mimeType?{mimeType}:{});
       rec.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
       await new Promise((resolve,reject) => {
        rec.onstop = resolve;
        rec.onerror=e=>{clearInterval(iv);reject(e.error||Error('录像失败'));};
        rec.start(200);
        if (source && initRes && initRes.active && !initRes.hold) {
         source.playbackRate = Math.max(0.25, Math.min(4, initRes.speed || 1));
         source.play().catch(()=>{});
        }
        if (hasBgmTrack && bus) {
         BgmRuntime.start(score, state.vidTrimIn, 1.0, mixBgmDest || bus);
        }
        if (usePcmExportVid && wantVidAudio && bus && typeof TimelineClipEngine !== 'undefined') {
         TimelineClipEngine.startVideoAudioPlayback(score, state.vidTrimIn, 1.0, mixVideoDest || bus, { maxEndSec: state.vidTrimIn + trimDur + 0.5 });
        }
      const _stIn=alignedScoreTime(state.vidTrimIn)+.0001;
      if(recordScore)monitorMix(_stIn);
        const t0 = performance.now();
        const iv = setInterval(() => {
         const el = (performance.now() - t0) / 1000;
         if (state.vidCancelExport || el >= trimDur) {
          clearInterval(iv); rec.stop(); return;
         }
         const curExpT = state.vidTrimIn + el;
         if (source && typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.resolveVideoFrameAt) {
          const fr = TimelineClipEngine.resolveVideoFrameAt(score, curExpT, source.duration, Boolean(state.vidLoopBgToFullScore));
          if (fr.active && !fr.hold) {
           const er = Math.max(0.25, Math.min(4, fr.speed || 1));
           if (Math.abs((source.playbackRate || 1) - er) > 0.02) source.playbackRate = er;
           if (Math.abs((source.currentTime || 0) - fr.srcTime) > 0.22) { try { source.currentTime = fr.srcTime; } catch (_) {} }
           if (source.paused) { try { source.play().catch(()=>{}); } catch (_) {} }
          } else {
           if (!source.paused) { try { source.pause(); } catch (_) {} }
           if (fr.active && fr.hold && Math.abs((source.currentTime || 0) - fr.srcTime) > 0.06) { try { source.currentTime = fr.srcTime; } catch (_) {} }
          }
         }
         try {paint(curExpT);}
         catch (error) {clearInterval(iv);rec.stop();reject(error);return;}
      const _stEl=alignedScoreTime(curExpT);
      if(recordScore)monitorMix(_stEl);
         const pct = Math.min(99, Math.round((el / trimDur) * 100));
         pBar.style.width = `${pct}%`; pPct.textContent = `${pct}%`;
        }, 33);
       });
       if (!state.vidCancelExport && chunks.length) {
        const type=rec.mimeType.split(';')[0];triggerDownloadOrShare(new Blob(chunks,{type}),`${score.title}_${algoLabel}.${type.includes('mp4')?'mp4':'webm'}`,type);
       }
       if (liveBusTap && bus) { try { liveBusTap.disconnect(bus); } catch (_) {} liveBusTap = null; }
      }
     } catch(error){showToast(`导出失败：${error.message}`);} finally {
     if (typeof state._activeLiveBusTapCleanup === 'function') { try { state._activeLiveBusTapCleanup(); } catch (_) {} state._activeLiveBusTapCleanup = null; }
     if (typeof BgmRuntime !== 'undefined' && BgmRuntime) BgmRuntime.stop();
     if (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.stopVideoAudioPlayback) TimelineClipEngine.stopVideoAudioPlayback();
      scoreRecordingBus=null;state.mixPreviousTime=null;
      if(source){source.pause();if(source._recordBus){source._studioAudio.disconnect(source._recordBus);delete source._recordBus;}source.loop=oldLoop;if(typeof oldMuted==='boolean')source.muted=oldMuted;if(Number.isFinite(oldVol))source.volume=oldVol;if(Number.isFinite(oldRate))source.playbackRate=oldRate;source.currentTime=oldTime;}
      outputStream?.getTracks().forEach(t=>t.stop());
      outCnv.width = 0; outCnv.height = 0;
      state.isExporting = false;
      btnCancel.classList.add('hidden');
      btnRunTxt.textContent = '一键超采合成并导出叠谱视频';
      setTimeout(() => { pBox.classList.add('hidden'); pBar.style.width = '0%'; }, 1400);
     }
    });
    const FX_MODE_LABELS = {
     combo_cinema: '特效:合奏',
     condense:     '特效:预示',
     shatter:      '特效:短线',
     glow:         '特效:流光',
     fade_ripple:  '特效:余波',
     off:          '特效:关闭'
    };
    const FX_FULL_NAMES = {
     combo_cinema: '合奏回弹',
     condense:     '入拍预示',
     shatter:      '击点短线',
     glow:         '余振光晕',
     fade_ripple:  '单圈余波',
     off:          '已关闭全部光效（纯净极简矢量模式）'
    };
    function syncStandingAndFxUI() {
     const isSt = state.cameraMode === 'standing';
     const stBtn = document.getElementById('btnToggleStandingMode');
     if (stBtn) {
      stBtn.className = isSt
       ? 'h-6 px-2.5 rounded-full bg-[#0071E3] text-white text-[10.5px] font-semibold flex items-center gap-1 shadow-sm apple-transition'
       : 'h-6 px-2.5 rounded-full text-[#1D1D1F] hover:bg-black/[0.05] text-[10.5px] font-semibold flex items-center gap-1 apple-transition';
     }
     const fxLbl = document.getElementById('fxModeShortLabel');
     const fxBtn = document.getElementById('btnCycleVisualFX');
     if (fxLbl) fxLbl.textContent = FX_MODE_LABELS[state.standingFxMode] || '特效:合奏';
     if (fxBtn) {
      fxBtn.className = state.standingFxMode === 'off'
       ? 'h-6 px-2 rounded-full bg-black/[0.05] text-[#6E6E73] text-[10px] font-medium flex items-center gap-0.5 apple-transition'
       : 'h-6 px-2 rounded-full bg-[#0071E3]/12 text-[#0071E3] text-[10px] font-semibold flex items-center gap-0.5 apple-transition';
     }
     document.querySelectorAll('.camera-mode-btn').forEach((x) => {
      const on = x.dataset.camera === state.cameraMode;
      if (x.dataset.camera === 'standing') {
       x.className = on
        ? 'camera-mode-btn col-span-2 p-2.5 rounded-xl border-2 border-[#0071E3] bg-[#0071E3]/[0.09] text-left shadow-sm'
        : 'camera-mode-btn col-span-2 p-2.5 rounded-xl border border-black/[0.08] bg-white/80 text-left';
      } else {
       x.className = on
        ? 'camera-mode-btn p-2 rounded-xl border border-[#1D1D1F] bg-white text-left'
        : 'camera-mode-btn p-2 rounded-xl border border-black/[0.08] bg-white/70 text-left';
      }
     });
     document.querySelectorAll('.st-style-btn').forEach((b) => {
      const on = b.dataset.ststyle === state.standingStyle;
      b.className = on
       ? 'st-style-btn py-1.5 rounded-lg bg-[#1D1D1F] text-white text-[10.5px] font-semibold'
       : 'st-style-btn py-1.5 rounded-lg bg-white text-[#1D1D1F] border border-black/[0.06] text-[10.5px] font-medium';
     });
     document.querySelectorAll('.fx-mode-btn').forEach((b) => {
      const on = b.dataset.fxmode === state.standingFxMode;
      b.className = on
       ? 'fx-mode-btn py-1.5 rounded-lg bg-[#0071E3] text-white text-[10.5px] font-semibold shadow-sm'
       : 'fx-mode-btn py-1.5 rounded-lg bg-white text-[#1D1D1F] border border-black/[0.06] text-[10.5px] font-medium';
     });
     const isAlphaRaw = state.renderSource === 'raw_alpha_dark' || state.renderSource === 'raw_alpha_white';
     const alphaBtn = document.getElementById('btnToggleOrigTransparent');
     const alphaTxt = document.getElementById('origAlphaBtnText');
     if (alphaBtn) {
      alphaBtn.className = isAlphaRaw
       ? 'h-7 px-2.5 rounded-full bg-[#0071E3] text-white text-[10.5px] font-semibold flex items-center gap-1 shadow-sm apple-transition shrink-0'
       : 'h-7 px-2.5 rounded-full bg-white hover:bg-black/[0.04] border border-black/[0.08] text-[10.5px] font-semibold text-[#1D1D1F] flex items-center gap-1 shadow-sm apple-transition shrink-0';
     }
     if (alphaTxt) {
      alphaTxt.textContent = state.renderSource === 'raw_alpha_white' ? '原谱白墨透' : (state.renderSource === 'raw_alpha_dark' ? '原谱黑墨透' : '原谱抠透');
     }
    }
    document.getElementById('btnToggleStandingMode').addEventListener('click', () => {
     if (state.cameraMode === 'standing') {
      state.cameraMode = 'page';
      showToast('已切回标准横向动态谱视图');
     } else {
      state.renderSource = 'engraved';
      state.cameraMode = 'standing';
      syncRenderSourceButtons();
      showToast('已开启「立式和弦把位印记谱」：进小节先印底印，弹到哪颗亮哪颗！');
     }
     syncStandingAndFxUI();
     resizeStage();
    });
    document.getElementById('btnCycleVisualFX').addEventListener('click', () => {
     const order = ['combo_cinema', 'condense', 'shatter', 'glow', 'fade_ripple', 'off'];
     const idx = order.indexOf(state.standingFxMode || 'combo_cinema');
     state.standingFxMode = order[(idx + 1) % order.length];
     if (state.cameraMode !== 'standing' && state.renderSource === 'engraved' && state.standingFxMode !== 'off') {
      state.cameraMode = 'standing';
     }
     syncStandingAndFxUI();
     syncTransportUI();
     showToast(FX_FULL_NAMES[state.standingFxMode]);
    });
    document.querySelectorAll('.st-style-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.standingStyle = b.dataset.ststyle;
      state.cameraMode = 'standing';
      state.renderSource = 'engraved';
      syncRenderSourceButtons();
      syncStandingAndFxUI();
      syncTransportUI();
     });
    });
    document.querySelectorAll('.fx-mode-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.standingFxMode = b.dataset.fxmode;
      syncStandingAndFxUI();
      syncTransportUI();
      showToast(FX_FULL_NAMES[state.standingFxMode]);
     });
    });
    document.getElementById('btnToggleOrigTransparent').addEventListener('click', async () => {
     const s = getActiveScore();
     const imgs = await hydrateScoreImages(s);
     if (!imgs.length) {
      showToast('请先导入 JPG 图片或 PDF 曲谱，即可一键剥离白底转为超清透明谱！');
      return;
     }
     if (state.renderSource === 'raw_alpha_dark') {
      state.renderSource = 'raw_alpha_white';
      state.theme = 'alpha-light';
      showToast('已切换为「原谱纯白亮墨 · 全透明底」（可直接叠在暗场实拍视频上）');
     } else if (state.renderSource === 'raw_alpha_white') {
      state.renderSource = 'engraved';
      state.theme = 'paper-white';
      showToast('已切回「路一：AI 识谱重构高清矢量谱」');
     } else {
      state.renderSource = 'raw_alpha_dark';
      state.theme = 'alpha-ink';
      showToast('已开启「原谱智能抠底透明化」：已自动剥离白底与浅水印，保留清晰墨迹！');
     }
     syncRenderSourceButtons();
     syncStandingAndFxUI();
     resizeStage();
    });
    document.getElementById('sliderMatteClean').addEventListener('input', (e) => {
     state.matteCleanStrength = Number(e.target.value) || 42;
     syncTransportUI();
     if (state.activeWorkspace === 'videostudio') {
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     }
    });
    document.querySelectorAll('.vid-kind-btn').forEach((b) => {
     b.addEventListener('click', async () => {
      const k = b.dataset.vidkind;
      if (k === 'orig_alpha') {
       const imgs = await hydrateScoreImages(getActiveScore());
       if (!imgs.length) {
        showToast('当前为内置数字谱无原图，导入 JPG 或超清 PDF 后即可直接抠透叠进视频！');
        return;
       }
      }
      state.vidOverlayKind = k;
      if (k === 'standing' && state.vidOvBox.heightPct < 38) {
       state.vidOvBox.heightPct = 52;
       state.vidOvBox.widthPct = Math.min(82, state.vidOvBox.widthPct);
      } else if (k !== 'standing' && state.vidOvBox.heightPct > 42) {
       state.vidOvBox.heightPct = 26;
       state.vidOvBox.widthPct = 94;
      }
      syncVideoOverlayControlsUI();
      if (k === 'standing') {
       state.vidOvBox.cx = 0.80;
       state.vidOvBox.cy = 0.54;
      } else if (state.vidOvBox.cx > 0.72) {
       state.vidOvBox.cx = 0.50;
       state.vidOvBox.cy = 0.82;
      }
      document.querySelectorAll('.vid-kind-btn').forEach((x) => {
       x.className = x === b
        ? 'vid-kind-btn h-7 px-2.5 rounded-full bg-[#1D1D1F] text-white text-[11px] font-semibold'
        : 'vid-kind-btn h-7 px-2.5 rounded-full text-[#1D1D1F] text-[11px] font-medium';
      });
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     });
    });
