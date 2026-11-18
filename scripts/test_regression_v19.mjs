#!/usr/bin/env node
// Automated Regression Suite for OpenScoreFlow Studio v19.0+ (Run via `npm test`)
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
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
