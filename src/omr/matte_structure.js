// OpenScoreFlow v26.0 Smart Score Structure Engine
// High-precision BPM/TimeSig/Title extraction, vertical barline segmentation,
// and chord-diagram crop box detection for original scores.

(function initMatteStructureEngine(globalScope) {
  function cleanTitleFromFilename(fileName) {
    const base = String(fileName || '未命名曲谱')
      .replace(/\.[^.]+$/, '')
      .replace(/[\[\(（【][^\]\)）】]*(?:吉他谱|六线谱|高清|原版|完整版|pdf|tab|gp\d?)[^\]\)）】]*[\]\)）】]/gi, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    return base || '未命名曲谱';
  }

  function parseBpmFromText(text) {
    const s = String(text || '');
    if (!s.trim()) return null;
    const patterns = [
      /(?:♩|♪|q|quarter|bpm|tempo|速度)\s*[=:：]?\s*(\d{2,3})(?:\s*bpm)?/i,
      /(\d{2,3})\s*bpm\b/i,
      /每分钟\s*(\d{2,3})\s*拍/,
      /=\s*(\d{2,3})(?!\d)/
    ];
    for (const re of patterns) {
      const m = s.match(re);
      if (m) {
        const val = Number(m[1]);
        if (Number.isFinite(val) && val >= 36 && val <= 240) return Math.round(val);
      }
    }
    return null;
  }

  function parseTimeSigFromText(text) {
    const s = String(text || '');
    const m = s.match(/\b(2|3|4|5|6|7|9|12)\s*\/\s*(2|4|8|16)\b/);
    if (m) return { beatsPerBar: Number(m[1]), beatUnit: Number(m[2]) };
    const cn = s.match(/([2346])\s*\/\s*([48])\s*拍/);
    if (cn) return { beatsPerBar: Number(cn[1]), beatUnit: Number(cn[2]) };
    return null;
  }

  function buildWorkGrayAndChroma(canvas, maxW = 1400) {
    const scale = Math.min(1, maxW / Math.max(1, canvas.width));
    const w = Math.max(16, Math.round(canvas.width * scale));
    const h = Math.max(16, Math.round(canvas.height * scale));
    let data = null;
    if (canvas._mockRgba && canvas.width === w && canvas.height === h) {
      data = canvas._mockRgba;
    } else {
      const tmp = document.createElement('canvas');
      tmp.width = w;
      tmp.height = h;
      const ctx = tmp.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(canvas, 0, 0, w, h);
      data = ctx.getImageData(0, 0, w, h).data;
      tmp.width = tmp.height = 0;
    }
    const gray = new Float32Array(w * h);
    const chroma = new Float32Array(w * h);
    for (let i = 0; i < gray.length; i++) {
      const r = data[i * 4];
      const g = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      const a = data[i * 4 + 3];
      if (a < 60) {
        gray[i] = 255;
        chroma[i] = 0;
      } else {
        gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
        chroma[i] = Math.max(r, g, b) - Math.min(r, g, b);
      }
    }
    return { gray, chroma, w, h };
  }

  // Estimate local background/watermark luminance on a 32px grid (82nd percentile)
  // so gray watermarks (e.g. "老A鼓谱") are never mistaken for black staff/barline ink.
  function buildLocalPaperGrid(gray, w, h, cell = 32) {
    const gw = Math.max(1, Math.ceil(w / cell));
    const gh = Math.max(1, Math.ceil(h / cell));
    const grid = new Float32Array(gw * gh);
    const hist = new Uint16Array(256);
    for (let gy = 0; gy < gh; gy++) {
      const y0 = gy * cell;
      const y1 = Math.min(h, y0 + cell);
      for (let gx = 0; gx < gw; gx++) {
        const x0 = gx * cell;
        const x1 = Math.min(w, x0 + cell);
        hist.fill(0);
        let total = 0;
        for (let y = y0; y < y1; y += 2) {
          const rowOff = y * w;
          for (let x = x0; x < x1; x += 2) {
            const v = Math.max(0, Math.min(255, Math.round(gray[rowOff + x])));
            hist[v]++;
            total++;
          }
        }
        const target = Math.max(1, Math.floor(total * 0.82));
        let acc = 0;
        let p82 = 245;
        for (let v = 0; v < 256; v++) {
          acc += hist[v];
          if (acc >= target) { p82 = v; break; }
        }
        grid[gy * gw + gx] = Math.max(150, p82);
      }
    }
    return { grid, gw, gh, cell };
  }

  function samplePaperLuma(paperGrid, x, y) {
    const gx = Math.max(0, Math.min(paperGrid.gw - 1, (x / paperGrid.cell) | 0));
    const gy = Math.max(0, Math.min(paperGrid.gh - 1, (y / paperGrid.cell) | 0));
    return paperGrid.grid[gy * paperGrid.gw + gx];
  }

  // Equidistant 5-line / 6-line horizontal staff comb detector.
  // Rejects thick 8th/16th hi-hat overhead beams and bass-drum beams by measuring
  // thin-stroke horizontal continuity across equidistant comb teeth.
  function refineSubpixelComb(thinRowScore, h, comb) {
    if (!comb) return comb;
    const n = comb.nLines || 5;
    let sumK = 0;
    let sumY = 0;
    let sumKK = 0;
    let sumKY = 0;
    let count = 0;
    for (let k = 0; k < n; k++) {
      const yc = Math.round(comb.topY + k * comb.gap);
      let num = 0;
      let den = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const yy = yc + dy;
        if (yy >= 1 && yy < h - 1) {
          const wgt = Math.max(0, thinRowScore[yy] || 0);
          num += yy * wgt;
          den += wgt;
        }
      }
      const ySub = den > 1e-4 ? num / den : yc;
      sumK += k;
      sumY += ySub;
      sumKK += k * k;
      sumKY += k * ySub;
      count++;
    }
    if (count >= 2) {
      const denom = count * sumKK - sumK * sumK;
      if (Math.abs(denom) > 1e-5) {
        const gapSub = (count * sumKY - sumK * sumY) / denom;
        const topSub = (sumY - gapSub * sumK) / count;
        if (Math.abs(gapSub - comb.gap) <= 1.2 && Math.abs(topSub - comb.topY) <= 2.0) {
          return {
            ...comb,
            topY: topSub,
            botY: topSub + gapSub * (n - 1),
            gap: gapSub
          };
        }
      }
    }
    return comb;
  }

  // Full-page equidistant 5/6-line staff system detector with right-to-left span recovery
  // so neither dense 10-row drum sheets nor strumming-arrow guitar sheets ever lose rows or truncate width.
  function detectPageStaffSystems(gray, chroma, paperGrid, w, h, contrastMin = 40) {
    const isDarkInk = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return false;
      const idx = y * w + x;
      if (chroma[idx] >= 68) return false;
      const pLuma = samplePaperLuma(paperGrid, x, y);
      return (pLuma - gray[idx]) >= contrastMin && gray[idx] < 194;
    };

    const xBody0 = Math.max(4, Math.round(w * 0.12));
    const xBody1 = Math.min(w - 5, Math.round(w * 0.88));
    const maxThinRun = Math.max(3, Math.round(h / 260));
    const thinRowScore = new Float32Array(h);
    for (let y = 3; y < h - 3; y++) {
      let thinHits = 0;
      let anyHits = 0;
      let samples = 0;
      for (let x = xBody0; x <= xBody1; x += 2) {
        samples++;
        if (!isDarkInk(x, y)) continue;
        anyHits++;
        let vRun = 1;
        for (let dy = 1; dy <= maxThinRun + 2; dy++) {
          if (isDarkInk(x, y - dy)) vRun++;
          else break;
        }
        for (let dy = 1; dy <= maxThinRun + 2; dy++) {
          if (isDarkInk(x, y + dy)) vRun++;
          else break;
        }
        if (vRun <= maxThinRun) thinHits += 1.0;
        else if (vRun <= maxThinRun + 2) thinHits += 0.38;
        else thinHits += 0.14;
      }
      const thinFrac = thinHits / Math.max(1, samples);
      const anyFrac = anyHits / Math.max(1, samples);
      thinRowScore[y] = thinFrac * 0.80 + Math.min(thinFrac * 1.4, anyFrac) * 0.20;
    }

    // Estimate dominant inter-line gap across page first to keep comb search fast and rock-steady
    const peaks = [];
    for (let y = 4; y < h - 4; y++) {
      const v = thinRowScore[y];
      if (v >= 0.17 && v >= thinRowScore[y - 1] && v >= thinRowScore[y + 1]) {
        if (!peaks.length || y - peaks[peaks.length - 1] >= 4) peaks.push(y);
        else if (v > thinRowScore[peaks[peaks.length - 1]]) peaks[peaks.length - 1] = y;
      }
    }
    const diffs = [];
    for (let i = 1; i < peaks.length; i++) {
      const d = peaks[i] - peaks[i - 1];
      if (d >= 4 && d <= 34) diffs.push(d);
    }
    diffs.sort((a, b) => a - b);
    const medGap = diffs.length >= 4 ? diffs[Math.floor(diffs.length * 0.45)] : 10;
    const minGap = Math.max(4.0, Math.floor((medGap * 0.55) * 4) / 4);
    const maxGap = Math.min(34.0, Math.ceil((medGap * 2.15) * 4) / 4);

    const allCandidates = [];
    for (let topY = 4; topY < h - 18; topY++) {
      if ((thinRowScore[topY] || 0) < 0.13 && (thinRowScore[topY + 1] || 0) < 0.13) continue;
      let bestAtY = null;
      for (const nLines of [5, 6]) {
        for (let gap = minGap; gap <= maxGap; gap += 0.25) {
          const span = gap * (nLines - 1);
          if (topY + span >= h - 4) break;
          const teeth = [];
          let sum = 0;
          for (let k = 0; k < nLines; k++) {
            const yy = Math.round(topY + k * gap);
            const local = Math.max(
              thinRowScore[yy] || 0,
              ((thinRowScore[yy - 1] || 0) + (thinRowScore[yy + 1] || 0)) * 0.49
            );
            teeth.push(local);
            sum += local;
          }
          teeth.sort((a, b) => a - b);
          const minTooth = teeth[0];
          const secondMin = teeth[1];
          const avg = sum / nLines;
          if (avg < 0.23 || secondMin < 0.18) continue;
          let sc = avg * 0.68 + secondMin * 0.20 + minTooth * 0.12;
          if (nLines === 6 && minTooth < 0.22) sc *= 0.84;
          if (nLines === 6 && minTooth >= 0.40) sc *= 1.04;
          if (nLines === 5) {
            const y6Below = Math.round(topY + 5 * gap);
            const y6Above = Math.round(topY - gap);
            const hitB = y6Below < h - 3 ? Math.max(thinRowScore[y6Below - 1] || 0, thinRowScore[y6Below] || 0, thinRowScore[y6Below + 1] || 0) : 0;
            const hitA = y6Above >= 3 ? Math.max(thinRowScore[y6Above - 1] || 0, thinRowScore[y6Above] || 0, thinRowScore[y6Above + 1] || 0) : 0;
            if (hitB > avg * 0.70 || hitA > avg * 0.70) sc *= 0.90;
          }
          if (!bestAtY || sc > bestAtY.score) {
            bestAtY = { topY, botY: topY + span, gap, nLines, score: sc };
          }
        }
      }
      if (bestAtY && bestAtY.score >= 0.25) allCandidates.push(bestAtY);
    }

    allCandidates.sort((a, b) => b.score - a.score);
    const rawStaves = [];
    for (const cand of allCandidates) {
      const overlaps = rawStaves.some((s) => {
        const pad = Math.max(cand.gap, s.gap) * 1.15;
        return !(cand.botY + pad < s.topY || cand.topY - pad > s.botY);
      });
      if (overlaps) continue;
      const refined = refineSubpixelComb(thinRowScore, h, cand);
      // Find true horizontal span [px0, px1] scanning from both ends (never early-breaking in mid-row!)
      const nL = refined.nLines;
      const isStaffActiveCol = (x) => {
        let lineHits = 0;
        for (let k = 0; k < nL; k++) {
          const yy = Math.round(refined.topY + k * refined.gap);
          if (isDarkInk(x, yy) || isDarkInk(x, yy - 1) || isDarkInk(x, yy + 1)) lineHits++;
        }
        if (lineHits >= Math.max(3, nL - 1)) return true;
        let vHits = 0;
        const y0 = Math.round(refined.topY);
        const y1 = Math.round(refined.botY);
        for (let y = y0; y <= y1; y++) if (isDarkInk(x, y)) vHits++;
        return vHits >= Math.max(4, (y1 - y0 + 1) * 0.82);
      };
      let px0 = -1;
      let px1 = -1;
      const xLimL = Math.max(3, Math.round(w * 0.02));
      const xLimR = Math.min(w - 4, Math.round(w * 0.98));
      for (let x = xLimL; x <= xLimR - 16; x++) {
        let cnt = 0;
        for (let dx = 0; dx < 7; dx++) if (isStaffActiveCol(x + dx)) cnt++;
        if (cnt >= 5) { px0 = x; break; }
      }
      for (let x = xLimR; x >= Math.max(xLimL + 16, px0 + 40); x--) {
        let cnt = 0;
        for (let dx = 0; dx < 7; dx++) if (isStaffActiveCol(x - dx)) cnt++;
        if (cnt >= 5) { px1 = x; break; }
      }
      if (px0 < 0 || px1 <= px0 + w * 0.24) continue;
      rawStaves.push({ ...refined, px0, px1 });
    }

    rawStaves.sort((a, b) => a.topY - b.topY);
    const systems = [];
    for (let i = 0; i < rawStaves.length; i++) {
      const cur = rawStaves[i];
      const nxt = rawStaves[i + 1];
      if (nxt) {
        const vGap = nxt.topY - cur.botY;
        const xAligned = Math.abs(cur.px0 - nxt.px0) <= w * 0.035 && Math.abs(cur.px1 - nxt.px1) <= w * 0.045;
        let leftBracketHits = 0;
        const yB0 = Math.round(cur.botY);
        const yB1 = Math.round(nxt.topY);
        const bx = Math.round((cur.px0 + nxt.px0) * 0.5);
        for (let y = yB0; y <= yB1; y++) {
          if (isDarkInk(bx, y) || isDarkInk(bx - 1, y) || isDarkInk(bx + 1, y) || isDarkInk(bx - 2, y) || isDarkInk(bx + 2, y)) {
            leftBracketHits++;
          }
        }
        const bracketFrac = yB1 > yB0 ? leftBracketHits / (yB1 - yB0 + 1) : 0;
        const isCoupled56 = (cur.nLines === 5 && nxt.nLines === 6) || (bracketFrac >= 0.72 && nxt.gap > cur.gap * 1.12);
        if (xAligned && isCoupled56 && vGap > cur.gap * 1.2 && vGap < Math.max(cur.gap, nxt.gap) * 9.0) {
          systems.push({
            primary: cur,
            secondary: nxt,
            px0: Math.min(cur.px0, nxt.px0),
            px1: Math.max(cur.px1, nxt.px1),
            sysY0: Math.max(0, cur.topY - cur.gap * 2.1) / h,
            sysY1: Math.min(h, nxt.botY + nxt.gap * 1.6) / h
          });
          i++;
          continue;
        }
      }
      systems.push({
        primary: cur,
        secondary: null,
        px0: cur.px0,
        px1: cur.px1,
        sysY0: Math.max(0, cur.topY - cur.gap * 2.2) / h,
        sysY1: Math.min(h, cur.botY + cur.gap * 1.8) / h
      });
    }
    return systems;
  }

  function detectRowStaffComb(gray, chroma, paperGrid, w, h, px0, px1, py0, py1, contrastMin = 46) {
    const rowW = Math.max(16, px1 - px0 + 1);
    const rowH = Math.max(12, py1 - py0 + 1);
    const yStart = Math.max(2, py0);
    const yEnd = Math.min(h - 3, py1);
    const thinRowScore = new Float32Array(h);

    const isDarkInk = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return false;
      const idx = y * w + x;
      if (chroma[idx] >= 68) return false;
      const pLuma = samplePaperLuma(paperGrid, x, y);
      return (pLuma - gray[idx]) >= contrastMin && gray[idx] < 188;
    };

    const maxThinRun = Math.max(3, Math.round(h / 280));
    for (let y = yStart; y <= yEnd; y++) {
      let thinHits = 0;
      let anyHits = 0;
      let samples = 0;
      for (let x = px0; x <= px1; x += 2) {
        samples++;
        if (!isDarkInk(x, y)) continue;
        anyHits++;
        let vRun = 1;
        for (let dy = 1; dy <= maxThinRun + 2; dy++) {
          if (isDarkInk(x, y - dy)) vRun++;
          else break;
        }
        for (let dy = 1; dy <= maxThinRun + 2; dy++) {
          if (isDarkInk(x, y + dy)) vRun++;
          else break;
        }
        if (vRun <= maxThinRun) thinHits += 1.0;
        else if (vRun <= maxThinRun + 2) thinHits += 0.35;
        else thinHits += 0.12;
      }
      const thinFrac = thinHits / Math.max(1, samples);
      const anyFrac = anyHits / Math.max(1, samples);
      thinRowScore[y] = thinFrac * 0.82 + Math.min(thinFrac * 1.35, anyFrac) * 0.18;
    }

    const evalBestCombInBand = (bandY0, bandY1) => {
      let best = null;
      const minGap = Math.round(Math.max(3.5, Math.min(8, rowH * 0.045)) * 4) / 4;
      const maxGap = Math.min(34, Math.max(10, (bandY1 - bandY0) / 3.8));
      for (const nLines of [5, 6]) {
        for (let gap = minGap; gap <= maxGap; gap += 0.25) {
          const span = gap * (nLines - 1);
          if (span > (bandY1 - bandY0) * 0.98) break;
          for (let topY = bandY0; topY + span <= bandY1; topY += 1) {
            let sum = 0;
            let minTooth = 1;
            for (let k = 0; k < nLines; k++) {
              const yy = Math.round(topY + k * gap);
              const local = Math.max(
                thinRowScore[yy] || 0,
                ((thinRowScore[yy - 1] || 0) + (thinRowScore[yy + 1] || 0)) * 0.48
              );
              sum += local;
              if (local < minTooth) minTooth = local;
            }
            const avg = sum / nLines;
            let score = avg * 0.72 + minTooth * 0.28;
            if (nLines === 6 && minTooth < 0.26) score *= 0.86;
            if (nLines === 6 && minTooth >= 0.45) score *= 1.03;
            if (nLines === 5) {
              const sixthBelow = Math.round(topY + 5 * gap);
              const sixthAbove = Math.round(topY - gap);
              const hitBelow = sixthBelow <= bandY1
                ? Math.max(thinRowScore[sixthBelow - 1] || 0, thinRowScore[sixthBelow] || 0, thinRowScore[sixthBelow + 1] || 0)
                : 0;
              const hitAbove = sixthAbove >= bandY0
                ? Math.max(thinRowScore[sixthAbove - 1] || 0, thinRowScore[sixthAbove] || 0, thinRowScore[sixthAbove + 1] || 0)
                : 0;
              if (hitBelow > avg * 0.72 || hitAbove > avg * 0.72) {
                score *= 0.92;
              }
            }
            if (!best || score > best.score) {
              best = {
                topY,
                botY: topY + span,
                gap,
                nLines,
                score,
                minTooth
              };
            }
          }
        }
      }
      return best;
    };

    const rawPrimary = evalBestCombInBand(yStart, yEnd);
    const primary = refineSubpixelComb(thinRowScore, h, rawPrimary);
    if (!primary || primary.score < 0.16) {
      const fallbackTop = Math.round(py0 + rowH * 0.22);
      const fallbackBot = Math.round(py1 - rowH * 0.22);
      return {
        primary: {
          topY: fallbackTop,
          botY: Math.max(fallbackTop + 12, fallbackBot),
          gap: Math.max(4, (fallbackBot - fallbackTop) / 4),
          nLines: 5,
          score: 0.1
        },
        secondary: null,
        isDarkInk
      };
    }

    let secondary = null;
    const belowStart = Math.round(primary.botY + primary.gap * 1.6);
    if (yEnd - belowStart >= primary.gap * 3.8) {
      const subBelow = refineSubpixelComb(thinRowScore, h, evalBestCombInBand(belowStart, yEnd));
      if (subBelow && subBelow.score >= Math.max(0.24, primary.score * 0.58)) {
        secondary = subBelow;
      }
    }
    const aboveEnd = Math.round(primary.topY - primary.gap * 1.6);
    if (!secondary && aboveEnd - yStart >= primary.gap * 3.8) {
      const subAbove = refineSubpixelComb(thinRowScore, h, evalBestCombInBand(yStart, aboveEnd));
      if (subAbove && subAbove.score >= Math.max(0.24, primary.score * 0.58)) {
        return { primary: subAbove, secondary: primary, isDarkInk };
      }
    }
    return { primary, secondary, isDarkInk };
  }

  // Build 16x20 soft grayscale digit templates (0..9) once for zero-mean Pearson correlation
  let cachedDigitTemplates = null;
  function getDigitTemplates16x20() {
    if (cachedDigitTemplates) return cachedDigitTemplates;
    const TW = 16;
    const TH = 20;
    const templates = [];
    const finalizeVec = (vec) => {
      let sum = 0;
      for (let i = 0; i < vec.length; i++) sum += vec[i];
      const mean = sum / vec.length;
      const centered = new Float32Array(vec.length);
      let sq = 0;
      for (let i = 0; i < vec.length; i++) {
        const d = vec[i] - mean;
        centered[i] = d;
        sq += d * d;
      }
      return { vec, centered, std: Math.sqrt(Math.max(1e-6, sq)) };
    };
    if (typeof document !== 'undefined') {
      try {
        const cnv = document.createElement('canvas');
        const CW = 28;
        const CH = 34;
        cnv.width = CW;
        cnv.height = CH;
        const ctx = cnv.getContext('2d', { willReadFrequently: true });
        const fonts = [
          'italic 700 22px Georgia, "Times New Roman", serif',
          'italic 600 22px "Times New Roman", Georgia, serif',
          '700 22px Georgia, "Times New Roman", serif',
          '600 22px Inter, Arial, sans-serif',
          '400 22px Arial, sans-serif'
        ];
        for (let d = 0; d <= 9; d++) {
          for (const f of fonts) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, CW, CH);
            ctx.fillStyle = '#000000';
            ctx.font = f;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(d), CW * 0.5, CH * 0.52);
            const img = ctx.getImageData(0, 0, CW, CH).data;
            let bx0 = CW, by0 = CH, bx1 = -1, by1 = -1;
            for (let y = 0; y < CH; y++) {
              for (let x = 0; x < CW; x++) {
                if (img[(y * CW + x) * 4] < 210) {
                  if (x < bx0) bx0 = x;
                  if (x > bx1) bx1 = x;
                  if (y < by0) by0 = y;
                  if (y > by1) by1 = y;
                }
              }
            }
            if (bx1 >= bx0 && by1 >= by0) {
              const vec = new Float32Array(TW * TH);
              const bw = Math.max(1, bx1 - bx0 + 1);
              const bh = Math.max(1, by1 - by0 + 1);
              for (let ty = 0; ty < TH; ty++) {
                const sy = by0 + ((ty + 0.5) / TH) * bh - 0.5;
                const y0i = Math.max(0, Math.min(CH - 1, Math.floor(sy)));
                const y1i = Math.max(0, Math.min(CH - 1, y0i + 1));
                const fy = Math.max(0, sy - y0i);
                for (let tx = 0; tx < TW; tx++) {
                  const sx = bx0 + ((tx + 0.5) / TW) * bw - 0.5;
                  const x0i = Math.max(0, Math.min(CW - 1, Math.floor(sx)));
                  const x1i = Math.max(0, Math.min(CW - 1, x0i + 1));
                  const fx = Math.max(0, sx - x0i);
                  const v00 = (255 - img[(y0i * CW + x0i) * 4]) / 255;
                  const v10 = (255 - img[(y0i * CW + x1i) * 4]) / 255;
                  const v01 = (255 - img[(y1i * CW + x0i) * 4]) / 255;
                  const v11 = (255 - img[(y1i * CW + x1i) * 4]) / 255;
                  vec[ty * TW + tx] = (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
                }
              }
              templates.push({ digit: d, isItalic: f.startsWith('italic'), ...finalizeVec(vec) });
            }
          }
        }
        cnv.width = cnv.height = 0;
      } catch (_) {}
    }
    if (!templates.length) {
      const bitmaps = [
        ['011110','110011','110011','110011','110011','110011','110011','011110'],
        ['001100','011100','101100','001100','001100','001100','001100','111111'],
        ['011110','110011','000011','000110','001100','011000','110000','111111'],
        ['011110','110011','000011','001110','000011','000011','110011','011110'],
        ['000110','001110','010110','100110','111111','000110','000110','000110'],
        ['111111','110000','111110','000011','000011','000011','110011','011110'],
        ['001110','011000','110000','111110','110011','110011','110011','011110'],
        ['111111','000011','000110','001100','011000','011000','011000','011000'],
        ['011110','110011','110011','011110','110011','110011','110011','011110'],
        ['011110','110011','110011','011111','000011','000011','000110','011100']
      ];
      for (let d = 0; d <= 9; d++) {
        const vec = new Float32Array(TW * TH);
        for (let ty = 0; ty < TH; ty++) {
          const by = Math.min(7, Math.floor((ty / TH) * 8));
          for (let tx = 0; tx < TW; tx++) {
            const bx = Math.min(5, Math.floor((tx / TW) * 6));
            vec[ty * TW + tx] = bitmaps[d][by][bx] === '1' ? 1 : 0;
          }
        }
        templates.push({ digit: d, isItalic: false, ...finalizeVec(vec) });
      }
    }
    cachedDigitTemplates = templates;
    return templates;
  }

  function classifyDigitPatch(sampleInk, isDarkInk, x0, y0, x1, y1) {
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    if (bw < 2 || bh < 6) return null;
    const aspect = bw / bh;
    if (aspect > 1.25) return null;
    const templates = getDigitTemplates16x20();
    const TW = 16;
    const TH = 20;
    let bestDigit = -1;
    let bestScore = -1;
    const yMid = (y0 + y1) * 0.5;

    for (const shear of [0, -0.18, -0.28]) {
      let ux0 = Infinity;
      let ux1 = -Infinity;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          if (sampleInk(x, y) < 0.28) continue;
          const ux = x + shear * (y - yMid);
          if (ux < ux0) ux0 = ux;
          if (ux > ux1) ux1 = ux;
        }
      }
      if (!(ux1 >= ux0)) continue;
      const uw = Math.max(1, ux1 - ux0 + 1);
      const uAspect = uw / bh;
      if (uAspect < 0.33 && bh >= 7) {
        let fillCnt = 0;
        for (let y = y0; y <= y1; y++) {
          let rowHit = false;
          for (let x = x0; x <= x1; x++) {
            if (sampleInk(x, y) >= 0.32) { rowHit = true; break; }
          }
          if (rowHit) fillCnt++;
        }
        const vCov = fillCnt / bh;
        if (vCov >= 0.80 && 0.78 > bestScore) {
          bestScore = 0.78;
          bestDigit = 1;
        }
      }
      const sample = new Float32Array(TW * TH);
      let inkSum = 0;
      for (let ty = 0; ty < TH; ty++) {
        const sy = y0 + ((ty + 0.5) / TH) * bh - 0.5;
        const sy0 = Math.floor(sy);
        const fy = sy - sy0;
        for (let tx = 0; tx < TW; tx++) {
          const targetUx = ux0 + ((tx + 0.5) / TW) * uw - 0.5;
          const sx = targetUx - shear * (sy - yMid);
          const sx0 = Math.floor(sx);
          const fx = sx - sx0;
          const v00 = sampleInk(sx0, sy0);
          const v10 = sampleInk(sx0 + 1, sy0);
          const v01 = sampleInk(sx0, sy0 + 1);
          const v11 = sampleInk(sx0 + 1, sy0 + 1);
          const v = (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
          sample[ty * TW + tx] = v;
          inkSum += v;
        }
      }
      if (inkSum < TW * TH * 0.10 || inkSum > TW * TH * 0.78) continue;
      const meanS = inkSum / (TW * TH);
      let sqS = 0;
      for (let i = 0; i < sample.length; i++) {
        const d = sample[i] - meanS;
        sqS += d * d;
      }
      const stdS = Math.sqrt(Math.max(1e-6, sqS));
      for (const tpl of templates) {
        if (shear !== 0 && tpl.isItalic) continue; // italic templates already include slant
        if (tpl.digit === 1 && uAspect > 0.62) continue;
        if (tpl.digit !== 1 && uAspect < 0.28) continue;
        let cov = 0;
        for (let i = 0; i < TW * TH; i++) {
          cov += (sample[i] - meanS) * tpl.centered[i];
        }
        const r = cov / (stdS * tpl.std);
        if (r > bestScore) {
          bestScore = r;
          bestDigit = tpl.digit;
        }
      }
    }
    if (bestDigit < 0 || bestScore < 0.60) return null;
    return { digit: bestDigit, conf: bestScore };
  }

  // Read printed measure number at the top-left of a staff row (e.g. 3, 7, 11, 14, 18, 22, 33)
  function detectRowLeadingMeasureNumber(gray, chroma, paperGrid, isDarkInk, w, h, px0, staffTop, gap, rowIdx = 1) {
    const zx0 = Math.max(1, Math.round(px0 - gap * 1.2));
    const zx1 = Math.min(w - 2, Math.round(px0 + gap * (rowIdx === 0 ? 5.8 : 3.2)));
    const zy0 = Math.max(1, Math.round(staffTop - gap * 2.9));
    const zy1 = Math.max(zy0 + 4, Math.round(staffTop - Math.max(2, gap * 0.25)));
    if (zx1 - zx0 < 6 || zy1 - zy0 < 6) return null;

    // Reject zone if a chord diagram grid or tall title/tempo header sits directly above px0
    let maxContrast = 60;
    for (let y = zy0; y <= zy1; y++) {
      for (let x = zx0; x <= zx1; x++) {
        const idx = y * w + x;
        if (chroma[idx] >= 68) continue;
        const c = samplePaperLuma(paperGrid, x, y) - gray[idx];
        if (c > maxContrast) maxContrast = c;
      }
    }
    const sampleInk = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return 0;
      const idx = y * w + x;
      if (chroma[idx] >= 68) return 0;
      const c = samplePaperLuma(paperGrid, x, y) - gray[idx];
      return Math.max(0, Math.min(1, (c - 16) / Math.max(36, maxContrast * 0.82)));
    };
    const isGlyphInk = (x, y) => sampleInk(x, y) >= 0.30;

    const zw = zx1 - zx0 + 1;
    const zh = zy1 - zy0 + 1;
    const visited = new Uint8Array(zw * zh);
    const blobs = [];
    const qx = new Int16Array(zw * zh);
    const qy = new Int16Array(zw * zh);
    let hasClutter = false;

    for (let ly = 0; ly < zh; ly++) {
      for (let lx = 0; lx < zw; lx++) {
        const idx = ly * zw + lx;
        if (visited[idx] || !isGlyphInk(zx0 + lx, zy0 + ly)) continue;
        let head = 0;
        let tail = 0;
        qx[tail] = lx;
        qy[tail] = ly;
        tail++;
        visited[idx] = 1;
        let bx0 = lx, bx1 = lx, by0 = ly, by1 = ly, area = 0;
        while (head < tail) {
          const cx = qx[head];
          const cy = qy[head];
          head++;
          area++;
          if (cx < bx0) bx0 = cx;
          if (cx > bx1) bx1 = cx;
          if (cy < by0) by0 = cy;
          if (cy > by1) by1 = cy;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (!dx && !dy) continue;
              const nx = cx + dx;
              const ny = cy + dy;
              if (nx < 0 || nx >= zw || ny < 0 || ny >= zh) continue;
              const nIdx = ny * zw + nx;
              if (!visited[nIdx] && isGlyphInk(zx0 + nx, zy0 + ny)) {
                visited[nIdx] = 1;
                qx[tail] = nx;
                qy[tail] = ny;
                tail++;
              }
            }
          }
        }
        const bw = bx1 - bx0 + 1;
        const bh = by1 - by0 + 1;
        if (bh > gap * 2.15 || bw > gap * 2.4) {
          hasClutter = true;
          continue;
        }
        if (
          area >= 5 &&
          bh >= Math.max(6, gap * 0.66) &&
          bh <= Math.max(15, gap * 1.95) &&
          bw >= 2 &&
          bw <= Math.max(14, gap * 1.65)
        ) {
          blobs.push({
            x0: zx0 + bx0,
            y0: zy0 + by0,
            x1: zx0 + bx1,
            y1: zy0 + by1,
            bw,
            bh
          });
        }
      }
    }

    if (hasClutter || !blobs.length || blobs.length > 4) return null;
    blobs.sort((a, b) => a.x0 - b.x0);

    const groups = [];
    for (let i = 0; i < blobs.length; i++) {
      const seq = [blobs[i]];
      for (let j = i + 1; j < blobs.length && seq.length < 3; j++) {
        const prev = seq[seq.length - 1];
        const cur = blobs[j];
        const hGap = cur.x0 - prev.x1;
        const yDiff = Math.abs((cur.y0 + cur.y1) * 0.5 - (prev.y0 + prev.y1) * 0.5);
        const hRatio = Math.max(cur.bh, prev.bh) / Math.max(1, Math.min(cur.bh, prev.bh));
        if (hGap >= -2 && hGap <= Math.max(5, gap * 0.72) && yDiff <= gap * 0.42 && hRatio <= 1.38) {
          seq.push(cur);
        }
      }
      groups.push(seq);
    }

    let bestParsed = null;
    const maxLeadX = px0 + gap * (rowIdx === 0 ? 5.2 : 1.75);
    for (const seq of groups) {
      if (seq[0].x0 > maxLeadX) continue;
      let val = 0;
      let confSum = 0;
      let ok = true;
      for (const b of seq) {
        const cls = classifyDigitPatch(sampleInk, isDarkInk, b.x0, b.y0, b.x1, b.y1);
        if (!cls) { ok = false; break; }
        val = val * 10 + cls.digit;
        confSum += cls.conf;
      }
      if (!ok || val < 1 || val > 299) continue;
      if (rowIdx === 0 && val > 24 && seq[0].x0 > px0 + gap * 1.8) continue; // avoid tempo "110" on row 0
      if (seq.length > 1 && seq[0].bw > 0 && String(val).length !== seq.length) continue;
      const avgConf = confSum / seq.length + (seq.length >= 2 ? 0.03 : 0) - Math.max(0, (seq[0].x0 - px0) / Math.max(10, gap * 7)) * 0.06;
      if (!bestParsed || avgConf > bestParsed.conf) {
        bestParsed = { num: val, conf: avgConf };
      }
    }
    return bestParsed;
  }

  // Validate monotonic row-leading measure numbers across rows and derive exact expected bar counts
  function calibrateRowMeasureCounts(rawRowNums, totalRows) {
    const validPts = [];
    for (let r = 0; r < totalRows; r++) {
      if (rawRowNums[r] && rawRowNums[r].num >= 1 && rawRowNums[r].conf >= 0.62) {
        validPts.push({ r, num: rawRowNums[r].num, conf: rawRowNums[r].conf });
      }
    }
    // In engraved scores (MuseScore / Finale / Sibelius), Row 0 omits "1" while Row 1 starts at 2..6
    if ((!validPts.length || validPts[0].r > 0) && validPts.some((p) => p.r === 1 && p.num >= 2 && p.num <= 6)) {
      validPts.unshift({ r: 0, num: 1, conf: 0.72, implicitStart: true });
    }
    if (!validPts.length) return { expectedBars: new Array(totalRows).fill(null), validatedNums: [] };

    const n = validPts.length;
    const dp = new Float32Array(n);
    const prev = new Int32Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      dp[i] = validPts[i].conf;
      for (let j = 0; j < i; j++) {
        const dr = validPts[i].r - validPts[j].r;
        const dn = validPts[i].num - validPts[j].num;
        const maxAllowed = dr === 1 ? 6 : dr * 5;
        if (dr >= 1 && dn >= dr && dn <= maxAllowed) {
          const cand = dp[j] + validPts[i].conf + (dr === 1 ? 0.42 : 0.14);
          if (cand > dp[i]) {
            dp[i] = cand;
            prev[i] = j;
          }
        }
      }
    }
    let bestEnd = 0;
    for (let i = 1; i < n; i++) if (dp[i] > dp[bestEnd]) bestEnd = i;
    const chain = [];
    for (let cur = bestEnd; cur !== -1; cur = prev[cur]) chain.push(validPts[cur]);
    chain.reverse();

    const expectedBars = new Array(totalRows).fill(null);
    // Require at least 3 mutually consistent row anchors (2 subtraction intervals) so isolated OCR noise never overrides barlines
    if (chain.length >= 3) {
      for (let k = 0; k < chain.length - 1; k++) {
        const a = chain[k];
        const b = chain[k + 1];
        const dr = b.r - a.r;
        const dn = b.num - a.num;
        if (dr === 1 && dn >= 1 && dn <= 6) {
          expectedBars[a.r] = dn;
        } else if (dr === 2 && dn >= 4 && dn <= 10 && dn % 2 === 0) {
          expectedBars[a.r] = dn / 2;
          expectedBars[a.r + 1] = dn / 2;
        }
      }
    }
    return { expectedBars, validatedNums: chain.length >= 3 ? chain.filter((c) => !c.implicitStart) : [] };
  }

  // Score every vertical column inside [px0..px1] for true staff-spanning barlines
  function computeBarlineCandidatesForRow(combInfo, w, h, px0, px1, rowIdx, sensitivity = 0.5) {
    const { primary, secondary, isDarkInk } = combInfo;
    const topY = Math.round(primary.topY);
    const botY = Math.round(primary.botY);
    const gap = Math.max(3.5, primary.gap);
    const nLines = primary.nLines || 5;
    const rowW = Math.max(20, px1 - px0);

    const headerSkip = rowIdx === 0
      ? Math.min(Math.round(rowW * 0.16), Math.max(Math.round(gap * 7.2), Math.round(rowW * 0.095)))
      : Math.min(Math.round(rowW * 0.13), Math.max(Math.round(gap * 4.8), Math.round(rowW * 0.065)));
    const rightSkip = Math.max(Math.round(gap * 3.5), Math.round(rowW * 0.055));
    const xStart = px0 + headerSkip;
    const xEnd = px1 - rightSkip;
    if (xEnd <= xStart + gap * 3) return [];

    const maxThinBarW = Math.max(4, Math.round(gap * 0.52));
    const bulgeW = Math.max(6, Math.round(gap * 0.76));
    const colRaw = new Float32Array(w);

    const measureStaffBand = (sTop, sBot, linesCnt) => {
      const g = (sBot - sTop) / Math.max(1, linesCnt - 1);
      const spaces = linesCnt - 1;
      return { sTop, sBot, g, spaces };
    };
    const pBand = measureStaffBand(topY, botY, nLines);
    const sBand = secondary ? measureStaffBand(Math.round(secondary.topY), Math.round(secondary.botY), secondary.nLines || 6) : null;

    for (let x = xStart; x <= xEnd; x++) {
      let spaceHits = 0;
      let bulgeCount = 0;
      let thinSpaces = 0;
      for (let sp = 0; sp < pBand.spaces; sp++) {
        const yA = Math.round(pBand.sTop + (sp + 0.28) * pBand.g);
        const yB = Math.round(pBand.sTop + (sp + 0.72) * pBand.g);
        let subHit = 0;
        let subTotal = 0;
        let maxHorizRun = 0;
        for (let y = yA; y <= yB; y++) {
          subTotal++;
          let cx = -99;
          for (const dx of [0, -1, 1]) {
            if (isDarkInk(x + dx, y)) { cx = x + dx; break; }
          }
          if (cx === -99) continue;
          subHit++;
          let hRun = 1;
          for (let lx = cx - 1; lx >= cx - bulgeW - 2; lx--) {
            if (isDarkInk(lx, y)) hRun++;
            else break;
          }
          for (let rx = cx + 1; rx <= cx + bulgeW + 2; rx++) {
            if (isDarkInk(rx, y)) hRun++;
            else break;
          }
          if (hRun > maxHorizRun) maxHorizRun = hRun;
        }
        if (subTotal > 0 && subHit / subTotal >= 0.72) {
          spaceHits++;
          if (maxHorizRun <= maxThinBarW) thinSpaces++;
          else if (maxHorizRun >= bulgeW) bulgeCount++;
        }
      }
      const spaceFrac = spaceHits / Math.max(1, pBand.spaces);
      if (spaceFrac < 0.68) continue;

      let coupledBonus = 0;
      if (sBand) {
        let secHits = 0;
        for (let sp = 0; sp < sBand.spaces; sp++) {
          const ym = Math.round(sBand.sTop + (sp + 0.5) * sBand.g);
          if (isDarkInk(x, ym) || isDarkInk(x - 1, ym) || isDarkInk(x + 1, ym)) secHits++;
        }
        const secFrac = secHits / Math.max(1, sBand.spaces);
        if (secFrac >= 0.75) coupledBonus = 0.24;
        else if (secFrac < 0.35) coupledBonus = -0.30;
      }

      const clrAboveY0 = Math.max(1, Math.round(topY - gap * 0.85));
      const clrAboveY1 = Math.max(clrAboveY0, topY - 2);
      let aboveHit = 0;
      let aboveTot = 0;
      for (let y = clrAboveY0; y <= clrAboveY1; y++) {
        aboveTot++;
        if (isDarkInk(x, y) || isDarkInk(x - 1, y) || isDarkInk(x + 1, y)) aboveHit++;
      }
      const aboveCont = aboveTot > 0 ? aboveHit / aboveTot : 0;

      const sysBot = sBand ? sBand.sBot : botY;
      // Measure CONNECTED stem overshoot directly piercing above topY or below sysBot
      // (distinguishes note/rhythm stems piercing the staff from measure numbers floating >=2px above topY!)
      let upStemRun = 0;
      const maxStemProbe = Math.max(4, Math.round(gap * 0.88));
      for (let dy = 2; dy <= maxStemProbe; dy++) {
        const yy = topY - dy;
        if (yy < 1) break;
        if (isDarkInk(x, yy) || isDarkInk(x - 1, yy) || isDarkInk(x + 1, yy)) upStemRun++;
        else break;
      }
      let dnStemRun = 0;
      for (let dy = 2; dy <= maxStemProbe; dy++) {
        const yy = sysBot + dy;
        if (yy >= h - 1) break;
        if (isDarkInk(x, yy) || isDarkInk(x - 1, yy) || isDarkInk(x + 1, yy)) dnStemRun++;
        else break;
      }
      // Also detect gapped quarter-note rhythm ticks below TAB staff & upward strumming arrowheads (^) at topY
      let belowRhythmHits = 0;
      let belowRhythmTot = 0;
      const rzY0 = Math.min(h - 2, sysBot + Math.max(2, Math.round(gap * 0.28)));
      const rzY1 = Math.min(h - 2, sysBot + Math.max(4, Math.round(gap * 1.42)));
      for (let yy = rzY0; yy <= rzY1; yy++) {
        belowRhythmTot++;
        if (isDarkInk(x, yy) || isDarkInk(x - 1, yy) || isDarkInk(x + 1, yy)) belowRhythmHits++;
      }
      const belowRhythmFrac = belowRhythmTot > 0 ? belowRhythmHits / belowRhythmTot : 0;

      let topArrowWingW = 0;
      for (let yy = Math.max(1, topY - 1); yy <= Math.min(h - 2, Math.round(topY + gap * 0.55)); yy++) {
        let hw = 0;
        for (let dx = -maxThinBarW - 2; dx <= maxThinBarW + 2; dx++) {
          if (isDarkInk(x + dx, yy)) hw++;
        }
        if (hw > topArrowWingW) topArrowWingW = hw;
      }
      const hasArrowHead = topArrowWingW >= maxThinBarW + 2;
      const stemThresh = Math.max(3, Math.round(gap * 0.48));

      const thinFrac = thinSpaces / Math.max(1, pBand.spaces);
      const bulgeFrac = bulgeCount / Math.max(1, pBand.spaces);
      let score = spaceFrac * 0.65 + thinFrac * 0.30 + coupledBonus;
      if (upStemRun <= 1 && dnStemRun <= 1 && belowRhythmFrac <= 0.25 && aboveCont <= 0.30 && !hasArrowHead) {
        score += 0.24;
      } else {
        if (upStemRun >= stemThresh) score -= 0.78 * Math.min(1.15, upStemRun / Math.max(1, gap * 0.65));
        else if (aboveCont >= 0.72) score -= 0.36 * aboveCont;
        if (dnStemRun >= stemThresh) score -= 0.78 * Math.min(1.15, dnStemRun / Math.max(1, gap * 0.65));
        else if (!sBand && belowRhythmFrac >= 0.45) score -= 0.68 * belowRhythmFrac;
        if (hasArrowHead && belowRhythmFrac >= 0.30) score -= 0.35;
      }
      score -= bulgeFrac * 0.48;
      if (score > 0.12) colRaw[x] = score;
    }

    const minPeakDist = Math.max(14, Math.round(gap * 2.4));
    const minAccept = Math.max(0.28, 0.58 - sensitivity * 0.32);
    const peaks = [];
    let x = xStart;
    while (x <= xEnd) {
      if (colRaw[x] >= minAccept) {
        let bestX = x;
        let bestV = colRaw[x];
        let rEnd = x;
        while (rEnd <= xEnd && colRaw[rEnd] >= minAccept * 0.72) {
          if (colRaw[rEnd] > bestV) {
            bestV = colRaw[rEnd];
            bestX = rEnd;
          }
          rEnd++;
        }
        if (rEnd - x <= Math.max(10, Math.round(gap * 1.1))) {
          if (!peaks.length || bestX - peaks[peaks.length - 1].x >= minPeakDist) {
            peaks.push({ x: bestX, score: bestV });
          } else if (bestV > peaks[peaks.length - 1].score) {
            peaks[peaks.length - 1] = { x: bestX, score: bestV };
          }
        }
        x = rEnd + 1;
      } else {
        x++;
      }
    }
    return peaks;
  }

  // Dynamic Programming barline selector constrained by expectedBars (when calibrated from row numbers)
  function selectOptimalRowBarlines(candidates, px0, px1, expectedBars, modalBars, sensitivity = 0.5) {
    const rowW = Math.max(40, px1 - px0);
    const nodes = [{ x: px0, score: 1 }, ...candidates, { x: px1, score: 1 }];
    const m = nodes.length;

    const solveForK = (K) => {
      if (K <= 1) return { cuts: [], totalObj: 0.35 };
      if (m - 2 < K - 1) return null;
      const idealW = rowW / K;
      const minW = idealW * 0.36;
      const maxW = idealW * 2.15;
      const dp = Array.from({ length: K + 1 }, () => new Float32Array(m).fill(-1e9));
      const parent = Array.from({ length: K + 1 }, () => new Int32Array(m).fill(-1));
      dp[0][0] = 0;
      for (let step = 1; step <= K; step++) {
        const iMax = step === K ? m - 1 : m - 2;
        const iMin = step === K ? m - 1 : step;
        for (let i = iMin; i <= iMax; i++) {
          const xi = nodes[i].x;
          for (let j = step - 1; j < i; j++) {
            if (dp[step - 1][j] <= -1e8) continue;
            const segW = xi - nodes[j].x;
            if (segW < minW || segW > maxW) continue;
            const relErr = (segW - idealW) / idealW;
            const regPen = relErr * relErr * 0.85;
            const nodeGain = step < K ? nodes[i].score : 0;
            const val = dp[step - 1][j] + nodeGain - regPen;
            if (val > dp[step][i]) {
              dp[step][i] = val;
              parent[step][i] = j;
            }
          }
        }
      }
      if (dp[K][m - 1] <= -1e8) return null;
      const cuts = [];
      let cur = m - 1;
      for (let step = K; step >= 2; step--) {
        cur = parent[step][cur];
        if (cur <= 0) return null;
        cuts.push(nodes[cur].x);
      }
      cuts.reverse();
      return { cuts, totalObj: dp[K][m - 1] };
    };

    if (Number.isFinite(expectedBars) && expectedBars >= 1 && expectedBars <= 10) {
      // First verify if ultra-clean visual barlines strongly contradict a single OCR misread
      const threshold0 = 0.56 - (sensitivity - 0.5) * 0.34;
      let bestFree = null;
      for (let K = 2; K <= 6; K++) {
        const r = solveForK(K);
        if (!r) continue;
        const net = r.totalObj - (K - 1) * threshold0;
        if (!bestFree || net > bestFree.net) bestFree = { K, cuts: r.cuts, net, avgScore: r.totalObj / Math.max(1, K - 1) };
      }
      const exact = solveForK(expectedBars);
      if (exact) return exact.cuts;
      if (bestFree && bestFree.avgScore >= 0.85 && bestFree.net >= 0.35) {
        return bestFree.cuts;
      }
      const idealStep = rowW / expectedBars;
      const synth = [];
      for (let k = 1; k < expectedBars; k++) {
        const targetX = px0 + k * idealStep;
        const near = candidates.find((c) => Math.abs(c.x - targetX) <= idealStep * 0.28 && c.score >= 0.42);
        synth.push(near ? near.x : Math.round(targetX));
      }
      return synth;
    }

    const threshold = 0.56 - (sensitivity - 0.5) * 0.34;
    let bestCuts = [];
    let bestRank = 0.05;
    for (let K = 2; K <= 8; K++) {
      const res = solveForK(K);
      if (!res) continue;
      const priorK = modalBars || 4;
      const priorBonus = Math.abs(K - priorK) === 0 ? 0.14 : (Math.abs(K - priorK) === 1 ? 0.05 : 0);
      const net = res.totalObj - (K - 1) * threshold + priorBonus;
      if (net > bestRank) {
        bestRank = net;
        bestCuts = res.cuts;
      }
    }
    return bestCuts;
  }

  function detectCandidateChordCrops(canvas, pageIdx, measures) {
    const crops = [];
    if (!canvas || !canvas.width || !canvas.height) return crops;
    const { gray, chroma, w, h } = buildWorkGrayAndChroma(canvas, 1100);
    const pageBars = (measures || []).filter((m) => m.origBox && (m.origBox.pageIdx || 0) === pageIdx);
    const firstSysTopNorm = pageBars.length
      ? Math.min(...pageBars.map((m) => m.origBox.sysY0 || 0.2))
      : 0.28;
    const headerBotY = Math.max(24, Math.min(Math.round(h * 0.42), Math.round(firstSysTopNorm * h) - 4));

    const isInk = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return false;
      const idx = y * w + x;
      return gray[idx] < 192 && chroma[idx] < 68;
    };

    const stripY0 = Math.max(8, Math.round(h * 0.05));
    const stripY1 = headerBotY;
    if (stripY1 - stripY0 >= 24) {
      const colSpan = new Uint16Array(w);
      for (let x = 8; x < w - 8; x++) {
        let bestRun = 0;
        let run = 0;
        for (let y = stripY0; y < stripY1; y++) {
          if (isInk(x, y)) {
            run++;
            if (run > bestRun) bestRun = run;
          } else {
            run = 0;
          }
        }
        colSpan[x] = bestRun;
      }

      const minBoxW = Math.max(18, Math.round(w * 0.028));
      const maxBoxW = Math.round(w * 0.14);
      const minVertRun = Math.max(12, Math.round(h * 0.015));
      let x = 8;
      while (x < w - 8) {
        if (colSpan[x] < minVertRun) { x++; continue; }
        const x0 = x;
        let lastX = x;
        let vertCols = 0;
        let gapRun = 0;
        while (x < w - 8 && gapRun <= Math.max(10, Math.round(w * 0.016))) {
          if (colSpan[x] >= minVertRun) {
            lastX = x;
            vertCols++;
            gapRun = 0;
          } else {
            gapRun++;
          }
          x++;
        }
        const bw = lastX - x0;
        if (bw >= minBoxW && bw <= maxBoxW && vertCols >= 4) {
          let yTop = stripY1;
          let yBot = stripY0;
          let hLineCount = 0;
          let lastHy = -10;
          for (let y = stripY0; y < stripY1; y++) {
            let hc = 0;
            for (let xx = x0; xx <= lastX; xx++) if (isInk(xx, y)) hc++;
            if (hc >= bw * 0.58) {
              if (y - lastHy >= 3) {
                hLineCount++;
                lastHy = y;
              }
              if (y < yTop) yTop = y;
              if (y > yBot) yBot = y;
            }
          }
          const bh = yBot - yTop;
          if (hLineCount >= 3 && bh >= minVertRun && bh <= bw * 2.2) {
            const padX = Math.max(6, Math.round(bw * 0.24));
            const padTop = Math.max(14, Math.round(bh * 0.58));
            const padBot = Math.max(6, Math.round(bh * 0.18));
            crops.push({
              id: typeof osfRandomId === 'function' ? `chord_${osfRandomId()}` : `chord_${Date.now()}_${crops.length}`,
              pageIdx,
              x0: Math.max(0, (x0 - padX) / w),
              y0: Math.max(0, (yTop - padTop) / h),
              x1: Math.min(1, (lastX + padX) / w),
              y1: Math.min(1, (yBot + padBot) / h),
              label: `和弦 ${crops.length + 1}`,
              scope: 'global',
              startBar: 1,
              endBar: Math.max(1, (measures || []).length)
            });
          }
        }
      }
    }

    if (!crops.length && typeof detectSystemChordGrids === 'function' && pageBars.length) {
      const rows = [...new Set(pageBars.map((m) => m.row || 0))].sort((a, b) => a - b);
      for (const rIdx of rows.slice(0, 4)) {
        const rowBars = pageBars.filter((m) => (m.row || 0) === rIdx);
        if (!rowBars.length) continue;
        const xL = Math.round(Math.min(...rowBars.map((m) => m.origBox.x0)) * w);
        const xR = Math.round(Math.max(...rowBars.map((m) => m.origBox.x1)) * w);
        const topY = Math.round(Math.min(...rowBars.map((m) => m.origBox.sysY0)) * h);
        const botY = Math.round(Math.max(...rowBars.map((m) => m.origBox.sysY1)) * h);
        const estGap = Math.max(5, Math.min(18, (botY - topY) / 11));
        const found = detectSystemChordGrids(gray, w, h, topY + estGap * 2, xL, xR, estGap) || [];
        for (const g of found) {
          if (crops.length >= 16) break;
          const cxNorm = (g.xCenter ?? g.x0 ?? 0) / w;
          const matchedBar = rowBars.find((b) => cxNorm >= b.origBox.x0 - 0.03 && cxNorm <= b.origBox.x1 + 0.03) || rowBars[0];
          const gx0 = Math.max(0, ((g.x0 ?? (g.xCenter - estGap * 2.2)) - estGap * 0.6) / w);
          const gx1 = Math.min(1, ((g.x1 ?? (g.xCenter + estGap * 2.2)) + estGap * 0.6) / w);
          const gy0 = Math.max(0, (topY - estGap * 4.4) / h);
          const gy1 = Math.min(1, (topY + estGap * 0.6) / h);
          if (gx1 - gx0 > 0.02 && gy1 - gy0 > 0.02) {
            crops.push({
              id: typeof osfRandomId === 'function' ? `chord_${osfRandomId()}` : `chord_${Date.now()}_${crops.length}`,
              pageIdx,
              x0: gx0,
              y0: gy0,
              x1: gx1,
              y1: gy1,
              label: g.name || `和弦 ${crops.length + 1}`,
              scope: 'bar',
              startBar: matchedBar.bar || 1,
              endBar: matchedBar.bar || 1
            });
          }
        }
      }
    }
    return crops.slice(0, 16);
  }

  function refineRowBarlines(canvas, pageIdx, existingMeasures, sensitivity = 0.5) {
    if (!canvas || !canvas.width || !canvas.height) return existingMeasures || [];
    const { gray, chroma, w, h } = buildWorkGrayAndChroma(canvas, 1300);
    const paperGrid = buildLocalPaperGrid(gray, w, h, 32);
    const pageBars = (existingMeasures || []).filter((m) => m.origBox && (m.origBox.pageIdx || 0) === pageIdx);
    if (!pageBars.length) return existingMeasures || [];

    const contrastMin = Math.max(30, Math.round(52 - sensitivity * 20));
    const detectedSystems = detectPageStaffSystems(gray, chroma, paperGrid, w, h, Math.min(40, contrastMin));

    // Merge existing rows with full-page detected staff systems (recovers missed rows & repairs truncated x1 spans!)
    const existingRows = [...new Set(pageBars.map((m) => m.row || 0))]
      .sort((a, b) => a - b)
      .map((rId) => {
        const rbs = pageBars.filter((m) => (m.row || 0) === rId);
        return {
          rId,
          rowBars: rbs,
          rX0: Math.min(...rbs.map((m) => m.origBox.x0)),
          rX1: Math.max(...rbs.map((m) => m.origBox.x1)),
          rY0: Math.min(...rbs.map((m) => m.origBox.sysY0)),
          rY1: Math.max(...rbs.map((m) => m.origBox.sysY1))
        };
      });

    const unifiedRows = [];
    const usedExisting = new Set();
    for (const sys of detectedSystems) {
      const sysMidY = (sys.sysY0 + sys.sysY1) * 0.5;
      const matchIdx = existingRows.findIndex((er, idx) => {
        if (usedExisting.has(idx)) return false;
        const erMidY = (er.rY0 + er.rY1) * 0.5;
        return Math.abs(sysMidY - erMidY) <= Math.max(sys.sysY1 - sys.sysY0, er.rY1 - er.rY0) * 0.68;
      });
      if (matchIdx >= 0) {
        usedExisting.add(matchIdx);
        const er = existingRows[matchIdx];
        const sysX0 = sys.px0 / w;
        const sysX1 = sys.px1 / w;
        unifiedRows.push({
          rowBars: er.rowBars,
          rX0: Math.min(er.rX0, sysX0 + 0.015),
          rX1: (sysX1 - er.rX1 > 0.06) ? sysX1 : Math.max(er.rX1, sysX1 - 0.015),
          rY0: Math.min(er.rY0, sys.sysY0),
          rY1: Math.max(er.rY1, sys.sysY1)
        });
      } else {
        unifiedRows.push({
          rowBars: [pageBars[0]],
          rX0: sys.px0 / w,
          rX1: sys.px1 / w,
          rY0: sys.sysY0,
          rY1: sys.sysY1
        });
      }
    }
    existingRows.forEach((er, idx) => {
      if (!usedExisting.has(idx)) unifiedRows.push(er);
    });
    unifiedRows.sort((a, b) => a.rY0 - b.rY0);

    const otherBars = (existingMeasures || []).filter((m) => !m.origBox || (m.origBox.pageIdx || 0) !== pageIdx);
    const rebuiltPageBars = [];
    const baseRowId = existingRows.length ? Math.min(...existingRows.map((r) => r.rId)) : 0;

    const rowInfos = [];
    const rawRowNums = [];
    for (let ri = 0; ri < unifiedRows.length; ri++) {
      const ur = unifiedRows[ri];
      const rId = baseRowId + ri;
      const { rowBars, rX0, rX1, rY0, rY1 } = ur;

      const px0 = Math.max(2, Math.round(rX0 * w));
      const px1 = Math.min(w - 3, Math.round(rX1 * w));
      const py0 = Math.max(2, Math.round(rY0 * h));
      const py1 = Math.min(h - 3, Math.round(rY1 * h));

      const combInfo = detectRowStaffComb(gray, chroma, paperGrid, w, h, px0, px1, py0, py1, contrastMin);
      const leadNum = detectRowLeadingMeasureNumber(
        gray,
        chroma,
        paperGrid,
        combInfo.isDarkInk,
        w,
        h,
        px0,
        combInfo.primary.topY,
        combInfo.primary.gap,
        ri
      );
      rawRowNums.push(leadNum);
      rowInfos.push({ rId, rowIdx: ri, rowBars, rX0, rX1, rY0, rY1, px0, px1, py0, py1, combInfo });
    }

    const calib = calibrateRowMeasureCounts(rawRowNums, rowInfos.length);
    const knownCounts = calib.expectedBars.filter((c) => Number.isFinite(c) && c >= 1);
    let modalBars = null;
    if (knownCounts.length) {
      const freq = new Map();
      for (const c of knownCounts) freq.set(c, (freq.get(c) || 0) + 1);
      modalBars = [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0];
    }

    for (const info of rowInfos) {
      const { rId, rowIdx, rowBars, rY0, rY1, px0, px1, combInfo } = info;
      let cands = computeBarlineCandidatesForRow(combInfo, w, h, px0, px1, rowIdx, sensitivity);
      const expectedK = calib.expectedBars[rowIdx];
      // Auto-adapt per-row sensitivity when row-number subtraction indicates faint barlines were missed
      if (Number.isFinite(expectedK) && expectedK >= 2 && cands.length < expectedK - 1) {
        for (const boostSens of [0.68, 0.82, 0.92]) {
          if (boostSens <= sensitivity) continue;
          const more = computeBarlineCandidatesForRow(combInfo, w, h, px0, px1, rowIdx, boostSens);
          if (more.length >= expectedK - 1) {
            cands = more;
            break;
          }
          if (more.length > cands.length) cands = more;
        }
      }
      const cuts = selectOptimalRowBarlines(cands, px0, px1, expectedK, modalBars, sensitivity);
      const ticks = [px0, ...cuts, px1];
      const baseSample = rowBars[0] || {};
      const pComb = combInfo.primary;
      const sComb = combInfo.secondary;
      const staffTopNorm = pComb.topY / h;
      const staffBotNorm = (sComb ? sComb.botY : pComb.botY) / h;
      const primaryBotNorm = pComb.botY / h;
      const clefW = (rowIdx === 0 ? pComb.gap * 5.6 : pComb.gap * 3.4) / w;

      for (let i = 0; i < ticks.length - 1; i++) {
        const bx0 = ticks[i] / w;
        const bx1 = ticks[i + 1] / w;
        if (bx1 - bx0 < 0.03) continue;
        const barSpan = bx1 - bx0;
        const innerLead = i === 0
          ? Math.min(barSpan * 0.34, Math.max(0.012, clefW))
          : Math.min(0.008, barSpan * 0.04);
        rebuiltPageBars.push({
          row: rId,
          bar: 1,
          events: [],
          effectiveBeats: baseSample.effectiveBeats || 4,
          origBox: {
            ...(baseSample.origBox || {}),
            pageIdx,
            x0: bx0,
            x1: bx1,
            innerX0: bx0 + innerLead,
            sysY0: rY0,
            sysY1: rY1,
            staffTopNorm,
            staffBotNorm: primaryBotNorm,
            sysStaffBotNorm: staffBotNorm,
            ...(sComb ? { s5Y1: primaryBotNorm, tabY0: sComb.topY / h } : {})
          }
        });
      }
    }

    const merged = [...otherBars, ...rebuiltPageBars].sort((a, b) => {
      const pa = a.origBox?.pageIdx || 0;
      const pb = b.origBox?.pageIdx || 0;
      if (pa !== pb) return pa - pb;
      if ((a.row || 0) !== (b.row || 0)) return (a.row || 0) - (b.row || 0);
      return (a.origBox?.x0 || 0) - (b.origBox?.x0 || 0);
    });
    // Re-normalize sequential row indices across all pages if extra rows were recovered
    let seqRow = -1;
    let prevRowKey = '';
    merged.forEach((m, idx) => {
      const rk = `${m.origBox?.pageIdx || 0}:${m.row || 0}`;
      if (rk !== prevRowKey) {
        seqRow++;
        prevRowKey = rk;
      }
      m.row = seqRow;
      m.bar = idx + 1;
      m.isFinalBar = idx === merged.length - 1;
    });
    merged._barCalibNums = calib.validatedNums.map((v) => v.num);
    return merged;
  }

  function extractSmartScoreMetadata(canvas, fileName, pdfText, measures) {
    const title = cleanTitleFromFilename(fileName);
    let bpm = null;
    let bpmSource = 'default';
    let beatsPerBar = 4;
    let beatUnit = 4;

    const textCombined = `${pdfText || ''} ${fileName || ''}`;
    const textBpm = parseBpmFromText(pdfText);
    if (textBpm) {
      bpm = textBpm;
      bpmSource = 'pdf_text';
    }
    const textTs = parseTimeSigFromText(textCombined);
    if (textTs) {
      beatsPerBar = textTs.beatsPerBar;
      beatUnit = textTs.beatUnit;
    }

    if (!bpm && canvas && canvas.width && canvas.height && typeof scanHeaderUniversalV7 === 'function') {
      try {
        const { gray, w, h } = buildWorkGrayAndChroma(canvas, 1200);
        const page0Bars = (measures || []).filter((m) => (m.origBox?.pageIdx || 0) === 0);
        const firstSysTopNorm = page0Bars.length
          ? Math.min(...page0Bars.map((m) => m.origBox?.sysY0 || 0.25))
          : 0.28;
        const firstSysTopY = Math.max(40, Math.round(firstSysTopNorm * h));
        const hdr = scanHeaderUniversalV7(gray, w, h, firstSysTopY);
        if (hdr && Number.isFinite(hdr.bpm) && hdr.bpm >= 40 && hdr.bpm <= 240) {
          bpm = Math.round(hdr.bpm);
          bpmSource = 'header_ocr';
        }
        if (hdr && Number.isFinite(hdr.beatsPerBar) && hdr.beatsPerBar > 0 && !textTs) {
          beatsPerBar = hdr.beatsPerBar;
          beatUnit = hdr.beatUnit || 4;
        }
      } catch (_) {}
    }

    if (!bpm) {
      const nameBpm = parseBpmFromText(fileName);
      if (nameBpm) {
        bpm = nameBpm;
        bpmSource = 'filename';
      }
    }

    return {
      title,
      bpm: bpm || 90,
      bpmSource,
      beatsPerBar,
      beatUnit
    };
  }

  globalScope.MatteStructure = {
    cleanTitleFromFilename,
    parseBpmFromText,
    parseTimeSigFromText,
    detectRowStaffComb,
    detectRowLeadingMeasureNumber,
    calibrateRowMeasureCounts,
    detectCandidateChordCrops,
    refineRowBarlines,
    extractSmartScoreMetadata
  };
})(typeof window !== 'undefined' ? window : globalThis);
