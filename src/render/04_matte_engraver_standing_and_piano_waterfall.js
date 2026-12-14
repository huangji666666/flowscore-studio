    // PATH 2 ENGINE: v25.0 ADAPTIVE ALPHA MATTE & WATERMARK CLEANROOM EXTRACTOR
    const transparentMatteCache = new Map();
    const pendingMattes = new Map();
    function invalidateMatteCache(scoreId) {
     for (const [key, controller] of pendingMattes) {
      if (!scoreId || key.startsWith(`${scoreId}_`)) {
       controller.abort();
       pendingMattes.delete(key);
      }
     }
     for (const [key, cnv] of transparentMatteCache.entries()) {
      if (!scoreId || key.startsWith(`${scoreId}_`)) {
       if (cnv) { delete cnv._osfStaticSvgImage; cnv.width = 0; cnv.height = 0; }
       transparentMatteCache.delete(key);
      }
     }
    }
    function getOrBuildTransparentScoreMatte(scoreId, pageIdx, srcImg, inkColorMode, cleanStrength, preview = false) {
     const scoreObj = getActiveScore();
     const pageCfg = typeof getEffectivePageMatte === 'function'
      ? getEffectivePageMatte(scoreObj, pageIdx)
      : null;
     const cm = state.cropMargins || { top: 0, bottom: 0, left: 0, right: 0 };
     const autoTopN = (scoreObj && scoreObj.zones && scoreObj.zones.headerTopNorm) ? scoreObj.zones.headerTopNorm : 0;
     const autoBotN = (scoreObj && scoreObj.zones && scoreObj.zones.scoreBotNorm) ? Math.min(0.995, scoreObj.zones.scoreBotNorm + 0.085) : 1;
     const effTop = Math.max(autoTopN > 0.04 ? (autoTopN - 0.008) * 100 : 0, Number(pageCfg?.top ?? cm.top ?? 0));
     const effBot = Math.max(autoBotN < 0.94 ? (1 - autoBotN) * 100 : 0, Number(pageCfg?.bottom ?? cm.bottom ?? 0));
     const effLeft = Number(pageCfg?.left ?? cm.left ?? 0);
     const effRight = Number(pageCfg?.right ?? cm.right ?? 0);
     const isHexInk = typeof inkColorMode === 'string' && /^#[0-9a-fA-F]{6}$/.test(inkColorMode);
     const effectiveInkMode = isHexInk
      ? 'custom'
      : (inkColorMode === 'white' ? 'white' : (pageCfg?.inkMode || 'dark'));
     const effectiveInkColor = isHexInk ? inkColorMode : (pageCfg?.inkColor || '#14171f');
     const settings = {
      cleanStrength: Number(pageCfg?.cleanStrength ?? cleanStrength ?? 38),
      watermarkCut: Number(pageCfg?.watermarkCut ?? 22),
      removeColorStamps: pageCfg ? pageCfg.removeColorStamps !== false : (state.eraseColorStamps !== false),
      stampSensitivity: Number(pageCfg?.stampSensitivity ?? 24),
      strokeBoost: Number(pageCfg?.strokeBoost ?? 0),
      cleanEdges: pageCfg ? pageCfg.cleanEdges !== false : true,
      enhanceMode: pageCfg?.enhanceMode || 'adaptive',
      unsharpAmount: Number(pageCfg?.unsharpAmount ?? 0),
      shadowLift: Number(pageCfg?.shadowLift ?? 0),
      morphBoost: Number(pageCfg?.morphBoost ?? 0),
      removeColors: pageCfg?.removeColors || [],
      top: effTop,
      bottom: effBot,
      left: effLeft,
      right: effRight,
      eraseRects: pageCfg?.eraseRects || [],
      eraseStrokes: pageCfg?.eraseStrokes || [],
      restoreStrokes: pageCfg?.restoreStrokes || [],
      inkMode: effectiveInkMode,
      inkColor: effectiveInkColor,
      haloWidth: Number(pageCfg?.haloWidth ?? 0),
      haloColor: pageCfg?.haloColor || (effectiveInkMode === 'white' ? '#0c1018' : '#ffffff'),
      haloOpacity: Number(pageCfg?.haloOpacity ?? 0.78)
     };
     const revision = pageCfg?._rev || 0;
     const cacheKey = `${scoreId}_p${pageIdx}_${effectiveInkMode}_${effectiveInkColor}_em${settings.enhanceMode}_us${Math.round(settings.unsharpAmount)}_sl${Math.round(settings.shadowLift)}_mb${settings.morphBoost}_s${Math.round(settings.cleanStrength)}_w${Math.round(settings.watermarkCut)}_h${settings.haloWidth}_${settings.haloColor}_${Math.round(settings.haloOpacity * 100)}_r${revision}_c${Math.round(effTop)}_${Math.round(effBot)}_${Math.round(effLeft)}_${Math.round(effRight)}`;
     if (transparentMatteCache.has(cacheKey)) {
      return transparentMatteCache.get(cacheKey);
     }
     if (preview && !state.isExporting && pendingMattes.has(cacheKey)) return null;
     const w = srcImg.naturalWidth || srcImg.width || 1000;
     const h = srcImg.naturalHeight || srcImg.height || 700;
     const outCnv = document.createElement('canvas');
     outCnv.width = w;
     outCnv.height = h;
     const ctx = outCnv.getContext('2d', { willReadFrequently: true });
     ctx.drawImage(srcImg, 0, 0, w, h);
     const imgData = ctx.getImageData(0, 0, w, h);
     const store = cleaned => {
      if (transparentMatteCache.size >= 8) transparentMatteCache.delete(transparentMatteCache.keys().next().value);
      ctx.putImageData(new ImageData(cleaned, w, h), 0, 0);
      outCnv._osfStaticSvgImage = true;
      transparentMatteCache.set(cacheKey, outCnv);
      return outCnv;
     };
     if (preview && !state.isExporting) {
      const controller = new AbortController();
      pendingMattes.set(cacheKey, controller);
      processMatteInBackground(imgData.data, w, h, settings, controller.signal).then(cleaned => {
       if (controller.signal.aborted) return;
       pendingMattes.delete(cacheKey);
       if (!transparentMatteCache.has(cacheKey)) store(cleaned);
       if (getActiveScore().id !== scoreId || state.isExporting) return;
       if (state.activeWorkspace === 'videostudio') renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
       else syncTransportUI(true);
      }).catch(err => {
       if (!controller.signal.aborted) {
        pendingMattes.delete(cacheKey);
        console.warn('Matte preview failed', err);
       }
      });
      return null;
     }
     return store(processMattePixels(imgData.data, w, h, settings));
    }
    function hexToRgbaStr(hex, alpha) {
     if (!hex || typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return `rgba(0, 113, 227, ${alpha})`;
     const r = parseInt(hex.slice(1, 3), 16);
     const g = parseInt(hex.slice(3, 5), 16);
     const b = parseInt(hex.slice(5, 7), 16);
     return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    function drawOriginalScoreWithLivePointer(c, cw, ch, score, barIdx, beatInBar, isCountIn, allowSmoothCam, matteOpts = null) {
     const foreground = matteOpts?.foreground || c;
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
     if (!state._activeCropTransform) c.clearRect(0, 0, cw, ch);
     if (matteOpts?.paper) {
      c.fillStyle = matteOpts.paper;
      c.fillRect(0, 0, cw, ch);
     } else if (mode === 'screen-black') {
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
      scoreFillText(c, '导入您的曲谱图片或 PDF 后，此处将实时显示五六线连谱原图与同步滑动指针', cw * 0.5, ch * 0.5);
      c.restore();
      return null;
     }
     const m = score.measures[barIdx] || score.measures[0];
     const box = m.origBox || { pageIdx: 0, x0: 0.06, x1: 0.94, innerX0: 0.08, sysY0: 0.20, sysY1: 0.55 };
     const forceFullPage = Boolean(matteOpts && matteOpts.forceFullPage);
     const pageIdx = (matteOpts && typeof matteOpts.forcePageIdx === 'number')
      ? Math.max(0, Math.min(imgs.length - 1, matteOpts.forcePageIdx))
      : Math.min(imgs.length - 1, box.pageIdx || 0);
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
     const sameRowBars = state.activeWorkspace==='editor' && reviewMode==='compare' ? [m] : pageMeasures.filter(x => (x.row || 0) === activeRowNum);
     const isEditorCompare = state.activeWorkspace === 'editor' && typeof reviewMode !== 'undefined' && reviewMode === 'compare';
     if (!forceFullPage && state.origZoomMode === 'rowlock' && !state.origShowLaser && !isEditorCompare && typeof MotionFxEngine !== 'undefined' && MotionFxEngine && typeof MotionFxEngine.renderMotionMattedScore === 'function') {
      const fxRes = MotionFxEngine.renderMotionMattedScore({
       c, foreground, cw, ch, score, barIdx, beatInBar, isCountIn,
       imgs, mode, customInkHex, customAccHex, zoomMul,
       showBarNum, showPlayhead, showSongTitle, showTempoTime,
       isTransparentBg, isWhiteInk
      });
      if (fxRes && fxRes.handled) {
       c.restore();
       return fxRes;
      }
     }
     let rowClipRect = null;
     const topHeaderReserve = (showSongTitle || showTempoTime) ? Math.min(28, ch * 0.18) : 0;
     const availCh = Math.max(40, ch - topHeaderReserve);
     if (!forceFullPage && state.origZoomMode === 'rowlock' && sameRowBars.length > 0) {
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
     const pageMatteCfg = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(score, pageIdx) : null;
     const staffFilter = pageMatteCfg?.staff || 'all';
     const sourceToDraw = (mode === 'opaque')
      ? img
      : getOrBuildTransparentScoreMatte(score.id, pageIdx, img, matteColorArg, state.matteCleanStrength, true);
     const drawPage=()=>{
      if (!sourceToDraw) return;
      const drawCrisp = (typeof ImageSharpPdf !== 'undefined' && ImageSharpPdf && ImageSharpPdf.drawCrispDownscaled)
       ? ImageSharpPdf.drawCrispDownscaled
       : (ctx2, s2, sx2, sy2, sw2, sh2, dx2, dy2, dw2, dh2) => ctx2.drawImage(s2, sx2, sy2, sw2, sh2, dx2, dy2, dw2, dh2);
      const crispOpt = { crispAlpha: mode !== 'opaque' };
      if (staffFilter === 'all') {
       const srcW = sourceToDraw.naturalWidth || sourceToDraw.width || 1;
       const srcH = sourceToDraw.naturalHeight || sourceToDraw.height || 1;
       drawCrisp(c, sourceToDraw, 0, 0, srcW, srcH, drawX, drawY, drawW, drawH, crispOpt);
       return;
      }
      const list = rowClipRect ? sameRowBars : pageMeasures;
      for (const bar of list) {
       const b = bar.origBox;
       if (!b) continue;
       let topN = b.sysY0;
       let botN = b.sysY1;
       if (b.s5Y1 != null && b.tabY0 != null && b.tabY0 > b.s5Y1) {
        const mid = (b.s5Y1 + b.tabY0) * 0.5;
        if (staffFilter === 'tab') topN = mid;
        if (staffFilter === 'staff') botN = mid;
       }
       const sw = Math.max(1, (b.x1 - b.x0) * sourceToDraw.width);
       const sh = Math.max(1, (botN - topN) * sourceToDraw.height);
       drawCrisp(c, sourceToDraw, b.x0 * sourceToDraw.width, topN * sourceToDraw.height, sw, sh, drawX + b.x0 * drawW, drawY + topN * drawH, (b.x1 - b.x0) * drawW, (botN - topN) * drawH, crispOpt);
      }
     };
     if (rowClipRect) {
      c.save();
      c.beginPath();
      c.rect(rowClipRect.x, rowClipRect.y, rowClipRect.w, rowClipRect.h);
      c.clip();
      drawPage();
      c.restore();
     } else {
      drawPage();
     }
     c.restore();
     c = foreground;
     c.save();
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
       scoreFillText(c, parts.join('  ·  '), cw * 0.5, topHeaderReserve * 0.52);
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
     const isActiveBarOnPage = (effBox.pageIdx || 0) === pageIdx;
     if (showPlayhead && isActiveBarOnPage) {
      c.fillStyle = hexToRgbaStr(accHex, 0.08);
      c.strokeStyle = hexToRgbaStr(accHex, 0.32);
      c.lineWidth = 1.25;
      c.beginPath();
      if (c.roundRect) c.roundRect(mx0, my0, Math.max(8, mx1 - mx0), Math.max(18, my1 - my0), 6);
      else c.rect(mx0, my0, Math.max(8, mx1 - mx0), Math.max(18, my1 - my0));
      c.fill();
      c.stroke();
     }
     if (showBarNum && isActiveBarOnPage) {
      c.fillStyle = accHex;
      c.font = '700 10.5px Inter, sans-serif';
      c.textAlign = 'left'; c.textBaseline = 'bottom';
      scoreFillText(c, `第${effM.bar}小节`, mx0 + 2, Math.max(topHeaderReserve + 11, my0 - 2));
     }
     const ptrNormX = computeExactPointerNormX(effM, isCountIn ? 0 : beatInBar, score.beatsPerBar);
     const px = drawX + ptrNormX * drawW;
     if (showPlayhead && isActiveBarOnPage) {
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
          if(n.drumRole||n.isRest||n.isTiedDest)return;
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
     const hitMap = { pageIdx, drawX, drawY, drawW, drawH };
     if (c === origCtx) origCanvas._lastHitMap = hitMap;
     c.restore();
     return { px, my0, my1, barLeft: mx0, barRight: mx1, hitMap };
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
     for(const m of score?.measures || []) segmentCache.delete(m);
     if(score.matteOnly) return;
     if (!score || !score.measures || !score.measures.length) return;
     const isDrum = score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit';
     const isPianoJianpu = score.instrument==='piano' || score.notationKind === 'jianpu_grand' || score.notationKind === 'jianpu';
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
       const chordTrack=score.creationTemplate==='ensemble' ? score.tracks.indexOf(ScoreTracks.leadTrack(score)) : -1;
       const inferred = inferMeasureChordSymbol(chordTrack<0?m:{...m,events:m.voiceStreams[chordTrack]}, score);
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
      scoreFillText(c, diag.name, x + gw * 0.5, y - 9.6 * scale);
     }
     if (diag.baseFret > 1) {
      c.font = `600 ${Math.max(8, Math.round(8.5 * scale))}px Inter, sans-serif`;
      c.fillStyle = inkSub; c.textAlign = 'right';
      scoreFillText(c, `${diag.baseFret}fr`, x - 3.5 * scale, y + dy * 0.78);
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
       scoreFillText(c, '×', sx, y - 2.5 * scale);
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
     const track = n.trackId != null && score.tracks?.find(t => t.id === n.trackId);
     if (track && !track.drums && Number.isFinite(track.tuning?.[n.str-1])) {
      return track.tuning[n.str-1] + (n.fret || 0) + (applyCapo ? track.capo ?? score.capo ?? 0 : 0) + (track.instrument==='uke'?0:12);
     }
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
     if (mode === 'fixed_c' || (mode==='auto_movable' && score.creationTemplate==='ensemble')) {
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
    // New scores count in the meter denominator. Glyphs and beams use quarter notes.
    function engravingQuarterScale(score) {
     return score.creationTemplate ? 4 / score.beatUnit : 1;
    }
    function engravingBeatGroup(score, beat) {
     const compound = score.creationTemplate && score.beatUnit === 8 && score.beatsPerBar >= 6 && score.beatsPerBar % 3 === 0;
     return Math.floor(beat / (compound ? 3 : 1) + 0.001);
    }
    function shortNoteFlags(quarters) {
     return quarters <= 0.14 ? 3 : quarters <= 0.28 ? 2 : quarters <= 0.55 ? 1 : 0;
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
      const rawDur = (ev.dur || 0.5) * engravingQuarterScale(score);
      const isRest = Boolean(ev.isRestEvent || !ev.notes || ev.notes.length === 0);
      const isHit = isActiveBar && activeBeat >= ev.beat - 0.05 && activeBeat < ev.beat + Math.max(0.22, (ev.dur || 0.5) * 0.95);
      if (isRest) {
       const restUl = shortNoteFlags(rawDur);
       return {
        ev, eIdx, ex, effDur: rawDur, isHit, isRest: true,
        chordStack: [{ jNum: 0, jOct: 0, jAcc: 0, nRef: null, nIdx: -1 }],
        ulCnt: restUl,
        dotted: Math.abs(rawDur - 0.75) < 0.05 || Math.abs(rawDur - 1.5) < 0.06 || Math.abs(rawDur - 3.0) < 0.08,
        beatBucket: engravingBeatGroup(score, ev.beat || 0)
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
      const ulCnt = topN.underlines !== undefined ? topN.underlines : (shortNoteFlags(rawDur));
      const dotted = Boolean(topN.dotted) || Math.abs(rawDur - 0.75) < 0.05 || Math.abs(rawDur - 1.5) < 0.06 || Math.abs(rawDur - 3.0) < 0.08;
      return { ev, eIdx, ex, effDur: rawDur, isHit, isRest: false, chordStack, ulCnt, dotted, beatBucket: engravingBeatGroup(score, ev.beat || 0) };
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
       if (items[k].ulCnt >= 3) {
        const y = ulY2 + 3.4 * uScale;
        c.beginPath();
        c.moveTo(items[k].ex - padW, y);
        c.lineTo(k+1 < gj && items[k+1].ulCnt >= 3 ? items[k+1].ex : items[k].ex + padW, y);
        c.stroke();
       }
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
        scoreFillText(c, tok.jAcc < 0 ? '♭' : '♯', ex - fontPx * 0.34, cy + 1 * uScale);
       }
       c.font = `${isSubHarmony ? '600' : '700'} ${fontPx}px ${tabFont}`;
       c.textAlign = 'center';
       c.textBaseline = 'middle';
       scoreFillText(c, String(tok.jNum), ex, cy);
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
       if (c.canvas === mainCanvas && !state.isExporting && mainCanvas._currentVirtScale && mIdxForHit >= 0) {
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
      const lastUlY = ulCnt >= 2 ? ulY2 + (ulCnt-2)*3.4*uScale : (ulCnt === 1 ? ulY1 : (rowMidY + numPx * 0.46));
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
         scoreFillText(c, '0', dashX, rowMidY);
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
       scoreFillText(c, txtBelow, ex, lastUlY + (!isRest && primary.jOct < 0 ? (5 + (-primary.jOct) * 4) : 3) * uScale);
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
       scoreFillText(c, `${keyInfo.label}  ${score.beatsPerBar}/${score.beatUnit}`, mx + 6 * uScale, my - 3 * uScale);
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
      scoreFillText(c, String(measure.bar), mx + 3 * uScale, my + 2 * uScale);
     }
     const chordTxt = measure.chord || inferMeasureChordSymbol(measure, score);
     if (chordTxt && state.showAnnotations && (!state._activeOverlayFlags || state._activeOverlayFlags.chordName)) {
      c.font = `700 ${Math.round(11.2 * uScale)}px ${titleFont}`;
      c.fillStyle = isActiveBar ? pal.accent : pal.ink;
      c.textAlign = 'left';
      c.textBaseline = 'bottom';
      scoreFillText(c, chordTxt, mx + clefPad + (measure.bar === 1 && showClefAndTime ? 118 * uScale : 2 * uScale), my - 2 * uScale);
     }
     if (measure.sharedPad!=null) clefPad=measure.sharedPad;
     const usableW = Math.max(36, mw - clefPad - (measure.sharedPad!=null?14:12) * uScale);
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
     drawSingleJianpuTrackRow(c, lhArr, beatToX, lhY, numPx, uScale, pal, activeBeat, isActiveBar, score, tuningMidi, '#0D9488', mEffBeats, mIdxJianpu);
     } else {
      const rowY = my + chordHeadroom * 0.65 + (boxH - chordHeadroom * 0.65) * 0.55;
      drawSingleJianpuTrackRow(c, measure.events, beatToX, rowY, numPx, uScale, pal, activeBeat, isActiveBar, score, tuningMidi, pal.accent, mEffBeats, mIdxJianpu);
     }
     if (c.canvas === mainCanvas && !state.isExporting && mainCanvas._currentVirtScale && mIdxJianpu >= 0) {
      const vsJ = mainCanvas._currentVirtScale;
      mainCanvas._hitMeasures = mainCanvas._hitMeasures || [];
      mainCanvas._hitMeasures.push({
       trackId:score.activeTrackId, mIdx: mIdxJianpu, x0: (mx + clefPad) * vsJ, x1: (mx + mw) * vsJ, y0: my * vsJ, y1: (my + boxH) * vsJ,
       kind:'jianpu', beatEndPx:beatToX(mEffBeats)*vsJ, tabTopPx: null, tabGapPx: null, numStrings: 6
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
    function isWrittenEnsemble(score) {
     return score.creationTemplate==='ensemble' && score.activeTrackId==null && score.tracks.length>1 &&
       !isParallelSplitActive(score) && (!state.voiceDisplayMode || state.voiceDisplayMode==='merged');
    }
    function writtenLaneHeight(track,staff,gap,tab,unit) {
     const mode=track.displayMode;
     return computeStaffModeHeight(mode,staff,gap,tab,unit,false,false) +
       (mode==='tab_jianpu'?30:mode==='jianpu'?28:mode.includes('jianpu')||mode==='all3'?16:4)*unit;
    }
    // All staves in a system share the same time axis, including bars with only rests.
    function drawWrittenEnsemble(c,score,m,x,y,width,staff,gap,tab,pal,beat,active,unit,first) {
     const original=state.staffMode;
     const margin=first?Math.min(width*.21,62*unit):0;
     const sharedPad=(first?(m.bar===1?60:44):14)*unit;
     let top=y,geom;
     try {
      score.tracks.forEach((track,i)=>{
       const lane={...m,sourceMeasure:m,projectedTrack:track.drums?'drums':'pitched',events:m.voiceStreams[i],voiceStreams:null,
         sharedPad,chord:i?'':m.chord,sectionLabel:i?'':m.sectionLabel,chordMarks:i?[]:m.chordMarks};
       state.staffMode=track.displayMode;
       const view=ScoreTracks.view(score,track);
       geom=drawStandardMeasureEngraving(c,view,lane,x+margin,top,width-margin,staff,gap,tab,pal,beat,active,unit,first);
       if (first) {
        c.save();
        c.fillStyle=pal.inkSub;
        c.font=`600 ${Math.max(7,Math.min(12*unit,(margin-5)/track.name.length))}px Inter, "OpenScoreFlow CJK", sans-serif`;
        c.textAlign='left';c.textBaseline='middle';
        scoreFillText(c,track.name,x,(top+geom.sysBot)/2);
        c.restore();
       }
       top+=writtenLaneHeight(track,staff,gap,tab,unit)+36*unit;
      });
     } finally {state.staffMode=original;}
     return {...geom,clefPad:margin+geom.clefPad};
    }
    function drawStandardMeasureEngraving(c, score, measure, mx, my, mw, staff5H, gapMid, tabH, pal, activeBeat, isActiveBar, uScale, showClefAndTime) {
     if (!measure.projectedTrack && isWrittenEnsemble(score) && measure.voiceStreams && state.cameraMode!=='standing') {
      return drawWrittenEnsemble(c,score,measure,mx,my,mw,staff5H,gapMid,tabH,pal,activeBeat,isActiveBar,uScale,showClefAndTime);
     }
     if(score.creationTemplate!=='ensemble' && score.tracks?.some(t=>t.drums) && !measure.projectedTrack){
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
     const isDrumMeasure = measure.projectedTrack === 'drums' || score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit';
     const showStd = isDrumMeasure || ['both', 'standard', 'all3', 'std_jianpu'].includes(state.staffMode);
     const showTab = !isDrumMeasure && ['both', 'tab', 'all3', 'tab_jianpu'].includes(state.staffMode);
     const showCoupledJianpu = !isDrumMeasure && ['all3', 'std_jianpu', 'tab_jianpu'].includes(state.staffMode);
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
       pal.brush?.stroke(c,mx,ly,mx+mw,ly,i);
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
       pal.brush?.stroke(c,mx,ly,mx+mw,ly,s);
      }
     }
     let clefPad = 14 * uScale;
     if (showClefAndTime) {
      c.strokeStyle = pal.ink;
      c.lineWidth = 1.6 * uScale;
      c.beginPath(); c.moveTo(mx, my); c.lineTo(mx, sysBot); c.stroke();
      const kSharps = score.keySharps || 0;
      const ksExtra = showStd && kSharps > 0 ? kSharps * 7.5 * uScale : 0;
      const writing = c.prefix === 'writer' || score.creationTemplate;
      const meterPad = writing && showStd ? 16 * uScale : 0;
      if (showStd) {
       if (score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit') {
        c.fillStyle = pal.ink;
        const pBarH = s5Gap * 2.1;
        const pBarY = s5Top + s5Gap * 0.95;
        c.fillRect(mx + 8 * uScale, pBarY, 2.6 * uScale, pBarH);
        c.fillRect(mx + 13.5 * uScale, pBarY, 2.6 * uScale, pBarH);
       } else {
        c.font = `${Math.round(staff5H * (writing ? 1.16 : 1.48))}px serif`;
        c.fillStyle = pal.ink; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        scoreFillText(c, score.instrument==='bass'?'𝄢':'𝄞', mx + 4 * uScale, s5Bot - 2 * uScale);
       }
       if (kSharps > 0) {
        const sharpYOffsets = [0, 1.5 * s5Gap, -0.5 * s5Gap, 1.0 * s5Gap];
        c.font = `700 ${Math.round(11 * uScale)}px serif`;
        c.textBaseline = 'middle';
        for (let ks = 0; ks < Math.min(4, kSharps); ks++) {
         scoreFillText(c, '♯', mx + (21 + ks * 7.2 + (writing ? 12 : 0)) * uScale, s5Top + sharpYOffsets[ks]);
        }
       }
       if (measure.bar === 1) {
        c.font = `700 ${Math.round(staff5H * 0.56)}px ${titleFont}`;
        c.textAlign = 'center'; c.textBaseline = 'alphabetic';
        scoreFillText(c, String(score.beatsPerBar), mx + 30 * uScale + ksExtra + meterPad, s5Top + staff5H * 0.44);
        scoreFillText(c, String(score.beatUnit), mx + 30 * uScale + ksExtra + meterPad, s5Top + staff5H * 0.94);
       }
      }
      if (showTab) {
       const tabFontSz = Math.round(tabH * 0.30);
       c.font = `700 ${tabFontSz}px Inter, sans-serif`;
       c.fillStyle = pal.ink; c.textAlign = 'center'; c.textBaseline = 'middle';
       scoreFillText(c, 'T', mx + 13 * uScale, tabTop + tabH * 0.20);
       scoreFillText(c, 'A', mx + 13 * uScale, tabTop + tabH * 0.50);
       scoreFillText(c, 'B', mx + 13 * uScale, tabTop + tabH * 0.80);
      }
      clefPad = (measure.bar === 1 ? 44 : 28) * uScale + ksExtra + meterPad + (c.prefix==='writer' && showStd ? 9*uScale : 0);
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
     const _mVis = typeof getStageElementVisibility === 'function' ? getStageElementVisibility(score) : null;
     const _allowBarNum = (!_mVis || _mVis.showBarNum) && (!state._activeOverlayFlags || state._activeOverlayFlags.barNum);
     if (_allowBarNum) {
      c.font = `italic 500 ${Math.round(10 * uScale)}px ${titleFont}`;
      c.fillStyle = pal.inkSub; c.textAlign = 'left'; c.textBaseline = 'bottom';
      scoreFillText(c, String(measure.bar), mx + 3 * uScale, my - 3 * uScale);
     }
     if (measure.sectionLabel && (!state._activeOverlayFlags || state._activeOverlayFlags.lyricsFingering)) {
      c.save();
      c.font = `700 ${Math.round(9.8 * uScale)}px Inter, "Noto Sans SC", sans-serif`;
      const sw = scoreMeasureText(c, measure.sectionLabel).width + 8 * uScale;
      const sx = mx + 18 * uScale, sy = my - 17 * uScale;
      c.fillStyle = hexToRgbaStr(pal.accent || '#0071E3', 0.14);
      c.fillRect(sx, sy, sw, 13 * uScale);
      c.fillStyle = pal.accent || '#0071E3';
      c.textAlign = 'left'; c.textBaseline = 'middle';
      scoreFillText(c, measure.sectionLabel, sx + 4 * uScale, sy + 6.5 * uScale);
      c.restore();
     }
     const mIdxForChord = score.measures.indexOf(measure);
     const prevMeasureObj = mIdxForChord > 0 ? score.measures[mIdxForChord - 1] : null;
     const isChordChange = Boolean(measure.chord && (!prevMeasureObj || prevMeasureObj.chord !== measure.chord || mIdxForChord === 0));
     if (state.showAnnotations) {
      const _allowChordName = (!_mVis || _mVis.showChordName) && (!state._activeOverlayFlags || state._activeOverlayFlags.chordName);
      if (measure.chord && _allowChordName) {
      const se = score.stageElements || {};
      const chordDx = (Number(se.chordOffsetX) || 0) * uScale;
      const chordDy = (Number(se.chordOffsetY) || 0) * uScale;
      const chordMul = Math.max(0.65, Math.min(1.65, Number(se.chordScale) || 1.0));
      const chordAlpha = Math.max(0.15, Math.min(1.0, se.chordOpacity != null ? Number(se.chordOpacity) : 1.0));
      const secAvoidX = measure.sectionLabel ? (mx + Math.max(54 * uScale, clefPad)) : (mx + clefPad);
      const chordX = Math.max(mx + clefPad, secAvoidX) + chordDx;
      const showInlineDiag = Boolean(state.showChordDiagrams && (!_mVis || _mVis.showChordDiagrams) && isChordChange && my > 54 * uScale);
      const diagScale = 0.52 * uScale * chordMul;
      const diagH = 38 * diagScale;
      const diagTopY = my - 18 * uScale - diagH + chordDy;
      const chordY = showInlineDiag ? (diagTopY + diagH * 0.64) : (my - 18 * uScale + chordDy);
      c.save();
      c.globalAlpha *= chordAlpha;
      c.font = `700 ${Math.round(13.5 * uScale * state.titleScale * chordMul)}px ${titleFont}`;
      c.fillStyle = isActiveBar ? pal.accent : pal.ink;
      scoreFillText(c, measure.chord, chordX, chordY);
      if (showInlineDiag) {
       const diag = (Array.isArray(measure.chordFrets) && measure.chordFrets.length === 6) ? { name: measure.chord, baseFret: 1, frets: measure.chordFrets } : (measure._smartDiagram || buildSmartChordDiagram(measure.chord, measure, score));
       const textW = scoreMeasureText(c, measure.chord).width;
       drawChordDiagramMini(c, { ...diag, name: '' }, chordX + textW + 9 * uScale, diagTopY, diagScale, isActiveBar ? pal.accent : pal.ink, pal.inkSub, titleFont);
      }
      c.restore();
       if (c.canvas === mainCanvas && !state.isExporting && mainCanvas._currentVirtScale && mIdxForChord >= 0) {
        const vs = mainCanvas._currentVirtScale;
        mainCanvas._hitChords = mainCanvas._hitChords || [];
        mainCanvas._hitChords.push({
         mIdx: mIdxForChord,
         chord: measure.chord,
         x0: (chordX - 6 * uScale) * vs,
        x1: (chordX + 76 * uScale) * vs,
        y0: (diagTopY - 8 * uScale) * vs,
        y1: (my - 10 * uScale) * vs
        });
       }
      }
      if (measure.bar === 1 && score.capo > 0) {
       c.font = `500 ${Math.round(10.5 * uScale)}px ${titleFont}`;
       c.fillStyle = pal.ink;
      scoreFillText(c, `Capo. fret ${score.capo}`, mx + clefPad, my - 6 * uScale + (measure.chord ? -36 * uScale : 0));
      }
      if (c.prefix !== 'writer' && score.letRing && showStd && showTab) {
       const lrY = s5Bot + gapMid * 0.42;
       let lrX0 = mx + 6 * uScale;
       if (measure.bar === 1) {
        c.font = `italic 500 ${Math.round(10.5 * uScale)}px ${titleFont}`;
        c.fillStyle = pal.ink;
        scoreFillText(c, 'let ring', mx + clefPad - 6 * uScale, lrY + 3 * uScale);
        lrX0 = mx + clefPad + 32 * uScale;
       }
       c.save();
       c.setLineDash([3.5 * uScale, 3.5 * uScale]);
       c.strokeStyle = pal.inkSub; c.lineWidth = 1.0 * uScale;
       c.beginPath(); c.moveTo(lrX0, lrY); c.lineTo(mx + mw - 6 * uScale, lrY); c.stroke();
       c.restore();
      }
     }
     if (measure.sharedPad!=null) clefPad=measure.sharedPad;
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
      scoreFillText(c, String(measure.multiRestBars), (barX0 + barX1) * 0.5, s5Top - 3 * uScale);
      c.restore();
      return { clefPad, usableW, sysBot };
     }
     const renderedEvents = measure.events.map((ev, eIdx) => {
      const ex = beatToX(ev.beat);
      const duration = ev.dur * engravingQuarterScale(score);
      const isHit = isActiveBar && activeBeat >= ev.beat - 0.04 && activeBeat < ev.beat + Math.max(0.22, ev.dur * 0.95);
      const isSelectedForEdit = (state.tapEditMode || state.activeMobileTab === 'editor') && state.edSelectedBarIdx === mIdxInScore && state.edSelectedEvIdx === eIdx;
      if (ev.isRestEvent || !ev.notes || ev.notes.length === 0) {
       const mid5Y = s5Top + 2 * s5Gap;
       return { ev, duration, eIdx, ex, isHit, isSelectedForEdit, isRest: true, pitchItems: [], topNoteY: mid5Y, botNoteY: mid5Y, stemDown: false, stemEndY: mid5Y };
      }
      let minStep = 99, maxStep = -99;
      const pitchItems = ev.notes.map((n, nIdx) => {
       if (isDrumScore || n.drumRole) {
        const drumStepByRole = {
         hihat_pedal: -1,
         kick: 1,
         bass: 1,
         floor_tom: 3,
         tom_floor: 3,
         tom3: 3,
         snare: 5,
         snare_ghost: 5,
         rim: 5,
         sidestick: 5,
         tom2: 6,
         tom_mid: 6,
         tom1: 7,
         tom_high: 7,
         ride: 8,
         ride_bell: 8,
         hihat: 9,
         hihat_closed: 9,
         hihat_open: 9,
         crash: 10,
         splash: 10,
         china: 10
        };
        const rawMidi = Number(n.midi || n.fret || 0);
        const fallbackStepByMidi = rawMidi === 35 || rawMidi === 36 ? 1
         : (rawMidi === 38 || rawMidi === 40 || rawMidi === 37 ? 5
          : (rawMidi === 41 || rawMidi === 43 ? 3
           : (rawMidi === 44 ? -1
            : (rawMidi === 45 || rawMidi === 47 ? 6
             : (rawMidi === 48 || rawMidi === 50 ? 7
              : (rawMidi === 51 || rawMidi === 53 || rawMidi === 59 ? 8
               : (rawMidi === 42 || rawMidi === 46 ? 9
                : (rawMidi === 49 || rawMidi === 52 || rawMidi === 55 || rawMidi === 57 ? 10 : 5))))))));
        const drumStep = Number.isFinite(n.step)
         ? n.step
         : (drumStepByRole[n.drumRole] ?? fallbackStepByMidi);
        minStep = Math.min(minStep, drumStep);
        maxStep = Math.max(maxStep, drumStep);
        const isCym = ['crash','splash','china','hihat','hihat_closed','hihat_open','hihat_pedal','ride','ride_bell'].includes(n.drumRole);
        const isGhost = Boolean(n.ghost || n.drumRole === 'snare_ghost');
        return { ...n, nIdx, midi: 0, step: drumStep, isSharp: false, isDead: isCym, isGhost, isOpenCym: n.drumRole === 'hihat_open', isCrash: n.drumRole === 'crash' };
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
       const midi = getWrittenNoteMidiForNotation(n, score, tuningMidi, state.concertPitchStaff) - 12;
       const info = midiToDiatonicStepAndSharp(midi);
       if (score.instrument==='bass') info.step+=12;
       minStep = Math.min(minStep, info.step);
       maxStep = Math.max(maxStep, info.step);
       return { ...n, nIdx, midi, step: info.step, isSharp: info.isSharp, isDead: false };
      });
      const topNoteY = s5Bot - maxStep * (s5Gap * 0.5);
      const botNoteY = s5Bot - minStep * (s5Gap * 0.5);
      const stemDown = isDrumScore ? (maxStep <= 2) : ((minStep + maxStep) * 0.5 >= 3.5);
      const stemEndY = stemDown ? (botNoteY + 21 * uScale) : (topNoteY - 22 * uScale);
      return { ev, duration, eIdx, ex, isHit, isSelectedForEdit, isRest: false, pitchItems, topNoteY, botNoteY, stemDown, stemEndY };
     });
     if (showStd) {
      let idx = 0;
      while (idx < renderedEvents.length) {
       const first = renderedEvents[idx];
       if (first.isRest) { idx++; continue; }
       if (first.duration >= 3.9) { idx++; continue; }
       if (first.duration > 0.52) {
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
       const beatBucket = engravingBeatGroup(score, first.ev.beat);
       const group = [first];
       let j = idx + 1;
       while (j < renderedEvents.length && !renderedEvents[j].isRest && renderedEvents[j].duration <= 0.52 && engravingBeatGroup(score, renderedEvents[j].ev.beat) === beatBucket) {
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
        for (let level = 2; level <= 3; level++) {
         for (let k = 0; k < group.length; k++) {
          if (shortNoteFlags(group[k].duration) < level) continue;
          const offset = beamOffset * (level-1);
          const hasNextBeam = k + 1 < group.length && shortNoteFlags(group[k + 1].duration) >= level;
          const hasPreviousBeam = k > 0 && shortNoteFlags(group[k - 1].duration) >= level;
          c.lineWidth = 2.6 * uScale;
          c.beginPath();
          if (hasNextBeam) {
           c.moveTo(group[k].stemX, group[k].beamAttachY + offset);
           c.lineTo(group[k + 1].stemX, group[k + 1].beamAttachY + offset);
          } else if (!hasPreviousBeam) {
           const stub = (k === group.length - 1 ? -6.5 : 6.5) * uScale * densityFactor;
           c.moveTo(group[k].stemX, group[k].beamAttachY + offset);
           c.lineTo(group[k].stemX + stub, group[k].beamAttachY + offset);
          }
          c.stroke();
         }
        }
       } else {
        const g = group[0];
        c.strokeStyle = g.isHit ? pal.accent : pal.ink;
        c.lineWidth = 1.7 * uScale;
        const dy = (groupStemDown ? -5 : 5) * uScale;
        for (let flag = 0; flag < shortNoteFlags(g.duration); flag++) {
         const y = g.beamAttachY + flag*dy;
         c.beginPath();
         c.moveTo(g.stemX, y);
         c.quadraticCurveTo(g.stemX + 6.5 * uScale, y+dy, g.stemX + 5 * uScale, y+2*dy);
         c.stroke();
        }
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
         scoreFillText(c, '♯', ex - 5.2 * uScale * densityFactor, ny);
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
         const nhCol = isSelNote5 ? '#D97706' : (isHit ? pal.accent : pal.brush?.note || pal.ink);
         if (re.duration >= 1.9) {
          c.strokeStyle = nhCol; c.lineWidth = (isSelNote5 ? 1.9 : 1.4) * uScale; c.stroke();
         } else {
          c.fillStyle = nhCol;
          if (p.isGhost && !isHit && !isSelNote5) c.globalAlpha = 0.78;
          c.fill();
          pal.brush?.shade(c,0,0,nhRx,nhRy,nhCol);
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
          scoreFillText(c, hTxt, ex + nhRx + 2.2 * uScale, ny);
         }
         if (c.canvas === mainCanvas && !state.isExporting && mainCanvas._currentVirtScale && mIdxInScore >= 0 && p.nIdx !== undefined) {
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
          scoreFillText(c, '(', ex - 4.5 * uScale * densityFactor, ny + 0.3 * uScale);
          c.textAlign = 'left';
          scoreFillText(c, ')', ex + 4.5 * uScale * densityFactor, ny + 0.3 * uScale);
          c.restore();
         }
        }
       });
      }
      if (showTab) {
       const digitPx = Math.max(9, Math.round(state.tabFontSize * uScale * densityFactor));
       pitchItems.forEach((p) => {
        const ty = tabTop + (p.str - 1) * tabGap;
        const harmonic=(p.tech??ev.tech)==='harmonic';
        const touch=Number(p.harmonicFret);
        const rawFretTxt = p.isDead ? '×' : harmonic && touch>0 ? `${p.fret}〈${p.harmonicType==='Natural'?touch:p.fret+touch}〉` : harmonic?`〈${p.fret}〉`:String(p.fret);
        const txt = p.isTiedDest ? `(${rawFretTxt})` : rawFretTxt;
        c.font = `${p.isTiedDest ? '500' : '600'} ${digitPx}px ${tabFont}`;
        const maskW = Math.max(digitPx*.72,scoreMeasureText(c, txt).width)+2*uScale;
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
        const strDynCol = (!isHit && !isSelTabNote && Array.isArray(pal.stringColors)) ? pal.stringColors[Math.max(0, (p.str || 1) - 1) % pal.stringColors.length] : null;
        if (isHit && score.motionConfig?.noteHitPulse) {
         const hitPulseR = Math.max(maskW * 0.55, digitPx * 0.68);
         c.save();
         c.strokeStyle = hexToRgbaStr(pal.accent || '#0071E3', 0.62);
         c.lineWidth = Math.max(1.2, 1.8 * uScale);
         c.beginPath();
         c.arc(ex, ty, hitPulseR * 1.28, 0, Math.PI * 2);
         c.stroke();
         c.restore();
        }
        c.fillStyle = isHit ? (pal.brush?.contrast(pal.accent) || '#FFFFFF') : (isSelTabNote ? '#D97706' : (pal.brush?.note || strDynCol || (isSecVoice ? pal.accent : pal.ink)));
        c.textAlign = 'center'; c.textBaseline = 'middle';
        scoreFillText(c, txt, ex, ty + 0.5 * uScale);
        if (c.canvas === mainCanvas && !state.isExporting && mainCanvas._currentVirtScale && mIdxInScore >= 0) {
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
       const d = re.duration;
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
        scoreFillText(c, d >= 1.8 ? '𝄻' : (d >= 0.85 ? '𝄽' : '𝄾'), ex, midTab);
       }
      }
      if (c.prefix !== 'writer' && ev.remark && (!state._activeOverlayFlags || state._activeOverlayFlags.lyricsFingering)) {
       c.save();
       const remPx = Math.max(9, Math.round(10.5 * uScale));
       c.font = `700 ${remPx}px Inter, "Noto Sans SC", sans-serif`;
       const rw = scoreMeasureText(c, ev.remark).width + 7 * uScale;
       const remX = ex;
       const ryMid = (showStd && showTab) ? ((s5Bot + tabTop) * 0.5) : ((showStd ? s5Top : tabTop) - 28 * uScale);
       c.fillStyle = 'rgba(254, 243, 199, 0.94)';
       if (c.roundRect) { c.beginPath(); c.roundRect(remX - rw * 0.5, ryMid - 6.8 * uScale, rw, 13.6 * uScale, 4 * uScale); c.fill(); }
       else c.fillRect(remX - rw * 0.5, ryMid - 6.8 * uScale, rw, 13.6 * uScale);
       c.strokeStyle = 'rgba(217, 119, 6, 0.45)'; c.lineWidth = 0.9 * uScale; c.stroke();
       c.fillStyle = '#B45309';
       c.textAlign = 'center'; c.textBaseline = 'middle';
       scoreFillText(c, ev.remark, remX, ryMid + 0.3 * uScale);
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
        scoreFillText(c, ev.tech === 'hammer' ? 'H' : 'P', midX, arcY - 4 * uScale);
        c.restore();
       } else if (ev.tech === 'hammer' || ev.tech === 'pull') {
        c.font = `700 ${Math.round(9.5 * uScale)}px Inter, sans-serif`;
        c.textAlign = 'center'; scoreFillText(c, ev.tech === 'hammer' ? 'H' : 'P', ex, techTopY);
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
        scoreFillText(c, 'sl.', (sx0 + ex) * 0.5, techTopY);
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
        scoreFillText(c, ev.tech === 'bend_full' ? 'full' : '½', ex + 8 * uScale, byTop - 3.5 * uScale);
        c.restore();
       }
       if (ev.tech === 'tap' || ev.tech === 'harmonic') {
        c.font = `700 ${Math.round(9.5 * uScale)}px Inter, sans-serif`;
        c.fillStyle = pal.accent; c.textAlign = 'center';
        scoreFillText(c, ev.tech === 'harmonic' ? (ev.notes.some(n=>n.legato==='pull')?'AH · P':'AH') : 'T', ex, techTopY);
       }
       if (ev.grace && pitchItems[0]) {
        const gx = ex - 7.5 * uScale;
        const gy = showTab ? (tabTop + (pitchItems[0].str - 1) * tabGap) : (s5Bot - pitchItems[0].step * (s5Gap * 0.5));
        c.font = `700 ${Math.round(8 * uScale)}px ${tabFont}`;
        c.fillStyle = pal.inkSub; c.textAlign = 'center'; c.textBaseline = 'middle';
        scoreFillText(c, String(Math.max(0, pitchItems[0].fret - 2)), gx, gy);
       }
       if (ev.vibrato) {
        c.font = `700 ${Math.round(9 * uScale)}px monospace`;
        c.fillStyle = pal.inkSub; c.textAlign = 'center';
        scoreFillText(c, '~~~', ex, techTopY - 6 * uScale);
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
        scoreFillText(c, '>', ex, (showStd ? s5Top : tabTop) - 5 * uScale);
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
        scoreFillText(c, ev.dyn, ex, sysBot + 12 * uScale);
       }
      }
      if (ev.lyric || ev.lyric2) {
       const lyrPx = Math.max(10, Math.round(12.2 * uScale));
       c.font = `600 ${lyrPx}px ${tabFont}`;
       c.fillStyle = isHit ? pal.accent : pal.ink;
       c.textAlign = 'center'; c.textBaseline = 'top';
       const lyBase = sysBot + 6 * uScale;
       if (ev.lyric) scoreFillText(c, ev.lyric, ex, lyBase);
       if (ev.lyric2) {
        c.fillStyle = isHit ? pal.accent : pal.inkSub;
        scoreFillText(c, ev.lyric2, ex, lyBase + lyrPx + 2 * uScale);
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
      if (c.canvas === mainCanvas && !state.isExporting && mainCanvas._currentVirtScale && mIdxInScore >= 0) {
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
       if (first.duration > 0.55) {
        c.strokeStyle = first.isHit ? pal.accent : pal.inkSub;
        c.lineWidth = 1.05 * uScale;
        c.beginPath();
        c.moveTo(first.ex, getLowestStrY(first));
        c.lineTo(first.ex, stemBotY);
        c.stroke();
        bIdx++;
        continue;
       }
       const beatBucket = engravingBeatGroup(score, first.ev.beat);
       const grp = [first];
       let jj = bIdx + 1;
       while (jj < renderedEvents.length && !renderedEvents[jj].isRest && renderedEvents[jj].duration <= 0.55 && engravingBeatGroup(score, renderedEvents[jj].ev.beat) === beatBucket) {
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
       for (let level = 1; level <= 3; level++) {
        const y = stemBotY - (level-1)*3.8*uScale;
        c.strokeStyle = pal.ink;
        c.lineWidth = (level === 1 ? 2.4 : 2.1) * uScale;
        for (let k = 0; k < grp.length; k++) {
         if (shortNoteFlags(grp[k].duration) < level) continue;
         const next = k+1 < grp.length && shortNoteFlags(grp[k+1].duration) >= level;
         if (!next && k && shortNoteFlags(grp[k-1].duration) >= level) continue;
         const stub = (k ? -5.5 : 5.5) * uScale * densityFactor;
         c.beginPath();
         c.moveTo(grp[k].ex, y);
         c.lineTo(next ? grp[k+1].ex : grp[k].ex + stub, y);
         c.stroke();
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
        scoreFillText(c, kInf.label.split(' ')[0], mx + 5 * uScale, vocMidY - 8 * uScale);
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
      if(c.canvas===mainCanvas&&!state.isExporting&&mIdxInScore>=0){
       const vs=mainCanvas._currentVirtScale;
       mainCanvas._hitMeasures.push({trackId:score.activeTrackId,kind:'jianpu',mIdx:mIdxInScore,x0:beatToX(0)*vs,x1:beatToX(mEffBeatsStd)*vs,beatEndPx:beatToX(mEffBeatsStd)*vs,y0:(vocMidY-9*uScale-stackExtra)*vs,y1:finalSysBot*vs});
      }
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
     if (c.canvas === mainCanvas && !state.isExporting && mainCanvas._currentVirtScale && mIdxInScore >= 0) {
      const vs = mainCanvas._currentVirtScale;
      mainCanvas._hitMeasures = mainCanvas._hitMeasures || [];
      mainCanvas._hitMeasures.push({
       trackId:score.activeTrackId, mIdx: mIdxInScore,
       x0: (mx + clefPad) * vs,
       x1: (mx + mw) * vs,
       y0: my * vs,
       y1: (finalSysBot || sysBot) * vs,
       beatEndPx:beatToX(mEffBeatsStd)*vs,staffBottom:showStd?s5Bot*vs:null,staffGap:s5Gap*vs,
       tabTopPx: showTab ? tabTop * vs : null,
       tabGapPx: showTab ? tabGap * vs : null,
       numStrings
      });
     }
     c.restore();
     return { clefPad, usableW, sysBot: finalSysBot || sysBot };
    }
    function getPalette() {
     if (state._customPaletteOverride) {
      return state._customPaletteOverride;
     }
     const appearance = stagePalette(getActiveScore());
     if (appearance) return appearance;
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
     const srcEvs = measure.events || measure.mergedEvents || [];
     srcEvs.forEach((ev, eIdx) => {
      if (ev.isRestEvent || !ev.notes) return;
      ev.notes.forEach((n, nIdx) => {
       if (n.drumRole || n.isRest || n.isTiedDest || n.str < 1 || n.str > numStrings) return;
       let effFret = n.tech === 'harmonic' && n.harmonicType === 'Natural' && Number(n.harmonicFret)>0 ? Number(n.harmonicFret) : (n.fret || 0);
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
        posMap.set(pk, { str: n.str, fret: effFret, isDead: effDead, tech: n.tech || ev.tech || '', voiceIdx: n.voiceIdx || 0, eIdx, hits: [] });
       }
       posMap.get(pk).hits.push({
        beat: ev.beat || 0,
        dur: Math.max(0.01, (typeof n.noteDur === 'number' && n.noteDur > 0) ? n.noteDur : (ev.dur || 0.5)),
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
        if (n.isRest || n.isTiedDest || n.drumRole) return;
        let midi = n.trackId!=null && Number.isFinite(n.midi)? n.midi+harmonicOffset(n):n.midi;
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
     const brush = pal.brush;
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
      c.fillStyle = brush ? brush.line : useDarkSurface ? '#F8FAFC' : pal.ink;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const modeTitle = isWaterfall ? (isFlowUp ? '钢琴上引浮升瀑布' : '钢琴下引落帧瀑布') : '钢琴立式定格卡';
      scoreFillText(c, `${modeTitle}${barTxt}${chordTxt}`, rx + rw * 0.5, ry + hdrH * 0.52);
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
         c.strokeStyle = brush ? hexToRgbaStr(brush.line,.16) : useDarkSurface ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.06)';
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
       c.strokeStyle = brush ? hexToRgbaStr(brush.line,isBarLine ? .32 : .11) : isBarLine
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
       const baseCol = brush ? (isStriking ? brush.hit : brush.note) : it.isLH
        ? (isStriking ? '#2DD4BF' : '#0D9488')
        : (isStriking ? '#38BDF8' : rhBase);
       c.save();
       c.globalAlpha *= isStriking ? 0.98 : 0.86;
       c.fillStyle = baseCol;
       c.strokeStyle = brush ? brush.line : '#FFFFFF';
       c.lineWidth = (isStriking ? 1.6 : 0.9) * uScale;
       c.beginPath();
       if (c.roundRect) c.roundRect(bx, yTop, bw, bh, Math.max(0, Math.min(6 * uScale, bw * 0.35)));
       else c.rect(bx, yTop, bw, bh);
       c.fill();
       c.stroke();
       brush?.shade(c,bx+bw/2,yTop+bh/2,bw/2,bh/2,baseCol);
       if (labelMode !== 'none' && bh >= 13 * uScale && bw >= 10 * uScale) {
        const pName = NOTE_NAMES_12[((it.midi % 12) + 12) % 12] + (Math.floor(it.midi / 12) - 1);
        const jName = it.jianpuNum !== undefined ? String(it.jianpuNum) : NOTE_NAMES_12[((it.midi % 12) + 12) % 12];
        const lbl = labelMode === 'pitch' ? pName : (labelMode === 'both' ? `${jName}·${pName}` : jName);
        c.font = `700 ${Math.max(8, Math.round(9.8 * uScale))}px ${tabFont}`;
        c.fillStyle = brush ? brush.contrast(baseCol) : '#FFFFFF';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        scoreFillText(c, lbl, bx + bw * 0.5, yTop + bh * 0.5);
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
       c.strokeStyle = brush ? brush.line : '#0071E3';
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
      if (brush) {
       c.fillStyle = hit ? brush.hit : hexToRgbaStr(brush.note,imprinted ? .32 : .06);
      } else if (hit) {
       c.fillStyle = hit.isLH ? '#0D9488' : '#0071E3';
      } else if (imprinted) {
       c.fillStyle = imprinted.isLH ? 'rgba(13, 148, 136, 0.22)' : 'rgba(56, 189, 248, 0.24)';
      } else {
       c.fillStyle = pureAlpha
        ? (useDarkSurface ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.94)')
        : '#FFFFFF';
      }
      c.fill();
      c.strokeStyle = brush ? brush.line : hit ? '#FFFFFF' : 'rgba(29,29,31,0.28)';
      c.lineWidth = (hit ? 1.8 : 1.0) * uScale;
      c.stroke();
      const pc = ((m % 12) + 12) % 12;
      const oct = Math.floor(m / 12) - 1;
      if (kw >= 11 * uScale) {
       c.font = `700 ${Math.max(8, Math.round(9.5 * uScale))}px ${tabFont}`;
       c.fillStyle = brush ? (hit ? brush.contrast(brush.hit) : brush.line) : hit ? '#FFFFFF' : (pc === 0 ? '#0071E3' : '#6E6E73');
       c.textAlign = 'center';
       c.textBaseline = 'bottom';
       scoreFillText(c, pc === 0 ? `C${oct}` : (jianpuWhiteMap[pc] || ''), kx + kw * 0.5, kbY + kbH - 4 * uScale);
      }
      if (imprinted && !hit && kw >= 11 * uScale) {
       c.beginPath();
       c.arc(kx + kw * 0.5, kbY + kbH * 0.62, Math.min(kw * 0.36, 8.5 * uScale), 0, Math.PI * 2);
       c.fillStyle = brush ? brush.note : imprinted.isLH ? '#0D9488' : '#0071E3';
       c.fill();
       c.font = `700 ${Math.max(7, Math.round(8.5 * uScale))}px ${tabFont}`;
       c.fillStyle = brush ? brush.contrast(brush.note) : '#FFFFFF';
       c.textBaseline = 'middle';
       scoreFillText(c, String(imprinted.order), kx + kw * 0.5, kbY + kbH * 0.62);
      }
      if (hit && fxMode !== 'off') {
       renderDeterministicPointFX(c, kx + kw * 0.5, isFlowUp ? (kbY + kbH - 5 * uScale) : (kbY + 6 * uScale), hit.dtSec, hit.durSec, hit.seed, uScale, brush ? brush.hit : hit.isLH ? '#2DD4BF' : (pal.accent || '#38BDF8'), fxMode);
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
      c.fillStyle = brush ? (hit ? brush.hit : brush.line) : hit ? (hit.isLH ? '#14B8A6' : '#38BDF8') : (imprinted ? '#3B82F6' : '#1D1D1F');
      c.fill();
      c.strokeStyle = brush ? brush.line : hit ? '#FFFFFF' : 'rgba(255,255,255,0.22)';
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
     const pureAlpha = Boolean(pal.brush || state.standingPureAlpha) || (!pal.bg && (state.theme === 'alpha-light' || state.theme === 'alpha-ink'));
     if (isDrumTrack(score)) {
      drawStandingDrumPadCard(c, score, measure, mIdx, cardX, cardY, cardW, cardH, morph > 0.5, beatInBar, timeSec, pal, uScale, pureAlpha);
      return;
     }
     const numStrings = (score.customTuningMidi && score.customTuningMidi.length) || (TUNING_PRESETS[score.tuningKey] && TUNING_PRESETS[score.tuningKey].strings) || 6;
     const tabFont = OFL_FONTS[state.tabFontKey] || OFL_FONTS.inter;
     const stStyle = state.standingStyle || 'dual_deck';
     const fxMode = state.standingFxMode || 'combo_cinema';
     const dual = stStyle === 'dual_deck';
     const isMono3D = stStyle === 'monolith_3d';
     const showShiftArcs = stStyle !== 'imprint_pure';
     const secPerBeat = getSecPerBeat(score);
     const measureBeats = getMeasureEffectiveBeats(measure, score);
     const progress = Math.min(1, Math.max(0, beatInBar / measureBeats));
     const segment = segmentAt(measure, score, isMainCard ? beatInBar : 0);
     const { baseFret, rows, flatNotes } = segment.geometry;
     const uniqueNodes = visibleSegmentNodes(segment,beatInBar,score);
     c.save();
     if (isMainCard && fxMode === 'fade_ripple') {
      const enterFade = Math.min(1, 0.45 + (beatInBar / Math.max(0.35, score.beatsPerBar * 0.20)) * 0.55);
      c.globalAlpha *= enterFade;
     }
     if (!pureAlpha) {
      const rad = 19 * uScale;
      c.beginPath();
      if (c.roundRect) c.roundRect(cardX, cardY, cardW, cardH, rad);
      else c.rect(cardX, cardY, cardW, cardH);
      c.fillStyle = isMono3D
       ? (pal.bg === '#000000' ? 'rgba(20,24,34,0.92)' : 'rgba(24,24,29,0.90)')
       : pal.cardBg;
      c.strokeStyle = dual ? pal.cardBorder : pal.accent;
      c.lineWidth = 1.15 * uScale;
      c.fill();
      c.stroke();
     }
     const useLightInk = !pal.brush && ((isMono3D && !pureAlpha) || state.theme === 'alpha-light' || state.theme === 'midnight-gold' || state.theme === 'screen-black');
     const inkCol = useLightInk ? '#F5F5F7' : pal.ink;
     const subCol = useLightInk ? 'rgba(245,245,247,0.72)' : pal.inkSub;
     const lineCol = useLightInk ? 'rgba(255,255,255,0.34)' : pal.staffLine;
     const accentCol = useLightInk ? '#38BDF8' : pal.accent;
     const chordStr = (!state._activeOverlayFlags || state._activeOverlayFlags.chordName)
      ? segment.name
      : '';
     // Separate the chord, bar number and capo from the nut and open strings.
     const pad = cardW * .078;
     if (dual && !pureAlpha) {
      c.save();
      c.globalAlpha *= .17 * morph;
      c.strokeStyle = accentCol;
      c.lineWidth = 1.6 * uScale;
      c.beginPath();
      if (c.roundRect) c.roundRect(cardX, cardY, cardW, cardH, 19*uScale);
      else c.rect(cardX, cardY, cardW, cardH);
      c.stroke(); c.restore();
     }
     const showBar = !state._activeOverlayFlags || state._activeOverlayFlags.barNum;
     const info = [score.capo > 0 ? `Capo ${score.capo}` : '', showBar ? `M${String(measure.bar ?? mIdx + 1).padStart(2,'0')}` : ''].filter(Boolean).join('  ');
     const headerY = cardY + cardH * .099;
     c.textBaseline = 'middle';
     c.textAlign = 'right';
     c.font = `600 ${12.5*uScale}px Inter, sans-serif`;
     c.fillStyle = subCol;
     const infoWidth = cardW * (score.capo ? .46 : .24);
     if (info) scoreFillText(c, info, cardX + cardW - pad, headerY, infoWidth);
     if (chordStr) {
      c.textAlign = 'left';
      c.font = `700 ${22*uScale}px ${tabFont}`;
      c.fillStyle = dual ? accentCol : inkCol;
      scoreFillText(c, chordStr, cardX + pad, headerY, cardW - 2*pad - (info ? infoWidth + 8*uScale : 0));
     }
     const gx0 = cardX + cardW * (isMono3D ? .2 : .126);
     const gw = cardW * (isMono3D ? .64 : .705);
     const gy0 = cardY + cardH * .232;
     const gh = cardH * .53;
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
     c.strokeStyle = inkCol;
     c.lineWidth = (baseFret > 1 ? 2 : 3.4) * uScale;
     c.lineCap = 'round';
     c.beginPath(); c.moveTo(nL.x, nL.y); c.lineTo(nR.x, nR.y); c.stroke();
     pal.brush?.stroke(c,nL.x,nL.y,nR.x,nR.y,0);
     for (let r = 1; r <= rows; r++) {
      const pL = mapBoardPt(0, r), pR = mapBoardPt(cols, r);
      c.strokeStyle = lineCol;
      c.lineWidth = 1.15 * uScale;
      c.beginPath(); c.moveTo(pL.x, pL.y); c.lineTo(pR.x, pR.y); c.stroke();
      pal.brush?.stroke(c,pL.x,pL.y,pR.x,pR.y,r);
      const realFret = baseFret + r - 1;
      c.font = `600 ${Math.min(dy*.68, 11*uScale)}px Inter, sans-serif`;
      c.fillStyle = subCol;
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      scoreFillText(c, `${realFret}`, pR.x + 16 * uScale, (nL.y + (r - 0.5) * dy));
      if ([3, 5, 7, 9, 12, 15, 17].includes(realFret)) {
       const midPt = mapBoardPt(cols * 0.5, r - 0.5);
       c.fillStyle = pal.brush ? hexToRgbaStr(inkCol,.17) : useLightInk ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.06)';
       c.beginPath(); c.arc(midPt.x, midPt.y, 3.0 * uScale, 0, Math.PI * 2); c.fill();
      }
     }
     const activeStrAmp = new Map();
     let activeLyricOrRemarkNow = measure.sectionLabel || '';
     if (isMainCard) {
      flatNotes.forEach((item) => {
       const dt = (beatInBar - item.ev.beat) * secPerBeat;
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
      c.lineWidth = (1.75 - .85 * col / cols + amp * 1.15) * uScale;
      c.beginPath();
      if (amp > .05 && !reducedScoreMotion.matches && fxMode !== 'off') {
       const segs = 16;
       for (let k = 0; k <= segs; k++) {
        const f = k / segs;
        const pt = mapBoardPt(col, f * rows);
        const wave = Math.sin(f * Math.PI) * Math.sin(timeSec * 58 + strNum * 1.9) * 1.45 * uScale * amp;
        if (k === 0) c.moveTo(pt.x + wave, pt.y);
        else c.lineTo(pt.x + wave, pt.y);
       }
      } else {
       c.moveTo(pT.x, pT.y);
       c.lineTo(pB.x, pB.y);
      }
      c.stroke();
      pal.brush?.stroke(c,pT.x,pT.y,pB.x,pB.y,col+6);
      c.font = `600 ${11 * uScale}px Inter, sans-serif`;
      c.fillStyle = subCol;
      c.textAlign = 'center';
      c.textBaseline = 'top';
      scoreFillText(c, String(strNum), pB.x, pB.y + 7 * uScale);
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
        const yA = pA.y;
        const yB = pB.y;
        c.save();
        c.strokeStyle = accentCol;
        c.globalAlpha *= 0.25 + 0.22 * morph;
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
      const drawY = pt.y;
      let isNowHit = false, isAlreadyPlayed = false, activeDtSec = 99, activeDurSec = 0.25;
      if (isMainCard) {
       for (const h of nd.hits) {
        const dt = (beatInBar - h.beat) * secPerBeat;
        const dSec = Math.max(0.01, h.dur * secPerBeat);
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
      const pulse = isNowHit && !reducedScoreMotion.matches && fxMode !== 'off' ? Math.exp(-Math.max(0,activeDtSec)*10) : 0;
      const hasOpenPair = (nd.fret === 0 || relRow === .5) && uniqueNodes.some(other =>
       other.str === nd.str && other.fret === (nd.fret === 0 ? baseFret : 0));
      const dotR = Math.min((10 + 1.4 * pulse) * uScale, dx * .44, dy * (hasOpenPair ? .24 : .45));
      const secondary = nd.voiceIdx >= 1;
      const nodeCol = pal.brush ? (isNowHit ? pal.brush.hit : pal.brush.note) : secondary ? (useLightInk ? '#FBBF24' : '#B35D00') : accentCol;
      if (isMainCard && fxMode !== 'off' && activeDtSec < 50) {
       if (dual && fxMode === 'combo_cinema') {
        if (pulse > .02) {
         c.save();
         c.globalAlpha *= pulse * .36;
         c.strokeStyle = nodeCol;
         c.lineWidth = 2*uScale;
         c.beginPath(); c.arc(drawX, drawY, dotR*(1.65-.55*pulse), 0, Math.PI*2); c.stroke();
         c.restore();
        }
       } else {
        renderDeterministicPointFX(c, drawX, drawY, activeDtSec, activeDurSec, mIdx * 97 + nodeIdx * 17 + nd.str, uScale, nodeCol, fxMode);
       }
      }
      c.save();
      c.globalAlpha *= nd.opacity ?? 1;
      if (nd.isDead) {
       c.strokeStyle = isNowHit ? nodeCol : subCol;
       c.lineWidth = (isNowHit ? 2.4 : 1.6) * uScale;
       const xr = dotR * 0.65;
       c.beginPath();
       c.moveTo(drawX - xr, drawY - xr); c.lineTo(drawX + xr, drawY + xr);
       c.moveTo(drawX + xr, drawY - xr); c.lineTo(drawX - xr, drawY + xr);
       c.stroke();
      } else {
       if (pal.brush) {
        c.fillStyle = pal.brush.point(c,drawX,drawY,dotR,isNowHit,nd.tech==='harmonic',isAlreadyPlayed,secondary);
       } else {
        c.beginPath();
        c.arc(drawX, drawY, dotR, 0, Math.PI*2);
        const solid = isNowHit && nd.tech !== 'harmonic';
        c.fillStyle = solid ? nodeCol : (useLightInk ? '#19212E' : '#FFFFFF');
        c.fill();
        c.strokeStyle = solid ? (useLightInk ? '#19212E' : '#FFFFFF') : (secondary || nd.fret === 0 ? nodeCol : subCol);
        c.lineWidth = 1.45 * uScale;
        c.stroke();
        c.fillStyle = solid ? (useLightInk ? '#101820' : '#FFFFFF') : (isAlreadyPlayed ? subCol : inkCol);
       }
       const fretLabel = String(nd.fret);
       c.font = `700 ${dotR*(nd.fret >= 10 ? 1 : 1.29)}px ${tabFont}`;
       c.textAlign = 'center';
       c.textBaseline = 'middle';
       scoreFillText(c, fretLabel, drawX, drawY + 0.4 * uScale);
      }
      c.restore();
      if (recordHits && isMainCard && !nd.outgoing && !state.isExporting && mainCanvas._currentVirtScale) {
       const vs = mainCanvas._currentVirtScale;
       mainCanvas._hitEvents.push({
        mIdx,
        eIdx: measure.events.indexOf(segment.bar.events[nd.eIdx]),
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
     if (activeLyricOrRemarkNow && (!state._activeOverlayFlags || state._activeOverlayFlags.lyricsFingering)) {
      c.font = `600 ${11.5*uScale}px ${tabFont}`;
      c.fillStyle = inkCol;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      scoreFillText(c, activeLyricOrRemarkNow, cardX + cardW * .5, cardY + cardH * .89, cardW - 2*pad);
     }
     const pulseLength = meterPulseSeconds(score) / secPerBeat;
     const beatCount = Math.max(1, Math.ceil(measureBeats / pulseLength - 1e-6));
     const track = cardW - 2 * pad;
     const lineY = cardY + cardH * .95;
     const gap = Math.min(4*uScale, track / beatCount * .2);
     c.lineWidth = Math.min(3.5*uScale, gap);
     c.lineCap = 'round';
     for (let b = 0; b < beatCount; b++) {
      const left = b * pulseLength / measureBeats;
      const right = Math.min(1, (b+1)*pulseLength / measureBeats);
      const start = cardX + pad + left * track;
      const width = Math.max(0, (right-left)*track - gap*1.6);
      c.strokeStyle = lineCol;
      c.beginPath(); c.moveTo(start,lineY); c.lineTo(start+width,lineY); c.stroke();
      if (progress > left) {
       c.strokeStyle = accentCol;
       c.beginPath(); c.moveTo(start,lineY); c.lineTo(start+width*Math.min(1,(progress-left)/(right-left)),lineY); c.stroke();
      }
     }
     c.restore();
    }
    function resolveActiveStandingVisualizerKind(score) {
     const mode = state.standingInstrumentMode || 'auto';
     if (mode !== 'auto') return mode;
     if (score.onlyDrums || score.tracks?.find(t=>String(t.id)===String(score.activeTrackId))?.drums || score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit') {
      return (typeof ensureScoreDrumVisual === 'function' ? ensureScoreDrumVisual(score).mode : 'drum_hybrid') || 'drum_hybrid';
     }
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
     scoreFillText(c, `${modeTitle} · 第 ${curM.bar} 小节`, cardX + 16 * uScale, cardY + 10 * uScale);
     if (liveTones.length > 0) {
      c.textAlign = 'right';
      c.fillStyle = pal.ink;
      scoreFillText(c, `当前发音: ${liveTones.slice(0, 6).join(' + ')}`, cardX + cardW - 16 * uScale, cardY + 10 * uScale);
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
     const pureAlpha = Boolean(pal.brush || state.standingPureAlpha) || (!pal.bg && (state.theme === 'alpha-light' || state.theme === 'alpha-ink'));
     const stMul = Math.max(0.8, Math.min(4.0, state.standingScale || 1.80));
     if (visKind === 'game3d' && typeof drawGuitarGame3DStage === 'function') {
      const gTop = pureAlpha ? curTop : Math.max(4, curTop);
      const gH = Math.max(120, areaH);
      drawGuitarGame3DStage(c, score, barIdx, beatInBar, timeSec, 0, gTop, virtW, gH, pal, uScale, {
       isDarkBg: state.theme === 'screen-black' || state.theme === 'alpha-light'
      });
      return;
     }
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
     const isDrumVis = isDrumStageMode(visKind);
     if (isDrumVis) {
      const stageTop = pureAlpha ? 0 : Math.min(curTop, 8);
      const stageH = Math.max(120, curTop + areaH - stageTop);
      c.save();
      c.globalAlpha *= ensureScoreDrumVisual(score).opacity;
      drawStandingDrumPadCard(c, score, curM, barIdx, 0, stageTop, virtW, stageH, true, beatInBar, timeSec, pal, uScale, pureAlpha, visKind);
      c.restore();
      return;
     }
     const stStyle = state.standingStyle || 'dual_deck';
     const layeredPair = score.stageLayers?.customActive && score.stageLayers.standingDual?.on;
     const useDual = stStyle === 'dual_deck' && nBars > 1 && (layeredPair || state.barsPerRowMode !== '1bar');
     const mEffBeats = Math.max(0.5, getMeasureEffectiveBeats(curM, score));
     const handoffBeats = Math.min(0.85, mEffBeats * 0.22);
     const rawPhase = beatInBar >= (mEffBeats - handoffBeats)
      ? Math.max(0, Math.min(1, (beatInBar - (mEffBeats - handoffBeats)) / Math.max(0.05, handoffBeats)))
      : 0;
     const easeU = rawPhase * rawPhase * (3 - 2 * rawPhase); // smoothstep: u(0)=0, u(1)=1, u'(0)=u'(1)=0!
     const previewRatio = .86;
     const gap = Math.min(virtW * .038, areaH * .085);
     const maxW = useDual ? (virtW * .955 - gap) / (1 + previewRatio) : virtW * .96;
     const cardH = Math.min(areaH * .96, maxW * 1.28, 250 * uScale * stMul);
     const cardW = Math.min(maxW, cardH * 1.06);
     const effUScale = Math.min(cardH/224, cardW/207);
     const cardY = curTop + (areaH - cardH) * 0.5;
     const renderChosenCard = (mObj, mIndex, x, y, w, h, isMain, bInBar, uSc, rec, morphVal) => {
      if (isDrumVis) {
       drawStandingDrumPadCard(c, score, mObj, mIndex, x, y, w, h, isMain, bInBar, timeSec, pal, uSc, pureAlpha);
      } else {
       drawSingleStandingBoardCard(c, score, mObj, mIndex, x, y, w, h, isMain, bInBar, timeSec, pal, uSc, rec, morphVal);
      }
     };
     if (useDual && nextM) {
      const w1 = cardW * previewRatio, h1 = cardH * previewRatio;
      const totalW = cardW + gap + w1;
      const slot0X = (virtW - totalW) * 0.5;
      const slot0Y = cardY;
      const slot1X = slot0X + cardW + gap;
      const slot1Y = curTop + (areaH - h1) * 0.5;
      const farRatio = 0.60;
      const w2 = cardW * farRatio, h2 = cardH * farRatio;
      const slot2X = slot1X + w1 + gap;
      const slot2Y = curTop + (areaH - h2) * 0.5;
      const lerp = (a, b, t) => a + (b - a) * t;
      if (easeU > 0 && nextNextM) {
       const ex = lerp(slot2X, slot1X, easeU);
       const ey = lerp(slot2Y, slot1Y, easeU);
       const ew = lerp(w2, w1, easeU);
       const eh = lerp(h2, h1, easeU);
       const eu = lerp(effUScale * farRatio, effUScale * previewRatio, easeU);
       c.save();
       c.globalAlpha *= (0.82 * easeU);
       renderChosenCard(nextNextM, nextNextIdx, ex, ey, ew, eh, false, 0, eu, false, 0.0);
       c.restore();
      }
      if (easeU < 1) {
       const ox = lerp(slot0X, slot0X - cardW * .92, easeU);
       const oy = lerp(slot0Y, slot0Y + cardH * 0.05, easeU);
       const ow = lerp(cardW, cardW * 0.86, easeU);
       const oh = lerp(cardH, cardH * 0.86, easeU);
       const ou = lerp(effUScale, effUScale * 0.86, easeU);
       c.save();
       c.globalAlpha *= (1.0 - easeU);
       renderChosenCard(curM, barIdx, ox, oy, ow, oh, true, beatInBar, ou, easeU < 0.5, 1.0 - easeU * 0.3);
       c.restore();
      }
      const nx = lerp(slot1X, nextNextM ? slot0X : (virtW-cardW)*.5, easeU);
      const ny = lerp(slot1Y, slot0Y, easeU);
      const nw = lerp(w1, cardW, easeU);
      const nh = lerp(h1, cardH, easeU);
      const nu = lerp(effUScale * previewRatio, effUScale, easeU);
      c.save();
      c.globalAlpha *= lerp(0.82, 1.0, easeU);
      renderChosenCard(nextM, nextIdx, nx, ny, nw, nh, false, 0, nu, false, easeU);
      c.restore();
     } else {
      const mainX = (virtW - cardW) * 0.5;
      if (!isDrumVis && easeU > 0.01 && nextM) {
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
    const SPLIT_STAFF_MODES = [
      { id: 'follow', label: '跟随全局' },
      { id: 'both', label: '五线+六线' },
      { id: 'tab', label: '仅六线谱' },
      { id: 'standard', label: '仅五线谱' },
      { id: 'jianpu', label: '仅简谱' },
      { id: 'tab_jianpu', label: '六线+简谱' },
      { id: 'std_jianpu', label: '五线+简谱' },
      { id: 'all3', label: '三谱同显' }
    ];
    function getSplitStreamTag(score, measure, stream, idx) {
      const sample = stream?.find(e => e.notes?.length)?.notes?.[0];
      if (sample && Number.isFinite(sample.voiceIdx)) return sample.voiceIdx;
      if (measure && Array.isArray(measure.voiceTags) && Number.isFinite(measure.voiceTags[idx])) return measure.voiceTags[idx];
      if (sample && sample.trackId != null && Array.isArray(score?.tracks)) {
        const ti = score.tracks.findIndex(t => String(t.id) === String(sample.trackId));
        if (ti >= 0) return ti * 4;
      }
      return idx;
    }
    function getScoreSplitSources(score) {
      const sources = [];
      if (!score || !Array.isArray(score.measures)) {
        return { sources: [{ id: 'all', label: '全部音符', short: 'ALL', trackIdx: -1, voiceSlot: -1, drums: false }], hasNativeMulti: false, trackCount: 0, voiceCount: 1, defaultA: 'all', defaultB: 'all' };
      }
      const tracks = Array.isArray(score.tracks) ? score.tracks : [];
      const voicesByTrack = new Map();
      const noteVoiceSlots = new Set();
      for (const m of score.measures) {
        if (Array.isArray(m.voiceStreams) && m.voiceStreams.length) {
          m.voiceStreams.forEach((stream, i) => {
            if (!Array.isArray(stream) || !stream.some(e => e.notes?.length)) return;
            const tag = getSplitStreamTag(score, m, stream, i);
            const ti = tracks.length ? Math.max(0, Math.min(tracks.length - 1, Math.floor(tag / 4))) : 0;
            const vs = ((tag % 4) + 4) % 4;
            if (!voicesByTrack.has(ti)) voicesByTrack.set(ti, new Set());
            voicesByTrack.get(ti).add(vs);
            noteVoiceSlots.add(vs);
          });
        } else if (Array.isArray(m.events)) {
          for (const ev of m.events) {
            for (const n of (ev.notes || [])) {
              if (n.isRest) continue;
              const tag = Number.isFinite(n.voiceIdx) ? n.voiceIdx : 0;
              const ti = (n.trackId != null && tracks.length)
                ? Math.max(0, tracks.findIndex(t => String(t.id) === String(n.trackId)))
                : (tracks.length ? Math.max(0, Math.min(tracks.length - 1, Math.floor(tag / 4))) : 0);
              const vs = ((tag % 4) + 4) % 4;
              if (!voicesByTrack.has(ti)) voicesByTrack.set(ti, new Set());
              voicesByTrack.get(ti).add(vs);
              noteVoiceSlots.add(vs);
            }
          }
        }
      }
      const trackCount = tracks.length;
      if (trackCount >= 2) {
        tracks.forEach((t, ti) => {
          const rawName = (t.name || `轨道 ${ti + 1}`).trim();
          const shortName = rawName.length > 5 ? `T${ti + 1}` : rawName;
          sources.push({
            id: `t:${ti}`,
            label: `轨 ${ti + 1} · ${rawName}${t.drums ? ' (鼓)' : ''}`,
            short: t.drums ? 'DR' : shortName,
            trackIdx: ti,
            trackId: t.id,
            voiceSlot: -1,
            drums: Boolean(t.drums)
          });
        });
        tracks.forEach((t, ti) => {
          const vSet = voicesByTrack.get(ti);
          if (!vSet || vSet.size < 2) return;
          const rawName = (t.name || `轨${ti + 1}`).trim().slice(0, 8);
          for (const vs of Array.from(vSet).sort((a, b) => a - b)) {
            sources.push({
              id: `tv:${ti}:${vs}`,
              label: `轨 ${ti + 1} (${rawName}) · 声部 ${vs + 1} (V${vs + 1})`,
              short: `T${ti + 1}V${vs + 1}`,
              trackIdx: ti,
              trackId: t.id,
              voiceSlot: vs,
              drums: Boolean(t.drums)
            });
          }
        });
      } else {
        const vSlots = Array.from(voicesByTrack.get(0) || noteVoiceSlots).sort((a, b) => a - b);
        if (vSlots.length >= 2) {
          for (const vs of vSlots) {
            sources.push({
              id: `v:${vs}`,
              label: `声部 ${vs + 1} (Voice ${vs + 1})`,
              short: `V${vs + 1}`,
              trackIdx: 0,
              voiceSlot: vs,
              drums: Boolean(tracks[0]?.drums)
            });
          }
        }
      }
      let maxVoiceInAnyTrack = 1;
      for (const s of voicesByTrack.values()) {
        if (s.size > maxVoiceInAnyTrack) maxVoiceInAnyTrack = s.size;
      }
      const hasNativeMulti = trackCount >= 2 || maxVoiceInAnyTrack >= 2;
      sources.push({ id: 'pitch_hi', label: '自动高音声部（旋律）', short: 'HI', trackIdx: -1, voiceSlot: -1, drums: false });
      sources.push({ id: 'pitch_lo', label: '自动低音声部（伴奏）', short: 'LO', trackIdx: -1, voiceSlot: -1, drums: false });
      sources.push({ id: 'all', label: '全部合并', short: 'ALL', trackIdx: -1, voiceSlot: -1, drums: false });
      let defaultA = 'pitch_hi';
      let defaultB = 'pitch_lo';
      const activeTi = (score.activeTrackId != null && trackCount >= 2)
        ? tracks.findIndex(t => String(t.id) === String(score.activeTrackId))
        : -1;
      if (activeTi >= 0 && (voicesByTrack.get(activeTi)?.size || 0) >= 2) {
        const vs = Array.from(voicesByTrack.get(activeTi)).sort((a, b) => a - b);
        defaultA = `tv:${activeTi}:${vs[0]}`;
        defaultB = `tv:${activeTi}:${vs[1]}`;
      } else if (trackCount < 2 && maxVoiceInAnyTrack >= 2) {
        const vs = Array.from(voicesByTrack.get(0) || noteVoiceSlots).sort((a, b) => a - b);
        defaultA = `v:${vs[0]}`;
        defaultB = `v:${vs[1]}`;
      } else if (trackCount >= 2) {
        const pitched = tracks.map((t, i) => ({ t, i })).filter(x => !x.t.drums);
        if (pitched.length >= 2) {
          defaultA = `t:${pitched[0].i}`;
          defaultB = `t:${pitched[1].i}`;
        } else {
          defaultA = 't:0';
          defaultB = 't:1';
        }
      }
      return { sources, hasNativeMulti, trackCount, voiceCount: maxVoiceInAnyTrack, defaultA, defaultB };
    }
    function ensureVoiceSplitConfig(score) {
      const info = getScoreSplitSources(score);
      const validIds = new Set(info.sources.map(s => s.id));
      if (!score) {
        return {
          enabled: false, layout: 'dual_row', gapScale: 1.0, splitPct: 50, balancePct: 50,
          laneA: { source: 'all', staffMode: 'follow', scale: 1.0, muted: false },
          laneB: { source: 'all', staffMode: 'follow', scale: 1.0, muted: false }
        };
      }
      if (!score.voiceSplit || typeof score.voiceSplit !== 'object') {
        score.voiceSplit = {
          enabled: state.voiceDisplayMode === 'dual_row' || state.voiceDisplayMode === 'side_by_side',
          layout: state.voiceDisplayMode === 'side_by_side' ? 'side_by_side' : 'dual_row',
          gapScale: Math.max(0.55, Math.min(1.8, Number(state.multiVoiceGapScale) || 1.0)),
          splitPct: Math.max(35, Math.min(65, Number(state.multiVoiceSplitPct) || 50)),
          balancePct: 50,
          laneA: { source: info.defaultA, staffMode: 'follow', scale: 1.0, muted: false },
          laneB: { source: info.defaultB, staffMode: 'follow', scale: 1.0, muted: false }
        };
      }
      const vs = score.voiceSplit;
      if (vs.layout !== 'side_by_side') vs.layout = 'dual_row';
      vs.gapScale = Math.max(0.55, Math.min(1.8, Number(vs.gapScale) || 1.0));
      vs.splitPct = Math.max(35, Math.min(65, Number(vs.splitPct) || 50));
      vs.balancePct = Math.max(35, Math.min(65, Number(vs.balancePct) || 50));
      const normLane = (lane, fallback) => {
        const out = (lane && typeof lane === 'object') ? lane : {};
        if (!validIds.has(out.source)) out.source = fallback;
        if (!SPLIT_STAFF_MODES.some(m => m.id === out.staffMode)) out.staffMode = 'follow';
        out.scale = Math.max(0.7, Math.min(1.3, Number(out.scale) || 1.0));
        out.muted = Boolean(out.muted);
        return out;
      };
      vs.laneA = normLane(vs.laneA, info.defaultA);
      vs.laneB = normLane(vs.laneB, info.defaultB);
      return vs;
    }
    function isParallelSplitActive(score) {
      if (!score || score.matteOnly) return false;
      if (score.onlyDrums || score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit') return false;
      if (score.voiceSplit?.enabled) return true;
      return state.voiceDisplayMode === 'dual_row' || state.voiceDisplayMode === 'side_by_side';
    }
    function estimateNotePitchMidi(score, n) {
      if (Number.isFinite(n?.midi)) return n.midi;
      const tuning = getTuningMidiArray(score);
      const strIdx = Math.max(0, Math.min(tuning.length - 1, (Number(n?.str) || 1) - 1));
      return (tuning[strIdx] || 52) + (Number(score?.capo) || 0) + (Number(n?.fret) || 0);
    }
    function noteMatchesSplitSource(score, n, sourceId, midPitch = 56) {
      if (!sourceId || sourceId === 'all') return true;
      const tracks = Array.isArray(score?.tracks) ? score.tracks : [];
      const tag = Number.isFinite(n?.voiceIdx) ? n.voiceIdx : 0;
      const nTi = (n?.trackId != null && tracks.length)
        ? tracks.findIndex(t => String(t.id) === String(n.trackId))
        : Math.floor(tag / 4);
      const nVs = ((tag % 4) + 4) % 4;
      if (sourceId.startsWith('t:')) {
        const ti = Number(sourceId.slice(2));
        return nTi === ti;
      }
      if (sourceId.startsWith('tv:')) {
        const [, tStr, vStr] = sourceId.split(':');
        return nTi === Number(tStr) && nVs === Number(vStr);
      }
      if (sourceId.startsWith('v:')) {
        const vs = Number(sourceId.slice(2));
        return nVs === vs;
      }
      if (sourceId === 'pitch_hi') return estimateNotePitchMidi(score, n) >= midPitch;
      if (sourceId === 'pitch_lo') return estimateNotePitchMidi(score, n) < midPitch;
      return true;
    }
    function computeSplitMidPitch(score) {
      if (!score?.measures?.length) return 56;
      const pitches = [];
      for (const m of score.measures) {
        const evs = m.mergedEvents || m.events || [];
        for (const ev of evs) {
          for (const n of (ev.notes || [])) {
            if (!n.isRest && !n.drumRole) pitches.push(estimateNotePitchMidi(score, n));
          }
        }
      }
      if (!pitches.length) return 56;
      pitches.sort((a, b) => a - b);
      return pitches[Math.floor(pitches.length * 0.48)];
    }
    function resolveSplitLaneEvents(score, measure, sourceId) {
      const bpb = measure.effectiveBeats || score.beatsPerBar || 4;
      const restBar = [{ beat: 0, dur: bpb, isRestEvent: true, notes: [] }];
      if (!sourceId || sourceId === 'all') {
        const evs = measure.mergedEvents || measure.events || [];
        return evs.length ? evs : restBar;
      }
      const tracks = Array.isArray(score.tracks) ? score.tracks : [];
      if (Array.isArray(measure.voiceStreams) && measure.voiceStreams.length && (sourceId.startsWith('t:') || sourceId.startsWith('tv:') || sourceId.startsWith('v:'))) {
        const matched = measure.voiceStreams.filter((stream, i) => {
          const tag = getSplitStreamTag(score, measure, stream, i);
          const ti = tracks.length ? Math.max(0, Math.min(tracks.length - 1, Math.floor(tag / 4))) : 0;
          const vs = ((tag % 4) + 4) % 4;
          if (sourceId.startsWith('t:')) return ti === Number(sourceId.slice(2));
          if (sourceId.startsWith('tv:')) {
            const [, tStr, vStr] = sourceId.split(':');
            return ti === Number(tStr) && vs === Number(vStr);
          }
          if (sourceId.startsWith('v:')) return vs === Number(sourceId.slice(2));
          return false;
        });
        if (matched.length === 1) return matched[0].length ? matched[0] : restBar;
        if (matched.length > 1) return typeof fusePolyphonicVoiceStreams === 'function' ? fusePolyphonicVoiceStreams(matched, bpb) : matched[0];
        return restBar;
      }
      const baseEvs = measure.mergedEvents || measure.events || [];
      const mid = (sourceId === 'pitch_hi' || sourceId === 'pitch_lo') ? (score._cachedSplitMidPitch ?? (score._cachedSplitMidPitch = computeSplitMidPitch(score))) : 56;
      const filtered = [];
      for (const ev of baseEvs) {
        if (ev.isRestEvent || !ev.notes?.length) {
          filtered.push({ ...ev, sourceEvent: ev, isRestEvent: true, notes: [] });
          continue;
        }
        const keep = ev.notes.filter(n => !n.isRest && noteMatchesSplitSource(score, n, sourceId, mid));
        if (keep.length) filtered.push({ ...ev, sourceEvent: ev, isRestEvent: false, notes: keep });
        else filtered.push({ beat: ev.beat, dur: ev.dur, isRestEvent: true, notes: [] });
      }
      return filtered.some(e => e.notes?.length) ? filtered : restBar;
    }
    function resolveSplitLaneContext(score, laneCfg, laneIdx) {
      const info = getScoreSplitSources(score);
      const src = info.sources.find(s => s.id === laneCfg?.source) || info.sources[laneIdx] || info.sources[0];
      const tracks = Array.isArray(score?.tracks) ? score.tracks : [];
      const trk = (src && src.trackIdx >= 0 && tracks[src.trackIdx]) ? tracks[src.trackIdx] : null;
      const isDrumLane = Boolean(src?.drums || trk?.drums);
      const effStaffMode = isDrumLane
        ? 'standard'
        : ((laneCfg?.staffMode && laneCfg.staffMode !== 'follow') ? laneCfg.staffMode : (trk?.displayMode || state.staffMode || 'both'));
      const laneScore = trk && score.creationTemplate==='ensemble' ? ScoreTracks.view(score,trk) : (trk && Array.isArray(trk.tuning) && trk.tuning.length >= 4)
        ? { ...score, customTuningMidi: trk.tuning, capo: trk.capo ?? score.capo ?? 0 }
        : score;
      return {
        src,
        trk,
        isDrumLane,
        effStaffMode,
        laneScore,
        shortLabel: src?.short || (laneIdx === 0 ? 'V1' : 'V2'),
        fullLabel: src?.label || (laneIdx === 0 ? '声部 1' : '声部 2')
      };
    }
    function computeStaffModeHeight(mode, s5H, midG, tbH, uScale, hasCoupledVocalTrack, isGrandPianoJianpu) {
      const coupledJpExtra = 46 * uScale;
      if (mode === 'both') return s5H + midG + tbH;
      if (mode === 'all3') return s5H + midG + tbH + coupledJpExtra;
      if (mode === 'tab_jianpu') return tbH + coupledJpExtra;
      if (mode === 'std_jianpu') return s5H + coupledJpExtra;
      if (mode === 'tab') return tbH + (hasCoupledVocalTrack ? 44 * uScale : 14 * uScale);
      if (mode === 'jianpu') return s5H * (isGrandPianoJianpu ? 2.45 : 1.55);
      return s5H + 10 * uScale;
    }
    function ensureStageCrop(score) {
      if (!score) return { top: 0, bottom: 0, left: 0, right: 0, fit: true };
      if (!score.stageElements || typeof score.stageElements !== 'object') {
        score.stageElements = { rowOffsets: {}, barZoomMap: {} };
      }
      const raw = score.stageElements.crop;
      const c = (raw && typeof raw === 'object') ? raw : { top: 0, bottom: 0, left: 0, right: 0, fit: true };
      c.top = Math.max(0, Math.min(42, Math.round(Number(c.top) || 0)));
      c.bottom = Math.max(0, Math.min(42, Math.round(Number(c.bottom) || 0)));
      if (c.top + c.bottom > 72) c.bottom = Math.max(0, 72 - c.top);
      c.left = Math.max(0, Math.min(42, Math.round(Number(c.left) || 0)));
      c.right = Math.max(0, Math.min(42, Math.round(Number(c.right) || 0)));
      if (c.left + c.right > 72) c.right = Math.max(0, 72 - c.left);
      c.fit = c.fit !== false;
      score.stageElements.crop = c;
      return c;
    }
    function hasActiveStageCrop(score) {
      const c = score?.stageElements?.crop;
      if (!c) return false;
      return (Number(c.top) || 0) > 0 || (Number(c.bottom) || 0) > 0 || (Number(c.left) || 0) > 0 || (Number(c.right) || 0) > 0;
    }
    function computeScoreOptimalAspect(score) {
      const s = score || (typeof getActiveScore === 'function' ? getActiveScore() : null);
      if (!s) return 2.8;
      const fs = s.frameSetup;
      if (fs && fs.ratioMode === 'custom' && Number(fs.customAspect) > 0.4) {
        return Math.max(0.65, Math.min(5.2, Number(fs.customAspect)));
      }
      let baseAspect = 2.85;
      if (s.matteOnly && Array.isArray(s.measures) && s.measures.length) {
        const rows = new Map();
        for (const m of s.measures) {
          if (!m.origBox) continue;
          const k = `${m.origBox.pageIdx || 0}:${m.row || 0}`;
          const cur = rows.get(k) || { x0: 1, x1: 0, y0: 1, y1: 0 };
          cur.x0 = Math.min(cur.x0, m.origBox.x0 ?? 0);
          cur.x1 = Math.max(cur.x1, m.origBox.x1 ?? 1);
          cur.y0 = Math.min(cur.y0, m.origBox.sysY0 ?? 0);
          cur.y1 = Math.max(cur.y1, m.origBox.sysY1 ?? 0.25);
          rows.set(k, cur);
        }
        const ratios = [];
        for (const r of rows.values()) {
          const rw = Math.max(0.15, r.x1 - r.x0);
          const rh = Math.max(0.06, r.y1 - r.y0);
          ratios.push((rw / rh) * 0.72);
        }
        if (ratios.length) {
          ratios.sort((a, b) => a - b);
          baseAspect = Math.max(1.4, Math.min(4.8, ratios[Math.floor(ratios.length / 2)]));
        }
      } else {
        const modeHeightUnit = (md) => {
          if (md === 'all3') return 1.38;
          if (md === 'both') return 1.0;
          if (md === 'tab_jianpu') return 0.86;
          if (md === 'std_jianpu') return 0.72;
          if (md === 'tab') return 0.62;
          if (md === 'jianpu') return 0.58;
          return 0.50;
        };
        const splitOn = isParallelSplitActive(s);
        const seg = s.motionConfig?.segmentMode || state.barsPerRowMode || 'auto';
        const widthMul = seg === '1bar' ? 0.66 : (seg === '2bar' ? 0.84 : (seg === '4bar' ? 1.15 : 1.0));
        if (isWrittenEnsemble(s)) {
          const height=s.tracks.reduce((h,t)=>h+modeHeightUnit(t.displayMode)+.30,0);
          baseAspect=3.15*widthMul/height;
        } else if (splitOn) {
          const vs = ensureVoiceSplitConfig(s);
          const ctxA = resolveSplitLaneContext(s, vs.laneA, 0);
          const ctxB = resolveSplitLaneContext(s, vs.laneB, 1);
          if (vs.layout === 'side_by_side') {
            const hU = Math.max(modeHeightUnit(ctxA.effStaffMode) * vs.laneA.scale, modeHeightUnit(ctxB.effStaffMode) * vs.laneB.scale);
            baseAspect = (3.45 * widthMul) / Math.max(0.55, hU);
          } else {
            const sumH = modeHeightUnit(ctxA.effStaffMode) * vs.laneA.scale + modeHeightUnit(ctxB.effStaffMode) * vs.laneB.scale + 0.24 * vs.gapScale;
            baseAspect = (3.15 * widthMul) / Math.max(0.95, sumH);
          }
        } else {
          const hU = modeHeightUnit(state.staffMode || 'both') + (s.showDrums && !s.onlyDrums ? 0.55 : 0);
          baseAspect = (2.85 * widthMul) / Math.max(0.5, hU);
        }
      }
      if (hasActiveStageCrop(s)) {
        const cr = ensureStageCrop(s);
        const wf = Math.max(0.28, (100 - cr.left - cr.right) / 100);
        const hf = Math.max(0.28, (100 - cr.top - cr.bottom) / 100);
        baseAspect *= (wf / hf);
      }
      return Math.max(0.95, Math.min(4.8, +baseAspect.toFixed(2)));
    }
    function filterEventByVoiceSplitMute(ev, score) {
      if (!ev || !ev.notes?.length || !isParallelSplitActive(score)) return ev;
      const vs = ensureVoiceSplitConfig(score);
      if (!vs.laneA.muted && !vs.laneB.muted) return ev;
      if (vs.laneA.muted && vs.laneB.muted) return { ...ev, notes: [] };
      const mid = (vs.laneA.source.startsWith('pitch_') || vs.laneB.source.startsWith('pitch_'))
        ? (score._cachedSplitMidPitch ?? (score._cachedSplitMidPitch = computeSplitMidPitch(score)))
        : 56;
      const kept = ev.notes.filter((n) => {
        const inA = noteMatchesSplitSource(score, n, vs.laneA.source, mid);
        const inB = noteMatchesSplitSource(score, n, vs.laneB.source, mid);
        if (inA && inB) return !(vs.laneA.muted && vs.laneB.muted);
        if (inA && vs.laneA.muted) return false;
        if (inB && vs.laneB.muted) return false;
        return true;
      });
      return { ...ev, notes: kept };
    }
    if (typeof window !== 'undefined') {
      window.ScoreSplitHelper = {
        SPLIT_STAFF_MODES,
        getScoreSplitSources,
        ensureVoiceSplitConfig,
        isParallelSplitActive,
        resolveSplitLaneEvents,
        resolveSplitLaneContext,
        computeScoreOptimalAspect,
        ensureStageCrop,
        hasActiveStageCrop,
        filterEventByVoiceSplitMute
      };
    }
    function renderFrameDeterministic(timeSec, targetCanvas, targetCtx, foreground) {
     const canvas = targetCanvas || mainCanvas;
     const score = getActiveScore();
     const images = loadedPageImagesMap.get(score.id) || [];
     const live = canvas === mainCanvas && !state.isExporting;
     const review = live && state.activeWorkspace === 'editor';
     const vector = foreground || (live ? new ScoreSvgContext(canvas, 'score-live') : null);
     const ctx = targetCtx || mainCtx;
     const c = vector || ctx;
     if (live) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (typeof syncAdaptiveCheckerTone === 'function') syncAdaptiveCheckerTone(score);
     }
     const prevVidBgActive = state._stageVideoBackdropActive;
     const showLiveVidBg = Boolean(
      live && !review && state.stageVideoBackdrop && state.vidElement && !state.vidUsingSynthetic4K &&
      typeof window.drawStageVideoBackdrop === 'function'
     );
     if (showLiveVidBg) {
      state._stageVideoBackdropActive = window.drawStageVideoBackdrop(ctx, canvas.width, canvas.height, {
       opacity: state.stageVideoOpacity ?? 1
      });
     } else {
      state._stageVideoBackdropActive = false;
     }
     const applyCrop = hasActiveStageCrop(score) && !(live && state._stageCropEditing) && !review;
     let info;
     try {
     if (applyCrop) {
      const cr = ensureStageCrop(score);
      const rw = canvas.width, rh = canvas.height;
      const cx0 = rw * (cr.left / 100);
      const cy0 = rh * (cr.top / 100);
      const cw = Math.max(4, rw * ((100 - cr.left - cr.right) / 100));
      const ch = Math.max(4, rh * ((100 - cr.top - cr.bottom) / 100));
      if (!vector) c.clearRect(0, 0, rw, rh);
      const isMatteRender = (score.matteOnly || state.renderSource === 'rawslice' || state.renderSource === 'raw_alpha_dark' || state.renderSource === 'raw_alpha_white') && images.length > 0;
      const cropBg = state._stageVideoBackdropActive ? null : (isMatteRender
       ? (state.theme === 'screen-black' ? '#000000' : (score.stageAppearance && canvas === mainCanvas ? getPalette()?.bg : (state.renderSource === 'rawslice' ? '#FFFFFF' : null)))
       : getPalette()?.bg);
      if (cropBg) {
       c.fillStyle = cropBg;
       c.fillRect(0, 0, rw, rh);
      }
      c.save();
      if (cr.fit) {
       const fitSc = Math.min(rw / cw, rh / ch);
       const ox = (rw - cw * fitSc) * 0.5;
       const oy = (rh - ch * fitSc) * 0.5;
       c.beginPath();
       c.rect(ox, oy, cw * fitSc, ch * fitSc);
       c.clip();
       c.translate(ox - cx0 * fitSc, oy - cy0 * fitSc);
       c.scale(fitSc, fitSc);
      } else {
       c.beginPath();
       c.rect(cx0, cy0, cw, ch);
       c.clip();
      }
      const prevCropTf = state._activeCropTransform;
      state._activeCropTransform = true;
      try {
       info = drawScoreFrame(timeSec, canvas, c, vector);
      } finally {
       state._activeCropTransform = prevCropTf;
       c.restore();
      }
     } else {
      info = drawScoreFrame(timeSec, canvas, c, vector);
     }
     if (!review) drawScoreCaptionAndHit(timeSec, vector || c, canvas, score, info);
     if (review) drawReviewSelection(vector || c);
     if (live) showScoreSvg(canvas, vector);
     return info;
     } finally {
      state._stageVideoBackdropActive = prevVidBgActive;
     }
    }

    function drawScoreCaptionAndHit(timeSec,c,canvas,s,info) {
     if(!s.caption&&(!s.hitEffect||s.hitEffect==='none'))return info;
     const w=canvas.width,h=canvas.height,unit=Math.min(w,h);c.save();c.setTransform(1,0,0,1,0,0);
     if(s.caption && (s.matteOnly||state.renderSource.startsWith('raw')||state.cameraMode==='standing'||state.cameraMode==='ribbon')){c.font=`600 ${Math.max(11,unit*.036)}px Inter,system-ui`;c.fillStyle=state.theme==='alpha-light'?'white':getPalette().ink;c.textAlign='right';c.textBaseline='bottom';scoreFillText(c, s.caption,w*.975,h*.99,w*.60);}
     if(s.hitEffect && s.hitEffect!=='none' && timeSec>=0 && !reducedScoreMotion.matches){
      const events=info.activeMeasure?.events||[],attack=events.filter(e=>e.beat<=info.beatInBar&&e.notes?.some(n=>!n.isTiedDest)).at(-1);
      const since=s.matteOnly?info.beatInBar%1:attack?info.beatInBar-attack.beat:Infinity;
      const phase=since*getSecPerBeat(s)/.32;
      if(phase<1){const power=attack?.accent?1.25:1,x=w*(.08+.84*info.beatInBar/getMeasureEffectiveBeats(info.activeMeasure,s)),y=h*.89;
       c.globalAlpha=(1-phase)*.85;c.strokeStyle=c.fillStyle=s.hitColor||'#0071e3';c.lineWidth=Math.max(1,unit*.007);c.lineCap='round';
       if(s.hitEffect==='trail'){c.beginPath();c.moveTo(x-unit*.12*(1-phase),y);c.lineTo(x+unit*.02,y);c.stroke();}
       else if(s.hitEffect==='spark'){for(let i=0;i<6;i++){const a=i*Math.PI/3,r=(.012+phase*.065)*unit*power;c.beginPath();c.moveTo(x+r*Math.cos(a),y+r*Math.sin(a));c.lineTo(x+(r+unit*.014)*Math.cos(a),y+(r+unit*.014)*Math.sin(a));c.stroke();}}
       else for(const k of [.5,1]){c.beginPath();c.arc(x,y,unit*(.012+phase*.06)*k*power,0,2*Math.PI);c.stroke();}
      }
     }
     c.restore();return info;
    }
    function drawActiveStageElementOutline(ctx, realW, realH, stageHits) {
     const isVectorExport = typeof ScoreSvgContext !== 'undefined' && ctx instanceof ScoreSvgContext;
     if (isVectorExport || !state._activeStageElement || !stageHits) return;
     const selKey = state._activeStageElement;
     const hr = stageHits[selKey];
     const selLabels = { title: '曲名 · 可拖动', tempo: '速度 BPM', chords: '和弦图 · 可拖动', metronome: '节拍器 · 可拖动', fretboard: '底部指板' };
     if (!hr || !(hr.w > 4 && hr.h > 4) || !selLabels[selKey]) return;
     const pad = 4;
     const rx = Math.max(2, hr.x - pad);
     const ry = Math.max(2, hr.y - pad);
     const rw = Math.min(realW - rx - 2, hr.w + pad * 2);
     const rh = Math.min(realH - ry - 2, hr.h + pad * 2);
     ctx.save();
     ctx.fillStyle = hr.active === false ? 'rgba(0, 113, 227, 0.06)' : 'rgba(0, 113, 227, 0.10)';
     ctx.strokeStyle = '#0071E3';
     ctx.lineWidth = 1.75;
     ctx.setLineDash(hr.active === false ? [5, 4] : [6, 3]);
     ctx.beginPath();
     if (ctx.roundRect) ctx.roundRect(rx, ry, rw, rh, 8);
     else ctx.rect(rx, ry, rw, rh);
     ctx.fill();
     ctx.stroke();
     ctx.setLineDash([]);
     const tagTxt = hr.active === false ? `${selLabels[selKey].split(' · ')[0]} (已隐藏)` : selLabels[selKey];
     ctx.font = '600 10.5px "Inter", "OpenScoreFlow CJK", sans-serif';
     const tw = Math.min(realW - 12, scoreMeasureText(ctx, tagTxt).width + 12);
     const th = 18;
     const tx = Math.max(4, Math.min(realW - tw - 4, rx));
     const ty = ry >= th + 4 ? ry - th - 3 : Math.min(realH - th - 4, ry + rh + 3);
     ctx.fillStyle = '#0071E3';
     ctx.beginPath();
     if (ctx.roundRect) ctx.roundRect(tx, ty, tw, th, 9);
     else ctx.rect(tx, ty, tw, th);
     ctx.fill();
     ctx.fillStyle = '#FFFFFF';
     ctx.textAlign = 'left';
     ctx.textBaseline = 'middle';
     scoreFillText(ctx, tagTxt, tx + 6, ty + th * 0.5 + 0.5);
     ctx.restore();
    }
    function drawScoreFrame(timeSec, targetCanvas, targetCtx, foreground) {
     const cnv = targetCanvas || mainCanvas;
     const c = targetCtx || mainCtx;
     const realW = cnv.width;
     const realH = cnv.height;
     const aspect = realW / Math.max(1, realH);
     const isLiveMobileNarrow = cnv === mainCanvas && !state.isExporting && window.innerWidth < 680;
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
     const _basePal = getPalette();
     const secPerBeat = getSecPerBeat(score);
     const secPerBar = score.beatsPerBar * meterPulseSeconds(score);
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
     const dynamicPalette = (typeof resolveDynamicStagePalette === 'function')
      ? resolveDynamicStagePalette(_basePal, score, barIdx, beatInBar, isCountIn)
      : _basePal;
     const pal = score.stageInk ? StageInk.palette(score, dynamicPalette) : dynamicPalette;
     const activeM = score.measures[barIdx] || score.measures[0];
     const imgs = loadedPageImagesMap.get(score.id) || [];
     if ((score.matteOnly || state.renderSource === 'rawslice' || state.renderSource === 'raw_alpha_dark' || state.renderSource === 'raw_alpha_white') && imgs.length > 0) {
      let mMode = 'opaque';
      const activePageIdx = Math.min(imgs.length - 1, activeM?.origBox?.pageIdx || 0);
      const activePageMatte = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(score, activePageIdx) : null;
      const pageCustomHex = activePageMatte && activePageMatte.inkMode === 'custom' && /^#[0-9a-fA-F]{6}$/.test(activePageMatte.inkColor || '') ? activePageMatte.inkColor : null;
      if (state.theme === 'screen-black') mMode = 'screen-black';
      else if (state._rawOverlayMatteOpts && state._rawOverlayMatteOpts.inkHex) mMode = 'alpha-hex';
      else if (pageCustomHex && state.renderSource !== 'rawslice') mMode = 'alpha-hex';
      else if (activePageMatte && activePageMatte.inkMode === 'white' && state.renderSource !== 'rawslice') mMode = 'alpha-white';
      else if (state.renderSource === 'raw_alpha_white' || state.theme === 'alpha-light') mMode = 'alpha-white';
      else if (state.renderSource === 'raw_alpha_dark' || state.theme === 'alpha-ink') mMode = 'alpha-dark';
      const mOpts = Object.assign({
        mode: score.matteOnly && mMode === 'opaque' ? 'alpha-dark' : mMode,
        inkHex: pageCustomHex || undefined
      }, state._rawOverlayMatteOpts || {});
      if (!state._rawOverlayMatteOpts?.inkHex && !pageCustomHex && score.stageAppearance && state.renderSource !== 'rawslice') {
       mOpts.mode = 'alpha-hex';
       mOpts.inkHex = pal.ink;
      }
      mOpts.accentHex ||= pal.accent;
      mOpts.paper = (!state._stageVideoBackdropActive && score.stageAppearance && c.canvas === mainCanvas) ? pal.bg : null;
      mOpts.foreground = foreground;
      const rawGeom = drawOriginalScoreWithLivePointer(c, realW, realH, score, barIdx, beatInBar, isCountIn, !state.isExporting, mOpts);
     let matteMetroHit = null;
     if (typeof MotionFxEngine !== 'undefined' && MotionFxEngine && typeof MotionFxEngine.drawGraphicalMetronomeOverlay === 'function') {
       matteMetroHit = MotionFxEngine.drawGraphicalMetronomeOverlay(foreground || c, realW, realH, score, barIdx, beatInBar, isCountIn, {
       accentHex: (mOpts && mOpts.accentHex) || pal.accent,
       isDarkBg: mMode === 'alpha-white' || mMode === 'screen-black',
       barGeom: rawGeom,
       skipCorner: Boolean(state._suppressInnerMetronome)
      });
     }
     if (cnv === mainCanvas && !state.isExporting) {
      mainCanvas._stageHitBoxes = {
       w: realW, h: realH, isMatte: true,
       title: { x: realW * 0.28, y: 6, w: realW * 0.44, h: 30, active: Boolean(score.title) },
       tempo: { x: 16, y: 8, w: 150, h: 28, active: true },
       chords: { x: realW * 0.62, y: 8, w: realW * 0.24, h: 52, active: Boolean(score.chordCropMode && score.chordCropMode !== 'off' && score.chordCrops?.length) },
       metronome: matteMetroHit?.cornerRect || { x: realW - 146, y: 10, w: 132, h: 72, active: false },
       fretboard: { x: realW * 0.08, y: realH - 72, w: realW * 0.84, h: 62, active: false },
       activeBar: rawGeom ? { bar: activeM?.bar || 1, x: rawGeom.barLeft, y: rawGeom.my0, w: Math.max(24, rawGeom.barRight - rawGeom.barLeft), h: Math.max(24, rawGeom.my1 - rawGeom.my0) } : null
      };
      drawActiveStageElementOutline(foreground || c, realW, realH, mainCanvas._stageHitBoxes);
     }
      return { barIdx, beatInBar, isCountIn, activeMeasure: activeM };
     }
     if (c.setTransform && !state._activeCropTransform) c.setTransform(1, 0, 0, 1, 0, 0);
     c.save();
    let gpActiveBarGeom = null;
    const stageHits = (cnv === mainCanvas && !state.isExporting) ? { w: realW, h: realH, isMatte: false, bars: [], rows: [] } : null;
     try {
     if (!state._activeCropTransform) c.clearRect(0, 0, realW, realH);
     if (pal.bg && !state._stageVideoBackdropActive) {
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
    const se = score.stageElements || {};
    const elVis = typeof getStageElementVisibility === 'function' ? getStageElementVisibility(score) : { showTitle: true, showSubtitle: true, showTempoTime: true, showTuning: true, showBarNum: true, showChordName: true, showChordDiagrams: true };
    const hasHeaderChords = Boolean(state.showAnnotations && state.showChordDiagrams && elVis.showChordDiagrams && score.chordDiagrams && score.chordDiagrams.length > 0 && !se.hideHeaderChords);
    const titleDx = Number(se.titleOffsetX) || 0;
    const titleDy = Number(se.titleOffsetY) || 0;
    const titleAlpha = Math.max(0.15, Math.min(1.0, se.titleOpacity != null ? Number(se.titleOpacity) : 1.0));
    const chordDxHdr = Number(se.chordOffsetX) || 0;
     let curTop = topOffsetVirt + (isRibbonStrip ? 14 : (topOffsetVirt > 0 ? 14 : 24));
     if (state._activeOverlayFlags) {
      const fl = state._activeOverlayFlags;
      const hdrParts = [];
      const shownBpmRaw = Number(score.editBpm || score.bpm || 96);
      const shownBpm = Math.abs(shownBpmRaw - Math.round(shownBpmRaw)) < 0.05 ? Math.round(shownBpmRaw) : +(shownBpmRaw.toFixed(1));
      if (fl.songTitle && score.title) hdrParts.push(score.title);
      if (fl.tempoTime) hdrParts.push(`♩=${shownBpm} (${score.beatsPerBar || 4}/${score.beatUnit || 4})`);
      if (hdrParts.length > 0) {
       c.save();
       c.globalAlpha *= titleAlpha;
       c.font = `700 ${Math.round(15 * state.titleScale)}px ${titleFont}`;
       c.fillStyle = pal.ink; c.textAlign = 'center';
       scoreFillText(c, hdrParts.join('  ·  '), virtW * 0.5 + titleDx, curTop + 14 + titleDy);
       c.restore();
       curTop += 28;
      }
      if (hasHeaderChords && fl.chordDiagrams !== false && !isRibbonStrip) {
       const cMul = Math.max(0.55, Math.min(1.25, (Number(se.chordScale) || 1.0) * 0.86));
       const cAlpha = Math.max(0.15, Math.min(1.0, se.chordOpacity != null ? Number(se.chordOpacity) : 1.0));
       const stepW = 58 * cMul;
       const maxPerRow = Math.max(1, Math.min(score.chordDiagrams.length, Math.floor((virtW - sidePad * 2) / stepW)));
       const shownDiags = score.chordDiagrams.slice(0, maxPerRow);
       const totalDiagW = shownDiags.length * stepW;
       const startDX = Math.max(sidePad, (virtW - totalDiagW) * 0.5) + chordDxHdr;
       const diagRowY = curTop + 10 + (Number(se.chordOffsetY) || 0);
       c.save();
       c.globalAlpha *= cAlpha;
       shownDiags.forEach((dg, dIdx) => {
        drawChordDiagramMini(c, dg, startDX + dIdx * stepW, diagRowY, 0.72 * cMul, pal.ink, pal.inkSub, titleFont);
       });
       c.restore();
       curTop += Math.round(52 * cMul);
      }
     } else if (!isRibbonStrip && topOffsetVirt === 0 && !(state.showCompareSplit && !state.isExporting && state.origZoomMode === 'rowlock') && !isLiveMobileNarrow && state.cameraMode === 'page') {
      const drawTitle = Boolean(elVis.showTitle && score.title);
      const drawSub = Boolean(elVis.showSubtitle && score.subtitle);
      const drawTuning = Boolean(elVis.showTuning);
      const drawTempo = Boolean(elVis.showTempoTime);
      const anyTextHeader = drawTitle || drawSub || drawTuning || drawTempo;
      const shownBpmRaw = Number(score.bpm || 96);
      const shownBpm = Math.abs(shownBpmRaw - Math.round(shownBpmRaw)) < 0.05 ? Math.round(shownBpmRaw) : +(shownBpmRaw.toFixed(1));
      const tempoStr = `♩ = ${shownBpm}  (${score.beatsPerBar || 4}/${score.beatUnit || 4})${score.capo > 0 ? `  ·  Capo ${score.capo}` : ''}`;
      let titleTextW = 140;
      let tempoTextW = 160;
      c.save();
      c.globalAlpha *= titleAlpha;
      if (drawTitle) {
       c.font = `700 ${Math.round(24 * state.titleScale)}px ${titleFont}`;
       titleTextW = Math.max(96, Math.min(virtW * 0.58, scoreMeasureText(c, score.title).width + 28));
       c.fillStyle = pal.ink; c.textAlign = 'center';
       scoreFillText(c, score.title, virtW * 0.5 + titleDx, curTop + 20 + titleDy);
      }
      if (drawSub) {
       c.font = `500 ${Math.round(12 * state.titleScale)}px ${titleFont}`;
       c.fillStyle = pal.inkSub; c.textAlign = 'center';
       scoreFillText(c, score.subtitle, virtW * 0.5 + titleDx, curTop + (drawTitle ? 39 : 18) + titleDy);
      }
      const preset = TUNING_PRESETS[score.tuningKey] || TUNING_PRESETS.standard;
      if (drawTuning) {
       c.font = `500 11.5px ${titleFont}`;
       c.fillStyle = pal.inkSub; c.textAlign = 'left';
       scoreFillText(c, preset.name, sidePad + titleDx, curTop + (drawTitle ? 34 : 14) + titleDy);
      }
      if (drawTempo) {
       c.font = `700 14px ${titleFont}`;
       tempoTextW = Math.max(108, Math.min(280, scoreMeasureText(c, tempoStr).width + 20));
       c.fillStyle = pal.ink; c.textAlign = 'left';
       const tempoY = drawTitle ? 54 : (drawTuning ? 34 : 18);
       scoreFillText(c, tempoStr, sidePad + titleDx, curTop + tempoY + titleDy);
      }
      c.restore();
     if (stageHits) {
      const titleX = virtW * 0.5 - titleTextW * 0.5 + titleDx;
      const tempoYTop = curTop + (drawTitle ? 36 : (drawTuning ? 18 : 2)) + titleDy;
      stageHits.title = { x: titleX * vScale, y: (curTop - 4 + titleDy) * vScale, w: titleTextW * vScale, h: (drawTitle ? (drawSub ? 50 : 34) : 22) * vScale, active: drawTitle };
      stageHits.tempo = { x: (sidePad - 6 + titleDx) * vScale, y: tempoYTop * vScale, w: tempoTextW * vScale, h: 28 * vScale, active: drawTempo };
     }
     let hdrChordsWrapped = false;
     if (hasHeaderChords) {
      const cMul = Math.max(0.65, Math.min(1.5, Number(se.chordScale) || 1.0));
      const cAlpha = Math.max(0.15, Math.min(1.0, se.chordOpacity != null ? Number(se.chordOpacity) : 1.0));
      const cDy = Number(se.chordOffsetY) || 0;
      const stepW = 64 * cMul;
      const maxPerRow = Math.max(1, Math.min(score.chordDiagrams.length, Math.floor((virtW - sidePad * 2) / stepW)));
      const shownDiags = score.chordDiagrams.slice(0, maxPerRow);
      const totalDiagW = shownDiags.length * stepW;
      const mvCur = typeof MotionFxEngine !== 'undefined' && MotionFxEngine.ensureScoreMetronomeVisual ? MotionFxEngine.ensureScoreMetronomeVisual(score) : null;
      const rightReserve = (mvCur && mvCur.mode !== 'off' && mvCur.mode !== 'barline_pulse' && (!mvCur.corner || mvCur.corner === 'top-right')) ? 148 : 0;
      c.font = `700 ${Math.round(24 * state.titleScale)}px ${titleFont}`;
      const titleRightX = drawTitle ? (virtW * 0.5 + scoreMeasureText(c, score.title || '').width * 0.5 + 22) : (sidePad + (drawTuning || drawTempo ? 210 : 0));
      const rightStartDX = virtW - sidePad - rightReserve - totalDiagW;
      hdrChordsWrapped = anyTextHeader && (virtW < 940 || rightStartDX < Math.max(sidePad + (drawTuning || drawTempo ? 200 : 0), titleRightX));
      const startDX = (hdrChordsWrapped ? Math.max(sidePad, (virtW - totalDiagW) * 0.5 + 8 * cMul) : (anyTextHeader ? rightStartDX : Math.max(sidePad, (virtW - totalDiagW) * 0.5))) + chordDxHdr;
      const baseTextH = drawTitle ? 74 : ((drawTuning || drawTempo) ? 46 : 0);
      const diagRowY = (hdrChordsWrapped ? curTop + baseTextH + 4 : curTop + 16) + cDy;
      c.save();
      c.globalAlpha *= cAlpha;
       shownDiags.forEach((dg, dIdx) => {
       drawChordDiagramMini(c, dg, startDX + dIdx * stepW, diagRowY, 0.78 * cMul, pal.ink, pal.inkSub, titleFont);
       });
      c.restore();
      if (stageHits) {
      stageHits.chords = { x: (startDX - 8) * vScale, y: (diagRowY - 16) * vScale, w: (totalDiagW + 16) * vScale, h: (58 * cMul) * vScale, active: true };
      }
      }
     const textReserve = drawTitle ? (drawSub ? 74 : 66) : ((drawTuning && drawTempo) ? 48 : ((drawTuning || drawTempo) ? 32 : 8));
     curTop += hasHeaderChords ? (hdrChordsWrapped ? textReserve + 68 : Math.max(textReserve, 78)) : textReserve;
     } else if (!isRibbonStrip) {
     const shownBpmRaw = Number(score.bpm || 96);
     const shownBpm = Math.abs(shownBpmRaw - Math.round(shownBpmRaw)) < 0.05 ? Math.round(shownBpmRaw) : +(shownBpmRaw.toFixed(1));
     const compactTitle = (elVis.showTitle && (score.caption || score.title)) ? String(score.caption || score.title) : '';
     const compactTempo = elVis.showTempoTime ? `♩=${shownBpm}  (${score.beatsPerBar || 4}/${score.beatUnit || 4})${score.capo > 0 ? ` · Capo ${score.capo}` : ''}` : '';
     if (compactTitle || compactTempo) {
       c.save();
       c.globalAlpha *= titleAlpha;
       c.font = `700 ${Math.round(15 * state.titleScale)}px ${titleFont}`;
       c.fillStyle = pal.ink; c.textAlign = 'left';
      const baseX = sidePad + titleDx;
      const sepStr = '  ·  ';
      const sepW = (compactTitle && compactTempo) ? scoreMeasureText(c, sepStr).width : 0;
      const tW = compactTitle ? scoreMeasureText(c, compactTitle).width : 0;
      const mW = compactTempo ? scoreMeasureText(c, compactTempo).width : 0;
      const fullLine = compactTitle && compactTempo ? `${compactTitle}${sepStr}${compactTempo}` : (compactTitle || compactTempo);
      scoreFillText(c, fullLine, baseX, curTop + 14 + titleDy);
       c.restore();
       if (stageHits) {
       if (compactTitle) {
        stageHits.title = { x: (baseX - 4) * vScale, y: (curTop - 2 + titleDy) * vScale, w: (tW + 10) * vScale, h: 28 * vScale, active: true };
       }
       if (compactTempo) {
        stageHits.tempo = { x: (baseX + tW + sepW - 4) * vScale, y: (curTop - 2 + titleDy) * vScale, w: (mW + 12) * vScale, h: 28 * vScale, active: true };
       }
       }
       curTop += 30;
      } else {
       curTop += 6;
      }
     }
    const fretMin = Boolean(se.fretMinimized);
    const fretScaleMul = Math.max(0.65, Math.min(1.6, Number(se.fretScale) || 1.0));
    const sl = (!score.matteOnly && !isRibbonStrip && score.stageLayers?.customActive && typeof ensureScoreStageLayers === 'function')
     ? ensureScoreStageLayers(score)
     : null;
    const _slExtraKeys = sl
     ? ['game3d', 'standingDual', 'pianoWaterfall', 'drumStage'].filter((k) => Boolean(sl[k]?.on))
     : [];
    const _slShowNotation = sl ? Boolean(sl.notation?.on) : true;
    const _slShowMiniFret = sl ? Boolean(sl.miniFret?.on && !isDrumTrack(score) && !fretMin) : (!score.matteOnly && !isDrumTrack(score) && state.showFretboard && !fretMin && state.cameraMode !== 'standing' && !isRibbonStrip);
    const showFret = _slShowMiniFret && (virtH - curTop > 195);
    const fretH = showFret ? (78 * uScale * fretScaleMul * (sl ? Math.max(0.55, Math.min(1.6, Number(sl.miniFret.scale) || 1)) : 1)) : 0;
    const totalAvailH = Math.max(96, virtH - curTop - fretH - (showFret ? 16 : 12));
    let _slExtraAllocH = 0;
    if (sl && _slExtraKeys.length > 0 && (sl.layout === 'stack' || !_slShowNotation)) {
     const noteW = _slShowNotation ? Math.max(18, Number(sl.notation.heightPct) || 55) : 0;
     const extW = _slExtraKeys.reduce((acc, k) => acc + Math.max(16, Number(sl[k].heightPct) || 40), 0);
     const fracExt = extW / Math.max(1, noteW + extW);
     _slExtraAllocH = _slShowNotation ? Math.round(totalAvailH * Math.min(0.76, fracExt)) : totalAvailH;
    }
    const scoreAreaH = Math.max(88, totalAvailH - _slExtraAllocH - (_slExtraAllocH > 0 && _slShowNotation ? 8 : 0));
     const s5H = 29 * uScale;
    const stackGapMul = Math.max(0.55, Math.min(2.2, Number(se.staffStackGap) || 1.0));
    const midG = 32 * uScale * stackGapMul;
     const tbH = 50 * uScale;
    const hasInlineChordDiag = Boolean(state.showAnnotations && state.showChordDiagrams && score.measures.some((m) => Boolean(m.chord)));
    const chordTopPad = (hasInlineChordDiag ? 58 : (state.showAnnotations && score.measures.some((m) => Boolean(m.chord)) ? 32 : 16)) * uScale;
    const flowModeGp = (score.motionConfig && score.motionConfig.flowMode) || 'cursor';
    const phStyleGp = (score.motionConfig && score.motionConfig.playheadStyle) || 'line';
    const useConveyorGp = (state.cameraMode === 'ribbon' || state.cameraMode === 'dof' || flowModeGp === 'conveyor');
     const hasCoupledVocalTrack = score.measures.some(m => m.vocalEvents && m.vocalEvents.length > 0);
     const isGrandPianoJianpu = score.notationKind === 'jianpu_grand' || score.measures.some(m => m.lhEvents && m.lhEvents.length > 0);
     const coupledJpExtra = 46 * uScale;
     const ensembleHeight=isWrittenEnsemble(score) ? score.tracks.reduce((h,t)=>h+writtenLaneHeight(t,s5H,midG,tbH,uScale)+36*uScale,-36*uScale) : 0;
     const fitTracks=ensembleHeight ? Math.min(1,Math.max(30,scoreAreaH-chordTopPad-34)/ensembleHeight) : 1;
     const singleSysH = ensembleHeight*fitTracks || (state.staffMode === 'both'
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
     if (sl && !_slShowNotation && _slExtraKeys.length > 0) {
      // Pure stacked/pip secondary stage layers rendered below
     } else if (state.cameraMode === 'standing' && !sl) {
      drawStandingChordGridStage(c, score, barIdx, beatInBar, Math.max(0, timeSec), virtW, curTop, scoreAreaH, pal, uScale, virtW < 460);
    } else if ((state.cameraMode === 'page' || state.cameraMode === 'wipe') && !useConveyorGp) {
      let cleanRows = [];
      const segMode = score.motionConfig?.segmentMode || 'auto';
      if (segMode === '1bar' || (segMode === 'auto' && state.barsPerRowMode === '1bar')) {
       cleanRows = score.measures.map(m => [m]);
      } else if (segMode === '2bar' || (segMode === 'auto' && state.barsPerRowMode === '2bar')) {
       for (let k = 0; k < score.measures.length; k += 2) {
        cleanRows.push(score.measures.slice(k, k + 2));
       }
      } else if (segMode === '4bar') {
       for (let k = 0; k < score.measures.length; k += 4) {
        cleanRows.push(score.measures.slice(k, k + 4));
       }
      } else if (segMode === 'custom_phrase' && Array.isArray(score.motionConfig?.customBreaks) && score.motionConfig.customBreaks.length) {
       const brks = [...new Set([1, ...score.motionConfig.customBreaks.map(n => Math.max(1, Math.min(score.measures.length, Math.round(Number(n) || 1))))])].sort((a, b) => a - b);
       for (let bi = 0; bi < brks.length; bi++) {
        const startI = brks[bi] - 1;
        const endI = bi + 1 < brks.length ? brks[bi + 1] - 1 : score.measures.length;
        if (endI > startI) cleanRows.push(score.measures.slice(startI, endI));
       }
      } else if (aspect <= 0.90 || (ensembleHeight && segMode==='auto')) {
       for (let k = 0; k < score.measures.length;) {
        const pair=score.measures.slice(k,k+2);
        const hasWideLabel=pair.some(m=>m.events.some(e=>e.notes?.some(n=>n.harmonicFret)));
        const row=hasWideLabel?pair.slice(0,1):pair;cleanRows.push(row);k+=row.length;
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
      const isSingleRowLocked = segMode === '1bar' || segMode === '2bar' || segMode === '4bar' || segMode === 'custom_phrase' || (segMode === 'auto' && state.barsPerRowMode === '1bar') || topOffsetVirt > 0 || (state.showCompareSplit && !state.isExporting && state.origZoomMode === 'rowlock') || (isLiveMobileNarrow && aspect > 0.95);
     const parallelActive = isParallelSplitActive(score);
     const vsCfg = parallelActive ? ensureVoiceSplitConfig(score) : null;
     const laneCtxA = parallelActive ? resolveSplitLaneContext(score, vsCfg.laneA, 0) : null;
     const laneCtxB = parallelActive ? resolveSplitLaneContext(score, vsCfg.laneB, 1) : null;
     const balA = vsCfg ? (0.76 + (vsCfg.balancePct - 35) / 30 * 0.34) * vsCfg.laneA.scale : 1;
     const balB = vsCfg ? (1.10 - (vsCfg.balancePct - 35) / 30 * 0.34) * vsCfg.laneB.scale : 1;
     const isDualVoiceStack = parallelActive && vsCfg.layout === 'dual_row';
     const drumHeight = (!ensembleHeight && !parallelActive && score.showDrums && !score.onlyDrums) ? (s5H + 40 * uScale) : 0;
     const laneEstHA = isDualVoiceStack ? computeStaffModeHeight(laneCtxA.effStaffMode, s5H * 0.84 * balA, midG * 0.72 * balA, tbH * 0.84 * balA, uScale * 0.84 * balA, hasCoupledVocalTrack, isGrandPianoJianpu) : singleSysH;
     const laneEstHB = isDualVoiceStack ? computeStaffModeHeight(laneCtxB.effStaffMode, s5H * 0.84 * balB, midG * 0.72 * balB, tbH * 0.84 * balB, uScale * 0.84 * balB, hasCoupledVocalTrack, isGrandPianoJianpu) : 0;
     const effSingleSysH = (isDualVoiceStack ? (laneEstHA + laneEstHB + 26 * uScale * vsCfg.gapScale) : singleSysH) + drumHeight;
     const rowPitchEst = effSingleSysH + Math.max(54 * uScale, chordTopPad + 22 * uScale);
      const maxRowsCap = segMode === 'page' ? 4 : (aspect <= 0.90 ? 3 : 2);
      const maxRowsFit = (isSingleRowLocked && segMode !== 'page') ? 1 : Math.min(maxRowsCap, Math.max(1, Math.floor((scoreAreaH + 22 * uScale) / rowPitchEst)));
      const visibleRows = [];
      if (maxRowsFit === 1) {
       visibleRows.push(activeRowIdx);
      } else {
       const maxStart = Math.max(0, cleanRows.length - maxRowsFit);
       const startR = Math.min(maxStart, activeRowIdx);
       for (let k = 0; k < Math.min(maxRowsFit, cleanRows.length); k++) visibleRows.push(startR + k);
      }
     const rowSpacing = effSingleSysH + Math.max(56 * uScale, chordTopPad + 24 * uScale);
     const startY = curTop + Math.max(chordTopPad + 8, (scoreAreaH - Math.min(cleanRows.length, maxRowsFit) * rowSpacing + chordTopPad) * 0.36);
      visibleRows.forEach((rIdx, slot) => {
       if (rIdx < 0 || rIdx >= cleanRows.length) return;
       const rowMeasures = cleanRows[rIdx];
      const rowOff = (se.rowOffsets && se.rowOffsets[rIdx]) ? se.rowOffsets[rIdx] : { dx: 0, dy: 0 };
      const ry = startY + slot * rowSpacing + (Number(rowOff.dy) || 0);
       const fullRowW = virtW - sidePad * 2;
       const usedRowW = (state.barsPerRowMode !== '1bar' && rowMeasures.length === 1 && cleanRows[0].length >= 3) ? fullRowW * 0.42 : fullRowW;
       const rowGiantMul = ensembleHeight ? fitTracks : state.barsPerRowMode === '1bar' ? Math.min(1.85, Math.max(1.22, scoreAreaH / Math.max(90, singleSysH * 1.55))) : 1.0;
       const weights = rowMeasures.map(m => Math.max(4, m.events.length));
       const wSum = weights.reduce((a, b) => a + b, 0);
      let curX = sidePad + (Number(rowOff.dx) || 0);
      if (stageHits) {
       stageHits.rows.push({ rowIdx: rIdx, x: curX * vScale, y: (ry - chordTopPad * 0.65) * vScale, w: usedRowW * vScale, h: (effSingleSysH + chordTopPad * 0.8) * vScale });
      }
       const gapMul = vsCfg ? vsCfg.gapScale : Math.max(0.55, Math.min(1.8, state.multiVoiceGapScale || 1.0));
       const splitFrac = vsCfg ? (vsCfg.splitPct / 100) : Math.max(0.35, Math.min(0.65, (state.multiVoiceSplitPct || 50) / 100));
       rowMeasures.forEach((m, mInRow) => {
        const mw = (weights[mInRow] / wSum) * usedRowW;
        const isCur = m.bar === activeM.bar;
        const mNum = Number(m.bar) || (mInRow + 1);
        const curNum = Number(activeM.bar) || (barIdx + 1);
        const isPlayedBar = !isCountIn && mNum < curNum;
        const isNextBar = !isCountIn && mNum === curNum + 1;
        const mcFx = score.motionConfig || {};
        const beatFracFx = Math.max(0, beatInBar - Math.floor(beatInBar));
        const isDownbeatFx = Math.floor(beatInBar) === 0;
        const redMotion = typeof reducedScoreMotion !== 'undefined' && reducedScoreMotion?.matches;
       const singleBarZoom = Math.max(0.70, Math.min(2.1, Number(se.barZoomMap && se.barZoomMap[m.bar]) || 1.0));
       const beatBounceMul = (isCur && flowModeGp === 'beat_bounce') ? (1 + 0.045 * Math.exp(-beatFracFx * 6.5)) : 1.0;
        const breathMul = (isCur && mcFx.downbeatBreath && isDownbeatFx && !redMotion) ? (1 + 0.018 * Math.exp(-beatFracFx * 9.0)) : 1.0;
       const effU = uScale * rowGiantMul;
       const barScaleEff = singleBarZoom * beatBounceMul * breathMul;
       c.save();
       if (sl && sl.notation) {
        c.globalAlpha *= Math.max(0.15, Math.min(1, Number(sl.notation.opacity ?? 1)));
        if (sl.notation.offsetY) c.translate(0, Number(sl.notation.offsetY) || 0);
       }
       if (Math.abs(barScaleEff - 1) > 0.004) {
        const bCx = curX + mw * 0.5;
        const bCy = ry + effSingleSysH * 0.5;
        c.translate(bCx, bCy);
        c.scale(barScaleEff, barScaleEff);
        c.translate(-bCx, -bCy);
       }
        if (!isCur && (flowModeGp === 'cinematic_dof' || flowModeGp === 'dof_sweep')) {
         c.globalAlpha *= 0.80;
       } else if (!isCur && flowModeGp === 'spotlight') {
        c.globalAlpha *= 0.42;
       }
        if (isPlayedBar && mcFx.playedFade) {
         c.globalAlpha *= 0.46;
        }
        if (isNextBar && mcFx.nextBarPrelight && barProg > 0.55) {
         const preT = Math.min(1, (barProg - 0.55) / 0.45);
         c.save();
         c.fillStyle = hexToRgbaStr(pal.accent || '#0071E3', 0.09 * preT);
         c.strokeStyle = hexToRgbaStr(pal.accent || '#0071E3', 0.36 * preT);
         c.lineWidth = 1.4 * uScale;
         c.beginPath();
         if (c.roundRect) c.roundRect(curX + 1, ry - 10 * uScale, mw - 2, effSingleSysH + 20 * uScale, 6 * uScale);
         else c.rect(curX + 1, ry - 10 * uScale, mw - 2, effSingleSysH + 20 * uScale);
         c.fill();
         c.stroke();
         c.restore();
        }
        if (parallelActive && vsCfg.layout === 'dual_row') {
         const mV1 = { ...m, sourceMeasure: m, projectedTrack: laneCtxA.isDrumLane ? 'drums' : 'pitched', events: resolveSplitLaneEvents(score, m, vsCfg.laneA.source) };
         const mV2 = { ...m, sourceMeasure: m, projectedTrack: laneCtxB.isDrumLane ? 'drums' : 'pitched', chord: '', sectionLabel: '', events: resolveSplitLaneEvents(score, m, vsCfg.laneB.source) };
         const uA = effU * 0.84 * balA;
         const uB = effU * 0.84 * balB;
         const savedMode = state.staffMode;
         let geom1, geom2;
         const ry2BaseGap = 24 * effU * 0.84 * gapMul;
         try {
          state.staffMode = laneCtxA.effStaffMode;
          c.save();
          if (vsCfg.laneA.muted) c.globalAlpha *= 0.42;
          geom1 = drawStandardMeasureEngraving(c, laneCtxA.laneScore, mV1, curX, ry, mw, s5H * 0.84 * balA, midG * 0.72 * balA, tbH * 0.84 * balA, pal, beatInBar, isCur, uA, mInRow === 0);
          c.restore();
          state.staffMode = laneCtxB.effStaffMode;
          const ry2 = geom1.sysBot + ry2BaseGap;
          c.save();
          if (vsCfg.laneB.muted) c.globalAlpha *= 0.42;
          geom2 = drawStandardMeasureEngraving(c, laneCtxB.laneScore, mV2, curX, ry2, mw, s5H * 0.84 * balB, midG * 0.72 * balB, tbH * 0.84 * balB, pal, beatInBar, isCur, uB, mInRow === 0);
          c.restore();
         } finally {
          state.staffMode = savedMode;
         }
         const ry2Draw = geom1.sysBot + ry2BaseGap;
         if (mInRow === 0) {
          const lblU = effU * 0.84;
          c.save();
          c.strokeStyle = pal.accent; c.lineWidth = 2.1 * lblU;
          c.beginPath();
          c.moveTo(curX + 3 * lblU, ry - 4 * lblU); c.lineTo(curX - 5 * lblU, ry - 4 * lblU);
          c.lineTo(curX - 5 * lblU, geom2.sysBot + 4 * lblU); c.lineTo(curX + 3 * lblU, geom2.sysBot + 4 * lblU);
          c.stroke();
          c.font = `700 ${Math.max(8, Math.round(9 * lblU))}px Inter, "OpenScoreFlow CJK", sans-serif`;
          c.fillStyle = pal.accent; c.textAlign = 'right'; c.textBaseline = 'top';
          scoreFillText(c, laneCtxA.shortLabel.slice(0, 4), curX - 7 * lblU, ry + 2 * lblU);
          c.fillStyle = vsCfg.laneB.muted ? pal.inkSub : '#0D9488';
          scoreFillText(c, laneCtxB.shortLabel.slice(0, 4), curX - 7 * lblU, ry2Draw + 2 * lblU);
          c.restore();
         }
         if (stageHits) {
          stageHits.bars.push({ bar: m.bar, rowIdx: rIdx, x: curX * vScale, y: (ry - 14 * uScale) * vScale, w: mw * vScale, h: (geom2.sysBot - ry + 24 * uScale) * vScale });
         }
         if (isCur) {
          const pxDual = curX + geom1.clefPad + barProg * geom1.usableW;
          gpActiveBarGeom = { barLeft: curX * vScale, barRight: (curX + mw) * vScale, my0: ry * vScale, my1: geom2.sysBot * vScale, playheadX: pxDual * vScale };
          if (!isCountIn && phStyleGp !== 'hidden' && (!state._activeOverlayFlags || state._activeOverlayFlags.playhead)) {
           const px = pxDual;
           c.save();
           c.strokeStyle = pal.accent; c.lineWidth = 2.5 * uScale;
           c.beginPath(); c.moveTo(px, ry - 9 * uScale); c.lineTo(px, geom2.sysBot + 9 * uScale); c.stroke();
           c.beginPath(); c.arc(px, ry - 9 * uScale, 3.4 * uScale, 0, Math.PI * 2);
           c.fillStyle = pal.accent; c.fill();
           c.restore();
          }
         }
        } else if (parallelActive && vsCfg.layout === 'side_by_side') {
         const gapX = 10 * effU * gapMul;
         const wLeft = (mw - gapX) * splitFrac;
         const wRight = mw - gapX - wLeft;
         const mV1 = { ...m, sourceMeasure: m, projectedTrack: laneCtxA.isDrumLane ? 'drums' : 'pitched', sectionLabel: mInRow === 0 ? laneCtxA.shortLabel : (m.sectionLabel || ''), events: resolveSplitLaneEvents(score, m, vsCfg.laneA.source) };
         const mV2 = { ...m, sourceMeasure: m, projectedTrack: laneCtxB.isDrumLane ? 'drums' : 'pitched', chord: '', sectionLabel: mInRow === 0 ? laneCtxB.shortLabel : '', events: resolveSplitLaneEvents(score, m, vsCfg.laneB.source) };
         const scA = vsCfg.laneA.scale, scB = vsCfg.laneB.scale;
         const savedMode = state.staffMode;
         let gL, gR;
         try {
          state.staffMode = laneCtxA.effStaffMode;
          c.save(); if (vsCfg.laneA.muted) c.globalAlpha *= 0.42;
          gL = drawStandardMeasureEngraving(c, laneCtxA.laneScore, mV1, curX, ry, wLeft, s5H * rowGiantMul * scA, midG * rowGiantMul * scA, tbH * rowGiantMul * scA, pal, beatInBar, isCur, effU * 0.92 * scA, mInRow === 0);
          c.restore();
          state.staffMode = laneCtxB.effStaffMode;
          c.save(); if (vsCfg.laneB.muted) c.globalAlpha *= 0.42;
          gR = drawStandardMeasureEngraving(c, laneCtxB.laneScore, mV2, curX + wLeft + gapX, ry, wRight, s5H * rowGiantMul * scB, midG * rowGiantMul * scB, tbH * rowGiantMul * scB, pal, beatInBar, isCur, effU * 0.92 * scB, mInRow === 0);
          c.restore();
         } finally {
          state.staffMode = savedMode;
         }
         const botMax = Math.max(gL.sysBot, gR.sysBot);
         if (stageHits) {
          stageHits.bars.push({ bar: m.bar, rowIdx: rIdx, x: curX * vScale, y: (ry - 14 * uScale) * vScale, w: mw * vScale, h: (botMax - ry + 24 * uScale) * vScale });
         }
         if (isCur) {
          const pxSideL = curX + gL.clefPad + barProg * gL.usableW;
          gpActiveBarGeom = { barLeft: curX * vScale, barRight: (curX + mw) * vScale, my0: ry * vScale, my1: botMax * vScale, playheadX: pxSideL * vScale };
          if (!isCountIn && phStyleGp !== 'hidden' && (!state._activeOverlayFlags || state._activeOverlayFlags.playhead)) {
           const pxL = pxSideL;
           const pxR = curX + wLeft + gapX + gR.clefPad + barProg * gR.usableW;
           c.strokeStyle = pal.accent; c.lineWidth = 2.1 * uScale;
           c.beginPath(); c.moveTo(pxL, ry - 8 * uScale); c.lineTo(pxL, gL.sysBot + 8 * uScale); c.stroke();
           c.beginPath(); c.moveTo(pxR, ry - 8 * uScale); c.lineTo(pxR, gR.sysBot + 8 * uScale); c.stroke();
          }
         }
        } else {
         const geom = drawStandardMeasureEngraving(c, score, m, curX, ry, mw, s5H * rowGiantMul, midG * rowGiantMul, tbH * rowGiantMul, pal, beatInBar, isCur, effU, mInRow === 0);
        if (stageHits) {
         stageHits.bars.push({ bar: m.bar, rowIdx: rIdx, x: curX * vScale, y: (ry - 16 * uScale) * vScale, w: mw * vScale, h: (geom.sysBot - ry + 28 * uScale) * vScale });
        }
        if (isCur) {
          const px = curX + geom.clefPad + barProg * geom.usableW;
         gpActiveBarGeom = { barLeft: curX * vScale, barRight: (curX + mw) * vScale, my0: ry * vScale, my1: geom.sysBot * vScale, playheadX: px * vScale };
         if (!isCountIn && mcFx.barlineSweep && isDownbeatFx && beatFracFx < 0.34) {
          const swT = beatFracFx / 0.34;
          const swW = Math.max(18 * uScale, mw * 0.24);
          const swX = curX + swT * Math.min(mw * 0.55, swW * 2.2);
          const swAlpha = (1 - swT) * 0.42;
          const sg = c.createLinearGradient(swX - swW, 0, swX + swW * 0.3, 0);
          sg.addColorStop(0, 'rgba(0,0,0,0)');
          sg.addColorStop(0.7, hexToRgbaStr(pal.accent || '#0071E3', swAlpha));
          sg.addColorStop(1, 'rgba(0,0,0,0)');
          c.save();
          c.fillStyle = sg;
          c.fillRect(curX, ry - 12 * uScale, mw, geom.sysBot - ry + 24 * uScale);
          c.restore();
         }
         if (!isCountIn && mcFx.playedFade && px > curX + 4) {
          c.save();
          c.fillStyle = pal.bg ? hexToRgbaStr(pal.bg, 0.34) : 'rgba(255,255,255,0.12)';
          c.fillRect(curX, ry - 8 * uScale, Math.max(0, px - curX - 2), geom.sysBot - ry + 16 * uScale);
          c.restore();
         }
         if (!isCountIn && (!state._activeOverlayFlags || state._activeOverlayFlags.playhead)) {
          if (flowModeGp === 'sweep_fade' || flowModeGp === 'dof_sweep') {
           c.save();
           c.fillStyle = pal.bg ? hexToRgbaStr(pal.bg, 0.52) : 'rgba(255,255,255,0.22)';
           c.fillRect(curX, ry - 12 * uScale, Math.max(0, px - curX), geom.sysBot - ry + 24 * uScale);
           c.restore();
          } else if (flowModeGp === 'karaoke_tint') {
           c.save();
           c.fillStyle = hexToRgbaStr(pal.accent || '#0071E3', 0.16);
           c.fillRect(curX, ry - 10 * uScale, Math.max(0, px - curX), geom.sysBot - ry + 20 * uScale);
           c.restore();
          }
          if (phStyleGp !== 'hidden') {
           c.save();
           if (phStyleGp === 'glow_beam') {
            const bg = c.createLinearGradient(px - 14 * uScale, 0, px + 14 * uScale, 0);
            bg.addColorStop(0, 'rgba(0,0,0,0)');
            bg.addColorStop(0.5, hexToRgbaStr(pal.accent || '#0071E3', 0.45));
            bg.addColorStop(1, 'rgba(0,0,0,0)');
            c.fillStyle = bg;
            c.fillRect(px - 14 * uScale, ry - 14 * uScale, 28 * uScale, geom.sysBot - ry + 28 * uScale);
            c.strokeStyle = pal.accent; c.lineWidth = 2.8 * uScale;
            c.beginPath(); c.moveTo(px, ry - 12 * uScale); c.lineTo(px, geom.sysBot + 12 * uScale); c.stroke();
           } else if (phStyleGp === 'highlight_band') {
            c.fillStyle = hexToRgbaStr(pal.accent || '#0071E3', 0.22);
            c.fillRect(px - 8 * uScale, ry - 10 * uScale, 16 * uScale, geom.sysBot - ry + 20 * uScale);
           } else if (phStyleGp === 'top_caret') {
            c.fillStyle = pal.accent;
            c.beginPath();
            c.moveTo(px, ry - 4 * uScale);
            c.lineTo(px - 7 * uScale, ry - 16 * uScale);
            c.lineTo(px + 7 * uScale, ry - 16 * uScale);
            c.closePath();
            c.fill();
           } else if (phStyleGp === 'bottom_bar') {
            c.fillStyle = hexToRgbaStr(pal.accent || '#0071E3', 0.85);
            c.fillRect(curX, geom.sysBot + 8 * uScale, Math.max(4, px - curX), 4.5 * uScale);
           } else {
            c.strokeStyle = pal.accent;
            c.lineWidth = 2.4 * uScale;
            c.beginPath(); c.moveTo(px, ry - 10 * uScale); c.lineTo(px, geom.sysBot + 10 * uScale); c.stroke();
            c.beginPath(); c.arc(px, ry - 10 * uScale, 3.8 * uScale, 0, Math.PI * 2);
            c.fillStyle = pal.accent; c.fill();
           }
           c.restore();
          }
         }
         }
        }
       c.restore();
        curX += mw;
       });
      });
     } else {
      const barW = 360 * uScale;
      const anchorRatio = Math.max(0.04, Math.min(0.60, Number(score.motionConfig?.conveyorAnchorX ?? 0.08)));
      const anchorX = sidePad + (virtW - sidePad * 2) * anchorRatio;
      const ribTopPad = isRibbonStrip ? Math.min(chordTopPad, 22 * uScale) : chordTopPad;
      const parallelScroll = isParallelSplitActive(score);
      const vsSc = parallelScroll ? ensureVoiceSplitConfig(score) : null;
      const scCtxA = parallelScroll ? resolveSplitLaneContext(score, vsSc.laneA, 0) : null;
      const scCtxB = parallelScroll ? resolveSplitLaneContext(score, vsSc.laneB, 1) : null;
      const scBalA = vsSc ? (0.76 + (vsSc.balancePct - 35) / 30 * 0.34) * vsSc.laneA.scale : 1;
      const scBalB = vsSc ? (1.10 - (vsSc.balancePct - 35) / 30 * 0.34) * vsSc.laneB.scale : 1;
      const scrollSysH = parallelScroll
        ? (computeStaffModeHeight(scCtxA.effStaffMode, s5H * 0.8 * scBalA, midG * 0.68 * scBalA, tbH * 0.8 * scBalA, uScale * 0.8 * scBalA, hasCoupledVocalTrack, isGrandPianoJianpu)
           + computeStaffModeHeight(scCtxB.effStaffMode, s5H * 0.8 * scBalB, midG * 0.68 * scBalB, tbH * 0.8 * scBalB, uScale * 0.8 * scBalB, hasCoupledVocalTrack, isGrandPianoJianpu)
           + 22 * uScale * vsSc.gapScale)
        : singleSysH;
      const maxRy = Math.max(curTop + 6, virtH - scrollSysH - 10);
      const ry = Math.min(maxRy, curTop + Math.max(ribTopPad, (scoreAreaH - scrollSysH) * 0.45));
      const streamOff = (barIdx + barProg) * barW;
      c.save();
     c.beginPath(); c.rect(0, curTop - 10, virtW, scoreAreaH + 26); c.clip();
      score.measures.forEach((m, idx) => {
       const mx = anchorX + idx * barW - streamOff;
       if (mx + barW < -80 || mx > virtW + 80) return;
       c.save();
      if (state.cameraMode === 'dof' || flowModeGp === 'cinematic_dof' || flowModeGp === 'dof_sweep') {
        const dist = Math.abs((idx + 0.5) - (barIdx + barProg));
         if (dist > 0.55) c.globalAlpha = Math.max(0.62, 1 - dist * 0.20);
       }
      if (parallelScroll) {
       const mA = { ...m, sourceMeasure: m, projectedTrack: scCtxA.isDrumLane ? 'drums' : 'pitched', events: resolveSplitLaneEvents(score, m, vsSc.laneA.source) };
       const mB = { ...m, sourceMeasure: m, projectedTrack: scCtxB.isDrumLane ? 'drums' : 'pitched', chord: '', sectionLabel: '', events: resolveSplitLaneEvents(score, m, vsSc.laneB.source) };
       const savedM = state.staffMode;
       let g1, g2;
       const gapY = 20 * uScale * 0.8 * vsSc.gapScale;
       try {
        state.staffMode = scCtxA.effStaffMode;
        c.save(); if (vsSc.laneA.muted) c.globalAlpha *= 0.42;
        g1 = drawStandardMeasureEngraving(c, scCtxA.laneScore, mA, mx, ry, barW, s5H * 0.8 * scBalA, midG * 0.68 * scBalA, tbH * 0.8 * scBalA, pal, beatInBar, idx === barIdx, uScale * 0.8 * scBalA, idx === 0);
        c.restore();
        state.staffMode = scCtxB.effStaffMode;
        c.save(); if (vsSc.laneB.muted) c.globalAlpha *= 0.42;
        g2 = drawStandardMeasureEngraving(c, scCtxB.laneScore, mB, mx, g1.sysBot + gapY, barW, s5H * 0.8 * scBalB, midG * 0.68 * scBalB, tbH * 0.8 * scBalB, pal, beatInBar, idx === barIdx, uScale * 0.8 * scBalB, idx === 0);
        c.restore();
       } finally {
        state.staffMode = savedM;
       }
       if (idx === barIdx) {
        gpActiveBarGeom = { barLeft: mx * vScale, barRight: (mx + barW) * vScale, my0: ry * vScale, my1: g2.sysBot * vScale, playheadX: anchorX * vScale };
       }
      } else {
       const geomS = drawStandardMeasureEngraving(c, score, m, mx, ry, barW, s5H*fitTracks, midG*fitTracks, tbH*fitTracks, pal, beatInBar, idx === barIdx, uScale*fitTracks, idx === 0);
       if (idx === barIdx) {
        gpActiveBarGeom = { barLeft: mx * vScale, barRight: (mx + barW) * vScale, my0: ry * vScale, my1: geomS.sysBot * vScale, playheadX: anchorX * vScale };
       }
      }
       c.restore();
      });
     if (phStyleGp !== 'hidden' && (!state._activeOverlayFlags || state._activeOverlayFlags.playhead)) {
       c.strokeStyle = pal.accent; c.lineWidth = 2.6 * uScale;
       c.beginPath(); c.moveTo(anchorX, ry - 12 * uScale); c.lineTo(anchorX, ry + scrollSysH + 12 * uScale); c.stroke();
      }
      c.restore();
     }
     // v29.5.0 Multi-layer Overlay Stage (stack or pip): game3d / standingDual / pianoWaterfall / drumStage
     if (sl && _slExtraKeys.length > 0) {
      const pureAlphaLayer = Boolean(pal.brush || state.standingPureAlpha) || (!pal.bg && (state.theme === 'alpha-light' || state.theme === 'alpha-ink'));
      const isDarkStage = state.theme === 'screen-black' || state.theme === 'alpha-light';
      const drawOneExtraLayer = (lKey, lx, ly, lw, lh, cfgL) => {
       if (lw < 40 || lh < 40) return;
       const lAlpha = Math.max(0.15, Math.min(1, Number(cfgL.opacity ?? 1)));
       const lScale = Math.max(0.6, Math.min(1.5, Number(cfgL.scale ?? 1)));
       const lOffY = Number(cfgL.offsetY) || 0;
       c.save();
       c.globalAlpha *= lAlpha;
       if (lOffY) c.translate(0, lOffY);
       if (!pal.brush && sl.layout === 'pip' && _slShowNotation) {
        c.fillStyle = isDarkStage ? 'rgba(12,16,24,0.72)' : 'rgba(255,255,255,0.82)';
        c.strokeStyle = isDarkStage ? 'rgba(255,255,255,0.20)' : 'rgba(15,23,42,0.14)';
        c.lineWidth = 1.2;
        c.beginPath();
        if (c.roundRect) c.roundRect(lx, ly, lw, lh, 12 * uScale);
        else c.rect(lx, ly, lw, lh);
        c.fill();
        c.stroke();
       }
       c.beginPath();
       c.rect(lx, ly, lw, lh);
       c.clip();
       if (lKey === 'game3d' && typeof drawGuitarGame3DStage === 'function') {
        drawGuitarGame3DStage(c, score, barIdx, beatInBar, Math.max(0, timeSec), lx, ly, lw, lh, pal, uScale * lScale, { isDarkBg: isDarkStage });
       } else if (lKey === 'drumStage' && typeof drawStandingDrumPadCard === 'function') {
        const dvMode = (typeof ensureScoreDrumVisual === 'function' ? ensureScoreDrumVisual(score).mode : 'drum_hybrid') || 'drum_hybrid';
        drawStandingDrumPadCard(c, score, activeM, barIdx, lx, ly, lw, lh, true, beatInBar, Math.max(0, timeSec), pal, uScale * lScale, pureAlphaLayer, dvMode);
       } else if (lKey === 'pianoWaterfall' && typeof drawPianoKeyboardAndTracking === 'function') {
        drawPianoKeyboardAndTracking(c, score, 'piano_waterfall', barIdx, beatInBar, Math.max(0, timeSec), lx, ly, lw, lh, pal, uScale * lScale, pureAlphaLayer);
       } else if (lKey === 'standingDual') {
        const prevStandingMode = state.standingInstrumentMode;
        try {
         state.standingInstrumentMode = 'guitar_grid';
         c.translate(lx, 0);
         const hitStart = mainCanvas._hitEvents?.length || 0;
         drawStandingChordGridStage(c, score, barIdx, beatInBar, Math.max(0, timeSec), lw, ly, lh, pal, uScale * lScale);
         for (let i = hitStart; i < mainCanvas._hitEvents?.length; i++) {
          const hit = mainCanvas._hitEvents[i];
          hit.x0 += lx * vScale; hit.x1 += lx * vScale;
          hit.y0 += lOffY * vScale; hit.y1 += lOffY * vScale;
         }
        } finally {
         state.standingInstrumentMode = prevStandingMode;
        }
       }
       c.restore();
      };
      if (sl.layout === 'pip' && _slShowNotation) {
       const count = _slExtraKeys.length;
       const pipGap = 10 * uScale;
       const pipW = Math.min(virtW * 0.46, (virtW - sidePad * 2 - pipGap * (count - 1)) / count);
       const startX = virtW - sidePad - (pipW * count + pipGap * (count - 1));
       _slExtraKeys.forEach((lk, i) => {
        const cfgL = sl[lk];
        const pipH = Math.max(96, Math.min(totalAvailH * 0.65, totalAvailH * ((Number(cfgL.heightPct) || 40) / 100)));
        const px = startX + i * (pipW + pipGap);
        const py = curTop + totalAvailH - pipH - 6 * uScale;
        drawOneExtraLayer(lk, px, py, pipW, pipH, cfgL);
       });
      } else {
       const extWeightSum = _slExtraKeys.reduce((acc, k) => acc + Math.max(16, Number(sl[k].heightPct) || 40), 0);
       const baseTop = _slShowNotation ? (curTop + scoreAreaH + 8) : curTop;
       const bandGap = 8;
       const usableExtH = Math.max(80, _slExtraAllocH - bandGap * (_slExtraKeys.length - 1));
       let cursorY = baseTop;
       _slExtraKeys.forEach((lk) => {
        const cfgL = sl[lk];
        const bh = Math.max(64, usableExtH * (Math.max(16, Number(cfgL.heightPct) || 40) / Math.max(1, extWeightSum)));
        drawOneExtraLayer(lk, sidePad * 0.35, cursorY, virtW - sidePad * 0.7, bh, cfgL);
        cursorY += bh + bandGap;
       });
      }
     }
     if (showFret) {
     const fretAlpha = Math.max(0.15, Math.min(1.0, (sl ? Number(sl.miniFret.opacity ?? 1) : (se.fretOpacity != null ? Number(se.fretOpacity) : 1.0))));
     const fretOffY = sl ? (Number(sl.miniFret.offsetY) || 0) : 0;
     c.save();
     c.globalAlpha *= fretAlpha;
      renderMiniFretboard(c, sidePad, virtH - fretH - 10 + fretOffY, virtW - sidePad * 2, fretH, activeM, beatInBar, score, pal);
     c.restore();
     if (stageHits) {
     stageHits.fretboard = { x: sidePad * vScale, y: (virtH - fretH - 10 + fretOffY) * vScale, w: (virtW - sidePad * 2) * vScale, h: fretH * vScale, active: true };
     }
    } else if (stageHits && !isDrumTrack(score)) {
    stageHits.fretboard = { x: sidePad * vScale, y: (virtH - 72) * vScale, w: (virtW - sidePad * 2) * vScale, h: 60 * vScale, active: false };
    }
    if (stageHits) {
     if (!stageHits.chords) {
     stageHits.chords = { x: (virtW - sidePad - 310) * vScale, y: (topOffsetVirt + 22) * vScale, w: 155 * vScale, h: 52 * vScale, active: false };
     }
    stageHits.metronome = { x: (realW - 146), y: 10, w: 132, h: 72, active: false };
     mainCanvas._stageHitBoxes = stageHits;
     }
     if (isCountIn) {
      c.fillStyle = 'rgba(29,29,31,0.88)';
      c.beginPath();
      c.roundRect ? c.roundRect(virtW * 0.5 - 75, topOffsetVirt + 14, 150, 34, 999) : c.rect(virtW * 0.5 - 75, topOffsetVirt + 14, 150, 34);
      c.fill();
      c.font = '700 13px Inter, sans-serif'; c.fillStyle = '#FFFFFF';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      scoreFillText(c, `预备拍 ${countInBeat} / ${score.beatsPerBar}`, virtW * 0.5, topOffsetVirt + 31);
     }
     } finally {
      c.restore();
     }
    let metroDrawInfo = null;
     if (!state._suppressInnerMetronome && typeof MotionFxEngine !== 'undefined' && MotionFxEngine && typeof MotionFxEngine.drawGraphicalMetronomeOverlay === 'function') {
     metroDrawInfo = MotionFxEngine.drawGraphicalMetronomeOverlay(c, realW, realH, score, barIdx, beatInBar, isCountIn, {
      brush: pal.brush,
      accentHex: pal.accent,
      isDarkBg: state.theme === 'screen-black' || state.theme === 'alpha-light',
      barGeom: gpActiveBarGeom
      });
     }
    if (stageHits && metroDrawInfo && metroDrawInfo.cornerRect) {
     stageHits.metronome = metroDrawInfo.cornerRect;
    }
    if (cnv === mainCanvas && !state.isExporting && stageHits) {
     drawActiveStageElementOutline(c, realW, realH, stageHits);
    }
     return { barIdx, beatInBar, isCountIn, activeMeasure: activeM };
    }
