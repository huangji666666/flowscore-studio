// OpenScoreFlow v25.0 Pure TypedArray Alpha Matte & Watermark Cleanroom Engine
// Runs identically inside a Web Worker or synchronously on the main thread.

function parseHexRgb(hex, fallback) {
  if (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex)) {
    return [
      parseInt(hex.slice(1, 3), 16),
      parseInt(hex.slice(3, 5), 16),
      parseInt(hex.slice(5, 7), 16)
    ];
  }
  return fallback;
}

function estimateLocalPaperMap(lum, w, h, cropL, cropT, cropR, cropB, shadowLift = 0) {
  const minDim = Math.max(16, Math.min(w, h));
  const liftFactor = 1 + Math.max(0, Math.min(100, Number(shadowLift) || 0)) / 75;
  const tileSize = Math.max(12, Math.min(64, Math.round(minDim / (10 * liftFactor))));
  const cols = Math.max(1, Math.ceil(w / tileSize));
  const rows = Math.max(1, Math.ceil(h / tileSize));
  const grid = new Float32Array(cols * rows);
  const hist = new Uint32Array(256);
  let globalSum = 0;
  let globalCnt = 0;

  for (let ty = 0; ty < rows; ty++) {
    const y0 = Math.max(cropT, ty * tileSize);
    const y1 = Math.min(cropB, (ty + 1) * tileSize);
    for (let tx = 0; tx < cols; tx++) {
      const x0 = Math.max(cropL, tx * tileSize);
      const x1 = Math.min(cropR, (tx + 1) * tileSize);
      if (x1 <= x0 || y1 <= y0) {
        grid[ty * cols + tx] = -1;
        continue;
      }
      hist.fill(0);
      let cnt = 0;
      const stepY = y1 - y0 > 32 ? 2 : 1;
      const stepX = x1 - x0 > 32 ? 2 : 1;
      for (let y = y0; y < y1; y += stepY) {
        const rowOff = y * w;
        for (let x = x0; x < x1; x += stepX) {
          hist[lum[rowOff + x]]++;
          cnt++;
        }
      }
      if (!cnt) {
        grid[ty * cols + tx] = -1;
        continue;
      }
      const target = Math.max(1, Math.floor(cnt * 0.14));
      let acc = 0;
      let paper = 242;
      for (let v = 255; v >= 90; v--) {
        acc += hist[v];
        if (acc >= target) {
          paper = v;
          break;
        }
      }
      paper = Math.max(125, paper);
      grid[ty * cols + tx] = paper;
      globalSum += paper;
      globalCnt++;
    }
  }

  const fallbackPaper = globalCnt > 0 ? Math.max(140, globalSum / globalCnt) : 242;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] < 0) grid[i] = fallbackPaper;
  }

  if (cols > 1 || rows > 1) {
    const smooth = new Float32Array(grid.length);
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        let sum = 0;
        let wSum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = ty + dy;
          if (ny < 0 || ny >= rows) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = tx + dx;
            if (nx < 0 || nx >= cols) continue;
            const wt = dx === 0 && dy === 0 ? 4 : (dx === 0 || dy === 0 ? 2 : 1);
            sum += grid[ny * cols + nx] * wt;
            wSum += wt;
          }
        }
        smooth[ty * cols + tx] = sum / wSum;
      }
    }
    return { grid: smooth, cols, rows, tileSize };
  }
  return { grid, cols, rows, tileSize };
}

function applyUnsharpLum(lum, w, h, amount) {
  const strength = Math.max(0, Math.min(100, Number(amount) || 0)) / 50;
  if (strength <= 0.01 || w < 3 || h < 3) return lum;
  const out = new Uint8Array(lum.length);
  out.set(lum);
  for (let y = 1; y < h - 1; y++) {
    const r0 = (y - 1) * w;
    const r1 = y * w;
    const r2 = (y + 1) * w;
    for (let x = 1; x < w - 1; x++) {
      const blur = (
        lum[r0 + x - 1] + (lum[r0 + x] << 1) + lum[r0 + x + 1] +
        (lum[r1 + x - 1] << 1) + (lum[r1 + x] << 2) + (lum[r1 + x + 1] << 1) +
        lum[r2 + x - 1] + (lum[r2 + x] << 1) + lum[r2 + x + 1]
      ) >> 4;
      const v = Math.round(lum[r1 + x] + (lum[r1 + x] - blur) * strength);
      out[r1 + x] = v < 0 ? 0 : (v > 255 ? 255 : v);
    }
  }
  return out;
}

function erodeAlpha(alpha, w, h, radius) {
  const r = Math.max(1, Math.min(3, Math.round(radius)));
  const tmp = new Uint8Array(alpha.length);
  const out = new Uint8Array(alpha.length);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let best = 255;
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      for (let xx = x0; xx <= x1; xx++) {
        const v = alpha[row + xx];
        if (v < best) best = v;
      }
      tmp[row + x] = best;
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      let best = 255;
      for (let yy = y0; yy <= y1; yy++) {
        const v = tmp[yy * w + x];
        if (v < best) best = v;
      }
      out[y * w + x] = best;
    }
  }
  return out;
}

function buildAlphaVectorSvg(rgba, w, h, opts = {}) {
  const pad = Math.max(0, Math.min(40, Math.round(Number(opts.pad) || 0)));
  const ink = typeof opts.ink === 'string' && /^#[0-9a-fA-F]{6}$/.test(opts.ink) ? opts.ink : '#14171f';
  const threshold = Math.max(24, Math.min(220, Number(opts.threshold) || 96));
  const frame = Boolean(opts.frame);
  const parts = [];
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let x = 0;
    while (x < w) {
      if (rgba[(row + x) * 4 + 3] < threshold) {
        x++;
        continue;
      }
      const x0 = x;
      while (x < w && rgba[(row + x) * 4 + 3] >= threshold) x++;
      parts.push(`M${x0} ${y}h${x - x0}v1h${x0 - x}Z`);
    }
  }
  const outW = w + pad * 2;
  const outH = h + pad * 2;
  const frameEl = frame ? `<rect x="0.5" y="0.5" width="${outW - 1}" height="${outH - 1}" fill="none" stroke="${ink}" stroke-width="1"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${outW} ${outH}" width="${outW}" height="${outH}">${frameEl}<g transform="translate(${pad} ${pad})" fill="${ink}"><path d="${parts.join('')}"/></g></svg>`;
}

function sampleLocalPaper(map, x, y) {
  const gx = (x + 0.5) / map.tileSize - 0.5;
  const gy = (y + 0.5) / map.tileSize - 0.5;
  const x0 = Math.max(0, Math.min(map.cols - 1, Math.floor(gx)));
  const y0 = Math.max(0, Math.min(map.rows - 1, Math.floor(gy)));
  const x1 = Math.min(map.cols - 1, x0 + 1);
  const y1 = Math.min(map.rows - 1, y0 + 1);
  const fx = Math.max(0, Math.min(1, gx - x0));
  const fy = Math.max(0, Math.min(1, gy - y0));
  const row0 = y0 * map.cols;
  const row1 = y1 * map.cols;
  const top = map.grid[row0 + x0] * (1 - fx) + map.grid[row0 + x1] * fx;
  const bot = map.grid[row1 + x0] * (1 - fx) + map.grid[row1 + x1] * fx;
  return top * (1 - fy) + bot * fy;
}

function cleanEdgeFragments(alpha, w, h) {
  const seen = new Uint8Array(alpha.length);
  const queue = new Int32Array(alpha.length);
  const maxTinyArea = Math.max(24, Math.round(w * h * 0.001));

  function inspect(start) {
    if (alpha[start] < 24 || seen[start]) return;
    let count = 1;
    let left = w;
    let right = 0;
    let top = h;
    let bottom = 0;
    queue[0] = start;
    seen[start] = 1;
    for (let j = 0; j < count; j++) {
      const idx = queue[j];
      const x = idx % w;
      const y = (idx - x) / w;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) {
        const row = yy * w;
        for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) {
          const next = row + xx;
          if (alpha[next] >= 24 && !seen[next]) {
            seen[next] = 1;
            queue[count++] = next;
          }
        }
      }
    }
    const bw = right - left + 1;
    const bh = bottom - top + 1;
    if (bw < w * 0.28 && bh < h * 0.28 && count < maxTinyArea) {
      for (let j = 0; j < count; j++) alpha[queue[j]] = 0;
    }
  }

  for (let x = 0; x < w; x++) {
    inspect(x);
    inspect((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    inspect(y * w);
    inspect(y * w + w - 1);
  }
}

function paintStrokeMask(targetAlpha, sourceAlpha, w, h, strokes, isRestore) {
  if (!strokes || !strokes.length) return;
  const diag = Math.hypot(w, h);
  for (const stroke of strokes) {
    const pts = stroke && stroke.points;
    if (!pts || !pts.length) continue;
    const rPx = Math.max(2, Math.round((stroke.radiusNorm || 0.015) * diag));
    const rSq = rPx * rPx;
    const stamp = (cx, cy) => {
      const x0 = Math.max(0, Math.floor(cx - rPx));
      const x1 = Math.min(w - 1, Math.ceil(cx + rPx));
      const y0 = Math.max(0, Math.floor(cy - rPx));
      const y1 = Math.min(h - 1, Math.ceil(cy + rPx));
      for (let y = y0; y <= y1; y++) {
        const dy = y - cy;
        const dySq = dy * dy;
        const row = y * w;
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx;
          if (dx * dx + dySq <= rSq) {
            targetAlpha[row + x] = isRestore ? sourceAlpha[row + x] : 0;
          }
        }
      }
    };
    for (let i = 0; i < pts.length; i++) {
      const ax = pts[i][0] * w;
      const ay = pts[i][1] * h;
      stamp(ax, ay);
      if (i > 0) {
        const px = pts[i - 1][0] * w;
        const py = pts[i - 1][1] * h;
        const dist = Math.hypot(ax - px, ay - py);
        const steps = Math.max(1, Math.ceil(dist / Math.max(1, rPx * 0.45)));
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          stamp(px + (ax - px) * t, py + (ay - py) * t);
        }
      }
    }
  }
}

function dilateAlpha(alpha, w, h, radius) {
  const r = Math.max(1, Math.min(4, Math.round(radius)));
  const tmp = new Uint8Array(alpha.length);
  const out = new Uint8Array(alpha.length);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let best = 0;
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      for (let xx = x0; xx <= x1; xx++) {
        const v = alpha[row + xx];
        if (v > best) best = v;
      }
      tmp[row + x] = best;
    }
  }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      let best = 0;
      for (let yy = y0; yy <= y1; yy++) {
        const v = tmp[yy * w + x];
        if (v > best) best = v;
      }
      out[y * w + x] = best;
    }
  }
  return out;
}

function processMattePixels(rgba, w, h, options) {
  const cfg = options || {};
  const total = w * h;
  const cleanStrength = Math.max(0, Math.min(100, Number(cfg.cleanStrength ?? 38)));
  const watermarkCut = Math.max(0, Math.min(100, Number(cfg.watermarkCut ?? 22)));
  const removeColorStamps = cfg.removeColorStamps !== false;
  const stampSensitivity = Math.max(8, Math.min(90, Number(cfg.stampSensitivity ?? 24)));
  const strokeBoost = Math.max(-25, Math.min(45, Number(cfg.strokeBoost ?? 0)));
  const cleanEdges = cfg.cleanEdges !== false;
  const enhanceMode = cfg.enhanceMode || 'adaptive'; // 'adaptive' | 'sharp_print' | 'sauvola'
  const unsharpAmount = Math.max(0, Math.min(100, Number(cfg.unsharpAmount ?? 0)));
  const shadowLift = Math.max(0, Math.min(100, Number(cfg.shadowLift ?? 0)));
  const morphBoost = Math.max(-2, Math.min(2, Math.round(Number(cfg.morphBoost ?? 0))));
  const removeColors = Array.isArray(cfg.removeColors) ? cfg.removeColors : [];
  const cropTop = Math.max(0, Math.min(48, Number(cfg.top ?? 0))) / 100;
  const cropBot = Math.max(0, Math.min(48, Number(cfg.bottom ?? 0))) / 100;
  const cropLeft = Math.max(0, Math.min(48, Number(cfg.left ?? 0))) / 100;
  const cropRight = Math.max(0, Math.min(48, Number(cfg.right ?? 0))) / 100;
  const cropT = Math.round(h * cropTop);
  const cropB = Math.max(cropT + 1, Math.round(h * (1 - cropBot)));
  const cropL = Math.round(w * cropLeft);
  const cropR = Math.max(cropL + 1, Math.round(w * (1 - cropRight)));

  const effLum = new Uint8Array(total);
  const origAlpha = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const a = rgba[p + 3];
    origAlpha[i] = a;
    if (a < 8) {
      effLum[i] = 255;
      continue;
    }
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    let lum = (r * 77 + g * 150 + b * 29) >> 8;
    const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const chroma = maxC - minC;

    if (removeColorStamps && chroma >= stampSensitivity && maxC >= 82) {
      const blend = Math.min(1, (chroma - stampSensitivity + 12) / 36);
      lum = Math.round(lum + (maxC - lum) * blend);
    }

    if (removeColors.length && maxC >= 70) {
      for (let c = 0; c < removeColors.length; c++) {
        const target = removeColors[c];
        const dr = r - target.r;
        const dg = g - target.g;
        const db = b - target.b;
        const tol = target.tol || 42;
        const distSq = dr * dr + dg * dg + db * db;
        if (distSq <= tol * tol) {
          const weight = 1 - Math.sqrt(distSq) / tol;
          lum = Math.max(lum, Math.min(255, Math.round(lum + (255 - lum) * (0.7 + 0.3 * weight))));
          break;
        }
      }
    }

    effLum[i] = lum < 0 ? 0 : (lum > 255 ? 255 : lum);
  }

  const procLum = unsharpAmount > 0 ? applyUnsharpLum(effLum, w, h, unsharpAmount) : effLum;
  const paperMap = estimateLocalPaperMap(procLum, w, h, cropL, cropT, cropR, cropB, shadowLift);

  let bgCutNorm = 0.06 + cleanStrength * 0.0036 + watermarkCut * 0.0032;
  let inkSolidNorm = Math.min(0.92, bgCutNorm + Math.max(0.12, 0.34 - cleanStrength * 0.0018));
  let gamma = Math.max(0.45, Math.min(1.85, 0.88 - strokeBoost * 0.009));
  if (enhanceMode === 'sharp_print') {
    inkSolidNorm = Math.min(0.90, bgCutNorm + 0.11);
    gamma = Math.max(0.42, gamma * 0.82);
  } else if (enhanceMode === 'sauvola') {
    bgCutNorm = Math.max(0.04, bgCutNorm * 0.88);
    inkSolidNorm = Math.min(0.90, bgCutNorm + 0.16);
    gamma = Math.max(0.45, gamma * 0.88);
  }
  const rampSpan = Math.max(0.06, inkSolidNorm - bgCutNorm);
  const baseAlpha = new Uint8Array(total);

  for (let y = cropT; y < cropB; y++) {
    const row = y * w;
    for (let x = cropL; x < cropR; x++) {
      const idx = row + x;
      if (origAlpha[idx] < 8) continue;
      const paper = sampleLocalPaper(paperMap, x, y);
      const localCut = enhanceMode === 'sauvola'
        ? bgCutNorm * (0.76 + 0.24 * (paper / 245))
        : bgCutNorm;
      const darkness = (paper - procLum[idx]) / Math.max(36, paper - 14);
      if (darkness <= localCut) continue;
      let norm = (darkness - localCut) / rampSpan;
      if (norm > 1) norm = 1;
      const shaped = norm >= 1 ? 255 : Math.round(Math.pow(norm, gamma) * 255);
      baseAlpha[idx] = shaped < origAlpha[idx] ? shaped : origAlpha[idx];
    }
  }

  if (cleanEdges) {
    cleanEdgeFragments(baseAlpha, w, h);
  }

  if (morphBoost > 0) {
    const dilated = dilateAlpha(baseAlpha, w, h, morphBoost);
    baseAlpha.set(dilated);
  } else if (morphBoost < 0) {
    const eroded = erodeAlpha(baseAlpha, w, h, -morphBoost);
    baseAlpha.set(eroded);
  }

  const finalAlpha = new Uint8Array(baseAlpha);
  const eraseRects = Array.isArray(cfg.eraseRects) ? cfg.eraseRects : (Array.isArray(cfg.erase) ? cfg.erase : []);
  for (let i = 0; i < eraseRects.length; i++) {
    const [x0, y0, x1, y1] = eraseRects[i];
    const l = Math.max(0, Math.floor(Math.min(x0, x1) * w));
    const r = Math.min(w, Math.ceil(Math.max(x0, x1) * w));
    const t = Math.max(0, Math.floor(Math.min(y0, y1) * h));
    const b = Math.min(h, Math.ceil(Math.max(y0, y1) * h));
    for (let y = t; y < b; y++) {
      finalAlpha.fill(0, y * w + l, y * w + r);
    }
  }
  paintStrokeMask(finalAlpha, baseAlpha, w, h, cfg.eraseStrokes, false);
  paintStrokeMask(finalAlpha, baseAlpha, w, h, cfg.restoreStrokes, true);

  const inkMode = cfg.inkMode || 'dark';
  const inkRgb = inkMode === 'white'
    ? [255, 255, 255]
    : parseHexRgb(cfg.inkColor, [20, 23, 31]);
  const haloWidth = Math.max(0, Math.min(4, Number(cfg.haloWidth ?? 0)));
  const haloAlpha = haloWidth > 0 ? dilateAlpha(finalAlpha, w, h, haloWidth) : null;
  const haloRgb = parseHexRgb(cfg.haloColor, inkMode === 'white' ? [12, 16, 24] : [255, 255, 255]);
  const haloStrength = Math.max(0.15, Math.min(1, Number(cfg.haloOpacity ?? 0.78)));

  const out = new Uint8ClampedArray(total * 4);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const fgA = finalAlpha[i];
    if (!haloAlpha) {
      if (fgA === 0) continue;
      out[p] = inkRgb[0];
      out[p + 1] = inkRgb[1];
      out[p + 2] = inkRgb[2];
      out[p + 3] = fgA;
      continue;
    }
    const bgA = Math.round(haloAlpha[i] * haloStrength);
    if (fgA === 0 && bgA === 0) continue;
    if (fgA === 255) {
      out[p] = inkRgb[0];
      out[p + 1] = inkRgb[1];
      out[p + 2] = inkRgb[2];
      out[p + 3] = 255;
    } else if (fgA === 0) {
      out[p] = haloRgb[0];
      out[p + 1] = haloRgb[1];
      out[p + 2] = haloRgb[2];
      out[p + 3] = bgA;
    } else {
      const fa = fgA / 255;
      const ba = (bgA / 255) * (1 - fa);
      const oa = fa + ba;
      out[p] = Math.round((inkRgb[0] * fa + haloRgb[0] * ba) / oa);
      out[p + 1] = Math.round((inkRgb[1] * fa + haloRgb[1] * ba) / oa);
      out[p + 2] = Math.round((inkRgb[2] * fa + haloRgb[2] * ba) / oa);
      out[p + 3] = Math.round(oa * 255);
    }
  }
  return out;
}

async function processMatteInBackground(rgba, w, h, settings, signal) {
  try {
    const source = document.getElementById('matteWorkerSource').textContent;
    const result = await runLocalWorker(source, { rgba, w, h, settings }, [], signal);
    return new Uint8ClampedArray(result.rgba);
  } catch (err) {
    if (signal?.aborted) throw err;
    return processMattePixels(rgba, w, h, settings);
  }
}

if (typeof self !== 'undefined' && typeof self.document === 'undefined') {
  self.onmessage = ({ data }) => {
    try {
      const { id, rgba, w, h, settings } = data;
      const pixels = rgba instanceof Uint8ClampedArray ? rgba : new Uint8ClampedArray(rgba);
      const out = processMattePixels(pixels, w, h, settings);
      self.postMessage({ id, w, h, rgba: out.buffer }, [out.buffer]);
    } catch (err) {
      self.postMessage({ id: data && data.id, error: err && err.message ? err.message : String(err) });
    }
  };
}
