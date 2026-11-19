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
const distHtmlPath = path.join(root, 'dist/OpenScoreFlow_Studio.html');
const verJsonPath  = path.join(root, 'dist/version.json');

const html = fs.readFileSync(distHtmlPath, 'utf8');
const ver  = JSON.parse(fs.readFileSync(verJsonPath, 'utf8'));
const actualSha = crypto.createHash('sha256').update(Buffer.from(html, 'utf8')).digest('hex');

if (actualSha !== ver.sha256) {
  console.error('[FAIL] dist/OpenScoreFlow_Studio.html SHA-256 out of sync with dist/version.json! Run `npm run build`.');
  process.exit(1);
}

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
