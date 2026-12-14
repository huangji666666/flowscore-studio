// FlowScore Studio v29.5.0 — Multi-Mode 3D Depth Rhythm-Game Engine
// 4 Modes: highway_3d | rocksmith_neck | curved_tunnel | side_ribbon_3d
// Deterministic from score playback position; supports Canvas2D, ScoreSvgContext & 4K export.
// All text goes exclusively through scoreFillText() for SIL OFL commercial-safe output.

(function initGuitarGame3DEngine(globalScope) {
  const _reducedMotionMQ = (typeof window !== 'undefined' && typeof window.matchMedia === 'function')
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  const GAME3D_MODES = {
    highway_3d: '3D 经典公路',
    rocksmith_neck: '3D 把位指板',
    curved_tunnel: '3D 弧面星环',
    side_ribbon_3d: '3D 侧飞弹幕'
  };

  const GAME3D_PALETTES = {
    apple_pro: {
      id: 'apple_pro', label: '苹果澄蓝',
      colors: ['#0071E3', '#0EA5E9', '#10B981', '#F59E0B', '#F97316', '#EF4444', '#64748B', '#06B6D4'],
      accent: '#0071E3'
    },
    rocksmith: {
      id: 'rocksmith', label: '经典六色',
      colors: ['#0D9488', '#16A34A', '#F97316', '#2563EB', '#EAB308', '#DC2626', '#64748B', '#0284C7'],
      accent: '#2563EB'
    },
    warm_amber: {
      id: 'warm_amber', label: '琥珀暖金',
      colors: ['#FDE047', '#FACC15', '#F59E0B', '#FB923C', '#EA580C', '#DC2626', '#D97706', '#FEF08A'],
      accent: '#F59E0B'
    },
    emerald_mint: {
      id: 'emerald_mint', label: '清翠森绿',
      colors: ['#38BDF8', '#0EA5E9', '#2DD4BF', '#10B981', '#059669', '#047857', '#6EE7B7', '#0284C7'],
      accent: '#10B981'
    },
    mono_ink: {
      id: 'mono_ink', label: '极简黑白',
      colors: ['#E2E8F0', '#CBD5E1', '#94A3B8', '#E2E8F0', '#CBD5E1', '#F8FAFC', '#94A3B8', '#FFFFFF'],
      lightColors: ['#0F172A', '#1E293B', '#334155', '#0F172A', '#1E293B', '#020617', '#475569', '#111827'],
      accent: '#0071E3'
    }
  };

  const GAME3D_PRESETS = {
    comfort: { label: '舒适跟弹', patch: defaultGame3DConfig() },
    reading: { label: '平面慢读', patch: {
      ...defaultGame3DConfig(), projection: 'flat', scrollRate: 0.55, gridSubdiv: '4th',
      farFog: 0.35, palette: 'mono_ink', hitFx: { ring: true, vibrate: false, flash: false, bounce: false, spark: false }
    } },
    teaching: {
      label: '清爽教学',
      patch: {
        mode: 'highway_3d', pitch: 44, fov: 1.0, trackWidth: 0.84, hitLinePct: 79,
        lookaheadBeats: 4.0, speedCurve: 'perspective', gridSubdiv: '8th', gridOpacity: 0.45,
        stringLabelMode: 'both', noteShape: 'capsule', noteLabel: 'fret', noteSize: 1.05,
        showSustain: true, showSlide: true, showHammerPull: true, showBend: true, showMute: true, showHarmonic: true, showTie: true,
        colorBy: 'string', palette: 'apple_pro', plateStyle: 'frosted', plateOpacity: 0.56, farFog: 0.72,
        hitFx: { ring: true, vibrate: true, flash: true, bounce: true, spark: false }, downbeatShake: 0.12
      }
    },
    rock_neck: {
      label: '摇滚把位',
      patch: {
        mode: 'rocksmith_neck', pitch: 52, fov: 1.12, trackWidth: 0.88, hitLinePct: 80,
        lookaheadBeats: 4.5, speedCurve: 'perspective', gridSubdiv: '4th', gridOpacity: 0.38,
        stringLabelMode: 'note', noteShape: 'gem', noteLabel: 'fret', noteSize: 1.0,
        neckFollowMode: 'auto', neckSpan: 6,
        colorBy: 'string', palette: 'rocksmith', plateStyle: 'dark', plateOpacity: 0.72, farFog: 0.80,
        hitFx: { ring: true, vibrate: true, flash: true, bounce: true, spark: true }, downbeatShake: 0.32
      }
    },
    stage_show: {
      label: '炫酷演出',
      patch: {
        mode: 'curved_tunnel', pitch: 56, fov: 1.25, trackWidth: 0.90, curvature: 62, hitLinePct: 81,
        lookaheadBeats: 5.0, speedCurve: 'accel', gridSubdiv: '8th', gridOpacity: 0.50,
        stringLabelMode: 'num', noteShape: 'gem', noteLabel: 'fret', noteSize: 1.12,
        colorBy: 'string', palette: 'warm_amber', plateStyle: 'dark', plateOpacity: 0.64, farFog: 0.86,
        hitFx: { ring: true, vibrate: true, flash: true, bounce: true, spark: true }, downbeatShake: 0.42
      }
    },
    minimal_alpha: {
      label: '极简透明叠片',
      patch: {
        mode: 'side_ribbon_3d', pitch: 38, fov: 0.92, trackWidth: 0.92, hitLinePct: 76,
        lookaheadBeats: 4.0, speedCurve: 'linear', gridSubdiv: '4th', gridOpacity: 0.28,
        stringLabelMode: 'num', noteShape: 'flat', noteLabel: 'fret', noteSize: 0.96,
        colorBy: 'string', palette: 'apple_pro', plateStyle: 'transparent', plateOpacity: 0.0, farFog: 0.82,
        hitFx: { ring: true, vibrate: true, flash: false, bounce: false, spark: false }, downbeatShake: 0
      }
    }
  };

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const JIANPU_MAP = ['1', '#1', '2', '#2', '3', '4', '#4', '5', '#5', '6', '#6', '7'];
  const DRUM_LANES = [
    { key: 'kick', label: 'BD', roles: ['kick', 'bass_drum'] },
    { key: 'snare', label: 'SD', roles: ['snare', 'snare_ghost', 'rimshot', 'sidestick'] },
    { key: 'hihat', label: 'HH', roles: ['hihat_closed', 'hihat_open', 'hihat_pedal', 'hihat'] },
    { key: 'tom1', label: 'T1', roles: ['tom_high', 'tom1'] },
    { key: 'tom2', label: 'T2', roles: ['tom_mid', 'tom2'] },
    { key: 'floor', label: 'FT', roles: ['tom_low', 'tom_floor', 'floor_tom'] },
    { key: 'crash', label: 'CR', roles: ['crash', 'crash1', 'crash2', 'splash', 'china'] },
    { key: 'ride', label: 'RD', roles: ['ride', 'ride_bell'] }
  ];
  const VOICE_COLORS = ['#0071E3', '#F59E0B', '#10B981', '#EF4444'];

  function defaultGame3DConfig() {
    return {
      mode: 'highway_3d',
      preset: 'comfort',
      pitch: 32,
      projection: 'depth',
      scrollRate: 0.75,
      fov: 1.05,
      vpX: 0,
      vpY: 0.04,
      trackWidth: 0.84,
      curvature: 54,
      hitLinePct: 79,
      leftHanded: false,
      flipStrings: false,
      lookaheadBeats: 4.0,
      speedCurve: 'linear', // 'perspective' | 'linear' | 'accel'
      gridSubdiv: '8th', // 'off' | 'bar' | '4th' | '8th' | '16th' | 'triplet'
      gridOpacity: 0.42,
      stringLabelMode: 'both', // 'off' | 'num' | 'note' | 'both'
      neckFollowMode: 'auto', // 'auto' | 'lock'
      neckLockFret: 1,
      neckSpan: 6,
      noteShape: 'capsule', // 'capsule' | 'gem' | 'flat' | 'disc'
      noteLabel: 'fret', // 'fret' | 'jianpu' | 'note' | 'off'
      noteSize: 1.02,
      showSustain: true,
      showSlide: true,
      showHammerPull: true,
      showBend: true,
      showMute: true,
      showHarmonic: true,
      showTie: true,
      colorBy: 'string', // 'string' | 'voice' | 'mono'
      palette: 'apple_pro',
      customColors: [],
      plateStyle: 'frosted', // 'transparent' | 'frosted' | 'dark'
      plateOpacity: 0.52,
      farFog: 0.48,
      hitFx: { ring: true, vibrate: true, flash: false, bounce: false, spark: false },
      downbeatShake: 0
    };
  }

  function ensureScoreGame3DConfig(score) {
    const def = defaultGame3DConfig();
    if (!score || typeof score !== 'object') return def;
    if (!score.game3dConfig || typeof score.game3dConfig !== 'object') {
      score.game3dConfig = def;
      return score.game3dConfig;
    }
    const cfg = score.game3dConfig;
    // Existing projects keep the original travel time until a speed is chosen.
    if (cfg.scrollRate === undefined) cfg.scrollRate = 1;
    for (const k of Object.keys(def)) {
      if (cfg[k] === undefined) {
        cfg[k] = k === 'hitFx' ? { ...def.hitFx } : (Array.isArray(def[k]) ? [] : def[k]);
      }
    }
    if (!GAME3D_MODES[cfg.mode]) cfg.mode = 'highway_3d';
    if (!GAME3D_PALETTES[cfg.palette]) cfg.palette = 'apple_pro';
    if (!cfg.hitFx || typeof cfg.hitFx !== 'object') cfg.hitFx = { ...def.hitFx };
    for (const fk of ['ring', 'vibrate', 'flash', 'bounce', 'spark']) {
      if (typeof cfg.hitFx[fk] !== 'boolean') cfg.hitFx[fk] = def.hitFx[fk];
    }
    if (!Array.isArray(cfg.customColors)) cfg.customColors = [];
    cfg.projection = cfg.projection === 'flat' ? 'flat' : 'depth';
    cfg.scrollRate = Math.max(.25, Math.min(2, Number(cfg.scrollRate) || .75));
    cfg.pitch = Math.max(0, Math.min(88, Number(cfg.pitch) || 0));
    cfg.fov = Math.max(0.45, Math.min(1.85, Number(cfg.fov) || 1.05));
    cfg.vpX = Math.max(-0.35, Math.min(0.35, Number(cfg.vpX) || 0));
    cfg.vpY = Math.max(-0.25, Math.min(0.35, Number(cfg.vpY) || 0));
    cfg.trackWidth = Math.max(0.42, Math.min(0.98, Number(cfg.trackWidth) || 0.84));
    cfg.curvature = Math.max(-100, Math.min(100, Number(cfg.curvature) || 0));
    cfg.hitLinePct = Math.max(58, Math.min(90, Number(cfg.hitLinePct) || 79));
    cfg.lookaheadBeats = Math.max(1.5, Math.min(12, Number(cfg.lookaheadBeats) || 4.0));
    cfg.gridOpacity = Math.max(0, Math.min(1, Number(cfg.gridOpacity ?? 0.42)));
    cfg.noteSize = Math.max(0.6, Math.min(1.5, Number(cfg.noteSize) || 1.02));
    cfg.plateOpacity = Math.max(0, Math.min(1, Number(cfg.plateOpacity ?? 0.52)));
    cfg.farFog = Math.max(0, Math.min(1, Number(cfg.farFog ?? 0.78)));
    cfg.downbeatShake = Math.max(0, Math.min(1, Number(cfg.downbeatShake ?? 0.2)));
    cfg.neckLockFret = Math.max(1, Math.min(18, Math.round(Number(cfg.neckLockFret) || 1)));
    cfg.neckSpan = Math.max(4, Math.min(12, Math.round(Number(cfg.neckSpan) || 6)));
    return cfg;
  }

  function applyGame3DPreset(score, presetKey) {
    const cfg = ensureScoreGame3DConfig(score);
    const p = GAME3D_PRESETS[presetKey];
    if (!p) return cfg;
    Object.assign(cfg, { projection: 'depth', scrollRate: 1, vpX: 0, vpY: .04 });
    for (const [k, v] of Object.entries(p.patch)) {
      if (k === 'customColors' || (k === 'mode' && ['comfort','reading'].includes(presetKey))) continue;
      cfg[k] = k === 'hitFx' ? { ...v } : v;
    }
    cfg.preset = presetKey;
    return cfg;
  }

  function resetScoreGame3DConfig(score) {
    const cfg = ensureScoreGame3DConfig(score);
    const def = defaultGame3DConfig();
    for (const [k, v] of Object.entries(def)) {
      cfg[k] = k === 'hitFx' ? { ...v } : (Array.isArray(v) ? [] : v);
    }
    return cfg;
  }

  function rgba(hex, alpha) {
    const a = Math.max(0, Math.min(1, Number(alpha) || 0));
    if (typeof hex !== 'string') return `rgba(0,113,227,${a.toFixed(3)})`;
    const m = hex.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!m) return hex;
    const raw = m[1].length === 3 ? m[1].split('').map((ch) => ch + ch).join('') : m[1];
    const n = parseInt(raw, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
  }

  function drawText(c, text, x, y) {
    if (!text) return;
    if (typeof scoreFillText === 'function') {
      scoreFillText(c, String(text), x, y);
    }
  }

  function hash01(seed) {
    const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return v - Math.floor(v);
  }

  function resolveInstrumentLanes(score, cfg) {
    const isDrum = Boolean(score?.onlyDrums || score?.notationKind === 'drum_5' || score?.tuningKey === 'drum_kit' || (typeof isDrumTrack === 'function' && isDrumTrack(score)));
    if (isDrum) {
      const used = new Set();
      for (const m of (score?.measures || [])) {
        for (const ev of (m.events || m.mergedEvents || [])) {
          for (const n of (ev.notes || [])) {
            if (n.drumRole) used.add(String(n.drumRole).toLowerCase());
          }
        }
      }
      const picked = DRUM_LANES.filter((dl) => dl.roles.some((r) => used.has(r)));
      const lanes = picked.length >= 5 ? picked : DRUM_LANES.filter((lane,i) => picked.includes(lane) || i < (picked.length ? 5 : 6));
      return { kind: 'drum', count: lanes.length, lanes: lanes.map((l, i) => ({ idx: i, num: String(i + 1), note: l.label, key: l.key, roles: l.roles, gauge: i === 0 ? 1.8 : 1.0 })) };
    }
    const active = score.tracks?.find(t=>String(t.id)===String(score.activeTrackId));
    const isPiano = active?.instrument === 'piano' || (!active?.tuning?.length && (
      score.instrument === 'piano' || ['jianpu_grand','jianpu','staff5_only'].includes(score.notationKind) ||
      !score.measures.some(m=>m.events?.some(e=>e.notes?.some(n=>!n.drumRole && n.str>=1 && Number.isFinite(n.fret))))));
    if (isPiano) {
      const pLabels = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
      return {
        kind: 'piano',
        count: 7,
        lanes: pLabels.map((lbl, i) => ({ idx: i, num: String(i + 1), note: lbl, gauge: 1.0 }))
      };
    }
    let tuning = [64, 59, 55, 50, 45, 40];
    if (typeof getTuningMidiArray === 'function') {
      const arr = active?.tuning?.length ? active.tuning : getTuningMidiArray(score);
      if (Array.isArray(arr) && arr.length >= 4 && arr.length <= 7) tuning = arr.slice();
    } else if (typeof TUNING_PRESETS !== 'undefined' && score?.tuningKey && TUNING_PRESETS[score.tuningKey]?.midi) {
      tuning = TUNING_PRESETS[score.tuningKey].midi.slice();
    }
    const nStr = Math.max(4, Math.min(7, tuning.length));
    // Convention: str 1 is highest pitch, str nStr is lowest pitch.
    // Default visual order left->right: low string (6) -> high string (1), matching natural player view; flipStrings or leftHanded swaps.
    const reverseOrder = Boolean(cfg.flipStrings) !== Boolean(cfg.leftHanded);
    const lanes = [];
    for (let i = 0; i < nStr; i++) {
      const strNum = reverseOrder ? (i + 1) : (nStr - i);
      const midi = Number(tuning[strNum - 1]) || (64 - (strNum - 1) * 5);
      const noteName = NOTE_NAMES[((midi % 12) + 12) % 12];
      const gauge = 0.85 + ((strNum - 1) / Math.max(1, nStr - 1)) * 1.45;
      lanes.push({ idx: i, strNum, num: `${strNum}弦`, note: noteName, midi, gauge });
    }
    return { kind: 'string', count: nStr, lanes, tuning };
  }

  function mapNoteColor(laneIdx, noteObj, cfg, isDarkSurface, palAccent) {
    if (cfg.colorBy === 'mono') {
      return isDarkSurface ? '#F1F5F9' : '#1E293B';
    }
    if (cfg.colorBy === 'voice') {
      const v = Math.max(0, Number(noteObj?.voiceIdx) || 0) % VOICE_COLORS.length;
      return VOICE_COLORS[v];
    }
    if (Array.isArray(cfg.customColors) && /^#[0-9a-f]{6}$/i.test(cfg.customColors[laneIdx] || '')) {
      return cfg.customColors[laneIdx];
    }
    const pal = GAME3D_PALETTES[cfg.palette] || GAME3D_PALETTES.apple_pro;
    const arr = (!isDarkSurface && pal.lightColors) ? pal.lightColors : pal.colors;
    return arr[laneIdx % arr.length] || palAccent || '#0071E3';
  }

  function collectMeasureOffsets(score) {
    const measures = score?.measures || [];
    const defBpb = Math.max(1, Number(score?.beatsPerBar) || 4);
    const starts = new Array(measures.length + 1);
    let acc = 0;
    for (let i = 0; i < measures.length; i++) {
      starts[i] = acc;
      const eb = typeof getMeasureEffectiveBeats === 'function' ? getMeasureEffectiveBeats(measures[i], score) : Number(measures[i]?.effectiveBeats);
      acc += (Number.isFinite(eb) && eb > 0) ? eb : defBpb;
    }
    starts[measures.length] = acc;
    return starts;
  }

  function collectWindowNotes(score, starts, curBeat, lookahead, laneInfo, cfg) {
    const measures = score?.measures || [];
    const minBeat = curBeat - 0.85;
    const maxBeat = curBeat + lookahead + 0.5;
    const notes = [];
    const lastByLane = new Map();
    const capo = Math.max(0, Number(score?.capo) || 0);

    for (let mi = 0; mi < measures.length; mi++) {
      const mStart = starts[mi];
      const mEnd = starts[mi + 1];
      if (mEnd < minBeat - 4) continue;
      if (mStart > maxBeat) break;
      const m = measures[mi];
      const evs = m.events || m.mergedEvents || [];
      const allEvs = (laneInfo.kind === 'piano' && Array.isArray(m.lhEvents) && Array.isArray(m.rhEvents))
        ? [...m.rhEvents, ...m.lhEvents.map((e) => ({ ...e, _lh: true }))]
        : evs;
      for (let ei = 0; ei < allEvs.length; ei++) {
        const ev = allEvs[ei];
        if (!ev || ev.isRestEvent || !Array.isArray(ev.notes)) continue;
        const evBeat = mStart + (Number(ev.beat) || 0);
        const evDur = Math.max(0.08, Number(ev.dur) || 0.5);
        if (evBeat > maxBeat) continue;
        for (let ni = 0; ni < ev.notes.length; ni++) {
          const n = ev.notes[ni];
          if (!n || n.isRest) continue;
          const dur = Math.max(0.08, (typeof n.noteDur === 'number' && n.noteDur > 0) ? n.noteDur : evDur);
          if (evBeat + dur < minBeat || (laneInfo.kind === 'piano' && (n.drumRole || !Number.isFinite(n.midi)))) continue;
          const tech = String(n.tech || ev.tech || '').toLowerCase();
          const isTie = Boolean(n.isTiedDest || tech === 'tie');
          if (isTie && !cfg.showTie) continue;

          let laneIdx = -1;
          let fret = 0;
          let midi = Number(n.midi) || 60;
          let isDead = Boolean(n.isDead);
          let isHarmonic = tech === 'harmonic' || Number(n.harmonicFret) > 0;
          let isSlide = tech.includes('slide') || Boolean(n.slideType);
          let isHammer = tech === 'hammer';
          let isPull = tech === 'pull';
          let bendKind = tech === 'bend_full' ? 'full' : (tech === 'bend_half' ? 'half' : (tech.includes('bend') ? 'full' : ''));

          if (laneInfo.kind === 'drum') {
            const role = String(n.drumRole || '').toLowerCase();
            if (!role) continue;
            laneIdx = laneInfo.lanes.findIndex((l) => l.roles.includes(role));
            if (laneIdx < 0) laneIdx = Math.abs(ni) % laneInfo.count;
            fret = 0;
          } else if (laneInfo.kind === 'piano') {
            const pc = ((Math.round(midi) % 12) + 12) % 12;
            const degTable = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
            laneIdx = degTable[pc] % laneInfo.count;
            fret = Math.floor(midi / 12) - 1;
          } else {
            if (n.drumRole) continue;
            const strNum = Math.round(Number(n.str) || 0);
            if (strNum < 1 || strNum > laneInfo.count) continue;
            laneIdx = laneInfo.lanes.findIndex((l) => l.strNum === strNum);
            if (laneIdx < 0) continue;
            fret = isHarmonic && Number(n.harmonicFret) > 0 ? Math.round(Number(n.harmonicFret)) : Math.max(0, Math.round(Number(n.fret) || 0));
            const openMidi = laneInfo.lanes[laneIdx].midi || 40;
            if (!Number.isFinite(Number(n.midi))) midi = openMidi + fret + capo;
          }

          let label = '';
          if (cfg.noteLabel !== 'off') {
            if (laneInfo.kind === 'drum') {
              label = laneInfo.lanes[laneIdx].note;
            } else if (isDead && cfg.showMute) {
              label = 'X';
            } else if (cfg.noteLabel === 'note') {
              label = NOTE_NAMES[((Math.round(midi) % 12) + 12) % 12];
            } else if (cfg.noteLabel === 'jianpu') {
              label = JIANPU_MAP[((Math.round(midi) % 12) + 12) % 12];
            } else {
              label = laneInfo.kind === 'piano' ? `${NOTE_NAMES[((Math.round(midi) % 12) + 12) % 12]}${fret}` : String(fret);
            }
          }

          const prev = lastByLane.get(laneIdx);
          const item = {
            beat: evBeat,
            dur,
            laneIdx,
            fret,
            midi,
            isDead,
            isHarmonic,
            isSlide,
            isHammer,
            isPull,
            bendKind,
            isTie,
            isGhost: Boolean(n.ghost),
            voiceIdx: Number(n.voiceIdx) || (ev._lh ? 1 : 0),
            label,
            gapBeats: Infinity,
            slideToFret: null,
            slideToBeat: null,
            seed: mi * 97 + ei * 17 + ni * 3
          };
          if (prev && evBeat > prev.beat) {
            item.gapBeats = evBeat - prev.beat;
            prev.gapBeats = Math.min(prev.gapBeats, item.gapBeats);
          }
          if (prev && prev.isSlide && evBeat > prev.beat && evBeat - (prev.beat + prev.dur) < 0.75) {
            prev.slideToFret = fret;
            prev.slideToBeat = evBeat;
          }
          lastByLane.set(laneIdx, item);
          notes.push(item);
        }
      }
    }
    return notes;
  }

  // Travel changes the visible beat window. Never scale the score clock or the hit test.
  function cameraConfig(config) {
    const flat = config.projection === 'flat' || config.pitch === 0;
    const tilt = flat ? 0 : config.pitch / 88;
    return { ...config, flat, tilt,
      lookaheadBeats: config.lookaheadBeats / config.scrollRate,
      perspective: tilt * (1.55 + 1.65 * config.fov) };
  }

  function mapDepthProgress(dt, cfg) {
    const raw = dt / cfg.lookaheadBeats;
    if (raw < -.25 || raw > 1.08) return null;
    if (cfg.flat) return { u: raw, zScale: 1, raw };
    const depth = cfg.perspective;
    const linear = cfg.speedCurve === 'linear';
    const pos = cfg.speedCurve === 'accel' && raw > 0 ? Math.pow(raw, .78) : raw;
    // Continue past the strike at its tangent, avoiding a pole behind the camera.
    const denom = 1 + Math.max(0, pos) * depth;
    const u = linear ? raw : pos * (1 + depth) / denom;
    const zScale = linear ? 1 - Math.max(0, raw) * depth / (1 + depth) : 1 / denom;
    return { u, zScale, raw };
  }

  function computeFogAlpha(raw, farFog) {
    if (raw < 0) return Math.max(0, 1 + raw * 5.2);
    if (farFog <= 0.01) return raw > 0.96 ? Math.max(0, (1.02 - raw) / 0.06) : 1;
    const start = Math.max(0.18, 0.92 - farFog * 0.64);
    if (raw <= start) return 1;
    const t = Math.max(0, Math.min(1, (raw - start) / Math.max(0.08, 1.0 - start)));
    return (1 - t) * (1 - t);
  }

  function computeGridSubdivStep(gridSubdiv) {
    if (gridSubdiv === '16th') return 0.25;
    if (gridSubdiv === '8th') return 0.5;
    if (gridSubdiv === 'triplet') return 1 / 3;
    if (gridSubdiv === '4th') return 1;
    return 0; // 'bar' or 'off'
  }

  function noteInk(color, flash) {
    if (flash) return '#0F172A';
    const rgb = parseInt(color.slice(1),16);
    const luma = (rgb >> 16)*.299 + ((rgb>>8)&255)*.587 + (rgb&255)*.114;
    return luma > 146 ? '#0F172A' : '#FFFFFF';
  }

  function drawNoteShape(c, cx, cy, rw, rh, shape, colorHex, isHit, isGhost, isHarmonic, isDarkSurface, brush) {
    c.save();
    if (isGhost) c.globalAlpha *= 0.58;
    c.beginPath();
    if (isHarmonic) {
      // Crisp harmonic diamond
      c.moveTo(cx, cy - rh * 1.18);
      c.lineTo(cx + rw * 1.05, cy);
      c.lineTo(cx, cy + rh * 1.18);
      c.lineTo(cx - rw * 1.05, cy);
      c.closePath();
    } else if (shape === 'disc') {
      c.ellipse(cx, cy, rw * 0.88, Math.max(3, rh * 0.95), 0, 0, Math.PI * 2);
    } else if (shape === 'gem') {
      // Beveled hexagonal rhythm-game gem
      const cut = Math.min(rw * 0.34, rh * 0.72);
      c.moveTo(cx - rw + cut, cy - rh);
      c.lineTo(cx + rw - cut, cy - rh);
      c.lineTo(cx + rw, cy);
      c.lineTo(cx + rw - cut, cy + rh);
      c.lineTo(cx - rw + cut, cy + rh);
      c.lineTo(cx - rw, cy);
      c.closePath();
    } else if (shape === 'flat') {
      const fh = Math.max(2.6, rh * 0.64);
      if (c.roundRect) c.roundRect(cx - rw, cy - fh, rw * 2, fh * 2, Math.min(4, fh));
      else c.rect(cx - rw, cy - fh, rw * 2, fh * 2);
    } else {
      // Default capsule with subtle 3D rim
      const rad = Math.min(rw, rh);
      if (c.roundRect) c.roundRect(cx - rw, cy - rh, rw * 2, rh * 2, rad);
      else c.rect(cx - rw, cy - rh, rw * 2, rh * 2);
    }

    if (brush) {
      c.fillStyle = colorHex;
      c.fill();
      c.strokeStyle = brush.line;
      c.lineWidth = Math.max(.8,rh*(isHit ? .21 : .10));
      c.stroke();
      brush.shade(c,cx,cy,rw,rh,colorHex);
      c.restore();
      return;
    }
    const grad = c.createLinearGradient(cx, cy - rh, cx, cy + rh);
    grad.addColorStop(0, isHit ? '#FFFFFF' : rgba(colorHex, 0.98));
    grad.addColorStop(1, rgba(colorHex, isDarkSurface ? 0.78 : 0.88));
    // Subtle base drop-rim for 3D elevation
    if (shape !== 'flat') {
      c.save();
      c.translate(0, Math.max(1.5, rh * 0.24));
      c.fillStyle = isDarkSurface ? 'rgba(0,0,0,0.42)' : 'rgba(15,23,42,0.22)';
      c.fill();
      c.restore();
    }

    c.fillStyle = grad;
    c.fill();

    // Crisp Apple-Pro specular rim
    c.strokeStyle = isHit ? '#FFFFFF' : (isDarkSurface ? 'rgba(255,255,255,0.62)' : 'rgba(255,255,255,0.78)');
    c.lineWidth = Math.max(1, Math.min(2.2, rh * 0.16));
    c.stroke();

    if (shape !== 'flat' && rh > 5) {
      c.fillStyle = rgba('#FFFFFF', isHit ? 0.55 : 0.26);
      c.beginPath();
      c.ellipse(cx, cy - rh * 0.34, rw * 0.52, Math.max(1.2, rh * 0.22), 0, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function drawHitSparks(c, cx, cy, colorHex, intensity, baseR, seed, brush) {
    if (intensity <= 0.05) return;
    c.save();
    const count = 8;
    const progress = 1 - intensity;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (hash01(seed + i * 7) - 0.5) * 0.45;
      const dist = baseR * (0.65 + progress * (1.8 + hash01(seed + i * 13) * 1.4));
      const px = cx + Math.cos(ang) * dist;
      const py = cy + Math.sin(ang) * dist * 0.62 - progress * baseR * 0.45;
      const r = Math.max(1.1, baseR * 0.15 * intensity);
      c.fillStyle = i % 2 === 0 ? rgba(brush?.hit || '#FFFFFF', intensity * 0.9) : rgba(colorHex, intensity * 0.92);
      c.beginPath();
      c.arc(px, py, r, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  function computeSmoothBaseFret(notes, curBeat, cfg) {
    if (cfg.neckFollowMode === 'lock') return cfg.neckLockFret;
    let minF = 99;
    let maxF = 0;
    let weightSum = 0;
    let fretSum = 0;
    for (const n of notes) {
      if (n.isDead || n.fret <= 0) continue;
      const dt = n.beat - curBeat;
      if (dt < -0.4 || dt > Math.min(4.5, cfg.lookaheadBeats)) continue;
      const w = dt <= 0.2 ? 2.5 : Math.exp(-dt * 0.55);
      minF = Math.min(minF, n.fret);
      maxF = Math.max(maxF, n.fret);
      fretSum += n.fret * w;
      weightSum += w;
    }
    if (weightSum <= 0.001) return 1;
    const span = cfg.neckSpan || 6;
    if (maxF - minF < span) {
      return Math.max(1, Math.min(24 - span + 1, minF));
    }
    const center = fretSum / weightSum;
    return Math.max(1, Math.min(24 - span + 1, Math.round(center - span * 0.42)));
  }

  function drawSideRibbon3D(c, x, y, w, h, score, cfg, laneInfo, starts, notes, curBeat, isDarkSurface, pal, uScale) {
    const hitX = x + w * (0.14 + (1 - (cfg.hitLinePct - 58) / 32) * 0.14);
    const farX = x + w * (.85 + cfg.vpX * .36);
    const spanX = farX - hitX;
    const nearH = h * cfg.trackWidth * .86;
    const tiltShrink = 1 / (1 + cfg.perspective * .45);
    const farH = nearH * tiltShrink;
    const midY = y + h * .5 + cfg.vpY * (h - nearH * 1.12);
    const farMidY = midY - h * .08 * cfg.tilt;

    const projectSide = (laneFrac, dt) => {
      const dp = mapDepthProgress(dt, cfg);
      if (!dp) return null;
      const px = hitX + dp.u * spanX;
      const halfH = (nearH * (1 - dp.u) + farH * dp.u) * 0.5;
      const cy = midY * (1 - dp.u) + farMidY * dp.u;
      const py = cy + (laneFrac * 2 - 1) * halfH;
      return { x: px, y: py, zScale: dp.zScale, u: dp.u, raw: dp.raw, halfH, cy };
    };

    // Plate backdrop
    if (cfg.plateStyle !== 'transparent' && cfg.plateOpacity > 0.01) {
      c.save();
      c.beginPath();
      c.moveTo(hitX - 18 * uScale, midY - nearH * 0.56);
      c.lineTo(farX, farMidY - farH * 0.56);
      c.lineTo(farX, farMidY + farH * 0.56);
      c.lineTo(hitX - 18 * uScale, midY + nearH * 0.56);
      c.closePath();
      const bgGrad = c.createLinearGradient(hitX, midY, farX, farMidY);
      const baseHex = cfg.plateStyle === 'dark' ? '#0C111C' : (isDarkSurface ? '#151B28' : '#F4F7FB');
      bgGrad.addColorStop(0, rgba(baseHex, cfg.plateOpacity * 0.92));
      bgGrad.addColorStop(0.75, rgba(baseHex, cfg.plateOpacity * 0.65));
      bgGrad.addColorStop(1, rgba(baseHex, cfg.plateOpacity * (1 - cfg.farFog * 0.85)));
      c.fillStyle = bgGrad;
      c.fill();
      c.strokeStyle = isDarkSurface ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)';
      c.lineWidth = 1.2;
      c.stroke();
      c.restore();
    }

    // Measure & subdivision grid lines
    if (cfg.gridSubdiv !== 'off' && cfg.gridOpacity > 0.01) {
      const step = computeGridSubdivStep(cfg.gridSubdiv);
      const measures = score?.measures || [];
      for (let mi = 0; mi < measures.length; mi++) {
        const ms = starts[mi];
        const me = starts[mi + 1];
        if (me < curBeat) continue;
        if (ms > curBeat + cfg.lookaheadBeats) break;
        const drawVLine = (b, isBar, isBeat) => {
          const dt = b - curBeat;
          if (dt < -0.04 || dt > cfg.lookaheadBeats) return;
          const top = projectSide(0, dt);
          const bot = projectSide(1, dt);
          if (!top || !bot) return;
          const fog = computeFogAlpha(top.raw, cfg.farFog);
          c.save();
          c.strokeStyle = cfg.brush ? rgba(cfg.brush.line,cfg.gridOpacity*fog*(isBar ? .96 : isBeat ? .5 : .28)) : isDarkSurface ? `rgba(255,255,255,${(cfg.gridOpacity * fog * (isBar ? 0.95 : isBeat ? 0.5 : 0.24)).toFixed(3)})` : `rgba(15,23,42,${(cfg.gridOpacity * fog * (isBar ? 0.82 : isBeat ? 0.42 : 0.20)).toFixed(3)})`;
          c.lineWidth = Math.max(0.7, (isBar ? 2.1 : isBeat ? 1.2 : 0.8) * top.zScale);
          c.beginPath();
          c.moveTo(top.x, top.y - 4 * top.zScale);
          c.lineTo(bot.x, bot.y + 4 * bot.zScale);
          c.stroke();
          if (isBar && fog > 0.22) {
            c.fillStyle = cfg.brush ? rgba(cfg.brush.line, fog*.85) : isDarkSurface ? rgba('#E2E8F0', fog * 0.72) : rgba('#334155', fog * 0.72);
            c.font = `600 ${Math.max(8, Math.round(10 * top.zScale * uScale))}px Inter, sans-serif`;
            c.textAlign = 'center';
            c.textBaseline = 'bottom';
            drawText(c, String(measures[mi]?.bar || (mi + 1)), top.x, top.y - 6 * top.zScale);
          }
          c.restore();
        };
        drawVLine(ms, true, true);
        if (step > 0) {
          for (let b = ms + step; b < me - 0.01; b += step) {
            const isMainBeat = Math.abs(b - Math.round(b)) < 0.02;
            drawVLine(b, false, isMainBeat);
          }
        }
      }
    }

    // Active lane vibration intensities
    const laneHit = new Array(laneInfo.count).fill(0);
    const laneHitColor = new Array(laneInfo.count).fill(pal.accent || '#0071E3');
    const laneHitSeed = new Array(laneInfo.count).fill(0);
    for (const n of notes) {
      const dt = n.beat - curBeat;
      if (dt <= 0.06 && dt >= -Math.min(0.45, Math.max(0.22, n.dur * 0.8))) {
        const intensity = dt <= 0 ? Math.exp(dt * 6.5) : 1 - dt / 0.06;
        if (intensity > laneHit[n.laneIdx]) {
          laneHit[n.laneIdx] = intensity;
          laneHitColor[n.laneIdx] = cfg.brush?.hit || mapNoteColor(n.laneIdx, n, cfg, isDarkSurface, pal.accent);
          laneHitSeed[n.laneIdx] = n.seed;
        }
      }
    }

    // String rails
    for (let i = 0; i < laneInfo.count; i++) {
      const lf = laneInfo.count > 1 ? i / (laneInfo.count - 1) : 0.5;
      const p0 = projectSide(lf, 0);
      const p1 = projectSide(lf, cfg.lookaheadBeats);
      if (!p0 || !p1) continue;
      const col = cfg.brush?.line || mapNoteColor(i, { voiceIdx: 0 }, cfg, isDarkSurface, pal.accent);
      const vib = cfg.hitFx.vibrate && !_reducedMotionMQ.matches ? laneHit[i] : 0;
      c.save();
      const lg = c.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
      lg.addColorStop(0, vib > 0.1 ? col : rgba(cfg.brush?.line || (isDarkSurface ? '#CBD5E1' : '#475569'), 0.62));
      lg.addColorStop(1, rgba(cfg.brush?.line || (isDarkSurface ? '#CBD5E1' : '#475569'), Math.max(0.06, 0.35 * (1 - cfg.farFog))));
      c.strokeStyle = lg;
      c.lineWidth = Math.max(1, laneInfo.lanes[i].gauge * (1.0 + vib * 0.8));
      c.beginPath();
      c.moveTo(p0.x - 10 * uScale, p0.y);
      if (vib > 0.06) {
        const amp = vib * 3.5 * Math.sin(curBeat * 48 + i * 2.1);
        c.quadraticCurveTo((p0.x + p1.x) * 0.35, (p0.y * 0.65 + p1.y * 0.35) + amp, p1.x, p1.y);
      } else {
        c.lineTo(p1.x, p1.y);
      }
      c.stroke();
      cfg.brush?.stroke(c,p0.x,p0.y,p1.x,p1.y,i);
      c.restore();

      // String head labels on left of hit bar
      if (cfg.stringLabelMode !== 'off') {
        const lane = laneInfo.lanes[i];
        const lbl = cfg.stringLabelMode === 'num' ? lane.num : (cfg.stringLabelMode === 'note' ? lane.note : `${lane.num} ${lane.note}`);
        c.save();
        c.fillStyle = cfg.brush?.line || (isDarkSurface ? '#E2E8F0' : '#1E293B');
        c.font = `700 ${Math.max(9, Math.round(11 * uScale))}px Inter, "OpenScoreFlow CJK", sans-serif`;
        c.textAlign = 'right';
        c.textBaseline = 'middle';
        drawText(c, lbl, hitX - 18 * uScale, p0.y);
        c.restore();
      }
    }

    // Left vertical judgment bar
    c.save();
    c.strokeStyle = pal.accent || '#0071E3';
    c.lineWidth = Math.max(2.2, 3.0 * uScale);
    c.beginPath();
    c.moveTo(hitX, midY - nearH * 0.56);
    c.lineTo(hitX, midY + nearH * 0.56);
    c.stroke();
    c.restore();

    // Sustain tails & notes (back-to-front)
    const sorted = notes.slice().sort((a, b) => b.beat - a.beat);
    const laneGap = nearH / Math.max(1, laneInfo.count - 1 || 1);
    for (const n of sorted) {
      const lf = laneInfo.count > 1 ? n.laneIdx / (laneInfo.count - 1) : 0.5;
      const dt = n.beat - curBeat;
      const isHit = Math.abs(dt) < 0.11;
      const col = cfg.brush ? (isHit ? cfg.brush.hit : cfg.brush.note) : mapNoteColor(n.laneIdx, n, cfg, isDarkSurface, pal.accent);
      if (cfg.showSustain && n.dur > 0.35) {
        const tailEnd = Math.min(curBeat + cfg.lookaheadBeats, n.beat + n.dur * 0.92);
        const tailStart = Math.max(curBeat, n.beat);
        if (tailEnd > tailStart + 0.05) {
          const ps = projectSide(lf, tailStart - curBeat);
          const pe = projectSide(lf, tailEnd - curBeat);
          if (ps && pe) {
            const fog = computeFogAlpha(ps.raw, cfg.farFog);
            c.save();
            c.strokeStyle = rgba(col, 0.55 * fog);
            c.lineWidth = Math.max(2.5, Math.min(10, laneGap * 0.28) * ps.zScale * cfg.noteSize);
            c.lineCap = 'round';
            c.beginPath();
            c.moveTo(ps.x, ps.y);
            if (cfg.showBend && n.bendKind) {
              const bOff = (n.bendKind === 'full' ? -10 : -6) * ps.zScale;
              c.quadraticCurveTo((ps.x + pe.x) * 0.5, (ps.y + pe.y) * 0.5 + bOff, pe.x, pe.y);
            } else {
              c.lineTo(pe.x, pe.y);
            }
            c.stroke();
            c.restore();
          }
        }
      }
      const pt = projectSide(lf, dt);
      if (!pt) continue;
      const fog = dt < 0 ? Math.max(0, 1 + dt * 5) : computeFogAlpha(pt.raw, cfg.farFog);
      if (fog <= 0.02) continue;
      const bounce = isHit && cfg.hitFx.bounce && !_reducedMotionMQ.matches ? (1 + (1 - Math.abs(dt) / 0.11) * 0.22) : 1;
      const rh = Math.max(4.5, Math.min(15, laneGap * 0.39) * pt.zScale * cfg.noteSize * bounce);
      const room = .46 * n.gapBeats * spanX / cfg.lookaheadBeats;
      const rw = Math.max(4, Math.min(rh * 1.25, room));
      c.save();
      c.globalAlpha *= fog;
      drawNoteShape(c, pt.x, pt.y, rw, rh, cfg.noteShape, col, isHit && cfg.hitFx.flash, n.isGhost, cfg.showHarmonic && n.isHarmonic, isDarkSurface, cfg.brush);
      if (n.label && rh >= 6.5 && rw >= 5) {
        c.fillStyle = cfg.brush ? cfg.brush.contrast(col) : noteInk(col, isHit && cfg.hitFx.flash);
        c.font = `700 ${Math.max(8, Math.round(Math.min(rh * 1.08, rw * (n.label.length > 1 ? 1.15 : 1.65))))}px Inter, sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        drawText(c, n.label, pt.x, pt.y + 0.5);
      }
      if ((cfg.showHammerPull && (n.isHammer || n.isPull)) || (cfg.showSlide && n.isSlide) || (cfg.showBend && n.bendKind)) {
        const badge = n.isHammer ? 'H' : (n.isPull ? 'P' : (n.isSlide ? '/' : (n.bendKind === 'full' ? 'B' : '½')));
        c.fillStyle = cfg.brush?.line || (isDarkSurface ? '#FDE047' : '#B45309');
        c.font = `800 ${Math.max(7, Math.round(rh * 0.72))}px Inter, sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'bottom';
        drawText(c, badge, pt.x, pt.y - rh - 1.5);
      }
      c.restore();
    }

    // Hit rings / sparks
    for (let i = 0; i < laneInfo.count; i++) {
      const hi = laneHit[i];
      if (hi <= 0.04) continue;
      const lf = laneInfo.count > 1 ? i / (laneInfo.count - 1) : 0.5;
      const p0 = projectSide(lf, 0);
      if (!p0) continue;
      const rBase = Math.max(8, Math.min(18, laneGap * 0.44));
      if (cfg.hitFx.ring) {
        c.save();
        c.strokeStyle = rgba(laneHitColor[i], hi * 0.85);
        c.lineWidth = 2.2 * hi + 0.8;
        c.beginPath();
        c.arc(p0.x, p0.y, rBase * (0.9 + (1 - hi) * 0.9), 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
      if (cfg.hitFx.spark && !_reducedMotionMQ.matches) {
        drawHitSparks(c, p0.x, p0.y, laneHitColor[i], hi, rBase, laneHitSeed[i], cfg.brush);
      }
    }
  }

  function drawGuitarGame3DStage(c, score, barIdx, beatInBar, timeSec, x, y, w, h, pal = {}, uScale = 1, opts = {}) {
    if (!c || !score || w < 40 || h < 40) return;
    const cfg = cameraConfig(ensureScoreGame3DConfig(score));
    if (pal.brush) {
      cfg.brush = pal.brush;
      cfg.plateStyle = 'transparent';
    }
    const starts = collectMeasureOffsets(score);
    const safeBarIdx = Math.max(0, Math.min((score.measures?.length || 1) - 1, Math.floor(barIdx || 0)));
    const curBeat = (starts[safeBarIdx] || 0) + Math.max(0, Number(beatInBar) || 0);
    const laneInfo = resolveInstrumentLanes(score, cfg);
    const isDarkSurface = cfg.plateStyle === 'dark' || Boolean(opts.isDarkBg) || (pal.ink && String(pal.ink).toUpperCase() === '#FFFFFF');

    // Subtle downbeat micro-shake (disabled if prefers-reduced-motion)
    const beatIdx = Math.max(0, Math.floor(beatInBar || 0));
    const beatFrac = Math.max(0, (beatInBar || 0) - beatIdx);
    const downbeatPulse = beatIdx === 0 ? Math.exp(-beatFrac * 12) : 0;
    const shakeAmt = (!_reducedMotionMQ.matches && cfg.downbeatShake > 0.01 && downbeatPulse > 0.04)
      ? downbeatPulse * cfg.downbeatShake * 3.8 * uScale
      : 0;
    const shakeY = shakeAmt * Math.sin(curBeat * 34);

    const notes = collectWindowNotes(score, starts, curBeat, cfg.lookaheadBeats, laneInfo, cfg);

    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    if (opts.opacity != null) c.globalAlpha *= Math.max(0.1, Math.min(1, Number(opts.opacity)));
    if (shakeY) c.translate(0, shakeY);

    if (cfg.mode === 'side_ribbon_3d') {
      drawSideRibbon3D(c, x, y, w, h, score, cfg, laneInfo, starts, notes, curBeat, isDarkSurface, pal, uScale);
      c.restore();
      return;
    }

    const isCurved = !cfg.flat && cfg.mode === 'curved_tunnel';
    const isNeck = cfg.mode === 'rocksmith_neck' && laneInfo.kind === 'string';
    const horizonY = y + h * Math.max(0.06, Math.min(0.42, 0.14 + cfg.vpY * 0.55));
    const hitY = y + h * (cfg.hitLinePct / 100);
    const spanY = hitY - horizonY;
    const bottomW = w * cfg.trackWidth / 1.08;
    const topW = bottomW / (1 + cfg.perspective);
    const bottomCx = x + w * .5 + (w - bottomW * 1.08) * cfg.vpX;
    const topCx = x + w * .5 + (w - topW * 1.08) * cfg.vpX;
    const curveStrength = isCurved ? (cfg.curvature / 100) * Math.min(w, h) * .16 * Math.min(1, cfg.tilt * 2) : 0;

    const project = (normX, dt) => {
      // normX in [-1, 1] across track width
      const dp = mapDepthProgress(dt, cfg);
      if (!dp) return null;
      const u = dp.u;
      const cx = bottomCx * (1 - u) + topCx * u;
      const halfW = (bottomW * (1 - u) + topW * u) * 0.5;
      let px = cx + normX * halfW;
      let py = hitY - u * spanY;
      if (isCurved && Math.abs(curveStrength) > 0.2) {
        const arch = (1 - normX * normX) * curveStrength * (1 - u * 0.55);
        py += arch * 0.65;
        // Slight radial spread toward viewer on concave mode
        px += normX * (normX * normX) * curveStrength * 0.14 * (1 - u);
      }
      return { x: px, y: py, zScale: dp.zScale, u, raw: dp.raw, halfW, cx };
    };

    // 1. Track surface plate
    if (cfg.plateStyle !== 'transparent' && cfg.plateOpacity > 0.01) {
      c.save();
      const steps = isCurved ? 14 : 2;
      c.beginPath();
      for (let i = 0; i <= steps; i++) {
        const nx = -1.08 + (i / steps) * 2.16;
        const p = project(nx, -0.06);
        if (i === 0) c.moveTo(p.x, p.y);
        else c.lineTo(p.x, p.y);
      }
      for (let i = steps; i >= 0; i--) {
        const nx = -1.08 + (i / steps) * 2.16;
        const p = project(nx, cfg.lookaheadBeats);
        c.lineTo(p.x, p.y);
      }
      c.closePath();
      const bgGrad = c.createLinearGradient(0, hitY + 20, 0, horizonY);
      const plateHex = cfg.plateStyle === 'dark' ? '#0B101A' : (isDarkSurface ? '#141B29' : '#F1F5F9');
      bgGrad.addColorStop(0, rgba(plateHex, cfg.plateOpacity * 0.94));
      bgGrad.addColorStop(0.68, rgba(plateHex, cfg.plateOpacity * 0.68));
      bgGrad.addColorStop(1, rgba(plateHex, cfg.plateOpacity * Math.max(0.02, 1 - cfg.farFog * 0.92)));
      c.fillStyle = bgGrad;
      c.fill();
      c.strokeStyle = isDarkSurface ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)';
      c.lineWidth = 1.2;
      c.stroke();
      c.restore();
    }

    // 2. Rocksmith 3D Fretboard Window (columns = frets, horizontal depth = time, colored rails = strings)
    let baseFret = 1;
    let fretSpan = cfg.neckSpan || 6;
    if (isNeck) {
      baseFret = computeSmoothBaseFret(notes, curBeat, cfg);
      const inlays = new Set([3, 5, 7, 9, 12, 15, 17, 19, 21, 24]);
      for (let fi = 0; fi <= fretSpan; fi++) {
        const nx = -1 + (fi / fretSpan) * 2;
        const pNear = project(nx, -0.05);
        const pFar = project(nx, cfg.lookaheadBeats);
        if (!pNear || !pFar) continue;
        const isNut = baseFret === 1 && fi === 0;
        c.save();
        const fg = c.createLinearGradient(pNear.x, pNear.y, pFar.x, pFar.y);
        fg.addColorStop(0, isNut ? cfg.brush?.line || (isDarkSurface ? '#F8FAFC' : '#0F172A') : rgba(cfg.brush?.line || (isDarkSurface ? '#CBD5E1' : '#475569'), 0.42));
        fg.addColorStop(1, rgba(cfg.brush?.line || (isDarkSurface ? '#CBD5E1' : '#475569'), 0.05));
        c.strokeStyle = fg;
        c.lineWidth = isNut ? 3.2 : 1.25;
        c.beginPath();
        c.moveTo(pNear.x, pNear.y);
        c.lineTo(pFar.x, pFar.y);
        c.stroke();
        cfg.brush?.stroke(c,pNear.x,pNear.y,pFar.x,pFar.y,fi);
        c.restore();
        if (fi < fretSpan) {
          const realFret = baseFret + fi;
          const midNx = -1 + ((fi + 0.5) / fretSpan) * 2;
          const pLbl = project(midNx, -0.09);
          if (pLbl) {
            c.save();
            c.fillStyle = cfg.brush ? (inlays.has(realFret) ? cfg.brush.hit : cfg.brush.line) : inlays.has(realFret) ? (pal.accent || '#0071E3') : (isDarkSurface ? 'rgba(226,232,240,0.72)' : 'rgba(51,65,85,0.72)');
            c.font = `700 ${Math.max(9, Math.round(11 * uScale))}px Inter, sans-serif`;
            c.textAlign = 'center';
            c.textBaseline = 'top';
            drawText(c, `${realFret}品`, pLbl.x, Math.min(y + h - 14, hitY + 12 * uScale));
            c.restore();
          }
          if (inlays.has(realFret)) {
            const pDot = project(midNx, cfg.lookaheadBeats * 0.28);
            if (pDot) {
              c.save();
              c.fillStyle = cfg.brush ? rgba(cfg.brush.line,.17) : isDarkSurface ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.09)';
              c.beginPath();
              c.ellipse(pDot.x, pDot.y, 7 * pDot.zScale, 3.5 * pDot.zScale, 0, 0, Math.PI * 2);
              c.fill();
              c.restore();
            }
          }
        }
      }
    }

    // 3. Measure & subdivision grid lines across depth
    if (cfg.gridSubdiv !== 'off' && cfg.gridOpacity > 0.01) {
      const step = computeGridSubdivStep(cfg.gridSubdiv);
      const measures = score?.measures || [];
      const segs = isCurved ? 14 : 2;
      const drawBeatRail = (b, isBar, isMainBeat, barNumText) => {
        const dt = b - curBeat;
        if (dt < -0.04 || dt > cfg.lookaheadBeats) return;
        const probe = project(0, dt);
        if (!probe) return;
        const fog = computeFogAlpha(probe.raw, cfg.farFog);
        if (fog <= 0.02) return;
        const alpha = cfg.gridOpacity * fog * (isBar ? 0.95 : isMainBeat ? 0.52 : 0.25);
        c.save();
        c.strokeStyle = cfg.brush ? rgba(cfg.brush.line,alpha) : isDarkSurface ? `rgba(255,255,255,${alpha.toFixed(3)})` : `rgba(15,23,42,${alpha.toFixed(3)})`;
        c.lineWidth = Math.max(0.7, (isBar ? 2.2 : isMainBeat ? 1.25 : 0.8) * probe.zScale);
        c.beginPath();
        let firstPt = null;
        for (let si = 0; si <= segs; si++) {
          const nx = -1.04 + (si / segs) * 2.08;
          const pt = project(nx, dt);
          if (!pt) continue;
          if (!firstPt) { firstPt = pt; c.moveTo(pt.x, pt.y); }
          else c.lineTo(pt.x, pt.y);
        }
        c.stroke();
        if (isBar && firstPt && fog > 0.20) {
          c.fillStyle = cfg.brush ? rgba(cfg.brush.line, fog*.85) : isDarkSurface ? rgba('#E2E8F0', fog * 0.78) : rgba('#334155', fog * 0.78);
          c.font = `700 ${Math.max(8, Math.round(10.5 * probe.zScale * uScale))}px Inter, sans-serif`;
          c.textAlign = 'right';
          c.textBaseline = 'middle';
          drawText(c, barNumText, firstPt.x - 6 * probe.zScale, firstPt.y);
        }
        c.restore();
      };
      for (let mi = 0; mi < measures.length; mi++) {
        const ms = starts[mi];
        const me = starts[mi + 1];
        if (me < curBeat) continue;
        if (ms > curBeat + cfg.lookaheadBeats) break;
        drawBeatRail(ms, true, true, `M${measures[mi]?.bar || (mi + 1)}`);
        if (step > 0) {
          for (let b = ms + step; b < me - 0.01; b += step) {
            drawBeatRail(b, false, Math.abs(b - Math.round(b)) < 0.02, '');
          }
        }
      }
    }

    // Compute active hit intensities per lane
    const laneHit = new Array(laneInfo.count).fill(0);
    const laneHitColor = new Array(laneInfo.count).fill(pal.accent || '#0071E3');
    const laneHitSeed = new Array(laneInfo.count).fill(0);
    const laneHitNx = new Array(laneInfo.count).fill(0);
    for (let i = 0; i < laneInfo.count; i++) {
      laneHitNx[i] = laneInfo.count > 1 ? (-0.86 + (i / (laneInfo.count - 1)) * 1.72) : 0;
    }
    for (const n of notes) {
      const dt = n.beat - curBeat;
      if (dt <= 0.07 && dt >= -Math.min(0.45, Math.max(0.22, n.dur * 0.75))) {
        const inten = dt <= 0 ? Math.exp(dt * 6.4) : 1 - dt / 0.07;
        if (inten > laneHit[n.laneIdx]) {
          laneHit[n.laneIdx] = inten;
          laneHitColor[n.laneIdx] = cfg.brush?.hit || mapNoteColor(n.laneIdx, n, cfg, isDarkSurface, pal.accent);
          laneHitSeed[n.laneIdx] = n.seed;
          if (isNeck && n.fret > 0) {
            const rel = Math.max(0, Math.min(fretSpan - 1, n.fret - baseFret));
            laneHitNx[n.laneIdx] = -1 + ((rel + 0.5) / fretSpan) * 2;
          }
        }
      }
    }

    // 4. Longitudinal string / lane rails (highway_3d & curved_tunnel)
    if (!isNeck) {
      for (let i = 0; i < laneInfo.count; i++) {
        const nx = laneInfo.count > 1 ? (-0.86 + (i / (laneInfo.count - 1)) * 1.72) : 0;
        const pNear = project(nx, -0.05);
        const pFar = project(nx, cfg.lookaheadBeats);
        if (!pNear || !pFar) continue;
        const col = cfg.brush?.line || mapNoteColor(i, { voiceIdx: 0 }, cfg, isDarkSurface, pal.accent);
        const vib = cfg.hitFx.vibrate && !_reducedMotionMQ.matches ? laneHit[i] : 0;
        c.save();
        const sg = c.createLinearGradient(pNear.x, pNear.y, pFar.x, pFar.y);
        sg.addColorStop(0, vib > 0.08 ? col : rgba(col, isDarkSurface ? 0.58 : 0.52));
        sg.addColorStop(0.75, rgba(cfg.brush?.line || (isDarkSurface ? '#CBD5E1' : '#64748B'), 0.36));
        sg.addColorStop(1, rgba(cfg.brush?.line || (isDarkSurface ? '#CBD5E1' : '#64748B'), Math.max(0.03, 0.25 * (1 - cfg.farFog))));
        c.strokeStyle = sg;
        c.lineWidth = Math.max(1.1, laneInfo.lanes[i].gauge * (1.1 + vib * 0.95));
        c.beginPath();
        c.moveTo(pNear.x, pNear.y);
        if (vib > 0.06) {
          const amp = vib * 4.5 * Math.sin(curBeat * 48 + i * 1.9);
          c.quadraticCurveTo((pNear.x * 0.65 + pFar.x * 0.35) + amp, pNear.y * 0.65 + pFar.y * 0.35, pFar.x, pFar.y);
        } else {
          c.lineTo(pFar.x, pFar.y);
        }
        c.stroke();
        cfg.brush?.stroke(c,pNear.x,pNear.y,pFar.x,pFar.y,i);
        c.restore();
      }
    } else {
      // Rocksmith horizontal color-coded mini string gauge at the hit zone
      const neckBandH = Math.min(48 * uScale, h * 0.14);
      for (let i = 0; i < laneInfo.count; i++) {
        const sy = hitY - neckBandH * 0.45 + (i / Math.max(1, laneInfo.count - 1)) * neckBandH * 0.9;
        const pL = project(-1.02, 0);
        const pR = project(1.02, 0);
        const col = cfg.brush?.line || mapNoteColor(i, { voiceIdx: 0 }, cfg, isDarkSurface, pal.accent);
        const vib = cfg.hitFx.vibrate && !_reducedMotionMQ.matches ? laneHit[i] : 0;
        c.save();
        c.strokeStyle = vib > 0.08 ? cfg.brush?.hit || '#FFFFFF' : rgba(col, 0.78);
        c.lineWidth = Math.max(1.1, laneInfo.lanes[i].gauge * (0.95 + vib * 0.9));
        c.beginPath();
        c.moveTo(pL.x, sy);
        c.lineTo(pR.x, sy);
        c.stroke();
        cfg.brush?.stroke(c,pL.x,sy,pR.x,sy,i);
        if (cfg.stringLabelMode !== 'off') {
          const lane = laneInfo.lanes[i];
          const lbl = cfg.stringLabelMode === 'num' ? lane.num : (cfg.stringLabelMode === 'note' ? lane.note : `${lane.num}${lane.note}`);
          c.fillStyle = col;
          c.font = `700 ${Math.max(8, Math.round(9.5 * uScale))}px Inter, "OpenScoreFlow CJK", sans-serif`;
          c.textAlign = 'right';
          c.textBaseline = 'middle';
          drawText(c, lbl, pL.x - 6, sy);
        }
        c.restore();
      }
    }

    // 5. Strike / Judgment line
    c.save();
    const jSegs = isCurved ? 14 : 2;
    c.strokeStyle = rgba(pal.accent || '#0071E3', 0.88);
    c.lineWidth = Math.max(2.2, 3.0 * uScale);
    c.beginPath();
    for (let si = 0; si <= jSegs; si++) {
      const nx = -1.04 + (si / jSegs) * 2.08;
      const pt = project(nx, 0);
      if (si === 0) c.moveTo(pt.x, pt.y);
      else c.lineTo(pt.x, pt.y);
    }
    c.stroke();
    // Strike receptors on highway/curved modes
    if (!isNeck) {
      const baseLaneW = bottomW / Math.max(4, laneInfo.count);
      for (let i = 0; i < laneInfo.count; i++) {
        const nx = laneInfo.count > 1 ? (-0.86 + (i / (laneInfo.count - 1)) * 1.72) : 0;
        const p0 = project(nx, 0);
        if (!p0) continue;
        const col = cfg.brush?.line || mapNoteColor(i, { voiceIdx: 0 }, cfg, isDarkSurface, pal.accent);
        const hi = laneHit[i];
        const rw = Math.max(10, Math.min(28, baseLaneW * 0.34));
        const rh = Math.max(4.5, rw * 0.42);
        c.fillStyle = cfg.brush ? rgba(cfg.brush.hit,hi > .08 ? .78 : .08) : hi > 0.08 ? rgba(col, 0.42 + hi * 0.48) : (isDarkSurface ? 'rgba(15,23,42,0.72)' : 'rgba(255,255,255,0.82)');
        c.strokeStyle = hi > 0.08 ? cfg.brush?.hit || '#FFFFFF' : rgba(col, 0.82);
        c.lineWidth = hi > 0.08 ? 2.2 : 1.5;
        c.beginPath();
        c.ellipse(p0.x, p0.y, rw, rh, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();

        if (cfg.stringLabelMode !== 'off') {
          const lane = laneInfo.lanes[i];
          const lbl = cfg.stringLabelMode === 'num' ? lane.num : (cfg.stringLabelMode === 'note' ? lane.note : `${lane.num}·${lane.note}`);
          c.fillStyle = cfg.brush?.line || (isDarkSurface ? '#E2E8F0' : '#1E293B');
          c.font = `700 ${Math.max(9, Math.round(11 * uScale))}px Inter, "OpenScoreFlow CJK", sans-serif`;
          c.textAlign = 'center';
          c.textBaseline = 'top';
          drawText(c, lbl, p0.x, Math.min(y + h - 14, p0.y + rh + 7 * uScale));
        }
      }
    }
    c.restore();

    // 6. Sustain ribbons + slides + notes (far-to-near painter order)
    const sorted = notes.slice().sort((a, b) => b.beat - a.beat);
    const baseLaneW = bottomW / Math.max(4, isNeck ? fretSpan : laneInfo.count);
    const noteNormX = (n) => {
      if (isNeck) {
        if (n.fret === 0) return 0;
        const rel = Math.max(-0.2, Math.min(fretSpan - 0.8, n.fret - baseFret));
        return -1 + ((rel + 0.5) / fretSpan) * 2;
      }
      return laneInfo.count > 1 ? (-0.86 + (n.laneIdx / (laneInfo.count - 1)) * 1.72) : 0;
    };

    for (const n of sorted) {
      const dt = n.beat - curBeat;
      const nx = noteNormX(n);
      const isHit = Math.abs(dt) < 0.11;
      const col = cfg.brush ? (isHit ? cfg.brush.hit : cfg.brush.note) : mapNoteColor(n.laneIdx, n, cfg, isDarkSurface, pal.accent);

      // Sustain & slide tail
      if (cfg.showSustain && n.dur > 0.32) {
        const startB = Math.max(curBeat, n.beat);
        const endB = Math.min(curBeat + cfg.lookaheadBeats, n.beat + n.dur * 0.92);
        if (endB > startB + 0.04) {
          const ps = project(nx, startB - curBeat);
          const endNx = (cfg.showSlide && isNeck && n.slideToFret != null && n.slideToFret > 0)
            ? (-1 + ((Math.max(0, Math.min(fretSpan - 1, n.slideToFret - baseFret)) + 0.5) / fretSpan) * 2)
            : nx;
          const pe = project(endNx, endB - curBeat);
          if (ps && pe) {
            const fogS = computeFogAlpha(ps.raw, cfg.farFog);
            const fogE = computeFogAlpha(pe.raw, cfg.farFog);
            const ws = Math.max(2.5, Math.min(11, baseLaneW * 0.16) * ps.zScale * cfg.noteSize);
            const we = Math.max(1.2, Math.min(9, baseLaneW * 0.14) * pe.zScale * cfg.noteSize);
            c.save();
            const tg = c.createLinearGradient(ps.x, ps.y, pe.x, pe.y);
            tg.addColorStop(0, rgba(col, 0.72 * fogS));
            tg.addColorStop(1, rgba(col, 0.24 * fogE));
            c.fillStyle = tg;
            if (cfg.showBend && n.bendKind) {
              const bShift = (n.bendKind === 'full' ? 14 : 8) * ps.zScale;
              c.strokeStyle = rgba(col, 0.76 * fogS);
              c.lineWidth = ws * 1.4;
              c.lineCap = 'round';
              c.beginPath();
              c.moveTo(ps.x, ps.y);
              c.quadraticCurveTo((ps.x + pe.x) * 0.5 + bShift, (ps.y + pe.y) * 0.5, pe.x, pe.y);
              c.stroke();
            } else {
              c.beginPath();
              c.moveTo(ps.x - ws, ps.y);
              c.lineTo(ps.x + ws, ps.y);
              c.lineTo(pe.x + we, pe.y);
              c.lineTo(pe.x - we, pe.y);
              c.closePath();
              c.fill();
            }
            c.restore();
          }
        }
      }

      const pt = project(nx, dt);
      if (!pt) continue;
      const fog = dt < 0 ? Math.max(0, 1 + dt * 5) : computeFogAlpha(pt.raw, cfg.farFog);
      if (fog <= 0.02) continue;
      const bounce = isHit && cfg.hitFx.bounce && !_reducedMotionMQ.matches ? (1 + (1 - Math.abs(dt) / 0.11) * 0.24) : 1;
      const isOpenNeckBar = isNeck && n.fret === 0 && !n.isDead;
      const rw = isOpenNeckBar
        ? Math.max(24, pt.halfW * 0.94)
        : Math.max(7, Math.min(34, baseLaneW * 0.38) * pt.zScale * cfg.noteSize * bounce);
      const rh = isOpenNeckBar
        ? Math.max(3.5, 6.5 * pt.zScale * cfg.noteSize * bounce)
        : Math.max(4.5, Math.min(18 * pt.zScale * cfg.noteSize * bounce,
            baseLaneW * .21 * pt.zScale * cfg.noteSize * bounce, .46 * n.gapBeats * spanY / cfg.lookaheadBeats));
      const drawY = isNeck
        ? pt.y + ((n.laneIdx / Math.max(1, laneInfo.count - 1)) - 0.5) * Math.min(24, h * 0.07) * pt.zScale
        : pt.y;

      c.save();
      c.globalAlpha *= fog;
      drawNoteShape(c, pt.x, drawY, rw, rh, isOpenNeckBar ? 'flat' : cfg.noteShape, col, isHit && cfg.hitFx.flash, n.isGhost, cfg.showHarmonic && n.isHarmonic, isDarkSurface, cfg.brush);
      if (n.label && rh >= 5.2 && !isOpenNeckBar) {
        c.fillStyle = cfg.brush ? cfg.brush.contrast(col) : noteInk(col, isHit && cfg.hitFx.flash);
        c.font = `700 ${Math.max(8, Math.round(rh * 1.15))}px Inter, sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        drawText(c, n.label, pt.x, drawY + 0.5);
      } else if (isOpenNeckBar && cfg.noteLabel !== 'off') {
        c.fillStyle = cfg.brush ? cfg.brush.contrast(col) : noteInk(col, isHit && cfg.hitFx.flash);
        c.font = `700 ${Math.max(8, Math.round(9.5 * pt.zScale))}px Inter, "OpenScoreFlow CJK", sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        drawText(c, `${laneInfo.lanes[n.laneIdx].num} 空弦 0`, pt.x, drawY);
      }

      // Technique micro-badge (H / P / / / B / Tie)
      let techBadge = '';
      if (cfg.showHammerPull && n.isHammer) techBadge = 'H';
      else if (cfg.showHammerPull && n.isPull) techBadge = 'P';
      else if (cfg.showSlide && n.isSlide) techBadge = n.slideToFret != null && n.slideToFret < n.fret ? '\\' : '/';
      else if (cfg.showBend && n.bendKind) techBadge = n.bendKind === 'full' ? 'B' : '1/2';
      else if (cfg.showTie && n.isTie) techBadge = 'T';
      if (techBadge && pt.zScale > 0.34) {
        c.fillStyle = cfg.brush?.line || (isDarkSurface ? '#FDE047' : '#B45309');
        c.font = `800 ${Math.max(8, Math.round(10 * pt.zScale * uScale))}px Inter, sans-serif`;
        c.textAlign = 'center';
        c.textBaseline = 'bottom';
        drawText(c, techBadge, pt.x, drawY - rh - 2 * pt.zScale);
      }
      c.restore();
    }

    // 7. Hit feedback rings & sparks at judgment zone
    for (let i = 0; i < laneInfo.count; i++) {
      const hi = laneHit[i];
      if (hi <= 0.04) continue;
      const p0 = project(laneHitNx[i], 0);
      if (!p0) continue;
      const rBase = Math.max(12, Math.min(30, baseLaneW * 0.40));
      if (cfg.hitFx.ring) {
        c.save();
        c.strokeStyle = rgba(laneHitColor[i], hi * 0.88);
        c.lineWidth = Math.max(1.2, 2.8 * hi);
        c.beginPath();
        const expand = 0.9 + (1 - hi) * 1.15;
        c.ellipse(p0.x, p0.y, rBase * expand, rBase * 0.44 * expand, 0, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
      if (cfg.hitFx.flash) {
        c.save();
        const rg = c.createRadialGradient(p0.x, p0.y, 1, p0.x, p0.y, rBase * 1.35);
        rg.addColorStop(0, rgba(cfg.brush?.hit || '#FFFFFF', hi * 0.52));
        rg.addColorStop(0.45, rgba(laneHitColor[i], hi * 0.28));
        rg.addColorStop(1, rgba(laneHitColor[i], 0));
        c.fillStyle = rg;
        c.beginPath();
        c.arc(p0.x, p0.y, rBase * 1.35, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      if (cfg.hitFx.spark && !_reducedMotionMQ.matches) {
        drawHitSparks(c, p0.x, p0.y, laneHitColor[i], hi, rBase * 0.85, laneHitSeed[i], cfg.brush);
      }
    }

    // Compact window indicator pill for Rocksmith 3D neck mode
    if (isNeck) {
      c.save();
      const tagW = 92 * uScale;
      const tagH = 20 * uScale;
      const tx = x + 10 * uScale;
      const ty = y + 8 * uScale;
      c.fillStyle = cfg.brush ? 'transparent' : isDarkSurface ? 'rgba(15,23,42,0.72)' : 'rgba(255,255,255,0.86)';
      c.strokeStyle = cfg.brush ? rgba(cfg.brush.line,.28) : isDarkSurface ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.14)';
      c.lineWidth = 1;
      c.beginPath();
      if (c.roundRect) c.roundRect(tx, ty, tagW, tagH, 999);
      else c.rect(tx, ty, tagW, tagH);
      c.fill();
      c.stroke();
      c.fillStyle = cfg.brush?.line || (isDarkSurface ? '#F1F5F9' : '#1E293B');
      c.font = `700 ${Math.max(9, Math.round(10 * uScale))}px Inter, "OpenScoreFlow CJK", sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      drawText(c, `${baseFret}–${baseFret + fretSpan - 1} 品${cfg.neckFollowMode === 'lock' ? ' · 锁' : ''}`, tx + tagW * 0.5, ty + tagH * 0.5);
      c.restore();
    }

    c.restore();
  }

  globalScope.GAME3D_MODES = GAME3D_MODES;
  globalScope.GAME3D_PALETTES = GAME3D_PALETTES;
  globalScope.GAME3D_PRESETS = GAME3D_PRESETS;
  globalScope.defaultGame3DConfig = defaultGame3DConfig;
  globalScope.ensureScoreGame3DConfig = ensureScoreGame3DConfig;
  globalScope.applyGame3DPreset = applyGame3DPreset;
  globalScope.resetScoreGame3DConfig = resetScoreGame3DConfig;
  globalScope.drawGuitarGame3DStage = drawGuitarGame3DStage;
  globalScope.GuitarGame3DEngine = {
    MODES: GAME3D_MODES,
    PALETTES: GAME3D_PALETTES,
    PRESETS: GAME3D_PRESETS,
    defaultConfig: defaultGame3DConfig,
    cameraConfig, mapDepthProgress,
    ensureConfig: ensureScoreGame3DConfig,
    applyPreset: applyGame3DPreset,
    resetConfig: resetScoreGame3DConfig,
    draw: drawGuitarGame3DStage
  };
})(typeof window !== 'undefined' ? window : globalThis);
