#!/usr/bin/env node
import { runUniversalJsOmrFromRgbaOrGray } from '../src/omr/omr_node_bridge.mjs';

const W = 960, H = 360;
const gray = new Uint8Array(W * H).fill(252);
const cd   = new Uint8Array(W * H).fill(0);
const red  = new Uint8Array(W * H).fill(0);
for (let i = 0; i < 5; i++) {
  const y = 70 + i * 10;
  for (let x = 60; x <= 900; x++) gray[y * W + x] = 35;
}
for (let s = 0; s < 6; s++) {
  const y = 160 + s * 15;
  for (let x = 60; x <= 900; x++) gray[y * W + x] = 35;
}
for (const bx of [60, 270, 480, 690, 900]) {
  for (let y = 70; y <= 235; y++) { gray[y * W + bx] = 20; gray[y * W + bx + 1] = 20; }
}
const res = runUniversalJsOmrFromRgbaOrGray(gray, cd, W, H, 0, 1, 0, red);
console.log('[OMR v19 Smoke Check]', {
  notationKind: res.notationKind,
  measuresDetected: res.measures.length,
  beatsPerBar: res.beatsPerBar,
  allConserved: res.measures.every(m => Math.abs(m.events.reduce((a, e) => a + (e.dur || 0), 0) - res.beatsPerBar) < 0.02)
});
if (res.measures.length < 3) process.exit(1);
for(const bar of res.measures){
 if(bar.events.some(e=>e.notes.length))throw Error('Empty stave produced sounding notes');
 if(Math.abs(bar.events.reduce((sum,e)=>sum+e.dur,0)-res.beatsPerBar)>.02)throw Error('Empty bar lost its duration');
}
console.log('[PASS] Modular OMR bridge verified!');
