    // Apply 5-Line Staff Pitch Authority onto 6-Line TAB Frets (When User Clicks "依五线谱修正"!)
    function reconcileScoreByStaff5Authority(score, onlyEventRef = null) {
     const midiArr = getTuningMidiArray(score);
     const capo = score.capo || 0;
     let fixedCount = 0;
     score.measures.forEach((m, mIdx) => {
      m.events.forEach((ev, eIdx) => {
       if (onlyEventRef && (onlyEventRef.mIdx !== mIdx || onlyEventRef.eIdx !== eIdx)) return;
       if (!ev.staff5Pitches || !ev.staff5Pitches.length) return;
       ev.notes.forEach((n) => {
        const curMidi = midiArr[n.str - 1] + capo + n.fret;
        const ok = ev.staff5Pitches.some(sp => Math.abs(sp.midi - curMidi) <= 1);
        if (!ok) {
         let bestFret = n.fret, bestStr = n.str, bestDiff = 999;
         ev.staff5Pitches.forEach((sp) => {
          const fSame = sp.midi - (midiArr[n.str - 1] + capo);
          if (fSame >= 0 && fSame <= 22 && Math.abs(fSame - n.fret) < bestDiff) {
           bestDiff = Math.abs(fSame - n.fret);
           bestStr = n.str;
           bestFret = fSame;
          } else {
           for (let s = 1; s <= 6; s++) {
            const fAlt = sp.midi - (midiArr[s - 1] + capo);
            if (fAlt >= 0 && fAlt <= 19 && Math.abs(s - n.str) * 3 + Math.abs(fAlt - n.fret) < bestDiff) {
             bestDiff = Math.abs(s - n.str) * 3 + Math.abs(fAlt - n.fret);
             bestStr = s;
             bestFret = fAlt;
            }
           }
          }
         });
         if (bestStr !== n.str || bestFret !== n.fret) {
          n.str = bestStr;
          n.fret = bestFret;
          fixedCount++;
         }
        }
       });
      });
     });
     score.authority = 'staff5';
     score.crossCheck = verifyAndInferTuningCrossStaff(score.measures, score.tuningKey, score.capo);
     return fixedCount;
    }
    const IDB_NAME = 'openscoreflow_cache_db_v7';
    const IDB_STORE = 'cached_scores';
    const LS_FALLBACK_KEY = 'openscoreflow_cache_fallback_v7';
    const loadedPageImagesMap = new Map();
    function normalizeScoreSchemaV2(score) {
     if (!score || typeof score !== 'object') return score;
     score.schemaVersion = 2;
     if (!score.id || typeof score.id !== 'string') {
      score.id = typeof osfRandomId === 'function' ? `score_${osfRandomId()}` : `score_${Date.now()}`;
     }
     if (typeof score.title !== 'string' || !score.title.trim()) score.title = '未命名曲谱';
     const bpmNum = Number(score.bpm);
     score.bpm = Number.isFinite(bpmNum) ? Math.min(320, Math.max(20, bpmNum)) : 96;
     const bpb = Number(score.beatsPerBar);
     score.beatsPerBar = Number.isFinite(bpb) && bpb > 0 ? bpb : 4;
     const bu = Number(score.beatUnit);
     score.beatUnit = Number.isFinite(bu) && bu > 0 ? bu : 4;
     score.pageDataUrls = Array.isArray(score.pageDataUrls)
      ? score.pageDataUrls.filter((u) => typeof u === 'string' && u.length > 0 && !u.startsWith('blob:'))
      : [];
     const rawMeasures = Array.isArray(score.measures) ? score.measures : [];
     const cleanMeasures = rawMeasures
      .filter((m) => m && typeof m === 'object')
      .map((m, idx) => {
       if (!Array.isArray(m.events)) m.events = [];
       if (!Number.isFinite(Number(m.bar))) m.bar = idx + 1;
       if (!Number.isFinite(Number(m.row))) m.row = Math.floor(idx / 4);
       return m;
      });
     if (cleanMeasures.length === 0) {
      cleanMeasures.push({
       bar: 1,
       row: 0,
       effectiveBeats: score.beatsPerBar,
       chord: '',
       events: [{ beat: 0, dur: score.beatsPerBar, isRestEvent: true, notes: [] }]
      });
     }
     score.measures = cleanMeasures;
     if (score.designSettings !== undefined && score.designSettings !== null) {
      if (typeof score.designSettings !== 'object' || Array.isArray(score.designSettings)) {
       delete score.designSettings;
      } else {
       for (const objKey of ['vidOvBox', 'overlayShowFlags', 'cropMargins', 'rowPadOffsets']) {
        const v = score.designSettings[objKey];
        if (v !== undefined && (!v || typeof v !== 'object' || Array.isArray(v))) {
         delete score.designSettings[objKey];
        }
       }
      }
     }
     if (typeof ensureScoreMatteConfig === 'function') ensureScoreMatteConfig(score);
     if (typeof ensureScoreAudioSync === 'function') ensureScoreAudioSync(score);
     if (typeof ensureScoreMotionConfig === 'function') ensureScoreMotionConfig(score);
     if (typeof ensureScoreMetronomeVisual === 'function') ensureScoreMetronomeVisual(score);
     if (!Array.isArray(score.chordCrops)) score.chordCrops = [];
     if (!score.chordCropMode) score.chordCropMode = score.chordCrops.length ? 'pinned_header' : 'off';
     if (!Number.isFinite(Number(score.chordCropHeightPct))) score.chordCropHeightPct = 24;
     if (typeof score.chordCropStripHide !== 'boolean') score.chordCropStripHide = true;
     if (!score.confirmMeta || typeof score.confirmMeta !== 'object') {
      score.confirmMeta = { bpmSource: score.matteOnly ? 'default' : 'symbolic', scoreType: 'auto', confirmed: false };
     }
     if (!score.layoutConfig || typeof score.layoutConfig !== 'object') {
      score.layoutConfig = {
       modules: {
        scoreOverlay: { visible: true, locked: false },
        standingCard: { visible: true, locked: false },
        fretboard: { visible: false, locked: false },
        chordHud: { visible: true, locked: false },
        titleCaption: { visible: true, locked: false }
       },
       safeZone: 'none',
       activePreset: ''
      };
     } else {
      if (!score.layoutConfig.modules || typeof score.layoutConfig.modules !== 'object') {
       score.layoutConfig.modules = {};
      }
      for (const mk of ['scoreOverlay', 'standingCard', 'fretboard', 'chordHud', 'titleCaption']) {
       if (!score.layoutConfig.modules[mk] || typeof score.layoutConfig.modules[mk] !== 'object') {
        score.layoutConfig.modules[mk] = { visible: mk !== 'fretboard', locked: false };
       }
      }
     }
     return score;
    }
    function openCacheIdb() {
     return new Promise((resolve) => {
      let settled = false;
      const finish = (db) => {
       if (settled) {
        if (db && typeof db.close === 'function') {
         try { db.close(); } catch (_) {}
        }
        return;
       }
       settled = true;
       clearTimeout(timer);
       resolve(db);
      };
      const timer = setTimeout(() => finish(null), 2500);
      try {
       if (!('indexedDB' in window) || !window.indexedDB) return finish(null);
       const req = window.indexedDB.open(IDB_NAME, 1);
       req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
         db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
       };
       req.onsuccess = (e) => finish(e.target.result);
       req.onerror = () => finish(null);
       req.onblocked = () => finish(null);
      } catch (_) {
       finish(null);
      }
     });
    }
    function readFallbackScores() {
     const items = JSON.parse(localStorage.getItem(LS_FALLBACK_KEY) || '[]');
     return Array.isArray(items) ? items.filter(item => item && Array.isArray(item.measures)) : [];
    }
    function removeFallbackScore(id) {
     const list = readFallbackScores();
     const remaining = list.filter(item => item.id !== id);
     if (remaining.length !== list.length) localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(remaining));
    }
    async function restoreCachedScore(item, unpackGp) {
     if (typeof item._originalSourceBytes === 'string') {
      try {
       item._originalSourceBytes = Uint8Array.from(atob(item._originalSourceBytes), c => c.charCodeAt(0));
      } catch (_) { delete item._originalSourceBytes; }
     }
     const bytes = item._originalSourceBytes;
     if (unpackGp && bytes?.byteLength && !item._originalGpifXml && item._originalSourceExt === 'gp') {
      try {
       const zip = await window.JSZip.loadAsync(bytes);
       const entry = zip.file('Content/score.gpif') || zip.file(/\.gpif$/i)[0];
       if (entry) item._originalGpifXml = await entry.async('string');
      } catch (_) {
       // Keep the original bytes even when the archive cannot be unpacked here.
      }
     }
     return normalizeScoreSchemaV2(item);
    }
    async function readAllCachedScores({unpackGp = true} = {}) {
     const scores = new Map();
     const db = await openCacheIdb();
     if (db) {
      try {
       const items = await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
        tx.onabort = () => resolve([]);
       });
       for (const item of items) {
        if (item && Array.isArray(item.measures)) scores.set(item.id, item);
       }
      } catch (_) {}
      finally {
       try { db.close(); } catch (_) {}
      }
     }
     try {
      for (const item of readFallbackScores()) {
       const existing = scores.get(item.id);
       if (!existing || (item._cachedAt || item.savedAt || 0) > (existing._cachedAt || existing.savedAt || 0)) {
        scores.set(item.id, item);
       }
      }
     } catch (_) {}
     const items = Array.from(scores.values()).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
     return Promise.all(items.map(item => restoreCachedScore(item, unpackGp)));
    }
    async function persistScoreToBrowserCache(score) {
     if (!score || score.isPublicDemo) return false;
     normalizeScoreSchemaV2(score);
     score.savedAt = score.savedAt || Date.now();
     const serializable = {
      ...Object.fromEntries(Object.entries(score).filter(([key])=>!key.startsWith('_'))),
      id: score.id,
      schemaVersion: 2,
      badge: score.badge,
      title: score.title,
      subtitle: score.subtitle,
      bpm: score.bpm,
      beatsPerBar: score.beatsPerBar,
      beatUnit: score.beatUnit,
      tuningKey: score.tuningKey,
      capo: score.capo,
      authority: score.authority || 'tab6',
      letRing: score.letRing,
      staffKindLabel: score.staffKindLabel || '',
      zones: score.zones || null,
      crossCheck: score.crossCheck || null,
      pageDataUrls: score.pageDataUrls || [],
      debugPages: score.debugPages || [],
      chordDiagrams: score.chordDiagrams || [],
      matteConfig: score.matteConfig || null,
      audioSync: score.audioSync || null,
      layoutConfig: score.layoutConfig || null,
      measures: score.measures,
      savedAt: score.savedAt,
      _cachedAt: Date.now()
     };
     // GP archives already contain score.gpif. Keep one binary source and the import baseline.
     const sourceExt = score.sourceFormat === 'gp_zip' ? 'gp' : String(score._originalSourceExt || '').toLowerCase();
     if (score._originalSourceBytes?.byteLength && ['gp', 'gpx', 'gp3', 'gp4', 'gp5'].includes(sourceExt)) {
      serializable._originalSourceBytes = score._originalSourceBytes;
      serializable._originalSourceExt = sourceExt;
      serializable._originalSourceName = score._originalSourceName;
      if (score._initialFingerprint) serializable._initialFingerprint = score._initialFingerprint;
     }
     if (score._originalGpifXml && (sourceExt === 'gpx' || (sourceExt === 'gp' && !serializable._originalSourceBytes))) {
      serializable._originalGpifXml = score._originalGpifXml;
     }
     const db = await openCacheIdb();
     if (db) {
      try {
       const saved = await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(serializable);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
       });
       if (saved) {
        try { removeFallbackScore(score.id); } catch (_) {}
        return true;
       }
      } catch (_) {}
      finally {
       try { db.close(); } catch (_) {}
      }
     }
     try {
      const list = readFallbackScores().filter(item => item.id !== score.id);
      if (serializable._originalSourceBytes) {
       const bytes = new Uint8Array(serializable._originalSourceBytes);
       let raw = '';
       for (let i = 0; i < bytes.length; i += 32768) raw += String.fromCharCode(...bytes.subarray(i, i + 32768));
       serializable._originalSourceBytes = btoa(raw);
      }
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify([serializable, ...list]));
      return true;
     } catch (_) {
      if (typeof showToast === 'function') showToast('本地存储空间不足，本次修改仅在当前页面保留');
      return false;
     }
    }
    async function deleteScoreFromBrowserCache(scoreId) {
     if (typeof invalidateMatteCache === 'function') invalidateMatteCache(scoreId);
     if (typeof BgmRuntime !== 'undefined' && BgmRuntime && typeof BgmRuntime.deleteBlob === 'function') {
      BgmRuntime.deleteBlob(scoreId).catch(() => {});
     }
     const db = await openCacheIdb();
     if (db) {
      try {
       await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(scoreId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
       });
      } catch (_) {}
      finally {
       try { db.close(); } catch (_) {}
      }
     }
     try {
      removeFallbackScore(scoreId);
     } catch (_) {}
    }
    async function clearAllBrowserCacheVault() {
     const ids = (state.cachedVault || []).map((s) => s.id);
     for (const sid of ids) {
      if (typeof invalidateMatteCache === 'function') invalidateMatteCache(sid);
      if (typeof loadedPageImagesMap !== 'undefined') loadedPageImagesMap.delete(sid);
      if (typeof BgmRuntime !== 'undefined' && BgmRuntime && typeof BgmRuntime.deleteBlob === 'function') {
       BgmRuntime.deleteBlob(sid).catch(() => {});
      }
     }
     state.cachedVault = [];
     const db = await openCacheIdb();
     if (db) {
      try {
       await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
       });
      } catch (_) {}
      finally {
       try { db.close(); } catch (_) {}
      }
     }
     try { localStorage.removeItem(LS_FALLBACK_KEY); } catch (_) {}
     const countLbl = document.getElementById('cachedCountLabel');
     if (countLbl) countLbl.textContent = '0';
     await selectScoreById('public_domain_romance');
     renderVaultBar();
     if (typeof window !== 'undefined' && window.WorkbenchShell && typeof window.WorkbenchShell.refresh === 'function') {
      window.WorkbenchShell.refresh();
     }
    }
    async function hydrateScoreImages(score) {
     if (!score || !score.pageDataUrls || !score.pageDataUrls.length) return [];
     if (loadedPageImagesMap.has(score.id)) return loadedPageImagesMap.get(score.id);
     const imgs = [];
     for (const dUrl of score.pageDataUrls) {
      try {
       const im = await new Promise((res, rej) => {
        const el = new Image();
        el.onload = () => res(el);
        el.onerror = rej;
        el.src = dUrl;
       });
       imgs.push(im);
      } catch (_) {}
     }
     loadedPageImagesMap.set(score.id, imgs);
     return imgs;
    }
    const state = {
     cachedVault: [],
     activeScoreId: 'public_domain_romance',
     renderSource: 'engraved',
     staffMode: 'both',
     cameraMode: 'page',
     ratioKey: '16:9',
     ratioW: 16,
     ratioH: 9,
     theme: 'paper-white',
     titleFontKey: 'garamond',
     tabFontKey: 'inter',
     tabFontSize: 13,
     titleScale: 1.0,
     scoreScale: 1.0,
     isPlaying: false,
     loopEnabled: true,
     audioEnabled: true,
     metronomeEnabled: true,
     metroTone: 'wood',
     metroVolume: 0.85,
     stageViewportZoom: 1.0,
     vidViewportZoom: 1.0,
     countInEnabled: false,
     speed: 1.0,
     currentTimeSec: 0,
     lastFrameTs: 0,
     rafId: null,
     lastMetroBeat: -999,
     triggeredKeys: new Set(),
     tapStamps: [],
     showFretboard: false,
     showAnnotations: true,
     showChordDiagrams: true,
     edSelectedStr: 1,
     quickPlus10: false,
     lastDigitTapTs: 0,
     lastDigitTapVal: 0,
     neckPanX: 0.0,
     neckTiltX: 0.0,
     neckTiltY: 0.0,
     neckZoom: 1.0,
     neckVelX: 0.0,
     neckVelY: 0.0,
     compareSplitPct: 30,
     inspectorOpen: false,
     standingStyle: 'dual_deck',
     standingFxMode: 'combo_cinema',
     standingScale: 1.80,
     standingInstrumentMode: 'auto',
     _lastMetronomeBeatKey: '',
     _tapTempoStamps: [],
     standingPureAlpha: false,
     barsPerRowMode: 'auto',
     eraseColorStamps: true,
     cropMargins: { top: 0, bottom: 0, left: 0, right: 0 },
     rowPadOffsets: { top: 4, bottom: 4 },
     ocrNeuralReady: false,
     matteCleanStrength: 42,
     vidOverlayKind: 'follow_stage',
     stageVideoBackdrop: false,
     stageVideoOpacity: 1.0,
     _stageVideoPendingAuto: false,
     _stageVideoBackdropActive: false,
     checkerToneOverride: 'auto',
     showCompareSplit: false,
     origFollowRow: true,
     origShowLaser: false,
     origSmoothedCamY: null,
     exportPreset: 'mp4-h264',
     exportRes: 1080,
     exportFps: 60,
     isExporting: false,
     activeMobileTab: null,
     expandedEventKey: null,
     tapEditMode: false,
     edSelectedBarIdx: 0,
     edSelectedEvIdx: 0,
     undoStack: [],
     origZoomMode: 'rowlock',
     timbre: 'acoustic',
     swingRatio: 0,
     exportSourceMode: 'engraved',
     cancelExportRequested: false,
     lastExportedFileObj: null,
     activeWorkspace: 'recognize',
     neck3DMode: 'cinema3d',
     neckTiltX: 0,
     neckTiltY: 0,
     hwProfile: null,
     videoStudioInitialized: false,
     vidElement: null,
     vidUsingSynthetic4K: false,
     vidTrimIn: 0,
     vidTrimOut: 15,
     _userManuallyTrimmedOut: false,
    vidLoopBgToFullScore: false,
     vidAspectMode: 'sync_stage',
     vidScoreOffsetSec: 0,
     vidOvBox: {
      cx: 0.50,
      cy: 0.80,
      widthPct: 94,
      heightPct: 26,
      scale: 1.15,
      style: 'frosted-light',
      alpha: 0.88,
      scoreOpacity: 1.0,
      scoreContrast: 100,
      scoreStroke: 0,
      inkColor: '#1D1D1F',
      accentColor: '#0071E3',
      customInkActive: false,
      vidAdjust: {
       brightness: 100,
       contrast: 100,
       saturate: 100,
       cropTop: 0,
       cropBottom: 0,
       cropLeft: 0,
       cropRight: 0,
       fitMode: 'contain',
       blur: {
        mode: 'off',
        radius: 14,
        dim: 22,
        feather: 22,
        rectRadius: 14,
        customX: 0,
        customY: 66,
        customW: 100,
        customH: 34
       }
      }
     },
     overlayShowFlags: {
      songTitle: false,
      barNum: true,
      tempoTime: false,
      chordName: true,
      lyricsFingering: true,
      playhead: true
     },
     _activeOverlayFlags: null,
     _customPaletteOverride: null,
     origIsolateSingleRow: true,
     origLockedRowIndex: -1,
     rowShiftY: 0,
     pianoFlowDirection: 'down',
     pianoLookaheadBeats: 4,
     pianoKeyRangeMode: 'auto',
     pianoNoteLabelMode: 'jianpu',
     voiceDisplayMode: 'merged',
     jianpuKeyMode: 'auto_movable',
     staff5NoteHelper: 'off',
     concertPitchStaff: false,
     edSelectedNoteIdx: 0,
     quickInputMode: 'fret',
     quickJianpuOct: 0,
     quickJianpuSharp: false,
     multiVoiceGapScale: 1.0,
     multiVoiceSplitPct: 50,
     stageFreePan: { x: 0, y: 0 },
     vidWindowPan: { x: 0, y: 0 },
     vidSupersampleAlgo: 'lanczos_std',
     vidSuperTiming: 'export_only',
     vidOutRes: 1080,
     vidCancelExport: false
    };
    function getActiveScore() {
     const hit = state.cachedVault.find(s => s.id === state.activeScoreId);
     if (hit) return hit;
     if (state.demoDraft?.id === state.activeScoreId) return state.demoDraft;
     if (typeof BUILTIN_DEMO_PACK !== 'undefined' && Array.isArray(BUILTIN_DEMO_PACK)) {
      const demoHit = BUILTIN_DEMO_PACK.find(d => d.id === state.activeScoreId);
      if (demoHit) return demoHit;
     }
     return PUBLIC_DOMAIN_DEMO_SCORE;
    }
    function isRealAuthoredTitle(rawTitle) {
     const t = String(rawTitle || '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
     if (!t) return false;
     if (/^(untitled(\s*\d*)?|no\s*title|new\s*score|score(\s*\d*)?|song(\s*\d*)?|document(\s*\d*)?|track(\s*\d*)?|title|无标题(\s*\d*)?|未命名(曲谱)?(\s*\d*)?)$/i.test(t)) {
      return false;
     }
     return true;
    }
    function getStageElementVisibility(score) {
     const s = score || {};
     const se = s.stageElements || {};
     const v = (se.visibility && typeof se.visibility === 'object') ? se.visibility : {};
     const defaultTitle = s.hasAuthoredTitle === true || Boolean(s.isPublicDemo);
     const showTitle = typeof v.showTitle === 'boolean' ? v.showTitle : defaultTitle;
     const showSubtitle = typeof v.showSubtitle === 'boolean' ? v.showSubtitle : Boolean(showTitle && s.subtitle && (s.isPublicDemo || s.hasAuthoredSubtitle === true));
     return {
      showTitle,
      showSubtitle,
      showTempoTime: v.showTempoTime !== false,
      showTuning: v.showTuning !== false,
      showBarNum: v.showBarNum !== false,
      showChordName: v.showChordName !== false,
      showChordDiagrams: v.showChordDiagrams !== false
     };
    }
    function defaultStageLayers() {
     return {
      layout: 'stack', // 'stack' | 'pip'
      customActive: false,
      notation: { on: true, heightPct: 58, scale: 1.0, opacity: 1.0, offsetY: 0 },
      miniFret: { on: false, heightPct: 18, scale: 1.0, opacity: 1.0, offsetY: 0 },
      standingDual: { on: false, heightPct: 42, scale: 1.0, opacity: 1.0, offsetY: 0 },
      pianoWaterfall: { on: false, heightPct: 42, scale: 1.0, opacity: 1.0, offsetY: 0 },
      drumStage: { on: false, heightPct: 46, scale: 1.0, opacity: 1.0, offsetY: 0 },
      game3d: { on: false, heightPct: 46, scale: 1.0, opacity: 1.0, offsetY: 0 }
     };
    }
    function ensureScoreStageLayers(score) {
     const def = defaultStageLayers();
     if (!score || typeof score !== 'object') return def;
     if (!score.stageLayers || typeof score.stageLayers !== 'object') {
      score.stageLayers = def;
      return score.stageLayers;
     }
     const sl = score.stageLayers;
     if (sl.layout !== 'pip' && sl.layout !== 'stack') sl.layout = 'stack';
     if (typeof sl.customActive !== 'boolean') sl.customActive = false;
     for (const k of ['notation', 'miniFret', 'standingDual', 'pianoWaterfall', 'drumStage', 'game3d']) {
      if (!sl[k] || typeof sl[k] !== 'object') sl[k] = { ...def[k] };
      else {
       if (typeof sl[k].on !== 'boolean') sl[k].on = def[k].on;
       if (!Number.isFinite(Number(sl[k].heightPct))) sl[k].heightPct = def[k].heightPct;
       if (!Number.isFinite(Number(sl[k].scale))) sl[k].scale = 1.0;
       if (!Number.isFinite(Number(sl[k].opacity))) sl[k].opacity = 1.0;
       if (!Number.isFinite(Number(sl[k].offsetY))) sl[k].offsetY = 0;
      }
     }
     return sl;
    }
    function ensureScoreClipTrim(score) {
     const def = { enabled: false, startBar: 1, endBar: Math.max(1, score?.measures?.length || 1), startSec: 0, endSec: 0, locked: false };
     if (!score || typeof score !== 'object') return def;
     if (!score.clipScoreTrim || typeof score.clipScoreTrim !== 'object') {
      score.clipScoreTrim = def;
      return score.clipScoreTrim;
     }
     const ct = score.clipScoreTrim;
     const maxB = Math.max(1, score.measures?.length || 1);
     ct.enabled = Boolean(ct.enabled);
     ct.locked = Boolean(ct.locked);
     ct.startBar = Math.max(1, Math.min(maxB, Math.round(Number(ct.startBar) || 1)));
     ct.endBar = Math.max(ct.startBar, Math.min(maxB, Math.round(Number(ct.endBar) || maxB)));
     ct.startSec = Math.max(0, Number(ct.startSec) || 0);
     ct.endSec = Math.max(0, Number(ct.endSec) || 0);
     return ct;
    }
    function getTuningMidiArray(score) {
     if (score && Array.isArray(score.customTuningMidi) && score.customTuningMidi.length >= 4) {
      return score.customTuningMidi;
     }
     const preset = TUNING_PRESETS[(score && score.tuningKey) || 'standard'] || TUNING_PRESETS.standard;
     return preset.midi;
    }
    function getSecPerBeat(score) {
     const s = score || getActiveScore();
     return (60 / Math.max(30, s.bpm)) * (s.eventTimeUnit === 'quarter' ? 1 : 4 / (s.beatUnit || 4));
    }
    function getMeasureEffectiveBeats(m, score) {
     return (m && typeof m.effectiveBeats === 'number' && m.effectiveBeats > 0)
      ? m.effectiveBeats
      : ((score && score.beatsPerBar) || 4);
    }
    function getMeasureStartBeat(score, mIdx) {
     const s = score || getActiveScore();
     const arr = (s && s.measures) || [];
     let acc = 0;
     for (let i = 0; i < mIdx && i < arr.length; i++) {
      acc += getMeasureEffectiveBeats(arr[i], s);
     }
     return acc;
    }
    function locateMeasureAtTotalBeats(score, totalBeats) {
     const s = score || getActiveScore();
     const arr = (s && s.measures) || [];
     let acc = 0;
     for (let i = 0; i < arr.length; i++) {
      const mb = getMeasureEffectiveBeats(arr[i], s);
      if (totalBeats < acc + mb - 1e-6 || i === arr.length - 1) {
       const beatInBar = Math.max(0, Math.min(mb, totalBeats - acc));
       return {
        barIdx: i,
        beatInBar,
        measureBeats: mb,
        barProg: Math.max(0, Math.min(1, beatInBar / Math.max(0.25, mb))),
        startBeat: acc
       };
      }
      acc += mb;
     }
     const defB = (s && s.beatsPerBar) || 4;
     return { barIdx: 0, beatInBar: 0, measureBeats: defB, barProg: 0, startBeat: 0 };
    }
    function getExactScoreDurationSec(score) {
     const s = score || getActiveScore();
     const totalB = getMeasureStartBeat(s, (s.measures || []).length) || 1;
     return totalB * getSecPerBeat(s);
    }
    async function initBrowserCacheVault() {
     // Only edited GP exports need to inflate the original GPIF from its archive.
     const cached = await readAllCachedScores({unpackGp:false});
     state.cachedVault = cached;
     const countLbl = document.getElementById('cachedCountLabel');
     if (countLbl) countLbl.textContent = String(cached.length);
     // Always boot cleanly into the public-domain demo so user-imported local cache files
     // never masquerade as built-in songs; local cache remains accessible in the separated drawer/strip.
     await selectScoreById('public_domain_romance');
     renderVaultBar();
    }
    function renderVaultBar() {
     const strip = document.getElementById('historyVaultStrip');
     strip.innerHTML = '';
     document.getElementById('cachedCountLabel').textContent = String(state.cachedVault.length);
     if (state.cachedVault.length === 0) {
      const emptyBadge = document.createElement('span');
      emptyBadge.className = 'text-[11px] text-[#86868B] px-2 py-0.5 rounded-full bg-black/[0.03] shrink-0';
      emptyBadge.textContent = '暂无导入缓存（导入图片/PDF/GP后自动缓存在本机浏览器）';
      strip.appendChild(emptyBadge);
     } else {
      state.cachedVault.forEach((item) => {
       const isAct = item.id === state.activeScoreId;
       const wrap = document.createElement('div');
       wrap.className = isAct
        ? 'h-7 pl-3 pr-1.5 rounded-full bg-[#1D1D1F] text-white text-[11.5px] font-medium flex items-center gap-1.5 shadow-sm apple-transition shrink-0'
        : 'h-7 pl-3 pr-1.5 rounded-full bg-black/[0.05] hover:bg-black/[0.09] text-[#1D1D1F] text-[11.5px] font-medium flex items-center gap-1.5 apple-transition shrink-0';
       const labelBtn = document.createElement('button');
       labelBtn.type = 'button';
       labelBtn.className = 'flex items-center gap-1.5 truncate max-w-[180px]';
       const title = document.createElement('span');
       title.className = 'truncate';
       title.textContent = item.title || item.badge;
       const tempo = document.createElement('span');
       tempo.className = 'opacity-65 font-mono text-[10px]';
       tempo.textContent = `${item.bpm}BPM`;
       labelBtn.append(title, tempo);
       labelBtn.addEventListener('click', () => selectScoreById(item.id));
       const delBtn = document.createElement('button');
       delBtn.type = 'button';
       delBtn.className = 'w-4 h-4 rounded-full hover:bg-white/20 flex items-center justify-center text-[10px] opacity-70 hover:opacity-100';
       delBtn.title = '从本地缓存移除此谱';
       delBtn.textContent = '×';
       delBtn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        state.cachedVault = state.cachedVault.filter(x => x.id !== item.id);
        loadedPageImagesMap.delete(item.id);
        await deleteScoreFromBrowserCache(item.id);
        if (state.activeScoreId === item.id) {
         const nextId = state.cachedVault[0] ? state.cachedVault[0].id : 'public_domain_romance';
         await selectScoreById(nextId);
        } else {
         renderVaultBar();
        }
        showToast('已从浏览器本地缓存移除该曲谱');
       });
       wrap.appendChild(labelBtn);
       wrap.appendChild(delBtn);
       strip.appendChild(wrap);
      });
     }
     const isDemoAct = state.activeScoreId === 'public_domain_romance';
     const demoBtn = document.createElement('button');
     demoBtn.type = 'button';
     demoBtn.className = isDemoAct
      ? 'h-7 px-2.5 rounded-full border border-[#0071E3] bg-[#0071E3]/10 text-[#0071E3] text-[11px] font-semibold shrink-0'
      : 'h-7 px-2.5 rounded-full border border-black/[0.08] bg-white/80 hover:bg-white text-[#6E6E73] text-[11px] font-medium shrink-0';
     demoBtn.textContent = '公版体验谱: 爱的罗曼史';
     demoBtn.addEventListener('click', () => selectScoreById('public_domain_romance'));
     strip.appendChild(demoBtn);
    }
    function refreshPipelineAndCrossStaffUI(score) {
     if (!score) return;
     const banner = document.getElementById('crossStaffAlertBanner');
     const alertTxt = document.getElementById('crossStaffAlertText');
     const btnInf = document.getElementById('btnApplyInferredTuning');
     const s1 = document.getElementById('pipelineStep1Label');
     const s2 = document.getElementById('pipelineStep2Label');
     const s3 = document.getElementById('pipelineStep3Label');
     const s4 = document.getElementById('pipelineStep4Label');
     if (!banner || !alertTxt || !btnInf || !s1 || !s2 || !s3 || !s4) return;
     const tPreset = TUNING_PRESETS[score.tuningKey] || TUNING_PRESETS.standard;
     const measures = Array.isArray(score.measures) ? score.measures : [];
     const totalEvs = measures.reduce((s, m) => s + (Array.isArray(m?.events) ? m.events.length : 0), 0);
     const rowsCnt = new Set(measures.map(m => m?.row || 0)).size;
     s1.textContent = `1. 信息区：♩=${score.bpm} BPM · ${score.beatsPerBar}/${score.beatUnit}拍 · ${tPreset.name}${score.capo ? ` · Capo ${score.capo}` : ''}`;
     s2.textContent = `2. 谱面区：${score.staffKindLabel || '连谱'} · ${rowsCnt} 个连谱行 · 共 ${measures.length} 小节`;
     s3.textContent = `3. 双引擎：已同步提取 ${totalEvs} 列五线音高与六线弦品事件`;
     const cc = score.crossCheck || verifyAndInferTuningCrossStaff(score.measures, score.tuningKey, score.capo);
     score.crossCheck = cc;
     if (cc.status === 'tuning_mismatch_detected') {
      s4.className = 'text-amber-700 font-semibold';
      s4.textContent = `4. 对账器：${cc.message}`;
      banner.classList.remove('hidden');
      alertTxt.textContent = cc.message;
      btnInf.classList.remove('hidden');
      btnInf.textContent = `套用 ${cc.inferredTuningName}${cc.inferredCapo ? ` · Capo ${cc.inferredCapo}` : ''}`;
     } else if (cc.status === 'partial_conflict' && cc.conflicts && cc.conflicts.length > 0 && !score.conflictDismissed) {
      s4.className = 'text-amber-700 font-medium';
      s4.textContent = `4. 对账器：${cc.message}`;
      banner.classList.remove('hidden');
      alertTxt.textContent = `五六线双轨对账发现 ${cc.conflicts.length} 处局部音高差异（可能是升降调号、特调未标或局部数字误读），请选择基准：`;
      btnInf.classList.add('hidden');
     } else {
      s4.className = 'text-emerald-700 font-medium';
      s4.textContent = `4. 对账器：${cc.message || '五线与六线音高已对齐'}`;
      banner.classList.add('hidden');
     }
     const isAuth5 = score.authority === 'staff5';
     document.getElementById('btnAuthTab6').className = !isAuth5
      ? 'py-1.5 rounded-lg bg-[#1D1D1F] text-white text-[11px] font-semibold'
      : 'py-1.5 rounded-lg bg-white border border-black/[0.08] text-[#1D1D1F] text-[11px] font-medium';
     document.getElementById('btnAuthStaff5').className = isAuth5
      ? 'py-1.5 rounded-lg bg-[#1D1D1F] text-white text-[11px] font-semibold'
      : 'py-1.5 rounded-lg bg-white border border-black/[0.08] text-[#1D1D1F] text-[11px] font-medium';
    }
    async function selectScoreById(id) {
     stopPlayback();
     if (state.activeScoreId !== id) delete state.demoDraft;
     state.activeScoreId = id;
     const s = getActiveScore();
     normalizeScoreSchemaV2(s);
     state.currentTimeSec = 0;
     if(s.displayMode)state.staffMode=s.displayMode;
     if (s.voiceSplit && typeof s.voiceSplit === 'object') {
      state.voiceDisplayMode = s.voiceSplit.enabled ? (s.voiceSplit.layout || 'dual_row') : 'merged';
      state.multiVoiceGapScale = Number(s.voiceSplit.gapScale) || 1.0;
      state.multiVoiceSplitPct = Number(s.voiceSplit.splitPct) || 50;
     } else {
      state.voiceDisplayMode = 'merged';
     }
     state._stageCropEditing = false;
    if (typeof ensureScoreAudioSync === 'function') {
     const _synMix = ensureScoreAudioSync(s)?.mix;
     if (_synMix) state.audioEnabled = !_synMix.synthMuted;
    }
    if (typeof window !== 'undefined' && typeof window.syncStageAudioToggleUI === 'function') {
     window.syncStageAudioToggleUI(s);
    }
     const backing=document.getElementById('gpBackingAudio');
     if(s.backing&&s.backing.data)backing.src=s.backing.data;else backing.removeAttribute('src');
     document.getElementById('gpBackingControl').hidden=!s.backing;
     document.getElementById('gpBackingEnabled').checked=!!s.backing&&!s.backing.muted;
     state.triggeredKeys.clear();
     state.lastMetroBeat = -999;
     state.origSmoothedCamY = null;
     refreshAllScoreChordsAndDiagrams(s);
     await hydrateScoreImages(s);
     if (getActiveScore() !== s) return;
     if (typeof BgmRuntime !== 'undefined' && BgmRuntime && typeof BgmRuntime.hydrateScoreBgm === 'function') {
      BgmRuntime.hydrateScoreBgm(s).then(() => {
       if (getActiveScore().id === s.id) {
        if (window.TimelineDock && typeof window.TimelineDock.refresh === 'function') window.TimelineDock.refresh();
        if (window.WorkbenchShell && typeof window.WorkbenchShell.refresh === 'function') window.WorkbenchShell.refresh();
       }
      }).catch(() => {});
     }
     const hasOrigImg = Boolean(s.pageDataUrls && s.pageDataUrls.length > 0);
     state.showCompareSplit = hasOrigImg;
     document.getElementById('liveOriginalCompareBar').classList.toggle('hidden', !state.showCompareSplit);
     syncCompareButtonUI();
     document.getElementById('tuningPresetSelect').value = s.tuningKey || 'standard';
     document.getElementById('capoSelect').value = String(s.capo || 0);
     const tsVal = `${s.beatsPerBar}/${s.beatUnit}`;
     if ([...document.getElementById('timeSigSelect').options].some(o => o.value === tsVal)) {
      document.getElementById('timeSigSelect').value = tsVal;
     }
     syncBpmControls(s.bpm, false);
     renderTuningPills();
     refreshPipelineAndCrossStaffUI(s);
     renderVaultBar();
     if (typeof syncScoreActiveVoiceEvents === 'function') {
      syncScoreActiveVoiceEvents(s);
     }
     if (typeof syncMultiVoiceButtonsUI === 'function') {
      syncMultiVoiceButtonsUI();
     }
     if (typeof syncVideoStudioDurationToActiveScore === 'function') {
      syncVideoStudioDurationToActiveScore(true);
     }
     if(typeof refreshProjectWorkspace==='function') refreshProjectWorkspace(true);
     if (window.TimelineDock && typeof window.TimelineDock.refresh === 'function') window.TimelineDock.refresh();
     if (window.WindowController && typeof window.WindowController.syncFromScore === 'function') window.WindowController.syncFromScore(s);
     if (window.WorkbenchShell && typeof window.WorkbenchShell.refresh === 'function') window.WorkbenchShell.refresh();
     setTimeout(resizeStage, 20);
    }
    async function saveActiveScoreExplicitly() {
     const cur = getActiveScore();
     if (cur.isPublicDemo) {
      const copy = JSON.parse(JSON.stringify(cur));
      delete copy.isPublicDemo;
      copy.id = `cached_${Date.now()}`;
      copy.badge = `自存 · ${copy.title.slice(0, 10)}`;
      copy.savedAt = Date.now();
      state.cachedVault.unshift(copy);
      state.activeScoreId = copy.id;
      const saved = await persistScoreToBrowserCache(copy);
      renderVaultBar();
      if (saved) showToast('已将副本存入浏览器本地缓存谱库');
      return;
     }
     cur.savedAt = Date.now();
     const saved = await persistScoreToBrowserCache(cur);
     renderVaultBar();
     if (saved) showToast(`已更新本地缓存：「${cur.title}」`);
    }
    function renderTuningPills() {
     const s = getActiveScore();
     const preset = TUNING_PRESETS[s.tuningKey] || TUNING_PRESETS.standard;
     const box = document.getElementById('stringTuningPills');
     box.innerHTML = '';
     preset.labels.forEach((lbl) => {
      const d = document.createElement('div');
      d.className = 'py-1 rounded-lg bg-white border border-black/[0.06] text-[10.5px] font-mono font-semibold text-[#1D1D1F]';
      d.textContent = lbl;
      box.appendChild(d);
     });
    }
    const origCanvas = document.getElementById('origPointerCanvas');
    const origCtx = origCanvas.getContext('2d');
    function computeExactPointerNormX(measure, beatInBar, beatsPerBar) {
     const box = measure.origBox || { x0: 0.06, x1: 0.94, innerX0: 0.08, innerX1: 0.94 };
     const startX = box.innerX0 !== undefined ? box.innerX0 : box.x0;
     const endX = box.x1;
     const evs = (measure.events || []).filter(e => typeof e.normX === 'number');
     if (!evs.length) {
      return startX + (Math.max(0, Math.min(beatsPerBar, beatInBar)) / beatsPerBar) * (endX - startX);
     }
     const knots = [];
     if (evs[0].beat > 0.02) knots.push({ b: 0, x: startX });
     evs.forEach((ev) => {
      if (!knots.length || ev.beat > knots[knots.length - 1].b + 0.001) {
       knots.push({ b: ev.beat, x: Math.max(startX, Math.min(endX, ev.normX)) });
      }
     });
     knots.push({ b: beatsPerBar, x: endX });
     const bClamped = Math.max(0, Math.min(beatsPerBar, beatInBar));
     if (bClamped <= knots[0].b) return knots[0].x;
     for (let i = 0; i < knots.length - 1; i++) {
      const k0 = knots[i], k1 = knots[i + 1];
      if (bClamped >= k0.b && bClamped <= k1.b) {
       const span = Math.max(1e-4, k1.b - k0.b);
       return k0.x + ((bClamped - k0.b) / span) * (k1.x - k0.x);
      }
     }
     return endX;
    }
