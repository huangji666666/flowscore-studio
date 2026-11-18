    // PATH 2 ENGINE: ULTRA-HD PDF/JPG ADAPTIVE TRANSPARENT MATTE EXTRACTOR
    const transparentMatteCache = new Map();
    function getOrBuildTransparentScoreMatte(scoreId, pageIdx, srcImg, inkColorMode, cleanStrength) {
     const strength = Math.round(cleanStrength || 42);
     const eraseStamps = state.eraseColorStamps !== false ? 1 : 0;
     const cm = state.cropMargins || { top: 0, bottom: 0, left: 0, right: 0 };
     const scoreObj = getActiveScore();
     const autoTopN = (scoreObj && scoreObj.zones && scoreObj.zones.headerTopNorm) ? scoreObj.zones.headerTopNorm : 0;
     const autoBotN = (scoreObj && scoreObj.zones && scoreObj.zones.scoreBotNorm) ? Math.min(0.995, scoreObj.zones.scoreBotNorm + 0.085) : 1;
     const cacheKey = `${scoreId}_p${pageIdx}_${inkColorMode}_s${strength}_e${eraseStamps}_c${cm.top}_${cm.bottom}_${cm.left}_${cm.right}`;
     if (transparentMatteCache.has(cacheKey)) {
      return transparentMatteCache.get(cacheKey);
     }
     if (transparentMatteCache.size >= 6) {
      const oldestKey = transparentMatteCache.keys().next().value;
      const oldCnv = transparentMatteCache.get(oldestKey);
      if (oldCnv) { oldCnv.width = 0; oldCnv.height = 0; }
      transparentMatteCache.delete(oldestKey);
     }
     const w = srcImg.naturalWidth || srcImg.width || 1000;
     const h = srcImg.naturalHeight || srcImg.height || 700;
     const outCnv = document.createElement('canvas');
     outCnv.width = w;
     outCnv.height = h;
     const ctx = outCnv.getContext('2d', { willReadFrequently: true });
     ctx.drawImage(srcImg, 0, 0, w, h);
     const imgData = ctx.getImageData(0, 0, w, h);
     const d = imgData.data;
     const totalPx = w * h;
     const yCutTop = Math.round(h * Math.max(autoTopN > 0.04 ? autoTopN - 0.008 : 0, (cm.top || 0) / 100));
     const yCutBot = Math.round(h * Math.min(autoBotN < 0.94 ? autoBotN : 1.0, 1.0 - (cm.bottom || 0) / 100));
     const xCutLeft = Math.round(w * ((cm.left || 0) / 100));
     const xCutRight = Math.round(w * (1.0 - (cm.right || 0) / 100));
     const hist = new Uint32Array(256);
     const step = Math.max(1, Math.floor(totalPx / 24000));
     let sampleCnt = 0;
     for (let y = yCutTop; y < yCutBot; y += Math.max(1, Math.round(Math.sqrt(step)))) {
      for (let x = xCutLeft; x < xCutRight; x += Math.max(1, Math.round(Math.sqrt(step)))) {
       const off = (y * w + x) * 4;
       if (d[off + 3] < 20) continue;
       const lum = (d[off] * 77 + d[off + 1] * 150 + d[off + 2] * 29) >> 8;
       hist[lum]++;
       sampleCnt++;
      }
     }
     let acc = 0, paperLum = 242;
     const targetRank = sampleCnt * 0.82;
     for (let l = 255; l >= 120; l--) {
      acc += hist[l];
      if (acc >= sampleCnt - targetRank) { paperLum = l; break; }
     }
     paperLum = Math.max(185, paperLum);
     const bgCut = Math.max(115, paperLum - (12 + strength * 0.62));
     const inkSolid = Math.max(35, bgCut - Math.max(28, 78 - strength * 0.42));
     const span = Math.max(14, bgCut - inkSolid);
     const useWhiteInk = inkColorMode === 'white';
     const isHexInk = typeof inkColorMode === 'string' && /^#[0-9a-fA-F]{6}$/.test(inkColorMode);
     const hexR = isHexInk ? parseInt(inkColorMode.slice(1, 3), 16) : 255;
     const hexG = isHexInk ? parseInt(inkColorMode.slice(3, 5), 16) : 255;
     const hexB = isHexInk ? parseInt(inkColorMode.slice(5, 7), 16) : 255;
     for (let y = 0; y < h; y++) {
      const rowOut = y < yCutTop || y >= yCutBot;
      for (let x = 0; x < w; x++) {
       const p = (y * w + x) * 4;
       if (rowOut || x < xCutLeft || x >= xCutRight) {
        d[p + 3] = 0;
        continue;
       }
       const origA = d[p + 3];
       if (origA < 8) { d[p + 3] = 0; continue; }
       const r = d[p], g = d[p + 1], b = d[p + 2];
       let lum = (r * 77 + g * 150 + b * 29) >> 8;
       if (eraseStamps) {
        const cDiff = Math.max(Math.abs(r - g), Math.abs(r - b), Math.abs(g - b));
        if (cDiff > 22 && r > lum + 14) {
         lum = Math.min(255, r);
        }
       }
       if (lum >= bgCut) {
        d[p + 3] = 0;
       } else {
        let norm = (bgCut - lum) / span;
        if (norm > 1) norm = 1;
        const sharpA = norm >= 1 ? 255 : Math.round(Math.pow(norm, 0.85) * 255);
        const finalA = Math.min(origA, sharpA);
        if (isHexInk) {
         d[p] = hexR; d[p + 1] = hexG; d[p + 2] = hexB;
        } else if (useWhiteInk) {
         d[p] = 255; d[p + 1] = 255; d[p + 2] = 255;
        } else {
         const darken = 0.55 * (1 - norm);
         d[p]     = Math.round(r * darken);
         d[p + 1] = Math.round(g * darken);
         d[p + 2] = Math.round(b * darken);
        }
        d[p + 3] = finalA;
       }
      }
     }
     ctx.putImageData(imgData, 0, 0);
     transparentMatteCache.set(cacheKey, outCnv);
     return outCnv;
    }
    function hexToRgbaStr(hex, alpha) {
     if (!hex || typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return `rgba(0, 113, 227, ${alpha})`;
     const r = parseInt(hex.slice(1, 3), 16);
     const g = parseInt(hex.slice(3, 5), 16);
     const b = parseInt(hex.slice(5, 7), 16);
     return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    function drawOriginalScoreWithLivePointer(c, cw, ch, score, barIdx, beatInBar, isCountIn, allowSmoothCam, matteOpts = null) {
     const imgs = loadedPageImagesMap.get(score.id) || [];
     const mode = (matteOpts && matteOpts.mode) || 'opaque'; // 'opaque' | 'alpha-dark' | 'alpha-white' | 'alpha-hex' | 'screen-black'
     const customInkHex = matteOpts && matteOpts.inkHex ? matteOpts.inkHex : null;
     const customAccHex = (matteOpts && matteOpts.accentHex) ? matteOpts.accentHex : null;
     const zoomMul = (matteOpts && matteOpts.zoomMul) ? Math.max(0.5, Math.min(3.6, matteOpts.zoomMul)) : 1.0;
     const flags = (matteOpts && matteOpts.showFlags) || state._activeOverlayFlags || null;
     const showBarNum = flags ? Boolean(flags.barNum) : true;
     const showPlayhead = flags ? Boolean(flags.playhead) : true;
     const showSongTitle = flags ? Boolean(flags.songTitle) : false;
     const showTempoTime = flags ? Boolean(flags.tempoTime) : false;
     const isTransparentBg = mode === 'alpha-dark' || mode === 'alpha-white' || mode === 'alpha-hex';
     const isWhiteInk = mode === 'alpha-white' || mode === 'screen-black';
     c.save();
     c.clearRect(0, 0, cw, ch);
     if (mode === 'screen-black') {
      c.fillStyle = '#000000';
      c.fillRect(0, 0, cw, ch);
     } else if (!isTransparentBg) {
      c.fillStyle = '#FFFFFF';
      c.fillRect(0, 0, cw, ch);
     }
     if (!imgs.length) {
      c.fillStyle = '#86868B';
      c.font = '500 13px Inter, "Noto Sans SC", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('导入您的曲谱图片或 PDF 后，此处将实时显示五六线连谱原图与同步滑动指针', cw * 0.5, ch * 0.5);
      c.restore();
      return null;
     }
     const m = score.measures[barIdx] || score.measures[0];
     const box = m.origBox || { pageIdx: 0, x0: 0.06, x1: 0.94, innerX0: 0.08, sysY0: 0.20, sysY1: 0.55 };
     const pageIdx = Math.min(imgs.length - 1, box.pageIdx || 0);
     const img = imgs[pageIdx];
     const iw = img.naturalWidth || img.width || 1000;
     const ih = img.naturalHeight || img.height || 700;
     let drawX = 0, drawY = 0, drawW = cw, drawH = ch;
     const pageMeasures = score.measures.filter(x => x.origBox && (x.origBox.pageIdx || 0) === pageIdx);
     const distinctRows = [...new Set(pageMeasures.map(x => x.row || 0))].sort((a, b) => a - b);
     let activeRowNum = m.row || 0;
     let effM = m;
     if (typeof state.origLockedRowIndex === 'number' && state.origLockedRowIndex >= 0 && distinctRows.length > 0) {
      activeRowNum = distinctRows[Math.min(distinctRows.length - 1, state.origLockedRowIndex)];
      const lockedFirstM = pageMeasures.find(x => (x.row || 0) === activeRowNum);
      if (lockedFirstM) effM = lockedFirstM;
     }
     const effBox = effM.origBox || box;
     const sameRowBars = pageMeasures.filter(x => (x.row || 0) === activeRowNum);
     let rowClipRect = null;
     const topHeaderReserve = (showSongTitle || showTempoTime) ? Math.min(28, ch * 0.18) : 0;
     const availCh = Math.max(40, ch - topHeaderReserve);
     if (state.origZoomMode === 'rowlock' && sameRowBars.length > 0) {
      const padT = ((state.rowPadOffsets && state.rowPadOffsets.top !== undefined) ? state.rowPadOffsets.top : 3) * 0.0068;
      const padB = ((state.rowPadOffsets && state.rowPadOffsets.bottom !== undefined) ? state.rowPadOffsets.bottom : 3) * 0.0068;
      const shiftN = (state.rowShiftY || 0) * 0.0045;
      let rX0 = Math.max((state.cropMargins && state.cropMargins.left ? state.cropMargins.left / 100 : 0), Math.min(...sameRowBars.map(x => x.origBox.x0)) - 0.018);
      let rX1 = Math.min(1 - (state.cropMargins && state.cropMargins.right ? state.cropMargins.right / 100 : 0), Math.max(...sameRowBars.map(x => x.origBox.x1)) + 0.018);
      let rY0 = Math.max(0, Math.min(...sameRowBars.map(x => x.origBox.sysY0)) - padT + shiftN);
      let rY1 = Math.min(1, Math.max(...sameRowBars.map(x => x.origBox.sysY1)) + padB + shiftN);
      if (state.origIsolateSingleRow !== false) {
       const rPos = distinctRows.indexOf(activeRowNum);
       if (rPos === 0 && score.zones && score.zones.headerBotNorm > 0.04 && score.zones.headerBotNorm < Math.min(...sameRowBars.map(x => x.origBox.sysY0)) && (state.rowPadOffsets ? state.rowPadOffsets.top : 3) <= 9) {
        rY0 = Math.max(rY0, score.zones.headerBotNorm + 0.003 + shiftN);
       }
       if (rPos > 0) {
        const prevBars = pageMeasures.filter(x => (x.row || 0) === distinctRows[rPos - 1]);
        if (prevBars.length) {
         const prevBot = Math.max(...prevBars.map(x => x.origBox.sysY1));
         rY0 = Math.max(rY0, prevBot + 0.004 + Math.min(0, shiftN));
        }
       }
       if (rPos >= 0 && rPos + 1 < distinctRows.length) {
        const nextBars = pageMeasures.filter(x => (x.row || 0) === distinctRows[rPos + 1]);
        if (nextBars.length) {
         const nextTop = Math.min(...nextBars.map(x => x.origBox.sysY0));
         rY1 = Math.min(rY1, nextTop - 0.004 + Math.max(0, shiftN));
        }
       }
       if (rY1 <= rY0 + 0.03) rY1 = Math.min(1, rY0 + 0.08);
      }
      const bandPxW = Math.max(80, (rX1 - rX0) * iw);
      const bandPxH = Math.max(36, (rY1 - rY0) * ih);
      const scaleFitBoth = Math.min((cw - 12) / bandPxW, (availCh - 8) / bandPxH);
      const scaleFillW = (cw - 12) / bandPxW;
      const baseScale = (bandPxH * scaleFillW <= availCh * 0.96) ? scaleFillW : scaleFitBoth;
      const chosenScale = baseScale * zoomMul;
      drawW = iw * chosenScale;
      drawH = ih * chosenScale;
      const rowScreenW = bandPxW * chosenScale;
      if (rowScreenW <= cw - 8) {
       drawX = (cw - rowScreenW) * 0.5 - rX0 * drawW;
      } else {
       const ptrNormNow = computeExactPointerNormX(effM, isCountIn ? 0 : beatInBar, score.beatsPerBar);
       let idealX = cw * 0.42 - ptrNormNow * drawW;
       const minX = cw - 6 - rX1 * drawW;
       const maxX = 6 - rX0 * drawW;
       drawX = Math.max(minX, Math.min(maxX, idealX));
      }
      const sysCenterNormY = (rY0 + rY1) * 0.5;
      let idealY = topHeaderReserve + availCh * 0.50 - sysCenterNormY * drawH;
      if (!allowSmoothCam || state.origSmoothedCamY === null || Math.abs(idealY - state.origSmoothedCamY) > drawH * 0.45) {
       state.origSmoothedCamY = idealY;
      } else {
       state.origSmoothedCamY += (idealY - state.origSmoothedCamY) * 0.24;
      }
      drawY = state.origSmoothedCamY;
      if (state.origIsolateSingleRow !== false) {
       const cx0 = Math.max(0, drawX + rX0 * drawW);
       const cx1 = Math.min(cw, drawX + rX1 * drawW);
       const cy0 = Math.max(topHeaderReserve, drawY + rY0 * drawH);
       const cy1 = Math.min(ch, drawY + rY1 * drawH);
       rowClipRect = { x: cx0, y: cy0, w: Math.max(1, cx1 - cx0), h: Math.max(1, cy1 - cy0) };
      }
     } else {
      const fit = Math.min((cw - 16) / iw, (availCh - 12) / ih) * zoomMul;
      drawW = iw * fit;
      drawH = ih * fit;
      drawX = (cw - drawW) * 0.5;
      drawY = topHeaderReserve + (availCh - drawH) * 0.5;
     }
     const matteColorArg = customInkHex ? customInkHex : (isWhiteInk ? 'white' : 'dark');
     const sourceToDraw = (mode === 'opaque')
      ? img
      : getOrBuildTransparentScoreMatte(score.id, pageIdx, img, matteColorArg, state.matteCleanStrength);
     if (rowClipRect) {
      c.save();
      c.beginPath();
      c.rect(rowClipRect.x, rowClipRect.y, rowClipRect.w, rowClipRect.h);
      c.clip();
      c.drawImage(sourceToDraw, drawX, drawY, drawW, drawH);
      c.restore();
     } else {
      c.drawImage(sourceToDraw, drawX, drawY, drawW, drawH);
     }
     if (topHeaderReserve > 0) {
      const hdrCol = customInkHex || (isWhiteInk ? '#FFFFFF' : '#1D1D1F');
      const parts = [];
      if (showSongTitle && score.title) parts.push(score.title);
      if (showTempoTime) parts.push(`♩=${score.bpm} (${score.beatsPerBar}/${score.beatUnit})`);
      if (parts.length) {
       c.font = `700 ${Math.max(11, Math.round(topHeaderReserve * 0.58))}px Inter, "Noto Sans SC", sans-serif`;
       c.fillStyle = hdrCol;
       c.textAlign = 'center';
       c.textBaseline = 'middle';
       c.fillText(parts.join('  ·  '), cw * 0.5, topHeaderReserve * 0.52);
      }
     }
     const dbgList = (score.debugPages && score.debugPages[pageIdx]) || [];
     if (state.origShowLaser) {
      if (score.zones) {
       c.save();
       c.strokeStyle = 'rgba(139, 92, 246, 0.55)';
       c.setLineDash([4, 4]);
       c.lineWidth = 1.2;
       const zH = (score.zones.headerBotNorm - score.zones.headerTopNorm) * drawH;
       c.strokeRect(drawX + drawW * 0.03, drawY + score.zones.headerTopNorm * drawH, drawW * 0.94, zH);
       c.restore();
      }
      dbgList.forEach((ov) => {
       if (ov.staff5Norm) {
        c.strokeStyle = 'rgba(16, 185, 129, 0.72)'; c.lineWidth = 1.2;
        ov.staff5Norm.forEach((yn) => { c.beginPath(); c.moveTo(drawX + ov.xLeftNorm * drawW, drawY + yn * drawH); c.lineTo(drawX + ov.xRightNorm * drawW, drawY + yn * drawH); c.stroke(); });
       }
       if (ov.tabNorm) {
        c.strokeStyle = 'rgba(0, 113, 227, 0.68)'; c.lineWidth = 1.2;
        ov.tabNorm.forEach((yn) => { c.beginPath(); c.moveTo(drawX + ov.xLeftNorm * drawW, drawY + yn * drawH); c.lineTo(drawX + ov.xRightNorm * drawW, drawY + yn * drawH); c.stroke(); });
       }
       if (ov.barlinesNorm) {
        c.strokeStyle = 'rgba(239, 68, 68, 0.75)'; c.lineWidth = 1.6;
        const yTop = ov.staff5Norm ? ov.staff5Norm[0] : (ov.tabNorm ? ov.tabNorm[0] : 0.2);
        const yBot = ov.tabNorm ? ov.tabNorm[ov.tabNorm.length - 1] : (ov.staff5Norm ? ov.staff5Norm[4] : 0.5);
        ov.barlinesNorm.forEach((xn) => { c.beginPath(); c.moveTo(drawX + xn * drawW, drawY + yTop * drawH - 4); c.lineTo(drawX + xn * drawW, drawY + yBot * drawH + 4); c.stroke(); });
       }
      });
     }
     const mx0 = drawX + effBox.x0 * drawW;
     const mx1 = drawX + effBox.x1 * drawW;
     const my0 = drawY + effBox.sysY0 * drawH;
     const my1 = drawY + effBox.sysY1 * drawH;
     const accHex = customAccHex || (isWhiteInk ? '#38BDF8' : '#0071E3');
     if (showPlayhead) {
      c.fillStyle = hexToRgbaStr(accHex, 0.08);
      c.strokeStyle = hexToRgbaStr(accHex, 0.32);
      c.lineWidth = 1.25;
      c.beginPath();
      if (c.roundRect) c.roundRect(mx0, my0, Math.max(8, mx1 - mx0), Math.max(18, my1 - my0), 6);
      else c.rect(mx0, my0, Math.max(8, mx1 - mx0), Math.max(18, my1 - my0));
      c.fill();
      c.stroke();
     }
     if (showBarNum) {
      c.fillStyle = accHex;
      c.font = '700 10.5px Inter, sans-serif';
      c.textAlign = 'left'; c.textBaseline = 'bottom';
      c.fillText(`第${effM.bar}小节`, mx0 + 2, Math.max(topHeaderReserve + 11, my0 - 2));
     }
     const ptrNormX = computeExactPointerNormX(effM, isCountIn ? 0 : beatInBar, score.beatsPerBar);
     const px = drawX + ptrNormX * drawW;
     if (showPlayhead) {
      c.save();
      c.strokeStyle = hexToRgbaStr(accHex, 0.24);
      c.lineWidth = 8;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(px, my0 - 3); c.lineTo(px, my1 + 3); c.stroke();
      c.strokeStyle = accHex;
      c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(px, my0 - 4); c.lineTo(px, my1 + 4); c.stroke();
      c.fillStyle = accHex;
      c.beginPath(); c.arc(px, my0 - 4, 4.0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(px, my1 + 4, 3.6, 0, Math.PI * 2); c.fill();
      if (!isCountIn && effBox.tabY0 !== undefined && effBox.tabY1 !== undefined) {
       const tabTopPx = drawY + effBox.tabY0 * drawH;
       const tabGapPx = ((effBox.tabY1 - effBox.tabY0) * drawH) / 5;
       effM.events.forEach((ev) => {
        if (beatInBar >= ev.beat - 0.05 && beatInBar < ev.beat + Math.max(0.22, ev.dur * 0.92)) {
         const ex = drawX + (ev.normX || ptrNormX) * drawW;
         ev.notes.forEach((n) => {
          const sy = tabTopPx + (n.str - 1) * tabGapPx;
          c.beginPath();
          c.arc(ex, sy, Math.max(5.5, tabGapPx * 0.50), 0, Math.PI * 2);
          c.fillStyle = hexToRgbaStr(accHex, 0.22);
          c.fill();
          c.lineWidth = 1.4;
          c.strokeStyle = accHex;
          c.stroke();
          if (state.standingFxMode && state.standingFxMode !== 'off') {
           const secPerBeat = getSecPerBeat(score);
           const dtSec = Math.max(0, (beatInBar - ev.beat) * secPerBeat);
           renderDeterministicPointFX(c, ex, sy, dtSec, Math.max(0.25, ev.dur * secPerBeat), barIdx * 31 + n.str * 7 + n.fret, Math.max(0.75, cw / 960), accHex, state.standingFxMode);
          }
         });
        }
       });
      }
      c.restore();
     }
     origCanvas._lastHitMap = { pageIdx, drawX, drawY, drawW, drawH };
     c.restore();
     return { px, my0, my1 };
    }
    function renderTopOriginalComparePane(barIdx, beatInBar, isCountIn) {
     if (!state.showCompareSplit) return;
     const box = document.getElementById('origCanvasContainer');
     const rect = box.getBoundingClientRect();
     if (rect.width < 20 || rect.height < 20) return;
     const dpr = Math.min(window.devicePixelRatio || 1, 2);
     const tw = Math.round(rect.width * dpr), th = Math.round(rect.height * dpr);
     if (origCanvas.width !== tw || origCanvas.height !== th) {
      origCanvas.width = tw; origCanvas.height = th;
     }
     drawOriginalScoreWithLivePointer(origCtx, tw, th, getActiveScore(), barIdx, beatInBar, isCountIn, true);
    }
    origCanvas.addEventListener('click', (e) => {
     const score = getActiveScore();
     const map = origCanvas._lastHitMap;
     if (!map || !score.measures.length) return;
     const rect = origCanvas.getBoundingClientRect();
     const dpr = origCanvas.width / Math.max(1, rect.width);
     const cx = (e.clientX - rect.left) * dpr;
     const cy = (e.clientY - rect.top) * dpr;
     const normX = (cx - map.drawX) / Math.max(1, map.drawW);
     const normY = (cy - map.drawY) / Math.max(1, map.drawH);
     let bestIdx = -1, bestDist = 999;
     score.measures.forEach((m, idx) => {
      const b = m.origBox;
      if (!b || (b.pageIdx || 0) !== map.pageIdx) return;
      const inX = normX >= b.x0 - 0.01 && normX <= b.x1 + 0.01;
      const midY = (b.sysY0 + b.sysY1) * 0.5;
      const dy = Math.abs(normY - midY);
      const pen = inX ? dy : (dy + Math.min(Math.abs(normX - b.x0), Math.abs(normX - b.x1)) * 2.5);
      if (pen < bestDist) { bestDist = pen; bestIdx = idx; }
     });
     if (bestIdx >= 0) {
      const m = score.measures[bestIdx];
      const b = m.origBox;
      const frac = Math.max(0, Math.min(0.98, (normX - b.innerX0) / Math.max(0.02, b.x1 - b.innerX0)));
      const secPerBeat = getSecPerBeat(score);
      state.currentTimeSec = (bestIdx * score.beatsPerBar + frac * score.beatsPerBar) * secPerBeat;
      state.triggeredKeys.clear();
      syncTransportUI();
     }
    });
    const mainCanvas = document.getElementById('scoreCanvas');
    const mainCtx = mainCanvas.getContext('2d', { alpha: true });
    function midiToDiatonicStepAndSharp(midi) {
     const written = midi + 12;
     const oct = Math.floor(written / 12) - 1;
     const pc = ((written % 12) + 12) % 12;
     const pcToStep = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
     const stepFromE4 = (oct * 7 + pcToStep[pc]) - 30;
     return { step: stepFromE4, isSharp: IS_SHARP_PC.has(pc) };
    }
    const CHORD_PC_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const CHORD_TEMPLATES = [
     { suf: '',      ivs: [0, 4, 7],     bonus: 0.14 },
     { suf: 'm',     ivs: [0, 3, 7],     bonus: 0.14 },
     { suf: 'maj7',  ivs: [0, 4, 7, 11], bonus: 0.22 },
     { suf: 'm7',    ivs: [0, 3, 7, 10], bonus: 0.22 },
     { suf: '7',     ivs: [0, 4, 7, 10], bonus: 0.20 },
     { suf: 'sus2',  ivs: [0, 2, 7],     bonus: 0.08 },
     { suf: 'sus4',  ivs: [0, 5, 7],     bonus: 0.08 },
     { suf: 'add9',  ivs: [0, 2, 4, 7],  bonus: 0.16 },
     { suf: 'm9',    ivs: [0, 2, 3, 7, 10], bonus: 0.22 },
     { suf: '6',     ivs: [0, 4, 7, 9],  bonus: 0.10 },
     { suf: 'm7b5',  ivs: [0, 3, 6, 10], bonus: 0.16 },
     { suf: 'dim',   ivs: [0, 3, 6],     bonus: 0.06 }
    ];
    const GUITAR6_VOICINGS = {
     'C':     { baseFret: 1, frets: [-1, 3, 2, 0, 1, 0] },
     'Cm':    { baseFret: 3, frets: [-1, 3, 5, 5, 4, 3] },
     'Cmaj7': { baseFret: 1, frets: [-1, 3, 2, 0, 0, 0] },
     'C7':    { baseFret: 1, frets: [-1, 3, 2, 3, 1, 0] },
     'Cadd9': { baseFret: 1, frets: [-1, 3, 2, 0, 3, 0] },
     'C#m':   { baseFret: 4, frets: [-1, 4, 6, 6, 5, 4] },
     'C#m7':  { baseFret: 4, frets: [-1, 4, 6, 4, 5, 4] },
     'C#m9':  { baseFret: 4, frets: [-1, 4, 2, 4, 4, 0] },
     'D':     { baseFret: 1, frets: [-1, -1, 0, 2, 3, 2] },
     'Dm':    { baseFret: 1, frets: [-1, -1, 0, 2, 3, 1] },
     'Dm7':   { baseFret: 1, frets: [-1, -1, 0, 2, 1, 1] },
     'Dmaj7': { baseFret: 1, frets: [-1, -1, 0, 2, 2, 2] },
     'D7':    { baseFret: 1, frets: [-1, -1, 0, 2, 1, 2] },
     'Dsus2': { baseFret: 1, frets: [-1, -1, 0, 2, 3, 0] },
     'Dsus4': { baseFret: 1, frets: [-1, -1, 0, 2, 3, 3] },
     'Eb':    { baseFret: 6, frets: [-1, 6, 8, 8, 8, 6] },
     'E':     { baseFret: 1, frets: [0, 2, 2, 1, 0, 0] },
     'Em':    { baseFret: 1, frets: [0, 2, 2, 0, 0, 0] },
     'Em7':   { baseFret: 1, frets: [0, 2, 0, 0, 0, 0] },
     'Emaj7': { baseFret: 1, frets: [0, 2, 1, 1, 0, 0] },
     'E7':    { baseFret: 1, frets: [0, 2, 0, 1, 0, 0] },
     'Esus2': { baseFret: 1, frets: [0, 2, 4, 4, 0, 0] },
     'Esus4': { baseFret: 1, frets: [0, 2, 2, 2, 0, 0] },
     'F':     { baseFret: 1, frets: [1, 3, 3, 2, 1, 1] },
     'Fm':    { baseFret: 1, frets: [1, 3, 3, 1, 1, 1] },
     'Fmaj7': { baseFret: 1, frets: [1, -1, 2, 2, 1, 0] },
     'F#m':   { baseFret: 2, frets: [2, 4, 4, 2, 2, 2] },
     'F#m7':  { baseFret: 2, frets: [2, 4, 2, 2, 2, 2] },
     'F#7':   { baseFret: 2, frets: [2, 4, 2, 3, 2, 2] },
     'G':     { baseFret: 1, frets: [3, 2, 0, 0, 0, 3] },
     'Gm':    { baseFret: 3, frets: [3, 5, 5, 3, 3, 3] },
     'G7':    { baseFret: 1, frets: [3, 2, 0, 0, 0, 1] },
     'Gmaj7': { baseFret: 1, frets: [3, -1, 0, 0, 0, 2] },
     'G#7':   { baseFret: 4, frets: [4, 6, 4, 5, 4, 4] },
     'G#m7':  { baseFret: 4, frets: [4, 6, 4, 4, 4, 4] },
     'A':     { baseFret: 1, frets: [-1, 0, 2, 2, 2, 0] },
     'Am':    { baseFret: 1, frets: [-1, 0, 2, 2, 1, 0] },
     'Am7':   { baseFret: 1, frets: [-1, 0, 2, 0, 1, 0] },
     'Amaj7': { baseFret: 1, frets: [-1, 0, 2, 1, 2, 0] },
     'A7':    { baseFret: 1, frets: [-1, 0, 2, 0, 2, 0] },
     'Asus2': { baseFret: 1, frets: [-1, 0, 2, 2, 0, 0] },
     'Asus4': { baseFret: 1, frets: [-1, 0, 2, 2, 3, 0] },
     'Bb':    { baseFret: 1, frets: [-1, 1, 3, 3, 3, 1] },
     'B':     { baseFret: 2, frets: [-1, 2, 4, 4, 4, 2] },
     'Bm':    { baseFret: 2, frets: [-1, 2, 4, 4, 3, 2] },
     'Bm7':   { baseFret: 2, frets: [-1, 2, 4, 2, 3, 2] },
     'B7':    { baseFret: 1, frets: [-1, 2, 1, 2, 0, 2] }
    };
    const UKULELE4_VOICINGS = {
     'C':     { baseFret: 1, frets: [0, 0, 0, 3] },
     'Cm':    { baseFret: 1, frets: [0, 3, 3, 3] },
     'Cmaj7': { baseFret: 1, frets: [0, 0, 0, 2] },
     'C7':    { baseFret: 1, frets: [0, 0, 0, 1] },
     'D':     { baseFret: 1, frets: [2, 2, 2, 0] },
     'Dm':    { baseFret: 1, frets: [2, 2, 1, 0] },
     'Dm7':   { baseFret: 1, frets: [2, 2, 1, 3] },
     'D7':    { baseFret: 1, frets: [2, 2, 2, 3] },
     'E':     { baseFret: 1, frets: [1, 4, 0, 2] },
     'Em':    { baseFret: 1, frets: [0, 4, 3, 2] },
     'Em7':   { baseFret: 1, frets: [0, 2, 0, 2] },
     'E7':    { baseFret: 1, frets: [1, 2, 0, 2] },
     'F':     { baseFret: 1, frets: [2, 0, 1, 0] },
     'Fm':    { baseFret: 1, frets: [1, 0, 1, 3] },
     'Fmaj7': { baseFret: 1, frets: [2, 4, 1, 3] },
     'F#m':   { baseFret: 1, frets: [2, 1, 2, 0] },
     'G':     { baseFret: 1, frets: [0, 2, 3, 2] },
     'Gm':    { baseFret: 1, frets: [0, 2, 3, 1] },
     'G7':    { baseFret: 1, frets: [0, 2, 1, 2] },
     'Gmaj7': { baseFret: 1, frets: [0, 2, 2, 2] },
     'A':     { baseFret: 1, frets: [2, 1, 0, 0] },
     'Am':    { baseFret: 1, frets: [2, 0, 0, 0] },
     'Am7':   { baseFret: 1, frets: [0, 0, 0, 0] },
     'Amaj7': { baseFret: 1, frets: [1, 1, 0, 0] },
     'A7':    { baseFret: 1, frets: [0, 1, 0, 0] },
     'Bb':    { baseFret: 1, frets: [3, 2, 1, 1] },
     'Bm':    { baseFret: 2, frets: [4, 2, 2, 2] },
     'Bm7':   { baseFret: 2, frets: [2, 2, 2, 2] },
     'B7':    { baseFret: 2, frets: [2, 3, 2, 2] }
    };
    function inferMeasureChordSymbol(measure, score) {
     if (!measure || !measure.events) return '';
     const tuningMidi = getTuningMidiArray(score);
     const isUke4 = ((TUNING_PRESETS[score.tuningKey] && TUNING_PRESETS[score.tuningKey].strings) || 6) === 4;
     const pcWeights = new Float64Array(12);
     let lowestMidi = 999, bassPc = -1, noteCount = 0;
     measure.events.forEach((ev, eIdx) => {
      if (ev.isRestEvent || !ev.notes) return;
      const beatWeight = (ev.beat < 0.15 || eIdx === 0) ? 2.4 : (Math.abs((ev.beat % 1)) < 0.12 ? 1.45 : 0.85);
      const durWeight = Math.max(0.5, Math.min(2.0, ev.dur || 0.5));
      ev.notes.forEach((n) => {
       if (n.isDead || n.isRest || n.isTiedDest) return;
       const relMidi = (tuningMidi[n.str - 1] || 52) + (n.fret || 0);
       const pc = ((relMidi % 12) + 12) % 12;
       const bassBoost = n.str >= 5 ? 1.55 : (n.str === 4 ? 1.2 : 0.85);
       pcWeights[pc] += beatWeight * durWeight * bassBoost;
       noteCount++;
       if (relMidi < lowestMidi && (ev.beat < 1.05 || lowestMidi === 999)) {
        lowestMidi = relMidi;
        bassPc = pc;
       }
      });
     });
     if (noteCount === 0) return '';
     const firstSoundEv = (measure.events || []).find(e => !e.isRestEvent && e.notes && e.notes.length > 0);
     if (firstSoundEv && (firstSoundEv.beat || 0) >= 2.0 && noteCount <= 2) {
      return '';
     }
     let totalW = 0;
     let distinctPcs = 0;
     for (let i = 0; i < 12; i++) {
      totalW += pcWeights[i];
      if (pcWeights[i] > 0.01) distinctPcs++;
     }
     if (distinctPcs === 1) return noteCount >= 4 && bassPc >= 0 ? CHORD_PC_NAMES[bassPc] : '';
     let bestName = CHORD_PC_NAMES[bassPc >= 0 ? bassPc : 0];
     let bestScore = -999;
     for (let root = 0; root < 12; root++) {
      for (const tpl of CHORD_TEMPLATES) {
       if (tpl.ivs.length >= 4 && distinctPcs < 4) continue;
       let inChordW = 0, missingPenalty = 0;
       for (let k = 0; k < tpl.ivs.length; k++) {
        const pc = (root + tpl.ivs[k]) % 12;
        if (pcWeights[pc] > 0) {
         inChordW += pcWeights[pc] * (k === 0 ? 1.25 : 1.0);
        } else {
         missingPenalty += (tpl.ivs[k] === 7 ? 0.14 : 0.38);
        }
       }
       const outChordW = Math.max(0, totalW - inChordW / 1.08);
       let sc = (inChordW / Math.max(1e-4, totalW)) - 0.52 * (outChordW / Math.max(1e-4, totalW)) - missingPenalty + tpl.bonus;
       if (!isUke4 && root === bassPc) sc += 0.36;
       if (sc > bestScore) {
        bestScore = sc;
        let nm = CHORD_PC_NAMES[root] + tpl.suf;
        if (!isUke4 && bassPc >= 0 && bassPc !== root && noteCount >= 3 && pcWeights[bassPc] >= totalW * 0.24) {
         const relBass = (bassPc - root + 12) % 12;
         if (tpl.ivs.includes(relBass)) {
          nm += '/' + CHORD_PC_NAMES[bassPc];
         }
        }
        bestName = nm;
       }
      }
     }
     return bestName;
    }
    function buildSmartChordDiagram(chordName, measure, score) {
     const numStrings = (TUNING_PRESETS[score.tuningKey] && TUNING_PRESETS[score.tuningKey].strings) || 6;
     const cleanRoot = String(chordName || 'C').split('/')[0].trim();
     if (measure && measure.events) {
      const strFrets = new Array(numStrings).fill(-1);
      let usedStrings = 0, minPosFret = 99, maxPosFret = 0;
      for (const ev of measure.events) {
       if (ev.isRestEvent || !ev.notes) continue;
       for (const n of ev.notes) {
        if (n.isDead || n.str < 1 || n.str > numStrings) continue;
        const colIdx = numStrings - n.str;
        if (strFrets[colIdx] === -1) {
         strFrets[colIdx] = n.fret;
         usedStrings++;
         if (n.fret > 0) {
          minPosFret = Math.min(minPosFret, n.fret);
          maxPosFret = Math.max(maxPosFret, n.fret);
         }
        }
       }
       if (usedStrings >= Math.min(numStrings, 4)) break;
      }
      const span = maxPosFret > 0 ? (maxPosFret - minPosFret) : 0;
      if (usedStrings >= 3 && span <= 4) {
       const baseFret = maxPosFret <= 4 ? 1 : minPosFret;
       return { name: chordName || cleanRoot, baseFret, frets: strFrets, numStrings };
      }
     }
     const dict = numStrings === 4 ? UKULELE4_VOICINGS : GUITAR6_VOICINGS;
     const hit = dict[cleanRoot] || dict[cleanRoot.replace(/add9|9/g, '')] || dict[cleanRoot.slice(0, 2)] || dict[cleanRoot[0]];
     if (hit) {
      return { name: chordName || cleanRoot, baseFret: hit.baseFret, frets: hit.frets.slice(0, numStrings), numStrings };
     }
     return {
      name: chordName || 'C',
      baseFret: 1,
      frets: numStrings === 4 ? [0, 0, 0, 3] : [-1, 3, 2, 0, 1, 0],
      numStrings
     };
    }
    function refreshAllScoreChordsAndDiagrams(score) {
     if (!score || !score.measures || !score.measures.length) return;
     const isDrum = score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit';
     const isPianoJianpu = score.notationKind === 'jianpu_grand' || score.notationKind === 'jianpu';
     if (isDrum) {
      score.measures.forEach((m) => {
       m.chord = m.manualChord || '';
       m._smartDiagram = null;
      });
      score.chordDiagrams = [];
      return;
     }
     const hasPrintedChordGrids = score.measures.some(m => Array.isArray(m.chordFrets) && m.chordFrets.length >= 4 && m.chord);
     const uniqueDiagrams = [];
     const seenNames = new Set();
     score.measures.forEach((m) => {
      if (m.manualChord) {
       m.chord = m.manualChord;
      } else if (m.chord && (hasPrintedChordGrids || score.isPublicDemo)) {
      } else if (!hasPrintedChordGrids && !m.chord) {
       const inferred = inferMeasureChordSymbol(m, score);
       if (inferred) m.chord = inferred;
      }
      if (m.chord && !isPianoJianpu) {
       m._smartDiagram = (Array.isArray(m.chordFrets) && m.chordFrets.length >= 4)
        ? { name: m.chord, baseFret: 1, frets: m.chordFrets, numStrings: m.chordFrets.length }
        : buildSmartChordDiagram(m.chord, m, score);
       if (!seenNames.has(m.chord) && uniqueDiagrams.length < 6) {
        seenNames.add(m.chord);
        uniqueDiagrams.push(m._smartDiagram);
       }
      }
     });
     if (isPianoJianpu) {
      score.chordDiagrams = [];
     } else if (!score.isPublicDemo || !score.chordDiagrams || !score.chordDiagrams.length) {
      score.chordDiagrams = uniqueDiagrams;
     }
    }
    function drawChordDiagramMini(c, diag, x, y, scale, ink, inkSub, titleFont) {
     if (!diag || !diag.frets) return;
     const nStr = diag.numStrings || diag.frets.length || 6;
     const cols = Math.max(3, nStr - 1);
     const rows = 4;
     const gw = (nStr === 4 ? 28 : 38) * scale;
     const gh = 38 * scale;
     const dx = gw / cols, dy = gh / rows;
     c.save();
     if (diag.name) {
      c.font = `700 ${Math.max(9, Math.round(12 * scale))}px ${titleFont}`;
      c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillText(diag.name, x + gw * 0.5, y - 7.5 * scale);
     }
     if (diag.baseFret > 1) {
      c.font = `600 ${Math.max(8, Math.round(8.5 * scale))}px Inter, sans-serif`;
      c.fillStyle = inkSub; c.textAlign = 'right';
      c.fillText(`${diag.baseFret}fr`, x - 3.5 * scale, y + dy * 0.78);
     } else {
      c.fillStyle = ink;
      c.fillRect(x - 0.5 * scale, y - 1.5 * scale, gw + 1 * scale, 2.4 * scale);
     }
     c.strokeStyle = inkSub; c.lineWidth = 0.85 * scale;
     for (let r = 0; r <= rows; r++) { c.beginPath(); c.moveTo(x, y + r * dy); c.lineTo(x + gw, y + r * dy); c.stroke(); }
     for (let col = 0; col <= cols; col++) { c.beginPath(); c.moveTo(x + col * dx, y); c.lineTo(x + col * dx, y + gh); c.stroke(); }
     diag.frets.slice(0, nStr).forEach((f, idx) => {
      const sx = x + idx * dx;
      if (f === -1) {
       c.font = `600 ${Math.max(7, Math.round(8 * scale))}px Inter, sans-serif`;
       c.fillStyle = inkSub; c.textAlign = 'center';
       c.fillText('×', sx, y - 2.5 * scale);
      } else if (f === 0) {
       c.beginPath(); c.arc(sx, y - 4.2 * scale, 2.1 * scale, 0, Math.PI * 2);
       c.strokeStyle = ink; c.lineWidth = 1.0 * scale; c.stroke();
      } else {
       const relF = f - (diag.baseFret || 1) + 1;
       if (relF >= 1 && relF <= rows) {
        c.beginPath(); c.arc(sx, y + (relF - 0.5) * dy, 2.9 * scale, 0, Math.PI * 2);
        c.fillStyle = ink; c.fill();
       }
      }
     });
     c.restore();
    }
    const MAJOR_KEY_NAMES_12 = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const MAJOR_SCALE_INTERVALS = [0, 2, 4, 5, 7, 9, 11];
    function inferPlayedMajorTonicPc(score) {
     if (!score || !score.measures || !score.measures.length) return 0;
     if (typeof score._cachedPlayedTonicPc === 'number') return score._cachedPlayedTonicPc;
     const tuningMidi = getTuningMidiArray(score);
     const hist = new Float64Array(12);
     score.measures.forEach((m) => {
      (m.events || []).forEach((ev) => {
       if (ev.isRestEvent || !ev.notes) return;
       ev.notes.forEach((n) => {
        if (n.isDead || n.isRest) return;
        const wm = getWrittenNoteMidiForNotation(n, score, tuningMidi, false);
        hist[((wm % 12) + 12) % 12] += Math.max(0.25, ev.dur || 0.5);
       });
      });
     });
     let bestRoot = 0, bestSc = -1e9;
     const prefOrder = [0, 7, 5, 2, 9, 4, 10, 3, 11, 8, 1, 6]; // Prefer natural guitar keys C, G, F, D, A, E on ties
     for (const r of prefOrder) {
      let inScale = 0, outScale = 0;
      for (let pc = 0; pc < 12; pc++) {
       const rel = (pc - r + 12) % 12;
       if (MAJOR_SCALE_INTERVALS.includes(rel)) inScale += hist[pc];
       else outScale += hist[pc];
      }
      const sc = inScale - outScale * 1.65;
      if (sc > bestSc + 0.01) { bestSc = sc; bestRoot = r; }
     }
     score._cachedPlayedTonicPc = bestRoot;
     return bestRoot;
    }
    function getWrittenNoteMidiForNotation(n, score, tuningMidi, applyCapo = false) {
     const cap = applyCapo ? (score.capo || 0) : 0;
     const isGuitarLike = score.notationKind !== 'jianpu_grand' && score.notationKind !== 'jianpu' && score.notationKind !== 'staff5_only';
     if (isGuitarLike && n.str >= 1 && n.str <= tuningMidi.length) {
      return (tuningMidi[n.str - 1] || 52) + (n.fret || 0) + cap + 12;
     }
     if (typeof n.midi === 'number' && n.midi > 0) {
      return n.midi + cap;
     }
     return (tuningMidi[(n.str || 3) - 1] || 52) + (n.fret || 0) + cap + 12;
    }
    function resolveScoreJianpuKeyInfo(score) {
     const mode = state.jianpuKeyMode || 'auto_movable';
     const capo = (score && score.capo) || 0;
     if (mode === 'fixed_c') {
      return { tonicPc: 0, useCapoMidi: Boolean(state.concertPitchStaff), label: `1=C${capo > 0 && state.concertPitchStaff ? ' (实音)' : ''}` };
     }
     if (/^\d+$/.test(String(mode))) {
      const manualPc = Number(mode) % 12;
      const soundPc = (manualPc + capo) % 12;
      const lbl = capo > 0 ? `1=${MAJOR_KEY_NAMES_12[soundPc]} (选调1=${MAJOR_KEY_NAMES_12[manualPc]}·Capo=${capo})` : `1=${MAJOR_KEY_NAMES_12[manualPc]}`;
      return { tonicPc: manualPc, useCapoMidi: false, label: lbl };
     }
     const playedPc = inferPlayedMajorTonicPc(score);
     const soundPc = (playedPc + capo) % 12;
     const lbl = capo > 0
      ? `1=${MAJOR_KEY_NAMES_12[soundPc]} (选调1=${MAJOR_KEY_NAMES_12[playedPc]}·Capo=${capo})`
      : `1=${MAJOR_KEY_NAMES_12[playedPc]}`;
     return { tonicPc: playedPc, useCapoMidi: false, label: lbl };
    }
    function midiToJianpuDegree(midi, tonicPc = 0) {
     const tonicBase = 60 + (tonicPc > 6 ? tonicPc - 12 : tonicPc);
     const rel = midi - tonicBase;
     const oct = Math.floor(rel / 12);
     const pc = ((rel % 12) + 12) % 12;
     const degMap = [1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6, 7];
     const sharpSet = new Set([1, 3, 6, 8, 10]);
     return { num: degMap[pc], sharp: sharpSet.has(pc), oct };
    }
    function drawSingleJianpuTrackRow(c, eventsArr, beatToX, rowMidY, numPx, uScale, pal, activeBeat, isActiveBar, score, tuningMidi, accentOverride, measureBeatsOverride, mIdxForHit = -1) {
     if (!eventsArr || !eventsArr.length) return;
     const tabFont = OFL_FONTS[state.tabFontKey] || OFL_FONTS.inter;
     const effBarBeats = measureBeatsOverride || score.beatsPerBar || 4;
     const hitCol = accentOverride || pal.accent;
     const keyInfo = resolveScoreJianpuKeyInfo(score);
     const ulY1 = rowMidY + numPx * 0.58;
     const ulY2 = ulY1 + 3.4 * uScale;
     const items = eventsArr.map((ev, eIdx) => {
      const ex = beatToX(ev.beat);
      const rawDur = ev.dur || 0.5;
      const isRest = Boolean(ev.isRestEvent || !ev.notes || ev.notes.length === 0);
      const effDur = (!isRest && ev.notes[0] && ev.notes[0].noteDur) ? Math.min(rawDur, ev.notes[0].noteDur) : rawDur;
      const isHit = isActiveBar && activeBeat >= ev.beat - 0.05 && activeBeat < ev.beat + Math.max(0.22, rawDur * 0.95);
      if (isRest) {
       const restUl = rawDur <= 0.28 ? 2 : (rawDur <= 0.55 ? 1 : 0);
       return {
        ev, eIdx, ex, effDur: rawDur, isHit, isRest: true,
        chordStack: [{ jNum: 0, jOct: 0, jAcc: 0, nRef: null, nIdx: -1 }],
        ulCnt: restUl,
        dotted: Math.abs(rawDur - 0.75) < 0.05 || Math.abs(rawDur - 1.5) < 0.06 || Math.abs(rawDur - 3.0) < 0.08,
        beatBucket: Math.floor((ev.beat || 0) + 0.02)
       };
      }
      const noteEntries = ev.notes.map((n, nIdx) => {
       if (n.isDead) {
        return { jNum: '×', jOct: 0, jAcc: 0, sortM: 60 - (n.str || 3), nRef: n, nIdx, isTiedDest: false };
       }
       if (n.jianpuNum !== undefined) {
        return {
         jNum: n.jianpuNum,
         jOct: n.octShift || 0,
         jAcc: n.accidental || 0,
         sortM: 60 + (n.octShift || 0) * 12 + Number(n.jianpuNum || 1),
         nRef: n,
         nIdx,
         isTiedDest: Boolean(n.isTiedDest)
        };
       }
       const wm = getWrittenNoteMidiForNotation(n, score, tuningMidi, keyInfo.useCapoMidi);
       const jd = midiToJianpuDegree(wm, keyInfo.tonicPc);
       return {
        jNum: jd.num,
        jOct: jd.oct,
        jAcc: jd.sharp ? 1 : 0,
        sortM: wm,
        nRef: n,
        nIdx,
        isTiedDest: Boolean(n.isTiedDest)
       };
      }).sort((a, b) => b.sortM - a.sortM);
      const chordStack = [];
      noteEntries.forEach((ne) => {
       if (!chordStack.some(x => x.jNum === ne.jNum && x.jOct === ne.jOct && x.jAcc === ne.jAcc)) {
        chordStack.push(ne);
       }
      });
      const topN = ev.notes[0] || {};
      const ulCnt = topN.underlines !== undefined ? topN.underlines : (rawDur <= 0.28 ? 2 : (rawDur <= 0.55 ? 1 : 0));
      const dotted = Boolean(topN.dotted) || Math.abs(rawDur - 0.75) < 0.05 || Math.abs(rawDur - 1.5) < 0.06 || Math.abs(rawDur - 3.0) < 0.08;
      return { ev, eIdx, ex, effDur: rawDur, isHit, isRest: false, chordStack, ulCnt, dotted, beatBucket: Math.floor((ev.beat || 0) + 0.02) };
     });
     let gi = 0;
     while (gi < items.length) {
      if (items[gi].ulCnt < 1) { gi++; continue; }
      let gj = gi + 1;
      while (gj < items.length && items[gj].ulCnt >= 1 && (items[gj].beatBucket === items[gi].beatBucket)) {
       gj++;
      }
      const padW = 5.8 * uScale;
      const x0 = items[gi].ex - padW;
      const x1 = items[gj - 1].ex + padW;
      const anyHit = items.slice(gi, gj).some(x => x.isHit);
      c.strokeStyle = anyHit ? hitCol : pal.ink;
      c.lineWidth = 1.5 * uScale;
      c.beginPath();
      c.moveTo(x0, ulY1);
      c.lineTo(x1, ulY1);
      c.stroke();
      for (let k = gi; k < gj; k++) {
       if (items[k].ulCnt < 2) continue;
       const hasNext2 = (k + 1 < gj) && items[k + 1].ulCnt >= 2;
       const hasPrev2 = (k > gi) && items[k - 1].ulCnt >= 2;
       c.lineWidth = 1.4 * uScale;
       c.beginPath();
       if (hasNext2) {
        c.moveTo(k === gi ? x0 : items[k].ex, ulY2);
        c.lineTo(k + 1 === gj - 1 ? x1 : items[k + 1].ex, ulY2);
       } else if (!hasPrev2) {
        if (gj === gi + 1) {
         c.moveTo(x0, ulY2); c.lineTo(x1, ulY2);
        } else if (k === gj - 1) {
         c.moveTo(items[k].ex - padW * 1.1, ulY2); c.lineTo(x1, ulY2);
        } else {
         c.moveTo(k === gi ? x0 : items[k].ex, ulY2); c.lineTo(items[k].ex + padW * 1.1, ulY2);
        }
       }
       c.stroke();
      }
      gi = gj;
     }
     items.forEach((it, itemIdx) => {
      const { ev, eIdx, ex, isHit, isRest, chordStack, ulCnt, dotted } = it;
      const primary = chordStack[0]; // Highest note = main melody line on `rowMidY`!
      const extraChordNotes = chordStack.slice(1, 6); // Up to 5 simultaneous harmony/bass notes stacked cleanly above!
      const drawOneJianpuToken = (tok, cy, fontPx, colStr, isSubHarmony) => {
       c.fillStyle = colStr;
       c.strokeStyle = colStr;
       if (tok.jAcc) {
        c.font = `700 ${Math.max(8, Math.round(fontPx * 0.64))}px serif`;
        c.textAlign = 'right';
        c.textBaseline = 'bottom';
        c.fillText(tok.jAcc < 0 ? '♭' : '♯', ex - fontPx * 0.34, cy + 1 * uScale);
       }
       c.font = `${isSubHarmony ? '600' : '700'} ${fontPx}px ${tabFont}`;
       c.textAlign = 'center';
       c.textBaseline = 'middle';
       c.fillText(String(tok.jNum), ex, cy);
       if (!isRest && tok.jOct > 0) {
        for (let d = 0; d < Math.min(2, tok.jOct); d++) {
         c.beginPath();
         c.arc(ex, cy - fontPx * 0.60 - d * 3.2 * uScale, (isSubHarmony ? 1.4 : 1.75) * uScale, 0, Math.PI * 2);
         c.fill();
        }
       }
       if (!isRest && tok.jOct < 0 && isSubHarmony) {
        for (let d = 0; d < Math.min(2, -tok.jOct); d++) {
         c.beginPath();
         c.arc(ex, cy + fontPx * 0.56 + d * 3.0 * uScale, 1.4 * uScale, 0, Math.PI * 2);
         c.fill();
        }
       }
       if (!state.isExporting && mainCanvas._currentVirtScale && mIdxForHit >= 0) {
        const vs = mainCanvas._currentVirtScale;
        mainCanvas._hitNotes = mainCanvas._hitNotes || [];
        mainCanvas._hitNotes.push({
         mIdx: mIdxForHit,
         eIdx,
         nIdx: tok.nIdx, kind:'jianpu', event:ev, note:tok.nRef,
         str: (tok.nRef && tok.nRef.str) || 1,
         x0: (ex - fontPx * 0.65) * vs,
         x1: (ex + fontPx * 0.65) * vs,
         y0: (cy - fontPx * 0.58) * vs,
         y1: (cy + fontPx * 0.58) * vs
        });
       }
      };
      const mainCol = isHit ? hitCol : (isRest ? pal.inkSub : pal.ink);
      drawOneJianpuToken(primary, rowMidY, numPx, mainCol, false);
      if (dotted) {
       c.fillStyle = mainCol;
       c.beginPath();
       c.arc(ex + numPx * 0.44, rowMidY + 0.5 * uScale, 1.85 * uScale, 0, Math.PI * 2);
       c.fill();
      }
      const lastUlY = ulCnt >= 2 ? ulY2 : (ulCnt === 1 ? ulY1 : (rowMidY + numPx * 0.46));
      if (!isRest && primary.jOct < 0) {
       c.fillStyle = mainCol;
       for (let d = 0; d < Math.min(2, -primary.jOct); d++) {
        c.beginPath();
        c.arc(ex, lastUlY + 3.6 * uScale + d * 3.6 * uScale, 1.8 * uScale, 0, Math.PI * 2);
        c.fill();
       }
      }
      if (extraChordNotes.length > 0) {
       const subPx = Math.max(9, Math.round(numPx * 0.74));
       const stepH = subPx * 1.24;
       const baseStackY = rowMidY - numPx * (primary.jOct > 0 ? 1.15 : 0.88);
       extraChordNotes.forEach((hn, sIdx) => {
        const sy = baseStackY - sIdx * stepH;
        const subCol = isHit ? hitCol : pal.inkSub;
        drawOneJianpuToken(hn, sy, subPx, subCol, true);
       });
      }
      if (primary.isTiedDest && itemIdx > 0) {
       const prevEx = items[itemIdx - 1].ex;
       const arcY = rowMidY - numPx * (primary.jOct > 0 ? 0.95 : 0.68);
       c.save();
       c.strokeStyle = mainCol;
       c.lineWidth = 1.25 * uScale;
       c.beginPath();
       c.moveTo(prevEx + 3 * uScale, arcY);
       c.quadraticCurveTo((prevEx + ex) * 0.5, arcY - 6.5 * uScale, ex - 3 * uScale, arcY);
       c.stroke();
       c.restore();
      }
      const topN = (ev.notes && ev.notes[0]) || {};
      const dashCnt = topN.dashCount !== undefined ? topN.dashCount : (it.effDur >= 1.9 ? Math.min(3, Math.round(it.effDur) - 1) : 0);
      c.lineWidth = 1.55 * uScale;
      c.strokeStyle = mainCol;
      c.fillStyle = mainCol;
      for (let ds = 1; ds <= dashCnt; ds++) {
       const dashBeat = ev.beat + ds;
       if (dashBeat < effBarBeats - 0.12) {
        const dashX = beatToX(dashBeat);
        if (isRest) {
         c.font = `700 ${numPx}px ${tabFont}`;
         c.textAlign = 'center'; c.textBaseline = 'middle';
         c.fillText('0', dashX, rowMidY);
        } else {
         c.beginPath();
         c.moveTo(dashX - 4.8 * uScale, rowMidY);
         c.lineTo(dashX + 4.8 * uScale, rowMidY);
         c.stroke();
        }
       }
      }
      const txtBelow = ev.lyric || ev.remark || '';
      if (txtBelow && (!state._activeOverlayFlags || state._activeOverlayFlags.lyricsFingering)) {
       const lPx = Math.max(9, Math.round(11.2 * uScale));
       c.font = `600 ${lPx}px ${tabFont}`;
       c.fillStyle = ev.remark && !ev.lyric ? '#B45309' : (isHit ? hitCol : pal.ink);
       c.textAlign = 'center';
       c.textBaseline = 'top';
       c.fillText(txtBelow, ex, lastUlY + (!isRest && primary.jOct < 0 ? (5 + (-primary.jOct) * 4) : 3) * uScale);
      }
     });
    }
    function drawJianpuMeasureEngraving(c, score, measure, mx, my, mw, jianpuH, pal, activeBeat, isActiveBar, uScale, showClefAndTime) {
     const titleFont = OFL_FONTS[state.titleFontKey] || OFL_FONTS.garamond;
     const tabFont = OFL_FONTS[state.tabFontKey] || OFL_FONTS.inter;
     const tuningMidi = getTuningMidiArray(score);
     const keyInfo = resolveScoreJianpuKeyInfo(score);
     const has2VoiceStreams = (state.voiceDisplayMode === 'dual_row') && measure.voiceStreams && measure.voiceStreams.length >= 2;
     const isDualGrand = score.notationKind === 'jianpu_grand' || Boolean(measure.lhEvents && measure.lhEvents.length > 0) || has2VoiceStreams;
     const maxChordDepth = (measure.events || []).reduce((mxD, e) => Math.max(mxD, (e.notes || []).length), 1);
     const chordHeadroom = maxChordDepth >= 3 ? (Math.min(4, maxChordDepth - 1) * 11 * uScale) : 0;
     const boxH = (isDualGrand ? jianpuH * 1.95 : jianpuH) + chordHeadroom;
     const mIdxJianpu = score.measures.indexOf(measure.sourceMeasure||measure);
     c.save();
     const isEdBar = (state.tapEditMode || state.activeWorkspace === 'editor') && mIdxJianpu === state.edSelectedBarIdx;
     if (isActiveBar || isEdBar) {
      c.fillStyle = pal.cursorFill;
      c.fillRect(mx + 1, my - 6 * uScale, mw - 2, boxH + 12 * uScale);
     }
     let clefPad = 14 * uScale;
     c.strokeStyle = pal.ink;
     c.lineWidth = 1.4 * uScale;
     if (showClefAndTime) {
      c.beginPath();
      c.moveTo(mx, my + 4 * uScale);
      c.lineTo(mx, my + boxH - 4 * uScale);
      c.stroke();
      if (isDualGrand) {
       const midBraceY = my + boxH * 0.5;
       const bx = mx - 2 * uScale;
       c.lineWidth = 1.6 * uScale;
       c.beginPath();
       c.moveTo(bx, my + 5 * uScale);
       c.quadraticCurveTo(bx - 6 * uScale, my + 8 * uScale, bx - 4 * uScale, midBraceY - 6 * uScale);
       c.quadraticCurveTo(bx - 3 * uScale, midBraceY, bx - 8 * uScale, midBraceY);
       c.quadraticCurveTo(bx - 3 * uScale, midBraceY, bx - 4 * uScale, midBraceY + 6 * uScale);
       c.quadraticCurveTo(bx - 6 * uScale, my + boxH - 8 * uScale, bx, my + boxH - 5 * uScale);
       c.stroke();
      }
      if (measure.bar === 1) {
       c.font = `700 ${Math.round(11.0 * uScale)}px ${tabFont}`;
       c.fillStyle = pal.accent;
       c.textAlign = 'left';
       c.textBaseline = 'bottom';
       c.fillText(`${keyInfo.label}  ${score.beatsPerBar}/${score.beatUnit}`, mx + 6 * uScale, my - 3 * uScale);
       clefPad = 20 * uScale;
      } else {
       clefPad = 15 * uScale;
      }
     }
     if (measure.isFinalBar) {
      c.lineWidth = 1.1 * uScale;
      c.beginPath(); c.moveTo(mx + mw - 5 * uScale, my + 4 * uScale); c.lineTo(mx + mw - 5 * uScale, my + boxH - 4 * uScale); c.stroke();
      c.lineWidth = 3.0 * uScale;
      c.beginPath(); c.moveTo(mx + mw - 1.5 * uScale, my + 4 * uScale); c.lineTo(mx + mw - 1.5 * uScale, my + boxH - 4 * uScale); c.stroke();
     } else {
      c.lineWidth = 1.3 * uScale;
      c.beginPath(); c.moveTo(mx + mw, my + 4 * uScale); c.lineTo(mx + mw, my + boxH - 4 * uScale); c.stroke();
     }
     if (!state._activeOverlayFlags || state._activeOverlayFlags.barNum) {
      c.font = `italic 500 ${Math.round(9.5 * uScale)}px ${titleFont}`;
      c.fillStyle = pal.inkSub;
      c.textAlign = 'left';
      c.textBaseline = 'bottom';
      c.fillText(String(measure.bar), mx + 3 * uScale, my + 2 * uScale);
     }
     const chordTxt = measure.chord || inferMeasureChordSymbol(measure, score);
     if (chordTxt && state.showAnnotations && (!state._activeOverlayFlags || state._activeOverlayFlags.chordName)) {
      c.font = `700 ${Math.round(11.2 * uScale)}px ${titleFont}`;
      c.fillStyle = isActiveBar ? pal.accent : pal.ink;
      c.textAlign = 'left';
      c.textBaseline = 'bottom';
      c.fillText(chordTxt, mx + clefPad + (measure.bar === 1 && showClefAndTime ? 118 * uScale : 2 * uScale), my - 2 * uScale);
     }
     const usableW = Math.max(36, mw - clefPad - 12 * uScale);
     const mEffBeats = getMeasureEffectiveBeats(measure, score);
     const beatToX = (b) => mx + clefPad + (b / Math.max(0.5, mEffBeats)) * usableW;
     const numPx = Math.max(12, Math.round((isDualGrand ? 15.0 : 17.0) * uScale));
     if (isDualGrand) {
      const rhY = my + chordHeadroom * 0.6 + boxH * 0.28;
      const lhY = my + boxH * 0.76;
      c.save();
      c.strokeStyle = pal.staffLine;
      c.lineWidth = 0.8 * uScale;
      c.setLineDash([3 * uScale, 3 * uScale]);
      c.beginPath(); c.moveTo(mx + 4 * uScale, my + boxH * 0.52); c.lineTo(mx + mw - 4 * uScale, my + boxH * 0.52); c.stroke();
      c.restore();
      const rhArr = has2VoiceStreams
       ? measure.voiceStreams[1] // Voice 2 = upper melody in guitar fingerstyle, or Voice 0 if higher
       : ((measure.rhEvents && measure.rhEvents.length)
         ? measure.rhEvents
         : measure.events.map(e => ({ ...e, notes: (e.notes || []).filter(n => !n.isLeftHand) })).filter(e => e.notes.length > 0));
      const lhArr = has2VoiceStreams
       ? measure.voiceStreams[0]
       : ((measure.lhEvents && measure.lhEvents.length)
         ? measure.lhEvents
         : measure.events.map(e => ({ ...e, notes: (e.notes || []).filter(n => n.isLeftHand) })).filter(e => e.notes.length > 0));
      drawSingleJianpuTrackRow(c, rhArr, beatToX, rhY, numPx, uScale, pal, activeBeat, isActiveBar, score, tuningMidi, pal.accent, mEffBeats, mIdxJianpu);
      drawSingleJianpuTrackRow(c, lhArr, beatToX, lhY, numPx, uScale, pal, activeBeat, isActiveBar, score, tuningMidi, '#8B5CF6', mEffBeats, mIdxJianpu);
     } else {
      const rowY = my + chordHeadroom * 0.65 + (boxH - chordHeadroom * 0.65) * 0.55;
      drawSingleJianpuTrackRow(c, measure.events, beatToX, rowY, numPx, uScale, pal, activeBeat, isActiveBar, score, tuningMidi, pal.accent, mEffBeats, mIdxJianpu);
     }
     if (!state.isExporting && mainCanvas._currentVirtScale && mIdxJianpu >= 0) {
      const vsJ = mainCanvas._currentVirtScale;
      mainCanvas._hitMeasures = mainCanvas._hitMeasures || [];
      mainCanvas._hitMeasures.push({
       mIdx: mIdxJianpu, x0: (mx + clefPad) * vsJ, x1: (mx + mw) * vsJ, y0: my * vsJ, y1: (my + boxH) * vsJ,
       tabTopPx: null, tabGapPx: null, numStrings: 6
      });
      measure.events.forEach((ev, eIdx) => {
       const ex = beatToX(ev.beat);
       if ((state.tapEditMode || state.activeWorkspace === 'editor') && mIdxJianpu === state.edSelectedBarIdx && eIdx === state.edSelectedEvIdx) {
        c.strokeStyle = pal.accent; c.lineWidth = 1.5 * uScale;
        c.strokeRect(ex - 11 * uScale, my + 2 * uScale, 22 * uScale, boxH - 4 * uScale);
       }
       mainCanvas._hitEvents.push({
        mIdx: mIdxJianpu, eIdx, x0: (ex - 12 * uScale) * vsJ, x1: (ex + 12 * uScale) * vsJ, y0: my * vsJ, y1: (my + boxH) * vsJ,
        tabTopPx: null, tabGapPx: null, numStrings: 6
       });
      });
     }
     c.restore();
     return { clefPad, usableW, sysBot: my + boxH };
    }
    function drawStandardMeasureEngraving(c, score, measure, mx, my, mw, staff5H, gapMid, tabH, pal, activeBeat, isActiveBar, uScale, showClefAndTime) {
     if(score.tracks?.some(t=>t.drums) && !measure.projectedTrack){
      const sourceMeasure=measure.sourceMeasure||measure;
      const projection=drums=>({...measure,sourceMeasure,projectedTrack:drums?'drums':'pitched',events:measure.events.map(e=>({...e,sourceEvent:e,notes:(e.notes||[]).filter(n=>Boolean(n.drumRole)===drums)})).filter(e=>e.notes.length||e.isRestEvent)});
      const args=[mw,staff5H,gapMid,tabH,pal,activeBeat,isActiveBar,uScale,showClefAndTime];
      const main=score.onlyDrums?null:drawStandardMeasureEngraving(c,score,projection(false),mx,my,...args);
      if(!score.showDrums && main)return main;
      const original=state.staffMode;state.staffMode='standard';
      try{return drawStandardMeasureEngraving(c,score,projection(true),mx,main?main.sysBot+28*uScale:my,...args);}finally{state.staffMode=original;}
     }
     if (state.staffMode === 'jianpu') {
      return drawJianpuMeasureEngraving(c, score, measure, mx, my, mw, staff5H * 1.55, pal, activeBeat, isActiveBar, uScale, showClefAndTime);
     }
     const showStd = ['both', 'standard', 'all3', 'std_jianpu'].includes(state.staffMode);
     const showTab = ['both', 'tab', 'all3', 'tab_jianpu'].includes(state.staffMode);
     const showCoupledJianpu = ['all3', 'std_jianpu', 'tab_jianpu'].includes(state.staffMode);
     const tuningMidi = getTuningMidiArray(score);
     const titleFont = OFL_FONTS[state.titleFontKey] || OFL_FONTS.garamond;
     const tabFont = OFL_FONTS[state.tabFontKey] || OFL_FONTS.inter;
     const s5Top = my;
     const s5Bot = my + (showStd ? staff5H : 0);
     const tabTop = showStd ? (s5Bot + gapMid) : my;
     const tabBot = tabTop + (showTab ? tabH : 0);
     const sysBot = showTab ? tabBot : s5Bot;
     c.save();
     if (isActiveBar) {
      c.fillStyle = pal.cursorFill;
      c.fillRect(mx + 1, my - 8 * uScale, mw - 2, (sysBot - my) + 16 * uScale);
     }
     const s5Gap = staff5H / 4;
     if (showStd) {
      c.strokeStyle = pal.staffLine;
      c.lineWidth = 1.0 * uScale;
      for (let i = 0; i < 5; i++) {
       const ly = s5Top + i * s5Gap;
       c.beginPath(); c.moveTo(mx, ly); c.lineTo(mx + mw, ly); c.stroke();
      }
     }
     const numStrings = (TUNING_PRESETS[score.tuningKey] && TUNING_PRESETS[score.tuningKey].strings) || 6;
     const tabGap = tabH / Math.max(1, numStrings - 1);
     if (showTab) {
      c.strokeStyle = pal.staffLine;
      c.lineWidth = 1.0 * uScale;
      for (let s = 0; s < numStrings; s++) {
       const ly = tabTop + s * tabGap;
       c.beginPath(); c.moveTo(mx, ly); c.lineTo(mx + mw, ly); c.stroke();
      }
     }
     let clefPad = 14 * uScale;
     if (showClefAndTime) {
      c.strokeStyle = pal.ink;
      c.lineWidth = 1.6 * uScale;
      c.beginPath(); c.moveTo(mx, my); c.lineTo(mx, sysBot); c.stroke();
      const kSharps = score.keySharps || 0;
      const ksExtra = showStd && kSharps > 0 ? kSharps * 7.5 * uScale : 0;
      if (showStd) {
       if (score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit') {
        c.fillStyle = pal.ink;
        const pBarH = s5Gap * 2.1;
        const pBarY = s5Top + s5Gap * 0.95;
        c.fillRect(mx + 8 * uScale, pBarY, 2.6 * uScale, pBarH);
        c.fillRect(mx + 13.5 * uScale, pBarY, 2.6 * uScale, pBarH);
       } else {
        c.font = `${Math.round(staff5H * 1.48)}px serif`;
        c.fillStyle = pal.ink; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        c.fillText('𝄞', mx + 4 * uScale, s5Bot - 2 * uScale);
       }
       if (kSharps > 0) {
        const sharpYOffsets = [0, 1.5 * s5Gap, -0.5 * s5Gap, 1.0 * s5Gap];
        c.font = `700 ${Math.round(11 * uScale)}px serif`;
        c.textBaseline = 'middle';
        for (let ks = 0; ks < Math.min(4, kSharps); ks++) {
         c.fillText('♯', mx + (21 + ks * 7.2) * uScale, s5Top + sharpYOffsets[ks]);
        }
       }
       if (measure.bar === 1) {
        c.font = `700 ${Math.round(staff5H * 0.56)}px ${titleFont}`;
        c.textAlign = 'center'; c.textBaseline = 'alphabetic';
        c.fillText(String(score.beatsPerBar), mx + 30 * uScale + ksExtra, s5Top + staff5H * 0.44);
        c.fillText(String(score.beatUnit), mx + 30 * uScale + ksExtra, s5Top + staff5H * 0.94);
       }
      }
      if (showTab) {
       const tabFontSz = Math.round(tabH * 0.30);
       c.font = `700 ${tabFontSz}px Inter, sans-serif`;
       c.fillStyle = pal.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
       c.fillText('T', mx + 13 * uScale, tabTop + tabH * 0.20);
       c.fillText('A', mx + 13 * uScale, tabTop + tabH * 0.50);
       c.fillText('B', mx + 13 * uScale, tabTop + tabH * 0.80);
      }
      clefPad = (measure.bar === 1 ? 44 : 28) * uScale + ksExtra;
     }
     c.strokeStyle = pal.ink;
     if (measure.isFinalBar) {
      c.lineWidth = 1.1 * uScale;
      if (showStd) { c.beginPath(); c.moveTo(mx + mw - 5 * uScale, s5Top); c.lineTo(mx + mw - 5 * uScale, s5Bot); c.stroke(); }
      if (showTab) { c.beginPath(); c.moveTo(mx + mw - 5 * uScale, tabTop); c.lineTo(mx + mw - 5 * uScale, tabBot); c.stroke(); }
      c.lineWidth = 3.2 * uScale;
      if (showStd) { c.beginPath(); c.moveTo(mx + mw - 1.5 * uScale, s5Top); c.lineTo(mx + mw - 1.5 * uScale, s5Bot); c.stroke(); }
      if (showTab) { c.beginPath(); c.moveTo(mx + mw - 1.5 * uScale, tabTop); c.lineTo(mx + mw - 1.5 * uScale, tabBot); c.stroke(); }
     } else {
      c.lineWidth = 1.15 * uScale;
      if (showStd) { c.beginPath(); c.moveTo(mx + mw, s5Top); c.lineTo(mx + mw, s5Bot); c.stroke(); }
      if (showTab) { c.beginPath(); c.moveTo(mx + mw, tabTop); c.lineTo(mx + mw, tabBot); c.stroke(); }
     }
     if (!state._activeOverlayFlags || state._activeOverlayFlags.barNum) {
      c.font = `italic 500 ${Math.round(10 * uScale)}px ${titleFont}`;
      c.fillStyle = pal.inkSub; c.textAlign = 'left'; c.textBaseline = 'bottom';
      c.fillText(String(measure.bar), mx + 3 * uScale, my - 3 * uScale);
     }
     if (measure.sectionLabel && (!state._activeOverlayFlags || state._activeOverlayFlags.lyricsFingering)) {
      c.save();
      c.font = `700 ${Math.round(9.8 * uScale)}px Inter, "Noto Sans SC", sans-serif`;
      const sw = c.measureText(measure.sectionLabel).width + 8 * uScale;
      const sx = mx + 18 * uScale, sy = my - 17 * uScale;
      c.fillStyle = hexToRgbaStr(pal.accent || '#0071E3', 0.14);
      c.fillRect(sx, sy, sw, 13 * uScale);
      c.fillStyle = pal.accent || '#0071E3';
      c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(measure.sectionLabel, sx + 4 * uScale, sy + 6.5 * uScale);
      c.restore();
     }
     const mIdxForChord = score.measures.indexOf(measure);
     const prevMeasureObj = mIdxForChord > 0 ? score.measures[mIdxForChord - 1] : null;
     const isChordChange = Boolean(measure.chord && (!prevMeasureObj || prevMeasureObj.chord !== measure.chord || mIdxForChord === 0));
     if (state.showAnnotations) {
      if (measure.chord && (!state._activeOverlayFlags || state._activeOverlayFlags.chordName)) {
       const chordX = mx + clefPad;
       const chordY = my - 15 * uScale;
       c.font = `700 ${Math.round(13.5 * uScale * state.titleScale)}px ${titleFont}`;
       c.fillStyle = isActiveBar ? pal.accent : pal.ink;
       c.fillText(measure.chord, chordX, chordY);
       if (state.showChordDiagrams && isChordChange && my > 48 * uScale) {
        const diag = (Array.isArray(measure.chordFrets) && measure.chordFrets.length === 6) ? { name: measure.chord, baseFret: 1, frets: measure.chordFrets } : (measure._smartDiagram || buildSmartChordDiagram(measure.chord, measure, score));
        const diagScale = 0.54 * uScale;
        const textW = c.measureText(measure.chord).width;
        drawChordDiagramMini(c, { ...diag, name: '' }, chordX + textW + 8 * uScale, my - 30 * uScale, diagScale, isActiveBar ? pal.accent : pal.ink, pal.inkSub, titleFont);
       }
       if (!state.isExporting && mainCanvas._currentVirtScale && mIdxForChord >= 0) {
        const vs = mainCanvas._currentVirtScale;
        mainCanvas._hitChords = mainCanvas._hitChords || [];
        mainCanvas._hitChords.push({
         mIdx: mIdxForChord,
         chord: measure.chord,
         x0: (chordX - 6 * uScale) * vs,
         x1: (chordX + 68 * uScale) * vs,
         y0: (my - 36 * uScale) * vs,
         y1: (my - 2 * uScale) * vs
        });
       }
      }
      if (measure.bar === 1 && score.capo > 0) {
       c.font = `500 ${Math.round(10.5 * uScale)}px ${titleFont}`;
       c.fillStyle = pal.ink;
       c.fillText(`Capo. fret ${score.capo}`, mx + clefPad, my - 6 * uScale);
      }
      if (score.letRing && showStd && showTab) {
       const lrY = s5Bot + gapMid * 0.42;
       let lrX0 = mx + 6 * uScale;
       if (measure.bar === 1) {
        c.font = `italic 500 ${Math.round(10.5 * uScale)}px ${titleFont}`;
        c.fillStyle = pal.ink;
        c.fillText('let ring', mx + clefPad - 6 * uScale, lrY + 3 * uScale);
        lrX0 = mx + clefPad + 32 * uScale;
       }
       c.save();
       c.setLineDash([3.5 * uScale, 3.5 * uScale]);
       c.strokeStyle = pal.inkSub; c.lineWidth = 1.0 * uScale;
       c.beginPath(); c.moveTo(lrX0, lrY); c.lineTo(mx + mw - 6 * uScale, lrY); c.stroke();
       c.restore();
      }
     }
     const usableW = Math.max(40, mw - clefPad - 14 * uScale);
     const mEffBeatsStd = getMeasureEffectiveBeats(measure, score);
     const beatToX = (b) => mx + clefPad + (b / Math.max(0.5, mEffBeatsStd)) * usableW;
     if (measure.leadingRestBeats && measure.leadingRestBeats >= 1 && showStd) {
      const rx = beatToX(0.35);
      const midLineY = s5Top + 2 * s5Gap;
      c.fillStyle = pal.ink;
      c.fillRect(rx, midLineY - 3.6 * uScale, 9 * uScale, 3.6 * uScale);
      if (measure.leadingRestBeats === 3) {
       c.beginPath(); c.arc(rx + 13 * uScale, midLineY - 2 * uScale, 1.7 * uScale, 0, Math.PI * 2); c.fill();
      }
     }
     const minSpacingPx = usableW / Math.max(4, measure.events.length + 1);
     const densityFactor = Math.min(1.0, Math.max(0.76, minSpacingPx / (15 * uScale)));
     const mIdxInScore = score.measures.indexOf(measure.sourceMeasure||measure);
     const isDrumScore = measure.projectedTrack==='drums'||score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit';
     if (measure.multiRestBars && measure.multiRestBars > 1 && showStd) {
      const midY5 = s5Top + 2 * s5Gap;
      const barX0 = mx + clefPad + usableW * 0.16;
      const barX1 = mx + clefPad + usableW * 0.84;
      c.fillStyle = pal.ink;
      c.fillRect(barX0, midY5 - 2.6 * uScale, Math.max(18 * uScale, barX1 - barX0), 5.2 * uScale);
      c.fillRect(barX0, s5Top + s5Gap, 1.8 * uScale, s5Gap * 2);
      c.fillRect(barX1 - 1.8 * uScale, s5Top + s5Gap, 1.8 * uScale, s5Gap * 2);
      c.font = `700 ${Math.round(13 * uScale)}px ${tabFont}`;
      c.textAlign = 'center'; c.textBaseline = 'bottom';
      c.fillText(String(measure.multiRestBars), (barX0 + barX1) * 0.5, s5Top - 3 * uScale);
      c.restore();
      return { clefPad, usableW, sysBot };
     }
     const renderedEvents = measure.events.map((ev, eIdx) => {
      const ex = beatToX(ev.beat);
      const isHit = isActiveBar && activeBeat >= ev.beat - 0.04 && activeBeat < ev.beat + Math.max(0.22, ev.dur * 0.95);
      const isSelectedForEdit = (state.tapEditMode || state.activeMobileTab === 'editor') && state.edSelectedBarIdx === mIdxInScore && state.edSelectedEvIdx === eIdx;
      if (ev.isRestEvent || !ev.notes || ev.notes.length === 0) {
       const mid5Y = s5Top + 2 * s5Gap;
       return { ev, eIdx, ex, isHit, isSelectedForEdit, isRest: true, pitchItems: [], topNoteY: mid5Y, botNoteY: mid5Y, stemDown: false, stemEndY: mid5Y };
      }
      let minStep = 99, maxStep = -99;
      const pitchItems = ev.notes.map((n, nIdx) => {
       if (isDrumScore && n.step !== undefined) {
        minStep = Math.min(minStep, n.step);
        maxStep = Math.max(maxStep, n.step);
        const isCym = n.drumRole === 'crash' || n.drumRole === 'hihat' || n.drumRole === 'hihat_open' || n.drumRole === 'ride';
        const isGhost = Boolean(n.ghost || n.drumRole === 'snare_ghost');
        return { ...n, nIdx, midi: 0, step: n.step, isSharp: false, isDead: isCym, isGhost, isOpenCym: n.drumRole === 'hihat_open', isCrash: n.drumRole === 'crash' };
       }
       if (n.isDead) {
        const resolvedFret = n.isPluckX ? resolveChordFretForString(measure, score, n.str) : -1;
        if (n.isPluckX && resolvedFret >= 0) {
         const midiP = (tuningMidi[n.str - 1] || 52) + (score.capo || 0) + resolvedFret;
         const infoP = midiToDiatonicStepAndSharp(midiP);
         minStep = Math.min(minStep, infoP.step);
         maxStep = Math.max(maxStep, infoP.step);
         return { ...n, nIdx, midi: midiP, step: infoP.step, isSharp: infoP.isSharp, isDead: true, resolvedFret };
        }
        const deadStep = 8 - n.str;
        minStep = Math.min(minStep, deadStep);
        maxStep = Math.max(maxStep, deadStep);
        return { ...n, nIdx, midi: 0, step: deadStep, isSharp: false, isDead: true };
       }
       const capOff = state.concertPitchStaff ? (score.capo || 0) : 0;
       const isGtr = score.notationKind !== 'jianpu_grand' && score.notationKind !== 'jianpu' && score.notationKind !== 'staff5_only';
       const midi = (!isGtr && typeof n.midi === 'number' && n.midi > 0) ? (n.midi + capOff - 12) : ((tuningMidi[n.str - 1] || 52) + capOff + n.fret);
       const info = midiToDiatonicStepAndSharp(midi);
       minStep = Math.min(minStep, info.step);
       maxStep = Math.max(maxStep, info.step);
       return { ...n, nIdx, midi, step: info.step, isSharp: info.isSharp, isDead: false };
      });
      const topNoteY = s5Bot - maxStep * (s5Gap * 0.5);
      const botNoteY = s5Bot - minStep * (s5Gap * 0.5);
      const stemDown = isDrumScore ? (maxStep <= 2) : ((minStep + maxStep) * 0.5 >= 3.5);
      const stemEndY = stemDown ? (botNoteY + 21 * uScale) : (topNoteY - 22 * uScale);
      return { ev, eIdx, ex, isHit, isSelectedForEdit, isRest: false, pitchItems, topNoteY, botNoteY, stemDown, stemEndY };
     });
     if (showStd) {
      let idx = 0;
      while (idx < renderedEvents.length) {
       const first = renderedEvents[idx];
       if (first.isRest) { idx++; continue; }
       if (first.ev.dur > 0.52) {
        const sx = first.stemDown ? (first.ex - 4.0 * uScale * densityFactor) : (first.ex + 4.0 * uScale * densityFactor);
        c.strokeStyle = first.isHit ? pal.accent : pal.ink;
        c.lineWidth = 1.15 * uScale;
        c.beginPath();
        c.moveTo(sx, first.stemDown ? first.topNoteY : first.botNoteY);
        c.lineTo(sx, first.stemEndY);
        c.stroke();
        idx++;
        continue;
       }
       const beatBucket = Math.floor(first.ev.beat + 0.001);
       const group = [first];
       let j = idx + 1;
       while (j < renderedEvents.length && !renderedEvents[j].isRest && renderedEvents[j].ev.dur <= 0.52 && Math.floor(renderedEvents[j].ev.beat + 0.001) === beatBucket) {
        group.push(renderedEvents[j]);
        j++;
       }
       const groupStemDown = group[0].stemDown;
       const beamY0 = groupStemDown
        ? Math.max(...group.map(g => g.botNoteY)) + 20 * uScale
        : Math.min(...group.map(g => g.topNoteY)) - 21 * uScale;
       const slope = group.length > 1
        ? Math.max(-6 * uScale, Math.min(6 * uScale, (group[group.length - 1].topNoteY - group[0].topNoteY) * 0.25))
        : 0;
       group.forEach((g, k) => {
        const tFrac = group.length > 1 ? k / (group.length - 1) : 0;
        const by = beamY0 + slope * tFrac;
        g.beamAttachY = by;
        g.stemX = groupStemDown ? (g.ex - 4.0 * uScale * densityFactor) : (g.ex + 4.0 * uScale * densityFactor);
        c.strokeStyle = g.isHit ? pal.accent : pal.ink;
        c.lineWidth = 1.1 * uScale;
        c.beginPath();
        c.moveTo(g.stemX, groupStemDown ? g.topNoteY : g.botNoteY);
        c.lineTo(g.stemX, by);
        c.stroke();
       });
       if (group.length >= 2) {
        c.strokeStyle = pal.ink;
        c.lineWidth = 3.0 * uScale;
        c.beginPath();
        c.moveTo(group[0].stemX, group[0].beamAttachY);
        c.lineTo(group[group.length - 1].stemX, group[group.length - 1].beamAttachY);
        c.stroke();
        const beamOffset = groupStemDown ? (-4.6 * uScale) : (4.6 * uScale);
        for (let k = 0; k < group.length; k++) {
         if (group[k].ev.dur <= 0.26) {
          const hasNext16 = k + 1 < group.length && group[k + 1].ev.dur <= 0.26;
          const hasPrev16 = k > 0 && group[k - 1].ev.dur <= 0.26;
          c.lineWidth = 2.6 * uScale;
          c.beginPath();
          if (hasNext16) {
           c.moveTo(group[k].stemX, group[k].beamAttachY + beamOffset);
           c.lineTo(group[k + 1].stemX, group[k + 1].beamAttachY + beamOffset);
          } else if (!hasPrev16) {
           const stub = (k === group.length - 1 ? -6.5 : 6.5) * uScale * densityFactor;
           c.moveTo(group[k].stemX, group[k].beamAttachY + beamOffset);
           c.lineTo(group[k].stemX + stub, group[k].beamAttachY + beamOffset);
          }
          c.stroke();
         }
        }
       } else {
        const g = group[0];
        c.strokeStyle = g.isHit ? pal.accent : pal.ink;
        c.lineWidth = 1.7 * uScale;
        c.beginPath();
        c.moveTo(g.stemX, g.beamAttachY);
        c.quadraticCurveTo(g.stemX + 6.5 * uScale, g.beamAttachY + (groupStemDown ? -5 : 5) * uScale, g.stemX + 5 * uScale, g.beamAttachY + (groupStemDown ? -10 : 10) * uScale);
        c.stroke();
       }
       idx = j;
      }
     }
     renderedEvents.forEach((re) => {
      const { ev, ex, isHit, pitchItems } = re;
      if (showStd) {
       pitchItems.forEach((p) => {
        const ny = s5Bot - p.step * (s5Gap * 0.5);
        c.strokeStyle = pal.ink; c.lineWidth = 1.0 * uScale;
        if (p.step <= -2) {
         for (let s = -2; s >= p.step; s -= 2) {
          const ly = s5Bot - s * (s5Gap * 0.5);
          c.beginPath(); c.moveTo(ex - 7.0 * uScale * densityFactor, ly); c.lineTo(ex + 7.0 * uScale * densityFactor, ly); c.stroke();
         }
        } else if (p.step >= 10) {
         for (let s = 10; s <= p.step; s += 2) {
          const ly = s5Bot - s * (s5Gap * 0.5);
          c.beginPath(); c.moveTo(ex - 7.0 * uScale * densityFactor, ly); c.lineTo(ex + 7.0 * uScale * densityFactor, ly); c.stroke();
         }
        }
        if (p.isSharp) {
         c.font = `700 ${Math.round(10.5 * uScale * densityFactor)}px serif`;
         c.fillStyle = isHit ? pal.accent : pal.ink;
         c.textAlign = 'right'; c.textBaseline = 'middle';
         c.fillText('♯', ex - 5.2 * uScale * densityFactor, ny);
        }
        if (p.isDead) {
         if(!state.isExporting && mIdxInScore>=0 && c.canvas===mainCanvas){const v=mainCanvas._currentVirtScale;mainCanvas._hitNotes.push({mIdx:mIdxInScore,eIdx:re.eIdx,nIdx:p.nIdx,kind:'staff',event:ev,note:ev.notes[p.nIdx],x0:(ex-6*uScale)*v,x1:(ex+6*uScale)*v,y0:(ny-4*uScale)*v,y1:(ny+4*uScale)*v});}
         c.save();
         c.strokeStyle = isHit ? pal.accent : pal.ink;
         c.lineWidth = 1.5 * uScale;
         const xr = 3.4 * uScale * densityFactor;
         c.beginPath();
         c.moveTo(ex - xr, ny - xr); c.lineTo(ex + xr, ny + xr);
         c.moveTo(ex + xr, ny - xr); c.lineTo(ex - xr, ny + xr);
         c.stroke();
         c.restore();
        } else {
         const isSelNote5 = (state.tapEditMode || state.activeWorkspace === 'editor') && mIdxInScore === state.edSelectedBarIdx && re.eIdx === state.edSelectedEvIdx && p.nIdx === state.edSelectedNoteIdx;
         c.save();
         const gMul = p.isGhost ? 0.78 : 1.0;
         const nhRx = 4.3 * uScale * densityFactor * gMul;
         const nhRy = 3.1 * uScale * densityFactor * gMul;
         c.translate(ex, ny); c.rotate(-0.30);
         c.beginPath(); c.ellipse(0, 0, nhRx, nhRy, 0, 0, Math.PI * 2);
         const nhCol = isSelNote5 ? '#D97706' : (isHit ? pal.accent : pal.ink);
         if (ev.dur >= 1.9) {
          c.strokeStyle = nhCol; c.lineWidth = (isSelNote5 ? 1.9 : 1.4) * uScale; c.stroke();
         } else {
          c.fillStyle = nhCol;
          if (p.isGhost && !isHit && !isSelNote5) c.globalAlpha = 0.78;
          c.fill();
         }
         c.restore();
         if (state.staff5NoteHelper && state.staff5NoteHelper !== 'off' && !p.isDead && !isDrumScore) {
          const keyInf = resolveScoreJianpuKeyInfo(score);
          const wm5 = p.midi + 12;
          const hTxt = state.staff5NoteHelper === 'jianpu'
           ? (() => { const jd = midiToJianpuDegree(wm5, keyInf.tonicPc); return `${jd.sharp ? '♯' : ''}${jd.num}`; })()
           : NOTE_NAMES_12[((wm5 % 12) + 12) % 12];
          c.font = `700 ${Math.max(7, Math.round(7.8 * uScale))}px Inter, sans-serif`;
          c.fillStyle = pal.accent;
          c.textAlign = 'left'; c.textBaseline = 'middle';
          c.fillText(hTxt, ex + nhRx + 2.2 * uScale, ny);
         }
         if (!state.isExporting && mainCanvas._currentVirtScale && mIdxInScore >= 0 && p.nIdx !== undefined) {
          const vs5 = mainCanvas._currentVirtScale;
          mainCanvas._hitNotes = mainCanvas._hitNotes || [];
          mainCanvas._hitNotes.push({
           mIdx: mIdxInScore, eIdx: re.eIdx, nIdx: p.nIdx, str: p.str || 1, kind:'staff', event:ev, note:ev.notes[p.nIdx],
           x0: (ex - nhRx * 1.8) * vs5, x1: (ex + nhRx * 1.8) * vs5,
           y0: (ny - nhRy * 2.0) * vs5, y1: (ny + nhRy * 2.0) * vs5
          });
         }
         if (p.isGhost) {
          c.save();
          c.font = `600 ${Math.max(8, Math.round(9.2 * uScale * densityFactor))}px Inter, sans-serif`;
          c.fillStyle = isHit ? pal.accent : pal.inkSub;
          c.textBaseline = 'middle';
          c.textAlign = 'right';
          c.fillText('(', ex - 4.5 * uScale * densityFactor, ny + 0.3 * uScale);
          c.textAlign = 'left';
          c.fillText(')', ex + 4.5 * uScale * densityFactor, ny + 0.3 * uScale);
          c.restore();
         }
        }
       });
      }
      if (showTab) {
       const digitPx = Math.max(9, Math.round(state.tabFontSize * uScale * densityFactor));
       pitchItems.forEach((p) => {
        const ty = tabTop + (p.str - 1) * tabGap;
        const rawFretTxt = p.isDead ? '×' : (ev.tech === 'harmonic' ? `<${p.fret}>` : String(p.fret));
        const txt = p.isTiedDest ? `(${rawFretTxt})` : rawFretTxt;
        const maskW = (txt.length > 1 ? 13.2 : 9.0) * (state.tabFontSize / 13) * uScale * densityFactor;
        const maskH = 11.2 * (state.tabFontSize / 13) * uScale;
        if (pal.bg) {
         c.fillStyle = isHit ? pal.accent : pal.bg;
         c.fillRect(ex - maskW * 0.5, ty - maskH * 0.5, maskW, maskH);
        } else {
         c.clearRect(ex - maskW * 0.5, ty - maskH * 0.5, maskW, maskH);
         if (isHit) {
          c.fillStyle = pal.accent;
          c.fillRect(ex - maskW * 0.5, ty - maskH * 0.5, maskW, maskH);
         }
        }
        const isSelTabNote = (state.tapEditMode || state.activeWorkspace === 'editor') && mIdxInScore === state.edSelectedBarIdx && re.eIdx === state.edSelectedEvIdx && (p.nIdx === state.edSelectedNoteIdx || p.str === state.edSelectedStr);
        if (isSelTabNote && !isHit) {
         c.save();
         c.strokeStyle = '#F59E0B'; c.lineWidth = 1.5 * uScale;
         c.strokeRect(ex - maskW * 0.52, ty - digitPx * 0.52, maskW * 1.04, digitPx * 1.04);
         c.restore();
        }
        const isSecVoice = (state.voiceDisplayMode === 'merged') && (p.voiceIdx >= 1);
        c.font = `${p.isTiedDest ? '500' : '600'} ${digitPx}px ${tabFont}`;
        c.fillStyle = isHit ? '#FFFFFF' : (isSelTabNote ? '#D97706' : (isSecVoice ? pal.accent : pal.ink));
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(txt, ex, ty + 0.5 * uScale);
        if (!state.isExporting && mainCanvas._currentVirtScale && mIdxInScore >= 0) {
         const vsT = mainCanvas._currentVirtScale;
         mainCanvas._hitNotes = mainCanvas._hitNotes || [];
         mainCanvas._hitNotes.push({
          mIdx: mIdxInScore, eIdx: re.eIdx, nIdx: p.nIdx, str: p.str || 1, kind:'tab', event:ev, note:ev.notes[p.nIdx],
          x0: (ex - Math.max(8, maskW * 0.6)) * vsT, x1: (ex + Math.max(8, maskW * 0.6)) * vsT,
          y0: (ty - tabGap * 0.48) * vsT, y1: (ty + tabGap * 0.48) * vsT
         });
        }
       });
      }
      if (re.isRest) {
       const d = ev.dur;
       if (showStd) {
        const mid5 = s5Top + 2 * s5Gap;
        if(!state.isExporting && mIdxInScore>=0 && c.canvas===mainCanvas){const v=mainCanvas._currentVirtScale;mainCanvas._hitNotes.push({mIdx:mIdxInScore,eIdx:re.eIdx,nIdx:-1,kind:'staff',event:ev,note:null,x0:(ex-6*uScale)*v,x1:(ex+6*uScale)*v,y0:(mid5-7*uScale)*v,y1:(mid5+7*uScale)*v});}
        c.fillStyle = isHit ? pal.accent : pal.ink;
        c.strokeStyle = isHit ? pal.accent : pal.ink;
        if (d >= 1.8) {
         c.fillRect(ex - 4.5 * uScale, mid5 - (d >= 3.5 ? 0 : 3.5 * uScale), 9 * uScale, 3.5 * uScale);
        } else if (d >= 0.85) {
         c.lineWidth = 1.6 * uScale;
         c.beginPath();
         c.moveTo(ex - 2 * uScale, mid5 - 6 * uScale);
         c.lineTo(ex + 2.5 * uScale, mid5 - 1.5 * uScale);
         c.lineTo(ex - 2 * uScale, mid5 + 2.5 * uScale);
         c.quadraticCurveTo(ex + 2 * uScale, mid5 + 6.5 * uScale, ex - 1.5 * uScale, mid5 + 8 * uScale);
         c.stroke();
        } else {
         c.lineWidth = 1.4 * uScale;
         c.beginPath(); c.arc(ex - 1.5 * uScale, mid5 - 2.5 * uScale, 1.8 * uScale, 0, Math.PI * 2); c.fill();
         c.beginPath(); c.moveTo(ex + 1.5 * uScale, mid5 - 3.5 * uScale); c.lineTo(ex - 2 * uScale, mid5 + 5.5 * uScale); c.stroke();
        }
       }
       if (showTab) {
        const midTab = tabTop + tabH * 0.5;
        c.font = `700 ${Math.round(12 * uScale)}px ${tabFont}`;
        c.fillStyle = isHit ? pal.accent : pal.inkSub;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(d >= 1.8 ? '𝄻' : (d >= 0.85 ? '𝄽' : '𝄾'), ex, midTab);
       }
      }
      if (ev.remark && (!state._activeOverlayFlags || state._activeOverlayFlags.lyricsFingering)) {
       c.save();
       const remPx = Math.max(9, Math.round(10.5 * uScale));
       c.font = `700 ${remPx}px Inter, "Noto Sans SC", sans-serif`;
       const rw = c.measureText(ev.remark).width + 7 * uScale;
       const remX = ex;
       const ryMid = (showStd && showTab) ? ((s5Bot + tabTop) * 0.5) : ((showStd ? s5Top : tabTop) - 28 * uScale);
       c.fillStyle = 'rgba(254, 243, 199, 0.94)';
       if (c.roundRect) { c.beginPath(); c.roundRect(remX - rw * 0.5, ryMid - 6.8 * uScale, rw, 13.6 * uScale, 4 * uScale); c.fill(); }
       else c.fillRect(remX - rw * 0.5, ryMid - 6.8 * uScale, rw, 13.6 * uScale);
       c.strokeStyle = 'rgba(217, 119, 6, 0.45)'; c.lineWidth = 0.9 * uScale; c.stroke();
       c.fillStyle = '#B45309';
       c.textAlign = 'center'; c.textBaseline = 'middle';
       c.fillText(ev.remark, remX, ryMid + 0.3 * uScale);
       c.restore();
      }
      if (state.showAnnotations && !re.isRest) {
       const prevRe = re.eIdx > 0 ? renderedEvents[re.eIdx - 1] : null;
       const techTopY = (showTab ? tabTop : s5Top) - 9 * uScale;
       c.fillStyle = pal.accent;
       c.strokeStyle = pal.ink;
       if ((ev.tech === 'hammer' || ev.tech === 'pull') && prevRe && !prevRe.isRest) {
        const arcY = (showTab ? tabTop : s5Top) - 5 * uScale;
        const midX = (prevRe.ex + ex) * 0.5;
        c.save();
        c.strokeStyle = pal.ink; c.lineWidth = 1.2 * uScale;
        c.beginPath();
        c.moveTo(prevRe.ex + 2 * uScale, arcY + 2 * uScale);
        c.quadraticCurveTo(midX, arcY - 7 * uScale, ex - 2 * uScale, arcY + 2 * uScale);
        c.stroke();
        c.font = `700 ${Math.round(9 * uScale)}px Inter, sans-serif`;
        c.fillStyle = pal.ink; c.textAlign = 'center'; c.textBaseline = 'bottom';
        c.fillText(ev.tech === 'hammer' ? 'H' : 'P', midX, arcY - 4 * uScale);
        c.restore();
       } else if (ev.tech === 'hammer' || ev.tech === 'pull') {
        c.font = `700 ${Math.round(9.5 * uScale)}px Inter, sans-serif`;
        c.textAlign = 'center'; c.fillText(ev.tech === 'hammer' ? 'H' : 'P', ex, techTopY);
       }
       if (ev.tech === 'slide_up' || ev.tech === 'slide_down') {
        const sx0 = prevRe ? Math.max(prevRe.ex + 5 * uScale, ex - 13 * uScale) : (ex - 10 * uScale);
        const syBase = showTab && pitchItems[0] ? (tabTop + (pitchItems[0].str - 1) * tabGap) : (s5Top + 2 * s5Gap);
        c.save();
        c.strokeStyle = pal.ink; c.lineWidth = 1.3 * uScale;
        c.beginPath();
        if (ev.tech === 'slide_up') { c.moveTo(sx0, syBase + 3.5 * uScale); c.lineTo(ex - 4.5 * uScale, syBase - 3.5 * uScale); }
        else { c.moveTo(sx0, syBase - 3.5 * uScale); c.lineTo(ex - 4.5 * uScale, syBase + 3.5 * uScale); }
        c.stroke();
        c.font = `italic 600 ${Math.round(8.5 * uScale)}px ${titleFont}`;
        c.fillStyle = pal.inkSub; c.textAlign = 'center';
        c.fillText('sl.', (sx0 + ex) * 0.5, techTopY);
        c.restore();
       }
       if (ev.tech === 'bend_full' || ev.tech === 'bend_half') {
        const by0 = showTab && pitchItems[0] ? (tabTop + (pitchItems[0].str - 1) * tabGap - 2 * uScale) : (s5Top + 6 * uScale);
        const byTop = (showTab ? tabTop : s5Top) - 11 * uScale;
        c.save();
        c.strokeStyle = pal.accent; c.fillStyle = pal.accent; c.lineWidth = 1.35 * uScale;
        c.beginPath();
        c.moveTo(ex + 4 * uScale, by0);
        c.quadraticCurveTo(ex + 9 * uScale, by0 - 4 * uScale, ex + 8 * uScale, byTop);
        c.stroke();
        c.beginPath();
        c.moveTo(ex + 8 * uScale, byTop - 2 * uScale);
        c.lineTo(ex + 5.5 * uScale, byTop + 2.5 * uScale);
        c.lineTo(ex + 10.5 * uScale, byTop + 2.5 * uScale);
        c.closePath(); c.fill();
        c.font = `600 ${Math.round(8.5 * uScale)}px Inter, sans-serif`;
        c.textAlign = 'center';
        c.fillText(ev.tech === 'bend_full' ? 'full' : '½', ex + 8 * uScale, byTop - 3.5 * uScale);
        c.restore();
       }
       if (ev.tech === 'tap' || ev.tech === 'harmonic') {
        c.font = `700 ${Math.round(9.5 * uScale)}px Inter, sans-serif`;
        c.fillStyle = pal.accent; c.textAlign = 'center';
        c.fillText(ev.tech === 'harmonic' ? 'Ⓣ' : 'T', ex, techTopY);
       }
       if (ev.grace && pitchItems[0]) {
        const gx = ex - 7.5 * uScale;
        const gy = showTab ? (tabTop + (pitchItems[0].str - 1) * tabGap) : (s5Bot - pitchItems[0].step * (s5Gap * 0.5));
        c.font = `700 ${Math.round(8 * uScale)}px ${tabFont}`;
        c.fillStyle = pal.inkSub; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(String(Math.max(0, pitchItems[0].fret - 2)), gx, gy);
       }
       if (ev.vibrato) {
        c.font = `700 ${Math.round(9 * uScale)}px monospace`;
        c.fillStyle = pal.inkSub; c.textAlign = 'center';
        c.fillText('~~~', ex, techTopY - 6 * uScale);
       }
       if (ev.arpeggio && showTab) {
        c.save();
        c.strokeStyle = pal.inkSub; c.lineWidth = 1.2 * uScale;
        const ax = ex - 7.2 * uScale;
        c.beginPath();
        for (let wy = tabTop + 2 * uScale; wy <= tabBot - 2 * uScale; wy += 4 * uScale) {
         c.lineTo(ax + (Math.round(wy / (4 * uScale)) % 2 === 0 ? -1.4 : 1.4) * uScale, wy);
        }
        c.stroke();
        c.beginPath();
        c.moveTo(ax, tabTop - 2 * uScale);
        c.lineTo(ax - 2.5 * uScale, tabTop + 2.5 * uScale);
        c.lineTo(ax + 2.5 * uScale, tabTop + 2.5 * uScale);
        c.closePath(); c.fillStyle = pal.inkSub; c.fill();
        c.restore();
       }
       if (ev.accent) {
        c.font = `700 ${Math.round(11 * uScale)}px Inter, sans-serif`;
        c.fillStyle = pal.ink; c.textAlign = 'center';
        c.fillText('>', ex, (showStd ? s5Top : tabTop) - 5 * uScale);
       }
       if (ev.tech === 'strum_down' || ev.tech === 'strum_up') {
        const stTop = showTab ? tabTop + 2 * uScale : s5Top + 2 * uScale;
        const stBot = showTab ? tabBot - 2 * uScale : s5Bot - 2 * uScale;
        const sxA = ex - 7.5 * uScale;
        c.save();
        c.strokeStyle = isHit ? pal.accent : pal.ink;
        c.fillStyle = isHit ? pal.accent : pal.ink;
        c.lineWidth = 1.5 * uScale;
        c.beginPath(); c.moveTo(sxA, stTop); c.lineTo(sxA, stBot); c.stroke();
        c.beginPath();
        if (ev.tech === 'strum_down') {
         c.moveTo(sxA, stBot + 2.5 * uScale);
         c.lineTo(sxA - 2.8 * uScale, stBot - 2.5 * uScale);
         c.lineTo(sxA + 2.8 * uScale, stBot - 2.5 * uScale);
        } else {
         c.moveTo(sxA, stTop - 2.5 * uScale);
         c.lineTo(sxA - 2.8 * uScale, stTop + 2.5 * uScale);
         c.lineTo(sxA + 2.8 * uScale, stTop + 2.5 * uScale);
        }
        c.closePath(); c.fill();
        c.restore();
       }
       if (isDrumScore && showStd) {
        pitchItems.forEach((p) => {
         if (p.isOpenCym) {
          const oy = s5Bot - (p.step + 2.2) * (s5Gap * 0.5);
          c.beginPath(); c.arc(ex, oy, 2.5 * uScale, 0, Math.PI * 2);
          c.strokeStyle = isHit ? pal.accent : pal.ink; c.lineWidth = 1.2 * uScale; c.stroke();
         } else if (p.isCrash) {
          const cy = s5Bot - p.step * (s5Gap * 0.5);
          c.beginPath(); c.arc(ex, cy, 4.2 * uScale, 0, Math.PI * 2);
          c.strokeStyle = isHit ? pal.accent : pal.ink; c.lineWidth = 1.1 * uScale; c.stroke();
         }
        });
       }
       if (ev.dyn) {
        c.font = `italic 700 ${Math.round(11.5 * uScale)}px ${titleFont}`;
        c.fillStyle = pal.accent; c.textAlign = 'center';
        c.fillText(ev.dyn, ex, sysBot + 12 * uScale);
       }
      }
      if (ev.lyric || ev.lyric2) {
       const lyrPx = Math.max(10, Math.round(12.2 * uScale));
       c.font = `600 ${lyrPx}px ${tabFont}`;
       c.fillStyle = isHit ? pal.accent : pal.ink;
       c.textAlign = 'center'; c.textBaseline = 'top';
       const lyBase = sysBot + 6 * uScale;
       if (ev.lyric) c.fillText(ev.lyric, ex, lyBase);
       if (ev.lyric2) {
        c.fillStyle = isHit ? pal.accent : pal.inkSub;
        c.fillText(ev.lyric2, ex, lyBase + lyrPx + 2 * uScale);
       }
      }
      if (re.isSelectedForEdit && !state.isExporting) {
       c.save();
       c.strokeStyle = 'rgba(0, 113, 227, 0.45)';
       c.fillStyle = 'rgba(0, 113, 227, 0.06)';
       c.lineWidth = 1.3 * uScale;
       c.setLineDash([3 * uScale, 2 * uScale]);
       const boxW = 16 * uScale;
       c.fillRect(ex - boxW * 0.5, my - 5 * uScale, boxW, (sysBot - my) + 10 * uScale);
       c.strokeRect(ex - boxW * 0.5, my - 5 * uScale, boxW, (sysBot - my) + 10 * uScale);
       c.setLineDash([]);
       if (showTab && state.edSelectedStr >= 1 && state.edSelectedStr <= numStrings) {
        const selY = tabTop + (state.edSelectedStr - 1) * tabGap;
        c.strokeStyle = '#0071E3';
        c.fillStyle = 'rgba(0, 113, 227, 0.16)';
        c.lineWidth = 2.0 * uScale;
        const cw = 15 * uScale, ch = Math.max(11 * uScale, tabGap * 0.92);
        c.beginPath();
        if (c.roundRect) c.roundRect(ex - cw * 0.5, selY - ch * 0.5, cw, ch, 4 * uScale);
        else c.rect(ex - cw * 0.5, selY - ch * 0.5, cw, ch);
        c.fill();
        c.stroke();
       }
       c.restore();
      }
      if (!state.isExporting && mainCanvas._currentVirtScale && mIdxInScore >= 0) {
       const vs = mainCanvas._currentVirtScale;
       mainCanvas._hitEvents.push({
        mIdx: mIdxInScore,
        eIdx: re.eIdx,
        x0: (ex - 12 * uScale) * vs,
        x1: (ex + 12 * uScale) * vs,
        y0: (my - 10 * uScale) * vs,
        y1: (sysBot + 10 * uScale) * vs,
        tabTopPx: showTab ? tabTop * vs : null,
        tabGapPx: showTab ? tabGap * vs : null,
        numStrings
       });
      }
     });
     let tabRhythmBottomY = sysBot;
     if (!showStd && showTab && renderedEvents.length > 0) {
      const stemBotY = tabBot + 15 * uScale;
      tabRhythmBottomY = stemBotY + 3 * uScale;
      let bIdx = 0;
      while (bIdx < renderedEvents.length) {
       const first = renderedEvents[bIdx];
       if (first.isRest) { bIdx++; continue; }
       const getLowestStrY = (reObj) => {
        const maxS = Math.max(...reObj.pitchItems.map(p => p.str || 1));
        return tabTop + (Math.min(numStrings, maxS) - 1) * tabGap + 5.5 * uScale;
       };
       if (first.ev.dur > 0.55) {
        c.strokeStyle = first.isHit ? pal.accent : pal.inkSub;
        c.lineWidth = 1.05 * uScale;
        c.beginPath();
        c.moveTo(first.ex, getLowestStrY(first));
        c.lineTo(first.ex, stemBotY);
        c.stroke();
        bIdx++;
        continue;
       }
       const beatBucket = Math.floor(first.ev.beat + 0.02);
       const grp = [first];
       let jj = bIdx + 1;
       while (jj < renderedEvents.length && !renderedEvents[jj].isRest && renderedEvents[jj].ev.dur <= 0.55 && Math.floor(renderedEvents[jj].ev.beat + 0.02) === beatBucket) {
        grp.push(renderedEvents[jj]);
        jj++;
       }
       grp.forEach((g) => {
        c.strokeStyle = g.isHit ? pal.accent : pal.inkSub;
        c.lineWidth = 1.0 * uScale;
        c.beginPath();
        c.moveTo(g.ex, getLowestStrY(g));
        c.lineTo(g.ex, stemBotY);
        c.stroke();
       });
       if (grp.length >= 2) {
        c.strokeStyle = pal.ink;
        c.lineWidth = 2.4 * uScale;
        c.beginPath();
        c.moveTo(grp[0].ex, stemBotY);
        c.lineTo(grp[grp.length - 1].ex, stemBotY);
        c.stroke();
        for (let k = 0; k < grp.length; k++) {
         if (grp[k].ev.dur <= 0.30) {
          const hasNxt = k + 1 < grp.length && grp[k + 1].ev.dur <= 0.30;
          const hasPrv = k > 0 && grp[k - 1].ev.dur <= 0.30;
          c.lineWidth = 2.1 * uScale;
          c.beginPath();
          if (hasNxt) {
           c.moveTo(grp[k].ex, stemBotY - 3.8 * uScale);
           c.lineTo(grp[k + 1].ex, stemBotY - 3.8 * uScale);
          } else if (!hasPrv) {
           const st = (k === grp.length - 1 ? -5.5 : 5.5) * uScale * densityFactor;
           c.moveTo(grp[k].ex, stemBotY - 3.8 * uScale);
           c.lineTo(grp[k].ex + st, stemBotY - 3.8 * uScale);
          }
          c.stroke();
         }
        }
       }
       bIdx = jj;
      }
     }
     let finalSysBot = showTab ? tabRhythmBottomY : s5Bot;
     const useCoupledJianpuRow = showCoupledJianpu || (measure.vocalEvents && measure.vocalEvents.length > 0 && showTab);
     if (useCoupledJianpuRow) {
      const jSrcEvs = (measure.vocalEvents && measure.vocalEvents.length > 0 && !showCoupledJianpu) ? measure.vocalEvents : measure.events;
      const maxChd = (jSrcEvs || []).reduce((m0, e) => Math.max(m0, (e.notes || []).length), 1);
      const stackExtra = showCoupledJianpu && maxChd >= 2 ? Math.min(3, maxChd - 1) * 9.5 * uScale : 0;
      const vocMidY = finalSysBot + 17 * uScale + stackExtra;
      finalSysBot = vocMidY + 15 * uScale;
      if (showClefAndTime) {
       c.save();
       c.strokeStyle = pal.accent;
       c.lineWidth = 1.6 * uScale;
       c.beginPath();
       const brkTop = showStd ? s5Top : tabTop;
       c.moveTo(mx + 3 * uScale, brkTop);
       c.lineTo(mx - 2.5 * uScale, brkTop);
       c.lineTo(mx - 2.5 * uScale, vocMidY + 9 * uScale);
       c.lineTo(mx + 3 * uScale, vocMidY + 9 * uScale);
       c.stroke();
       if (measure.bar === 1 && showCoupledJianpu) {
        const kInf = resolveScoreJianpuKeyInfo(score);
        c.font = `700 ${Math.round(8.8 * uScale)}px ${tabFont}`;
        c.fillStyle = pal.accent; c.textAlign = 'left'; c.textBaseline = 'bottom';
        c.fillText(kInf.label.split(' ')[0], mx + 5 * uScale, vocMidY - 8 * uScale);
       }
       c.restore();
      }
      c.strokeStyle = pal.staffLine;
      c.lineWidth = 1.1 * uScale;
      c.beginPath();
      c.moveTo(mx + mw, vocMidY - 9 * uScale);
      c.lineTo(mx + mw, vocMidY + 9 * uScale);
      c.stroke();
      const vocNumPx = Math.max(10, Math.round(13.2 * uScale));
      drawSingleJianpuTrackRow(c, jSrcEvs, beatToX, vocMidY, vocNumPx, uScale * 0.88, pal, activeBeat, isActiveBar, score, tuningMidi, '#0071E3', mEffBeatsStd, mIdxInScore);
     } else if (false) {
      const vocMidY = tabRhythmBottomY + 15 * uScale;
      finalSysBot = vocMidY + 14 * uScale;
      if (showClefAndTime) {
       c.save();
       c.strokeStyle = pal.ink;
       c.lineWidth = 1.6 * uScale;
       c.beginPath();
       c.moveTo(mx + 3 * uScale, tabTop);
       c.lineTo(mx - 2 * uScale, tabTop);
       c.lineTo(mx - 2 * uScale, vocMidY + 8 * uScale);
       c.lineTo(mx + 3 * uScale, vocMidY + 8 * uScale);
       c.stroke();
       c.restore();
      }
      c.strokeStyle = pal.staffLine;
      c.lineWidth = 1.1 * uScale;
      c.beginPath();
      c.moveTo(mx + mw, vocMidY - 8 * uScale);
      c.lineTo(mx + mw, vocMidY + 8 * uScale);
      c.stroke();
      const vocNumPx = Math.max(10, Math.round(12.5 * uScale));
      drawSingleJianpuTrackRow(c, measure.vocalEvents, beatToX, vocMidY, vocNumPx, uScale * 0.86, pal, activeBeat, isActiveBar, score, tuningMidi, '#0071E3', mEffBeatsStd);
     }
     if (!state.isExporting && mainCanvas._currentVirtScale && mIdxInScore >= 0) {
      const vs = mainCanvas._currentVirtScale;
      mainCanvas._hitMeasures = mainCanvas._hitMeasures || [];
      mainCanvas._hitMeasures.push({
       mIdx: mIdxInScore,
       x0: (mx + clefPad) * vs,
       x1: (mx + mw) * vs,
       y0: my * vs,
       y1: (finalSysBot || sysBot) * vs,
       tabTopPx: showTab ? tabTop * vs : null,
       tabGapPx: showTab ? tabGap * vs : null,
       numStrings
      });
     }
     c.restore();
     return { clefPad, usableW, sysBot: finalSysBot || sysBot };
    }
    function renderMiniFretboard(c, x, y, w, h, activeNotes, capo, pal, uScale) {
     const score = getActiveScore();
     const numStrings = (TUNING_PRESETS[score.tuningKey] && TUNING_PRESETS[score.tuningKey].strings) || 6;
     const mode3d = state.neck3DMode || 'cinema3d';
     if (!state.showFretboard || mode3d === 'off') return;
     if (!state.isExporting && mainCanvas._currentVirtScale) {
      const vs = mainCanvas._currentVirtScale;
      mainCanvas._fretboardRect = { x0: x * vs, y0: y * vs, x1: (x + w) * vs, y1: (y + h) * vs };
     }
     c.save();
     c.beginPath();
     if (c.roundRect) c.roundRect(x, y, w, h, 12 * uScale);
     else c.rect(x, y, w, h);
     c.fillStyle = pal.cardBg;
     c.strokeStyle = pal.cardBorder;
     c.lineWidth = 1 * uScale;
     c.fill();
     c.stroke();
     c.clip();
     const maxFret = 19;
     const nowMs = performance.now();
     const zoom = Math.max(0.88, Math.min(1.85, state.neckZoom || 1.0));
     const panX = Math.max(-0.42, Math.min(0.42, state.neckPanX || 0.0));
     const userYaw = Math.max(-0.62, Math.min(0.62, state.neckTiltX || 0.0));
     const userPitch = Math.max(-0.36, Math.min(0.68, state.neckTiltY || 0.0));
     const isMoved = Math.abs(panX) > 0.015 || Math.abs(userYaw) > 0.015 || Math.abs(userPitch) > 0.015 || Math.abs(zoom - 1.0) > 0.03;
     if (mode3d === 'flat2d') {
      const padX = 24 * uScale, padY = 14 * uScale;
      const bw = (w - padX * 2) * zoom;
      const startX = x + padX + panX * w * 0.65 - (bw - (w - padX * 2)) * 0.5;
      const bh = h - padY * 2;
      const fw = bw / maxFret;
      const sg = bh / Math.max(1, numStrings - 1);
      c.strokeStyle = pal.ink; c.lineWidth = 2.6 * uScale;
      c.beginPath(); c.moveTo(startX, y + padY); c.lineTo(startX, y + padY + bh); c.stroke();
      for (let f = 1; f <= maxFret; f++) {
       const fx = startX + f * fw;
       c.strokeStyle = pal.staffLine; c.lineWidth = 0.9 * uScale;
       c.beginPath(); c.moveTo(fx, y + padY); c.lineTo(fx, y + padY + bh); c.stroke();
       const relF = f - (capo || 0);
       if (relF >= 1 && (relF <= 12 || [15, 17].includes(relF))) {
        c.font = `600 ${Math.round(7.6 * uScale)}px Inter, sans-serif`;
        c.fillStyle = [3, 5, 7, 9, 12, 15, 17].includes(relF) ? pal.ink : pal.inkSub;
        c.textAlign = 'center';
        c.fillText(String(relF), fx - fw * 0.5, y + h - 3 * uScale);
       }
      }
      if (capo > 0 && capo <= maxFret) {
       const capX = startX + capo * fw;
       c.strokeStyle = '#F59E0B'; c.lineWidth = 3.6 * uScale;
       c.beginPath(); c.moveTo(capX, y + padY - 2 * uScale); c.lineTo(capX, y + padY + bh + 2 * uScale); c.stroke();
      }
      for (let s = 0; s < numStrings; s++) {
       const sy = y + padY + s * sg;
       c.strokeStyle = pal.inkSub; c.lineWidth = (0.85 + s * 0.16) * uScale;
       c.beginPath(); c.moveTo(startX, sy); c.lineTo(startX + bw, sy); c.stroke();
      }
      activeNotes.forEach((n) => {
       if (n.str > numStrings) return;
       const isOpen = !n.isDead && (n.fret === 0);
       const absFret = (capo || 0) + (n.isDead ? 0 : n.fret);
       const sy = y + padY + (n.str - 1) * sg;
       const zeroX = capo > 0 ? (startX + capo * fw - 6 * uScale) : (startX - 8 * uScale);
       const cx = isOpen ? zeroX : (startX + (Math.min(maxFret, Math.max(1, absFret)) - 0.5) * fw);
       c.beginPath(); c.arc(cx, sy, 6.2 * uScale, 0, Math.PI * 2);
       c.fillStyle = isOpen ? '#0EA5E9' : (n.voiceIdx >= 1 ? '#F59E0B' : pal.accent);
       c.fill();
       c.font = `700 ${Math.round(8.2 * uScale)}px Inter, sans-serif`;
       c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle';
       c.fillText(n.isDead ? '×' : String(n.fret), cx, sy + 0.4 * uScale);
      });
      c.restore();
      return;
     }
     const isPov = mode3d === 'pov3d';
     const pitchTilt = userPitch + (isPov ? 0.50 : 0.32);
     const yawSkew = userYaw + (isPov ? 0.0 : -0.05);
     function projectNeck3D(u, v, zLift = 0) {
      const taper = 0.79 + 0.27 * u;
      const wy = v * taper;
      const centeredU = (u - 0.5) * zoom + 0.5 + panX;
      const depthZ = isPov
       ? (1.26 - 0.36 * Math.abs(v) - 0.14 * u + (u - 0.5) * Math.sin(yawSkew) * 0.26)
       : (1.0 + 0.26 * wy * Math.sin(pitchTilt) + (u - 0.5) * Math.sin(yawSkew) * 0.24);
      const persp = 1.0 / Math.max(0.50, depthZ);
      const padL = x + w * 0.052;
      const usableLen = w * 0.896;
      const midY = y + h * (0.52 + userPitch * 0.06);
      const boardHalfH = h * (numStrings === 4 ? 0.26 : 0.33) * Math.min(1.22, 0.88 + zoom * 0.12);
      const sx = padL + (centeredU + wy * Math.sin(yawSkew) * 0.22) * usableLen;
      const sy = midY + (wy * boardHalfH * 2.0 * Math.cos(pitchTilt * 0.58) - zLift * h * 0.24) * persp;
      return { x: sx, y: sy, p: persp };
     }
     const hsTL = projectNeck3D(-0.08, -0.58, -0.06), hsBL = projectNeck3D(-0.08, 0.58, -0.06);
     const cTL = projectNeck3D(0, -0.54, 0), cTR = projectNeck3D(1, -0.54, 0);
     const cBR = projectNeck3D(1,  0.54, 0), cBL = projectNeck3D(0,  0.54, 0);
     const bBL = projectNeck3D(0,  0.54, -0.15), bBR = projectNeck3D(1,  0.54, -0.15);
     c.fillStyle = '#241B15';
     c.beginPath();
     c.moveTo(hsTL.x, hsTL.y); c.lineTo(cTL.x, cTL.y);
     c.lineTo(cBL.x, cBL.y); c.lineTo(hsBL.x, hsBL.y);
     c.closePath(); c.fill();
     const bodyPt = projectNeck3D(1.06, 0, -0.04);
     c.fillStyle = 'rgba(186, 132, 78, 0.22)';
     c.beginPath();
     c.ellipse(bodyPt.x + 26 * uScale, bodyPt.y, 44 * uScale, h * 0.48, 0, 0, Math.PI * 2);
     c.fill();
     c.fillStyle = '#161310';
     c.beginPath();
     c.moveTo(cBL.x, cBL.y); c.lineTo(cBR.x, cBR.y);
     c.lineTo(bBR.x, bBR.y); c.lineTo(bBL.x, bBL.y);
     c.closePath(); c.fill();
     const woodGrad = c.createLinearGradient(cTL.x, cTL.y, cBL.x, cBL.y);
     if (numStrings === 4) {
      woodGrad.addColorStop(0, '#3D2C22'); woodGrad.addColorStop(0.5, '#2E2018'); woodGrad.addColorStop(1, '#201610');
     } else {
      woodGrad.addColorStop(0, '#2D2724'); woodGrad.addColorStop(0.5, '#1F1B18'); woodGrad.addColorStop(1, '#151210');
     }
     c.fillStyle = woodGrad;
     c.beginPath();
     c.moveTo(cTL.x, cTL.y); c.lineTo(cTR.x, cTR.y);
     c.lineTo(cBR.x, cBR.y); c.lineTo(cBL.x, cBL.y);
     c.closePath(); c.fill();
     c.strokeStyle = 'rgba(255,248,235,0.28)';
     c.lineWidth = 1.1 * uScale;
     c.stroke();
     const fretU = (f) => {
      if (f <= 0) return 0;
      const raw = 1 - Math.pow(2, -f / 12);
      const maxRaw = 1 - Math.pow(2, -maxFret / 12);
      return 0.36 * (f / maxFret) + 0.64 * (raw / maxRaw);
     };
     const nTop = projectNeck3D(0, -0.52, 0.02), nBot = projectNeck3D(0, 0.52, 0.02);
     c.strokeStyle = '#F3F0EA';
     c.lineWidth = 3.6 * uScale;
     c.beginPath(); c.moveTo(nTop.x, nTop.y); c.lineTo(nBot.x, nBot.y); c.stroke();
     for (let f = 1; f <= maxFret; f++) {
      const u = fretU(f);
      const pT = projectNeck3D(u, -0.52, 0.015);
      const pB = projectNeck3D(u,  0.52, 0.015);
      c.strokeStyle = 'rgba(215, 220, 228, 0.68)';
      c.lineWidth = 1.4 * uScale;
      c.beginPath(); c.moveTo(pT.x, pT.y); c.lineTo(pB.x, pB.y); c.stroke();
      const midU = 0.5 * (fretU(f - 1) + u);
      if ([3, 5, 7, 9, 12, 15, 17, 19].includes(f)) {
       const vs = f === 12 ? [-0.22, 0.22] : [0];
       vs.forEach((vv) => {
        const pt = projectNeck3D(midU, vv, 0.005);
        c.fillStyle = 'rgba(245, 245, 250, 0.38)';
        c.beginPath();
        c.ellipse(pt.x, pt.y, 2.6 * uScale * pt.p, 1.9 * uScale * pt.p, 0, 0, Math.PI * 2);
        c.fill();
       });
      }
      const relFretNum = f - (capo || 0);
      if (relFretNum >= 1 && (relFretNum <= 10 || [12, 14, 15, 17].includes(relFretNum))) {
       const lblPt = projectNeck3D(midU, 0.69, 0);
       const isKeyFret = [1, 3, 5, 7, 9, 12, 15].includes(relFretNum);
       c.font = `${isKeyFret ? '700' : '500'} ${Math.round((isKeyFret ? 8.2 : 7.2) * uScale)}px Inter, sans-serif`;
       c.fillStyle = isKeyFret ? pal.ink : pal.inkSub;
       c.textAlign = 'center'; c.textBaseline = 'middle';
       c.fillText(`${relFretNum}`, lblPt.x, lblPt.y);
      }
     }
     if (capo > 0 && capo <= maxFret) {
      const cu = fretU(capo);
      const cpT = projectNeck3D(cu, -0.56, 0.06), cpB = projectNeck3D(cu, 0.56, 0.06);
      c.strokeStyle = '#F59E0B';
      c.lineWidth = 4.8 * uScale;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(cpT.x, cpT.y); c.lineTo(cpB.x, cpB.y); c.stroke();
      const capLblPt = projectNeck3D(cu, -0.70, 0.04);
      c.font = `700 ${Math.round(8.0 * uScale)}px Inter, sans-serif`;
      c.fillStyle = '#D97706'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(`Capo ${capo}`, capLblPt.x, capLblPt.y);
     }
     const activeByStr = new Map();
     activeNotes.forEach((n) => {
      if (n.str >= 1 && n.str <= numStrings) activeByStr.set(n.str, n);
     });
     for (let s = 1; s <= numStrings; s++) {
      const vNorm = numStrings === 1 ? 0 : -0.42 + ((s - 1) / (numStrings - 1)) * 0.84;
      const actN = activeByStr.get(s);
      const isOpenStr = Boolean(actN && !actN.isDead && actN.fret === 0);
      const pressedFret = actN ? Math.min(maxFret, (capo || 0) + (actN.isDead ? 0 : actN.fret)) : (capo || 0);
      const vibStartU = fretU(pressedFret);
      const amp = actN ? (actN.isDead ? 0.012 : 0.032) : 0;
      const isWoundBass = numStrings === 6 && s >= 4;
      c.strokeStyle = actN ? (actN.voiceIdx >= 1 ? '#FBBF24' : '#60A5FA') : (isWoundBass ? '#D6B384' : 'rgba(235, 240, 248, 0.86)');
      c.lineWidth = ((numStrings === 4 ? 1.15 : (0.85 + s * 0.20)) + (actN ? 0.55 : 0)) * uScale;
      c.beginPath();
      const segs = actN ? 22 : 2;
      for (let k = 0; k <= segs; k++) {
       const u = -0.06 + (k / segs) * 1.12;
       let waveV = 0, waveZ = 0.03;
       if (actN && u > vibStartU) {
        const relU = (u - vibStartU) / Math.max(0.05, 1.06 - vibStartU);
        const osc = Math.sin(Math.min(1, relU) * Math.PI) * Math.sin((nowMs * 0.055) + s * 1.7);
        waveV = osc * amp;
        waveZ += Math.abs(osc) * 0.025;
       }
       const pt = projectNeck3D(u, vNorm + waveV, waveZ);
       if (k === 0) c.moveTo(pt.x, pt.y);
       else c.lineTo(pt.x, pt.y);
      }
      c.stroke();
      const sLblPt = projectNeck3D(-0.045, vNorm, 0.01);
      c.font = `600 ${Math.round(7.0 * uScale)}px Inter, sans-serif`;
      c.fillStyle = 'rgba(255,255,255,0.72)';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(`${s}`, sLblPt.x, sLblPt.y);
      if (actN) {
       const zeroU = (capo > 0 && capo <= maxFret) ? (fretU(capo) - 0.012) : -0.018;
       const nu = isOpenStr ? zeroU : 0.5 * (fretU(Math.max(0, pressedFret - 1)) + fretU(Math.max(1, pressedFret)));
       const nPt = projectNeck3D(nu, vNorm, 0.085);
       const rad = 6.8 * uScale * nPt.p;
       const shPt = projectNeck3D(nu, vNorm, 0.01);
       c.fillStyle = 'rgba(0, 0, 0, 0.38)';
       c.beginPath(); c.ellipse(shPt.x, shPt.y, rad * 0.95, rad * 0.55, 0, 0, Math.PI * 2); c.fill();
       const orbGrad = c.createRadialGradient(nPt.x - rad * 0.3, nPt.y - rad * 0.3, rad * 0.1, nPt.x, nPt.y, rad);
       if (isOpenStr) {
        orbGrad.addColorStop(0, '#67E8F9');
        orbGrad.addColorStop(0.6, '#0284C7');
        orbGrad.addColorStop(1, '#0C4A6E');
       } else if (actN.voiceIdx >= 1) {
        orbGrad.addColorStop(0, '#FDE68A');
        orbGrad.addColorStop(0.6, '#D97706');
        orbGrad.addColorStop(1, '#78350F');
       } else {
        orbGrad.addColorStop(0, '#60A5FA');
        orbGrad.addColorStop(0.55, '#0071E3');
        orbGrad.addColorStop(1, '#004A99');
       }
       c.fillStyle = orbGrad;
       c.beginPath(); c.arc(nPt.x, nPt.y, rad, 0, Math.PI * 2); c.fill();
       c.strokeStyle = 'rgba(255,255,255,0.85)';
       c.lineWidth = 1.0 * uScale;
       c.stroke();
       c.font = `700 ${Math.max(8, Math.round(8.8 * uScale * nPt.p))}px Inter, sans-serif`;
       c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle';
       c.fillText(actN.isDead ? '×' : String(actN.fret), nPt.x, nPt.y + 0.4 * uScale);
      }
     }
     if (!state.isExporting) {
      c.font = `600 ${Math.round(8.2 * uScale)}px Inter, sans-serif`;
      c.fillStyle = pal.inkSub; c.textAlign = 'left'; c.textBaseline = 'top';
      c.fillText(`${numStrings === 4 ? '4弦尤克里里' : '6弦吉他'} · 按住琴颈可上下左右自由晃动或平移把位`, x + 10 * uScale, y + 5 * uScale);
      if (isMoved && mainCanvas._currentVirtScale) {
       const vs = mainCanvas._currentVirtScale;
       const rw = 52 * uScale, rh = 16 * uScale;
       const rx = x + w - rw - 8 * uScale, ry = y + 4 * uScale;
       c.fillStyle = '#0071E3';
       c.beginPath();
       if (c.roundRect) c.roundRect(rx, ry, rw, rh, 8 * uScale);
       else c.rect(rx, ry, rw, rh);
       c.fill();
       c.font = `600 ${Math.round(8.2 * uScale)}px Inter, sans-serif`;
       c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle';
       c.fillText('复位视角', rx + rw * 0.5, ry + rh * 0.52);
       mainCanvas._fretResetRect = { x0: rx * vs, y0: ry * vs, x1: (rx + rw) * vs, y1: (ry + rh) * vs };
      }
     }
     c.restore();
    }
    function getPalette() {
     if (state._customPaletteOverride) {
      return state._customPaletteOverride;
     }
     switch (state.theme) {
      case 'warm-cream':
       return { bg: '#FAF6EC', ink: '#2B2118', inkSub: '#6E5D4F', staffLine: 'rgba(43,33,24,0.30)', accent: '#C25900', cursorFill: 'rgba(194,89,0,0.09)', cardBg: '#F2ECE0', cardBorder: 'rgba(43,33,24,0.10)' };
      case 'midnight-gold':
       return { bg: '#141620', ink: '#F6E7C1', inkSub: 'rgba(246,231,193,0.70)', staffLine: 'rgba(246,231,193,0.28)', accent: '#F59E0B', cursorFill: 'rgba(245,158,11,0.15)', cardBg: 'rgba(255,255,255,0.06)', cardBorder: 'rgba(246,231,193,0.15)' };
      case 'alpha-ink':
       return { bg: null, ink: '#1D1D1F', inkSub: '#515154', staffLine: 'rgba(29,29,31,0.34)', accent: '#0071E3', cursorFill: 'rgba(0,113,227,0.08)', cardBg: 'rgba(255,255,255,0.88)', cardBorder: 'rgba(0,0,0,0.08)' };
      case 'alpha-light':
       return { bg: null, ink: '#FFFFFF', inkSub: 'rgba(255,255,255,0.75)', staffLine: 'rgba(255,255,255,0.38)', accent: '#38BDF8', cursorFill: 'rgba(56,189,248,0.14)', cardBg: 'rgba(20,20,26,0.72)', cardBorder: 'rgba(255,255,255,0.16)' };
      case 'screen-black':
       return { bg: '#000000', ink: '#FFFFFF', inkSub: 'rgba(255,255,255,0.72)', staffLine: 'rgba(255,255,255,0.36)', accent: '#409CFF', cursorFill: 'rgba(64,156,255,0.16)', cardBg: 'rgba(255,255,255,0.08)', cardBorder: 'rgba(255,255,255,0.15)' };
      case 'paper-white':
      default:
       return { bg: '#FFFFFF', ink: '#1D1D1F', inkSub: '#55555A', staffLine: 'rgba(29,29,31,0.30)', accent: '#0071E3', cursorFill: 'rgba(0,113,227,0.07)', cardBg: '#F8F8FA', cardBorder: 'rgba(0,0,0,0.07)' };
     }
    }
    function hashUnit(seed) {
     const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
     return s - Math.floor(s);
    }
    function renderDeterministicPointFX(c, cx, cy, dtSec, noteDurSec, seedBase, uScale, accentColor, fxMode) {
     if (!fxMode || fxMode === 'off') return;
     const doCondense = fxMode === 'condense' || fxMode === 'combo_cinema';
     const doGlow     = fxMode === 'glow'     || fxMode === 'combo_cinema';
     const doShatter  = fxMode === 'shatter'  || fxMode === 'combo_cinema';
     const doRipple   = fxMode === 'fade_ripple';
     c.save();
     if (doCondense && dtSec >= -0.38 && dtSec < 0.01) {
      const p = Math.max(0, Math.min(1, 1 - (-dtSec / 0.38)));
      const ease = p * p;
      const count = 10;
      for (let i = 0; i < count; i++) {
       const h1 = hashUnit(seedBase + i * 13.7);
       const h2 = hashUnit(seedBase + i * 29.3);
       const maxR = (24 + h1 * 22) * uScale;
       const curR = maxR * (1 - ease);
       const ang = i * 2.39996 + h2 * 3.14 + (1 - p) * 2.1;
       const px = cx + Math.cos(ang) * curR;
       const py = cy + Math.sin(ang) * curR;
       const pr = (1.6 + ease * 2.2) * uScale;
       c.globalAlpha = Math.min(0.92, 0.20 + ease * 0.78);
       c.fillStyle = i % 2 === 0 ? accentColor : '#60A5FA';
       c.beginPath();
       c.arc(px, py, pr, 0, Math.PI * 2);
       c.fill();
      }
      c.globalAlpha = ease * 0.55;
      c.strokeStyle = accentColor;
      c.lineWidth = 1.6 * uScale;
      c.beginPath();
      c.arc(cx, cy, (22 * (1 - ease) + 6) * uScale, 0, Math.PI * 2);
      c.stroke();
     }
     if (doGlow && dtSec >= 0 && dtSec <= noteDurSec + 0.32) {
      const life = Math.max(0.28, noteDurSec + 0.25);
      const u = Math.min(1, dtSec / life);
      const pulse = Math.pow(1 - u, 1.4);
      const bloomR = (22 + Math.sin(dtSec * 18) * 3) * uScale;
      const grad = c.createRadialGradient(cx, cy, 2 * uScale, cx, cy, bloomR);
      grad.addColorStop(0, accentColor);
      grad.addColorStop(0.45, 'rgba(56, 189, 248, 0.42)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      c.globalAlpha = Math.min(0.95, pulse * 0.88);
      c.fillStyle = grad;
      c.beginPath();
      c.arc(cx, cy, bloomR, 0, Math.PI * 2);
      c.fill();
      if (dtSec <= 0.46) {
       const ru = dtSec / 0.46;
       c.globalAlpha = (1 - ru) * 0.72;
       c.strokeStyle = '#60A5FA';
       c.lineWidth = 2.0 * (1 - ru * 0.5) * uScale;
       c.beginPath();
       c.arc(cx, cy, (9 + ru * 24) * uScale, 0, Math.PI * 2);
       c.stroke();
      }
     }
     if (doRipple && dtSec >= -0.15 && dtSec <= 0.72) {
      if (dtSec >= 0) {
       for (let ring = 0; ring < 2; ring++) {
        const localT = dtSec - ring * 0.14;
        if (localT < 0 || localT > 0.58) continue;
        const u = localT / 0.58;
        c.globalAlpha = Math.pow(1 - u, 1.6) * 0.68;
        c.strokeStyle = accentColor;
        c.lineWidth = 1.7 * uScale;
        c.beginPath();
        c.arc(cx, cy, (8 + u * 28) * uScale, 0, Math.PI * 2);
        c.stroke();
       }
      }
     }
     if (doShatter && dtSec >= 0.01 && dtSec <= 0.58) {
      const u = (dtSec - 0.01) / 0.57;
      const easeOut = 1 - Math.pow(1 - u, 2.2);
      const shardCnt = 11;
      for (let k = 0; k < shardCnt; k++) {
       const r1 = hashUnit(seedBase * 1.7 + k * 19.1);
       const r2 = hashUnit(seedBase * 2.3 + k * 37.9);
       const ang = (k / shardCnt) * Math.PI * 2 + (r1 - 0.5) * 0.55;
       const speed = (18 + r2 * 26) * uScale;
       const sx = cx + Math.cos(ang) * speed * easeOut;
       const sy = cy + Math.sin(ang) * speed * easeOut + (22 * u * u) * uScale; // subtle gravity!
       const sz = (4.2 - u * 2.8) * uScale;
       const rot = r1 * 6.28 + u * (r2 > 0.5 ? 5.2 : -5.2);
       c.save();
       c.translate(sx, sy);
       c.rotate(rot);
       c.globalAlpha = Math.pow(1 - u, 1.45) * 0.92;
       c.fillStyle = k % 3 === 0 ? '#FFFFFF' : (k % 2 === 0 ? '#38BDF8' : accentColor);
       c.beginPath();
       c.moveTo(0, -sz * 1.25);
       c.lineTo(sz * 0.9, sz * 0.4);
       c.lineTo(-sz * 0.85, sz * 0.75);
       c.closePath();
       c.fill();
       c.restore();
      }
     }
     c.restore();
    }
    function resolveChordFretForString(measure, score, strNum) {
     const numStrings = (TUNING_PRESETS[score.tuningKey] && TUNING_PRESETS[score.tuningKey].strings) || 6;
     const diag = (measure && measure._smartDiagram) || buildSmartChordDiagram((measure && measure.chord) || 'C', measure, score);
     if (diag && diag.frets && diag.frets.length >= numStrings) {
      const colIdx = numStrings - strNum;
      const f = diag.frets[colIdx];
      return (f !== undefined && f >= 0) ? f : 0;
     }
     return 0;
    }
    function computeStandingCardGeometry(measure, numStrings, score = null) {
     let minPos = 99, maxPos = 0;
     const flatNotes = [];
     const posMap = new Map(); // `${str}_${fret}_${dead}` -> deduplicated node with all hit events!
     const sc = score || getActiveScore();
     const srcEvs = measure.mergedEvents || measure.events || [];
     srcEvs.forEach((ev, eIdx) => {
      if (ev.isRestEvent || !ev.notes) return;
      ev.notes.forEach((n, nIdx) => {
       if (n.isTiedDest || n.str < 1 || n.str > numStrings) return;
       let effFret = n.fret || 0;
       let effDead = Boolean(n.isDead);
       if (effDead && n.isPluckX) {
        effFret = resolveChordFretForString(measure, sc, n.str);
        effDead = false;
       }
       if (!effDead && effFret > 0) {
        minPos = Math.min(minPos, effFret);
        maxPos = Math.max(maxPos, effFret);
       }
       const item = { ev, eIdx, n, nIdx, str: n.str, fret: effFret, isDead: effDead, voiceIdx: n.voiceIdx || 0 };
       flatNotes.push(item);
       const pk = `${n.str}_${effFret}_${effDead ? 1 : 0}`;
       if (!posMap.has(pk)) {
        posMap.set(pk, { str: n.str, fret: effFret, isDead: effDead, tech: ev.tech || '', voiceIdx: n.voiceIdx || 0, eIdx, hits: [] });
       }
       posMap.get(pk).hits.push({
        beat: ev.beat || 0,
        dur: Math.max(0.22, (typeof n.noteDur === 'number' && n.noteDur > 0) ? n.noteDur : (ev.dur || 0.5)),
        eIdx
       });
      });
     });
     let baseFret = 1;
     let rows = 4;
     if (maxPos > 4) {
      if (maxPos <= 6 && minPos <= 2) {
       baseFret = 1;
       rows = Math.max(5, maxPos);
      } else {
       baseFret = Math.max(1, minPos);
       rows = Math.max(4, Math.min(10, maxPos - baseFret + 1));
      }
     }
     return { baseFret, rows, flatNotes, uniqueNodes: Array.from(posMap.values()) };
    }
    function drawStandingDrumPadCard(c, score, measure, mIdx, cardX, cardY, cardW, cardH, isMainCard, beatInBar, timeSec, pal, uScale, pureAlpha) {
     const titleFont = OFL_FONTS[state.titleFontKey] || OFL_FONTS.garamond;
     const tabFont = OFL_FONTS[state.tabFontKey] || OFL_FONTS.inter;
     const fxMode = state.standingFxMode || 'combo_cinema';
     const secPerBeat = getSecPerBeat(score);
     const barStartSec = mIdx * score.beatsPerBar * secPerBeat;
     const isDarkBg = !pal.bg || pal.bg === '#000000' || state.theme === 'midnight-gold' || state.theme === 'alpha-light';
     const inkCol = isDarkBg ? '#FFFFFF' : pal.ink;
     const subCol = isDarkBg ? 'rgba(255,255,255,0.68)' : pal.inkSub;
     const accentCol = isDarkBg ? '#38BDF8' : pal.accent;
     c.save();
     if (!pureAlpha) {
      const rad = 18 * uScale;
      c.beginPath();
      if (c.roundRect) c.roundRect(cardX, cardY, cardW, cardH, rad);
      else c.rect(cardX, cardY, cardW, cardH);
      c.fillStyle = pal.cardBg;
      c.strokeStyle = isMainCard ? accentCol : pal.cardBorder;
      c.lineWidth = (isMainCard ? 1.6 : 1.0) * uScale;
      c.fill();
      c.stroke();
     }
     c.font = `700 ${Math.round((isMainCard ? 15 : 11.5) * uScale)}px ${titleFont}`;
     c.fillStyle = isMainCard ? accentCol : subCol;
     c.textAlign = 'center'; c.textBaseline = 'top';
     c.fillText(`第 ${measure.bar} 小节 · 鼓组律动印记`, cardX + cardW * 0.5, cardY + 8 * uScale);
     const pads = [
      { role: 'crash', label: 'Crash 吊镲', nx: 0.22, ny: 0.28, r: 0.12 },
      { role: 'hihat', label: 'Hi-Hat 踩镲', nx: 0.50, ny: 0.26, r: 0.115 },
      { role: 'ride',  label: 'Ride 叮叮',  nx: 0.78, ny: 0.28, r: 0.12 },
      { role: 'tom1',  label: 'Tom 1',      nx: 0.30, ny: 0.52, r: 0.105 },
      { role: 'snare', label: 'Snare 军鼓', nx: 0.50, ny: 0.56, r: 0.13 },
      { role: 'tom2',  label: 'Tom 2',      nx: 0.70, ny: 0.52, r: 0.105 },
      { role: 'kick',  label: 'Kick 底鼓',  nx: 0.50, ny: 0.81, r: 0.145 },
      { role: 'tom3',  label: 'Tom 3 落地', nx: 0.79, ny: 0.79, r: 0.11 }
     ];
     const padUsed = new Map();
     const padNowHit = new Map();
     (measure.events || []).forEach((ev, eIdx) => {
      if (ev.isRestEvent) return;
      const dt = timeSec - (barStartSec + ev.beat * secPerBeat);
      const durS = Math.max(0.20, (ev.dur || 0.5) * secPerBeat);
      const roles = (ev.drumVoices && ev.drumVoices.length) ? ev.drumVoices.map(r => r === 'snare_ghost' ? 'snare' : r) : ['hihat'];
      roles.forEach((rl) => {
       const normRole = rl === 'hihat_open' ? 'hihat' : rl;
       padUsed.set(normRole, (padUsed.get(normRole) || 0) + 1);
       if (isMainCard && dt >= -0.03 && dt <= durS) {
        padNowHit.set(normRole, { dt, durS, seed: mIdx * 71 + eIdx * 13 });
       }
      });
     });
     const minDim = Math.min(cardW, cardH);
     pads.forEach((pd, pIdx) => {
      const px = cardX + pd.nx * cardW;
      const py = cardY + pd.ny * cardH;
      const pr = pd.r * minDim;
      const usedCnt = padUsed.get(pd.role) || 0;
      const hitInfo = padNowHit.get(pd.role);
      if (hitInfo && fxMode !== 'off') {
       renderDeterministicPointFX(c, px, py, hitInfo.dt, hitInfo.durS, hitInfo.seed + pIdx, uScale, accentCol, fxMode);
      }
      c.beginPath();
      c.arc(px, py, pr * (hitInfo ? 1.08 : 1.0), 0, Math.PI * 2);
      c.fillStyle = hitInfo
       ? accentCol
       : (usedCnt > 0 ? (isDarkBg ? 'rgba(56,189,248,0.20)' : 'rgba(0,113,227,0.12)') : (pureAlpha ? 'rgba(128,128,136,0.10)' : 'rgba(128,128,136,0.08)'));
      c.fill();
      c.lineWidth = (hitInfo ? 2.6 : (usedCnt > 0 ? 1.8 : 1.0)) * uScale;
      c.strokeStyle = hitInfo ? '#FFFFFF' : (usedCnt > 0 ? accentCol : subCol);
      c.stroke();
      c.font = `700 ${Math.max(8, Math.round(9.5 * uScale))}px ${tabFont}`;
      c.fillStyle = hitInfo ? '#FFFFFF' : inkCol;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(pd.label.split(' ')[0], px, py - (usedCnt > 0 ? 3 * uScale : 0));
      if (usedCnt > 0) {
       c.font = `600 ${Math.max(7, Math.round(8 * uScale))}px ${tabFont}`;
       c.fillStyle = hitInfo ? 'rgba(255,255,255,0.9)' : subCol;
       c.fillText(`×${usedCnt}`, px, py + 7 * uScale);
      }
     });
     if (isMainCard) {
      const stripW = cardW * 0.84;
      const stripX = cardX + (cardW - stripW) * 0.5;
      const stripY = cardY + cardH - 12 * uScale;
      const stepW = stripW / 16;
      const curStep16 = Math.min(15, Math.max(0, Math.floor((beatInBar / Math.max(1, score.beatsPerBar)) * 16)));
      const activeBeatSlots = new Set((measure.events || []).filter(e => !e.isRestEvent).map(e => Math.min(15, Math.round((e.beat / Math.max(1, score.beatsPerBar)) * 16))));
      for (let st = 0; st < 16; st++) {
       const sx = stripX + st * stepW + 1;
       const hasHit = activeBeatSlots.has(st);
       const isCur = st === curStep16;
       c.fillStyle = isCur ? accentCol : (hasHit ? (isDarkBg ? 'rgba(56,189,248,0.45)' : 'rgba(0,113,227,0.35)') : (st % 4 === 0 ? 'rgba(128,128,136,0.32)' : 'rgba(128,128,136,0.14)'));
       c.fillRect(sx, stripY - (isCur ? 3 * uScale : 0), Math.max(2, stepW - 2), (isCur ? 6 : 3.5) * uScale);
      }
     }
     c.restore();
    }
    function drawSafeBottomRoundedKey(c, x, y, w, h, r) {
     const rad = Math.max(0, Math.min(r, w * 0.45, h * 0.45));
     c.beginPath();
     c.moveTo(x, y);
     c.lineTo(x + w, y);
     c.lineTo(x + w, y + h - rad);
     c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
     c.lineTo(x + rad, y + h);
     c.quadraticCurveTo(x, y + h, x, y + h - rad);
     c.closePath();
    }
    function collectScoreMidiEventsForPiano(score) {
     const rangeMode = state.pianoKeyRangeMode || 'auto';
     if (score._cachedPianoRange && score._cachedPianoCount === score.measures.length && score._cachedRangeMode === rangeMode) {
      return score._cachedPianoRange;
     }
     const tuningMidi = getTuningMidiArray(score);
     let minM = 60, maxM = 72;
     const items = [];
     let runningBarBeat0 = 0;
     score.measures.forEach((m, mIdx) => {
      const barBeat0 = runningBarBeat0;
      runningBarBeat0 += getMeasureEffectiveBeats(m, score);
      (m.events || []).forEach((ev, eIdx) => {
       if (ev.isRestEvent || !ev.notes) return;
       ev.notes.forEach((n) => {
        if (n.isRest) return;
        let midi = n.midi;
        if (typeof midi !== 'number') {
         let f = n.fret || 0;
         if (n.isDead) {
          if (!n.isPluckX) return;
          f = typeof n.resolvedFret === 'number' ? n.resolvedFret : resolveChordFretForString(m, score, n.str);
         }
         midi = (tuningMidi[(n.str || 1) - 1] || 52) + (score.capo || 0) + Math.max(0, f) + 12;
        }
        minM = Math.min(minM, midi);
        maxM = Math.max(maxM, midi);
        items.push({
         mIdx,
         eIdx,
         absBeat: barBeat0 + (ev.beat || 0),
         beatInBar: ev.beat || 0,
         durBeats: Math.max(0.22, (typeof n.noteDur === 'number' && n.noteDur > 0) ? n.noteDur : (ev.dur || 0.5)),
         midi,
         isLH: Boolean(n.isLeftHand),
         jianpuNum: n.jianpuNum,
         lyric: ev.lyric || ''
        });
       });
      });
     });
     let lo = Math.max(36, Math.floor((minM - 2) / 12) * 12);
     let hi = Math.min(96, Math.ceil((maxM + 3) / 12) * 12);
     if (rangeMode === '88') { lo = 21; hi = 108; }
     else if (rangeMode === '61') { lo = 36; hi = 96; }
     else if (rangeMode === '36') {
      const midC = Math.round((minM + maxM) * 0.5);
      lo = Math.max(36, Math.min(60, Math.floor((midC - 18) / 12) * 12));
      hi = Math.min(96, lo + 36);
     } else {
      if (hi - lo < 24) { lo = Math.max(36, lo - 12); hi = Math.min(96, hi + 12); }
      if (hi - lo > 48) { lo = Math.max(36, minM - 3); hi = Math.min(96, lo + 48); }
     }
     const isBlack = (m) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
     while (isBlack(lo) && lo > 24) lo--;
     while (isBlack(hi) && hi < 96) hi++;
     const whiteKeys = [];
     const midiToKeyGeom = new Map();
     for (let m = lo; m <= hi; m++) {
      if (!isBlack(m)) whiteKeys.push(m);
     }
     const wCount = Math.max(7, whiteKeys.length);
     whiteKeys.forEach((m, idx) => {
      midiToKeyGeom.set(m, { isBlack: false, u0: idx / wCount, u1: (idx + 1) / wCount, uc: (idx + 0.5) / wCount });
     });
     for (let m = lo; m <= hi; m++) {
      if (isBlack(m)) {
       const leftWhite = midiToKeyGeom.get(m - 1);
       if (leftWhite) {
        const bw = (1 / wCount) * 0.62;
        const uc = leftWhite.u1;
        midiToKeyGeom.set(m, { isBlack: true, u0: uc - bw * 0.5, u1: uc + bw * 0.5, uc });
       }
      }
     }
     const res = { lo, hi, whiteKeys, wCount, midiToKeyGeom, items };
     score._cachedPianoRange = res;
     score._cachedPianoCount = score.measures.length;
     score._cachedRangeMode = rangeMode;
     return res;
    }
    function drawPianoKeyboardAndTracking(c, score, modeKind, barIdx, beatInBar, timeSec, rx, ry, rw, rh, pal, uScale, pureAlpha) {
     const pData = collectScoreMidiEventsForPiano(score);
     const { lo, hi, whiteKeys, midiToKeyGeom, items } = pData;
     const secPerBeat = getSecPerBeat(score);
     const curAbsBeat = getMeasureStartBeat(score, barIdx) + beatInBar;
     const fxMode = state.standingFxMode || 'combo_cinema';
     const tabFont = OFL_FONTS[state.tabFontKey] || OFL_FONTS.inter;
     const titleFont = OFL_FONTS[state.titleFontKey] || OFL_FONTS.garamond;
     const useDarkSurface = state.theme === 'alpha-light' || state.theme === 'midnight-gold' || state.theme === 'screen-black';
     c.save();
     if (!pureAlpha) {
      c.beginPath();
      if (c.roundRect) c.roundRect(rx, ry, rw, rh, 18 * uScale);
      else c.rect(rx, ry, rw, rh);
      c.fillStyle = useDarkSurface ? 'rgba(16, 19, 28, 0.90)' : 'rgba(248, 249, 252, 0.95)';
      c.strokeStyle = pal.cardBorder;
      c.lineWidth = 1.3 * uScale;
      c.fill();
      c.stroke();
      c.clip();
     }
     const padX = rw * 0.03;
     const kbX = rx + padX;
     const kbW = rw - padX * 2;
     const isWaterfall = (modeKind === 'piano_waterfall');
     const isFlowUp = isWaterfall && state.pianoFlowDirection === 'up'; // 'up' = 琴键在上，音块由下往上浮升触键!
     const showFlags = state._activeOverlayFlags;
     const showHdr = !showFlags || showFlags.barNum || showFlags.chordName;
     const hdrH = showHdr ? Math.max(22 * uScale, rh * 0.10) : 6 * uScale;
     const kbH = isWaterfall ? Math.max(50 * uScale, rh * 0.28) : Math.max(78 * uScale, rh * 0.58);
     const kbY = isFlowUp ? (ry + hdrH + 2 * uScale) : (ry + rh - kbH - 8 * uScale);
     const fallTopY = isFlowUp ? (kbY + kbH + 3 * uScale) : (ry + hdrH);
     const fallBotY = isFlowUp ? (ry + rh - 6 * uScale) : (kbY - 3 * uScale);
     const fallH = Math.max(24, fallBotY - fallTopY);
     const curM = score.measures[barIdx] || score.measures[0];
     if (showHdr) {
      const chordTxt = (!showFlags || showFlags.chordName) && curM && curM.chord ? ` · ${curM.chord}` : '';
      const barTxt = (!showFlags || showFlags.barNum) ? ` · 第 ${curM ? curM.bar : 1} 小节` : '';
      c.font = `700 ${Math.max(11, Math.round(13.5 * uScale))}px ${titleFont}`;
      c.fillStyle = useDarkSurface ? '#F8FAFC' : pal.ink;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const modeTitle = isWaterfall ? (isFlowUp ? '钢琴上引浮升瀑布' : '钢琴下引落帧瀑布') : '钢琴立式定格卡';
      c.fillText(`${modeTitle}${barTxt}${chordTxt}`, rx + rw * 0.5, ry + hdrH * 0.52);
     }
     const activeKeyHits = new Map();
     const stampedMeasureKeys = new Map();
     items.forEach((it, idx) => {
      const dtBeats = curAbsBeat - it.absBeat;
      const dtSec = dtBeats * secPerBeat;
      const durSec = it.durBeats * secPerBeat;
      if (it.mIdx === barIdx) {
       if (!stampedMeasureKeys.has(it.midi)) {
        stampedMeasureKeys.set(it.midi, { ...it, order: stampedMeasureKeys.size + 1 });
       }
      }
      if (dtSec >= -0.03 && dtSec <= durSec * 0.96) {
       activeKeyHits.set(it.midi, { ...it, dtSec, durSec, seed: idx * 31 + it.midi });
      }
     });
     const lookaheadBeats = Math.max(1.5, Number(state.pianoLookaheadBeats) || 4.0);
     const labelMode = state.pianoNoteLabelMode || 'jianpu';
     if (isWaterfall) {
      whiteKeys.forEach((wm) => {
       if (wm % 12 === 0) {
        const g = midiToKeyGeom.get(wm);
        if (g) {
         const gx = kbX + g.u0 * kbW;
         c.strokeStyle = useDarkSurface ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)';
         c.lineWidth = 1.0 * uScale;
         c.beginPath(); c.moveTo(gx, fallTopY); c.lineTo(gx, fallBotY); c.stroke();
        }
       }
      });
      const startBeatGrid = Math.floor(curAbsBeat);
      for (let gb = startBeatGrid; gb <= curAbsBeat + lookaheadBeats; gb++) {
       const relB = gb - curAbsBeat;
       if (relB < 0) continue;
       const gy = isFlowUp
        ? (fallTopY + (relB / lookaheadBeats) * fallH)
        : (fallBotY - (relB / lookaheadBeats) * fallH);
       const isBarLine = (gb % Math.max(1, score.beatsPerBar)) === 0;
       c.strokeStyle = isBarLine
        ? (useDarkSurface ? 'rgba(56,189,248,0.28)' : 'rgba(0,113,227,0.20)')
        : (useDarkSurface ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)');
       c.lineWidth = (isBarLine ? 1.4 : 0.8) * uScale;
       c.beginPath(); c.moveTo(kbX, gy); c.lineTo(kbX + kbW, gy); c.stroke();
      }
      items.forEach((it) => {
       const endRel = (it.absBeat + it.durBeats) - curAbsBeat;
       const startRel = it.absBeat - curAbsBeat;
       if (endRel < -0.05 || startRel > lookaheadBeats) return;
       const geom = midiToKeyGeom.get(it.midi);
       if (!geom) return;
       const bx = kbX + geom.u0 * kbW + 1.2 * uScale;
       const bw = Math.max(5 * uScale, (geom.u1 - geom.u0) * kbW - 2.4 * uScale);
       let yTop, bh;
       if (isFlowUp) {
        const topEdge = fallTopY + (Math.max(0, startRel) / lookaheadBeats) * fallH;
        const botEdge = fallTopY + (Math.min(lookaheadBeats, endRel) / lookaheadBeats) * fallH;
        yTop = topEdge;
        bh = Math.max(6 * uScale, botEdge - topEdge - 1.5 * uScale);
       } else {
        const botEdge = fallBotY - (Math.max(0, startRel) / lookaheadBeats) * fallH;
        const topEdge = fallBotY - (Math.min(lookaheadBeats, endRel) / lookaheadBeats) * fallH;
        yTop = topEdge;
        bh = Math.max(6 * uScale, botEdge - topEdge - 1.5 * uScale);
       }
       const isStriking = startRel <= 0.04 && endRel >= 0;
       const rhBase = pal.accent || '#0071E3';
       const baseCol = it.isLH
        ? (isStriking ? '#C084FC' : '#8B5CF6')
        : (isStriking ? '#38BDF8' : rhBase);
       c.save();
       c.globalAlpha = isStriking ? 0.98 : 0.86;
       c.fillStyle = baseCol;
       c.strokeStyle = '#FFFFFF';
       c.lineWidth = (isStriking ? 1.6 : 0.9) * uScale;
       c.beginPath();
       if (c.roundRect) c.roundRect(bx, yTop, bw, bh, Math.max(0, Math.min(6 * uScale, bw * 0.35)));
       else c.rect(bx, yTop, bw, bh);
       c.fill();
       c.stroke();
       if (labelMode !== 'none' && bh >= 13 * uScale && bw >= 10 * uScale) {
        const pName = NOTE_NAMES_12[((it.midi % 12) + 12) % 12] + (Math.floor(it.midi / 12) - 1);
        const jName = it.jianpuNum !== undefined ? String(it.jianpuNum) : NOTE_NAMES_12[((it.midi % 12) + 12) % 12];
        const lbl = labelMode === 'pitch' ? pName : (labelMode === 'both' ? `${jName}·${pName}` : jName);
        c.font = `700 ${Math.max(8, Math.round(9.8 * uScale))}px ${tabFont}`;
        c.fillStyle = '#FFFFFF';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(lbl, bx + bw * 0.5, yTop + bh * 0.5);
       }
       c.restore();
      });
      c.strokeStyle = pal.accent || '#38BDF8';
      c.lineWidth = 2.2 * uScale;
      const strikeLineY = isFlowUp ? (kbY + kbH + 1.5 * uScale) : (kbY - 1);
      c.beginPath(); c.moveTo(kbX, strikeLineY); c.lineTo(kbX + kbW, strikeLineY); c.stroke();
     } else {
      const barSeq = items.filter(it => it.mIdx === barIdx && !it.isLH);
      for (let i = 0; i < barSeq.length - 1; i++) {
       const gA = midiToKeyGeom.get(barSeq[i].midi);
       const gB = midiToKeyGeom.get(barSeq[i + 1].midi);
       if (!gA || !gB || barSeq[i].midi === barSeq[i + 1].midi) continue;
       const xA = kbX + gA.uc * kbW;
       const xB = kbX + gB.uc * kbW;
       const midX = 0.5 * (xA + xB);
       const arcH = Math.min(fallH * 0.85, Math.max(18 * uScale, Math.abs(xB - xA) * 0.38));
       c.save();
       c.strokeStyle = '#0071E3';
       c.globalAlpha = 0.58;
       c.lineWidth = 1.6 * uScale;
       c.setLineDash([3.5 * uScale, 2.5 * uScale]);
       c.beginPath();
       c.moveTo(xA, kbY - 4 * uScale);
       c.quadraticCurveTo(midX, kbY - arcH, xB, kbY - 4 * uScale);
       c.stroke();
       c.restore();
      }
     }
     const jianpuWhiteMap = { 0: '1', 2: '2', 4: '3', 5: '4', 7: '5', 9: '6', 11: '7' };
     whiteKeys.forEach((m) => {
      const g = midiToKeyGeom.get(m);
      const kx = kbX + g.u0 * kbW + 0.7 * uScale;
      const kw = Math.max(6, (g.u1 - g.u0) * kbW - 1.4 * uScale);
      const hit = activeKeyHits.get(m);
      const imprinted = !isWaterfall && stampedMeasureKeys.get(m);
      const depressY = hit ? 2.5 * uScale : 0;
      drawSafeBottomRoundedKey(c, kx, kbY + depressY, kw, kbH - depressY, 5 * uScale);
      if (hit) {
       c.fillStyle = hit.isLH ? '#8B5CF6' : '#0071E3';
      } else if (imprinted) {
       c.fillStyle = imprinted.isLH ? 'rgba(139, 92, 246, 0.24)' : 'rgba(56, 189, 248, 0.26)';
      } else {
       c.fillStyle = pureAlpha
        ? (useDarkSurface ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.94)')
        : '#FFFFFF';
      }
      c.fill();
      c.strokeStyle = hit ? '#FFFFFF' : 'rgba(29,29,31,0.28)';
      c.lineWidth = (hit ? 1.8 : 1.0) * uScale;
      c.stroke();
      const pc = ((m % 12) + 12) % 12;
      const oct = Math.floor(m / 12) - 1;
      if (kw >= 11 * uScale) {
       c.font = `700 ${Math.max(8, Math.round(9.5 * uScale))}px ${tabFont}`;
       c.fillStyle = hit ? '#FFFFFF' : (pc === 0 ? '#0071E3' : '#6E6E73');
       c.textAlign = 'center';
       c.textBaseline = 'bottom';
       c.fillText(pc === 0 ? `C${oct}` : (jianpuWhiteMap[pc] || ''), kx + kw * 0.5, kbY + kbH - 4 * uScale);
      }
      if (imprinted && !hit && kw >= 11 * uScale) {
       c.beginPath();
       c.arc(kx + kw * 0.5, kbY + kbH * 0.62, Math.min(kw * 0.36, 8.5 * uScale), 0, Math.PI * 2);
       c.fillStyle = imprinted.isLH ? '#8B5CF6' : '#0071E3';
       c.fill();
       c.font = `700 ${Math.max(7, Math.round(8.5 * uScale))}px ${tabFont}`;
       c.fillStyle = '#FFFFFF';
       c.textBaseline = 'middle';
       c.fillText(String(imprinted.order), kx + kw * 0.5, kbY + kbH * 0.62);
      }
      if (hit && fxMode !== 'off') {
       renderDeterministicPointFX(c, kx + kw * 0.5, isFlowUp ? (kbY + kbH - 5 * uScale) : (kbY + 6 * uScale), hit.dtSec, hit.durSec, hit.seed, uScale, hit.isLH ? '#C084FC' : (pal.accent || '#38BDF8'), fxMode);
      }
     });
     for (let m = lo; m <= hi; m++) {
      const g = midiToKeyGeom.get(m);
      if (!g || !g.isBlack) continue;
      const kx = kbX + g.u0 * kbW;
      const kw = Math.max(4, (g.u1 - g.u0) * kbW);
      const bh = kbH * 0.61;
      const hit = activeKeyHits.get(m);
      const imprinted = !isWaterfall && stampedMeasureKeys.get(m);
      drawSafeBottomRoundedKey(c, kx, kbY, kw, bh, 3.5 * uScale);
      c.fillStyle = hit ? (hit.isLH ? '#A855F7' : '#38BDF8') : (imprinted ? '#3B82F6' : '#1D1D1F');
      c.fill();
      c.strokeStyle = hit ? '#FFFFFF' : 'rgba(255,255,255,0.22)';
      c.lineWidth = 0.9 * uScale;
      c.stroke();
      if (hit && fxMode !== 'off') {
       renderDeterministicPointFX(c, kx + kw * 0.5, isFlowUp ? (kbY + bh - 4 * uScale) : (kbY + 5 * uScale), hit.dtSec, hit.durSec, hit.seed, uScale, pal.accent || '#38BDF8', fxMode);
      }
     }
     c.restore();
    }
    function drawSingleStandingBoardCard(c, score, measure, mIdx, cardX, cardY, cardW, cardH, isMainCard, beatInBar, timeSec, pal, uScale, recordHits, morphToMain = null) {
     if (!measure) return;
     const morph = morphToMain !== null ? Math.max(0, Math.min(1, morphToMain)) : (isMainCard ? 1.0 : 0.0);
     const pureAlpha = Boolean(state.standingPureAlpha) || (!pal.bg && (state.theme === 'alpha-light' || state.theme === 'alpha-ink'));
     if (score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit') {
      drawStandingDrumPadCard(c, score, measure, mIdx, cardX, cardY, cardW, cardH, morph > 0.5, beatInBar, timeSec, pal, uScale, pureAlpha);
      return;
     }
     const numStrings = (score.customTuningMidi && score.customTuningMidi.length) || (TUNING_PRESETS[score.tuningKey] && TUNING_PRESETS[score.tuningKey].strings) || 6;
     const titleFont = OFL_FONTS[state.titleFontKey] || OFL_FONTS.garamond;
     const tabFont = OFL_FONTS[state.tabFontKey] || OFL_FONTS.inter;
     const stStyle = state.standingStyle || 'dual_deck';
     const fxMode = state.standingFxMode || 'combo_cinema';
     const isMono3D = stStyle === 'monolith_3d';
     const showShiftArcs = stStyle !== 'imprint_pure';
     const secPerBeat = getSecPerBeat(score);
     const barStartSec = getMeasureStartBeat(score, mIdx) * secPerBeat;
     const { baseFret, rows, flatNotes, uniqueNodes } = computeStandingCardGeometry(measure, numStrings, score);
     c.save();
     if (isMainCard && fxMode === 'fade_ripple') {
      const enterFade = Math.min(1, 0.45 + (beatInBar / Math.max(0.35, score.beatsPerBar * 0.20)) * 0.55);
      c.globalAlpha *= enterFade;
     }
     if (!pureAlpha) {
      const rad = 18 * uScale;
      c.beginPath();
      if (c.roundRect) c.roundRect(cardX, cardY, cardW, cardH, rad);
      else c.rect(cardX, cardY, cardW, cardH);
      c.fillStyle = isMono3D
       ? (pal.bg === '#000000' ? 'rgba(20,24,34,0.92)' : 'rgba(24,24,29,0.90)')
       : pal.cardBg;
      c.strokeStyle = morph > 0.5 ? pal.accent : pal.cardBorder;
      c.lineWidth = (1.0 + 0.65 * morph) * uScale;
      c.fill();
      c.stroke();
     }
     const useLightInk = (isMono3D && !pureAlpha) || state.theme === 'alpha-light' || state.theme === 'midnight-gold' || state.theme === 'screen-black';
     const inkCol = useLightInk ? '#F5F5F7' : pal.ink;
     const subCol = useLightInk ? 'rgba(245,245,247,0.72)' : pal.inkSub;
     const lineCol = useLightInk ? 'rgba(255,255,255,0.34)' : pal.staffLine;
     const accentCol = useLightInk ? '#38BDF8' : pal.accent;
     const chordStr = (!state._activeOverlayFlags || state._activeOverlayFlags.chordName)
      ? (measure.chord || inferMeasureChordSymbol(measure, score) || '')
      : '';
     const capoTag = score.capo > 0 ? ` · Capo${score.capo}` : '';
     const hdrFontPx = Math.round((12.0 + 3.5 * morph) * uScale);
     c.font = `700 ${hdrFontPx}px ${titleFont}`;
     c.fillStyle = morph > 0.5 ? accentCol : subCol;
     c.textAlign = 'center';
     c.textBaseline = 'top';
     if (!state._activeOverlayFlags || state._activeOverlayFlags.barNum || chordStr) {
      const prefix = morph < 0.45 ? '下小节预备 · ' : '';
      const hdrTxt = chordStr ? `${prefix}${chordStr} · 第${measure.bar}小节${ morph > 0.5 ? capoTag : '' }` : `${prefix}第 ${measure.bar} 小节${ morph > 0.5 ? capoTag : '' }`;
      c.fillText(hdrTxt, cardX + cardW * 0.5, cardY + 6 * uScale);
     }
     const gx0 = cardX + cardW * (isMono3D ? 0.20 : 0.15);
     const gw  = cardW * (isMono3D ? 0.64 : 0.70);
     const gy0 = cardY + cardH * 0.22;
     const gh  = cardH * 0.63;
     const cols = Math.max(1, numStrings - 1);
     const dx = gw / cols;
     const dy = gh / rows;
     const userYaw = isMono3D ? (state.neckTiltX || 0) * 0.35 : 0;
     const userPitch = isMono3D ? (state.neckTiltY || 0) * 0.20 : 0;
     const mapBoardPt = (colIdx, rowVal) => {
      if (!isMono3D) {
       return { x: gx0 + colIdx * dx, y: gy0 + rowVal * dy };
      }
      const vNorm = rowVal / rows;
      const taper = 0.85 + 0.22 * vNorm;
      const midX = gx0 + gw * 0.5 + (vNorm - 0.5) * userYaw * gw * 0.45;
      const px = midX + (colIdx - cols * 0.5) * dx * taper;
      const py = gy0 + rowVal * dy * (1 - Math.abs(userPitch) * 0.12);
      return { x: px, y: py };
     };
     const nL = mapBoardPt(0, 0), nR = mapBoardPt(cols, 0);
     if (baseFret > 1) {
      c.strokeStyle = inkCol;
      c.lineWidth = 2.0 * uScale;
      c.beginPath(); c.moveTo(nL.x, nL.y); c.lineTo(nR.x, nR.y); c.stroke();
      c.font = `700 ${Math.round(11 * uScale)}px Inter, sans-serif`;
      c.fillStyle = accentCol;
      c.textAlign = 'right';
      c.textBaseline = 'middle';
      c.fillText(`${baseFret}品`, nL.x - 6 * uScale, nL.y + dy * 0.5);
     } else {
      c.strokeStyle = inkCol;
      c.lineWidth = 4.2 * uScale;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(nL.x, nL.y); c.lineTo(nR.x, nR.y); c.stroke();
     }
     for (let r = 1; r <= rows; r++) {
      const pL = mapBoardPt(0, r), pR = mapBoardPt(cols, r);
      c.strokeStyle = lineCol;
      c.lineWidth = 1.15 * uScale;
      c.beginPath(); c.moveTo(pL.x, pL.y); c.lineTo(pR.x, pR.y); c.stroke();
      const realFret = baseFret + r - 1;
      c.font = `600 ${Math.round(8.2 * uScale)}px Inter, sans-serif`;
      c.fillStyle = subCol;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(`${realFret}`, pR.x + 5 * uScale, (nL.y + (r - 0.5) * dy));
      if ([3, 5, 7, 9, 12, 15, 17].includes(realFret)) {
       const midPt = mapBoardPt(cols * 0.5, r - 0.5);
       c.fillStyle = useLightInk ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.06)';
       c.beginPath(); c.arc(midPt.x, midPt.y, 3.0 * uScale, 0, Math.PI * 2); c.fill();
      }
     }
     const activeStrAmp = new Map();
     let activeLyricOrRemarkNow = measure.sectionLabel || '';
     if (isMainCard) {
      flatNotes.forEach((item) => {
       const evHitSec = barStartSec + item.ev.beat * secPerBeat;
       const dt = timeSec - evHitSec;
       const durS = Math.max(0.24, (item.n.noteDur || item.ev.dur || 0.5) * secPerBeat);
       if (dt >= -0.02 && dt <= durS) {
        const env = Math.exp(-Math.max(0, dt) * 4.2);
        activeStrAmp.set(item.str, Math.max(activeStrAmp.get(item.str) || 0, env));
        if (item.ev.remark) activeLyricOrRemarkNow = item.ev.remark;
        else if (item.ev.lyric) activeLyricOrRemarkNow = item.ev.lyric;
       }
      });
     }
     for (let col = 0; col <= cols; col++) {
      const strNum = numStrings - col;
      const pT = mapBoardPt(col, 0), pB = mapBoardPt(col, rows);
      const amp = activeStrAmp.get(strNum) || 0;
      c.strokeStyle = amp > 0.05 ? accentCol : (useLightInk ? 'rgba(235,240,248,0.72)' : subCol);
      c.lineWidth = ((col < numStrings * 0.5 ? 1.65 : 1.15) + (amp > 0.05 ? 1.2 : 0)) * uScale;
      c.beginPath();
      if (amp > 0.05) {
       const segs = 16;
       for (let k = 0; k <= segs; k++) {
        const f = k / segs;
        const pt = mapBoardPt(col, f * rows);
        const wave = Math.sin(f * Math.PI) * Math.sin(timeSec * 58 + strNum * 1.9) * 3.4 * uScale * amp;
        if (k === 0) c.moveTo(pt.x + wave, pt.y);
        else c.lineTo(pt.x + wave, pt.y);
       }
      } else {
       c.moveTo(pT.x, pT.y);
       c.lineTo(pB.x, pB.y);
      }
      c.stroke();
      c.font = `600 ${Math.round(9.0 * uScale)}px Inter, sans-serif`;
      c.fillStyle = subCol;
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.fillText(`${strNum}弦`, pB.x, pB.y + 5 * uScale);
     }
     if (showShiftArcs && uniqueNodes.length > 1) {
      const byStr = new Map();
      uniqueNodes.forEach((nd) => {
       if (nd.isDead) return;
       if (!byStr.has(nd.str)) byStr.set(nd.str, []);
       byStr.get(nd.str).push(nd);
      });
      byStr.forEach((arr, strNum) => {
       const col = numStrings - strNum;
       for (let i = 0; i < arr.length - 1; i++) {
        const a = arr[i], b = arr[i + 1];
        if (a.fret === b.fret) continue;
        const rA = a.fret === 0 ? 0 : (a.fret - baseFret + 0.5);
        const rB = b.fret === 0 ? 0 : (b.fret - baseFret + 0.5);
        const pA = mapBoardPt(col, Math.max(0, rA));
        const pB = mapBoardPt(col, Math.max(0, rB));
        const yA = a.fret === 0 ? (nL.y - 10.5 * uScale) : pA.y;
        const yB = b.fret === 0 ? (nL.y - 10.5 * uScale) : pB.y;
        c.save();
        c.strokeStyle = accentCol;
        c.globalAlpha = 0.35 + 0.30 * morph;
        c.lineWidth = 1.35 * uScale;
        c.setLineDash([3 * uScale, 2.5 * uScale]);
        c.beginPath();
        c.moveTo(pA.x + 6 * uScale, yA);
        c.quadraticCurveTo(pA.x + 18 * uScale, (yA + yB) * 0.5, pB.x + 6 * uScale, yB);
        c.stroke();
        c.restore();
       }
      });
     }
     uniqueNodes.forEach((nd, nodeIdx) => {
      const col = numStrings - nd.str;
      const relRow = nd.fret === 0 ? 0 : (nd.fret - baseFret + 0.5);
      const pt = mapBoardPt(col, Math.max(0, Math.min(rows, relRow)));
      const drawX = pt.x;
      const drawY = nd.fret === 0 ? (nL.y - 10.5 * uScale) : pt.y;
      let isNowHit = false, isAlreadyPlayed = false, activeDtSec = 99, activeDurSec = 0.25;
      if (isMainCard) {
       for (const h of nd.hits) {
        const dt = timeSec - (barStartSec + h.beat * secPerBeat);
        const dSec = Math.max(0.22, h.dur * secPerBeat);
        if (dt >= -0.03 && dt <= dSec) {
         isNowHit = true;
         if (Math.abs(dt) < Math.abs(activeDtSec)) { activeDtSec = dt; activeDurSec = dSec; }
        } else if (dt > dSec) {
         isAlreadyPlayed = true;
        } else if (dt < -0.03 && dt >= -0.38 && activeDtSec > 50) {
         activeDtSec = dt; activeDurSec = dSec;
        }
       }
      }
      const baseR = 7.4 + 2.0 * morph;
      const dotR = (isNowHit ? (baseR + 2.2) : baseR) * uScale;
      const nodeCol = nd.voiceIdx >= 1 ? '#F59E0B' : accentCol;
      if (isMainCard && fxMode !== 'off' && activeDtSec < 50) {
       renderDeterministicPointFX(c, drawX, drawY, activeDtSec, activeDurSec, mIdx * 97 + nodeIdx * 17 + nd.str, uScale, nodeCol, fxMode);
      }
      if (nd.isDead) {
       c.strokeStyle = isNowHit ? nodeCol : subCol;
       c.lineWidth = (isNowHit ? 2.4 : 1.6) * uScale;
       const xr = dotR * 0.65;
       c.beginPath();
       c.moveTo(drawX - xr, drawY - xr); c.lineTo(drawX + xr, drawY + xr);
       c.moveTo(drawX + xr, drawY - xr); c.lineTo(drawX - xr, drawY + xr);
       c.stroke();
      } else {
       c.beginPath();
       c.arc(drawX, drawY, dotR, 0, Math.PI * 2);
       if (isNowHit) {
        c.fillStyle = nodeCol;
        c.fill();
        c.strokeStyle = '#FFFFFF';
        c.lineWidth = 1.6 * uScale;
        c.stroke();
       } else {
        c.fillStyle = isAlreadyPlayed
         ? (useLightInk ? 'rgba(56,189,248,0.26)' : 'rgba(0,113,227,0.15)')
         : (nd.fret === 0
           ? (useLightInk ? 'rgba(14,165,233,0.22)' : 'rgba(224,242,254,0.95)')
           : (useLightInk ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.95)'));
        c.fill();
        c.strokeStyle = nd.voiceIdx >= 1 ? '#F59E0B' : (isAlreadyPlayed ? accentCol : (nd.fret === 0 ? '#0284C7' : (useLightInk ? 'rgba(255,255,255,0.58)' : 'rgba(0,0,0,0.34)')));
        c.lineWidth = 1.45 * uScale;
        c.stroke();
       }
       const fretLabel = String(nd.fret);
       c.font = `700 ${Math.max(8, Math.round((8.4 + 1.4 * morph) * uScale))}px ${tabFont}`;
       c.fillStyle = isNowHit ? '#FFFFFF' : inkCol;
       c.textAlign = 'center';
       c.textBaseline = 'middle';
       c.fillText(fretLabel, drawX, drawY + 0.4 * uScale);
      }
      if (recordHits && isMainCard && !state.isExporting && mainCanvas._currentVirtScale) {
       const vs = mainCanvas._currentVirtScale;
       mainCanvas._hitEvents.push({
        mIdx,
        eIdx: nd.eIdx,
        x0: (drawX - dotR * 1.4) * vs,
        x1: (drawX + dotR * 1.4) * vs,
        y0: (drawY - dotR * 1.4) * vs,
        y1: (drawY + dotR * 1.4) * vs,
        tabTopPx: null,
        tabGapPx: null,
        numStrings
       });
      }
     });
     if (morph > 0.55) {
      if (activeLyricOrRemarkNow && (!state._activeOverlayFlags || state._activeOverlayFlags.lyricsFingering)) {
       c.font = `700 ${Math.round(12.5 * uScale)}px ${tabFont}`;
       c.fillStyle = accentCol;
       c.textAlign = 'center'; c.textBaseline = 'bottom';
       c.fillText(activeLyricOrRemarkNow, cardX + cardW * 0.5, cardY + cardH - 16 * uScale);
      }
      const bTot = Math.max(1, Math.round(score.beatsPerBar));
      const curWholeBeat = Math.floor(Math.max(0, beatInBar));
      const dotSpan = (bTot - 1) * 14 * uScale;
      const startBX = cardX + cardW * 0.5 - dotSpan * 0.5;
      const by = cardY + cardH - 8 * uScale;
      for (let b = 0; b < bTot; b++) {
       c.beginPath();
       c.arc(startBX + b * 14 * uScale, by, (b === curWholeBeat ? 3.6 : 2.4) * uScale, 0, Math.PI * 2);
       c.fillStyle = b === curWholeBeat ? accentCol : lineCol;
       c.fill();
      }
     }
     c.restore();
    }
    function resolveActiveStandingVisualizerKind(score) {
     const mode = state.standingInstrumentMode || 'auto';
     if (mode !== 'auto') return mode;
     if (score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit') return 'drum_pad';
     if (score.notationKind === 'jianpu_grand' || score.notationKind === 'jianpu' || score.notationKind === 'staff5_only') return 'piano_waterfall';
     return 'guitar_grid';
    }
    function drawStandingNotationShowcaseStage(c, score, visKind, barIdx, beatInBar, timeSec, virtW, curTop, areaH, pal, uScale, pureAlpha, stMul, forceSingleCard) {
     const nBars = score.measures.length;
     const curM = score.measures[barIdx] || score.measures[0];
     const nextIdx = barIdx + 1 < nBars ? (barIdx + 1) : (state.loopEnabled ? 0 : -1);
     const nextM = nextIdx >= 0 ? score.measures[nextIdx] : null;
     const useSingle = forceSingleCard || state.barsPerRowMode === '1bar' || stMul >= 2.2 || !nextM || virtW < 520;
     const cardW = Math.min(virtW * 0.96, Math.max(virtW * 0.76, 620 * uScale * Math.min(1.75, stMul * 0.85)));
     const cardH = Math.min(areaH * 0.94, Math.max(205 * uScale, 248 * uScale * Math.min(1.65, stMul * 0.85)));
     const cardX = (virtW - cardW) * 0.5;
     const cardY = curTop + (areaH - cardH) * 0.5;
     const bigU = uScale * Math.max(1.05, Math.min(1.42, stMul * 0.76));
     c.save();
     if (!pureAlpha) {
      c.beginPath();
      if (c.roundRect) c.roundRect(cardX, cardY, cardW, cardH, 20 * uScale);
      else c.rect(cardX, cardY, cardW, cardH);
      c.fillStyle = pal.cardBg;
      c.strokeStyle = pal.accent;
      c.lineWidth = 1.6 * uScale;
      c.fill();
      c.stroke();
     }
     const tuningMidi = getTuningMidiArray(score);
     const keyInf = resolveScoreJianpuKeyInfo(score);
     const liveTones = [];
     (curM.events || []).forEach((ev) => {
      if (ev.isRestEvent || !ev.notes) return;
      const dur = Math.max(0.24, ev.dur || 0.5);
      if (beatInBar >= ev.beat - 0.05 && beatInBar < ev.beat + dur * 0.95) {
       ev.notes.forEach((n) => {
        if (n.isDead) return;
        const wm = getWrittenNoteMidiForNotation(n, score, tuningMidi, keyInf.useCapoMidi);
        const jd = midiToJianpuDegree(wm, keyInf.tonicPc);
        const pName = NOTE_NAMES_12[((wm % 12) + 12) % 12] + (Math.floor(wm / 12) - 1);
        const octPfx = jd.oct > 0 ? '高' : (jd.oct < 0 ? '低' : '');
        liveTones.push(`${pName}(${octPfx}${jd.sharp ? '♯' : ''}${jd.num})`);
       });
      }
     });
     const modeTitle = visKind === 'staff5_stage' ? '五线谱动态视奏台' : `简谱动态视奏台 · ${keyInf.label}`;
     c.font = `700 ${Math.round(12.5 * uScale)}px Inter, "Noto Sans SC", sans-serif`;
     c.fillStyle = pal.accent;
     c.textAlign = 'left'; c.textBaseline = 'top';
     c.fillText(`${modeTitle} · 第 ${curM.bar} 小节`, cardX + 16 * uScale, cardY + 10 * uScale);
     if (liveTones.length > 0) {
      c.textAlign = 'right';
      c.fillStyle = pal.ink;
      c.fillText(`当前发音: ${liveTones.slice(0, 6).join(' + ')}`, cardX + cardW - 16 * uScale, cardY + 10 * uScale);
     }
     const savedStaffMode = state.staffMode;
     const savedHelper = state.staff5NoteHelper;
     state.staffMode = visKind === 'staff5_stage' ? 'standard' : 'jianpu';
     if (visKind === 'staff5_stage' && savedHelper === 'off') state.staff5NoteHelper = 'jianpu';
     const innerPad = 24 * uScale;
     const innerY = cardY + (visKind === 'staff5_stage' ? 74 : 58) * uScale;
     const sysH5 = (visKind === 'staff5_stage' ? 44 : 52) * bigU;
     const mEff = Math.max(0.5, getMeasureEffectiveBeats(curM, score));
     const barProg = Math.max(0, Math.min(1, beatInBar / mEff));
     if (useSingle) {
      const mw = cardW - innerPad * 2;
      const g1 = drawStandardMeasureEngraving(c, score, curM, cardX + innerPad, innerY, mw, sysH5, 14 * bigU, sysH5, pal, beatInBar, true, bigU, true);
      if (!state._activeOverlayFlags || state._activeOverlayFlags.playhead) {
       const px = cardX + innerPad + g1.clefPad + barProg * g1.usableW;
       c.strokeStyle = pal.accent; c.lineWidth = 2.6 * uScale;
       c.beginPath(); c.moveTo(px, innerY - 8 * uScale); c.lineTo(px, g1.sysBot + 8 * uScale); c.stroke();
      }
     } else {
      const gapX = 14 * uScale;
      const w0 = (cardW - innerPad * 2 - gapX) * 0.56;
      const w1 = (cardW - innerPad * 2 - gapX) * 0.44;
      const g0 = drawStandardMeasureEngraving(c, score, curM, cardX + innerPad, innerY, w0, sysH5, 14 * bigU, sysH5, pal, beatInBar, true, bigU, true);
      c.save();
      c.globalAlpha *= 0.72;
      drawStandardMeasureEngraving(c, score, nextM, cardX + innerPad + w0 + gapX, innerY, w1, sysH5, 14 * bigU, sysH5, pal, -1, false, bigU * 0.90, false);
      c.restore();
      if (!state._activeOverlayFlags || state._activeOverlayFlags.playhead) {
       const px = cardX + innerPad + g0.clefPad + barProg * g0.usableW;
       c.strokeStyle = pal.accent; c.lineWidth = 2.6 * uScale;
       c.beginPath(); c.moveTo(px, innerY - 8 * uScale); c.lineTo(px, g0.sysBot + 8 * uScale); c.stroke();
      }
     }
     state.staffMode = savedStaffMode;
     state.staff5NoteHelper = savedHelper;
     c.restore();
    }
    function drawStandingChordGridStage(c, score, barIdx, beatInBar, timeSec, virtW, curTop, areaH, pal, uScale, forceSingleCard = false) {
     const nBars = score.measures.length;
     const curM = score.measures[barIdx] || score.measures[0];
     const nextIdx = barIdx + 1 < nBars ? (barIdx + 1) : (state.loopEnabled ? 0 : -1);
     const nextNextIdx = nextIdx >= 0 ? (nextIdx + 1 < nBars ? (nextIdx + 1) : (state.loopEnabled ? 0 : -1)) : -1;
     const nextM = nextIdx >= 0 ? score.measures[nextIdx] : null;
     const nextNextM = nextNextIdx >= 0 ? score.measures[nextNextIdx] : null;
     const visKind = resolveActiveStandingVisualizerKind(score);
     const pureAlpha = Boolean(state.standingPureAlpha) || (!pal.bg && (state.theme === 'alpha-light' || state.theme === 'alpha-ink'));
     const stMul = Math.max(0.8, Math.min(4.0, state.standingScale || 1.80));
     if (visKind === 'piano_waterfall' || visKind === 'piano_imprint') {
      const pW = Math.min(virtW * 0.98, Math.max(virtW * 0.56, 420 * uScale * (stMul / 1.5)));
      const pH = Math.min(areaH * 0.98, Math.max(areaH * 0.62, 240 * uScale * (stMul / 1.4)));
      const pX = (virtW - pW) * 0.5;
      const pY = curTop + (areaH - pH) * 0.5;
      const effU = uScale * Math.max(0.85, Math.min(2.6, stMul * 0.68));
      drawPianoKeyboardAndTracking(c, score, visKind, barIdx, beatInBar, timeSec, pX, pY, pW, pH, pal, effU, pureAlpha);
      return;
     }
     if (visKind === 'staff5_stage' || visKind === 'jianpu_stage') {
      drawStandingNotationShowcaseStage(c, score, visKind, barIdx, beatInBar, timeSec, virtW, curTop, areaH, pal, uScale, pureAlpha, stMul, forceSingleCard);
      return;
     }
     const stStyle = state.standingStyle || 'dual_deck';
     const isDrumVis = visKind === 'drum_pad';
     const isGiantSingle = forceSingleCard || isDrumVis || state.barsPerRowMode === '1bar' || stMul >= 2.15 || stStyle !== 'dual_deck';
     const useDual = !isGiantSingle && nextM && virtW >= 480;
     const mEffBeats = Math.max(0.5, getMeasureEffectiveBeats(curM, score));
     const handoffBeats = Math.min(0.85, mEffBeats * 0.22);
     const rawPhase = beatInBar >= (mEffBeats - handoffBeats)
      ? Math.max(0, Math.min(1, (beatInBar - (mEffBeats - handoffBeats)) / Math.max(0.05, handoffBeats)))
      : 0;
     const easeU = rawPhase * rawPhase * (3 - 2 * rawPhase); // smoothstep: u(0)=0, u(1)=1, u'(0)=u'(1)=0!
     const maxAllowH = pureAlpha ? (areaH * Math.min(1.26, 0.65 + stMul * 0.18)) : (areaH * 0.99);
     const targetH = Math.min(maxAllowH, 235 * uScale * stMul);
     const cardH = Math.max(145, targetH);
     const aspectRatioCard = isDrumVis ? 1.12 : 0.94;
     const cardW = Math.min(virtW * (useDual ? 0.54 : 0.98), cardH * aspectRatioCard);
     const effUScale = uScale * Math.max(0.85, Math.min(3.4, cardH / 225));
     const cardY = curTop + (areaH - cardH) * 0.5;
     const renderChosenCard = (mObj, mIndex, x, y, w, h, isMain, bInBar, uSc, rec, morphVal) => {
      if (isDrumVis) {
       drawStandingDrumPadCard(c, score, mObj, mIndex, x, y, w, h, isMain, bInBar, timeSec, pal, uSc, pureAlpha);
      } else {
       drawSingleStandingBoardCard(c, score, mObj, mIndex, x, y, w, h, isMain, bInBar, timeSec, pal, uSc, rec, morphVal);
      }
     };
     if (useDual) {
      const previewRatio = 0.78;
      const w1 = cardW * previewRatio, h1 = cardH * previewRatio;
      const gap = 18 * uScale;
      const totalW = cardW + gap + w1;
      const slot0X = (virtW - totalW) * 0.5;
      const slot0Y = cardY;
      const slot1X = slot0X + cardW + gap;
      const slot1Y = curTop + (areaH - h1) * 0.5;
      const farRatio = 0.60;
      const w2 = cardW * farRatio, h2 = cardH * farRatio;
      const slot2X = slot1X + w1 * 0.45;
      const slot2Y = curTop + (areaH - h2) * 0.5;
      const lerp = (a, b, t) => a + (b - a) * t;
      if (easeU > 0.01 && nextNextM) {
       const ex = lerp(slot2X, slot1X, easeU);
       const ey = lerp(slot2Y, slot1Y, easeU);
       const ew = lerp(w2, w1, easeU);
       const eh = lerp(h2, h1, easeU);
       const eu = lerp(effUScale * farRatio, effUScale * previewRatio, easeU);
       c.save();
       c.globalAlpha *= (0.72 * easeU);
       renderChosenCard(nextNextM, nextNextIdx, ex, ey, ew, eh, false, 0, eu, false, 0.0);
       c.restore();
      }
      if (easeU < 0.995) {
       const ox = lerp(slot0X, slot0X - cardW * 0.44, easeU);
       const oy = lerp(slot0Y, slot0Y + cardH * 0.05, easeU);
       const ow = lerp(cardW, cardW * 0.86, easeU);
       const oh = lerp(cardH, cardH * 0.86, easeU);
       const ou = lerp(effUScale, effUScale * 0.86, easeU);
       c.save();
       c.globalAlpha *= (1.0 - easeU);
       renderChosenCard(curM, barIdx, ox, oy, ow, oh, true, beatInBar, ou, easeU < 0.5, 1.0 - easeU * 0.3);
       c.restore();
      }
      const nx = lerp(slot1X, slot0X, easeU);
      const ny = lerp(slot1Y, slot0Y, easeU);
      const nw = lerp(w1, cardW, easeU);
      const nh = lerp(h1, cardH, easeU);
      const nu = lerp(effUScale * previewRatio, effUScale, easeU);
      c.save();
      c.globalAlpha *= lerp(0.72, 1.0, easeU);
      renderChosenCard(nextM, nextIdx, nx, ny, nw, nh, easeU > 0.85, 0, nu, easeU >= 0.5, easeU);
      c.restore();
     } else {
      const mainX = (virtW - cardW) * 0.5;
      if (easeU > 0.01 && nextM) {
       c.save();
       c.globalAlpha *= (1.0 - easeU);
       renderChosenCard(curM, barIdx, mainX - easeU * cardW * 0.28, cardY, cardW, cardH, true, beatInBar, effUScale, easeU < 0.5, 1.0);
       c.restore();
       c.save();
       c.globalAlpha *= easeU;
       renderChosenCard(nextM, nextIdx, mainX + (1.0 - easeU) * cardW * 0.28, cardY, cardW, cardH, false, 0, effUScale, easeU >= 0.5, easeU);
       c.restore();
      } else {
       renderChosenCard(curM, barIdx, mainX, cardY, cardW, cardH, true, beatInBar, effUScale, true, 1.0);
      }
     }
     if (stStyle === 'monolith_3d' && !state.isExporting && mainCanvas._currentVirtScale) {
      const vs = mainCanvas._currentVirtScale;
      mainCanvas._fretboardRect = {
       x0: ((virtW - cardW) * 0.5) * vs,
       y0: cardY * vs,
       x1: ((virtW + cardW) * 0.5) * vs,
       y1: (cardY + cardH) * vs
      };
     }
    }
    function renderFrameDeterministic(timeSec, targetCanvas, targetCtx) {
     const cnv = targetCanvas || mainCanvas;
     const c = targetCtx || mainCtx;
     const realW = cnv.width;
     const realH = cnv.height;
     const aspect = realW / Math.max(1, realH);
     const isLiveMobileNarrow = !state.isExporting && window.innerWidth < 680;
     const virtW = isLiveMobileNarrow
      ? (aspect < 0.85 ? 540 : 780)
      : (aspect < 0.85 ? 760 : 1280);
     const virtH = virtW / aspect;
     const vScale = realW / virtW;
     if (!targetCanvas || targetCanvas === mainCanvas) {
      mainCanvas._currentVirtScale = vScale;
      mainCanvas._hitEvents = [];
      mainCanvas._hitNotes = [];
      mainCanvas._hitChords = [];
      mainCanvas._hitMeasures = [];
      mainCanvas._fretboardRect = null;
      mainCanvas._fretResetRect = null;
     }
     const score = getActiveScore();
     const pal = getPalette();
     const secPerBeat = getSecPerBeat(score);
     const secPerBar = score.beatsPerBar * secPerBeat;
     let isCountIn = false, countInBeat = 1, barIdx = 0, beatInBar = 0, barProg = 0;
     if (timeSec < 0) {
      isCountIn = true;
      const p = 1 + (timeSec / secPerBar);
      countInBeat = Math.max(1, Math.min(score.beatsPerBar, Math.floor(p * score.beatsPerBar) + 1));
     } else {
      const loc = locateMeasureAtTotalBeats(score, timeSec / secPerBeat);
      barIdx = loc.barIdx;
      beatInBar = loc.beatInBar;
      barProg = loc.barProg;
     }
     const activeM = score.measures[barIdx] || score.measures[0];
     const imgs = loadedPageImagesMap.get(score.id) || [];
     if ((state.renderSource === 'rawslice' || state.renderSource === 'raw_alpha_dark' || state.renderSource === 'raw_alpha_white') && imgs.length > 0) {
      let mMode = 'opaque';
      if (state.theme === 'screen-black') mMode = 'screen-black';
      else if (state._rawOverlayMatteOpts && state._rawOverlayMatteOpts.inkHex) mMode = 'alpha-hex';
      else if (state.renderSource === 'raw_alpha_white' || state.theme === 'alpha-light') mMode = 'alpha-white';
      else if (state.renderSource === 'raw_alpha_dark' || state.theme === 'alpha-ink') mMode = 'alpha-dark';
      const mOpts = Object.assign({ mode: mMode }, state._rawOverlayMatteOpts || {});
      drawOriginalScoreWithLivePointer(c, realW, realH, score, barIdx, beatInBar, isCountIn, !state.isExporting, mOpts);
      return { barIdx, beatInBar, isCountIn, activeMeasure: activeM };
     }
     if (c.setTransform) c.setTransform(1, 0, 0, 1, 0, 0);
     c.save();
     try {
     c.clearRect(0, 0, realW, realH);
     if (pal.bg) {
      c.fillStyle = pal.bg;
      c.fillRect(0, 0, realW, realH);
     }
     let topOffsetVirt = 0;
     if (state.renderSource === 'dualsplit' && imgs.length > 0) {
      const splitTopPx = Math.round(realH * 0.44);
      if (!window._sharedOffscreenSplitCanvas) {
       window._sharedOffscreenSplitCanvas = document.createElement('canvas');
      }
      const offOrig = window._sharedOffscreenSplitCanvas;
      if (offOrig.width !== realW || offOrig.height !== splitTopPx) {
       offOrig.width = realW;
       offOrig.height = splitTopPx;
      }
      drawOriginalScoreWithLivePointer(offOrig.getContext('2d'), realW, splitTopPx, score, barIdx, beatInBar, isCountIn, false);
      c.drawImage(offOrig, 0, 0);
      c.strokeStyle = 'rgba(0,0,0,0.10)';
      c.lineWidth = Math.max(1, 1.5 * vScale);
      c.beginPath(); c.moveTo(0, splitTopPx); c.lineTo(realW, splitTopPx); c.stroke();
      topOffsetVirt = virtH * 0.45;
     }
     c.scale(vScale, vScale);
     const uScale = state.scoreScale * (topOffsetVirt > 0 ? 0.86 : 1.0);
     const titleFont = OFL_FONTS[state.titleFontKey] || OFL_FONTS.garamond;
     const isRibbonStrip = aspect >= 3.0;
     const sidePad = Math.max(28, virtW * 0.042);
     let curTop = topOffsetVirt + (isRibbonStrip ? 14 : (topOffsetVirt > 0 ? 14 : 24));
     if (!isRibbonStrip && topOffsetVirt === 0 && !(state.showCompareSplit && !state.isExporting && state.origZoomMode === 'rowlock') && !isLiveMobileNarrow && state.cameraMode === 'page') {
      c.font = `700 ${Math.round(24 * state.titleScale)}px ${titleFont}`;
      c.fillStyle = pal.ink; c.textAlign = 'center';
      c.fillText(score.title, virtW * 0.5, curTop + 20);
      if (score.subtitle) {
       c.font = `500 ${Math.round(12 * state.titleScale)}px ${titleFont}`;
       c.fillStyle = pal.inkSub;
       c.fillText(score.subtitle, virtW * 0.5, curTop + 39);
      }
      const preset = TUNING_PRESETS[score.tuningKey] || TUNING_PRESETS.standard;
      c.font = `500 11.5px ${titleFont}`;
      c.fillStyle = pal.inkSub; c.textAlign = 'left';
      c.fillText(preset.name, sidePad, curTop + 34);
      c.font = `700 14px ${titleFont}`;
      c.fillStyle = pal.ink;
      c.fillText(`♩ = ${score.bpm}`, sidePad, curTop + 54);
      if (state.showAnnotations && state.showChordDiagrams && score.chordDiagrams && score.chordDiagrams.length > 0) {
       const totalDiagW = score.chordDiagrams.length * 64;
       const startDX = virtW - sidePad - totalDiagW;
       score.chordDiagrams.forEach((dg, dIdx) => {
        drawChordDiagramMini(c, dg, startDX + dIdx * 64, curTop + 12, 0.86, pal.ink, pal.inkSub, titleFont);
       });
      }
      curTop += 74;
     } else if (state._activeOverlayFlags) {
      const fl = state._activeOverlayFlags;
      const hdrParts = [];
      if (fl.songTitle && score.title) hdrParts.push(score.title);
      if (fl.tempoTime) hdrParts.push(`♩=${score.bpm} (${score.beatsPerBar}/${score.beatUnit})`);
      if (hdrParts.length > 0) {
       c.font = `700 ${Math.round(15 * state.titleScale)}px ${titleFont}`;
       c.fillStyle = pal.ink; c.textAlign = 'center';
       c.fillText(hdrParts.join('  ·  '), virtW * 0.5, curTop + 14);
       curTop += 28;
      }
     } else if (!isRibbonStrip) {
      c.font = `700 ${Math.round(15 * state.titleScale)}px ${titleFont}`;
      c.fillStyle = pal.ink; c.textAlign = 'left';
      c.fillText(`${score.title}  ·  ♩=${score.bpm}  (${score.beatsPerBar}/${score.beatUnit})`, sidePad, curTop + 14);
      curTop += 32;
     }
     const activeNotes = [];
     if (!isCountIn) {
      const srcEvs = activeM.mergedEvents || activeM.events || [];
      srcEvs.forEach((ev) => {
       if (ev.isRestEvent || !ev.notes) return;
       ev.notes.forEach((n) => {
        if (n.isTiedDest) return;
        const nDur = Math.max(0.24, (typeof n.noteDur === 'number' && n.noteDur > 0) ? n.noteDur : (ev.dur || 0.5));
        if (beatInBar >= ev.beat - 0.04 && beatInBar < ev.beat + nDur * 0.96) {
         activeNotes.push(n);
        }
       });
      });
     }
     const showFret = state.showFretboard && state.cameraMode !== 'standing' && !isRibbonStrip && (virtH - curTop > 225);
     const fretH = showFret ? 78 * uScale : 0;
     const scoreAreaH = Math.max(96, virtH - curTop - fretH - (showFret ? 20 : 12));
     const s5H = 29 * uScale;
     const midG = 32 * uScale;
     const tbH = 50 * uScale;
     const hasCoupledVocalTrack = score.measures.some(m => m.vocalEvents && m.vocalEvents.length > 0);
     const isGrandPianoJianpu = score.notationKind === 'jianpu_grand' || score.measures.some(m => m.lhEvents && m.lhEvents.length > 0);
     const coupledJpExtra = 46 * uScale;
     const singleSysH = (state.staffMode === 'both'
      ? (s5H + midG + tbH)
      : (state.staffMode === 'all3'
        ? (s5H + midG + tbH + coupledJpExtra)
        : (state.staffMode === 'tab_jianpu'
          ? (tbH + coupledJpExtra)
          : (state.staffMode === 'std_jianpu'
            ? (s5H + coupledJpExtra)
            : (state.staffMode === 'tab'
              ? (tbH + (hasCoupledVocalTrack ? 44 * uScale : 18 * uScale))
              : (state.staffMode === 'jianpu'
                ? (s5H * (isGrandPianoJianpu ? 2.85 : 1.65))
                : s5H))))));
     if (state.cameraMode === 'standing') {
      drawStandingChordGridStage(c, score, barIdx, beatInBar, Math.max(0, timeSec), virtW, curTop, scoreAreaH, pal, uScale, virtW < 460);
     } else if (state.cameraMode === 'page' || state.cameraMode === 'wipe') {
      let cleanRows = [];
      if (state.barsPerRowMode === '1bar') {
       cleanRows = score.measures.map(m => [m]);
      } else if (state.barsPerRowMode === '2bar') {
       for (let k = 0; k < score.measures.length; k += 2) {
        cleanRows.push(score.measures.slice(k, k + 2));
       }
      } else if (aspect <= 0.90) {
       for (let k = 0; k < score.measures.length; k += 2) {
        cleanRows.push(score.measures.slice(k, k + 2));
       }
      } else {
       const rowMap = new Map();
       score.measures.forEach((m) => {
        const r = m.row || 0;
        if (!rowMap.has(r)) rowMap.set(r, []);
        rowMap.get(r).push(m);
       });
       cleanRows = Array.from(rowMap.values());
      }
      const activeRowIdx = Math.max(0, cleanRows.findIndex(arr => arr.some(x => x.bar === activeM.bar)));
      const isSingleRowLocked = state.barsPerRowMode === '1bar' || topOffsetVirt > 0 || (state.showCompareSplit && !state.isExporting && state.origZoomMode === 'rowlock') || (isLiveMobileNarrow && aspect > 0.95);
      const isDualVoiceStack = (state.voiceDisplayMode === 'dual_row') && score.measures.some(m => m.voiceStreams && m.voiceStreams.length >= 2);
      const drumHeight=score.showDrums&&!score.onlyDrums?s5H+40*uScale:0;
      const effSingleSysH = (isDualVoiceStack ? (singleSysH * 1.72 * (state.multiVoiceGapScale || 1.0) + 22 * uScale) : singleSysH)+drumHeight;
      const rowPitchEst = effSingleSysH + 50 * uScale;
      const maxRowsCap = aspect <= 0.90 ? 3 : 2;
      const maxRowsFit = isSingleRowLocked ? 1 : Math.min(maxRowsCap, Math.max(1, Math.floor((scoreAreaH + 22 * uScale) / rowPitchEst)));
      const visibleRows = [];
      if (maxRowsFit === 1) {
       visibleRows.push(activeRowIdx);
      } else {
       const maxStart = Math.max(0, cleanRows.length - maxRowsFit);
       const startR = Math.min(maxStart, activeRowIdx);
       for (let k = 0; k < Math.min(maxRowsFit, cleanRows.length); k++) visibleRows.push(startR + k);
      }
      const rowSpacing = effSingleSysH + 52 * uScale;
      const startY = curTop + Math.max(18, (scoreAreaH - Math.min(cleanRows.length, maxRowsFit) * rowSpacing + 30) * 0.35);
      visibleRows.forEach((rIdx, slot) => {
       if (rIdx < 0 || rIdx >= cleanRows.length) return;
       const rowMeasures = cleanRows[rIdx];
       const ry = startY + slot * rowSpacing;
       const fullRowW = virtW - sidePad * 2;
       const usedRowW = (state.barsPerRowMode !== '1bar' && rowMeasures.length === 1 && cleanRows[0].length >= 3) ? fullRowW * 0.42 : fullRowW;
       const rowGiantMul = state.barsPerRowMode === '1bar' ? Math.min(1.85, Math.max(1.22, scoreAreaH / Math.max(90, singleSysH * 1.55))) : 1.0;
       const weights = rowMeasures.map(m => Math.max(4, m.events.length));
       const wSum = weights.reduce((a, b) => a + b, 0);
       let curX = sidePad;
       const vMode = state.voiceDisplayMode || 'merged';
       const gapMul = Math.max(0.65, Math.min(1.65, state.multiVoiceGapScale || 1.0));
       const splitFrac = Math.max(0.35, Math.min(0.65, (state.multiVoiceSplitPct || 50) / 100));
       rowMeasures.forEach((m, mInRow) => {
        const mw = (weights[mInRow] / wSum) * usedRowW;
        const isCur = m.bar === activeM.bar;
        const effU = uScale * rowGiantMul;
        const has2Voices = m.voiceStreams && m.voiceStreams.length >= 2;
        if (vMode === 'dual_row' && has2Voices) {
         const mV1 = { ...m, sourceMeasure:m, events: m.voiceStreams[0] };
         const mV2 = { ...m, sourceMeasure:m, chord: '', sectionLabel: '', events: m.voiceStreams[1] };
         const subU = effU * 0.84;
         const geom1 = drawStandardMeasureEngraving(c, score, mV1, curX, ry, mw, s5H * 0.82, midG * 0.72, tbH * 0.84, pal, beatInBar, isCur, subU, mInRow === 0);
         const ry2 = geom1.sysBot + 24 * subU * gapMul;
         const geom2 = drawStandardMeasureEngraving(c, score, mV2, curX, ry2, mw, s5H * 0.82, midG * 0.72, tbH * 0.84, pal, beatInBar, isCur, subU, mInRow === 0);
         if (mInRow === 0) {
          c.save();
          c.strokeStyle = pal.accent; c.lineWidth = 2.0 * subU;
          c.beginPath();
          c.moveTo(curX + 3 * subU, ry - 4 * subU); c.lineTo(curX - 4 * subU, ry - 4 * subU);
          c.lineTo(curX - 4 * subU, geom2.sysBot + 4 * subU); c.lineTo(curX + 3 * subU, geom2.sysBot + 4 * subU);
          c.stroke();
          c.font = `700 ${Math.round(8.5 * subU)}px Inter, sans-serif`;
          c.fillStyle = pal.accent; c.textAlign = 'right';
          c.fillText('V1', curX - 6 * subU, ry + 12 * subU);
          c.fillText('V2', curX - 6 * subU, ry2 + 12 * subU);
          c.restore();
         }
         if (isCur && !isCountIn && (!state._activeOverlayFlags || state._activeOverlayFlags.playhead)) {
          const px = curX + geom1.clefPad + barProg * geom1.usableW;
          c.strokeStyle = pal.accent; c.lineWidth = 2.4 * uScale;
          c.beginPath(); c.moveTo(px, ry - 8 * subU); c.lineTo(px, geom2.sysBot + 8 * subU); c.stroke();
         }
        } else if (vMode === 'side_by_side' && has2Voices) {
         const gapX = 10 * effU * gapMul;
         const wLeft = (mw - gapX) * splitFrac;
         const wRight = mw - gapX - wLeft;
         const mV1 = { ...m, sourceMeasure:m, events: m.voiceStreams[0] };
         const mV2 = { ...m, sourceMeasure:m, sectionLabel: '声部2', events: m.voiceStreams[1] };
         const gL = drawStandardMeasureEngraving(c, score, mV1, curX, ry, wLeft, s5H * rowGiantMul, midG * rowGiantMul, tbH * rowGiantMul, pal, beatInBar, isCur, effU * 0.92, mInRow === 0);
         const gR = drawStandardMeasureEngraving(c, score, mV2, curX + wLeft + gapX, ry, wRight, s5H * rowGiantMul, midG * rowGiantMul, tbH * rowGiantMul, pal, beatInBar, isCur, effU * 0.92, false);
         if (isCur && !isCountIn && (!state._activeOverlayFlags || state._activeOverlayFlags.playhead)) {
          const pxL = curX + gL.clefPad + barProg * gL.usableW;
          const pxR = curX + wLeft + gapX + gR.clefPad + barProg * gR.usableW;
          c.strokeStyle = pal.accent; c.lineWidth = 2.1 * uScale;
          c.beginPath(); c.moveTo(pxL, ry - 8 * uScale); c.lineTo(pxL, gL.sysBot + 8 * uScale); c.stroke();
          c.beginPath(); c.moveTo(pxR, ry - 8 * uScale); c.lineTo(pxR, gR.sysBot + 8 * uScale); c.stroke();
         }
        } else {
         const geom = drawStandardMeasureEngraving(c, score, m, curX, ry, mw, s5H * rowGiantMul, midG * rowGiantMul, tbH * rowGiantMul, pal, beatInBar, isCur, effU, mInRow === 0);
         if (isCur && !isCountIn && (!state._activeOverlayFlags || state._activeOverlayFlags.playhead)) {
          const px = curX + geom.clefPad + barProg * geom.usableW;
          c.strokeStyle = pal.accent;
          c.lineWidth = 2.4 * uScale;
          c.beginPath(); c.moveTo(px, ry - 10 * uScale); c.lineTo(px, geom.sysBot + 10 * uScale); c.stroke();
          c.beginPath(); c.arc(px, ry - 10 * uScale, 3.8 * uScale, 0, Math.PI * 2);
          c.fillStyle = pal.accent; c.fill();
         }
        }
        curX += mw;
       });
      });
     } else {
      const barW = 360 * uScale;
      const anchorX = sidePad + (virtW - sidePad * 2) * 0.36;
      const ry = curTop + (scoreAreaH - singleSysH) * 0.45;
      const streamOff = (barIdx + barProg) * barW;
      c.save();
      c.beginPath(); c.rect(0, curTop - 20, virtW, scoreAreaH + 36); c.clip();
      score.measures.forEach((m, idx) => {
       const mx = anchorX + idx * barW - streamOff;
       if (mx + barW < -80 || mx > virtW + 80) return;
       c.save();
       if (state.cameraMode === 'dof') {
        const dist = Math.abs((idx + 0.5) - (barIdx + barProg));
        if (dist > 0.55 && typeof c.filter === 'string') {
         c.filter = `blur(${Math.min(4.5, (dist - 0.55) * 3.2).toFixed(1)}px)`;
         c.globalAlpha = Math.max(0.32, 1 - dist * 0.35);
        }
       }
       drawStandardMeasureEngraving(c, score, m, mx, ry, barW, s5H, midG, tbH, pal, beatInBar, idx === barIdx, uScale, idx === 0);
       c.restore();
      });
      if (!state._activeOverlayFlags || state._activeOverlayFlags.playhead) {
       c.strokeStyle = pal.accent; c.lineWidth = 2.6 * uScale;
       c.beginPath(); c.moveTo(anchorX, ry - 12 * uScale); c.lineTo(anchorX, ry + singleSysH + 12 * uScale); c.stroke();
      }
      c.restore();
     }
     if (showFret) {
      renderMiniFretboard(c, sidePad, virtH - fretH - 10, virtW - sidePad * 2, fretH, activeNotes, score.capo || 0, pal, uScale);
     }
     if (isCountIn) {
      c.fillStyle = 'rgba(29,29,31,0.88)';
      c.beginPath();
      c.roundRect ? c.roundRect(virtW * 0.5 - 75, topOffsetVirt + 14, 150, 34, 999) : c.rect(virtW * 0.5 - 75, topOffsetVirt + 14, 150, 34);
      c.fill();
      c.font = '700 13px Inter, sans-serif'; c.fillStyle = '#FFFFFF';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(`预备拍 ${countInBeat} / ${score.beatsPerBar}`, virtW * 0.5, topOffsetVirt + 31);
     }
     } finally {
      c.restore();
     }
     return { barIdx, beatInBar, isCountIn, activeMeasure: activeM };
    }
