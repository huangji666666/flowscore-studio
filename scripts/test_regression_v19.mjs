#!/usr/bin/env node
// Automated Regression Suite for OpenScoreFlow Studio v19.0+ (Run via `npm test`)
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'url';
import './benchmark_omr_v16.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(__dirname);
const distHtmlPath = path.join(root, 'dist/index.html');
const legacyRedirectPath = path.join(root, 'dist/OpenScoreFlow_Studio.html');
const headersPath  = path.join(root, 'dist/_headers');
const swPath       = path.join(root, 'dist/sw.js');
const verJsonPath  = path.join(root, 'dist/version.json');

const html = fs.readFileSync(distHtmlPath, 'utf8');
const ver  = JSON.parse(fs.readFileSync(verJsonPath, 'utf8'));
const actualSha = crypto.createHash('sha256').update(Buffer.from(html, 'utf8')).digest('hex');

if (actualSha !== ver.sha256) {
  console.error('[FAIL] dist/index.html SHA-256 out of sync with dist/version.json! Run `npm run build`.');
  process.exit(1);
}
assert(ver.buildHash && html.includes(`<meta name="osf-build-hash" content="${ver.buildHash}"`), 'dist/index.html must embed matching osf-build-hash meta tag');
assert(fs.readFileSync(swPath, 'utf8').includes(ver.buildHash), 'dist/sw.js must embed matching buildHash');
assert(fs.existsSync(headersPath) && fs.readFileSync(headersPath, 'utf8').includes('/sw.js'), 'dist/_headers must configure no-cache for /sw.js');
assert(fs.existsSync(legacyRedirectPath) && fs.statSync(legacyRedirectPath).size < 1024, 'dist/OpenScoreFlow_Studio.html must be lightweight redirect');
assert(ver.sizeBytes < 25 * 1024 * 1024, 'dist/index.html must stay under Cloudflare Pages 25 MiB limit');

// Guardrail invariants so future edits never regress core user requirements:
const requiredMarkers = [
  'extractScoreXmlFromZipNative',      // Zero-CDN offline GP8/MXL ZIP reader
  'fusePolyphonicVoiceStreams',        // GP8 Multi-Voice merger
  'resolveScoreJianpuKeyInfo',         // Movable-Do Jianpu key transposition
  'drawStandingNotationShowcaseStage', // Standing Staff5 & Jianpu stages
  'edSimultaneousNotesList',           // 2..6 simultaneous note individual editor
  'quickSimultaneousChordSlots',       // Live simultaneous chord bar in QuickPad
  'applySmartStageAndVideoTransform',  // 16:9 auto-dodge & free X/Y pan
  'sniffUniversalScoreKind'            // Unrestricted magic-byte importer
];

for (const m of requiredMarkers) {
  if (!html.includes(m)) {
    console.error(`[FAIL] Critical v19 capability marker missing from bundle: ${m}`);
    process.exit(1);
  }
}

// Ensure `<input id="fileInputScore"` never regresses to restrictive `accept=` attribute
const fileInputTag = (html.match(/<input[^>]*id="fileInputScore"[^>]*>/) || [''])[0];
if (!fileInputTag || /\baccept\s*=/.test(fileInputTag)) {
  console.error('[FAIL] #fileInputScore must NOT have restrictive accept="..." attribute!', fileInputTag);
  process.exit(1);
}

console.log(`[PASS] All v19.0 Architectural & Regression Guardrails Verified (${ver.sizeBytes.toLocaleString()} bytes)!`);

// Exercise the shipping functions on one mixed-instrument chord and an absent second voice.
const probe=vm.createContext({state:{voiceDisplayMode:'v2_only'},window:{matchMedia:()=>({matches:false})}});
vm.runInContext(fs.readFileSync(path.join(root,'src/render/drum_stage.js'),'utf8'),probe);
for(const [begin,end] of [['computeStandingCardGeometry','drawSafeBottomRoundedKey'],['fusePolyphonicVoiceStreams','extractScoreXmlFromZipNative']]){
 const start=html.indexOf(`function ${begin}(`),stop=html.indexOf(`function ${end}(`,start);
 assert(start>=0&&stop>start);vm.runInContext(html.slice(start,html.lastIndexOf('\n',stop)),probe);
}
const guitar={str:2,fret:1,voiceIdx:0},kick={str:6,fret:36,drumRole:'kick',voiceIdx:4},splash={str:1,fret:55,drumRole:'splash',voiceIdx:4};
const beat={beat:0,dur:1,notes:[guitar,kick,splash]},bar={events:[beat],voiceStreams:[[{...beat,notes:[guitar]}],[{...beat,notes:[kick,splash]}]]};
assert.deepEqual(Array.from(probe.drumAttacks(beat),n=>n.role),['kick','splash']);
assert.deepEqual(Array.from(probe.computeStandingCardGeometry(bar,6,{}).flatNotes,n=>n.fret),[1]);
probe.syncScoreActiveVoiceEvents({measures:[bar],beatsPerBar:4});assert(bar.events.every(e=>e.isRestEvent));
console.log('[PASS] Mixed GP drum routing, fretboard and silent voice selection');

// Send a mixed selection through the actual dispatcher, including a failed GP in the middle.
const imports = [], raster = [], selected = [], messages = [];
const dispatcher = vm.createContext({
 state:{cachedVault:[]}, window:{}, document:{getElementById:()=>({value:'notes'})},stopPlayback(){}, setLiveImportBanner(){},
 sniffUniversalScoreKind:async f=>f.kind,
 parseSymbolicGpOrMusicXml:async f=>{imports.push(f.name);return f.bad ? null : {id:f.name,title:f.name,measures:[]};},
 persistScoreToBrowserCache:async()=>{}, selectScoreById:id=>selected.push(id),
 importRasterScorePages:pages=>raster.push(...pages.map(p=>p.file.name)), showToast:text=>messages.push(text)
});
vm.runInContext(html.slice(html.indexOf('let importQueue ='),html.indexOf('async function importRasterScorePages')),dispatcher);
const files=[{name:'page.png',kind:'image'},{name:'a.gp',kind:'gp_zip'},{name:'bad.gp5',kind:'gp345',bad:true},{name:'b.gpx',kind:'gpx'}];
await dispatcher.handleUserImportedFiles(files);
assert.deepEqual(imports,['a.gp','bad.gp5','b.gpx']);assert.deepEqual(raster,['page.png']);
assert.deepEqual(selected,['a.gp']);assert.equal(dispatcher.state.cachedVault.length,2);assert.match(messages.at(-1),/bad\.gp5/);
vm.runInContext(html.slice(html.indexOf('function getWrittenNoteMidiForNotation('),html.indexOf('function resolveScoreJianpuKeyInfo(')),probe);
const tuning=[64,59,55,50,45,40],alternate=[62,57,54,50,45,38];
const song={capo:0,tracks:[{id:'a',tuning,capo:0},{id:'b',tuning:alternate,capo:3}]};
assert.equal(probe.getWrittenNoteMidiForNotation({trackId:'a',str:1,fret:2},song,tuning),78);
assert.equal(probe.getWrittenNoteMidiForNotation({trackId:'b',str:1,fret:2},song,tuning),76);
assert.equal(probe.getWrittenNoteMidiForNotation({trackId:'b',str:1,fret:2},song,tuning,true),79);
console.log('[PASS] Mixed imports, file-level failure isolation and track-specific written pitch');

// A passing note must not erase the half-bar chord change. Authored marks take priority.
const harmonic = vm.createContext({getTuningMidiArray:()=>[64,59,55,50,45,40],getMeasureEffectiveBeats:()=>4,TUNING_PRESETS:{standard:{strings:6}}});
const renderer = fs.readFileSync(path.join(root,'src/render/04_matte_engraver_standing_and_piano_waterfall.js'),'utf8');
const defs = renderer.slice(renderer.indexOf('const CHORD_PC_NAMES'),renderer.indexOf('function refreshAllScoreChordsAndDiagrams'));
vm.runInContext(defs,harmonic);
vm.runInContext(renderer.slice(renderer.indexOf('function computeStandingCardGeometry'),renderer.indexOf('function drawSafeBottomRoundedKey')),harmonic);
vm.runInContext(fs.readFileSync(path.join(root,'src/render/guitar_segments.js'),'utf8'),harmonic);
const actual=vm.runInContext(`(()=>{
 const notes=shape=>shape.map(([str,fret])=>({str,fret})), score={tuningKey:'standard'}, bar={events:[{beat:0,dur:1.8,notes:notes([[5,3],[4,2],[3,0]])},{beat:1.8,dur:.2,notes:notes([[1,1]])},{beat:2,dur:2,notes:notes([[5,0],[4,2],[2,1]])}]};
 const infer=guitarSegments(bar,score).map(c=>[c.beat,c.name]);
 const authored={...bar,chordMarks:[{beat:0,name:'C'},{beat:1.5,name:'G7'}]};
 return [infer,segmentAt(authored,score,1.49).name,segmentAt(authored,score,1.5).name];})()`,harmonic);
assert.deepEqual(JSON.parse(JSON.stringify(actual)),[[[0,'C'],[2,'Am']],'C','G7']);
console.log('[PASS] Authored chord timing and half-bar guitar changes');
