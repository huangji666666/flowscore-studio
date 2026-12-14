import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');

// 1. Pure TypedArray Alpha Matte & Watermark Cleanroom tests
let workerResult;
const matteSelf = { postMessage: (v) => { workerResult = v; } };
const matteCtx = vm.createContext({
  self: matteSelf,
  Uint8Array,
  Uint8ClampedArray,
  Uint32Array,
  Int32Array,
  Float32Array,
  Math
});
vm.runInContext(read('src/render/matte_worker.js'), matteCtx);

const W = 120;
const H = 80;
function buildSyntheticScorePage() {
  const rgba = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      // Uneven warm photo gradient background (shaded left to bright right)
      const bg = Math.min(248, 178 + Math.round((x / W) * 62));
      let r = bg, g = bg - 3, b = bg - 10;
      // Light-gray diagonal watermark stripe
      if (Math.abs((x - y) - 10) <= 2) { r -= 26; g -= 26; b -= 26; }
      // Bright red chromatic stamp box
      if (x >= 72 && x <= 94 && y >= 18 && y <= 40) { r = 218; g = 48; b = 52; }
      // Custom teal watermark patch for eyedropper test
      if (x >= 18 && x <= 32 && y >= 54 && y <= 66) { r = 46; g = 148; b = 152; }
      // True black staff line crossing right through red stamp & shaded background
      if (y === 30 && x >= 10 && x <= 110) { r = 22; g = 24; b = 28; }
      // True black notehead on left side
      if (x >= 26 && x <= 38 && y >= 22 && y <= 36) { r = 18; g = 20; b = 24; }
      // Tiny edge fragment touching left border
      if (x <= 1 && y >= 8 && y <= 10) { r = 20; g = 20; b = 20; }
      rgba[idx] = r; rgba[idx + 1] = g; rgba[idx + 2] = b; rgba[idx + 3] = 255;
    }
  }
  return rgba;
}

const srcPage = buildSyntheticScorePage();
const alphaAt = (buf, x, y) => buf[(y * W + x) * 4 + 3];

const cleaned = matteCtx.processMattePixels(srcPage, W, H, {
  cleanStrength: 42,
  watermarkCut: 34,
  removeColorStamps: true,
  stampSensitivity: 22,
  cleanEdges: true,
  removeColors: [{ r: 46, g: 148, b: 152, tol: 44 }],
  inkMode: 'dark',
  inkColor: '#14171f'
});
// Shaded background becomes transparent
assert.equal(alphaAt(cleaned, 12, 12), 0, 'shaded left background should be transparent');
assert.equal(alphaAt(cleaned, 108, 60), 0, 'bright right background should be transparent');
// Light gray watermark cut out
assert.equal(alphaAt(cleaned, 60, 50), 0, 'light gray watermark should be suppressed');
// Red stamp eliminated, while crossing black staff line inside stamp survives!
assert.equal(alphaAt(cleaned, 82, 22), 0, 'red stamp interior should be removed');
assert(alphaAt(cleaned, 82, 30) > 200, 'black staff line crossing red stamp must survive');
// Eyedropper teal patch eliminated
assert.equal(alphaAt(cleaned, 25, 60), 0, 'eyedropper target color should be removed');
// Edge fragment cleaned
assert.equal(alphaAt(cleaned, 0, 9), 0, 'tiny edge fragment should be removed');
// Notehead stays opaque dark ink
assert(alphaAt(cleaned, 32, 28) > 220, 'black notehead should remain opaque');

// Test rect erase, brush erase & restore stroke, plus white ink + outline halo
const brushed = matteCtx.processMattePixels(srcPage, W, H, {
  cleanStrength: 40,
  watermarkCut: 30,
  removeColorStamps: true,
  inkMode: 'white',
  haloWidth: 2,
  haloColor: '#0c1018',
  eraseRects: [[0.2, 0.2, 0.36, 0.5]],
  restoreStrokes: [{ radiusNorm: 0.02, points: [[32 / W, 28 / H]] }]
});
assert.equal(alphaAt(brushed, 26, 22), 0, 'erased rect corner should be transparent');
assert(alphaAt(brushed, 32, 28) > 200, 'restore brush should bring back notehead center');
assert.equal(brushed[(28 * W + 32) * 4], 255, 'white ink mode should paint RGB=255');
assert(alphaAt(brushed, 32, 24) > 150 && brushed[(24 * W + 32) * 4] === 12, 'halo ring should paint dark outline around white ink');
// Worker message path
matteSelf.onmessage({ data: { id: 7, rgba: srcPage.slice(), w: W, h: H, settings: { cleanStrength: 40 } } });
assert.equal(workerResult.id, 7);
assert.equal(workerResult.rgba.byteLength, W * H * 4);
console.log('[PASS] Pure TypedArray Alpha Matte: shaded bg, red-stamp kill + black line survival, eyedropper, brush/restore, white halo');

// 2. ScoreTimeMap, Waveform Peaks, Onset/BPM Estimation & Tap Tempo tests
const bgmWin = {};
const bgmCtx = vm.createContext({
  window: bgmWin,
  Float32Array,
  Int32Array,
  Uint8Array,
  Math,
  Map,
  Array,
  Number,
  URL: { createObjectURL: () => '', revokeObjectURL: () => {} }
});
vm.runInContext(read('src/audio/bgm_sync_engine.js'), bgmCtx);
const STM = bgmWin.ScoreTimeMap;
assert(STM, 'ScoreTimeMap should attach to window');

const fakeScore = {
  id: 's1',
  bpm: 120,
  beatsPerBar: 4,
  measures: [{ effectiveBeats: 4 }, { effectiveBeats: 4 }, { effectiveBeats: 4 }, { effectiveBeats: 4 }],
  audioSync: {
    downbeatSec: 1.5,
    anchors: [
      { bar: 2, beat: 0, timeSec: 3.7 },
      { bar: 3, beat: 0, timeSec: 5.5 }
    ]
  }
};
assert.equal(STM.getScoreBeatTimeSec(fakeScore, 1, 0), 0);
assert.equal(STM.getScoreBeatTimeSec(fakeScore, 2, 0), 2);
assert.equal(STM.getScoreBeatTimeSec(fakeScore, 3, 0), 4);
// Roundtrip media <-> score mapping at anchors and midpoints
assert(Math.abs(STM.mediaTimeToScoreTime(fakeScore, 1.5) - 0) < 1e-6);
assert(Math.abs(STM.mediaTimeToScoreTime(fakeScore, 3.7) - 2) < 1e-6);
assert(Math.abs(STM.mediaTimeToScoreTime(fakeScore, 5.5) - 4) < 1e-6);
assert(Math.abs(STM.mediaTimeToScoreTime(fakeScore, 2.6) - 1) < 1e-6);
assert(Math.abs(STM.scoreTimeToMediaTime(fakeScore, 1) - 2.6) < 1e-6);
assert(Math.abs(STM.scoreTimeToMediaTime(fakeScore, 3) - 4.6) < 1e-6);
const segs = STM.getSegmentBpms(fakeScore);
assert.equal(segs.length, 2);
assert(segs[0].bpm < 120 && segs[1].bpm > 120, 'segment BPMs should reflect stretched vs compressed tempo');

// Synthetic 120 BPM click track (0.5s period, 8 seconds, 16000 Hz)
const sr = 16000;
const pcm = new Float32Array(sr * 8);
for (let b = 0; b < 15; b++) {
  const start = Math.round((0.5 + b * 0.5) * sr);
  for (let k = 0; k < 400 && start + k < pcm.length; k++) {
    pcm[start + k] = Math.sin(k * 0.45) * Math.exp(-k / 90);
  }
}
const peaks = STM.computeWaveformPeaks(pcm, 160);
assert.equal(peaks.length, 160);
assert(peaks.some((v) => v > 0.6), 'peaks should capture click transients');
const est = STM.estimateOnsetsAndBpm(pcm, sr);
assert(est.onsetsSec.length >= 10, 'should detect periodic onsets');
assert(Math.abs(est.bpm - 120) <= 3, `expected ~120 BPM, got ${est.bpm}`);
const snapped = STM.snapTimeToNearestOnset(1.52, est.onsetsSec, 0.085);
assert(snapped.snapped && Math.abs(snapped.timeSec - 1.5) < 0.05, 'snap should lock onto 1.5s onset');
const tap = STM.createTapTempoTracker();
assert.equal(tap.tap(1000), null);
assert.equal(tap.tap(1500), 120);
assert.equal(tap.tap(2000), 120);
console.log('[PASS] ScoreTimeMap bidirectional mapping, segment BPMs, onset/BPM estimation, snap & Tap Tempo');

// 3. CommandHistory Undo / Redo tests
const histWin = {};
const histCtx = vm.createContext({ window: histWin, Set });
vm.runInContext(read('src/ui/command_history.js'), histCtx);
const CH = histWin.CommandHistory;
let counter = 0;
CH.push('step1', () => { counter = 0; }, () => { counter = 1; });
counter = 1;
CH.push('step2', () => { counter = 1; }, () => { counter = 2; });
counter = 2;
assert.equal(CH.canUndo(), true);
assert.equal(CH.canRedo(), false);
await CH.undo();
assert.equal(counter, 1);
assert.equal(CH.canRedo(), true);
await CH.redo();
assert.equal(counter, 2);
await CH.undo();
CH.push('branch', () => { counter = 1; }, () => { counter = 9; });
counter = 9;
assert.equal(CH.canRedo(), false, 'pushing new command must clear redo stack');
console.log('[PASS] CommandHistory undo/redo stack and branch invalidation');

// 4. MatteStructure: Title/BPM/TimeSig extraction, Chord-Grid Crop Detection & Barline Refinement
function makeMockCanvas(w, h, rgba) {
  const data = rgba || new Uint8ClampedArray(w * h * 4).fill(255);
  const ctx = {
    drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh) {
      const srcData = src && src._rgba;
      if (!srcData) return;
      if (arguments.length <= 5) {
        const targetW = sw || w;
        const targetH = sh || h;
        for (let y = 0; y < targetH; y++) {
          const syi = Math.min(src.height - 1, Math.floor((y / targetH) * src.height));
          for (let x = 0; x < targetW; x++) {
            const sxi = Math.min(src.width - 1, Math.floor((x / targetW) * src.width));
            const si = (syi * src.width + sxi) * 4;
            const di = (y * w + x) * 4;
            data[di] = srcData[si];
            data[di + 1] = srcData[si + 1];
            data[di + 2] = srcData[si + 2];
            data[di + 3] = srcData[si + 3];
          }
        }
      }
    },
    getImageData() {
      return { data, width: w, height: h };
    }
  };
  return { width: w, height: h, _rgba: data, getContext: () => ctx };
}

const msWin = {};
const msCtx = vm.createContext({
  window: msWin,
  Float32Array,
  Uint16Array,
  Uint8ClampedArray,
  Math,
  Map,
  Set,
  Array,
  Number,
  String,
  document: {
    createElement: () => {
      let cw = 1, ch = 1;
      let buf = new Uint8ClampedArray(4).fill(255);
      const el = {
        get width() { return cw; },
        set width(v) { cw = Math.max(0, v | 0); buf = new Uint8ClampedArray(Math.max(1, cw * ch) * 4).fill(255); el._rgba = buf; },
        get height() { return ch; },
        set height(v) { ch = Math.max(0, v | 0); buf = new Uint8ClampedArray(Math.max(1, cw * ch) * 4).fill(255); el._rgba = buf; },
        _rgba: buf,
        getContext() {
          return {
            drawImage(src, a, b, dw, dh) {
              const srcData = src && src._rgba;
              if (!srcData || !cw || !ch) return;
              const tw = dw || cw;
              const th = dh || ch;
              for (let y = 0; y < th && y < ch; y++) {
                const syi = Math.min(src.height - 1, Math.floor((y / th) * src.height));
                for (let x = 0; x < tw && x < cw; x++) {
                  const sxi = Math.min(src.width - 1, Math.floor((x / tw) * src.width));
                  const si = (syi * src.width + sxi) * 4;
                  const di = (y * cw + x) * 4;
                  buf[di] = srcData[si];
                  buf[di + 1] = srcData[si + 1];
                  buf[di + 2] = srcData[si + 2];
                  buf[di + 3] = srcData[si + 3];
                }
              }
            },
            getImageData() { return { data: buf, width: cw, height: ch }; }
          };
        }
      };
      return el;
    }
  }
});
vm.runInContext(read('src/omr/matte_structure.js'), msCtx);
const MS = msWin.MatteStructure;
assert(MS, 'MatteStructure should attach to window');
assert.equal(MS.cleanTitleFromFilename('晴天(高清吉他谱原版)_120bpm.pdf'), '晴天 120bpm');
assert.equal(MS.parseBpmFromText('Tempo ♩=74 4/4'), 74);
assert.equal(MS.parseBpmFromText('每分钟 108 拍'), 108);
const ts68 = MS.parseTimeSigFromText('速度 88 BPM 6/8拍');
assert.equal(ts68.beatsPerBar, 6);
assert.equal(ts68.beatUnit, 8);
const metaPdf = MS.extractSmartScoreMetadata(null, '花海[六线谱].pdf', '周杰伦 ♩=68 4/4', []);
assert.equal(metaPdf.title, '花海');
assert.equal(metaPdf.bpm, 68);
assert.equal(metaPdf.bpmSource, 'pdf_text');
assert.equal(metaPdf.beatsPerBar, 4);

// Synthetic score page (600x800) with 2 header chord grids + 1 staff row divided into 4 measures by vertical barlines
const SW = 600, SH = 800;
const pageRgba = new Uint8ClampedArray(SW * SH * 4).fill(255);
function drawDarkRect(x0, y0, x1, y1) {
  for (let y = Math.max(0, y0); y <= Math.min(SH - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(SW - 1, x1); x++) {
      const i = (y * SW + x) * 4;
      pageRgba[i] = 18; pageRgba[i + 1] = 20; pageRgba[i + 2] = 24; pageRgba[i + 3] = 255;
    }
  }
}
// Two 6x5 chord boxes in header region (y=90..150)
for (const bx of [80, 180]) {
  for (let s = 0; s < 6; s++) drawDarkRect(bx + s * 8, 90, bx + s * 8 + 1, 146);
  for (let f = 0; f < 5; f++) drawDarkRect(bx, 90 + f * 14, bx + 41, 90 + f * 14 + 1);
}
// Staff row at y=280..360, x=40..560, with 3 interior vertical barlines at x=170, 300, 430
for (let s = 0; s < 6; s++) drawDarkRect(40, 284 + s * 14, 560, 285 + s * 14);
for (const bx of [40, 170, 300, 430, 560]) drawDarkRect(bx, 284, bx + 1, 355);
const synthCanvas = makeMockCanvas(SW, SH, pageRgba);
const seedMeasures = [{
  row: 0, bar: 1, events: [], effectiveBeats: 4,
  origBox: { pageIdx: 0, x0: 40 / SW, x1: 560 / SW, innerX0: 44 / SW, sysY0: 280 / SH, sysY1: 360 / SH }
}];
const chordCrops = MS.detectCandidateChordCrops(synthCanvas, 0, seedMeasures);
assert(chordCrops.length >= 2, `expected >=2 chord crops, got ${chordCrops.length}`);
const refined = MS.refineRowBarlines(synthCanvas, 0, seedMeasures, 0.55);
assert.equal(refined.length, 4, `expected 4 refined measures, got ${refined.length}`);

// Calibrate row measure counts from row-leading measure numbers (including missing row interpolation)
const calibCheck = MS.calibrateRowMeasureCounts([
  { num: 1, conf: 0.9 },
  { num: 5, conf: 0.88 },
  null,
  { num: 13, conf: 0.91 },
  { num: 16, conf: 0.87 }
], 5);
assert.deepEqual(calibCheck.expectedBars.slice(0, 4), [4, 4, 4, 3], 'row-delta subtraction should recover [4,4,4,3] including interpolated gap');

// 5-line drum staff with continuous overhead hi-hat beam + note stems must reject stems and find exact 3 interior barlines
const drumRgba = new Uint8ClampedArray(SW * SH * 4).fill(255);
function drawDrumRect(x0, y0, x1, y1, gray = 20) {
  for (let y = Math.max(0, y0); y <= Math.min(SH - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(SW - 1, x1); x++) {
      const i = (y * SW + x) * 4;
      drumRgba[i] = gray; drumRgba[i + 1] = gray; drumRgba[i + 2] = gray; drumRgba[i + 3] = 255;
    }
  }
}
// Faint gray watermark circle/block (luminance 205)
drawDrumRect(220, 410, 360, 495, 205);
// Thick overhead 8th beam at y=412..416
drawDrumRect(60, 412, 545, 416, 22);
// 5 drum staff lines at y=436 + k*12 (436..484)
for (let k = 0; k < 5; k++) drawDrumRect(40, 436 + k * 12, 560, 437 + k * 12, 20);
// Note stems shooting from overhead beam y=413 through staff to y=476 + notehead bulges
for (const sx of [95, 130, 210, 255, 340, 390, 475, 515]) {
  drawDrumRect(sx, 413, sx + 1, 476, 22);
  drawDrumRect(sx - 4, 458, sx + 4, 463, 22);
}
// True barlines terminating cleanly at [436..485] at x=170, 300, 430
for (const bx of [40, 170, 300, 430, 560]) drawDrumRect(bx, 436, bx + 1, 485, 18);
const drumCanvas = makeMockCanvas(SW, SH, drumRgba);
const drumSeed = [{
  row: 0, bar: 1, events: [], effectiveBeats: 4,
  origBox: { pageIdx: 0, x0: 40 / SW, x1: 560 / SW, innerX0: 46 / SW, sysY0: 404 / SH, sysY1: 500 / SH }
}];
const drumRefined = MS.refineRowBarlines(drumCanvas, 0, drumSeed, 0.52);
assert.equal(drumRefined.length, 4, `drum staff with overhead beam & stems should yield 4 bars, got ${drumRefined.length}`);
assert(Math.abs(drumRefined[0].origBox.staffTopNorm * SH - 436) <= 2.5, 'staffTopNorm must lock onto 5-line top (y=436), ignoring overhead beam at y=412');
console.log('[PASS] MatteStructure: title/BPM/TimeSig extraction, chord-grid detection & vertical barline refinement');

// 5. MotionFxEngine: All 6 flow modes, chord header topOffset, and Graphical Metronome
const drawOps = [];
function make2dStub(ownerCanvas) {
  const stub = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    filter: 'none',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
    clearRect() {},
    fillRect(x, y, w, h) { drawOps.push(['fillRect', x, y, w, h, this.globalCompositeOperation, ownerCanvas ? ownerCanvas.width : 960]); },
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {},
    roundRect() {},
    rect() {},
    clip() {},
    setLineDash() {},
    fill() {},
    stroke() {},
    fillText(t, x, y) { drawOps.push(['fillText', t, x, y]); },
    drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) {
      drawOps.push(['drawImage', dx ?? sx, dy ?? sy, dw ?? sw, dh ?? sh, img, sx, sy, sw, sh]);
    },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; }
  };
  return stub;
}
const mfxWin = {};
const mfxCtx = vm.createContext({
  window: mfxWin,
  Math,
  Number,
  Array,
  Object,
  document: {
    createElement: () => {
      const el = { width: 0, height: 0 };
      const ctx = make2dStub(el);
      el.getContext = () => ctx;
      return el;
    }
  },
  getOrBuildTransparentScoreMatte: (_id, _p, img) => img,
  hexToRgbaStr: (hex, a) => `rgba(0,113,227,${a})`
});
vm.runInContext(read('src/render/motion_fx_engine.js'), mfxCtx);
const MFX = mfxWin.MotionFxEngine;
assert(MFX, 'MotionFxEngine should attach to window');
// Ensure object reference identity is preserved across repeated ensure calls (click-handler stability)
const refScore = {};
const mcRef1 = MFX.ensureScoreMotionConfig(refScore);
mcRef1.flowMode = 'cinema_dissolve';
const mcRef2 = MFX.ensureScoreMotionConfig(refScore);
assert.strictEqual(mcRef1, mcRef2, 'ensureScoreMotionConfig must preserve object reference');
assert.equal(refScore.motionConfig.flowMode, 'cinema_dissolve');
const mvRef1 = MFX.ensureScoreMetronomeVisual(refScore);
mvRef1.mode = 'both';
const mvRef2 = MFX.ensureScoreMetronomeVisual(refScore);
assert.strictEqual(mvRef1, mvRef2, 'ensureScoreMetronomeVisual must preserve object reference');
assert.equal(refScore.metronomeVisual.mode, 'both');
const mfxScore = {
  id: 'm1',
  title: 'Test Song',
  bpm: 100,
  beatsPerBar: 4,
  beatUnit: 4,
  chordCropMode: 'pinned_header',
  chordCropHeightPct: 22,
  chordCrops: [{ id: 'c1', pageIdx: 0, x0: 0.1, y0: 0.1, x1: 0.2, y1: 0.2, scope: 'global' }],
  measures: refined
};
const mockImg = { width: 1000, height: 1400 };
const allFlowModes = [
  'pointer_scroll', 'conveyor_flow', 'cinema_focus', 'sweep_dissolve', 'beat_coalesce',
  'cinema_dissolve', 'karaoke_highlight', 'spotlight_follow', 'beat_bounce', 'dual_relay'
];
const allPlayheads = ['line', 'glow_beam', 'karaoke_bar', 'triangle_drop', 'underline', 'none'];
const allTransitions = ['none', 'crossfade', 'slide_left', 'slide_up', 'zoom_pop', 'page_curl'];
const allPlates = ['none', 'frosted_light', 'frosted_dark', 'soft_card'];
const allSegments = ['auto', '1bar', '2bar', '4bar', 'row', 'page', 'beat_chunk', 'custom_phrase'];
for (let fi = 0; fi < allFlowModes.length; fi++) {
  const flowMode = allFlowModes[fi];
  drawOps.length = 0;
  mfxScore.motionConfig = {
    flowMode,
    segmentMode: allSegments[fi % allSegments.length],
    beatsPerChunk: 2,
    customBreaks: [1, 3],
    transitionMode: allTransitions[fi % allTransitions.length],
    transitionMs: 260,
    playheadStyle: allPlayheads[fi % allPlayheads.length],
    playheadColor: fi % 2 === 0 ? '#FF2D55' : '',
    playheadWidth: 4,
    backingPlate: allPlates[fi % allPlates.length],
    backingAlpha: 0.8,
    barlineCutMode: 'trim_all',
    edgeBlurMode: 'cinema_blur',
    dissolveStrength: 0.8
  };
  const res = MFX.renderMotionMattedScore({
    c: make2dStub(), cw: 960, ch: 360, score: mfxScore, barIdx: 1, beatInBar: 1.5, isCountIn: false,
    imgs: [mockImg], mode: 'alpha-dark', zoomMul: 1, showBarNum: true, showPlayhead: true,
    showSongTitle: true, showTempoTime: true, isTransparentBg: true, isWhiteInk: false
  });
  assert(res && res.handled, `flowMode ${flowMode} should render cleanly`);
  const chordDraw = drawOps.find((op) => op[0] === 'drawImage' && op[2] >= 28);
  assert(chordDraw, `flowMode ${flowMode} should place cropped chord overlay below title header (y>=28)`);
  const destInRects = drawOps.filter((op) => op[0] === 'fillRect' && op[5] === 'destination-in');
  for (const r of destInRects) {
    assert.equal(r[1], 0, `${flowMode} destination-in mask must start at x=0`);
    assert.equal(Math.ceil(r[3]), r[6], `${flowMode} destination-in mask must cover full target canvas width in one pass`);
  }
}
for (const mvMode of ['barline_pulse', 'corner_pendulum', 'corner_dots', 'conducting', 'both']) {
  drawOps.length = 0;
  mfxScore.metronomeVisual = { mode: mvMode, barlineFlash: true, corner: 'bottom-left', scale: 1.1, opacity: 0.9 };
  MFX.drawGraphicalMetronomeOverlay(make2dStub(), 960, 360, mfxScore, 1, 0.05, false, {
    accentHex: '#0071E3', isDarkBg: true, barGeom: { barLeft: 200, barRight: 400, my0: 100, my1: 240 }
  });
  assert(drawOps.length >= 0, `metronome mode ${mvMode} should execute without error`);
}

// Verify same-row intact span (1 drawImage for 4 same-row bars) + 0.0px vertical 5-line jump across row wraps with asymmetric tall stems
const twoRowScore = {
  id: 'm2row',
  title: 'Row Wrap Alignment',
  bpm: 120,
  beatsPerBar: 4,
  beatUnit: 4,
  chordCropMode: 'off',
  motionConfig: {
    flowMode: 'pointer_scroll',
    segmentMode: '4bar',
    barlineCutMode: 'trim_ends',
    seamOverlapPx: 0,
    trimRowClef: true,
    edgeBlurMode: 'none',
    backingPlate: 'none'
  },
  measures: [
    // Row 0: tall overhead crash makes sysY0=0.10, while 5-line staff is [0.16..0.22]
    { row: 0, bar: 1, effectiveBeats: 4, origBox: { pageIdx: 0, x0: 0.06, x1: 0.48, innerX0: 0.11, sysY0: 0.10, sysY1: 0.24, staffTopNorm: 0.16, staffBotNorm: 0.22 } },
    { row: 0, bar: 2, effectiveBeats: 4, origBox: { pageIdx: 0, x0: 0.48, x1: 0.92, innerX0: 0.49, sysY0: 0.10, sysY1: 0.24, staffTopNorm: 0.16, staffBotNorm: 0.22 } },
    // Row 1: no tall overhead crash so sysY0=0.33, while 5-line staff is [0.34..0.40]
    { row: 1, bar: 3, effectiveBeats: 4, origBox: { pageIdx: 0, x0: 0.06, x1: 0.50, innerX0: 0.10, sysY0: 0.33, sysY1: 0.42, staffTopNorm: 0.34, staffBotNorm: 0.40 } },
    { row: 1, bar: 4, effectiveBeats: 4, origBox: { pageIdx: 0, x0: 0.50, x1: 0.92, innerX0: 0.51, sysY0: 0.33, sysY1: 0.42, staffTopNorm: 0.34, staffBotNorm: 0.40 } }
  ]
};
drawOps.length = 0;
MFX.renderMotionMattedScore({
  c: make2dStub(), cw: 1200, ch: 360, score: twoRowScore, barIdx: 1, beatInBar: 1.0, isCountIn: false,
  imgs: [mockImg], mode: 'alpha-dark', zoomMul: 1, showBarNum: false, showPlayhead: true,
  showSongTitle: false, showTempoTime: false, isTransparentBg: true, isWhiteInk: false
});
const sliceDraws = drawOps.filter((op) => op[0] === 'drawImage' && op[5] === mockImg);
assert.equal(sliceDraws.length, 2, `4 bars across 2 rows must render as 2 intact row spans (not 4 sliced bars), got ${sliceDraws.length}`);
const screenStaffTopRow0 = sliceDraws[0][2] + ((0.16 * mockImg.height - sliceDraws[0][7]) / sliceDraws[0][9]) * sliceDraws[0][4];
const screenStaffTopRow1 = sliceDraws[1][2] + ((0.34 * mockImg.height - sliceDraws[1][7]) / sliceDraws[1][9]) * sliceDraws[1][4];
assert(Math.abs(screenStaffTopRow0 - screenStaffTopRow1) < 0.05, `5-line staff top must align with <0.05px error across row break, got delta=${Math.abs(screenStaffTopRow0 - screenStaffTopRow1)}`);

drawOps.length = 0;
twoRowScore.motionConfig.seamOverlapPx = -16;
MFX.renderMotionMattedScore({
  c: make2dStub(), cw: 1200, ch: 360, score: twoRowScore, barIdx: 1, beatInBar: 1.0, isCountIn: false,
  imgs: [mockImg], mode: 'alpha-dark', zoomMul: 1, showBarNum: false, showPlayhead: true,
  showSongTitle: false, showTempoTime: false, isTransparentBg: true, isWhiteInk: false
});
const overlapDraws = drawOps.filter((op) => op[0] === 'drawImage' && op[5] === mockImg);
assert(overlapDraws.length >= 2, 'overlap mode should draw blended seam slices');
assert(overlapDraws[1][1] < overlapDraws[0][1] + overlapDraws[0][3], 'negative seamOverlapPx (-16) should overlap row-wrap seam horizontally');
console.log('[PASS] MotionFxEngine: 10 flow modes, 8 segment/6 transition/6 playhead/4 plate modes & 5 metronome modes');

// 6. WorkflowPrefs: Save/Apply & Auto-Detected Chord Crop Preservation
const memStore = new Map();
const wpState = {
  vidOvBox: { style: 'ribbon', alpha: 0.9, scoreOpacity: 0.95, scale: 1, cx: 0.5, cy: 0.8, widthPct: 86, heightPct: 28, fadeIn: 0.2, fadeOut: 0.3, background: 'video', alphaPlate: false, neck: false }
};
const wpWin = { ensureScoreMotionConfig: MFX.ensureScoreMotionConfig, ensureScoreMetronomeVisual: MFX.ensureScoreMetronomeVisual };
const wpCtx = vm.createContext({
  window: wpWin,
  state: wpState,
  ensureScoreMotionConfig: MFX.ensureScoreMotionConfig,
  ensureScoreMetronomeVisual: MFX.ensureScoreMetronomeVisual,
  ensureScoreMatteConfig: (sc) => {
    if (!sc.matteConfig) sc.matteConfig = { defaultConfig: { inkMode: 'dark', haloWidth: 0 }, pageOverrides: {} };
    return sc.matteConfig;
  },
  getEffectivePageMatte: (sc) => sc?.matteConfig?.defaultConfig || null,
  localStorage: {
    getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k, v) => memStore.set(k, String(v))
  },
  Date, Number, Boolean, Array, Object, Math, JSON, String
});
vm.runInContext(read('src/ui/workflow_pages.js'), wpCtx);
const WP = wpWin.WorkflowPrefs;
assert(WP, 'WorkflowPrefs should attach to window');
// Saving a score with 0 crops must not turn off auto-detected crops on a subsequent score
WP.saveFromScore({
  motionConfig: { flowMode: 'conveyor_flow', playheadStyle: 'glow_beam', playheadWidth: 4.5, backingPlate: 'frosted_dark' },
  metronomeVisual: { mode: 'conducting', barlineFlash: true, corner: 'bottom-left' },
  matteConfig: { defaultConfig: { inkMode: 'white', haloWidth: 2.5 }, pageOverrides: {} },
  chordCrops: [],
  chordCropMode: 'off'
});
wpState.vidOvBox.widthPct = 50;
const nextScore = { chordCrops: [{ id: 'a', x0: 0.1, y0: 0.1, x1: 0.2, y1: 0.2 }], chordCropMode: 'pinned_header' };
WP.applyToScore(nextScore);
assert.equal(nextScore.motionConfig.flowMode, 'conveyor_flow');
assert.equal(nextScore.motionConfig.playheadStyle, 'glow_beam');
assert.equal(nextScore.motionConfig.backingPlate, 'frosted_dark');
assert.equal(nextScore.metronomeVisual.mode, 'conducting');
assert.equal(nextScore.metronomeVisual.barlineFlash, true);
assert.equal(nextScore.matteConfig.defaultConfig.inkMode, 'white');
assert.equal(wpState.vidOvBox.widthPct, 86);
assert.equal(nextScore.chordCropMode, 'pinned_header', 'empty-crop pref must not clobber auto-detected chord crops');
assert.equal(WP.getLabBetaEnabled(), false, 'Lab Beta defaults to false');
WP.setLabBetaEnabled(true);
assert.equal(WP.getLabBetaEnabled(), true, 'Lab Beta persists true state');
console.log('[PASS] WorkflowPrefs: cross-session motion/metronome reuse and chord-crop preservation');

// 8. ScoreExporter (v28.0): Native GP lossless passthrough, surgical ZIP patch, GP7 build, MusicXML & MIDI
const expWin = {};
const expCtx = vm.createContext({
  window: expWin,
  self: expWin,
  global: expWin,
  Blob,
  Uint8Array,
  Uint16Array,
  Uint32Array,
  DataView,
  ArrayBuffer,
  TextEncoder,
  TextDecoder,
  Date,
  Number,
  Boolean,
  Array,
  Object,
  Math,
  JSON,
  String,
  Map,
  Set,
  Promise,
  setTimeout,
  clearTimeout,
  setImmediate,
  clearImmediate
});
vm.runInContext(read('src/vendor/jszip-3.10.1/dist/jszip.min.js'), expCtx);
if (expCtx.JSZip) expWin.JSZip = expCtx.JSZip;
else if (expWin.JSZip) expCtx.JSZip = expWin.JSZip;
vm.runInContext(read('src/audio/score_exporter.js'), expCtx);
const SE = expWin.ScoreExporter;
assert(SE, 'ScoreExporter should attach to window');

// 8a. canExportSymbolicScore gates pure image matte vs digital/converted scores
assert.equal(SE.canExportSymbolicScore({ matteOnly: true, measures: [{ bar: 1, events: [] }] }), false, 'Pure matte score must disable symbolic export');
const sampleGuitarScore = {
  title: 'Test Fingerstyle',
  bpm: 112,
  beatsPerBar: 4,
  beatUnit: 4,
  capo: 2,
  matteOnly: false,
  customTuningMidi: [64, 59, 55, 50, 45, 40],
  measures: [
    {
      bar: 1,
      effectiveBeats: 4,
      chord: 'Em',
      events: [
        { beat: 0, dur: 1, notes: [{ str: 6, fret: 0, midi: 40 }, { str: 1, fret: 0, midi: 64 }] },
        { beat: 1, dur: 1, notes: [{ str: 3, fret: 0, midi: 55 }] },
        { beat: 2, dur: 1, notes: [{ str: 2, fret: 0, midi: 59 }] },
        { beat: 3, dur: 1, notes: [{ str: 1, fret: 3, midi: 67 }] }
      ]
    }
  ]
};
assert.equal(SE.canExportSymbolicScore(sampleGuitarScore), true, 'Digital guitar score should allow symbolic export');

// 8b. Fresh GP7 ZIP generation + round-trip check
const freshGp = await SE.buildGpBlob(sampleGuitarScore);
assert.equal(freshGp.mode, 'standard_gp7');
assert(freshGp.filename.endsWith('.gp'), 'Fresh GP export must use .gp extension');
const freshBuf = new Uint8Array(await freshGp.blob.arrayBuffer());
assert.equal(freshBuf[0], 0x50, 'GP7 file must start with PK zip magic');
assert.equal(freshBuf[1], 0x4b, 'GP7 file must start with PK zip magic');
const freshZip = await expCtx.JSZip.loadAsync(freshBuf);
assert(freshZip.file('Content/score.gpif'), 'GP7 ZIP must contain Content/score.gpif');
const freshGpif = await freshZip.file('Content/score.gpif').async('string');
assert(freshGpif.includes('<Title><![CDATA[Test Fingerstyle]]></Title>'), 'GPIF should carry title');
assert(freshGpif.includes('<Value>112 2</Value>'), 'GPIF should carry tempo 112');

// 8c. Native GP untouched passthrough + surgical metadata patch preserving BinaryStylesheet
const mockOrigZip = new expCtx.JSZip();
const origStyleBytes = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0x01, 0x02, 0x03, 0x04, 0x99]);
mockOrigZip.file('VERSION', '7.0');
mockOrigZip.file('Content/BinaryStylesheet', origStyleBytes);
mockOrigZip.file('Content/score.gpif', freshGpif);
const origGpBytes = await mockOrigZip.generateAsync({ type: 'uint8array' });

const nativeScore = structuredClone(sampleGuitarScore);
nativeScore._originalSourceBytes = origGpBytes;
nativeScore._originalSourceExt = 'gp';
nativeScore._originalSourceName = 'OrigSong.gp';
nativeScore._originalGpifXml = freshGpif;
nativeScore._initialFingerprint = SE.createScoreFingerprint(nativeScore);

const passRes = await SE.buildGpBlob(nativeScore, { preserveNative: true });
assert.equal(passRes.mode, 'lossless_passthrough', 'Untouched GP must use lossless passthrough');
const passBuf = new Uint8Array(await passRes.blob.arrayBuffer());
assert.deepEqual(Array.from(passBuf), Array.from(origGpBytes), 'Untouched GP passthrough must be byte-for-byte identical');

// Edit title + BPM only -> surgical XML patch preserving BinaryStylesheet byte-for-byte
nativeScore.title = 'Patched Title';
nativeScore.bpm = 128;
const patchRes = await SE.buildGpBlob(nativeScore, { preserveNative: true });
assert.equal(patchRes.mode, 'surgical_gp_meta', 'Metadata-only edit on native .gp must use surgical patch');
const patchedZip = await expCtx.JSZip.loadAsync(new Uint8Array(await patchRes.blob.arrayBuffer()));
const patchedStyle = await patchedZip.file('Content/BinaryStylesheet').async('uint8array');
assert.deepEqual(Array.from(patchedStyle), Array.from(origStyleBytes), 'Surgical GP patch must preserve BinaryStylesheet byte-for-byte');
const patchedXml = await patchedZip.file('Content/score.gpif').async('string');
assert(patchedXml.includes('Patched Title'), 'Surgical GP patch must update Title');
assert(patchedXml.includes('128 2'), 'Surgical GP patch must update Tempo');

// 8d. MusicXML 4.0 and Standard MIDI (.mid) validation
const xmlOut = SE.buildMusicXmlString(sampleGuitarScore);
assert(xmlOut.includes('<score-partwise version="4.0">'), 'MusicXML must declare score-partwise 4.0');
assert(xmlOut.includes('<work-title>Test Fingerstyle</work-title>'), 'MusicXML must include title');
assert(xmlOut.includes('<fret>3</fret>'), 'MusicXML must preserve guitar fret');

const midiOut = SE.buildMidiBytes(sampleGuitarScore);
assert(midiOut instanceof Uint8Array && midiOut.length > 32, 'MIDI output must be non-empty bytes');
assert.equal(String.fromCharCode(...midiOut.slice(0, 4)), 'MThd', 'MIDI must begin with MThd header');

// 8e. Drum multi-row engraving guard check (no 6-string TAB with GM MIDI numbers on drum tracks)
const engraverSrc = read('src/render/04_matte_engraver_standing_and_piano_waterfall.js');
assert(
  engraverSrc.includes("const isDrumMeasure = measure.projectedTrack === 'drums' || score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit';") &&
  engraverSrc.includes("const showTab = !isDrumMeasure &&"),
  'Drum multi-row engraving must force showTab=false to prevent stray 6-string TAB / GM MIDI fret overlays'
);
console.log('[PASS] ScoreExporter (passthrough/surgical GP patch/GP7/MusicXML/MIDI) & Drum engraving guard');

// 9. v29.0 Pure-JS A4 Paginated PDF Builder
const pdfCtx = vm.createContext({ console, Math, Uint8Array, ArrayBuffer, Blob, TextEncoder, window: {}, globalThis: {} });
pdfCtx.window = pdfCtx;
pdfCtx.globalThis = pdfCtx;
vm.runInContext(read('src/render/image_sharp_and_pdf.js'), pdfCtx);
const ISP = pdfCtx.ImageSharpPdf;
assert(ISP && typeof ISP.buildA4PdfBytes === 'function', 'ImageSharpPdf.buildA4PdfBytes must exist');
const dummyJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
const pdfBytes = ISP.buildA4PdfBytes([
  { jpegBytes: dummyJpeg, widthPx: 1654, heightPx: 2339 },
  { jpegBytes: dummyJpeg, widthPx: 1654, heightPx: 2339 }
], { title: 'Unit Test A4 Paginated Score' });
assert(pdfBytes instanceof Uint8Array && pdfBytes.length > 256, 'A4 PDF bytes must be non-empty');
const pdfAscii = Buffer.from(pdfBytes).toString('latin1');
assert(pdfAscii.startsWith('%PDF-1.4\n'), 'PDF must start with %PDF-1.4 header');
assert(pdfAscii.includes('/MediaBox [0 0 595.28 841.89]'), 'PDF pages must use exact standard A4 MediaBox (595.28 x 841.89 pt)');
assert(pdfAscii.includes('/Count 2'), 'PDF must paginate into 2 A4 pages');
assert(pdfAscii.includes('\nxref\n') && pdfAscii.trimEnd().endsWith('%%EOF'), 'PDF must include xref table and %%EOF trailer');
console.log('[PASS] ImageSharpPdf pure-JS multi-page A4 PDF builder');

// 10. v29.0 Editroom Spectral-Flux Variable-Tempo Beat & Downbeat Tracker
const beatCtx = vm.createContext({ console, Math, Float32Array, Int32Array, Uint8Array, Map, Set, window: {}, globalThis: {} });
beatCtx.window = beatCtx;
beatCtx.globalThis = beatCtx;
vm.runInContext(read('src/audio/bgm_sync_engine.js'), beatCtx);
const STMv29 = beatCtx.ScoreTimeMap;
assert(STMv29 && typeof STMv29.analyzeMusicBeatsEditroom === 'function', 'ScoreTimeMap.analyzeMusicBeatsEditroom must exist');
{
  const sr = 22050;
  const durSec = 10.0; // 120 BPM = 2 beats/sec -> 20 beats, 5 bars of 4/4
  const sig = new Float32Array(Math.floor(sr * durSec));
  for (let b = 0; b < 20; b++) {
    const startIdx = Math.floor((0.25 + b * 0.5) * sr);
    const isBar1 = (b % 4) === 0;
    const burstLen = Math.floor(0.085 * sr);
    for (let j = 0; j < burstLen && startIdx + j < sig.length; j++) {
      const t = j / sr;
      const env = Math.exp(-t * 32);
      const lowBass = isBar1 ? 0.95 * Math.sin(2 * Math.PI * 82 * t) : 0.20 * Math.sin(2 * Math.PI * 110 * t);
      const click = 0.55 * Math.sin(2 * Math.PI * (isBar1 ? 920 : 1400) * t);
      sig[startIdx + j] += env * (lowBass + click);
    }
  }
  const res = STMv29.analyzeMusicBeatsEditroom(sig, sr, 4);
  assert(Number.isFinite(res.bpm) && Math.abs(res.bpm - 120) <= 1.8, `Expected ~120 BPM, got ${res.bpm}`);
  assert(Array.isArray(res.beatsSec) && res.beatsSec.length >= 14, `Expected >=14 beats, got ${res.beatsSec?.length}`);
  assert(Array.isArray(res.downbeatsSec) && res.downbeatsSec.length >= 3, `Expected >=3 downbeats, got ${res.downbeatsSec?.length}`);
  assert(Number.isInteger(res.barPhase) && res.barPhase >= 0 && res.barPhase < 4, 'barPhase must be in [0, 3]');
}
console.log('[PASS] ScoreTimeMap.analyzeMusicBeatsEditroom (120 BPM + downbeats)');

// 11. v29.0 MixMasterEngine (Trackspacer dynamic/static sidechain, denoise, order, -14 LUFS + -1 dBTP limiter)
const mixCtx = vm.createContext({ console, Math, Float32Array, Int32Array, Uint8Array, Map, Set, window: {}, globalThis: {} });
mixCtx.window = mixCtx;
mixCtx.globalThis = mixCtx;
vm.runInContext(read('src/audio/mix_master_engine.js'), mixCtx);
const MME = mixCtx.MixMasterEngine;
assert(MME && typeof MME.processTrackspacerOffline === 'function', 'MixMasterEngine must export offline DSP chain');
{
  const sr = 24000;
  const n = sr * 2;
  const bgm = new Float32Array(n);
  const key = new Float32Array(n);
  const rms = (arr, a, b) => {
    let s = 0;
    for (let i = a; i < b; i++) s += arr[i] * arr[i];
    return Math.sqrt(s / Math.max(1, b - a));
  };
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    bgm[i] = 0.45 * Math.sin(2 * Math.PI * 1000 * t);
    key[i] = 0.65 * Math.sin(2 * Math.PI * 1000 * t);
  }
  const bgmInRms = rms(bgm, Math.floor(sr * 0.25), Math.floor(sr * 1.75));
  const dynOut = MME.processTrackspacerOffline(bgm, key, sr, { enabled: true, mode: 'dynamic', depth: 85, focus: 'all' });
  const dynRms = rms(dynOut, Math.floor(sr * 0.25), Math.floor(sr * 1.75));
  const dynCutDb = 20 * Math.log10(bgmInRms / Math.max(1e-6, dynRms));
  assert(dynCutDb > 3.0, `Dynamic Trackspacer should duck colliding 1kHz band >3dB, got ${dynCutDb.toFixed(2)} dB`);

  const staticCurve = MME.analyzeStaticTrackspacerCurve(key, sr);
  const statOut = MME.processTrackspacerOffline(bgm, key, sr, { enabled: true, mode: 'static', depth: 85, focus: 'all', staticCurve });
  const statRms = rms(statOut, Math.floor(sr * 0.25), Math.floor(sr * 1.75));
  const statCutDb = 20 * Math.log10(bgmInRms / Math.max(1e-6, statRms));
  assert(statCutDb > 3.0, `Static Trackspacer should duck colliding 1kHz band >3dB, got ${statCutDb.toFixed(2)} dB`);

  // Denoise reduces quiet noise floor while retaining louder tone
  const noisy = new Float32Array(n);
  let seed = 1337;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return (seed / 0xffffffff) * 2 - 1; };
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const floor = 0.018 * rand();
    noisy[i] = (i > sr ? 0.42 * Math.sin(2 * Math.PI * 440 * t) : 0) + floor;
  }
  const quietInRms = rms(noisy, 2048, Math.floor(sr * 0.8));
  const denoised = MME.processDenoiseOffline(noisy, sr, { enabled: true, amount: 75 });
  const quietOutRms = rms(denoised, 2048, Math.floor(sr * 0.8));
  assert(quietOutRms < quietInRms * 0.72, `Denoise must attenuate quiet noise floor (in=${quietInRms.toFixed(4)}, out=${quietOutRms.toFixed(4)})`);

  // Module reordering
  const dummyScore = { id: 'mix_order_test' };
  const cfg = MME.ensureScoreMixConfig(dummyScore);
  const firstBefore = cfg.moduleOrder[0];
  const secondBefore = cfg.moduleOrder[1];
  MME.moveModuleInOrder(dummyScore, firstBefore, 1);
  assert.equal(cfg.moduleOrder[0], secondBefore, 'moveModuleInOrder must swap module slot down');
  assert.equal(cfg.moduleOrder[1], firstBefore, 'moveModuleInOrder must move first module to slot 1');

  // Master -14 LUFS + -1 dBTP lookahead limiter peak cap
  const loudL = new Float32Array(sr);
  const loudR = new Float32Array(sr);
  for (let i = 0; i < sr; i++) {
    const v = 1.6 * Math.sin(2 * Math.PI * 330 * (i / sr));
    loudL[i] = v;
    loudR[i] = v;
  }
  const lim = MME.applyMasterLufsAndLimiter(loudL, loudR, sr, { lufsAlign: true, targetLufs: -14, ceilingDb: -1.0 });
  let maxPeak = 0;
  for (let i = 0; i < lim.left.length; i++) {
    const a = Math.max(Math.abs(lim.left[i]), Math.abs(lim.right[i]));
    if (a > maxPeak) maxPeak = a;
  }
  const maxPeakDb = 20 * Math.log10(Math.max(1e-7, maxPeak));
  assert(maxPeakDb <= -0.95, `Master limiter must cap true peak <= -0.95 dBFS, got ${maxPeakDb.toFixed(2)} dBFS`);

  // v29.1.0 4-Track DAW Engine assertions
  // 1) Default fresh config has 0 active plugins (clean dry passthrough)
  const freshScore = { id: 'mix_v291_fresh', bpm: 120 };
  const freshCfg = MME.ensureScoreMixConfig(freshScore);
  assert.equal(MME.getActivePluginCount(freshScore), 0, 'Fresh mix config must default to 0 active plugins');

  // 2) Multi-tag maximum compatibility cutoff resolution
  const guitarVocalProf = MME.resolveInstrumentProfile(['fingerstyle_guitar', 'vocal']);
  assert(guitarVocalProf.isMultiTag === true, 'Multi-tag profile must set isMultiTag=true');
  assert(guitarVocalProf.hpfHz < 80 && guitarVocalProf.hpfHz >= 70, `Expected fingerstyle+vocal conservative HPF ~75Hz (<80Hz), got ${guitarVocalProf.hpfHz}`);
  assert.equal(guitarVocalProf.lpfHz, 16500, `Expected fingerstyle+vocal max LPF 16500Hz, got ${guitarVocalProf.lpfHz}`);
  const guitarBassProf = MME.resolveInstrumentProfile(['fingerstyle_guitar', 'bass']);
  assert(guitarBassProf.hpfHz <= 35, `Expected fingerstyle+bass conservative HPF <=35Hz, got ${guitarBassProf.hpfHz}`);

  // 3) 6-node Pro-Q analytical curve & offline low-cut attenuation
  const proqCfg = freshCfg.tracks.video.hpf_eq;
  proqCfg.enabled = true;
  proqCfg.hpf = { enabled: true, freqHz: 80, slope: 24 };
  proqCfg.bands[2].freqHz = 1000;
  proqCfg.bands[2].gainDb = 4.0;
  proqCfg.bands[2].q = 1.1;
  const mag30 = MME.computeProQMagnitudeDb(proqCfg, 30, 48000);
  const mag1k = MME.computeProQMagnitudeDb(proqCfg, 1000, 48000);
  assert(mag30 < -10, `Expected 80Hz 24dB/oct HPF at 30Hz < -10dB, got ${mag30.toFixed(2)} dB`);
  assert(mag1k > 3.0, `Expected +4dB 1kHz Pro-Q peak > +3dB, got ${mag1k.toFixed(2)} dB`);

  const low40 = new Float32Array(sr);
  for (let i = 0; i < sr; i++) low40[i] = 0.5 * Math.sin(2 * Math.PI * 40 * (i / sr));
  const cut40 = MME.processProQOffline(low40, sr, {
    enabled: true,
    hpf: { enabled: true, freqHz: 125, slope: 24 },
    lpf: { enabled: false, freqHz: 18000 },
    bands: []
  });
  const in40Rms = rms(low40, 2400, sr - 1200);
  const out40Rms = rms(cut40, 2400, sr - 1200);
  const atten40Db = 20 * Math.log10(in40Rms / Math.max(1e-7, out40Rms));
  assert(atten40Db > 12, `Expected 125Hz HPF to attenuate 40Hz sine >12dB, got ${atten40Db.toFixed(2)} dB`);

  // 4) BPM-synced stereo delay timing & impulse echo energy
  assert(Math.abs(MME.computeDelayTimeSec('dotted_8', 120) - 0.375) < 1e-6, 'dotted_8 at 120 BPM must equal 0.375s');
  const impL = new Float32Array(sr * 2);
  const impR = new Float32Array(sr * 2);
  for (let i = 0; i < 64; i++) {
    impL[i] = Math.sin((i / 64) * Math.PI);
    impR[i] = Math.sin((i / 64) * Math.PI);
  }
  const delOut = MME.processDelayOffline(impL, impR, sr, { enabled: true, subdiv: 'dotted_8', mix: 0.4, feedback: 0.35, pingPong: true }, 120);
  const echoCenter = Math.round(0.375 * sr);
  const echoEnergy = rms(delOut.left, echoCenter - 64, echoCenter + 128) + rms(delOut.right, echoCenter - 64, echoCenter + 128);
  assert(echoEnergy > 0.05, `Expected delayed stereo echo energy around 0.375s, got ${echoEnergy.toFixed(5)}`);

  // 5) Per-track reorderTrackModule & Step 4 bidirectional HPF sync
  const orderBefore = [...freshCfg.tracks.synth.moduleOrder];
  MME.reorderTrackModule(freshScore, 'synth', 0, 3);
  assert.equal(freshCfg.tracks.synth.moduleOrder[3], orderBefore[0], 'reorderTrackModule must move slot 0 to index 3');
  MME.syncLegacyHpfFromStep4(freshScore, true, 125);
  assert.equal(freshCfg.tracks[freshCfg.focusTrack].hpf_eq.hpf.enabled, true, 'Step 4 HPF toggle must sync to focusTrack Pro-Q HPF');
  assert.equal(freshCfg.tracks[freshCfg.focusTrack].hpf_eq.hpf.freqHz, 125, 'Step 4 HPF freq must sync to focusTrack Pro-Q HPF');

  // 6) Composable Lazy Preset Combo + dry reset
  MME.applyLazyPresetCombo(freshScore, {
    instrumentHpf: true,
    ducking: true,
    safeComp: true,
    instrumentReverb: true
  });
  assert(MME.getActivePluginCount(freshScore) >= 4, 'Composable lazy preset must enable plugins across tracks');
  assert.equal(freshCfg.tracks.bgm.reverb.enabled, false, 'Instrument reverb lazy preset must skip BGM backing track');
  assert.equal(freshCfg.tracks.metro.reverb.enabled, false, 'Instrument reverb lazy preset must skip metronome track');
  assert.equal(freshCfg.tracks[freshCfg.duckTargetTrack].trackspacer.enabled, true, 'Ducking lazy preset must enable Trackspacer on duck target');
  MME.applyLazyPresetCombo(freshScore, { resetAll: true });
  assert.equal(MME.getActivePluginCount(freshScore), 0, 'Lazy preset resetAll must restore 0 active plugins (clean dry)');

  // 7) v29.1.1 Master Bus FX chain (Reverb / Delay / EQ / Comp / Denoise)
  assert(MME.CHANNEL_IDS.includes('master'), 'CHANNEL_IDS must include master bus');
  const busScore = { id: 'mix_v2911_bus', bpm: 120 };
  const busCfg = MME.ensureScoreMixConfig(busScore);
  assert(busCfg.masterBus && Array.isArray(busCfg.masterBus.moduleOrder), 'ensureScoreMixConfig must initialize masterBus');
  assert.equal(MME.getChannelActivePluginCount(busScore, 'master'), 0, 'Fresh masterBus must start with 0 active plugins');
  assert.equal(MME.getChannelConfig(busCfg, 'master'), busCfg.masterBus, 'getChannelConfig(master) must return masterBus');

  // Legacy 'faders' subview migrates cleanly to 'tracks'
  busCfg.activeSubview = 'faders';
  MME.ensureScoreMixConfig(busScore);
  assert.equal(busCfg.activeSubview, 'tracks', 'Legacy mobile faders subview must migrate to tracks');

  // Reorder masterBus without affecting stem moduleOrder
  const synthOrderSnap = [...busCfg.tracks.synth.moduleOrder];
  const busOrderBefore = [...busCfg.masterBus.moduleOrder];
  MME.reorderTrackModule(busScore, 'master', 0, 3);
  assert.equal(busCfg.masterBus.moduleOrder[3], busOrderBefore[0], 'reorderTrackModule(master) must move slot 0 to index 3');
  assert.equal(busCfg.tracks.synth.moduleOrder.join(','), synthOrderSnap.join(','), 'Reordering masterBus must not alter stem moduleOrder');

  // Enable Master Bus Reverb + Delay and verify offline mix renders master delay echo
  busCfg.masterBus.reverb.enabled = true;
  busCfg.masterBus.reverb.mix = 0.22;
  busCfg.masterBus.delay.enabled = true;
  busCfg.masterBus.delay.subdiv = 'dotted_8';
  busCfg.masterBus.delay.mix = 0.42;
  busCfg.masterBus.delay.feedback = 0.3;
  busCfg.master.lufsAlign = false;
  assert.equal(MME.getChannelActivePluginCount(busScore, 'master'), 2, 'Master bus active plugin count must be 2');
  assert.equal(MME.getActivePluginCount(busScore), 2, 'Global active plugin count must include masterBus plugins');

  const busImpL = new Float32Array(sr * 2);
  const busImpR = new Float32Array(sr * 2);
  for (let i = 0; i < 64; i++) {
    const v = 0.8 * Math.sin((i / 64) * Math.PI);
    busImpL[i] = v;
    busImpR[i] = v;
  }
  const busRendered = MME.renderOfflineMixedAudio(busScore, {
    sampleRate: sr,
    synthLeft: busImpL,
    synthRight: busImpR,
    gains: { video: 0, bgm: 0, synth: 1, metro: 0 }
  });
  const busEchoCenter = Math.round(0.375 * sr);
  const busEchoEnergy = rms(busRendered.left, busEchoCenter - 64, busEchoCenter + 128) + rms(busRendered.right, busEchoCenter - 64, busEchoCenter + 128);
  assert(busEchoEnergy > 0.04, `Master bus delay must produce echo energy at 0.375s, got ${busEchoEnergy.toFixed(5)}`);

  // Dry reset clears masterBus too
  MME.applyLazyPresetCombo(busScore, { resetAll: true });
  assert.equal(MME.getChannelActivePluginCount(busScore, 'master'), 0, 'Dry resetAll must also reset masterBus plugins');

  // v29.1.2 Referential stability: repeated ensureScoreMixConfig (60fps RAF) must mutate in-place, never detach EQ/plugin/master refs
  const refTracks = busCfg.tracks;
  const refEq = busCfg.tracks.synth.hpf_eq;
  const refBand3 = refEq.bands[2];
  const refMaster = busCfg.master;
  const refMasterBus = busCfg.masterBus;
  for (let i = 0; i < 10; i++) MME.ensureScoreMixConfig(busScore);
  assert.equal(busScore.mixStudioConfig.tracks, refTracks, 'ensureScoreMixConfig must preserve tracks reference');
  assert.equal(busScore.mixStudioConfig.tracks.synth.hpf_eq, refEq, 'ensureScoreMixConfig must preserve hpf_eq reference');
  assert.equal(busScore.mixStudioConfig.tracks.synth.hpf_eq.bands[2], refBand3, 'ensureScoreMixConfig must preserve band object reference');
  assert.equal(busScore.mixStudioConfig.master, refMaster, 'ensureScoreMixConfig must preserve master reference');
  assert.equal(busScore.mixStudioConfig.masterBus, refMasterBus, 'ensureScoreMixConfig must preserve masterBus reference');
  refEq.enabled = true;
  refBand3.freqHz = 3200;
  refBand3.gainDb = 4.2;
  refBand3.q = 2.85;
  refMaster.gain = 0.62;
  MME.ensureScoreMixConfig(busScore);
  assert.equal(busScore.mixStudioConfig.tracks.synth.hpf_eq.bands[2].freqHz, 3200, 'EQ freq mutation must persist across ensureScoreMixConfig');
  assert.equal(busScore.mixStudioConfig.tracks.synth.hpf_eq.bands[2].gainDb, 4.2, 'EQ gain mutation must persist across ensureScoreMixConfig');
  assert.equal(busScore.mixStudioConfig.tracks.synth.hpf_eq.bands[2].q, 2.85, 'EQ Q mutation must persist across ensureScoreMixConfig');
  assert.equal(busScore.mixStudioConfig.master.gain, 0.62, 'Master fader gain mutation must persist across ensureScoreMixConfig');

  // v29.1.2 Referential stability for ensureScoreAudioSync (prevents lower 5-fader snap-back across RAF ticks)
  const syncRef1 = beatCtx.ensureScoreAudioSync(busScore);
  const mixRef1 = syncRef1.mix;
  for (let i = 0; i < 10; i++) beatCtx.ensureScoreAudioSync(busScore);
  assert.equal(busScore.audioSync, syncRef1, 'ensureScoreAudioSync must preserve audioSync reference');
  assert.equal(busScore.audioSync.mix, mixRef1, 'ensureScoreAudioSync must preserve audioSync.mix reference');
  mixRef1.synthVol = 0.42;
  mixRef1.bgmVol = 1.18;
  mixRef1.metroMuted = true;
  beatCtx.ensureScoreAudioSync(busScore);
  assert.equal(busScore.audioSync.mix.synthVol, 0.42, 'synthVol fader mutation must persist across ensureScoreAudioSync');
  assert.equal(busScore.audioSync.mix.bgmVol, 1.18, 'bgmVol fader mutation must persist across ensureScoreAudioSync');
  assert.equal(busScore.audioSync.mix.metroMuted, true, 'Mute mutation must persist across ensureScoreAudioSync');
}
console.log('[PASS] MixMasterEngine v29.1.2 (in-place referential stability, 4-track + Master Bus FX, Pro-Q3, BPM delay, Trackspacer, -14 LUFS)');

// 12. v29.0 StudioColorGrade .cube 3D LUT Parser & Sampler
{
  const vidSrc = read('src/video/06_webgl2_lanczos_overlay_studio.js');
  const lutStart = vidSrc.indexOf('const STUDIO_COLOR_PRESETS');
  const lutEnd = vidSrc.indexOf('function createWebGL2Supersampler(');
  assert(lutStart >= 0 && lutEnd > lutStart, 'StudioColorGrade block must exist in 06_webgl2_lanczos_overlay_studio.js');
  const lutCtx = vm.createContext({ console, Math, Float32Array, window: {}, state: {} });
  lutCtx.window = lutCtx;
  vm.runInContext(vidSrc.slice(lutStart, lutEnd), lutCtx);
  const CG = lutCtx.StudioColorGrade;
  assert(CG && typeof CG.parseCubeLut === 'function' && typeof CG.sampleCubeLut === 'function', 'StudioColorGrade must expose parseCubeLut & sampleCubeLut');
  const cubeText = [
    'TITLE "WarmTest"',
    'LUT_3D_SIZE 2',
    '0.0 0.0 0.0',
    '1.0 0.1 0.0',
    '0.0 1.0 0.0',
    '1.0 1.0 0.1',
    '0.0 0.0 0.9',
    '1.0 0.1 0.9',
    '0.0 1.0 0.9',
    '1.0 1.0 0.9'
  ].join('\n');
  const lut = CG.parseCubeLut(cubeText);
  assert.equal(lut.size, 2);
  assert.equal(lut.title, 'WarmTest');
  const [r, g, b] = CG.sampleCubeLut(lut, 1, 0, 0);
  assert(Math.abs(r - 1.0) < 1e-4 && Math.abs(g - 0.1) < 1e-4 && Math.abs(b - 0.0) < 1e-4, `LUT sample mismatch: ${r},${g},${b}`);
}
console.log('[PASS] StudioColorGrade .cube 3D LUT parser & trilinear sampler');

// 13. v29.2 Commercial-Safe Export Font Guardrail (Zero raw .fillText in src/render & src/video)
{
  for (const dir of ['src/render', 'src/video']) {
    const absDir = new URL(`${dir}/`, root);
    for (const file of fs.readdirSync(absDir)) {
      if (!file.endsWith('.js') || file === 'export_fonts.js') continue;
      const src = read(`${dir}/${file}`);
      const rawMatches = [...src.matchAll(/\.fillText\s*\(/g)];
      assert.equal(rawMatches.length, 0, `${dir}/${file} must not call raw .fillText( directly; use scoreFillText for SIL OFL commercial-safe export`);
    }
  }
}
console.log('[PASS] Commercial-safe OFL export font guardrail (0 raw .fillText in src/render & src/video)');

// 14. v29.2 Pro-Q3 Black-Hole Notch + 48dB/oct Slopes + 4 New DSP Plugins + Dynamic Installed Rack
{
  const mmeCtx = vm.createContext({
    console, Math, Float32Array, Int16Array, Uint8Array, Array, Object, Set, Map, Number, Boolean, String,
    window: {}, globalThis: {}
  });
  mmeCtx.window = mmeCtx;
  mmeCtx.globalThis = mmeCtx;
  vm.runInContext(read('src/audio/mix_master_engine.js'), mmeCtx);
  const MME = mmeCtx.MixMasterEngine;

  const sc = { id: 'v292_dsp_test', bpm: 120, beatsPerBar: 4, measures: [] };
  const cfg = MME.ensureScoreMixConfig(sc);
  // Fresh tracks must start with empty dynamic plugin rack []
  assert.deepEqual(Array.from(cfg.tracks.synth.installedPlugins), [], 'Fresh track must start with empty installedPlugins []');
  assert.deepEqual(Array.from(cfg.masterBus.installedPlugins), [], 'Fresh masterBus must start with empty installedPlugins []');

  // Mount, reorder, and unmount plugins dynamically
  assert.equal(MME.addTrackPlugin(sc, 'synth', 'hpf_eq', true), true);
  assert.equal(MME.addTrackPlugin(sc, 'synth', 'tone_eq', true), true);
  assert.equal(MME.addTrackPlugin(sc, 'synth', 'transient', true), true);
  assert.equal(MME.addTrackPlugin(sc, 'synth', 'exciter', true), true);
  assert.equal(MME.addTrackPlugin(sc, 'synth', 'chorus', true), true);
  assert.deepEqual(Array.from(cfg.tracks.synth.installedPlugins), ['hpf_eq', 'tone_eq', 'transient', 'exciter', 'chorus']);
  assert.equal(cfg.activePlugin, 'chorus', 'addTrackPlugin must focus newly added plugin in activePlugin');

  MME.reorderInstalledPlugin(sc, 'synth', 4, 1);
  assert.deepEqual(Array.from(cfg.tracks.synth.installedPlugins), ['hpf_eq', 'chorus', 'tone_eq', 'transient', 'exciter']);
  MME.removeTrackPlugin(sc, 'synth', 'chorus');
  assert.equal(cfg.tracks.synth.installedPlugins.includes('chorus'), false, 'removeTrackPlugin must unmount plugin');
  assert.equal(cfg.tracks.synth.chorus.enabled, false, 'removeTrackPlugin must disable plugin');

  // Pro-Q 48dB/oct Butterworth HPF vs 12dB/oct HPF steepness + 24dB Black-Hole Notch depth
  const eqCfg = cfg.tracks.synth.hpf_eq;
  eqCfg.enabled = true;
  eqCfg.hpf.enabled = true;
  eqCfg.hpf.freqHz = 120;
  eqCfg.hpf.slope = 12;
  const atten12 = MME.computeProQMagnitudeDb(eqCfg, 40, 48000);
  eqCfg.hpf.slope = 48;
  const atten48 = MME.computeProQMagnitudeDb(eqCfg, 40, 48000);
  assert(atten48 < atten12 - 20, `48dB/oct HPF must cut far deeper than 12dB/oct at 40Hz (${atten48.toFixed(1)} vs ${atten12.toFixed(1)} dB)`);

  eqCfg.hpf.enabled = false;
  eqCfg.bands[2].type = 'notch';
  eqCfg.bands[2].freqHz = 1000;
  eqCfg.bands[2].q = 12.0;
  eqCfg.bands[2].slope = 24;
  const notchDb = MME.computeProQMagnitudeDb(eqCfg, 1000, 48000);
  const sideDb = MME.computeProQMagnitudeDb(eqCfg, 1600, 48000);
  assert(notchDb < -36, `24dB black-hole notch must plunge below -36 dB at center freq, got ${notchDb.toFixed(1)} dB`);
  assert(Math.abs(sideDb) < 2.0, `High-Q notch must preserve adjacent frequencies, got ${sideDb.toFixed(2)} dB at 1600Hz`);

  // Offline DSP smoke verification for all 4 new plugins (finite, bounded, active audible change)
  const sr = 24000;
  const n = sr;
  const inL = new Float32Array(n);
  const inR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const env = i < 480 ? Math.sin((i / 480) * Math.PI) : Math.exp(-(i - 480) / 6000) * 0.4;
    const sVal = env * (0.5 * Math.sin(2 * Math.PI * 220 * t) + 0.3 * Math.sin(2 * Math.PI * 1000 * t));
    inL[i] = sVal;
    inR[i] = sVal;
  }
  const tOut = MME.processToneEqOffline(inL, sr, { enabled: true, warmthDb: 3.5, bodyDb: -2.0, airDb: 4.0 });
  const trOut = MME.processTransientOffline(inL, sr, { enabled: true, attack: 60, sustain: -30 });
  const exOut = MME.processExciterOffline(inL, sr, { enabled: true, mode: 'tube', drive: 65, mix: 50, toneHz: 3200 });
  const chOut = MME.processChorusOffline(inL, inR, sr, { enabled: true, rateHz: 1.1, depth: 50, mix: 40, width: 150 });
  for (const [label, arr] of [['tone_eq', tOut], ['transient', trOut], ['exciter', exOut], ['chorus_L', chOut.left], ['chorus_R', chOut.right]]) {
    let maxAbs = 0;
    for (let i = 0; i < n; i++) {
      assert(Number.isFinite(arr[i]), `${label} produced NaN/Inf at ${i}`);
      const a = Math.abs(arr[i]);
      if (a > maxAbs) maxAbs = a;
    }
    assert(maxAbs > 0.05 && maxAbs < 4.0, `${label} output amplitude out of expected range: ${maxAbs}`);
  }
  // Stereo chorus with width 150% must introduce genuine L/R stereo difference
  let lrDiff = 0;
  for (let i = 0; i < n; i++) lrDiff += Math.abs(chOut.left[i] - chOut.right[i]);
  assert(lrDiff / n > 0.002, `Chorus must generate stereo L/R spread, got ${(lrDiff / n).toFixed(5)}`);

  // Verify high-DPI Bezier vector drum_stage.js renders with zero text calls
  const drumCtx = vm.createContext({ Math, Object, Array, Number, Boolean, String, console });
  vm.runInContext(read('src/render/drum_stage.js'), drumCtx);
  const drumScore = {
    id: 'drum_vis_test', bpm: 112, beatsPerBar: 4,
    measures: [{ events: [{ beat: 0, dur: 1, notes: [{ str: 6, fret: 36, drumRole: 'kick' }, { str: 3, fret: 38, drumRole: 'snare' }] }, { beat: 1, dur: 1, notes: [{ str: 1, fret: 42, drumRole: 'hihat' }] }] }]
  };
  const dv = drumCtx.ensureScoreDrumVisual(drumScore);
  assert.equal(dv.mode, 'drum_hybrid');
  assert(vm.runInContext('Object.keys(DRUM_VISUAL_PALETTES).length', drumCtx) >= 5, 'Must provide >=5 curated drum palettes');
  let bezierCalls = 0, textCalls = 0;
  const fakeGrad = { addColorStop() {} };
  const fakeCtx = {
    save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {},
    rect() {}, roundRect() {}, clip() {}, fill() {}, stroke() {}, setLineDash() {}, translate() {}, rotate() {}, scale() {},
    quadraticCurveTo() { bezierCalls++; }, bezierCurveTo() { bezierCalls++; },
    createLinearGradient() { return fakeGrad; }, createRadialGradient() { return fakeGrad; },
    fillText() { textCalls++; }
  };
  drumCtx.drawStandingDrumPadCard(
    fakeCtx, drumScore, drumScore.measures[0], 0, 0, 0, 640, 480, true, 0.2, 0.1,
    { ink: '#F8FAFC', muted: '#94A3B8', dark: true, cardBg: 'transparent', line: 'rgba(148,163,184,0.2)', acc: '#0071E3' },
    1, 1, 'drum_hybrid'
  );
  assert(bezierCalls > 0, 'Vector drum stage must draw smooth Bezier curves');
  assert.equal(textCalls, 0, 'Vector drum stage must have zero text rendered on drums');

  // Verify ScoreSvgContext supports createRadialGradient & renders drum_stage without throwing
  class MockDOMMatrix {
    constructor(init) {
      if (Array.isArray(init)) [this.a, this.b, this.c, this.d, this.e, this.f] = init;
      else if (init instanceof MockDOMMatrix) [this.a, this.b, this.c, this.d, this.e, this.f] = [init.a, init.b, init.c, init.d, init.e, init.f];
      else [this.a, this.b, this.c, this.d, this.e, this.f] = [1, 0, 0, 1, 0, 0];
    }
    translateSelf(x, y) { this.e += this.a * x + this.c * y; this.f += this.b * x + this.d * y; return this; }
    scaleSelf(x, y = x) { this.a *= x; this.b *= x; this.c *= y; this.d *= y; return this; }
    rotateSelf() { return this; }
    inverse() { return new MockDOMMatrix(); }
    multiply() { return new MockDOMMatrix(); }
    transformPoint(p) { return { x: p.x, y: p.y }; }
    toString() { return `matrix(${this.a} ${this.b} ${this.c} ${this.d} ${this.e} ${this.f})`; }
  }
  const svgCtx = vm.createContext({ Math, Object, Array, Number, Boolean, String, console, DOMMatrix: MockDOMMatrix });
  vm.runInContext(read('src/render/score_svg.js'), svgCtx);
  vm.runInContext(read('src/render/drum_stage.js'), svgCtx);
  const svgSurface = vm.runInContext('new ScoreSvgContext({ width: 640, height: 480 }, "qa-drum")', svgCtx);
  svgCtx.drawStandingDrumPadCard(
    svgSurface, drumScore, drumScore.measures[0], 0, 0, 0, 640, 480, true, 0.2, 0.1,
    { ink: '#F8FAFC', muted: '#94A3B8', dark: true, cardBg: 'transparent', line: 'rgba(148,163,184,0.2)', acc: '#0071E3' },
    1, 1, 'drum_hybrid'
  );
  const svgOut = svgSurface.markup();
  assert(svgOut.includes('<radialGradient') && svgOut.includes('<path'), 'ScoreSvgContext must emit radialGradient and Bezier paths for drum stage');
}
console.log('[PASS] v29.2 Pro-Q3 notch/48dB slopes, 4 new Mix DSP plugins, empty dynamic rack & vector drum kit');

// 19. 6-Theme System & Export Active Pill Visibility Guardrail
{
  const shellJs = read('src/ui/workbench_shell.js');
  const wbCss = read('src/styles/workbench_v25.css');
  const expectedThemes = ['pure', 'dark', 'paper', 'slate', 'mint', 'obsidian'];
  const themeBlock = shellJs.match(/const THEME_DEFS = \[([\s\S]*?)\];/);
  assert(themeBlock, 'workbench_shell.js must define THEME_DEFS');
  const actualOrder = [...themeBlock[1].matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(actualOrder, expectedThemes, 'THEME_DEFS order must keep pure (1st) and dark (2nd) at the top');
  for (const tid of expectedThemes) {
    assert(
      new RegExp(`id:\\s*'${tid}'`).test(shellJs),
      `workbench_shell.js THEME_DEFS must register theme "${tid}"`
    );
    assert(
      wbCss.includes(`html[data-ui-theme="${tid}"]`) && wbCss.includes(`[data-ui-theme="${tid}"]`),
      `workbench_v25.css must define root and shell tokens for theme "${tid}"`
    );
  }
  assert(
    shellJs.includes('document.documentElement.dataset.uiTheme') &&
      shellJs.includes('document.documentElement.dataset.uiScheme'),
    'applyUiTheme() must propagate data-ui-theme and data-ui-scheme onto <html>'
  );
  // Ensure export rows define --exp-c and pressed pills always have non-empty fallback colors
  assert(
    /\.osf-exp-row\s*\{[\s\S]*?--exp-c\s*:/.test(wbCss) &&
      /\.osf-exp-row-video\s*\{[\s\S]*?--exp-c\s*:/.test(wbCss) &&
      /\.osf-exp-row-score\s*\{[\s\S]*?--exp-c\s*:/.test(wbCss) &&
      /\.osf-exp-row-symbolic\s*\{[\s\S]*?--exp-c\s*:/.test(wbCss),
    'All export row containers (.osf-exp-row / -video / -score / -symbolic) must define --exp-c'
  );
  const pillMatch = wbCss.match(/\.osf-exp-pills\s+button\[aria-pressed="true"\]\s*\{([^}]+)\}/);
  assert(pillMatch, 'workbench_v25.css must style .osf-exp-pills button[aria-pressed="true"]');
  const pillBody = pillMatch[1];
  assert(
    /background\s*:\s*var\(--exp-c\s*,/.test(pillBody) &&
      /border-color\s*:\s*var\(--exp-c\s*,/.test(pillBody) &&
      /color\s*:\s*var\(--exp-on-c\s*,/.test(pillBody),
    '.osf-exp-pills button[aria-pressed="true"] must provide fallbacks for background, border-color, and color'
  );
  // Verify balanced braces in workbench_v25.css
  const openBraces = (wbCss.match(/\{/g) || []).length;
  const closeBraces = (wbCss.match(/\}/g) || []).length;
  assert.equal(openBraces, closeBraces, `workbench_v25.css braces must stay balanced (${openBraces} vs ${closeBraces})`);
}
console.log('[PASS] 6-Theme System (pure/dark/paper/slate/mint/obsidian) & Export Active Pill Contrast Guardrail');

// 20. v29.3.0 Chinese Brand Rebrand ("流动谱面工作箱") & #17 Animated Vector Icon Guardrail
{
  const distHtml = read('dist/index.html');
  const manifest = JSON.parse(read('dist/manifest.webmanifest'));
  const iconSvg = read('dist/icon.svg');
  const repairHtml = read('dist/repair.html');
  const swJs = read('dist/sw.js');
  const verJson = JSON.parse(read('dist/version.json'));
  assert.equal(manifest.name, '流动谱面工作箱', 'manifest.webmanifest name must be 流动谱面工作箱');
  assert.equal(manifest.short_name, '流动谱面工作箱', 'manifest.webmanifest short_name must be 流动谱面工作箱');
  assert(manifest.icons.some((i) => i.src === 'icon-192.png') && manifest.icons.some((i) => i.src === 'icon-512.png'), 'manifest must include 192 & 512 PNG icons');
  assert(fs.existsSync(new URL('../dist/icon-192.png', import.meta.url)) && fs.existsSync(new URL('../dist/icon-512.png', import.meta.url)), 'dist must ship icon-192.png and icon-512.png');
  assert(iconSvg.includes('osfBrandSweepX') && iconSvg.includes('osf-logo-light') && iconSvg.includes('osf-logo-dark') && iconSvg.includes('#FFFFFF') && iconSvg.includes('#0071E3') && iconSvg.includes('#18202F') && iconSvg.includes('#38BDF8'), 'dist/icon.svg must ship both light (white) and dark (titanium) #17 animated Apple Pro vector logos');
  assert(distHtml.includes('<title>流动谱面工作箱'), 'dist/index.html title must use 流动谱面工作箱');
  assert(distHtml.includes('renderFlowScoreBrandSvg') && distHtml.includes('getFlowScoreFaviconDataUri') && distHtml.includes('流动谱面工作箱 <small>'), 'dist/index.html must embed dual-theme dynamic #17 topbar logo, favicon switcher, and Chinese brand');
  assert(repairHtml.includes('流动谱面工作箱') && repairHtml.includes('./icon.svg'), 'dist/repair.html must use new Chinese brand & icon');
  assert(swJs.includes('icon-192.png') && swJs.includes('icon-512.png'), 'dist/sw.js must precache PNG PWA icons');
  assert.equal(verJson.product, '流动谱面工作箱', 'dist/version.json must record product name');
}
console.log('[PASS] v29.3.0 Brand Identity (流动谱面工作箱) & #17 Dynamic Vector Icon / PWA Assets Guardrail');

// 21. v29.5.0 Multi-Mode 3D Game Engine, Multi-Select Metronome, Dynamic Color, Adaptive Checker, Blur & Changelog Guardrail
{
  // 21a. 4-mode 3D Game Engine deterministic render on both Canvas2D mock and ScoreSvgContext (zero raw fillText)
  let g3TextCalls = 0;
  const g3Ctx = vm.createContext({
    console,
    Math,
    scoreFillText(_c, txt) { if (txt) g3TextCalls++; },
    hexToRgbaStr: (hex, a) => `rgba(0,113,227,${a})`,
    getTuningMidiArray: () => [64, 59, 55, 50, 45, 40]
  });
  g3Ctx.window = g3Ctx;
  g3Ctx.globalThis = g3Ctx;
  vm.runInContext(read('src/render/guitar_game_3d.js'), g3Ctx);
  const G3 = g3Ctx.GuitarGame3DEngine;
  assert(G3 && Object.keys(G3.MODES).length === 4, 'guitar_game_3d.js must expose all 4 3D modes');
  for (const preset of ['comfort','reading','teaching','rock_neck','stage_show','minimal_alpha']) {
    assert(G3.PRESETS[preset], `missing game preset ${preset}`);
  }
  const legacyGame = { game3dConfig: { pitch: 0, vpY: 0 } };
  const legacyConfig = G3.ensureConfig(legacyGame);
  assert.equal(legacyConfig.scrollRate, 1);
  assert.equal(legacyConfig.vpY, 0);
  assert(G3.cameraConfig(legacyConfig).flat);
  for (const speedCurve of ['linear', 'perspective', 'accel']) {
    for (const scrollRate of [.25, .55, .75, 1, 2]) {
      const config = { ...G3.defaultConfig(), speedCurve, scrollRate, pitch: 88, fov: 1.85 };
      const camera = G3.cameraConfig(config);
      assert.equal(G3.mapDepthProgress(0, camera).u, 0);
      assert.equal(G3.mapDepthProgress(camera.lookaheadBeats, camera).u, 1);
      assert(Number.isFinite(G3.mapDepthProgress(-.21 * camera.lookaheadBeats, camera).u));
      const flat = G3.cameraConfig({ ...config, projection: 'flat' });
      assert.equal(G3.mapDepthProgress(1, flat).zScale, 1);
      assert.equal(G3.mapDepthProgress(1, flat).u, scrollRate / config.lookaheadBeats);
    }
  }
  assert(Object.keys(G3.PALETTES).length >= 5, 'guitar_game_3d.js must expose >=5 palettes');
  const mockScore = {
    id: 'g3test', title: 'Test', bpm: 120, beatsPerBar: 4, beatUnit: 4, capo: 0,
    measures: [
      { bar: 1, effectiveBeats: 4, events: [
        { beat: 0, dur: 1, tech: 'slide', notes: [{ str: 6, fret: 3 }, { str: 3, fret: 0 }] },
        { beat: 1, dur: 0.5, tech: 'hammer', notes: [{ str: 6, fret: 5 }] },
        { beat: 2, dur: 1, tech: 'bend_full', notes: [{ str: 2, fret: 8 }] },
        { beat: 3, dur: 0.5, notes: [{ str: 1, fret: 12, tech: 'harmonic', harmonicFret: 12 }] }
      ] },
      { bar: 2, effectiveBeats: 4, events: [
        { beat: 0, dur: 1, notes: [{ str: 4, fret: 5, isDead: true }] }
      ] }
    ]
  };
  const refA = G3.ensureConfig(mockScore);
  const refB = G3.ensureConfig(mockScore);
  assert.strictEqual(refA, refB, 'ensureScoreGame3DConfig must preserve object reference');
  let drawCalls = 0;
  const noopGrad = () => ({ addColorStop() {} });
  const mock2d = {
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, lineCap: 'butt', font: '', textAlign: 'left', textBaseline: 'top',
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, setLineDash() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {},
    rect() {}, roundRect() {}, arc() {}, ellipse() {}, clip() {},
    fill() { drawCalls++; }, stroke() { drawCalls++; }, fillRect() { drawCalls++; }, strokeRect() { drawCalls++; },
    createLinearGradient: noopGrad, createRadialGradient: noopGrad
  };
  for (const mode of Object.keys(G3.MODES)) {
    mockScore.game3dConfig.mode = mode;
    const before = drawCalls;
    G3.draw(mock2d, mockScore, 0, 0.25, 0.125, 0, 0, 800, 360, { accent: '#0071E3', ink: '#FFFFFF' }, 1, { isDarkBg: true });
    assert(drawCalls > before + 5, `3D game mode "${mode}" must issue vector draw calls`);
  }
  assert(g3TextCalls > 0, '3D game engine must route labels through scoreFillText');
  // Drum & piano auto-lane adaptation
  const drumMock = { onlyDrums: true, beatsPerBar: 4, measures: [{ bar: 1, events: [{ beat: 0, dur: 1, notes: [{ drumRole: 'kick' }, { drumRole: 'hihat_closed' }] }] }] };
  G3.draw(mock2d, drumMock, 0, 0, 0, 0, 0, 640, 300, { accent: '#0071E3' }, 1, {});
  const pianoMock = { notationKind: 'jianpu_grand', beatsPerBar: 4, measures: [{ bar: 1, events: [{ beat: 0, dur: 1, notes: [{ midi: 60 }, { midi: 64 }] }], lhEvents: [{ beat: 0, dur: 2, notes: [{ midi: 48 }] }] }] };
  G3.draw(mock2d, pianoMock, 0, 0, 0, 0, 0, 640, 300, { accent: '#0071E3' }, 1, {});
  for (const pk of Object.keys(G3.PRESETS)) {
    G3.applyPreset(mockScore, pk);
    assert.equal(mockScore.game3dConfig.preset, pk, `applyGame3DPreset(${pk}) should record preset key`);
  }

  // 21b. Multi-select metronome & 5 new motion FX preserve referential identity
  const scM = { id: 'm295', bpm: 100, beatsPerBar: 4, measures: [{ bar: 1, effectiveBeats: 4 }] };
  const mc1 = MFX.ensureScoreMotionConfig(scM);
  assert.equal(mc1.conveyorAnchorX, 0.08, 'conveyorAnchorX default must be 0.08');
  for (const fk of ['playedFade', 'nextBarPrelight', 'noteHitPulse', 'barlineSweep', 'downbeatBreath']) {
    assert.equal(mc1[fk], false, `new motion flag ${fk} must default to false`);
  }
  assert.strictEqual(MFX.ensureScoreMotionConfig(scM), mc1, 'ensureScoreMotionConfig must mutate in place');
  const mv1 = MFX.ensureScoreMetronomeVisual(scM);
  MFX.setMetronomeLayer(scM, 'barlineFlash', true);
  MFX.setMetronomeLayer(scM, 'playheadFlash', true);
  MFX.setMetronomeLayer(scM, 'cornerDots', true);
  MFX.setMetronomeLayer(scM, 'pendulum', true);
  assert.strictEqual(MFX.ensureScoreMetronomeVisual(scM), mv1, 'ensureScoreMetronomeVisual must preserve reference after multi-layer updates');
  const resolvedL = MFX.resolveMetronomeLayers(mv1);
  assert(resolvedL.barlineFlash && resolvedL.playheadFlash && resolvedL.cornerDots && resolvedL.pendulum, 'All toggled metronome layers must stay active simultaneously');

  // 21c. WCAG adaptive checkerboard & dynamic palette off-by-default
  const svgUtilCtx = vm.createContext({
    console, Math,
    hexToRgbaStr: (hex, a) => `rgba(0,0,0,${a})`
  });
  vm.runInContext(read('src/render/score_svg.js'), svgUtilCtx);
  assert.equal(svgUtilCtx.computeCheckerToneForInk('#FFFFFF', 'auto'), 'dark', 'White ink must select dark checkerboard');
  assert.equal(svgUtilCtx.computeCheckerToneForInk('#1D1D1F', 'auto'), 'light', 'Black ink must select light checkerboard');
  assert.equal(svgUtilCtx.computeCheckerToneForInk('#FFFFFF', 'light'), 'light', 'Manual light override must be respected');
  const palKeys = vm.runInContext('Object.keys(stagePalettes)', svgUtilCtx);
  assert.deepEqual([palKeys[0], palKeys[1]], ['transparent', 'transparentLight'], 'transparent and transparentLight must sit first in stagePalettes');
  const basePal = { bg: null, ink: '#1D1D1F', staffLine: '#626872', accent: '#0071E3' };
  assert.strictEqual(svgUtilCtx.resolveDynamicStagePalette(basePal, { stageAppearance: {} }, 0, 0.5), basePal, 'Dynamic color must be no-op when off');
  const dynScore = { beatsPerBar: 4, stageAppearance: { preset: 'transparent', dynamicColor: { mode: 'bw_flash', amount: 1, smooth: 0, rate: 'beat' } } };
  const palBeat0 = svgUtilCtx.resolveDynamicStagePalette(basePal, dynScore, 0, 0.1);
  const palBeat1 = svgUtilCtx.resolveDynamicStagePalette(basePal, dynScore, 0, 1.1);
  assert.notEqual(palBeat0.ink, palBeat1.ink, 'bw_flash dynamic color must alternate ink across beats');

  // 21c-2. ScoreSvgContext integration for guitar_game_3d (zero fillText error, emits <path> and gradients)
  g3Ctx.DOMMatrix = class FakeMatrix {
    constructor(init) { this.s = typeof init === 'string' ? init : 'matrix(1, 0, 0, 1, 0, 0)'; }
    toString() { return this.s; }
    translateSelf() {} scaleSelf() {} rotateSelf() {}
    inverse() { return this; }
    multiply() { return this; }
  };
  vm.runInContext(read('src/render/score_svg.js'), g3Ctx);
  const ScoreSvgCtor = vm.runInContext('ScoreSvgContext', g3Ctx);
  const fakeCanvas = { width: 800, height: 360 };
  const g3Svg = new ScoreSvgCtor(fakeCanvas, 'g3-test');
  mockScore.game3dConfig.mode = 'curved_tunnel';
  G3.draw(g3Svg, mockScore, 0, 0.05, 0.02, 0, 0, 800, 360, { accent: '#0071E3', ink: '#FFFFFF' }, 1, { isDarkBg: true });
  const g3Markup = g3Svg.markup();
  assert(g3Markup.includes('<path') && g3Markup.includes('<linearGradient'), '3D game stage must emit vector SVG paths and gradients via ScoreSvgContext');

  // 21d. OsfViewport 90deg rotation inverse mapping math + Changelog inline JSON
  const distHtml = read('dist/index.html');
  const clMatch = distHtml.match(/<script type="application\/json" id="osfChangelogData">([\s\S]*?)<\/script>/);
  assert(clMatch, 'dist/index.html must embed #osfChangelogData parsed from CHANGELOG.md');
  const clArr = JSON.parse(clMatch[1]);
  const pkgVer = JSON.parse(read('package.json')).version;
  assert(Array.isArray(clArr) && clArr.length >= 5 && clArr[0].version === `v${pkgVer}`, `Embedded changelog must start with v${pkgVer}`);
  assert(distHtml.includes('applyVideoBackgroundBlurPass') && distHtml.includes('drawStageVideoBackdrop'), 'dist/index.html must include video blur pass & live stage video backdrop');
  assert(distHtml.includes('osf-force-landscape') && distHtml.includes('osfBtnExitLandscape') && distHtml.includes('osfWizardSyncBar'), 'dist/index.html must include forced landscape & mobile 4-button sync bar');
  assert(read('src/ui/workspaces.js').includes('isScoreTimeInsideClipTrim'), 'monitorMix must mute synth outside clipScoreTrim');
  assert(read('src/video/alpha_export.js').includes('isScoreTimeInsideClipTrim'), 'alpha_export addClipAudio must skip synth notes outside clipScoreTrim');
  assert(read('src/ui/stage_direct_editor.js').includes('data-dl-vsrc'), 'forced landscape voice split panel must provide inline source/mode chips');
  const verJson = JSON.parse(read('dist/version.json'));
  assert.equal(verJson.version, pkgVer, `dist/version.json version must match package.json (${pkgVer})`);
  assert(!distHtml.includes('__OSF_APP_VERSION__'), 'dist/index.html must resolve all __OSF_APP_VERSION__ placeholders');
  assert(distHtml.includes(`const CURRENT_APP_VERSION = '${pkgVer}';`), `CURRENT_APP_VERSION must match ${pkgVer}`);
  const distNoChangelog = distHtml.replace(clMatch[0], '');
  assert(!distNoChangelog.includes('#5C3A21') && !distNoChangelog.includes('4K实景演示') && !distNoChangelog.includes('4K 高频琴弦测试源'), 'dist/index.html (excluding changelog) must not contain legacy fake guitar/soundbox preview backdrop');
}
console.log('[PASS] v29.5.0 4-Mode 3D Game Engine, Multi-Select Metronome, Dynamic Color, Adaptive Checker, Blur & Changelog Guardrail');

// 22. v29.6.0 Upright Advanced Portrait Mode, Harmonic Audio/Video BPM Matching & Direct Canvas Element Guardrail
{
  const bpmCtx = vm.createContext({
    window: {}, console, Math, Float32Array, Int32Array, Uint8Array, Map, Set, Date, performance: { now: () => 0 },
    CustomEvent: class CustomEvent { constructor(t, o) { this.type = t; this.detail = o?.detail; } }
  });
  vm.runInContext(read('src/audio/bgm_sync_engine.js'), bpmCtx);
  const STM = bpmCtx.window.ScoreTimeMap;
  assert.equal(typeof STM.compareAudioBpmWithScore, 'function', 'compareAudioBpmWithScore must be exported');
  assert.equal(typeof STM.estimateAccurateAudioBpm, 'function', 'estimateAccurateAudioBpm must be exported');

  // Exact match
  const cExact = STM.compareAudioBpmWithScore(90.4, 90, 0.85);
  assert.equal(cExact.status, 'matched', '90.4 vs 90 must match');
  // Double-time harmonic match (180 vs 90 -> no problem!)
  const cDouble = STM.compareAudioBpmWithScore(180, 90, 0.85);
  assert.equal(cDouble.status, 'harmonic_match', '180 vs 90 must be harmonic_match');
  assert.equal(cDouble.normalizedBpm, 90, '180 folded against 90 must normalize to 90');
  assert.equal(cDouble.factor, 0.5, '180 folded against 90 factor must be 0.5');
  // Half-time harmonic match (45 vs 90 -> no problem!)
  const cHalf = STM.compareAudioBpmWithScore(45, 90, 0.82);
  assert.equal(cHalf.status, 'harmonic_match', '45 vs 90 must be harmonic_match');
  assert.equal(cHalf.normalizedBpm, 90, '45 folded against 90 must normalize to 90');
  // True mismatch (95 vs 90 -> alert!)
  const cMis = STM.compareAudioBpmWithScore(95, 90, 0.8);
  assert.equal(cMis.status, 'mismatch', '95 vs 90 must be mismatch');
  assert.equal(cMis.diffBpm, 5, '95 vs 90 diffBpm must be +5');
  assert(Math.abs(cMis.speedRatio - 95 / 90) < 0.001, '95 vs 90 speedRatio must equal 95/90');
  // Double-time mismatch (190 vs 90 -> fold to 95, diff +5!)
  const cMisDbl = STM.compareAudioBpmWithScore(190, 90, 0.8);
  assert.equal(cMisDbl.status, 'mismatch', '190 vs 90 must be mismatch');
  assert.equal(cMisDbl.normalizedBpm, 95, '190 folded against 90 must normalize to 95');
  assert.equal(cMisDbl.diffBpm, 5, '190 folded against 90 diffBpm must be +5');
  // Low confidence -> unknown
  const cLow = STM.compareAudioBpmWithScore(95, 90, 0.05);
  assert.equal(cLow.status, 'unknown', 'low confidence must return unknown');

  // Synthetic 95 BPM stereo-like pulse track at 44100 Hz
  const sr = 44100;
  const durSec = 10;
  const sig = new Float32Array(sr * durSec);
  const period = 60 / 95;
  for (let t = 0.2; t < durSec - 0.1; t += period) {
    const idx0 = Math.floor(t * sr);
    const len = Math.min(sig.length - idx0, Math.floor(0.045 * sr));
    for (let i = 0; i < len; i++) {
      const env = Math.exp(-i / (0.011 * sr));
      sig[idx0 + i] += env * (Math.sin(2 * Math.PI * 110 * i / sr) * 0.7 + Math.sin(2 * Math.PI * 880 * i / sr) * 0.3);
    }
  }
  const est95 = STM.estimateAccurateAudioBpm(sig, sr, 4);
  assert(est95.bpm && est95.confidence >= 0.25, `Synthetic 95 BPM click track must detect BPM confidently (got ${est95.bpm}, conf=${est95.confidence})`);
  const cmp95 = STM.compareAudioBpmWithScore(est95.bpm, 95, est95.confidence);
  assert(cmp95.status === 'matched' || cmp95.status === 'harmonic_match', `Synthetic 95 BPM should match 95 (got raw=${est95.bpm}, norm=${cmp95.normalizedBpm}, status=${cmp95.status})`);
  const cmpVs90 = STM.compareAudioBpmWithScore(est95.bpm, 90, est95.confidence);
  assert.equal(cmpVs90.status, 'mismatch', `Synthetic 95 BPM compared to 90 BPM score must trigger mismatch (got norm=${cmpVs90.normalizedBpm})`);

  // Structural guardrails: no auto forced-landscape on entering advanced mode; direct canvas element & tempo sync hooks present
  const sdeSrc = read('src/ui/stage_direct_editor.js');
  assert(sdeSrc.includes('detectDeviceProfile()'), 'OsfViewport must expose detectDeviceProfile()');
  assert(sdeSrc.includes('if (enable && opts.forceVirtual)'), 'syncForcedLandscapeState must only rotate when opts.forceVirtual is explicitly true');
  assert(sdeSrc.includes('osfAdvPortraitBanner') && sdeSrc.includes('osfTempoAlertBar') && sdeSrc.includes('globalScope.OsfTempoSync'), 'Upright portrait tip & global OsfTempoSync must be present');
  assert(sdeSrc.includes('hitTestCanvasElement') && sdeSrc.includes('focusCanvasElement') && sdeSrc.includes('pulseToolbarElement'), 'Direct canvas element hit/focus/pulse helpers must be present');
  assert(read('src/ui/workflow_pages.js').includes('osfFrameElStrip') && read('src/ui/workflow_pages.js').includes('drawInteractiveElementSlots'), 'Step 2 Frame page must render interactive element slots & highlight strip');
  assert(read('src/video/06_webgl2_lanczos_overlay_studio.js').includes('_lastMetroRect'), 'Clip composite must track metronome corner bounds');
  assert(read('src/ui/window_controller.js').includes("key: 'tempoTime'") && read('src/ui/window_controller.js').includes("key: 'metronome'"), 'Clip inspector must include independent tempoTime and metronome module toggles');
}
console.log('[PASS] v29.6.0 Upright Advanced Portrait Mode, Harmonic Audio/Video BPM Matching & Direct Canvas Element Guardrail');

// 23. v29.7.0 Jianying Always-On Multi-Track Timeline, Bound Video-Audio Detach, Lossless BPM Sync, Dual Audio Toggles & Vector Overlays
{
  // 23a. Zero silent autoAlignFirstNote(..., true) across entire src/
  for (const rel of [
    'src/audio/05_webaudio_synth_and_universal_importers.js',
    'src/video/06_webgl2_lanczos_overlay_studio.js',
    'src/ui/timeline_dock.js',
    'src/ui/stage_direct_editor.js'
  ]) {
    const src = read(rel);
    assert(!/autoAlignFirstNote\s*\([^)]*,\s*true\s*\)/.test(src), `${rel} must NOT call autoAlignFirstNote(..., true) silently`);
  }
  assert(read('src/ui/03_state_vault_and_pitch_reconciler.js').includes('vidLoopBgToFullScore: false'), 'vidLoopBgToFullScore must default to false');
  assert(!read('src/audio/05_webaudio_synth_and_universal_importers.js').includes('v.muted = Boolean(hasBgmAudio)'), 'syncStageBackdropVideoTime must not hardcode v.muted = Boolean(hasBgmAudio)');
  assert(read('src/video/alpha_export.js').includes('videoLeft:') && read('src/video/alpha_export.js').includes('synthLeft:'), 'alpha_export must pass videoLeft and synthLeft into MixMasterEngine');
  assert(read('src/ui/mix_studio_page.js').includes('osf-daw-bound-pill'), 'Step 5 Mix must display bound detached audio badge on video lane without adding extra tracks');
  assert(read('src/audio/bgm_sync_engine.js').includes('shouldUsePcmVideoAudio'), 'BgmRuntime.updateLiveMix must preserve muted <video> when PCM video scheduler is active');

  // 23b. TimelineClipEngine unit verification
  const sr = 1000;
  const fakePcm = new Float32Array(sr * 10);
  for (let i = 0; i < fakePcm.length; i++) fakePcm[i] = 0.5;
  const fakeBuf = { sampleRate: sr, duration: 10, numberOfChannels: 1, getChannelData: () => fakePcm };
  const vidBufMap = new Map();
  const undoStack = [];
  const tceCtx = vm.createContext({
    console, Math, Date, JSON, Map, Set, Float32Array, Number, Array, Boolean, String,
    state: { vidElement: { duration: 10 }, vidUsingSynthetic4K: false, vidLoopBgToFullScore: false, _lastVideoSkippedDecode: false, speed: 1, vidScoreOffsetSec: 0 },
    BgmRuntime: { videoTrackBuffers: vidBufMap, buffers: new Map(), getEffectiveMixGains: () => ({ video: 1, bgm: 1, synth: 1, metro: 0 }) },
    CommandHistory: { push(label, undo, redo) { undoStack.push({ label, undo, redo }); } },
    getExactScoreDurationSec: () => 24,
    ensureScoreAudioSync: (sc) => (sc.audioSync ||= { downbeatSec: 0, anchors: [], mix: { videoVol: 1, videoMuted: false, synthVol: 0.72, synthMuted: false, bgmOffsetMs: 0 } })
  });
  tceCtx.window = tceCtx;
  vm.runInContext(read('src/video/timeline_clip_engine.js'), tceCtx);
  const TCE = tceCtx.TimelineClipEngine;
  const sc = { id: 'sc_test', bpm: 96, editBpm: 96, isPublicDemo: true };
  TCE.initForVideoDuration(sc, 10, true);
  assert.equal(TCE.getTotalTimelineDuration(sc), 24, 'Short 10s video + 24s score must preserve full 24s timeline duration');
  assert.equal(TCE.resolveVideoFrameAt(sc, 15, 10, false).hold, true, 'Default hold mode must freeze last frame past 10s');
  TCE.setVideoEndMode(sc, 'blank');
  assert.equal(TCE.resolveVideoFrameAt(sc, 15, 10, false).active, false, 'Blank end mode must deactivate video past 10s');

  // >220MB undecoded detach refusal
  tceCtx.state._lastVideoSkippedDecode = true;
  assert.equal(TCE.detachVideoAudio(sc).reason, 'large_undecoded', '>220MB video without decoded PCM must report large_undecoded');
  tceCtx.state._lastVideoSkippedDecode = false;

  // With decoded PCM: detach stays bound to 'video' channel
  vidBufMap.set(sc.id, { buffer: fakeBuf, durationSec: 10, peaks: new Float32Array(64) });
  assert.equal(TCE.detachVideoAudio(sc).ok, true, 'detachVideoAudio must succeed when PCM buffer exists');
  assert.equal(sc.timelineClip.audioDetached, true);
  assert.equal(sc.timelineClip.audioChannel, 'video', 'Detached audio must stay bound to video mix channel');
  assert.equal(TCE.shouldUsePcmVideoAudio(sc), true);
  const splitRes = TCE.splitSegmentAt(sc, 'audio', 4);
  assert.equal(splitRes.ok, true, 'splitSegmentAt must split detached audio segment');
  assert.equal(sc.timelineClip.audioSegments.length, 2);
  assert.equal(sc.timelineClip.videoSegments.length, 1, 'Splitting detached audio must not alter video segment');
  TCE.nudgeAudioMs(sc, 500, splitRes.rightId);
  assert.equal(sc.timelineClip.audioSegments[1].timelineStart, 4.5, 'nudgeAudioMs must shift second detached audio segment by +0.5s');

  // Offline render preserves silence in the 4.0..4.5s gap
  const off = TCE.renderVideoAudioTrackOffline(sc, 0, 6, sr);
  assert(Math.abs(off.left[2000] - 0.5) < 0.01, 'Audio before split gap must render PCM');
  assert.equal(off.left[4250], 0, 'Audio inside shifted gap 4.0..4.5s must be silent');
  assert(Math.abs(off.left[5000] - 0.5) < 0.01, 'Audio after shifted start 4.5s must resume PCM');

  // Deleting all video segments returns 0 track end (does not resurrect raw duration)
  TCE.deleteSegment(sc, 'video', sc.timelineClip.videoSegments[0].id);
  assert.equal(TCE.getVideoTrackEnd(sc), 0, 'Deleting all video segments must report 0s video end');
  assert(undoStack.length >= 4, 'Timeline clip mutations must record CommandHistory undo entries');

  // 23c. OverlayLayersEngine unit + OFL cmap + ScoreSvgContext verification
  const cmapRaw = JSON.parse(read('src/vendor/export-font-cmap.json'));
  const cmapSet = new Set(Object.values(cmapRaw).join(''));
  let olFillCount = 0;
  const oleCtx = vm.createContext({
    console, Math, Date, JSON, Map, Set, WeakMap, Number, Array, Boolean, String,
    scoreFontCoverage: cmapSet,
    scoreFillText(_c, txt) { if (txt) olFillCount++; },
    scoreMeasureText(_c, txt) { return { width: String(txt || '').length * 14 }; },
    state: {
      vidOvBox: { cx: 0.5, cy: 0.8, widthPct: 94, heightPct: 26, style: 'pure-alpha', alpha: 0, vidAdjust: { cropTop: 5, cropBottom: 4, cropLeft: 3, cropRight: 2, fitMode: 'contain' } }
    },
    CommandHistory: { push() {} }
  });
  oleCtx.window = oleCtx;
  vm.runInContext(read('src/video/overlay_layers_engine.js'), oleCtx);
  const OLE = oleCtx.OverlayLayersEngine;

  // Verify all default sticker & template strings are 100% covered by embedded SIL OFL font cmap
  for (const sdef of OLE.STICKER_DEFS) {
    const miss = Array.from(OLE.getMissingExportChars(sdef.defaultText));
    assert.equal(miss.length, 0, `Sticker default text "${sdef.defaultText}" has uncovered OFL glyph: ${miss.join('')}`);
  }
  for (const tdef of OLE.TEMPLATE_DEFS) {
    if (tdef.addTitle?.text) {
      const miss = Array.from(OLE.getMissingExportChars(tdef.addTitle.text));
      assert.equal(miss.length, 0, `Template title "${tdef.addTitle.text}" has uncovered OFL glyph: ${miss.join('')}`);
    }
    if (tdef.addSticker?.text) {
      const miss = Array.from(OLE.getMissingExportChars(tdef.addSticker.text));
      assert.equal(miss.length, 0, `Template sticker "${tdef.addSticker.text}" has uncovered OFL glyph: ${miss.join('')}`);
    }
  }

  // SRT & LRC parsers
  const srtCues = OLE.parseSrt('1\n00:00:01,250 --> 00:00:03,500\n前奏开始\n\n2\n00:00:04.000 --> 00:00:06.200\n主歌\n');
  assert.equal(srtCues.length, 2);
  assert.equal(srtCues[0].startSec, 1.25);
  assert.equal(srtCues[0].text, '前奏开始');
  const lrcCues = OLE.parseLrc('[00:02.50][00:10.00]副歌\n[00:05.00]尾奏\n', 30);
  assert.equal(lrcCues.length, 3);
  assert.equal(lrcCues[0].startSec, 2.5);
  assert.equal(lrcCues[2].startSec, 10);

  const olScore = { id: 'ol_1', bpm: 100, capo: 2, isPublicDemo: true };
  const txtIt = OLE.addTextItem(olScore, 0.5);
  const stkIt = OLE.addStickerItem(olScore, 'star_focus', 0.5);
  OLE.importSubtitles(olScore, '1\n00:00:00,200 --> 00:00:04,000\n演奏示范\n', true);
  assert(OLE.exportSrt(olScore).includes('00:00:00,200 --> 00:00:04,000'), 'exportSrt must round-trip timestamps');
  const splitOvId = OLE.splitItemAt(olScore, txtIt.id, 2.0);
  assert(Boolean(splitOvId), 'splitItemAt must split overlay item');

  // Apply template preserves user manual crop!
  OLE.applyTemplate(olScore, 'cinema_blur', true);
  assert.equal(oleCtx.state.vidOvBox.vidAdjust.cropTop, 5, 'applyTemplate must preserve user cropTop');
  assert.equal(oleCtx.state.vidOvBox.vidAdjust.cropRight, 2, 'applyTemplate must preserve user cropRight');
  assert.equal(oleCtx.state.vidOvBox.customInkActive, true, 'cinema_blur template must enable custom ink color');

  // Render through mock Canvas2D & hitTest
  const fakeCanvasEl = {};
  const mockCtx = {
    font: '700 24px Inter', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'center', textBaseline: 'middle', lineCap: 'butt', lineJoin: 'miter',
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, fill() {}, stroke() {}, strokeRect() {}, setLineDash() {}, roundRect() {}
  };
  const drawnRects = OLE.drawAll(mockCtx, 1280, 720, 1.0, olScore, { canvasEl: fakeCanvasEl, selectedId: stkIt.id });
  assert(drawnRects.length >= 3, 'drawAll must render active text, sticker & subtitle layers');
  assert(olFillCount >= 3, 'OverlayLayersEngine must route typography through scoreFillText');
  const hit = OLE.hitTest(fakeCanvasEl, stkIt.cx, stkIt.cy);
  assert(Boolean(hit), 'hitTest must find visible overlay item at its center');

  // Dist HTML markers
  const distHtml = read('dist/index.html');
  for (const marker of ['btnVideoAudioToggle', 'osfMobSynthAudio', 'osfMobVideoAudio', 'osfJyHost', 'JianyingTimeline', 'TimelineClipEngine', 'OverlayLayersEngine', 'osfTabTargetMode']) {
    assert(distHtml.includes(marker), `dist/index.html missing v29.7.0 marker: ${marker}`);
  }

  // v29.7.1 regression assertions:
  // 1) Step 5 mixer play calls startPlayback/stopPlayback (never undefined togglePlayback)
  assert(!read('src/ui/mix_studio_page.js').includes('togglePlayback('), 'mix_studio_page.js must not call undefined togglePlayback');
  // 2) Segment slowdown shifts overlapping neighbor forward in same undoable op
  const spScore = { id: 'sp-test', bpm: 120, editBpm: 120, measures: [{ events: [] }] };
  TCE.initForVideoDuration(spScore, 2, true);
  const spSplitRes = TCE.splitSegmentAt(spScore, 'video', 1.0);
  assert(spSplitRes.ok, 'splitSegmentAt(1.0) should succeed');
  const firstId = spScore.timelineClip.videoSegments[0].id;
  TCE.updateSegmentProps(spScore, 'video', firstId, { speed: 0.5 });
  assert.equal(spScore.timelineClip.videoSegments[0].speed, 0.5, 'first segment slowed to 0.5x');
  assert(spScore.timelineClip.videoSegments[1].timelineStart >= 2.0, 'second segment must shift to >=2.0s without overlapping');
  // 3) SRT round-trip preserves multiline text and valid short cue timing
  const srtRaw = '1\n00:00:01,100 --> 00:00:01,200\n第一行\n第二行\n';
  const srtScore = { id: 'srt-rt' };
  OLE.importSubtitles(srtScore, srtRaw, 'test.srt', true);
  const srtOut = OLE.exportSrt(srtScore);
  assert(srtOut.includes('00:00:01,100 --> 00:00:01,200'), `SRT short cue timing drifted: ${srtOut}`);
  assert(srtOut.includes('第一行\n第二行'), `SRT multiline cue collapsed: ${srtOut}`);
  // 4) Ripple delete entry & muted pill AA contrast (no opacity: 0.52)
  assert(read('src/ui/jianying_timeline.js').includes('seg:ripple_delete'), 'JianyingTimeline must expose ripple delete action');
  assert(!read('src/styles/workbench_v25.css').includes('.osf-jy-aud-pill.is-muted { opacity: 0.52'), 'Muted audio pill must not use opacity: 0.52');

  // 5) v29.7.2 Cloudflare Pages 308 pretty-URL redirect resilience in dist/sw.js
  {
    const swCode = read('dist/sw.js');
    const verJson = JSON.parse(read('dist/version.json'));
    const scope = 'https://flowscore-studio.pages.dev/';
    const cacheStore = new Map();
    let skipWaitingCalled = false;
    const listeners = {};
    const makeRes = (body, { contentType = 'text/html; charset=utf-8', redirected = false, headers = {} } = {}) => {
      const hdrs = new Headers({ 'content-type': contentType, ...headers });
      const res = new Response(body, { status: 200, statusText: 'OK', headers: hdrs });
      if (redirected) Object.defineProperty(res, 'redirected', { value: true });
      return res;
    };
    const swCtx = vm.createContext({
      URL, Request, Response, Headers, Set, Map, Promise, Error, console,
      caches: {
        async open(k) {
          if (!cacheStore.has(k)) cacheStore.set(k, new Map());
          const m = cacheStore.get(k);
          return {
            async put(req, res) { m.set(typeof req === 'string' ? req : req.url, res); },
            async match(req) {
              const hit = m.get(typeof req === 'string' ? req : req.url);
              return hit ? hit.clone() : undefined;
            }
          };
        },
        async keys() { return Array.from(cacheStore.keys()); },
        async delete(k) { return cacheStore.delete(k); },
        async match(req) {
          const key = typeof req === 'string' ? req : req.url;
          for (const m of cacheStore.values()) {
            if (m.has(key)) return m.get(key).clone();
          }
          return undefined;
        }
      },
      fetch: async (input) => {
        const u = typeof input === 'string' ? input : input.url;
        if (u === scope) return makeRes(`<meta name="osf-build-hash" content="${verJson.buildHash}">`, { redirected: false });
        if (u === scope + 'index.html') return makeRes(`<meta name="osf-build-hash" content="${verJson.buildHash}">`, { redirected: true, headers: { 'content-encoding': 'br', 'content-length': '12' } });
        if (u === scope + 'OpenScoreFlow_Studio.html') return makeRes('<html></html>', { redirected: true });
        if (u === scope + 'repair.html') return makeRes('<title>repair</title>', { redirected: true, headers: { 'content-encoding': 'br', 'content-length': '9' } });
        if (u === scope + 'version.json') return makeRes(JSON.stringify(verJson), { contentType: 'application/json' });
        if (u === scope + 'manifest.webmanifest') return makeRes('{}', { contentType: 'application/manifest+json' });
        return makeRes('ok', { contentType: 'application/octet-stream' });
      }
    });
    swCtx.self = {
      registration: { scope },
      skipWaiting() { skipWaitingCalled = true; return Promise.resolve(); },
      clients: { claim: () => Promise.resolve() },
      addEventListener(type, fn) { listeners[type] = fn; }
    };
    vm.runInContext(swCode, swCtx);
    let installPromise = null;
    listeners.install({ waitUntil(p) { installPromise = p; } });
    await installPromise;
    const activeCache = cacheStore.get(`openscoreflow:${scope}:${verJson.buildHash}`);
    assert(activeCache && activeCache.size >= 6, 'sw.js must populate build-hashed cache');
    for (const [k, res] of activeCache.entries()) {
      assert.equal(Boolean(res.redirected), false, `Cached SW response for ${k} must NOT be redirected (breaks Cloudflare Pages navigation with ERR_FAILED)`);
      assert.equal(res.headers.get('content-encoding'), null, `Cleaned cached response for ${k} must strip content-encoding`);
    }
    assert.equal(skipWaitingCalled, true, 'sw.js must call self.skipWaiting() after atomic hash verification');
    const runFetch = async (targetUrl, offline = false) => {
      const prevFetch = swCtx.fetch;
      if (offline) swCtx.fetch = async () => { throw new Error('offline'); };
      let respPromise = null;
      listeners.fetch({
        request: { url: targetUrl, method: 'GET', mode: 'navigate' },
        respondWith(p) { respPromise = p; }
      });
      const r = await respPromise;
      swCtx.fetch = prevFetch;
      return r;
    };
    for (const navUrl of [scope, scope + 'index.html', scope + 'OpenScoreFlow_Studio.html', scope + 'OpenScoreFlow_Studio', scope + 'repair.html', scope + 'repair']) {
      const r = await runFetch(navUrl, navUrl.includes('repair'));
      assert(r && r.status === 200 && !r.redirected, `Navigation ${navUrl} must return clean 200 non-redirected response`);
    }
  }
}
console.log('[PASS] v29.7.0 Jianying Always-On Multi-Track Timeline, Bound Video-Audio Detach, Lossless BPM Sync & Vector Overlays Guardrail');
