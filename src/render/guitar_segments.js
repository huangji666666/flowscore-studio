// Chord boundaries are expressed in quarter-note beats, like the source events.
const segmentCache = new WeakMap();
function guitarSegments(m, score) {
  const track = score.activeTrackId ?? '',
    events = m.events || [],
    saved = m.editedChords?.[track];
  const old = segmentCache.get(m);
  if (old && old.events === events && old.track === track && old.saved === saved) return old.segments;
  const length = getMeasureEffectiveBeats(m, score);
  let marks =
    saved ||
    (m.chordMarks || []).filter(
      (a) => a.trackId == null || track === '' || String(a.trackId) === String(track),
    );
  const pitched = events.filter((e) => !e.isRestEvent && e.notes?.some((n) => !n.drumRole && !n.isDead));
  function infer(start, end) {
    const tuning = getTuningMidiArray(score),
      pcs = new Set();
    const slice = pitched
      .filter((e) => e.beat < end)
      .map((e) => ({
        ...e,
        beat: Math.max(0, e.beat - start),
        notes: e.notes.filter((n) => {
          if (n.drumRole || n.isDead || n.isTiedDest || e.beat + (n.noteDur || e.dur) <= start) return false;
          pcs.add((tuning[n.str - 1] + n.fret) % 12);
          return true;
        }),
      }))
      .filter((e) => e.notes.length);
    if (pcs.size < 3) return '';
    return inferMeasureChordSymbol({ events: slice }, score);
  }
  if (!marks.length && !saved) {
    const half = length / 2,
      early = infer(0, half),
      late = infer(half, length);
    const change = pitched.find(
      (e) =>
        Math.abs(e.beat - half) < 0.02 &&
        e.notes.some((n) => !n.drumRole && (n.str >= 4 || e.notes.length >= 3)),
    );
    marks =
      early && late && early !== late && change
        ? [
            { beat: 0, name: early },
            { beat: half, name: late },
          ]
        : [
            {
              beat: 0,
              name: m.manualChord || (m.chordFrets || score.isPublicDemo ? m.chord : '') || infer(0, length),
            },
          ];
  }
  const points = new Map([[0, '']]);
  for (const a of marks) if (a.beat >= 0 && a.beat < length) points.set(a.beat, a.name);
  const sorted = [...points].sort((a, b) => a[0] - b[0]);
  const segments = sorted.map(([beat, name], i) => {
    const end = sorted[i + 1]?.[0] ?? length;
    const slice = events.filter((e) => e.beat >= beat && e.beat < end);
    const bar = {
      ...m,
      events: slice,
      chord: name,
      _smartDiagram: name ? buildSmartChordDiagram(name, { events: slice }, score) : null,
    };
    const strings = getTuningMidiArray(score).length;
    return { beat, end, name, bar, geometry: computeStandingCardGeometry(bar, strings, score) };
  });
  // A shared fret window keeps held fingers in place as the chord name changes.
  const all = segments.flatMap((seg) => seg.geometry.uniqueNodes).filter((n) => n.fret > 0),
    lo = Math.min(...all.map((n) => n.fret)),
    hi = Math.max(...all.map((n) => n.fret));
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    seg.previous = segments[i - 1];
    if (hi >= lo) {
      seg.geometry.baseFret = hi <= 6 ? 1 : lo;
      seg.geometry.rows = Math.max(4, hi - seg.geometry.baseFret + 1);
    }
  }
  segmentCache.set(m, { events, track, saved, segments });
  return segments;
}
function segmentAt(m, score, beat) {
  return guitarSegments(m, score).findLast((s) => s.beat <= beat + 0.00001) || guitarSegments(m, score)[0];
}
function isDrumTrack(score) {
  return (
    score.onlyDrums ||
    score.notationKind === 'drum_5' ||
    score.tuningKey === 'drum_kit' ||
    !!score.tracks?.find((t) => String(t.id) === String(score.activeTrackId))?.drums
  );
}
function visibleSegmentNodes(seg, beat, score) {
  const current = seg.geometry.uniqueNodes,
    previous = seg.previous?.geometry.uniqueNodes;
  const phase = Math.min(1, Math.max(0, ((beat - seg.beat) * getSecPerBeat(score)) / 0.15));
  if (!previous || phase >= 1 || reducedScoreMotion.matches) return current;
  const same = (a, b) => a.str === b.str && a.fret === b.fret;
  return [
    ...current.map((n) =>
      previous.some((p) => same(n, p)) || n.hits.some((h) => h.beat <= beat) ? n : { ...n, opacity: phase },
    ),
    ...previous
      .filter((p) => !current.some((n) => same(n, p)))
      .map((p) => ({ ...p, opacity: 1 - phase, outgoing: true })),
  ];
}
let neckCache;
function renderMiniFretboard(c, x, y, w, h, measure, beat, score, pal) {
  const seg = segmentAt(measure, score, beat),
    nodes = visibleSegmentNodes(seg, beat, score),
    strings = getTuningMidiArray(score).length;
  const maxFret = Math.max(12, seg.geometry.baseFret + seg.geometry.rows - 1);
  const scale = Math.min(2, Math.max(1, c.getTransform().a)),
    W = Math.max(1, Math.round(w * scale)),
    H = Math.max(1, Math.round(h * scale));
  const tilt =
    state.neck3DMode === 'flat2d'
      ? 0
      : (state.neck3DMode === 'pov3d' ? 0.13 : 0.065) + (state.neckTiltY || 0) * 0.15;
  const zoom = state.neckZoom || 1,
    left = W * (0.055 + (state.neckPanX || 0) * 0.55),
    span = W * 0.9 * zoom;
  const fx = (f) => left + (span * (1 - 2 ** (-f / 12))) / (1 - 2 ** (-maxFret / 12));
  const sy = (s, px) =>
    H *
    (0.22 +
      ((s - 1) / (strings - 1)) * 0.58 +
      (px / W - 0.5) * (tilt + (state.neckTiltX || 0) * 0.15) * (1 + (0.5 * s) / strings));
  const key = [W, H, strings, maxFret, tilt, state.neckTiltX, left, span, score.capo].join('/');
  if (neckCache?.key !== key) {
    const board = document.createElement('canvas');
    board.width = W;
    board.height = H;
    const g = board.getContext('2d');
    const metal = g.createLinearGradient(0, 0, 0, H);
    metal.addColorStop(0, '#40526a');
    metal.addColorStop(0.5, '#26394e');
    metal.addColorStop(1, '#132336');
    g.fillStyle = metal;
    g.beginPath();
    g.roundRect(0, 0, W, H, H * 0.12);
    g.fill();
    const line = (x1, y1, x2, y2, color, width) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    };
    for (let f = 0; f <= maxFret; f++) {
      const px = fx(f);
      line(
        px,
        sy(1, px) - H * 0.04,
        px,
        sy(strings, px) + H * 0.04,
        f ? '#8799ac' : '#e8edf2',
        H * (f ? 0.017 : 0.05),
      );
      if ([0, 3, 5, 7, 9, 12, 15, 17, 19, 24].includes(f)) {
        g.font = `600 ${H * 0.11}px Inter,sans-serif`;
        g.fillStyle = '#c1d4e6';
        g.textAlign = 'center';
        g.fillText(
          f === 0 && score.capo ? 'C' + score.capo : String(f),
          f ? (fx(f - 1) + px) / 2 : px,
          H * 0.95,
        );
      }
    }
    for (let s = 1; s <= strings; s++)
      line(
        left,
        sy(s, left),
        fx(maxFret),
        sy(s, fx(maxFret)),
        s >= 4 ? '#e1c8a3' : '#dbe5ee',
        H * (0.007 + s * 0.0018),
      );
    neckCache = { key, board };
  }
  c.save();
  c.translate(x, y);
  c.scale(w / W, h / H);
  c.drawImage(neckCache.board, 0, 0);
  c.beginPath();
  c.rect(0, 0, W, H);
  c.clip();
  for (const n of nodes) {
    c.save();
    c.globalAlpha *= n.opacity ?? 1;
    const hit = n.hits.findLast((a) => beat >= a.beat && beat < a.beat + a.dur),
      age = hit ? (beat - hit.beat) * getSecPerBeat(score) : Infinity;
    const px = n.fret === 0 ? left : (fx(n.fret - 1) + fx(n.fret)) * 0.5,
      py = sy(n.str, px);
    const r =
      H *
      (hit ? 0.085 : 0.061) *
      (1 + (!reducedScoreMotion.matches && age < 0.25 ? 0.22 * Math.exp(-age * 12) : 0));
    c.beginPath();
    c.arc(px, py, r, 0, Math.PI * 2);
    c.fillStyle = hit ? pal.accent : '#416687';
    if (n.tech !== 'harmonic') c.fill();
    c.strokeStyle = hit ? '#fff' : '#a5d9ff';
    c.lineWidth = hit ? H * 0.021 : H * 0.012;
    c.stroke();
    c.font = `650 ${r * 1.22}px Inter,sans-serif`;
    c.fillStyle = 'white';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(n.isDead ? '×' : String(n.fret), px, py);
    c.restore();
  }
  c.restore();
  if (c.canvas === mainCanvas) {
    const v = mainCanvas._currentVirtScale;
    mainCanvas._fretboardRect = { x0: x * v, y0: y * v, x1: (x + w) * v, y1: (y + h) * v };
  }
}
