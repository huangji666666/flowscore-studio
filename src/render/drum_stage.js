// OpenScoreFlow Studio v29.2.0 — High-DPI Minimalist Bezier Vector Drum Kit + Rhythm-Master Fade-In Falling Lanes
// 100% deterministic from score timeSec for scrubbing, live preview, and 4K supersampled export.
const reducedScoreMotion = (typeof window !== 'undefined' && typeof window.matchMedia === 'function')
 ? window.matchMedia('(prefers-reduced-motion: reduce)')
 : { matches: false };

const DRUM_VISUAL_PALETTES = {
 studio_blue: {
  id: 'studio_blue', label: '苹果澄蓝',
  kick: '#0071E3', snare: '#38BDF8', tom: '#0EA5E9', hihat: '#F59E0B', cym: '#FBBF24'
 },
 ember_gold: {
  id: 'ember_gold', label: '琥珀暖金',
  kick: '#EA580C', snare: '#F59E0B', tom: '#FB923C', hihat: '#FACC15', cym: '#FDE047'
 },
 emerald_mint: {
  id: 'emerald_mint', label: '清翠森绿',
  kick: '#059669', snare: '#10B981', tom: '#34D399', hihat: '#0EA5E9', cym: '#38BDF8'
 },
 crimson_pulse: {
  id: 'crimson_pulse', label: '律动朱红',
  kick: '#E11D48', snare: '#F43F5E', tom: '#FB7185', hihat: '#F59E0B', cym: '#FBBF24'
 },
 monochrome: {
  id: 'monochrome', label: '极简黑白',
  kick: null, snare: null, tom: null, hihat: null, cym: null
 }
};

const drumStageModes = { drum_hybrid: '鼓组＋落点', drum_pad: '仅鼓组', drum_lanes: '仅落点' };
function isDrumStageMode(mode) { return Object.prototype.hasOwnProperty.call(drumStageModes, mode); }

function setStandingDrumMode(score, mode) {
 if (!isDrumStageMode(mode)) return;
 ensureScoreDrumVisual(score).mode = mode;
 score.designCamera = state.cameraMode = 'standing';
 score.designSource = state.renderSource = 'engraved';
 score.designStandingInstrument = state.standingInstrumentMode = mode;
 score.designOverlay = state.vidOverlayKind = 'standing';
}

function ensureScoreDrumVisual(score) {
 const def = {
  mode: 'drum_hybrid',
  palette: 'studio_blue',
  customColor: '#0071E3',
  lookaheadBeats: 2.5,
   showGuides: true,
   scale: 1,
   opacity: 1
 };
 if (!score || typeof score !== 'object') return def;
 if (!score.drumVisual || typeof score.drumVisual !== 'object') {
  score.drumVisual = { ...def };
  return score.drumVisual;
 }
 const dv = score.drumVisual;
  if (!isDrumStageMode(dv.mode)) dv.mode = 'drum_hybrid';
 if (!DRUM_VISUAL_PALETTES[dv.palette] && dv.palette !== 'custom') dv.palette = 'studio_blue';
 if (typeof dv.customColor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(dv.customColor)) dv.customColor = '#0071E3';
 dv.lookaheadBeats = Math.max(1.2, Math.min(4.5, Number(dv.lookaheadBeats) || 2.5));
 if (typeof dv.showGuides !== 'boolean') dv.showGuides = true;
  dv.scale = Math.max(0.55, Math.min(1.25, Number(dv.scale) || 1));
  dv.opacity = Math.max(0.25, Math.min(1, Number(dv.opacity) || 1));
 return dv;
}

function drumHexToRgba(hex, a) {
 if (typeof hex !== 'string' || !hex.startsWith('#')) return `rgba(0,113,227,${a})`;
 let h = hex.slice(1);
 if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
 const n = parseInt(h, 16);
 if (!Number.isFinite(n)) return `rgba(0,113,227,${a})`;
 return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}

function drumBlendHex(hexA, hexB, t) {
 const parse = (h) => {
  const s = (h || '#0071E3').replace('#', '');
  const full = s.length === 3 ? s[0] + s[0] + s[1] + s[1] + s[2] + s[2] : s;
  const n = parseInt(full, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
 };
 const a = parse(hexA), b = parse(hexB);
 const u = Math.max(0, Math.min(1, t));
 const r = Math.round(a[0] + (b[0] - a[0]) * u);
 const g = Math.round(a[1] + (b[1] - a[1]) * u);
 const bl = Math.round(a[2] + (b[2] - a[2]) * u);
 return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

function resolveDrumVoiceColor(pad, dv, pal) {
 if (pal?.brush) return pal.brush.hit;
 const baseInk = (pal && pal.ink) || '#14171F';
 const baseAcc = (pal && pal.accent) || '#0071E3';
 if (dv.palette === 'monochrome') {
  return pad.cym ? baseInk : baseAcc;
 }
 if (dv.palette === 'custom') {
  const base = dv.customColor || baseAcc;
  if (pad.kick) return base;
  if (pad.snare) return drumBlendHex(base, '#FFFFFF', 0.22);
  if (pad.cym) return drumBlendHex(base, '#F59E0B', 0.42);
  return drumBlendHex(base, '#38BDF8', 0.26);
 }
 const p = DRUM_VISUAL_PALETTES[dv.palette] || DRUM_VISUAL_PALETTES.studio_blue;
 if (pad.kick) return p.kick || baseAcc;
 if (pad.snare) return p.snare || baseAcc;
 if (pad.hat) return p.hihat || baseAcc;
 if (pad.cym) return p.cym || baseAcc;
 return p.tom || baseAcc;
}

function renderDeterministicPointFX(c, x, y, t, duration, seed, scale, color, mode) {
 if (mode === 'off' || reducedScoreMotion.matches || t < -0.16 || t > 0.38) return;
 c.save();
 c.translate(x, y);
 c.scale(scale, scale);
 c.strokeStyle = color;
 c.lineCap = 'round';
 const opacity = c.globalAlpha;
 if (t < 0 && (mode === 'condense' || mode === 'combo_cinema')) {
  const u = 1 + t / 0.16;
  c.globalAlpha *= 0.36 * u;
  c.lineWidth = 1.6;
  for (const side of [-1, 1]) {
   c.beginPath();
   c.arc(0, 0, 14 + 12 * (1 - u), side * Math.PI / 2 - 0.52, side * Math.PI / 2 + 0.52);
   c.stroke();
  }
 } else if (t >= 0) {
  const u = Math.min(1, t / 0.34), tail = 1 - u;
  c.globalAlpha = opacity * 0.78 * tail * tail;
  c.lineWidth = 1.15 + 1.2 * tail;
  if (mode === 'shatter' || mode === 'combo_cinema') {
   for (let i = 0; i < 6; i++) {
    const a = seed * 0.47 + (i * Math.PI) / 3;
    const r0 = 11 + 16 * u;
    const r1 = r0 + 7 * tail;
    c.beginPath();
    c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    c.stroke();
   }
  }
  if (mode !== 'shatter') {
   c.beginPath();
   c.arc(0, 0, 10 + 22 * (1 - tail * tail), 0, Math.PI * 2);
   c.stroke();
  }
  if (mode === 'glow' || mode === 'combo_cinema') {
   c.globalAlpha = opacity * 0.20 * tail;
   c.fillStyle = color;
   c.beginPath();
   c.arc(0, 0, 14 + 10 * u, 0, Math.PI * 2);
   c.fill();
  }
 }
 c.restore();
}

// Minimalist drummer-perspective normalized vector kit layout (nx, ny in [0..1] of kit bounding stage)
// Ordered back-to-front so overlapping depth looks naturally sculpted.
const kitPads = [
 { id: 'kick',   nx: 0.52, ny: 0.56, r: 0.128, laneX: 0.52, kick: true },
 { id: 'splash', nx: 0.52, ny: 0.16, r: 0.082, laneX: 0.45, cym: true },
 { id: 'crash',  nx: 0.21, ny: 0.24, r: 0.124, laneX: 0.20, cym: true },
 { id: 'ride',   nx: 0.84, ny: 0.25, r: 0.132, laneX: 0.85, cym: true },
 { id: 'tom1',   nx: 0.37, ny: 0.40, r: 0.094, laneX: 0.37 },
 { id: 'tom2',   nx: 0.67, ny: 0.40, r: 0.100, laneX: 0.67 },
 { id: 'hihat',  nx: 0.13, ny: 0.56, r: 0.092, laneX: 0.11, cym: true, hat: true },
 { id: 'snare',  nx: 0.30, ny: 0.68, r: 0.120, laneX: 0.29, snare: true },
 { id: 'tom3',   nx: 0.77, ny: 0.67, r: 0.120, laneX: 0.77, floor: true }
];

function padFamily(role) {
 return ({
  snare_ghost: 'snare',
  hihat_open: 'hihat',
  hihat_closed: 'hihat',
  hihat_pedal: 'hihat',
  china: 'crash',
  ride_bell: 'ride',
  bass: 'kick'
 })[role] || role;
}

function drumAttacks(ev) {
 if (!ev || ev.isRestEvent) return [];
 const notes = (ev.notes || []).filter((n) => n.drumRole);
 if (notes.length) {
  return notes
   .filter((n) => !n.isRest && !n.isTiedDest)
   .map((n) => ({ role: n.drumRole, weak: Boolean(n.ghost || n.drumRole === 'snare_ghost') }));
 }
 return (ev.drumVoices || []).map((role) => ({ role, weak: role === 'snare_ghost' }));
}

function collectDrumHitsWindow(score, timeSec, backSec, aheadSec) {
 const hits = [];
 if (!score || !Array.isArray(score.measures) || !score.measures.length) return hits;
 const secPerBeat = typeof getSecPerBeat === 'function' ? getSecPerBeat(score) : (60 / Math.max(30, Number(score.bpm) || 96));
 const tMin = timeSec - backSec;
 const tMax = timeSec + aheadSec;
 let accBeats = 0;
 for (let i = 0; i < score.measures.length; i++) {
  const bar = score.measures[i];
  const barBeats = typeof getMeasureEffectiveBeats === 'function' ? getMeasureEffectiveBeats(bar, score) : (Number(score.beatsPerBar) || 4);
  const barStartSec = accBeats * secPerBeat;
  const barEndSec = (accBeats + barBeats) * secPerBeat;
  accBeats += barBeats;
  if (barEndSec < tMin - 0.05) continue;
  if (barStartSec > tMax + 0.05) break;
  const evs = bar.events || [];
  for (let ei = 0; ei < evs.length; ei++) {
   const ev = evs[ei];
   const hitTime = barStartSec + (Number(ev.beat) || 0) * secPerBeat;
   if (hitTime < tMin || hitTime > tMax) continue;
   const accent = Boolean(ev.accent || ev.dyn === 'ff' || ev.dyn === 'f');
   const attacks = drumAttacks(ev);
   for (let ai = 0; ai < attacks.length; ai++) {
    const a = attacks[ai];
    hits.push({
     role: a.role,
     padId: padFamily(a.role),
     weak: a.weak,
     accent,
     hitTime
    });
   }
  }
 }
 return hits;
}

function smoothstep01(edge0, edge1, x) {
 const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
 return t * t * (3 - 2 * t);
}

// Sleek native-DPI Bezier vector drum component drawer (Zero text labels)
function drawMinimalVectorPad(c, pad, cx, cy, unitR, energy, tSinceHit, life, force, voiceCol, inkCol, mutedCol, isDark, pureAlpha, motion, padIdx, fxMode, brush) {
 c.save();
 c.translate(cx, cy);
 const baseStroke = Math.max(1.35, unitR * 0.042);
 const hitStroke = Math.max(2.0, unitR * 0.068);
 const strokeCol = energy > 0.04 ? voiceCol : inkCol;
 const subCol = energy > 0.04 ? drumHexToRgba(voiceCol, 0.72) : mutedCol;
 const fillBase = brush ? drumHexToRgba(brush.note,.07) : pureAlpha
  ? (isDark ? 'rgba(15, 23, 42, 0.24)' : 'rgba(255, 255, 255, 0.34)')
  : (isDark ? 'rgba(15, 23, 42, 0.56)' : 'rgba(255, 255, 255, 0.86)');

 if (pad.kick) {
  // Upright bass drum silhouette from drummer's eye: sleek elliptical perspective shell + curved legs + animated pedal beater
  if (motion && energy > 0.01) {
   c.scale(1 + 0.042 * energy, 1 - 0.052 * energy);
  }
  const rx = unitR * 0.84;
  const ry = unitR * 1.38;

  // Graceful curved stabilizer spurs (cubic Bezier)
  c.strokeStyle = subCol;
  c.lineWidth = Math.max(1.2, baseStroke * 0.82);
  c.beginPath();
  c.moveTo(-rx * 0.90, -ry * 0.18);
  c.bezierCurveTo(-rx * 1.18, -ry * 0.24, -rx * 1.32, -ry * 0.34, -rx * 1.40, -ry * 0.44);
  c.moveTo(rx * 0.90, -ry * 0.18);
  c.bezierCurveTo(rx * 1.18, -ry * 0.24, rx * 1.32, -ry * 0.34, rx * 1.40, -ry * 0.44);
  c.stroke();

  // Outer bass shell smooth contour
  c.beginPath();
  c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fillBase;
  c.fill();
  if (energy > 0.02) {
   const rg = c.createRadialGradient(0, ry * 0.25, rx * 0.1, 0, 0, ry * 1.05);
   rg.addColorStop(0, drumHexToRgba(voiceCol, 0.36 * energy));
   rg.addColorStop(1, drumHexToRgba(voiceCol, 0.03 * energy));
   c.fillStyle = rg;
   c.fill();
  }
  c.strokeStyle = strokeCol;
  c.lineWidth = energy > 0.04 ? hitStroke : baseStroke * 1.15;
  c.stroke();

  // Smooth curved front & batter hoop rims (quadratic Bezier curves for sculptural feel)
  c.strokeStyle = subCol;
  c.lineWidth = Math.max(1.0, baseStroke * 0.72);
  c.beginPath();
  c.moveTo(-rx * 0.82, -ry * 0.62);
  c.quadraticCurveTo(0, -ry * 0.42, rx * 0.82, -ry * 0.62);
  c.moveTo(-rx * 0.82, ry * 0.62);
  c.quadraticCurveTo(0, ry * 0.42, rx * 0.82, ry * 0.62);
  c.stroke();

  // Minimalist center sound-hole / accent emblem ring
  c.strokeStyle = energy > 0.04 ? drumHexToRgba(voiceCol, 0.65) : drumHexToRgba(inkCol, 0.22);
  c.lineWidth = Math.max(1.0, baseStroke * 0.6);
  c.beginPath();
  c.ellipse(0, 0, rx * 0.36, ry * 0.22, 0, 0, Math.PI * 2);
  c.stroke();

  // Sleek pedal footboard + animated beater head thrust
  const thrust = motion && energy > 0.01 ? energy * unitR * 0.28 : 0;
  const pedW = rx * 0.56;
  const pedH = ry * 0.42;
  const pedTop = ry + unitR * 0.14;
  c.strokeStyle = strokeCol;
  c.lineWidth = Math.max(1.2, baseStroke * 0.88);
  c.beginPath();
  if (c.roundRect) c.roundRect(-pedW * 0.5, pedTop, pedW, pedH, pedW * 0.34);
  else c.rect(-pedW * 0.5, pedTop, pedW, pedH);
  c.stroke();

  // Beater shaft & mallet dot
  c.beginPath();
  c.moveTo(0, pedTop + pedH * 0.24);
  c.lineTo(0, ry - unitR * 0.08 - thrust);
  c.stroke();
  c.beginPath();
  c.arc(0, ry - unitR * 0.14 - thrust, Math.max(2.6, unitR * 0.13), 0, Math.PI * 2);
  c.fillStyle = energy > 0.04 ? voiceCol : strokeCol;
  c.fill();

  if (energy > 0.03 && motion) {
   renderDeterministicPointFX(c, 0, ry * 0.46, tSinceHit, life, padIdx, Math.max(0.55, unitR / 26) * force, voiceCol, fxMode);
  }
  c.restore();
  return;
 }

 // Non-kick pads (Cymbals, Hi-Hat, Snare, Toms)
 if (motion && energy > 0.01) {
  if (pad.cym) {
   const sway = Math.sin(tSinceHit * 38) * energy;
   c.rotate(sway * 0.095);
   c.scale(1 + 0.032 * energy, 1 + 0.025 * energy);
  } else {
   c.scale(1 + 0.052 * energy, 1 - 0.062 * energy);
  }
 }

 const rx = unitR;
 const ry = unitR * (pad.cym ? 0.76 : 0.86);

 // Outer glowing halo on impact
 if (energy > 0.03) {
  c.save();
  c.beginPath();
  c.ellipse(0, 0, rx * (1 + 0.12 * energy), ry * (1 + 0.12 * energy), 0, 0, Math.PI * 2);
  c.strokeStyle = drumHexToRgba(voiceCol, 0.42 * energy);
  c.lineWidth = Math.max(1.4, hitStroke * 0.72);
  c.stroke();
  c.restore();
 }

 // Subtle lower shell perspective crescent for drums (gives clean sculptural elegance without clutter)
 if (!pad.cym) {
  const shellDrop = ry * (pad.floor ? 0.24 : (pad.snare ? 0.16 : 0.19));
  c.beginPath();
  c.moveTo(-rx * 0.96, ry * 0.14);
  c.bezierCurveTo(-rx * 0.88, ry + shellDrop, rx * 0.88, ry + shellDrop, rx * 0.96, ry * 0.14);
  c.strokeStyle = subCol;
  c.lineWidth = Math.max(1.1, baseStroke * 0.78);
  c.stroke();
 }

 // Main vector ellipse head/cymbal
 c.beginPath();
 c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
 c.fillStyle = fillBase;
 c.fill();
 if (energy > 0.02) {
  const rg = c.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx * 1.02);
  rg.addColorStop(0, drumHexToRgba(voiceCol, 0.42 * energy));
  rg.addColorStop(1, drumHexToRgba(voiceCol, 0.04 * energy));
  c.fillStyle = rg;
  c.fill();
 }
 c.strokeStyle = strokeCol;
 c.lineWidth = energy > 0.04 ? hitStroke : (pad.cym ? baseStroke * 0.92 : baseStroke * 1.08);
 c.stroke();

 if (pad.cym) {
  // Cymbal sculptural bell & twin sweeping Bezier metallic sheen arcs
  c.strokeStyle = subCol;
  c.lineWidth = Math.max(0.95, baseStroke * 0.58);
  c.beginPath();
  c.ellipse(0, 0, rx * 0.28, ry * 0.28, 0, 0, Math.PI * 2);
  c.stroke();

  // Delicate curved lathe sheen arcs
  c.beginPath();
  c.ellipse(0, 0, rx * 0.66, ry * 0.66, 0, -Math.PI * 0.82, -Math.PI * 0.34);
  c.stroke();
  c.beginPath();
  c.ellipse(0, 0, rx * 0.66, ry * 0.66, 0, Math.PI * 0.18, Math.PI * 0.66);
  c.stroke();

  // Center wingnut dot
  c.beginPath();
  c.arc(0, 0, Math.max(1.8, unitR * 0.075), 0, Math.PI * 2);
  c.fillStyle = strokeCol;
  c.fill();

  // Hi-hat crisp twin-plate under-lip arc
  if (pad.hat) {
   c.strokeStyle = strokeCol;
   c.lineWidth = Math.max(1.0, baseStroke * 0.65);
   c.beginPath();
   c.ellipse(0, ry * 0.14, rx * 0.92, ry * 0.88, 0, Math.PI * 0.12, Math.PI * 0.88);
   c.stroke();
  }
 } else {
  // Inner batter hoop ring
  c.strokeStyle = subCol;
  c.lineWidth = Math.max(0.95, baseStroke * 0.55);
  c.beginPath();
  c.ellipse(0, 0, rx * 0.84, ry * 0.84, 0, 0, Math.PI * 2);
  c.stroke();

  if (pad.snare) {
   // Subtle crisp snare strainer curve at bottom rim
   c.strokeStyle = energy > 0.04 ? drumHexToRgba(voiceCol, 0.72) : drumHexToRgba(inkCol, 0.28);
   c.lineWidth = Math.max(0.9, baseStroke * 0.5);
   for (const off of [-0.18, 0, 0.18]) {
    c.beginPath();
    c.moveTo(rx * off, ry * 0.44);
    c.lineTo(rx * off, ry * 0.74);
    c.stroke();
   }
  } else if (pad.floor) {
   // Sleek curved tripod floor-tom leg accents
   c.strokeStyle = subCol;
   c.lineWidth = Math.max(1.1, baseStroke * 0.72);
   for (const ang of [0.42, 2.48, 4.55]) {
    const x0 = Math.cos(ang) * rx;
    const y0 = Math.sin(ang) * ry;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x0 + Math.cos(ang) * unitR * 0.16, y0 + Math.sin(ang) * unitR * 0.16);
    c.stroke();
   }
  }
 }

 if (energy > 0.03 && motion) {
  renderDeterministicPointFX(c, 0, 0, tSinceHit, life, padIdx, Math.max(0.55, unitR / 26) * force, voiceCol, fxMode);
 }
 c.restore();
}

// Native-DPI Rhythm-Master Falling Note Gem with smooth fade-in from top edge (alpha 0 -> 1)
function drawFallingDrumNote(c, x0, y0, x1, y1, u, col, gemW, gemH, weak, accent, isCym, brush) {
 if (brush) col = brush.note;
 // Smooth fade-in: completely invisible at top (u=0), softly blooming brighter as it falls (u=0 -> 0.42 -> 1.0)
 const fadeIn = smoothstep01(0.0, 0.42, u);
 if (fadeIn <= 0.008) return;
 // Gentle cubic ease-in acceleration curve for authentic Rhythm-Master spatial feel
 const posU = u * (0.86 + 0.14 * u);
 const nx = x0 + (x1 - x0) * posU;
 const ny = y0 + (y1 - y0) * posU;
 const scaleGrow = 0.68 + 0.34 * posU;
 const w = gemW * scaleGrow * (weak ? 0.72 : (accent ? 1.18 : 1.0));
 const h = gemH * scaleGrow * (weak ? 0.76 : (accent ? 1.14 : 1.0));
 const alpha = fadeIn * (weak ? 0.76 : 0.96);

 // Luminous tapered motion streak trailing upward behind the falling note
 const tailLen = Math.max(14, (y1 - y0) * (0.14 + 0.10 * posU));
 const tailTopY = Math.max(y0, ny - tailLen);
 const tailTopX = x0 + (x1 - x0) * Math.max(0, (tailTopY - y0) / Math.max(1, y1 - y0));
 c.save();
 const opacity = c.globalAlpha;
 const trailGrad = c.createLinearGradient(tailTopX, tailTopY, nx, ny);
 trailGrad.addColorStop(0, drumHexToRgba(col, 0));
 trailGrad.addColorStop(0.55, drumHexToRgba(col, alpha * 0.22));
 trailGrad.addColorStop(1, drumHexToRgba(col, alpha * 0.56));
 c.strokeStyle = trailGrad;
 c.lineWidth = Math.max(2.2, w * 0.52);
 c.lineCap = 'round';
 c.beginPath();
 c.moveTo(tailTopX, tailTopY);
 c.lineTo(nx, ny);
 c.stroke();

 // Soft ambient aura around approaching gem
 c.globalAlpha = opacity * alpha * 0.30;
 c.fillStyle = col;
 c.beginPath();
 c.ellipse(nx, ny, w * 0.95, h * 1.15, 0, 0, Math.PI * 2);
 c.fill();

 // Crisp vector gem body (diamond for cymbals, sleek capsule for drums)
 c.globalAlpha = opacity * alpha;
 c.fillStyle = col;
 c.beginPath();
 if (isCym) {
  c.moveTo(nx, ny - h * 0.78);
  c.lineTo(nx + w * 0.68, ny);
  c.lineTo(nx, ny + h * 0.78);
  c.lineTo(nx - w * 0.68, ny);
  c.closePath();
 } else if (c.roundRect) {
  c.roundRect(nx - w * 0.5, ny - h * 0.5, w, h, h * 0.5);
 } else {
  c.ellipse(nx, ny, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
 }
 c.fill();

 if (brush) {
  brush.shade(c,nx,ny,w*.68,h*.8,col);
  c.restore();
  return;
 }
 // Inner white specular core highlight for ultra-crisp clarity
 c.globalAlpha = opacity * alpha * 0.82;
 c.fillStyle = '#FFFFFF';
 c.beginPath();
 c.ellipse(nx, ny - h * 0.08, w * 0.26, h * 0.22, 0, 0, Math.PI * 2);
 c.fill();
 c.restore();
}

function drawStandingDrumPadCard(c, score, m, index, x, y, w, h, main, beat, time, pal, scale, alpha, modeOverride) {
 const dv = ensureScoreDrumVisual(score);
 const resolvedKind = modeOverride || (typeof resolveActiveStandingVisualizerKind === 'function' ? resolveActiveStandingVisualizerKind(score) : dv.mode);
  const activeMode = isDrumStageMode(resolvedKind) ? resolvedKind : dv.mode;
 const secPerBeat = typeof getSecPerBeat === 'function' ? getSecPerBeat(score) : (60 / Math.max(30, Number(score?.bpm) || 96));
 const lookaheadSec = Math.max(0.65, Math.min(3.2, dv.lookaheadBeats * secPerBeat));
 const allHits = collectDrumHitsWindow(score, time, 0.45, lookaheadSec + 0.08);
 const ink = (pal && pal.ink) || '#14171F';
 const muted = (pal && pal.staffLine) || 'rgba(100,116,139,0.42)';
 const isDark = Boolean(pal && pal.isDark) || (typeof state !== 'undefined' && (state.theme === 'dark' || state.theme === 'alpha-light'));
 const fxMode = (typeof state !== 'undefined' && state.standingFxMode) ? state.standingFxMode : 'combo_cinema';
 const motion = fxMode !== 'off' && !reducedScoreMotion.matches;

 c.save();
 c.beginPath();
 c.rect(x, y, w, h);
 c.clip();
 c.lineJoin = 'round';
 c.lineCap = 'round';

 if (activeMode === 'drum_lanes') {
  // Pure Rhythm-Master Falling Lanes (Full frame top fade-in -> sleek glowing strike bar + minimalist pad icons, zero text)
  const padX = Math.max(14, w * 0.06);
  const laneAreaW = Math.max(80, w - padX * 2);
  const slots = kitPads;
  const step = laneAreaW / slots.length;
  const strikeY = y + h * 0.83;
  const topY = y + 2;
   const gemW = Math.max(10, Math.min(34, step * 0.54)) * dv.scale;
  const gemH = Math.max(6, Math.min(15, gemW * 0.44));

  // Subtle top-fading lane rails
  if (dv.showGuides) {
   for (let i = 0; i < slots.length; i++) {
    const p = slots[i];
    const lx = x + padX + step * (i + 0.5);
    const col = resolveDrumVoiceColor(p, dv, pal);
    const lg = c.createLinearGradient(lx, topY, lx, strikeY);
    lg.addColorStop(0, drumHexToRgba(col, 0));
    lg.addColorStop(0.35, drumHexToRgba(ink, isDark ? 0.14 : 0.10));
    lg.addColorStop(1, drumHexToRgba(col, 0.34));
    c.strokeStyle = lg;
    c.lineWidth = Math.max(1.0, Math.min(1.8, step * 0.025));
    c.beginPath();
    c.moveTo(lx, topY);
    c.lineTo(lx, strikeY);
    c.stroke();
   }
  }

  // Crisp strike line
  const barGrad = c.createLinearGradient(x + padX, strikeY, x + w - padX, strikeY);
  barGrad.addColorStop(0, drumHexToRgba(ink, 0.08));
  barGrad.addColorStop(0.5, drumHexToRgba(resolveDrumVoiceColor(slots[0], dv, pal), 0.72));
  barGrad.addColorStop(1, drumHexToRgba(ink, 0.08));
  c.strokeStyle = barGrad;
  c.lineWidth = Math.max(1.8, h * 0.0045);
  c.beginPath();
  c.moveTo(x + padX, strikeY);
  c.lineTo(x + w - padX, strikeY);
  c.stroke();

  // Falling notes (alpha 0 -> 1 from top edge)
  for (let hi = 0; hi < allHits.length; hi++) {
   const hit = allHits[hi];
   const lead = hit.hitTime - time;
   if (lead < 0 || lead > lookaheadSec) continue;
   const laneIdx = slots.findIndex((p) => p.id === hit.padId);
   if (laneIdx < 0) continue;
   const p = slots[laneIdx];
   const lx = x + padX + step * (laneIdx + 0.5);
   const u = 1 - lead / lookaheadSec;
   drawFallingDrumNote(c, lx, topY, lx, strikeY, u, resolveDrumVoiceColor(p, dv, pal), gemW, gemH, hit.weak, hit.accent, Boolean(p.cym), pal.brush);
  }

  // Minimalist glowing receptor rings on strike bar (no ugly text)
  for (let i = 0; i < slots.length; i++) {
   const p = slots[i];
   const lx = x + padX + step * (i + 0.5);
   const col = resolveDrumVoiceColor(p, dv, pal);
   let latest = null;
   for (let hi = 0; hi < allHits.length; hi++) {
    if (allHits[hi].padId === p.id && allHits[hi].hitTime <= time + 0.002) {
     if (!latest || allHits[hi].hitTime > latest.hitTime) latest = allHits[hi];
    }
   }
   const tSince = main && latest ? time - latest.hitTime : Infinity;
   const force = latest?.weak ? 0.52 : (latest?.accent ? 1.18 : 0.94);
   const life = p.cym ? 0.36 : 0.26;
   const energy = tSince >= 0 && tSince < life ? force * Math.exp(-tSince * 10.5) : 0;
   const r = Math.max(6, Math.min(step * 0.32, h * 0.042));
   c.save();
   c.beginPath();
   if (p.cym) {
    c.ellipse(lx, strikeY, r * 1.12, r * 0.68, 0, 0, Math.PI * 2);
   } else {
    c.arc(lx, strikeY, r * (1 + 0.14 * energy), 0, Math.PI * 2);
   }
   c.fillStyle = energy > 0.03 ? drumHexToRgba(col, 0.30 + 0.52 * energy) : pal.brush ? drumHexToRgba(ink,.1) : (isDark ? 'rgba(15,23,42,0.5)' : 'rgba(255,255,255,0.75)');
   c.fill();
   c.strokeStyle = energy > 0.03 ? col : drumHexToRgba(col, 0.52);
   c.lineWidth = energy > 0.03 ? 2.4 : 1.5;
   c.stroke();
   if (energy > 0.03 && motion) {
    renderDeterministicPointFX(c, lx, strikeY, tSince, life, i, Math.max(0.5, r / 14) * force, col, fxMode);
   }
   c.restore();
  }
  c.restore();
  return;
 }

 // Compute crisp high-DPI bounding box for the minimalist vector drum kit
 // In `drum_hybrid`, kit sits harmoniously in the lower 58% while falling lanes descend from the very top edge (y)
 const isHybrid = activeMode === 'drum_hybrid';
  const kitMaxH = h * Math.min(0.91, (isHybrid ? 0.58 : 0.86) * dv.scale);
  const kitMaxW = w * Math.min(0.94, 0.89 * dv.scale);
 const kitAspect = 1.24;
 let kitW = Math.min(kitMaxW, kitMaxH * kitAspect);
 let kitH = kitW / kitAspect;
 if (kitH > kitMaxH) {
  kitH = kitMaxH;
  kitW = kitH * kitAspect;
 }
 const kitX = x + (w - kitW) * 0.5;
 const kitY = isHybrid ? (y + h - kitH - Math.max(8, h * 0.03)) : (y + (h - kitH) * 0.5);
 const baseUnit = Math.min(kitW, kitH);

 // Precompute exact high-DPI pad positions & live hit energies
 const padGeom = kitPads.map((p, idx) => {
  const px = kitX + p.nx * kitW;
  const py = kitY + p.ny * kitH;
  const pr = p.r * baseUnit;
  const topX = kitX + p.laneX * kitW;
  const col = resolveDrumVoiceColor(p, dv, pal);
  let latest = null;
  for (let hi = 0; hi < allHits.length; hi++) {
   const hObj = allHits[hi];
   if (hObj.padId === p.id && hObj.hitTime <= time + 0.002) {
    if (!latest || hObj.hitTime > latest.hitTime) latest = hObj;
   }
  }
  const tSince = main && latest ? time - latest.hitTime : Infinity;
  const force = latest?.weak ? 0.52 : (latest?.accent ? 1.20 : 0.94);
  const life = p.cym ? 0.38 : 0.28;
  const energy = tSince >= 0 && tSince < life ? force * Math.exp(-tSince * 10.2) : 0;
  return { pad: p, idx, px, py, pr, topX, col, tSince, force, life, energy };
 });

 // 1) In Hybrid Mode: Draw delicate top-fading guide lanes & Rhythm-Master falling notes descending into each pad
 if (isHybrid) {
  const laneTopY = y;
  if (dv.showGuides) {
   for (const g of padGeom) {
    const grad = c.createLinearGradient(g.topX, laneTopY, g.px, g.py);
    grad.addColorStop(0, drumHexToRgba(g.col, 0));
    grad.addColorStop(0.28, drumHexToRgba(g.col, 0.05 + 0.08 * g.energy));
    grad.addColorStop(1, drumHexToRgba(g.col, 0.16 + 0.34 * g.energy));
    c.strokeStyle = grad;
    c.lineWidth = Math.max(1.0, baseUnit * (0.0038 + 0.0035 * g.energy));
    c.beginPath();
    c.moveTo(g.topX, laneTopY);
    c.lineTo(g.px, g.py);
    c.stroke();
   }
  }

  // Draw minimalist drum kit silhouette first so falling notes & landing rings glow crisply on top
  for (const g of padGeom) {
   drawMinimalVectorPad(c, g.pad, g.px, g.py, g.pr, g.energy, g.tSince, g.life, g.force, g.col, ink, muted, isDark, alpha, motion, g.idx, fxMode, pal.brush);
  }

  // Draw falling Rhythm-Master notes emerging from alpha=0 at top of frame straight onto each pad center
  const gemW = Math.max(9, Math.min(28, baseUnit * 0.072));
  const gemH = Math.max(5.5, gemW * 0.46);
  for (let hi = 0; hi < allHits.length; hi++) {
   const hit = allHits[hi];
   const lead = hit.hitTime - time;
   if (lead < 0 || lead > lookaheadSec) continue;
   const g = padGeom.find((item) => item.pad.id === hit.padId);
   if (!g) continue;
   const u = 1 - lead / lookaheadSec;
   drawFallingDrumNote(c, g.topX, laneTopY, g.px, g.py, u, g.col, gemW, gemH, hit.weak, hit.accent, Boolean(g.pad.cym), pal.brush);
  }
 } else {
  // Pure Minimalist Vector Drum Kit mode
  for (const g of padGeom) {
   drawMinimalVectorPad(c, g.pad, g.px, g.py, g.pr, g.energy, g.tSince, g.life, g.force, g.col, ink, muted, isDark, alpha, motion, g.idx, fxMode, pal.brush);
  }
 }

 c.restore();
}
