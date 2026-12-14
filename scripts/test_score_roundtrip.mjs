// Run with Playwright on NODE_PATH (or installed locally) and Chrome/Chromium.
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
const cache = join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx');
const paths = ['.', ...(existsSync(cache) ? readdirSync(cache).map(dir => join(cache, dir)) : [])];
const { chromium } = require(require.resolve('playwright', {paths}));
const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
const example = process.argv[2] || new URL('../../OpenScoreFlow-本地评测/v21.0.1复测/harmonics.gp', import.meta.url);
const fixture = process.argv[2] === '--generated' ? null :
  (process.argv[2] || existsSync(example)) ? readFileSync(example).toString('base64') : null;
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
try {
  const page = await browser.newPage();
  const audio = read('audio/05_webaudio_synth_and_universal_importers.js');
  const editor = read('ui/08_direct_note_editor.js');
  const render = read('render/04_matte_engraver_standing_and_piano_waterfall.js');
  const bundle = [
    read('vendor/jszip-3.10.1/dist/jszip.min.js'), read('ui/03_state_vault_and_pitch_reconciler.js'),
    read('audio/score_exporter.js'), audio.slice(audio.indexOf('function parseStandardMidiBinary'), audio.indexOf('async function openPdfDocumentSafe')),
    render.slice(render.indexOf('const CHORD_PC_NAMES'), render.indexOf('function drawSingleJianpuTrackRow')),
    editor.slice(editor.indexOf('function gpDrumRole'), editor.indexOf('function harmonicOffset')),
    editor.slice(editor.indexOf('function openDirectNoteEditor'), editor.indexOf('const notationModes')),
    `const segmentCache = new Map(), TUNING_PRESETS = {standard:{midi:[64,59,55,50,45,40]}, ukulele:{midi:[69,64,60,67]}}; function stopPlayback() {} function pushUndoSnapshot() {}
     function playGuitarNotes() {} function syncTransportUI() {} function showToast() {}`
  ].join('\n');
  await page.route('**/*', route => route.fulfill({ contentType: 'text/html', body: read('index_shell.html') }));
  await page.goto('http://localhost/');
  await page.addScriptTag({ content: bundle });
  page.on('console', m => console.log(m.text()));
  page.on('pageerror', error => console.error(error.message));
  const failures = await page.evaluate(async fixture => {
    const failures = [];
    const check = (ok, name) => { if (!ok) failures.push(name); };
    const se = window.ScoreExporter;
    const xml = str => new DOMParser().parseFromString(str, 'application/xml');
    const bytes = async blob => new Uint8Array(await blob.arrayBuffer());
    const same = (a, b) => a?.length === b.length && b.every((v, i) => a[i] === v);
    const parse = data => parseSymbolicGpOrMusicXml(new File([data], 'harmonics.gp'), 'gp_zip');
    function midiTimeline(data) {
      const events = [];
      let pos = 22, tick = 0;
      function variableLength() {
        let value = 0, byte;
        do {
          byte = data[pos++];
          value = value * 128 + (byte & 127);
        } while (byte & 128);
        return value;
      }
      while (pos < data.length) {
        tick += variableLength();
        const status = data[pos++];
        if (status === 255) {
          const type = data[pos++];
          const length = variableLength();
          if (type === 88) check(data[pos] === 6 && data[pos + 1] === 3, 'MIDI 6/8');
          pos += length;
        } else if ((status & 240) === 192) {
          pos++;
        } else {
          events.push([tick, status, data[pos]]);
          pos += 2;
        }
      }
      return {events, tick};
    }
    for (const kind of ['guitar', 'tab', 'uke', 'piano', 'numbers', 'drums']) {
      const strings = ['guitar', 'tab', 'uke'].includes(kind);
      const note = strings ? {str:1, fret:2, midi:kind === 'uke' ? 71 : 66}
        : kind === 'drums' ? {drumRole:'snare', midi:38} : {midi:60};
      const six = {
        bpm:120, creationTemplate:kind, beatsPerBar:6, beatUnit:8, tuningKey:kind === 'uke' ? 'ukulele' : 'standard',
        measures: [
          {effectiveBeats:6, events:[
            {beat:0, dur:3, isRestEvent:true, notes:[]},
            {beat:3, dur:1, notes:[{...note, noteDur:1}]},
            {beat:4, dur:2, isRestEvent:true, notes:[]}
          ]},
          {effectiveBeats:6, events:[{beat:0, dur:1, notes:[note]}]}
        ]
      };
      const gp = await parse(await bytes((await se.buildGpBlob(six)).blob));
      const mxml = await parseSymbolicGpOrMusicXml(new File([se.buildMusicXmlString(six)], 'test.musicxml'), 'xml');
      const midiScore = await parseSymbolicGpOrMusicXml(new File([se.buildMidiBytes(six)], 'test.mid'), 'midi');
      for (const reopened of [gp,mxml,midiScore]) {
        const firstSound = reopened.measures[0].events.find(e=>e.notes.length);
        check(firstSound.beat === 1.5 && firstSound.notes[0].midi === note.midi, `${kind} ${reopened._originalSourceExt} pitch and attack`);
        check(getExactScoreDurationSec(reopened)===3 && getMeasureStartBeat(reopened,1)*getSecPerBeat(reopened)===1.5,
          `${kind} ${reopened._originalSourceExt} 6/8 playback duration`);
      }
      const attack = gp.measures[0].events.find(e => e.notes.length);
      check(gp.beatsPerBar === 6 && gp.beatUnit === 8 && gp.measures[0].effectiveBeats === 3 &&
        attack.beat === 1.5 && attack.notes[0].noteDur === 0.5 && attack.notes[0].midi === note.midi, `${kind} GP 6/8`);
      check(!!xml(gp._originalGpifXml).querySelector('Note Fret') === strings, `${kind} GP fret`);
      const mx = xml(se.buildMusicXmlString(six));
      const divisions = +mx.querySelector('divisions').textContent;
      const durations = [...mx.querySelectorAll('measure:first-child note duration')].map(el => +el.textContent / divisions);
      check(String(durations) === '1.5,0.5,1' && mx.querySelector('time beats').textContent === '6' &&
        mx.querySelector('beat-type').textContent === '8', `${kind} MusicXML 6/8`);
      check(!!mx.querySelector('technical') === strings && !!mx.querySelector('staff-tuning') === strings, `${kind} MusicXML tab`);
      if (kind === 'drums') check(mx.querySelector('midi-unpitched')?.textContent === '39' && mx.querySelector('unpitched'), 'snare');
      if (kind === 'uke') check(mx.querySelectorAll('staff-tuning').length === 4, 'ukulele');
      const {events, tick} = midiTimeline(se.buildMidiBytes(six));
      const channel = kind === 'drums' ? 9 : 0;
      check(String(events) === String([[720,144+channel,note.midi],[960,128+channel,note.midi],
        [1440,144+channel,note.midi],[1680,128+channel,note.midi]]) && tick === 2880, `${kind} MIDI 6/8`);
      check(six.measures[0].events[1].beat === 3 && six.measures[0].events[1].notes[0].noteDur === 1, 'source units');
      const imported = xml(se.buildMusicXmlString(gp));
      check(+imported.querySelector('note duration').textContent / +imported.querySelector('divisions').textContent === 1.5, 'no double conversion');
    }
    const stacked = {creationTemplate:'piano', beatsPerBar:6, beatUnit:8, measures:[
      {effectiveBeats:6, events:[{beat:3, dur:1, notes:[{midi:60, noteDur:1}, {midi:64, noteDur:2}]}]}
    ]};
    const chord = xml(se.buildMusicXmlString(stacked));
    const chordDivisions = +chord.querySelector('divisions').textContent;
    check(chord.querySelector('note chord') && +chord.querySelector('forward duration').textContent === 1.5 * chordDivisions &&
      String([...chord.querySelectorAll('note duration')].map(d => +d.textContent / chordDivisions)) === '1,0.5', 'MusicXML chord noteDur');
    const stackedGp = await parse(await bytes((await se.buildGpBlob(stacked)).blob));
    const stackedNotes = stackedGp.measures[0].events.find(e => e.beat === 1.5).notes;
    check(stackedNotes.some(n => n.midi === 60 && n.noteDur === 0.5) && stackedNotes.some(n => n.midi === 64 && n.noteDur === 1), 'GP chord noteDur');
    check(String(midiTimeline(se.buildMidiBytes(stacked)).events) === '720,144,60,720,144,64,960,128,60,1200,128,64', 'MIDI chord noteDur');
    console.log('6/8 GP, MusicXML, MIDI: guitar/tab/uke/piano/numbers/drums, independent chord durations');
    const sample = { title: 'Etude', measures: [{bar: 1, chord: 'Am/C', events: [
      {beat: 0, dur: 1, notes: [{str: 1, fret: 2, voiceIdx: 0, noteDur: 0.5}, {str: 5, fret: 3, voiceIdx: 1, noteDur: 2}]},
      {beat: 1, dur: 1, notes: [{str: 2, fret: 1, voiceIdx: 0}]}
    ]}] };
    const out = xml(se.buildMusicXmlString(sample));
    const times = [...out.querySelectorAll('note:not(:has(rest))')].map(n => [n.querySelector('voice').textContent, +n.querySelector('duration').textContent / +out.querySelector('divisions').textContent]);
    console.log('MusicXML', out.querySelector('harmony')?.outerHTML, JSON.stringify(times));
    check(out.querySelector('kind')?.textContent === 'minor' && out.querySelector('bass-step')?.textContent === 'C', 'Am/C');
    check(times.some(([v,d]) => v==='2' && d===2) && times.some(([v,d]) => v==='1' && d===0.5) && out.querySelector('backup'), 'independent voices');
    const music = await parseSymbolicGpOrMusicXml(new File([se.buildMusicXmlString(sample)], 'voices.musicxml'), 'xml');
    check(music.measures[0].chord === 'Am/C', 'MusicXML slash chord roundtrip');
    const first = music.measures[0].events[0];
    check(first.notes.length === 2 && first.notes[0].noteDur === 0.5 && first.notes[1].noteDur === 2 &&
      music.measures[0].events[1].beat === 1, 'MusicXML onset and duration roundtrip');
    const fresh = await parse(await bytes((await se.buildGpBlob(sample)).blob));
    const poly = fresh.measures[0].events[0].notes;
    check(poly.length === 2 && poly[0].noteDur === 0.5 && poly[1].noteDur === 2 && poly[1].voiceIdx === 1, 'GP independent durations');
    poly[0].fret = 4;
    const rebuilt = await parse(await bytes((await se.buildGpBlob(fresh)).blob));
    check(rebuilt.measures[0].events[0].notes[0].fret === 4 && rebuilt.measures[0].events[0].notes[1].noteDur === 2, 'GP rebuilt table references');
    const empty = {creationTemplate:'guitar', beatsPerBar:9, beatUnit:8, measures:[{effectiveBeats:9, events:[{beat:0,dur:9,isRestEvent:true,notes:[]}]}]};
    const blank = await parse(await bytes((await se.buildGpBlob(empty)).blob));
    check(blank.measures[0].effectiveBeats === 4.5 && blank.beatUnit === 8, 'new 9/8 score');
    const raw = fixture ? Uint8Array.from(atob(fixture), c => c.charCodeAt(0)) : await bytes((await se.buildGpBlob({title:'Test', measures:[{events:[0,1].map(beat=>({beat,dur:1,notes:[{str:1,fret:2}]}))}]})).blob);
    const score = await parse(raw);
    state.cachedVault = [score]; state.activeScoreId = score.id;
    const saved = await persistScoreToBrowserCache(score);
    const [cached] = await readAllCachedScores();
    const db = await openCacheIdb();
    const record = await new Promise(resolve => {
      const req = db.transaction(IDB_STORE).objectStore(IDB_STORE).get(score.id);
      req.onsuccess = () => resolve(req.result);
    });
    db.close();
    check(same(record._originalSourceBytes, raw) && !record._originalGpifXml, 'only archive stored');
    console.log('cache', saved, cached._originalSourceBytes?.length, !!cached._initialFingerprint, !!cached._originalGpifXml);
    check(saved === true && same(cached._originalSourceBytes, raw) && cached._originalGpifXml === score._originalGpifXml && cached._initialFingerprint, 'cache original');
    refreshAllScoreChordsAndDiagrams(cached);
    check(same(await bytes((await se.buildGpBlob(cached)).blob), raw), 'unchanged bytes');
    cached.title = '$1 & ]]> <乐谱>';
    const meta = await se.buildGpBlob(cached);
    check(meta.mode === 'surgical_gp_meta' && (await parse(await bytes(meta.blob))).title === cached.title, 'GP literal title');
    cached.measures[0].manualChord = 'Am/C';
    let blocked = false;
    try { await se.buildGpBlob(cached); } catch (err) { blocked = err.message.includes('MusicXML'); }
    check(blocked, 'unsupported native chord edit must not silently pass through');
    refreshAllScoreChordsAndDiagrams(score);
    score._initialFingerprint = se.createScoreFingerprint(score);
    const event = score.measures[0].events[0];
    openDirectNoteEditor({mIdx: 0, event, note: event.notes[0], kind: 'tab'});
    document.querySelector('#noteEditor [name=lengthBeats]').value = '0.5';
    document.querySelector('#noteEditor [value=save]').click();
    check(score.measures[0].events[0].notes[0].noteDur === 0.5, 'editor');
    const edited = await se.buildGpBlob(score);
    console.log('after edit', edited.mode, JSON.stringify(se.detectScoreEditDiff(score)));
    check(edited.mode === 'surgical_gp_notes', 'edit detection');
    await persistScoreToBrowserCache(score);
    const [again] = await readAllCachedScores({unpackGp:false});
    check(!again._originalGpifXml, 'no eager GPIF decompression at startup');
    check(same(again._originalSourceBytes, raw) && se.detectScoreEditDiff(again).notesChanged, 'saved edit baseline');
    const zipBytes = await bytes((await se.buildGpBlob(again)).blob);
    const reopened = await parse(zipBytes);
    const attacks = s => s.measures[0].events.filter(e => e.notes.length).map(e => e.beat);
    console.log('reopened', reopened.measures[0].events[0].notes[0].noteDur, JSON.stringify(attacks(reopened)));
    check(reopened.measures[0].events[0].notes[0].noteDur === 0.5 && String(attacks(reopened)) === String(attacks(score)), 'GP timing');
    check(same(await bytes((await se.buildGpBlob(reopened)).blob), zipBytes), 'reopened passthrough');
    check((await se.buildGpBlob(reopened, {preserveNative:false})).mode === 'standard_gp7', 'explicit GP conversion');
    if (fixture) {
      const before = await JSZip.loadAsync(raw), after = await JSZip.loadAsync(zipBytes);
      for (const entry of Object.values(before.files)) {
        if (!entry.dir && !entry.name.endsWith('.gpif')) check(same(await after.file(entry.name)?.async('uint8array'), await entry.async('uint8array')), entry.name);
      }
      check(reopened.measures[0].events[0].notes[0].harmonicFret === '2.400000', 'harmonic');
      check(xml(reopened._originalGpifXml).querySelector('Note Property[name="ConcertPitch"]'), 'preserved native pitch');
      again.measures[0].events[2].notes[0].noteDur = 0.25;
      const twice = await parse(await bytes((await se.buildGpBlob(again)).blob));
      const durations = twice.measures[0].events.flatMap(e => e.notes.map(n => n.noteDur));
      check(String(durations) === '0.5,1,0.25,1,1', 'two independent GP edits');
    }
    score.title = '<b>乐谱</b> & $1'; renderVaultBar();
    const btn = document.querySelector('#historyVaultStrip button');
    check(btn.textContent.includes(score.title) && !btn.querySelector('b'), 'literal title');
    Object.defineProperty(window, 'indexedDB', {value: null, configurable: true});
    state.cachedVault = [];
    check(await persistScoreToBrowserCache(score) === true, 'fallback write');
    const [fallback] = await readAllCachedScores();
    check(same(fallback._originalSourceBytes, raw) && fallback._originalGpifXml === score._originalGpifXml &&
      se.detectScoreEditDiff(fallback).notesChanged, 'fallback read');
    delete window.indexedDB;
    const merged = await readAllCachedScores();
    check(merged.length === 1 && merged[0].title === score.title, 'latest fallback survives IDB recovery');
    const legacy = { id: 'legacy', title: '旧工程', measures: [{bar:1, events:[]}] };
    check(await persistScoreToBrowserCache(legacy) && (await readAllCachedScores()).some(s => s.id === legacy.id), 'legacy score');
    Object.defineProperty(window, 'indexedDB', {value: null, configurable: true});
    Storage.prototype.setItem = () => { throw new DOMException('QuotaExceededError'); };
    check(await persistScoreToBrowserCache(score) === false, 'quota failure');
    return failures;
  }, fixture);
  assert.deepEqual(failures, []);
  console.log('[PASS]', fixture ? 'harmonics.gp' : 'generated GP', 'cache, editor, GP & MusicXML');
} finally {
  await browser.close();
}
