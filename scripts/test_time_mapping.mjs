// node scripts/test_time_mapping.mjs [--compare c5f322b]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = path => readFileSync(root + path, 'utf8');
const enginePath = 'src/audio/bgm_sync_engine.js';
const engine = read(enginePath);
const audio = read('src/audio/05_webaudio_synth_and_universal_importers.js');
function section(source, start, end) {
  const i = source.indexOf(start), j = source.indexOf(end, i);
  assert(i >= 0 && j > i, `Missing source section ${start}`);
  return source.slice(i, j);
}
const model = section(read('src/ui/03_state_vault_and_pitch_reconciler.js'),
  'function getSecPerBeat(', 'async function initBrowserCacheVault(');
function loadMap(source, helpers = model) {
  return Function('window', `${helpers}\n${source}\nreturn window.ScoreTimeMap;`)({});
}
function close(actual, expected) {
  assert(Math.abs(actual - expected) < 1e-8, `expected ${expected}, got ${actual}`);
}
function score(b = 4, unit = 4, bars = 8) {
  return {
    id: 'time-test', bpm: 120, beatsPerBar: b, beatUnit: unit,
    measures: Array.from({ length: bars }, () => ({ events: [] })),
    notationKind: 'staff5_only', creationTemplate: 'piano'
  };
}
const map = loadMap(engine);
for (const api of [map, loadMap(engine, '')]) {
  for (const [b, unit, seconds] of [[6, 8, 1.5], [2, 2, 2], [4, 4, 2]]) {
    const s = score(b, unit);
    const sync = api.ensureScoreAudioSync(s);
    sync.downbeatSec = 1;
    sync.anchors.push({ bar: 2, timeSec: 1 + seconds });
    close(api.getScoreBeatTimeSec(s, 2, 0), seconds);
    close(api.getScoreBeatTimeSec(s, 9, 0), 8 * seconds);
    close(api.mediaTimeToScoreTime(1 + seconds, s), seconds);
    close(api.scoreTimeToMediaTime(s, seconds), 1 + seconds);
    close(api.getSegmentBpms(s)[0].bpm, 120);
  }
}

{
  const s = score();
  const sync = map.ensureScoreAudioSync(s);
  sync.anchors = [{ bar: 4, timeSec: 9 }, { bar: 2, timeSec: 2 }, { bar: 3, timeSec: 5 }];
  const check = (at, media) => {
    close(map.scoreTimeToMediaTime(s, at), media);
    close(map.mediaTimeToScoreTime(s, media), at);
  };
  check(3, 3.5);
  check(8, 13);
  sync.anchors[2].timeSec = 6;
  check(4, 6);
  sync.anchors[2].beat = 1;
  check(4.5, 6);
  sync.anchors[2].bar = 2;
  check(2.5, 6);
  sync.downbeatSec = 1;
  check(1, 1.5);
  sync.anchors.splice(1, 1, { bar: 2, timeSec: 3 });
  check(2, 3);
  s.measures[0].effectiveBeats = 1;
  check(0.5, 3);
  s.beatsPerBar = 3;
  check(3.5, 9);
  s.measures[1] = { effectiveBeats: 2 };
  check(3, 9);
  s.bpm = 60;
  check(6, 9);
  s.beatUnit = 8;
  check(3, 9);
  sync.anchors = [{ bar: 2, timeSec: 4 }, { bar: 3, timeSec: 3 }];
  assert.equal(map.buildMonotonicTimeMapPoints(s).length, 2);
  map.buildMonotonicTimeMapPoints(s)[1].scoreSec = 99;
  check(0.5, 4);
  sync.anchors.length = 0;
  s.editBpm = 90;
  check(3, 3);
  s.editBpm = 60;
  check(3, 4);
  sync.anchors.push({ bar: 1, timeSec: 2 }, { bar: 9, timeSec: 10 });
  check(0, 2);
  s.measures.pop();
  check(map.getScoreBeatTimeSec(s, 8, 0), 10);
}
console.log('PASS meter, pickup, anchor edits, tempo, inverse mapping and tail');

// Run production transport, BGM and synth dispatch with independently controlled
// wall and audio clocks. Observe the sampler inputs, including scheduled clicks.
function transport(s, mode = 'audio') {
  let wall = 1000, frame;
  const notes = [], ticks = [];
  const state = { speed: 1, currentTimeSec: 0, audioEnabled: true, metronomeEnabled: true, triggeredKeys: new Set() };
  const ctx = {
    currentTime: 10, state: 'running', destination: {},
    createGain: () => ({ gain: {}, connect() {}, disconnect() { this.off = true; } }),
    createBufferSource: () => ({ playbackRate: {}, connect() {}, disconnect() {}, start() {}, stop() {} })
  };
  const pcm = {
    shouldUsePcmVideoAudio: () => mode === 'pcm',
    startVideoAudioPlayback(_, t, speed) { this.origin = ctx.currentTime; this.start = t; this.speed = speed; },
    getPlaybackMediaTime() { return this.start + (ctx.currentTime - this.origin) * this.speed; },
    stopVideoAudioPlayback() {}
  };
  const env = {
    window: { WorkbenchShell: { getActiveStep: () => 'stage' } },
    state, ctx: mode === 'wall' ? null : ctx, TimelineClipEngine: pcm,
    performance: { now: () => wall }, getActiveScore: () => s, getTuningMidiArray: () => [64],
    harmonicOffset: () => 0, syncTransportUI() {},
    document: { getElementById: () => ({ classList: { add() {}, remove() {} }, pause() {} }) },
    requestAnimationFrame(fn) { frame = fn; return 1; },
    cancelAnimationFrame() { frame = null; },
    StudioSampler: {
      prepare() {},
      playPitchedNote(_, dest, tone, midi, when) { notes.push({ tone, midi, when }); return true; },
      playMetronomeSample(_, dest, tone, down, when) { ticks.push({ dest, down, when }); return true; }
    }
  };
  const api = Function(...Object.keys(env), [
    model, engine, 'const ScoreTimeMap = window.ScoreTimeMap;',
    section(audio, 'let audioCtx =', 'function readFileAsDataURL('),
    section(audio, 'function getPlaybackTotalScoreDuration(', 'function syncTransportUI('),
    section(audio, 'let nextPlaybackPaint', 'let toastTimer'),
    'audioCtx = ctx; return { start: startPlayback, stop: stopPlayback, bgm: BgmRuntime, map: ScoreTimeMap };'
  ].join('\n'))(...Object.values(env));
  if (mode === 'bgm') api.bgm.buffers.set(s.id, { buffer: { duration: 60 } });
  return {
    ...api, state, ctx, pcm, notes, ticks,
    advance(ms, audioMs = ms) {
      wall += ms;
      ctx.currentTime += audioMs / 1000;
      frame?.(wall);
      return state.currentTimeSec;
    }
  };
}
{
  const t = transport(score(), 'wall');
  t.start();
  close(t.advance(500), 0.5);
  close(t.advance(700), 1.2);
  t.stop();
  close(t.advance(9000), 1.2);
  t.start();
  close(t.advance(200), 1.4);
  t.state.currentTimeSec = 0.3;
  close(t.advance(400), 0.3);
  close(t.advance(200), 0.5);
  close(t.advance(20000), 16);
  assert.equal(t.state.isPlaying, false);
}
{
  const s = score();
  s.editBpm = 90;
  const t = transport(s);
  t.start();
  close(t.advance(800), 0.6);
  t.ctx.state = 'suspended';
  close(t.advance(400, 0), 0.9);
  t.ctx.state = 'running';
  close(t.advance(400, 100), 1.2);
  close(t.advance(800, 400), 1.5);
}
{
  const s = score(6, 8);
  s.measures[0].events = [{ beat: 1, notes: [{ midi: 60 }] }];
  const t = transport(s);
  t.bgm.buffers.set(s.id, { firstOnsetSec: 2 });
  close(t.map.autoAlignFirstNoteToAudio(s).downbeatSec, 1.75);
  s.measures[0].effectiveBeats = 2;
  t.bgm.buffers.set(s.id, { firstOnsetSec: 0, onsetsSec: [0, 1, 2.02, 4.99] });
  await t.map.autoTrackVariableTempoAnchors(s);
  close(s.audioSync.anchors[0].timeSec, 2.02);
  close(s.audioSync.anchors[1].timeSec, 4.99);
}
{
  const s = score();
  s.measures[0].events = Array.from({ length: 16 }, (_, i) => ({ beat: i / 4, notes: [{ midi: 48 + i }] }));
  s.measures[1].events = [{ beat: 0, notes: [{ midi: 72 }, { midi: 79 }] }];
  const t = transport(s);
  t.start();
  close(t.advance(2000, 450), 0.45);
  assert.deepEqual(t.notes.map(n => [n.tone, n.midi]), [['piano', 48]]);
  close(t.ticks.at(-1).when, 10.5);
  t.stop();
  assert(t.ticks.at(-1).dest.off);
  t.advance(3000);
  t.start();
  close(t.advance(50), 0.5);
  close(t.advance(1500), 2);
  assert.deepEqual(t.notes.map(n => n.midi), [48, 52, 72, 79]);
  t.advance(10);
  assert.equal(t.notes.length, 4);
  t.state.currentTimeSec = 0;
  close(t.advance(16), 0);
  assert.equal(t.notes.at(-1).midi, 48);
}
{
  const s = score();
  s.measures[0].events = [1.9, 1.94, 2, 2].map((beat, i) => ({ beat, notes: [{ midi: 60 + i }] }));
  const t = transport(s);
  t.start();
  close(t.advance(1000), 1);
  assert.deepEqual(t.notes.map(n => n.midi), [62, 63]);
  t.stop();
  t.start();
  close(t.advance(450), 1.45);
  assert.equal(t.notes.length, 2);
  const tick = t.ticks.at(-1);
  close(tick.when, 11.5);
  close(t.advance(50), 1.5);
  assert.equal(t.ticks.at(-1), tick);
  assert(!tick.dest.off);
  t.advance(450);
  const pending = t.ticks.at(-1);
  t.state.currentTimeSec = 0.25;
  close(t.advance(10), 0.25);
  assert(pending.dest.off);
}
for (const mode of ['audio', 'bgm', 'pcm']) {
  const s = score(6, 8);
  const sync = map.ensureScoreAudioSync(s);
  sync.downbeatSec = 2;
  sync.anchors = [{ bar: 2, timeSec: 5 }, { bar: 3, timeSec: 6 }];
  const t = transport(s, mode);
  t.state.countInEnabled = true;
  t.start();
  close(t.state.currentTimeSec, -1.5);
  close(t.advance(1700), 0.1);
  close(t.advance(1000), 0.6);
  t.state.speed = 0.5;
  close(t.advance(0), 0.6);
  close(t.advance(400), 0.7);
  t.state.currentTimeSec = 1.5;
  close(t.advance(100), 1.5);
  close(t.advance(400), 1.8);
  sync.loopEnabled = true;
  sync.loopStartBar = sync.loopEndBar = 2;
  close(t.advance(6000), 1.8);
  close(t.advance(100), 1.875);
  t.stop();
}
{
  const s = score(2, 2, 1);
  s.measures[0].events = [{ beat: 0, notes: [{ midi: 65 }] }];
  const t = transport(s);
  t.state.loopEnabled = true;
  t.start();
  close(t.advance(4010), 0.01);
  assert.equal(t.notes.length, 2);
  close(t.advance(100), 0.11);
}
console.log('PASS clocks, pause, seek, count-in, loops, speed, BGM, PCM, late notes, piano MIDI and click cancellation');

for (const mode of ['audio', 'bgm', 'pcm']) {
  const s = score(6, 8, 3);
  s.measures[0].effectiveBeats = 2;
  s.measures.forEach((m, i) => { m.events = [{ beat: 0, notes: [{ midi: 60 + i }] }]; });
  s.measures[1].events.push({ beat: 5, notes: [{ midi: 67 }] });
  const sync = map.ensureScoreAudioSync(s);
  Object.assign(sync, {
    loopEnabled: true, loopStartBar: 3, loopEndBar: 3, downbeatSec: 1,
    anchors: [{ bar: 2, timeSec: 2 }, { bar: 3, timeSec: 5 }]
  });
  const t = transport(s, mode);
  Object.assign(t.state, { countInEnabled: true, loopEnabled: true, speed: 1.25 });
  t.start({ previewBar: 0 });
  close(t.state.currentTimeSec, 0);
  t.advance(900);
  close(t.state.currentTimeSec, 0.5);
  assert(!t.state.isPlaying);
  t.start({ previewBar: 1 });
  close(t.state.currentTimeSec, 0.5);
  close(t.advance(2000), 1.75);
  close(t.advance(350), 1.96875);
  assert(t.state.isPlaying);
  assert.equal(t.ticks.filter(tick => tick.down).length, 2);
  close(t.advance(500), 2);
  assert(!t.state.isPlaying);
  assert.deepEqual(t.notes.map(n => n.midi), [60, 61, 67]);
  assert(sync.loopEnabled && t.state.loopEnabled && t.state.countInEnabled);
  t.start({ type: 'click' });
  close(t.state.currentTimeSec, 2);
  assert.equal(t.notes.at(-1).midi, 62);
  t.stop();
  t.start({ previewBar: 1 });
  t.advance(100);
  t.stop();
  t.start();
  close(t.state.currentTimeSec, 2);
  t.stop();
  sync.loopEnabled = false;
  t.state.currentTimeSec = 0;
  t.start();
  close(t.state.currentTimeSec, -1.5);
}
console.log('PASS zero-based bar preview, exclusive end, natural/manual stop and restored normal transport');

function denseScore() {
  const s = score(4, 4, 1024);
  s.audioSync = { downbeatSec: 1, anchors: Array.from({ length: 1023 }, (_, i) =>
    ({ bar: i + 2, beat: 0, timeSec: 1 + (i + 1) * 2 + (i % 2 ? 0 : 0.125) })) };
  return s;
}
function batch(api, s, count) {
  const out = new Float64Array(count * 2);
  const start = performance.now();
  for (let i = 0; i < count; i++) {
    const bar = i * 101 % 1023;
    const media = api.scoreTimeToMediaTime(s, bar * 2 + 1);
    out[2 * i] = media;
    out[2 * i + 1] = api.mediaTimeToScoreTime(s, media);
  }
  const elapsed = performance.now() - start;
  for (let i = 0; i < count; i++) {
    const at = (i * 101 % 1023) * 2 + 1;
    close(out[2 * i], at + 1.0625);
    close(out[2 * i + 1], at);
  }
  return elapsed;
}
const sides = [{ name: 'current', api: map }];
const compare = process.argv.indexOf('--compare');
if (compare !== -1) {
  const rev = process.argv[compare + 1];
  assert(/^[a-f0-9]{7,40}$/i.test(rev), 'Specify a baseline commit ID');
  const source = execFileSync('git', ['show', `${rev}:${enginePath}`], { cwd: root, encoding: 'utf8' });
  sides.unshift({ name: rev, api: loadMap(source) });
}
for (const side of sides) {
  side.s = denseScore();
  side.runs = [];
  batch(side.api, side.s, 12);
}
const count = 100;
for (let round = 0; round < 5; round++) {
  for (const side of sides) side.runs.push(batch(side.api, side.s, count));
}
for (const side of sides) {
  const times = side.runs.sort((a, b) => a - b).map(n => n.toFixed(2));
  console.log(`PASS ${side.name}: 1024 bars, 1023 anchors, ${count} round trips × 5, median ${times[2]} ms, range ${times[0]}–${times[4]} ms`);
}
