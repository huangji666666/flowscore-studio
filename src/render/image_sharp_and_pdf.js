// OpenScoreFlow v29.0 Crisp Multi-Step Downscaler & Pure-JS Offline A4 Paginated PDF 1.4 Exporter
// Zero third-party dependencies, 100% MIT/OFL commercial-safe, strictly A4 portrait paginated (595.28 x 841.89 pt).

(function initImageSharpAndPdf(globalScope) {
  const A4_W_PT = 595.28;
  const A4_H_PT = 841.89;

  // Pooled ping-pong scratch canvases to avoid GC churn during 60fps rendering
  let mipA = null;
  let mipCtxA = null;
  let mipB = null;
  let mipCtxB = null;

  function ensureMipPair(w, h) {
    if (typeof document === 'undefined') return null;
    const rw = Math.max(1, Math.ceil(w));
    const rh = Math.max(1, Math.ceil(h));
    if (!mipA) {
      mipA = document.createElement('canvas');
      mipCtxA = mipA.getContext('2d', { alpha: true });
    }
    if (!mipB) {
      mipB = document.createElement('canvas');
      mipCtxB = mipB.getContext('2d', { alpha: true });
    }
    if (mipA.width < rw || mipA.height < rh) {
      mipA.width = Math.max(mipA.width, rw);
      mipA.height = Math.max(mipA.height, rh);
    }
    if (mipB.width < rw || mipB.height < rh) {
      mipB.width = Math.max(mipB.width, rw);
      mipB.height = Math.max(mipB.height, rh);
    }
    return { mipA, mipCtxA, mipB, mipCtxB };
  }

  /**
   * Multi-step 0.5x mipmap downscaler for crisp thin staff lines & fret digits.
   * Prevents browser single-pass bilinear aliasing from dropping 1px lines when shrinking 2000-4500px scans.
   */
  function drawCrispDownscaled(ctx, src, sx, sy, sw, sh, dx, dy, dw, dh, opts = {}) {
    if (!ctx || !src) return;
    // Support 6-arg shorthand: (ctx, src, dx, dy, dw, dh)
    if (dx === undefined) {
      const _dx = sx, _dy = sy, _dw = sw, _dh = sh;
      const _sw = src.naturalWidth || src.videoWidth || src.width || 0;
      const _sh = src.naturalHeight || src.videoHeight || src.height || 0;
      if (!_sw || !_sh || !_dw || !_dh) return;
      return drawCrispDownscaled(ctx, src, 0, 0, _sw, _sh, _dx, _dy, _dw, _dh, opts);
    }
    if (sw <= 0 || sh <= 0 || dw <= 0 || dh <= 0) return;

    const scaleX = dw / sw;
    const scaleY = dh / sh;
    const minScale = Math.min(scaleX, scaleY);

    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';

    // If upscaling or gentle downscale (>= 0.56x) or non-DOM context, single high-quality pass is already sharp
    if (minScale >= 0.56 || sw < 64 || sh < 64 || typeof document === 'undefined' || opts.bypassMip) {
      ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
      return;
    }

    const targetW = Math.max(2, Math.ceil(dw));
    const targetH = Math.max(2, Math.ceil(dh));

    // First step: halve source dimensions (clamped to <= 2048 to guard mobile GPU memory)
    let curW = Math.min(2048, Math.max(targetW * 2, Math.round(sw * 0.5)));
    let curH = Math.min(2048, Math.max(targetH * 2, Math.round(sh * 0.5)));
    if (curW >= sw && curH >= sh) {
      ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
      return;
    }

    const pair = ensureMipPair(curW, curH);
    if (!pair) {
      ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
      return;
    }

    let curCanvas = pair.mipA;
    let curCtx = pair.mipCtxA;
    let nextCanvas = pair.mipB;
    let nextCtx = pair.mipCtxB;

    curCtx.save();
    curCtx.setTransform(1, 0, 0, 1, 0, 0);
    curCtx.clearRect(0, 0, curW, curH);
    curCtx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in curCtx) curCtx.imageSmoothingQuality = 'high';
    curCtx.drawImage(src, sx, sy, sw, sh, 0, 0, curW, curH);
    curCtx.restore();

    // Step down by 0.5x until within 1.85x of destination dimensions
    let guard = 0;
    while ((curW * 0.55 > targetW || curH * 0.55 > targetH) && guard < 4) {
      guard++;
      const nw = Math.max(targetW, Math.round(curW * 0.5));
      const nh = Math.max(targetH, Math.round(curH * 0.5));
      nextCtx.save();
      nextCtx.setTransform(1, 0, 0, 1, 0, 0);
      nextCtx.clearRect(0, 0, nw, nh);
      nextCtx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in nextCtx) nextCtx.imageSmoothingQuality = 'high';
      nextCtx.drawImage(curCanvas, 0, 0, curW, curH, 0, 0, nw, nh);
      nextCtx.restore();

      // Swap ping-pong buffers
      const tc = curCanvas; curCanvas = nextCanvas; nextCanvas = tc;
      const tx = curCtx; curCtx = nextCtx; nextCtx = tx;
      curW = nw;
      curH = nh;
    }

    // Optional subtle alpha-boost for thin lines on heavily shrunk alpha mattes
    if (opts.crispAlpha && minScale < 0.46 && curW * curH <= 900000) {
      applyLineCrispAlphaBoost(curCtx, curW, curH, opts.crispStrength ?? 0.24);
    }

    ctx.drawImage(curCanvas, 0, 0, curW, curH, dx, dy, dw, dh);
  }

  /**
   * Gentle alpha contrast curve to prevent thin 1px staff lines / fret digits from washing out after shrinking.
   */
  function applyLineCrispAlphaBoost(ctx, w, h, strength = 0.24) {
    if (!ctx || w <= 0 || h <= 0) return;
    const s = Math.max(0, Math.min(0.6, Number(strength) || 0.24));
    if (s <= 0.01) return;
    try {
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      const gamma = 1 - s * 0.55; // < 1 boosts mid-alpha thin strokes cleanly
      for (let i = 3; i < d.length; i += 4) {
        const a = d[i];
        if (a > 14 && a < 250) {
          const na = Math.round(Math.pow(a / 255, gamma) * 255);
          d[i] = na > 255 ? 255 : na;
        }
      }
      ctx.putImageData(img, 0, 0);
    } catch (_) {}
  }

  // =========================================================================
  // PURE-JS OFFLINE A4 PAGINATED PDF 1.4 WRITER (STRICT 595.28 x 841.89 pt)
  // =========================================================================
  function strToAsciiBytes(str) {
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
    return out;
  }

  function concatChunks(chunks) {
    let total = 0;
    for (const c of chunks) total += c.length;
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  }

  function escapePdfString(s) {
    return String(s || '')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)')
      .trim();
  }

  /**
   * Build a valid multi-page A4 Portrait PDF 1.4 binary from JPEG page images.
   * @param {Array<{jpegBytes: Uint8Array, widthPx: number, heightPx: number}>} pages
   * @param {{ title?: string, marginPt?: number, fullBleed?: boolean }} opts
   * @returns {Uint8Array}
   */
  function buildA4PdfBytes(pages, opts = {}) {
    if (!Array.isArray(pages) || !pages.length) {
      throw new Error('至少需要 1 页内容才能生成 A4 分页 PDF');
    }
    const marginPt = opts.fullBleed ? 0 : Math.max(0, Math.min(72, Number(opts.marginPt ?? 18)));
    const titleAscii = escapePdfString(opts.title || 'FlowScore Studio Score') || 'FlowScore Studio';
    const pageCount = pages.length;

    // Object ID layout:
    // 1: Catalog
    // 2: Pages
    // 3: Info
    // For page i (0..N-1):
    //   pageId    = 4 + i * 3
    //   imgId     = 5 + i * 3
    //   contentId = 6 + i * 3
    const totalObjs = 3 + pageCount * 3;
    const chunks = [];
    const offsets = new Array(totalObjs + 1).fill(0);
    let cursor = 0;

    const pushBytes = (u8) => {
      chunks.push(u8);
      cursor += u8.length;
    };
    const pushStr = (s) => pushBytes(strToAsciiBytes(s));

    // PDF Header + binary marker
    pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    // Obj 1: Catalog
    offsets[1] = cursor;
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    // Obj 2: Pages
    const kidsRefs = [];
    for (let i = 0; i < pageCount; i++) kidsRefs.push(`${4 + i * 3} 0 R`);
    offsets[2] = cursor;
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${kidsRefs.join(' ')} ] /Count ${pageCount} >>\nendobj\n`);

    // Obj 3: Info
    offsets[3] = cursor;
    pushStr(`3 0 obj\n<< /Title (${titleAscii}) /Creator (FlowScore Studio v__OSF_APP_VERSION__) /Producer (FlowScore PureJS A4 PDF) >>\nendobj\n`);

    const availW = A4_W_PT - marginPt * 2;
    const availH = A4_H_PT - marginPt * 2;

    for (let i = 0; i < pageCount; i++) {
      const pg = pages[i];
      const jpeg = pg.jpegBytes instanceof Uint8Array ? pg.jpegBytes : new Uint8Array(pg.jpegBytes);
      const pw = Math.max(1, Math.round(Number(pg.widthPx) || 1654));
      const ph = Math.max(1, Math.round(Number(pg.heightPx) || 2339));

      const pageId = 4 + i * 3;
      const imgId = 5 + i * 3;
      const contentId = 6 + i * 3;

      // Fit image proportionally inside A4 portrait MediaBox [0 0 595.28 841.89]
      const fit = Math.min(availW / pw, availH / ph);
      const drawW = +(pw * fit).toFixed(2);
      const drawH = +(ph * fit).toFixed(2);
      const drawX = +((A4_W_PT - drawW) * 0.5).toFixed(2);
      const drawY = +((A4_H_PT - drawH) * 0.5).toFixed(2);

      // Page Object
      offsets[pageId] = cursor;
      pushStr(
        `${pageId} 0 obj\n` +
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_W_PT.toFixed(2)} ${A4_H_PT.toFixed(2)}] ` +
        `/Resources << /XObject << /Im0 ${imgId} 0 R >> /ProcSet [/PDF /ImageC] >> ` +
        `/Contents ${contentId} 0 R >>\nendobj\n`
      );

      // Image XObject (DCTDecode JPEG)
      offsets[imgId] = cursor;
      pushStr(
        `${imgId} 0 obj\n` +
        `<< /Type /XObject /Subtype /Image /Width ${pw} /Height ${ph} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`
      );
      pushBytes(jpeg);
      pushStr('\nendstream\nendobj\n');

      // Content Stream
      const contentStr = `q\n${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm\n/Im0 Do\nQ\n`;
      offsets[contentId] = cursor;
      pushStr(`${contentId} 0 obj\n<< /Length ${contentStr.length} >>\nstream\n${contentStr}endstream\nendobj\n`);
    }

    // Cross-Reference Table
    const xrefOffset = cursor;
    let xref = `xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`;
    for (let id = 1; id <= totalObjs; id++) {
      xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
    }
    pushStr(xref);
    pushStr(
      `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R /Info 3 0 R >>\n` +
      `startxref\n${xrefOffset}\n%%EOF\n`
    );

    return concatChunks(chunks);
  }

  async function canvasToJpegBytes(canvas, quality = 0.92) {
    if (canvas.toBlob) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob) return new Uint8Array(await blob.arrayBuffer());
    }
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const b64 = dataUrl.split(',')[1] || '';
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }

  function drawA4PageChrome(ctx, pw, ph, score, pageNum, totalPages) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pw, ph);
    const padX = Math.round(pw * 0.055);
    const topY = Math.round(ph * 0.036);
    const fontSans = '"Inter", "OpenScoreFlow CJK"';
    const fontTitle = '"EB Garamond", "OpenScoreFlow CJK"';
    const drawText = (text, x, y) => {
      if (typeof scoreFillText === 'function') scoreFillText(ctx, text, x, y);
    };

    // Header on page 1 (full title + tempo/timeSig) or subtle running title on continuation pages
    ctx.save();
    ctx.fillStyle = '#14171F';
    if (pageNum === 1) {
      ctx.font = `700 ${Math.round(pw * 0.026)}px ${fontTitle}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      drawText(score?.title || '流动谱面工作箱 · 曲谱', pw * 0.5, topY);
      ctx.fillStyle = '#525866';
      ctx.font = `600 ${Math.round(pw * 0.0125)}px ${fontSans}`;
      const meta = [
        `BPM ${Math.round(score?.bpm || 96)}`,
        `${score?.beatsPerBar || 4}/${score?.beatUnit || 4}`,
        score?.capo ? `Capo ${score.capo}` : '',
        `${score?.measures?.length || 0} 小节`
      ].filter(Boolean).join('  ·  ');
      drawText(meta, pw * 0.5, topY + Math.round(pw * 0.033));
    } else {
      ctx.fillStyle = '#6B7280';
      ctx.font = `600 ${Math.round(pw * 0.0115)}px ${fontSans}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      drawText(score?.title || '流动谱面工作箱 · 曲谱', padX, topY);
    }

    // Footer on every A4 page
    ctx.fillStyle = '#86868B';
    ctx.font = `500 ${Math.round(pw * 0.0105)}px ${fontSans}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    drawText(`第 ${pageNum} / ${totalPages} 页 · 流动谱面工作箱 (SIL OFL 1.1 开源安全字体)`, pw * 0.5, ph - Math.round(ph * 0.022));
    ctx.restore();

    const contentTop = pageNum === 1 ? Math.round(ph * 0.092) : Math.round(ph * 0.062);
    const contentBot = Math.round(ph * 0.952);
    return { x: padX, y: contentTop, w: pw - padX * 2, h: contentBot - contentTop };
  }

  /**
   * Export active score (raster image matte OR digital engraved score) as multi-page A4 Portrait PDF.
   */
  async function exportScoreA4PaginatedPdf(score, opts = {}) {
    if (!score) throw new Error('当前没有可导出的曲谱');
    if (typeof ensureExportFontsReady === 'function') {
      try { await ensureExportFontsReady(); } catch (_) {}
    }
    const highRes = opts.highRes !== false;
    // 200 DPI A4 (1654x2339) for crisp print quality, 150 DPI (1240x1754) for fast mobile export
    const pw = highRes ? 1654 : 1240;
    const ph = highRes ? 2339 : 1754;
    const a4Pages = [];

    const useRaster = Boolean(score.matteOnly && Array.isArray(score.pageDataUrls) && score.pageDataUrls.length);

    if (useRaster && typeof hydrateScoreImages === 'function') {
      const imgs = await hydrateScoreImages(score);
      // Collect slices: normal pages stay 1:1 per A4 page; ultra-tall strips split cleanly across multiple A4 pages
      const slices = [];
      for (let pIdx = 0; pIdx < imgs.length; pIdx++) {
        const img = imgs[pIdx];
        if (!img) continue;
        const cfg = typeof getEffectivePageMatte === 'function' ? getEffectivePageMatte(score, pIdx) : { cleanStrength: 55 };
        const src = (typeof getOrBuildTransparentScoreMatte === 'function')
          ? getOrBuildTransparentScoreMatte(score.id, pIdx, img, 'dark', cfg.cleanStrength)
          : img;
        const sw = src.width || img.naturalWidth || 1000;
        const sh = src.height || img.naturalHeight || 1400;
        const ratioH = sh / Math.max(1, sw);
        if (ratioH > 1.75) {
          // Split tall scroll strip cleanly across multiple A4 pages using row boundaries if available
          const pBars = (score.measures || []).filter((m) => (m.origBox?.pageIdx || 0) === pIdx);
          const rows = [];
          for (const m of pBars) {
            const rId = m.row || 0;
            let g = rows.find((x) => x.rId === rId);
            if (!g) { g = { rId, y0: m.origBox.sysY0, y1: m.origBox.sysY1 }; rows.push(g); }
            else {
              g.y0 = Math.min(g.y0, m.origBox.sysY0);
              g.y1 = Math.max(g.y1, m.origBox.sysY1);
            }
          }
          rows.sort((a, b) => a.y0 - b.y0);
          const maxChunkH = Math.round(sw * 1.32);
          if (rows.length >= 2) {
            let curStart = 0;
            let curEnd = 0;
            for (const row of rows) {
              const rTop = Math.max(0, Math.round(row.y0 * sh) - 12);
              const rBot = Math.min(sh, Math.round(row.y1 * sh) + 14);
              if (curEnd > curStart && rBot - curStart > maxChunkH) {
                slices.push({ src, sx: 0, sy: curStart, sw, sh: curEnd - curStart });
                curStart = rTop;
                curEnd = rBot;
              } else {
                if (curEnd === 0) curStart = Math.min(curStart, rTop);
                curEnd = Math.max(curEnd, rBot);
              }
            }
            if (curEnd > curStart) slices.push({ src, sx: 0, sy: curStart, sw, sh: curEnd - curStart });
          } else {
            for (let y = 0; y < sh; y += maxChunkH) {
              slices.push({ src, sx: 0, sy: y, sw, sh: Math.min(maxChunkH, sh - y) });
            }
          }
        } else {
          slices.push({ src, sx: 0, sy: 0, sw, sh });
        }
      }

      const totalPages = Math.max(1, slices.length);
      const pageCnv = document.createElement('canvas');
      pageCnv.width = pw;
      pageCnv.height = ph;
      const pctx = pageCnv.getContext('2d');

      for (let i = 0; i < slices.length; i++) {
        const sl = slices[i];
        const box = drawA4PageChrome(pctx, pw, ph, score, i + 1, totalPages);
        const fit = Math.min(box.w / Math.max(1, sl.sw), box.h / Math.max(1, sl.sh));
        const dw = sl.sw * fit;
        const dh = sl.sh * fit;
        const dx = box.x + (box.w - dw) * 0.5;
        const dy = box.y + (sl.sh / Math.max(1, sl.sw) < 0.9 ? 0 : (box.h - dh) * 0.5);
        drawCrispDownscaled(pctx, sl.src, sl.sx, sl.sy, sl.sw, sl.sh, dx, dy, dw, dh, { crispAlpha: true });
        const jpegBytes = await canvasToJpegBytes(pageCnv, 0.93);
        a4Pages.push({ jpegBytes, widthPx: pw, heightPx: ph });
      }
    } else {
      // Digital / Engraved / Beta-converted score: paginate into clean A4 pages (4 bars/row, 4 rows/A4 page)
      const measures = Array.isArray(score.measures) && score.measures.length ? score.measures : [{ bar: 1, effectiveBeats: 4, events: [] }];
      const barsPerRow = 4;
      const rowsPerPage = 4;
      const barsPerPage = barsPerRow * rowsPerPage;
      const totalPages = Math.max(1, Math.ceil(measures.length / barsPerPage));

      const pageCnv = document.createElement('canvas');
      pageCnv.width = pw;
      pageCnv.height = ph;
      const pctx = pageCnv.getContext('2d');

      // Save global render state cleanly so exporting PDF never mutates live preview
      const hasState = typeof state !== 'undefined' && state;
      const prev = hasState ? {
        theme: state.theme,
        cameraMode: state.cameraMode,
        renderSource: state.renderSource,
        showFretboard: state.showFretboard,
        scoreScale: state.scoreScale,
        suppressMetro: state._suppressInnerMetronome,
        customPal: state._customPaletteOverride
      } : null;

      try {
        if (hasState) {
          state.theme = 'paper-white';
          state.cameraMode = 'page';
          state.renderSource = 'engraved';
          state.showFretboard = false;
          state.scoreScale = 1.0;
          state._suppressInnerMetronome = true;
          state._customPaletteOverride = {
            bg: '#FFFFFF',
            ink: '#14171F',
            inkSub: '#4B5563',
            staffLine: '#9CA3AF',
            accent: '#14171F',
            cursorFill: 'rgba(0,0,0,0)',
            cardBg: '#FFFFFF',
            cardBorder: '#D1D5DB'
          };
        }
        const origMeasures = score.measures;
        const rowCnv = document.createElement('canvas');
        rowCnv.width = Math.round(pw * 0.89);
        rowCnv.height = Math.round(ph * 0.21);
        const rowCtx = rowCnv.getContext('2d');

        for (let p = 0; p < totalPages; p++) {
          const box = drawA4PageChrome(pctx, pw, ph, score, p + 1, totalPages);
          const pageSlice = measures.slice(p * barsPerPage, (p + 1) * barsPerPage);
          const rowCount = Math.max(1, Math.ceil(pageSlice.length / barsPerRow));
          const slotH = Math.floor(box.h / rowsPerPage);

          for (let r = 0; r < rowCount; r++) {
            const rowSlice = pageSlice.slice(r * barsPerRow, (r + 1) * barsPerRow);
            if (typeof renderFrameDeterministic === 'function') {
              score.measures = rowSlice;
              rowCtx.fillStyle = '#FFFFFF';
              rowCtx.fillRect(0, 0, rowCnv.width, rowCnv.height);
              try {
                renderFrameDeterministic(0, rowCnv, rowCtx);
              } catch (_) {}
              score.measures = origMeasures;
              const fit = Math.min(box.w / rowCnv.width, (slotH - 12) / rowCnv.height);
              const dw = rowCnv.width * fit;
              const dh = rowCnv.height * fit;
              pctx.drawImage(rowCnv, box.x + (box.w - dw) * 0.5, box.y + r * slotH + (slotH - dh) * 0.5, dw, dh);
            }
          }
          const jpegBytes = await canvasToJpegBytes(pageCnv, 0.93);
          a4Pages.push({ jpegBytes, widthPx: pw, heightPx: ph });
        }
        score.measures = origMeasures;
      } finally {
        if (hasState && prev) {
          state.theme = prev.theme;
          state.cameraMode = prev.cameraMode;
          state.renderSource = prev.renderSource;
          state.showFretboard = prev.showFretboard;
          state.scoreScale = prev.scoreScale;
          state._suppressInnerMetronome = prev.suppressMetro;
          state._customPaletteOverride = prev.customPal;
        }
      }
    }

    const pdfBytes = buildA4PdfBytes(a4Pages, { title: score.title || '流动谱面工作箱', fullBleed: true });
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const safeName = String(score.title || 'score').replace(/[\\/:*?"<>|]/g, '_').trim() || 'score';
    const filename = `${safeName}_A4_${a4Pages.length}页.pdf`;
    if (opts.download !== false && typeof triggerDownload === 'function') {
      triggerDownload(blob, filename);
    }
    if (opts.notify !== false && typeof showToast === 'function') {
      showToast(`已导出 A4 分页高清 PDF（共 ${a4Pages.length} 页 · ${Math.round(pdfBytes.length / 1024)} KB）`);
    }
    return { blob, bytes: pdfBytes, pageCount: a4Pages.length, filename };
  }

  globalScope.ImageSharpPdf = {
    A4_W_PT,
    A4_H_PT,
    drawCrispDownscaled,
    applyLineCrispAlphaBoost,
    buildA4PdfBytes,
    exportScoreA4PaginatedPdf
  };
})(typeof window !== 'undefined' ? window : globalThis);
