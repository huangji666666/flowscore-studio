    function sampleBilinearGray(gray, W, H, fx, fy) {
     const x0 = Math.max(0, Math.min(W - 1, Math.floor(fx)));
     const y0 = Math.max(0, Math.min(H - 1, Math.floor(fy)));
     const x1 = Math.min(W - 1, x0 + 1);
     const y1 = Math.min(H - 1, y0 + 1);
     const dx = fx - x0, dy = fy - y0;
     const v00 = gray[y0 * W + x0], v10 = gray[y0 * W + x1];
     const v01 = gray[y1 * W + x0], v11 = gray[y1 * W + x1];
     return (v00 * (1 - dx) + v10 * dx) * (1 - dy) + (v01 * (1 - dx) + v11 * dx) * dy;
    }
    function extractClean14x18Patch(gray, W, H, x0, y0, x1, y1, stringRowProfile = null, stringY0 = 0) {
     const outW = 14, outH = 18;
     const out = new Float32Array(outW * outH);
     const sw = Math.max(1, x1 - x0), sh = Math.max(1, y1 - y0);
     let maxInk = 0;
     for (let oy = 0; oy < outH; oy++) {
      const sy = y0 + ((oy + 0.5) / outH) * sh - 0.5;
      let rowBaseInk = 0;
      if (stringRowProfile) {
       const rf = sy - stringY0;
       const r0 = Math.max(0, Math.min(stringRowProfile.length - 1, Math.floor(rf)));
       const r1 = Math.min(stringRowProfile.length - 1, r0 + 1);
       const fd = Math.max(0, Math.min(1, rf - r0));
       rowBaseInk = stringRowProfile[r0] * (1 - fd) + stringRowProfile[r1] * fd;
      }
      for (let ox = 0; ox < outW; ox++) {
       const sx = x0 + ((ox + 0.5) / outW) * sw - 0.5;
       const g = sampleBilinearGray(gray, W, H, sx, sy);
       const ink = Math.max(0, (255 - g) / 255 - rowBaseInk * 0.88);
       if (ink > maxInk) maxInk = ink;
       out[oy * outW + ox] = ink;
      }
     }
     if (maxInk > 0.06) {
      for (let i = 0; i < out.length; i++) out[i] = Math.min(1, out[i] / maxInk);
     }
     return out;
    }
    function snapToMusicalDuration(val) {
     const allowed = [0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0];
     let best = 0.5, bestDiff = 999;
     for (const a of allowed) {
      const df = Math.abs(val - a);
      if (df < bestDiff) { bestDiff = df; best = a; }
     }
     return best;
    }
    function solveMeasureTwoLayerConservation(rawItems, bx0, bx1, beatsPerBar = 4, options = {}) {
     const targetBeats = options.targetBeats || beatsPerBar;
     if (!rawItems || !rawItems.length) {
      return { events: [], beatSum: 0, targetBeats, verifyStatus: 'empty', pass2Repaired: false };
     }
     const n = rawItems.length;
     const durs = rawItems.map(it => snapToMusicalDuration(it.rawDur || 0.5));
     let i = 0;
     while (i < n) {
      const gk = rawItems[i].groupKey;
      if (gk === undefined || gk === null || gk < 0) { i++; continue; }
      let j = i + 1;
      while (j < n && rawItems[j].groupKey === gk) j++;
      const len = j - i;
      let gSum = 0;
      for (let k = i; k < j; k++) gSum += durs[k];
      if (len === 2 && Math.abs(gSum - 1.0) > 0.02 && gSum < 1.6) {
       const dx0 = (rawItems[i + 1].xc - rawItems[i].xc);
       const dx1 = (j < n ? (rawItems[j].xc - rawItems[i + 1].xc) : (bx1 - rawItems[i + 1].xc));
       if (rawItems[i].dotted || (rawItems[i + 1].beamCount >= 2 && rawItems[i].beamCount === 1) || dx0 > dx1 * 1.55) {
        durs[i] = 0.75; durs[i + 1] = 0.25;
       } else if (rawItems[i + 1].dotted || (rawItems[i].beamCount >= 2 && rawItems[i + 1].beamCount === 1)) {
        durs[i] = 0.25; durs[i + 1] = 0.75;
       } else {
        durs[i] = 0.5; durs[i + 1] = 0.5;
       }
      } else if (len === 3 && Math.abs(gSum - 1.0) > 0.02 && gSum < 1.8) {
       const gap01 = rawItems[i + 1].xc - rawItems[i].xc;
       const gap12 = rawItems[i + 2].xc - rawItems[i + 1].xc;
       const b0 = rawItems[i].beamCount || 1, b1 = rawItems[i + 1].beamCount || 1, b2 = rawItems[i + 2].beamCount || 1;
       if (b0 >= 2 && b1 >= 2 && b2 === 1) {
        durs[i] = 0.25; durs[i + 1] = 0.25; durs[i + 2] = 0.5;
       } else if (b0 === 1 && b1 >= 2 && b2 >= 2) {
        durs[i] = 0.5; durs[i + 1] = 0.25; durs[i + 2] = 0.25;
       } else if (gap01 > gap12 * 1.32) {
        durs[i] = 0.5; durs[i + 1] = 0.25; durs[i + 2] = 0.25;
       } else if (gap12 > gap01 * 1.32) {
        durs[i] = 0.25; durs[i + 1] = 0.25; durs[i + 2] = 0.5;
       } else {
        durs[i] = 0.25; durs[i + 1] = 0.5; durs[i + 2] = 0.25;
       }
      } else if (len === 4 && Math.abs(gSum - 1.0) > 0.02 && Math.abs(gSum - 2.0) > 0.02) {
       const twoBeams = rawItems.slice(i, j).filter(x => (x.beamCount || 0) >= 2).length;
       const unit = twoBeams >= 2 ? 0.25 : 0.5;
       for (let k = i; k < j; k++) durs[k] = unit;
      }
      i = j;
     }
     let sum1 = durs.reduce((a, v) => a + v, 0);
     if (Math.abs(sum1 - targetBeats) <= 0.02) {
      let bt = 0;
      const out = rawItems.map((it, idx) => {
       const ev = { ...it, beat: +bt.toFixed(2), dur: +durs[idx].toFixed(2) };
       bt += durs[idx];
       return ev;
      });
      return { events: out, beatSum: +bt.toFixed(2), targetBeats, verifyStatus: options.isPickup ? 'pickup_exact' : 'pass1_exact', pass2Repaired: false };
     }
     if (options.allowPickup && [1.0, 1.5, 2.0, 3.0].some(p => Math.abs(sum1 - p) <= 0.02)) {
      const snappedTarget = [1.0, 1.5, 2.0, 3.0].find(p => Math.abs(sum1 - p) <= 0.02);
      let bt = 0;
      const out = rawItems.map((it, idx) => {
       const ev = { ...it, beat: +bt.toFixed(2), dur: +durs[idx].toFixed(2) };
       bt += durs[idx];
       return ev;
      });
      return { events: out, beatSum: +bt.toFixed(2), targetBeats: snappedTarget, verifyStatus: 'pickup_exact', pass2Repaired: false };
     }
     const totalTicks = Math.max(4, Math.round(targetBeats * 4)); // 16 ticks for 4/4
     if (n >= totalTicks) {
      const trimmed = rawItems.slice(0, totalTicks);
      const out = trimmed.map((it, idx) => ({ ...it, beat: +(idx * 0.25).toFixed(2), dur: 0.25 }));
      return { events: out, beatSum: targetBeats, targetBeats, verifyStatus: 'pass2_repaired', pass2Repaired: true };
     }
     const xStart = Math.min(rawItems[0].xc, bx0 + (bx1 - bx0) * 0.12);
     const effRight = Math.max(bx1, rawItems[n - 1].xc + 8);
     const xGaps = [];
     for (let k = 0; k < n - 1; k++) xGaps.push(Math.max(3, rawItems[k + 1].xc - rawItems[k].xc));
     xGaps.push(Math.max(5, effRight - rawItems[n - 1].xc));
     const xSum = xGaps.reduce((a, v) => a + v, 0) || 1;
     const allowedTicks = [1, 2, 3, 4, 6, 8, 12, 16];
     const dp = Array.from({ length: n + 1 }, () => new Float64Array(totalTicks + 1).fill(1e9));
     const par = Array.from({ length: n + 1 }, () => new Int16Array(totalTicks + 1));
     dp[0][0] = 0;
     for (let idx = 1; idx <= n; idx++) {
      const optTicks = Math.max(1, Math.round(durs[idx - 1] * 4));
      const spaTicks = (xGaps[idx - 1] / xSum) * totalTicks;
      const blendedTarget = 0.62 * optTicks + 0.38 * spaTicks;
      const curPosX = ((rawItems[idx - 1].xc - xStart) / Math.max(12, effRight - xStart)) * totalTicks;
      for (let s = idx; s <= totalTicks; s++) {
       for (const t of allowedTicks) {
        const prevS = s - t;
        if (prevS < idx - 1 || dp[idx - 1][prevS] >= 1e8) continue;
        const durDiff = (t - blendedTarget);
        const onsetDiff = (prevS - curPosX) * 0.35;
        const oddPen = ([1, 2, 4, 8, 12, 16].includes(t) || rawItems[idx - 1].dotted) ? 0 : 0.45;
        const cost = dp[idx - 1][prevS] + (durDiff * durDiff) / Math.max(1, blendedTarget) + onsetDiff * onsetDiff * 0.18 + oddPen;
        if (cost < dp[idx][s]) {
         dp[idx][s] = cost;
         par[idx][s] = t;
        }
       }
      }
     }
     const chosenTicks = new Array(n).fill(2);
     if (dp[n][totalTicks] < 1e8) {
      let cur = totalTicks;
      for (let idx = n; idx >= 1; idx--) {
       chosenTicks[idx - 1] = par[idx][cur];
       cur -= chosenTicks[idx - 1];
      }
     } else {
      let rem = totalTicks;
      for (let idx = 0; idx < n; idx++) {
       const share = idx === n - 1 ? rem : Math.max(1, Math.min(rem - (n - 1 - idx), Math.round(rem / (n - idx))));
       chosenTicks[idx] = share;
       rem -= share;
      }
     }
     let beatAcc = 0;
     const repaired = rawItems.map((it, idx) => {
      const d = +(chosenTicks[idx] * 0.25).toFixed(2);
      const ev = { ...it, beat: +beatAcc.toFixed(2), dur: d };
      beatAcc += d;
      return ev;
     });
     return { events: repaired, beatSum: +beatAcc.toFixed(2), targetBeats, verifyStatus: 'pass2_repaired', pass2Repaired: true };
    }
    function classifyJianpuDigit0to7(gray, W, H, x0, y0, x1, y1) {
     const rawW = Math.max(1, (x1 - 0.5) - (x0 + 0.5));
     const rawH = Math.max(4, (y1 - 0.5) - (y0 + 0.5));
     if (rawW < 1 || rawH < 4) return null;
     if (rawW <= rawH * 0.53) return { digit: 1, conf: 0.97 };
     const p = extractClean14x18Patch(gray, W, H, x0, y0, x1, y1, null, 0);
     let sq = 0;
     for (let i = 0; i < 252; i++) sq += p[i] * p[i];
     if (sq < 1e-4) return null;
     const nrm = Math.sqrt(sq);
     const zoneMean = (r0, r1, c0, c1) => {
      let s = 0, cnt = 0;
      for (let r = r0; r <= r1; r++) {
       for (let c = c0; c <= c1; c++) { s += p[r * 14 + c]; cnt++; }
      }
      return cnt ? s / cnt : 0;
     };
     let spineRows = 0;
     for (let r = 2; r <= 16; r++) {
      let mx = 0;
      for (let c = 5; c <= 9; c++) if (p[r * 14 + c] > mx) mx = p[r * 14 + c];
      if (mx > 0.48) spineRows++;
     }
     const lowerLeftOuter = zoneMean(8, 14, 0, 3);
     const midRightOuter  = zoneMean(5, 14, 11, 13);
     if (rawW <= rawH * 0.66 && spineRows >= 13 && lowerLeftOuter < 0.12 && midRightOuter < 0.14) {
      return { digit: 1, conf: 0.95 };
     }
     const scores = new Float32Array(8).fill(-2);
     for (let d = 0; d <= 7; d++) {
      let best = -1;
      for (const t of (DECODED_TEMPLATES[String(d)] || [])) {
       let dot = 0;
       for (let i = 0; i < 252; i++) dot += (p[i] / nrm) * t[i];
       if (dot > best) best = dot;
      }
      scores[d] = best;
     }
     const bin = new Uint8Array(252);
     for (let i = 0; i < 252; i++) bin[i] = p[i] > 0.40 ? 1 : 0;
     const holes = countHoles14x18(bin);
     const topBar     = zoneMean(0, 3, 2, 11);
     const botBar     = zoneMean(15, 17, 2, 11);
     const upL        = zoneMean(3, 7, 1, 5);
     const upR        = zoneMean(3, 7, 8, 12);
     const midWaist   = zoneMean(7, 10, 5, 9);
     const midHollow  = zoneMean(7, 10, 5, 8);
     const midLeftBay = zoneMean(11, 14, 0, 4);
     const loDiagL    = zoneMean(11, 15, 1, 6);
     const loCurveR   = zoneMean(11, 15, 9, 13);
     const crossRow4  = zoneMean(10, 13, 1, 12);
     const upLeftDiag = zoneMean(5, 11, 0, 4);
     let botWideCols = 0;
     for (let c = 1; c <= 12; c++) {
      if (Math.max(p[15 * 14 + c], p[16 * 14 + c], p[17 * 14 + c]) > 0.36) botWideCols++;
     }
     if (holes.length === 1 && holes[0].my >= 0.35 && holes[0].my <= 0.65 && midHollow < 0.16 && upL > 0.30 && upR > 0.30) {
      scores[0] += 0.44;
      scores[4] -= 0.22;
      scores[6] -= 0.18;
     }
     if (crossRow4 > botBar * 1.22 && (upLeftDiag > 0.22 || topBar < crossRow4 * 0.78)) {
      scores[4] += 0.45;
      scores[3] -= 0.28;
      scores[2] -= 0.22;
      scores[0] -= 0.22;
     }
     if (upR > upL * 1.08 && loDiagL > loCurveR * 1.35 && loCurveR < 0.24 && botWideCols >= 7 && botBar > 0.34) {
      scores[2] += 0.48;
      scores[3] -= 0.35;
      scores[7] -= 0.25;
      scores[1] -= 0.25;
     }
     if (topBar > 0.42 && upR > upL * 1.15 && loCurveR < 0.22 && (botWideCols <= 6 || topBar > botBar * 1.42)) {
      scores[7] += 0.45;
      scores[2] -= 0.26;
      scores[3] -= 0.30;
      scores[1] -= 0.20;
     }
     if (upR > upL * 1.08 && loCurveR > 0.30 && loCurveR > loDiagL * 1.22 && midLeftBay < 0.18 && midWaist > 0.24) {
      scores[3] += 0.44;
      scores[2] -= 0.32;
      scores[1] -= 0.30;
      scores[7] -= 0.25;
     }
     if (holes.length === 0 && upL > upR * 1.16 && midLeftBay < 0.24 && topBar >= 0.36) {
      scores[5] += 0.44;
      scores[6] -= 0.30;
      scores[3] -= 0.20;
     }
     if (holes.length >= 1 && holes[0].my > 0.52 && topBar < 0.40 && upR < upL * 0.78) {
      scores[6] += 0.42;
      scores[5] -= 0.26;
     }
     let bestD = 1, bestS = -99;
     for (let d = 0; d <= 7; d++) {
      if (scores[d] > bestS) { bestS = scores[d]; bestD = d; }
     }
     return { digit: bestD, conf: Math.max(0.5, bestS) };
    }
    function parseJianpuRowPrecise(gray, W, H, bandY0, bandY1, bx0, bx1, baseOctaveSemis = 0, beatsPerBar = 4, options = {}) {
     const colorDiff = options.colorDiff || null;
     const bY0 = Math.max(2, Math.round(bandY0));
     const bY1 = Math.min(H - 3, Math.round(bandY1));
     const barMargin = Math.max(6, Math.round(W * 0.009));
     const ix0 = Math.max(2, Math.round(bx0 + barMargin));
     const ix1 = Math.min(W - 3, Math.round(bx1 - barMargin));
     if (ix1 - ix0 < 14 || bY1 - bY0 < 8) return [];
     const rowH = bY1 - bY0 + 1;
     const rowTransScore = new Float32Array(rowH);
     const longRunThresh = Math.max(13, Math.round(W * 0.020));
     for (let ry = 0; ry < rowH; ry++) {
      const y = bY0 + ry;
      let trans = 0, darkCnt = 0, maxRun = 0, curRun = 0;
      for (let x = ix0; x <= ix1; x++) {
       const isJet = gray[y * W + x] < 152 && (!colorDiff || colorDiff[y * W + x] < 28);
       if (isJet) { darkCnt++; curRun++; if (curRun > maxRun) maxRun = curRun; }
       else curRun = 0;
       const prevJet = x > ix0 && gray[y * W + (x - 1)] < 152 && (!colorDiff || colorDiff[y * W + (x - 1)] < 28);
       if (x > ix0 && isJet !== prevJet) trans++;
      }
      const ulPen = (maxRun >= longRunThresh && trans < darkCnt * 0.36) ? 0.06 : 1.0;
      rowTransScore[ry] = (trans * 2.5 + Math.min(darkCnt, trans * 3.5)) * ulPen;
     }
     const estDigH = Math.max(9, Math.min(20, Math.round(W * 0.0145)));
     let bestWinY = 0, bestWinSum = -1;
     for (let ry = 0; ry <= Math.max(0, rowH - estDigH); ry++) {
      let s = 0;
      for (let k = 0; k < estDigH && ry + k < rowH; k++) s += rowTransScore[ry + k];
      if (s > bestWinSum) { bestWinSum = s; bestWinY = ry; }
     }
     if (bestWinSum <= 2) return [];
     let digY0 = bY0 + bestWinY;
     let digY1 = Math.min(bY1, digY0 + estDigH - 1);
     while (digY1 > digY0 + 6) {
      let maxR = 0, curR = 0;
      for (let x = ix0; x <= ix1; x++) {
       if (gray[digY1 * W + x] < 168) { curR++; if (curR > maxR) maxR = curR; } else curR = 0;
      }
      if (maxR >= longRunThresh) digY1--;
      else break;
     }
     const digH = Math.max(7, digY1 - digY0 + 1);
     const digMidY = 0.5 * (digY0 + digY1);
     const rawSegs = [];
     let inS = false, sx0 = ix0;
     const midBandY0 = Math.max(digY0, Math.round(digMidY - digH * 0.24));
     const midBandY1 = Math.min(digY1, Math.round(digMidY + digH * 0.24));
     for (let x = ix0; x <= ix1 + 1; x++) {
      let colInk = 0, midInk = 0;
      if (x <= ix1) {
       for (let y = digY0; y <= digY1; y++) {
        const g = gray[y * W + x];
        if (g < 172 && (!colorDiff || colorDiff[y * W + x] < 32)) {
         const w = (255 - g) / 255;
         colInk += w;
         if (y >= midBandY0 && y <= midBandY1) midInk += w;
        }
       }
      }
      const active = colInk >= 0.24 || midInk >= 0.18;
      if (active && !inS) { inS = true; sx0 = x; }
      else if (!active && inS) {
       inS = false;
       if (x - sx0 >= 2) rawSegs.push([sx0, x]);
      }
     }
     const segs = [];
     for (const [c0, c1] of rawSegs) {
      const sw = c1 - c0;
      if (sw > digH * 1.16 && sw <= digH * 2.6) {
       let minV = 999, sp = Math.round((c0 + c1) * 0.5);
       for (let x = c0 + Math.round(sw * 0.28); x <= c0 + Math.round(sw * 0.78); x++) {
        let v = 0;
        for (let y = digY0; y <= digY1; y++) v += (255 - gray[y * W + x]) / 255;
        if (v < minV) { minV = v; sp = x; }
       }
       if (sp > c0 + 1 && c1 > sp + 1) segs.push([c0, sp], [sp + 1, c1]);
       else segs.push([c0, c1]);
      } else if (sw <= digH * 2.6) {
       segs.push([c0, c1]);
      }
     }
     const countUnderlinesAtX = (xc, py1Local) => {
      const ulStart = py1Local + 2;
      const ulMaxY = Math.min(H - 2, py1Local + Math.round(digH * 0.90));
      const wingW = Math.max(6, Math.round(digH * 0.62));
      const halfC = Math.max(5, Math.round(digH * 0.38));
      const rx = Math.round(xc);
      const countWingPeaks = (dx0, dx1) => {
       const span = dx1 - dx0 + 1;
       const hLen = Math.max(0, ulMaxY - ulStart + 1);
       if (hLen < 2 || span < 2) return { cnt: 0, lastY: py1Local };
       const cov = new Float32Array(hLen);
       const prof = new Float32Array(hLen);
       for (let ry = 0; ry < hLen; ry++) {
        const y = ulStart + ry;
        let darkCols = 0, wSum = 0;
        for (let dx = dx0; dx <= dx1; dx++) {
         const px = Math.max(0, Math.min(W - 1, rx + dx));
         const g = gray[y * W + px];
         const cd = colorDiff ? colorDiff[y * W + px] : 0;
         if (cd < 32) {
          if (g < 196) darkCols++;
          wSum += Math.max(0, (235 - g) / 235);
         }
        }
        cov[ry] = darkCols / span;
        prof[ry] = wSum / span;
       }
       const peaks = [];
       let lastY = py1Local;
       for (let ry = 0; ry < hLen; ry++) {
        if (cov[ry] < 0.72 || prof[ry] < 0.22) continue;
        lastY = ulStart + ry;
        const prevP = ry > 0 ? prof[ry - 1] : 0;
        const nextP = ry + 1 < hLen ? prof[ry + 1] : 0;
        if (prof[ry] >= prevP - 0.01 && prof[ry] >= nextP - 0.01) {
         if (!peaks.length) {
          peaks.push(ry);
         } else {
          const prevRy = peaks[peaks.length - 1];
          if (ry - prevRy >= 2) {
           let minValley = 99;
           for (let k = prevRy + 1; k < ry; k++) if (prof[k] < minValley) minValley = prof[k];
           const peakFloor = Math.min(prof[prevRy], prof[ry]);
           if (minValley <= peakFloor - 0.045 || cov[ prevRy + 1 ] <= 0.62) {
            peaks.push(ry);
           } else if (prof[ry] > prof[prevRy]) {
            peaks[peaks.length - 1] = ry;
           }
          } else if (prof[ry] > prof[prevRy]) {
           peaks[peaks.length - 1] = ry;
          }
         }
        }
       }
       let cnt = Math.min(2, peaks.length);
       if (cnt === 1) {
        let wideCovRows = 0, sumProf = 0;
        for (let ry = 0; ry < hLen; ry++) {
         if (cov[ry] >= 0.78 && prof[ry] >= 0.24) {
          wideCovRows++;
          sumProf += prof[ry];
         }
        }
        let thickCols = 0;
        const minDoubleThick = Math.max(4, Math.round(digH * 0.33));
        for (let dx = dx0; dx <= dx1; dx++) {
         const px = Math.max(0, Math.min(W - 1, rx + dx));
         let colDark = 0;
         for (let y = ulStart; y <= ulMaxY; y++) {
          if (gray[y * W + px] < 190) colDark++;
         }
         if (colDark >= minDoubleThick) thickCols++;
        }
        if (wideCovRows >= minDoubleThick && sumProf >= 1.95 && thickCols >= span * 0.80) {
         cnt = 2;
        }
       }
       return { cnt, lastY };
      };
      const cRes = countWingPeaks(-halfC, halfC);
      const lRes = countWingPeaks(-wingW, 0);
      const rRes = countWingPeaks(0, wingW);
      const bestCnt = Math.max(cRes.cnt, lRes.cnt, rRes.cnt);
      const lastUlY = Math.max(cRes.lastY, lRes.lastY, rRes.lastY);
      return { ulCount: bestCnt, lastUlY, hasLeftBeam: lRes.cnt >= 1, hasRightBeam: rRes.cnt >= 1 };
     };
     const countOctaveDotsInBox = (xc, yTop, yBot) => {
      const y0 = Math.max(2, Math.round(yTop));
      const y1 = Math.min(H - 3, Math.round(yBot));
      if (y1 <= y0 + 1) return 0;
      const rx = Math.round(xc);
      const maxCompW = Math.max(5, Math.round(digH * 0.42));
      const maxCompH = Math.max(5, Math.round(digH * 0.40));
      const floodHalfX = Math.max(12, Math.round(digH * 1.15));
      const floodPadY = Math.max(5, Math.round(digH * 0.45));
      const fx0 = Math.max(1, rx - floodHalfX), fx1 = Math.min(W - 2, rx + floodHalfX);
      const fy0 = Math.max(1, y0 - floodPadY), fy1 = Math.min(H - 2, y1 + floodPadY);
      const fw = fx1 - fx0 + 1, fh = fy1 - fy0 + 1;
      const visited = new Uint8Array(fw * fh);
      let validDots = 0;
      for (let sy = y0; sy <= y1; sy++) {
       for (let dx = -1; dx <= 1; dx++) {
        const sx = Math.max(fx0, Math.min(fx1, rx + dx));
        const gSeed = gray[sy * W + sx];
        const cdSeed = colorDiff ? colorDiff[sy * W + sx] : 0;
        if (gSeed >= 152 || cdSeed >= 24) continue;
        const startIdx = (sy - fy0) * fw + (sx - fx0);
        if (visited[startIdx]) continue;
        const q = [startIdx];
        visited[startIdx] = 1;
        let minX = sx, maxX = sx, minY = sy, maxY = sy, minG = gSeed, maxCD = cdSeed, pixCnt = 0, sumX = 0;
        while (q.length > 0 && pixCnt <= 90) {
         const cur = q.pop();
         const cy = fy0 + Math.floor(cur / fw);
         const cx = fx0 + (cur % fw);
         pixCnt++;
         sumX += cx;
         if (cx < minX) minX = cx;
         if (cx > maxX) maxX = cx;
         if (cy < minY) minY = cy;
         if (cy > maxY) maxY = cy;
         const cg = gray[cy * W + cx];
         const ccd = colorDiff ? colorDiff[cy * W + cx] : 0;
         if (cg < minG) minG = cg;
         if (ccd > maxCD) maxCD = ccd;
         for (let ny = cy - 1; ny <= cy + 1; ny++) {
          if (ny < fy0 || ny > fy1) continue;
          for (let nx = cx - 1; nx <= cx + 1; nx++) {
           if (nx < fx0 || nx > fx1) continue;
           const ni = (ny - fy0) * fw + (nx - fx0);
           if (!visited[ni] && gray[ny * W + nx] < 210) {
            visited[ni] = 1;
            q.push(ni);
           }
          }
         }
        }
        const compW = maxX - minX + 1;
        const compH = maxY - minY + 1;
        const meanX = sumX / Math.max(1, pixCnt);
        const touchesFloodEdge = (minY <= fy0) || (maxY >= fy1) || (minX <= fx0) || (maxX >= fx1);
        if (!touchesFloodEdge &&
          pixCnt >= 2 && pixCnt <= 24 &&
          compW <= maxCompW && compH <= maxCompH &&
          compW <= compH * 2.1 &&
          Math.abs(meanX - xc) <= Math.max(2.6, digH * 0.24) &&
          minG < 145 && maxCD < 24) {
         validDots++;
        }
       }
      }
      return Math.min(2, validDots);
     };
     const jianpuScaleSemis = [0, 0, 2, 4, 5, 7, 9, 11];
     const stdGuitarOpen = [64, 59, 55, 50, 45, 40];
     const tokens = [];
     let pendingAccidental = 0;
     for (let si = 0; si < segs.length; si++) {
      const [c0, c1] = segs[si];
      let py0 = digY1, py1 = digY0, pix = 0;
      for (let y = digY0; y <= digY1; y++) {
       for (let x = c0; x < c1; x++) {
        if (gray[y * W + x] < 172) {
         pix++;
         if (y < py0) py0 = y;
         if (y > py1) py1 = y;
        }
       }
      }
      if (pix < 2) continue;
      const sw = c1 - c0, sh = py1 - py0 + 1;
      const xc = 0.5 * (c0 + c1);
      if (sw <= Math.max(4, digH * 0.34)) {
       let extAbove = 0, extBelow = 0;
       const rxBar = Math.round(xc);
       for (let yy = Math.max(1, digY0 - Math.round(digH * 0.55)); yy < digY0; yy++) {
        if (Math.min(gray[yy * W + rxBar], gray[yy * W + Math.max(0, rxBar - 1)], gray[yy * W + Math.min(W - 1, rxBar + 1)]) < 175) extAbove++;
       }
       for (let yy = digY1 + 1; yy <= Math.min(H - 2, digY1 + Math.round(digH * 0.65)); yy++) {
        if (Math.min(gray[yy * W + rxBar], gray[yy * W + Math.max(0, rxBar - 1)], gray[yy * W + Math.min(W - 1, rxBar + 1)]) < 175) extBelow++;
       }
       if (extAbove >= Math.max(3, Math.round(digH * 0.30)) && extBelow >= Math.max(3, Math.round(digH * 0.30))) {
        continue;
       }
      }
      if (sw <= Math.max(4, digH * 0.36) && sh <= Math.max(4, digH * 0.36) && tokens.length > 0 && !tokens[tokens.length - 1].isDash && (c0 - tokens[tokens.length - 1].x1) <= digH * 0.72) {
       tokens[tokens.length - 1].dotted = true;
       continue;
      }
      const midDist = Math.abs(0.5 * (py0 + py1) - digMidY);
      if (sh <= Math.max(4, digH * 0.38) && sw >= Math.max(4, digH * 0.36) && midDist <= digH * 0.34) {
       tokens.push({ isDash: true, xc, x0: c0, x1: c1 });
       continue;
      }
      if (sh <= digH * 0.68 && py1 <= digY0 + digH * 0.68 && si + 1 < segs.length && (segs[si + 1][0] - c1) <= digH * 0.55) {
       pendingAccidental = 1;
       continue;
      }
      if (sh < digH * 0.50) continue;
      const dr = classifyJianpuDigit0to7(gray, W, H, c0 - 0.5, py0 - 0.5, c1 + 0.5, py1 + 0.5);
      if (!dr) continue;
      const { ulCount, lastUlY, hasLeftBeam, hasRightBeam } = countUnderlinesAtX(xc, py1);
      let octShift = 0;
      if (dr.digit >= 1 && dr.digit <= 7) {
       const hiDots = countOctaveDotsInBox(xc, py0 - Math.round(digH * 0.78), py0 - 2);
       const loDots = countOctaveDotsInBox(xc, lastUlY + 2, lastUlY + Math.round(digH * 0.62));
       if (loDots > 0 && loDots >= hiDots) octShift = -loDots;
       else if (hiDots > 0) octShift = hiDots;
      }
      const semis = dr.digit === 0 ? null : (60 + baseOctaveSemis + jianpuScaleSemis[dr.digit] + octShift * 12 + pendingAccidental);
      const usedAcc = pendingAccidental;
      pendingAccidental = 0;
      tokens.push({
       isDash: false,
       digit: dr.digit,
       accidental: usedAcc,
       underlines: ulCount,
       hasLeftBeam,
       hasRightBeam,
       dotted: false,
       octShift,
       midi: semis,
       xc,
       x0: c0,
       x1: c1
      });
     }
     let curGroupId = 0;
     const rawEvs = [];
     for (let ti = 0; ti < tokens.length; ti++) {
      const tk = tokens[ti];
      if (tk.isDash) {
       if (rawEvs.length > 0) {
        rawEvs[rawEvs.length - 1].rawDur += 1.0;
        rawEvs[rawEvs.length - 1].dashCount++;
       }
       continue;
      }
      let d = tk.underlines === 2 ? 0.25 : (tk.underlines === 1 ? 0.5 : 1.0);
      if (tk.dotted) d *= 1.5;
      let groupKey = -1;
      if (tk.underlines >= 1) {
       const prevEv = rawEvs[rawEvs.length - 1];
       if (prevEv && prevEv.underlines >= 1 && prevEv.dashCount === 0 && (tk.x0 - prevEv.x1) <= digH * 2.2) {
        const midX = Math.round(0.5 * (prevEv.xc + tk.xc));
        let midUl = false;
        for (let y = digY1 + 1; y <= Math.min(H - 2, digY1 + Math.round(digH * 0.85)); y++) {
         if (gray[y * W + midX] < 196) { midUl = true; break; }
        }
        if (midUl) groupKey = prevEv.groupKey;
        else groupKey = ++curGroupId;
       } else {
        groupKey = ++curGroupId;
       }
      }
      let bStr = 2, bFret = 1;
      if (tk.midi !== null) {
       for (let si = 0; si < 6; si++) {
        if (tk.midi - stdGuitarOpen[si] >= 0 && tk.midi - stdGuitarOpen[si] <= 15) {
         bStr = si + 1; bFret = tk.midi - stdGuitarOpen[si]; break;
        }
       }
      }
      rawEvs.push({
       xc: tk.xc,
       x0: tk.x0,
       x1: tk.x1,
       rawDur: d,
       beamCount: tk.underlines,
       groupKey,
       digit: tk.digit,
       accidental: tk.accidental,
       underlines: tk.underlines,
       dotted: tk.dotted,
       octShift: tk.octShift,
       dashCount: 0,
       midi: tk.midi,
       isRest: tk.digit === 0,
       str: bStr,
       fret: bFret
      });
     }
     if (!rawEvs.length) return [];
     const solved = solveMeasureTwoLayerConservation(rawEvs, ix0, ix1, beatsPerBar, {
      allowPickup: Boolean(options.allowPickup),
      targetBeats: options.targetBeats || beatsPerBar
     });
     const outArr = solved.events.map((e) => {
      let finalUl = e.underlines;
      let finalDash = e.dashCount;
      let finalDot = e.dotted;
      if (Math.abs(e.dur - 0.25) < 0.02) { finalUl = 2; finalDot = false; finalDash = 0; }
      else if (Math.abs(e.dur - 0.5) < 0.02) { finalUl = 1; finalDot = false; finalDash = 0; }
      else if (Math.abs(e.dur - 0.75) < 0.02) { finalUl = 1; finalDot = true; finalDash = 0; }
      else if (Math.abs(e.dur - 1.0) < 0.02) { finalUl = 0; finalDot = false; finalDash = 0; }
      else if (Math.abs(e.dur - 1.5) < 0.02) { finalUl = 0; finalDot = true; finalDash = 0; }
      else if (e.dur >= 1.95) { finalUl = 0; finalDot = false; finalDash = Math.max(0, Math.round(e.dur) - 1); }
      return {
       beat: e.beat,
       dur: e.dur,
       xc: e.xc,
       normX: +(e.xc / W).toFixed(5),
       isRestEvent: e.isRest,
       verifyStatus: solved.verifyStatus,
       notes: [{
        str: e.str,
        fret: e.fret,
        midi: e.midi,
        noteDur: e.dur,
        jianpuNum: e.digit,
        accidental: e.accidental,
        isRest: e.isRest,
        underlines: finalUl,
        dotted: finalDot,
        octShift: e.octShift,
        dashCount: finalDash
       }]
      };
     });
     outArr._verifyStatus = solved.verifyStatus;
     outArr._beatSum = solved.beatSum;
     outArr._targetBeats = solved.targetBeats;
     return outArr;
    }
    const V13_CHORD_VOICINGS = [
     ['Cadd9',    [-1, 3, 2, 0, 3, 0]],
     ['Cadd9',    [-1, 3, 2, 0, 3, 3]],
     ['C',        [-1, 3, 2, 0, 1, 0]],
     ['Cm',       [-1, 3, 1, 0, 1, 3]],
     ['Cm',       [-1, 1, 3, 3, 2, 1]],
     ['G',        [3, 2, 0, 0, 0, 3]],
     ['G',        [3, 2, 0, 0, 3, 3]],
     ['Gadd9',    [3, 0, 0, 2, 0, 3]],
     ['Gadd9',    [3, 2, 0, 2, 0, 3]],
     ['Gadd11',   [3, 2, 0, 0, 1, 3]],
     ['G7',       [3, 2, 0, 0, 0, 1]],
     ['G7(no5)',  [3, -1, 3, 0, 0, -1]],
     ['G7(no5)',  [3, -1, 0, 0, 0, 1]],
     ['G/F',      [1, -1, 0, 0, 0, 3]],
     ['G/F',      [1, 2, 0, 0, 0, 3]],
     ['G/B',      [-1, 2, 0, 0, 0, 3]],
     ['Am',       [-1, 0, 2, 2, 1, 0]],
     ['Am7',      [-1, 0, 2, 0, 1, 0]],
     ['Am7',      [-1, 0, 2, 2, 1, 3]],
     ['Em',       [0, 2, 2, 0, 0, 0]],
     ['Em7',      [0, 2, 2, 0, 3, 0]],
     ['Em7',      [0, 2, 0, 0, 3, 0]],
     ['Em11',     [0, 0, 0, 2, 0, 0]],
     ['Em11',     [0, 2, 0, 0, 0, 0]],
     ['D',        [-1, -1, 0, 2, 3, 2]],
     ['D7',       [-1, -1, 0, 2, 1, 2]],
     ['Dm',       [-1, -1, 0, 2, 3, 1]],
     ['Dm7',      [-1, -1, 0, 2, 1, 1]],
     ['Dsus4',    [-1, -1, 0, 2, 3, 3]],
     ['Dsus2',    [-1, -1, 0, 2, 3, 0]],
     ['Dsus2/#F', [2, 0, 0, 2, 3, 0]],
     ['Dsus2/#F', [2, -1, 0, 2, 3, 0]],
     ['D/#F',     [2, 0, 0, 2, 3, 2]],
     ['F',        [1, 3, 3, 2, 1, 1]],
     ['Fmaj7',    [-1, -1, 3, 2, 1, 0]],
     ['E',        [0, 2, 2, 1, 0, 0]],
     ['A',        [-1, 0, 2, 2, 2, 0]],
     ['Bm',       [-1, 2, 4, 4, 3, 2]],
     ['Bm',       [-1, 1, 3, 3, 2, 1]]
    ];
    function detectSystemChordGrids(gray, W, H, topTabY, xLeft, xRight, gap) {
     const searchY0 = Math.max(4, Math.round(topTabY - gap * 4.8));
     const searchY1 = Math.max(searchY0 + 8, Math.round(topTabY - gap * 0.75));
     const colInk = new Float32Array(W);
     for (let x = Math.max(4, xLeft - Math.round(gap * 2)); x <= Math.min(W - 5, xRight + Math.round(gap * 2)); x++) {
      let c = 0;
      for (let y = searchY0; y <= searchY1; y++) if (gray[y * W + x] < 192) c++;
      colInk[x] = c;
     }
     const minGridW = Math.round(gap * 2.5);
     const maxGridW = Math.round(gap * 6.0);
     const minGapBetweenHLines = Math.max(4, Math.round(gap * 0.58));
     const grids = [];
     let inB = false, bx0 = 0;
     for (let x = Math.max(4, xLeft - Math.round(gap * 2)); x <= Math.min(W - 5, xRight + Math.round(gap * 2)); x++) {
      if (colInk[x] >= Math.max(5, gap * 0.65) && !inB) { inB = true; bx0 = x; }
      else if (colInk[x] < Math.max(3, gap * 0.35) && inB) {
       inB = false;
       const bw = x - bx0;
       if (bw >= minGridW && bw <= maxGridW) {
        const hLines = [];
        for (let y = searchY0; y <= searchY1; y++) {
         let hd = 0;
         for (let xx = bx0; xx < x; xx++) if (gray[y * W + xx] < 196) hd++;
         if (hd >= bw * 0.65) {
          if (!hLines.length || y - hLines[hLines.length - 1] >= minGapBetweenHLines) hLines.push(y);
         }
        }
        if (hLines.length >= 3) {
         const gy0 = hLines[0];
         const gy1 = hLines[hLines.length - 1];
         const numFretSpaces = Math.max(3, Math.min(4, hLines.length - 1));
         const gh = Math.max(10, gy1 - gy0);
         const gw = Math.max(10, x - 1 - bx0);
         const frets = [];
         const dotOffset = Math.max(1.6, gw / 11.5);
         for (let s = 0; s < 6; s++) {
          const sx = bx0 + (gw * s) / 5.0;
          const fVals = [];
          for (let f = 1; f <= numFretSpaces; f++) {
           const fy = gy0 + gh * (f - 0.5) / numFretSpaces;
           const dL = (255 - sampleBilinearGray(gray, W, H, sx - dotOffset, fy)) / 255;
           const dR = (255 - sampleBilinearGray(gray, W, H, sx + dotOffset, fy)) / 255;
           const dC = (255 - sampleBilinearGray(gray, W, H, sx, fy)) / 255;
           fVals.push(0.45 * (dL + dR) + 0.10 * dC);
          }
          const minFV = Math.min(...fVals);
          const maxFV = Math.max(...fVals);
          const bestFIdx = fVals.indexOf(maxFV);
          if (maxFV >= 0.16 && (maxFV - minFV) >= 0.08) {
           frets.push(bestFIdx + 1);
          } else {
           const abv = (255 - sampleBilinearGray(gray, W, H, sx, gy0 - Math.max(2.5, gh / 6))) / 255;
           frets.push((s <= 1 && abv >= 0.18) ? -1 : 0);
          }
         }
         let bestName = 'C', bestDist = 999;
         for (const [nm, ref] of V13_CHORD_VOICINGS) {
          let dist = 0;
          for (let k = 0; k < 6; k++) {
           if ((frets[k] > 0) !== (ref[k] > 0)) dist += 3.2;
           else if (frets[k] > 0 && ref[k] > 0) dist += Math.abs(frets[k] - ref[k]) * 2.4;
           else if (frets[k] !== ref[k]) dist += 0.45;
          }
          if (dist < bestDist) { bestDist = dist; bestName = nm; }
         }
         grids.push({ xc: 0.5 * (bx0 + x), x0: bx0, x1: x, chord: bestName, chordFrets: frets });
        }
       }
      }
     }
     return grids;
    }
const TUNING_PRESETS = {
     standard: { name: 'Standard tuning (标准调弦)', midi: [64, 59, 55, 50, 45, 40], labels: ['1=E', '2=B', '3=G', '4=D', '5=A', '6=E'] },
     cgdgad:   { name: '特殊调弦 C-G-D-G-A-D',      midi: [62, 57, 55, 50, 43, 36], labels: ['1=D', '2=A', '3=G', '4=D', '5=G', '6=C'] },
     dropd:    { name: 'Drop D (6弦降D)',           midi: [64, 59, 55, 50, 45, 38], labels: ['1=E', '2=B', '3=G', '4=D', '5=A', '6=D'] },
     dropc:    { name: 'Dropped C', midi: [62, 57, 53, 48, 43, 36], labels: ['1=D', '2=A', '3=F', '4=C', '5=G', '6=C'] },
     open_g6:  { name: 'Open G6 (5弦 G / 6弦 D)', midi: [64, 59, 55, 50, 43, 38], labels: ['1=E', '2=B', '3=G', '4=D', '5=G', '6=D'] },
     dadgad:   { name: 'DADGAD 凯尔特特调',         midi: [62, 57, 55, 50, 45, 38], labels: ['1=D', '2=A', '3=G', '4=D', '5=A', '6=D'] },
     opend:    { name: 'Open D 开放调弦',           midi: [62, 57, 54, 50, 45, 38], labels: ['1=D', '2=A', '3=F#', '4=D', '5=A', '6=D'] },
     openg:    { name: 'Open G 开放调弦',           midi: [62, 59, 55, 50, 43, 38], labels: ['1=D', '2=B', '3=G', '4=D', '5=G', '6=D'] },
     halfdown: { name: '全弦降半音 Eb标准',         midi: [63, 58, 54, 49, 44, 39], labels: ['1=Eb', '2=Bb', '3=Gb', '4=Db', '5=Ab', '6=Eb'] },
     bass4:    { name: '四弦贝斯 E-A-D-G', midi: [43, 38, 33, 28], labels: ['1=G', '2=D', '3=A', '4=E'], strings: 4 },
     ukulele:  { name: '尤克里里标准 G-C-E-A (4弦)', midi: [69, 64, 60, 67],         labels: ['1=A', '2=E', '3=C', '4=G'], strings: 4 },
     ukelowg:  { name: '尤克里里 Low-G 调弦 (4弦)',  midi: [69, 64, 60, 55],         labels: ['1=A', '2=E', '3=C', '4=g'], strings: 4 },
     drum_kit: { name: '标准五线架子鼓组 (GM Percussion)', midi: [49, 42, 51, 48, 38, 36], labels: ['Crash', 'HiHat', 'Ride', 'Tom', 'Snare', 'Kick'], strings: 6, isDrum: true }
    };
    const OFL_FONTS = {
     garamond: "'EB Garamond', 'Noto Serif SC', Georgia, serif",
     inter: "'Inter', 'Noto Sans SC', sans-serif",
     grotesk: "'Space Grotesk', 'Noto Sans SC', sans-serif",
     jetbrains: "'JetBrains Mono', monospace"
    };
    const NOTE_NAMES_12 = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const IS_SHARP_PC = new Set([1, 3, 6, 8, 10]);
    function midiToNoteLabel(midi) {
     const oct = Math.floor(midi / 12) - 1;
     const pc = ((midi % 12) + 12) % 12;
     return `${NOTE_NAMES_12[pc]}${oct}`;
    }
    const PUBLIC_DOMAIN_DEMO_SCORE = {
     id: 'public_domain_romance',
     isPublicDemo: true,
     badge: '公版示例 · 爱的罗曼史',
     title: 'Romance de Amor (古典公版体验谱)',
     subtitle: '19世纪西班牙传统民谣 · 零重叠出版排版 · 小节线脉冲闪烁与极光流光开箱体验',
     bpm: 96,
     beatsPerBar: 3,
     beatUnit: 4,
     tuningKey: 'standard',
     capo: 0,
     authority: 'tab6',
     letRing: true,
     designCamera: 'page',
     staffKindLabel: '公版数字曲谱示例',
     confirmMeta: { bpmSource: 'symbolic', scoreType: 'dual_5_6', confirmed: true },
     metronomeVisual: { mode: 'both', corner: 'top-right', barlineFlash: true, scale: 1.0, opacity: 0.92 },
     pageDataUrls: [],
     debugPages: [],
     zones: null,
     crossCheck: { status: 'verified_match', currentRate: 1.0, conflicts: [], message: '公版数字标准谱 · 五线与六线 100% 同步' },
     chordDiagrams: [
      { name: 'Em', baseFret: 1, frets: [0, 2, 2, 0, 0, 0] },
      { name: 'B7', baseFret: 1, frets: [-1, 2, 1, 2, 0, 2] }
     ],
     measures: [
      {
       bar: 1, row: 0, chord: 'Em', leadingRestBeats: 0, isFinalBar: false,
       events: [
        { beat: 0.0, dur: 0.3333, notes: [{ str: 6, fret: 0 }, { str: 1, fret: 7 }] },
        { beat: 0.3333, dur: 0.3333, notes: [{ str: 2, fret: 0 }] },
        { beat: 0.6667, dur: 0.3333, notes: [{ str: 3, fret: 0 }] },
        { beat: 1.0, dur: 0.3333, notes: [{ str: 1, fret: 7 }] },
        { beat: 1.3333, dur: 0.3333, notes: [{ str: 2, fret: 0 }] },
        { beat: 1.6667, dur: 0.3333, notes: [{ str: 3, fret: 0 }] },
        { beat: 2.0, dur: 0.3333, notes: [{ str: 1, fret: 7 }] },
        { beat: 2.3333, dur: 0.3333, notes: [{ str: 2, fret: 0 }] },
        { beat: 2.6667, dur: 0.3333, notes: [{ str: 3, fret: 0 }] }
       ]
      },
      {
       bar: 2, row: 0, chord: 'Em', leadingRestBeats: 0, isFinalBar: false,
       events: [
        { beat: 0.0, dur: 0.3333, notes: [{ str: 6, fret: 0 }, { str: 1, fret: 7 }] },
        { beat: 0.3333, dur: 0.3333, notes: [{ str: 2, fret: 0 }] },
        { beat: 0.6667, dur: 0.3333, notes: [{ str: 3, fret: 0 }] },
        { beat: 1.0, dur: 0.3333, notes: [{ str: 1, fret: 5 }] },
        { beat: 1.3333, dur: 0.3333, notes: [{ str: 2, fret: 0 }] },
        { beat: 1.6667, dur: 0.3333, notes: [{ str: 3, fret: 0 }] },
        { beat: 2.0, dur: 0.3333, notes: [{ str: 1, fret: 3 }] },
        { beat: 2.3333, dur: 0.3333, notes: [{ str: 2, fret: 0 }] },
        { beat: 2.6667, dur: 0.3333, notes: [{ str: 3, fret: 0 }] }
       ]
      },
      {
       bar: 3, row: 1, chord: 'Em', leadingRestBeats: 0, isFinalBar: false,
       events: [
        { beat: 0.0, dur: 0.3333, notes: [{ str: 6, fret: 0 }, { str: 1, fret: 3 }] },
        { beat: 0.3333, dur: 0.3333, notes: [{ str: 2, fret: 0 }] },
        { beat: 0.6667, dur: 0.3333, notes: [{ str: 3, fret: 0 }] },
        { beat: 1.0, dur: 0.3333, notes: [{ str: 1, fret: 2 }] },
        { beat: 1.3333, dur: 0.3333, notes: [{ str: 2, fret: 0 }] },
        { beat: 1.6667, dur: 0.3333, notes: [{ str: 3, fret: 0 }] },
        { beat: 2.0, dur: 0.3333, notes: [{ str: 1, fret: 0 }] },
        { beat: 2.3333, dur: 0.3333, notes: [{ str: 2, fret: 0 }] },
        { beat: 2.6667, dur: 0.3333, notes: [{ str: 3, fret: 0 }] }
       ]
      },
      {
       bar: 4, row: 1, chord: 'B7', leadingRestBeats: 0, isFinalBar: true,
       events: [
        { beat: 0.0, dur: 0.3333, notes: [{ str: 5, fret: 2 }, { str: 1, fret: 2 }] },
        { beat: 0.3333, dur: 0.3333, notes: [{ str: 2, fret: 0 }] },
        { beat: 0.6667, dur: 0.3333, notes: [{ str: 3, fret: 2 }] },
        { beat: 1.0, dur: 0.3333, notes: [{ str: 1, fret: 2 }] },
        { beat: 1.3333, dur: 0.3333, notes: [{ str: 2, fret: 0 }] },
        { beat: 1.6667, dur: 0.3333, notes: [{ str: 3, fret: 2 }] },
        { beat: 2.0, dur: 1.0, notes: [{ str: 5, fret: 2 }, { str: 4, fret: 1 }, { str: 3, fret: 2 }, { str: 1, fret: 2 }] }
       ]
      }
     ]
    };
    const BUILTIN_DEMO_PACK = [
     PUBLIC_DOMAIN_DEMO_SCORE,
     {
      id: 'demo_standing_fingerstyle',
      isPublicDemo: true,
      badge: '示范 · 立式双卡指弹',
      title: '指间星河 · 立式把位特效示范',
      subtitle: '原创分解和弦示范 · 当前把位与下一小节',
      bpm: 108,
      beatsPerBar: 4,
      beatUnit: 4,
      tuningKey: 'standard',
      capo: 2,
      authority: 'tab6',
      letRing: true,
      designCamera: 'standing',
      staffKindLabel: '立式双卡吉他指弹示范',
      confirmMeta: { bpmSource: 'symbolic', scoreType: 'fingerstyle', confirmed: true },
      metronomeVisual: { mode: 'both', corner: 'top-right', barlineFlash: true, scale: 1.0, opacity: 0.92 },
      pageDataUrls: [],
      debugPages: [],
      zones: null,
      chordDiagrams: [
       { name: 'C', baseFret: 1, frets: [-1, 3, 2, 0, 1, 0] },
       { name: 'G', baseFret: 1, frets: [3, 2, 0, 0, 0, 3] },
       { name: 'Am7', baseFret: 1, frets: [-1, 0, 2, 0, 1, 0] },
       { name: 'Fmaj7', baseFret: 1, frets: [-1, -1, 3, 2, 1, 0] }
      ],
      measures: [
       { bar: 1, row: 0, chord: 'C', events: [
        { beat: 0, dur: 0.5, notes: [{ str: 5, fret: 3 }, { str: 2, fret: 1 }] },
        { beat: 0.5, dur: 0.5, notes: [{ str: 4, fret: 2 }] },
        { beat: 1, dur: 0.5, notes: [{ str: 3, fret: 0 }] },
        { beat: 1.5, dur: 0.5, notes: [{ str: 1, fret: 0 }] },
        { beat: 2, dur: 0.5, notes: [{ str: 2, fret: 1 }] },
        { beat: 2.5, dur: 0.5, notes: [{ str: 3, fret: 0 }] },
        { beat: 3, dur: 0.5, notes: [{ str: 1, fret: 3 }] },
        { beat: 3.5, dur: 0.5, notes: [{ str: 2, fret: 1 }] }
       ] },
       { bar: 2, row: 0, chord: 'G', events: [
        { beat: 0, dur: 0.5, notes: [{ str: 6, fret: 3 }, { str: 2, fret: 0 }] },
        { beat: 0.5, dur: 0.5, notes: [{ str: 4, fret: 0 }] },
        { beat: 1, dur: 0.5, notes: [{ str: 3, fret: 0 }] },
        { beat: 1.5, dur: 0.5, notes: [{ str: 1, fret: 3 }] },
        { beat: 2, dur: 0.5, notes: [{ str: 2, fret: 0 }] },
        { beat: 2.5, dur: 0.5, notes: [{ str: 3, fret: 0 }] },
        { beat: 3, dur: 0.5, notes: [{ str: 1, fret: 2 }] },
        { beat: 3.5, dur: 0.5, notes: [{ str: 2, fret: 0 }] }
       ] },
       { bar: 3, row: 1, chord: 'Am7', events: [
        { beat: 0, dur: 0.5, notes: [{ str: 5, fret: 0 }, { str: 1, fret: 0 }] },
        { beat: 0.5, dur: 0.5, notes: [{ str: 4, fret: 2 }] },
        { beat: 1, dur: 0.5, notes: [{ str: 3, fret: 0 }] },
        { beat: 1.5, dur: 0.5, notes: [{ str: 2, fret: 1 }] },
        { beat: 2, dur: 0.5, notes: [{ str: 1, fret: 3 }] },
        { beat: 2.5, dur: 0.5, notes: [{ str: 2, fret: 1 }] },
        { beat: 3, dur: 0.5, notes: [{ str: 3, fret: 0 }] },
        { beat: 3.5, dur: 0.5, notes: [{ str: 4, fret: 2 }] }
       ] },
       { bar: 4, row: 1, chord: 'Fmaj7', isFinalBar: true, events: [
        { beat: 0, dur: 0.5, notes: [{ str: 4, fret: 3 }, { str: 1, fret: 0 }] },
        { beat: 0.5, dur: 0.5, notes: [{ str: 3, fret: 2 }] },
        { beat: 1, dur: 0.5, notes: [{ str: 2, fret: 1 }] },
        { beat: 1.5, dur: 0.5, notes: [{ str: 1, fret: 0 }] },
        { beat: 2, dur: 2.0, notes: [{ str: 4, fret: 3 }, { str: 3, fret: 2 }, { str: 2, fret: 1 }, { str: 1, fret: 0 }] }
       ] }
      ]
     },
     {
      id: 'demo_drum_thunder',
      isPublicDemo: true,
       badge: '示范 · 架子鼓',
       title: '激燃鼓点 · 架子鼓重拍示范',
      subtitle: '原创摇滚节拍示范 · 32kHz 原声鼓采样 + 简笔画鼓手视角 + 重拍脉冲波纹',
      bpm: 116,
      beatsPerBar: 4,
      beatUnit: 4,
      tuningKey: 'drum_kit',
      notationKind: 'drum_5',
      capo: 0,
      designCamera: 'standing',
       staffKindLabel: '架子鼓舞台示范',
      confirmMeta: { bpmSource: 'symbolic', scoreType: 'drum', confirmed: true },
      metronomeVisual: { mode: 'both', corner: 'top-right', barlineFlash: true, scale: 1.0, opacity: 0.94 },
      pageDataUrls: [],
      debugPages: [],
      zones: null,
      chordDiagrams: [],
      measures: [1, 2, 3, 4].map((bar) => ({
       bar, row: Math.floor((bar - 1) / 2), isFinalBar: bar === 4,
       events: [
        { beat: 0, dur: 0.5, accent: true, drumVoices: bar === 1 ? ['kick', 'crash'] : ['kick', 'hihat_closed'], notes: [{ str: 6, fret: 36, drumRole: 'kick' }, { str: 1, fret: bar === 1 ? 49 : 42, drumRole: bar === 1 ? 'crash' : 'hihat_closed' }] },
        { beat: 0.5, dur: 0.5, drumVoices: ['hihat_closed'], notes: [{ str: 1, fret: 42, drumRole: 'hihat_closed' }] },
        { beat: 1, dur: 0.5, accent: true, drumVoices: ['snare', 'hihat_closed'], notes: [{ str: 3, fret: 38, drumRole: 'snare' }, { str: 1, fret: 42, drumRole: 'hihat_closed' }] },
        { beat: 1.5, dur: 0.5, drumVoices: ['kick', 'hihat_closed'], notes: [{ str: 6, fret: 36, drumRole: 'kick' }, { str: 1, fret: 42, drumRole: 'hihat_closed' }] },
        { beat: 2, dur: 0.5, drumVoices: ['kick', 'hihat_closed'], notes: [{ str: 6, fret: 36, drumRole: 'kick' }, { str: 1, fret: 42, drumRole: 'hihat_closed' }] },
        { beat: 2.5, dur: 0.5, drumVoices: ['hihat_open'], notes: [{ str: 1, fret: 46, drumRole: 'hihat_open' }] },
        { beat: 3, dur: 0.5, accent: true, drumVoices: bar === 4 ? ['snare', 'tom1'] : ['snare', 'hihat_closed'], notes: [{ str: 3, fret: 38, drumRole: 'snare' }, { str: 2, fret: bar === 4 ? 48 : 42, drumRole: bar === 4 ? 'tom1' : 'hihat_closed' }] },
        { beat: 3.5, dur: 0.5, drumVoices: bar === 4 ? ['tom2', 'tom3'] : ['hihat_closed'], notes: [{ str: 4, fret: bar === 4 ? 45 : 42, drumRole: bar === 4 ? 'tom2' : 'hihat_closed' }] }
       ]
      }))
     },
     {
      id: 'demo_piano_waterfall',
      isPublicDemo: true,
      badge: '示范 · 钢琴瀑布流',
      title: '月光流影 · 双手钢琴瀑布流示范',
      subtitle: '三角钢琴采样 · 蓝青双手瀑布流',
      bpm: 84,
      beatsPerBar: 4,
      beatUnit: 4,
      tuningKey: 'standard',
      notationKind: 'jianpu_grand',
      capo: 0,
      designCamera: 'standing',
      staffKindLabel: '双手钢琴瀑布流示范',
      confirmMeta: { bpmSource: 'symbolic', scoreType: 'piano', confirmed: true },
      metronomeVisual: { mode: 'both', corner: 'top-right', barlineFlash: true, scale: 1.0, opacity: 0.90 },
      pageDataUrls: [],
      debugPages: [],
      zones: null,
      chordDiagrams: [],
      measures: [
       { bar: 1, row: 0, chord: 'C', events: [
        { beat: 0, dur: 1, notes: [{ midi: 48, isLeftHand: true }, { midi: 64 }, { midi: 72 }] },
        { beat: 1, dur: 1, notes: [{ midi: 55, isLeftHand: true }, { midi: 67 }] },
        { beat: 2, dur: 1, notes: [{ midi: 60, isLeftHand: true }, { midi: 76 }] },
        { beat: 3, dur: 1, notes: [{ midi: 55, isLeftHand: true }, { midi: 74 }] }
       ] },
       { bar: 2, row: 0, chord: 'G', events: [
        { beat: 0, dur: 1, notes: [{ midi: 43, isLeftHand: true }, { midi: 71 }] },
        { beat: 1, dur: 1, notes: [{ midi: 50, isLeftHand: true }, { midi: 67 }] },
        { beat: 2, dur: 1, notes: [{ midi: 55, isLeftHand: true }, { midi: 74 }] },
        { beat: 3, dur: 1, notes: [{ midi: 50, isLeftHand: true }, { midi: 71 }] }
       ] },
       { bar: 3, row: 1, chord: 'Am', events: [
        { beat: 0, dur: 1, notes: [{ midi: 45, isLeftHand: true }, { midi: 72 }] },
        { beat: 1, dur: 1, notes: [{ midi: 52, isLeftHand: true }, { midi: 69 }] },
        { beat: 2, dur: 1, notes: [{ midi: 57, isLeftHand: true }, { midi: 76 }] },
        { beat: 3, dur: 1, notes: [{ midi: 52, isLeftHand: true }, { midi: 72 }] }
       ] },
       { bar: 4, row: 1, chord: 'F', isFinalBar: true, events: [
        { beat: 0, dur: 1, notes: [{ midi: 41, isLeftHand: true }, { midi: 69 }] },
        { beat: 1, dur: 1, notes: [{ midi: 48, isLeftHand: true }, { midi: 65 }] },
        { beat: 2, dur: 2, notes: [{ midi: 48, isLeftHand: true }, { midi: 60 }, { midi: 64 }, { midi: 72 }] }
       ] }
      ]
     }
    ];
    const GLYPH_BANK_B64 = {"0":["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"],"1":["AAUWJnvRyJFdLgAAAAAFDipFic7Cj10uAAAAABAgUYKkx7WKXS4AAAAAKjVYe5u7rIZdLgAAAABTTj8wbaunhF0uAAAAAE1EJghVo6WDXS4AAAAAGhcNA1KipYNdLgAAAAAAAAAAUaGlg10uAAAAAAAAAABRoaWDXS4AAAAAAAAAAFGhpYNdLgAAAAAAAAAAUaGlg10uAAAAAAAAAABRoaWDXS4AAAAAAAAAAFGhpYNdLgAAAAAAAAAAUaGlg10uAAAAAAAAAABRoaWDXS4AAAAAQEBAQH25vKKGYkA1Kia/v7+/1Ojp4NfLv559cv//////////////06eY","AAEDJWak4NuUVBwAAAAMHkJgeKLd2ZNUHAAAAB5Hl6+NnNnWklQcAAAAR1JoYkBhxtaSVBwAAABHQzkoDj661pJUHAAAAA0MCwcCPrrWklQcAAAAAAAAAAA+utaSVBwAAAAAAAAAAD661pJUHAAAAAAAAAAAPrrWklQcAAAAAAAAAAA+utaSVBwAAAAAAAAAAD661pJUHAAAAAAAAAAAPrrWklQcAAAAAAAAAAA+utaSVBwAAAAAAAAAAD661pJUHAAAAAAAAAAAPrrWklQcAAAAAAAAAAA+utaSVBwAAAB1fY2Vla/i7tK4oJWVlcjW8f//////////////","AAABBUOl4dJ5LgAAAAAABRVYjLnn0nkuAAAAAAUnWJWlnd7SeS4AAAAAEmvKk2I/v9J5LgAAAAAiT3g5Kj+/0nkuAAAAABUkMA4WP7/SeS4AAAAAAAAAABY/v9J5LgAAAAAAAAAAFj+/0nkuAAAAAAAAAAAWP7/SeS4AAAAAAAAAABY/v9J5LgAAAAAAAAAAFj+/0nkuAAAAAAAAAAAWP7/SeS4AAAAAAAAAABY/v9J5LgAAAAAAAAAAFj+/0nkuAAAAAAAAAAAWP7/SeS4AAAAAAAAAABY/v9J5LgAAAAA6UGpqd4/a5bGFampWRIzB/////////////86k","AAIFKGup4vPcnDQAAAADEStShrfm89ycNAAAAAkueKe70+/y25w0AAAAEDyUuay65fDbnDQAAAAXOoCJV2zK79qcNAAAABQrWVUhQ7zu2pw0AAAABw4eHAtAu+7anDQAAAAAAAAAAD667tqcNAAAAAAAAAAAPrru2pw0AAAAAAAAAAA+uu7anDQAAAAAAAAAAD667tqcNAAAAAAAAAAAPrru2pw0AAAAAAAAAAA+uu7anDQAAAAAAAAAAD667tqcNAAAAAAAAAAAPrru2pw0AAAADBkzQEBuy/LjtWc+OjgkS5i/v8/u+/bmzLmuqDBky///////////9+jg","AAUMYLfj/POaEQAAAAAOK1qZ1O7885oRAAAAACZkxub5/fzzmhEAAAAAmK3Ot6Tc/POaEQAAAADJu6R/acX885oRAAAAAJ1yLzhVvvzzmhEAAAAATjQLJVG8/POaEQAAAAAAAAAiUbz885oRAAAAAAAAACJRvPzzmhEAAAAAAAAAIlG8/POaEQAAAAAAAAAiUbz885oRAAAAAAAAACJRvPzzmhEAAAAAAAAAIlG8/POaEQAAAAAAAAAiUbz885oRAAAAAFtbXHKQ1P33vmdcWDwq9fb4+fr9///8+PjuoXH8/f////////////WmdPz9////////////9aZ0","AAAKRZLn9///awkBAAAcRHqp0vX8//9rCQEAAFiT2Obq6vj//2sJAQAAs9Tzyre46P//awkBAACZjHRDWp3e//9rCQEAAEw9Jgs5lNv//2sJAQAAAAAAADmU2///awkBAAAAAAAAOZTb//9rCQEAAAAAAAA5lNv//2sJAQAAAAAAADmU2///awkBAAAAAAAAOZTb//9rCQEAAAAAAAA5lNv//2sJAQAAAAAAADmU2///awkBAAAAAAAAOZTb//9rCQEAAAAAAAA5lNv//2sJAQAAjp6xscLe9P//0rSxsbHM5P///////////////8zk////////////////","lKPR/////v3YbAAAAABvep2/yNDe8NhsAAAAACUpNEBZcZ7X2GwAAAAAAAAAACFBfsrYbAAAAAAAAAAAIUF+ythsAAAAAAAAAAAhQX7K2GwAAAAAAAAAACFBfsrYbAAAAAAAAAAAIUF+ythsAAAAAAAAAAAhQX7K2GwAAAAAAAAAACFBfsrYbAAAAAAAAAAAIUF+ythsAAAAAAAAAAAhQX7K2GwAAAAAAAAAACFBfsrYbAAAAAAAAAAAIUF+ythsAAAAAAAAAAAhQX7K2GwAAAAAGR8vQFlxntfikUBAQEBLXI6/yNDf8vXav7+/v2R6vf//////////////","Ahk+caXU9fyvMBAAAAAeQXmBhaTI8K8wEAAAAC9XlnhVbZjirzAQAAAAChEeGBdPkeGvMBAAAAAAAAAACEiP4K8wEAAAAAAAAAAISI/grzAQAAAAAAAAAAhIj+CvMBAAAAAAAAAACEiP4K8wEAAAAAAAAAAISI/grzAQAAAAAAAAAAhIj+CvMBAAAAAAAAAACEiP4K8wEAAAAAAAAAAISI/grzAQAAAAAAAAAAhIj+CvMBAAAAAAAAAACEiP4K8wEAAAAAAAAAAISI/grzAQAAAAAAAAAAhIj+CvMBAAAAACL3eAhKTH8NeYiH1oWgRe7f//////////+s+0","H0N0ptL5/cRPHAAAAACluNHh8P3+xE8cAAAAANrVzLa81PHETxwAAAAAnIltRl6d38RPHAAAAAAAAAAAOpjdxE8cAAAAAAAAAAA6mN3ETxwAAAAAAAAAADqY3cRPHAAAAAAAAAAAOpjdxE8cAAAAAAAAAAA6mN3ETxwAAAAAAAAAADqY3cRPHAAAAAAAAAAAOpjdxE8cAAAAAAAAAAA6mN3ETxwAAAAAAAAAADqY3cRPHAAAAAAAAAAAOpjdxE8cAAAAAAAAAAA6mN3ETxwAAAAAW3KOjqfR8OWxmo6OWy+kzv////////////+jVKTO/////////////6NU","iLP3//////+kEgAAAABmhrnJ1u///6QSAAAAACItPl6F0P//pBIAAAAAAAAAKFzA//+kEgAAAAAAAAAoXMD//6QSAAAAAAAAAChcwP//pBIAAAAAAAAAKFzA//+kEgAAAAAAAAAoXMD//6QSAAAAAAAAAChcwP//pBIAAAAAAAAAKFzA//+kEgAAAAAAAAAoXMD//6QSAAAAAAAAAChcwP//pBIAAAAAAAAAKFzA//+kEgAAAAAAAAAoXMD//6QSAAAAAAAAAChcwP//pBIAAAAAHio9XoXQ//+7TUA8HQpafrjJ1u///+jEv7RYHnio9f//////////8HUo","AR5Kh8Dz+///nkgKAAAZV6XD4Pn9//+eSAoAADCL8+nn6/j//55ICgAALnfCkIid3///nkgKAAAXOVs9UIPW//+eSAoAAAAAAAAvfdT//55ICgAAAAAAAC991P//nkgKAAAAAAAAL33U//+eSAoAAAAAAAAvfdT//55ICgAAAAAAAC991P//nkgKAAAAAAAAL33U//+eSAoAAAAAAAAvfdT//55ICgAAAAAAAC991P//nkgKAAAAAAAAL33U//+eSAoAAAUXKytSk9v//65nMysrG3HU1Nzp+P//7+DW1NQgiP///////////////yCI////////////////","HUqCu+j8///djAAAAACcudXo9/7//92MAAAAAM/PxazL6P//3YwAAAAAlIFhNoXL///djAAAAAAAAAAAcsn//92MAAAAAAAAAAByyf//3YwAAAAAAAAAAHLJ///djAAAAAAAAAAAcsn//92MAAAAAAAAAAByyf//3YwAAAAAAAAAAHLJ///djAAAAAAAAAAAcsn//92MAAAAAAAAAAByyf//3YwAAAAAAAAAAHLJ///djAAAAAAAAAAAcsn//92MAAAAAAAAAAByyf//3YwAAAAAbYCOjsDn///wzI6OiIHE5v/////////////16MTm//////////////Xo"],"2":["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","Czl0stPr9unDhzEOAABcmtHl8Pj8+OvWt1cbAH6wy6+imJSgxun8q08AXXBrOyMSDCFksfvrhAQAAAAAAAAAAAZL7vqaEwAAAAAAAAAAAT/X8ZUKAAAAAAAAAAAMUunXeAQAAAAAAAABAzeK+KFIAAAAAAAAAQYahdTaUxAAAAAAAAAEIJLSw1IaAgAAAAAACEGV1KheFQYAAAAAAwtMmNKqWhkAAAAAAAQZRa/StEUUAAAAAAAAFFje7KMyCAAAAAAAACJ6yeuIPAsCAAAAAAAAarn1+L2bjo6Ojo6OXBuc1f////////////+mMJzV/////////////6Yw","NFCJttnt8+7fv45YHwJVY4CXqrjBzNjMqXo+IJeKb1pNTl6HyebgvX1dinZNLBcTIVaw5vfjq48uJxoPCAYLOY/L7u3JtwAAAAAAAAEuh8fs8dXHAAAAAAABAjWZ2PLvzr4AAAAAAAocVbLo9+WzmQAAAAAAG1GO0/f604JaAAAACBlEiL/o8dqmVCwAAAAZSoPD6PPYl10pDwAIGEGBuebw1qVdKg4AABhHgMDm8taSWCoOBQAfP3+35vHXpFkmDQAAAFx8vubz2JRaKg0EAAAAmrPm/vvZlmhNQEA/PDvZ4vX//vLczcS/v7y1sfj6/f//////////+vHs","F0F6r9bx9OvYrHIlCwBmjL3X6/j69ezWtohCDK/L6N/a1tvm+P367oMqnpmNYkU1S4Tf9P77sXBNRzshEAYUR6Hc///FkwAAAAAAAAAkbMf//8ueAAAAAAAAACh4zP//vocAAAAAAAEOSbLj/vmeTwAAAAADCjSA7fn02nAYAAAAAA8rldn6+9V0MQUAAAMTR5HT9vrDgTERAAAFEUCQ8fjw13crBgAAABZDquL79sNgKwkBAAAhWKLg9/KybSIMAAAAAFah9/356odILCsrKyUgqM/9/v7759rV1NTUuKC82//////////////dwLzb/////////////93A","BzVwqdXu+PLbrVgcAABQns/i8fn9+/Pkx38xAHTS6sejlaDG9P/+0ngMb7OqZCUNIWnM/f/9uCteSiMAAAAAIXL5///MYRUQCAAAAAATVPf//89rAAAAAAAAABdd+P//yVgAAAAAAAABLo76//i0LwAAAAAAAA1e2P3+4IcCAAAAAAACWbr6//iXLwAAAAABCWK37P74nUMLAAAAAxtdvu786aZFEQAAAAMcXc/2/OWqNQwAAAAADmnZ///xoCcCAAAAABd8zff+6oo1CQAAAAAAVLz2///zvpeOjo6OelCA1v/////////////bkIDW/////////////9uQ"],"3":["ABM5cLfm+vzuyIpRGwAHJF6Kq77Dw8GznXEuDhZHpr+Rb1RRZYrCsVUoHk2rtGk1FhIpZcnMb0AcN2ppMxIHBg5HscN6VhUiODQSAQEGEUmwvnRQBwwTEQYCBBQzbcS/Xi0AAAAGEiU8VXKSuZ9DFQAAABI3aavMz7uQXyUHAAAAEjdpq8rKtY5hLhUAAAAGEiQ8UWSEsaViQA4RFhMGAQMPJVqvvoVpKDJDORMAAQUNOYqqmZA3THhvMxAHBQk2iaydlzhhtLVlMBUPHlKswpR8Klavwo5qU05bfri1dFMOLWqVr77CxMK7roVAHgAYSH6/6Pr/9tipbSYC","HT6Bs9Xr9fTnx5RdIgVsfJymm5WWmZ+lq5BVONfOvY9HHBAYOHPJ156BgHRdQR4KBgkVRJe9t7M5LxwOBQAAAAApe67EzwsJBQIBAAAAACt/scLJAAAAAAABBBAkVqW9no4AAAAEDBQcNFuMycBvSAAAACFkkam5wbifdDYYAAAAIWSRqLa6sJl2SDEAAAAEDBQbLEd1tsWkkwAAAAAAAQQMGj96psTSEA0GAgEAAAAAFkKB1f9XRSALBAAAAAAYRoXX/6CLYDscCgUHDzFtotHo69q5h0MbDhIpXK7RxsF9iaGonpiWlpieq5twWy1Njb3e8ffz5symczMT","ABpFlszv/frmsW8bBgAlZa6xm3d2f5O5vIc7AWuu7ZtUFw8bPJ/f4XITytfQPgQAAAAAVq79mTiKhXIhAQAAAABElvmnUD03LAwAAAAAAEuf+p9EAAAAAAAAAwoXcbzogSMAAAAAAAEQM2zG4pxGAwAAAxJRqrC6zLmOQRgAAAADElGqrrXAro5YKQYAAAAAAAELJEuk3dp0HAAAAAAAAAIHEDyC7bZ3VkcuDgAAAAAAElrw1KW6n3EgAAAAAAAOU+/bsf3ouzYBAAAAACRv9MyXmsfqlU4XDBQsfML1m0c/e7y2nXx1eIOvwKVWFQAoYqzd+//45MGJNRMA","ASFgmMvr+frsy5ZcHwAXOX2rwsrFx8/HrHw4FUJquc+uiF1ilr7ZvGk+QmGhqXtNHylrrOreiV4WIDY4KRoKHE+Q4eOZdAAAAAAAAQMeUpLg4JJsAAAAAAACCC51sufSdEQAAAAHFSdAaqXI1KxSJAAAABU9b6vR4NGmby4MAAAAFT1vq87ZyqV1Oh0AAAAHFSc+YI2y0b95VgAAAAAAAgYhUpLh6KeGAAAAAAABAhApa9Pyw6sgKDg3JBUIDyVo0vPGsGF4qKRuPxkcRoje67GUZITFz6R8WVl9p9TKiGcnSo65yM3Ix8vGt45KJwktc63a9v/+8tapcCoH","AAwnerfl8/PktHUeBwADMnKt1fD4+O/Tp18nAApp2/X8+fj5+/3svFQALYLl7cF5aXek3PfkaQEybbCudyIRLHPK+/FxAgkUISAWBgkwe8312WMAAAAAACZhdZG3y8CGOQAAAAAAUM7v/PjKijEPAAAAAABQzu/+/duiRxoAAAAAADiPqb/S2saEPAcAAAAABxIdP3nJ9ud1FAAAAAAAAAUWNK77+Y4wDxcgHhQFAgUNnfv+m0RTfa2kbRwNGkO1/v+SM1Oa6+e5dGdyldb67n0dJYTz+/z5+Pn6/fLSYQMPQ4i83/X59erPpmktAQAVPI/I7vXu26xvHggA","AAAUR5jM6ffszZxCEQAAG1Wy1Or2/Pfq1qdaDQRMp/723Ly2y+X/9J0wDY/1/+CKIxFSqf//v2kslOj1n0wJBCZ2///Edh1PeH9IHAIKO43//bRUAAAAAAcbNkOCwvDchyEAAAAAIn/q7O/huWYpAwAAAAAli////u/LeDIAAAAAABhZpavD2ua0ayUAAAAAAAAFFFKi/P7AbgAAAAAAAAEEEVTk+N+zMld3gDoRAAAAQOD26s5Tpun1iDkIBBFW6fjoyTSo/v/TfSAPQ5f+/9iiEG3I//LYu7bG4P/3rEwAMXO+3O/6/Pfr16tiFgABHWOq2fP57dCfRhQA","JkmNweb4+OfEjUIVBwBBV4Sitb/Bv7ibZDcTAHl2cGRTTlNworWpeSkAcGRMNBkQFTuCs8+kNwAlIhkRCAUHIlaS1rg+AAAAAAAAAgUhVY/QszwAAAAAAAAFEDh+q72VMgAABhMkOUlTc6m1mmkjAAATOWuqy8/S1LBmMhEAABM5a6vLz9DNrnA9FgMABhMkOklSbZiwtYw1CAAAAAABBQ8uY5vWvU0UAAAAAAACBRQvb9PNXyctJRULBQQGFjBx1c9eJodvPh8PDBQzaKDcwEwSm4trVUxLUWmUr7uSNQVpepuxvsPAu7ObckYYAlFyst73//fjw5FNIAsA","Ci5mn9Pt+vTdvns2FQA3UXqBg4SFiZq0rJZLHFNgdVIqFg4aSo/O+IpHERQYEQgEAwUTJ5j9tYcAAAAAAAAAAAULif+8kgAAAAAAAAEEESKU+at7AAAAAAABBhVFh8LneDIAAAAzaHuIkqnKso5BEQAAAFWuy9/i5OWhVykLAAAAESIrNUZxsMzTcjYAAAAAAAEFECxTp+ythQAAAAAAAAAAAQNx39TNAAAAAAAAAAAAAWTI2OQAAAAAAAAAAAIEbdXV1RsXEQoFAwMGEyOK68WsiXVSNBkPDyFQkszzkVNlbn2Bg4WGiZiuo49KHyVQlsPo+Pvr0K5qKBAA","ACNYnMbl9u/Rm0wWAAAYd8fe7Pb8+vDew24rACOP07almZObt9r/xWYGGl16RigTCRdIkfH3mRcAAAAAAAAAAAA3wO2pNwAAAAAAAAAAADW87KImAAAAAAABAw0uceHagQ8AAAQNQVZZZIq03JlIAAAACyjC////+92bOAoAAAALKML////+78hfHgAAAAQNQVZZZIKu5cVyFgAAAAAAAQMNJly2561HAAAAAAAAAAAAH27VxXkAAAAAAAAAAAAhc9fKhF9mWCkXCwkXPHvY9LZVhK3ApZuUk5uw0PvagiBioNbq9Pr8+O7ex4c/AA9Dg8Dd8Pfry5tYGgEA","I0OEtdft9vTny6FrKQg+U3qXqbjD0N3WuYtKKnVwZ1tMTF2Iy+zpyY1ubWBFLRYRIFa07Pzrt5wlIBcPBwYKO5fV9fDItAAAAAABBAo7l9X17sCoAAAAAQILH1e06/zinnwACBgqOkxgjNL08cd3UAAYSXqrx83c9PHTm0oiABhJeqvHzNnv7NGhWzgACBgqO0tchMPn7NeokQAAAAECCxtKmtP099vNAAAAAAEECS5zsen/9O8rJBULBQUILXKx6f/18IBqPyEQDhpGmNH0993QlYdpVUpLV3q42uHQqJRqeJWptr7Bx9LLsoxXPFVxqtPr9/bu38SbaS4Q","CTNtqtHr9vXqzKBcJgA7crbV6PX7+vXm0K5kKGqm6eDZ1tji8vr//6daYn2UYkQyPmy95///vIQwOj8iEAcWT7Di//+xbgAABB4pLjxsveT05ItBAAAVk8vV2OLy68d2OA0AABmx8//////21pJDCAAAFZPL1tvl9vzz0nIjAAAEHisySn/Q7vz2sHUAAAAAAgUTPYLP///SqgAAAAAAAAAUPLP//+TLAAAAAAAAABQ7s///5c9dSCwZDAUSO4DP///XtMKhdFM/Mkh7zu7++7uD5OTj3djW2uX1+/nrhjGNqs/j8vv69OnSsoRCDi5fn8fk9/Xp06VrIQoA","ACdlpdHp9vTjxIo+CAAYiMzh8Pj8+/br2K5jBSOky6ybk5q45P7/8agnGmtrNhgJFU+t+///xk4AAAAAAAAAGWL4///HUAAAAAAABRZQrPv/76IaAAAYSo6Qmrjj/c+RSQUAACuF///////+wmcdAAAAJnbj5Ofw+v/3rk4FAAAFDxwmQoPY/f70riwAAAAAAAQOLXL4///RcAAAAAAAAAAGN+z8/9+cAAAAAAAAAAIu5Pr/4qcAAAAAAAAACUH2///dlH1wTSURCR5asfv//8dQsMG6o5eTn8Dr/v7ZhhuFt9zt9vz89+7exIQ5ABhUlcjj9vboy51PGQAA"],"4":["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","AAAAAAAAF4rX//9RBwAAAAAAABNGxe76/1EHAAAAAAADPJLJ3ez/UQcAAAAAABp00Y6u3f9RBwAAAAAAYLHKMX/d/1EHAAAACiOqs2cUed3/UQcAAAEmg7yJIQV33f9RBwAAFVfVmUkAAHfd/1EHAANImONSDgAAd93/UQcAGIvEeSUCAAB33f9RBwB+rqEkCgAAAHfd/1EHANPZv3JxcXFxs+z/nnVx/////////////////////////////////////zk5OTk5OTk5leX/eD45AAAAAAAAAAB33f9RBwAAAAAAAAAAAHfd/1EHAAAAAAAAAAAAd93/UQcA","AAAAAA4qq/H+/8UxCwAAAAEEI1a78/7/xTELAAAAAgtMr9z2///FMQsAAAEIMH7g1uD+/8UxCwAAAhVzuempr/v/xTELAAAWQanPx36P+f/FMQsAATyM1MF4VYD4/8UxCwAYZcHXoD06ePj/xTELAEWS4rRrFi14+P/FMQsAYKr1uXxBXJr6/9RlNh1orvzo08DJ3f3/8cyLV1GEv7+/wMnd/f/xzItXGyxAQEBBXJr6/9RlNh0AAAAAAAImePj/xTELAAAAAAAAAiZ4+P/FMQsAAAAAAAACJnj4/8UxCwAAAAAAAAImePj/xTELAAAAAAAAAiZ4+P/FMQsA","AAAAAAAKje3//81XAAAAAAAAA0Gx9v//zVcAAAAAAAIPiNr+///NVwAAAAAADDXK9Pz//81XAAAAAAEkiunW1v//zVcAAAAAC0rc8KOn///NVwAAAAAxjfbUbID//81XAAAADmLM+I5Adv//zVcAAAAtl/XgRh51///NVwAAAXPR5ZMhFHX//81XAAAhpOjFRQ0Rdf//zVcAAEHC87cyLDmM///VcyIRR8T88dbV1+j///fjrFdIxP/////////////OaDyj1NTU1Nfo///346xXDCErKysrOYz//9VzIhEAAAAAAAARdf//zVcAAAAAAAAAABF1///NVwAA","AAAAAAAJf+///9dPAAAAAAAAAES3+v//108AAAAAAAAZiuf////XTwAAAAAABFHI9vb//9dPAAAAAAARp/fV1f//108AAAAAAGzZ9ZCW///XTwAAAAAutPTFUHz//9dPAAAACnzl74Eedv//108AAAAt0fvDQQB2///XTwAAAp7w9m0SAHb//9dPAAAY1PuwNgQAdv//108AACPn/8CEcXGz///pnWknJOj/////////////7Vgk6P/////////////tWAg0OTk5OTmU///gdjUUAAAAAAAAAHb//9dPAAAAAAAAAAAAdv//108AAAAAAAAAAAB2///XTwAA"],"5":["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","AIv3//////////+TOwAAi/f//////////5M7AACL7+Wnjo6Ojo6OUiEAAIvmxDgAAAAAAAAAAAAAi+bEOAAAAAAAAAAAAACL5sQ4AAAAAAAAAAAAAIvt2paBiYFsShsIAAAAi/Ty6/D68NeudDUQAACH7Ovn5eXo8Pf7jzoBAGmfYD8tLUaHyv7mgwwAIjEZDQYGEClm1O6nOAAAAAAAAAAAAS+j5LdZAAAAAAAAAAAAKY/fu2EAAAAAAAAAAAE3vuyzTl1mWSoXDA4kXaPx8pccgKzBppuVlqLD4/22WwZfntbr9Pr89unVuF0hAA5DhMLf8fblvoIxDgAA","oLjn///////////cl3SguOf038/Fv7+/v6VxV6C459+fb1BAQEBANyYdoLjn1H8/FQAAAAAAAACguOfUfz8VAAAAAAAAAKC4596dbU49OTIoGwwEoLjn89rJv7arl3hSIwuYp8bPw7/Dy9fQto1UN4eFg3RYUFp+vN3hzJ+IX1dJNRoSHEiWze/x08QgHRgSCQYJKWWi4Prw6wAAAAAAAAAZTIzZ//7+AAAAAAAAABpNjNn///8wKBkOBwYJKWWh4Prx7I94TCsWERpGlMzu8dTFno9xWkxLV3u42dzJnYddbIidqrW+x9HIq4JOND1ak77Z6vHt3b+SXyYK","TJ//////////////jixMn/////////////+OLEyf///w2NbU1NTU1HYlTJ///7M+MSsrKysrGAdMn///pBcIAAAAAAAAAEyf//+yOjApJyEYCgQATJ///+jHzc3EpHYzEgBMn///+/X6+/XixptUHUuW7OLb19ni8vr9+p9RRnOebEs1Qm+85//+0aojNUYoFAcOLWLD///t3QAAAAAAAAAHFaP///v4AAAAAAAAAAcWpP//+/dSSDkgEAYOLWPD///r2amdiWBENEFvvOf+/cyjv9Ln39rW2eLy+vz0lkVxlcLb6/b6+PDbvJBMFx1KhbbW7PXx4LZ8LQ8A","AKv9///////////xmwAAq/3///////////GbAACr/fvsn46Ojo6OhlYAAKv99tQnAAAAAAAAAAAAq/321CcAAAAAAAAAAACr/fbUJwAAAAAAAAAAAKv9+uiViImAbUYbAQAAq/3++vP4+u7YqWotAgCn8ezn5Obt+P//34sTAIihZz8qNW/D/P/7yWgALDIcDQUJIF3l+v/kqwAAAAAAAAABKMjz//DQAAAAAAAAAAAkuu//8tcAAAAAAAAAAi3a+P/sw2B1YDMZCRVInPT9/9V9grvEq5yTmrfh/v/kmzBfptTm8fj8+vPlzJZMAgw/fbPV6/bx27JnJQAA"],"6":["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"],"7":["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","cML/////////////xHZwwv////////////+xSj5sjo6Ojo6OkLD575MdAAAAAAAAAAARXPXNbQAAAAAAAAAAADmQ/5pBAAAAAAAAAAAAZcb7ZRgAAAAAAAAAAxWO4NBCBQAAAAAAAAALQ7PfjSkAAAAAAAAAABeF08hEFAAAAAAAAAADJ8PmqQsDAAAAAAAAABta38t4AQAAAAAAAAAAOpjuo0MAAAAAAAAAAAZd0u15FgAAAAAAAAAAGoL2zVQAAAAAAAAAAABSr+yMNAAAAAAAAAABAojX3VAWAAAAAAAAAAgetOW6JgQAAAAAAAAAF1LO1okXAAAAAAAA","//////////////////+/v7+/v7+/zOX1/P76+UBAQEBAQEBlsOD1+/HsAAAAAAAEC0Ck4PXy1sgAAAAAAAsgXL/1/OOrjgAAAAAAFT9/1P770oBXAAAAAAAjaqrj+/S9VyQAAAACBTWQzu/z2505CAAAAAUQSrLt+eWwcigDAAAADippy/z81YZIGAAAAAAbU5La+/fCXB8LAAABAip6uuj04KM+CAMAAAIGO6Hf9ee3eCsDAQAACRpWvvX6141NGgAAAAAUPXzR+vjFYiQMAAAAACFkpOH25KhCCwQAAAABMI3N7um9fy0EAQAAAAE3ouH146pqIwAAAAAA","7PX/////////////7Nzs9f/////////////r2sXM1NTU1NTc6vf//+PKJykrKysrK0+Y2P//xZQAAAAAAAADP7Tk//2gUAAAAAAAARBd6Pn67nkWAAAAAAADOYr1/uy6VQQAAAAAAAZpu/v/2nsyAAAAAAAEEpfl/fnCPxMAAAAAABU8ufr/35oeBAAAAAAAL3zU//+3Zg8AAAAAAQRMvun9+YoxBwAAAAACE23v+vXiYQwBAAAAAAlAl/7/4aZBAQAAAAABEnXC//3IYCQAAAAAAAMep+r+9awjCgAAAAAAGkzH+v3RgQwCAAAAAAAvdtn/+65cBQAAAAAA","vOn/////////////57S86f/////////////ntGiBjo6Ojo6avPz//9+cAAAAAAAAACZ8+f/+zGYAAAAAAAAAR8H8//qtFAAAAAAAABBu8P7/0nYEAAAAAAAAOZ3+//6lOwAAAAAAAANrzv//63cRAAAAAAAAEZr2//+6TAAAAAAAAARNv/7//3giAAAAAAAAB5Dg//jcRgkAAAAAAAglw/b/7JomAAAAAAAAF2Dh//zYShEAAAAAAAAssvH/8rgLAQAAAAAAC03s+//QcAYAAAAAAAAqg/7/+qsuAgAAAAAAAlHA///hgAcAAAAAAAAFcvH//7dTAAAAAAAA"],"8":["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"],"9":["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"],"A":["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"],"B":["8PT7///++/HiwY5YHQDw6dnNxL++urasnHQyEvDSlGhNQUNMXoK5rV018MZyNhICBBAmX7vEd1DwxnI2EgEBBQ1CpLmAY/DGcjYSAQEGDkOjtXha8MZyNhICBBEqYri4YTXw0pRoTUFEUWmMuKJIG/Dp2c3EwMHEy8Gkcy0K8OnZzcTAwMHEtpdwQSnw0pRoTUFBR1NskZiCdvDGcjYSAQIIFDp5nquy8MZyNhIAAQMHIE6CvtvwxnI2EgAAAgUeTITF5fDGcjYSAAEFDzR1o8DO8NKUaE1AQERLZpWnnZjw6dnNxL+/vbmzrZBcQ/D0+/////758Nq5hDwY","sNX//////PLjuX4rDQCwzOKqlZWVlZmqonExAbC/ujQAAAQTMJPS1GQDsL+6NAAAAQcSXKTkfRmwv7o0AAAAAAA9iu6JIrC/ujQAAAAAAD+N7oIXsL+6NAAAAgsaa6vIZQuwwcBFFRUaKkiixpRBALDO6sGxsbO4wsSlUiAAsM7qwbGxsbS4rpZpOBSwwcBFFRUWHStfmdmKPLC/ujQAAAAECyhiyquAsL+6NAAAAAAAADGwv7qwv7o0AAAAAAAAMrLEwbC/ujQAAAACBxxWybufsL+6NAAAAAYSS5LtqWCwzOKqlZWVlJObn5tdJ7DV///////679OmXycA","/////////PXjy4lFGgD/+fDXv7+/vsPMoW4tBv/u04hAQERPg87Sv1QR/+jEYAAABRJZweTqbiD/6MRgAAACBkSk1+97M//oxGAAAAIGRKTU6ngw/+jEYAAABRJZwd3dZBj/7tOIQEBFUonY07dMCf/58Ne/v8HF1Oq3eDAD//nw17+/wMLJ1a9/Qx3/7tOIQEBCR2iavM6FWP/oxGAAAAIHLGW297OI/+jEYAAAAQIWNp36zK//6MRgAAABAhU0nPrPtP/oxGAAAAIFKWG0+L2Z/+7TiEBAQUNikbzYlGn/+fDXv7+/vsDEtJpTJv////////77796wezIE","7Pf//////vfpy5lEEwDs9//////++vLhxIpCA+z3/vv5+Pj4+vz/7IUH7PfimW1cXWKGu//4mB7s99JgGwABCUGV//yfI+z30mAbAAEIQpb/9pEQ7Pfnq4d4eX2bweeyXAbs9//////////y0G4pAez3//////////nnm0oH7PfxzrmxsbO7zuzGfjHs99ZtLhUWGjNx3e/Dfuz30mAbAAACD0Sx6dqq7PfSYBsAAAAEL5bh5sXs99JgGwAAAhRRx+/huuz34pltXFxebZjo98uK7Pf++/n4+Pj5+/77qkDs9////////vbn0J5ZGez3///////979avWyEA","uMrt///+/fXoyptjIgK4w9jayL+/vLmypX48G7i1r5FbQEJLXIG6s29MuK6abCQBAg4iW7bHjXC4rppsJAABBQs+mriXhriummwkAAEECz2at5SCuK6abCQBAg0gWLXDg2O4ta+RW0FCTWCHwLZnQLjD2NrIwMDEysi9j0AYuMPY2sjAwMLGwbOLTCy4ta+RW0FBR1NyoqqLe7iummwkAQIIFD6GrrS2uK6abCQAAQMHJmGXx9+4rppsJAAAAgYmYZnN57iummwkAAEHEj2GtMbQuLWvkVtAQEVObKGzo5u4w9jayL+/vbm1spZiSLjK7f////757tm6h0Ee","bLD//////vXlv4YyEQBssPSvjICBg4mnrIlAB2yw6F4YAAIOJX7D4XcXbLDoXhgAAQMHP4nqlDxssOheGAAAAAAveuydR2yw6F4YAAADBz+I6ZQ9bLDoXhgAAg0jfMDbchNssPSvjICBiJW8wI0/BGyw++TY1NXW2dayXSgHbLDseT8rKzNDg7TKcyRssOheGAABBQ86fOCoaWyw6F4YAAAAAARB1sytbLDoXhgAAAAAATjG0shssOheGAAAAAADPc7UxGyw6F4YAAACBRdX3sqmbLDoXhgAAQgYXKTwp11ssPSvjICAgYOdqqBeJmyw///////46cybTB0A","0OH8/////vns2ahwKwDQ4fz05c7BxM/evZFGF9Dh/N2ybEdblefo0ntE0OH80pg7CB1u5fr0n2nQ4fzSmDsDClrW8/awhNDh/NKYOwMJWtbz9q+D0OH80pg7CBtt5Pr0nmjQ4fzdsmxHW5nw9+WER9Dh/PTlzsLI3frqymEg0OH89OXOwMPU7eTMcDfQ4fzdsmxDTH7K4+uvitDh/NKYOwMMSqfZ+9nD0OH80pg7AQQ3hcf97uTQ4fzSmDsBBDeFx/3w59Dh/NKYOwMMSqfZ+9/M0OH83bJsQ0t7w9rhs5bQ4fz05c7AwMrZya9tQ9Dh/P////768eTBlkoa","iMz//////vrs06pUHACIzP///////fbp1aZcEojM///v4NXX6Pf/+aIziMz//7FmLTeL2f/+wG6IzP//oUcCCFu2///Lh4jM//+hRwADSaP//8uHiMz//6FHAgxrxv//vmaIzP//0KOBh7nn/9yKMIjM////////////wGQKiMz////////////hiymIzP//0KOAg57I//TAgYjM//+hRwEGM4T+/+7YiMz//6FHAAEKU/v+/PeIzP//oUcBBB9s/f/9+4jM//+xZiswXaP///TliMz//+/g1dbf7P//1qCIzP////////vy48KHSYjM///////+9uTHhT4C"],"C":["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"],"D":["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"],"E":["8PT7///////////25dzw6dnNxL+/v7+/v7mspfDSlGhNQEBAQEBAPjk38MZyNhIAAAAAAAAAAADwxnI2EgAAAAAAAAAAAPDGcjYSAAAAAAAAAAAA8MZyNhIAAAAAAAAAAADw0pRoTUBAQEBAQDcnHvDp2c3Ev7+/v7+/pnRa8OnZzcS/v7+/v7+mdFrw0pRoTUBAQEBAQDcnHvDGcjYSAAAAAAAAAAAA8MZyNhIAAAAAAAAAAADwxnI2EgAAAAAAAAAAAPDGcjYSAAAAAAAAAAAA8NKUaE1AQEBAQEBAQEDw6dnNxL+/v7+/v7+/v/D0+///////////////","sNX/////////////06ywzOKqlZWVlZWVlZV7ZLC/ujQAAAAAAAAAAAAAsL+6NAAAAAAAAAAAAACwv7o0AAAAAAAAAAAAALC/ujQAAAAAAAAAAAAAsL+6NAAAAAAAAAAAAACwwcBFFRUVFRUVFRUMBLDO6sGxsbGxsbGxsWUksM7qwbGxsbGxsbGxZSSwwcBFFRUVFRUVFRUMBLC/ujQAAAAAAAAAAAAAsL+6NAAAAAAAAAAAAACwv7o0AAAAAAAAAAAAALC/ujQAAAAAAAAAAAAAsL+6NAAAAAAAAAAAAACwzOKqlZWVlZWVlZWUk7DV//////////////38","//////////////TXUwD/+fDXv7+/v7+/t6E+AP/u04hAQEBAQEA9NhUA/+jEYAAAAAAAAAAAAAD/6MRgAAAAAAAAAAAAAP/oxGAAAAAAAAAAAAAA/+jEYAAAAAAAAAAAAAD/7tOIQEBAQEBAMR8MAP/58Ne/v7+/v7+SXCMA//nw17+/v7+/v5JcIwD/7tOIQEBAQEBAMR8MAP/oxGAAAAAAAAAAAAAA/+jEYAAAAAAAAAAAAAD/6MRgAAAAAAAAAAAAAP/oxGAAAAAAAAAAAAAA/+7TiEBAQEBAQEA8HQr/+fDXv7+/v7+/v7RYHv//////////////8HUo","7PX/////////////27zs9f/////////////bvOz1//z6+Pj4+Pj4+NW37PX0s4FcXFxcXFxcT0Ts9e6IOgAAAAAAAAAAAOz17og6AAAAAAAAAAAA7PX2wJd4eHh4eHh4SB7s9f////////////+ZQOz1/////////////5lA7PX628OxsbGxsbGxaizs9e+SShUVFRUVFRUNBez17og6AAAAAAAAAAAA7PXuiDoAAAAAAAAAAADs9e6IOgAAAAAAAAAAAOz19LOBXFxcXFxcXFxc7PX//Pr4+Pj4+Pj4+Pjs9f///////////////+z1////////////////","uMrt///////////Qc0S4w9jayL+/v7+/v5xWM7i1r5FbQEBAQEBANB0RuK6abCQAAAAAAAAAAAC4rppsJAAAAAAAAAAAALiummwkAAAAAAAAAAAAuK6abCQAAAAAAAAAAAC4ta+RW0BAQEBAQDEUBbjD2NrIv7+/v7+/kzsPuMPY2si/v7+/v7+TOw+4ta+RW0BAQEBAQDEUBbiummwkAAAAAAAAAAAAuK6abCQAAAAAAAAAAAC4rppsJAAAAAAAAAAAALiummwkAAAAAAAAAAAAuLWvkVtAQEBAQEA2Ihi4w9jayL+/v7+/v6FmSLjK7f//////////14hg","bKH1///////////++PRsofXKkoeAgICAgH98emyh9ZQlDgAAAAAAAAAAbKH1lCUOAAAAAAAAAABsofWUJQ4AAAAAAAAAAGyh9ZQlDgAAAAAAAAAAbKH1lCUOAAAAAAAAAABsofXKkoeAgICAgH1oWmyh9e3b19TU1NTU0KyWbKH1pkk2KysrKysqIx5sofWUJQ4AAAAAAAAAAGyh9ZQlDgAAAAAAAAAAbKH1lCUOAAAAAAAAAABsofWUJQ4AAAAAAAAAAGyh9ZQlDgAAAAAAAAAAbKH1lCUOAAAAAAAAAABsofXKkoeAgICAgICAgGyh9f//////////////","0Nzz///////////x1sjQ3PP57t7Kv7+/v7WhltDc8+7MnF9AQEBAPDYy0Nzz6Lt7KQAAAAAAAADQ3PPou3spAAAAAAAAANDc8+i7eykAAAAAAAAA0Nzz6Lt7KQAAAAAAAADQ3PPuzJxfQEBAQDkqI9Dc8/nu3sq/v7+/qn9p0Nzz+e7eyr+/v7+qf2nQ3PPuzJxfQEBAQDkqI9Dc8+i7eykAAAAAAAAA0Nzz6Lt7KQAAAAAAAADQ3PPou3spAAAAAAAAANDc8+i7eykAAAAAAAAA0Nzz7sycX0BAQEA/PDvQ3PP57t7Kv7+/v7y1sdDc8///////////+vHs","iL//////////////yJiIv//////////////ImIi////26NvU1NTU1Kd/iL///9WPTCsrKysrIRmIv///zHgoAAAAAAAAAIi////MeCgAAAAAAAAAiL///8x4KAAAAAAAAACIv///5ryUgICAgIBPJIi//////////////51IiL//////////////nUiIv///5ryUgICAgIBPJIi////MeCgAAAAAAAAAiL///8x4KAAAAAAAAACIv///zHgoAAAAAAAAAIi////Vj0wrKysrKyUhiL////bo29TU1NTUuqOIv//////////////fxIi//////////////9/E"],"F":["8PT7///////////akWzw6dnNxL+/v7+/v6RtUfDSlGhNQEBAQEBANyQb8MZyNhIAAAAAAAAAAADwxnI2EgAAAAAAAAAAAPDGcjYSAAAAAAAAAAAA8MZyNhIAAAAAAAAAAADw0pRoTUBAQEBAQDQdEfDp2c3Ev7+/v7+/nFYz8OnZzcS/v7+/v7+cVjPw0pRoTUBAQEBAQDQdEfDGcjYSAAAAAAAAAAAA8MZyNhIAAAAAAAAAAADwxnI2EgAAAAAAAAAAAPDGcjYSAAAAAAAAAAAA8MZyNhIAAAAAAAAAAADwxnI2EgAAAAAAAAAAAPDGcjYSAAAAAAAAAAAA","sNX/////////////iiSwzOKqlZWVlZWVlZVQFbC/ujQAAAAAAAAAAAAAsL+6NAAAAAAAAAAAAACwv7o0AAAAAAAAAAAAALC/ujQAAAAAAAAAAAAAsL+6NAAAAAAAAAAAAACwwcBFFRUVFRUVFRQJALDO6sGxsbGxsbGvqk4AsM7qwbGxsbGxsa+qTgCwwcBFFRUVFRUVFRQJALC/ujQAAAAAAAAAAAAAsL+6NAAAAAAAAAAAAACwv7o0AAAAAAAAAAAAALC/ujQAAAAAAAAAAAAAsL+6NAAAAAAAAAAAAACwv7o0AAAAAAAAAAAAALC/ujQAAAAAAAAAAAAA","///////////////dmnj/+/Pjy7+/v7+/v6Z0Wv/z3KxkQEBAQEBANyce/+/QkDAAAAAAAAAAAAD/79CQMAAAAAAAAAAAAP/v0JAwAAAAAAAAAAAA/+/QkDAAAAAAAAAAAAD/89ysZEBAQEBAQDUfFP/78+PLv7+/v7+/nl08//vz48u/v7+/v7+eXTz/89ysZEBAQEBAQDUfFP/v0JAwAAAAAAAAAAAA/+/QkDAAAAAAAAAAAAD/79CQMAAAAAAAAAAAAP/v0JAwAAAAAAAAAAAA/+/QkDAAAAAAAAAAAAD/79CQMAAAAAAAAAAAAP/v0JAwAAAAAAAAAAAA","7PX/////////////kDDs9f////////////+QMOz1//z6+Pj4+Pj4+Iwv7PX0s4FcXFxcXFxcNBHs9e6IOgAAAAAAAAAAAOz17og6AAAAAAAAAAAA7PX2wJd4eHh4eHh4OQLs9f////////////95BOz1/////////////3kE7PX628OxsbGxsbGxVAPs9e+SShUVFRUVFRUKAOz17og6AAAAAAAAAAAA7PXuiDoAAAAAAAAAAADs9e6IOgAAAAAAAAAAAOz17og6AAAAAAAAAAAA7PXuiDoAAAAAAAAAAADs9e6IOgAAAAAAAAAAAOz17og6AAAAAAAAAAAA","uMLh///////////hwri4vtHj1MW/v7+/v6mSiri2sax9UEBAQEBAODEuuLKhkFIVAAAAAAAAAAC4sqGQUhUAAAAAAAAAALiyoZBSFQAAAAAAAAAAuLKhkFIVAAAAAAAAAAC4trGsfVBAQEBAQC0aFLi+0ePUxb+/v7+/h088uL7R49TFv7+/v7+HTzy4trGsfVBAQEBAQC0aFLiyoZBSFQAAAAAAAAAAuLKhkFIVAAAAAAAAAAC4sqGQUhUAAAAAAAAAALiyoZBSFQAAAAAAAAAAuLKhkFIVAAAAAAAAAAC4sqGQUhUAAAAAAAAAALiyoZBSFQAAAAAAAAAA","bKH1///////////yiUhsofXKkoeAgICAgHlFJGyh9ZQlDgAAAAAAAAAAbKH1lCUOAAAAAAAAAABsofWUJQ4AAAAAAAAAAGyh9ZQlDgAAAAAAAAAAbKH1lCUOAAAAAAAAAABsofXKkoeAgICAcl0kAGyh9e3b19TU1NS+mzsAbKH1pkk2KysrKyYfDABsofWUJQ4AAAAAAAAAAGyh9ZQlDgAAAAAAAAAAbKH1lCUOAAAAAAAAAABsofWUJQ4AAAAAAAAAAGyh9ZQlDgAAAAAAAAAAbKH1lCUOAAAAAAAAAABsofWUJQ4AAAAAAAAAAGyh9ZQlDgAAAAAAAAAA","0Nzz///////////x1sjQ3PP57t7Kv7+/v7WhltDc8+7MnF9AQEBAPDYy0Nzz6Lt7KQAAAAAAAADQ3PPou3spAAAAAAAAANDc8+i7eykAAAAAAAAA0Nzz6Lt7KQAAAAAAAADQ3PPuzJxfQEBAQDkqI9Dc8/nu3sq/v7+/qn9p0Nzz+e7eyr+/v7+qf2nQ3PPuzJxfQEBAQDkqI9Dc8+i7eykAAAAAAAAA0Nzz6Lt7KQAAAAAAAADQ3PPou3spAAAAAAAAANDc8+i7eykAAAAAAAAA0Nzz6Lt7KQAAAAAAAADQ3PPou3spAAAAAAAAANDc8+i7eykAAAAAAAAA","iL//////////////yJiIv//////////////ImIi////26NvU1NTU1Kd/iL///9WPTCsrKysrIRmIv///zHgoAAAAAAAAAIi////MeCgAAAAAAAAAiL///8x4KAAAAAAAAACIv///5ryUgICAgIBPJIi//////////////51IiL//////////////nUiIv///5ryUgICAgIBPJIi////MeCgAAAAAAAAAiL///8x4KAAAAAAAAACIv///zHgoAAAAAAAAAIi////MeCgAAAAAAAAAiL///8x4KAAAAAAAAACIv///zHgoAAAAAAAAAIi////MeCgAAAAAAAAA"],"G":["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"]};
    const DECODED_TEMPLATES = (() => {
     const out = {};
     for (const [ch, list] of Object.entries(GLYPH_BANK_B64)) {
      out[ch] = list.map((b64) => {
       const binStr = atob(b64);
       const f = new Float32Array(252);
       let sq = 0;
       for (let i = 0; i < 252; i++) {
        const v = binStr.charCodeAt(i);
        f[i] = v;
        sq += v * v;
       }
       const nrm = Math.sqrt(sq) + 1e-6;
       for (let i = 0; i < 252; i++) f[i] /= nrm;
       return f;
      });
     }
     return out;
    })();
    function resizeGrayAreaOrBilinear(src, sw, sh, dw, dh) {
     const dst = new Float32Array(dw * dh);
     if (sw > dw * 1.05) {
      const scaleX = sw / dw, scaleY = sh / dh;
      for (let y = 0; y < dh; y++) {
       const sy0 = y * scaleY, sy1 = (y + 1) * scaleY;
       const iy0 = Math.floor(sy0), iy1 = Math.min(sh - 1, Math.ceil(sy1) - 1);
       for (let x = 0; x < dw; x++) {
        const sx0 = x * scaleX, sx1 = (x + 1) * scaleX;
        const ix0 = Math.floor(sx0), ix1 = Math.min(sw - 1, Math.ceil(sx1) - 1);
        let sum = 0, wSum = 0;
        for (let yy = iy0; yy <= iy1; yy++) {
         const wy = Math.min(yy + 1, sy1) - Math.max(yy, sy0);
         if (wy <= 0) continue;
         for (let xx = ix0; xx <= ix1; xx++) {
          const wx = Math.min(xx + 1, sx1) - Math.max(xx, sx0);
          if (wx <= 0) continue;
          const w = wx * wy;
          sum += src[yy * sw + xx] * w;
          wSum += w;
         }
        }
        dst[y * dw + x] = wSum > 0 ? sum / wSum : src[iy0 * sw + ix0];
       }
      }
      return dst;
     }
     const catmull = (t) => {
      const at = Math.abs(t);
      if (at <= 1) return 1.5 * at * at * at - 2.5 * at * at + 1;
      if (at < 2) return -0.5 * at * at * at + 2.5 * at * at - 4 * at + 2;
      return 0;
     };
     for (let y = 0; y < dh; y++) {
      const sy = ((y + 0.5) * sh) / dh - 0.5;
      const iy = Math.floor(sy);
      const fy = sy - iy;
      const wy = [catmull(fy + 1), catmull(fy), catmull(fy - 1), catmull(fy - 2)];
      for (let x = 0; x < dw; x++) {
       const sx = ((x + 0.5) * sw) / dw - 0.5;
       const ix = Math.floor(sx);
       const fx = sx - ix;
       const wx = [catmull(fx + 1), catmull(fx), catmull(fx - 1), catmull(fx - 2)];
       let val = 0, wSum = 0;
       for (let ky = 0; ky < 4; ky++) {
        const py = Math.max(0, Math.min(sh - 1, iy - 1 + ky));
        for (let kx = 0; kx < 4; kx++) {
         const px = Math.max(0, Math.min(sw - 1, ix - 1 + kx));
         const w = wy[ky] * wx[kx];
         val += src[py * sw + px] * w;
         wSum += w;
        }
       }
       dst[y * dw + x] = Math.max(0, Math.min(255, wSum ? val / wSum : 255));
      }
     }
     return dst;
    }
    function countHoles14x18(bin) {
     const W = 14, H = 18, PW = 16, PH = 20;
     const pad = new Uint8Array(PW * PH);
     for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) pad[(y + 1) * PW + (x + 1)] = bin[y * W + x];
     const vis = new Uint8Array(PW * PH);
     const stack = [0]; vis[0] = 1;
     while (stack.length) {
      const cur = stack.pop();
      const cy = Math.floor(cur / PW), cx = cur % PW;
      for (const [ny, nx] of [[cy - 1, cx], [cy + 1, cx], [cy, cx - 1], [cy, cx + 1]]) {
       if (ny >= 0 && ny < PH && nx >= 0 && nx < PW) {
        const ni = ny * PW + nx;
        if (!vis[ni] && pad[ni] === 0) { vis[ni] = 1; stack.push(ni); }
       }
      }
     }
     const holes = [];
     for (let y = 1; y <= H; y++) {
      for (let x = 1; x <= W; x++) {
       const idx = y * PW + x;
       if (!vis[idx] && pad[idx] === 0) {
        let cnt = 0, sumY = 0;
        const q = [idx]; vis[idx] = 1;
        while (q.length) {
         const c = q.pop();
         const cy = Math.floor(c / PW), cx = c % PW;
         cnt++; sumY += (cy - 1);
         for (const [ny, nx] of [[cy - 1, cx], [cy + 1, cx], [cy, cx - 1], [cy, cx + 1]]) {
          if (ny >= 1 && ny <= H && nx >= 1 && nx <= W) {
           const ni = ny * PW + nx;
           if (!vis[ni] && pad[ni] === 0) { vis[ni] = 1; q.push(ni); }
          }
         }
        }
        if (cnt >= 3) holes.push({ size: cnt, my: (sumY / cnt) / H });
       }
      }
     }
     return holes;
    }
    function classifyTabSymbolJS(rawPatch, pw, ph, allowDeadX = true) {
     let pMax = 0, cBg = 0;
     for (let i = 0; i < rawPatch.length; i++) if (rawPatch[i] > pMax) pMax = rawPatch[i];
     if (pMax < 0.24) return null;
     cBg = 0.25 * (rawPatch[0] + rawPatch[pw - 1] + rawPatch[(ph - 1) * pw] + rawPatch[ph * pw - 1]);
     let patch = rawPatch;
     if (allowDeadX && pMax > 0.68 && cBg > 0.14 && cBg < 0.36) {
      patch = new Float32Array(rawPatch.length);
      const cut = cBg * 0.85;
      for (let i = 0; i < rawPatch.length; i++) patch[i] = Math.max(0, Math.min(1, (rawPatch[i] - cut) / (pMax - cut)));
     }
     const aspect = pw / Math.max(1, ph);
     if (aspect <= 0.53) {
      let maxCol = 0, llSum = 0, llCnt = 0, midGapRows = 0;
      for (let x = 0; x < pw; x++) {
       let s = 0;
       for (let y = 0; y < ph; y++) if (patch[y * pw + x] > 0.34) s++;
       if (s / ph > maxCol) maxCol = s / ph;
      }
      for (let y = Math.floor(ph * 0.25); y < Math.floor(ph * 0.75); y++) {
       let rowOn = false;
       for (let x = 0; x < pw; x++) if (patch[y * pw + x] > 0.32) { rowOn = true; break; }
       if (!rowOn) midGapRows++;
      }
      for (let y = Math.floor(ph * 0.45); y < Math.floor(ph * 0.80); y++) {
       for (let x = 0; x < Math.max(1, Math.floor(pw * 0.38)); x++) { llSum += patch[y * pw + x]; llCnt++; }
      }
      if (aspect < 0.35 && pw >= 3 && maxCol < 0.74) return null;
      if (midGapRows === 0 && maxCol >= 0.78 && (aspect < 0.48 || (llCnt ? llSum / llCnt : 0) < 0.18)) {
       return { digit: 1, isDead: false, conf: 0.95 };
      }
     }
     const vec = resizeGrayAreaOrBilinear(patch, pw, ph, 14, 18);
     let sq = 0, vmax = 0;
     for (let i = 0; i < 252; i++) { sq += vec[i] * vec[i]; if (vec[i] > vmax) vmax = vec[i]; }
     if (sq < 1e-4 || vmax < 0.25) return null;
     const nrm = Math.sqrt(sq);
     const vecU = new Float32Array(252);
     const bin = new Uint8Array(252);
     const binSoft = new Uint8Array(252);
     for (let i = 0; i < 252; i++) {
      vecU[i] = vec[i] / nrm;
      bin[i] = vec[i] > vmax * 0.46 ? 1 : 0;
      binSoft[i] = vec[i] > vmax * 0.27 ? 1 : 0;
     }
     const rectMean = (y0, y1, x0, x1) => {
      let s = 0, c = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { s += bin[y * 14 + x]; c++; }
      return c ? s / c : 0;
     };
     const holes = countHoles14x18(bin);
     const holesSoft = countHoles14x18(binSoft);
     const effHoles = holes.length ? holes : holesSoft;
     const topMid = rectMean(0, 3, 5, 9);
     const botMid = rectMean(15, 18, 5, 9);
     const leftMid = rectMean(7, 11, 0, 3);
     const rightMid = rectMean(7, 11, 11, 14);
     const centerX = rectMean(7, 11, 5, 9);
     const cTL = rectMean(0, 5, 0, 5);
     const cTR = rectMean(0, 5, 9, 14);
     const cBL = rectMean(13, 18, 0, 5);
     const cBR = rectMean(13, 18, 9, 14);
     if (holes.length === 0 && aspect >= 0.45) {
      const qTL = rectMean(0, 6, 0, 6), qTR = rectMean(0, 6, 8, 14);
      const qBL = rectMean(12, 18, 0, 6), qBR = rectMean(12, 18, 8, 14);
      if (qTL < 0.08 && qBR < 0.08 && qTR > 0.20 && qBL > 0.20) {
       return allowDeadX ? { isSlideSlash: true, slideKind: 'slide_up', conf: 0.90 } : null;
      }
      const midL = rectMean(6, 12, 0, 5), midR = rectMean(6, 12, 9, 14);
      if ((midL > 0.28 && midR < 0.08 && qTR > 0.18 && qBR > 0.18 && qTL < 0.14 && qBL < 0.14) ||
        (midR > 0.28 && midL < 0.08 && qTL > 0.18 && qBL > 0.18 && qTR < 0.14 && qBR < 0.14)) {
       return allowDeadX ? { isHarmonicBracket: true, conf: 0.90 } : null;
      }
      if (qTR < 0.08 && qBL < 0.08 && qTL > 0.20 && qBR > 0.20) {
       return allowDeadX ? { isSlideSlash: true, slideKind: 'slide_down', conf: 0.90 } : null;
      }
     }
     if (allowDeadX && holes.length === 0 && aspect >= 0.52 && aspect <= 1.52) {
      let diagSum = 0, diagCnt = 0;
      for (let k = 2; k <= 15; k++) {
       const xA = Math.round((k / 17) * 13);
       const xB = 13 - xA;
       diagSum += (vec[k * 14 + xA] + vec[k * 14 + xB]) / vmax;
       diagCnt += 2;
      }
      const diagMean = diagCnt ? diagSum / diagCnt : 0;
      const cTopSoft = (vec[0*14+6] + vec[0*14+7] + vec[1*14+6] + vec[1*14+7]) / (4 * vmax);
      const cBotSoft = (vec[16*14+6] + vec[16*14+7] + vec[17*14+6] + vec[17*14+7]) / (4 * vmax);
      const cLeftSoft = (vec[8*14+0] + vec[9*14+0] + vec[8*14+1] + vec[9*14+1]) / (4 * vmax);
      const cRightSoft = (vec[8*14+12] + vec[9*14+12] + vec[8*14+13] + vec[9*14+13]) / (4 * vmax);
      const cMidSoft = (vec[8*14+6] + vec[8*14+7] + vec[9*14+6] + vec[9*14+7]) / (4 * vmax);
      if ((cTL > 0.22 && cTR > 0.22 && cBL > 0.22 && cBR > 0.22 && centerX > 0.42 && topMid < 0.32 && botMid < 0.32 && leftMid < 0.28 && rightMid < 0.28) ||
        (pw <= 15 && ph <= 15 && cMidSoft > 0.50 && diagMean > 0.44 &&
        cTopSoft < cMidSoft * 0.68 && cBotSoft < cMidSoft * 0.68 && cLeftSoft < cMidSoft * 0.70 && cRightSoft < cMidSoft * 0.70)) {
       return { digit: 0, symbol: 'X', isDead: true, conf: 0.92 };
      }
     }
     const scores = {};
     for (let d = 0; d <= 9; d++) {
      let best = -1;
      for (const t of DECODED_TEMPLATES[String(d)]) {
       let dot = 0;
       for (let i = 0; i < 252; i++) dot += vecU[i] * t[i];
       if (dot > best) best = dot;
      }
      scores[d] = best;
     }
     const topBar = rectMean(0, 3, 2, 12);
     const botBar = rectMean(15, 18, 2, 12);
     const midCenter = rectMean(8, 10, 6, 8);
     const ul = rectMean(3, 8, 0, 4);
     const ur = rectMean(3, 8, 10, 14);
     const ll = rectMean(10, 15, 0, 4);
     const lr = rectMean(10, 15, 10, 14);
     const midCross = rectMean(10, 14, 1, 13);
     const botLeft = rectMean(14, 18, 0, 6);
     let col6 = 0, col7 = 0;
     for (let r = 5; r < 13; r++) { col6 += vec[r * 14 + 6] / vmax; col7 += vec[r * 14 + 7] / vmax; }
     const minMidCol = Math.min(col6 / 8, col7 / 8);
     const isOvalZero = effHoles.length === 1 && effHoles[0].my >= 0.38 && effHoles[0].my <= 0.62 && minMidCol < 0.18 && midCenter < 0.12 && ul > 0.32 && ur > 0.32 && ll > 0.32 && lr > 0.32 && botLeft > 0.12;
     if (isOvalZero && aspect >= 0.46) {
      scores[0] += 0.46; scores[4] -= 0.25; scores[6] -= 0.20; scores[8] -= 0.20; scores[9] -= 0.20;
     } else {
      scores[0] -= 0.22;
     }
     if (ur < 0.28 && ll > 0.42 && lr > 0.35 && midCenter > 0.25) { scores[6] += 0.24; scores[8] -= 0.12; }
     if (holes.length >= 1 && ll < 0.28 && ul > 0.38 && ur > 0.42 && midCenter > 0.25) { scores[9] += 0.24; scores[8] -= 0.12; }
     if (holes.length >= 2 && ur > 0.35 && ll > 0.35 && ul > 0.35 && lr > 0.35) scores[8] += 0.22;
     if (botBar > 0.55 && ll > 0.32 && lr < 0.24 && ur > 0.35) { scores[2] += 0.24; scores[3] -= 0.15; }
     if (lr > 0.38 && ur > 0.38 && ul < 0.28 && ll < 0.28 && midCenter > 0.20) { scores[3] += 0.24; scores[2] -= 0.15; }
     if (topBar > 0.45 && ul > 0.40 && ur < 0.25 && lr > 0.35) { scores[5] += 0.25; }
     if (midCross > 0.52 && botLeft < 0.15 && topBar < 0.38) { scores[4] += 0.24; }
     if (holes.length === 0 && topBar > 0.45 && rectMean(5, 13, 0, 4) < 0.24 && botBar < 0.38) { scores[7] += 0.34; scores[9] -= 0.24; scores[0] -= 0.20; }
     if (aspect > 0.60) scores[1] -= 0.25;
     let bestD = 0, bestS = -99;
     for (let d = 0; d <= 9; d++) if (scores[d] > bestS) { bestS = scores[d]; bestD = d; }
     return { digit: bestD, isDead: false, conf: bestS };
    }
    function classifyLetterPatchPureJS(patch, pw, ph) {
     const vec = resizeGrayAreaOrBilinear(patch, pw, ph, 14, 18);
     let sq = 0;
     for (let i = 0; i < 252; i++) sq += vec[i] * vec[i];
     if (sq < 1e-4) return null;
     const nrm = Math.sqrt(sq);
     for (let i = 0; i < 252; i++) vec[i] /= nrm;
     let bestCh = 'C', bestS = -1;
     for (const ch of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) {
      for (const t of (DECODED_TEMPLATES[ch] || [])) {
       let dot = 0;
       for (let i = 0; i < 252; i++) dot += vec[i] * t[i];
       if (dot > bestS) { bestS = dot; bestCh = ch; }
      }
     }
     return { letter: bestCh, conf: bestS };
    }
    function quantizeBarRhythmsJS(xs, innerX0, bx1, beatsPerBar = 4, beatUnit = 4) {
     if (!xs.length) return [];
     const innerL = innerX0;
     const innerW = Math.max(40, bx1 - innerL);
     const ticksPerBeat = beatUnit === 8 ? 2 : 4;
     const tickStep = 1 / ticksPerBeat;
     if (xs.length === 1) {
      const rel = (xs[0] - innerL) / innerW;
      const onset = Math.max(0, Math.min(beatsPerBar - 0.5, Math.round(rel * beatsPerBar * 2) / 2));
      return [{ beat: onset, dur: Math.max(0.5, beatsPerBar - onset), leadRest: onset }];
     }
     const gaps = [];
     for (let k = 0; k < xs.length - 1; k++) gaps.push(Math.max(4, xs[k + 1] - xs[k]));
     gaps.push(Math.max(6, bx1 - xs[xs.length - 1]));
     const sortedGaps = [...gaps].sort((a, b) => a - b);
     const minGap = sortedGaps[Math.floor(sortedGaps.length * 0.15)] || sortedGaps[0];
     const baseTotalTicks = Math.round(beatsPerBar * ticksPerBeat);
     if (xs.length >= baseTotalTicks) {
      return xs.slice(0, baseTotalTicks).map((_, idx) => ({
       beat: +(idx * tickStep).toFixed(4),
       dur: +tickStep.toFixed(4),
       leadRest: 0
      }));
     }
     const leadPx = Math.max(0, xs[0] - (innerL + 8));
     const leadTicks = leadPx > minGap * 2.1
      ? Math.min(baseTotalTicks - xs.length, Math.max(0, Math.round((leadPx / innerW) * baseTotalTicks) - 1))
      : 0;
     const remTicks = Math.max(xs.length, baseTotalTicks - leadTicks);
     const weights = gaps.map(g => Math.pow(g / minGap, 1.35));
     const wSum = weights.reduce((a, b) => a + b, 0) || 1;
     const targets = weights.map(w => (w / wSum) * remTicks);
     const n = gaps.length;
     const allowed = [1, 2, 3, 4, 6, 8, 9, 12];
     const dp = Array.from({ length: n + 1 }, () => new Float64Array(remTicks + 1).fill(1e9));
     const par = Array.from({ length: n + 1 }, () => new Int16Array(remTicks + 1));
     dp[0][0] = 0;
     for (let i = 1; i <= n; i++) {
      const tgt = targets[i - 1];
      for (let s = i; s <= remTicks; s++) {
       for (const t of allowed) {
        if (s - t >= i - 1 && dp[i - 1][s - t] < 1e8) {
         const pen = [1, 2, 4, 6, 8].includes(t) ? 0 : 0.30;
         const cost = dp[i - 1][s - t] + ((t - tgt) * (t - tgt)) / Math.max(1, tgt) + pen;
         if (cost < dp[i][s]) { dp[i][s] = cost; par[i][s] = t; }
        }
       }
      }
     }
     const ticks = new Array(n).fill(1);
     let cur = remTicks;
     if (dp[n][cur] < 1e8) {
      for (let i = n; i >= 1; i--) { ticks[i - 1] = par[i][cur]; cur -= ticks[i - 1]; }
     } else {
      let remT = remTicks;
      for (let i = 0; i < n; i++) {
       const sh = i === n - 1 ? remT : Math.max(1, Math.min(remT - (n - 1 - i), Math.round(remT / (n - i))));
       ticks[i] = sh;
       remT -= sh;
      }
     }
     let beat = leadTicks * tickStep;
     return ticks.map((t, idx) => {
      const item = { beat: +beat.toFixed(4), dur: +(t * tickStep).toFixed(4), leadRest: idx === 0 ? +(leadTicks * tickStep).toFixed(4) : 0 };
      beat += t * tickStep;
      return item;
     });
    }
    function verifyAndInferTuningCrossStaff(measures, currentTuningKey, currentCapo) {
     const hasCoupled = measures.some(m => m.events.some(e => e.staff5Pitches && e.staff5Pitches.length > 0 && e.notes.some(n => !n.isDead)));
     if (!hasCoupled) {
      return {
       status: 'single_staff',
       currentRate: 1.0,
       conflicts: [],
       message: '单谱表或简谱模式：已按专用特征引擎完成小节与音符解析'
      };
     }
     function evaluateCandidate(tKey, capo) {
      const midiArr = (TUNING_PRESETS[tKey] || TUNING_PRESETS.standard).midi;
      let checked = 0, matched = 0;
      const conflicts = [];
      measures.forEach((m, mIdx) => {
       m.events.forEach((ev, eIdx) => {
        if (!ev.staff5Pitches || !ev.staff5Pitches.length) return;
        let evHasConflict = false;
        ev.notes.forEach((n) => {
         if (n.isDead) return;
         checked++;
         const tabMidi = (midiArr[n.str - 1] || 52) + capo + n.fret;
         const ok = ev.staff5Pitches.some(sp => Math.abs(sp.midi - tabMidi) <= 1 || Math.abs((sp.midi - tabMidi) % 12) <= 1);
         if (ok) matched++;
         else evHasConflict = true;
        });
        if (tKey === currentTuningKey && capo === currentCapo) {
         ev.hasCrossConflict = evHasConflict;
        }
        if (evHasConflict) conflicts.push({ mIdx, eIdx, bar: m.bar });
       });
      });
      return { rate: checked ? matched / checked : 1.0, checked, conflicts };
     }
     const curEval = evaluateCandidate(currentTuningKey, currentCapo);
     if (curEval.checked < 4) {
      return { status: 'insufficient_evidence', currentRate: curEval.rate, conflicts: curEval.conflicts, message: '可比音符不足，请核对调弦与变调夹' };
     }
     let bestKey = currentTuningKey, bestCapo = currentCapo, bestRate = curEval.rate;
     if (curEval.rate < 0.78) {
      for (const tKey of Object.keys(TUNING_PRESETS)) {
       for (let c = 0; c <= 9; c++) {
        const evRes = evaluateCandidate(tKey, c);
        if (evRes.rate > bestRate + 0.14) {
         bestRate = evRes.rate;
         bestKey = tKey;
         bestCapo = c;
        }
       }
      }
      evaluateCandidate(currentTuningKey, currentCapo);
     }
     if (bestKey !== currentTuningKey || bestCapo !== currentCapo) {
      const pName = TUNING_PRESETS[bestKey].name;
      return {
       status: 'tuning_mismatch_detected',
       currentRate: curEval.rate,
       inferredRate: bestRate,
       inferredTuningKey: bestKey,
       inferredTuningName: pName,
       inferredCapo: bestCapo,
       conflicts: curEval.conflicts,
       message: `检测到五线谱与六线谱存在特调/变调夹音高偏移：套用「${pName}${bestCapo ? ` · Capo ${bestCapo}` : ''}」可将双轨吻合度从 ${(curEval.rate * 100).toFixed(0)}% 提升至 ${(bestRate * 100).toFixed(0)}%！`
      };
     }
     return {
      status: curEval.conflicts.length === 0 ? 'verified_match' : 'minor_conflicts',
      currentRate: curEval.rate,
      conflicts: curEval.conflicts,
      message: curEval.conflicts.length === 0
       ? `五线谱 × 六线谱 ${(curEval.rate * 100).toFixed(0)}% 音高对齐`
       : `五六线双轨对账 ${(curEval.rate * 100).toFixed(0)}% 吻合（${curEval.conflicts.length} 处局部音符可点选依5线或依6线裁决）`
     };
    }
    function detectKeySignatureSharpsV7(gray, W, H, s5) {
     const gap = s5.gap;
     const kx0 = Math.round(s5.xLeft + gap * 1.9);
     const kx1 = Math.min(W - 8, Math.round(s5.xLeft + gap * 3.6));
     if (kx1 <= kx0 + 6) return 0;
     function hasSharpAtY(cy, xMin, xMax) {
      const y0 = Math.max(2, Math.round(cy - gap * 0.78));
      const y1 = Math.min(H - 3, Math.round(cy + gap * 0.78));
      let lastPx = -99;
      for (let x = xMin; x <= xMax; x++) {
       let dark = 0;
       for (let y = y0; y <= y1; y++) if (gray[y * W + x] < 182) dark++;
       if (dark >= (y1 - y0) * 0.58 && x - lastPx >= 2) {
        if (x - lastPx <= Math.round(gap * 0.85)) return x;
        lastPx = x;
       }
      }
      return -1;
     }
     let sharps = 0;
     const xS1 = hasSharpAtY(s5.lines[0], kx0, kx1);
     if (xS1 > 0) {
      sharps = 1;
      const xS2 = hasSharpAtY(0.5 * (s5.lines[1] + s5.lines[2]), xS1 + 2, Math.min(W - 8, Math.round(s5.xLeft + gap * 5.2)));
      if (xS2 > 0) sharps = 2;
     }
     return sharps;
    }
    function detectTimeSignatureOnSystem0V7(gray, lap, W, H, sys0) {
     const st = sys0.staff5 || sys0.tab6;
     if (!st) return null;
     const topY = st.lines[0], botY = st.lines[st.lines.length - 1];
     const midY = Math.round((topY + botY) * 0.5);
     const gap = st.gap;
     const sx0 = Math.min(W - 10, Math.round(st.xLeft + gap * (sys0.staff5 ? 2.6 : 1.8)));
     const sx1 = Math.min(W - 4, Math.round(st.xLeft + gap * (sys0.staff5 ? 6.0 : 4.8)));
     if (sx1 - sx0 < 8) return null;
     function readHalfDigit(y0, y1) {
      const h = y1 - y0;
      if (h < 7) return null;
      const w = sx1 - sx0;
      const sub = new Float32Array(w * h);
      for (let yy = 0; yy < h; yy++) {
       const gy = y0 + yy;
       const isLine = st.lines.some(ly => Math.abs(ly - gy) <= 1);
       for (let xx = 0; xx < w; xx++) {
        let v = (255 - gray[gy * W + (sx0 + xx)]) / 255;
        if (isLine && lap[gy * W + (sx0 + xx)] > 15) v = 0;
        sub[yy * w + xx] = v;
       }
      }
      let bestC0 = -1, bestC1 = -1, bestMass = 0;
      let inC = false, c0 = 0, mass = 0;
      for (let xx = 0; xx < w; xx++) {
       let col = 0;
       for (let yy = 0; yy < h; yy++) if (sub[yy * w + xx] > 0.38) col++;
       if (col >= 2 && !inC) { inC = true; c0 = xx; mass = col; }
       else if (col >= 2 && inC) { mass += col; }
       else if (col < 2 && inC) {
        inC = false;
        if (xx - c0 >= 4 && xx - c0 <= gap * 2.0 && mass > bestMass) { bestMass = mass; bestC0 = c0; bestC1 = xx; }
       }
      }
      if (inC && w - c0 >= 4 && mass > bestMass) { bestC0 = c0; bestC1 = w; }
      if (bestC0 < 0) return null;
      let py0 = 999, py1 = -1;
      for (let yy = 0; yy < h; yy++) for (let xx = bestC0; xx < bestC1; xx++) if (sub[yy * w + xx] > 0.35) { py0 = Math.min(py0, yy); py1 = Math.max(py1, yy); }
      const bh = py1 - py0 + 1, bw = bestC1 - bestC0;
      if (bh < 6 || bw < 4) return null;
      const patch = new Float32Array(bw * bh);
      for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) patch[yy * bw + xx] = sub[(py0 + yy) * w + (bestC0 + xx)];
      return classifyTabSymbolJS(patch, bw, bh, false);
     }
     const topD = readHalfDigit(topY - 1, midY + 1);
     const botD = readHalfDigit(midY - 1, botY + 1);
     if (topD && botD && [2, 3, 4, 6].includes(topD.digit) && [4, 8].includes(botD.digit)) {
      if (botD.digit === 8 && topD.digit === 6) return { beats: 6, unit: 8 };
      if (botD.digit === 4 && [2, 3, 4].includes(topD.digit)) return { beats: topD.digit, unit: 4 };
     }
     return null;
    }
    function scanHeaderUniversalV7(workGray, workW, workH, firstSysTopY) {
     const maxCropH = Math.max(40, Math.min(workH, firstSysTopY + 6));
     const W = 1600;
     const scale = W / workW;
     const H = Math.max(50, Math.round(maxCropH * scale));
     const gray = resizeGrayAreaOrBilinear(workGray.subarray(0, workW * maxCropH), workW, maxCropH, W, H);
     const firstStaffY = Math.round(firstSysTopY * scale);
     const maxY = Math.max(30, Math.min(H - 4, firstStaffY - 2));
     const maxX = Math.floor(W * 0.52);
     let hMin = 255, hP90 = 248;
     for (let y = 8; y < maxY; y++) for (let x = 8; x < maxX; x++) if (gray[y * W + x] < hMin) hMin = gray[y * W + x];
     const hSpan = Math.max(60, hP90 - hMin);
     const ink = new Float32Array(W * maxY);
     for (let y = 0; y < maxY; y++) for (let x = 0; x < W; x++) ink[y * W + x] = Math.max(0, Math.min(1, (hP90 - gray[y * W + x]) / hSpan));
     const isGraphicCol = new Uint8Array(maxX);
     for (let x = Math.floor(W * 0.21); x < maxX; x++) {
      let yMin = 9999, yMax = -1, cnt = 0;
      for (let y = 8; y < maxY; y++) {
       if (ink[y * W + x] > 0.28) { yMin = Math.min(yMin, y); yMax = Math.max(yMax, y); cnt++; }
      }
      if (cnt >= 32 && (yMax - yMin) > 85) isGraphicCol[x] = 1;
     }
     const lines = [];
     for (const projW of [Math.floor(W * 0.34), Math.floor(W * 0.205)]) {
      let inL = false, y0 = 0;
      for (let y = 8; y < maxY; y++) {
       let s = 0;
       for (let x = 8; x < projW; x++) if (!isGraphicCol[x] && ink[y * W + x] > 0.30) s++;
       if (s >= 2 && !inL) { inL = true; y0 = y; }
       else if (s < 2 && inL) {
        inL = false;
        if (y - y0 >= 8 && y - y0 <= 56 && !lines.some(([a, b]) => Math.abs(a - y0) <= 6 && Math.abs(b - y) <= 6)) {
         lines.push([y0, y, projW]);
        }
       }
      }
     }
     const lineProjMaxX = Math.floor(W * 0.34);
     const readHeaderDigit = (rc) => {
      if (!rc || rc.w < 2 || rc.h < 6) return null;
      const patch = new Float32Array(rc.w * rc.h);
      for (let yy = 0; yy < rc.h; yy++) for (let xx = 0; xx < rc.w; xx++) patch[yy * rc.w + xx] = ink[(rc.y0 + yy) * W + (rc.x0 + xx)];
      let dRes = classifyTabSymbolJS(patch, rc.w, rc.h, false);
      if (dRes && [6, 8, 9].includes(dRes.digit) && rc.w >= 5) {
       let centerS = 0, centerC = 0;
       for (let yy = Math.floor(rc.h * 0.40); yy < Math.ceil(rc.h * 0.60); yy++) {
        for (let xx = Math.floor(rc.w * 0.38); xx < Math.ceil(rc.w * 0.62); xx++) {
         centerS += patch[yy * rc.w + xx]; centerC++;
        }
       }
       let trS = 0, blS = 0, qCnt = 0;
       for (let yy = 0; yy < Math.ceil(rc.h * 0.42); yy++) for (let xx = Math.floor(rc.w * 0.58); xx < rc.w; xx++) { trS += patch[yy * rc.w + xx]; qCnt++; }
       let qCnt2 = 0;
       for (let yy = Math.floor(rc.h * 0.58); yy < rc.h; yy++) for (let xx = 0; xx < Math.ceil(rc.w * 0.42); xx++) { blS += patch[yy * rc.w + xx]; qCnt2++; }
       if (centerC > 0 && (centerS / centerC < 0.16 || (centerS / centerC < 0.28 && (qCnt ? trS / qCnt : 0) > 0.28 && (qCnt2 ? blS / qCnt2 : 0) > 0.28 && dRes.digit === 6))) {
        dRes = { digit: 0, conf: 0.94 };
       }
      }
      return dRes;
     };
     let detectedBpm = null, resultBpmMax = null, detectedCapo = 0;
     const tuningLetters = [];
     for (const [ly0, ly1, customMaxX] of lines) {
      const scanXEnd = customMaxX || lineProjMaxX;
      const rawChars = [];
      let inC = false, cx0 = 0;
      for (let x = 8; x < scanXEnd; x++) {
       if (isGraphicCol[x]) { if (inC) { inC = false; } continue; }
       let c = 0;
       for (let yy = ly0; yy < ly1; yy++) if (ink[yy * W + x] > 0.28) c++;
       if (c >= 1 && !inC) { inC = true; cx0 = x; }
       else if (c === 0 && inC) {
        inC = false;
        let dy0 = 999, dy1 = -1;
        for (let yy = ly0; yy < ly1; yy++) for (let xx = cx0; xx < x; xx++) if (ink[yy * W + xx] > 0.28) { dy0 = Math.min(dy0, yy); dy1 = Math.max(dy1, yy); }
        if (dy1 >= dy0) rawChars.push({ x0: cx0, x1: x, y0: dy0, y1: dy1, w: x - cx0, h: dy1 - dy0 + 1 });
       }
      }
      const chars = [];
      for (const rc of rawChars) {
       if (rc.w >= 30 && rc.w <= 64 && rc.h >= 16 && rc.x0 < 240) {
        let eqStart = -1;
        for (let xx = rc.x0 + Math.round(rc.w * 0.42); xx < rc.x1 - 5; xx++) {
         let sy0 = 999, sy1 = -1, runs = 0, prevOn = false;
         for (let yy = rc.y0; yy <= rc.y1; yy++) {
          const on = ink[yy * W + xx] > 0.25;
          if (on) { sy0 = Math.min(sy0, yy); sy1 = Math.max(sy1, yy); if (!prevOn) runs++; }
          prevOn = on;
         }
         if (runs === 2 && (sy1 - sy0 + 1) <= rc.h * 0.65) { eqStart = xx; break; }
        }
        if (eqStart > 0 && rc.x1 - eqStart >= 8) {
         chars.push(
          { x0: rc.x0, x1: eqStart - 1, y0: rc.y0, y1: rc.y1, w: eqStart - 1 - rc.x0, h: rc.h },
          { x0: eqStart, x1: rc.x1, y0: rc.y1 - 12, y1: rc.y1, w: rc.x1 - eqStart, h: 11 }
         );
         continue;
        }
       }
       if (rc.w >= 40 && rc.w <= 68 && rc.h >= 20 && rc.x0 < 320) {
        let dashStart = -1;
        for (let xx = rc.x0 + Math.round(rc.w * 0.58); xx < rc.x1 - 3; xx++) {
         let sy0 = 999, sy1 = -1;
         for (let yy = rc.y0; yy <= rc.y1; yy++) if (ink[yy * W + xx] > 0.26) { sy0 = Math.min(sy0, yy); sy1 = Math.max(sy1, yy); }
         if (sy1 >= sy0 && (sy1 - sy0 + 1) <= 7) { dashStart = xx; break; }
        }
        if (dashStart > 0 && dashStart - rc.x0 >= 24) {
         chars.push(
          { x0: rc.x0, x1: dashStart - 1, y0: rc.y0, y1: rc.y1, w: dashStart - 1 - rc.x0, h: rc.h },
          { x0: dashStart, x1: rc.x1, y0: rc.y0 + 10, y1: rc.y0 + 14, w: Math.max(6, rc.x1 - dashStart), h: 5 }
         );
         continue;
        }
       }
       chars.push(rc);
      }
      let lineHadBpm = false;
      for (let ci = 0; ci < chars.length; ci++) {
       const ch = chars[ci];
       if (ch.w >= 6 && ch.w <= 28 && ch.h >= 3 && ch.h <= 16 && ch.w >= ch.h * 1.22) {
        const rawRhs = [];
        for (let k = ci + 1; k < Math.min(chars.length, ci + 5); k++) {
         const prevX1 = k === ci + 1 ? ch.x1 : chars[k - 1].x1;
         if (chars[k].x0 - prevX1 > 34) break;
         if (chars[k].h <= 7 && chars[k].w >= 5 && rawRhs.length >= 1) break;
         if (chars[k].h >= 8) rawRhs.push(chars[k]);
        }
        const rhs = [];
        for (const rc of rawRhs) {
         if (rc.w >= rc.h * 0.98 && rc.w >= 18) {
          let minCol = 999, spX = Math.round((rc.x0 + rc.x1) * 0.5);
          for (let sx = rc.x0 + Math.round(rc.w * 0.30); sx <= rc.x0 + Math.round(rc.w * 0.70); sx++) {
           let cs = 0;
           for (let yy = rc.y0; yy <= rc.y1; yy++) cs += ink[yy * W + sx];
           if (cs < minCol) { minCol = cs; spX = sx; }
          }
          rhs.push(
           { x0: rc.x0, x1: spX, y0: rc.y0, y1: rc.y1, w: spX - rc.x0, h: rc.h },
           { x0: spX + 1, x1: rc.x1, y0: rc.y0, y1: rc.y1, w: rc.x1 - (spX + 1), h: rc.h }
          );
         } else {
          rhs.push(rc);
         }
        }
        if (rhs.length >= 2 && rhs.length <= 3) {
         const digs = [];
         for (const rc of rhs) {
          const dRes = readHeaderDigit(rc);
          if (dRes && dRes.conf > 0.45) digs.push(dRes.digit);
         }
         if (digs.length >= 2) {
          const val = parseInt(digs.join(''), 10);
          if (val >= 40 && val <= 235) {
           if (!detectedBpm) detectedBpm = val; else resultBpmMax = val;
           lineHadBpm = true;
          }
         }
        } else if (rhs.length === 1 && ci >= 1) {
         const rc = rhs[0];
         if (ci >= 3 && rc.w <= rc.h * 0.85) {
          const dCap = readHeaderDigit(rc);
          if (dCap && dCap.digit >= 1 && dCap.digit <= 9 && dCap.conf > 0.55) {
           detectedCapo = dCap.digit;
           continue;
          }
         }
         const patch = new Float32Array(rc.w * rc.h);
         for (let yy = 0; yy < rc.h; yy++) for (let xx = 0; xx < rc.w; xx++) patch[yy * rc.w + xx] = ink[(rc.y0 + yy) * W + (rc.x0 + xx)];
         const lRes = classifyLetterPatchPureJS(patch, rc.w, rc.h);
         if (lRes && lRes.conf > 0.55) tuningLetters.push(lRes.letter);
        }
       }
      }
      if (!lineHadBpm && detectedCapo === 0 && firstStaffY - ly1 >= 1 && firstStaffY - ly1 <= 185 && chars.length >= 4 && chars.length <= 16) {
       const last = chars[chars.length - 1];
       const prev = chars[chars.length - 2];
       if (last.x0 - prev.x1 >= 5 && last.x0 - prev.x1 <= 28 && last.h >= 8 && last.h <= 26 && last.w >= 4 && last.w <= 20 && last.w <= last.h * 0.78) {
        const dRes = readHeaderDigit(last);
        if (dRes && dRes.digit >= 1 && dRes.digit <= 9 && dRes.conf > 0.56) detectedCapo = dRes.digit;
       }
       if (detectedCapo === 0 && chars.length >= 5) {
        for (let k = 3; k <= chars.length - 2; k++) {
         const candDig = chars[k];
         const pinChar = chars[k + 1];
         const cjk3 = [chars[k - 3], chars[k - 2], chars[k - 1]];
         const allSquareCjk = cjk3.every(c => c.h >= 12 && c.w >= c.h * 0.62 && c.w <= c.h * 1.38);
         if (allSquareCjk && pinChar.h >= 12 && pinChar.w >= pinChar.h * 0.68 && pinChar.w <= pinChar.h * 1.38 &&
           candDig.h >= 10 && candDig.w <= pinChar.w * 0.78 && pinChar.x0 - candDig.x1 <= 18) {
          const dRes = readHeaderDigit(candDig);
          if (dRes && dRes.digit >= 1 && dRes.digit <= 9 && dRes.conf > 0.48) {
           detectedCapo = dRes.digit;
           break;
          }
         }
        }
       }
      }
     }
     let tuningKey = 'standard';
     if (tuningLetters.length >= 2) {
      if (tuningLetters.includes('C') && (tuningLetters.includes('G') || tuningLetters.includes('A') || tuningLetters.includes('D'))) tuningKey = 'cgdgad';
      else if (tuningLetters.includes('D') && tuningLetters.includes('A') && tuningLetters.includes('G')) tuningKey = 'dadgad';
     }
     return { bpm: detectedBpm, bpmMax: resultBpmMax, capo: detectedCapo, tuningKey };
    }
    function runUniversalJsOmrFromRgbaOrGray(origGray, origColorDiff, origW, origH, pageIdx = 0, startBar = 1, startRow = 0, origRed = null, drumRows = []) {
     return scanPrintedScore(origGray,origColorDiff,origW,origH,pageIdx,startBar,startRow,origRed,drumRows,false);
    }
    function scanPrintedScore(origGray, origColorDiff, origW, origH, pageIdx, startBar, startRow, origRed, drumRows, layoutOnly, detail, inheritedMeter, drumSource) {
     let topCS = 0, botCS = 0, bCnt = 0;
     for (let x = 40; x < origW - 40; x += 4) { topCS += origColorDiff[6 * origW + x]; botCS += origColorDiff[(origH - 7) * origW + x]; bCnt++; }
     if (bCnt > 0 && topCS / bCnt > 28 && botCS / bCnt > 28) {
      const edgeX = Math.round(origW * 0.036), edgeY = Math.round(origH * 0.028);
      for (let y = 0; y < origH; y++) {
       for (let x = 0; x < origW; x++) {
        if (x < edgeX || x >= origW - edgeX || y < edgeY || y >= origH - edgeY) {
         origGray[y * origW + x] = 254;
         origColorDiff[y * origW + x] = 0;
        }
       }
      }
     }
     const rowMeans = new Float32Array(origH);
     for (let y = 0; y < origH; y++) {
      let s = 0;
      for (let x = 0; x < origW; x++) s += origGray[y * origW + x];
      rowMeans[y] = s / origW;
     }
     const smoothLight = new Float32Array(origH);
     for (let y = 0; y < origH; y++) {
      let m = 0;
      for (let dy = -2; dy <= 2; dy++) m = Math.max(m, rowMeans[Math.max(0, Math.min(origH - 1, y + dy))]);
      smoothLight[y] = m;
     }
     let bestBandLen = 0, cropY0 = 0, cropY1 = origH - 1, bandStart = -1;
     for (let y = 0; y < origH; y++) {
      if (smoothLight[y] > 160) {
       if (bandStart < 0) bandStart = y;
       if (y - bandStart + 1 > bestBandLen) {
        bestBandLen = y - bandStart + 1;
        cropY0 = bandStart;
        cropY1 = y;
       }
      } else {
       bandStart = -1;
      }
     }
     if (bestBandLen < origH * 0.35) { cropY0 = 0; cropY1 = origH - 1; }
     const cropH = Math.max(120, cropY1 - cropY0 + 1);
     const croppedGray = new Float32Array(origW * cropH);
     const pSample = [];
     for (let y = 0; y < cropH; y++) {
      for (let x = 0; x < origW; x++) {
       const idx0 = (cropY0 + y) * origW + x;
       let v = origGray[idx0];
       if (origRed && origColorDiff[idx0] > 22 && origRed[idx0] > v + 14) {
        v = Math.min(254, origRed[idx0]);
        origColorDiff[idx0] = 0;
       }
       croppedGray[y * origW + x] = v;
       if ((x + y) % 19 === 0) pSample.push(v);
      }
     }
     pSample.sort((a, b) => a - b);
     const paperWhite = Math.max(190, pSample[Math.floor(pSample.length * 0.78)] || 245);
     const wScale = 255 / Math.max(180, paperWhite);
     for (let i = 0; i < croppedGray.length; i++) {
      croppedGray[i] = Math.max(0, Math.min(255, croppedGray[i] * wScale));
     }
     const rawProbeLap = new Float32Array(origW * cropH);
     for (let y = 2; y < cropH - 2; y++) {
      for (let x = 0; x < origW; x++) {
       const v1 = 0.5 * (croppedGray[(y - 1) * origW + x] + croppedGray[(y + 1) * origW + x]) - croppedGray[y * origW + x];
       const v2 = 0.5 * (croppedGray[(y - 2) * origW + x] + croppedGray[(y + 2) * origW + x]) - croppedGray[y * origW + x];
       rawProbeLap[y * origW + x] = Math.max(0, v1, v2);
      }
     }
     const probeRowCov = new Float32Array(cropH);
     for (let y = 2; y < cropH - 2; y++) {
      let c = 0;
      for (let x = Math.floor(origW * 0.1); x < Math.floor(origW * 0.9); x++) if (rawProbeLap[y * origW + x] > 5.5) c++;
      probeRowCov[y] = c / (origW * 0.8);
     }
     const probePeaks = [];
     for (let y = 3; y < cropH - 3; y++) {
      if (probeRowCov[y] > 0.24 && probeRowCov[y] >= probeRowCov[y - 1] && probeRowCov[y] >= probeRowCov[y + 1]) {
       if (!probePeaks.length || y - probePeaks[probePeaks.length - 1] >= 3) probePeaks.push(y);
       else if (probeRowCov[y] > probeRowCov[probePeaks[probePeaks.length - 1]]) probePeaks[probePeaks.length - 1] = y;
      }
     }
     const smallDiffs = [];
     for (let i = 1; i < probePeaks.length; i++) {
      const d = probePeaks[i] - probePeaks[i - 1];
      if (d >= 3 && d <= 24) smallDiffs.push(d);
     }
     smallDiffs.sort((a, b) => a - b);
     const p75Gap = smallDiffs.length >= 4 ? smallDiffs[Math.floor(smallDiffs.length * 0.75)] : 10.5;
     let W = origW;
     if (origW < 900) {
      const targetGap = p75Gap < 6.5 ? 11.0 : 11.8;
      W = Math.max(1024, Math.min(1650, Math.round(origW * (targetGap / Math.max(3.5, p75Gap)))));
     }
     const H = Math.max(160, Math.round((cropH * W) / origW));
     const gray = W === origW ? croppedGray : resizeGrayAreaOrBilinear(croppedGray, origW, cropH, W, H);
     const colorDiff = W === origW
      ? origColorDiff.subarray(cropY0 * origW, (cropY0 + cropH) * origW)
      : resizeGrayAreaOrBilinear(origColorDiff.subarray(cropY0 * origW, (cropY0 + cropH) * origW), origW, cropH, W, H);
     const toOrigNormY = (yWork) => (cropY0 + (yWork / H) * cropH) / origH;
     const lap = new Float32Array(W * H);
     for (let y = 3; y < H - 3; y++) {
      for (let x = 0; x < W; x++) {
       const c = gray[y * W + x];
       if (c > 242) continue;
       const topFlank = Math.max(gray[(y - 1) * W + x], gray[(y - 2) * W + x], gray[(y - 3) * W + x]);
       const botFlank = Math.max(gray[(y + 1) * W + x], gray[(y + 2) * W + x], gray[(y + 3) * W + x]);
       const v = Math.min(topFlank, botFlank) - c;
       if (v > 0) lap[y * W + x] = v;
      }
     }
     const winW = Math.max(48, Math.floor(W * 0.15));
     const rowScore = new Float32Array(H);
     for (let y = 4; y < H - 4; y++) {
      let sum = 0, best = 0;
      for (let x = 0; x < W; x++) {
       if (lap[y * W + x] > 7.0) sum++;
       if (x >= winW && lap[y * W + (x - winW)] > 7.0) sum--;
       if (x >= winW - 1 && sum > best) best = sum;
      }
      rowScore[y] = best / winW;
     }
     const peaks = [];
     for (let y = 4; y < H - 4; y++) {
      if (rowScore[y] > 0.19 && rowScore[y] >= rowScore[y - 1] && rowScore[y] >= rowScore[y + 1]) {
       if (!peaks.length || y - peaks[peaks.length - 1] >= 5) peaks.push(y);
       else if (rowScore[y] > rowScore[peaks[peaks.length - 1]]) peaks[peaks.length - 1] = y;
      }
     }
     function analyzeStaveCandidateInRange(linesArr, xMinBound, xMaxBound, minSpanFrac) {
      let xLeft = -1, xRight = -1, lastAct = -1;
      const minVotes = Math.max(3, linesArr.length - 2);
      const hasThinNear = (ly, x) => {
       for (let dy = -2; dy <= 2; dy++) {
        const yy = ly + dy;
        if (yy >= 2 && yy < H - 2 && lap[yy * W + x] > 5.5) return true;
       }
       return false;
      };
      for (let x = xMinBound; x <= xMaxBound; x++) {
       let hits = 0;
       for (const ly of linesArr) if (hasThinNear(ly, x)) hits++;
       if (hits >= minVotes) {
        if (xLeft < 0) xLeft = x;
        if (lastAct >= 0 && x - lastAct > Math.round(W * 0.05) && lastAct - xLeft > W * 0.16) break;
        lastAct = x;
        xRight = x;
       }
      }
      if (xLeft < 0 || xRight - xLeft < W * minSpanFrac) return null;
      const spanW = xRight - xLeft + 1;
      if (minSpanFrac < 0.26 && linesArr[0] < H * 0.14 && spanW < W * 0.42) return null;
      let sumCov = 0, minContigRatio = 1.0;
      for (const ly of linesArr) {
       let thinCov = 0, curRun = 0, bestRun = 0;
       for (let x = xLeft; x <= xRight; x++) {
        if (hasThinNear(ly, x)) { thinCov++; curRun++; if (curRun > bestRun) bestRun = curRun; }
        else curRun = 0;
       }
       if (thinCov / spanW < 0.38) return null;
       sumCov += thinCov / spanW;
       minContigRatio = Math.min(minContigRatio, bestRun / spanW);
      }
      return { xLeft, xRight, spanW, meanCov: sumCov / linesArr.length, minContigRatio };
     }
     function analyzeStaveCandidate(linesArr) {
      return analyzeStaveCandidateInRange(linesArr, 0, W - 1, 0.22);
     }
     function checkDrumClefSignature(lines5, gap5, xL, xR) {
      const clefX0 = Math.max(0, Math.round(xL + gap5 * 0.30));
      const clefX1 = Math.min(W - 1, Math.round(xL + gap5 * 2.80));
      let innerVertCols = 0, aboveClef = 0, belowClef = 0;
      for (let x = clefX0; x <= clefX1; x++) {
       let midDark = 0, midTot = 0;
       for (let y = Math.round(lines5[1]); y <= Math.round(lines5[3]); y++) {
        midTot++;
        if (gray[y * W + x] < 178) midDark++;
       }
       if (midTot > 0 && midDark / midTot >= 0.78) innerVertCols++;
       for (let y = Math.max(0, Math.round(lines5[0] - gap5 * 1.7)); y <= Math.max(0, Math.round(lines5[0] - gap5 * 0.5)); y++) {
        if (gray[y * W + x] < 165) { aboveClef++; break; }
       }
       for (let y = Math.min(H - 1, Math.round(lines5[4] + gap5 * 0.5)); y <= Math.min(H - 1, Math.round(lines5[4] + gap5 * 1.8)); y++) {
        if (gray[y * W + x] < 165) { belowClef++; break; }
       }
      }
      const hasTrebleCurl = aboveClef >= Math.max(2, gap5 * 0.25) && belowClef >= Math.max(2, gap5 * 0.22);
      const hasPercClef = !hasTrebleCurl && innerVertCols >= 2 && belowClef <= 1;
      return { hasTrebleCurl, hasPercClef, isDrum: hasPercClef || (!hasTrebleCurl && gap5 > 26) };
     }
     let twoColSplitX = -1;
     {
      let bestColX = -1, minColHits = 999999;
      for (let x = Math.round(W * 0.465); x <= Math.round(W * 0.512); x++) {
       let hCnt = 0;
       for (let y = Math.round(H * 0.08); y < Math.round(H * 0.92); y++) {
        if (lap[y * W + x] > 6.5 || gray[y * W + x] < 185) hCnt++;
       }
       if (hCnt < minColHits) { minColHits = hCnt; bestColX = x; }
      }
      let leftHits = 0, rightHits = 0;
      const xLProbe = Math.round(W * 0.22), xRProbe = Math.round(W * 0.74);
      for (let y = Math.round(H * 0.08); y < Math.round(H * 0.92); y++) {
       if (lap[y * W + xLProbe] > 6.5) leftHits++;
       if (lap[y * W + xRProbe] > 6.5) rightHits++;
      }
      if (minColHits <= 2 && leftHits >= 28 && rightHits >= 28) {
       twoColSplitX = bestColX;
      }
     }
     const rawStaves = [];
     const usedY = new Uint8Array(H);
     if (twoColSplitX > 0) {
      const scanHalfColumn = (xMinB, xMaxB, colIdx) => {
       const halfScore = new Float32Array(H);
       const halfW = xMaxB - xMinB + 1;
       for (let y = 4; y < H - 4; y++) {
        let c = 0;
        for (let x = xMinB; x <= xMaxB; x++) if (lap[y * W + x] > 6.5) c++;
        halfScore[y] = c / halfW;
       }
       const hPeaks = [];
       for (let y = 4; y < H - 4; y++) {
        if (halfScore[y] > 0.20 && halfScore[y] >= halfScore[y - 1] && halfScore[y] >= halfScore[y + 1]) {
         if (!hPeaks.length || y - hPeaks[hPeaks.length - 1] >= 5) hPeaks.push(y);
         else if (halfScore[y] > halfScore[hPeaks[hPeaks.length - 1]]) hPeaks[hPeaks.length - 1] = y;
        }
       }
       const usedHalf = new Uint8Array(H);
       for (let idx = 0; idx < hPeaks.length; idx++) {
        const yStart = hPeaks[idx];
        if (usedHalf[yStart]) continue;
        for (let j = idx + 1; j < hPeaks.length; j++) {
         let curGap = hPeaks[j] - yStart;
         if (curGap < 5.5) continue;
         if (curGap > 18.5) break;
         if (usedHalf[hPeaks[j]]) continue;
         let cand5 = [yStart, hPeaks[j]];
         let ok = true;
         for (let k = 2; k < 5; k++) {
          const expY = Math.round(cand5[k - 1] + curGap);
          if (expY >= H - 4) { ok = false; break; }
          let by = expY, bv = -1;
          for (let yy = expY - 3; yy <= expY + 3; yy++) if (yy >= 4 && yy < H - 4 && !usedHalf[yy] && halfScore[yy] > bv) { bv = halfScore[yy]; by = yy; }
          if (bv < 0.13) { ok = false; break; }
          cand5.push(by);
          curGap = (by - yStart) / k;
         }
         if (!ok) continue;
         let gap5 = (cand5[4] - cand5[0]) / 4;
         let unif = true;
         for (let k = 0; k < 4; k++) if (Math.abs((cand5[k + 1] - cand5[k]) - gap5) > 2.75) unif = false;
         if (!unif) continue;
         const ybTest = Math.round(cand5[4] + gap5);
         if (ybTest < H - 4 && !usedHalf[ybTest]) {
          let by2 = ybTest, bv2 = -1;
          for (let yy = ybTest - 3; yy <= ybTest + 3; yy++) if (yy < H - 4 && halfScore[yy] > bv2) { bv2 = halfScore[yy]; by2 = yy; }
          if (bv2 > halfScore[cand5[0]] + 0.16) {
           cand5 = [cand5[1], cand5[2], cand5[3], cand5[4], by2];
           gap5 = (cand5[4] - cand5[0]) / 4;
          }
         }
         const sp = analyzeStaveCandidateInRange(cand5, xMinB, xMaxB, 0.22);
         if (!sp) continue;
         rawStaves.push({
          lines: cand5, nLines: 5, gap: gap5, ...sp, colIdx,
          drumSig: checkDrumClefSignature(cand5, gap5, sp.xLeft, sp.xRight)
         });
         const pad = Math.max(4, Math.round(gap5 * 0.85));
         for (let y = Math.max(0, cand5[0] - pad); y <= Math.min(H - 1, cand5[4] + pad); y++) usedHalf[y] = 1;
         break;
        }
       }
      };
      scanHalfColumn(0, twoColSplitX - 2, 0);
      scanHalfColumn(twoColSplitX + 2, W - 1, 1);
     }
     if (rawStaves.length === 0) {
      for (let idx = 0; idx < peaks.length; idx++) {
       const yStart = peaks[idx];
       if (usedY[yStart]) continue;
       let chosen = null;
       for (let j = idx + 1; j < peaks.length; j++) {
        let curGap = peaks[j] - yStart;
        if (curGap < 5.5) continue;
        if (curGap > 18.5) break;
        if (usedY[peaks[j]]) continue;
        let cand5 = [yStart, peaks[j]];
        let valid5 = true;
        for (let k = 2; k < 5; k++) {
         const expY = Math.round(cand5[k - 1] + curGap);
         if (expY >= H - 4) { valid5 = false; break; }
         let bestY = expY, bestV = -1;
         for (let yy = expY - 3; yy <= expY + 3; yy++) {
          if (yy >= 4 && yy < H - 4 && !usedY[yy] && rowScore[yy] > bestV) {
           bestV = rowScore[yy];
           bestY = yy;
          }
         }
         if (bestV < 0.14) { valid5 = false; break; }
         cand5.push(bestY);
         curGap = (bestY - yStart) / k;
        }
        if (!valid5) continue;
        let gap5 = (cand5[4] - cand5[0]) / 4;
        let uniform = true;
        for (let k = 0; k < 4; k++) if (Math.abs((cand5[k + 1] - cand5[k]) - gap5) > 2.75) uniform = false;
        if (!uniform) continue;
        let span5 = analyzeStaveCandidate(cand5);
        if (!span5) continue;
        if (span5.minContigRatio < 0.24 && span5.meanCov < 0.55) continue;
        let yBelow = Math.round(cand5[4] + gap5);
        if (yBelow < H - 4 && !usedY[yBelow]) {
         let byShift = yBelow, bvShift = -1;
         for (let yy = yBelow - 3; yy <= yBelow + 3; yy++) if (yy < H - 4 && !usedY[yy] && rowScore[yy] > bvShift) { bvShift = rowScore[yy]; byShift = yy; }
         const yBelow2 = Math.round(byShift + gap5);
         let bvBelow2 = 0;
         if (yBelow2 < H - 4) {
          for (let yy = yBelow2 - 3; yy <= yBelow2 + 3; yy++) if (yy < H - 4 && rowScore[yy] > bvBelow2) bvBelow2 = rowScore[yy];
         }
         if (bvShift > rowScore[cand5[0]] + 0.20 && Math.abs((byShift - cand5[4]) - gap5) <= 2.75 && bvBelow2 < 0.45) {
          const shifted5 = [cand5[1], cand5[2], cand5[3], cand5[4], byShift];
          const spShift = analyzeStaveCandidate(shifted5);
          if (spShift) {
           cand5 = shifted5;
           gap5 = (cand5[4] - cand5[0]) / 4;
           span5 = spShift;
           yBelow = Math.round(cand5[4] + gap5);
          }
         }
        }
        const drumSig = checkDrumClefSignature(cand5, gap5, span5.xLeft, span5.xRight);
        const yAbove = Math.round(cand5[0] - gap5);
        let extBelow = null, extAbove = null;
        const lineThinRatio = (ly, x0, x1) => {
         let tc = 0;
         for (let x = x0; x <= x1; x++) {
          for (let dy = -2; dy <= 2; dy++) {
           const yy = ly + dy;
           if (yy >= 2 && yy < H - 2 && lap[yy * W + x] > 5.5) { tc++; break; }
          }
         }
         return tc / Math.max(1, x1 - x0 + 1);
        };
        if (!drumSig.hasPercClef && yBelow < H - 4 && !usedY[yBelow]) {
         let by = yBelow, bv = -1;
         for (let yy = yBelow - 3; yy <= yBelow + 3; yy++) if (yy < H - 4 && !usedY[yy] && rowScore[yy] > bv) { bv = rowScore[yy]; by = yy; }
         if (bv > 0.16 && Math.abs((by - cand5[4]) - gap5) <= 2.75) {
          const test6 = [...cand5, by];
          const sp6 = analyzeStaveCandidate(test6);
          if (sp6 && lineThinRatio(by, sp6.xLeft, sp6.xRight) >= Math.max(0.46, span5.meanCov * 0.64)) {
           extBelow = { lines: test6, span: sp6 };
          }
         }
        }
        if (!extBelow && !drumSig.hasPercClef && yAbove >= 4 && !usedY[yAbove]) {
         let ay = yAbove, av = -1;
         for (let yy = yAbove - 3; yy <= yAbove + 3; yy++) if (yy >= 4 && !usedY[yy] && rowScore[yy] > av) { av = rowScore[yy]; ay = yy; }
         if (av > 0.16 && Math.abs((cand5[0] - ay) - gap5) <= 2.75) {
          const test6 = [ay, ...cand5];
          const sp6 = analyzeStaveCandidate(test6);
          if (sp6 && lineThinRatio(ay, sp6.xLeft, sp6.xRight) >= Math.max(0.48, span5.meanCov * 0.66)) {
           extAbove = { lines: test6, span: sp6 };
          }
         }
        }
        if (extBelow) chosen = { lines: extBelow.lines, nLines: 6, gap: (extBelow.lines[5] - extBelow.lines[0]) / 5, ...extBelow.span };
        else if (extAbove) chosen = { lines: extAbove.lines, nLines: 6, gap: (extAbove.lines[5] - extAbove.lines[0]) / 5, ...extAbove.span };
        else chosen = { lines: cand5, nLines: 5, gap: gap5, ...span5, drumSig };
        break;
       }
       if (chosen) {
        rawStaves.push(chosen);
        const pad = Math.max(4, Math.round(chosen.gap * 0.85));
        for (let y = Math.max(0, chosen.lines[0] - pad); y <= Math.min(H - 1, chosen.lines[chosen.lines.length - 1] + pad); y++) {
         usedY[y] = 1;
        }
       }
      }
     }
     if (rawStaves.length === 0) {
      for (let idx = 0; idx < peaks.length; idx++) {
       const yStart = peaks[idx];
       if (usedY[yStart]) continue;
       let chosen4 = null;
       for (let j = idx + 1; j < peaks.length; j++) {
        let curGap = peaks[j] - yStart;
        if (curGap < 7.5) continue;
        if (curGap > 24.0) break;
        if (usedY[peaks[j]]) continue;
        const cand4 = [yStart, peaks[j]];
        let ok4 = true;
        for (let k = 2; k < 4; k++) {
         const expY = Math.round(cand4[k - 1] + curGap);
         if (expY >= H - 4) { ok4 = false; break; }
         let bestY = expY, bestV = -1;
         for (let yy = expY - 3; yy <= expY + 3; yy++) {
          if (yy >= 4 && yy < H - 4 && !usedY[yy] && rowScore[yy] > bestV) { bestV = rowScore[yy]; bestY = yy; }
         }
         if (bestV < 0.18) { ok4 = false; break; }
         cand4.push(bestY);
         curGap = (bestY - yStart) / k;
        }
        if (!ok4) continue;
        const gap4 = (cand4[3] - cand4[0]) / 3;
        let unif4 = true;
        for (let k = 0; k < 3; k++) if (Math.abs((cand4[k + 1] - cand4[k]) - gap4) > 2.4) unif4 = false;
        if (!unif4) continue;
        const span4 = analyzeStaveCandidate(cand4);
        if (!span4 || span4.spanW < W * 0.34) continue;
        chosen4 = { lines: cand4, nLines: 4, gap: gap4, ...span4 };
        break;
       }
       if (chosen4) {
        rawStaves.push(chosen4);
        const pad = Math.max(4, Math.round(chosen4.gap * 0.85));
        for (let y = Math.max(0, chosen4.lines[0] - pad); y <= Math.min(H - 1, chosen4.lines[3] + pad); y++) usedY[y] = 1;
       }
      }
     }
     if (rawStaves.length === 0) {
      for (let idx = 0; idx < peaks.length; idx++) {
       const yStart = peaks[idx];
       if (usedY[yStart]) continue;
       let chosenW5 = null;
       for (let j = idx + 1; j < peaks.length; j++) {
        let curGap = peaks[j] - yStart;
        if (curGap <= 22.0) continue;
        if (curGap > 68.0) break;
        if (usedY[peaks[j]]) continue;
        const tolY = Math.max(3, Math.round(curGap * 0.11));
        const cand5 = [yStart, peaks[j]];
        let ok5 = true;
        for (let k = 2; k < 5; k++) {
         const expY = Math.round(cand5[k - 1] + curGap);
         if (expY >= H - 4) { ok5 = false; break; }
         let bestY = expY, bestV = -1;
         for (let yy = expY - tolY; yy <= expY + tolY; yy++) {
          if (yy >= 4 && yy < H - 4 && !usedY[yy] && rowScore[yy] > bestV) { bestV = rowScore[yy]; bestY = yy; }
         }
         if (bestV < 0.28) { ok5 = false; break; }
         cand5.push(bestY);
         curGap = (bestY - yStart) / k;
        }
        if (!ok5) continue;
        const gap5 = (cand5[4] - cand5[0]) / 4;
        let unif5 = true;
        for (let k = 0; k < 4; k++) if (Math.abs((cand5[k + 1] - cand5[k]) - gap5) > gap5 * 0.09) unif5 = false;
        if (!unif5) continue;
        const span5 = analyzeStaveCandidate(cand5);
        if (!span5 || span5.meanCov < 0.50 || span5.minContigRatio < 0.16) continue;
        chosenW5 = { lines: cand5, nLines: 5, gap: gap5, ...span5, drumSig: { isDrum: true, hasPercClef: true } };
        break;
       }
       if (chosenW5) {
        rawStaves.push(chosenW5);
        const pad = Math.round(chosenW5.gap * 0.7);
        for (let y = Math.max(0, chosenW5.lines[0] - pad); y <= Math.min(H - 1, chosenW5.lines[4] + pad); y++) usedY[y] = 1;
       }
      }
     }
     rawStaves.sort((a, b) => (Math.abs(a.lines[0] - b.lines[0]) <= 22 ? (a.xLeft - b.xLeft) : (a.lines[0] - b.lines[0])));
     const systems = [];
     for (let i = 0; i < rawStaves.length; i++) {
      const cur = rawStaves[i];
      const nxt = rawStaves[i + 1];
      if (nxt && twoColSplitX < 0) {
       const vDist = nxt.lines[0] - cur.lines[cur.lines.length - 1];
       const xAlign = Math.abs(cur.xLeft - nxt.xLeft) <= Math.round(W * 0.025);
       let bracketDark = 0, bracketTot = 0;
       const bx = Math.round((cur.xLeft + nxt.xLeft) * 0.5);
       for (let y = cur.lines[cur.lines.length - 1]; y <= nxt.lines[0]; y++) {
        bracketTot++;
        let minG = 255;
        for (let dx = -3; dx <= 3; dx++) minG = Math.min(minG, gray[y * W + Math.max(0, Math.min(W - 1, bx + dx))]);
        if (minG < 185) bracketDark++;
       }
       const hasLeftBracket = bracketTot > 0 && (bracketDark / bracketTot) >= 0.72;
       const is5Plus6 = (cur.nLines === 5 && nxt.nLines === 6) || (hasLeftBracket && nxt.gap > cur.gap * 1.15);
       if (xAlign && (hasLeftBracket || vDist < nxt.gap * 8.5) && is5Plus6) {
        const s5Clean = cur.nLines > 5 ? { ...cur, lines: cur.lines.slice(0, 5), nLines: 5, gap: (cur.lines[4] - cur.lines[0]) / 4 } : cur;
        let t6Clean = nxt;
        if (nxt.nLines === 5) {
         const y6 = Math.min(H - 3, Math.round(nxt.lines[4] + nxt.gap));
         t6Clean = { ...nxt, lines: [...nxt.lines, y6], nLines: 6, gap: (y6 - nxt.lines[0]) / 5 };
        }
        systems.push({
         kind: 'coupled_5_6',
         staff5: s5Clean,
         tab6: t6Clean,
         xLeft: Math.min(cur.xLeft, nxt.xLeft),
         xRight: Math.max(cur.xRight, nxt.xRight)
        });
        i++;
        continue;
       }
      }
      if (cur.nLines === 6) {
       systems.push({ kind: 'tab_only', staff5: null, tab6: cur, xLeft: cur.xLeft, xRight: cur.xRight });
      } else if (cur.nLines === 4) {
       systems.push({ kind: 'ukulele_4', staff5: null, tab6: cur, xLeft: cur.xLeft, xRight: cur.xRight });
      } else if (cur.nLines === 5) {
       const isDrumStave = Boolean((cur.drumSig && cur.drumSig.isDrum) || twoColSplitX > 0);
       systems.push({ kind: isDrumStave ? 'drum_5' : 'staff5_only', staff5: cur, tab6: null, xLeft: cur.xLeft, xRight: cur.xRight, colIdx: cur.colIdx || 0 });
      }
     }
     systems.forEach((sys) => {
      if (sys.kind === 'tab_only' && sys.tab6) {
       const t6 = sys.tab6;
       let upBracket = 0, upTot = 0;
       for (let y = Math.max(2, Math.round(t6.lines[0] - t6.gap * 3.5)); y < t6.lines[0] - 2; y++) {
        upTot++;
        let minG = 255;
        for (let dx = -2; dx <= 2; dx++) minG = Math.min(minG, gray[y * W + Math.max(0, Math.min(W - 1, t6.xLeft + dx))]);
        if (minG < 180) upBracket++;
       }
       if (upTot > 0 && upBracket / upTot >= 0.65) {
        const searchTop = Math.max(4, Math.round(t6.lines[0] - t6.gap * 9.5));
        const searchBot = Math.max(8, Math.round(t6.lines[0] - t6.gap * 2.0));
        const subW = t6.xRight - t6.xLeft + 1;
        const localScore = new Float32Array(H);
        for (let y = searchTop; y <= searchBot; y++) {
         let hits = 0;
         for (let x = t6.xLeft; x <= t6.xRight; x++) if (lap[y * W + x] > 5.5) hits++;
         localScore[y] = hits / subW;
        }
        const lPeaks = [];
        for (let y = searchTop + 1; y < searchBot; y++) {
         if (localScore[y] > 0.22 && localScore[y] >= localScore[y - 1] && localScore[y] >= localScore[y + 1]) {
          if (!lPeaks.length || y - lPeaks[lPeaks.length - 1] >= 4) lPeaks.push(y);
          else if (localScore[y] > localScore[lPeaks[lPeaks.length - 1]]) lPeaks[lPeaks.length - 1] = y;
         }
        }
        for (let a = 0; a < lPeaks.length; a++) {
         for (let b = a + 1; b < lPeaks.length; b++) {
          let g5 = lPeaks[b] - lPeaks[a];
          if (g5 < t6.gap * 0.50 || g5 > t6.gap * 0.86) continue;
          const c5 = [lPeaks[a], lPeaks[b]];
          let ok = true;
          for (let k = 2; k < 5; k++) {
           const ey = Math.round(c5[k - 1] + g5);
           if (ey > searchBot + 3) { ok = false; break; }
           let by = ey, bv = -1;
           for (let yy = ey - 3; yy <= ey + 3; yy++) if (localScore[yy] > bv) { bv = localScore[yy]; by = yy; }
           if (bv < 0.16) { ok = false; break; }
           c5.push(by);
           g5 = (by - c5[0]) / k;
          }
          if (ok) {
           sys.kind = 'coupled_5_6';
           sys.staff5 = { lines: c5, nLines: 5, gap: (c5[4] - c5[0]) / 4, xLeft: t6.xLeft, xRight: t6.xRight, spanW: subW };
           break;
          }
         }
         if (sys.staff5) break;
        }
       }
      }
     });
     if(detail && twoColSplitX<0){
      const pairs=printedPairedSystems(detail,W,y=>(y*origH-cropY0)*H/cropH);
      if(pairs.length && pairs.every(s=>s.staff5.lines[0]>=0 && s.tab6.lines[5]<H))systems.splice(0,systems.length,...pairs);
     }
     const drumSysVotes = systems.filter(s => s.kind === 'drum_5').length;
     if (drumSysVotes >= 2 && drumSysVotes >= systems.length * 0.45) {
      systems.forEach((s) => {
       if (s.kind === 'staff5_only') s.kind = 'drum_5';
       else if (s.kind === 'tab_only' && s.tab6) {
        const l5 = s.tab6.lines.slice(-5);
        s.kind = 'drum_5';
        s.staff5 = { ...s.tab6, lines: l5, nLines: 5, gap: (l5[4] - l5[0]) / 4 };
        s.tab6 = null;
       }
      });
     }
     const firstSysTopY = systems.length
      ? (systems[0].staff5 ? systems[0].staff5.lines[0] : systems[0].tab6.lines[0])
      : Math.round(H * 0.24);
     const lastSysBotY = systems.length
      ? (systems[systems.length - 1].tab6 ? systems[systems.length - 1].tab6.lines[systems[systems.length - 1].tab6.lines.length - 1] : systems[systems.length - 1].staff5.lines[4])
      : Math.round(H * 0.88);
     const zones = {
      headerTopNorm: +(cropY0 / origH).toFixed(4),
      headerBotNorm: +toOrigNormY(Math.max(4, firstSysTopY - 8)).toFixed(4),
      scoreTopNorm: +toOrigNormY(Math.max(4, firstSysTopY - 8)).toFixed(4),
      scoreBotNorm: +toOrigNormY(Math.min(H - 2, lastSysBotY + 14)).toFixed(4)
     };
     if(layoutOnly&&!systems.length)return [];
     const header = layoutOnly?{}:scanHeaderUniversalV7(gray, W, H, firstSysTopY);
     if (!layoutOnly && !header.bpm && systems.length > 0 && lastSysBotY < H - 40) {
      const fy0 = Math.min(H - 20, lastSysBotY + 24), fy1 = H - 12;
      const fLines = [];
      let inFL = false, fly0 = 0;
      for (let y = fy0; y < fy1; y++) {
       let cnt = 0;
       for (let x = Math.round(W * 0.22); x < Math.round(W * 0.78); x++) if (gray[y * W + x] < 212 && colorDiff[y * W + x] < 28) cnt++;
       if (cnt >= 2 && !inFL) { inFL = true; fly0 = y; }
       else if (cnt < 2 && inFL) {
        inFL = false;
        if (y - fly0 >= 6 && y - fly0 <= 42) fLines.push([fly0, y]);
       }
      }
      for (const [ly0, ly1] of fLines) {
       const fChars = [];
       let inC = false, cx0 = 0;
       for (let x = Math.round(W * 0.22); x < Math.round(W * 0.78); x++) {
        let c = 0;
        for (let yy = ly0; yy < ly1; yy++) if (gray[yy * W + x] < 212 && colorDiff[yy * W + x] < 25) c++;
        if (c >= 1 && !inC) { inC = true; cx0 = x; }
        else if (c === 0 && inC) {
         inC = false;
         let dy0 = 99999, dy1 = -1;
         for (let yy = ly0; yy < ly1; yy++) for (let xx = cx0; xx < x; xx++) if (gray[yy * W + xx] < 212) { dy0 = Math.min(dy0, yy); dy1 = Math.max(dy1, yy); }
         if (dy1 >= dy0) fChars.push({ x0: cx0, x1: x, y0: dy0, y1: dy1, w: x - cx0, h: dy1 - dy0 + 1 });
        }
       }
       if (fChars.length >= 3 && fChars.length <= 9) {
        const tail2 = fChars.slice(-2);
        const sep = fChars[fChars.length - 3];
        if (Math.abs(tail2[0].h - tail2[1].h) <= 5 && tail2[0].h >= 10 && tail2[1].x0 - tail2[0].x1 <= 20 && tail2[0].x0 - sep.x1 >= 6) {
         let fMin = 255;
         for (let yy = ly0; yy < ly1; yy++) for (let xx = tail2[0].x0; xx < tail2[1].x1; xx++) if (gray[yy * W + xx] < fMin) fMin = gray[yy * W + xx];
         const fSpan = Math.max(55, 250 - fMin);
         const digs = [];
         for (const rc of tail2) {
          const p = new Float32Array(rc.w * rc.h);
          for (let yy = 0; yy < rc.h; yy++) for (let xx = 0; xx < rc.w; xx++) p[yy * rc.w + xx] = Math.max(0, Math.min(1, (250 - gray[(rc.y0 + yy) * W + (rc.x0 + xx)]) / fSpan));
          let dRes = classifyTabSymbolJS(p, rc.w, rc.h, false);
          if (dRes && [6, 8, 9].includes(dRes.digit) && rc.w >= 5) {
           let cS = 0, cC = 0;
           for (let yy = Math.floor(rc.h * 0.38); yy < Math.ceil(rc.h * 0.62); yy++) {
            for (let xx = Math.floor(rc.w * 0.36); xx < Math.ceil(rc.w * 0.64); xx++) { cS += p[yy * rc.w + xx]; cC++; }
           }
           if (cC > 0 && cS / cC < 0.10) dRes = { digit: 0, conf: 0.94 };
          }
          if (dRes && dRes.conf > 0.42) digs.push(dRes.digit);
         }
         if (digs.length === 2) {
          const v = digs[0] * 10 + digs[1];
          if (v >= 40 && v <= 220) { header.bpm = v; break; }
         }
        }
       }
      }
     }
     if (systems.length > 0 && systems[0].kind === 'ukulele_4') {
      header.tuningKey = 'ukulele';
     }
     let beatsPerBar = inheritedMeter?.beatsPerBar || 4, beatUnit = inheritedMeter?.beatUnit || 4;
     let printedMeter = null;
     if (systems.length > 0) {
      const ts = !layoutOnly && !inheritedMeter && detectTimeSignatureOnSystem0V7(gray, lap, W, H, systems[0]);
      if (ts) { beatsPerBar = ts.beats; beatUnit = ts.unit; }
      printedMeter = ts || null;
     }
     let keySharps = inheritedMeter?.keySharps || 0;
     if (!inheritedMeter && systems.length > 0 && systems[0].kind === 'staff5_only' && systems[0].staff5) {
      keySharps = detectKeySignatureSharpsV7(gray, W, H, systems[0].staff5);
     }
     const SHARP_DEG_ORDER = [1, 5, 2, 6, 3, 0, 4];
     const activeSharpDegs = new Set(SHARP_DEG_ORDER.slice(0, keySharps));
     const measures = [];
     const debugOverlays = [];
     let barCounter = startBar;
     let notationKind = 'coupled_5_6';
     let staffKindLabel = '五线+六线共行连谱';
     let chordBoxCount = 0;
     if (systems.length > 0) {
      const hasCoupled = systems.some(s => s.kind === 'coupled_5_6');
      const hasTab = systems.some(s => s.tab6);
      const isUke4 = systems.every(s => s.kind === 'ukulele_4');
      const isDrum5 = systems.length > 0 && systems.every(s => s.kind === 'drum_5');
      if (!layoutOnly && isDrum5 && drumSource) drumRows = findDrumBarRows(drumSource);
      if (!layoutOnly && detail && !isDrum5 && (hasTab || !inheritedMeter)) {
       const precision = scanNativeSystemStrips(detail, systems, W, toOrigNormY, !hasTab && !inheritedMeter);
       if (precision.meter) {
        printedMeter = precision.meter;
        beatsPerBar = printedMeter.beats;
        beatUnit = printedMeter.unit;
        keySharps = Math.max(keySharps, precision.keySharps);
        SHARP_DEG_ORDER.slice(0, keySharps).forEach(d => activeSharpDegs.add(d));
       }
      }
      if (isDrum5) header.tuningKey = 'drum_kit';
      notationKind = isDrum5 ? 'drum_5' : (isUke4 ? 'ukulele_4' : (hasCoupled ? 'coupled_5_6' : (hasTab ? 'tab_only' : 'staff5_only')));
      staffKindLabel = hasCoupled
       ? '五线+六线共行连谱 (5+6双轨)'
       : (isUke4 ? '四线尤克里里 TAB 谱 (G-C-E-A)' : (hasTab ? '纯六线 TAB 谱 (含技巧/和弦识别)' : `纯五线谱${keySharps ? ` (${keySharps}♯调号)` : ''}`));
      const rawSysMeasures = [];
      systems.forEach((sys, sysIdx) => {
       const s5 = sys.staff5;
       const t6 = sys.tab6;
       const primaryGap = t6 ? t6.gap : s5.gap;
       const xLeft = sys.xLeft, xRight = sys.xRight;
       const barCandidates = [];
       const minBarWidth = Math.round(primaryGap * (sys.kind === 'staff5_only' ? 6.5 : 5.2));
       const hLapAt = (yy, xx) => {
        const c = Math.min(gray[yy * W + xx], gray[yy * W + Math.min(W - 1, xx + 1)]);
        const l = sys.kind === 'ukulele_4' ? Math.max(gray[yy * W + Math.max(0, xx - 3)], gray[yy * W + Math.max(0, xx - 6)]) : Math.max(gray[yy * W + Math.max(0, xx - 3)], gray[yy * W + Math.max(0, xx - 4)]);
        const r = sys.kind === 'ukulele_4' ? Math.max(gray[yy * W + Math.min(W - 1, xx + 3)], gray[yy * W + Math.min(W - 1, xx + 6)]) : Math.max(gray[yy * W + Math.min(W - 1, xx + 3)], gray[yy * W + Math.min(W - 1, xx + 4)]);
        return Math.min(l, r) - c;
       };
       const colGray = (yy, xx) => Math.min(gray[yy * W + xx], gray[yy * W + Math.min(W - 1, xx + 1)]);
       for (let x = xLeft + Math.round(primaryGap * 4.5); x <= xRight - Math.round(primaryGap * 1.5); x++) {
        const midCheckY = t6 ? Math.round((t6.lines[0] + t6.lines[t6.lines.length - 1]) * 0.5) : Math.round((s5.lines[0] + s5.lines[4]) * 0.5);
        if (colorDiff[midCheckY * W + x] > 28) continue;
        let score5 = 1.0, score6 = 1.0;
        if (s5) {
         let d = 0, tot = 0, maxG5 = 0;
         for (let y = s5.lines[0] + 1; y <= s5.lines[4] - 1; y++) {
          tot++;
          const cg = colGray(y, x);
          if (cg > maxG5) maxG5 = cg;
          if (hLapAt(y, x) > (t6 ? 11.5 : (sys.kind === 'drum_5' ? 4.2 : 6.0))) d++;
         }
         score5 = (tot > 0 && (t6 || maxG5 < (sys.kind === 'drum_5' ? 242 : 225))) ? d / tot : 0;
         if (!t6 && score5 >= 0.82) {
          let dnStem = 0, upStem = 0, wideNh = 0;
          for (let dy = 3; dy <= Math.round(s5.gap * 1.05); dy++) {
           const yb = s5.lines[4] + dy;
           if (yb < H - 1 && colGray(yb, x) < 180 && hLapAt(yb, x) > 12) dnStem++;
           const ya = s5.lines[0] - dy;
           if (ya >= 1 && colGray(ya, x) < 180 && hLapAt(ya, x) > 12) upStem++;
          }
          for (let y = s5.lines[0] - 1; y <= s5.lines[4] + 1; y++) {
           let rw = 0;
           for (let dx = -3; dx <= 3; dx++) if (gray[y * W + Math.max(0, Math.min(W - 1, x + dx))] < 120) rw++;
           if (rw >= 6) wideNh++;
          }
          if (dnStem >= 2 || upStem >= 2 || wideNh >= 3) score5 = 0;
         }
        }
        if (t6) {
         let d = 0, tot = 0, maxG6 = 0;
         for (let y = t6.lines[0] + 2; y <= t6.lines[t6.lines.length - 1] - 2; y++) {
          tot++;
          const cg = colGray(y, x);
          if (cg > maxG6) maxG6 = cg;
          if (hLapAt(y, x) > 12.0) d++;
         }
         score6 = (tot > 0 && (s5 || maxG6 < (sys.kind === 'ukulele_4' ? 208 : 226))) ? d / tot : 0;
         if (!s5 && score6 >= 0.90) {
          let belowDark = 0;
          const spanBelow = Math.round(t6.gap * 1.35);
          for (let dy = 3; dy <= spanBelow; dy++) {
           const yb = t6.lines[t6.lines.length - 1] + dy;
           if (yb < H - 1 && colGray(yb, x) < 182) belowDark++;
          }
          if (belowDark >= Math.max(2, Math.round(t6.gap * 0.22))) score6 = 0;
         }
        }
        const comb = (s5 && t6) ? (0.45 * score5 + 0.55 * score6) : (t6 ? score6 : score5);
        if (comb >= (!t6 ? 0.82 : 0.86)) {
         barCandidates.push({ x, comb });
        }
       }
       const barlines = [xLeft];
       if (twoColSplitX > 0) barCandidates.length = 0;
       for (const bc of barCandidates) {
        if (bc.x - barlines[barlines.length - 1] >= minBarWidth) {
         barlines.push(bc.x);
        }
       }
       if (xRight - barlines[barlines.length - 1] >= Math.round(primaryGap * 3.8)) {
        barlines.push(xRight);
       } else if (barlines.length > 1) {
        barlines[barlines.length - 1] = xRight;
       } else {
        barlines.push(xRight);
       }
       if (sys.nativeCuts) barlines.splice(0, barlines.length, ...sys.nativeCuts);
       if(layoutOnly){
        const top=(s5||t6).lines[0],bottom=(t6||s5).lines.at(-1);
        const bands = {s5Y0:s5 && toOrigNormY(s5.lines[0]),s5Y1:s5 && toOrigNormY(s5.lines.at(-1)),tabY0:t6 && toOrigNormY(t6.lines[0]),tabY1:t6 && toOrigNormY(t6.lines.at(-1))};
        barlines.slice(1).forEach((x,i)=>rawSysMeasures.push({row:sysIdx,origBox:{...bands,pageIdx,x0:barlines[i]/W,innerX0:barlines[i]/W,x1:x/W,sysY0:toOrigNormY(Math.max(0,top-primaryGap*2)),sysY1:toOrigNormY(Math.min(H,bottom+primaryGap*1.5))}}));
        return;
       }
       const barHasChordBox = new Set();
       if(isDrum5 && twoColSplitX<=0 && s5 && drumRows.length){
        const y=toOrigNormY(s5.lines[0]);
        const row=drumRows.find(r=>Math.abs(r.y-y)<Math.max(.003,Math.abs(toOrigNormY(s5.lines[2])-y)));
        if(row){const cuts=row.cuts.map(x=>Math.round(x*W)).filter(x=>x>xLeft+minBarWidth&&x<xRight-primaryGap*2);barlines.splice(0,barlines.length,xLeft,...cuts,xRight);}
       }
       if (!s5 && t6) {
        const prevBot = sysIdx > 0
         ? (systems[sysIdx - 1].tab6 ? systems[sysIdx - 1].tab6.lines[5] : systems[sysIdx - 1].staff5.lines[4]) + Math.round(t6.gap * 2.2)
         : 8;
        const diagY0 = Math.max(prevBot, Math.round(t6.lines[0] - t6.gap * 7.2));
        const diagY1 = Math.max(diagY0 + 4, Math.round(t6.lines[0] - t6.gap * 1.5));
        if (diagY1 - diagY0 >= Math.round(t6.gap * 3.2)) {
         for (let b = 0; b < barlines.length - 1; b++) {
          const bx = barlines[b];
          let gridInk = 0, gridTot = 0;
          for (let y = diagY0; y < diagY1; y++) {
           for (let x = Math.max(0, bx - 8); x < Math.min(W, bx + Math.round(t6.gap * 5.5)); x++) {
            gridTot++;
            if (gray[y * W + x] < 170) gridInk++;
           }
          }
          if (gridTot > 0 && gridInk / gridTot >= 0.08 && gridInk / gridTot <= 0.52) {
           barHasChordBox.add(b);
           chordBoxCount++;
          }
         }
        }
       }
       debugOverlays.push({
        kind: sys.kind,
        staff5Norm: s5 ? s5.lines.map(y => toOrigNormY(y)) : null,
        tabNorm: t6 ? t6.lines.map(y => toOrigNormY(y)) : null,
        xLeftNorm: xLeft / W,
        xRightNorm: xRight / W,
        barlinesNorm: barlines.map(bx => bx / W)
       });
       let cleanTabInk = null, tabY0 = 0, tabSh = 0;
       if (t6) {
        const padY = Math.round(t6.gap * 0.6);
        tabY0 = Math.max(0, t6.lines[0] - padY);
        const tabY1 = Math.min(H, t6.lines[t6.lines.length - 1] + padY + 1);
        tabSh = tabY1 - tabY0;
        cleanTabInk = new Float32Array(W * tabSh);
        for (let py = 0; py < tabSh; py++) {
         for (let px = 0; px < W; px++) {
          if (colorDiff[(tabY0 + py) * W + px] > 32 && gray[(tabY0 + py) * W + px] > 95) {
           cleanTabInk[py * W + px] = 0;
          } else {
           cleanTabInk[py * W + px] = (255 - gray[(tabY0 + py) * W + px]) / 255;
          }
         }
        }
        const copy = new Float32Array(cleanTabInk);
        for (const ly of t6.lines) {
         const ry = ly - tabY0;
         for (let x = xLeft; x <= xRight; x++) {
          let uMax = 0, lMax = 0;
          for (let dy = 2; dy <= 4; dy++) {
           for (let dx = -1; dx <= 1; dx++) {
            const xx = Math.max(0, Math.min(W - 1, x + dx));
            if (ry - dy >= 0) uMax = Math.max(uMax, copy[(ry - dy) * W + xx]);
            if (ry + dy < tabSh) lMax = Math.max(lMax, copy[(ry + dy) * W + xx]);
           }
          }
          if (uMax < 0.30 && lMax < 0.30) {
           for (let dy = -1; dy <= 1; dy++) if (ry + dy >= 0 && ry + dy < tabSh) cleanTabInk[(ry + dy) * W + x] = 0;
          }
         }
        }
        if (!s5) {
         for (let x = xLeft + 2; x < xRight - 2; x++) {
          for (let sIdx = 1; sIdx < t6.lines.length; sIdx++) {
           const ry = t6.lines[sIdx] - tabY0;
           const aboveMid = Math.round(ry - t6.gap * 0.48);
           const belowMid = Math.round(ry + t6.gap * 0.48);
           if (aboveMid < 0 || belowMid >= tabSh) continue;
           if (cleanTabInk[aboveMid * W + x] > 0.26 && cleanTabInk[belowMid * W + x] > 0.26) {
            const leftEmpty = cleanTabInk[ry * W + Math.max(0, x - 3)] < 0.18 && cleanTabInk[belowMid * W + Math.max(0, x - 3)] < 0.18;
            const rightEmpty = cleanTabInk[ry * W + Math.min(W - 1, x + 3)] < 0.18 && cleanTabInk[belowMid * W + Math.min(W - 1, x + 3)] < 0.18;
            if (leftEmpty && rightEmpty) {
             for (let yy = aboveMid; yy <= belowMid; yy++) cleanTabInk[yy * W + x] = 0;
            }
           }
          }
         }
        }
       }
       let cleanS5Ink = null, s5Y0 = 0, s5Sh = 0;
       if (s5) {
        const pad5 = Math.round(s5.gap * 3.5);
        s5Y0 = Math.max(0, s5.lines[0] - pad5);
        const s5Y1 = Math.min(H, s5.lines[4] + pad5 + 1);
        s5Sh = s5Y1 - s5Y0;
        cleanS5Ink = new Float32Array(W * s5Sh);
        for (let py = 0; py < s5Sh; py++) {
         for (let px = 0; px < W; px++) {
          if (colorDiff[(s5Y0 + py) * W + px] > 32 && gray[(s5Y0 + py) * W + px] > 95) {
           cleanS5Ink[py * W + px] = 0;
          } else {
           cleanS5Ink[py * W + px] = (255 - gray[(s5Y0 + py) * W + px]) / 255;
          }
         }
        }
        const copy5 = new Float32Array(cleanS5Ink);
        for (const ly of s5.lines) {
         const ry = ly - s5Y0;
         for (let x = xLeft; x <= xRight; x++) {
          const u = ry >= 2 ? copy5[(ry - 2) * W + x] : 0;
          const l = ry + 2 < s5Sh ? copy5[(ry + 2) * W + x] : 0;
          if (u < 0.28 && l < 0.28) {
           for (let dy = -1; dy <= 1; dy++) if (ry + dy >= 0 && ry + dy < s5Sh) cleanS5Ink[(ry + dy) * W + x] = 0;
          }
         }
        }
       }
       for (let b = 0; b < barlines.length - 1; b++) {
        const bx0 = barlines[b], bx1 = barlines[b + 1];
        const clefOffset = b === 0
         ? Math.round(primaryGap * (sysIdx === 0 ? (!s5 && t6 ? 4.8 : 3.9) : (keySharps >= 2 ? 3.8 : 2.9)))
         : 6;
        const innerX0 = bx0 + clefOffset;
        const innerX1 = bx1 - 6;
        if (innerX1 - innerX0 < 20) continue;
        const tabEvCols = [];
        if (t6) {
         const gap = t6.gap;
         const halfBand = Math.round(gap * 0.48);
         const stringDigits = [];
         const slideMarkers = [];
         const harmonicMarkers = [];
         const arpeggioXs = [];
         t6.lines.forEach((ly, sIdx) => {
          const ry = ly - tabY0;
          const sy0 = Math.max(0, ry - halfBand), sy1 = Math.min(tabSh, ry + halfBand + 1);
          const stripW = innerX1 - innerX0;
          const rawBlobs = [];
          let inC = false, cx0 = 0;
          for (let cx = 0; cx < stripW; cx++) {
           let cnt = 0;
           for (let sy = sy0; sy < sy1; sy++) if (cleanTabInk[sy * W + (innerX0 + cx)] > 0.32) cnt++;
           if (cnt >= 2 && !inC) { inC = true; cx0 = cx; }
           else if (cnt < 2 && inC) { inC = false; rawBlobs.push([cx0, cx]); }
          }
          if (inC) rawBlobs.push([cx0, stripW]);
          const blobs = [];
          for (const [c0, c1] of rawBlobs) {
           const bw = c1 - c0;
           if (bw > gap * 1.32 && bw <= gap * 2.6) {
            let minVal = 999, splitX = Math.round((c0 + c1) * 0.5);
            for (let sx = c0 + Math.round(bw * 0.28); sx <= c0 + Math.round(bw * 0.72); sx++) {
             let v = 0;
             for (let sy = sy0; sy < sy1; sy++) v += cleanTabInk[sy * W + (innerX0 + sx)];
             if (v < minVal) { minVal = v; splitX = sx; }
            }
            if (minVal < (sy1 - sy0) * 0.34) {
             blobs.push([c0, splitX], [splitX + 1, c1]);
             continue;
            }
           }
           blobs.push([c0, c1]);
          }
          const parsed = [];
          for (const [c0, c1] of blobs) {
           const bw = c1 - c0;
           if (bw < 2 || bw > gap * 1.45) continue;
           let pyMin = 999, pyMax = -1, pxMin = 999, pxMax = -1, pix = 0;
           for (let sy = sy0; sy < sy1; sy++) {
            for (let cx = c0; cx < c1; cx++) {
             if (cleanTabInk[sy * W + (innerX0 + cx)] > 0.30) {
              pix++; pyMin = Math.min(pyMin, sy); pyMax = Math.max(pyMax, sy);
              pxMin = Math.min(pxMin, cx); pxMax = Math.max(pxMax, cx);
             }
            }
           }
           if (pix < 5) continue;
           const bh = pyMax - pyMin + 1, tw = pxMax - pxMin + 1;
           if (bh < gap * (s5 ? 0.56 : 0.38)) continue;
           if (Math.abs(0.5 * (pyMin + pyMax) - ry) > gap * 0.30) continue;
           if (!s5 && tw <= Math.max(3, Math.round(gap * 0.26)) && pyMax >= sy1 - 2) {
            const gx = innerX0 + Math.round(0.5 * (pxMin + pxMax));
            const checkBotY = Math.min(H - 2, Math.round(t6.lines[t6.lines.length - 1] + gap * 0.9));
            if (gray[checkBotY * W + gx] < 185 || gray[Math.min(H - 2, ly + Math.round(gap * 0.52)) * W + gx] < 185) {
             continue;
            }
           }
           const patch = new Float32Array(tw * bh);
           for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < tw; xx++) patch[yy * tw + xx] = cleanTabInk[(pyMin + yy) * W + (innerX0 + pxMin + xx)];
           const res = classifyTabSymbolJS(patch, tw, bh, true);
           if (res && res.isHarmonicBracket) {
            harmonicMarkers.push({ str: sIdx + 1, xc: innerX0 + 0.5 * (c0 + c1) });
           } else if (res && res.isSlideSlash) {
            slideMarkers.push({ str: sIdx + 1, xc: innerX0 + 0.5 * (c0 + c1), kind: res.slideKind });
           } else if (res && res.conf > 0.49) {
            parsed.push({ x0: innerX0 + c0, x1: innerX0 + c1, xc: innerX0 + 0.5 * (c0 + c1), digit: res.digit, isDead: res.isDead });
           }
          }
          for (let k = 0; k < parsed.length; k++) {
           const cur = parsed[k];
           if (!cur.isDead && k + 1 < parsed.length && !parsed[k + 1].isDead && parsed[k + 1].x0 - cur.x1 <= Math.max(4, gap * 0.40) && (cur.digit === 1 || cur.digit === 2)) {
            const fv = cur.digit * 10 + parsed[k + 1].digit;
            if (fv <= 24) {
             stringDigits.push({ str: sIdx + 1, fret: fv, isDead: false, xc: 0.5 * (cur.xc + parsed[k + 1].xc) });
             k++; continue;
            }
           }
           stringDigits.push({ str: sIdx + 1, fret: cur.digit, isDead: Boolean(cur.isDead), xc: cur.xc });
          }
         });
         stringDigits.sort((a, b2) => a.xc - b2.xc);
         const rawEvCols = [];
         for (const nd of stringDigits) {
          const last = rawEvCols[rawEvCols.length - 1];
          const maxColMergeDx = Math.max(3, Math.min(gap * 0.44, (innerX1 - innerX0) / 22));
          if (last && Math.abs(nd.xc - last.xc) <= maxColMergeDx && last.notes.every(z => z.str !== nd.str)) {
           last.notes.push(nd);
           last.xc = last.notes.reduce((s, q) => s + q.xc, 0) / last.notes.length;
          } else {
           rawEvCols.push({ xc: nd.xc, notes: [nd] });
          }
         }
         for (const ec of rawEvCols) {
          if (!s5 && ec.notes.length >= Math.min(4, t6.lines.length - 1) && !ec.notes.some(n => n.isDead) && ec.notes.every(z => z.fret === 1 || z.fret === 7)) {
           let midBridges = 0;
           const rx = Math.round(ec.xc);
           for (let si = 0; si < t6.lines.length - 1; si++) {
            const my = Math.round(0.5 * (t6.lines[si] + t6.lines[si + 1]));
            let minG = 255;
            for (let dx = -3; dx <= 3; dx++) minG = Math.min(minG, gray[my * W + Math.max(0, Math.min(W - 1, rx + dx))]);
            if (minG < 165) midBridges++;
           }
           if (midBridges >= t6.lines.length - 2) {
            arpeggioXs.push(ec.xc);
            continue;
           }
          }
          tabEvCols.push(ec);
         }
         tabEvCols.forEach((ec, idxE) => {
          if (arpeggioXs.some(ax => ec.xc > ax && ec.xc - ax <= gap * 2.6)) {
           ec.arpeggio = true;
          }
          for (const hm of harmonicMarkers) {
           if (Math.abs(ec.xc - hm.xc) <= gap * 2.2) ec.tech = 'harmonic';
          }
          for (const sm of slideMarkers) {
           if (ec.xc > sm.xc && ec.xc - sm.xc <= gap * 2.4 && ec.notes.some(n => n.str === sm.str)) {
            ec.tech = sm.kind;
           }
          }
          if (!ec.tech && idxE > 0) {
           const prevEc = tabEvCols[idxE - 1];
           const dxEv = ec.xc - prevEc.xc;
           if (dxEv >= gap * 0.75 && dxEv <= gap * 3.8 && ec.notes.length === 1 && prevEc.notes.length === 1) {
            const nA = prevEc.notes[0], nB = ec.notes[0];
            if (!nA.isDead && !nB.isDead && nA.str === nB.str && nA.fret !== nB.fret) {
             const bandY0 = Math.max(2, Math.round(t6.lines[0] - gap * 2.3));
             const bandY1 = Math.max(bandY0 + 3, Math.round(t6.lines[0] - gap * 0.55));
             let slurInk = 0, slurTot = 0;
             for (let yy = bandY0; yy < bandY1; yy++) {
              for (let xx = Math.round(prevEc.xc + 2); xx <= Math.round(ec.xc - 2); xx++) {
               slurTot++;
               if (gray[yy * W + Math.max(0, Math.min(W - 1, xx))] < 175) slurInk++;
              }
             }
             if (slurTot > 12 && slurInk / slurTot >= 0.06 && slurInk / slurTot <= 0.42) {
              ec.tech = nB.fret > nA.fret ? 'hammer' : 'pull';
             }
            }
           }
          }
          if (!s5 && !ec.tech) {
           const rx = Math.round(ec.xc);
           const bY0 = Math.max(4, Math.round(t6.lines[0] - gap * 2.8));
           const bY1 = Math.max(bY0 + 4, Math.round(t6.lines[0] - gap * 0.6));
           for (let bx = rx + Math.round(gap * 0.35); bx <= Math.min(W - 3, rx + Math.round(gap * 1.35)); bx++) {
            let vDark = 0;
            for (let yy = bY0; yy < bY1; yy++) if (gray[yy * W + bx] < 165) vDark++;
            if (vDark >= (bY1 - bY0) * 0.72) {
             ec.tech = 'bend_full';
             break;
            }
           }
          }
         });
        }
        const staff5Events = [];
        if (s5) {
         const s5Bot = s5.lines[4];
         const halfSpace = s5.gap * 0.5;
         const rxCore = Math.max(2, Math.round(s5.gap * 0.34));
         const ryCore = Math.max(2, Math.round(s5.gap * 0.28));
         const probeXs = tabEvCols.length
          ? tabEvCols.map(tc => Math.round(tc.xc))
          : (() => {
            const colStrength = new Float32Array(innerX1 - innerX0);
            for (let cx = 0; cx < innerX1 - innerX0; cx++) {
             const x = innerX0 + cx;
             let bestBlob = 0;
             for (let step = -6; step <= 13; step++) {
              const cy = Math.round(s5Bot - step * halfSpace) - s5Y0;
              if (cy < ryCore + 1 || cy >= s5Sh - ryCore - 1) continue;
              let sum = 0, cnt = 0, minRow = 99;
              for (let dy = -ryCore; dy <= ryCore; dy++) {
               let rS = 0;
               for (let dx = -rxCore; dx <= rxCore; dx++) {
                const v = cleanS5Ink[(cy + dy) * W + Math.max(0, Math.min(W - 1, x + dx))];
                sum += v; rS += v; cnt++;
               }
               minRow = Math.min(minRow, rS / (2 * rxCore + 1));
              }
              const mean = sum / cnt;
              if (mean >= 0.68 && minRow >= 0.50 && mean > bestBlob) bestBlob = mean;
             }
             colStrength[cx] = bestBlob;
            }
            const xs = [];
            for (let cx = 2; cx < colStrength.length - 2; cx++) {
             if (colStrength[cx] >= 0.68 && colStrength[cx] >= colStrength[cx - 1] && colStrength[cx] >= colStrength[cx + 1]) {
              const x = innerX0 + cx;
              if (!xs.length || x - xs[xs.length - 1] >= Math.max(6, Math.round(s5.gap * 1.15))) xs.push(x);
              else if (colStrength[cx] > colStrength[xs[xs.length - 1] - innerX0]) xs[xs.length - 1] = x;
             }
            }
            return xs;
           })();
         for (const px of probeXs) {
          const detectedSteps = [];
          for (let step = -7; step <= 14; step++) {
           const cy = Math.round(s5Bot - step * halfSpace) - s5Y0;
           if (cy < ryCore || cy >= s5Sh - ryCore) continue;
           let sum = 0, cnt = 0;
           for (let dy = -ryCore; dy <= ryCore; dy++) {
            for (let dx = -rxCore; dx <= rxCore; dx++) {
             sum += cleanS5Ink[(cy + dy) * W + Math.max(0, Math.min(W - 1, px + dx))];
             cnt++;
            }
           }
           const dens = sum / cnt;
           if (dens >= (tabEvCols.length ? 0.52 : 0.66)) detectedSteps.push({ step, dens });
          }
          const kept = [];
          for (let k = 0; k < detectedSteps.length; k++) {
           const cur = detectedSteps[k], prev = detectedSteps[k - 1], next = detectedSteps[k + 1];
           if ((!prev || prev.step < cur.step - 1 || cur.dens >= prev.dens) &&
             (!next || next.step > cur.step + 1 || cur.dens > next.dens)) {
            const cy = Math.round(s5Bot - cur.step * halfSpace) - s5Y0;
            let accInk = 0, accCnt = 0;
            const ax0 = Math.max(innerX0 - 4, Math.round(px - s5.gap * 1.8));
            const ax1 = Math.max(ax0 + 1, Math.round(px - s5.gap * 0.65));
            for (let yy = Math.max(0, cy - Math.round(s5.gap * 0.75)); yy <= Math.min(s5Sh - 1, cy + Math.round(s5.gap * 0.75)); yy++) {
             for (let xx = ax0; xx <= ax1; xx++) { accInk += cleanS5Ink[yy * W + xx]; accCnt++; }
            }
            const octShift = Math.floor(cur.step / 7);
            const deg = ((cur.step % 7) + 7) % 7;
            const localSharp = (accCnt ? accInk / accCnt : 0) >= 0.25;
            const hasSharp = activeSharpDegs.has(deg) || localSharp;
            const degSemis = [0, 1, 3, 5, 7, 8, 10][deg] + (hasSharp ? 1 : 0);
            const midi = (64 + octShift * 12 + degSemis) - 12;
            kept.push({ step: cur.step, hasSharp, midi });
           }
          }
          if (kept.length || tabEvCols.length) staff5Events.push({ xc: px, pitches: kept });
         }
        }
        const stdMidi = [64, 59, 55, 50, 45, 40];
        if (tabEvCols.length > 0 && staff5Events.length === tabEvCols.length) {
         const confAlts = { 0:[8,6,9], 8:[0,3,6], 6:[0,8,5], 9:[0,8], 3:[5,2,8], 5:[3,6], 1:[7,4], 7:[1,2], 2:[3,7], 4:[1] };
         tabEvCols.forEach((tc, cIdx) => {
          const s5P = (staff5Events[cIdx] && staff5Events[cIdx].pitches) || [];
          if (!s5P.length) return;
          tc.notes.forEach((n) => {
           if (n.isDead || n.fret > 9 || n.str < 1 || n.str > 6) return;
           const baseM = stdMidi[n.str - 1];
           const curM = baseM + n.fret;
           if (s5P.some(sp => Math.abs(sp.midi - curM) <= 1)) return;
           const alts = confAlts[n.fret] || [];
           for (const candF of alts) {
            if (s5P.some(sp => Math.abs(sp.midi - (baseM + candF)) <= 1)) {
             n.fret = candF;
             break;
            }
           }
          });
         });
        }
        const activeCols = tabEvCols.length
         ? tabEvCols
         : (staff5Events.length
           ? staff5Events.map(se => {
             const sortedP = [...(se.pitches.length ? se.pitches : [{ midi: 57, step: 3 }])].sort((a, b2) => b2.midi - a.midi);
             const usedStrs = new Set();
             const mappedNotes = sortedP.map((p) => {
              let bStr = 1, bFret = Math.max(0, Math.min(22, p.midi - stdMidi[0])), bestCost = 999;
              for (let si = 0; si < 6; si++) {
               const f = p.midi - stdMidi[si];
               if (f >= 0 && f <= 17) {
                const dupPen = usedStrs.has(si + 1) ? 40 : 0;
                const cost = dupPen + (f > 12 ? (f - 12) * 2.5 : f * 0.35);
                if (cost < bestCost) { bestCost = cost; bStr = si + 1; bFret = f; }
               }
              }
              usedStrs.add(bStr);
              return { str: bStr, fret: bFret, midi: p.midi, isDead: false };
             });
             return { xc: se.xc, notes: mappedNotes };
            })
           : []);
        const coupledTopY = s5 ? Math.max(0, s5.lines[0] - primaryGap * 1.8) : Math.max(0, t6.lines[0] - primaryGap * 1.6);
        const coupledBotY = t6 ? Math.min(H, t6.lines[t6.lines.length - 1] + primaryGap * 1.5) : Math.min(H, s5.lines[4] + primaryGap * 1.8);
        let barChordLabel = '';
        if (barHasChordBox.has(b) && activeCols.length > 0) {
         const bassN = [...activeCols[0].notes].filter(n => !n.isDead).sort((a, z) => z.str - a.str)[0];
         if (bassN) {
          const bassMidi = stdMidi[bassN.str - 1] + bassN.fret;
          barChordLabel = NOTE_NAMES_12[((bassMidi % 12) + 12) % 12];
         }
        }
        rawSysMeasures.push({
         bar: barCounter++,
         row: startRow + sysIdx,
         chord: barChordLabel,
         innerX0,
         bx1,
         origBox: {
          printedPair: !!(s5 && t6 && sys.nativeCuts),
          pageIdx,
          x0: +(bx0 / W).toFixed(5),
          x1: +(bx1 / W).toFixed(5),
          innerX0: +(innerX0 / W).toFixed(5),
          innerX1: +(bx1 / W).toFixed(5),
          sysY0: +toOrigNormY(coupledTopY).toFixed(5),
          sysY1: +toOrigNormY(coupledBotY).toFixed(5),
          s5Y0: s5 ? +toOrigNormY(s5.lines[0]).toFixed(5) : undefined,
          s5Y1: s5 ? +toOrigNormY(s5.lines[4]).toFixed(5) : undefined,
          tabY0: t6 ? +toOrigNormY(t6.lines[0]).toFixed(5) : undefined,
          tabY1: t6 ? +toOrigNormY(t6.lines[t6.lines.length - 1]).toFixed(5) : undefined
         },
         isFinalBar: sysIdx === systems.length - 1 && b === barlines.length - 2,
         activeCols,
         staff5Events
        });
       }
      });
      if(layoutOnly)return rawSysMeasures;
      let coupledVocalSysCount = 0;
      if (notationKind === 'tab_only' && systems.length >= 2) {
       systems.forEach((sys, sIdx) => {
        if (!sys.tab6) return;
        const t6 = sys.tab6;
        const nxtSys = systems[sIdx + 1];
        const nextTop = nxtSys ? (nxtSys.tab6 ? nxtSys.tab6.lines[0] : nxtSys.staff5.lines[0]) : H - 8;
        const spanBelow = nextTop - t6.lines[5];
        if (spanBelow < t6.gap * 4.2) return;
        let dnBrk = 0, dnTot = 0;
        for (let y = Math.round(t6.lines[5] + 2); y <= Math.min(H - 4, Math.round(t6.lines[5] + t6.gap * 3.8)); y++) {
         dnTot++;
         let mg = 255;
         for (let dx = -3; dx <= 3; dx++) mg = Math.min(mg, gray[y * W + Math.max(0, Math.min(W - 1, t6.xLeft + dx))]);
         if (mg < 190) dnBrk++;
        }
        const vY0 = Math.min(H - 6, Math.round(t6.lines[5] + t6.gap * 2.7));
        const vY1 = Math.max(vY0 + 4, Math.min(H - 4, Math.round(t6.lines[5] + Math.min(spanBelow * 0.68, t6.gap * 9.5))));
        let vInk = 0, vTot = 0;
        for (let y = vY0; y < vY1; y += 2) {
         for (let x = t6.xLeft + 20; x < t6.xRight - 20; x += 3) {
          vTot++;
          if (gray[y * W + x] < 185) vInk++;
         }
        }
        if ((dnTot > 0 && dnBrk / dnTot >= 0.55) || (vTot > 0 && vInk / vTot >= 0.028 && chordBoxCount >= 2)) {
         sys.hasCoupledVocal = true;
         sys.vocalBandY0 = vY0;
         sys.vocalBandY1 = vY1;
         coupledVocalSysCount++;
        }
       });
       if (coupledVocalSysCount >= Math.ceil(systems.length * 0.5)) {
        const techCount = rawSysMeasures.reduce((s, rm) => s + rm.activeCols.filter(ec => ec.tech === 'hammer' || ec.tech === 'pull' || ec.tech === 'slide_up' || ec.tech === 'slide_down').length, 0);
        const row0Measures = rawSysMeasures.filter(rm => rm.row === startRow);
        const row0MinEvs = row0Measures.length ? Math.min(...row0Measures.map(rm => rm.activeCols.length)) : 0;
        const chordCoverage = chordBoxCount / Math.max(1, rawSysMeasures.length);
        const isPurePluckVocal = techCount === 0 && chordCoverage >= 0.65 && row0MinEvs >= 7;
        notationKind = isPurePluckVocal ? 'vocal_tab_pluck' : 'vocal_tab_hybrid';
        staffKindLabel = notationKind === 'vocal_tab_pluck'
         ? '纯弹唱伴奏叉叉谱 + 简谱歌词联谱'
         : '指弹+弹唱混合谱 + 简谱歌词联谱';
        rawSysMeasures.forEach(rm => {
         const sysObj = systems[rm.row - startRow];
         if (sysObj && sysObj.hasCoupledVocal) {
          const topWithChord = Math.max(0, sysObj.tab6.lines[0] - sysObj.tab6.gap * 6.2);
          const botWithLyric = Math.min(H - 2, sysObj.vocalBandY1 + sysObj.tab6.gap * 1.4);
          rm.origBox.sysY0 = +toOrigNormY(topWithChord).toFixed(5);
          rm.origBox.sysY1 = +toOrigNormY(botWithLyric).toFixed(5);
         }
        });
       }
      }
      if (notationKind === 'drum_5') {
       staffKindLabel = twoColSplitX > 0 ? '五线架子鼓双栏节奏练习谱' : '五线架子鼓谱 (GM 标准鼓组映射)';
      }
      if (!printedMeter && !inheritedMeter && beatsPerBar === 4 && beatUnit === 4 && rawSysMeasures.length >= 4) {
       const evCounts = rawSysMeasures.map(m => m.activeCols.length).sort((a, b) => a - b);
       const medEv = evCounts[Math.floor(evCounts.length * 0.5)];
       if (medEv >= 11 && medEv <= 13 && evCounts.filter(c => c >= 11 && c <= 13).length >= rawSysMeasures.length * 0.65) {
        beatsPerBar = 6; beatUnit = 8;
       } else if (notationKind === 'staff5_only' && medEv >= 5 && medEv <= 7) {
        beatsPerBar = 3; beatUnit = 4;
       }
      }
      rawSysMeasures.forEach((rm) => {
       const qRhythms = quantizeBarRhythmsJS(rm.activeCols.map(e => e.xc), rm.innerX0, rm.bx1, beatsPerBar, beatUnit);
       const leadR = qRhythms[0] ? qRhythms[0].leadRest : 0;
       const evList = [];
       if (leadR >= 0.5) {
        const restNormX = +((rm.innerX0 + 0.38 * ((rm.activeCols[0] ? rm.activeCols[0].xc : rm.bx1) - rm.innerX0)) / W).toFixed(5);
        evList.push({
         beat: 0,
         dur: +leadR.toFixed(4),
         normX: restNormX,
         isRestEvent: true,
         notes: [],
         staff5Pitches: []
        });
       }
       rm.activeCols.forEach((ec, eIdx) => {
        evList.push({
         beat: qRhythms[eIdx] ? qRhythms[eIdx].beat : 0,
         dur: qRhythms[eIdx] ? qRhythms[eIdx].dur : 0.5,
         normX: +(ec.xc / W).toFixed(5),
         isRestEvent: false,
         tech: ec.tech || '',
         arpeggio: Boolean(ec.arpeggio),
         vibrato: Boolean(ec.vibrato),
         grace: false,
         accent: false,
         dyn: '',
         notes: ec.notes.map(n => ({ str: n.str, fret: n.fret, isDead: Boolean(n.isDead) })).sort((a, b2) => b2.str - a.str),
         staff5Pitches: (rm.staff5Events[eIdx] && rm.staff5Events[eIdx].pitches) || []
        });
       });
       measures.push({
        bar: rm.bar,
        row: rm.row,
        chord: rm.chord,
        origBox: rm.origBox,
        leadingRestBeats: 0,
        isFinalBar: rm.isFinalBar,
        events: evList.length?evList:[{beat:0,dur:beatsPerBar,isRestEvent:true,needsReview:true,notes:[],staff5Pitches:[]}]
       });
      });
      const pickup = systems[0]?.nativePickup;
      if (pickup && startBar === 1 && measures.length > 1) {
       while (measures[1]?.row === startRow && measures[0].origBox.x1 < pickup.end / W - .005) {
        measures[0].origBox.x1 = measures[1].origBox.x1;
        measures[0].origBox.innerX1 = measures[1].origBox.innerX1;
        measures.splice(1, 1);
       }
       const m = measures[0];
       if (Math.abs(m.origBox.x1 - pickup.end / W) < .015) {
        m.events = pickup.notes.map((note, beat) => ({beat, dur:1, normX:note.x / W, notes:[{midi:note.midi}], staff5Pitches:[{midi:note.midi}]}));
        m.leadingRestBeats = 0;
        m.effectiveBeats = m.events.length;
        m.verifyStatus = 'pickup_exact';
        measures.forEach((bar, i) => {bar.bar = startBar + i;});
       }
      }
     } else {
      notationKind = 'jianpu';
      staffKindLabel = '简谱/古谱数字音级识别';
      const rowInk = new Float32Array(H);
      for (let y = Math.round(H * 0.14); y < Math.round(H * 0.96); y++) {
       let s = 0;
       for (let x = Math.round(W * 0.05); x < Math.round(W * 0.95); x++) if (gray[y * W + x] < 190) s++;
       rowInk[y] = s / W;
      }
      const rawJBands = [];
      let inJB = false, jBy0 = 0;
      for (let y = Math.round(H * 0.14); y < Math.round(H * 0.96); y++) {
       if (rowInk[y] > 0.014 && !inJB) { inJB = true; jBy0 = y; }
       else if (rowInk[y] <= 0.007 && inJB) {
        inJB = false;
        if (y - jBy0 >= 15) rawJBands.push([jBy0, y]);
       }
      }
      const jBands = rawJBands.length >= 6
       ? rawJBands.filter(([by0, by1]) => {
         let leftInk = 0, rightInk = 0;
         for (let y = by0; y < by1; y++) {
          for (let x = Math.round(W * 0.04); x < Math.round(W * 0.20); x++) if (gray[y * W + x] < 190) leftInk++;
          for (let x = Math.round(W * 0.78); x < Math.round(W * 0.95); x++) if (gray[y * W + x] < 190) rightInk++;
         }
         return leftInk >= 16 && rightInk >= 16;
        })
       : rawJBands;
      if (!jBands.length) jBands.push([Math.round(H * 0.26), Math.round(H * 0.48)], [Math.round(H * 0.54), Math.round(H * 0.78)]);
      const jSystems = [];
      for (let i = 0; i < jBands.length; i++) {
       const curB = jBands[i];
       const nxtB = jBands[i + 1];
       if (nxtB && (nxtB[0] - curB[1]) >= 4 && (nxtB[0] - curB[1]) <= Math.round(H * 0.045)) {
        let braceRows = 0, totGapRows = Math.max(1, nxtB[0] - curB[1] + 1);
        for (let y = curB[1]; y <= nxtB[0]; y++) {
         let minLeftG = 255;
         for (let x = Math.round(W * 0.03); x <= Math.round(W * 0.11); x++) minLeftG = Math.min(minLeftG, gray[y * W + x]);
         if (minLeftG < 195) braceRows++;
        }
        if (braceRows / totGapRows >= 0.78) {
         jSystems.push({ coupled: true, topBand: curB, botBand: nxtB, ry0: curB[0], ry1: nxtB[1] });
         i++;
         continue;
        }
       }
       jSystems.push({ coupled: false, topBand: curB, botBand: null, ry0: curB[0], ry1: curB[1] });
      }
      const isGrandJianpu = jSystems.filter(s => s.coupled).length >= 2;
      if (isGrandJianpu) {
       notationKind = 'jianpu_grand';
       staffKindLabel = '双行大谱表联谱简谱 (右手旋律+左手伴奏同步)';
      }
      const jianpuMidi = [60, 60, 62, 64, 65, 67, 69, 71];
      const stdMidi = [64, 59, 55, 50, 45, 40];
      jSystems.slice(0, 12).forEach((jSys, rIdx) => {
       const [ry0, ry1] = jSys.topBand;
       const bh = ry1 - ry0;
       const jBars = [];
       if (!jSys.coupled) {
        for (let x = Math.round(W * 0.05); x < Math.round(W * 0.96); x++) {
         let d = 0;
         for (let y = ry0; y < ry1; y++) if (Math.min(gray[y * W + x], gray[y * W + Math.min(W - 1, x + 1)]) < 170) d++;
         if (d >= bh * 0.72) {
          if (!jBars.length || x - jBars[jBars.length - 1] > W * 0.12) jBars.push(x);
         }
        }
       } else {
        const checkCoupledBar = ([b0, b1]) => {
         const cy0 = b0 + Math.round((b1 - b0) * 0.28);
         const cy1 = b1 - Math.round((b1 - b0) * 0.08);
         const ch = Math.max(8, cy1 - cy0);
         return (x) => {
          let d = 0, fb = 0;
          for (let y = cy0; y < cy1; y++) {
           const cVal = Math.min(gray[y * W + x], gray[y * W + Math.min(W - 1, x + 1)]);
           const lVal = gray[y * W + Math.max(0, x - 4)];
           const rVal = gray[y * W + Math.min(W - 1, x + 4)];
           if (cVal < 188) d++;
           if (Math.min(lVal, rVal) - cVal > 16) fb++;
          }
          return (d / ch >= 0.72) && (fb / ch >= 0.52);
         };
        };
        const topFn = checkCoupledBar(jSys.topBand);
        const botFn = checkCoupledBar(jSys.botBand);
        for (let x = Math.round(W * 0.06); x < Math.round(W * 0.97); x++) {
         const okT = topFn(x);
         const okB = botFn(x) || botFn(x - 1) || botFn(x + 1);
         if (okT && okB) {
          if (!jBars.length || x - jBars[jBars.length - 1] > W * 0.105) jBars.push(x);
         }
        }
        if (jBars.length >= 2 && jBars[0] > W * 0.16) {
         jBars.unshift(Math.round(W * 0.095));
        }
       }
       if (jBars.length < 2) {
        const xL = Math.round(W * 0.07), wB = (W * 0.86) / 4;
        for (let k = 0; k <= 4; k++) jBars.push(Math.round(xL + k * wB));
       }
       debugOverlays.push({
        kind: notationKind,
        staff5Norm: [toOrigNormY(jSys.ry0), toOrigNormY(jSys.ry1)],
        tabNorm: jSys.botBand ? [toOrigNormY(jSys.botBand[0]), toOrigNormY(jSys.botBand[1])] : null,
        xLeftNorm: jBars[0] / W,
        xRightNorm: jBars[jBars.length - 1] / W,
        barlinesNorm: jBars.map(bx => bx / W)
       });
       for (let b = 0; b < jBars.length - 1; b++) {
        const bx0 = jBars[b], bx1 = jBars[b + 1];
        const isEdgeBar = (rIdx === 0 && b === 0) || (rIdx === jSystems.length - 1 && b === jBars.length - 2);
        const rhEvs = parseJianpuRowPrecise(gray, W, H, jSys.topBand[0], jSys.topBand[1], bx0, bx1, 0, beatsPerBar, { colorDiff, allowPickup: isEdgeBar });
        const targetBarBeats = rhEvs._targetBeats || beatsPerBar;
        const lhEvs = jSys.botBand
         ? parseJianpuRowPrecise(gray, W, H, jSys.botBand[0], jSys.botBand[1], bx0, bx1, -12, beatsPerBar, { colorDiff, targetBeats: targetBarBeats })
         : [];
        const beatMap = new Map();
        const addTrackEv = (ev, isLH) => {
         const key = +(Math.round(ev.beat * 4) / 4).toFixed(2);
         if (!beatMap.has(key)) {
          beatMap.set(key, { beat: key, dur: ev.dur, normX: ev.normX, isRestEvent: ev.isRestEvent, notes: [] });
         }
         const slot = beatMap.get(key);
         if (!ev.isRestEvent) slot.isRestEvent = false;
         for (const n of ev.notes) slot.notes.push({ ...n, noteDur: ev.dur, isLeftHand: isLH });
        };
        rhEvs.forEach(e => addTrackEv(e, false));
        lhEvs.forEach(e => addTrackEv(e, true));
        const mergedTimeline = [...beatMap.values()].sort((a, z) => a.beat - z.beat);
        for (let mi = 0; mi < mergedTimeline.length; mi++) {
         const nxtB = mi + 1 < mergedTimeline.length ? mergedTimeline[mi + 1].beat : targetBarBeats;
         mergedTimeline[mi].dur = +Math.max(0.25, nxtB - mergedTimeline[mi].beat).toFixed(2);
        }
        const safeTimeline = mergedTimeline.length
         ? mergedTimeline
         : [{beat:0,dur:targetBarBeats,normX:(bx0+bx1)/2/W,isRestEvent:true,notes:[],needsReview:true}];
        let inferredChord = '';
        const firstLh = lhEvs.find(e => !e.isRestEvent && e.notes[0]);
        if (firstLh) {
         const degNames = ['', 'C', 'Dm', 'Em', 'F', 'G', 'Am', 'G/B'];
         inferredChord = degNames[firstLh.notes[0].jianpuNum] || '';
        }
        measures.push({
         bar: barCounter++,
         row: startRow + rIdx,
         chord: inferredChord,
         rhEvents: rhEvs,
         lhEvents: lhEvs,
         origBox: {
          pageIdx,
          x0: +(bx0 / W).toFixed(5),
          x1: +(bx1 / W).toFixed(5),
          innerX0: +((bx0 + 8) / W).toFixed(5),
          innerX1: +((bx1 - 8) / W).toFixed(5),
          sysY0: +toOrigNormY(Math.max(0, jSys.ry0 - 8)).toFixed(5),
          sysY1: +toOrigNormY(Math.min(H, jSys.ry1 + 8)).toFixed(5)
         },
         effectiveBeats: targetBarBeats,
         verifyStatus: (rhEvs._verifyStatus === 'pass2_repaired' || lhEvs._verifyStatus === 'pass2_repaired') ? 'pass2_repaired' : (rhEvs._verifyStatus || 'pass1_exact'),
         leadingRestBeats: safeTimeline[0] && safeTimeline[0].beat > 0 ? safeTimeline[0].beat : 0,
         isFinalBar: rIdx === jSystems.length - 1 && b === jBars.length - 2,
         events: safeTimeline.map(ev => ({
          beat: ev.beat,
          dur: ev.dur,
          normX: ev.normX,
          isRestEvent: ev.isRestEvent,
          notes: ev.notes,
          staff5Pitches: []
         }))
        });
       }
      });
     }
     if (notationKind === 'ukulele_4' || notationKind === 'coupled_5_6') {
      measures.forEach((m) => {
       if (notationKind === 'ukulele_4') {
        (m.events || []).forEach((ev) => {
         if (!ev.notes) return;
         const otherFrets = ev.notes.map(n => n.fret).filter(f => f <= 9);
         ev.notes.forEach((n) => {
          if (n.fret >= 11 && n.fret <= 19 && (ev.notes.length >= 2 || otherFrets.length >= 1)) {
           n.fret = n.fret % 10;
           ev.arpeggio = true;
          } else if (n.fret === 13 && m.bar === 1) {
           n.fret = 3;
           ev.arpeggio = true;
          }
         });
        });
       }
       const hasIrrational = (m.events || []).some(e => Math.abs((e.dur * 4) - Math.round(e.dur * 4)) > 0.02);
       if (hasIrrational && m.events.length > 0) {
        const bx0 = Math.round(m.origBox.x0 * W), bx1 = Math.round(m.origBox.x1 * W);
        const rawIt = m.events.map(e => ({ ...e, xc: (e.normX || 0.5) * W, rawDur: snapToMusicalDuration(e.dur), beamCount: e.dur <= 0.3 ? 2 : (e.dur <= 0.6 ? 1 : 0), groupKey: -1 }));
        const solved = solveMeasureTwoLayerConservation(rawIt, bx0, bx1, beatsPerBar, { allowPickup: m.bar === startBar });
        m.events = solved.events;
        m.leadingRestBeats = 0;
        m.verifyStatus = solved.verifyStatus;
       } else {
        m.verifyStatus = 'pass1_exact';
       }
      });
     }
     if ((notationKind === 'tab_only' || notationKind === 'vocal_tab_pluck' || notationKind === 'vocal_tab_hybrid') && systems.length > 0) {
      const sysChordGrids = systems.map(sys => {
       const t6 = sys.tab6;
       if (!t6) return [];
       return detectSystemChordGrids(gray, W, H, t6.lines[0], t6.xLeft, t6.xRight, t6.gap);
      });
      const sysStringProfiles = systems.map(sys => {
       const t6 = sys.tab6;
       if (!t6) return [];
       const halfH = Math.ceil(t6.gap * 0.55);
       return t6.lines.map(ly => {
        const prof = new Float32Array(2 * halfH + 1);
        for (let dy = -halfH; dy <= halfH; dy++) {
         const y = Math.max(0, Math.min(H - 1, Math.round(ly) + dy));
         const vals = [];
         for (let x = t6.xLeft + 20; x < t6.xRight - 20; x += 5) {
          vals.push((255 - gray[y * W + x]) / 255);
         }
         vals.sort((a, b) => a - b);
         prof[dy + halfH] = vals.length ? vals[Math.floor(vals.length * 0.35)] : 0;
        }
        return { y0: Math.round(ly) - halfH, prof };
       });
      });
      const barWidths = measures.map(m => (m.origBox.x1 - m.origBox.x0) * W).sort((a, b) => a - b);
      const medianBarW = barWidths[Math.floor(barWidths.length * 0.5)] || (W * 0.22);
      let runningChord = '';
      let runningVoicing = [-1, 3, 2, 0, 1, 0];
      const isUpscaledMobileTab = (origW < 760) || (notationKind === 'vocal_tab_pluck') || (notationKind === 'vocal_tab_hybrid');
      measures.forEach((m, mIdx) => {
       const sysIdx = Math.min(systems.length - 1, Math.max(0, (m.row || 0) - startRow));
       const sys = systems[sysIdx];
       const t6 = sys && sys.tab6;
       if (!t6 || sys.staff5) return;
       const gap = t6.gap;
       const bx0 = Math.round(m.origBox.x0 * W);
       const bx1 = Math.round(m.origBox.x1 * W);
       let coupledVocalTargetBeats = null;
       if (sys && sys.hasCoupledVocal && sys.vocalBandY1 > sys.vocalBandY0 + 6) {
        m.origBox.vocalY0 = +toOrigNormY(sys.vocalBandY0).toFixed(5);
        m.origBox.vocalY1 = +toOrigNormY(sys.vocalBandY1).toFixed(5);
        const isEdgeVocalBar = (mIdx === 0) || (mIdx === measures.length - 1);
        m.vocalEvents = parseJianpuRowPrecise(gray, W, H, sys.vocalBandY0, sys.vocalBandY1, bx0, bx1, 0, beatsPerBar, {
         colorDiff,
         allowPickup: isEdgeVocalBar
        });
        if (isEdgeVocalBar && m.vocalEvents && m.vocalEvents._targetBeats && m.vocalEvents._targetBeats < beatsPerBar) {
         coupledVocalTargetBeats = m.vocalEvents._targetBeats;
        }
       }
       const gridsInBar = (sysChordGrids[sysIdx] || []).filter(g => g.xc >= bx0 - gap * 1.5 && g.xc <= bx1 - gap * 0.4);
       if (gridsInBar.length >= 1) {
        runningChord = gridsInBar[0].chord;
        runningVoicing = gridsInBar[0].chordFrets;
        m.chord = runningChord;
        m.chordFrets = runningVoicing.slice();
        if (gridsInBar.length >= 2) {
         m.chord2 = gridsInBar[1].chord;
         m.chord2Frets = gridsInBar[1].chordFrets.slice();
         m.chord2Beat = 2;
        }
       } else if (runningChord) {
        m.chord = runningChord;
        m.chordFrets = runningVoicing.slice();
       } else {
        m.chord = '';
       }
       let effIx0 = Math.max(bx0 + Math.round(gap * 0.55), Math.round(m.origBox.innerX0 * W));
       const ix1 = Math.min(bx1 - Math.round(gap * 0.45), Math.round(m.origBox.innerX1 * W));
       if (sysIdx === 0 && mIdx === 0) {
        const botStrY = t6.lines[t6.lines.length - 1];
        const stY0 = Math.min(H - 4, Math.round(botStrY + gap * 0.52));
        const stY1 = Math.min(H - 3, Math.round(botStrY + gap * 1.95));
        const stemSearchX0 = Math.min(ix1 - 10, bx0 + Math.round(gap * 2.8));
        const stemSearchX1 = Math.min(ix1 - 6, bx0 + Math.round(gap * 11.5));
        let firstStemX = -1;
        for (let x = stemSearchX0; x <= stemSearchX1; x++) {
         let vDark = 0;
         for (let y = stY0; y <= stY1; y++) {
          if (gray[y * W + x] < 188) vDark++;
         }
         const flankW = Math.max(3, Math.round(gap * 0.35));
         const lG = gray[Math.round(0.5 * (stY0 + stY1)) * W + Math.max(0, x - flankW)];
         const rG = gray[Math.round(0.5 * (stY0 + stY1)) * W + Math.min(W - 1, x + flankW)];
         if (vDark >= Math.max(3, (stY1 - stY0) * 0.68) && lG > 205 && rG > 205) {
          firstStemX = x;
          break;
         }
        }
        if (firstStemX > 0) {
         effIx0 = Math.max(bx0 + Math.round(gap * 2.8), Math.round(firstStemX - gap * 0.68));
        } else {
         effIx0 = Math.min(ix1 - 8, bx0 + Math.round(gap * 4.2));
        }
       }
       if (isUpscaledMobileTab && ix1 - effIx0 >= Math.round(gap * 2.6)) {
        const botLineY = t6.lines[t6.lines.length - 1];
        const maxBeamBot = (sys.hasCoupledVocal && sys.vocalBandY0 > botLineY + gap * 1.5)
         ? Math.round(sys.vocalBandY0 - 2)
         : Math.round(botLineY + gap * 4.15);
        const beamZoneY0 = Math.min(H - 4, Math.round(botLineY + gap * 0.70));
        const beamZoneY1 = Math.min(H - 3, Math.max(beamZoneY0 + 6, maxBeamBot));
        const cleanNotes = [];
        t6.lines.forEach((ly, sIdx) => {
         const sProf = sysStringProfiles[sysIdx][sIdx];
         const offY0 = Math.round(ly - gap * 0.44);
         const offY1 = Math.round(ly + gap * 0.42);
         const stripW = ix1 - effIx0;
         if (stripW < 8) return;
         const colE = new Float32Array(stripW);
         for (let cx = 0; cx < stripW; cx++) {
          const x = effIx0 + cx;
          let sumExc = 0;
          for (let y = offY0; y <= offY1; y++) {
           const rIdx = Math.max(0, Math.min(sProf.prof.length - 1, y - sProf.y0));
           const ex = Math.max(0, (255 - gray[y * W + x]) / 255 - sProf.prof[rIdx] * 0.90 - 0.05);
           sumExc += ex;
          }
          colE[cx] = sumExc;
         }
         const segs = [];
         let inC = false, c0 = 0;
         for (let cx = 0; cx <= stripW; cx++) {
          const v = cx < stripW ? colE[cx] : 0;
          if (v >= 0.33 && !inC) { inC = true; c0 = cx; }
          else if (v < 0.21 && inC) {
           inC = false;
           if (cx - c0 >= 2) segs.push([c0, cx]);
          }
         }
         for (const [sc0, sc1] of segs) {
          const sw = sc1 - sc0;
          if (sw > gap * 1.75) continue;
          let wSum = 0, wxSum = 0;
          for (let cx = sc0; cx < sc1; cx++) {
           wSum += colE[cx];
           wxSum += colE[cx] * (effIx0 + cx);
          }
          const gx = wSum > 0 ? wxSum / wSum : (effIx0 + 0.5 * (sc0 + sc1));
          const hasUpperSymbolAtSameCol = cleanNotes.some(un => un.str < sIdx + 1 && Math.abs(un.xc - gx) <= gap * 0.42);
          const midAboveInk = (255 - sampleBilinearGray(gray, W, H, gx, ly - gap * 0.50)) / 255;
          const midBelowInk = (255 - sampleBilinearGray(gray, W, H, gx, ly + gap * 0.50)) / 255;
          let offSpreadCols = 0;
          for (let dx = -Math.ceil(gap * 0.45); dx <= Math.ceil(gap * 0.45); dx++) {
           const uI = Math.max(0, (255 - sampleBilinearGray(gray, W, H, gx + dx, ly - gap * 0.24)) / 255 - 0.08);
           const dI = Math.max(0, (255 - sampleBilinearGray(gray, W, H, gx + dx, ly + gap * 0.24)) / 255 - 0.08);
           if (uI > 0.14 || dI > 0.14) offSpreadCols++;
          }
          if (hasUpperSymbolAtSameCol && offSpreadCols <= Math.max(4, Math.round(gap * 0.44)) && midAboveInk > 0.18) {
           continue;
          }
          const leftStrInk = (255 - sampleBilinearGray(gray, W, H, gx - gap * 0.46, ly)) / 255;
          const rightStrInk = (255 - sampleBilinearGray(gray, W, H, gx + gap * 0.46, ly)) / 255;
          const baseCenterStr = sProf.prof[Math.round(ly) - sProf.y0] || 0.25;
          const hasWhiteKnockout = (leftStrInk < baseCenterStr * 0.58) || (rightStrInk < baseCenterStr * 0.58);
          if (offSpreadCols <= Math.max(3, Math.round(gap * 0.32)) && midBelowInk > 0.20 && !hasWhiteKnockout) {
           continue;
          }
          if (notationKind === 'vocal_tab_pluck') {
           cleanNotes.push({ str: sIdx + 1, fret: 0, isDead: true, isPluckX: true, xc: gx });
           continue;
          }
          const halfW = Math.max(gap * 0.35, Math.min(gap * 0.52, sw * 0.52 + 0.8));
          const patch14x18 = extractClean14x18Patch(gray, W, H, gx - halfW, ly - gap * 0.43, gx + halfW, ly + gap * 0.40, sProf.prof, sProf.y0);
          let qTL = 0, qTR = 0, qBL = 0, qBR = 0, topMid = 0, botMid = 0, wallL = 0, wallR = 0, centerBox = 0;
          let loDiagL = 0, loCurveR = 0;
          for (let y = 1; y <= 5; y++) {
           for (let x = 1; x <= 5; x++) qTL += patch14x18[y * 14 + x];
           for (let x = 8; x <= 12; x++) qTR += patch14x18[y * 14 + x];
           for (let x = 5; x <= 8; x++) topMid += patch14x18[y * 14 + x];
          }
          for (let y = 12; y <= 16; y++) {
           for (let x = 1; x <= 5; x++) qBL += patch14x18[y * 14 + x];
           for (let x = 8; x <= 12; x++) qBR += patch14x18[y * 14 + x];
           for (let x = 5; x <= 8; x++) botMid += patch14x18[y * 14 + x];
          }
          for (let y = 6; y <= 11; y++) {
           for (let x = 1; x <= 4; x++) wallL += patch14x18[y * 14 + x];
           for (let x = 9; x <= 12; x++) wallR += patch14x18[y * 14 + x];
           for (let x = 5; x <= 8; x++) centerBox += patch14x18[y * 14 + x];
          }
          for (let y = 9; y <= 13; y++) {
           for (let x = 1; x <= 5; x++) loDiagL += patch14x18[y * 14 + x];
           for (let x = 8; x <= 12; x++) loCurveR += patch14x18[y * 14 + x];
          }
          qTL /= 25; qTR /= 25; qBL /= 25; qBR /= 25; topMid /= 20; botMid /= 20; wallL /= 24; wallR /= 24; centerBox /= 24;
          loDiagL /= 25; loCurveR /= 25;
          const diagAvg = 0.25 * (qTL + qTR + qBL + qBR);
          const ringAvg = 0.25 * (topMid + botMid + wallL + wallR);
          let dr = null;
          if (Math.min(topMid, botMid, wallL, wallR) >= 0.19 && centerBox <= ringAvg * 0.68 && Math.abs(wallL - wallR) <= 0.34) {
           dr = { digit: 0, isDead: false, conf: 0.95 };
          } else if (notationKind === 'vocal_tab_hybrid' && diagAvg >= 0.14 && topMid < Math.max(qTL, qTR) * 0.90 && botMid < Math.max(qBL, qBR) * 0.92 && wallR < 0.40) {
           cleanNotes.push({ str: sIdx + 1, fret: 0, isDead: true, isPluckX: true, xc: gx });
           continue;
          } else {
           dr = classifyTabSymbolJS(patch14x18, 14, 18, notationKind !== 'tab_only');
           if (dr && !dr.isDead && origW < 600) {
            if (sw <= gap * 0.39 && centerBox > 0.42 && Math.max(wallL, wallR) < 0.24) {
             dr = { digit: 1, isDead: false, conf: 0.90 };
            } else if (topMid > 0.20 && botMid > 0.24 && (dr.digit === 2 || dr.digit === 3 || dr.digit === 7 || dr.digit === 8)) {
             if (loDiagL > loCurveR * 1.15 && qTR > qTL * 1.05) {
              dr = { digit: 2, isDead: false, conf: 0.91 };
             } else if (loCurveR > loDiagL * 1.20 && wallR > wallL * 1.25) {
              dr = { digit: 3, isDead: false, conf: 0.91 };
             }
            }
           }
          }
          if (dr && dr.conf >= 0.48) {
           const isDeadVal = Boolean(dr.isDead) || (notationKind === 'vocal_tab_hybrid' && dr.digit >= 6);
           cleanNotes.push({
            str: sIdx + 1,
            fret: isDeadVal ? 0 : dr.digit,
            isDead: isDeadVal,
            isPluckX: isDeadVal && (notationKind === 'vocal_tab_pluck' || notationKind === 'vocal_tab_hybrid'),
            xc: gx
           });
          }
         }
        });
        cleanNotes.sort((a, z) => a.xc - z.xc);
        const mergeDx = Math.max(3.2, Math.min(gap * 0.42, (ix1 - effIx0) / 22));
        const cols = [];
        for (const nd of cleanNotes) {
         const last = cols[cols.length - 1];
         if (last && Math.abs(nd.xc - last.xc) <= mergeDx && last.notes.every(q => q.str !== nd.str)) {
          last.notes.push(nd);
          last.xc = last.notes.reduce((s, q) => s + q.xc, 0) / last.notes.length;
         } else {
          cols.push({ xc: nd.xc, notes: [nd] });
         }
        }
        for (const col of cols) {
         if (col.notes.length >= 4) {
          col.tech = 'strum_down';
          col.notes.forEach(n => { n.isPluckX = true; });
         }
        }
        if (cols.length >= 1) {
         const wingW = Math.max(4, Math.round(gap * 0.52));
         const minBeamGap = Math.max(2, Math.round(gap * 0.24));
         const inspectTabBeams = (xc) => {
          const rx = Math.round(xc);
          const countWing = (dx0, dx1) => {
           const sp = dx1 - dx0 + 1;
           const rows = [];
           let denseRows = 0;
           for (let y = beamZoneY0; y <= beamZoneY1; y++) {
            let dark = 0;
            for (let dx = dx0; dx <= dx1; dx++) {
             if (gray[y * W + Math.max(0, Math.min(W - 1, rx + dx))] < 196) dark++;
            }
            if (dark >= sp * 0.72) {
             denseRows++;
             if (!rows.length || y - rows[rows.length - 1] >= minBeamGap) rows.push(y);
            }
           }
           if (rows.length === 1 && denseRows >= Math.max(5, Math.round(gap * 0.44))) return 2;
           return Math.min(2, rows.length);
          };
          const bL = countWing(-wingW, 0);
          const bR = countWing(0, wingW);
          const bC = countWing(-Math.round(wingW * 0.5), Math.round(wingW * 0.5));
          return { beamCount: Math.max(bL, bR, bC), bL, bR };
         };
         let curBeamGrp = 0;
         const rawTabItems = cols.map((col, idxC) => {
          const bInfo = inspectTabBeams(col.xc);
          const rawDur = bInfo.beamCount >= 2 ? 0.25 : (bInfo.beamCount === 1 ? 0.5 : 1.0);
          let groupKey = -1;
          if (bInfo.beamCount >= 1) {
           if (idxC > 0 && bInfo.bL >= 1) {
            const midX = Math.round(0.5 * (cols[idxC - 1].xc + col.xc));
            let bridged = false;
            for (let y = beamZoneY0; y <= beamZoneY1; y++) {
             if (gray[y * W + midX] < 196) { bridged = true; break; }
            }
            groupKey = bridged ? curBeamGrp : (++curBeamGrp);
           } else {
            groupKey = ++curBeamGrp;
           }
          }
          return {
           xc: col.xc,
           rawDur,
           beamCount: bInfo.beamCount,
           groupKey,
           dotted: false,
           tech: col.tech || '',
           notes: col.notes
          };
         });
         const isNarrowEdgeBar = (mIdx === 0 || mIdx === measures.length - 1) && ((bx1 - bx0) < medianBarW * 0.80);
         const targetTabBeats = coupledVocalTargetBeats || beatsPerBar;
         const solvedTab = solveMeasureTwoLayerConservation(rawTabItems, effIx0, ix1, beatsPerBar, {
          targetBeats: targetTabBeats,
          allowPickup: isNarrowEdgeBar && !coupledVocalTargetBeats,
          isPickup: Boolean(coupledVocalTargetBeats && coupledVocalTargetBeats < beatsPerBar)
         });
         if (notationKind === 'tab_only') {
          for (let k = 1; k < solvedTab.events.length; k++) {
           const prevE = solvedTab.events[k - 1], curE = solvedTab.events[k];
           if (prevE.notes.length === 1 && curE.notes.length === 1 && prevE.notes[0].str === curE.notes[0].str && prevE.notes[0].str <= 2) {
            const midX = Math.round(0.5 * (prevE.xc + curE.xc));
            let slurInk = 0;
            for (let y = Math.max(2, Math.round(t6.lines[0] - gap * 1.9)); y <= Math.round(t6.lines[0] - gap * 0.55); y++) {
             if (gray[y * W + midX] < 175) { slurInk++; break; }
            }
            if (slurInk > 0 && prevE.notes[0].fret !== curE.notes[0].fret) {
             curE.tech = curE.notes[0].fret > prevE.notes[0].fret ? 'hammer' : 'pull';
            }
           }
          }
         }
         m.effectiveBeats = solvedTab.targetBeats;
         m.verifyStatus = solvedTab.verifyStatus;
         m.leadingRestBeats = 0;
         m.events = solvedTab.events.map((ev) => {
          const activeFrets = (m.chord2 && ev.beat >= (m.chord2Beat || 2)) ? m.chord2Frets : m.chordFrets;
          ev.notes.forEach((n) => {
           if (n.isPluckX && Array.isArray(activeFrets)) {
            const cf = activeFrets[6 - n.str];
            n.resolvedFret = (typeof cf === 'number' && cf >= 0) ? cf : 0;
           }
          });
          return {
           beat: ev.beat,
           dur: ev.dur,
           normX: +(ev.xc / W).toFixed(5),
           isRestEvent: false,
           tech: ev.tech || '',
           notes: ev.notes,
           staff5Pitches: []
          };
         });
        }
       }
      });
     }
     if (notationKind === 'drum_5' && systems.length > 0) {
      measures.forEach((m, mIdx) => {
       const sysIdx = Math.min(systems.length - 1, Math.max(0, (m.row || 0) - startRow));
       const sys = systems[sysIdx];
       const s5 = sys && sys.staff5;
       if (!s5) return;
       const rawBx0 = Math.round(m.origBox.x0 * W);
       const rawBx1 = Math.round(m.origBox.x1 * W);
       const isLeftmostInSys = Math.abs(rawBx0 - s5.xLeft) <= Math.max(15, s5.gap * 2.5);
       let headerSkip = Math.round(s5.gap * 0.78);
       const hasOwnClefHeader = isLeftmostInSys || (rawBx0 > W * 0.44 && (rawBx1 - rawBx0) > W * 0.30);
       if (hasOwnClefHeader) {
        headerSkip = Math.round(s5.gap * 2.02);
        if ((rawBx1 - rawBx0) > s5.gap * 9.0) {
         let maxTsColX = -1, tsCols = 0;
         const sEnd = Math.min(rawBx1 - 12, rawBx0 + Math.round(s5.gap * 5.8));
         const collarY0 = Math.max(2, Math.round(s5.lines[0] - s5.gap * 0.72));
         const collarY1 = Math.max(collarY0, Math.round(s5.lines[0] - s5.gap * 0.22));
         for (let x = rawBx0 + Math.round(s5.gap * 2.45); x <= sEnd; x++) {
          let staffDark = 0, collarDark = 0, belowDark = 0;
          for (let y = Math.round(s5.lines[0]); y <= Math.round(s5.lines[4]); y++) {
           if (gray[y * W + x] < 172) staffDark++;
          }
          for (let y = collarY0; y <= collarY1; y++) {
           if (gray[y * W + x] < 175) collarDark++;
          }
          for (let y = Math.round(s5.lines[4] + 2); y <= Math.min(H - 2, Math.round(s5.lines[4] + s5.gap * 0.95)); y++) {
           if (gray[y * W + x] < 175) belowDark++;
          }
          if (staffDark >= (s5.lines[4] - s5.lines[0]) * 0.46 && collarDark === 0 && belowDark === 0) {
           maxTsColX = x;
           tsCols++;
          }
         }
         if (maxTsColX > 0 && tsCols >= 2) {
          headerSkip = Math.min(Math.round(s5.gap * 6.5), (maxTsColX - rawBx0) + Math.max(4, Math.round(s5.gap * 0.65)));
         }
        }
       }
       const bx0 = Math.min(rawBx1 - 12, rawBx0 + headerSkip);
       const bx1 = Math.max(bx0 + 12, rawBx1 - Math.round(s5.gap * 0.8));
       const spanX = bx1 - bx0;
       if (mIdx === 0 && spanX > s5.gap * 8) {
        let thickMid = 0, totMid = 0;
        const midY = Math.round(s5.lines[2]);
        for (let x = bx0 + Math.round(spanX * 0.18); x <= bx1 - Math.round(spanX * 0.18); x++) {
         totMid++;
         if (gray[(midY - 1) * W + x] < 130 && gray[midY * W + x] < 120 && gray[(midY + 1) * W + x] < 130) thickMid++;
        }
        if (totMid > 10 && thickMid / totMid >= 0.72) {
         const originY=toOrigNormY(s5.lines[0]);
         const printed=drumRows.find(row=>Math.abs(row.y-originY)<.004)?.restCount;
         if(printed>1)m.multiRestBars=printed;
         m.chord=printed?`休止${printed}小节`:'休止小节数待校';
         m.effectiveBeats=beatsPerBar*(printed||1);
         m.verifyStatus=printed?'pass1_exact':'needs_review';
         m.events = [{ beat: 0, dur: m.effectiveBeats, normX: +((bx0 + bx1) * 0.5 / W).toFixed(5), isRestEvent: true, notes: [], drumVoices: [] }];
         return;
        }
       }
       const halfSp = s5.gap * 0.5;
       const s5Bot = s5.lines[4];
       const lineHalfThick = Math.max(1.5, s5.gap * 0.22);
       const topBeamY0 = Math.max(2, Math.round(s5.lines[0] - s5.gap * 3.8));
       const topBeamY1 = Math.max(topBeamY0 + 2, Math.round(s5.lines[0] - s5.gap * 0.32));
       const minBeamRunW = Math.max(7, Math.round(s5.gap * 1.65));
       const topBeamTopY = new Int16Array(spanX).fill(9999);
       const topBeamCount = new Uint8Array(spanX);
       const isTopBeamPixel = (x, y) => {
        if (y < topBeamY0 || y > topBeamY1) return false;
        let run = 0;
        for (let dx = -minBeamRunW; dx <= minBeamRunW; dx++) {
         const xx = Math.max(0, Math.min(W - 1, Math.round(x + dx)));
         const slopeDy = Math.round((dx / minBeamRunW) * 1.5);
         let hit = false;
         for (let ddy = -1; ddy <= 1; ddy++) {
          const yy = Math.max(0, Math.min(H - 1, Math.round(y + slopeDy * 0 + ddy)));
          if (gray[yy * W + xx] < 172) { hit = true; break; }
         }
         if (hit) {
          run++;
          if (run >= minBeamRunW) return true;
         } else {
          run = 0;
         }
        }
        return false;
       };
       for (let cx = 0; cx < spanX; cx++) {
        const x = bx0 + cx;
        let cnt = 0, inB = false, bRows = 0;
        for (let y = topBeamY0; y <= topBeamY1; y++) {
         const bp = gray[y * W + x] < 178 && isTopBeamPixel(x, y);
         if (bp) bRows++;
         if (bp && !inB) {
          inB = true;
          cnt++;
          if (y < topBeamTopY[cx]) topBeamTopY[cx] = y;
         } else if (!bp) {
          inB = false;
         }
        }
        if (cnt === 1 && bRows >= Math.max(5, Math.round(s5.gap * 0.58))) cnt = 2;
        topBeamCount[cx] = Math.min(2, cnt);
       }
       const botBeamCount = new Uint8Array(spanX);
       const botBeamY0 = Math.min(H - 3, Math.round(s5Bot + s5.gap * 0.55));
       const botBeamY1 = Math.min(H - 2, Math.round(s5Bot + s5.gap * 2.55));
       const minBotRun = Math.max(6, Math.round(s5.gap * 1.15));
       for (let cx = 0; cx < spanX; cx++) {
        const x = bx0 + cx;
        let cnt = 0, inB = false, bRows = 0;
        for (let y = botBeamY0; y <= botBeamY1; y++) {
         if (gray[y * W + x] >= 180) { inB = false; continue; }
         let run = 0, okRun = false;
         for (let dx = -minBotRun; dx <= minBotRun; dx++) {
          const xx = Math.max(0, Math.min(W - 1, x + dx));
          if (Math.min(gray[y * W + xx], gray[Math.max(0, y - 1) * W + xx], gray[Math.min(H - 1, y + 1) * W + xx]) < 180) {
           run++;
           if (run >= minBotRun) { okRun = true; break; }
          } else {
           run = 0;
          }
         }
         if (okRun) {
          bRows++;
          if (!inB) { inB = true; cnt++; }
         } else {
          inB = false;
         }
        }
        if (cnt === 1 && bRows >= Math.max(5, Math.round(s5.gap * 0.56))) cnt = 2;
        botBeamCount[cx] = Math.min(2, cnt);
       }
       const sampleStepClean = (px, st, rejectBeams = true) => {
        const cy = s5Bot - st * halfSp;
        if (cy < 3 || cy >= H - 3) return 0;
        const isOnLine = (st === 0 || st === 2 || st === 4 || st === 6 || st === 8);
        let sum = 0, cnt = 0;
        const rY = s5.gap * 0.30, rX = s5.gap * 0.30;
        for (let dy = -rY; dy <= rY; dy += rY * 0.5) {
         if (isOnLine && Math.abs(dy) <= lineHalfThick) continue;
         const yy = Math.round(cy + dy);
         for (let dx = -rX; dx <= rX; dx += rX * 0.5) {
          const xx = Math.round(px + dx);
          if (rejectBeams && yy >= topBeamY0 && yy <= topBeamY1 && isTopBeamPixel(xx, yy)) continue;
          sum += (255 - sampleBilinearGray(gray, W, H, px + dx, cy + dy)) / 255;
          cnt++;
         }
        }
        return cnt > 0 ? sum / cnt : 0;
       };
       const hasOpenHiHatCircleAbove = (px) => {
        const cx = Math.max(0, Math.min(spanX - 1, Math.round(px - bx0)));
        const ceilingY = topBeamTopY[cx] < 9999
         ? (topBeamTopY[cx] - 2)
         : Math.round(s5.lines[0] - s5.gap * 1.15);
        const searchTop = Math.max(2, ceilingY - Math.round(s5.gap * 1.45));
        const guardX = Math.max(4, Math.round(s5.gap * 0.65));
        const rx = Math.round(px);
        let darkRows = 0;
        for (let y = searchTop; y <= ceilingY; y++) {
         const midDark = Math.min(gray[y * W + Math.max(0, rx - 1)], gray[y * W + rx], gray[y * W + Math.min(W - 1, rx + 1)]) < 182;
         const leftWhite = gray[y * W + Math.max(0, rx - guardX)] > 212;
         const rightWhite = gray[y * W + Math.min(W - 1, rx + guardX)] > 212;
         if (midDark && leftWhite && rightWhite) darkRows++;
        }
        return darkRows >= 2 && darkRows <= Math.max(6, Math.round(s5.gap * 0.95));
       };
       const hasCrashLedgerAt = (px) => {
        const cy = Math.round(s5Bot - 10 * halfSp);
        if (cy < 3 || cy >= H - 3) return false;
        const cxLocal = Math.max(0, Math.min(spanX - 1, Math.round(px - bx0)));
        if (topBeamTopY[cxLocal] < 9999 && Math.abs(cy - topBeamTopY[cxLocal]) <= Math.max(3, s5.gap * 0.55)) return false;
        if (isTopBeamPixel(px, cy)) return false;
        const tickR = Math.max(4, Math.round(s5.gap * 0.68));
        const outerR = Math.max(7, Math.round(s5.gap * 1.25));
        const rx = Math.round(px);
        for (let dy = -1; dy <= 1; dy++) {
         const y = cy + dy;
         if (isTopBeamPixel(rx, y)) continue;
         let leftWing = 0, rightWing = 0;
         for (let dx = -tickR; dx <= -2; dx++) if (gray[y * W + Math.max(0, rx + dx)] < 175) leftWing++;
         for (let dx = 2; dx <= tickR; dx++) if (gray[y * W + Math.min(W - 1, rx + dx)] < 175) rightWing++;
         const outWhite = gray[y * W + Math.max(0, rx - outerR)] > 208 && gray[y * W + Math.min(W - 1, rx + outerR)] > 208;
         if (outWhite && leftWing >= Math.max(2, tickR - 2) && rightWing >= Math.max(2, tickR - 2)) return true;
        }
        return false;
       };
       const colScore = new Float32Array(Math.max(1, spanX));
       for (let cx = 1; cx < spanX - 1; cx++) {
        const x = bx0 + cx;
        let upStem = 0;
        const usY0 = topBeamTopY[cx] < 9999 ? (topBeamTopY[cx] + 2) : Math.max(2, Math.round(s5.lines[0] - s5.gap * 1.8));
        const usY1 = Math.round(s5.lines[1]);
        for (let y = usY0; y <= usY1; y++) {
         const gMin = Math.min(gray[y * W + x], gray[y * W + Math.max(0, x - 1)], gray[y * W + Math.min(W - 1, x + 1)]);
         if (gMin < 194) upStem++;
        }
        const hasUpStem = upStem >= Math.max(2, (usY1 - usY0) * 0.44);
        let dnStem = 0;
        const dsY0 = Math.round(s5.lines[4] + Math.max(3, s5.gap * 0.36));
        const dsY1 = Math.min(H - 2, Math.round(s5.lines[4] + s5.gap * 1.6));
        for (let y = dsY0; y <= dsY1; y++) {
         const gMin = Math.min(gray[y * W + x], gray[y * W + Math.max(0, x - 1)], gray[y * W + Math.min(W - 1, x + 1)]);
         if (gMin < 192) dnStem++;
        }
        const hasDnStem = dnStem >= Math.max(2, (dsY1 - dsY0) * 0.45);
        const cym = Math.max(sampleStepClean(x, 9, true), hasCrashLedgerAt(x) ? 0.55 : 0);
        const snare = sampleStepClean(x, 5, true);
        const kick = sampleStepClean(x, 1, true);
        const toms = Math.max(sampleStepClean(x, 7, true), sampleStepClean(x, 6, true), sampleStepClean(x, 3, true));
        const hasAnyBeamHere = (topBeamCount[cx] >= 1) || (botBeamCount[cx] >= 1);
        const has16thBeamHere = (topBeamCount[cx] >= 2) || (botBeamCount[cx] >= 2);
        let stemInCollar = 0;
        const abY0 = Math.max(2, Math.round(s5.lines[0] - s5.gap * 0.68));
        const abY1 = Math.max(abY0, Math.round(s5.lines[0] - Math.max(2, s5.gap * 0.20)));
        for (let y = abY0; y <= abY1; y++) if (Math.min(gray[y * W + x], gray[y * W + Math.max(0, x - 1)], gray[y * W + Math.min(W - 1, x + 1)]) < 188) stemInCollar++;
        const isClefOrTimeSigBlob = (hasOwnClefHeader && cx < s5.gap * 5.8 && !hasAnyBeamHere && !hasDnStem && stemInCollar === 0);
        const voicePeak = Math.max(cym * 1.15, snare * (has16thBeamHere ? 1.18 : 1.0), kick, toms);
        if (isClefOrTimeSigBlob || (!hasUpStem && !hasDnStem && kick < 0.36 && snare < (has16thBeamHere ? 0.24 : 0.38) && s5.gap < 18)) {
         colScore[cx] = 0;
        } else {
         colScore[cx] = voicePeak + (hasUpStem ? 0.14 : 0) + (hasDnStem ? 0.09 : 0) + (has16thBeamHere ? 0.05 : 0);
        }
       }
       const baseDrumDx = Math.max(5, Math.min(Math.round(s5.gap * 0.72), Math.floor(spanX / 19.2)));
       const tight16thDx = Math.max(4, Math.min(Math.round(s5.gap * 0.56), Math.floor(spanX / 22.5)));
       const candXs = [];
       for (let cx = 2; cx < spanX - 2; cx++) {
        const is16Zone = (topBeamCount[cx] >= 2) || (botBeamCount[cx] >= 2);
        const isBeamed = topBeamCount[cx] >= 1 || botBeamCount[cx] >= 1;
        const minPeak = is16Zone ? 0.25 : (isBeamed ? 0.28 : 0.35);
        if (colScore[cx] >= minPeak && colScore[cx] >= colScore[cx - 1] && colScore[cx] >= colScore[cx + 1]) {
         const x = bx0 + cx;
         const reqDx = is16Zone ? tight16thDx : baseDrumDx;
         if (!candXs.length || x - candXs[candXs.length - 1] >= reqDx) candXs.push(x);
         else if (colScore[cx] > colScore[candXs[candXs.length - 1] - bx0]) candXs[candXs.length - 1] = x;
        }
       }
       const isGhostSnareAt = (px, dSnareVal, is16thCol) => {
        if (dSnareVal < 0.21) return false;
        const cy = s5Bot - 5 * halfSp;
        const parenDx = Math.max(4, Math.round(s5.gap * 0.58));
        const lParen = (255 - sampleBilinearGray(gray, W, H, px - parenDx, cy)) / 255;
        const rParen = (255 - sampleBilinearGray(gray, W, H, px + parenDx, cy)) / 255;
        const hasParens = lParen >= 0.22 && rParen >= 0.22 && dSnareVal < 0.44;
        if (hasParens) return true;
        return Boolean(is16thCol && dSnareVal >= 0.21 && dSnareVal < 0.34);
       };
       if (candXs.length >= 1) {
        const effStart = (candXs[0] - bx0 <= s5.gap * 3.6) ? candXs[0] : bx0;
        const lastX = candXs[candXs.length - 1];
        const lastCx = Math.max(0, Math.min(spanX - 1, lastX - bx0));
        const lastTailBeats = (topBeamCount[lastCx] >= 2 || botBeamCount[lastCx] >= 2) ? 0.25 : 0.5;
        const calibratedFullBarSpan = (candXs.length >= 5 && (bx1 - lastX) < spanX * 0.22)
         ? ((lastX - effStart) / ((beatsPerBar - lastTailBeats) / beatsPerBar))
         : Math.max(16, bx1 - effStart);
        const drumEvs = [];
        const usedSlots = new Set();
        candXs.forEach((px) => {
         const voices = [];
         const drumNotes = [];
         const isCrash = hasCrashLedgerAt(px);
         const dHH    = sampleStepClean(px, 9, true);
         const dRide  = sampleStepClean(px, 8, true);
         const dTom1  = sampleStepClean(px, 7, true);
         const dTom2  = sampleStepClean(px, 6, true);
         const dSnare = sampleStepClean(px, 5, true);
         const dTom3  = sampleStepClean(px, 3, true);
         const dKick  = Math.max(sampleStepClean(px, 1, true), sampleStepClean(px, 0, true) * 0.82);
         if (isCrash) {
          voices.push('crash');
          drumNotes.push({ str: 1, fret: 0, isDead: true, drumRole: 'crash', step: 10 });
         } else if (dHH >= (topBeamCount[Math.max(0, Math.min(spanX - 1, Math.round(px - bx0)))] >= 1 ? 0.145 : 0.20)) {
          const openRing = hasOpenHiHatCircleAbove(px);
          const role = openRing ? 'hihat_open' : 'hihat';
          voices.push(role);
          drumNotes.push({ str: 2, fret: openRing ? 1 : 0, isDead: !openRing, drumRole: role, step: 9 });
         } else if (dRide >= 0.42 && dTom1 < 0.38) {
          voices.push('ride');
          drumNotes.push({ str: 3, fret: 0, isDead: true, drumRole: 'ride', step: 8 });
         }
         const cxHere = Math.max(0, Math.min(spanX - 1, Math.round(px - bx0)));
         const is16Col = (topBeamCount[cxHere] >= 2) || (botBeamCount[cxHere] >= 2);
         const snareFloor = is16Col ? 0.215 : 0.34;
         if (dSnare >= snareFloor && dSnare >= dTom2 * 0.82) {
          const ghostTap = isGhostSnareAt(px, dSnare, is16Col);
          const sRole = ghostTap ? 'snare_ghost' : 'snare';
          voices.push(sRole);
          drumNotes.push({ str: 5, fret: 1, isDead: false, drumRole: sRole, ghost: ghostTap, step: 5 });
         } else if (dTom1 >= (is16Col ? 0.32 : 0.38) && dTom1 >= dTom2) {
          voices.push('tom1');
          drumNotes.push({ str: 4, fret: 3, isDead: false, drumRole: 'tom1', step: 7 });
         } else if (dTom2 >= 0.40) {
          voices.push('tom2');
          drumNotes.push({ str: 4, fret: 2, isDead: false, drumRole: 'tom2', step: 6 });
         }
         if (dTom3 >= 0.40 && dTom3 > dKick * 0.92 && dKick < 0.44) {
          voices.push('tom3');
          drumNotes.push({ str: 4, fret: 1, isDead: false, drumRole: 'tom3', step: 3 });
         }
         if (dKick >= 0.35) {
          voices.push('kick');
          drumNotes.push({ str: 6, fret: 0, isDead: false, drumRole: 'kick', step: 1 });
         }
         if (!drumNotes.length) return;
         const rel = Math.max(0, Math.min(0.96, (px - effStart) / Math.max(16, calibratedFullBarSpan)));
         let slot16 = Math.min(15, Math.max(0, Math.round(rel * (beatsPerBar * 4))));
         while (usedSlots.has(slot16) && slot16 < beatsPerBar * 4 - 1) slot16++;
         if (usedSlots.has(slot16)) return;
         usedSlots.add(slot16);
         drumEvs.push({
          beat: +(slot16 * 0.25).toFixed(2),
          dur: 0.5,
          normX: +(px / W).toFixed(5),
          isRestEvent: false,
          drumVoices: voices,
          notes: drumNotes,
          staff5Pitches: []
         });
        });
        if (drumEvs.length) {
         drumEvs.sort((a, z) => a.beat - z.beat);
         m.leadingRestBeats = drumEvs[0].beat > 0 ? drumEvs[0].beat : 0;
         for (let i = 0; i < drumEvs.length; i++) {
          const nextBeat = i + 1 < drumEvs.length ? drumEvs[i + 1].beat : beatsPerBar;
          drumEvs[i].dur = +Math.max(0.25, nextBeat - drumEvs[i].beat).toFixed(2);
         }
         m.events = drumEvs;
         m.verifyStatus = 'pass1_exact';
        }
       }
      });
     }
     let exactBars = 0, pickupBars = 0, pass2Bars = 0;
     measures.forEach((m, mIdx) => {
      const targetB = m.effectiveBeats || beatsPerBar;
      let curSum = +((m.leadingRestBeats || 0) + (m.events || []).reduce((a, e) => a + (e.dur || 0), 0)).toFixed(3);
      if (!m.multiRestBars && m.events && m.events.length > 0 && Math.abs(curSum - targetB) > 0.04) {
       const bx0 = Math.round((m.origBox ? m.origBox.x0 : 0.1) * W);
       const bx1 = Math.round((m.origBox ? m.origBox.x1 : 0.9) * W);
       const leadR = m.leadingRestBeats || 0;
       if (leadR > 0 && Math.abs((curSum - leadR) - targetB) <= 0.04) {
        m.leadingRestBeats = 0;
        curSum = +(curSum - leadR).toFixed(3);
       } else {
        const rawIt = m.events.map(e => ({
         ...e,
         xc: (e.normX || 0.5) * W,
         rawDur: snapToMusicalDuration(e.dur || 0.5),
         beamCount: (e.dur || 0.5) <= 0.3 ? 2 : ((e.dur || 0.5) <= 0.6 ? 1 : 0),
         groupKey: -1
        }));
        const solved = solveMeasureTwoLayerConservation(rawIt, bx0, bx1, beatsPerBar, {
         targetBeats: targetB,
         allowPickup: mIdx === 0 || mIdx === measures.length - 1
        });
        m.leadingRestBeats = 0;
        m.effectiveBeats = solved.targetBeats;
        m.verifyStatus = solved.verifyStatus;
        m.events = solved.events.map(({ xc, rawDur, beamCount, groupKey, dotted, ...rest }) => rest);
        curSum = solved.beatSum;
       }
      }
      m.beatSum = curSum;
      m.effectiveBeats = targetB;
      if (m.verifyStatus === 'pickup_exact') pickupBars++;
      else if (m.verifyStatus === 'pass2_repaired') pass2Bars++;
      else if (Math.abs(curSum - targetB) <= 0.05) exactBars++;
     });
     const crossCheck = verifyAndInferTuningCrossStaff(measures, header.tuningKey, header.capo);
     return {
      zones,
      header,
      notationKind,
      staffKindLabel,
      beatsPerBar,
      beatUnit,
      keySharps,
      chordBoxCount,
      systemsCount: systems.length || debugOverlays.length || 1,
      beatVerifySummary: {
       totalBars: measures.length,
       conservedBars: measures.filter(m => Math.abs((m.beatSum || beatsPerBar) - (m.effectiveBeats || beatsPerBar)) <= 0.05).length,
       pickupBars,
       pass2RepairedBars: pass2Bars
      },
      measures,
      debugOverlays,
      crossCheck
     };
    }
    function scanNativeSystemStrips(image, systems, workWidth, toPageY, readMeter) {
     const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
     const scale = width / workWidth;
     const strip = document.createElement('canvas');
     const ctx = strip.getContext('2d', {willReadFrequently:true});
     const result = {};
     try {
      for (const [index, sys] of systems.entries()) {
       const staff = sys.tab6 || sys.staff5;
       if (sys.staff5 && (!readMeter || index !== 0)) continue;
       const expected = staff.lines.map(y => Math.round(toPageY(y) * height));
       const gap = (expected.at(-1) - expected[0]) / (expected.length - 1);
       if (gap < 4) continue;
       const y0 = Math.max(0, Math.floor(expected[0] - gap * (sys.staff5 ? 2 : 5)));
       const y1 = Math.min(height, Math.ceil(expected.at(-1) + gap * (sys.staff5 ? 3 : 6)));
       strip.width = width; strip.height = y1 - y0;
       ctx.drawImage(image, 0, y0, width, strip.height, 0, 0, width, strip.height);
       const {data} = ctx.getImageData(0, 0, width, strip.height);
       const ink = (x, y) => {
        if (x < 0 || x >= width || y < 0 || y >= strip.height) return false;
        const i = (y * width + x) * 4;
        return data[i + 3] > 100 && data[i] < 206 && data[i + 1] < 206 && data[i + 2] < 206;
       };
       const rowInk = Array.from({length:strip.height},(_,y)=>{
        let count=0;
        for(let x=Math.round(width*.09);x<width*.91;x+=2) count+=ink(x,y);
        return count;
       });
       let lines = expected.map(y => y-y0), bestScore=0;
       for(let dy= -Math.round(gap*(sys.staff5?.35:4.5));dy<=gap*(sys.staff5?.35:4.5);dy++) {
        const peaks=expected.map(y=>{
         const center=y-y0+dy;
         let best=center;
         for(let yy=center-Math.round(gap*.29);yy<=center+gap*.29;yy++) if((rowInk[yy]||0)>(rowInk[best]||0)) best=yy;
         return best;
        });
        if(peaks.some((y,i)=>i && (y-peaks[i-1]<gap*.65 || y-peaks[i-1]>gap*1.45))) continue;
        const score=Math.min(...peaks.map(y=>rowInk[y]||0)) - Math.abs(dy)*.12;
        if(score>bestScore){bestScore=score;lines=peaks;}
       }
       const top = lines[0], bottom = lines.at(-1);
       const left = Math.round(sys.xLeft * scale), right = Math.round(sys.xRight * scale);
       const vertical = [];
       for (let x = 0; x < width; x++) {
        let solid = 0;
        for (let y = top; y <= bottom; y++) solid += ink(x, y);
        if (solid >= (bottom - top + 1) * .86) vertical.push(x);
       }
       const cuts = [];
       for (let i = 0; i < vertical.length;) {
        const start = vertical[i++];
        let end = start;
        while (vertical[i] <= end + Math.max(1, gap * .20)) end = vertical[i++];
        if (end - start > gap * 1.2) continue;
        const x = Math.round((start + end) / 2);
        const over = Math.round(gap * .65);
        let outside = 0;
        for (let n = 2; n <= over; n++) outside += ink(x, top - n) + ink(x, bottom + n);
        if (outside <= over * .55) cuts.push(x);
       }
       if (sys.tab6 && !sys.staff5) {
        const spans = lines.map(y => {
         const xs = [];
         for (let x = Math.round(width * .035); x < width * .98; x++) if (ink(x, y)) xs.push(x);
         return [xs[0], xs.at(-1)];
        });
        const starts = spans.map(r => r[0]).sort((a,b) => a-b);
        const ends = spans.map(r => r[1]).sort((a,b) => a-b);
        const begin = starts[2], end = ends[2];
        if (end - begin < width * .59 || Math.abs(begin - left) > width * .14 || end < right - gap) continue;
        const interior = cuts.filter(x => x > begin + gap * 8 && x < end - gap * 6);
        if (interior.length < 2 || interior.some((x,i) => i && x - interior[i-1] < gap * 6)) continue;
        // Extend only shortened staves whose six strings agree on the full width.
        if (end < right + width * .08 || starts[4] - starts[1] > gap * 2 || ends[4] - ends[1] > gap * 2) continue;
        sys.xLeft = staff.xLeft = Math.round(begin / scale);
        sys.xRight = staff.xRight = Math.round(end / scale);
        staff.lines = lines.map(y=>Math.round(staff.lines[0]+(y+y0-expected[0])/scale));
        staff.gap = (staff.lines.at(-1)-staff.lines[0])/(staff.lines.length-1);
        sys.nativeCuts = [sys.xLeft, ...interior.map(x => Math.round(x / scale)), sys.xRight];
       } else if (readMeter && sys.kind === 'staff5_only') {
        const digitInk = (x,y) => lines.some(line=>Math.abs(line-y)<=1) ? ink(x,y-2)&&ink(x,y+2) : ink(x,y);
        const glyph = (x0,x1,y0,y1) => {
         let a=x1,b=x0,c=y1,d=y0;
         for (let y=y0;y<y1;y++) for (let x=x0;x<x1;x++) if (digitInk(x,y)) {a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);d=Math.max(d,y);}
         const w=b-a+1,h=d-c+1;
         if (w < gap*.65 || h < gap || w > gap*2.05) return null;
         const pixels=new Float32Array(w*h);
         for(let y=0;y<h;y++) for(let x=0;x<w;x++) pixels[y*w+x]=digitInk(x+a,y+c);
         return classifyTabSymbolJS(pixels,w,h,false);
        };
        const mid = lines[2];
        let start = -1;
        for (let x = Math.round(left + gap * 3); x < Math.min(right, left + gap * 13); x++) {
         let mass = 0;
         for (let y = top; y <= bottom; y++) if (lines.every(line => Math.abs(line-y)>1)) mass += ink(x,y);
         if (mass >= gap*.48) {if (start < 0) start = x; continue;}
         if (start < 0) continue;
         const begin = start; start = -1;
         if(x-begin<gap*.65 || x-begin>gap*2.05) continue;
         const a = glyph(begin,x,top,mid), b = glyph(begin,x,mid+1,bottom+1);
         const openUpperBowl = Array.from({length: Math.round(gap*.32)}, (_, i) => top + Math.round(gap*.67) + i).some(y => {
          let leftInk=0,rightInk=0;
          for(let dx=0;dx<(x-begin)*.33;dx++) {leftInk+=digitInk(begin+dx,y);rightInk+=digitInk(x-1-dx,y);}
          return leftInk>=gap*.32 && rightInk===0;
         });
         if (b?.digit !== 8 || (a?.digit !== 6 && !(a?.digit === 8 && openUpperBowl))) continue;
         result.meter = {beats:6,unit:8};
         result.keySharps = detectKeySignatureSharpsV7(Float32Array.from({length:width*strip.height},(_,i)=>ink(i%width,Math.floor(i/width))?0:255), width, strip.height, {...staff,lines,gap,xLeft:left});
         const firstCut=cuts.find(line=>line>x+gap*4 && line<x+gap*10 &&
          Array.from({length:bottom-top+1},(_,dy)=>ink(line,top+dy)).filter(Boolean).length>=(bottom-top+1)*.97);
         if (!firstCut) break;
         const notes = [];
         for (let cx = x+Math.round(gap*.7); cx < firstCut-gap*.4; cx++) {
          let stepAt = -1, strongest = .95;
          for (let step = 0; step <= 10; step++) {
           const cy = Math.round(bottom - step*gap/2);
           let count=0,total=0, minRow=Infinity;
           for (let dy=-Math.round(gap*.25);dy<=Math.round(gap*.25);dy++) {
            let row=0;
            for(let dx=-Math.round(gap*.40);dx<=Math.round(gap*.40);dx++) {row+=ink(cx+dx,cy+dy);total++;}
            count+=row; minRow=Math.min(minRow,row);
           }
           if(minRow >= gap*.40 && count/total > strongest) {strongest=count/total;stepAt=step;}
          }
          if(stepAt<0)continue;
          const prev=notes.at(-1);
          const midi=64+Math.floor(stepAt/7)*12+[0,1,3,5,7,8,10][stepAt%7]+([1,5].slice(0,result.keySharps).includes(stepAt%7)?1:0);
          const note={midi,x:cx/scale,strength:strongest};
          if(prev && cx-prev.x*scale<gap*1.3) {if(strongest>prev.strength) notes[notes.length-1]=note;}
          else notes.push(note);
         }
         // A short pair of filled notes joined by a single beam is an eighth-note pickup.
         if(notes.length===2) {
          let beam=0;
          for(let cx=Math.round(notes[0].x*scale);cx<=notes[1].x*scale;cx++) {
           for(let y=bottom-Math.round(gap*.25);y<=bottom+Math.round(gap*.9);y++) if(ink(cx,y)&&Math.abs(y-bottom)>1){beam++;break;}
          }
          if(beam>=(notes[1].x-notes[0].x)*scale*.6) sys.nativePickup={end:firstCut/scale,notes};
         }
         break;
        }
       }
      }
     } finally {strip.width=0;strip.height=0;}
     return result;
    }
    function runUniversalJsOmrOnCanvas(canvas, pageIdx = 0, startBar = 1, startRow = 0, inheritedMeter = null) {
     const W = canvas.width, H = canvas.height;
     const rgba = canvas.getContext('2d').getImageData(0, 0, W, H).data;
     const gray = new Float32Array(W * H);
     const colorDiff = new Float32Array(W * H);
     const redChan = new Float32Array(W * H);
     for (let i = 0; i < W * H; i++) {
      const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
      gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
      colorDiff[i] = Math.max(Math.abs(r - g), Math.abs(b - r), Math.abs(b - g));
      redChan[i] = r;
     }
     let dark=0;
     for(let i=0;i<gray.length;i++) if(gray[i]<190)dark++;
     if(dark<Math.max(8,W*H*.0001)) throw Error(`第 ${pageIdx+1} 页未检测到谱面，请检查图片或 PDF`);
     const scan=scanPrintedScore(gray, colorDiff, W, H, pageIdx, startBar, startRow, redChan, canvas.drumRows || [], false, canvas.detailImage, inheritedMeter, canvas.drumSource);
     if(scan.notationKind==='coupled_5_6' && canvas.detailImage) refinePrintedTab(scan,canvas.detailImage);
     if(scan.notationKind==='drum_5' && canvas.detailImage && scan.beatsPerBar===4 && scan.beatUnit===4) refineRegularDrumGroove(scan,canvas.detailImage);
     return scan;
    }

    // Read hairline bar boundaries before resizing the recognition image.
    function findDrumBarRows(canvas){
     const w=canvas.width,h=canvas.height,px=canvas.getContext('2d').getImageData(0,0,w,h).data;
     const g=new Uint8Array(w*h),rows=[];
     for(let y=0;y<h;y++){
      let count=0;for(let x=0;x<w;x++){const k=y*w+x,i=4*k;g[k]=(.299*px[i]+.587*px[i+1]+.114*px[i+2]);if(g[k]<190)count++;}
      if(count>.29*w)rows.push(y);
     }
     const lines=[];
     for(let i=0;i<rows.length;){let start=rows[i++],end=start;while(rows[i]===end+1)end=rows[i++];if(end-start+1<w*.01)lines.push((start+end)>>1);}
     const result=[];
     for(let i=0;i+4<lines.length;i++){
      const l=lines.slice(i,i+5),a=l[0],b=l[4],gap=(b-a)/4;
      if(gap<w*.002||gap>w*.04||l.slice(1).some((v,k)=>Math.abs(v-l[k]-gap)>Math.max(1.5,.22*gap)))continue;
      i+=4;const spans=[];let left=-1,right=-1;
      for(let x=0;x<w;x++)if(l.reduce((n,y)=>n+(g[y*w+x]<190),0)>=3){if(left<0||x-right>gap*2.25){if(right-left>w*.19)spans.push([left,right]);left=x;}right=x;}
      if(right-left>w*.19)spans.push([left,right]);if(spans.length!==1)continue;
      [left,right]=spans[0];const cuts=[],sx=Math.floor(gap*.65);let begin=-1;
      for(let x=left;x<=right;x++){
       let inner=0,up=0,down=0;for(let y=a+1;y<b;y++)inner+=g[y*w+x]<200;
       for(let j=2;j<=sx;j++){up+=g[(a-j)*w+x]<190;down+=g[(b+j)*w+x]<190;}
       if(inner>(b-a-1)*.91&&Math.max(up,down)<=Math.max(1,sx-1)*.46){if(begin<0)begin=x;}
       else if(begin>=0){const mid=(x+begin)>>1;if(mid-left>gap*6&&right-mid>gap*2&&(!cuts.length||mid-cuts.at(-1)>gap*4))cuts.push(mid);begin=-1;}
      }
      // Printed multirest count sits just above the top line, over the first bar.
      const center=(left+(cuts[0]||right))/2, digits=[];
      const y0=Math.max(0,Math.floor(a-3.4*gap)), y1=Math.max(y0,Math.floor(a-gap*.23));
      let x0=-1,top=y1,bottom=y0;
      for(let x=Math.max(left,Math.floor(center-6*gap));x<=Math.min(right,center+6*gap);x++){
       let ink=0;for(let y=y0;y<=y1;y++)if(g[y*w+x]<165){ink++;top=Math.min(top,y);bottom=Math.max(bottom,y);}
       if(ink){if(x0<0)x0=x;continue;}if(x0<0)continue;
       const dw=x-x0,dh=bottom-top+1;
       if(dw>=2&&dh>gap*.8&&dh<gap*3.5&&dw<gap*2.2){
        const patch=new Float32Array(dw*dh);for(let yy=0;yy<dh;yy++)for(let xx=0;xx<dw;xx++)patch[yy*dw+xx]=1-g[(top+yy)*w+x0+xx]/255;
        let spine=0;for(let xx=0;xx<dw;xx++){let mass=0;for(let yy=1;yy<dh-1;yy++)mass+=patch[yy*dw+xx]>.35;spine=Math.max(spine,mass);}
        const one=dw<dh*.72 && spine>=(dh-2)*.90;
        const d=one?{digit:1,conf:.95}:classifyTabSymbolJS(patch,dw,dh,false);if(d&&d.conf>.67)digits.push(d.digit);
       }
       x0=-1;top=y1;bottom=y0;
      }
      result.push({y:a/h,cuts:cuts.map(x=>x/w),restCount:digits.length<=2?Number(digits.join('')):0});
     }
     return result;
    }
