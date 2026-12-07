    // V12 MODULE 1: DUAL-GEAR <5MB COMMERCIAL-SAFE PRINTED CHINESE OCR ENGINE
    const COMMON_LYRIC_AND_SCORE_CHARS =
     '的一是在不了有和人这中大为上个国我以要他时来用们生到作地于出就分对成会可主发年动同工也能下过子说产种面而方后多定行学法所民得经十三之进着等部度家电力里如水化高自二理起小物现实加量都两体制机当使点从业本去把性好应开它合还因由其些然前外天政四日那社义事平形相全表间样与关各重新线内数正心反你明看原唱制谱编配前奏间奏尾声副歌主歌轻简版初级弹唱指吉尤克里架鼓认识基节奏型入门旋律和声节拍速度调号拍号小节反复终止高音低音中音清音分解扫弦拍弦泛音滑音击弦勾弦推弦揉弦变调夹选品标准慢快渐弱渐强反复跳跃结束钢琴贝斯长笛小提琴大提琴合奏独奏练习曲前奏曲夜曲圆舞曲进行曲奏鸣曲风声雨声星光清晨黄昏四季山川河流大海微风阳光希望自由梦想故事旅程ABCDFGEmajmin7912345680';
    let _sysFontGlyphBank = null;
    function getSystemFontGlyphBank() {
     if (_sysFontGlyphBank) return _sysFontGlyphBank;
     const bank = [];
     const sz = 24;
     const cnv = document.createElement('canvas');
     cnv.width = sz; cnv.height = sz;
     const ctx = cnv.getContext('2d', { willReadFrequently: true });
     const uniq = Array.from(new Set(COMMON_LYRIC_AND_SCORE_CHARS.split('')));
     const fonts = [
      '600 19px "OpenScoreFlow CJK", "Inter"',
      '500 19px "EB Garamond", "OpenScoreFlow CJK"'
     ];
     for (const ch of uniq) {
      if (!ch.trim()) continue;
      for (const fStr of fonts) {
       ctx.fillStyle = '#FFFFFF';
       ctx.fillRect(0, 0, sz, sz);
       ctx.fillStyle = '#000000';
       ctx.font = fStr;
       ctx.textAlign = 'center';
       ctx.textBaseline = 'middle';
       ctx.fillText(ch, sz * 0.5, sz * 0.52);
       const d = ctx.getImageData(0, 0, sz, sz).data;
       let x0 = sz, x1 = -1, y0 = sz, y1 = -1;
       for (let y = 0; y < sz; y++) {
        for (let x = 0; x < sz; x++) {
         if (d[(y * sz + x) * 4] < 190) {
          x0 = Math.min(x0, x); x1 = Math.max(x1, x);
          y0 = Math.min(y0, y); y1 = Math.max(y1, y);
         }
        }
       }
       if (x1 < x0 || y1 < y0) continue;
       const bw = Math.max(1, x1 - x0 + 1), bh = Math.max(1, y1 - y0 + 1);
       const feat = new Float32Array(144);
       let sq = 0;
       for (let gy = 0; gy < 12; gy++) {
        for (let gx = 0; gx < 12; gx++) {
         const sx0 = x0 + (gx / 12) * bw, sx1 = x0 + ((gx + 1) / 12) * bw;
         const sy0 = y0 + (gy / 12) * bh, sy1 = y0 + ((gy + 1) / 12) * bh;
         let s = 0, c = 0;
         for (let yy = Math.floor(sy0); yy < Math.min(sz, Math.ceil(sy1)); yy++) {
          for (let xx = Math.floor(sx0); xx < Math.min(sz, Math.ceil(sx1)); xx++) {
           s += (255 - d[(yy * sz + xx) * 4]) / 255;
           c++;
          }
         }
         const v = c ? s / c : 0;
         feat[gy * 12 + gx] = v;
         sq += v * v;
        }
       }
       const nrm = Math.sqrt(sq) + 1e-6;
       for (let i = 0; i < 144; i++) feat[i] /= nrm;
       bank.push({ ch, feat, aspect: bw / bh });
      }
     }
     _sysFontGlyphBank = bank;
     return bank;
    }
    function matchSinglePrintedGlyphGear1(grayPatch, pw, ph) {
     if (pw < 3 || ph < 5) return null;
     const bank = getSystemFontGlyphBank();
     const vec12 = resizeGrayAreaOrBilinear(grayPatch, pw, ph, 12, 12);
     let sq = 0, vmax = 0;
     for (let i = 0; i < 144; i++) { sq += vec12[i] * vec12[i]; if (vec12[i] > vmax) vmax = vec12[i]; }
     if (vmax < 0.22 || sq < 1e-4) return null;
     const nrm = Math.sqrt(sq);
     for (let i = 0; i < 144; i++) vec12[i] /= nrm;
     const aspect = pw / Math.max(1, ph);
     let bestCh = '', bestS = -1;
     for (let k = 0; k < bank.length; k++) {
      const item = bank[k];
      if (Math.abs(item.aspect - aspect) > 0.55) continue;
      let dot = 0;
      const f = item.feat;
      for (let i = 0; i < 144; i++) dot += vec12[i] * f[i];
      if (dot > bestS) { bestS = dot; bestCh = item.ch; }
     }
     return bestS >= 0.62 ? { ch: bestCh, conf: bestS } : null;
    }
    function recognizeHorizontalPrintedStripGear1(imgOrCanvas, x0Norm, y0Norm, x1Norm, y1Norm, maxChars = 18) {
     const iw = imgOrCanvas.naturalWidth || imgOrCanvas.width || 0;
     const ih = imgOrCanvas.naturalHeight || imgOrCanvas.height || 0;
     if (iw < 40 || ih < 40) return '';
     const sx = Math.max(0, Math.round(x0Norm * iw));
     const sy = Math.max(0, Math.round(y0Norm * ih));
     const sw = Math.max(8, Math.min(iw - sx, Math.round((x1Norm - x0Norm) * iw)));
     const sh = Math.max(8, Math.min(ih - sy, Math.round((y1Norm - y0Norm) * ih)));
     const scale = sh < 28 ? (36 / sh) : 1.0;
     const dw = Math.max(12, Math.round(sw * scale));
     const dh = Math.max(12, Math.round(sh * scale));
     const cnv = document.createElement('canvas');
     cnv.width = dw; cnv.height = dh;
     const ctx = cnv.getContext('2d', { willReadFrequently: true });
     ctx.fillStyle = '#FFFFFF';
     ctx.fillRect(0, 0, dw, dh);
     ctx.drawImage(imgOrCanvas, sx, sy, sw, sh, 0, 0, dw, dh);
     const rgba = ctx.getImageData(0, 0, dw, dh).data;
     const ink = new Float32Array(dw * dh);
     for (let i = 0; i < dw * dh; i++) {
      const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
      let lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const cd = Math.max(Math.abs(r - g), Math.abs(r - b), Math.abs(g - b));
      if (cd > 24 && r > lum + 14) lum = Math.min(254, r);
      ink[i] = lum < 205 ? Math.min(1, (240 - lum) / 140) : 0;
     }
     const rawBoxes = [];
     let inC = false, cx0 = 0;
     for (let x = 0; x < dw; x++) {
      let c = 0;
      for (let y = 1; y < dh - 1; y++) if (ink[y * dw + x] > 0.28) c++;
      if (c >= 1 && !inC) { inC = true; cx0 = x; }
      else if (c === 0 && inC) {
       inC = false;
       if (x - cx0 >= 2) rawBoxes.push({ x0: cx0, x1: x });
      }
     }
     if (inC) rawBoxes.push({ x0: cx0, x1: dw });
     const merged = [];
     for (let i = 0; i < rawBoxes.length; i++) {
      const cur = { ...rawBoxes[i] };
      while (i + 1 < rawBoxes.length && (rawBoxes[i + 1].x0 - cur.x1) <= Math.max(2, dh * 0.12) && (rawBoxes[i + 1].x1 - cur.x0) <= dh * 1.08) {
       cur.x1 = rawBoxes[i + 1].x1;
       i++;
      }
      merged.push(cur);
     }
     let outStr = '';
     for (const bx of merged.slice(0, maxChars)) {
      let py0 = dh, py1 = -1;
      for (let y = 0; y < dh; y++) for (let x = bx.x0; x < bx.x1; x++) if (ink[y * dw + x] > 0.26) { py0 = Math.min(py0, y); py1 = Math.max(py1, y); }
      if (py1 <= py0 + 4) continue;
      const pw = bx.x1 - bx.x0, ph = py1 - py0 + 1;
      const patch = new Float32Array(pw * ph);
      for (let yy = 0; yy < ph; yy++) for (let xx = 0; xx < pw; xx++) patch[yy * pw + xx] = ink[(py0 + yy) * dw + (bx.x0 + xx)];
      const m = matchSinglePrintedGlyphGear1(patch, pw, ph);
      if (m && m.conf >= 0.64) outStr += m.ch;
     }
     return outStr;
    }
    function loadOrCacheNeuralOcrPlugin() { showToast('当前使用内置离线字模识别'); return null; }
    async function runDualGearTextAndLyricOcrOnScore(score, announce = false) {
     if (!score || !score.measures || !score.measures.length) return 0;
     const imgs = await hydrateScoreImages(score);
     if (!imgs.length) return 0;
     let recognizedChars = 0;
     if (imgs[0] && score.headerTitleBox && (/^(IMG_|GEM_PHOTO|image|未命名|导入曲谱)/i.test(score.title || ''))) {
      const tb = score.headerTitleBox;
      const candTitle = recognizeHorizontalPrintedStripGear1(imgs[0], tb.x0, tb.y0, tb.x1, tb.y1, 14);
      if (candTitle && candTitle.length >= 2) {
       score.title = candTitle;
       score.badge = candTitle.slice(0, 12);
       recognizedChars += candTitle.length;
      }
     }
     score.measures.forEach((m) => {
      const b = m.origBox;
      if (!b || b.vocalY0 === undefined || b.vocalY1 === undefined) return;
      const pImg = imgs[Math.min(imgs.length - 1, b.pageIdx || 0)];
      if (!pImg) return;
      const lyTop = b.vocalY0 + (b.vocalY1 - b.vocalY0) * 0.46;
      const lyBot = b.vocalY1;
      const barStr = recognizeHorizontalPrintedStripGear1(pImg, b.innerX0, lyTop, b.innerX1, lyBot, 12);
      if (barStr && barStr.length > 0) {
       const chars = Array.from(barStr);
       const playableEvs = (m.events || []).filter(e => !e.isRestEvent);
       playableEvs.forEach((ev, idx) => {
        if (idx < chars.length && !ev.lyricManual) {
         ev.lyric = chars[idx];
         recognizedChars++;
        }
       });
      }
     });
     if (recognizedChars > 0) {
      await persistScoreToBrowserCache(score);
      renderVaultBar();
      syncTransportUI();
     }
     if (announce) {
      showToast(recognizedChars > 0
       ? `已完成谱头与拍点唱词轻识别（共提取 ${recognizedChars} 个字符，点任意拍可直接微调）`
       : '当前谱面未检出清晰耦合歌词带（或分辨率过低），可在点改键盘中一键填入整句歌词');
     }
     return recognizedChars;
    }
    let _pendingMultiImageItems = [];
    async function decodeImageFileToDualCanvases(file, pageIdx = 0, startBar = 1, startRow = 0, inheritedMeter = null, layoutOnly = false) {
     let rawDataUrl = await readFileAsDataURL(file);
     let img = null;
     try {
      img = await new Promise((res, rej) => {
       const im = new Image();
       im.onload = () => res(im);
       im.onerror = rej;
       im.src = rawDataUrl;
      });
     } catch (err) {
      if (window.heic2any && /\.(heic|heif)$/i.test(file.name || '')) {
       const converted = await window.heic2any({ blob: file, toType: 'image/jpeg', quality: 0.94 });
       const blobItem = Array.isArray(converted) ? converted[0] : converted;
       rawDataUrl = await readFileAsDataURL(blobItem);
       img = await new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = rawDataUrl;
       });
      } else {
       throw err;
      }
     }
     const isIOSDev = Boolean(state.hwProfile && state.hwProfile.isIOS);
     const origW = img.naturalWidth || img.width;
     const origH = img.naturalHeight || img.height;
     const maxHdDim = Math.max(origW, origH);
     const hdCap = isIOSDev ? 2048 : 2560;
     const hdKeepScale = maxHdDim > hdCap ? (hdCap / maxHdDim) : 1.0;
     const hdCnv = document.createElement('canvas');
     hdCnv.width = Math.max(200, Math.round(origW * hdKeepScale));
     hdCnv.height = Math.max(150, Math.round(origH * hdKeepScale));
     const hdCtx = hdCnv.getContext('2d', {willReadFrequently:true});
     hdCtx.fillStyle = '#FFFFFF';
     hdCtx.fillRect(0, 0, hdCnv.width, hdCnv.height);
     hdCtx.drawImage(img, 0, 0, hdCnv.width, hdCnv.height);
     const hdDataUrl = hdCnv.toDataURL('image/jpeg', 0.92);
     const omrKeepScale = maxHdDim > 1800 ? (1500 / maxHdDim) : 1.0;
     const omrCnv = document.createElement('canvas');
     omrCnv.width = Math.max(200, Math.round(origW * omrKeepScale));
     omrCnv.height = Math.max(150, Math.round(origH * omrKeepScale));
     const c2d = omrCnv.getContext('2d', {willReadFrequently:true});
     c2d.fillStyle = '#FFFFFF';
     c2d.fillRect(0, 0, omrCnv.width, omrCnv.height);
     c2d.drawImage(img, 0, 0, omrCnv.width, omrCnv.height);
     omrCnv.drumSource=hdCnv;
     omrCnv.detailImage=img;
     let omrScan;
     try {
      omrScan = layoutOnly ? {measures:locateMatteBars(omrCnv, pageIdx)}
       : runUniversalJsOmrOnCanvas(omrCnv, pageIdx, startBar, startRow, inheritedMeter);
     }
     finally {
      omrCnv.width = omrCnv.height = hdCnv.width = hdCnv.height = 0;
      img.removeAttribute('src');
     }
     return {
      name: (file.name || '曲谱页').replace(/\.[^.]+$/, ''),
      hdDataUrl,
      file,
      omrScan,
      detectedStartBar: (omrScan.header && omrScan.header.detectedStartBar) || 1,
      groupSlot: 1
     };
    }
    async function buildAndSaveScoreFromScannedPages(pagesArr, customTitle = '') {
     if (!pagesArr.length) return null;
     const allMeasures = [];
     const debugPages = [];
     const pageDataUrls = pagesArr.map(p => p.hdDataUrl);
     let firstHeader = null, firstZones = null, staffKindLabel = '', detectedNotationKind = 'coupled_5_6';
     let detectedBeatsPerBar = 4, detectedBeatUnit = 4, detectedKeySharps = 0;
     let nextBar = 1, nextRow = 0;
     for (let pIdx = 0; pIdx < pagesArr.length; pIdx++) {
      const inherited = pIdx ? {beatsPerBar:detectedBeatsPerBar,beatUnit:detectedBeatUnit,keySharps:detectedKeySharps} : null;
      const res = (await decodeImageFileToDualCanvases(pagesArr[pIdx].file, pIdx, nextBar, nextRow, inherited)).omrScan;
      if (!firstHeader) {
       firstHeader = res.header;
       detectedNotationKind = res.notationKind || 'coupled_5_6';
       detectedBeatsPerBar = res.beatsPerBar || 4;
       detectedBeatUnit = res.beatUnit || 4;
       detectedKeySharps = res.keySharps || 0;
      } else {
       if (!firstHeader.bpm && res.header.bpm) firstHeader.bpm = res.header.bpm;
       if (!firstHeader.capo && res.header.capo) firstHeader.capo = res.header.capo;
      }
      if (!firstZones) firstZones = res.zones;
      if (!staffKindLabel) staffKindLabel = res.staffKindLabel;
      debugPages.push(res.debugOverlays);
      res.measures.forEach((m) => {
       m.isFinalBar = false;
       if (m.origBox) m.origBox.pageIdx = pIdx;
       allMeasures.push(m);
      });
      nextBar = allMeasures.length + 1;
      nextRow += Math.max(1, res.systemsCount);
     }
     if (allMeasures.length > 0) allMeasures[allMeasures.length - 1].isFinalBar = true;
     const defaultBpmMap2 = { vocal_tab_pluck: 72, vocal_tab_hybrid: 76, tab_only: 76, ukulele_4: 76, jianpu_grand: 80, jianpu: 82, drum_5: 88, coupled_5_6: 92, staff5_only: 96 };
     const finalBpm = (firstHeader && firstHeader.bpm) ? firstHeader.bpm : (defaultBpmMap2[detectedNotationKind] || 80);
     const tuningVal = (firstHeader && firstHeader.tuningKey) || 'standard';
     const capoVal = (firstHeader && firstHeader.capo) || 0;
     const crossCheck = verifyAndInferTuningCrossStaff(allMeasures, tuningVal, capoVal);
     const cleanTitle = customTitle || pagesArr[0].name || '导入曲谱';
     const totalEvs = allMeasures.reduce((s, m) => s + m.events.length, 0);
     const newId = `score_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
     const newScore = {
      id: newId,
      badge: cleanTitle.slice(0, 12),
      title: cleanTitle,
      subtitle: `${staffKindLabel} · ${detectedBeatsPerBar}/${detectedBeatUnit}拍 · 共 ${allMeasures.length} 小节 ${totalEvs} 音符${capoVal ? ` · Capo ${capoVal}` : ''}${firstHeader && firstHeader.bpmMax ? ` · 速度范围 ${finalBpm}-${firstHeader.bpmMax}` : ''}`,
      bpm: finalBpm,
      beatsPerBar: detectedBeatsPerBar,
      beatUnit: detectedBeatUnit,
      keySharps: detectedKeySharps,
      notationKind: detectedNotationKind,
      tuningKey: tuningVal,
      capo: capoVal,
      authority: detectedNotationKind === 'staff5_only' ? 'staff5' : 'tab6',
      letRing: detectedNotationKind !== 'drum_5',
      staffKindLabel,
      zones: firstZones,
      headerTitleBox: firstHeader && firstHeader.titleNormBox ? firstHeader.titleNormBox : null,
      beatVerifySummary: {
       totalBars: allMeasures.length,
       conservedBars: allMeasures.filter(m => Math.abs((m.beatSum || detectedBeatsPerBar) - (m.effectiveBeats || detectedBeatsPerBar)) <= 0.05).length,
       pickupBars: allMeasures.filter(m => m.verifyStatus === 'pickup_exact').length,
       pass2RepairedBars: allMeasures.filter(m => m.verifyStatus === 'pass2_repaired').length
      },
      crossCheck,
      pageDataUrls,
      debugPages,
      chordDiagrams: [],
      measures: allMeasures,
      savedAt: Date.now()
     };
     refreshAllScoreChordsAndDiagrams(newScore);
     state.cachedVault.unshift(newScore);
     await hydrateScoreImages(newScore);
     await runDualGearTextAndLyricOcrOnScore(newScore, false);
     await persistScoreToBrowserCache(newScore);
     return newScore;
    }
    async function openMultiImageRouterModal(imageFiles, isAppendToCurrent = false) {
     stopPlayback();
     setLiveImportBanner(true, 30, `正在预扫描全部 ${imageFiles.length} 张曲谱的谱种与起始小节号...`);
     await nextPaint();
     const items = [];
     for (let i = 0; i < imageFiles.length; i++) {
      setLiveImportBanner(true, 30 + Math.round(((i + 1) / imageFiles.length) * 55), `正在预解析第 ${i + 1}/${imageFiles.length} 张曲谱 (${imageFiles[i].name})...`);
      await nextPaint();
      const decoded = await decodeImageFileToDualCanvases(imageFiles[i], 0, 1, 0, null, true);
      decoded.origOrder = i;
      items.push(decoded);
     }
     setLiveImportBanner(false);
     if (isAppendToCurrent) {
      const cur = getActiveScore();
      if (cur && !cur.isPublicDemo && cur.pageDataUrls && cur.pageDataUrls.length > 0) {
       items.sort((a, b) => (a.detectedStartBar - b.detectedStartBar) || (a.origOrder - b.origOrder));
       let nextBar = cur.measures.length + 1;
       let nextRow = cur.measures.reduce((mx, m) => Math.max(mx, (m.row || 0) + 1), 0);
       for (const it of items) {
        const pIdx = cur.pageDataUrls.length;
        cur.pageDataUrls.push(it.hdDataUrl);
        const res = (await decodeImageFileToDualCanvases(it.file, pIdx, nextBar, nextRow, cur)).omrScan;
        cur.debugPages = cur.debugPages || [];
        cur.debugPages.push(res.debugOverlays);
        if (cur.measures.length) cur.measures[cur.measures.length - 1].isFinalBar = false;
        res.measures.forEach((m) => { m.origBox.pageIdx = pIdx; cur.measures.push(m); });
        nextBar = cur.measures.length + 1;
        nextRow += Math.max(1, res.systemsCount);
       }
       if (cur.measures.length) cur.measures[cur.measures.length - 1].isFinalBar = true;
       refreshAllScoreChordsAndDiagrams(cur);
       await hydrateScoreImages(cur);
       await runDualGearTextAndLyricOcrOnScore(cur, false);
       await persistScoreToBrowserCache(cur);
       await selectScoreById(cur.id);
       showToast(`已按小节号顺序向「${cur.title}」追加 ${items.length} 页（现共 ${cur.measures.length} 小节）！`);
       return;
      }
     }
     _pendingMultiImageItems = items;
     const listEl = document.getElementById('multiRouterCardsList');
     listEl.innerHTML = '';
     items.forEach((it, idx) => {
      const row = document.createElement('div');
      row.className = 'p-2.5 rounded-2xl bg-white border border-black/[0.08] flex items-center justify-between gap-3';
      row.innerHTML = `
       <div class="flex items-center gap-2.5 min-w-0">
        <img src="${it.hdDataUrl}" alt="" class="w-11 h-14 object-cover rounded-lg border border-black/10 shrink-0" />
        <div class="min-w-0">
         <div class="text-[12px] font-semibold text-[#1D1D1F] truncate">${it.name}</div>
         <div class="text-[10.5px] text-[#6E6E73] truncate">预检约 ${it.omrScan.measures.length} 小节</div>
        </div>
       </div>
       <div class="flex items-center gap-2 shrink-0 text-[11px]">
        <label class="flex items-center gap-1 bg-[#F5F5F7] px-2 py-1 rounded-lg">
         <span class="text-[#6E6E73]">起始小节</span>
         <input type="number" data-rbaridx="${idx}" value="${it.detectedStartBar}" min="1" max="999" class="w-11 text-center font-mono font-bold text-[#0071E3] bg-transparent outline-none" />
        </label>
        <select data-rgrpidx="${idx}" class="h-7 px-2 rounded-lg bg-[#F5F5F7] font-semibold text-[#1D1D1F] outline-none">
         <option value="1">归属曲目 1</option>
         <option value="2">归属曲目 2</option>
         <option value="3">归属曲目 3</option>
         <option value="4">归属曲目 4</option>
         <option value="5">归属曲目 5</option>
        </select>
       </div>`;
      listEl.appendChild(row);
     });
     listEl.querySelectorAll('[data-rbaridx]').forEach((inp) => {
      inp.addEventListener('input', (e) => {
       const k = Number(e.target.dataset.rbaridx);
       if (_pendingMultiImageItems[k]) _pendingMultiImageItems[k].detectedStartBar = Number(e.target.value) || 1;
      });
     });
     listEl.querySelectorAll('[data-rgrpidx]').forEach((sel) => {
      sel.addEventListener('change', (e) => {
       const k = Number(e.target.dataset.rgrpidx);
       if (_pendingMultiImageItems[k]) _pendingMultiImageItems[k].groupSlot = Number(e.target.value) || 1;
      });
     });
     const modal = document.getElementById('modalMultiImageRouter');
     modal.classList.remove('hidden');
     modal.classList.add('flex');
    }
    function closeMultiRouterModal() {
     const modal = document.getElementById('modalMultiImageRouter');
     modal.classList.add('hidden');
     modal.classList.remove('flex');
    }
    document.getElementById('btnCloseMultiRouter').addEventListener('click', closeMultiRouterModal);
    document.getElementById('btnRouteMergeSorted').addEventListener('click', async () => {
     if (!_pendingMultiImageItems.length) return;
     closeMultiRouterModal();
     const sorted = [..._pendingMultiImageItems].sort((a, b) => (a.detectedStartBar - b.detectedStartBar) || (a.origOrder - b.origOrder));
     const mergedScore = await buildAndSaveScoreFromScannedPages(sorted, sorted[0].name);
     if (mergedScore) {
      await selectScoreById(mergedScore.id);
      renderVaultBar();
      showToast(`已按起始小节号自动排好 ${sorted.length} 页并合并为「${mergedScore.title}」(${mergedScore.measures.length} 小节)！`);
     }
    });
    document.getElementById('btnRouteSplitEach').addEventListener('click', async () => {
     if (!_pendingMultiImageItems.length) return;
     closeMultiRouterModal();
     let firstCreated = null;
     for (let i = _pendingMultiImageItems.length - 1; i >= 0; i--) {
      const sc = await buildAndSaveScoreFromScannedPages([_pendingMultiImageItems[i]], _pendingMultiImageItems[i].name);
      if (i === 0) firstCreated = sc;
     }
     renderVaultBar();
     document.getElementById('vaultCollapsibleBar').classList.remove('hidden');
     document.getElementById('vaultCollapsibleBar').classList.add('flex');
     if (firstCreated) await selectScoreById(firstCreated.id);
     showToast(`已将 ${_pendingMultiImageItems.length} 张曲谱分别独立识别并存入顶部「本地谱库」！`);
    });
    document.getElementById('btnRouteCustomGroups').addEventListener('click', async () => {
     if (!_pendingMultiImageItems.length) return;
     closeMultiRouterModal();
     const groups = new Map();
     _pendingMultiImageItems.forEach((it) => {
      const g = it.groupSlot || 1;
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(it);
     });
     let firstCreated = null;
     const keys = Array.from(groups.keys()).sort((a, b) => b - a);
     for (const k of keys) {
      const arr = groups.get(k).sort((a, b) => (a.detectedStartBar - b.detectedStartBar) || (a.origOrder - b.origOrder));
      const sc = await buildAndSaveScoreFromScannedPages(arr, `曲目${k}_${arr[0].name}`);
      firstCreated = sc;
     }
     renderVaultBar();
     document.getElementById('vaultCollapsibleBar').classList.remove('hidden');
     document.getElementById('vaultCollapsibleBar').classList.add('flex');
     if (firstCreated) await selectScoreById(firstCreated.id);
     showToast(`已按自定义分组生成 ${groups.size} 首曲谱并存入本地谱库！`);
    });
    document.getElementById('btnAppendScorePages').addEventListener('click', () => document.getElementById('fileInputAppendPages').click());
    document.getElementById('fileInputAppendPages').addEventListener('change', async (e) => {
     const picked = Array.from(e.target.files || []);
     e.target.value = '';
     if (!picked.length) return;
     const kinds = await Promise.all(picked.map(f => sniffUniversalScoreKind(f)));
     if(getActiveScore().matteOnly && kinds.every(k=>k==='pdf'||k==='image')){
      try{await importRasterScorePages(picked.map((file,i)=>({file,kind:kinds[i]})),true,getActiveScore());}
      catch(err){showToast(`追加失败：${err.message}`);}finally{setLiveImportBanner(false);}return;
     }
     if (kinds.every(k => k === 'image')) {
      await openMultiImageRouterModal(picked, true);
     } else {
      await handleUserImportedFiles(picked);
     }
    });
    function refreshBatchAnomalySummary() {
     const s = getActiveScore();
     const badge = document.getElementById('batchAnomalyBadge');
     const desc = document.getElementById('batchAnomalySummary');
     const toInp = document.getElementById('batchToBar');
     if (!s || !s.measures) return;
     if (toInp) toInp.value = String(s.measures.length);
     let multiSameCols = 0, pluckXCount = 0;
     s.measures.forEach((m) => {
      (m.events || []).forEach((ev) => {
       if (ev.isRestEvent || !ev.notes) return;
       if (ev.notes.length >= 4) {
        const nonDead = ev.notes.filter(n => !n.isDead);
        if (nonDead.length >= 4 && new Set(nonDead.map(n => n.fret)).size === 1) multiSameCols++;
       }
       ev.notes.forEach((n) => { if (n.isDead) pluckXCount++; });
      });
     });
     if (badge) {
      badge.textContent = multiSameCols > 0 ? `检出 ${multiSameCols} 处疑似扫弦列` : (pluckXCount > 0 ? `含 ${pluckXCount} 颗 × 叉号` : '谱面干净就绪');
     }
     if (desc) {
      desc.textContent = multiSameCols > 0
       ? `检测到 ${multiSameCols} 处同拍 ≥4 弦相同数字列（常见于竖向扫弦线误识），可点下方按钮一键转为和弦扫弦，支持随时撤销。`
       : `当前共 ${s.measures.length} 小节（含 ${pluckXCount} 颗 × 记号），可按小节范围批量修改任意弦品、扫弦或泛音。`;
     }
    }
    function populateEventWithMeasureChordVoicing(ev, measure, score, techName) {
     const numStrings = (TUNING_PRESETS[score.tuningKey] && TUNING_PRESETS[score.tuningKey].strings) || 6;
     const diag = measure._smartDiagram || buildSmartChordDiagram(measure.chord || 'C', measure, score);
     const newNotes = [];
     for (let str = 1; str <= numStrings; str++) {
      const colIdx = numStrings - str;
      const f = diag && diag.frets ? diag.frets[colIdx] : 0;
      if (f !== undefined && f >= 0) {
       newNotes.push({ str, fret: f, isDead: false });
      }
     }
     if (newNotes.length) {
      ev.notes = newNotes.sort((a, b) => b.str - a.str);
      ev.tech = techName;
      ev.isRestEvent = false;
     }
    }
    document.getElementById('btnBatchFixStrumDown').addEventListener('click', () => {
     const s = getActiveScore();
     pushUndoSnapshot();
     let fixed = 0;
     s.measures.forEach((m) => {
      (m.events || []).forEach((ev) => {
       if (ev.isRestEvent || !ev.notes || ev.notes.length < 4) return;
       const nonDead = ev.notes.filter(n => !n.isDead);
       if (nonDead.length >= 4 && new Set(nonDead.map(n => n.fret)).size <= 2) {
        populateEventWithMeasureChordVoicing(ev, m, s, 'strum_down');
        fixed++;
       }
      });
     });
     refreshAllScoreChordsAndDiagrams(s);
     persistScoreToBrowserCache(s);
     refreshBatchAnomalySummary();
     renderManualEditorPanel();
     syncTransportUI();
     showToast(fixed > 0 ? `已将 ${fixed} 处多弦列一键清洗为「↓ 和弦下扫」（可点撤销还原）` : '未发现需要清洗的多弦疑似误识列');
    });
    document.getElementById('btnBatchExpandPluckX').addEventListener('click', () => {
     const s = getActiveScore();
     pushUndoSnapshot();
     let expanded = 0;
     s.measures.forEach((m) => {
      (m.events || []).forEach((ev) => {
       if (ev.isRestEvent || !ev.notes) return;
       if (ev.notes.length <= 2) {
        ev.notes.forEach((n) => {
         if (n.isDead) {
          n.fret = resolveChordFretForString(m, s, n.str);
          n.isDead = false;
          n.isPluckX = false;
          expanded++;
         }
        });
       }
      });
     });
     refreshAllScoreChordsAndDiagrams(s);
     persistScoreToBrowserCache(s);
     refreshBatchAnomalySummary();
     renderManualEditorPanel();
     syncTransportUI();
     showToast(expanded > 0 ? `已按上方和弦指型将 ${expanded} 颗弹唱 × 展开为真实品位数字！` : '当前谱面没有待展开的单音弹唱 × 记号');
    });
    document.getElementById('btnRunBatchReplace').addEventListener('click', () => {
     const s = getActiveScore();
     const fromB = Math.max(1, Number(document.getElementById('batchFromBar').value) || 1);
     const toB = Math.max(fromB, Number(document.getElementById('batchToBar').value) || s.measures.length);
     const srcStr = document.getElementById('batchSrcStr').value;
     const rawVal = (document.getElementById('batchSrcVal').value || '').trim();
     const act = document.getElementById('batchTargetAct').value;
     const targetFret = Math.max(0, Math.min(24, Number(document.getElementById('batchTargetFret').value) || 0));
     pushUndoSnapshot();
     let hitCount = 0;
     const matchNoteVal = (n) => {
      if (rawVal === '*' || rawVal === '') return true;
      if (rawVal === '×' || rawVal.toLowerCase() === 'x') return Boolean(n.isDead);
      const num = Number(rawVal);
      return !Number.isNaN(num) && !n.isDead && n.fret === num;
     };
     s.measures.forEach((m) => {
      if (m.bar < fromB || m.bar > toB) return;
      (m.events || []).forEach((ev) => {
       if (ev.isRestEvent || !ev.notes || !ev.notes.length) return;
       if (srcStr === 'multi4') {
        if (ev.notes.length >= 4 && ev.notes.some(matchNoteVal)) {
         if (act === 'to_strum_down') populateEventWithMeasureChordVoicing(ev, m, s, 'strum_down');
         else if (act === 'to_strum_up') populateEventWithMeasureChordVoicing(ev, m, s, 'strum_up');
         else if (act === 'keep_bass') {
          const bass = [...ev.notes].sort((a, b) => b.str - a.str)[0];
          ev.notes = bass ? [bass] : ev.notes;
         } else if (act === 'to_dead_x') ev.notes.forEach(n => { n.isDead = true; });
         else if (act === 'set_fret') ev.notes.forEach(n => { n.isDead = false; n.fret = targetFret; });
         else if (act === 'delete_note') { ev.notes = []; ev.isRestEvent = true; }
         hitCount++;
        }
        return;
       }
       const targetStrNum = srcStr === 'any' ? -1 : Number(srcStr);
       if (act === 'to_strum_down' || act === 'to_strum_up') {
        if (ev.notes.some(n => (targetStrNum < 0 || n.str === targetStrNum) && matchNoteVal(n))) {
         populateEventWithMeasureChordVoicing(ev, m, s, act === 'to_strum_down' ? 'strum_down' : 'strum_up');
         hitCount++;
        }
        return;
       }
       if (act === 'keep_bass' && ev.notes.length > 1 && ev.notes.some(n => (targetStrNum < 0 || n.str === targetStrNum) && matchNoteVal(n))) {
        const bass = [...ev.notes].sort((a, b) => b.str - a.str)[0];
        ev.notes = [bass];
        hitCount++;
        return;
       }
       const kept = [];
       ev.notes.forEach((n) => {
        const matched = (targetStrNum < 0 || n.str === targetStrNum) && matchNoteVal(n);
        if (!matched) { kept.push(n); return; }
        hitCount++;
        if (act === 'delete_note') return;
        if (act === 'set_fret') { n.isDead = false; n.isPluckX = false; n.fret = targetFret; }
        else if (act === 'to_dead_x') { n.isDead = true; }
        else if (act === 'to_harmonic') { n.isDead = false; ev.tech = 'harmonic'; }
        kept.push(n);
       });
       ev.notes = kept;
       if (!ev.notes.length) ev.isRestEvent = true;
      });
     });
     refreshAllScoreChordsAndDiagrams(s);
     persistScoreToBrowserCache(s);
     refreshBatchAnomalySummary();
     renderManualEditorPanel();
     syncTransportUI();
     showToast(hitCount > 0 ? `批量替换完成：共更新 ${hitCount} 处匹配项（支持一键撤销）` : '指定小节范围内未找到匹配的弦品项');
    });
    function syncGiantAndLayoutButtonsUI() {
     const is1Bar = state.barsPerRowMode === '1bar';
     const gBtn = document.getElementById('btnToggleGiant1Bar');
     const gTxt = document.getElementById('giant1BarBtnText');
     if (gBtn) {
      gBtn.className = is1Bar
       ? 'h-7 px-2.5 rounded-full bg-[#0071E3] text-white text-[10.5px] font-semibold flex items-center gap-1 shadow-sm apple-transition shrink-0'
       : 'h-7 px-2.5 rounded-full bg-white hover:bg-black/[0.04] border border-black/[0.08] text-[10.5px] font-semibold text-[#1D1D1F] flex items-center gap-1 shadow-sm apple-transition shrink-0';
     }
     if (gTxt) gTxt.textContent = is1Bar ? '1小节霸屏:开' : '1小节巨幅';
     document.querySelectorAll('.bar-layout-btn').forEach((b) => {
      const on = b.dataset.barlayout === state.barsPerRowMode;
      b.className = on
       ? 'bar-layout-btn py-1.5 rounded-lg bg-[#1D1D1F] text-white text-[10.5px] font-semibold'
       : 'bar-layout-btn py-1.5 rounded-lg bg-white border border-black/[0.06] text-[#1D1D1F] text-[10.5px] font-medium';
     });
     const pctNow = Math.round(state.scoreScale * 100);
     document.querySelectorAll('.zoom-preset-btn').forEach((b) => {
      const on = Number(b.dataset.zoompreset) === pctNow;
      b.className = on
       ? 'zoom-preset-btn py-1 rounded-lg bg-[#0071E3] text-white text-[10.5px] font-semibold'
       : 'zoom-preset-btn py-1 rounded-lg bg-white border border-black/[0.06] text-[#1D1D1F] text-[10.5px] font-medium';
     });
    }
    document.getElementById('btnToggleGiant1Bar').addEventListener('click', () => {
     state.barsPerRowMode = state.barsPerRowMode === '1bar' ? 'auto' : '1bar';
     syncGiantAndLayoutButtonsUI();
     resizeStage();
     showToast(state.barsPerRowMode === '1bar' ? '已开启「1小节巨幅霸屏」：单小节 100% 撑满全屏，横竖屏皆清晰醒目！' : '已切回智能多小节排版视图');
    });
    document.querySelectorAll('.bar-layout-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.barsPerRowMode = b.dataset.barlayout;
      syncGiantAndLayoutButtonsUI();
      resizeStage();
     });
    });
    document.querySelectorAll('.zoom-preset-btn').forEach((b) => {
     b.addEventListener('click', () => {
      const v = Number(b.dataset.zoompreset) || 100;
      state.scoreScale = v / 100;
      const sl = document.getElementById('sliderScoreScale');
      const lb = document.getElementById('scoreScaleLabel');
      if (sl) sl.value = String(v);
      if (lb) lb.textContent = `${v}%`;
      syncGiantAndLayoutButtonsUI();
      syncTransportUI();
     });
    });
    document.getElementById('sliderStandingScale').addEventListener('input', (e) => {
     const v = Number(e.target.value) || 160;
     state.standingScale = v / 100;
     document.getElementById('standingScaleLabel').textContent = `${v}%`;
     if (state.cameraMode !== 'standing') {
      state.cameraMode = 'standing';
      state.renderSource = 'engraved';
      syncRenderSourceButtons();
      syncStandingAndFxUI();
     }
     syncTransportUI();
    });
    bindSwitch('toggleStandingPureAlpha', 'standingPureAlpha');
    document.getElementById('toggleEraseColorStamps').addEventListener('click', (e) => {
     state.eraseColorStamps = !state.eraseColorStamps;
     e.currentTarget.classList.toggle('active', state.eraseColorStamps);
     e.currentTarget.setAttribute('aria-checked', String(state.eraseColorStamps));
     transparentMatteCache.clear();
     syncTransportUI();
    });
    const bindCropSlider = (id, lblId, key, suffix = '%') => {
     const el = document.getElementById(id);
     const lb = document.getElementById(lblId);
     if (!el) return;
     el.addEventListener('input', (e) => {
      const val = Number(e.target.value) || 0;
      state.cropMargins[key] = val;
      if (lb) lb.textContent = val === 0 && (key === 'top' || key === 'bottom') ? '自动' : `${val}${suffix}`;
      transparentMatteCache.clear();
      syncTransportUI();
     });
    };
    bindCropSlider('sliderCropTop', 'lblCropTop', 'top');
    bindCropSlider('sliderCropBot', 'lblCropBot', 'bottom');
    bindCropSlider('sliderCropLeft', 'lblCropLeft', 'left');
    bindCropSlider('sliderCropRight', 'lblCropRight', 'right');
    document.getElementById('sliderRowPadTop').addEventListener('input', (e) => {
     const v = Number(e.target.value) || 0;
     state.rowPadOffsets.top = v;
     document.getElementById('lblRowPadTop').textContent = `${v >= 0 ? '+' : ''}${v}%`;
     syncTransportUI();
    });
    document.getElementById('sliderRowPadBot').addEventListener('input', (e) => {
     const v = Number(e.target.value) || 0;
     state.rowPadOffsets.bottom = v;
     document.getElementById('lblRowPadBot').textContent = `${v >= 0 ? '+' : ''}${v}%`;
     syncTransportUI();
    });
    document.getElementById('btnResetCropMargins').addEventListener('click', () => {
     state.cropMargins = { top: 0, bottom: 0, left: 0, right: 0 };
     state.rowPadOffsets = { top: 4, bottom: 4 };
     ['sliderCropTop', 'sliderCropBot', 'sliderCropLeft', 'sliderCropRight'].forEach(id => { document.getElementById(id).value = '0'; });
     document.getElementById('lblCropTop').textContent = '自动';
     document.getElementById('lblCropBot').textContent = '自动';
     document.getElementById('lblCropLeft').textContent = '0%';
     document.getElementById('lblCropRight').textContent = '0%';
     document.getElementById('sliderRowPadTop').value = '4';
     document.getElementById('sliderRowPadBot').value = '4';
     document.getElementById('lblRowPadTop').textContent = '+4%';
     document.getElementById('lblRowPadBot').textContent = '+4%';
     transparentMatteCache.clear();
     syncTransportUI();
     showToast('已重置四边透明裁切与单行上下微调边距');
    });
    document.getElementById('btnLoadNeuralOcrPlugin').addEventListener('click', async () => {
     await loadOrCacheNeuralOcrPlugin();
     await runDualGearTextAndLyricOcrOnScore(getActiveScore(), true);
    });
    document.getElementById('btnReOcrActiveScore').addEventListener('click', async () => {
     await runDualGearTextAndLyricOcrOnScore(getActiveScore(), true);
    });
    const _origSyncQuickPad = syncOnScoreQuickPadUI;
    syncOnScoreQuickPadUI = function() {
     _origSyncQuickPad();
     refreshBatchAnomalySummary();
     const s = getActiveScore();
     const m = s && s.measures && s.measures[state.edSelectedBarIdx];
     const ev = m && m.events && m.events[state.edSelectedEvIdx];
     const evInp = document.getElementById('quickEvLyricInput');
     const barInp = document.getElementById('quickBarLyricsInput');
     if (evInp && ev) evInp.value = ev.lyric || '';
     if (barInp && m) barInp.value = (m.events || []).filter(x => !x.isRestEvent).map(x => x.lyric || '').join('');
    };
    document.getElementById('quickEvLyricInput').addEventListener('input', (e) => {
     const s = getActiveScore();
     const m = s.measures[state.edSelectedBarIdx];
     const ev = m && m.events[state.edSelectedEvIdx];
     if (!ev) return;
     ev.lyric = e.target.value;
     ev.lyricManual = true;
     persistScoreToBrowserCache(s);
     syncTransportUI();
    });
    document.getElementById('btnApplyBarLyrics').addEventListener('click', () => {
     const s = getActiveScore();
     const m = s.measures[state.edSelectedBarIdx];
     if (!m) return;
     const txt = (document.getElementById('quickBarLyricsInput').value || '').trim();
     pushUndoSnapshot();
     const chars = Array.from(txt);
     const playable = (m.events || []).filter(e => !e.isRestEvent);
     playable.forEach((ev, idx) => {
      ev.lyric = chars[idx] || '';
      ev.lyricManual = true;
     });
     persistScoreToBrowserCache(s);
     syncOnScoreQuickPadUI();
     syncTransportUI();
     showToast(`已将「${txt || '空'}」逐拍填入第 ${m.bar} 小节唱词！`);
    });
    function syncAllMetronomeUI() {
     const on = Boolean(state.metronomeEnabled);
     const btn = document.getElementById('btnMetronomeToggle');
     const lbl = document.getElementById('metronomeBtnLabel');
     const sw = document.getElementById('toggleMetronomeSound');
     const dot = document.getElementById('metroHeaderDot');
     if (lbl) lbl.textContent = on ? '节拍器:开' : '节拍器:关';
     if (btn) {
      btn.className = on
       ? 'h-7 px-2 rounded-lg bg-[#0071E3] text-white text-[10.5px] font-semibold flex items-center gap-1 shadow-sm apple-transition'
       : 'h-7 px-2 rounded-lg bg-black/[0.05] hover:bg-black/[0.09] text-[10.5px] font-semibold text-[#1D1D1F] flex items-center gap-1 apple-transition';
     }
     if (sw) {
      sw.classList.toggle('active', on);
      sw.setAttribute('aria-checked', String(on));
     }
     if (dot) {
      dot.className = on ? 'w-2 h-2 rounded-full bg-[#0071E3]' : 'w-2 h-2 rounded-full bg-[#86868B]';
     }
    }
    function formatBpmDisplay(bpmVal) {
     const n = Math.max(30, Math.min(260, Number(bpmVal) || 96));
     const one = Math.round(n * 10) / 10;
     return Math.abs(one - Math.round(one)) < 0.05 ? Math.round(one) : one;
    }
    function applyUnifiedScoreBpm(newBpm, toastMsg = '', opts = {}) {
     const s = getActiveScore();
     if (!s) return;
     const clamped = Math.max(30, Math.min(240, formatBpmDisplay(newBpm || 80)));
     s.bpm = clamped;
     if (!opts.keepEditBpm) {
      s.editBpm = clamped;
     }
     if (s.audioSync && typeof s.audioSync === 'object') {
      s.audioSync.baseBpm = clamped;
     }
     s.bpmAutoAssigned = false;
     const inp = document.getElementById('stageBpmDirectInput');
     if (inp && document.activeElement !== inp) inp.value = String(clamped);
     const sl = document.getElementById('sliderBpm');
     if (sl) sl.value = String(Math.min(220, Math.max(40, clamped)));
     const br = document.getElementById('bpmBigReadout');
     if (br) br.textContent = `${clamped} BPM`;
     const hb = document.getElementById('headerTempoBadge');
     if (hb) hb.textContent = String(clamped);
     const vb = document.getElementById('vidBpmReadout');
     if (vb) vb.textContent = `${formatBpmDisplay(s.editBpm || clamped)} BPM`;
     const lcdB = document.getElementById('osfLcdBpm');
     if (lcdB) lcdB.textContent = String(clamped);
     document.querySelectorAll('.stage-bpm-preset').forEach((b) => {
      const active = Math.abs(Number(b.dataset.quickbpm) - clamped) < 0.1;
      b.className = active
       ? 'stage-bpm-preset h-6 px-2 rounded bg-[#0071E3] text-white font-mono font-bold'
       : 'stage-bpm-preset h-6 px-2 rounded bg-[#F5F5F7] hover:bg-[#0071E3]/12 text-[#1D1D1F] font-mono font-semibold';
     });
     persistScoreToBrowserCache(s);
     syncTransportUI();
     if (typeof syncVideoStudioDurationToActiveScore === 'function') {
      syncVideoStudioDurationToActiveScore(false);
     }
     if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function' && typeof getVideoStudioCurrentTime === 'function') {
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     }
     if (window.TimelineDock && typeof window.TimelineDock.refresh === 'function') {
      window.TimelineDock.refresh();
     }
     if (window.WorkbenchShell && typeof window.WorkbenchShell.updateLcd === 'function') {
      window.WorkbenchShell.updateLcd(s, state.currentTimeSec || 0);
     }
     if (window.StageDirectEditor && typeof window.StageDirectEditor.scheduleSyncOverlay === 'function') {
      window.StageDirectEditor.scheduleSyncOverlay(false);
     }
     if (window.OsfTempoSync && typeof window.OsfTempoSync.refreshBanner === 'function') {
      window.OsfTempoSync.refreshBanner();
     }
     if (toastMsg) showToast(toastMsg);
    }
    function applyVideoSyncEditBpm(newBpm, toastMsg = '') {
     const s = getActiveScore();
     if (!s) return;
     const clamped = Math.max(30, Math.min(260, formatBpmDisplay(newBpm || s.bpm || 96)));
     s.editBpm = clamped;
     const vb = document.getElementById('vidBpmReadout');
     if (vb) vb.textContent = `${clamped} BPM`;
     persistScoreToBrowserCache(s);
     if (typeof syncVideoStudioDurationToActiveScore === 'function') {
      syncVideoStudioDurationToActiveScore(false);
     }
     if (state.videoStudioInitialized && typeof renderVideoCompositeFrame === 'function' && typeof getVideoStudioCurrentTime === 'function') {
      renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     }
     if (window.TimelineDock && typeof window.TimelineDock.refresh === 'function') {
      window.TimelineDock.refresh();
     }
     if (window.StageDirectEditor && typeof window.StageDirectEditor.scheduleSyncOverlay === 'function') {
      window.StageDirectEditor.scheduleSyncOverlay(false);
     }
     if (window.OsfTempoSync && typeof window.OsfTempoSync.refreshBanner === 'function') {
      window.OsfTempoSync.refreshBanner();
     }
     if (toastMsg) showToast(toastMsg);
    }
    if (typeof window !== 'undefined') {
     window.formatBpmDisplay = formatBpmDisplay;
     window.applyUnifiedScoreBpm = applyUnifiedScoreBpm;
     window.applyVideoSyncEditBpm = applyVideoSyncEditBpm;
    }
    function syncStandingInstUI() {
     const s = getActiveScore();
     const eff = resolveActiveStandingVisualizerKind(s);
     const mapNames = {
      auto: '随谱',
      staff5_stage: '五线视奏',
      jianpu_stage: '简谱视奏',
      piano_waterfall: '钢琴瀑布',
      piano_imprint: '定格琴键',
      ...drumStageModes,
      guitar_grid: '吉他把位'
     };
     const lbl = document.getElementById('standingInstShortLabel');
     if (lbl) {
      const mode = state.standingInstrumentMode || 'auto';
      lbl.textContent = mode === 'auto' ? `形态:${mapNames[eff] || '随谱'}` : `形态:${mapNames[mode]}`;
     }
     document.querySelectorAll('.st-inst-btn').forEach((b) => {
      const on = b.dataset.stinst === (state.standingInstrumentMode || 'auto');
      b.className = on
       ? 'st-inst-btn py-1 rounded-lg bg-[#1D1D1F] text-white text-[10px] font-semibold'
       : 'st-inst-btn py-1 rounded-lg bg-white border border-black/[0.08] text-[#1D1D1F] text-[10px] font-medium';
     });
    }
    function applyQuickGiantScalePreset(pct) {
     const mul = pct / 100;
     if (state.cameraMode === 'standing') {
      state.standingScale = mul;
      const slSt = document.getElementById('sliderStandingScale');
      const lbSt = document.getElementById('standingScaleLabel');
      if (slSt) slSt.value = String(pct);
      if (lbSt) lbSt.textContent = `${pct}%`;
     } else {
      state.scoreScale = mul;
      if (pct >= 200) state.barsPerRowMode = '1bar';
      const slSc = document.getElementById('sliderScoreScale');
      const lbSc = document.getElementById('scoreScaleLabel');
      if (slSc) slSc.value = String(pct);
      if (lbSc) lbSc.textContent = `${pct}%`;
      syncGiantAndLayoutButtonsUI();
     }
     state.vidOvBox.scale = Math.min(3.6, Math.max(0.45, mul));
     const slVo = document.getElementById('sliderVidOvScale');
     const lbVo = document.getElementById('vidOvScaleLabel');
     if (slVo) slVo.value = String(Math.round(state.vidOvBox.scale * 100));
     if (lbVo) lbVo.textContent = `${Math.round(state.vidOvBox.scale * 100)}%`;
     document.querySelectorAll('.stage-giant-preset').forEach((b) => {
      const on = Number(b.dataset.quickgiant) === pct;
      b.className = on
       ? 'stage-giant-preset h-6 px-1.5 rounded bg-[#0071E3] text-white font-mono font-bold'
       : 'stage-giant-preset h-6 px-1.5 rounded bg-[#F5F5F7] text-[#1D1D1F] font-mono font-medium';
     });
     syncTransportUI();
     showToast(`已切换至 ${pct}% 巨幅比例（主舞台与视频叠谱同步生效）`);
    }
    document.getElementById('btnCycleStandingInstrument').addEventListener('click', () => {
     const order = ['auto', 'staff5_stage', 'jianpu_stage', 'guitar_grid', 'piano_waterfall', 'piano_imprint', 'drum_hybrid', 'drum_pad', 'drum_lanes'];
     const cur = state.standingInstrumentMode || 'auto';
     state.standingInstrumentMode = order[(order.indexOf(cur) + 1) % order.length];
     if (state.cameraMode !== 'standing') {
      state.cameraMode = 'standing';
     }
     syncStandingInstUI();
     syncStandingAndFxUI();
     syncTransportUI();
     const names = { auto: '随曲谱选择', staff5_stage: '五线谱视奏', jianpu_stage: '简谱视奏', piano_waterfall: '钢琴瀑布流', piano_imprint: '定格琴键', guitar_grid: '吉他指板', ...drumStageModes };
     showToast(`已切换图形谱形态：${names[state.standingInstrumentMode]||'鼓点轨迹'}`);
    });
    document.querySelectorAll('.st-inst-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.standingInstrumentMode = b.dataset.stinst || 'auto';
      state.cameraMode = 'standing';
      syncStandingInstUI();
      syncStandingAndFxUI();
      syncTransportUI();
     });
    });
    document.getElementById('btnMetronomeToggle').addEventListener('click', () => {
     state.metronomeEnabled = !state.metronomeEnabled;
     if (typeof ensureScoreAudioSync === 'function') {
      ensureScoreAudioSync(getActiveScore()).mix.metroMuted = !state.metronomeEnabled;
     }
     syncAllMetronomeUI();
     if (window.TimelineDock && typeof window.TimelineDock.refresh === 'function') window.TimelineDock.refresh();
     if (window.WorkbenchShell && typeof window.WorkbenchShell.refresh === 'function') window.WorkbenchShell.refresh();
     if (state.metronomeEnabled) playMetronomeWoodblockClick(true);
     showToast(state.metronomeEnabled ? `已开启节拍器滴答声 (${getActiveScore().bpm} BPM)` : '已关闭节拍器滴答声');
    });
    document.getElementById('toggleMetronomeSound').addEventListener('click', () => setTimeout(syncAllMetronomeUI, 0));
    document.getElementById('btnStageBpmMinus5').addEventListener('click', () => applyUnifiedScoreBpm(getActiveScore().bpm - 5));
    document.getElementById('btnStageBpmPlus5').addEventListener('click', () => applyUnifiedScoreBpm(getActiveScore().bpm + 5));
    document.getElementById('stageBpmDirectInput').addEventListener('change', (e) => applyUnifiedScoreBpm(e.target.value, `已设定速度为 ${e.target.value} BPM`));
    document.querySelectorAll('.stage-bpm-preset').forEach((b) => {
     b.addEventListener('click', () => applyUnifiedScoreBpm(Number(b.dataset.quickbpm), `已一键切换节拍速度为 ${b.dataset.quickbpm} BPM`));
    });
    document.getElementById('btnStageTapTempo').addEventListener('click', () => {
     const now = performance.now();
     state._tapTempoStamps = (state._tapTempoStamps || []).filter(t => now - t < 2800);
     state._tapTempoStamps.push(now);
     if (state._tapTempoStamps.length >= 2) {
      const diffs = [];
      for (let i = 1; i < state._tapTempoStamps.length; i++) diffs.push(state._tapTempoStamps[i] - state._tapTempoStamps[i - 1]);
      const avgMs = diffs.reduce((a, v) => a + v, 0) / diffs.length;
      const tapBpm = Math.round(60000 / Math.max(240, avgMs));
      applyUnifiedScoreBpm(tapBpm, `点按测速：已锁定 ${tapBpm} BPM`);
     } else {
      playMetronomeWoodblockClick(true);
      showToast('请按您想要的节拍再点 1–3 次「点按测速」');
     }
    });
    document.querySelectorAll('.stage-giant-preset').forEach((b) => {
     b.addEventListener('click', () => applyQuickGiantScalePreset(Number(b.dataset.quickgiant)));
    });
    window.addEventListener('load', async () => {
     syncAllMetronomeUI();
     syncStandingInstUI();
     const initSc = getActiveScore();
     if (initSc) document.getElementById('stageBpmDirectInput').value = String(Math.round(initSc.bpm));
     syncGiantAndLayoutButtonsUI();
     refreshBatchAnomalySummary();
     syncStandingAndFxUI();
     detectSmartHardwareProfile();
     try {
      await initBrowserCacheVault();
     } catch (err) {
      console.warn('Cache vault init fallback:', err);
      try { await selectScoreById('public_domain_romance'); } catch (_) {}
     }
     refreshAllScoreChordsAndDiagrams(getActiveScore());
     syncFretboardButtonsUI();
     renderManualEditorPanel();
     if (!getActiveScore().designSettings && (window.innerWidth || 1280) < (window.innerHeight || 800) * 0.92) {
      autoMatchRatioToViewport(false);
     } else {
      resizeStage();
     }
     if ('ResizeObserver' in window) {
       const ro = new ResizeObserver(queueStageResize);
      if (outerBounds) ro.observe(outerBounds);
      const vOut = document.getElementById('vidPreviewOuter');
      if (vOut) ro.observe(vOut);
     }
     window.addEventListener('orientationchange', () => {
      setTimeout(() => {
       _lastStageFw = 0;
       resizeStage();
       resizeVideoStudioStage();
      }, 80);
     });
     runCloudVersionCheck(true);
    });
    const VOICE_MODE_SHORT = {
     merged:       '声部:单谱融合',
     dual_row:     '声部:上下双行',
     side_by_side: '声部:左右并排',
     v1_only:      '声部:仅1声部',
     v2_only:      '声部:仅2声部'
    };
    function syncMultiVoiceButtonsUI() {
     const s = getActiveScore();
     const mode = state.voiceDisplayMode || 'merged';
     const lbl = document.getElementById('voiceModeShortLabel');
     if (lbl) lbl.textContent = VOICE_MODE_SHORT[mode] || '声部:单谱融合';
     const badge = document.getElementById('multiVoiceCountBadge');
     if (badge && s && s.measures) {
      let maxV = 1;
      s.measures.forEach(m => { if (m.voiceStreams && m.voiceStreams.length > maxV) maxV = m.voiceStreams.length; });
      badge.textContent = maxV >= 2 ? `检出 ${maxV} 个独立声部` : '当前单声部谱';
     }
     document.querySelectorAll('.voice-mode-btn').forEach((b) => {
      const on = b.dataset.vmode === mode;
      const isSmall = b.dataset.vmode === 'v1_only' || b.dataset.vmode === 'v2_only';
      b.className = on
       ? `voice-mode-btn ${isSmall ? 'py-1 text-[10px]' : 'py-1.5 text-[10.5px]'} rounded-lg bg-[#0071E3] text-white font-semibold shadow-sm`
       : `voice-mode-btn ${isSmall ? 'py-1 text-[10px] text-[#6E6E73]' : 'py-1.5 text-[10.5px] text-[#1D1D1F]'} rounded-lg bg-white border border-black/[0.08] font-medium`;
     });
    }
    function applyVoiceDisplayMode(newMode, announce = true) {
     state.voiceDisplayMode = newMode || 'merged';
     const s = getActiveScore();
     if (s && typeof ensureVoiceSplitConfig === 'function') {
      const vs = ensureVoiceSplitConfig(s);
      if (state.voiceDisplayMode === 'dual_row' || state.voiceDisplayMode === 'side_by_side') {
       vs.enabled = true;
       vs.layout = state.voiceDisplayMode;
      } else {
       vs.enabled = false;
      }
     }
     syncScoreActiveVoiceEvents(s);
     syncMultiVoiceButtonsUI();
     if (typeof resizeStage === 'function') resizeStage();
     else syncTransportUI();
     if (window.StageDirectEditor?.renderDirectOverlay) window.StageDirectEditor.renderDirectOverlay();
     if (state.videoStudioInitialized) renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     if (announce) showToast(`已切换为：${VOICE_MODE_SHORT[state.voiceDisplayMode] || state.voiceDisplayMode}`);
    }
    const btnCycleVoice = document.getElementById('btnCycleVoiceMode');
    if (btnCycleVoice) {
     const order = ['merged', 'dual_row', 'side_by_side', 'v1_only', 'v2_only'];
     btnCycleVoice.addEventListener('click', () => {
      const idx = order.indexOf(state.voiceDisplayMode || 'merged');
      applyVoiceDisplayMode(order[(idx + 1) % order.length], true);
     });
    }
    document.querySelectorAll('.voice-mode-btn').forEach((b) => {
     b.addEventListener('click', () => applyVoiceDisplayMode(b.dataset.vmode, true));
    });
    const slVGap = document.getElementById('sliderVoiceGapScale');
    if (slVGap) {
     slVGap.addEventListener('input', (e) => {
      state.multiVoiceGapScale = Number(e.target.value) / 100;
      const l = document.getElementById('lblVoiceGap');
      if (l) l.textContent = `${e.target.value}%`;
      syncTransportUI();
     });
    }
    const slVSplit = document.getElementById('sliderVoiceSplitPct');
    if (slVSplit) {
     slVSplit.addEventListener('input', (e) => {
      state.multiVoiceSplitPct = Number(e.target.value);
      const l = document.getElementById('lblVoiceSplit');
      if (l) l.textContent = `${e.target.value}%`;
      syncTransportUI();
     });
    }
    function computeSmartDodgeForPair(outerEl, frameEl, activeDrawerEl) {
     if (!outerEl || !frameEl || !activeDrawerEl || activeDrawerEl.classList.contains('hidden')) {
      return { dx: 0, dy: 0 };
     }
     const or = outerEl.getBoundingClientRect();
     const fw = frameEl.offsetWidth || 0;
     const fh = frameEl.offsetHeight || 0;
     const dr = activeDrawerEl.getBoundingClientRect();
     if (or.width < 40 || or.height < 40 || fw < 20 || fh < 20 || dr.width < 20 || dr.height < 20) {
      return { dx: 0, dy: 0 };
     }
     const baseLeft   = or.left + (or.width - fw) * 0.5;
     const baseRight  = baseLeft + fw;
     const baseTop    = or.top + (or.height - fh) * 0.5;
     const baseBottom = baseTop + fh;
     let dx = 0, dy = 0;
     const isRightSidebar = (dr.left > or.left + or.width * 0.42) && (dr.height > or.height * 0.55);
     if (isRightSidebar) {
      const leftSlack = Math.max(0, (or.width - fw) * 0.5 - 8);
      const overlapX = baseRight - (dr.left - 10);
      if (overlapX > 0 && leftSlack > 6) {
       dx = -Math.min(leftSlack, overlapX);
      }
     } else {
      const topSlack = Math.max(0, (or.height - fh) * 0.5 - 6);
      const overlapY = baseBottom - (dr.top - 8);
      if (overlapY > 0 && topSlack > 8) {
       dy = -Math.min(topSlack, overlapY);
      }
     }
     return { dx, dy };
    }
    function applySmartStageAndVideoTransform() {
     const cOuter = document.getElementById('canvasOuterBounds');
     const cFrameEl = document.getElementById('canvasFrame');
     const inspDrw = document.getElementById('inspectorDrawer');
     const qPad = document.getElementById('onScoreQuickPad');
     const activeStageOverlay = (inspDrw && !inspDrw.classList.contains('hidden'))
      ? inspDrw
      : ((qPad && !qPad.classList.contains('hidden')) ? qPad : null);
     if (cFrameEl) {
      if (activeStageOverlay && !activeStageOverlay.dataset.userDraggedH && !activeStageOverlay.classList.contains('osf-drawer-minimized') && window.innerWidth < 1024) {
       const or1 = cOuter ? cOuter.getBoundingClientRect() : null;
       const fh1 = cFrameEl.offsetHeight || 0;
       const fw1 = cFrameEl.offsetWidth || 1;
       if (or1 && fw1 / Math.max(1, fh1) >= 1.2 && fh1 < or1.height * 0.78) {
        const minTopAfterDodge = or1.top + 6 + fh1;
        const drBtm = activeStageOverlay.getBoundingClientRect().bottom || (window.innerHeight - 56);
        const idealDrawerH = Math.floor(drBtm - minTopAfterDodge - 8);
        if (idealDrawerH >= 210 && idealDrawerH < window.innerHeight * 0.56) {
         activeStageOverlay.style.maxHeight = `${idealDrawerH}px`;
        }
       } else {
        activeStageOverlay.style.maxHeight = '';
       }
      }
      const dodge1 = computeSmartDodgeForPair(cOuter, cFrameEl, activeStageOverlay);
      const px1 = Math.round(dodge1.dx + (state.stageFreePan ? state.stageFreePan.x : 0));
      const py1 = Math.round(dodge1.dy + (state.stageFreePan ? state.stageFreePan.y : 0));
      const z1 = Math.max(0.5, Math.min(3.2, Number(state.stageViewportZoom) || 1.0));
      const t1 = [];
      if (px1 || py1) t1.push(`translate3d(${px1}px, ${py1}px, 0)`);
      if (Math.abs(z1 - 1) > 0.005) t1.push(`scale(${z1.toFixed(3)})`);
      cFrameEl.style.transform = t1.join(' ');
      const rst1 = document.getElementById('btnResetStageWinPan');
      if (rst1) rst1.classList.toggle('hidden', Math.hypot(state.stageFreePan.x, state.stageFreePan.y) < 3 && Math.abs(z1 - 1) < 0.01);
     }
     const vOuter = document.getElementById('vidPreviewOuter');
     const vFrameEl = document.getElementById('vidStageFrame');
     const vidDrw = document.getElementById('vidInspectorAside');
     if (vFrameEl) {
      const dodge2 = computeSmartDodgeForPair(vOuter, vFrameEl, vidDrw);
      const px2 = Math.round(dodge2.dx + (state.vidWindowPan ? state.vidWindowPan.x : 0));
      const py2 = Math.round(dodge2.dy + (state.vidWindowPan ? state.vidWindowPan.y : 0));
      const z2 = Math.max(0.45, Math.min(2.6, Number(state.vidViewportZoom) || 1.0));
      const t2 = [];
      if (px2 || py2) t2.push(`translate3d(${px2}px, ${py2}px, 0)`);
      if (Math.abs(z2 - 1) > 0.005) t2.push(`scale(${z2.toFixed(3)})`);
      vFrameEl.style.transform = t2.join(' ');
      const rst2 = document.getElementById('btnResetVidWinPan');
      if (rst2) rst2.classList.toggle('hidden', Math.hypot(state.vidWindowPan.x, state.vidWindowPan.y) < 3 && Math.abs(z2 - 1) < 0.01);
     }
    }
    if (typeof window !== 'undefined') window.applySmartStageAndVideoTransform = applySmartStageAndVideoTransform;
    document.querySelectorAll('.btn-toggle-drawer-min').forEach((b) => {
     b.addEventListener('click', () => requestAnimationFrame(applySmartStageAndVideoTransform));
    });
    window.addEventListener('mousemove', () => {
     if (document.querySelector('.osf-inspector-drawer:not(.hidden)')) applySmartStageAndVideoTransform();
    });
    window.addEventListener('touchmove', () => {
     if (document.querySelector('.osf-inspector-drawer:not(.hidden)')) applySmartStageAndVideoTransform();
    }, { passive: true });
    window.addEventListener('resize', () => requestAnimationFrame(applySmartStageAndVideoTransform));
    function bindFreeWindowDrag(handleEl, frameEl, panStateObj, resetBtnId, outerBlankEl = null) {
     if (!handleEl || !frameEl) return;
     let dragging = false, sx = 0, sy = 0, baseX = 0, baseY = 0;
     const getXY = (e) => {
      const t = e.touches && e.touches[0];
      return { x: t ? t.clientX : e.clientX, y: t ? t.clientY : e.clientY };
     };
     const startDrag = (e) => {
      if (e.target && e.target.id === resetBtnId) return;
      e.stopPropagation();
      const pt = getXY(e);
      dragging = true;
      sx = pt.x; sy = pt.y;
      baseX = panStateObj.x; baseY = panStateObj.y;
      frameEl.classList.add('osf-dragging-now');
     };
     const moveDrag = (e) => {
      if (!dragging) return;
      if (e.cancelable) e.preventDefault();
      const pt = getXY(e);
      const maxX = Math.max(140, window.innerWidth * 0.45);
      const maxY = Math.max(160, window.innerHeight * 0.45);
      panStateObj.x = Math.max(-maxX, Math.min(maxX, baseX + (pt.x - sx)));
      panStateObj.y = Math.max(-maxY, Math.min(maxY, baseY + (pt.y - sy)));
      applySmartStageAndVideoTransform();
     };
     const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      frameEl.classList.remove('osf-dragging-now');
     };
     handleEl.addEventListener('mousedown', startDrag);
     handleEl.addEventListener('touchstart', startDrag, { passive: true });
     if (outerBlankEl) {
      outerBlankEl.addEventListener('mousedown', (e) => { if (e.target === outerBlankEl) startDrag(e); });
      outerBlankEl.addEventListener('touchstart', (e) => { if (e.target === outerBlankEl) startDrag(e); }, { passive: true });
     }
     window.addEventListener('mousemove', moveDrag);
     window.addEventListener('touchmove', moveDrag, { passive: false });
     window.addEventListener('mouseup', endDrag);
     window.addEventListener('touchend', endDrag);
     const rstBtn = document.getElementById(resetBtnId);
     if (rstBtn) {
      rstBtn.addEventListener('click', (e) => {
       e.stopPropagation();
       panStateObj.x = 0;
       panStateObj.y = 0;
       if (resetBtnId === 'btnResetStageWinPan') state.stageViewportZoom = 1.0;
       if (resetBtnId === 'btnResetVidWinPan') state.vidViewportZoom = 1.0;
       applySmartStageAndVideoTransform();
       window.WorkbenchShell?.syncZoomControls?.();
      });
     }
    }
    bindFreeWindowDrag(
     document.getElementById('stageWinDragHandle'),
     document.getElementById('canvasFrame'),
     state.stageFreePan,
     'btnResetStageWinPan',
     document.getElementById('canvasOuterBounds')
    );
    bindFreeWindowDrag(
     document.getElementById('vidWinDragHandle'),
     document.getElementById('vidStageFrame'),
     state.vidWindowPan,
     'btnResetVidWinPan',
     document.getElementById('vidPreviewOuter')
    );
    syncMultiVoiceButtonsUI();
    function syncAllStaffModeButtonsUI() {
     const cur = state.staffMode || 'both';
     document.querySelectorAll('.staff-mode-btn').forEach((x) => {
      const on = x.dataset.staff === cur;
      const isSub = ['tab_jianpu', 'std_jianpu', 'tab'].includes(x.dataset.staff);
      x.className = on
       ? `staff-mode-btn ${isSub ? 'py-1 text-[10px]' : 'py-1.5 text-[10.5px]'} rounded-lg bg-[#1D1D1F] text-white font-semibold shadow-sm`
       : `staff-mode-btn ${isSub ? 'py-1 text-[10px]' : 'py-1.5 text-[10.5px]'} rounded-lg bg-white text-[#1D1D1F] font-medium border border-black/[0.06]`;
     });
     document.querySelectorAll('.staff-top-pill').forEach((p) => {
      const on = p.dataset.staff === cur && state.cameraMode !== 'standing';
      p.className = on
       ? 'staff-top-pill h-6 px-2 rounded-full bg-[#1D1D1F] text-white text-[10px] font-semibold apple-transition shadow-sm'
       : 'staff-top-pill h-6 px-2 rounded-full text-[#1D1D1F] hover:bg-black/[0.05] text-[10px] font-medium apple-transition';
     });
    }
    function applyStaffExpressionMode(mode, announce = true) {
     state.staffMode = mode || 'both';
     state.renderSource = 'engraved';
     if (state.cameraMode === 'standing') {
      state.cameraMode = 'page';
      if (typeof syncStandingAndFxUI === 'function') syncStandingAndFxUI();
     }
     syncAllStaffModeButtonsUI();
     resizeStage();
     syncTransportUI();
     if (state.videoStudioInitialized) renderVideoCompositeFrame(getVideoStudioCurrentTime(), false);
     if (announce) {
      const mNames = {
       both: '五线谱 + 六线谱',
       all3: '五线谱 + 六线谱 + 简谱 (三谱同显)',
       jianpu: '标准数字简谱 (支持多音叠音与首调移调)',
       standard: '纯五线谱',
       tab_jianpu: '六线谱 + 简谱对照',
       std_jianpu: '五线谱 + 简谱对照',
       tab: '纯六线 TAB'
      };
      showToast(`已切换谱面表达：${mNames[state.staffMode] || state.staffMode}`);
     }
    }
    document.querySelectorAll('.staff-top-pill, .staff-mode-btn').forEach((b) => {
     b.addEventListener('click', () => applyStaffExpressionMode(b.dataset.staff, true));
    });
    const selJpKey = document.getElementById('selectJianpuKeyMode');
    if (selJpKey) {
     selJpKey.addEventListener('change', (e) => {
      state.jianpuKeyMode = e.target.value || 'auto_movable';
      syncTransportUI();
      if (state.tapEditMode) syncOnScoreQuickPadUI();
      if (state.inspectorOpen && state.activeMobileTab === 'editor') renderManualEditorPanel();
     });
    }
    const selS5Helper = document.getElementById('selectStaff5NoteHelper');
    if (selS5Helper) {
     selS5Helper.addEventListener('change', (e) => {
      state.staff5NoteHelper = e.target.value || 'off';
      syncTransportUI();
     });
    }
    const selCapoBasis = document.getElementById('selectCapoPitchBasis');
    if (selCapoBasis) {
     selCapoBasis.addEventListener('change', (e) => {
      state.concertPitchStaff = (e.target.value === 'concert');
      syncTransportUI();
     });
    }
    function addSimultaneousChordNoteToActiveEvent() {
     const s = getActiveScore();
     if (!s || !s.measures || !s.measures.length) return;
     const m = s.measures[state.edSelectedBarIdx];
     const ev = m && m.events && m.events[state.edSelectedEvIdx];
     if (!ev) return;
     pushUndoSnapshot();
     ev.isRestEvent = false;
     ev.notes = ev.notes || [];
     const numStrings = (s.customTuningMidi && s.customTuningMidi.length) || (TUNING_PRESETS[s.tuningKey] && TUNING_PRESETS[s.tuningKey].strings) || 6;
     const used = new Set(ev.notes.map(n => n.str));
     let nextStr = 1;
     for (let st = 1; st <= numStrings; st++) {
      if (!used.has(st)) { nextStr = st; break; }
     }
     let nextFret = 0;
     if (used.has(nextStr)) {
      const ex = ev.notes.find(n => n.str === nextStr);
      nextFret = Math.min(24, ((ex && ex.fret) || 0) + 4);
     }
     const added = { str: nextStr, fret: nextFret, isDead: false };
     ev.notes.push(added);
     ev.notes.sort((a, b) => a.str - b.str);
     state.edSelectedStr = nextStr;
     state.edSelectedNoteIdx = Math.max(0, ev.notes.indexOf(added));
     commitEditedMeasureEvents(s, m);
     if (state.tapEditMode) syncOnScoreQuickPadUI();
     if (state.inspectorOpen && state.activeMobileTab === 'editor') renderManualEditorPanel();
     syncTransportUI();
     playGuitarNotes(ev, s);
     showToast(`已在当前拍叠加第 ${ev.notes.length} 个同时发音音符 (${nextStr}弦${nextFret}品)`);
    }
    const btnAddSimEd = document.getElementById('btnEdAddSimultaneousNote');
    if (btnAddSimEd) btnAddSimEd.addEventListener('click', addSimultaneousChordNoteToActiveEvent);
    const btnAddSimQp = document.getElementById('btnQuickAddChordNote');
    if (btnAddSimQp) btnAddSimQp.addEventListener('click', addSimultaneousChordNoteToActiveEvent);
    document.querySelectorAll('.q-inmode-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.quickInputMode = b.dataset.qinputmode || 'fret';
      syncOnScoreQuickPadUI();
     });
    });
    const syncJpQuickOctBtns = () => {
     const bDn = document.getElementById('btnQuickOctDown');
     const bUp = document.getElementById('btnQuickOctUp');
     const bSh = document.getElementById('btnQuickSharpToggle');
     if (bDn) bDn.className = state.quickJianpuOct < 0 ? 'px-1.5 py-0.5 rounded bg-[#0071E3] text-white font-bold' : 'px-1.5 py-0.5 rounded bg-[#F5F5F7] text-[#1D1D1F] font-bold';
     if (bUp) bUp.className = state.quickJianpuOct > 0 ? 'px-1.5 py-0.5 rounded bg-[#0071E3] text-white font-bold' : 'px-1.5 py-0.5 rounded bg-[#F5F5F7] text-[#1D1D1F] font-bold';
     if (bSh) bSh.className = state.quickJianpuSharp ? 'px-1.5 py-0.5 rounded bg-[#1D1D1F] text-white font-bold' : 'px-1.5 py-0.5 rounded bg-[#F5F5F7] text-[#1D1D1F] font-bold';
    };
    const bOctDn = document.getElementById('btnQuickOctDown');
    if (bOctDn) bOctDn.addEventListener('click', () => { state.quickJianpuOct = state.quickJianpuOct === -1 ? 0 : -1; syncJpQuickOctBtns(); });
    const bOctUp = document.getElementById('btnQuickOctUp');
    if (bOctUp) bOctUp.addEventListener('click', () => { state.quickJianpuOct = state.quickJianpuOct === 1 ? 0 : 1; syncJpQuickOctBtns(); });
    const bSharpT = document.getElementById('btnQuickSharpToggle');
    if (bSharpT) bSharpT.addEventListener('click', () => { state.quickJianpuSharp = !state.quickJianpuSharp; syncJpQuickOctBtns(); });
    const CHORD_SIMUL_PRESETS = {
     C:  [{ str: 5, fret: 3 }, { str: 4, fret: 2 }, { str: 3, fret: 0 }, { str: 2, fret: 1 }, { str: 1, fret: 0 }],
     G:  [{ str: 6, fret: 3 }, { str: 5, fret: 2 }, { str: 4, fret: 0 }, { str: 3, fret: 0 }, { str: 2, fret: 0 }, { str: 1, fret: 3 }],
     Am: [{ str: 5, fret: 0 }, { str: 4, fret: 2 }, { str: 3, fret: 2 }, { str: 2, fret: 1 }, { str: 1, fret: 0 }],
     Em: [{ str: 6, fret: 0 }, { str: 5, fret: 2 }, { str: 4, fret: 2 }, { str: 3, fret: 0 }, { str: 2, fret: 0 }, { str: 1, fret: 0 }],
     F:  [{ str: 6, fret: 1 }, { str: 5, fret: 3 }, { str: 4, fret: 3 }, { str: 3, fret: 2 }, { str: 2, fret: 1 }, { str: 1, fret: 1 }],
     Dm: [{ str: 4, fret: 0 }, { str: 3, fret: 2 }, { str: 2, fret: 3 }, { str: 1, fret: 1 }],
     D:  [{ str: 4, fret: 0 }, { str: 3, fret: 2 }, { str: 2, fret: 3 }, { str: 1, fret: 2 }]
    };
    document.querySelectorAll('.ed-chord-preset-btn').forEach((btn) => {
     btn.addEventListener('click', () => {
      const cname = btn.dataset.edchordpreset;
      const shape = CHORD_SIMUL_PRESETS[cname];
      if (!shape) return;
      const s = getActiveScore();
      const m = s.measures[state.edSelectedBarIdx];
      const ev = m && m.events && m.events[state.edSelectedEvIdx];
      if (!ev) return;
      pushUndoSnapshot();
      ev.isRestEvent = false;
      ev.notes = shape.map(x => ({ str: x.str, fret: x.fret, isDead: false })).sort((a, b) => a.str - b.str);
      state.edSelectedNoteIdx = 0;
      state.edSelectedStr = ev.notes[0].str;
      commitEditedMeasureEvents(s, m);
      renderManualEditorPanel();
      if (state.tapEditMode) syncOnScoreQuickPadUI();
      syncTransportUI();
      playGuitarNotes(ev, s);
      showToast(`已填入 ${cname} 和弦同时发音 (${ev.notes.length} 音并排可逐个微调)`);
     });
    });
    syncAllStaffModeButtonsUI();
