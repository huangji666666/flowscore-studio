    // 7. WEB AUDIO SYNTH & METRONOME
    let audioCtx = null;
    let scoreRecordingBus = null;
    let synthScheduleTime = null;
    function ensureAudio() {
     if(synthScheduleTime!==null)return;
     try {
      if (!audioCtx) {
       const Ctx = window.AudioContext || window.webkitAudioContext;
       if (Ctx) audioCtx = new Ctx();
      }
      if (audioCtx && audioCtx.state === 'suspended') {
       const p = audioCtx.resume();
       if (p && typeof p.catch === 'function') p.catch(() => {});
      }
     } catch (_) {}
    }
    function getLiveAudioOut(kind = 'key') {
     if (scoreRecordingBus) return scoreRecordingBus;
     if (typeof MixMasterEngine !== 'undefined' && MixMasterEngine?.LiveMixBus && audioCtx) {
      const sc = typeof getActiveScore === 'function' ? getActiveScore() : null;
      if (kind === 'metro') return MixMasterEngine.LiveMixBus.getMetroInput(audioCtx, sc) || audioCtx.destination;
      if (kind === 'bgm') return MixMasterEngine.LiveMixBus.getBgmInput(audioCtx, sc) || audioCtx.destination;
      return MixMasterEngine.LiveMixBus.getKeyInput(audioCtx, sc) || audioCtx.destination;
     }
     return audioCtx ? audioCtx.destination : null;
    }
    function playMetroTick(beatIdx, scheduledTime = null) {
     const scoreObj = typeof getActiveScore === 'function' ? getActiveScore() : null;
     const mixGains = (typeof BgmRuntime !== 'undefined' && BgmRuntime && scoreObj)
      ? BgmRuntime.getEffectiveMixGains(scoreObj)
      : null;
     const userVol = Number.isFinite(Number(state.metroVolume)) ? Math.max(0, Math.min(1.5, Number(state.metroVolume))) : 0.85;
     const metroGain = (mixGains ? (state.metronomeEnabled ? mixGains.metro : 0) : (state.metronomeEnabled ? 1 : 0)) * (userVol / 0.85);
     if (metroGain <= 0.001 || (state.isExporting && !scoreRecordingBus)) return;
     ensureAudio();
     if (!audioCtx) return;
     const now = scheduledTime ?? synthScheduleTime ?? audioCtx.currentTime;
     const isDown = beatIdx === 0;
     const out = getLiveAudioOut('metro');
     const metroDest = scheduledTime === null ? out : audioCtx.createGain();
     if (scheduledTime !== null) metroDest.connect(out);
     const dot = document.getElementById('metroHeaderDot');
     const flash = dot?.animate?.([{ opacity: 1 }, { opacity: 0.35 }], { duration: 180, delay: Math.max(0, now - audioCtx.currentTime) * 1000 });
     const cancel = scheduledTime === null ? null : () => { metroDest.disconnect(); flash?.cancel(); };
     if (typeof StudioSampler !== 'undefined' && StudioSampler && StudioSampler.playMetronomeSample(audioCtx, metroDest, state.metroTone || 'wood', isDown, now, (isDown ? 0.44 : 0.26) * metroGain)) {
      return cancel;
     }
     const osc = audioCtx.createOscillator();
     const gain = audioCtx.createGain();
     osc.type = state.metroTone === 'wood' ? 'triangle' : 'sine';
     const f = state.metroTone === 'wood' ? (isDown ? 1180 : 800) : (isDown ? 1560 : 1040);
     osc.frequency.setValueAtTime(f, now);
     osc.frequency.exponentialRampToValueAtTime(f * 0.68, now + 0.042);
     gain.gain.setValueAtTime((isDown ? 0.28 : 0.15) * metroGain, now);
     gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
     osc.connect(gain); gain.connect(metroDest);
     osc.start(now); osc.stop(now + 0.055);
     return cancel;
    }
    if (typeof window !== 'undefined') {
     window.previewMetroTick = function previewMetroTick() {
      const prevOn = state.metronomeEnabled;
      state.metronomeEnabled = true;
      playMetroTick(0);
      setTimeout(() => {
       playMetroTick(1);
       state.metronomeEnabled = prevOn;
      }, 280);
     };
    }
    function getSwungBeatOffset(beat, swingRatio) {
     if (!swingRatio) return beat;
     const whole = Math.floor(beat + 1e-4);
     const frac = beat - whole;
     if (Math.abs(frac - 0.5) < 0.08) return whole + 0.5 + swingRatio * 0.5;
     return beat;
    }
    function playDrumKitEvent(ev, velMul = 1.0) {
     ensureAudio();
     if (!audioCtx) return;
     const now = synthScheduleTime ?? audioCtx.currentTime;
     const roles = ev.drumVoices || [];
     const keyDest = getLiveAudioOut('key');
     roles.forEach((role) => {
      if (typeof StudioSampler !== 'undefined' && StudioSampler && StudioSampler.playPercSample(audioCtx, keyDest, role, now, Math.min(1.0, (role === 'kick' ? 0.68 : (role === 'snare' ? 0.56 : 0.44)) * velMul))) {
       return;
      }
      if (role === 'kick') {
       const osc = audioCtx.createOscillator();
       const g = audioCtx.createGain();
       osc.type = 'sine';
       osc.frequency.setValueAtTime(156, now);
       osc.frequency.exponentialRampToValueAtTime(42, now + 0.085);
       g.gain.setValueAtTime(0.46 * velMul, now);
       g.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
       osc.connect(g); g.connect(keyDest);
       osc.start(now); osc.stop(now + 0.21);
      } else if (role === 'snare' || role === 'snare_ghost') {
       const ghostScale = role === 'snare_ghost' ? 0.42 : 1.0;
       const body = audioCtx.createOscillator();
       const bg = audioCtx.createGain();
       body.type = 'triangle';
       body.frequency.setValueAtTime(190, now);
       body.frequency.exponentialRampToValueAtTime(110, now + 0.07);
       bg.gain.setValueAtTime(0.24 * velMul * ghostScale, now);
       bg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
       body.connect(bg); bg.connect(keyDest);
       body.start(now); body.stop(now + 0.12);
       const len = Math.floor(audioCtx.sampleRate * 0.14);
       const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
       const d = buf.getChannelData(0);
       for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
       const src = audioCtx.createBufferSource(); src.buffer = buf;
       const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.9;
       const ng = audioCtx.createGain(); ng.gain.setValueAtTime(0.30 * velMul * ghostScale, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
       src.connect(bp); bp.connect(ng); ng.connect(keyDest); src.start(now);
      } else if (role === 'tom1' || role === 'tom2' || role === 'tom3') {
       const f0 = role === 'tom1' ? 220 : (role === 'tom2' ? 165 : 118);
       const osc = audioCtx.createOscillator();
       const g = audioCtx.createGain();
       osc.type = 'sine';
       osc.frequency.setValueAtTime(f0, now);
       osc.frequency.exponentialRampToValueAtTime(f0 * 0.58, now + 0.16);
       g.gain.setValueAtTime(0.32 * velMul, now);
       g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
       osc.connect(g); g.connect(keyDest);
       osc.start(now); osc.stop(now + 0.23);
      } else {
       const dur = ({crash:.42, ride:.30, splash:.19, china:.35, hihat_open:.26})[role] || .052;
       const len = Math.floor(audioCtx.sampleRate * dur);
       const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
       const d = buf.getChannelData(0);
       for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.30));
       const src = audioCtx.createBufferSource(); src.buffer = buf;
       const hp = audioCtx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = role === 'crash' ? 4200 : 6800;
       const ng = audioCtx.createGain(); ng.gain.setValueAtTime((role === 'crash' ? 0.26 : 0.18) * velMul, now);
       ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
       src.connect(hp); hp.connect(ng); ng.connect(keyDest); src.start(now);
      }
     });
    }
    function playMetronomeWoodblockClick(isAccentBeat1) {
     if (!state.metronomeEnabled || state.isExporting) return;
     try {
      ensureAudio();
      if (!audioCtx) return;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'triangle';
      const f0 = isAccentBeat1 ? 1320 : 880;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f0 * 0.65, now + 0.038);
      g.gain.setValueAtTime(isAccentBeat1 ? 0.28 : 0.17, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(g);
      g.connect(getLiveAudioOut('metro'));
      osc.start(now);
      osc.stop(now + 0.05);
     } catch (_) {}
    }
    function playConcertGrandPianoEvent(ev, score, velMul = 1.0) {
     try {
      ensureAudio();
      if (!audioCtx || !ev.notes) return;
      const now = synthScheduleTime ?? audioCtx.currentTime;
      const tuning = getTuningMidiArray(score);
      const baseBeatSec = getSecPerBeat(score);
      ev.notes.forEach((n, idx) => {
       const durSec = Math.max(0.38, ((typeof n.noteDur === 'number' && n.noteDur > 0) ? n.noteDur : (ev.dur || 0.5)) * baseBeatSec * 1.35);
       if (n.isRest || n.isTiedDest || n.drumRole) return;
       let midi = n.trackId != null && Number.isFinite(n.midi) ? n.midi + harmonicOffset(n) : n.midi;
       if (typeof midi !== 'number') {
        let f = n.fret || 0;
        if (n.isDead && !n.isPluckX) return;
        if (n.isDead && n.isPluckX) f = typeof n.resolvedFret === 'number' ? n.resolvedFret : 0;
        midi = (tuning[(n.str || 1) - 1] || 52) + (score.capo || 0) + f + 12;
       }
       const freq = Math.max(27.5, Math.min(4200, 440 * Math.pow(2, (midi - 69) / 12)));
       const t0 = now + idx * 0.004;
       const isLH = Boolean(n.isLeftHand);
       const noteAmp = (isLH ? 0.11 : 0.15) * velMul * (n.ghost ? .42 : 1);
      const keyDest = getLiveAudioOut('key');
      if (typeof StudioSampler !== 'undefined' && StudioSampler && StudioSampler.playPitchedNote(audioCtx, keyDest, 'piano', midi, t0, durSec, noteAmp * 2.1, { velocity: n.ghost ? 0.4 : 0.85 })) {
       return;
      }
       const osc1 = audioCtx.createOscillator();
       const osc2 = audioCtx.createOscillator();
       const g2 = audioCtx.createGain();
       const flt = audioCtx.createBiquadFilter();
       const outG = audioCtx.createGain();
       osc1.type = 'triangle';
       osc2.type = 'sine';
       osc1.frequency.setValueAtTime(freq, t0);
       osc2.frequency.setValueAtTime(freq * 2, t0);
       g2.gain.value = isLH ? 0.36 : 0.24;
       flt.type = 'lowpass';
       flt.frequency.setValueAtTime(Math.min(6500, freq * 6.5), t0);
       flt.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.6), t0 + durSec * 0.85);
       outG.gain.setValueAtTime(0.001, t0);
       outG.gain.linearRampToValueAtTime(noteAmp, t0 + 0.007);
       outG.gain.exponentialRampToValueAtTime(noteAmp * 0.35, t0 + 0.18);
       outG.gain.exponentialRampToValueAtTime(0.0008, t0 + durSec);
       osc1.connect(flt);
       osc2.connect(g2);
       g2.connect(flt);
       flt.connect(outG);
       outG.connect(keyDest);
       osc1.start(t0);
       osc2.start(t0);
       osc1.stop(t0 + durSec + 0.03);
       osc2.stop(t0 + durSec + 0.03);
      });
     } catch (_) {}
    }
    function playGuitarNotes(ev, score) {
     const _mixSynthMuted = Boolean(!scoreRecordingBus && score?.audioSync?.mix?.synthMuted);
     if (((!state.audioEnabled || _mixSynthMuted) && !scoreRecordingBus) || (state.isExporting && !scoreRecordingBus) || ev.isRestEvent || !ev.notes || !ev.notes.length) return;
     if (score.creationTemplate==='ensemble') {
      const groups=new Map();
      for (const note of ev.notes) {
       const id=note.trackId ?? score.activeTrackId ?? score.tracks[0].id;
       if (!groups.has(id)) groups.set(id,[]);
       groups.get(id).push(note);
      }
      for (const [id,notes] of groups) {
       const track=score.tracks.find(t=>t.id===id);
       if (track) playGuitarNotes({...ev,notes},{...ScoreTracks.view(score,track),creationTemplate:track.instrument});
      }
      return;
     }
     if (typeof filterEventByVoiceSplitMute === 'function') {
      ev = filterEventByVoiceSplitMute(ev, score);
      if (!ev.notes || !ev.notes.length) return;
     }
     const mixGains = (typeof BgmRuntime !== 'undefined' && BgmRuntime && score)
      ? BgmRuntime.getEffectiveMixGains(score)
      : null;
     const synthMixScale = mixGains ? mixGains.synth : 1.0;
     if (synthMixScale <= 0.001) return;
     ensureAudio();
     if (!audioCtx) return;
     const now = synthScheduleTime ?? audioCtx.currentTime;
     const tuning = getTuningMidiArray(score);
     const dynScaleMap = { pp: 0.38, p: 0.58, mp: 0.78, mf: 1.0, f: 1.28, ff: 1.52 };
     const velMul = (dynScaleMap[ev.dyn] || 1.0) * (ev.accent ? 1.28 : 1.0) * synthMixScale;
     if(ev.notes.some(n=>n.drumRole)){
      for(const n of ev.notes.filter(n=>n.drumRole && !n.isTiedDest && !n.isRest)) playDrumKitEvent({drumVoices:[n.drumRole]},velMul*(n.ghost && n.drumRole!=='snare_ghost'?.42:1));
      ev={...ev,notes:ev.notes.filter(n=>!n.drumRole)}; if(!ev.notes.length)return;
     }
     if (!score.creationTemplate && score.tracks?.some(t=>t.instrument==='piano')) {
      const piano=ev.notes.filter(n=>score.tracks.some(t=>t.id===n.trackId && t.instrument==='piano'));
      if (piano.length) {
       playConcertGrandPianoEvent({...ev,notes:piano},score,velMul);
       if (piano.length===ev.notes.length) return;
       ev={...ev,notes:ev.notes.filter(n=>!piano.includes(n))};
      }
     }
     if (score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit') {
      try { playDrumKitEvent(ev, velMul); } catch (_) {}
      return;
     }
     const visModeNow = state.cameraMode === 'standing' ? resolveActiveStandingVisualizerKind(score) : '';
     if (score.creationTemplate === 'piano' || score.instrument === 'piano' || score.notationKind === 'jianpu_grand' || score.notationKind === 'jianpu' || visModeNow === 'piano_waterfall' || visModeNow === 'piano_imprint') {
      playConcertGrandPianoEvent(ev, score, velMul);
      return;
     }
     const timbreCfg = {
      acoustic: { w1: 'triangle', w2: 'sawtooth', w2Gain: 0.28, fStart: 3100, fEnd: 740 },
      nylon:    { w1: 'sine',     w2: 'triangle', w2Gain: 0.35, fStart: 1850, fEnd: 520 },
      ukulele:  { w1: 'triangle', w2: 'sine',     w2Gain: 0.48, fStart: 2750, fEnd: 880 },
      electric: { w1: 'sawtooth', w2: 'triangle', w2Gain: 0.45, fStart: 4200, fEnd: 1300 },
      jazz:     { w1: 'sine',     w2: 'sine',     w2Gain: 0.22, fStart: 1350, fEnd: 420 },
      bell:     { w1: 'sine',     w2: 'sine',     w2Gain: 0.55, fStart: 5200, fEnd: 2400 }
     }[state.timbre] || { w1: 'triangle', w2: 'sine', w2Gain: 0.3, fStart: 2600, fEnd: 680 };
     let playedDeadSlap = false;
     const isPickStrum = ev.tech === 'strum_down' || ev.tech === 'strum_up';
      const keyDest = getLiveAudioOut('key');
     const strumGap = ev.arpeggio ? 0.018 : (isPickStrum ? 0.007 : 0.004);
     const ownerMeasure = (score.measures || []).find(m => m.events && m.events.includes(ev)) || null;
     const orderedNotes = ev.tech === 'strum_up' ? [...ev.notes].sort((a, b) => a.str - b.str) : ev.notes;
     orderedNotes.forEach((n, idx) => {
      const tech=n.tech??ev.tech;
      const durSec=Math.max(.08,(n.noteDur||ev.dur||.5)*getSecPerBeat(score)*((n.letRing??score.letRing)?2:1.1));
      if (n.isRest || n.isTiedDest) return;
      let playFret = n.fret || 0;
      let treatAsDeadSlap = Boolean(n.isDead);
      if (treatAsDeadSlap && n.isPluckX) {
       playFret = (typeof n.resolvedFret === 'number') ? n.resolvedFret : (ownerMeasure ? resolveChordFretForString(ownerMeasure, score, n.str) : 0);
       treatAsDeadSlap = false;
      }
      if (treatAsDeadSlap) {
       if (playedDeadSlap) return;
       playedDeadSlap = true;
       const bufLen = Math.floor(audioCtx.sampleRate * 0.065);
       const nBuf = audioCtx.createBuffer(1, bufLen, audioCtx.sampleRate);
       const chData = nBuf.getChannelData(0);
       for (let i = 0; i < bufLen; i++) chData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.24));
       const nSrc = audioCtx.createBufferSource();
       nSrc.buffer = nBuf;
       const bp = audioCtx.createBiquadFilter();
       bp.type = 'bandpass'; bp.frequency.setValueAtTime(1850, now); bp.Q.setValueAtTime(1.4, now);
       const nGain = audioCtx.createGain();
       nGain.gain.setValueAtTime(0.26 * velMul, now);
       nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.062);
       nSrc.connect(bp); bp.connect(nGain); nGain.connect(keyDest);
       nSrc.start(now);
       const thump = audioCtx.createOscillator();
       const tGain = audioCtx.createGain();
       thump.type = 'triangle';
       thump.frequency.setValueAtTime(145, now);
       thump.frequency.exponentialRampToValueAtTime(58, now + 0.055);
       tGain.gain.setValueAtTime(0.22 * velMul, now);
       tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
       thump.connect(tGain); tGain.connect(keyDest);
       thump.start(now); thump.stop(now + 0.065);
       return;
      }
      const track=score.tracks?.find(t=>t.id===n.trackId);
      const baseMidi = (track?.tuning?.[n.str-1]??tuning[n.str - 1]??52) + (track?.capo??score.capo??0) + playFret + harmonicOffset(n,tech);
      const freq = 440 * Math.pow(2, (baseMidi - 69) / 12);
      const tStart = now + idx * strumGap + (ev.grace ? 0.042 : 0);
      if (typeof StudioSampler !== 'undefined' && StudioSampler) {
       const toneMap = { acoustic: 'steel', nylon: 'nylon', ukulele: 'nylon', electric: 'electric', jazz: 'nylon', bell: 'piano' };
       const isBassTrack = Boolean(score.tuningKey === 'bass4' || (track && /bass/i.test(track.name || '')) || baseMidi < 40);
       const sampGain = (n.ghost ? 0.16 : 0.34) * velMul;
       if (StudioSampler.playPitchedNote(audioCtx, keyDest, toneMap[track?.instrument==='uke'?'ukulele':state.timbre] || 'steel', baseMidi, tStart, durSec, sampGain, { isBass: isBassTrack, velocity: n.ghost ? 0.38 : (ev.accent ? 0.95 : 0.78) })) {
        return;
       }
      }
      if (ev.grace && idx === 0) {
       const gOsc = audioCtx.createOscillator();
       const gGain = audioCtx.createGain();
       gOsc.type = timbreCfg.w1;
       gOsc.frequency.setValueAtTime(440 * Math.pow(2, (baseMidi - 2 - 69) / 12), now);
       gGain.gain.setValueAtTime(0.09 * velMul, now);
       gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
       gOsc.connect(gGain); gGain.connect(keyDest);
       gOsc.start(now); gOsc.stop(now + 0.045);
      }
      const osc = audioCtx.createOscillator();
      const osc2 = audioCtx.createOscillator();
      const g2 = audioCtx.createGain();
      const flt = audioCtx.createBiquadFilter();
      const gain = audioCtx.createGain();
      osc.type = tech === 'harmonic' ? 'sine' : timbreCfg.w1;
      osc2.type = timbreCfg.w2;
      g2.gain.value = timbreCfg.w2Gain;
      if (Number.isFinite(n.slideTargetFret)) {
       const endFreq = freq * Math.pow(2, (n.slideTargetFret - playFret) / 12);
       const glide = Math.min(durSec, (n.noteDur || ev.dur) * getSecPerBeat(score));
       for (const [node, multiple] of [[osc, 1], [osc2, 2]]) {
        node.frequency.setValueAtTime(freq * multiple, tStart);
        node.frequency.setValueAtTime(freq * multiple, tStart + glide * .45);
        node.frequency.exponentialRampToValueAtTime(endFreq * multiple, tStart + glide);
       }
      } else if (tech === 'slide_up') {
       const f0 = 440 * Math.pow(2, (baseMidi - 2 - 69) / 12);
       osc.frequency.setValueAtTime(f0, tStart);
       osc.frequency.exponentialRampToValueAtTime(freq, tStart + 0.065);
       osc2.frequency.setValueAtTime(f0 * 2, tStart);
       osc2.frequency.exponentialRampToValueAtTime(freq * 2, tStart + 0.065);
      } else if (tech === 'slide_down') {
       const f0 = 440 * Math.pow(2, (baseMidi + 2 - 69) / 12);
       osc.frequency.setValueAtTime(f0, tStart);
       osc.frequency.exponentialRampToValueAtTime(freq, tStart + 0.065);
       osc2.frequency.setValueAtTime(f0 * 2, tStart);
       osc2.frequency.exponentialRampToValueAtTime(freq * 2, tStart + 0.065);
      } else if (tech === 'bend_full' || tech === 'bend_half') {
       const semis = tech === 'bend_full' ? 2 : 1;
       const fTarget = 440 * Math.pow(2, (baseMidi + semis - 69) / 12);
       osc.frequency.setValueAtTime(freq, tStart);
       osc.frequency.linearRampToValueAtTime(fTarget, tStart + Math.min(0.22, durSec * 0.55));
       osc2.frequency.setValueAtTime(freq * 2, tStart);
       osc2.frequency.linearRampToValueAtTime(fTarget * 2, tStart + Math.min(0.22, durSec * 0.55));
      } else {
       osc.frequency.setValueAtTime(freq, tStart);
       osc2.frequency.setValueAtTime(freq * (state.timbre === 'bell' ? 3 : 2), tStart);
      }
      if (ev.vibrato) {
       const lfo = audioCtx.createOscillator();
       const lfoGain = audioCtx.createGain();
       lfo.frequency.value = 5.6;
       lfoGain.gain.value = freq * 0.012;
       lfo.connect(lfoGain);
       lfoGain.connect(osc.frequency);
       lfo.start(tStart + 0.05);
       lfo.stop(tStart + durSec);
      }
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(timbreCfg.fStart * Math.min(1.4, velMul), tStart);
      flt.frequency.exponentialRampToValueAtTime(timbreCfg.fEnd, tStart + durSec * 0.82);
      const isLegato = n.legato || tech === 'hammer' || tech === 'pull';
      const peakAmp = Math.min(0.28, (isLegato ? 0.105 : 0.14) * velMul * (n.ghost ? .42 : 1));
      gain.gain.setValueAtTime(0.001, tStart);
      gain.gain.linearRampToValueAtTime(peakAmp, tStart + (isLegato ? 0.018 : 0.008));
      gain.gain.exponentialRampToValueAtTime(0.0008, tStart + durSec);
      osc.connect(flt); osc2.connect(g2); g2.connect(flt);
      flt.connect(gain); gain.connect(keyDest);
      osc.start(tStart); osc2.start(tStart);
      osc.stop(tStart + durSec + 0.02); osc2.stop(tStart + durSec + 0.02);
     });
    }
    function readFileAsDataURL(file) {
     return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = reject;
      fr.readAsDataURL(file);
     });
    }
    function setLiveImportBanner(visible, pct = 0, text = '') {
     const box = document.getElementById('liveImportBanner');
     if (!visible) { box.classList.add('hidden'); return; }
     box.classList.remove('hidden');
     document.getElementById('liveImportProgressBar').style.width = `${pct}%`;
     document.getElementById('liveImportPctText').textContent = `${pct}%`;
     document.getElementById('liveImportStageText').textContent = text;
    }
    const nextPaint = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 16)));
    async function sniffUniversalScoreKind(file) {
     const name = (file && file.name) || '';
     const extMatch = name.toLowerCase().match(/\.([a-z0-9]+)(?:\.[0-9]+)?$/);
     const ext = extMatch ? extMatch[1] : '';
     let head = new Uint8Array(0);
     try {
      head = new Uint8Array(await file.slice(0, 96).arrayBuffer());
     } catch (_) {}
     const ascii = Array.from(head.slice(0, 64)).map(b => (b >= 32 && b < 127) ? String.fromCharCode(b) : ' ').join('');
     if (head.length >= 4 && head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46) return 'pdf'; // %PDF
     if (ascii.includes('FICHIER GUITAR PRO') || ascii.includes('FICHIER GUITAR')) return 'gp345';
     if (ascii.startsWith('BCFZ') || ascii.startsWith('BCFS')) return 'gpx';
     if (ascii.startsWith('MThd')) return 'midi';
     if ((head[0] === 0x89 && ascii.slice(1,4) === 'PNG') || (head[0] === 255 && head[1] === 216 && head[2] === 255) || /^(GIF8|BM|RIFF....WEBP)/.test(ascii)) return 'image';
     if (head.length >= 4 && head[0] === 0x50 && head[1] === 0x4B && head[2] === 0x03 && head[3] === 0x04) {
      if (ext === 'gp' || ext === 'gp7' || ext === 'gp8') return 'gp_zip';
      if (ext === 'mxl') return 'mxl_zip';
      return 'zip_any';
     }
     if (ascii.includes('<score-partwise') || ascii.includes('<score-timewise') || ascii.includes('<GPIF') || ascii.trimStart().startsWith('<?xml')) {
      return 'xml';
     }
     if (['gp3', 'gp4', 'gp5'].includes(ext)) return 'gp345';
     if (ext === 'gpx' || ext === 'gp6') return 'gpx';
     if (['gp', 'gp7', 'gp8'].includes(ext)) return 'gp_zip';
     if (['xml', 'musicxml', 'gpif'].includes(ext)) return 'xml';
     if (ext === 'mxl') return 'mxl_zip';
     if (['mid', 'midi'].includes(ext)) return 'midi';
     if (ext === 'pdf' || (file.type && file.type.includes('pdf'))) return 'pdf';
     if (/^image\//.test(file.type) || /^(png|jpe?g|gif|bmp|tiff?|webp|avif|heic|heif|svg|ico)$/.test(ext) || ascii.slice(4,8)==='ftyp' && /avif|avis|heic|heix|mif1/.test(ascii)) return 'image';
     if (/^video\//.test(file.type || '') || /^(mp4|mov|webm|m4v|mkv|avi)$/.test(ext) || (ascii.slice(4, 8) === 'ftyp' && /qt|mp42|isom|avc1|mp41/.test(ascii) && !/^(m4a|aac)$/.test(ext))) return 'video';
     if (ascii.startsWith('ID3') || /^RIFF....WAVE/.test(ascii) || ascii.startsWith('OggS') || ascii.startsWith('fLaC') || (head.length >= 2 && head[0] === 0xFF && (head[1] & 0xE0) === 0xE0 && /^(mp3|aac)$/.test(ext)) || (ascii.slice(4, 8) === 'ftyp' && /M4A|mp42|isom/.test(ascii) && /^(m4a|aac)$/.test(ext)) || /^audio\//.test(file.type || '') || /^(mp3|wav|m4a|flac|ogg|aac|opus)$/.test(ext)) return 'audio';
     return 'unknown';
    }
    function unpackGpxBcfzToGpifXml(u8) {
     let bcfs = u8;
     const sig = String.fromCharCode(u8[0] || 0, u8[1] || 0, u8[2] || 0, u8[3] || 0);
     if (sig === 'BCFZ') {
      const expectedLen = (u8[4] | (u8[5] << 8) | (u8[6] << 16) | (u8[7] << 24)) >>> 0;
      if (!expectedLen || expectedLen > 32 * 1024 * 1024) throw Error('GPX 解压长度超出支持范围');
      const out = new Uint8Array(expectedLen);
      let outPos = 0, bitPos = 64;
      const totalBits = u8.length * 8;
      const readBits = (n) => {
       if (bitPos+n>totalBits) throw Error('GPX 压缩数据不完整');
       let v = 0;
       for (let i = 0; i < n && bitPos < totalBits; i++, bitPos++) {
        const b = (u8[bitPos >> 3] >> (7 - (bitPos & 7))) & 1;
        v = (v << 1) | b;
       }
       return v;
      };
      const readBitsReversed = (n) => {
       if (bitPos+n>totalBits) throw Error('GPX 压缩数据不完整');
       let v = 0;
       for (let i = 0; i < n && bitPos < totalBits; i++, bitPos++) {
        const b = (u8[bitPos >> 3] >> (7 - (bitPos & 7))) & 1;
        v |= (b << i);
       }
       return v;
      };
      while (bitPos < totalBits && outPos < expectedLen) {
       const flag = readBits(1);
       if (flag === 1) {
        const wordSize = readBits(4);
        const offs = readBitsReversed(wordSize);
        const sz = readBitsReversed(wordSize);
        const srcPos = outPos - offs;
        if (srcPos < 0) throw Error('GPX 压缩引用无效');
        for (let i = 0; i < Math.min(offs,sz) && outPos < out.length; i++) {
         out[outPos] = out[srcPos + i];
         outPos++;
        }
       } else {
        const litLen = readBitsReversed(2);
        for (let i = 0; i < litLen && outPos < out.length; i++) {
         out[outPos++] = readBits(8);
        }
       }
      }
      if (outPos !== expectedLen) throw Error('GPX 解压数据不完整');
      bcfs = out;
     }
     const dec = new TextDecoder('utf-8');
     if (dec.decode(bcfs.subarray(0,4)) !== 'BCFS') return '';
     const data = bcfs.subarray(4);
     const view = new DataView(data.buffer,data.byteOffset,data.byteLength);
     const sector = 4096;
     for (let offset=sector; offset+0x98<=data.length; offset+=sector) {
      if (view.getUint32(offset,true)!==2) continue;
      const name = dec.decode(data.subarray(offset+4,offset+4+127)).split('\0')[0];
      if (name.toLowerCase()!=='score.gpif') continue;
      const size = view.getUint32(offset+0x8c,true);
      if (!size || size>data.length) throw Error('GPX 谱面长度无效');
      const xml = new Uint8Array(size);
      for (let dest=0,ptr=offset+0x94; dest<size; dest+=sector,ptr+=4) {
       if (ptr+4>offset+sector) throw Error('GPX 谱面分块表不完整');
       const start=view.getUint32(ptr,true)*sector, count=Math.min(sector,size-dest);
       if (!start || start+count>data.length) throw Error('GPX 谱面分块缺失');
       xml.set(data.subarray(start,start+count),dest);
      }
      return dec.decode(xml);
     }
     return '';
    }
    function parseGuitarPro345Binary(u8, fileName) {
     const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
     let p = 0;
     const decUtf8 = new TextDecoder('utf-8', { fatal: false });
     const readU8 = () => dv.getUint8(p++);
     const readI8 = () => { const v = dv.getInt8(p); p += 1; return v; };
     const readI32 = () => { const v = dv.getInt32(p, true); p += 4; return v; };
     const skip = (n) => { if (p+n>u8.length) throw Error('GP 数据提前结束'); p+=n; };
     const readByteSizeString = (fixedBoxLen) => {
      const strLen = readU8();
      const bytes = u8.subarray(p, Math.min(u8.length, p + Math.min(strLen, fixedBoxLen)));
      p += fixedBoxLen;
      return decUtf8.decode(bytes).replace(/\0+$/g, '').trim();
     };
     const readIntByteSizeString = () => {
      const totalBlock = readI32();
      if (totalBlock <= 0 || totalBlock > 65536) return '';
      const strLen = readU8();
      const actual = Math.min(strLen, Math.max(0, totalBlock - 1));
      const s = decUtf8.decode(u8.subarray(p, Math.min(u8.length, p + actual)));
      p += Math.max(0, totalBlock - 1);
      return s.replace(/\0+$/g, '').trim();
     };
     const verStr = readByteSizeString(30);
     const verMatch = verStr.match(/v(\d)\.(\d+)/i);
     if (!verStr.startsWith('FICHIER GUITAR') || !verMatch || !['3','4','5'].includes(verMatch[1])) return null;
     const vMaj = parseInt(verMatch[1], 10);
     const vMin = parseInt(verMatch[2], 10);
     const rawTitle = (readIntByteSizeString() || '').trim();
     const fileStem = fileName.replace(/\.[^.]+$/, '');
     const hasAuthoredTitle = typeof isRealAuthoredTitle === 'function' ? isRealAuthoredTitle(rawTitle) : Boolean(rawTitle);
     const title = hasAuthoredTitle ? rawTitle : fileStem;
     const subtitle = readIntByteSizeString();
     const artist = readIntByteSizeString();
     readIntByteSizeString(); // album
     readIntByteSizeString(); // words
     if (vMaj >= 5) readIntByteSizeString(); // music
     readIntByteSizeString(); // copyright
     readIntByteSizeString(); // tabber
     readIntByteSizeString(); // instructions
     const noticeLines = Math.max(0, Math.min(200, readI32()));
     for (let i = 0; i < noticeLines; i++) readIntByteSizeString();
     if (vMaj <= 4) readU8(); // tripletFeel
     if (vMaj >= 4) {
      readI32(); // lyricTrack
      for (let i = 0; i < 5; i++) {
       readI32();
       const lLen = Math.max(0, Math.min(200000, readI32()));
       skip(lLen);
      }
     }
     if (vMaj >= 5) {
      if (vMin >= 10) skip(19); // RSE Master Effect in GP 5.10
      skip(30); // Page setup margins & header/footer flags (7 ints + 2 bytes = 30)
      for (let i = 0; i < 10; i++) readIntByteSizeString(); // Page setup templates
     }
     if (vMaj >= 5) readIntByteSizeString(); // tempoName in GP5
     let bpm = readI32();
     if (!(bpm >= 30 && bpm <= 260)) bpm = 100;
     if (vMaj >= 5 && vMin >= 10) skip(1); // hideTempo bool
     readI8(); // key
     if (vMaj >= 4) skip(3); // octave int remainder (GP4/5 stores int32 key or int8+int32)
     if (vMaj === 3) skip(3);
     else skip(1);
     skip(64 * 12);
     if (vMaj >= 5) {
      skip(42); // Musical directions (19 * int16 = 38) + master reverb (4)
     }
     const measureCount = readI32(), trackCount = readI32();
     if (measureCount < 1 || trackCount < 1 || measureCount*trackCount > u8.length/4) throw Error('GP 小节或音轨数量无效');
     const measureHeaders = [];
     let curNum = 4, curDen = 4;
     for (let m = 0; m < measureCount && p < u8.length; m++) {
      if (m > 0 && vMaj >= 5) skip(1); // pre-measure blank byte in GP5
      const flags = readU8();
      if (flags & 0x01) curNum = Math.max(1, Math.min(16, readU8()));
      if (flags & 0x02) curDen = Math.max(1, Math.min(16, readU8()));
      if (flags & 0x08) readU8(); // repeat close count (GP5 reduces by 1)
      if ((vMaj < 5) && (flags & 0x10)) readU8(); // alt ending in GP3/4
      if (flags & 0x20) { readIntByteSizeString(); skip(4); } // marker + color
      if ((vMaj >= 5) && (flags & 0x10)) readU8(); // alt ending in GP5
      if (flags & 0x40) skip(2); // tonality key + type
      if (vMaj >= 5) {
       if (flags & 0x03) skip(4); // beam8ths 4 bytes when time sig changes
       if ((flags & 0x10) === 0) skip(1);
       skip(1); // triplet feel
      }
      measureHeaders.push({ num: curNum, den: curDen });
     }
     const tracks = [];
     for (let t = 0; t < trackCount && p < u8.length; t++) {
      if (vMaj>=5 && (t===0||vMin===0)) skip(1);
      const tFlags = readU8();
      const isDrum = Boolean(tFlags & 0x01);
      const tName = readByteSizeString(40);
      const nStrings = Math.max(1, Math.min(7, readI32()));
      const tuning = [];
      for (let sIdx = 0; sIdx < 7; sIdx++) tuning.push(readI32());
      readI32(); // port
      readI32(); // channel
      readI32(); // effectChannel
      readI32(); // fretCount
      const capo = Math.max(0, Math.min(20, readI32()));
      skip(4); // color
      if (vMaj >= 5) {
       skip(44); // GP5 track flags2(2) + autoAccent(1) + bank(1) + humanize(1) + 3 ints(12) + 12unk + RSE instrument(15+)
       if (vMin >= 10) {
        skip(5);
        readIntByteSizeString();
        readIntByteSizeString();
       }
      }
      tracks.push({ id:String(t), name: tName, isDrum, drums:isDrum, nStrings, tuning: tuning.slice(0, nStrings), capo });
     }
     if (vMaj >= 5) skip(vMin >= 10 ? 1 : 2);
     const durCodeToBeats = (code) => {
      return Math.max(0.125, Math.min(4.0, Math.pow(2, -code)));
     };
     const skipChordDiagramGP = () => {
      const hdr = readU8();
      if ((hdr & 0x01) === 0) {
       readIntByteSizeString();
       const firstFret = readI32();
       if (firstFret !== 0) skip(24);
      } else {
       if (vMaj >= 5) {
        skip(16);
        const chName = readByteSizeString(21);
        skip(4);
        readI32();
        skip(28 + 24 + 8);
        return chName;
       } else {
        skip(25);
        const chName = readByteSizeString(34);
        readI32();
        skip(24 + 36);
        return chName;
       }
      }
      return '';
     };
     const skipBeatEffectsGP = () => {
      const f1 = readU8();
      const f2 = vMaj >= 4 ? readU8() : 0;
      if (f1 & 0x20) readU8(); // slap/tap/pop
      if (f2 & 0x04) { // tremolo bar bend
       skip(5);
       const pts = Math.max(0, Math.min(64, readI32()));
       skip(pts * 9);
      }
      if (f1 & 0x40) skip(2); // up/down stroke
      if (f2 & 0x02) readU8(); // pickstroke
     };
     const skipMixTableChangeGP = () => {
      const inst = readI8();
      if (vMaj >= 5) skip(16); // RSE ints
      const vol = readI8(), pan = readI8(), cho = readI8(), rev = readI8(), pha = readI8(), tre = readI8();
      if (vMaj >= 5) readIntByteSizeString(); // tempoName
      const newTempo = readI32();
      if (vol >= 0) skip(1);
      if (pan >= 0) skip(1);
      if (cho >= 0) skip(1);
      if (rev >= 0) skip(1);
      if (pha >= 0) skip(1);
      if (tre >= 0) skip(1);
      if (newTempo >= 0) {
       if (newTempo >= 30 && newTempo <= 260) bpm = newTempo;
       skip(vMaj >= 5 && vMin >= 10 ? 2 : 1);
      }
      if (vMaj >= 4) readU8();
      if (vMaj >= 5) {
       readU8();
       if (vMin >= 10) { readIntByteSizeString(); readIntByteSizeString(); }
      }
     };
     const readNoteGP = (strNum) => {
      const nf = readU8();
      const isDead = (nf & 0x20) ? false : false;
      let noteType = 1;
      if (nf & 0x20) noteType = readU8(); // 1=normal, 2=tie, 3=dead
      if ((vMaj < 5) && (nf & 0x01)) skip(2); // time-independent duration
      if (nf & 0x10) readI8(); // velocity
      let fret = 0;
      if (nf & 0x20) fret = Math.max(0,readI8());
      if (nf & 0x80) skip(2); // left/right fingering
      if (vMaj >= 5) {
       if (nf & 0x01) skip(8); // durationPercent double
       skip(1); // flags2
      }
      let tech = '';
      if (nf & 0x08) {
       const ef1 = readU8();
       const ef2 = vMaj >= 4 ? readU8() : 0;
       if (ef1 & 0x01) { // bend
        skip(5);
        const pts = Math.max(0, Math.min(64, readI32()));
        skip(pts * 9);
        tech = 'bend_full';
       }
       if (ef1 & 0x10) skip(vMaj >= 5 ? 5 : 4); // grace note
       if (ef2 & 0x04) skip(1); // tremolo picking
       if (ef2 & 0x08) { skip(1); tech = 'slide_up'; }
       if (ef2 & 0x10) { // harmonic
        const hType = readU8();
        if (vMaj >= 5) {
         if (hType === 2) skip(3);
         else if (hType === 3) skip(1);
        }
        tech = 'harmonic';
       }
       if (ef2 & 0x20) skip(2); // trill
       if (ef1 & 0x02) tech = tech || 'hammer';
      }
      return { str: strNum, fret, ghost:!!(nf&4), isDead: noteType === 3, isTiedDest: noteType === 2, tech };
     };
     const measures = [];
     const priorNotes=new Map();
      for (let m = 0; m < measureCount; m++) {
       const mh = measureHeaders[m] || { num: 4, den: 4 };
       const voiceStreams=[],voiceTags=[];let mChord='';
       for (let t = 0; t < trackCount; t++) {
        const voiceCount = vMaj >= 5 ? 2 : 1;
        const trk = tracks[t] || { nStrings: 6 };
        for (let v = 0; v < voiceCount; v++) {
         const mEvents=[];
         const beatCount = readI32();
         if (beatCount < 0 || beatCount > (u8.length-p)/3) throw Error('GP 拍数据不完整');
         let curBeat = 0;
         for (let b = 0; b < beatCount; b++) {
          const bf = readU8();
          let isRest = false;
          if (bf & 0x40) {
           const bStatus = readU8();
           isRest = (bStatus === 0x02 || bStatus === 0x00);
          }
          const durCode = readI8();
          let dur = durCodeToBeats(durCode);
          if (bf & 0x01) dur *= 1.5;
          if (bf & 0x20) {
           const tup = Math.max(1, readI32());
           if (tup === 3) dur *= (2 / 3);
           else if (tup === 5 || tup === 6 || tup === 7) dur *= (4 / tup);
          }
          if (bf & 0x02) {
           const cn = skipChordDiagramGP();
           if (cn && !mChord) mChord = cn;
          }
          const remark=(bf&0x04)?readIntByteSizeString():'';
          if (bf & 0x08) skipBeatEffectsGP();
          if (bf & 0x10) skipMixTableChangeGP();
          const strBits = readU8();
          const notes = [];
          let evTech = '';
          for (let bit = 6; bit >= 0; bit--) {
           if (strBits & (1 << bit)) {
            const strNum = Math.max(1, Math.min(trk.nStrings, 7 - bit));
            const nt = readNoteGP(strNum);
            const key=`${t}/${v}/${strNum}`,prior=priorNotes.get(key);
            if(nt.isTiedDest&&prior){nt.fret=prior.fret;prior.noteDur+=dur;}
            Object.assign(nt,{trackId:trk.id,voiceIdx:t*4+v,noteDur:dur,midi:trk.isDrum?nt.fret:trk.tuning[strNum-1]+trk.capo+nt.fret});
            if(trk.isDrum)Object.assign(nt,{drumRole:gpDrumRole(nt.midi),step:({kick:0,snare:4,hihat:8,ride:7,crash:10})[gpDrumRole(nt.midi)]??5});
            if(!nt.isTiedDest)priorNotes.set(key,nt);notes.push(nt);
            if (nt.tech && !evTech) evTech = nt.tech;
           }
          }
          if (vMaj >= 5) {
           const bf2 = skip(1); // GP5 beat flags2 (2 bytes total: read 2nd byte below)
           const b2Hi = u8[p - 1] || 0;
           const b2Lo = readU8();
           if (b2Lo & 0x08) readU8(); // breakSecondaryBeams
          }
           if (!isRest && notes.length > 0) {
            mEvents.push({ beat: +curBeat.toFixed(4), dur: +dur.toFixed(4), tech: evTech, remark, notes });
           } else {
            mEvents.push({ beat: +curBeat.toFixed(4), dur: +dur.toFixed(4), isRestEvent: true, notes: [] });
           }
          curBeat += dur;
         }
         if(mEvents.length){voiceStreams.push(mEvents);voiceTags.push(t*4+v);}
        }
        if(vMaj>=5 && p<u8.length)skip(1);
       }
       const effectiveBeats=mh.num*4/mh.den,events=fusePolyphonicVoiceStreams(voiceStreams,effectiveBeats);
       measures.push({bar:m+1,row:Math.floor(m/3),chord:mChord,isFinalBar:m===measureCount-1,effectiveBeats,voiceStreams,voiceTags,mergedEvents:events,events});
      }
     if (!measures.length) return null;
     measures[measures.length - 1].isFinalBar = true;
     const trk0 = tracks.find(t=>!t.drums)||tracks[0] || { nStrings: 6, capo: 0 };
     return {
      id: `gp345_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      badge: `GP${vMaj} · ${title.slice(0, 10)}`,
      title,
      hasAuthoredTitle,
      hasAuthoredSubtitle: Boolean((artist || subtitle || '').trim()),
      sourceFileStem: fileStem,
      subtitle: [artist, subtitle, `Guitar Pro v${vMaj} 原生二进制解析 · ${measures.length} 小节`].filter(Boolean).join(' · '),
      bpm,
      beatsPerBar: measureHeaders[0] ? measureHeaders[0].num : 4,
      beatUnit: measureHeaders[0] ? measureHeaders[0].den : 4,
      tuningKey: trk0.isDrum ? 'drum_kit' : (trk0.nStrings === 4 ? 'ukulele_std' : 'standard'),
      notationKind: trk0.isDrum ? 'drum_5' : 'coupled_5_6',
      capo: trk0.capo || 0,
      tracks, customTuningMidi:trk0.tuning, showDrums:tracks.some(t=>t.drums), hasMultiVoice:measures.some(m=>m.voiceStreams.length>1),
      authority: 'tab6',
      letRing: true,
      staffKindLabel: `GP${vMaj} 数字谱`,
      pageDataUrls: [],
      debugPages: [],
      zones: null,
      crossCheck: { status: 'verified_match', currentRate: 1.0, conflicts: [], message: `Guitar Pro v${vMaj} 二进制轨精准解析完成` },
      chordDiagrams: [],
      measures
     };
    }
    function parseStandardMidiBinary(u8, fileName) {
     if (u8.length < 18) return null;
     const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
     if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'MThd') return null;
     const hdrLen = dv.getUint32(4, false);
     const nTracks = dv.getUint16(10, false);
     const divRaw = dv.getUint16(12, false);
     const ppq = (divRaw & 0x8000) ? 480 : Math.max(24, divRaw);
     let pos = 8 + hdrLen;
     let bpm = 120, beatsPerBar = 4, beatUnit = 4;
     const rawNotes = [], trackNames = [], programs = [];
     let endBeat = 0;
     let trackTitle = '';
     for (let t = 0; t < nTracks && pos + 8 <= u8.length; t++) {
      const tag = String.fromCharCode(u8[pos], u8[pos + 1], u8[pos + 2], u8[pos + 3]);
      const trkLen = dv.getUint32(pos + 4, false);
      pos += 8;
      const endPos = Math.min(u8.length, pos + trkLen);
      if (tag !== 'MTrk') { pos = endPos; continue; }
      let p = pos, tick = 0, runningStatus = 0;
      const activeMap = new Map();
      const readVarLen = () => {
       let val = 0, b = 0, guard = 0;
       do {
        if (p >= endPos) break;
        b = u8[p++];
        val = (val << 7) | (b & 0x7F);
       } while ((b & 0x80) && ++guard < 5);
       return val;
      };
      while (p < endPos) {
       tick += readVarLen();
       if (p >= endPos) break;
       let st = u8[p];
       if (st < 0x80) {
        st = runningStatus;
       } else {
        p++;
        if (st < 0xF0) runningStatus = st;
       }
       if (st === 0xFF) {
        const metaType = u8[p++];
        const mLen = readVarLen();
        if (metaType === 0x51 && mLen === 3 && p + 3 <= endPos) {
         const usPerBeat = (u8[p] << 16) | (u8[p + 1] << 8) | u8[p + 2];
         if (usPerBeat > 0) bpm = Math.max(30, Math.min(260, Math.round(60_000_000 / usPerBeat)));
        } else if (metaType === 0x58 && mLen >= 2 && p + 2 <= endPos) {
         beatsPerBar = Math.max(1, u8[p]);
         if (u8[p+1] <= 6) beatUnit = 2 ** u8[p+1];
        } else if (metaType === 0x03 && mLen > 0 && p + mLen <= endPos) {
         trackNames[t] = new TextDecoder('utf-8', { fatal: false }).decode(u8.subarray(p, p + mLen)).trim();
         if (!trackTitle) trackTitle=trackNames[t];
        }
        p += mLen;
       } else if (st === 0xF0 || st === 0xF7) {
        const sLen = readVarLen();
        p += sLen;
       } else {
        const hi = st & 0xF0;
        const ch = st & 0x0F;
        const d1 = u8[p++] || 0;
        const d2 = (hi === 0xC0 || hi === 0xD0) ? 0 : (u8[p++] || 0);
        if (hi===0xC0) programs[t]=d1;
        const noteId = ch*128+d1;
        if (hi === 0x90 && d2 > 0) {
         activeMap.set(noteId, tick);
        } else if (hi === 0x80 || (hi === 0x90 && d2 === 0)) {
         const startTick = activeMap.get(noteId);
         if (startTick !== undefined) {
          activeMap.delete(noteId);
          rawNotes.push({ drums:ch===9, startBeat: startTick / ppq, durBeat: Math.max(0.125, (tick - startTick) / ppq), midi: d1, track: t });
         }
        }
       }
      }
      endBeat = Math.max(endBeat, tick/ppq);
      pos = endPos;
     }
     const onlyDrums = rawNotes.every(n=>n.drums);
     if (!rawNotes.length) return null;
     rawNotes.sort((a, b) => a.startBeat - b.startBeat || b.midi - a.midi);
     const barQuarters = beatsPerBar * 4 / beatUnit;
     const maxBeat = rawNotes.reduce((mx, n) => Math.max(mx, n.startBeat + n.durBeat), endBeat);
     const totalBars = Math.max(1, Math.min(300, Math.ceil(maxBeat / barQuarters)));
     const tracks=[], byTrack=new Map();
     for (const n of rawNotes) {
      const id=`${n.track}-${Number(n.drums)}`;
      if (!byTrack.has(id)) {
       const program=programs[n.track], name=trackNames[n.track] || `轨道 ${n.track+1}`;
       const instrument=n.drums?'drums':program>=32 && program<40?'bass':program===0?'piano':/尤克里里|ukulele/i.test(name)?'uke':'guitar';
       const tuning=({guitar:[64,59,55,50,45,40],bass:[43,38,33,28],uke:[69,64,60,67]})[instrument]||[];
       byTrack.set(id,{id,name,instrument,program,tuning,drums:n.drums,capo:0,order:n.track});
      }
      n.part=byTrack.get(id);
     }
     tracks.push(...Array.from(byTrack.values()).sort((a,b)=>a.order-b.order));
     const measures = Array.from({length:totalBars},(_,i)=>({effectiveBeats:barQuarters,bar:i+1,row:Math.floor(i/4),
       chord:'',isFinalBar:i===totalBars-1,voiceStreams:[],voiceTags:[]}));
     const positions=new Map(tracks.map((t,i)=>[t,i]));
     const grouped=new Map();
     for (const n of rawNotes) {
      const tick=Math.round(n.startBeat*8), bar=Math.floor(tick/(barQuarters*8));
      if (bar>=totalBars) continue;
      const part=n.part, tag=positions.get(part)*4;
      const key=`${bar}/${tag}`;
      let stream=grouped.get(key);
      if (!stream) {
       stream=[];
       grouped.set(key,stream);
       measures[bar].voiceStreams.push(stream);
       measures[bar].voiceTags.push(tag);
      }
      const beat=tick/8-bar*barQuarters;
      if (stream.at(-1)?.beat!==beat) stream.push({beat,dur:n.durBeat,notes:[]});
      const event=stream.at(-1);
      event.dur=Math.max(event.dur,n.durBeat);
      const note={midi:n.midi,noteDur:n.durBeat,trackId:part.id,voiceIdx:tag};
      if (n.drums) note.drumRole=gpDrumRole(n.midi);
      else if (part.tuning.length) {
       const choices=part.tuning.map((open,i)=>({str:i+1,fret:n.midi-open})).filter(p=>p.fret>=0 && p.fret<=24 && !event.notes.some(o=>o.str===p.str));
       const best=choices.sort((a,b)=>a.fret-b.fret)[0];
       if (best) Object.assign(note,best);
       note.isLeftHand=n.midi<55;
      }
      event.notes.push(note);
     }
     for (const m of measures) m.events=m.mergedEvents=fusePolyphonicVoiceStreams(m.voiceStreams,barQuarters);
     const fileStem = fileName.replace(/\.[^.]+$/, '');
     const hasAuthoredTitle = typeof isRealAuthoredTitle === 'function' ? isRealAuthoredTitle(trackTitle) : false;
     const title = fileStem || trackTitle || 'MIDI 导入曲谱';
     return {
      id: `midi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      badge: `MIDI · ${title.slice(0, 10)}`,
      title,
      hasAuthoredTitle,
      hasAuthoredSubtitle: false,
      sourceFileStem: fileStem,
      subtitle: `MIDI 多轨解析 · ${bpm} BPM · 共 ${measures.length} 小节`,
      bpm,
      beatsPerBar,
      beatUnit,
      onlyDrums, tracks, hasMultiVoice:tracks.length>1,showDrums:tracks.some(t=>t.drums),
      tuningKey: onlyDrums ? 'drum_kit' : 'standard',
      notationKind: onlyDrums ? 'drum_5' : tracks.every(t=>t.instrument==='piano')?'staff5_only':'coupled_5_6',
      capo: 0,
      authority: 'tab6',
      letRing: true,
      staffKindLabel: 'MIDI 数字谱',
      pageDataUrls: [],
      debugPages: [],
      zones: null,
      crossCheck: { status: 'verified_match', currentRate: 1.0, conflicts: [], message: 'MIDI 音轨精准解析完成' },
      chordDiagrams: [],
      measures
     };
    }
    function fusePolyphonicVoiceStreams(streams, beatsPerBar = 4) {
     const onsetMap = new Map(); // beatKey -> { beat, notes: [], remarks: [], tech: '', grace: false, arpeggio: false, dyn: '' }
     const qBeat = (b) => Math.max(0, +(Math.round(b * 48) / 48).toFixed(4));
     streams.forEach((evs, streamOrder) => {
      if (!evs || !evs.length) return;
      evs.forEach((ev) => {
       const b = qBeat(ev.beat || 0);
       if (b >= beatsPerBar + 0.02) return;
       const k = b.toFixed(4);
       if (!onsetMap.has(k)) {
        onsetMap.set(k, { beat: b, notes: [], remarks: [], tech: '', grace: false, arpeggio: false, dyn: '' });
       }
       const slot = onsetMap.get(k);
       if (ev.remark && !slot.remarks.includes(ev.remark)) slot.remarks.push(ev.remark);
       if (ev.lyric && !slot.lyric) slot.lyric = ev.lyric;
       if (ev.tech && !slot.tech) slot.tech = ev.tech;
       if (ev.grace) slot.grace = true;
       if (ev.arpeggio) slot.arpeggio = true;
       if (ev.dyn && !slot.dyn) slot.dyn = ev.dyn;
       if (!ev.isRestEvent && ev.notes && ev.notes.length) {
        ev.notes.forEach((n, sourceIndex) => {
         const vTag = n.voiceIdx !== undefined ? n.voiceIdx : streamOrder;
          slot.notes.push({
           ...n,
           sourceStream: streamOrder, sourceIndex,
           voiceIdx: vTag,
           noteDur: n.noteDur || ev.dur || 0.5
          });
        });
       }
      });
     });
     const keys = Array.from(onsetMap.keys()).sort((a, b) => Number(a) - Number(b));
     if (!keys.length) {
      return [{ beat: 0, dur: beatsPerBar, isRestEvent: true, notes: [] }];
     }
     const merged = [];
     const firstBeat = onsetMap.get(keys[0]).beat;
     if (firstBeat > 0.04) {
      merged.push({ beat: 0, dur: +firstBeat.toFixed(4), isRestEvent: true, notes: [] });
     }
     for (let i = 0; i < keys.length; i++) {
      const cur = onsetMap.get(keys[i]);
      const nextB = (i + 1 < keys.length) ? onsetMap.get(keys[i + 1]).beat : beatsPerBar;
      const stepDur = Math.max(0.125, +(nextB - cur.beat).toFixed(4));
      cur.notes.sort((a, b) => a.str - b.str);
      merged.push({
       beat: cur.beat,
       dur: stepDur,
       isRestEvent: cur.notes.length === 0,
       tech: cur.tech,
       grace: cur.grace,
       arpeggio: cur.arpeggio,
       dyn: cur.dyn,
       lyric: cur.lyric || '',
       remark: cur.remarks.join(' · '),
       notes: cur.notes
      });
     }
     return merged;
    }
    function syncScoreActiveVoiceEvents(score) {
     if (!score || !score.measures) return;
     const mode = state.voiceDisplayMode || 'merged';
     score.measures.forEach((m) => {
      if (!m.voiceStreams || !m.voiceStreams.length) return;
      const bpb = m.effectiveBeats || score.beatsPerBar || 4;
      if ((mode === 'v1_only' || mode === 'v2_only') && score.voiceSplit && typeof resolveSplitLaneEvents === 'function') {
       const laneSrc = mode === 'v1_only' ? score.voiceSplit.laneA?.source : score.voiceSplit.laneB?.source;
       m.events = resolveSplitLaneEvents(score, m, laneSrc || (mode === 'v1_only' ? 'v:0' : 'v:1'));
      } else if ((mode === 'dual_row' || mode === 'side_by_side') && typeof isParallelSplitActive === 'function' && isParallelSplitActive(score)) {
       m.events = m.mergedEvents || fusePolyphonicVoiceStreams(m.voiceStreams, bpb);
      } else if (mode === 'v1_only' || mode === 'v2_only' || score.activeTrackId != null) {
       const wanted = mode === 'v1_only' ? 0 : mode === 'v2_only' ? 1 : null;
       const selected=m.voiceStreams.filter((stream,i)=>{
        const sample=stream.find(e=>e.notes?.length)?.notes[0];
        const tag=sample?.voiceIdx ?? m.voiceTags?.[i] ?? i;
        return (wanted===null || tag%4===wanted) && (score.activeTrackId==null || String(sample?.trackId ?? score.tracks?.[Math.floor(tag/4)]?.id)===String(score.activeTrackId));
       });
       m.events=selected.length===1?selected[0]:fusePolyphonicVoiceStreams(selected,bpb);
      } else {
       m.events = m.mergedEvents || fusePolyphonicVoiceStreams(m.voiceStreams, bpb);
      }
     });
     delete score._cachedPianoRange;
     delete score._cachedSplitMidPitch;
    }
    async function extractScoreXmlFromZipNative(u8, gpOnly = false) {
     try {
      const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      let eocd = -1;
      const minPos = Math.max(0, u8.length - 65557);
      for (let i = u8.length - 22; i >= minPos; i--) {
       if (u8[i] === 0x50 && u8[i + 1] === 0x4B && u8[i + 2] === 0x05 && u8[i + 3] === 0x06) { eocd = i; break; }
      }
      if (eocd < 0) return "";
      const cdCount = dv.getUint16(eocd + 10, true);
      let pos = dv.getUint32(eocd + 16, true);
      const dec = new TextDecoder("utf-8", { fatal: false });
      let chosen = null;
      for (let c = 0; c < cdCount && pos + 46 <= u8.length; c++) {
       if (dv.getUint32(pos, true) !== 0x02014B50) break;
       const method = dv.getUint16(pos + 10, true);
       const compSz = dv.getUint32(pos + 20, true);
       const nameLen = dv.getUint16(pos + 28, true);
       const extraLen = dv.getUint16(pos + 30, true);
       const commLen = dv.getUint16(pos + 32, true);
       const lfOff = dv.getUint32(pos + 42, true);
       const name = dec.decode(u8.subarray(pos + 46, pos + 46 + nameLen));
       if (name === "Content/score.gpif" || /\.gpif$/i.test(name)) {
        chosen = { method, compSz, lfOff };
        break;
       }
       if (!gpOnly && !chosen && !/^META-INF/i.test(name) && /\.(musicxml|xml)$/i.test(name)) {
        chosen = { method, compSz, lfOff };
       }
       pos += 46 + nameLen + extraLen + commLen;
      }
      if (!chosen || chosen.lfOff + 30 > u8.length) return "";
      const lfNameLen = dv.getUint16(chosen.lfOff + 26, true);
      const lfExtraLen = dv.getUint16(chosen.lfOff + 28, true);
      const dataStart = chosen.lfOff + 30 + lfNameLen + lfExtraLen;
      const compBytes = u8.subarray(dataStart, dataStart + chosen.compSz);
      if (chosen.method === 0) return dec.decode(compBytes);
      if (chosen.method === 8 && typeof DecompressionStream === "function") {
       const ds = new DecompressionStream("deflate-raw");
       const ab = await new Response(new Blob([compBytes]).stream().pipeThrough(ds)).arrayBuffer();
       return dec.decode(new Uint8Array(ab));
      }
     } catch (_) {}
     return "";
    }
    async function parseSymbolicGpOrMusicXml(file, forcedKind = '') {
     const u8 = new Uint8Array(await file.arrayBuffer());
     const kind = forcedKind || await sniffUniversalScoreKind(file);
     const origExt = ((file.name || '').split('.').pop() || '').toLowerCase();
     const attachOriginalSource = (sc, gpifXml = '') => {
      if (!sc) return sc;
      // GP, MusicXML divisions and MIDI ticks all decode into quarter-note offsets.
      sc.eventTimeUnit = 'quarter';
      sc._originalSourceBytes = u8;
      sc._originalSourceExt = origExt || (kind === 'gp345' ? 'gp5' : (kind === 'gpx' ? 'gpx' : (kind === 'gp_zip' ? 'gp' : (kind === 'midi' ? 'mid' : 'musicxml'))));
      sc._originalSourceName = file.name || '';
      if (gpifXml) sc._originalGpifXml = gpifXml;
      if (typeof window !== 'undefined' && window.ScoreExporter && typeof window.ScoreExporter.createScoreFingerprint === 'function') {
       sc._initialFingerprint = window.ScoreExporter.createScoreFingerprint(sc);
      }
      return sc;
     };
     if (kind === 'gp345') {
      return attachOriginalSource(parseGuitarPro345Binary(u8, file.name || 'GuitarPro.gp5'));
     }
     if (kind === 'midi') {
      return attachOriginalSource(parseStandardMidiBinary(u8, file.name || 'Score.mid'));
     }
     let xmlStr = '';
     let gpArchive=null;
     if (kind === 'gpx') {
      xmlStr = unpackGpxBcfzToGpifXml(u8);
     } else if (kind === 'gp_zip' || kind === 'mxl_zip' || kind === 'zip_any') {
      if (window.JSZip) {
       try {
        const z = await window.JSZip.loadAsync(u8);
        gpArchive=z;
        const gpif = z.file('Content/score.gpif') || z.file(/\.gpif$/i)[0];
        const mxml = z.file(/^(?!META-INF).*\.(musicxml|xml)$/i)[0];
        if (gpif) xmlStr = await gpif.async('string');
        else if (kind !== 'gp_zip' && mxml) xmlStr = await mxml.async('string');
       } catch (_) {}
      }
      if (!xmlStr) {
       xmlStr = await extractScoreXmlFromZipNative(u8, kind === 'gp_zip');
      }
     } else if (kind === 'xml') {
      xmlStr = new TextDecoder('utf-8', { fatal: false }).decode(u8);
     }
     const ext = ((file.name || '').split('.').pop() || 'GP').toLowerCase();
     const baseTitle = (file.name || '数字曲谱').replace(/\.[^.]+$/, '');
     if (!xmlStr) return null;
     const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
     if (doc.querySelector('parsererror') || (['gpx','gp_zip'].includes(kind) && doc.documentElement.localName !== 'GPIF')) return null;
     const rawTitle = ((doc.querySelector('Score > Title, work-title, movement-title') || {}).textContent || '').trim();
     const hasAuthoredTitle = typeof isRealAuthoredTitle === 'function' ? isRealAuthoredTitle(rawTitle) : Boolean(rawTitle);
     const title = hasAuthoredTitle ? rawTitle : baseTitle;
     const subArtist = ((doc.querySelector('Score > Artist, creator[type="composer"]') || {}).textContent || '').trim();
     const subTabber = ((doc.querySelector('Score > Tabber') || {}).textContent || '').trim();
     const subInstr  = ((doc.querySelector('Score > Instructions, Score > Notices') || {}).textContent || '').trim();
     let bpm = 100;
     const soundEl = doc.querySelector('sound[tempo]');
     if (soundEl && soundEl.getAttribute('tempo')) bpm = Math.round(parseFloat(soundEl.getAttribute('tempo')) || 100);
     doc.querySelectorAll('Automation').forEach((a) => {
      if (((a.querySelector('Type') || {}).textContent || '').trim() === 'Tempo') {
       const bNum = parseInt(((a.querySelector('Bar') || {}).textContent || '0').trim(), 10) || 0;
       const v = parseFloat((((a.querySelector('Value') || {}).textContent || '').trim().split(/\s+/)[0]));
       if (bNum === 0 && v >= 30 && v <= 260) bpm = Math.round(v);
      }
     });
     let beatsPerBar = 4, beatUnit = 4;
     const mxmlBeats = doc.querySelector('time > beats');
     const mxmlBeatType = doc.querySelector('time > beat-type');
     if (mxmlBeats && mxmlBeatType) {
      beatsPerBar = parseInt(mxmlBeats.textContent, 10) || 4;
      beatUnit = parseInt(mxmlBeatType.textContent, 10) || 4;
     }
     const gpTime = doc.querySelector('MasterBar > Time');
     if (gpTime && gpTime.textContent.includes('/')) {
      const [b, u] = gpTime.textContent.trim().split('/').map(Number);
      if (b && u) { beatsPerBar = b; beatUnit = u; }
     }
     const measures = [];
     let detectedCapo = 0;
     let customTuningHighToLow = null;
     let hasMultiVoice = false;
     let tracks = [];
     let totalRemarkCount = 0;
     const mxmlParts = Array.from(doc.querySelectorAll('part'));
     const drumMap = new Map();
     let xmlDrums = false, xmlPiano = false;
     if (mxmlParts.length > 0 && mxmlParts[0].querySelectorAll('measure').length > 0) {
      const definitions=new Map(Array.from(doc.querySelectorAll('score-part'),el=>[el.id,el]));
      for (const inst of doc.querySelectorAll('midi-instrument')) {
       const key = Number(inst.querySelector('midi-unpitched')?.textContent)-1;
       if (key >= 0 && key < 128) drumMap.set(inst.id, key);
      }
      for (const [partIndex,part] of mxmlParts.entries()) {
      const mxmlMeasures=Array.from(part.querySelectorAll('measure'));
      const name=definitions.get(part.id)?.querySelector('part-name')?.textContent || `轨道 ${partIndex+1}`;
      const drums=!!part.querySelector('unpitched') && !part.querySelector('pitch');
      const piano=/piano|钢琴/i.test(name) && !part.querySelector('technical > string');
      const tuning=Array.from(part.querySelectorAll('staff-details > staff-tuning')).map(el=>{
       const step=el.querySelector('tuning-step')?.textContent;
       return 12*(1+Number(el.querySelector('tuning-octave')?.textContent))+({C:0,D:2,E:4,F:5,G:7,A:9,B:11})[step]+Number(el.querySelector('tuning-alter')?.textContent||0);
      }).filter(Number.isFinite).reverse();
      const partTrack={id:part.id||String(partIndex),name,tuning,drums,capo:0,instrument:piano?'piano':drums?'drums':/贝斯|bass/i.test(name)?'bass':/尤克里里|ukulele/i.test(name)?'uke':'guitar'};
      tracks.push(partTrack);
      let divisions = 1, barQuarters = beatsPerBar * 4 / beatUnit;
      mxmlMeasures.forEach((mEl, mIdx) => {
       const numerator = Number(mEl.querySelector('attributes > time > beats')?.textContent);
       const denominator = Number(mEl.querySelector('attributes > time > beat-type')?.textContent);
       if (numerator > 0 && denominator > 0) barQuarters = numerator * 4 / denominator;
       const divEl = mEl.querySelector('attributes > divisions');
       if (divEl) divisions = Math.max(1, parseInt(divEl.textContent, 10) || 1);
       const capoEl = mEl.querySelector('attributes > staff-details > capo');
       if (capoEl) partTrack.capo = Math.max(0, parseInt(capoEl.textContent, 10) || 0);
       let curBeat = 0;
       const voiceBuckets = new Map(); // voiceId -> Event[]
       let pendingRemark = '';
       let barChord = '';
       const chordMarks = [];
       Array.from(mEl.children).forEach((child) => {
        const tag = child.tagName;
        if (tag === 'backup') {
         const d = parseFloat((child.querySelector('duration') || {}).textContent || '0') / divisions;
         curBeat = Math.max(0, curBeat - d);
        } else if (tag === 'forward') {
         const d = parseFloat((child.querySelector('duration') || {}).textContent || '0') / divisions;
         curBeat += d;
        } else if (tag === 'direction') {
         const w = ((child.querySelector('direction-type > words, direction-type > rehearsal') || {}).textContent || '').trim();
         if (w) { pendingRemark = pendingRemark ? `${pendingRemark} ${w}` : w; totalRemarkCount++; }
        } else if (tag === 'harmony') {
         const rootStep = ((child.querySelector('root > root-step') || {}).textContent || '').trim();
         const kindTxt = ((child.querySelector('kind') || {}).textContent || '').trim();
         if (rootStep) {
          const alter = Number(child.querySelector('root-alter')?.textContent || 0);
          const suffix = child.querySelector('kind')?.getAttribute('text') ?? ({major:'',minor:'m',dominant:'7','major-seventh':'maj7','minor-seventh':'m7',diminished:'dim',augmented:'aug'})[kindTxt] ?? kindTxt;
          const accidental = value => ({'-2':'♭♭','-1':'♭','1':'♯','2':'♯♯'})[value] || '';
          const bass = child.querySelector('bass > bass-step')?.textContent.trim();
          const bassAlter = Number(child.querySelector('bass-alter')?.textContent || 0);
          const name = rootStep + accidental(alter) + suffix + (bass ? '/' + bass + accidental(bassAlter) : '');
          chordMarks.push({beat:curBeat+Number(child.querySelector('offset')?.textContent||0)/divisions,name});
          if (!barChord) barChord = name;
         }
        } else if (tag === 'note') {
         if (child.querySelector('grace')) return;
         const isChord = Boolean(child.querySelector('chord'));
         const isRest = Boolean(child.querySelector('rest'));
         const vKey = ((child.querySelector('voice') || {}).textContent || '1').trim();
         if (!voiceBuckets.has(vKey)) voiceBuckets.set(vKey, []);
         const vArr = voiceBuckets.get(vKey);
         const durVal = Math.max(0.125, parseFloat((child.querySelector('duration') || {}).textContent || divisions) / divisions);
         const isTieStop = Array.from(child.querySelectorAll('tie, notations > tied')).some(t => t.getAttribute('type') === 'stop');
         const lyricTxt = ((child.querySelector('lyric > text') || {}).textContent || '').trim();
         if (isRest) {
          vArr.push({ beat: +curBeat.toFixed(4), dur: +durVal.toFixed(4), isRestEvent: true, remark: pendingRemark, notes: [] });
          pendingRemark = '';
          if (!isChord) curBeat += durVal;
          return;
         }
         let str = parseInt((child.querySelector('technical > string') || {}).textContent || '0', 10);
         let fret = parseInt((child.querySelector('technical > fret') || {}).textContent || '-1', 10);
         const stepMap = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
         const st = ((child.querySelector('pitch > step') || {}).textContent || 'E').trim();
         const oct = parseInt((child.querySelector('pitch > octave') || {}).textContent || '4', 10);
         const alt = parseInt((child.querySelector('pitch > alter') || {}).textContent || '0', 10);
         const midi = (oct + 1) * 12 + (stepMap[st] || 0) + alt;
         const drumKey = drumMap.get(child.querySelector('instrument')?.id);
         if (drumKey == null && !piano && (!str || fret < 0)) {
          const std = [64, 59, 55, 50, 45, 40];
          str = 1; fret = Math.max(0, Math.min(24, midi - std[0] - partTrack.capo));
          for (let s = 0; s < 6; s++) {
           const rf = midi - std[s] - partTrack.capo;
           if (rf >= 0 && rf <= 14) { str = s + 1; fret = rf; break; }
          }
         }
         const nObj = { midi, isTiedDest:isTieStop, noteDur:durVal };
         if (drumKey != null) Object.assign(nObj, {midi:drumKey, drumRole:gpDrumRole(drumKey)});
         else if (!piano) Object.assign(nObj, {str, fret});
         if (isChord && vArr.length && !vArr[vArr.length - 1].isRestEvent) {
          vArr[vArr.length - 1].notes.push(nObj);
         } else {
          vArr.push({ beat: +curBeat.toFixed(4), dur: +durVal.toFixed(4), remark: pendingRemark, lyric: lyricTxt, notes: [nObj] });
          pendingRemark = '';
          curBeat += durVal;
         }
        }
       });
       const m=measures[mIdx] ??= {bar:mIdx+1,row:Math.floor(mIdx/3),chord:barChord,chordMarks:[],
         effectiveBeats:barQuarters,voiceStreams:[],voiceTags:[]};
       m.chordMarks.push(...chordMarks);
       let voice=0;
       for (const stream of voiceBuckets.values()) {
        const tag=partIndex*4+voice++;
        for (const ev of stream) for (const n of ev.notes) Object.assign(n,{trackId:partTrack.id,voiceIdx:tag});
        m.voiceStreams.push(stream);
        m.voiceTags.push(tag);
       }
      });
      }
      xmlDrums=tracks.every(t=>t.drums);
      xmlPiano=tracks.every(t=>t.instrument==='piano');
      detectedCapo=tracks[0].capo;
      if (tracks[0].tuning.length>=4) customTuningHighToLow=tracks[0].tuning;
      measures.forEach((m,i)=>{
       m.isFinalBar=i===measures.length-1;
       if (m.voiceStreams.length>1) hasMultiVoice=true;
       m.events=m.mergedEvents=fusePolyphonicVoiceStreams(m.voiceStreams,m.effectiveBeats);
      });
     }
     if (!measures.length) {
      const gpTracks = Array.from(doc.querySelectorAll('Tracks > Track'));
      tracks = gpTracks.map((el,index) => ({id:el.id || String(index),name:el.querySelector('Name')?.textContent || `轨 ${index+1}`,drums:el.querySelector('PrimaryChannel')?.textContent.trim()==='9', tuning:(el.querySelector('Property[name="Tuning"] Pitches')?.textContent.trim().split(/\s+/).map(Number)||[]).reverse(), capo:Number(el.querySelector('Property[name="CapoFret"] Fret')?.textContent)||0}));
      for (const track of tracks) {
       if (!track.tuning.length && /piano|钢琴/i.test(track.name)) track.instrument='piano';
       if (track.tuning.length===4) track.instrument=track.tuning[0]<55?'bass':'uke';
      }
      const articulations = gpTracks.map(el=>Array.from(el.querySelectorAll('Articulation')).map(a=>({name:a.querySelector('Name')?.textContent, midi:Number(a.querySelector('OutputMidiNumber')?.textContent), line:Number(a.querySelector('StaffLine')?.textContent)})));
      let numStrings = 6;
      const chordNameMap = new Map();
      gpTracks.forEach((trkEl, tIdx) => {
       trkEl.querySelectorAll('Properties > Property').forEach((pEl) => {
        const pName = pEl.getAttribute('name');
        if (tIdx === 0 && pName === 'CapoFret') {
         detectedCapo = Math.max(0, parseInt(((pEl.querySelector('Fret') || {}).textContent || '0').trim(), 10) || 0);
        } else if (tIdx === 0 && pName === 'Tuning') {
         const pTxt = ((pEl.querySelector('Pitches') || {}).textContent || '').trim();
         if (pTxt) {
          const lowToHigh = pTxt.split(/\s+/).map(Number).filter(n => !Number.isNaN(n) && n > 10);
          if (lowToHigh.length >= 4) {
           numStrings = lowToHigh.length;
           customTuningHighToLow = [...lowToHigh].reverse(); // [S1..S6] high-to-low!
          }
         }
        } else if (pName === 'ChordCollection' || pName === 'ChordWorkingSet') {
         pEl.querySelectorAll('Chord').forEach((cItem) => {
          const cid = cItem.getAttribute('id');
          const cname = ((cItem.querySelector('Name') || {}).textContent || '').trim();
          if (cid !== null && cname) chordNameMap.set(cid, cname);
         });
        }
       });
      });
      let hasLetRingGlobal = false;
      const noteMap = new Map();
      doc.querySelectorAll('Notes > Note').forEach((nEl) => {
       const id = nEl.getAttribute('id');
       let str = 1, fret = 0, midi = null, isDead = false, tech = '', slideFlags = 0;
       const isLetRing = Boolean(nEl.querySelector('LetRing'));
       if (isLetRing) hasLetRingGlobal = true;
       const ties = Array.from(nEl.querySelectorAll('Tie'));
       const isTiedOrigin = ties.some(t => t.getAttribute('origin') === 'true');
       const isTiedDest   = ties.some(t => t.getAttribute('destination') === 'true');
       nEl.querySelectorAll('Properties > Property').forEach((p) => {
        const nm = p.getAttribute('name');
        if (nm === 'String') {
         const gpStr0 = parseInt(((p.querySelector('String') || p).textContent || '0').trim(), 10) || 0;
         str = Math.max(1, Math.min(numStrings, numStrings - gpStr0));
        } else if (nm === 'Fret') {
         fret = Math.max(0, parseInt(((p.querySelector('Fret') || p).textContent || '0').trim(), 10) || 0);
        } else if (nm === 'Midi') {
         const mv = parseInt(((p.querySelector('Number') || p).textContent || '').trim(), 10);
         if (!Number.isNaN(mv) && mv > 0) midi = mv;
        } else if (nm === 'Muted') {
         if (p.querySelector('Enable')) isDead = true;
        } else if (nm === 'Harmonic') {
         if (p.querySelector('Enable') || p.textContent.trim()) tech = 'harmonic';
        } else if (nm === 'HopoDestination') {
         if (p.querySelector('Enable')) tech = tech || 'hammer';
        } else if (nm === 'Slide') {
         slideFlags = Number(p.textContent.trim()) || 0;
         tech = tech || 'slide_up';
        } else if (nm === 'Bend') {
         if (p.querySelector('Enable')) tech = 'bend_full';
        } else if (nm === 'Tapped' || nm === 'LeftHandTapped') {
         if (p.querySelector('Enable')) tech = 'tap';
        }
       });
       const harmonicType=nEl.querySelector('Property[name="HarmonicType"]')?.textContent.trim();
       noteMap.set(id, { str, fret, midi, isDead, isTiedOrigin, isTiedDest, slideFlags, ghost:!!nEl.querySelector('AntiAccent'), hopoDestination:!!nEl.querySelector('Property[name="HopoDestination"] Enable'), tech:harmonicType?'harmonic':tech, harmonicType, harmonicFret:nEl.querySelector('Property[name="HarmonicFret"]')?.textContent.trim(), letRing:isLetRing, gpString:Number(nEl.querySelector('Property[name="String"] String')?.textContent||0), articulation:Number(nEl.querySelector('InstrumentArticulation')?.textContent||0) });
      });
      const rhythmMap = new Map();
      const valMap = { Whole: 4, Half: 2, Quarter: 1, Eighth: 0.5, '16th': 0.25, '32nd': 0.125, '64th': 0.0625 };
      doc.querySelectorAll('Rhythms > Rhythm').forEach((rEl) => {
       const id = rEl.getAttribute('id');
       const nv = ((rEl.querySelector('NoteValue') || {}).textContent || 'Eighth').trim();
       let d = valMap[nv] || 0.5;
       const dotEl = rEl.querySelector('AugmentationDot');
       if (dotEl) {
        const cnt = parseInt(dotEl.getAttribute('count') || '1', 10) || 1;
        d *= (cnt >= 2 ? 1.75 : 1.5);
       }
       const tupEl = rEl.querySelector('PrimaryTuplet');
       if (tupEl) {
        const num = parseInt(tupEl.getAttribute('num') || '1', 10) || 1;
        const den = parseInt(tupEl.getAttribute('den') || '1', 10) || 1;
        if (num > 0 && den > 0) d *= (den / num);
       }
       rhythmMap.set(id, d);
      });
      const beatMap = new Map();
      doc.querySelectorAll('Beats > Beat').forEach((bEl) => {
       const id = bEl.getAttribute('id');
       const rRef = (bEl.querySelector('Rhythm') || {}).getAttribute?.('ref');
       if (!rhythmMap.has(rRef)) throw Error('GP 拍子引用的时值不存在');
       const dur = rhythmMap.get(rRef);
       const isGrace = Boolean(bEl.querySelector('GraceNotes'));
       const isArp   = Boolean(bEl.querySelector('Arpeggio'));
       const dynTxt  = ((bEl.querySelector('Dynamic') || {}).textContent || '').trim().toLowerCase();
       const freeTxt = ((bEl.querySelector('FreeText') || {}).textContent || '').trim();
       const chordRef = ((bEl.querySelector('Chord') || {}).textContent || '').trim();
       const chordSym = chordRef ? (chordNameMap.get(chordRef) || '') : '';
       if (freeTxt) totalRemarkCount++;
       const nIds = (((bEl.querySelector('Notes') || {}).textContent) || '').trim().split(/\s+/).filter(Boolean);
       const notes = nIds.map(nid => {
        if (!noteMap.has(nid)) throw Error('GP 拍子引用的音符不存在');
        return {...noteMap.get(nid)};
       });
       let tech = '';
       notes.forEach(n => { if (n.tech && !tech) tech = n.tech; });
       beatMap.set(id, { dur, isGrace, isArp, dyn: dynTxt, remark: freeTxt, chordSym, tech, notes });
      });
      const voiceMap = new Map();
      doc.querySelectorAll('Voices > Voice').forEach((vEl) => {
       const bIds = (((vEl.querySelector('Beats') || {}).textContent) || '').trim().split(/\s+/).filter(Boolean);
       voiceMap.set(vEl.getAttribute('id'), bIds);
      });
      const barMap = new Map();
      doc.querySelectorAll('Bars > Bar').forEach((barEl) => {
       const vIds = (((barEl.querySelector('Voices') || {}).textContent) || '').trim().split(/\s+/).filter(Boolean);
       barMap.set(barEl.getAttribute('id'), vIds);
      });
      const lastDynByVoice = new Map();
      const tieOrigins = new Map(), slideOrigins = new Map();
      let mBeatsPerBar = beatsPerBar * 4 / beatUnit;
      doc.querySelectorAll('MasterBars > MasterBar').forEach((mbEl, mIdx) => {
       const mTimeTxt = ((mbEl.querySelector('Time') || {}).textContent || '').trim();
       if (mTimeTxt.includes('/')) {
        const [mb, mu] = mTimeTxt.split('/').map(Number);
        if (mb && mu) { mBeatsPerBar = mb * (4 / mu); }
       }
       const secLetter = ((mbEl.querySelector('Section > Letter') || {}).textContent || '').trim();
       const secText   = ((mbEl.querySelector('Section > Text') || {}).textContent || '').trim();
       const sectionLabel = [secLetter, secText].filter(Boolean).join(' · ');
       if (sectionLabel) totalRemarkCount++;
       const trackBarIds = (((mbEl.querySelector('Bars') || {}).textContent) || '').trim().split(/\s+/).filter(Boolean);
       const allStreamsInMeasure = [], voiceTags=[];
       let barChord = '';
       const chordMarks = [];
       trackBarIds.forEach((barId, trkOrder) => {
        if (barId === '-1') return;
        if (!barMap.has(barId)) throw Error('GP 音轨引用的小节不存在');
        const vIds = barMap.get(barId);
        vIds.forEach((vId, vSlotIdx) => {
         if (!vId || vId === '-1') return;
         if (!voiceMap.has(vId)) throw Error('GP 小节引用的声部不存在');
         const bIds = voiceMap.get(vId);
         if (!bIds.length) return;
         let curB = 0;
         const vEvs = [];
         let hasAnyNoteOrRemark = false;
         let pendingGrace = false;
         bIds.forEach((bid) => {
          const bObj = beatMap.get(bid);
          if (!bObj) throw Error('GP 声部引用的拍子不存在');
          if (bObj.chordSym && !tracks[trkOrder]?.drums) {
           chordMarks.push({ beat: curB, name: bObj.chordSym, trackId: tracks[trkOrder]?.id });
           if (!barChord) barChord = bObj.chordSym;
          }
          if (bObj.isGrace) { pendingGrace = true; return; }
          const d = bObj.dur;
          const voiceTag = trkOrder * 4 + vSlotIdx;
          if (bObj.notes.length > 0) {
           hasAnyNoteOrRemark = true;
           const clonedNotes = bObj.notes.map(n => {
            const track=tracks[trkOrder];
            const note={...n,str:(track?.tuning.length||numStrings)-n.gpString,trackId:track?.id,voiceIdx:voiceTag,noteDur:d};
            if(track?.instrument==='piano') {delete note.str;delete note.fret;}
            if(note.hopoDestination){
             const prior=vEvs.flatMap(e=>e.notes||[]).reverse().find(p=>p.str===note.str);
             if(prior){note.legato=prior.fret>note.fret?'pull':'hammer';if(!note.harmonicType) note.tech=note.legato;}
            }
            if(track?.drums){
             const a=articulations[trkOrder][n.articulation];
             const midi=a?.midi || n.midi;
             Object.assign(note,{midi,step:a?.line,drumName:a?.name,drumRole:gpDrumRole(midi)});
            }
            return note;
           });
           for (const note of clonedNotes) {
            if (note.drumRole) continue;
            const key = `${voiceTag}/${note.str}`;
            const origin = tieOrigins.get(key);
            if (note.isTiedDest && origin && origin.fret === note.fret) origin.noteDur += d;
            if (note.isTiedOrigin) tieOrigins.set(key, note.isTiedDest && origin?.fret === note.fret ? origin : note);
            else tieOrigins.delete(key);
            const slide = slideOrigins.get(key);
            if (slide) {
             slide.slideTargetFret = note.fret;
             if (slide.tech === 'slide_up' && slide.fret > note.fret) slide.tech = 'slide_down';
            }
            if (note.slideFlags & 3) slideOrigins.set(key, note);
            else slideOrigins.delete(key);
           }
           vEvs.push({
            beat: +curB.toFixed(4),
            dur: +d.toFixed(4),
            isRestEvent: false,
            tech: bObj.tech || '',
            grace: pendingGrace,
            arpeggio: bObj.isArp,
            dyn: (['pp','p','mp','mf','f','ff'].includes(bObj.dyn) && lastDynByVoice.get(voiceTag) !== bObj.dyn) ? (lastDynByVoice.set(voiceTag, bObj.dyn), bObj.dyn) : '',
            remark: bObj.remark || '',
            notes: clonedNotes
           });
           pendingGrace = false;
          } else {
           if (bObj.remark) hasAnyNoteOrRemark = true;
           vEvs.push({
            beat: +curB.toFixed(4),
            dur: +d.toFixed(4),
            isRestEvent: true,
            remark: bObj.remark || '',
            notes: []
           });
          }
          curB += d;
         });
         if (hasAnyNoteOrRemark || (trkOrder === 0 && vSlotIdx === 0 && vEvs.length > 0)) {
          allStreamsInMeasure.push(vEvs);
          voiceTags.push(trkOrder*4+vSlotIdx);
         }
        });
       });
       if (allStreamsInMeasure.length >= 2) hasMultiVoice = true;
       measures.push({
        bar: mIdx + 1,
        row: Math.floor(mIdx / 3),
        chord: barChord, chordMarks,
        sectionLabel,
        effectiveBeats: mBeatsPerBar,
        isFinalBar: false,
        voiceStreams: allStreamsInMeasure, voiceTags
       });
      });
      // A later measure can extend an earlier attack or supply its slide destination.
      for (const m of measures) {
       m.events = m.mergedEvents = fusePolyphonicVoiceStreams(m.voiceStreams, m.effectiveBeats);
       if (m.sectionLabel) m.events[0].sectionLabel = m.sectionLabel;
      }
      if (measures.length) measures[measures.length - 1].isFinalBar = true;
     }
     if (measures.length) {
      const subParts = [];
      if (subArtist) subParts.push(`演奏/作曲: ${subArtist}`);
      if (subTabber && subTabber !== subArtist) subParts.push(`制谱: ${subTabber}`);
      if (detectedCapo > 0) subParts.push(`Capo ${detectedCapo}品`);
      subParts.push(`${ext.toUpperCase()} ${hasMultiVoice ? '多声部全轨解析' : '数字谱解析'} · 共 ${measures.length} 小节`);
      if (totalRemarkCount > 0) subParts.push(`已提取 ${totalRemarkCount} 处谱内备注`);
      if (subInstr) subParts.push(subInstr.slice(0, 28));
      const builtScore = {
       id: `sym_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
       badge: `数字谱 · ${title.slice(0, 10)}`,
       title,
       hasAuthoredTitle,
       hasAuthoredSubtitle: Boolean(subArtist),
       sourceFileStem: baseTitle,
       subtitle: subParts.join(' · '),
       bpm,
       beatsPerBar,
       beatUnit,
       tuningKey: 'standard',
       customTuningMidi: customTuningHighToLow,
       tracks,
       hasMultiVoice,
       capo: detectedCapo,
       authority: 'tab6',
       letRing: true,
       staffKindLabel: `${ext.toUpperCase()}${hasMultiVoice ? ' 多声部谱' : ' 数字谱'}`,
       pageDataUrls: [],
       debugPages: [],
       zones: null,
       crossCheck: { status: 'verified_match', currentRate: 1.0, conflicts: [], message: hasMultiVoice ? '多声部与谱内备注精准融合完成' : '数字曲谱精准解析完成' },
       chordDiagrams: [],
       measures
      };
      if (tracks.some(t=>t.drums)) builtScore.showDrums=true;
      if (xmlDrums) Object.assign(builtScore, {onlyDrums:true, tuningKey:'drum_kit', notationKind:'drum_5', displayMode:'standard'});
      if (xmlPiano) Object.assign(builtScore, {notationKind:'staff5_only', displayMode:'standard', instrument:'piano', authority:'staff5'});
      syncScoreActiveVoiceEvents(builtScore);
      const bt=doc.querySelector('BackingTrack');
      if(bt&&gpArchive){
       const asset=Array.from(doc.querySelectorAll('Assets > Asset')).find(a=>a.id===bt.querySelector('AssetId')?.textContent.trim());
       const filePath=asset?.querySelector('EmbeddedFilePath')?.textContent.trim();
       const entry=filePath?.startsWith('Content/Assets/') && gpArchive.file(filePath);
       if(entry && /\.(mp3|wav|ogg|m4a)$/i.test(filePath)){
        const mime={mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4'}[filePath.split('.').pop().toLowerCase()];
        builtScore.backing={name:bt.querySelector('Name')?.textContent||'伴奏',muted:bt.querySelector('PlaybackState')?.textContent==='Mute',data:'data:'+mime+';base64,'+await entry.async('base64')};
       }
      }
      return attachOriginalSource(builtScore, xmlStr);
     }
     return null;
    }
    async function openPdfDocumentSafe(uint8Buf) {
     const pdfjs=await loadOfflinePdf();
     return pdfjs.getDocument({data:uint8Buf,isEvalSupported:false,useSystemFonts:false,disableFontFace:true}).promise;
    }
    let importQueue = Promise.resolve();
    function handleUserImportedFiles(fileList) {
     const files = Array.from(fileList || []);
     importQueue = importQueue.then(() => importScoreFiles(files)).catch(err => {
      setLiveImportBanner(false);
      showToast(`导入失败：${err.message || '文件无法解码'}`);
     });
     return importQueue;
    }
    async function importScoreFiles(files) {
     if (!files.length) return;
     stopPlayback();
     const pages = [], videos = [], audios = [], failures = [], imported = [];
     setLiveImportBanner(true, 16, '正在读取文件格式…');
     for (const file of files) {
      try {
       let kind = await sniffUniversalScoreKind(file);
       if (kind === 'zip_any' && window.JSZip) {
        const z = await JSZip.loadAsync(file);
        if (z.file(/^Content\/score\.gpif$/i).length) kind = 'gp_zip';
        else if (z.file('META-INF/container.xml')) kind = 'mxl_zip';
        else {
         const entries = Object.values(z.files).filter(e => !e.dir && !e.name.startsWith('__MACOSX') && !e.name.split('/').pop().startsWith('.'));
         if (!entries.length || entries.length > 24) throw Error('请使用包含 1 至 24 个文件的谱包');
         entries.sort((a,b) => a.name.localeCompare(b.name, undefined, {numeric:true}));
         for (const entry of entries) files.push(new File([await entry.async('blob')],entry.name.split('/').pop()));
         continue;
        }
       }
       if (kind === 'image' || kind === 'pdf') {pages.push({file,kind}); continue;}
       if (kind === 'video') {videos.push(file); continue;}
       if (kind === 'audio') {audios.push(file); continue;}
       if (kind === 'unknown') throw Error('无法确定曲谱格式');
       setLiveImportBanner(true, 58, `正在读取「${file.name}」的数字谱…`);
       const score = await parseSymbolicGpOrMusicXml(file, kind);
       if (!score) throw Error('未读到有效的数字曲谱');
       score.sourceFormat = kind;
       score.sourceBars = score.measures.map(m => m.events.map(e => ({beat:e.beat, notes:(e.notes||[]).map(n=>({str:n.str,fret:n.fret,trackId:n.trackId,midi:n.midi,drumRole:n.drumRole,tech:n.tech}))})));
       if (typeof window !== 'undefined' && window.WorkflowPrefs && typeof window.WorkflowPrefs.applyToScore === 'function') {
        window.WorkflowPrefs.applyToScore(score);
       }
       state.cachedVault.unshift(score);
       await persistScoreToBrowserCache(score);
       imported.push(score);
      } catch (err) {
       failures.push(`${file.name}（${err instanceof RangeError ? '文件数据不完整' : err.message || '读取失败'}）`);
      }
     }
     if (imported.length) await selectScoreById(imported[0].id);
     if (imported.length && typeof window !== 'undefined' && window.ScoreExporter && typeof window.ScoreExporter.createScoreFingerprint === 'function') {
      for (const sc of imported) {
       sc._initialFingerprint = window.ScoreExporter.createScoreFingerprint(sc);
      }
     }
     let rasterTitle = '';
     if (pages.length) {
      try {
       const recognize = window.WorkflowPrefs?.getLabBetaEnabled();
       try {
        rasterTitle = await importRasterScorePages(pages, !recognize);
       } catch (err) {
        if (!recognize) throw err;
        // Keep readable pages available for cropping, retry and manual timing.
        rasterTitle = await importRasterScorePages(pages, true);
        const original = getActiveScore();
        original.recognitionError = err.message;
        await persistScoreToBrowserCache(original);
        showToast(`原图已保留。${err.message}`);
       }
      } catch (err) {failures.push(`${pages.map(p=>p.file.name).join('、')}（${err.message || '图片或 PDF 读取失败'}）`);}
     }
     if (videos.length && typeof window !== 'undefined' && typeof window.loadLocalVideoFile === 'function') {
      window.loadLocalVideoFile(videos[0]);
     }
     if (audios.length && typeof BgmRuntime !== 'undefined' && typeof getActiveScore === 'function') {
      const activeScore = getActiveScore();
      if (activeScore) {
       try {
        setLiveImportBanner(true, 76, `正在解码 BGM 伴奏「${audios[0].name}」…`);
        const decoded = await BgmRuntime.decodeForScore(activeScore, audios[0], audios[0].name, true);
       // v29.7.0 Lossless protocol: never silently shift downbeatSec or trim on import.
       if (decoded && typeof syncVideoStudioDurationToActiveScore === 'function') {
        syncVideoStudioDurationToActiveScore(false);
       }
       if (window.JianyingTimeline && typeof window.JianyingTimeline.refresh === 'function') window.JianyingTimeline.refresh();
        if (window.TimelineDock && typeof window.TimelineDock.refresh === 'function') window.TimelineDock.refresh();
       } catch (err) {
        failures.push(`${audios[0].name}（${err.message || '音频解码失败'}）`);
       }
      }
     }
     setLiveImportBanner(false);
     const summaryParts = [];
     if (imported.length === 1) summaryParts.push(`已读取数字谱「${imported[0].title}」（${imported[0].measures.length} 小节）`);
     else if (imported.length > 1) summaryParts.push(`已读取 ${imported.length} 份数字谱`);
     if (rasterTitle) summaryParts.push(`已收录图谱「${rasterTitle}」`);
     if (videos.length) summaryParts.push(`已载入参考视频「${videos[0].name}」`);
     if (audios.length) summaryParts.push(`已载入 BGM「${audios[0].name}」`);
     const summary = summaryParts.join('，');
     if (failures.length) showToast(`${summary ? summary + '。' : ''}导入失败：${failures.join('、')}`);
     else if (imported.length || videos.length || audios.length) showToast(summary);
     if (typeof window !== 'undefined' && window.WorkbenchShell && typeof window.WorkbenchShell.onImportCompleted === 'function') {
      window.WorkbenchShell.onImportCompleted({
       scoreCount: imported.length + (rasterTitle ? 1 : 0),
       videoCount: videos.length,
       audioCount: audios.length
      });
     }
    }
    async function importRasterScorePages(pages, matteOnly=false, appendTo=null, scanOnly=false, extractedText='') {
     const first = pages[0].file;
     try {
      const pageCanvases = [];
      const pageDataUrls = [];
       const pageScans = [];
       let scanBar = 1, scanRow = 0;
       function processRasterPage(canvas, preview, source) {
        if (matteOnly) {
         try {pageCanvases.push(locateMatteBars(canvas,pageCanvases.length,source));}
         finally {canvas.width=canvas.height=0;}
         return;
        }
        canvas.detailImage = source;
        canvas.drumSource = preview;
        try {
         const res = runUniversalJsOmrOnCanvas(canvas, pageScans.length, scanBar, scanRow, pageScans.at(-1));
         pageScans.push(res);
         scanBar += res.measures.length;
         scanRow += Math.max(1, res.systemsCount);
        } finally {
         canvas.width = canvas.height = 0;
         preview.width = preview.height = 0;
        }
       }
      let pdfExtractedText = extractedText;
      for (const [fIdx, {file:curFile, kind:curKind}] of pages.entries()) {
       if (curKind === 'pdf') {
        const buf = new Uint8Array(await curFile.arrayBuffer());
        const pdf = await openPdfDocumentSafe(buf);
        if (!pdf) throw new Error('PDF 解析失败');
        if(pdf.numPages>24){await pdf.destroy(); throw Error('此 PDF 超过 24 页，请分段导入');}
        const maxPages = pdf.numPages;
        try {
        for (let p = 1; p <= maxPages; p++) {
         setLiveImportBanner(true, 20 + Math.round((p / maxPages) * 26), `1. 正在超清矢量渲染 PDF 第 ${p}/${maxPages} 页...`);
         await nextPaint();
         const page = await pdf.getPage(p);
          const {fnArray,argsArray} = await page.getOperatorList();
          const {OPS} = await loadOfflinePdf();
          const missingFont = fnArray.some((op,i)=>op===OPS.setFont && page.commonObjs.get(argsArray[i][0])?.missingFile);
          if (missingFont) throw Error(`PDF 第 ${p} 页缺少内嵌字体。请从原应用重新导出嵌入字体的 PDF，或导出为图片后导入。`);
         try {
          const tc = await page.getTextContent();
          pdfExtractedText += ' ' + tc.items.map(i => i.str).join(' ');
         } catch (_) {}
         const isIOSDev = Boolean(state.hwProfile && state.hwProfile.isIOS);
         const vp0 = page.getViewport({ scale: 1.0 });
         const hdTargetW = isIOSDev ? 2048 : 2600;
         const hdScale = Math.max(1.8, Math.min(3.6, hdTargetW / Math.max(400, vp0.width)));
         const vpHd = page.getViewport({ scale: hdScale });
         const hdCnv = document.createElement('canvas');
         hdCnv.width = Math.round(vpHd.width);
         hdCnv.height = Math.round(vpHd.height);
         const hdCtx = hdCnv.getContext('2d');
         hdCtx.fillStyle = '#FFFFFF';
         hdCtx.fillRect(0, 0, hdCnv.width, hdCnv.height);
         await page.render({ canvasContext: hdCtx, viewport: vpHd }).promise;
         pageDataUrls.push(hdCnv.toDataURL('image/png'));
         const omrScale = Math.min(1.0, 1400 / Math.max(1, hdCnv.width));
         const omrCnv = document.createElement('canvas');
         omrCnv.width = Math.round(hdCnv.width * omrScale);
         omrCnv.height = Math.round(hdCnv.height * omrScale);
          omrCnv.getContext('2d', {willReadFrequently:true}).drawImage(hdCnv, 0, 0, omrCnv.width, omrCnv.height);
          processRasterPage(omrCnv, hdCnv, hdCnv);
          if (matteOnly) hdCnv.width = hdCnv.height = 0;
         page.cleanup();
        }
        } finally { await pdf.destroy(); }
       } else if (curKind === 'image') {
        setLiveImportBanner(true, 22 + Math.round(((fIdx + 1) / pages.length) * 22), `1. 正在解码第 ${fIdx + 1}/${pages.length} 个曲谱页面...`);
        await nextPaint();
        let img = typeof createImageBitmap === 'function' ? await createImageBitmap(curFile).catch(()=>null) : null;
        if (!img) {
        let rawDataUrl = URL.createObjectURL(curFile);
        try {
         img = await new Promise((res, rej) => {
          const im = new Image();
          im.onload = () => res(im);
          im.onerror = rej;
          im.src = rawDataUrl;
         });
        } catch (_) {
         if (window.heic2any) {
          const converted = await window.heic2any({ blob: curFile, toType: 'image/jpeg', quality: 0.94 });
          const blobItem = Array.isArray(converted) ? converted[0] : converted;
          URL.revokeObjectURL(rawDataUrl);
          rawDataUrl = URL.createObjectURL(blobItem);
          img = await new Promise((res, rej) => {
           const im = new Image();
           im.onload = () => res(im);
           im.onerror = rej;
           im.src = rawDataUrl;
          });
         } else {
          continue;
         }
        } finally {
         URL.revokeObjectURL(rawDataUrl);
        }
        }
        const isIOSDev = Boolean(state.hwProfile && state.hwProfile.isIOS);
        const origW = img.naturalWidth || img.width;
        const origH = img.naturalHeight || img.height;
        const maxHdDim = Math.max(origW, origH);
        const hdCap = isIOSDev ? 2048 : 2560;
        const hdKeepScale = maxHdDim > hdCap ? (hdCap / maxHdDim) : 1.0;
        const hdCnv = document.createElement('canvas');
        hdCnv.width = Math.max(200, Math.round(origW * hdKeepScale));
        hdCnv.height = Math.max(150, Math.round(origH * hdKeepScale));
        const hdCtx = hdCnv.getContext('2d', {willReadFrequently:true});
        hdCtx.fillStyle = '#FFFFFF';
        hdCtx.fillRect(0, 0, hdCnv.width, hdCnv.height);
        hdCtx.drawImage(img, 0, 0, hdCnv.width, hdCnv.height);
        if (!scanOnly) pageDataUrls.push(!/hei[cf]/i.test(curFile.type+' '+curFile.name) ? await readFileAsDataURL(curFile) : hdCnv.toDataURL('image/jpeg', 0.92));
        const omrKeepScale = maxHdDim > 1800 ? (1500 / maxHdDim) : 1.0;
        const cnv = document.createElement('canvas');
        cnv.width = Math.max(200, Math.round(origW * omrKeepScale));
        cnv.height = Math.max(150, Math.round(origH * omrKeepScale));
        const c2d = cnv.getContext('2d', {willReadFrequently:true});
        c2d.fillStyle = '#FFFFFF';
        c2d.fillRect(0, 0, cnv.width, cnv.height);
        c2d.drawImage(img, 0, 0, cnv.width, cnv.height);
        try {processRasterPage(cnv, hdCnv, img);}
        finally {
         if (matteOnly) hdCnv.width = hdCnv.height = 0;
         if (img.close) img.close();
         else img.removeAttribute('src');
        }
       }
      }
      if (!pageCanvases.length && !pageScans.length) {
       throw Error('未读到有效的曲谱页面');
      }
      if(matteOnly) return saveMattePages(first.name,pageCanvases,pageDataUrls,appendTo,pdfExtractedText);
      setLiveImportBanner(true, 52, '2. 正在执行全宽谱线过滤、连谱左竖线配对与共同小节切分...');
      await nextPaint();
      const allMeasures = [];
      const debugPages = [];
      let firstHeader = null;
      let firstZones = null;
      let staffKindLabel = '';
      let detectedNotationKind = 'coupled_5_6';
      let detectedBeatsPerBar = 4;
      let detectedBeatUnit = 4;
      let detectedKeySharps = 0;
      for (const res of pageScans) {
       if (!firstHeader) {
        firstHeader = res.header;
        detectedNotationKind = res.notationKind || 'coupled_5_6';
        detectedBeatsPerBar = res.beatsPerBar || 4;
        detectedBeatUnit = res.beatUnit || 4;
        detectedKeySharps = res.keySharps || 0;
       } else {
        if (!firstHeader.bpm && res.header.bpm) firstHeader.bpm = res.header.bpm;
        if (!firstHeader.capo && res.header.capo) firstHeader.capo = res.header.capo;
        if (firstHeader.tuningKey === 'standard' && res.header.tuningKey !== 'standard') firstHeader.tuningKey = res.header.tuningKey;
       }
       if (!firstZones) firstZones = res.zones;
       if (!staffKindLabel) staffKindLabel = res.staffKindLabel;
       debugPages.push(res.debugOverlays);
       res.measures.forEach((m) => {
        m.isFinalBar = false;
        allMeasures.push(m);
       });
      }
      if (allMeasures.length > 0) allMeasures[allMeasures.length - 1].isFinalBar = true;
      setLiveImportBanner(true, 90, '4. 正在执行五线谱 × 六线谱双轨音高交叉对账与特调校验...');
      await nextPaint();
      let finalBpm = (firstHeader && firstHeader.bpm) ? firstHeader.bpm : null;
      if (!finalBpm && pdfExtractedText) {
       const m = pdfExtractedText.match(/=\s*(\d{2,3})/);
       if (m) {
        const v = parseInt(m[1], 10);
        if (v >= 40 && v <= 235) finalBpm = v;
       }
      }
      if (!finalBpm) {
       const defaultBpmMap = { vocal_tab_pluck: 72, vocal_tab_hybrid: 76, tab_only: 76, ukulele_4: 76, jianpu_grand: 80, jianpu: 82, drum_5: 88, coupled_5_6: 92, staff5_only: 96 };
       finalBpm = defaultBpmMap[detectedNotationKind] || 80;
      }
      let tuningVal = (firstHeader && firstHeader.tuningKey) || 'standard';
      let capoVal = (firstHeader && firstHeader.capo) || 0;
      const crossCheck = verifyAndInferTuningCrossStaff(allMeasures, tuningVal, capoVal);
      const cleanTitle = (first.name || '导入曲谱').replace(/\.[^.]+$/, '') || '未命名曲谱';
      const totalEvs = allMeasures.reduce((s, m) => s + m.events.length, 0);
      const newId = `score_${Date.now()}`;
      const newScore = {
       id: newId,
       badge: `${cleanTitle.slice(0, 12)}`,
       title: cleanTitle,
       hasAuthoredTitle: false,
       hasAuthoredSubtitle: false,
       sourceFileStem: cleanTitle,
       subtitle: `${staffKindLabel} · ${detectedBeatsPerBar}/${detectedBeatUnit}拍 · 共 ${allMeasures.length} 小节 ${totalEvs} 音符${capoVal ? ` · Capo ${capoVal}` : ''}`,
       bpm: finalBpm,
       beatsPerBar: detectedBeatsPerBar,
       beatUnit: detectedBeatUnit,
       keySharps: detectedKeySharps,
       notationKind: detectedNotationKind,
       tuningKey: tuningVal,
       capo: capoVal,
       authority: detectedNotationKind === 'staff5_only' ? 'staff5' : 'tab6',
       letRing: true,
       staffKindLabel,
       headerTitleBox: firstHeader && firstHeader.titleNormBox ? firstHeader.titleNormBox : null,
       bpmAutoAssigned: !(firstHeader && firstHeader.bpm),
       zones: firstZones,
       beatVerifySummary: {
        totalBars: allMeasures.length,
        conservedBars: allMeasures.filter(m => Math.abs((m.beatSum || detectedBeatsPerBar) - (m.effectiveBeats || detectedBeatsPerBar)) <= 0.05).length,
        pickupBars: allMeasures.filter(m => m.verifyStatus === 'pickup_exact').length,
        pass2RepairedBars: allMeasures.filter(m => m.verifyStatus === 'pass2_repaired').length
       },
       crossCheck,
       pageDataUrls,
       debugPages,
       chordDiagrams: [],
       measures: allMeasures,
       savedAt: Date.now()
      };
      if (!hasScoreNotes(newScore.measures)) throw Error('未识别到可演奏的音符。请换用清晰、完整的谱页，或导入 GP、MusicXML。');
      markRecognizedScore(newScore, 'both');
      if (scanOnly) return newScore;
      window.WorkflowPrefs?.applyToScore(newScore);
      if (detectedNotationKind === 'ukulele_4') {
       state.timbre = 'ukulele';
       const tSel = document.getElementById('guitarTimbreSelect');
       if (tSel) tSel.value = 'ukulele';
      }
      state.staffMode = newScore.displayMode;
      document.querySelectorAll('.staff-mode-btn').forEach(x => {
       x.className = x.dataset.staff === state.staffMode
        ? 'staff-mode-btn py-1.5 rounded-lg bg-[#1D1D1F] text-white text-[10.5px] font-medium'
        : 'staff-mode-btn py-1.5 rounded-lg bg-white text-[#1D1D1F] text-[10.5px] font-medium border border-black/[0.06]';
      });
      refreshAllScoreChordsAndDiagrams(newScore);
      state.cachedVault.unshift(newScore);
      await hydrateScoreImages(newScore);
      await persistScoreToBrowserCache(newScore);
      state.showCompareSplit = true;
      state.origZoomMode = 'rowlock';
      document.getElementById('liveOriginalCompareBar').classList.remove('hidden');
      syncCompareButtonUI();
      await selectScoreById(newId);
      renderManualEditorPanel();
      await runDualGearTextAndLyricOcrOnScore(newScore, false);
      setLiveImportBanner(true, 100, '四阶全谱种识别与逐行对齐完成！');
      showToast(`已识别 ${allMeasures.length} 小节，请对照原图试听校对`);
      return cleanTitle;
     } catch (err) {
      if (err.name==='PasswordException') throw Error('PDF 已加密，请导入已解锁的副本');
      throw err;
     }
    }
    async function exportFrameExactVideo() {
     if (state.isExporting) return;
     try {await loadScoreFonts();}
     catch (error) {showToast(`导出失败：${error.message}`);return;}
     stopPlayback();
     const score = getActiveScore();
     const imgs = await hydrateScoreImages(score);
     const prevRenderSource = state.renderSource;
     const prevCameraMode = state.cameraMode;
     const prevThemeForExp = state.theme;
     if(score.matteOnly || (score.rasterView==='both' && state.exportSourceMode==='rebuild')) {
      state.renderSource='raw_alpha_dark';state.cameraMode='page';
     } else if (state.exportSourceMode === 'standing_fx') {
      state.renderSource = 'engraved';
      state.cameraMode = 'standing';
      if (state.exportPreset === 'webm-alpha' && state.theme !== 'alpha-ink' && state.theme !== 'alpha-light') {
       state.theme = 'alpha-light';
      }
     } else if (state.exportSourceMode === 'raw_alpha_white' && imgs.length > 0) {
      state.renderSource = state.theme === 'alpha-ink' ? 'raw_alpha_dark' : 'raw_alpha_white';
      if (state.exportPreset === 'mp4-h264' && state.theme === 'paper-white') {
       state.theme = 'screen-black';
      }
     } else if (state.exportSourceMode === 'rawslice' && imgs.length > 0) {
      state.renderSource = 'rawslice';
     } else if (state.exportSourceMode === 'dualsplit' && imgs.length > 0) {
      state.renderSource = 'dualsplit';
     } else {
      state.renderSource = 'engraved';
      if ((state.exportSourceMode === 'rawslice' || state.exportSourceMode === 'raw_alpha_white') && !imgs.length) {
       showToast('当前为内置数字曲谱无原图，已自动使用高清重构谱面导出');
      }
     }
     const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
     let targetH = Number(state.exportRes) || 1080;
     const aspect = state.ratioW / Math.max(0.1, state.ratioH);
     let outH = Math.round(targetH / 2) * 2;
     let outW = Math.round((outH * aspect) / 2) * 2;
     if (isIOS && Math.max(outW, outH) > 1920) {
      const shrink = 1920 / Math.max(outW, outH);
      outW = Math.max(320, Math.round((outW * shrink) / 2) * 2);
      outH = Math.max(320, Math.round((outH * shrink) / 2) * 2);
     }
     if (state.exportPreset === 'png-sheet') {
      const snap = document.createElement('canvas');
      snap.width = outW; snap.height = outH;
      try {withExportFonts(() => renderFrameDeterministic(state.currentTimeSec, snap, snap.getContext('2d', { alpha: true })));}
      catch (error) {showToast(`导出失败：${error.message}`);return;}
      finally {state.renderSource = prevRenderSource; state.cameraMode = prevCameraMode; state.theme = prevThemeForExp;}
      snap.toBlob((b) => {
       if (!b) return;
       const fn = `${score.title}_${outW}x${outH}.png`;
       triggerDownloadOrShare(b, fn, 'image/png');
       showToast(`已导出 ${outW}×${outH} 高清曲谱 PNG`);
      }, 'image/png');
      return;
     }
     const fps = Number(state.exportFps) || 30;
     const secPerBar = meterPulseSeconds(score) * score.beatsPerBar;
     const startSec = state.countInEnabled ? -secPerBar : 0;
     const endSec = getExactScoreDurationSec(score);
     const exactTotalSec = Math.max(1.0, endSec - startSec);
     const totalFrames = Math.max(20, Math.round(exactTotalSec * fps));
     const isWebmAlpha = state.exportPreset === 'webm-alpha';
     const prevTheme = state.theme;
     if (isWebmAlpha && (state.theme === 'paper-white' || state.theme === 'warm-cream')) {
      state.theme = 'alpha-ink';
     }
     state.isExporting = true;
     state.cancelExportRequested = false;
     const pBox = document.getElementById('exportProgressBox');
     const pBar = document.getElementById('exportProgressBar');
     const pPct = document.getElementById('exportPercentText');
     const pStatus = document.getElementById('exportStatusText');
     const btnTxt = document.getElementById('exportBtnText');
     const btnCancel = document.getElementById('btnCancelExport');
     const btnShare = document.getElementById('btnShareLastExport');
     pBox.classList.remove('hidden');
     btnCancel.classList.remove('hidden');
     btnShare.classList.add('hidden');
     btnShare.classList.remove('flex');
     pBar.style.width = '1%';
     pPct.textContent = '1%';
     pStatus.textContent = `初始化防崩编码器 (${outW}×${outH} @ ${fps}fps)...`;
     btnTxt.textContent = `正在稳态导出 (${totalFrames}帧)...`;
     await new Promise(r => setTimeout(r, 24));
     const off = document.createElement('canvas');
     off.width = outW; off.height = outH;
     const offCtx = off.getContext('2d', { alpha: true, willReadFrequently: false });
     try {
      const canUseMp4WebCodecs = !isWebmAlpha && ('VideoEncoder' in window) && window.Mp4Muxer;
      const canUseWebmWebCodecs = isWebmAlpha && ('VideoEncoder' in window) && window.WebMMuxer;
      if (canUseMp4WebCodecs || canUseWebmWebCodecs) {
       let muxer = null, ext = 'mp4', mime = 'video/mp4', encoderConfig = null;
       const safeBitrate = isIOS ? 5_000_000 : 8_000_000;
       if (canUseMp4WebCodecs) {
        const avcCandidates = ['avc1.42001f', 'avc1.4d0028', 'avc1.640028', 'avc1.42E01E'];
        let chosenCfg = null;
        for (const cStr of avcCandidates) {
         try {
          const candidate = { codec: cStr, width: outW, height: outH, bitrate: safeBitrate, framerate: fps };
          const sup = await VideoEncoder.isConfigSupported(candidate);
          if (sup && sup.supported) { chosenCfg = candidate; break; }
         } catch (_) {}
        }
        if (!chosenCfg) throw new Error('AVC_UNSUPPORTED_FALLBACK_TO_RECORDER');
        muxer = new window.Mp4Muxer.Muxer({
         target: new window.Mp4Muxer.ArrayBufferTarget(),
         video: { codec: 'avc', width: outW, height: outH },
         fastStart: 'in-memory'
        });
        encoderConfig = chosenCfg;
        ext = 'mp4'; mime = 'video/mp4';
       } else {
        let vpCfg = { codec: 'vp09.00.10.08', width: outW, height: outH, bitrate: safeBitrate, framerate: fps, alpha: isWebmAlpha ? 'keep' : 'discard' };
        try {
         const sup = await VideoEncoder.isConfigSupported(vpCfg);
         if (!sup || !sup.supported) vpCfg = { codec: 'vp8', width: outW, height: outH, bitrate: safeBitrate, framerate: fps };
        } catch (_) {
         vpCfg = { codec: 'vp8', width: outW, height: outH, bitrate: safeBitrate, framerate: fps };
        }
        muxer = new window.WebMMuxer.Muxer({
         target: new window.WebMMuxer.ArrayBufferTarget(),
         video: { codec: vpCfg.codec.startsWith('vp09') ? 'V_VP9' : 'V_VP8', width: outW, height: outH, frameRate: fps, alpha: isWebmAlpha }
        });
        encoderConfig = vpCfg;
        ext = 'webm'; mime = 'video/webm';
       }
       let encErr = null;
       const encoder = new VideoEncoder({
        output: (chunk, meta) => { try { muxer.addVideoChunk(chunk, meta); } catch (e) { encErr = e; } },
        error: (e) => { encErr = e; }
       });
       encoder.configure(encoderConfig);
       const frameDurUs = Math.round(1_000_000 / fps);
       const maxQueueDepth = isIOS ? 2 : 4;
       for (let i = 0; i < totalFrames; i++) {
        if (state.cancelExportRequested || encErr) break;
        let guardWait = 0;
        while (encoder.encodeQueueSize > maxQueueDepth && guardWait < 120) {
         await new Promise(r => setTimeout(r, 8));
         guardWait++;
        }
        const simTime = startSec + (i / fps);
        withExportFonts(() => renderFrameDeterministic(simTime, off, offCtx));
        const vf = new VideoFrame(off, {
         timestamp: Math.round(i * (1_000_000 / fps)),
         duration: frameDurUs
        });
        encoder.encode(vf, { keyFrame: i % fps === 0 });
        vf.close();
        if (i % 4 === 0 || i === totalFrames - 1) {
         const pct = Math.min(99, Math.max(1, Math.round(((i + 1) / totalFrames) * 100)));
         pBar.style.width = `${pct}%`;
         pPct.textContent = `${pct}%`;
         pStatus.textContent = `稳态编码 ${i + 1}/${totalFrames} 帧 (队列 ${encoder.encodeQueueSize} · 零内存堆积)...`;
         await new Promise(r => setTimeout(r, 0));
        }
       }
       if (state.cancelExportRequested) {
        try { encoder.close(); } catch (_) {}
        showToast('已取消视频导出');
        return;
       }
       if (encErr) throw encErr;
       pStatus.textContent = '正在封装视频容器头...';
       await encoder.flush();
       encoder.close();
       muxer.finalize();
       const buffer = muxer.target.buffer;
       const outBlob = new Blob([buffer], { type: mime });
       const outName = `${score.title}_${state.exportSourceMode === 'rawslice' ? '原图指针' : '高清重构谱'}_${score.bpm}BPM.${ext}`;
       pBar.style.width = '100%';
       pPct.textContent = '100%';
       triggerDownloadOrShare(outBlob, outName, mime);
       showToast(`导出成功！(${outW}×${outH} · ${exactTotalSec.toFixed(1)}秒)`);
      } else {
       throw new Error('FALLBACK_TO_MEDIARECORDER');
      }
     } catch (fallbackReason) {
      if (fallbackReason.message.startsWith('离线字体')) {
       showToast(`导出失败：${fallbackReason.message}`);
      } else if (!state.cancelExportRequested) {
       try {
        const stream = off.captureStream(Math.min(30, fps));
        const mimes = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
        const mType = mimes.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
        const chunks = [];
        const rec = mType ? new MediaRecorder(stream, { mimeType: mType, videoBitsPerSecond: 4_500_000 }) : new MediaRecorder(stream);
        rec.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
        await new Promise((resolve, reject) => {
         rec.onstop = resolve;
         rec.start(250);
         const tStartWall = performance.now();
         const timer = setInterval(() => {
          if (state.cancelExportRequested) {
           clearInterval(timer);
           rec.stop();
           return;
          }
          const elapsed = (performance.now() - tStartWall) / 1000;
          const pct = Math.min(99, Math.round((elapsed / exactTotalSec) * 100));
          pBar.style.width = `${pct}%`;
          pPct.textContent = `${pct}%`;
          pStatus.textContent = `兼容模式同步录制 ${elapsed.toFixed(1)}s / ${exactTotalSec.toFixed(1)}s...`;
          try {withExportFonts(() => renderFrameDeterministic(startSec + Math.min(elapsed, exactTotalSec), off, offCtx));}
          catch (error) {clearInterval(timer);rec.stop();stream.getTracks().forEach(track=>track.stop());reject(error);return;}
          if (elapsed >= exactTotalSec) {
           clearInterval(timer);
           rec.stop();
          }
         }, Math.round(1000 / 30));
        });
        if (!state.cancelExportRequested && chunks.length > 0) {
         const finalMime = mType || 'video/mp4';
         const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
         const outBlob = new Blob(chunks, { type: finalMime });
         const outName = `${score.title}_${score.bpm}BPM.${ext}`;
         pBar.style.width = '100%';
         pPct.textContent = '100%';
         triggerDownloadOrShare(outBlob, outName, finalMime);
         showToast(`导出完成 (${exactTotalSec.toFixed(1)}秒)`);
        }
       } catch (recErr) {
        console.error(recErr);
        showToast(recErr.message.startsWith('离线字体') ? `导出失败：${recErr.message}` : '当前内置预览容器限制视频写入，建议在 Safari 或 Chrome 中打开网页导出');
       }
      }
     } finally {
      off.width = 0; off.height = 0; // Immediately release GPU backing texture on iOS!
      state.theme = prevTheme;
      state.renderSource = prevRenderSource; state.cameraMode = prevCameraMode; state.theme = prevThemeForExp;
      state.isExporting = false;
      btnCancel.classList.add('hidden');
      btnTxt.textContent = '立即按精确 BPM 导出视频';
      setTimeout(() => { pBox.classList.add('hidden'); pBar.style.width = '0%'; }, 1500);
      syncTransportUI();
     }
    }
    function triggerDownloadOrShare(blob, filename, mimeType) {
     try {
      const fileObj = new File([blob], filename, { type: mimeType || blob.type || 'video/mp4' });
      state.lastExportedFileObj = fileObj;
      if (navigator.canShare && navigator.canShare({ files: [fileObj] })) {
       const btnShare = document.getElementById('btnShareLastExport');
       btnShare.classList.remove('hidden');
       btnShare.classList.add('flex');
      }
     } catch (_) {}
     triggerDownload(blob, filename);
    }
    function drawCalibrationPreviewCanvas(score) {
     const imgs = loadedPageImagesMap.get(score.id) || [];
     const cnv = document.getElementById('calibImageCanvas');
     const emptyHint = document.getElementById('calibEmptyImgHint');
     if (!imgs.length) {
      cnv.classList.add('hidden');
      emptyHint.classList.remove('hidden');
      return;
     }
     emptyHint.classList.add('hidden');
     cnv.classList.remove('hidden');
     const img = imgs[0];
     const iw = img.naturalWidth || img.width;
     const ih = img.naturalHeight || img.height;
     cnv.width = iw;
     cnv.height = ih;
     const dc = cnv.getContext('2d');
     dc.drawImage(img, 0, 0, iw, ih);
     if (score.zones) {
      dc.save();
      dc.strokeStyle = 'rgba(139, 92, 246, 0.80)';
      dc.fillStyle = 'rgba(139, 92, 246, 0.05)';
      dc.setLineDash([6, 4]);
      dc.lineWidth = 2;
      const zy0 = score.zones.headerTopNorm * ih;
      const zh = (score.zones.headerBotNorm - score.zones.headerTopNorm) * ih;
      dc.fillRect(iw * 0.03, zy0, iw * 0.94, zh);
      dc.strokeRect(iw * 0.03, zy0, iw * 0.94, zh);
      dc.setLineDash([]);
      dc.fillStyle = '#7C3AED';
      dc.font = '700 13px Inter, sans-serif';
      dc.fillText('1. 谱头信息区 (标题 / 调弦 / Capo / BPM / 和弦图)', iw * 0.04, Math.max(18, zy0 + 18));
      dc.restore();
     }
     const ovs = (score.debugPages && score.debugPages[0]) || [];
     ovs.forEach((ov, sysIdx) => {
      if (ov.staff5Norm) {
       dc.strokeStyle = 'rgba(16, 185, 129, 0.85)'; dc.lineWidth = 1.6;
       ov.staff5Norm.forEach((yn) => { dc.beginPath(); dc.moveTo(ov.xLeftNorm * iw, yn * ih); dc.lineTo(ov.xRightNorm * iw, yn * ih); dc.stroke(); });
      }
      if (ov.tabNorm) {
       dc.strokeStyle = 'rgba(0, 113, 227, 0.85)'; dc.lineWidth = 1.6;
       ov.tabNorm.forEach((yn) => { dc.beginPath(); dc.moveTo(ov.xLeftNorm * iw, yn * ih); dc.lineTo(ov.xRightNorm * iw, yn * ih); dc.stroke(); });
      }
      if (ov.barlinesNorm) {
       dc.strokeStyle = 'rgba(239, 68, 68, 0.88)'; dc.lineWidth = 2.2;
       const y0 = ov.staff5Norm ? ov.staff5Norm[0] : (ov.tabNorm ? ov.tabNorm[0] : 0.2);
       const y1 = ov.tabNorm ? ov.tabNorm[ov.tabNorm.length - 1] : (ov.staff5Norm ? ov.staff5Norm[4] : 0.5);
       ov.barlinesNorm.forEach((xn) => { dc.beginPath(); dc.moveTo(xn * iw, y0 * ih - 6); dc.lineTo(xn * iw, y1 * ih + 6); dc.stroke(); });
       dc.fillStyle = '#0071E3';
       dc.font = '700 12px Inter, sans-serif';
       dc.fillText(`2. 连谱第 ${sysIdx + 1} 行 (${ov.kind === 'coupled_5_6' ? '5线+6线共行' : '单谱表'})`, ov.xLeftNorm * iw + 4, y0 * ih - 10);
      }
     });
    }
    async function openCalibrationWorkbench() {
     stopPlayback();
     const score = getActiveScore();
     await hydrateScoreImages(score);
     score.crossCheck = verifyAndInferTuningCrossStaff(score.measures, score.tuningKey, score.capo);
     const modal = document.getElementById('modalCalibration');
     modal.classList.remove('hidden');
     modal.classList.add('flex');
     document.getElementById('calibBpmInput').value = score.bpm;
     const totB = (score.measures || []).length;
     const okB = (score.measures || []).filter(m => {
      const tgt = getMeasureEffectiveBeats(m, score);
      const sm = (m.leadingRestBeats || 0) + (m.events || []).reduce((a, e) => a + (e.dur || 0), 0);
      return Math.abs(sm - tgt) <= 0.06;
     }).length;
     document.getElementById('calibStaffTypeReadout').textContent = `${score.staffKindLabel || '连谱'} · 节拍守恒 ${okB}/${totB} 小节`;
     const tPreset = TUNING_PRESETS[score.tuningKey] || TUNING_PRESETS.standard;
     document.getElementById('calibTuningReadout').textContent = `${tPreset.name}${score.capo ? ` · Capo ${score.capo}` : ''}`;
     const cc = score.crossCheck;
     const ccReadout = document.getElementById('calibCrossCheckReadout');
     const toolbar = document.getElementById('modalConflictToolbar');
     const btnModInf = document.getElementById('btnModalApplyInferred');
     if (cc.status === 'tuning_mismatch_detected') {
      ccReadout.className = 'font-semibold text-[12px] text-amber-600 mt-1';
      ccReadout.textContent = `[提示] 特调偏移 (${(cc.currentRate * 100).toFixed(0)}% → ${(cc.inferredRate * 100).toFixed(0)}%)`;
      toolbar.classList.remove('hidden');
      document.getElementById('modalConflictDesc').textContent = cc.message;
      btnModInf.classList.remove('hidden');
      btnModInf.textContent = `套用 ${cc.inferredTuningName}${cc.inferredCapo ? ` · Capo ${cc.inferredCapo}` : ''}`;
     } else if (cc.conflicts && cc.conflicts.length > 0) {
      ccReadout.className = 'font-semibold text-[12px] text-amber-600 mt-1';
      ccReadout.textContent = `吻合 ${(cc.currentRate * 100).toFixed(0)}% · ${cc.conflicts.length}处待核`;
      toolbar.classList.remove('hidden');
      document.getElementById('modalConflictDesc').textContent = cc.message;
      btnModInf.classList.add('hidden');
     } else {
      ccReadout.className = 'font-semibold text-[12px] text-emerald-600 mt-1';
      ccReadout.textContent = `${(cc.currentRate * 100).toFixed(0)}% 双轨对齐`;
      toolbar.classList.add('hidden');
     }
     drawCalibrationPreviewCanvas(score);
     renderEditableMeasureCards(score);
    }
    function recomputeMeasureSequentialBeats(m) {
     let bCur = m.leadingRestBeats || 0;
     m.events.forEach((e) => {
      e.beat = +bCur.toFixed(4);
      bCur += e.dur;
     });
    }
    function renderEditableMeasureCards(score) {
     const container = document.getElementById('calibMeasureCards');
     container.innerHTML = '';
     const midiArr = getTuningMidiArray(score);
     score.measures.forEach((m, mIdx) => {
      const effTarget = getMeasureEffectiveBeats(m, score);
      const sumBeats = (m.leadingRestBeats || 0) + m.events.reduce((s, e) => s + e.dur, 0);
      const vTag = m.verifyStatus === 'pickup_exact'
       ? `<span class="px-1.5 py-0.5 rounded bg-sky-500/12 text-sky-700 text-[10px] font-semibold">弱起守恒</span>`
       : (m.verifyStatus === 'pass2_repaired'
         ? `<span class="px-1.5 py-0.5 rounded bg-[#0071E3]/12 text-[#0071E3] text-[10px] font-semibold">二层耦合重验</span>`
         : `<span class="px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 text-[10px] font-semibold">一层直通守恒</span>`);
      const card = document.createElement('div');
      card.className = 'p-3 rounded-2xl border border-black/[0.07] bg-[#F5F5F7]/75 space-y-2';
      const head = document.createElement('div');
      head.className = 'flex items-center justify-between text-[12px] flex-wrap gap-1';
      head.innerHTML = `
       <div class="flex items-center gap-1.5">
        <span class="font-semibold text-[#1D1D1F]">第 ${m.bar} 小节 (第 ${(m.row || 0) + 1} 行${m.chord ? ' · ' + m.chord : ''})</span>
        ${vTag}
       </div>
       <div class="flex items-center gap-2">
        <span class="font-mono text-[11px] ${Math.abs(sumBeats - effTarget) < 0.08 ? 'text-emerald-600' : 'text-amber-600'}">守恒 ${sumBeats.toFixed(2)} / ${effTarget} 拍</span>
        <button type="button" class="btn-add-ev px-2 py-0.5 rounded bg-white border border-black/[0.08] text-[10.5px] font-medium text-[#0071E3]">＋加音</button>
       </div>
      `;
      head.querySelector('.btn-add-ev').addEventListener('click', () => {
       m.events.push({ beat: +sumBeats.toFixed(4), dur: 0.5, notes: [{ str: 1, fret: 0 }], staff5Pitches: [] });
       recomputeMeasureSequentialBeats(m);
       persistScoreToBrowserCache(score);
       renderEditableMeasureCards(score);
       syncTransportUI();
      });
      card.appendChild(head);
      const chips = document.createElement('div');
      chips.className = 'flex flex-wrap gap-1.5';
      m.events.forEach((ev, eIdx) => {
       const evKey = `${mIdx}_${eIdx}`;
       const durLabel = Math.abs(ev.dur - 0.25) < 0.02 ? '16分' : (Math.abs(ev.dur - 0.5) < 0.02 ? '8分' : (Math.abs(ev.dur - 1) < 0.02 ? '4分' : `${+ev.dur.toFixed(2)}拍`));
       const notesTxt = ev.isRestEvent ? '𝄽 休止符' : ev.notes.map(n => n.isDead ? `${n.str}弦×拍弦` : (n.jianpuNum !== undefined ? `简谱${n.jianpuNum}` : `${n.str}弦${n.fret}品`)).join('+');
       const pill = document.createElement('button');
       pill.type = 'button';
       const isExp = state.expandedEventKey === evKey;
       const isConflict = Boolean(ev.hasCrossConflict);
       if (isExp) {
        pill.className = 'px-2.5 py-1 rounded-lg bg-[#0071E3] text-white text-[11px] font-semibold shadow-sm';
        pill.innerHTML = `<span>${notesTxt} · ${durLabel}</span>`;
       } else if (isConflict) {
        pill.className = 'px-2 py-1 rounded-lg bg-amber-50 hover:border-amber-600 border border-amber-500/50 text-[11px] text-left transition-all';
        pill.innerHTML = `<span class="text-amber-700 font-bold">[提示] ${notesTxt}</span> <span class="text-amber-600 font-mono ml-0.5">${durLabel}</span>`;
       } else {
        pill.className = 'px-2 py-1 rounded-lg bg-white hover:border-[#0071E3] border border-black/[0.08] text-[11px] text-left transition-all';
        pill.innerHTML = `<span class="font-semibold text-[#1D1D1F]">${notesTxt}</span> <span class="text-[#0071E3] font-mono ml-0.5">${durLabel}</span>`;
       }
       pill.addEventListener('click', () => {
        state.expandedEventKey = isExp ? null : evKey;
        renderEditableMeasureCards(score);
       });
       chips.appendChild(pill);
      });
      card.appendChild(chips);
      if (state.expandedEventKey && state.expandedEventKey.startsWith(`${mIdx}_`)) {
       const eIdx = parseInt(state.expandedEventKey.split('_')[1], 10);
       const ev = m.events[eIdx];
       if (ev) {
        const ed = document.createElement('div');
        ed.className = 'p-2.5 rounded-xl bg-white border border-[#0071E3]/30 space-y-2 mt-1.5';
        const firstN = ev.notes[0] || { str: 1, fret: 0 };
        const tabPitchLbl = midiToNoteLabel((midiArr[firstN.str - 1] || 52) + (score.capo || 0) + firstN.fret);
        const s5PitchLbl = (ev.staff5Pitches && ev.staff5Pitches.length)
         ? ev.staff5Pitches.map(p => midiToNoteLabel(p.midi)).join('/')
         : '无独立五线音头';
        ed.innerHTML = `
         <div class="flex items-center justify-between text-[10.5px] bg-[#F5F5F7] px-2.5 py-1 rounded-lg">
          <span>六线推算音高: <strong>${tabPitchLbl}</strong>  |  五线识别符头: <strong>${s5PitchLbl}</strong></span>
          ${(ev.staff5Pitches && ev.staff5Pitches.length) ? '<button type="button" class="ed-snap5 text-[#0071E3] font-semibold hover:underline">按五线谱修正此音</button>' : ''}
         </div>
         <div class="flex flex-wrap items-center gap-2 text-[11px]">
          <label class="text-[#6E6E73]">弦位:
           <select class="ed-str ml-1 h-7 px-1.5 rounded border border-black/10 font-mono text-[#1D1D1F]">
            ${[1,2,3,4,5,6].map(s => `<option value="${s}" ${firstN.str === s ? 'selected' : ''}>${s}弦</option>`).join('')}
           </select>
          </label>
          <label class="text-[#6E6E73]">品格:
           <input type="number" min="0" max="24" value="${firstN.fret}" class="ed-fret ml-1 w-14 h-7 px-1.5 rounded border border-black/10 font-mono text-[#1D1D1F]" />
          </label>
          <label class="text-[#6E6E73]">时值:
           <select class="ed-dur ml-1 h-7 px-1.5 rounded border border-black/10 font-mono text-[#1D1D1F]">
            <option value="0.25" ${Math.abs(ev.dur - 0.25) < 0.03 ? 'selected' : ''}>16分 (0.25拍)</option>
            <option value="0.5" ${Math.abs(ev.dur - 0.5) < 0.03 ? 'selected' : ''}>8分 (0.5拍)</option>
            <option value="0.75" ${Math.abs(ev.dur - 0.75) < 0.03 ? 'selected' : ''}>附点8分 (0.75拍)</option>
            <option value="1" ${Math.abs(ev.dur - 1) < 0.03 ? 'selected' : ''}>4分 (1.0拍)</option>
            <option value="2" ${Math.abs(ev.dur - 2) < 0.03 ? 'selected' : ''}>2分 (2.0拍)</option>
           </select>
          </label>
          <button type="button" class="ed-del ml-auto px-2 py-1 rounded bg-rose-500/10 text-rose-600 font-medium">删除</button>
         </div>
        `;
        const snapBtn = ed.querySelector('.ed-snap5');
        if (snapBtn) {
         snapBtn.addEventListener('click', () => {
          reconcileScoreByStaff5Authority(score, { mIdx, eIdx });
          persistScoreToBrowserCache(score);
          refreshPipelineAndCrossStaffUI(score);
          renderEditableMeasureCards(score);
          syncTransportUI();
          showToast('已按五线谱音高修正该音符品格');
         });
        }
        ed.querySelector('.ed-str').addEventListener('change', (evCh) => {
         firstN.str = Number(evCh.target.value);
         score.crossCheck = verifyAndInferTuningCrossStaff(score.measures, score.tuningKey, score.capo);
         persistScoreToBrowserCache(score);
         refreshPipelineAndCrossStaffUI(score);
         renderEditableMeasureCards(score);
         syncTransportUI();
        });
        ed.querySelector('.ed-fret').addEventListener('change', (evCh) => {
         firstN.fret = Math.max(0, Math.min(24, Number(evCh.target.value) || 0));
         score.crossCheck = verifyAndInferTuningCrossStaff(score.measures, score.tuningKey, score.capo);
         persistScoreToBrowserCache(score);
         refreshPipelineAndCrossStaffUI(score);
         renderEditableMeasureCards(score);
         syncTransportUI();
        });
        ed.querySelector('.ed-dur').addEventListener('change', (evCh) => {
         ev.dur = Number(evCh.target.value) || 0.5;
         recomputeMeasureSequentialBeats(m);
         persistScoreToBrowserCache(score);
         renderEditableMeasureCards(score);
         syncTransportUI();
        });
        ed.querySelector('.ed-del').addEventListener('click', () => {
         if (m.events.length > 1) {
          m.events.splice(eIdx, 1);
          state.expandedEventKey = null;
          recomputeMeasureSequentialBeats(m);
          persistScoreToBrowserCache(score);
          renderEditableMeasureCards(score);
          syncTransportUI();
         }
        });
        card.appendChild(ed);
       }
      }
      container.appendChild(card);
     });
    }
    const outerBounds = document.getElementById('canvasOuterBounds');
    const cFrame = document.getElementById('canvasFrame');
    let _lastStageFw = 0, _lastStageFh = 0, _lastStageDpr = 0;
    function resizeVideoStudioStage() {
     const vidOuter = document.getElementById('vidPreviewOuter');
     const vidFrame = document.getElementById('vidStageFrame');
     const vidCnv = document.getElementById('videoCompositeCanvas');
     if (!vidOuter || !vidFrame || !vidCnv) return;
     const vr = vidOuter.getBoundingClientRect();
     if (vr.width < 20 || vr.height < 20) return;
     const maxVW = Math.max(160, vr.width - 6);
     const maxVH = Math.max(110, vr.height - 6);
     const vAspect = (vidCnv.width || 1280) / Math.max(1, vidCnv.height || 720);
     let vw = maxVW, vh = vw / vAspect;
     if (vh > maxVH) { vh = maxVH; vw = vh * vAspect; }
     vidFrame.style.width = `${Math.floor(vw)}px`;
     vidFrame.style.height = `${Math.floor(vh)}px`;
     if (typeof applySmartStageAndVideoTransform === 'function') applySmartStageAndVideoTransform();
    }
    function resizeStage() {
     if (state.activeWorkspace === 'videostudio') {
      resizeVideoStudioStage();
      return;
     }
     const rect = outerBounds.getBoundingClientRect();
     const availW = rect.width > 30 ? rect.width : Math.max(260, window.innerWidth - 24);
     const availH = rect.height > 30 ? rect.height : Math.max(150, window.innerHeight - 170);
     const hudReserve = (window.innerHeight <= 540 || window.innerWidth < 640) ? 4 : 18;
     const maxW = Math.max(160, availW - 6);
     const maxH = Math.max(100, availH - hudReserve);
     const activeSc = getActiveScore();
     const isFreeScoreStage = state.activeWorkspace === 'design' && state.cameraMode !== 'standing' && state.vidAspectMode === 'score_only';
     let aspect;
     if (isFreeScoreStage && typeof computeScoreOptimalAspect === 'function') {
      const optA = computeScoreOptimalAspect(activeSc);
      const boxA = maxW / Math.max(1, maxH);
      if (boxA < 0.98) {
       const minPortraitA = (typeof isParallelSplitActive === 'function' && isParallelSplitActive(activeSc)) ? 0.72 : 0.88;
       aspect = Math.max(minPortraitA, Math.min(optA, Math.max(boxA * 1.18, 1.05)));
      } else {
       aspect = Math.max(1.15, Math.min(optA, Math.max(boxA, 2.6)));
      }
     } else {
      aspect = state.activeWorkspace==='design' || state.cameraMode==='standing' ? state.ratioW / Math.max(0.1, state.ratioH) : maxW/maxH;
     }
     let fw = maxW, fh = fw / aspect;
     if (fh > maxH) { fh = maxH; fw = fh * aspect; }
     const rFw = Math.floor(fw);
     const rFh = Math.floor(fh);
     const zoomBoost = Math.min(2.2, Math.max(1.0, Number(state.stageViewportZoom) || 1.0));
     const rawDpr = Math.min(3.0, Math.max(1.0, window.devicePixelRatio || 1) * zoomBoost);
     const maxDimScale = Math.min(1, 3200 / Math.max(1, Math.max(rFw, rFh) * rawDpr));
     const dpr = Math.max(1, +(rawDpr * maxDimScale).toFixed(2));
     if (Math.abs(rFw - _lastStageFw) >= 1 || Math.abs(rFh - _lastStageFh) >= 1 || dpr !== _lastStageDpr) {
      _lastStageFw = rFw;
      _lastStageFh = rFh;
      _lastStageDpr = dpr;
      cFrame.style.width = `${rFw}px`;
      cFrame.style.height = `${rFh}px`;
      mainCanvas.width = Math.max(1, Math.round(rFw * dpr));
      mainCanvas.height = Math.max(1, Math.round(rFh * dpr));
     }
     cFrame.classList.remove('bg-white', 'alpha-checkerboard', 'simulated-video-backdrop');
     if (state.theme === 'alpha-ink') cFrame.classList.add('alpha-checkerboard');
     else if (state.theme === 'alpha-light') cFrame.classList.add('simulated-video-backdrop');
     else cFrame.classList.add('bg-white');
     const outH = Number(state.exportRes) || 1080;
     if (isFreeScoreStage && typeof computeScoreOptimalAspect === 'function') {
      const expA = computeScoreOptimalAspect(activeSc);
      const expW = Math.round((outH * (16 / 9)) / 2) * 2;
      const expH = Math.max(240, Math.round((expW / Math.max(0.65, expA)) / 2) * 2);
      document.getElementById('hudRatioText').textContent = `自由原比例 · ${expW}×${expH}`;
     } else {
      const outW = Math.round((outH * aspect) / 2) * 2;
      document.getElementById('hudRatioText').textContent = `${state.ratioKey} · ${outW}×${outH}`;
     }
     const fMap = { garamond: 'EB Garamond', inter: 'Inter', grotesk: 'Space Grotesk', jetbrains: 'JetBrains Mono' };
     document.getElementById('hudFontText').textContent = `开源商用字体: ${fMap[state.titleFontKey]} + ${fMap[state.tabFontKey]}`;
     syncTransportUI();
     if (typeof applySmartStageAndVideoTransform === 'function') applySmartStageAndVideoTransform();
    }
    function syncCompareButtonUI() {
     const btn = document.getElementById('btnToggleCompareSplit');
     if (!btn) return;
     btn.className = state.showCompareSplit
      ? 'h-7 px-2.5 rounded-full bg-[#0071E3] text-white text-[11px] font-semibold flex items-center gap-1 shadow-sm apple-transition'
      : 'h-7 px-2.5 rounded-full bg-white hover:bg-black/[0.04] border border-black/[0.08] text-[11px] font-medium text-[#1D1D1F] flex items-center gap-1 shadow-sm apple-transition';
    }
    function syncRenderSourceButtons() {
     document.querySelectorAll('.render-source-btn').forEach(x => {
      x.className = x.dataset.render === state.renderSource
       ? 'render-source-btn py-1.5 rounded-lg text-[11px] font-semibold bg-white text-[#1D1D1F] shadow-sm apple-transition'
       : 'render-source-btn py-1.5 rounded-lg text-[11px] font-medium text-[#6E6E73] apple-transition';
     });
    }
    function syncBpmControls(bpm, persist = true) {
     const s = getActiveScore();
     s.bpm = Math.max(30, Math.min(260, Math.round(bpm)));
     document.getElementById('headerTempoBadge').textContent = String(s.bpm);
     document.getElementById('bpmBigReadout').textContent = `${s.bpm} BPM`;
     document.getElementById('sliderBpm').value = s.bpm;
     if (persist && !s.isPublicDemo) {
      persistScoreToBrowserCache(s);
      renderVaultBar();
     }
     syncTransportUI();
    }
    function syncStageBackdropVideoTime(score, scoreTimeSec, isPlayingNow) {
     if (!state.vidElement || state.vidUsingSynthetic4K) return;
     const wantAudio = !(score?.audioSync?.mix?.videoMuted);
     if (!state.stageVideoBackdrop && !wantAudio) {
      if (!state.vidElement.paused) { try { state.vidElement.pause(); } catch (_) {} }
      state.vidElement.muted = true;
      return;
     }
     const v = state.vidElement;
     const dur = Number(v.duration);
     if (!Number.isFinite(dur) || dur <= 0.1) return;
     const rawMediaT = (typeof ScoreTimeMap !== 'undefined' && ScoreTimeMap?.scoreTimeToMediaTime)
      ? ScoreTimeMap.scoreTimeToMediaTime(score, Math.max(0, scoreTimeSec || 0))
      : (Math.max(0, scoreTimeSec || 0) + (Number(state.vidScoreOffsetSec) || 0));
     const resolved = (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.resolveVideoFrameAt)
      ? TimelineClipEngine.resolveVideoFrameAt(score, rawMediaT, dur, Boolean(state.vidLoopBgToFullScore))
      : null;
     const targetT = resolved && resolved.active
      ? resolved.srcTime
      : (state.vidLoopBgToFullScore
       ? (((rawMediaT % dur) + dur) % dur)
       : Math.max(0, Math.min(dur - 0.02, rawMediaT)));
     const spd = Math.max(0.25, Math.min(2.5, Number(state.speed) || 1));
     const usePcm = Boolean(typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.shouldUsePcmVideoAudio?.(score));
     const vidGain = (typeof BgmRuntime !== 'undefined' && BgmRuntime?.getEffectiveMixGains)
      ? Math.max(0, Math.min(1, Number(BgmRuntime.getEffectiveMixGains(score).video ?? 1)))
      : 1;
     if (isPlayingNow) {
      const segSp = resolved?.speed || 1;
      v.playbackRate = Math.max(0.25, Math.min(4, spd * segSp));
      if (usePcm) {
       v.muted = true;
      } else {
       v.volume = vidGain;
       v.muted = vidGain <= 0.001 || Boolean(resolved && (!resolved.active || resolved.hold));
      }
      if (Math.abs((v.currentTime || 0) - targetT) > 0.28) {
       try { v.currentTime = targetT; } catch (_) {}
      }
      const shouldRunEl = scoreTimeSec >= 0 && (!resolved || (resolved.active && !resolved.hold));
      if (shouldRunEl && v.paused) {
       try { const pr = v.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (_) {}
      } else if (!shouldRunEl && !v.paused) {
       try { v.pause(); } catch (_) {}
      }
     } else {
      if (!v.paused) {
       try { v.pause(); } catch (_) {}
      }
      if (usePcm) {
       v.muted = true;
      } else {
       v.volume = vidGain;
       v.muted = vidGain <= 0.001;
      }
      if (Math.abs((v.currentTime || 0) - targetT) > 0.04) {
       try { v.currentTime = targetT; } catch (_) {}
      }
     }
    }
    function getPlaybackTotalScoreDuration(s, scoreDur = getExactScoreDurationSec(s)) {
     const step = window.WorkbenchShell?.getActiveStep?.();
     const hasRealVid = Boolean(state.vidElement && !state.vidUsingSynthetic4K);
     if (hasRealVid && (step === 'mix' || state.stageVideoBackdrop) && typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.getTotalTimelineDuration) {
      const tlDur = TimelineClipEngine.getTotalTimelineDuration(s);
      const extraScoreDur = typeof ScoreTimeMap !== 'undefined'
       ? ScoreTimeMap.mediaTimeToScoreTime(s, tlDur)
       : tlDur - (Number(state.vidScoreOffsetSec) || 0);
      return Math.max(scoreDur, extraScoreDur);
     }
     return scoreDur;
    }
    function syncTransportUI(playbackFrame = false) {
     const _scSync = getActiveScore();
     if (playbackFrame && window.WorkbenchShell?.getActiveStep?.() === 'import' && ScoreDesk.isEditing()) {
      syncBacking(_scSync);
      window.WorkbenchShell.updateLcd(_scSync, state.currentTimeSec, true);
      return;
     }
     if (!playbackFrame && state.isPlaying && playbackClock && playbackClock.position !== state.currentTimeSec) {
      if (advancePlayback(_scSync, performance.now()).ended) stopPlayback();
     }
     if(document.readyState!=='loading'){
      if (!playbackFrame) syncNotationLayers();
      syncBacking(_scSync);
      if (state.vidElement && !state.vidUsingSynthetic4K && window.WorkbenchShell?.getActiveStep?.() === 'stage' && (state.stageVideoBackdrop || !(_scSync?.audioSync?.mix?.videoMuted))) {
       syncStageBackdropVideoTime(_scSync, state.currentTimeSec, Boolean(state.isPlaying));
      }
     }
     const _bpmInp = document.getElementById('stageBpmDirectInput');
     if (_scSync && _bpmInp && document.activeElement !== _bpmInp) {
      _bpmInp.value = String(Math.round(_scSync.bpm || 80));
     }
     if (!playbackFrame) syncStandingInstUI();
     const s = getActiveScore();
     const total = getExactScoreDurationSec(s);
     const info = renderFrameDeterministic(state.currentTimeSec);
     renderTopOriginalComparePane(info.barIdx, info.beatInBar, info.isCountIn);
     updateFlowReference(info.barIdx);
     document.getElementById('timeCurrentLabel').textContent = `${Math.max(0, state.currentTimeSec).toFixed(1)}s`;
     document.getElementById('timeTotalLabel').textContent = `${total.toFixed(1)}s`;
     document.getElementById('hudDurationText').textContent = `精确总长 ${total.toFixed(2)}s (${s.bpm} BPM)`;
     document.getElementById('timelineScrubber').value = total > 0 && state.currentTimeSec > 0
      ? Math.round((state.currentTimeSec / total) * 1000) : 0;
     document.getElementById('liveBarBadge').textContent = `第 ${info.barIdx + 1} / ${s.measures.length} 小节`;
     window.WorkbenchShell?.updateLcd?.(s, state.currentTimeSec, playbackFrame);
     const drum = isDrumTrack(s);
     const capoTag = !drum && s.capo ? ` · Capo ${s.capo}` : '';
     const curChordStr = drum ? '' : (info.activeMeasure?.chord || inferMeasureChordSymbol(info.activeMeasure, s) || '—');
     const liveChord = document.getElementById('liveChordBadge');
     liveChord.hidden = drum;
     liveChord.textContent = `${curChordStr}${capoTag}`;
     const topChordEl = document.getElementById('stageTopChordName');
     if (topChordEl) topChordEl.textContent = curChordStr;
     if (playbackFrame) return;
     const vPill = document.getElementById('vaultCountPill');
     if (vPill) vPill.textContent = String(1 + (state.cachedVault ? state.cachedVault.length : 0));
     document.getElementById('headerMeterBadge').textContent = `${s.beatsPerBar}/${s.beatUnit}`;
     const _consCnt = (s.measures || []).filter(m => Math.abs(((m.leadingRestBeats || 0) + (m.events || []).reduce((a, e) => a + (e.dur || 0), 0)) - getMeasureEffectiveBeats(m, s)) <= 0.06).length;
     document.getElementById('activeScoreSummary').textContent =
      `${s.title} · ♩=${s.bpm} · ${s.beatsPerBar}/${s.beatUnit}拍${capoTag} · 守恒 ${_consCnt}/${s.measures.length} 小节`;
    }
    let nextPlaybackPaint = 0;
    let playbackClock = null;
    let playbackPreview = null;
    let pendingMetro = null;
    function cancelPendingMetro() {
     pendingMetro?.cancel();
     pendingMetro = null;
    }
    function playbackLoop(s, total) {
     const cfg = s.audioSync;
     if (cfg?.loopEnabled && typeof ScoreTimeMap !== 'undefined') {
      const start = ScoreTimeMap.getScoreBeatTimeSec(s, cfg.loopStartBar || 1, 0);
      const end = ScoreTimeMap.getScoreBeatTimeSec(s, (cfg.loopEndBar || 4) + 1, 0);
      if (end > start + 0.1) return { start, end };
     }
     return state.loopEnabled ? { start: 0, end: total } : null;
    }
    function meterPulseSeconds(s) {
     return getSecPerBeat(s) * (s.eventTimeUnit === 'quarter' ? 4 / (s.beatUnit || 4) : 1);
    }
    function metroBeatIndex(s, beat) {
     if (beat < 0) return ((beat % s.beatsPerBar) + s.beatsPerBar) % s.beatsPerBar;
     const pulse = meterPulseSeconds(s) / getSecPerBeat(s);
     return Math.floor(locateMeasureAtTotalBeats(s, beat * pulse + 1e-4).beatInBar / pulse + 1e-4);
    }
    function playTransportMetro(s, next, cutoff, end, mediaAt, speed, audioTime) {
     const spb = meterPulseSeconds(s);
     const beat = Math.floor(next / spb + 1e-8);
     const scheduled = pendingMetro?.beat === beat;
     if (pendingMetro && pendingMetro.beat <= beat) pendingMetro = null;
     if (beat !== state.lastMetroBeat && next < end) {
      state.lastMetroBeat = beat;
      if (!scheduled && beat * spb >= cutoff - 1e-8) playMetroTick(metroBeatIndex(s, beat));
     }
     // Only the dry metronome has a separately disconnectable output. Instrument
     // samples share a reverb bus and cannot be recalled after a seek.
     const upcoming = (beat + 1) * spb;
     if (audioTime !== null && audioCtx.createGain && state.metronomeEnabled && !s.audioSync?.mix?.metroMuted && !scoreRecordingBus && upcoming < end) {
      const delay = (next < 0 ? upcoming - next : mediaAt(upcoming) - mediaAt(next)) / speed;
      const when = audioTime + delay;
      if (pendingMetro && (pendingMetro.beat !== beat + 1 || Math.abs(when - pendingMetro.when) > 0.005)) cancelPendingMetro();
      if (!pendingMetro && delay > 0 && delay <= 0.08) {
       const cancel = playMetroTick(metroBeatIndex(s, beat + 1), when);
       if (cancel) pendingMetro = { beat: beat + 1, when, cancel };
      }
     } else cancelPendingMetro();
    }
    function playTransportNotes(s, from, next, cutoff, end) {
     const spb = getSecPerBeat(s);
     const lower = Math.max(0, from, cutoff);
     if (next < lower || lower >= end) return;
     // After a stall keep only the most recent onset, including simultaneous voices.
     const late = from < cutoff - 1e-8 ? [] : null;
     let latest = -Infinity;
     const start = locateMeasureAtTotalBeats(s, lower / spb);
     let barStart = start.startBeat;
     for (let mIdx = start.barIdx; mIdx < s.measures.length && barStart * spb <= next + 1e-8; mIdx++) {
      const measure = s.measures[mIdx];
      measure.events.forEach((ev, eIdx) => {
       const evSec = (barStart + getSwungBeatOffset(ev.beat, state.swingRatio)) * spb;
       if (evSec < lower - 1e-8 || evSec > next + 1e-8 || evSec >= end || ev.isRestEvent) return;
       const key = mIdx + '-' + eIdx;
       if (state.triggeredKeys.has(key)) return;
       state.triggeredKeys.add(key);
       if (!late) return playGuitarNotes(ev, s);
       if (evSec > latest + 1e-8) {
        latest = evSec;
        late.length = 0;
       }
       if (evSec >= latest - 1e-8) late.push(ev);
      });
      barStart += getMeasureEffectiveBeats(measure, s);
     }
     if (late) for (const ev of late) playGuitarNotes(ev, s);
    }
    function advancePlayback(s, nowTs, pausing = false) {
     const position = Number.isFinite(state.currentTimeSec) ? state.currentTimeSec : 0;
     const prev = playbackPreview ? Math.max(playbackPreview.start, position) : position;
     const speed = Number(state.speed) > 0 ? Number(state.speed) : 1;
     const audioTime = audioCtx?.state === 'running' && Number.isFinite(audioCtx.currentTime) ? audioCtx.currentTime : null;
     const clock = playbackClock;
     const seek = !clock || clock.score !== s || clock.position !== prev;
     const resume = !seek && clock.paused;
     let elapsed = 0;
     if (!seek && !resume) {
      nowTs = Math.max(nowTs, clock.wall);
      elapsed = audioTime !== null && clock.audioTime !== null && audioTime >= clock.audioTime
       ? audioTime - clock.audioTime : (nowTs - clock.wall) / 1000;
     }
     const dt = elapsed * (clock?.speed || speed);
     const duration = getExactScoreDurationSec(s);
     const total = playbackPreview?.end ?? getPlaybackTotalScoreDuration(s, duration);
     const loop = playbackPreview ? null : playbackLoop(s, total);
     const hasBgm = typeof BgmRuntime !== 'undefined' && BgmRuntime.buffers.has(s.id);
     const usePcmVid = Boolean(typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.shouldUsePcmVideoAudio?.(s));
     const needsMap = hasBgm || usePcmVid || s.audioSync?.anchors?.length || (s.editBpm && s.editBpm !== s.bpm);
     const map = needsMap && typeof ScoreTimeMap !== 'undefined' ? ScoreTimeMap : null;
     const mediaAt = sec => map ? map.scoreTimeToMediaTime(s, sec) : sec;
     const scoreAt = sec => map ? map.mediaTimeToScoreTime(s, sec) : sec;
     let from = prev;
     let next = prev + dt;
     let restart = seek || resume || speed !== clock.speed;
     if (prev < 0) {
      if (next >= 0) {
       next = scoreAt(mediaAt(0) + next);
       restart = true;
      }
     } else if (map && !seek && !resume) {
      let media;
      if (hasBgm && BgmRuntime.isPlaying && audioCtx) {
       media = BgmRuntime.startedMediaSec + (audioCtx.currentTime - BgmRuntime.startedAtCtx) * clock.speed;
      } else if (usePcmVid) {
       media = TimelineClipEngine.getPlaybackMediaTime?.(s);
      }
      next = scoreAt(Number.isFinite(media) ? media : mediaAt(prev) + dt);
     }
     const wrapped = loop && next >= loop.end - 1e-8;
     if (wrapped) {
      const a = mediaAt(loop.start), b = mediaAt(loop.end);
      const over = Math.max(0, mediaAt(next) - b);
      const remainder = b > a ? over % (b - a) : 0;
      next = b - a - remainder < 1e-8 ? loop.start : scoreAt(a + remainder);
      from = loop.start;
      restart = true;
     }
     if (seek || next < prev || wrapped) {
      if (next < from) from = next;
      state.triggeredKeys.clear();
      state.lastMetroBeat = -999;
      cancelPendingMetro();
     }
     if (playbackPreview) next = Math.max(playbackPreview.start, next);
     if (next >= total - 1e-8) next = total;
     state.currentTimeSec = next;
     playbackClock = { score: s, position: next, wall: nowTs, audioTime, speed, paused: pausing || next >= total };
     if (pausing || next >= total) return { ended: next >= total, usePcmVid };
     if (restart && next >= 0) {
      const step = window.WorkbenchShell?.getActiveStep?.();
      if (hasBgm) BgmRuntime.start(s, mediaAt(next), speed);
      if (usePcmVid && (step === 'mix' || state.stageVideoBackdrop || step === 'stage')) {
       TimelineClipEngine.startVideoAudioPlayback(s, mediaAt(next), speed);
      }
     }
     // Bound late sounds in real time, never the elapsed transport time.
     const cutoff = next < 0 ? next - 0.07 * speed : scoreAt(mediaAt(next) - 0.07 * speed);
     const end = Math.min(loop?.end ?? total, duration);
     playTransportMetro(s, next, cutoff, end, mediaAt, speed, audioTime);
     playTransportNotes(s, from, next, cutoff, end);
     return { ended: false, usePcmVid };
    }
    function stepPlayback(ts) {
     if (!state.isPlaying) return;
     const nowTs = Number.isFinite(ts) ? ts : performance.now();
     const s = getActiveScore();
     const { ended, usePcmVid } = advancePlayback(s, nowTs);
     const next = state.currentTimeSec;
     if (ended) stopPlayback();
     if (state.isPlaying && window.WorkbenchShell?.getActiveStep?.() === 'mix' && state.vidElement && !state.vidUsingSynthetic4K && !usePcmVid) {
      syncStageBackdropVideoTime(s, next, true);
     }
     if (nowTs + 1 >= nextPlaybackPaint || !state.isPlaying) {
      nextPlaybackPaint = Math.max(nowTs, nextPlaybackPaint) + 1000 / 30;
      try { syncTransportUI(true); } catch (err) { console.error('syncTransportUI error:', err); }
     }
     if (state.isPlaying) state.rafId = requestAnimationFrame(stepPlayback);
    }
    function startPlayback(options) {
     const s = getActiveScore();
     const bar = options?.previewBar;
     if (bar !== undefined && (!Number.isInteger(bar) || bar < 0 || bar >= s.measures.length)) return;
     ensureAudio();
     StudioSampler.prepare();
     if (state.rafId) cancelAnimationFrame(state.rafId);
     if (typeof ensureScoreAudioSync === 'function') ensureScoreAudioSync(s);
     playbackPreview = null;
     if (options?.previewScore) {
      const end = getExactScoreDurationSec(s);
      playbackPreview = { start: 0, end };
      if (state.currentTimeSec >= end) state.currentTimeSec = 0;
      playbackClock = null;
     } else if (bar !== undefined) {
      const spb = getSecPerBeat(s);
      playbackPreview = { start: getMeasureStartBeat(s, bar) * spb, end: getMeasureStartBeat(s, bar + 1) * spb };
      state.currentTimeSec = playbackPreview.start;
      playbackClock = null;
     } else {
      const total = getPlaybackTotalScoreDuration(s);
      const loop = playbackLoop(s, total);
      if (s.audioSync?.loopEnabled && loop) {
       if (state.currentTimeSec < loop.start || state.currentTimeSec >= loop.end) state.currentTimeSec = loop.start;
      } else if (state.currentTimeSec >= total || state.currentTimeSec === 0) {
       state.currentTimeSec = state.countInEnabled ? -meterPulseSeconds(s) * s.beatsPerBar : 0;
      }
     }
     const curStep = window.WorkbenchShell?.getActiveStep?.();
     state.isPlaying = true;
     if (state.currentTimeSec === 0 || !playbackClock?.paused) playbackClock = null;
     advancePlayback(s, performance.now());
     if (curStep === 'stage' && state.vidElement && !state.vidUsingSynthetic4K && (state.stageVideoBackdrop || !(s?.audioSync?.mix?.videoMuted))) {
      syncStageBackdropVideoTime(s, state.currentTimeSec, true);
     } else if (curStep === 'mix' && state.vidElement && !state.vidUsingSynthetic4K) {
      // Step 5 Mix plays video audio through MixMasterEngine PCM bus (video element stays muted/paused unless undecoded)
      if (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.shouldUsePcmVideoAudio?.(s)) {
       state.vidElement.muted = true;
      } else {
       syncStageBackdropVideoTime(s, state.currentTimeSec, true);
      }
     }
     window.MixMasterEngine?.LiveMixBus.startLoop();
     nextPlaybackPaint = 0;
     document.getElementById('iconPlay').classList.add('hidden');
     document.getElementById('iconPause').classList.remove('hidden');
     if (window.WorkbenchShell && typeof window.WorkbenchShell.syncPlayButtons === 'function') window.WorkbenchShell.syncPlayButtons(true);
     window.MixStudioPage?.wakeMeters?.();
     state.rafId = requestAnimationFrame(stepPlayback);
    }
    function stopPlayback() {
     if (state.isPlaying && playbackClock && !playbackClock.paused) advancePlayback(getActiveScore(), performance.now(), true);
     if (playbackPreview) {
      playbackPreview = null;
      playbackClock = null;
     }
     cancelPendingMetro();
     document.getElementById('gpBackingAudio')?.pause();
     if (typeof BgmRuntime !== 'undefined' && BgmRuntime && typeof BgmRuntime.stop === 'function') BgmRuntime.stop();
     if (typeof TimelineClipEngine !== 'undefined' && typeof TimelineClipEngine.stopVideoAudioPlayback === 'function') {
      TimelineClipEngine.stopVideoAudioPlayback();
     }
     if (state.vidElement && !state.vidUsingSynthetic4K && !state.vidElement.paused && window.WorkbenchShell?.getActiveStep?.() !== 'sync') {
      try { state.vidElement.pause(); } catch (_) {}
     }
     state.isPlaying = false;
     if (state.rafId) { cancelAnimationFrame(state.rafId); state.rafId = null; }
     document.getElementById('iconPlay').classList.remove('hidden');
     document.getElementById('iconPause').classList.add('hidden');
     if (window.WorkbenchShell && typeof window.WorkbenchShell.syncPlayButtons === 'function') window.WorkbenchShell.syncPlayButtons(false);
     window.MixStudioPage?.wakeMeters?.();
    }
    let toastTimer = null;
    function showToast(msg) {
     const el = document.getElementById('appleToast');
     el.textContent = msg;
     el.classList.remove('opacity-0', '-translate-y-2');
     el.classList.add('opacity-100', 'translate-y-0');
     if (toastTimer) clearTimeout(toastTimer);
     toastTimer = setTimeout(() => {
      el.classList.remove('opacity-100', 'translate-y-0');
      el.classList.add('opacity-0', '-translate-y-2');
     }, 2800);
    }
    function triggerDownload(blob, name) {
     const u = URL.createObjectURL(blob);
     const a = document.createElement('a');
     a.href = u; a.download = name;
     document.body.appendChild(a); a.click(); document.body.removeChild(a);
     setTimeout(() => URL.revokeObjectURL(u), 3000);
    }
    function openSecondaryDrawer(tabId, toggleIfSame = false) {
     const drawer = document.getElementById('inspectorDrawer');
     const isAlreadyOpen = !drawer.classList.contains('hidden');
     if (toggleIfSame && isAlreadyOpen && state.activeMobileTab === tabId && !drawer.classList.contains('osf-drawer-minimized')) {
      closeSecondaryDrawer();
      return;
     }
     state.activeMobileTab = tabId;
     state.inspectorOpen = true;
     drawer.classList.remove('hidden', 'osf-drawer-minimized');
     drawer.classList.add('flex');
     const minBtn = drawer.querySelector('.btn-toggle-drawer-min');
     if (minBtn) minBtn.textContent = '折小条';
     document.querySelectorAll('.inspector-tab-btn').forEach((b) => {
      const act = b.dataset.tab === tabId;
      b.className = act
       ? 'inspector-tab-btn px-2 py-1 rounded-lg text-[10.5px] font-semibold bg-white text-[#1D1D1F] shadow-sm whitespace-nowrap apple-transition'
       : 'inspector-tab-btn px-2 py-1 rounded-lg text-[10.5px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] whitespace-nowrap apple-transition';
     });
     document.querySelectorAll('.inspector-panel').forEach(p => p.classList.toggle('hidden', p.id !== `tabPanel-${tabId}`));
     if (tabId === 'editor') renderManualEditorPanel();
     requestAnimationFrame(() => { if (typeof applySmartStageAndVideoTransform === 'function') applySmartStageAndVideoTransform(); });
    }
    function closeSecondaryDrawer() {
     const drawer = document.getElementById('inspectorDrawer');
     drawer.classList.add('hidden');
     drawer.classList.remove('flex', 'osf-drawer-minimized');
     state.inspectorOpen = false;
     state.activeMobileTab = null;
     requestAnimationFrame(() => { if (typeof applySmartStageAndVideoTransform === 'function') applySmartStageAndVideoTransform(); });
    }
    function switchTab(tabId, fromMobile = false) {
     openSecondaryDrawer(tabId, fromMobile);
    }
    document.querySelectorAll('.inspector-tab-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab, false)));
    document.getElementById('btnCollapseDrawer').addEventListener('click', closeSecondaryDrawer);
    document.getElementById('btnImportScore').addEventListener('click', () => document.getElementById('fileInputScore').click());
    document.getElementById('btnDropCard').addEventListener('click', () => document.getElementById('fileInputScore').click());
    document.getElementById('fileInputScore').addEventListener('change', e => { const picked = Array.from(e.target.files || []); e.target.value = ''; if (picked.length) handleUserImportedFiles(picked); });
    document.getElementById('btnSaveToHistory').addEventListener('click', saveActiveScoreExplicitly);
    document.getElementById('btnOpenCalibration').addEventListener('click', openCalibrationWorkbench);
    document.getElementById('btnMobileCalibration').addEventListener('click', openCalibrationWorkbench);
    document.getElementById('btnOpenCalibFromPanel').addEventListener('click', openCalibrationWorkbench);
    document.getElementById('btnOpenCalibInline').addEventListener('click', openCalibrationWorkbench);
    document.getElementById('btnCloseCalibration').addEventListener('click', () => {
     document.getElementById('modalCalibration').classList.add('hidden');
     document.getElementById('modalCalibration').classList.remove('flex');
    });
    document.getElementById('btnConfirmCalibration').addEventListener('click', async () => {
     const v = parseInt(document.getElementById('calibBpmInput').value, 10);
     if (v >= 35 && v <= 240) syncBpmControls(v, true);
     await persistScoreToBrowserCache(getActiveScore());
     document.getElementById('modalCalibration').classList.add('hidden');
     document.getElementById('modalCalibration').classList.remove('flex');
     renderVaultBar();
     showToast('已更新参数并保存至本地缓存谱库');
    });
    async function handleApplyInferredTuning() {
     const s = getActiveScore();
     if (s.crossCheck && s.crossCheck.inferredTuningKey !== undefined) {
      s.tuningKey = s.crossCheck.inferredTuningKey;
      s.capo = s.crossCheck.inferredCapo || 0;
      document.getElementById('tuningPresetSelect').value = s.tuningKey;
      document.getElementById('capoSelect').value = String(s.capo);
      s.crossCheck = verifyAndInferTuningCrossStaff(s.measures, s.tuningKey, s.capo);
      renderTuningPills();
      refreshPipelineAndCrossStaffUI(s);
      await persistScoreToBrowserCache(s);
      syncTransportUI();
      if (!document.getElementById('modalCalibration').classList.contains('hidden')) openCalibrationWorkbench();
      showToast(`已套用反推调弦：${TUNING_PRESETS[s.tuningKey].name}${s.capo ? ` · Capo ${s.capo}` : ''}`);
     }
    }
    async function handleChooseTab6Authority() {
     const s = getActiveScore();
     s.authority = 'tab6';
     s.conflictDismissed = true;
     refreshPipelineAndCrossStaffUI(s);
     await persistScoreToBrowserCache(s);
     syncTransportUI();
     showToast('已锁定「依照六线谱弦品」作为全谱主基准');
    }
    async function handleChooseStaff5Authority() {
     const s = getActiveScore();
     const fixed = reconcileScoreByStaff5Authority(s);
     s.conflictDismissed = true;
     refreshPipelineAndCrossStaffUI(s);
     await persistScoreToBrowserCache(s);
     syncTransportUI();
     if (!document.getElementById('modalCalibration').classList.contains('hidden')) openCalibrationWorkbench();
     showToast(`已依照五线谱音高自动修正 ${fixed} 处差异品格`);
    }
    document.getElementById('btnApplyInferredTuning').addEventListener('click', handleApplyInferredTuning);
    document.getElementById('btnModalApplyInferred').addEventListener('click', handleApplyInferredTuning);
    document.getElementById('btnPreferTab6').addEventListener('click', handleChooseTab6Authority);
    document.getElementById('btnModalUseTab6').addEventListener('click', handleChooseTab6Authority);
    document.getElementById('btnAuthTab6').addEventListener('click', handleChooseTab6Authority);
    document.getElementById('btnPreferStaff5').addEventListener('click', handleChooseStaff5Authority);
    document.getElementById('btnModalUseStaff5').addEventListener('click', handleChooseStaff5Authority);
    document.getElementById('btnAuthStaff5').addEventListener('click', handleChooseStaff5Authority);
    document.getElementById('btnTriggerFreshPixelScan').addEventListener('click', async () => {
     const s = getActiveScore();
     const imgs = await hydrateScoreImages(s);
     if (!imgs.length) {
      showToast('请先导入您的曲谱图片或 PDF');
      return;
     }
     const cnv = document.createElement('canvas');
     cnv.width = imgs[0].naturalWidth || imgs[0].width;
     cnv.height = imgs[0].naturalHeight || imgs[0].height;
     cnv.getContext('2d').drawImage(imgs[0], 0, 0);
     const scan = runUniversalJsOmrOnCanvas(cnv, 0, 1, 0);
     if (scan.measures.length) {
      s.measures = scan.measures;
      s.measures[s.measures.length - 1].isFinalBar = true;
      s.debugPages = [scan.debugOverlays];
      s.zones = scan.zones;
      s.staffKindLabel = scan.staffKindLabel;
      s.beatsPerBar = scan.beatsPerBar || s.beatsPerBar;
      s.beatUnit = scan.beatUnit || s.beatUnit;
      s.keySharps = scan.keySharps || 0;
      if (scan.header.bpm) syncBpmControls(scan.header.bpm, false);
      s.crossCheck = verifyAndInferTuningCrossStaff(s.measures, s.tuningKey, s.capo);
      s.conflictDismissed = false;
      await persistScoreToBrowserCache(s);
      refreshPipelineAndCrossStaffUI(s);
      openCalibrationWorkbench();
      syncTransportUI();
      showToast(`四阶重扫完成：${scan.staffKindLabel} · ${scan.measures.length} 小节`);
     }
    });
    document.getElementById('btnToggleCompareSplit').addEventListener('click', () => {
     state.showCompareSplit = !state.showCompareSplit;
     document.getElementById('liveOriginalCompareBar').classList.toggle('hidden', !state.showCompareSplit);
     syncCompareButtonUI();
     setTimeout(resizeStage, 30);
    });
    document.getElementById('btnToggleOrigZoom').addEventListener('click', (e) => {
     state.origZoomMode = state.origZoomMode === 'rowlock' ? 'fullpage' : 'rowlock';
     state.origSmoothedCamY = null;
     e.currentTarget.textContent = state.origZoomMode === 'rowlock' ? '单行1:1锁定' : '整页全局总览';
     syncTransportUI();
    });
    document.getElementById('btnToggleLaserLines').addEventListener('click', (e) => {
     state.origShowLaser = !state.origShowLaser;
     e.currentTarget.className = state.origShowLaser
      ? 'px-2 py-0.5 rounded-md bg-[#0071E3]/15 border border-[#0071E3]/30 text-[10.5px] font-semibold text-[#0071E3]'
      : 'px-2 py-0.5 rounded-md bg-white border border-black/[0.08] text-[10.5px] font-medium text-[#6E6E73] hover:text-[#1D1D1F]';
     syncTransportUI();
    });
    document.querySelectorAll('.render-source-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.renderSource = b.dataset.render;
      if (state.renderSource === 'raw_alpha_dark') state.theme = 'alpha-ink';
      else if (state.renderSource === 'raw_alpha_white') state.theme = 'alpha-light';
      syncRenderSourceButtons();
      syncStandingAndFxUI();
      resizeStage();
      syncTransportUI();
     });
    });
    document.querySelectorAll('.staff-mode-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.staffMode = b.dataset.staff;
      document.querySelectorAll('.staff-mode-btn').forEach(x => {
       x.className = x.dataset.staff === state.staffMode
        ? 'staff-mode-btn py-1.5 rounded-lg bg-[#1D1D1F] text-white text-[10.5px] font-medium'
        : 'staff-mode-btn py-1.5 rounded-lg bg-white text-[#1D1D1F] text-[10.5px] font-medium border border-black/[0.06]';
      });
      syncTransportUI();
     });
    });
    document.querySelectorAll('.camera-mode-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.cameraMode = b.dataset.camera;
      syncStandingAndFxUI();
      if (false) document.querySelectorAll('.camera-mode-btn').forEach(x => {
       x.className = x.dataset.camera === state.cameraMode
        ? 'camera-mode-btn p-2 rounded-xl border border-[#1D1D1F] bg-white text-left'
        : 'camera-mode-btn p-2 rounded-xl border border-black/[0.08] bg-white/70 text-left';
      });
      syncTransportUI();
     });
    });
    const RATIOS = {
     '16:9': [16, 9],
     '9:16': [9, 16],
     '3:4': [12, 16],
     '4:3': [16, 12],
     '4.8:1': [19.2, 4],
     '21:9': [21, 9],
     '1:1': [12, 12]
    };
    function applyCanvasRatioKey(k, toastMsg = '') {
     if (!RATIOS[k]) return;
     state.ratioKey = k;
     state.ratioW = RATIOS[k][0];
     state.ratioH = RATIOS[k][1];
     const rHint = document.getElementById('secMenuRatioHint');
     if (rHint) rHint.textContent = k;
     document.querySelectorAll('.ratio-card').forEach(x => {
      const extraSpan = x.dataset.ratio === '1:1' ? ' col-span-3' : '';
      x.className = x.dataset.ratio === k
       ? `ratio-card${extraSpan} py-1.5 rounded-lg bg-[#1D1D1F] text-white text-[11px] font-medium`
       : `ratio-card${extraSpan} py-1.5 rounded-lg bg-white text-[#1D1D1F] text-[11px] font-medium border border-black/[0.06]`;
     });
     document.querySelectorAll('.ratio-stage-pill').forEach(x => {
      x.className = x.dataset.ratio === k
       ? 'ratio-stage-pill h-6 px-2 rounded-full bg-[#1D1D1F] text-white text-[10px] font-mono font-semibold apple-transition'
       : 'ratio-stage-pill h-6 px-2 rounded-full text-[#1D1D1F] hover:bg-black/[0.05] text-[10px] font-mono font-medium apple-transition';
     });
     _lastStageFw = 0;
     resizeStage();
     if (typeof applyVideoStudioAspectRatioSync === 'function' && state.vidAspectMode === 'sync_stage') {
      applyVideoStudioAspectRatioSync('sync_stage', false);
     }
     if (toastMsg) showToast(toastMsg);
    }
    function autoMatchRatioToViewport(announce = false) {
     const vw = window.innerWidth || 1280;
     const vh = window.innerHeight || 800;
     const r = vw / Math.max(1, vh);
     let bestK = '16:9';
     if (r <= 0.64) bestK = '9:16';
     else if (r <= 0.92) bestK = '3:4';
     else if (r <= 1.12) bestK = '1:1';
     else if (r <= 1.48) bestK = '4:3';
     else bestK = '16:9';
     applyCanvasRatioKey(bestK, announce ? `已根据当前屏幕比例自动切换为 ${bestK} 画幅` : '');
    }
    document.querySelectorAll('.ratio-card, .ratio-stage-pill').forEach((b) => {
     b.addEventListener('click', () => applyCanvasRatioKey(b.dataset.ratio, `已切换画幅比例为 ${b.dataset.ratio}`));
    });
    const btnAutoMatchRatio = document.getElementById('btnAutoMatchScreenRatio');
    if (btnAutoMatchRatio) {
     btnAutoMatchRatio.addEventListener('click', () => autoMatchRatioToViewport(true));
    }
    document.getElementById('titleFontSelect').addEventListener('change', e => { state.titleFontKey = e.target.value; resizeStage(); });
    document.getElementById('tabFontSelect').addEventListener('change', e => { state.tabFontKey = e.target.value; resizeStage(); });
    document.getElementById('sliderTabFontSize').addEventListener('input', e => {
     state.tabFontSize = Number(e.target.value);
     document.getElementById('tabFontSizeLabel').textContent = `${e.target.value} px`;
     syncTransportUI();
    });
    document.getElementById('sliderTitleScale').addEventListener('input', e => {
     state.titleScale = Number(e.target.value) / 100;
     document.getElementById('titleSizeLabel').textContent = `${e.target.value}%`;
     syncTransportUI();
    });
    document.getElementById('sliderScoreScale').addEventListener('input', e => {
     state.scoreScale = Number(e.target.value) / 100;
     document.getElementById('scoreScaleLabel').textContent = `${e.target.value}%`;
     syncTransportUI();
    });
    document.querySelectorAll('.theme-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.theme = b.dataset.theme;
      document.querySelectorAll('.theme-btn').forEach(x => {
       x.className = x.dataset.theme === state.theme
        ? 'theme-btn p-2 rounded-xl border border-[#1D1D1F] bg-white text-left text-[11.5px] font-semibold text-[#1D1D1F]'
        : 'theme-btn p-2 rounded-xl border border-black/[0.08] bg-white/80 text-left text-[11.5px] font-medium text-[#1D1D1F]';
      });
      resizeStage();
     });
    });
    document.getElementById('tuningPresetSelect').addEventListener('change', e => {
     const s = getActiveScore();
     if (s.creationTemplate==='ensemble' && !ScoreTracks.retune(s,e.target.value,s.capo)) {
      e.target.value=s.tuningKey;
      return;
     }
     s.tuningKey = e.target.value;
     s.conflictDismissed = false;
     s.crossCheck = verifyAndInferTuningCrossStaff(s.measures, s.tuningKey, s.capo);
     refreshAllScoreChordsAndDiagrams(s);
     persistScoreToBrowserCache(s);
     renderTuningPills();
     refreshPipelineAndCrossStaffUI(s);
     syncTransportUI();
    });
    document.getElementById('capoSelect').addEventListener('change', e => {
     const s = getActiveScore();
     if (s.creationTemplate==='ensemble') ScoreTracks.retune(s,s.tuningKey,Number(e.target.value)||0);
     s.capo = Number(e.target.value) || 0;
     s.conflictDismissed = false;
     s.crossCheck = verifyAndInferTuningCrossStaff(s.measures, s.tuningKey, s.capo);
     persistScoreToBrowserCache(s);
     refreshPipelineAndCrossStaffUI(s);
     syncTransportUI();
    });
    function bindSwitch(id, prop) {
     const el = document.getElementById(id);
     el.addEventListener('click', () => {
      state[prop] = !state[prop];
      el.classList.toggle('active', state[prop]);
      el.setAttribute('aria-checked', String(state[prop]));
      syncTransportUI();
     });
    }
    bindSwitch('toggleMetronomeSound', 'metronomeEnabled');
    bindSwitch('toggleFretboard', 'showFretboard');
    bindSwitch('toggleAnnotations', 'showAnnotations');
    bindSwitch('toggleCountIn', 'countInEnabled');
    document.getElementById('btnQuickMetronome').addEventListener('click', () => document.getElementById('toggleMetronomeSound').click());
    document.getElementById('btnBpmMinus').addEventListener('click', () => syncBpmControls(getActiveScore().bpm - 2));
    document.getElementById('btnBpmPlus').addEventListener('click', () => syncBpmControls(getActiveScore().bpm + 2));
    document.getElementById('sliderBpm').addEventListener('input', e => syncBpmControls(Number(e.target.value)));
    document.getElementById('btnTapTempo').addEventListener('click', () => {
     const now = performance.now();
     state.tapStamps = state.tapStamps.filter(t => now - t < 2400);
     state.tapStamps.push(now);
     if (state.tapStamps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < state.tapStamps.length; i++) sum += state.tapStamps[i] - state.tapStamps[i - 1];
      syncBpmControls(Math.round(60000 / (sum / (state.tapStamps.length - 1))));
     }
    });
    document.getElementById('timeSigSelect').addEventListener('change', e => {
     const [b, u] = e.target.value.split('/').map(Number);
     const s = getActiveScore(); s.beatsPerBar = b; s.beatUnit = u;
     persistScoreToBrowserCache(s);
     syncTransportUI();
    });
    document.getElementById('metroToneSelect').addEventListener('change', e => { state.metroTone = e.target.value; });
    document.getElementById('btnPlayPause').addEventListener('click', () => state.isPlaying ? stopPlayback() : startPlayback());
    function openFloatingChordEditor(mIdx) {
     const s = getActiveScore();
     const m = s.measures[mIdx] || s.measures[0];
     if (!m) return;
     state.edSelectedBarIdx = mIdx;
     const card = document.getElementById('floatingChordCard');
     const title = document.getElementById('floatingChordTitle');
     const inp = document.getElementById('quickBarChordInput');
     const cnv = document.getElementById('liveSingleChordCanvas');
     card.classList.remove('hidden');
     title.textContent = `第 ${m.bar} 小节和弦`;
     const chName = m.chord || inferMeasureChordSymbol(m, s) || 'C';
     inp.value = chName;
     const diag = buildSmartChordDiagram(chName, m, s);
     const ctx = cnv.getContext('2d');
     ctx.clearRect(0, 0, cnv.width, cnv.height);
     const titleFont = OFL_FONTS[state.titleFontKey] || OFL_FONTS.garamond;
     drawChordDiagramMini(ctx, diag, (cnv.width - (diag.numStrings === 4 ? 42 : 57)) * 0.5, 28, 1.5, '#1D1D1F', '#6E6E73', titleFont);
    }
    function commitEditedMeasureEvents(score, m) {
     if (!score || !m) return;
     delete score._cachedPlayedTonicPc;
     if(m.voiceStreams?.includes(m.events)) {
      m.mergedEvents=fusePolyphonicVoiceStreams(m.voiceStreams,m.effectiveBeats||score.beatsPerBar);
     } else if (m.mergedEvents && score.activeTrackId==null && (!state.voiceDisplayMode || state.voiceDisplayMode === 'merged' || state.voiceDisplayMode === 'dual_row' || state.voiceDisplayMode === 'side_by_side')) {
      m.mergedEvents = m.events;
     } else if (m.voiceStreams) {
      m.mergedEvents = fusePolyphonicVoiceStreams(m.voiceStreams, m.effectiveBeats || score.beatsPerBar || 4);
     }
     refreshAllScoreChordsAndDiagrams(score);
     persistScoreToBrowserCache(score);
    }
    function syncOnScoreQuickPadUI() {
     const s = getActiveScore();
     if (!s || !s.measures || !s.measures.length) return;
     state.edSelectedBarIdx = Math.max(0, Math.min(s.measures.length - 1, state.edSelectedBarIdx));
     const m = s.measures[state.edSelectedBarIdx];
     if (!m.events || !m.events.length) {
      m.events = [{ beat: 0, dur: 1, isRestEvent: true, notes: [], staff5Pitches: [] }];
     }
     state.edSelectedEvIdx = Math.max(0, Math.min(m.events.length - 1, state.edSelectedEvIdx));
     const ev = m.events[state.edSelectedEvIdx];
     const numStrings = (s.customTuningMidi && s.customTuningMidi.length) || (TUNING_PRESETS[s.tuningKey] && TUNING_PRESETS[s.tuningKey].strings) || 6;
     const tuningMidi = getTuningMidiArray(s);
     const keyInf = resolveScoreJianpuKeyInfo(s);
     state.edSelectedStr = Math.max(1, Math.min(numStrings, state.edSelectedStr || 1));
     const notesArr = ev.isRestEvent ? [] : (ev.notes || []);
     if (state.edSelectedNoteIdx >= notesArr.length) {
      const byS = notesArr.findIndex(n => n.str === state.edSelectedStr);
      state.edSelectedNoteIdx = byS >= 0 ? byS : Math.max(0, notesArr.length - 1);
     }
     const slotsEl = document.getElementById('quickSimultaneousChordSlots');
     if (slotsEl) {
      slotsEl.innerHTML = '';
      if (notesArr.length > 0) {
       notesArr.forEach((nObj, idxN) => {
        const isSel = idxN === state.edSelectedNoteIdx && nObj.str === state.edSelectedStr;
        const wm = getWrittenNoteMidiForNotation(nObj, s, tuningMidi, keyInf.useCapoMidi);
        const jd = midiToJianpuDegree(wm, keyInf.tonicPc);
        const jpStr = nObj.isDead ? '×' : `${jd.oct > 0 ? '高' : (jd.oct < 0 ? '低' : '')}${jd.sharp ? '♯' : ''}${jd.num}`;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = isSel
         ? 'h-6 px-2 rounded-lg bg-[#0071E3] text-white text-[10px] font-bold shadow-sm flex items-center gap-1'
         : 'h-6 px-2 rounded-lg bg-[#0071E3]/10 hover:bg-[#0071E3]/18 text-[#1D1D1F] text-[10px] font-semibold border border-[#0071E3]/25 flex items-center gap-1';
        chip.textContent = `${nObj.str}弦:${nObj.isDead ? '×' : nObj.fret + '品'} (简${jpStr})`;
        chip.addEventListener('click', () => {
         state.edSelectedNoteIdx = idxN;
         state.edSelectedStr = nObj.str || 1;
         syncOnScoreQuickPadUI();
         if (state.inspectorOpen && state.activeMobileTab === 'editor') renderManualEditorPanel();
         syncTransportUI();
         playGuitarNotes({ ...ev, notes: [nObj] }, s);
        });
        slotsEl.appendChild(chip);
       });
      } else {
       const emptySpan = document.createElement('span');
       emptySpan.className = 'text-[10px] text-[#86868B]';
       emptySpan.textContent = '当前为休止符（点下方 0-9 或 1-7 直接写入音符）';
       slotsEl.appendChild(emptySpan);
      }
     }
     const activeNote = (!ev.isRestEvent && notesArr[state.edSelectedNoteIdx] && notesArr[state.edSelectedNoteIdx].str === state.edSelectedStr)
      ? notesArr[state.edSelectedNoteIdx]
      : notesArr.find(n => n.str === state.edSelectedStr);
     const curValTxt = ev.isRestEvent ? '休止0' : (activeNote ? (activeNote.isDead ? '×' : `${activeNote.fret}品`) : '待加音');
     const badge = document.getElementById('quickPadCellBadge');
     if (badge) {
      badge.textContent = `第${m.bar}小节 · 同拍${notesArr.length}音 · ${state.edSelectedStr}弦(${curValTxt})`;
     }
     const strRow = document.getElementById('quickStrSelectorRow');
     if (strRow) {
      strRow.innerHTML = '';
      for (let st = 1; st <= numStrings; st++) {
       const b = document.createElement('button');
       b.type = 'button';
       const nOnS = !ev.isRestEvent ? notesArr.find(n => n.str === st) : null;
       const isSel = st === state.edSelectedStr;
       b.className = isSel
        ? 'px-1.5 py-0.5 rounded bg-[#0071E3] text-white font-bold'
        : (nOnS ? 'px-1.5 py-0.5 rounded bg-[#0071E3]/14 text-[#0071E3] font-semibold' : 'px-1.5 py-0.5 rounded bg-[#F5F5F7] text-[#6E6E73]');
       b.textContent = nOnS ? `${st}弦(${nOnS.isDead ? '×' : nOnS.fret})` : `${st}弦`;
       b.addEventListener('click', () => {
        state.edSelectedStr = st;
        const idxOnS = notesArr.findIndex(n => n.str === st);
        if (idxOnS >= 0) state.edSelectedNoteIdx = idxOnS;
        syncOnScoreQuickPadUI();
        if (state.inspectorOpen && state.activeMobileTab === 'editor') renderManualEditorPanel();
        syncTransportUI();
       });
       strRow.appendChild(b);
      }
     }
     const isJpIn = state.quickInputMode === 'jianpu';
     document.querySelectorAll('.q-inmode-btn').forEach((b) => {
      const on = b.dataset.qinputmode === (state.quickInputMode || 'fret');
      b.className = on
       ? 'q-inmode-btn px-1.5 py-0.5 rounded bg-[#1D1D1F] text-white font-semibold'
       : 'q-inmode-btn px-1.5 py-0.5 rounded text-[#6E6E73] font-medium';
     });
     const jpOctBar = document.getElementById('quickJianpuOctBar');
     if (jpOctBar) {
      jpOctBar.classList.toggle('hidden', !isJpIn);
      jpOctBar.classList.toggle('inline-flex', isJpIn);
     }
     const p10Btn = document.getElementById('btnQuickPlus10');
     if (p10Btn) {
      p10Btn.classList.toggle('hidden', isJpIn);
      p10Btn.className = state.quickPlus10
       ? 'h-6 px-1.5 rounded-lg bg-[#1D1D1F] text-white text-[10.5px] font-mono font-bold shrink-0'
       : 'h-6 px-1.5 rounded-lg bg-[#F5F5F7] hover:bg-black/[0.07] text-[#1D1D1F] text-[10.5px] font-mono font-bold shrink-0';
     }
     document.querySelectorAll('[data-qdigit]').forEach((btn) => {
      const baseD = Number(btn.dataset.qdigit);
      if (isJpIn) {
       btn.classList.toggle('hidden', baseD > 7);
       btn.textContent = baseD === 0 ? '0休' : String(baseD);
       btn.className = 'numpad-key bg-[#F5F5F7] hover:bg-[#0071E3] hover:text-white text-[#1D1D1F]';
      } else {
       btn.classList.remove('hidden');
       const shown = state.quickPlus10 ? (baseD + 10) : baseD;
       btn.textContent = String(shown);
       const isCur = activeNote && !activeNote.isDead && activeNote.fret === shown;
       btn.className = isCur
        ? 'numpad-key bg-[#0071E3] text-white shadow-sm'
        : 'numpad-key bg-[#F5F5F7] hover:bg-[#0071E3] hover:text-white text-[#1D1D1F]';
      }
     });
     document.querySelectorAll('.q-tech-pill').forEach((b) => {
      const on = (b.dataset.qtech || '') === (ev.tech || '');
      b.className = on
       ? 'q-tech-pill px-1.5 py-0.5 rounded bg-[#1D1D1F] text-white font-semibold'
       : 'q-tech-pill px-1.5 py-0.5 rounded bg-[#F5F5F7] text-[#1D1D1F] font-medium';
     });
     const arpB = document.getElementById('btnQuickArpToggle');
     if (arpB) {
      arpB.className = ev.arpeggio
       ? 'px-1.5 py-0.5 rounded bg-[#0071E3] text-white font-semibold'
       : 'px-1.5 py-0.5 rounded bg-[#F5F5F7] text-[#1D1D1F] font-medium';
     }
    }
    function applyDirectFretToSelectedCell(fretNum, allowTwoDigitCombine = false) {
     const s = getActiveScore();
     const m = s.measures[state.edSelectedBarIdx];
     const ev = m.events[state.edSelectedEvIdx];
     if (!ev) return;
     pushUndoSnapshot();
     if (state.quickInputMode === 'jianpu') {
      if (fretNum === 0) {
       ev.notes = (ev.notes || []).filter(n => n.str !== state.edSelectedStr);
       if (!ev.notes.length) ev.isRestEvent = true;
      } else if (fretNum >= 1 && fretNum <= 7) {
       const keyInf = resolveScoreJianpuKeyInfo(s);
       const tuningMidi = getTuningMidiArray(s);
       const tonicBase = 60 + (keyInf.tonicPc > 6 ? keyInf.tonicPc - 12 : keyInf.tonicPc);
       const targetWrittenMidi = tonicBase + (state.quickJianpuOct || 0) * 12 + MAJOR_SCALE_INTERVALS[fretNum - 1] + (state.quickJianpuSharp ? 1 : 0);
       const soundBase = targetWrittenMidi - 12; // Guitar 8vb sounding MIDI
       let chosenStr = state.edSelectedStr || 1;
       let chosenFret = soundBase - (tuningMidi[chosenStr - 1] || 52);
       if (chosenFret < 0 || chosenFret > 20) {
        const occupied = new Set((ev.notes || []).filter((_, idx) => idx !== state.edSelectedNoteIdx).map(x => x.str));
        for (let st = 1; st <= tuningMidi.length; st++) {
         const f = soundBase - tuningMidi[st - 1];
         if (f >= 0 && f <= 17 && !occupied.has(st)) { chosenStr = st; chosenFret = f; break; }
        }
        chosenFret = Math.max(0, Math.min(24, soundBase - (tuningMidi[chosenStr - 1] || 52)));
       }
       ev.isRestEvent = false;
       ev.notes = (ev.notes || []).filter(n => n.str !== chosenStr);
       ev.notes.push({ str: chosenStr, fret: chosenFret, isDead: false });
       ev.notes.sort((a, b) => a.str - b.str);
       state.edSelectedStr = chosenStr;
       state.edSelectedNoteIdx = Math.max(0, ev.notes.findIndex(n => n.str === chosenStr));
      }
      commitEditedMeasureEvents(s, m);
      syncOnScoreQuickPadUI();
      if (state.inspectorOpen && state.activeMobileTab === 'editor') renderManualEditorPanel();
      syncTransportUI();
      if (!ev.isRestEvent) playGuitarNotes(ev, s);
      return;
     }
     let finalFret = fretNum;
     const now = performance.now();
     if (allowTwoDigitCombine && !state.quickPlus10 && (now - state.lastDigitTapTs < 620) && (state.lastDigitTapVal === 1 || state.lastDigitTapVal === 2)) {
      const cand = state.lastDigitTapVal * 10 + fretNum;
      if (cand <= 24) finalFret = cand;
      state.lastDigitTapTs = 0;
     } else {
      state.lastDigitTapTs = now;
      state.lastDigitTapVal = fretNum;
     }
     ev.isRestEvent = false;
     const prevOnStr = (ev.notes || []).find(n => n.str === state.edSelectedStr);
     const keepDur = prevOnStr && prevOnStr.noteDur ? prevOnStr.noteDur : undefined;
     ev.notes = (ev.notes || []).filter(n => n.str !== state.edSelectedStr);
     const updatedN = { str: state.edSelectedStr, fret: Math.max(0, Math.min(24, finalFret)), isDead: false };
     if (keepDur) updatedN.noteDur = keepDur;
     ev.notes.push(updatedN);
     ev.notes.sort((a, b) => a.str - b.str);
     state.edSelectedNoteIdx = Math.max(0, ev.notes.findIndex(n => n.str === state.edSelectedStr));
     state.quickPlus10 = false;
     commitEditedMeasureEvents(s, m);
     syncOnScoreQuickPadUI();
     if (state.inspectorOpen && state.activeMobileTab === 'editor') renderManualEditorPanel();
     syncTransportUI();
     playGuitarNotes(ev, s);
    }
    (() => {
     let draggingNeck = false;
     let neckMoved = false;
     let startX = 0, startY = 0;
     let basePanX = 0, baseTiltX = 0, baseTiltY = 0;
     let neckInertiaRaf = null;
     const getCanvasCoords = (e) => {
      const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
      if (window.OsfViewport && typeof window.OsfViewport.mapClientPoint === 'function' && window.OsfViewport.isForcedLandscape?.()) {
       const mp = window.OsfViewport.mapClientPoint(t.clientX, t.clientY, mainCanvas);
       return {
        cx: mp.nx * mainCanvas.width,
        cy: mp.ny * mainCanvas.height,
        cssX: mp.x,
        cssY: mp.y,
        rectW: Math.max(1, mp.width),
        rectH: Math.max(1, mp.height)
       };
      }
      const rect = mainCanvas.getBoundingClientRect();
      const dprX = mainCanvas.width / Math.max(1, rect.width);
      const dprY = mainCanvas.height / Math.max(1, rect.height);
      return {
       cx: (t.clientX - rect.left) * dprX,
       cy: (t.clientY - rect.top) * dprY,
       cssX: t.clientX - rect.left,
       cssY: t.clientY - rect.top,
       rectW: Math.max(1, rect.width),
       rectH: Math.max(1, rect.height)
      };
     };
     const startNeckInertia = () => {
      if (neckInertiaRaf) cancelAnimationFrame(neckInertiaRaf);
      const glide = () => {
       if (draggingNeck) return;
       if (Math.abs(state.neckVelX) < 0.0006 && Math.abs(state.neckVelY) < 0.0006) return;
       state.neckPanX = Math.max(-0.40, Math.min(0.40, state.neckPanX + state.neckVelX));
       state.neckTiltX = Math.max(-0.58, Math.min(0.58, state.neckTiltX + state.neckVelX * 0.85));
       state.neckTiltY = Math.max(-0.34, Math.min(0.66, state.neckTiltY + state.neckVelY));
       state.neckVelX *= 0.88;
       state.neckVelY *= 0.88;
       renderFrameDeterministic(state.currentTimeSec);
       neckInertiaRaf = requestAnimationFrame(glide);
      };
      neckInertiaRaf = requestAnimationFrame(glide);
     };
     const onPointerDown = (e) => {
      const pt = getCanvasCoords(e);
      const fb = mainCanvas._fretboardRect;
      if (fb && pt.cx >= fb.x0 && pt.cx <= fb.x1 && pt.cy >= fb.y0 && pt.cy <= fb.y1) {
       const rst = mainCanvas._fretResetRect;
       if (rst && pt.cx >= rst.x0 && pt.cx <= rst.x1 && pt.cy >= rst.y0 && pt.cy <= rst.y1) {
        state.neckPanX = 0; state.neckTiltX = 0; state.neckTiltY = 0; state.neckZoom = 1.0;
        state.neckVelX = 0; state.neckVelY = 0;
        syncTransportUI();
        showToast('已复位 3D 琴颈标准视角');
        if (e.cancelable) e.preventDefault();
        return;
       }
       draggingNeck = true;
       neckMoved = false;
       startX = pt.cssX;
       startY = pt.cssY;
       basePanX = state.neckPanX || 0;
       baseTiltX = state.neckTiltX || 0;
       baseTiltY = state.neckTiltY || 0;
       state.neckVelX = 0;
       state.neckVelY = 0;
       if (e.cancelable && e.type === 'touchstart') e.preventDefault();
      }
     };
     const onPointerMove = (e) => {
      if (!draggingNeck) return;
      if (e.cancelable) e.preventDefault();
      const pt = getCanvasCoords(e);
      const dx = (pt.cssX - startX) / pt.rectW;
      const dy = (pt.cssY - startY) / pt.rectH;
      if (Math.abs(dx) > 0.004 || Math.abs(dy) > 0.004) neckMoved = true;
      const nextPan = Math.max(-0.40, Math.min(0.40, basePanX + dx * 0.95));
      const nextYaw = Math.max(-0.58, Math.min(0.58, baseTiltX + dx * 1.15));
      const nextPitch = Math.max(-0.34, Math.min(0.66, baseTiltY + dy * 2.1));
      state.neckVelX = (nextPan - state.neckPanX) * 0.45;
      state.neckVelY = (nextPitch - state.neckTiltY) * 0.45;
      state.neckPanX = nextPan;
      state.neckTiltX = nextYaw;
      state.neckTiltY = nextPitch;
      renderFrameDeterministic(state.currentTimeSec);
     };
     const onPointerUp = () => {
      if (draggingNeck) {
       draggingNeck = false;
       if (neckMoved) startNeckInertia();
      }
     };
     mainCanvas.addEventListener('mousedown', onPointerDown);
     window.addEventListener('mousemove', onPointerMove);
     window.addEventListener('mouseup', onPointerUp);
     mainCanvas.addEventListener('touchstart', onPointerDown, { passive: false });
     window.addEventListener('touchmove', onPointerMove, { passive: false });
     window.addEventListener('touchend', onPointerUp);
     mainCanvas.addEventListener('dblclick', (e) => {
      const pt = getCanvasCoords(e);
      const fb = mainCanvas._fretboardRect;
      if (fb && pt.cx >= fb.x0 && pt.cx <= fb.x1 && pt.cy >= fb.y0 && pt.cy <= fb.y1) {
       state.neckPanX = 0; state.neckTiltX = 0; state.neckTiltY = 0; state.neckZoom = 1.0;
       syncTransportUI();
       showToast('已复位 3D 琴颈标准视角');
      }
     });
     mainCanvas.addEventListener('wheel', (e) => {
      const pt = getCanvasCoords(e);
      const fb = mainCanvas._fretboardRect;
      if (fb && pt.cx >= fb.x0 && pt.cx <= fb.x1 && pt.cy >= fb.y0 && pt.cy <= fb.y1) {
       e.preventDefault();
       state.neckZoom = Math.max(0.90, Math.min(1.85, (state.neckZoom || 1.0) - e.deltaY * 0.0012));
       renderFrameDeterministic(state.currentTimeSec);
      }
     }, { passive: false });
     mainCanvas.addEventListener('click', (e) => {
      if (neckMoved) { neckMoved = false; return; }
      if (window.StageDirectEditor && typeof window.StageDirectEditor.consumeCanvasDragFlag === 'function' && window.StageDirectEditor.consumeCanvasDragFlag()) {
       return;
      }
      const pt = getCanvasCoords(e);
      // Allow clicking corner metronome or visible header elements even during live playback
      const sde = window.StageDirectEditor;
      if (sde && typeof sde.hitTestCanvasElement === 'function') {
       const hitMetro = sde.hitTestCanvasElement(pt.cx, pt.cy, { onlyKeys: ['metronome'], requireActive: true });
       if (hitMetro && sde.focusCanvasElement?.(hitMetro)) return;
      }
      const fb = mainCanvas._fretboardRect;
      if (fb && pt.cx >= fb.x0 && pt.cx <= fb.x1 && pt.cy >= fb.y0 && pt.cy <= fb.y1) {
       if (sde && typeof sde.focusCanvasElement === 'function') sde.focusCanvasElement('fretboard');
       return;
      }
      const hitChord = (mainCanvas._hitChords || []).find(h => pt.cx >= h.x0 && pt.cx <= h.x1 && pt.cy >= h.y0 && pt.cy <= h.y1);
      if (hitChord && !state.isPlaying) {
       if (sde && typeof sde.pulseToolbarElement === 'function') sde.pulseToolbarElement('chords');
       openFloatingChordEditor(hitChord.mIdx);
       return;
      }
      const hitNoteEarly = (mainCanvas._hitNotes || []).find(hn => pt.cx >= hn.x0 && pt.cx <= hn.x1 && pt.cy >= hn.y0 && pt.cy <= hn.y1);
      if (!hitNoteEarly && sde && typeof sde.hitTestCanvasElement === 'function') {
       const hitEl = sde.hitTestCanvasElement(pt.cx, pt.cy, { onlyKeys: ['chords', 'tempo', 'title', 'fretboard'], requireActive: true });
       if (hitEl && sde.focusCanvasElement?.(hitEl)) return;
      }
      if (!state.isPlaying || state.tapEditMode || state.activeWorkspace === 'editor') {
       if(state.activeWorkspace==='editor' && reviewCanvasPoint(pt.cx,pt.cy))return;
       const hitNote = (mainCanvas._hitNotes || []).find(hn => pt.cx >= hn.x0 && pt.cx <= hn.x1 && pt.cy >= hn.y0 && pt.cy <= hn.y1);
       const hitEv = hitNote || (mainCanvas._hitEvents || []).find(h => pt.cx >= h.x0 && pt.cx <= h.x1 && pt.cy >= h.y0 && pt.cy <= h.y1);
      if (hitNote && hitNote.event && openDirectNoteEditor(hitNote)) return;
      if (hitEv && (state.tapEditMode || state.activeWorkspace === 'editor' || window.innerWidth >= 768)) {
        stopPlayback();
        state.edSelectedBarIdx = hitEv.mIdx;
        state.edSelectedEvIdx = hitEv.eIdx;
        const sObj = getActiveScore();
        const evTarget = sObj.measures[hitEv.mIdx] && sObj.measures[hitEv.mIdx].events[hitEv.eIdx];
        if (hitNote && hitNote.nIdx !== undefined) {
         state.edSelectedNoteIdx = hitNote.nIdx;
         state.edSelectedStr = hitNote.str || 1;
        } else if (hitEv.tabTopPx !== null && hitEv.tabGapPx > 1) {
         const rawStr = Math.round((pt.cy - hitEv.tabTopPx) / hitEv.tabGapPx) + 1;
         state.edSelectedStr = Math.max(1, Math.min(hitEv.numStrings || 6, rawStr));
         const foundIdx = evTarget && evTarget.notes ? evTarget.notes.findIndex(nn => nn.str === state.edSelectedStr) : -1;
         state.edSelectedNoteIdx = foundIdx >= 0 ? foundIdx : 0;
        } else {
         state.edSelectedNoteIdx = 0;
         if (evTarget && evTarget.notes && evTarget.notes[0]) state.edSelectedStr = evTarget.notes[0].str || 1;
        }
        const s = getActiveScore();
        const ev = s.measures[hitEv.mIdx].events[hitEv.eIdx];
        setDirectTapEditActive(true, false);
        if (state.inspectorOpen && state.activeMobileTab === 'editor') renderManualEditorPanel();
        playGuitarNotes(ev, s);
        syncTransportUI();
        return;
       }
       if (state.tapEditMode || state.activeWorkspace === 'editor') {
        const hitM = (mainCanvas._hitMeasures || []).find(m => pt.cx >= m.x0 && pt.cx <= m.x1 && pt.cy >= m.y0 && pt.cy <= m.y1);
        if (hitM) {
         stopPlayback();
         const s = getActiveScore();
         const mObj = s.measures[hitM.mIdx];
         const relBeat = ((pt.cx - hitM.x0) / Math.max(1, hitM.x1 - hitM.x0)) * s.beatsPerBar;
         let bestIdx = 0, bestDist = 999;
         mObj.events.forEach((ev, idx) => {
          const d = Math.abs((ev.beat || 0) - relBeat);
          if (d < bestDist) { bestDist = d; bestIdx = idx; }
         });
         state.edSelectedBarIdx = hitM.mIdx;
         state.edSelectedEvIdx = bestIdx;
         if (hitM.tabTopPx !== null && hitM.tabGapPx > 1) {
          const rawStr = Math.round((pt.cy - hitM.tabTopPx) / hitM.tabGapPx) + 1;
          state.edSelectedStr = Math.max(1, Math.min(hitM.numStrings || 6, rawStr));
         }
         setDirectTapEditActive(true, false);
         syncTransportUI();
         return;
        }
       }
      }
      if (state.isPlaying) stopPlayback(); else startPlayback();
     });
    })();
    document.getElementById('btnRestart').addEventListener('click', () => { state.currentTimeSec = 0; state.triggeredKeys.clear(); syncTransportUI(); });
    document.getElementById('btnLoopToggle').addEventListener('click', e => {
     state.loopEnabled = !state.loopEnabled;
     e.currentTarget.className = state.loopEnabled
      ? 'w-8 h-8 rounded-full bg-[#1D1D1F] text-white flex items-center justify-center apple-transition'
      : 'w-8 h-8 rounded-full bg-black/[0.05] text-[#6E6E73] flex items-center justify-center apple-transition';
    });
    document.getElementById('timelineScrubber').addEventListener('input', e => {
     state.currentTimeSec = (Number(e.target.value) / 1000) * getExactScoreDurationSec();
     state.triggeredKeys.clear();
     syncTransportUI();
    });
    document.getElementById('speedSelect').addEventListener('change', e => { state.speed = Number(e.target.value) || 1; });
    function syncStageAudioToggleUI(targetScore = null) {
     const sc = targetScore || (typeof getActiveScore === 'function' ? getActiveScore() : null);
     const sync = (sc && typeof ensureScoreAudioSync === 'function') ? ensureScoreAudioSync(sc) : null;
     const synthMuted = sync?.mix ? Boolean(sync.mix.synthMuted) : !state.audioEnabled;
     const synthOn = !synthMuted;
     state.audioEnabled = synthOn;
     const hasVid = Boolean(state.vidElement && !state.vidUsingSynthetic4K);
     const vidMuted = sync?.mix ? Boolean(sync.mix.videoMuted) : false;
     const vidOn = hasVid && !vidMuted;

     const btnS = document.getElementById('btnAudioToggle');
     if (btnS) {
      btnS.setAttribute('aria-pressed', String(synthOn));
      btnS.classList.toggle('is-on', synthOn);
      btnS.classList.toggle('is-muted', !synthOn);
      btnS.title = synthOn ? '谱面音：已开启（点击静音）' : '谱面音：已静音（点击开启）';
     }
     document.getElementById('iconAudioOn')?.classList.toggle('hidden', !synthOn);
     document.getElementById('iconAudioOff')?.classList.toggle('hidden', synthOn);

     const btnV = document.getElementById('btnVideoAudioToggle');
     if (btnV) {
      btnV.hidden = !hasVid;
      btnV.setAttribute('aria-pressed', String(vidOn));
      btnV.classList.toggle('is-on', vidOn);
      btnV.classList.toggle('is-muted', !vidOn);
      btnV.title = vidOn ? '原视频音：已开启（点击静音）' : '原视频音：已静音（点击开启）';
     }
     document.getElementById('iconVidAudioOn')?.classList.toggle('hidden', !vidOn);
     document.getElementById('iconVidAudioOff')?.classList.toggle('hidden', vidOn);

     const mobS = document.getElementById('osfMobSynthAudio');
     if (mobS) {
      mobS.setAttribute('aria-pressed', String(synthOn));
      mobS.classList.toggle('is-on', synthOn);
      mobS.classList.toggle('is-muted', !synthOn);
      mobS.title = synthOn ? '谱面音：开' : '谱面音：关';
     }
     const mobV = document.getElementById('osfMobVideoAudio');
     if (mobV) {
      mobV.hidden = !hasVid;
      mobV.setAttribute('aria-pressed', String(vidOn));
      mobV.classList.toggle('is-on', vidOn);
      mobV.classList.toggle('is-muted', !vidOn);
      mobV.title = vidOn ? '原片音：开' : '原片音：关';
     }
     if (window.JianyingTimeline?.syncAudioPills) window.JianyingTimeline.syncAudioPills(sc);
    }
    function toggleStageSynthAudio() {
     const sc = typeof getActiveScore === 'function' ? getActiveScore() : null;
     if (sc && typeof ensureScoreAudioSync === 'function') {
      const sync = ensureScoreAudioSync(sc);
      sync.mix.synthMuted = !Boolean(sync.mix.synthMuted);
      state.audioEnabled = !sync.mix.synthMuted;
      if (!sc.isPublicDemo && typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(sc);
      if (typeof BgmRuntime !== 'undefined' && BgmRuntime?.updateLiveMix) BgmRuntime.updateLiveMix(sc, Number(state.speed) || 1);
      if (typeof syncBacking === 'function') syncBacking(sc);
     } else {
      state.audioEnabled = !state.audioEnabled;
     }
     syncStageAudioToggleUI(sc);
     if (typeof showToast === 'function') showToast(state.audioEnabled ? '谱面音已开启' : '谱面音已静音');
    }
    function toggleStageVideoAudio() {
     const sc = typeof getActiveScore === 'function' ? getActiveScore() : null;
     if (!state.vidElement || state.vidUsingSynthetic4K) {
      if (typeof showToast === 'function') showToast('请先导入实拍视频');
      return;
     }
     if (sc && typeof ensureScoreAudioSync === 'function') {
      const sync = ensureScoreAudioSync(sc);
      sync.mix.videoMuted = !Boolean(sync.mix.videoMuted);
      if (!sc.isPublicDemo && typeof persistScoreToBrowserCache === 'function') persistScoreToBrowserCache(sc);
      if (typeof BgmRuntime !== 'undefined' && BgmRuntime?.updateLiveMix) BgmRuntime.updateLiveMix(sc, Number(state.speed) || 1);
      if (typeof TimelineClipEngine !== 'undefined' && TimelineClipEngine?.syncVideoAudioLiveGain) {
       TimelineClipEngine.syncVideoAudioLiveGain(sc);
      }
      if (window.WorkbenchShell?.getActiveStep?.() === 'stage') {
       syncStageBackdropVideoTime(sc, state.currentTimeSec, Boolean(state.isPlaying));
      }
      if (typeof showToast === 'function') showToast(sync.mix.videoMuted ? '原视频音已静音' : '原视频音已开启');
     }
     syncStageAudioToggleUI(sc);
    }
    window.syncStageAudioToggleUI = syncStageAudioToggleUI;
    window.toggleStageSynthAudio = toggleStageSynthAudio;
    window.toggleStageVideoAudio = toggleStageVideoAudio;
    document.getElementById('btnAudioToggle')?.addEventListener('click', toggleStageSynthAudio);
    document.getElementById('btnVideoAudioToggle')?.addEventListener('click', toggleStageVideoAudio);
    document.querySelectorAll('.export-preset-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.exportPreset = b.dataset.export;
      document.querySelectorAll('.export-preset-btn').forEach(x => {
       x.className = x.dataset.export === state.exportPreset
        ? 'export-preset-btn w-full p-2.5 rounded-xl border border-[#1D1D1F] bg-[#1D1D1F]/[0.03] text-left'
        : 'export-preset-btn w-full p-2.5 rounded-xl border border-black/[0.08] bg-white text-left';
      });
     });
    });
    document.getElementById('exportResSelect').addEventListener('change', e => { state.exportRes = Number(e.target.value) || 1080; resizeStage(); });
    document.getElementById('exportFpsSelect').addEventListener('change', e => { state.exportFps = Number(e.target.value) || 60; });
    document.getElementById('btnHeaderExport').addEventListener('click', () => {
     if (state.activeWorkspace === 'videostudio') {
      document.getElementById('btnExportCompositeVideo').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      showToast('已定位至叠谱视频导出栏');
      return;
     }
     openSecondaryDrawer('export', true);
    });
    document.getElementById('btnRunExport').addEventListener('click', exportFrameExactVideo);
    const mCache = document.getElementById('modalCacheManager');
    document.getElementById('btnCacheModal').addEventListener('click', () => {
     mCache.classList.remove('hidden'); mCache.classList.add('flex');
     const badge = document.getElementById('liveHtmlSizeBadge');
     if (badge && !badge.dataset.measured) {
      badge.dataset.measured = '1';
      setTimeout(() => {
       try {
        const htmlBytes = new Blob([document.documentElement.outerHTML]).size;
        badge.textContent = `${(htmlBytes / (1024 * 1024)).toFixed(2)} MB`;
       } catch (_) {}
      }, 0);
     }
    });
    document.getElementById('btnCloseCacheModal').addEventListener('click', () => { mCache.classList.add('hidden'); mCache.classList.remove('flex'); });
    document.getElementById('btnCheckUpdateNow').addEventListener('click', () => runCloudVersionCheck(false));
    document.getElementById('btnPurgeShellCache').addEventListener('click', async () => {
     try { await clearStudioStaticCache(); } catch (_) {}
     showToast('已刷新网页静态代码缓存');
    });
    document.getElementById('btnPurgeAllCache').addEventListener('click', async () => {
     try { await clearStudioStaticCache(); } catch (_) {}
     try { localStorage.removeItem(LS_FALLBACK_KEY); } catch (_) {}
     try {
      const db = await openCacheIdb();
      if (db) {
       try {
        await new Promise(r => { const tx = db.transaction(IDB_STORE, 'readwrite'); tx.objectStore(IDB_STORE).clear(); tx.oncomplete = r; tx.onerror = r; tx.onabort = r; });
       } finally {
        try { db.close(); } catch (_) {}
       }
      }
     } catch (_) {}
     state.cachedVault = [];
     loadedPageImagesMap.clear();
     await selectScoreById('public_domain_romance');
     mCache.classList.add('hidden'); mCache.classList.remove('flex');
     showToast('已彻底清空浏览器本地导入谱库缓存');
    });
    const shell = document.getElementById('appShell');
    const dropOv = document.getElementById('dropZoneOverlay');
    const hideFileDrop=()=>{dropOv.classList.add('hidden');dropOv.classList.remove('flex');};
    document.addEventListener('dragover',e=>{
     if(!Array.from(e.dataTransfer?.types||[]).includes('Files'))return;
     e.preventDefault();e.dataTransfer.dropEffect='copy';dropOv.classList.remove('hidden');dropOv.classList.add('flex');
    });
    document.addEventListener('dragleave',e=>{if(!e.relatedTarget)hideFileDrop();});
    document.addEventListener('drop',e=>{hideFileDrop();if(e.dataTransfer?.files?.length){e.preventDefault();handleUserImportedFiles(e.dataTransfer.files);}});
    window.addEventListener('dragend',hideFileDrop);window.addEventListener('blur',hideFileDrop);
    document.addEventListener('keydown',e=>{if(e.key==='Escape')hideFileDrop();});
    window.addEventListener('paste', e => {
     const items = (e.clipboardData && e.clipboardData.items) ? Array.from(e.clipboardData.items) : [];
     const imgFiles = items.filter(it => it.type && it.type.startsWith('image/')).map(it => it.getAsFile()).filter(Boolean);
     if (imgFiles.length > 0) {
      e.preventDefault();
      handleUserImportedFiles(imgFiles);
     }
    });
    window.addEventListener('keydown', e => {
     if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
     if (e.code === 'Space') {
      if (document.querySelector('dialog[open]') || e.defaultPrevented || e.repeat) return;
      e.preventDefault();
      if (window.WorkbenchShell?.getActiveStep() === 'import' && ScoreDesk.isEditing()) return ScoreDesk.play();
      state.isPlaying ? stopPlayback() : startPlayback();
     }
    });
    let stageResizeRaf = 0;
    function queueStageResize() {
     if (stageResizeRaf) return;
     stageResizeRaf = requestAnimationFrame(() => {
      stageResizeRaf = 0;
      resizeStage();
     });
    }
    window.addEventListener('resize', queueStageResize);
    const CURRENT_APP_VERSION = '__OSF_APP_VERSION__';
    function pushUndoSnapshot() {
     const s = getActiveScore();
     try {
      const snap = JSON.stringify({
       measures: s.measures,
       bpm: s.bpm,
       beatsPerBar: s.beatsPerBar,
       beatUnit: s.beatUnit,
       tuningKey: s.tuningKey,
       capo: s.capo
      });
      state.undoStack.push({ scoreId: s.id, snap });
      if (state.undoStack.length > 25) state.undoStack.shift();
     } catch (_) {}
    }
    function handleUndoLastEdit() {
     const s = getActiveScore();
     for (let i = state.undoStack.length - 1; i >= 0; i--) {
      if (state.undoStack[i].scoreId === s.id) {
       const item = state.undoStack.splice(i, 1)[0];
       try {
        const data = JSON.parse(item.snap);
        s.measures = data.measures;
        syncScoreActiveVoiceEvents(s);delete s._cachedPlayedTonicPc;refreshAllScoreChordsAndDiagrams(s);
        s.bpm = data.bpm;
        s.beatsPerBar = data.beatsPerBar;
        s.beatUnit = data.beatUnit;
        s.tuningKey = data.tuningKey;
        s.capo = data.capo;
        persistScoreToBrowserCache(s);
        renderManualEditorPanel();
        syncTransportUI();
        showToast('↶ 已撤销上一步修改');
       } catch (_) {}
       return;
      }
     }
     showToast('没有可撤销的历史修改步骤');
    }
    function renderManualEditorPanel() {
     const score = getActiveScore();
     if (!score || !score.measures || !score.measures.length) return;
     state.edSelectedBarIdx = Math.max(0, Math.min(score.measures.length - 1, state.edSelectedBarIdx));
     const m = score.measures[state.edSelectedBarIdx];
     if (!m.events || !m.events.length) {
      m.events = [{ beat: 0, dur: 1, isRestEvent: true, notes: [], staff5Pitches: [] }];
     }
     state.edSelectedEvIdx = Math.max(0, Math.min(m.events.length - 1, state.edSelectedEvIdx));
     const ev = m.events[state.edSelectedEvIdx];
     const barSel = document.getElementById('edBarSelect');
     if (barSel) {
      barSel.innerHTML = score.measures.map((barObj, idx) =>
       `<option value="${idx}" ${idx === state.edSelectedBarIdx ? 'selected' : ''}>第 ${barObj.bar} 小节 (第 ${(barObj.row || 0) + 1} 行 · ${barObj.events.length} 事件)</option>`
      ).join('');
     }
     const chordInp = document.getElementById('edBarChordInput');
     if (chordInp) chordInp.value = m.chord || '';
     const sumB = (m.leadingRestBeats || 0) + m.events.reduce((acc, x) => acc + (x.dur || 0.5), 0);
     const sumLbl = document.getElementById('edMeasureBeatSum');
     if (sumLbl) {
      sumLbl.textContent = `本小节拍数合计: ${sumB.toFixed(2)} / ${score.beatsPerBar} 拍`;
     }
     const chipsRow = document.getElementById('edEventChipsRow');
     if (chipsRow) {
      chipsRow.innerHTML = '';
      m.events.forEach((eItem, idx) => {
       const btn = document.createElement('button');
       btn.type = 'button';
       const active = idx === state.edSelectedEvIdx;
       const lbl = eItem.isRestEvent
        ? `𝄽 休止 (${+eItem.dur.toFixed(2)}拍)`
        : eItem.notes.map(n => n.isDead ? `${n.str}×` : `${n.str}:${n.fret}`).join('+') + (eItem.tech ? ` [${eItem.tech}]` : '');
       btn.className = active
        ? 'px-2.5 py-1 rounded-xl bg-[#0071E3] text-white text-[11.5px] font-semibold shadow-sm'
        : 'px-2.5 py-1 rounded-xl bg-white border border-black/[0.08] text-[#1D1D1F] text-[11.5px] font-medium hover:border-[#0071E3]';
       btn.textContent = lbl;
       btn.addEventListener('click', () => {
        state.edSelectedEvIdx = idx;
        state.currentTimeSec = (getMeasureStartBeat(score, state.edSelectedBarIdx) + (eItem.beat || 0)) * getSecPerBeat(score);
        renderManualEditorPanel();
        syncTransportUI();
       });
       chipsRow.appendChild(btn);
      });
     }
     const titleEl = document.getElementById('edActiveEventTitle');
     const restBtn = document.getElementById('btnEdToggleRest');
     if (titleEl) {
      titleEl.textContent = `第 ${m.bar} 小节 · 事件 #${state.edSelectedEvIdx + 1} (${ev.isRestEvent ? '休止符' : '音符/和弦'})`;
     }
     if (restBtn) {
      restBtn.textContent = ev.isRestEvent ? '转为实音符' : '𝄽 转为休止符';
     }
     const strWrap = document.getElementById('edStringMatrixWrap');
     const simulList = document.getElementById('edSimultaneousNotesList');
     const simulBadge = document.getElementById('edSimulCountBadge');
     const strGrid = document.getElementById('edSixStringGrid');
     const techSec = document.getElementById('edTechSection');
     if (ev.isRestEvent) {
      if (strWrap) strWrap.classList.add('hidden');
      if (techSec) techSec.classList.add('hidden');
     } else {
      if (strWrap) strWrap.classList.remove('hidden');
      if (techSec) techSec.classList.remove('hidden');
      const edNumStrings = (score.customTuningMidi && score.customTuningMidi.length) || (TUNING_PRESETS[score.tuningKey] && TUNING_PRESETS[score.tuningKey].strings) || 6;
      const tuningMidi = getTuningMidiArray(score);
      const keyInf = resolveScoreJianpuKeyInfo(score);
      ev.notes = ev.notes || [];
      if (state.edSelectedNoteIdx >= ev.notes.length) state.edSelectedNoteIdx = Math.max(0, ev.notes.length - 1);
      if (simulBadge) {
       simulBadge.textContent = `同拍同时发音列表（当前同时响 ${ev.notes.length} 个音 · 可逐个独立改弦/品/音高/时值）`;
      }
      if (simulList) {
       simulList.innerHTML = '';
       ev.notes.forEach((nObj, nIdx) => {
        const isSelRow = nIdx === state.edSelectedNoteIdx;
        const wm = getWrittenNoteMidiForNotation(nObj, score, tuningMidi, keyInf.useCapoMidi);
        const jd = midiToJianpuDegree(wm, keyInf.tonicPc);
        const pitchTxt = nObj.isDead ? '闷音×' : `${NOTE_NAMES_12[((wm % 12) + 12) % 12]}${Math.floor(wm / 12) - 1}`;
        const jpTxt = nObj.isDead ? '×' : `${jd.oct > 0 ? '高' : (jd.oct < 0 ? '低' : '')}${jd.sharp ? '♯' : ''}${jd.num}`;
        const row = document.createElement('div');
        row.className = isSelRow
         ? 'p-1.5 rounded-xl bg-white border-2 border-[#0071E3] flex flex-wrap items-center justify-between gap-1 text-[11px] shadow-sm'
         : 'p-1.5 rounded-xl bg-white/90 border border-black/[0.06] flex flex-wrap items-center justify-between gap-1 text-[11px]';
        let strOpts = '';
        for (let st = 1; st <= edNumStrings; st++) {
         strOpts += `<option value="${st}" ${nObj.str === st ? 'selected' : ''}>${st}弦</option>`;
        }
        const curNDur = nObj.noteDur ? Number(nObj.noteDur) : 0;
        row.innerHTML = `
         <div class="flex items-center gap-1">
          <button type="button" class="n-sel-btn px-1.5 py-0.5 rounded-md ${isSelRow ? 'bg-[#0071E3] text-white' : 'bg-[#F5F5F7] text-[#1D1D1F]'} font-bold text-[10px]">音#${nIdx + 1}</button>
          <select class="n-str-sel h-6 px-1 rounded bg-[#F5F5F7] font-semibold text-[10.5px] outline-none">${strOpts}</select>
          <button type="button" class="n-fret-dec w-5 h-6 rounded bg-[#F5F5F7] font-bold">-</button>
          <input type="text" inputmode="numeric" value="${nObj.isDead ? 'X' : nObj.fret}" class="n-fret-inp w-9 h-6 text-center rounded bg-white border border-black/15 font-mono font-bold text-[11.5px]" />
          <button type="button" class="n-fret-inc w-5 h-6 rounded bg-[#F5F5F7] font-bold">+</button>
         </div>
         <div class="flex items-center gap-1">
          <span class="px-1.5 py-0.5 rounded bg-[#0071E3]/10 text-[#0071E3] font-mono font-semibold text-[10px]" title="对应五线谱音名与简谱唱名">${pitchTxt} · 简${jpTxt}</span>
          <select class="n-dur-sel h-6 px-1 rounded bg-[#F5F5F7] text-[10px] font-medium outline-none" title="该音独立延音时长（多声部同拍不同时值）">
           <option value="0" ${curNDur === 0 ? 'selected' : ''}>随拍</option>
           <option value="0.5" ${Math.abs(curNDur - 0.5) < 0.05 ? 'selected' : ''}>延8分</option>
           <option value="1" ${Math.abs(curNDur - 1) < 0.05 ? 'selected' : ''}>延1拍</option>
           <option value="2" ${Math.abs(curNDur - 2) < 0.05 ? 'selected' : ''}>延2拍</option>
           <option value="4" ${Math.abs(curNDur - 4) < 0.05 ? 'selected' : ''}>延4拍</option>
          </select>
          <button type="button" class="n-play-one px-1.5 h-6 rounded bg-[#F5F5F7] hover:bg-black/[0.08] text-[10px] font-semibold" title="单独试听此音">试听</button>
          <button type="button" class="n-del-one px-1.5 h-6 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 text-[10px] font-bold" title="仅删除同拍中的这一个音">删</button>
         </div>
        `;
        const commitRowChange = (playSingle = false) => {
         delete nObj.midi; delete nObj.jianpuNum;
         commitEditedMeasureEvents(score, m);
         renderManualEditorPanel();
         if (state.tapEditMode) syncOnScoreQuickPadUI();
         syncTransportUI();
         playGuitarNotes(playSingle ? { ...ev, notes: [nObj] } : ev, score);
        };
        row.querySelector('.n-sel-btn').addEventListener('click', () => {
         state.edSelectedNoteIdx = nIdx;
         state.edSelectedStr = nObj.str || 1;
         renderManualEditorPanel();
         if (state.tapEditMode) syncOnScoreQuickPadUI();
         syncTransportUI();
        });
        row.querySelector('.n-str-sel').addEventListener('change', (e) => {
         pushUndoSnapshot();
         nObj.str = Number(e.target.value) || 1;
         state.edSelectedNoteIdx = nIdx;
         state.edSelectedStr = nObj.str;
         commitRowChange(true);
        });
        row.querySelector('.n-fret-dec').addEventListener('click', () => {
         pushUndoSnapshot();
         nObj.isDead = false;
         nObj.fret = Math.max(0, (nObj.fret || 0) - 1);
         state.edSelectedNoteIdx = nIdx;
         commitRowChange(true);
        });
        row.querySelector('.n-fret-inc').addEventListener('click', () => {
         pushUndoSnapshot();
         nObj.isDead = false;
         nObj.fret = Math.min(24, (nObj.fret || 0) + 1);
         state.edSelectedNoteIdx = nIdx;
         commitRowChange(true);
        });
        row.querySelector('.n-fret-inp').addEventListener('change', (e) => {
         pushUndoSnapshot();
         const rv = e.target.value.trim().toUpperCase();
         if (rv === 'X' || rv === '×') { nObj.isDead = true; nObj.fret = 0; }
         else if (rv !== '' && !Number.isNaN(Number(rv))) { nObj.isDead = false; nObj.fret = Math.max(0, Math.min(24, parseInt(rv, 10))); }
         state.edSelectedNoteIdx = nIdx;
         commitRowChange(false);
        });
        row.querySelector('.n-dur-sel').addEventListener('change', (e) => {
         pushUndoSnapshot();
         const dv = Number(e.target.value);
         if (dv > 0) nObj.noteDur = dv; else delete nObj.noteDur;
         commitRowChange(false);
        });
        row.querySelector('.n-play-one').addEventListener('click', () => {
         playGuitarNotes({ ...ev, notes: [nObj] }, score);
        });
        row.querySelector('.n-del-one').addEventListener('click', () => {
         pushUndoSnapshot();
         ev.notes.splice(nIdx, 1);
         if (!ev.notes.length) ev.isRestEvent = true;
         state.edSelectedNoteIdx = Math.max(0, Math.min(ev.notes.length - 1, state.edSelectedNoteIdx));
         commitEditedMeasureEvents(score, m);
         renderManualEditorPanel();
         if (state.tapEditMode) syncOnScoreQuickPadUI();
         syncTransportUI();
        });
        simulList.appendChild(row);
       });
      }
      if (strGrid) {
       strGrid.innerHTML = '';
       for (let sNum = 1; sNum <= edNumStrings; sNum++) {
        const existing = (ev.notes || []).find(n => n.str === sNum);
        const cell = document.createElement('div');
        cell.className = existing
         ? 'p-1.5 rounded-xl bg-[#0071E3]/[0.08] border border-[#0071E3]/30 flex items-center gap-1'
         : 'p-1.5 rounded-xl bg-[#F5F5F7] border border-black/[0.06] flex items-center gap-1';
        const valStr = existing ? (existing.isDead ? 'X' : String(existing.fret)) : '';
        cell.innerHTML = `
         <span class="text-[11px] font-semibold ${existing ? 'text-[#0071E3]' : 'text-[#6E6E73]'} w-7 shrink-0">${sNum}弦</span>
         <input type="text" inputmode="numeric" placeholder="空" value="${valStr}" aria-label="${sNum}弦品格" class="w-10 h-7 text-center rounded-lg bg-white border border-black/10 font-mono font-bold text-[12px] text-[#1D1D1F] outline-none" />
         <button type="button" title="切换该弦拍弦闷音×" class="px-1.5 h-7 rounded-lg ${existing && existing.isDead ? 'bg-[#1D1D1F] text-white' : 'bg-white text-[#6E6E73]'} text-[11px] font-bold border border-black/10">×</button>
        `;
        const inp = cell.querySelector('input');
        const xBtn = cell.querySelector('button');
        inp.addEventListener('change', () => {
         pushUndoSnapshot();
         const rawV = inp.value.trim().toUpperCase();
         ev.notes = (ev.notes || []).filter(n => n.str !== sNum);
         if (rawV === 'X' || rawV === '×') {
          ev.notes.push({ str: sNum, fret: 0, isDead: true });
         } else if (rawV !== '' && !Number.isNaN(Number(rawV))) {
          ev.notes.push({ str: sNum, fret: Math.max(0, Math.min(24, parseInt(rawV, 10))), isDead: false });
         }
         if (!ev.notes.length) ev.isRestEvent = true;
         ev.notes.sort((a, b) => a.str - b.str);
         state.edSelectedStr = sNum;
         state.edSelectedNoteIdx = Math.max(0, ev.notes.findIndex(x => x.str === sNum));
         commitEditedMeasureEvents(score, m);
         renderManualEditorPanel();
         if (state.tapEditMode) syncOnScoreQuickPadUI();
         syncTransportUI();
         playGuitarNotes(ev, score);
        });
        xBtn.addEventListener('click', () => {
         pushUndoSnapshot();
         const cur = (ev.notes || []).find(n => n.str === sNum);
         ev.notes = (ev.notes || []).filter(n => n.str !== sNum);
         if (!cur || !cur.isDead) {
          ev.notes.push({ str: sNum, fret: 0, isDead: true });
          ev.isRestEvent = false;
         } else if (!ev.notes.length) {
          ev.isRestEvent = true;
         }
         ev.notes.sort((a, b) => a.str - b.str);
         commitEditedMeasureEvents(score, m);
         renderManualEditorPanel();
         if (state.tapEditMode) syncOnScoreQuickPadUI();
         syncTransportUI();
         playGuitarNotes(ev, score);
        });
        strGrid.appendChild(cell);
       }
      }
     }
     document.querySelectorAll('.ed-dur-btn').forEach((b) => {
      const match = Math.abs(Number(b.dataset.eddur) - (ev.dur || 0.5)) < 0.04;
      b.className = match
       ? 'ed-dur-btn py-1 rounded-lg bg-[#0071E3] text-white text-[11px] font-semibold shadow-sm'
       : 'ed-dur-btn py-1 rounded-lg bg-[#F5F5F7] text-[#1D1D1F] text-[11px] font-medium hover:bg-black/[0.06]';
     });
     document.querySelectorAll('.ed-tech-btn').forEach((b) => {
      const match = (b.dataset.tech || '') === (ev.tech || '');
      b.className = match
       ? 'ed-tech-btn py-1 rounded-lg bg-[#1D1D1F] text-white text-[11px] font-semibold shadow-sm'
       : 'ed-tech-btn py-1 rounded-lg bg-[#F5F5F7] text-[#1D1D1F] text-[11px] font-medium hover:bg-black/[0.06]';
     });
     const syncOrnBtn = (id, on) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.className = on
       ? 'py-1 rounded-lg bg-[#0071E3] text-white text-[10.5px] font-semibold shadow-sm'
       : 'py-1 rounded-lg bg-[#F5F5F7] text-[#1D1D1F] text-[10.5px] font-medium';
     };
     syncOrnBtn('btnEdGrace', Boolean(ev.grace));
     syncOrnBtn('btnEdVibrato', Boolean(ev.vibrato));
     syncOrnBtn('btnEdArpeggio', Boolean(ev.arpeggio));
     syncOrnBtn('btnEdAccent', Boolean(ev.accent));
     document.querySelectorAll('.ed-dyn-btn').forEach((b) => {
      const match = (b.dataset.dyn || '') === (ev.dyn || '');
      b.className = match
       ? 'ed-dyn-btn py-1 rounded-lg bg-[#1D1D1F] text-white text-[10.5px] font-semibold'
       : 'ed-dyn-btn py-1 rounded-lg bg-[#F5F5F7] text-[#1D1D1F] text-[10.5px] italic font-serif';
     });
    }
    document.getElementById('btnUndoEdit').addEventListener('click', handleUndoLastEdit);
    document.getElementById('edBarSelect').addEventListener('change', (e) => {
     state.edSelectedBarIdx = Number(e.target.value) || 0;
     state.edSelectedEvIdx = 0;
     const s = getActiveScore();
     state.currentTimeSec = getMeasureStartBeat(s, state.edSelectedBarIdx) * getSecPerBeat(s);
     renderManualEditorPanel();
     syncTransportUI();
    });
    document.getElementById('btnEdPrevBar').addEventListener('click', () => {
     if (state.edSelectedBarIdx > 0) {
      state.edSelectedBarIdx--;
      state.edSelectedEvIdx = 0;
      const s = getActiveScore();
      state.currentTimeSec = getMeasureStartBeat(s, state.edSelectedBarIdx) * getSecPerBeat(s);
      renderManualEditorPanel();
      syncTransportUI();
     }
    });
    document.getElementById('btnEdNextBar').addEventListener('click', () => {
     const s = getActiveScore();
     if (state.edSelectedBarIdx < s.measures.length - 1) {
      state.edSelectedBarIdx++;
      state.edSelectedEvIdx = 0;
      state.currentTimeSec = getMeasureStartBeat(s, state.edSelectedBarIdx) * getSecPerBeat(s);
      renderManualEditorPanel();
      syncTransportUI();
     }
    });
    document.getElementById('edBarChordInput').addEventListener('change', (e) => {
     pushUndoSnapshot();
     const s = getActiveScore();
     s.measures[state.edSelectedBarIdx].chord = e.target.value.trim();
     persistScoreToBrowserCache(s);
     syncTransportUI();
    });
    document.getElementById('btnAddMeasureAfter').addEventListener('click', () => {
     pushUndoSnapshot();
     const s = getActiveScore();
     const curM = s.measures[state.edSelectedBarIdx];
     const newM = {
      bar: curM.bar + 1,
      row: curM.row || 0,
      chord: '',
      origBox: curM.origBox ? { ...curM.origBox } : undefined,
      leadingRestBeats: 0,
      isFinalBar: false,
      events: [
       { beat: 0, dur: 1, isRestEvent: false, notes: [{ str: 1, fret: 0, isDead: false }], staff5Pitches: [] },
       { beat: 1, dur: 1, isRestEvent: true, notes: [], staff5Pitches: [] },
       { beat: 2, dur: 1, isRestEvent: true, notes: [], staff5Pitches: [] },
       { beat: 3, dur: 1, isRestEvent: true, notes: [], staff5Pitches: [] }
      ].slice(0, Math.max(1, Math.round(s.beatsPerBar)))
     };
     s.measures.splice(state.edSelectedBarIdx + 1, 0, newM);
     s.measures.forEach((x, idx) => { x.bar = idx + 1; x.isFinalBar = idx === s.measures.length - 1; });
     state.edSelectedBarIdx++;
     state.edSelectedEvIdx = 0;
     persistScoreToBrowserCache(s);
     renderManualEditorPanel();
     syncTransportUI();
     showToast('已在后方新增 1 个空白小节');
    });
    document.getElementById('btnDeleteMeasure').addEventListener('click', () => {
     const s = getActiveScore();
     if (s.measures.length <= 1) { showToast('至少需保留 1 个小节'); return; }
     pushUndoSnapshot();
     s.measures.splice(state.edSelectedBarIdx, 1);
     s.measures.forEach((x, idx) => { x.bar = idx + 1; x.isFinalBar = idx === s.measures.length - 1; });
     state.edSelectedBarIdx = Math.max(0, state.edSelectedBarIdx - 1);
     state.edSelectedEvIdx = 0;
     persistScoreToBrowserCache(s);
     renderManualEditorPanel();
     syncTransportUI();
     showToast('已删除该小节并重排小节号');
    });
    document.getElementById('btnEdInsertNote').addEventListener('click', () => {
     pushUndoSnapshot();
     const s = getActiveScore();
     const m = s.measures[state.edSelectedBarIdx];
     m.events.splice(state.edSelectedEvIdx + 1, 0, {
      beat: 0, dur: 0.5, isRestEvent: false, tech: '', notes: [{ str: 1, fret: 0, isDead: false }], staff5Pitches: []
     });
     recomputeMeasureSequentialBeats(m);
     state.edSelectedEvIdx++;
     persistScoreToBrowserCache(s);
     renderManualEditorPanel();
     syncTransportUI();
    });
    document.getElementById('btnEdInsertRest').addEventListener('click', () => {
     pushUndoSnapshot();
     const s = getActiveScore();
     const m = s.measures[state.edSelectedBarIdx];
     m.events.splice(state.edSelectedEvIdx + 1, 0, {
      beat: 0, dur: 0.5, isRestEvent: true, notes: [], staff5Pitches: []
     });
     recomputeMeasureSequentialBeats(m);
     state.edSelectedEvIdx++;
     persistScoreToBrowserCache(s);
     renderManualEditorPanel();
     syncTransportUI();
    });
    document.getElementById('btnEdToggleRest').addEventListener('click', () => {
     pushUndoSnapshot();
     const s = getActiveScore();
     const ev = s.measures[state.edSelectedBarIdx].events[state.edSelectedEvIdx];
     ev.isRestEvent = !ev.isRestEvent;
     if (!ev.isRestEvent && (!ev.notes || !ev.notes.length)) {
      ev.notes = [{ str: 1, fret: 0, isDead: false }];
     }
     persistScoreToBrowserCache(s);
     renderManualEditorPanel();
     syncTransportUI();
    });
    document.getElementById('btnEdDeleteEvent').addEventListener('click', () => {
     const s = getActiveScore();
     const m = s.measures[state.edSelectedBarIdx];
     if (m.events.length <= 1) {
      m.events[0].isRestEvent = true;
      m.events[0].notes = [];
     } else {
      pushUndoSnapshot();
      m.events.splice(state.edSelectedEvIdx, 1);
      state.edSelectedEvIdx = Math.max(0, state.edSelectedEvIdx - 1);
      recomputeMeasureSequentialBeats(m);
     }
     persistScoreToBrowserCache(s);
     renderManualEditorPanel();
     syncTransportUI();
    });
    document.querySelectorAll('.ed-dur-btn').forEach((b) => {
     b.addEventListener('click', () => {
      pushUndoSnapshot();
      const s = getActiveScore();
      const m = s.measures[state.edSelectedBarIdx];
      m.events[state.edSelectedEvIdx].dur = Number(b.dataset.eddur) || 0.5;
      recomputeMeasureSequentialBeats(m);
      persistScoreToBrowserCache(s);
      renderManualEditorPanel();
      syncTransportUI();
     });
    });
    document.querySelectorAll('.ed-tech-btn').forEach((b) => {
     b.addEventListener('click', () => {
      pushUndoSnapshot();
      const s = getActiveScore();
      const ev = s.measures[state.edSelectedBarIdx].events[state.edSelectedEvIdx];
      ev.tech = b.dataset.tech || '';
      persistScoreToBrowserCache(s);
      renderManualEditorPanel();
      syncTransportUI();
      playGuitarNotes(ev, s);
     });
    });
    ['Grace', 'Vibrato', 'Arpeggio', 'Accent'].forEach((propCap) => {
     const prop = propCap.toLowerCase();
     document.getElementById(`btnEd${propCap}`).addEventListener('click', () => {
      pushUndoSnapshot();
      const s = getActiveScore();
      const ev = s.measures[state.edSelectedBarIdx].events[state.edSelectedEvIdx];
      ev[prop] = !ev[prop];
      persistScoreToBrowserCache(s);
      renderManualEditorPanel();
      syncTransportUI();
      playGuitarNotes(ev, s);
     });
    });
    document.querySelectorAll('.ed-dyn-btn').forEach((b) => {
     b.addEventListener('click', () => {
      pushUndoSnapshot();
      const s = getActiveScore();
      const ev = s.measures[state.edSelectedBarIdx].events[state.edSelectedEvIdx];
      ev.dyn = b.dataset.dyn || '';
      persistScoreToBrowserCache(s);
      renderManualEditorPanel();
      syncTransportUI();
      playGuitarNotes(ev, s);
     });
    });
    function setDirectTapEditActive(on, announce = true) {
     state.tapEditMode = Boolean(on);
     const b = document.getElementById('btnToggleTapEdit');
     if (b) {
      b.className = state.tapEditMode
       ? 'h-7 px-2.5 rounded-full bg-[#0071E3] text-white text-[11px] font-semibold flex items-center gap-1 shadow-sm apple-transition'
       : 'h-7 px-2.5 rounded-full bg-white hover:bg-black/[0.04] border border-black/[0.08] text-[11px] font-semibold text-[#1D1D1F] flex items-center gap-1 shadow-sm apple-transition';
     }
     const pad = document.getElementById('onScoreQuickPad');
     if (pad) pad.classList.toggle('hidden', !state.tapEditMode);
     if (state.tapEditMode) {
      stopPlayback();
      syncOnScoreQuickPadUI();
      if (announce) showToast('直点改谱已开启：直接点谱面任意数字、空弦或和弦即可原位修改');
     }
     setTimeout(resizeStage, 25);
    }
    document.getElementById('btnToggleTapEdit').addEventListener('click', () => {
     setDirectTapEditActive(!state.tapEditMode, true);
    });
    document.getElementById('guitarTimbreSelect').addEventListener('change', (e) => {
     state.timbre = e.target.value || 'acoustic';
     const s = getActiveScore();
     const m = s.measures[0];
     if (m && m.events[0]) playGuitarNotes(m.events[0], s);
    });
    document.getElementById('swingGrooveSelect').addEventListener('change', (e) => {
     state.swingRatio = Number(e.target.value) || 0;
     showToast(state.swingRatio > 0 ? '已开启 Swing 摇摆律动' : '已恢复标准直拍');
    });
    document.querySelectorAll('.exp-src-btn').forEach((b) => {
     b.addEventListener('click', () => {
      state.exportSourceMode = b.dataset.expsrc || 'engraved';
      document.querySelectorAll('.exp-src-btn').forEach((x) => {
       const on = x.dataset.expsrc === state.exportSourceMode;
       x.className = on
        ? 'exp-src-btn p-2.5 rounded-xl border border-[#0071E3] bg-white text-left shadow-sm'
        : 'exp-src-btn p-2.5 rounded-xl border border-black/[0.08] bg-white/80 text-left';
      });
     });
    });
    document.getElementById('btnCancelExport').addEventListener('click', () => {
     state.cancelExportRequested = true;
    });
    document.getElementById('btnShareLastExport').addEventListener('click', async () => {
     if (state.lastExportedFileObj && navigator.share) {
      try {
       await navigator.share({ files: [state.lastExportedFileObj], title: state.lastExportedFileObj.name });
      } catch (_) {}
     }
    });
    async function runCloudVersionCheck(silentOnInit = false) {
     const isHttpOrigin = Boolean(window.location && /^https?:$/.test(window.location.protocol));
     if (silentOnInit && !isHttpOrigin) return;
     const topTrack = document.getElementById('topUpdateProgressTrack');
     const topFill = document.getElementById('topUpdateProgressFill');
     const modWrap = document.getElementById('modalUpdateProgressWrap');
     const modFill = document.getElementById('modalUpdateBarFill');
     const modStep = document.getElementById('modalUpdateStepLabel');
     const modPct = document.getElementById('modalUpdatePctLabel');
     const resTxt = document.getElementById('cloudCheckResultText');
     topTrack.classList.remove('hidden');
     topFill.style.width = '28%';
     if (!silentOnInit) {
      modWrap.classList.remove('hidden');
      modFill.style.width = '30%';
      modPct.textContent = '30%';
      modStep.textContent = '正在向云端检索 version.json 最新清单...';
      try {
       const htmlBytes = new Blob([document.documentElement.outerHTML]).size;
       const badge = document.getElementById('liveHtmlSizeBadge');
       if (badge) {
        badge.dataset.measured = '1';
        badge.textContent = `${(htmlBytes / (1024 * 1024)).toFixed(2)} MB`;
       }
      } catch (_) {}
     }
     await new Promise(r => setTimeout(r, 180));
     topFill.style.width = '68%';
     if (!silentOnInit) { modFill.style.width = '70%'; modPct.textContent = '70%'; }
     const rawUrl = (document.getElementById('cloudUpdateUrlInput').value || './version.json').trim();
     try {
      if (isHttpOrigin) {
       const targetUrl = new URL(rawUrl, window.location.href).href;
       if (/^https?:\/\//i.test(targetUrl)) {
        const verEndpoint = targetUrl + (targetUrl.includes('?') ? '&' : '?') + 't=' + Date.now();
        const resp = await window['fetch'](verEndpoint, { cache: 'no-store' });
        if (resp.ok) {
         const info = await resp.json();
         topFill.style.width = '100%';
         if (!silentOnInit) { modFill.style.width = '100%'; modPct.textContent = '100%'; }
         const remoteVer = String(info.version || CURRENT_APP_VERSION).replace(/^v/i, '');
         const localHash = (document.querySelector('meta[name="osf-build-hash"]')?.getAttribute('content') || '').trim();
         const remoteHash = String(info.buildHash || info.sha256 || '').trim();
         const verCmp = remoteVer.localeCompare(CURRENT_APP_VERSION, undefined, { numeric: true });
         const isHexHash = (v) => /^[a-f0-9]{16,}$/i.test(v);
         const hasNewerHash = Boolean(verCmp === 0 && isHexHash(remoteHash) && isHexHash(localHash) && remoteHash !== localHash);
         const banner = document.getElementById('topUpdateStatusBanner');
         const bannerTxt = document.getElementById('topUpdateBannerText');
         if (verCmp > 0 || hasNewerHash) {
          if (bannerTxt) {
           bannerTxt.dataset.hasRemoteVer = '1';
           bannerTxt.textContent = verCmp > 0
            ? `检测到云端新版本 v${remoteVer} (${info.notes || '功能升级'})`
            : `检测到 v${remoteVer} 新构建 (${remoteHash.slice(0, 7)})，点击刷新生效`;
          }
          banner.classList.remove('hidden');
          banner.classList.add('flex');
          resTxt.textContent = verCmp > 0
           ? `发现云端新版本 v${remoteVer}！点击顶部横幅即可一键刷新升级。`
           : `发现 v${remoteVer} 增量修复构建 (${remoteHash.slice(0, 7)})！点击顶部横幅即可刷新升级。`;
         } else {
          if (banner && bannerTxt?.dataset.hasRemoteVer === '1') {
           delete bannerTxt.dataset.hasRemoteVer;
           banner.classList.add('hidden');
           banner.classList.remove('flex');
          }
          resTxt.textContent = `云端检索完成：当前 v${CURRENT_APP_VERSION} 已是线上最新版本 (${info.buildDate || '最新构建'})`;
          if (!silentOnInit) showToast(`云端比对完成：当前 v${CURRENT_APP_VERSION} 已是最新`);
         }
         setTimeout(() => { topTrack.classList.add('hidden'); topFill.style.width = '0%'; modWrap.classList.add('hidden'); }, 650);
         return;
        }
       }
      }
      topFill.style.width = '100%';
      if (!silentOnInit) {
       modFill.style.width = '100%';
       modPct.textContent = '100%';
       resTxt.textContent = `当前为本地直接打开预览模式 (v${CURRENT_APP_VERSION})；部署至 GitHub Pages 或 Cloudflare Pages 后将自动连通云端版本源`;
       showToast(`当前 v${CURRENT_APP_VERSION} 已就绪（部署云端后可自动在线热检）`);
      }
     } catch (_) {
      if (!silentOnInit) {
       resTxt.textContent = `当前处于离线/单文件运行状态 (v${CURRENT_APP_VERSION})，部署后自动激活在线更新检索`;
       showToast(`本地单文件模式 v${CURRENT_APP_VERSION} 运行正常`);
      }
     }
     setTimeout(() => { topTrack.classList.add('hidden'); topFill.style.width = '0%'; modWrap.classList.add('hidden'); }, 650);
    }
    document.getElementById('btnApplyCloudReload').addEventListener('click', async () => {
     try { const reg=await navigator.serviceWorker?.getRegistration('./');
      if(reg){await reg.update(); const worker=reg.installing||reg.waiting;
       if(worker){const activate=()=>{if(worker.state==='installed'){navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});worker.postMessage('activate');}else if(worker.state==='activated'){location.reload();}else if(worker.state==='redundant') showToast('更新未完成，可继续使用当前版本');};worker.addEventListener('statechange',activate);activate();return;}}
      if (!window.__osfSwControllerUpdated && typeof clearStudioStaticCache === 'function') await clearStudioStaticCache();
      window.location.reload();
     }catch{showToast('更新未完成，请检查网络后重试');}
    });
    document.getElementById('btnDismissUpdateBanner').addEventListener('click', () => {
     const b = document.getElementById('topUpdateStatusBanner');
     b.classList.add('hidden');
     b.classList.remove('flex');
    });
    function detectSmartHardwareProfile() {
     const ua = navigator.userAgent || '';
     const isIPhone = /iPhone|iPod/i.test(ua);
     const isIPad = /iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
     const isAndroid = /Android/i.test(ua);
     const isMac = !isIPad && /Macintosh|Mac OS X/i.test(ua);
     const isWin = /Windows/i.test(ua);
     const osName = isIPhone ? 'iPhone (iOS)' : (isIPad ? 'iPadOS' : (isAndroid ? 'Android' : (isMac ? 'macOS' : (isWin ? 'Windows PC' : 'Desktop'))));
     const cores = navigator.hardwareConcurrency || 4;
     const ramGb = navigator.deviceMemory || (isIPhone ? 6 : (isIPad || isMac || isWin ? 16 : 8));
     let gpuRenderer = 'WebGL2 Hardware GPU';
     let maxTexSize = 4096;
     let supportsFloat16Linear = false;
     let hasWebGL2 = false;
     try {
      const probeCnv = document.createElement('canvas');
      const gl = probeCnv.getContext('webgl2');
      if (gl) {
       hasWebGL2 = true;
       maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
       supportsFloat16Linear = Boolean(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
       const dbg = gl.getExtension('WEBGL_debug_renderer_info');
       if (dbg) {
        const rawR = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '';
        gpuRenderer = rawR.replace(/ANGLE \((.+)\)/i, '$1').split(',')[0].trim().slice(0, 32) || gpuRenderer;
       }
       const lose = gl.getExtension('WEBGL_lose_context');
       if (lose) lose.loseContext();
      }
      probeCnv.width = 0; probeCnv.height = 0;
     } catch (_) {}
     const isMobile = isIPhone || isAndroid;
     const maxSafeQueue = isIPhone ? 2 : (isAndroid ? 3 : (cores >= 8 ? 6 : 4));
     const tierLabel = (!isMobile && cores >= 8 && supportsFloat16Linear)
      ? '旗舰满血档'
      : (isMobile ? '移动稳态防崩档' : '均衡硬件加速档');
     const profile = {
      osName, cores, ramGb, gpuRenderer, maxTexSize, hasWebGL2, supportsFloat16Linear,
      isMobile, isIOS: isIPhone || isIPad, isAndroid, maxSafeQueue, tierLabel
     };
     state.hwProfile = profile;
     const badgeTxt = `${osName} · ${cores}核 · ${tierLabel}`;
     const elTop = document.getElementById('headerDeviceBadgeText');
     if (elTop) elTop.textContent = badgeTxt;
     const elMob = document.getElementById('mobileDeviceChipText');
     if (elMob) elMob.textContent = `${osName} · ${cores}核`;
     const detailEl = document.getElementById('hwProfileDetailText');
     if (detailEl) {
      detailEl.innerHTML =
       `• 终端平台：<strong>${osName}</strong>（逻辑核心 <strong>${cores} 核</strong> · 估算内存池 <strong>~${ramGb} GB</strong>）<br/>` +
       `• 图形处理器：<strong>${gpuRenderer}</strong>（最大纹理 <strong>${maxTexSize}px</strong> · 16-bit 线性光浮点缓冲：<strong>${supportsFloat16Linear ? '原生硬件支持' : '高精度软件回退'}</strong>）<br/>` +
       `• 智能调度策略：编码队列背压上限自动锁定为 <strong>≤ ${maxSafeQueue} 帧</strong>，确保长时间 4K 超采导出零显存溢出。`;
     }
     return profile;
    }
    document.getElementById('btnDeviceProfile').addEventListener('click', () => {
     detectSmartHardwareProfile();
     const m = document.getElementById('modalCacheManager');
     m.classList.remove('hidden'); m.classList.add('flex');
    });
    function syncFretboardButtonsUI() {
     const visBtn = document.getElementById('btnToggleFretVisible');
     const visLbl = document.getElementById('fretVisibleLabel');
     const modeLbl = document.getElementById('neck3DModeLabel');
     const names = { cinema3d: '3D', pov3d: '主视角', flat2d: '2D' };
     if (visBtn && visLbl) {
      visLbl.textContent = state.showFretboard ? '指板:开' : '指板:隐';
      visBtn.className = state.showFretboard
       ? 'h-6 px-2 rounded-full bg-[#1D1D1F] text-white text-[10.5px] font-semibold flex items-center gap-1 apple-transition'
       : 'h-6 px-2 rounded-full bg-black/[0.06] text-[#6E6E73] text-[10.5px] font-medium flex items-center gap-1 apple-transition';
     }
     if (modeLbl) modeLbl.textContent = names[state.neck3DMode] || '3D';
     const sw = document.getElementById('toggleFretboard');
     if (sw) {
      sw.classList.toggle('active', state.showFretboard);
      sw.setAttribute('aria-checked', String(state.showFretboard));
     }
    }
    document.getElementById('btnToggleFretVisible').addEventListener('click', () => {
     state.showFretboard = !state.showFretboard;
     if (state.showFretboard && state.neck3DMode === 'off') state.neck3DMode = 'cinema3d';
     syncFretboardButtonsUI();
     resizeStage();
     showToast(state.showFretboard ? '已开启底部指板（可直接按住指板上下左右晃动旋转）' : '已隐藏底部指板，最大化曲谱视野');
    });
    document.getElementById('btnCycleNeck3D').addEventListener('click', () => {
     const order = ['cinema3d', 'pov3d', 'flat2d'];
     const fullNames = { cinema3d: '3D 透视弦振琴颈', pov3d: '第一人称演奏主视角 3D', flat2d: '经典 2D 平面指板' };
     if (!state.showFretboard) state.showFretboard = true;
     const curIdx = order.indexOf(state.neck3DMode || 'cinema3d');
     state.neck3DMode = order[(curIdx + 1) % order.length];
     syncFretboardButtonsUI();
     syncTransportUI();
     showToast(`已切换指板模式：${fullNames[state.neck3DMode]}`);
    });
    document.getElementById('btnToggleChordDiagrams').addEventListener('click', (e) => {
     state.showChordDiagrams = !state.showChordDiagrams;
     e.currentTarget.className = state.showChordDiagrams
      ? 'h-7 px-2.5 rounded-full bg-[#1D1D1F] text-white text-[11px] font-semibold flex items-center gap-1 shadow-sm apple-transition'
      : 'h-7 px-2.5 rounded-full bg-white hover:bg-black/[0.04] border border-black/[0.08] text-[#6E6E73] text-[11px] font-medium flex items-center gap-1 shadow-sm apple-transition';
     syncTransportUI();
     showToast(state.showChordDiagrams ? '已开启智能和弦图与每小节和弦显示' : '已精简隐藏谱面内嵌和弦图');
    });
    document.getElementById('btnLiveChordHud').addEventListener('click', () => {
     const s = getActiveScore();
     const curBarIdx = locateMeasureAtTotalBeats(s, Math.max(0, state.currentTimeSec) / getSecPerBeat(s)).barIdx;
     const card = document.getElementById('floatingChordCard');
     if (!card.classList.contains('hidden') && state.edSelectedBarIdx === curBarIdx) {
      card.classList.add('hidden');
     } else {
      openFloatingChordEditor(curBarIdx);
     }
    });
    document.getElementById('btnCloseFloatingChord').addEventListener('click', () => {
     document.getElementById('floatingChordCard').classList.add('hidden');
    });
    document.getElementById('quickBarChordInput').addEventListener('change', (e) => {
     const s = getActiveScore();
     const m = s.measures[state.edSelectedBarIdx];
     if (!m) return;
     pushUndoSnapshot();
     const val = e.target.value.trim();
     m.manualChord = val;
     m.chord = val;
     m._smartDiagram = buildSmartChordDiagram(val, m, s);
     refreshAllScoreChordsAndDiagrams(s);
     persistScoreToBrowserCache(s);
     openFloatingChordEditor(state.edSelectedBarIdx);
     syncTransportUI();
    });
    document.getElementById('btnAutoInferBarChord').addEventListener('click', () => {
     const s = getActiveScore();
     const m = s.measures[state.edSelectedBarIdx];
     if (!m) return;
     delete m.manualChord;
     m.chord = inferMeasureChordSymbol(m, s);
     m._smartDiagram = buildSmartChordDiagram(m.chord, m, s);
     refreshAllScoreChordsAndDiagrams(s);
     persistScoreToBrowserCache(s);
     openFloatingChordEditor(state.edSelectedBarIdx);
     syncTransportUI();
     showToast(`已根据本小节音符推算和弦：${m.chord || '无'}`);
    });
    document.getElementById('btnToggleVaultBar').addEventListener('click', () => {
     const vb = document.getElementById('vaultCollapsibleBar');
     const open = vb.classList.contains('hidden');
     vb.classList.toggle('hidden', !open);
     vb.classList.toggle('flex', open);
     setTimeout(resizeStage, 25);
    });
    document.getElementById('btnCloseVaultBar').addEventListener('click', () => {
     const vb = document.getElementById('vaultCollapsibleBar');
     vb.classList.add('hidden');
     vb.classList.remove('flex');
     setTimeout(resizeStage, 25);
    });
    const secPop = document.getElementById('secondaryDropdownPopover');
    document.getElementById('btnSecondaryMenuToggle').addEventListener('click', (e) => {
     e.stopPropagation();
     secPop.classList.toggle('hidden');
    });
    document.addEventListener('click', (e) => {
     if (!secPop.classList.contains('hidden') && !secPop.contains(e.target)) {
      secPop.classList.add('hidden');
     }
    });
    document.querySelectorAll('.sec-menu-item').forEach((item) => {
     item.addEventListener('click', () => {
      secPop.classList.add('hidden');
      if (state.activeWorkspace === 'videostudio') switchMasterWorkspace('recognize');
      openSecondaryDrawer(item.dataset.secopen, false);
     });
    });
    document.getElementById('btnCloseCompareInline').addEventListener('click', () => {
     state.showCompareSplit = false;
     document.getElementById('liveOriginalCompareBar').classList.add('hidden');
     syncCompareButtonUI();
     setTimeout(resizeStage, 25);
    });
    document.getElementById('btnSplitRatioPreset').addEventListener('click', (e) => {
     state.compareSplitPct = state.compareSplitPct <= 34 ? 45 : 28;
     document.getElementById('liveOriginalCompareBar').style.height = `${state.compareSplitPct}%`;
     e.currentTarget.textContent = state.compareSplitPct <= 34 ? '比例 3:7' : '比例 4.5:5.5';
     setTimeout(resizeStage, 25);
    });
    (() => {
     const handle = document.getElementById('compareSplitDragHandle');
     const bar = document.getElementById('liveOriginalCompareBar');
     const stage = document.getElementById('stageViewportArea');
     let draggingSplit = false;
     const getY = (e) => (e.touches && e.touches[0] ? e.touches[0].clientY : e.clientY);
     handle.addEventListener('mousedown', (e) => { draggingSplit = true; e.preventDefault(); });
     handle.addEventListener('touchstart', (e) => { draggingSplit = true; if (e.cancelable) e.preventDefault(); }, { passive: false });
     const moveSplit = (e) => {
      if (!draggingSplit) return;
      if (e.cancelable) e.preventDefault();
      const r = stage.getBoundingClientRect();
      const relPct = Math.max(20, Math.min(52, Math.round(((getY(e) - r.top - 36) / Math.max(1, r.height)) * 100)));
      state.compareSplitPct = relPct;
      bar.style.height = `${relPct}%`;
      resizeStage();
     };
     const endSplit = () => { draggingSplit = false; };
     window.addEventListener('mousemove', moveSplit);
     window.addEventListener('mouseup', endSplit);
     window.addEventListener('touchmove', moveSplit, { passive: false });
     window.addEventListener('touchend', endSplit);
    })();
    document.getElementById('btnQuickPlus10').addEventListener('click', () => {
     state.quickPlus10 = !state.quickPlus10;
     syncOnScoreQuickPadUI();
    });
    document.querySelectorAll('[data-qdigit]').forEach((btn) => {
     btn.addEventListener('click', () => {
      const base = Number(btn.dataset.qdigit);
      const val = state.quickPlus10 ? (base + 10) : base;
      applyDirectFretToSelectedCell(val, !state.quickPlus10);
     });
    });
    document.getElementById('btnQuickDeadX').addEventListener('click', () => {
     const s = getActiveScore();
     const ev = s.measures[state.edSelectedBarIdx].events[state.edSelectedEvIdx];
     pushUndoSnapshot();
     ev.isRestEvent = false;
     ev.notes = (ev.notes || []).filter(n => n.str !== state.edSelectedStr);
     ev.notes.push({ str: state.edSelectedStr, fret: 0, isDead: true });
     ev.notes.sort((a, b) => a.str - b.str);
     commitEditedMeasureEvents(s, s.measures[state.edSelectedBarIdx]);
     syncOnScoreQuickPadUI();
     syncTransportUI();
     playGuitarNotes(ev, s);
    });
    document.getElementById('btnQuickClearStr').addEventListener('click', () => {
     const s = getActiveScore();
     const ev = s.measures[state.edSelectedBarIdx].events[state.edSelectedEvIdx];
     pushUndoSnapshot();
     ev.notes = (ev.notes || []).filter(n => n.str !== state.edSelectedStr);
     if (!ev.notes.length) ev.isRestEvent = true;
     commitEditedMeasureEvents(s, s.measures[state.edSelectedBarIdx]);
     syncOnScoreQuickPadUI();
     syncTransportUI();
    });
    document.getElementById('btnQuickUndo').addEventListener('click', () => {
     handleUndoLastEdit();
     syncOnScoreQuickPadUI();
    });
    document.getElementById('btnCloseQuickPad').addEventListener('click', () => {
     setDirectTapEditActive(false, false);
    });
    document.querySelectorAll('.q-tech-pill').forEach((b) => {
     b.addEventListener('click', () => {
      const s = getActiveScore();
      const ev = s.measures[state.edSelectedBarIdx].events[state.edSelectedEvIdx];
      pushUndoSnapshot();
      ev.tech = b.dataset.qtech || '';
      persistScoreToBrowserCache(s);
      syncOnScoreQuickPadUI();
      syncTransportUI();
      playGuitarNotes(ev, s);
     });
    });
    document.getElementById('btnQuickArpToggle').addEventListener('click', () => {
     const s = getActiveScore();
     const ev = s.measures[state.edSelectedBarIdx].events[state.edSelectedEvIdx];
     pushUndoSnapshot();
     ev.arpeggio = !ev.arpeggio;
     persistScoreToBrowserCache(s);
     syncOnScoreQuickPadUI();
     syncTransportUI();
     playGuitarNotes(ev, s);
    });
    document.getElementById('btnQuickAddBeat').addEventListener('click', () => {
     const s = getActiveScore();
     const m = s.measures[state.edSelectedBarIdx];
     pushUndoSnapshot();
     m.events.splice(state.edSelectedEvIdx + 1, 0, {
      beat: 0, dur: 0.5, isRestEvent: false, tech: '',
      notes: [{ str: state.edSelectedStr || 1, fret: 0, isDead: false }], staff5Pitches: []
     });
     recomputeMeasureSequentialBeats(m);
     state.edSelectedEvIdx++;
     refreshAllScoreChordsAndDiagrams(s);
     persistScoreToBrowserCache(s);
     syncOnScoreQuickPadUI();
     syncTransportUI();
    });
    document.getElementById('btnQuickOpenFullEditor').addEventListener('click', () => {
     openSecondaryDrawer('editor', true);
    });
    window.addEventListener('keydown', (e) => {
     if (!state.tapEditMode || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
     const s = getActiveScore();
     const m = s.measures[state.edSelectedBarIdx];
     if (!m) return;
     const numStrings = (TUNING_PRESETS[s.tuningKey] && TUNING_PRESETS[s.tuningKey].strings) || 6;
     if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      applyDirectFretToSelectedCell(Number(e.key), true);
     } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      document.getElementById('btnQuickClearStr').click();
     } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      state.edSelectedStr = Math.max(1, state.edSelectedStr - 1);
      syncOnScoreQuickPadUI(); syncTransportUI();
     } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      state.edSelectedStr = Math.min(numStrings, state.edSelectedStr + 1);
      syncOnScoreQuickPadUI(); syncTransportUI();
     } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (state.edSelectedEvIdx < m.events.length - 1) state.edSelectedEvIdx++;
      else if (state.edSelectedBarIdx < s.measures.length - 1) { state.edSelectedBarIdx++; state.edSelectedEvIdx = 0; }
      syncOnScoreQuickPadUI(); syncTransportUI();
     } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (state.edSelectedEvIdx > 0) state.edSelectedEvIdx--;
      else if (state.edSelectedBarIdx > 0) { state.edSelectedBarIdx--; state.edSelectedEvIdx = Math.max(0, s.measures[state.edSelectedBarIdx].events.length - 1); }
      syncOnScoreQuickPadUI(); syncTransportUI();
     }
    });
    function setVidInspectorDrawerOpen(open) {
     const aside = document.getElementById('vidInspectorAside');
     if (!aside) return;
     if (open) {
      aside.classList.remove('hidden', 'osf-drawer-minimized');
      aside.classList.add('flex');
      const minBtn = aside.querySelector('.btn-toggle-drawer-min');
      if (minBtn) minBtn.textContent = '折小条';
     } else {
      aside.classList.add('hidden');
      aside.classList.remove('flex', 'osf-drawer-minimized');
     }
     requestAnimationFrame(() => { if (typeof applySmartStageAndVideoTransform === 'function') applySmartStageAndVideoTransform(); });
    }
    document.querySelectorAll('.btn-toggle-drawer-sheer').forEach((btn) => {
     btn.addEventListener('click', () => {
      const drw = document.getElementById(btn.dataset.targetdrawer);
      if (!drw) return;
      const on = drw.classList.toggle('osf-glass-sheer');
      btn.textContent = on ? '标准半透' : '透视';
      btn.className = on
       ? 'btn-toggle-drawer-sheer h-6 px-2 rounded-full bg-[#0071E3] text-white text-[10px] font-semibold shadow-sm'
       : 'btn-toggle-drawer-sheer h-6 px-2 rounded-full bg-white/80 border border-black/[0.08] text-[10px] font-semibold text-[#0071E3]';
     });
    });
    document.querySelectorAll('.btn-toggle-drawer-min').forEach((btn) => {
     btn.addEventListener('click', () => {
      const drw = document.getElementById(btn.dataset.targetdrawer);
      if (!drw) return;
      const minimized = drw.classList.toggle('osf-drawer-minimized');
      btn.textContent = minimized ? '展开 ▴' : '折小条';
      btn.className = minimized
       ? 'btn-toggle-drawer-min h-6 px-2 rounded-full bg-[#0071E3] text-white text-[10px] font-semibold shadow-sm'
       : 'btn-toggle-drawer-min h-6 px-2 rounded-full bg-white/80 border border-black/[0.08] text-[10px] font-semibold text-[#1D1D1F]';
     });
    });
    document.querySelectorAll('.osf-sheet-grabber').forEach((grab) => {
     let dragging = false, startY = 0, startH = 0, drw = null;
     const onDown = (e) => {
      drw = grab.closest('.osf-inspector-drawer');
      if (!drw) return;
      drw.classList.remove('osf-drawer-minimized');
      const minBtn = drw.querySelector('.btn-toggle-drawer-min');
      if (minBtn) minBtn.textContent = '折小条';
      dragging = true;
      startY = (e.touches && e.touches[0]) ? e.touches[0].clientY : e.clientY;
      startH = drw.getBoundingClientRect().height;
     };
     const onMove = (e) => {
      if (!dragging || !drw) return;
      if (e.cancelable) e.preventDefault();
      const cy = (e.touches && e.touches[0]) ? e.touches[0].clientY : e.clientY;
      const nextH = Math.max(120, Math.min(window.innerHeight * 0.76, startH + (startY - cy)));
      drw.style.setProperty('--osf-sheet-h', `${Math.round(nextH)}px`);
     };
     const onUp = () => { dragging = false; drw = null; };
     grab.addEventListener('mousedown', onDown);
     window.addEventListener('mousemove', onMove);
     window.addEventListener('mouseup', onUp);
     grab.addEventListener('touchstart', onDown, { passive: true });
     grab.addEventListener('touchmove', onMove, { passive: false });
     window.addEventListener('touchend', onUp);
    });
    const btnVidAdvMob = document.getElementById('btnToggleVidAdvancedMob');
    if (btnVidAdvMob) {
     btnVidAdvMob.addEventListener('click', () => {
      const aside = document.getElementById('vidInspectorAside');
      const isHidden = aside.classList.contains('hidden');
      setVidInspectorDrawerOpen(isHidden);
     });
    }
    const btnCloseVidDrw = document.getElementById('btnCloseVidDrawer');
    if (btnCloseVidDrw) {
     btnCloseVidDrw.addEventListener('click', () => setVidInspectorDrawerOpen(false));
    }
    const btnQuickExpComp = document.getElementById('btnQuickExportCompInline');
    if (btnQuickExpComp) {
     btnQuickExpComp.addEventListener('click', () => {
      setVidInspectorDrawerOpen(true);
      document.getElementById('btnExportCompositeVideo').click();
     });
    }
    function syncMobileDockHighlight(activeAction) {
     document.querySelectorAll('.mob-v10-btn').forEach((b) => {
      const on = b.dataset.mobaction === activeAction;
      b.classList.toggle('text-[#0071E3]', on);
      b.classList.toggle('text-[#6E6E73]', !on);
     });
    }
    function switchMasterWorkspace(wsId) {
     state.activeWorkspace = wsId;
     const scoreStage = document.getElementById('stageViewportArea');
     const vidStudio = document.getElementById('videoOverlayStudioView');
     document.querySelectorAll('.ws-switch-btn').forEach((b) => {
      const active = b.dataset.workspace === wsId;
      b.className = active
       ? 'ws-switch-btn h-7 px-2.5 lg:px-3 rounded-full bg-white text-[#1D1D1F] shadow-sm text-[11px] lg:text-[11.5px] font-semibold flex items-center gap-1 apple-transition'
       : 'ws-switch-btn h-7 px-2.5 lg:px-3 rounded-full text-[#6E6E73] hover:text-[#1D1D1F] text-[11px] lg:text-[11.5px] font-medium flex items-center gap-1 apple-transition';
     });
     if (wsId === 'videostudio') {
      stopPlayback();
      closeSecondaryDrawer();
      scoreStage.classList.add('hidden');
      vidStudio.classList.remove('hidden');
      syncMobileDockHighlight('ws-videostudio');
      requestAnimationFrame(resizeVideoStudioStage);
      setTimeout(resizeVideoStudioStage, 35);
      lazyInitVideoSupersampleStudio();
     } else {
      pauseVideoStudioPlayback();
      setVidInspectorDrawerOpen(false);
      vidStudio.classList.add('hidden');
      scoreStage.classList.remove('hidden');
      if (wsId === 'editor') {
       closeSecondaryDrawer();
       setDirectTapEditActive(true, true);
       syncMobileDockHighlight('ws-editor');
      } else {
       setDirectTapEditActive(false, false);
       syncMobileDockHighlight('ws-recognize');
      }
      _lastStageFw = 0;
      requestAnimationFrame(resizeStage);
      setTimeout(resizeStage, 30);
     }
    }
    document.querySelectorAll('.ws-switch-btn').forEach((b) => {
     b.addEventListener('click', () => switchMasterWorkspace(b.dataset.workspace));
    });
    document.querySelectorAll('.mob-v10-btn').forEach((b) => {
     b.addEventListener('click', () => {
      const act = b.dataset.mobaction;
      if (act === 'ws-recognize') {switchMasterWorkspace('recognize');document.getElementById('fileInputScore').click();}
      else if (act === 'ws-editor') switchMasterWorkspace('editor');
      else if (act === 'ws-videostudio') switchMasterWorkspace('videostudio');
      else if (act === 'sec-settings') {
       if (state.activeWorkspace === 'videostudio') {
        const aside = document.getElementById('vidInspectorAside');
        setVidInspectorDrawerOpen(aside.classList.contains('hidden'));
       } else {
        openSecondaryDrawer('recognize', true);
       }
       syncMobileDockHighlight('sec-settings');
      } else if (act === 'sec-export') {
       if (state.activeWorkspace === 'videostudio') {
        setVidInspectorDrawerOpen(true);
        requestAnimationFrame(()=>document.getElementById('btnExportCompositeVideo').scrollIntoView({block:'center'}));
       } else {
        openSecondaryDrawer('export', true);
       }
       syncMobileDockHighlight('sec-export');
      }
     });
    });
