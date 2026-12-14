// OpenScoreFlow v29.0 Lossless-Compatible Symbolic Score Exporter
// Formats: Guitar Pro 7/8 (.gp ZIP + surgical native GP patch), MusicXML 4.0 (.musicxml), Standard MIDI (.mid)
// 100% client-side offline, zero copyright-encumbered dependencies (MIT JSZip / pure JS).
(function initScoreExporter(globalScope) {
  function escXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function safeFileStem(title) {
    const clean = String(title || '流动谱面工作箱_曲谱').replace(/[\\/:*?"<>|]+/g, '_').trim();
    return clean || '流动谱面工作箱_曲谱';
  }

  function tuningHighToLow(score, track) {
    if (track?.tuning?.length >= 4) return track.tuning;
    if (score.customTuningMidi?.length >= 4) return score.customTuningMidi;
    if (score.creationTemplate === 'uke' && !score.tuningKey) return [69, 64, 60, 67];
    if (typeof getTuningMidiArray === 'function') return getTuningMidiArray(score);
    return score.creationTemplate === 'uke' ? [69, 64, 60, 67] : [64, 59, 55, 50, 45, 40];
  }

  function scoreEvents(m) {
    // Selecting a single track changes m.events, but the editor updates mergedEvents.
    return m.mergedEvents || m.events || [];
  }

  function voiceIndex(n, e) {
    return Number(n?.voiceIdx ?? e.voiceIdx ?? n?.sourceStream ?? Math.max(0, (n?.voice ?? e.voice ?? 1) - 1));
  }

  function noteDuration(n, e) {
    return Number(n.noteDur) > 0 ? Number(n.noteDur) : Number(e.dur) || 1;
  }

  function measureSnapshot(m) {
    const inferred = m.voiceStreams && !m.chordMarks?.length && m._smartDiagram?.name === m.chord;
    return {
      beats: m.effectiveBeats, section: m.sectionLabel || '',
      chord: m.manualChord ?? (inferred ? '' : m.chord || ''), marks: m.chordMarks || [],
      events: scoreEvents(m).map(e => ({
        beat: e.beat, dur: e.dur, rest: !!e.isRestEvent, tech: e.tech || '',
        remark: e.remark || '', lyric: e.lyric || '', dyn: e.dyn || '', arp: !!e.arpeggio,
        notes: (e.notes || []).map(n => [
          noteDuration(n, e), voiceIndex(n, e), n.trackId, n.str, n.fret, n.midi, n.drumRole, n.tech || '',
          !!n.isDead, !!n.isPluckX, !!n.ghost, !!n.isTiedOrigin, !!n.isTiedDest, !!n.letRing,
          n.harmonicType, n.harmonicFret, n.slideFlags, n.articulation
        ])
      }))
    };
  }

  function createScoreFingerprint(score) {
    if (!score) return null;
    return {
      title: String(score.title || ''),
      bpm: Number(score.bpm) || 96,
      beatsPerBar: Number(score.beatsPerBar) || 4,
      beatUnit: Number(score.beatUnit) || 4,
      capo: Number(score.capo) || 0,
      tuning: JSON.stringify([score.tuningKey, score.customTuningMidi, score.letRing,
        score.tracks?.map(t => [t.id, t.tuning, t.capo, t.drums])]),
      notesDigest: JSON.stringify((score.measures || []).map(measureSnapshot))
    };
  }

  function detectScoreEditDiff(score) {
    const init = score?._initialFingerprint;
    if (!init) return { hasOriginal: false, metaChanged: true, notesChanged: true };
    const cur = createScoreFingerprint(score);
    const metaChanged = (
      init.title !== cur.title ||
      init.bpm !== cur.bpm ||
      init.beatsPerBar !== cur.beatsPerBar ||
      init.beatUnit !== cur.beatUnit ||
      init.capo !== cur.capo
    );
    const notesChanged = init.notesDigest !== cur.notesDigest || init.tuning !== cur.tuning;
    return {
      hasOriginal: Boolean(score._originalSourceBytes && score._originalSourceBytes.byteLength > 0),
      metaChanged,
      notesChanged
    };
  }

  function isDrumScoreLike(score) {
    if (!score) return false;
    if (score.creationTemplate) return score.creationTemplate === 'drums';
    if (typeof isDrumTrack === 'function' && isDrumTrack(score)) return true;
    return Boolean(score.onlyDrums || score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit');
  }

  function isPitchOnly(score) {
    return score.creationTemplate === 'piano' || score.creationTemplate === 'numbers' || score.instrument === 'piano';
  }

  function partName(score) {
    if (isDrumScoreLike(score)) return 'Drums';
    if (isPitchOnly(score)) return 'Piano';
    return score.creationTemplate === 'uke' ? 'Ukulele' : 'Guitar';
  }

  function resolveNoteMidi(score, note, track = null) {
    if (Number.isFinite(Number(note?.midi)) && Number(note.midi) > 0) return Math.round(Number(note.midi));
    const tuningHigh = tuningHighToLow(score, track);
    const strIdx = Math.max(0, Math.min(tuningHigh.length - 1, (Number(note?.str) || 1) - 1));
    const fret = Math.max(0, Number(note?.fret) || 0);
    const capo = Number(track?.capo ?? score?.capo ?? 0) || 0;
    return Math.max(12, Math.min(120, tuningHigh[strIdx] + fret + capo));
  }

  // ScoreWriter counts denominator beats. Imported measures already count quarter notes.
  function exportMeasures(score) {
    const quarter = 4 / (Number(score.beatUnit) || 4);
    const scale = score.creationTemplate ? quarter : 1;
    const fullBar = (Number(score.beatsPerBar) || 4) * quarter;
    const measures = score.measures?.length ? score.measures : [{ events: [] }];
    return measures.map(m => {
      const effectiveBeats = Number(m.effectiveBeats) > 0 ? m.effectiveBeats * scale : fullBar;
      const events = scoreEvents(m);
      if (scale === 1) return { ...m, events, effectiveBeats };
      return {
        ...m, effectiveBeats,
        chordMarks: m.chordMarks?.map(mark => ({ ...mark, beat: (mark.beat || 0) * scale })),
        events: events.map(e => ({
          ...e, beat: (e.beat || 0) * scale, dur: (e.dur || 1) * scale,
          notes: e.notes?.map(n => ({ ...n, noteDur: noteDuration(n, e) * scale }))
        }))
      };
    });
  }

  // A GP beat has one rhythm. Separate simultaneous durations into free voice slots.
  function timedVoices(m, gp = false) {
    const events = [...m.events].sort((a, b) => a.beat - b.beat);
    const voices = new Map();
    const reserved = new Set(events.flatMap(e => (e.notes || []).map(n => voiceIndex(n, e))));
    for (const ev of events.length ? events : [{ beat: 0, dur: m.effectiveBeats, notes: [] }]) {
      const beat = Number(ev.beat) || 0;
      const groups = new Map();
      for (const n of ev.isRestEvent || !ev.notes?.length ? [null] : ev.notes) {
        const voice = voiceIndex(n, ev);
        const dur = n ? noteDuration(n, ev) : Number(ev.dur) || 1;
        const key = gp ? `${voice}/${dur}` : voice;
        if (!groups.has(key)) groups.set(key, { voice, beat, dur, notes: [], ev });
        const group = groups.get(key);
        group.dur = Math.max(group.dur, dur);
        if (n) group.notes.push(n);
      }
      let first = true;
      for (const group of groups.values()) {
        let voice = group.voice;
        if (gp) {
          const available = index => {
            const line = voices.get(index);
            const last = line?.[line.length - 1];
            return !last || last.beat + last.dur <= beat + 0.0001;
          };
          if (!available(voice)) voice = [0, 1, 2, 3].find(i => !reserved.has(i) && available(i));
          if (!(voice >= 0 && voice < 4)) throw new Error('当前谱面需要超过四个声部，请改用 MusicXML 导出以保留独立时值');
        }
        if (!voices.has(voice)) voices.set(voice, []);
        voices.get(voice).push({ ...group, first });
        first = false;
      }
    }
    return [...voices].sort(([a], [b]) => a - b);
  }

  const rhythms = [ ['Whole', 4], ['Half', 2], ['Quarter', 1], ['Eighth', 0.5], ['16th', 0.25], ['32nd', 0.125], ['64th', 0.0625] ];
  function writtenRhythm(dur) {
    for (const [v, beats] of rhythms) {
      for (const [dots, multiplier] of [1, 1.5, 1.75].entries()) {
        if (Math.abs(beats * multiplier - dur) < 0.0001) return { v, dots };
      }
    }
    return null;
  }

  function gpRhythmXml(dur) {
    const written = writtenRhythm(dur);
    if (written) {
      const {v, dots} = written;
      return `<NoteValue>${v}</NoteValue>` + (dots ? `<AugmentationDot count="${dots}"/>` : '');
    }
    for (const [v, beats] of [...rhythms].reverse()) {
      for (let num = 3; num <= 32; num++) {
        const den = Math.round(dur * num / beats);
        if (den > 0 && den < num && Math.abs(beats * den / num - dur) < 0.0001) {
          return `<NoteValue>${v}</NoteValue><PrimaryTuplet num="${num}" den="${den}"/>`;
        }
      }
    }
    throw new Error(`GP 无法准确表示 ${dur} 拍，请改用 MusicXML 导出`);
  }

  function cdata(value) {
    return `<![CDATA[${String(value).replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
  }

  // Keep imported native GP archives on the existing patch path.
  function exportParts(score) {
    return score.creationTemplate==='ensemble' ? ScoreTracks.parts(score) : [score];
  }
  function channelFor(score,index) {
    if (isDrumScoreLike(score)) return 9;
    const channel=index%15;
    return channel>=9 ? channel+1 : channel;
  }
  function buildGpTables(score, ids = {bar:0,voice:0,beat:0,note:0,rhythm:0}) {
    const isDrum = isDrumScoreLike(score);
    const primaryTrack = score.tracks?.[0];
    const lowToHigh = [...tuningHighToLow(score, primaryTrack)].reverse();
    const numStrings = lowToHigh.length;
    const measures = exportMeasures(score);

    const masterBarsXml = [], barIds = [];
    const barsXml = [];
    const voicesXml = [];
    const beatsXml = [];
    const notesXml = [];
    const rhythmMap = new Map();
    const rhythmsXml = [];

    function getRhythmId(durBeats) {
      const key = gpRhythmXml(durBeats);
      if (!rhythmMap.has(key)) {
        const id = ids.rhythm++;
        rhythmMap.set(key, id);
        rhythmsXml.push(`    <Rhythm id="${id}">${key}</Rhythm>`);
      }
      return rhythmMap.get(key);
    }

    const defaultBu = Math.max(2, Number(score.beatUnit) || 4);

    measures.forEach((m) => {
      const length = m.effectiveBeats;
      const mBeats = Math.round(length * defaultBu / 4);
      const barId = ids.bar++;
      barIds.push(barId);
      const slots = [-1, -1, -1, -1];
      for (const [voice, groups] of timedVoices(m, true)) {
        const voiceId = ids.voice++;
        slots[voice] = voiceId;
        const beatIds = [];
        const addRest = gap => {
          while (gap > 0.0001) {
            const restId = ids.beat++;
            beatIds.push(restId);
            const dur = Math.min(4, gap);
            beatsXml.push(`    <Beat id="${restId}"><Rhythm ref="${getRhythmId(dur)}"/></Beat>`);
            gap -= dur;
          }
        };
        let cursor = 0;
        for (const { beat, dur, notes, ev, first } of groups) {
          addRest(beat - cursor);
          cursor = beat + dur;
          if (!notes.length && !ev.remark) {
            addRest(dur);
            continue;
          }
          const beatId = ids.beat++;
          beatIds.push(beatId);
          const rId = getRhythmId(dur);
          const noteIds = [];
          for (const n of notes) {
            const nid = ids.note++;
            noteIds.push(nid);
            const midi = resolveNoteMidi(score, n, primaryTrack);
            const str1 = Math.max(1, Math.min(numStrings, Number(n.str) || 1));
            const gpStr0 = Math.max(0, numStrings - str1);
            const fret = Math.max(0, Math.min(24, Number(n.fret) || 0));
            const props = [`        <Property name="Midi"><Number>${midi}</Number></Property>`];
            if (!isDrum && !isPitchOnly(score)) {
              props.push(`        <Property name="String"><String>${gpStr0}</String></Property>`,
                `        <Property name="Fret"><Fret>${fret}</Fret></Property>`);
            }
            if (n.isDead || n.isPluckX) props.push('        <Property name="Muted"><Enable/></Property>');
            if (n.tech === 'harmonic') props.push('        <Property name="Harmonic"><Enable/></Property>');
            if (n.tech === 'harmonic' && n.harmonicType) props.push(`<Property name="HarmonicType"><HType>${escXml(n.harmonicType)}</HType></Property>`);
            if (n.tech === 'harmonic' && n.harmonicFret != null) props.push(`<Property name="HarmonicFret"><HFret>${escXml(n.harmonicFret)}</HFret></Property>`);
            if (n.tech === 'tap') props.push('<Property name="Tapped"><Enable/></Property>');
            if (n.tech === 'hammer' || n.tech === 'pull') props.push('        <Property name="HopoDestination"><Enable/></Property>');
            if (n.tech === 'slide_up' || n.tech === 'slide_down') props.push('        <Property name="Slide"><Flags>1</Flags></Property>');
            if (n.tech === 'bend_full' || n.tech === 'bend_half') props.push('        <Property name="Bend"><Enable/></Property>');
            const tieXml = n.isTiedDest || n.isTiedOrigin ? `<Tie origin="${!!n.isTiedOrigin}" destination="${!!n.isTiedDest}"/>` : '';
            notesXml.push(
              `    <Note id="${nid}">\n      <Properties>\n${props.join('\n')}\n      </Properties>${tieXml}${n.ghost ? '<AntiAccent>Normal</AntiAccent>' : ''}${(n.letRing ?? score.letRing) ? '<LetRing/>' : ''}\n    </Note>`
            );
          }
          const freeText = first && ev.remark ? `<FreeText>${cdata(ev.remark)}</FreeText>` : '';
          const dynamic = ev.dyn ? `<Dynamic>${escXml(ev.dyn.toUpperCase())}</Dynamic>` : '';
          const stroke = ev.tech === 'strum_up' ? 'Up' : ev.tech === 'strum_down' ? 'Down' : '';
          const brush = stroke ? `<Properties><Property name="Brush"><Direction>${stroke}</Direction></Property></Properties>` : '';
          const lyrics = first && ev.lyric ? `<Lyrics><Line>${cdata(ev.lyric)}</Line></Lyrics>` : '';
          const notesRef = noteIds.length ? `<Notes>${noteIds.join(' ')}</Notes>` : '';
          beatsXml.push(
            `    <Beat id="${beatId}">${dynamic}<Rhythm ref="${rId}"/>${notesRef}${freeText}${brush}${lyrics}${ev.arpeggio ? '<Arpeggio>Down</Arpeggio>' : ''}</Beat>`
          );
        }
        addRest(length - cursor);
        voicesXml.push(`    <Voice id="${voiceId}"><Beats>${beatIds.join(' ')}</Beats></Voice>`);
      }
      barsXml.push(`    <Bar id="${barId}"><Clef>${isDrum ? 'Neutral' : score.instrument==='bass'?'F4':'G2'}</Clef><Voices>${slots.join(' ')}</Voices></Bar>`);
      const secXml = m.sectionLabel ? `<Section><Text>${cdata(m.sectionLabel)}</Text></Section>` : '';
      masterBarsXml.push(
        `    <MasterBar><Time>${Math.max(1, mBeats)}/${defaultBu}</Time>${secXml}<Bars>${barId}</Bars></MasterBar>`
      );
    });

    return {
      isDrum,
      primaryTrack,barIds,masterBarsXmlLines:masterBarsXml,
      lowToHigh,
      masterBarsXml: masterBarsXml.join('\n'),
      barsXml: barsXml.join('\n'),
      voicesXml: voicesXml.join('\n'),
      beatsXml: beatsXml.join('\n'),
      notesXml: notesXml.join('\n'),
      rhythmsXml: rhythmsXml.join('\n')
    };
  }

  function buildGpifXml(score) {
    const title = String(score?.title || '流动谱面工作箱 曲谱');
    const bpm = Math.max(30, Math.min(260, Math.round(Number(score?.bpm) || 100)));
    const parts = exportParts(score);
    const ids = {bar:0,voice:0,beat:0,note:0,rhythm:0};
    const tables = parts.map(part=>buildGpTables(part,ids));
    const masterBars=tables[0].masterBarsXmlLines.map((line,i)=>line.replace(/<Bars>\d+<\/Bars>/,
      `<Bars>${tables.map(t=>t.barIds[i]).join(' ')}</Bars>`));
    const tracks = parts.map((part,i)=>{
      const table=tables[i];
      const channel=channelFor(part,i);
      const trackName=table.primaryTrack?.name || partName(part);
      const capo=Math.max(0,Math.min(12,Number(part.capo)||0));
      const properties=table.isDrum || isPitchOnly(part) ? '' : `<Property name="CapoFret"><Fret>${capo}</Fret></Property>
        <Property name="Tuning"><Pitches>${table.lowToHigh.join(' ')}</Pitches></Property>`;
      return `    <Track id="${i}">
      <Name>${cdata(trackName)}</Name>
      <ShortName>${cdata(trackName.slice(0,6))}</ShortName>
      <MidiConnection><Port>${Math.floor(i/15)}</Port><PrimaryChannel>${channel}</PrimaryChannel><SecondaryChannel>${channel===9?9:(channel+1)%16}</SecondaryChannel><ForceOneChannelPerString>false</ForceOneChannelPerString></MidiConnection>
      <Properties>${properties}</Properties>
      <Staves><Staff><Properties>${properties}</Properties></Staff></Staves>
    </Track>`;
    });
    return `<?xml version="1.0" encoding="utf-8"?>
<GPIF>
  <GPVersion>7.0.0</GPVersion>
  <GPRevision required="12021" recommended="12023">12023</GPRevision>
  <Encoding><EncodingDescription>FlowScore Studio (流动谱面工作箱) Open GPIF</EncodingDescription></Encoding>
  <Score>
    <Title>${cdata(title)}</Title>
    <SubTitle>${cdata(score?.subtitle || '')}</SubTitle>
    <Artist><![CDATA[]]></Artist>
    <Tabber><![CDATA[流动谱面工作箱 (FlowScore Studio)]]></Tabber>
    <Instructions><![CDATA[Generated with SIL OFL 1.1 & MIT open-source tooling]]></Instructions>
  </Score>
  <MasterTrack>
    <Tracks>${tracks.map((_,i)=>i).join(' ')}</Tracks>
    <Automations>
      <Automation>
        <Type>Tempo</Type>
        <Linear>false</Linear>
        <Bar>0</Bar>
        <Position>0</Position>
        <Visible>true</Visible>
        <Value>${bpm} 2</Value>
      </Automation>
    </Automations>
  </MasterTrack>
  <Tracks>
${tracks.join('\n')}
  </Tracks>
  <MasterBars>
${masterBars.join('\n')}
  </MasterBars>
  <Bars>
${tables.map(t=>t.barsXml).join('\n')}
  </Bars>
  <Voices>
${tables.map(t=>t.voicesXml).join('\n')}
  </Voices>
  <Beats>
${tables.map(t=>t.beatsXml).join('\n')}
  </Beats>
  <Notes>
${tables.map(t=>t.notesXml).join('\n')}
  </Notes>
  <Rhythms>
${tables.map(t=>t.rhythmsXml).join('\n')}
  </Rhythms>
</GPIF>
`;
  }

  function patchGpDurations(xml, score, original, snapshots) {
    if (typeof DOMParser === 'undefined') return null;
    if (original.length !== score.measures.length) return null;
    const changes = [];
    for (const [i, m] of score.measures.entries()) {
      const current = snapshots[i];
      const before = original[i];
      for (const [j, ev] of current.events.entries()) {
        for (const [k, note] of ev.notes.entries()) {
          const old = before.events[j]?.notes[k];
          if (!old || old[0] === note[0]) continue;
          const n = scoreEvents(m)[j].notes[k];
          if (n.isTiedOrigin || n.isTiedDest) throw new Error('请先解除连音线再修改 GP 单音时值');
          changes.push({ i, voice: voiceIndex(n, ev), beat: ev.beat, dur: note[0] });
          note[0] = old[0];
        }
      }
      if (JSON.stringify(current) !== JSON.stringify(before)) return null;
    }
    if (!changes.length) return null;
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const table = tag => new Map(Array.from(doc.querySelectorAll(`GPIF > ${tag}s > ${tag}`), el => [el.id, el]));
    const bars = table('Bar'), voices = table('Voice'), beats = table('Beat'), rhythms = table('Rhythm');
    const masters = doc.querySelectorAll('GPIF > MasterBars > MasterBar');
    const ids = node => node?.textContent.trim().split(/\s+/) || [];
    const nextId = table => Array.from(table.keys()).reduce((max, id) => Math.max(max, Number(id) + 1), 0);
    let nextBeat = nextId(beats);
    let nextRhythm = nextId(rhythms);
    const usedBeats = new Set(), sharedBeats = new Set();
    for (const line of voices.values()) {
      for (const id of ids(line.querySelector('Beats'))) {
        if (usedBeats.has(id)) sharedBeats.add(id);
        usedBeats.add(id);
      }
    }
    const refs = new Map();
    const rhythmRef = dur => {
      const body = gpRhythmXml(dur);
      if (!refs.has(body)) {
        const rhythm = doc.createElement('Rhythm');
        rhythm.id = String(nextRhythm++);
        rhythm.innerHTML = body;
        doc.querySelector('GPIF > Rhythms').append(rhythm);
        refs.set(body, rhythm.id);
      }
      return refs.get(body);
    };
    // Insert rests from right to left so earlier beat indices stay valid.
    for (const { i, voice, beat, dur } of changes.reverse()) {
      const m = score.measures[i];
      const stream = m.voiceStreams?.[m.voiceTags?.indexOf(voice) ?? voice];
      const index = stream?.findIndex(ev => Math.abs(ev.beat - beat) < 0.0001);
      if (!(index >= 0) || stream[index].notes.length !== 1 || dur > stream[index].dur) return null;
      const bar = bars.get(ids(masters[i]?.querySelector('Bars'))[Math.floor(voice / 4)]);
      const line = voices.get(ids(bar?.querySelector('Voices'))[voice % 4])?.querySelector('Beats');
      const beatIds = ids(line);
      const positions = beatIds.flatMap((id, pos) => beats.get(id)?.querySelector('GraceNotes') ? [] : [pos]);
      const pos = positions[index];
      const id = beatIds[pos];
      let attack = beats.get(id);
      if (!attack || ids(attack.querySelector('Notes')).length !== 1) return null;
      if (sharedBeats.has(id)) {
        attack = attack.cloneNode(true);
        attack.id = String(nextBeat++);
        doc.querySelector('GPIF > Beats').append(attack);
        beatIds[pos] = attack.id;
      }
      // A rhythm can be shared across the whole file. Only redirect this beat.
      attack.querySelector('Rhythm').setAttribute('ref', rhythmRef(dur));
      const gap = stream[index].dur - dur;
      if (gap > 0.0001) {
        const rest = doc.createElement('Beat');
        rest.id = String(nextBeat++);
        rest.innerHTML = `<Rhythm ref="${rhythmRef(gap)}"/>`;
        doc.querySelector('GPIF > Beats').append(rest);
        beatIds.splice(pos + 1, 0, rest.id);
      }
      line.textContent = beatIds.join(' ');
    }
    return new XMLSerializer().serializeToString(doc);
  }

  function patchOriginalGpifXml(origXml, score, diff) {
    let xml = origXml;
    const init = score._initialFingerprint;
    const cur = createScoreFingerprint(score);
    if (init.bpm !== cur.bpm) {
      let found = false;
      xml = xml.replace(/<Automation>[\s\S]*?<\/Automation>/g, block => {
        if (!/<Type>\s*Tempo\s*<\/Type>/.test(block) || !/<Bar>\s*0\s*<\/Bar>/.test(block)) return block;
        found = true;
        return block.replace(/<Value>\s*[\d.]+/, () => `<Value>${cur.bpm}`);
      });
      if (!found) throw new Error('原 GP 缺少起始速度标记，请关闭保留原格式后导出');
    }
    if (init.capo !== cur.capo) {
      xml = xml.replace(/<Track\b[^>]*>[\s\S]*?<\/Track>/, track => {
        const fret = /(<Property\s+name="CapoFret">\s*<Fret>)\d+/g;
        if (!fret.test(track)) throw new Error('原 GP 缺少变调夹标记，请关闭保留原格式后导出');
        return track.replace(fret, (_, prefix) => prefix + cur.capo);
      });
    }
    if (diff.notesChanged) {
      if (init.tuning && init.tuning !== cur.tuning) {
        throw new Error('原 GP 的调弦或音轨设置已变化，请关闭保留原格式后导出或保存工程');
      }
      const original = init.tuning ? JSON.parse(init.notesDigest) : [];
      const snapshots = JSON.parse(cur.notesDigest);
      for (const [i, snapshot] of snapshots.entries()) {
        if (!original[i]) continue;
        if (snapshot.chord !== original[i].chord || JSON.stringify(snapshot.marks) !== JSON.stringify(original[i].marks)) {
          throw new Error('原 GP 和弦标记已修改，请导出 MusicXML 保留和弦与低音');
        }
      }
      const patched = patchGpDurations(xml, score, original, snapshots);
      xml = patched || rebuildGpTables(xml, score);
    }
    if (init.beatsPerBar !== cur.beatsPerBar || init.beatUnit !== cur.beatUnit) {
      const target = `<Time>${cur.beatsPerBar}/${cur.beatUnit}</Time>`;
      xml = xml.replace(/<Time>\s*(\d+)\/(\d+)\s*<\/Time>/g, (tag, b, u) =>
        +b === init.beatsPerBar && +u === init.beatUnit ? target : tag);
      if (!xml.includes(target)) throw new Error('无法在原 GP 中同步拍号，请保存工程或导出 MusicXML');
    }
    if (init.title !== cur.title) {
      const tag = `<Title>${cdata(cur.title)}</Title>`;
      xml = xml.replace(/<Score>[\s\S]*?<\/Score>/, block => /<Title\b/.test(block)
        ? block.replace(/<Title\s*\/>|<Title>[\s\S]*?<\/Title>/, () => tag)
        : block.replace('<Score>', () => `<Score>${tag}`));
      if (!xml.includes(tag)) throw new Error('无法写入原 GP 曲名，请关闭保留原格式后导出');
    }
    return xml;
  }

  function rebuildGpTables(xml, score) {
    if (score.tracks?.length > 1 || (xml.match(/<Track\b/g) || []).length > 1) {
      throw new Error('此项修改需要重建多轨 GP，无法保留全部音轨。请导出 MusicXML 或保存工程');
    }
    const tables = buildGpTables(score);
    const replaceBlock = (tag, inner) => {
      // <Bars>, <Voices>, <Beats> and <Notes> also occur as lists of IDs.
      const child = tag.slice(0, -1);
      const re = new RegExp(`<${tag}>\\s*(?=<${child}\\b|</${tag}>)[\\s\\S]*?</${tag}>`);
      if (!re.test(xml)) throw new Error(`原 GP 缺少 ${tag} 表，请关闭保留原格式后导出`);
      xml = xml.replace(re, () => `<${tag}>\n${inner}\n  </${tag}>`);
    };
    replaceBlock('MasterBars', tables.masterBarsXml);
    replaceBlock('Bars', tables.barsXml);
    replaceBlock('Voices', tables.voicesXml);
    replaceBlock('Beats', tables.beatsXml);
    replaceBlock('Notes', tables.notesXml);
    replaceBlock('Rhythms', tables.rhythmsXml);
    return xml;
  }

  async function buildGpBlob(score, opts = {}) {
    const preferOriginalFormat = (opts.preferOriginalFormat ?? opts.preserveNative) !== false;
    const diff = detectScoreEditDiff(score);
    const origExt = score.sourceFormat === 'gp_zip' ? 'gp' : String(score._originalSourceExt || '').toLowerCase();
    const stem = safeFileStem(score?.title);

    if (preferOriginalFormat && diff.hasOriginal && !diff.metaChanged && !diff.notesChanged && ['gp', 'gp5', 'gp4', 'gp3', 'gpx'].includes(origExt)) {
      return {
        blob: new Blob([score._originalSourceBytes], { type: 'application/octet-stream' }),
        filename: `${stem}.${origExt}`,
        mode: 'lossless_passthrough',
        label: `原格式无损直出 (.${origExt})`
      };
    }

    const ZipCtor = globalScope.JSZip || (typeof JSZip !== 'undefined' ? JSZip : null);
    if (!ZipCtor) throw new Error('离线 ZIP 打包器未就绪');

    if (preferOriginalFormat && diff.hasOriginal && origExt === 'gp') {
      const zip = await ZipCtor.loadAsync(score._originalSourceBytes);
      const gpifEntry = zip.file('Content/score.gpif') || zip.file(/\.gpif$/i)[0];
      if (!gpifEntry) throw new Error('GP 原件缺少乐谱文件 score.gpif');
      const source = score._originalGpifXml || await gpifEntry.async('string');
      const patchedXml = patchOriginalGpifXml(source, score, diff);
      zip.file(gpifEntry.name, patchedXml);
      const outU8 = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
      return {
        blob: new Blob([outU8], { type: 'application/octet-stream' }),
        filename: `${stem}.gp`,
        mode: diff.notesChanged ? 'surgical_gp_notes' : 'surgical_gp_meta',
        label: diff.notesChanged ? '保留原 GP 工程壳（更新音符）' : '原 GP 无损微调（保留全部样式与音轨）'
      };
    }

    const zip = new ZipCtor();
    zip.file('VERSION', '7.0');
    zip.file('meta.json', JSON.stringify({
      title: score?.title || '流动谱面工作箱 曲谱',
      generator: 'FlowScore Studio (流动谱面工作箱) v__OSF_APP_VERSION__',
      license: 'Open GPIF Export'
    }, null, 2));
    zip.file('Content/score.gpif', buildGpifXml(score));
    const outU8 = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    return {
      blob: new Blob([outU8], { type: 'application/octet-stream' }),
      filename: `${stem}.gp`,
      mode: 'standard_gp7',
      label: '标准开源兼容 Guitar Pro 7 (.gp)'
    };
  }

  function midiToPitchParts(midi) {
    const names = [
      ['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0],
      ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]
    ];
    const m = Math.max(0, Math.min(127, Math.round(midi)));
    const [step, alter] = names[m % 12];
    const octave = Math.floor(m / 12) - 1;
    return { step, alter, octave };
  }

  function musicXmlRhythm(dur) {
    const r = writtenRhythm(dur);
    return r ? `<type>${r.v.toLowerCase()}</type>${'<dot/>'.repeat(r.dots)}` : '';
  }

  const chordKinds = new Map(Object.entries({
    '': 'major', maj: 'major', M: 'major', m: 'minor', min: 'minor', '-': 'minor',
    '7': 'dominant', maj7: 'major-seventh', M7: 'major-seventh', '△7': 'major-seventh',
    m7: 'minor-seventh', min7: 'minor-seventh', mMaj7: 'major-minor', dim: 'diminished',
    dim7: 'diminished-seventh', 'm7b5': 'half-diminished', 'ø': 'half-diminished',
    aug: 'augmented', '+': 'augmented', sus2: 'suspended-second', sus4: 'suspended-fourth',
    '6': 'major-sixth', m6: 'minor-sixth', '9': 'dominant-ninth', m9: 'minor-ninth', maj9: 'major-ninth'
  }));

  function musicXmlHarmony(name, offset) {
    const match = String(name).trim().match(/^([A-G])([#♯b♭]?)(.*?)(?:\/([A-G])([#♯b♭]?))?$/);
    if (!match) return `<direction><direction-type><words>${escXml(name)}</words></direction-type><offset>${offset}</offset></direction>`;
    const [, root, accidental, suffix, bass, bassAccidental] = match;
    const pitch = (tag, step, acc) => {
      const alter = acc ? ('#♯'.includes(acc) ? 1 : -1) : 0;
      return `<${tag}><${tag}-step>${step}</${tag}-step>${alter ? `<${tag}-alter>${alter}</${tag}-alter>` : ''}</${tag}>`;
    };
    const kind = chordKinds.get(suffix.replace(/♭/g, 'b')) || 'other';
    return `<harmony>${pitch('root', root, accidental)}<kind text="${escXml(suffix)}">${kind}</kind>` +
      `${bass ? pitch('bass', bass, bassAccidental) : ''}${offset ? `<offset>${offset}</offset>` : ''}</harmony>`;
  }

  function buildMusicXmlPart(score,index) {
    const partId=`P${index+1}`;
    const bpm = Math.max(30, Math.min(260, Math.round(Number(score?.bpm) || 100)));
    const bpb = Math.max(1, Number(score?.beatsPerBar) || 4);
    const bu = Math.max(2, Number(score?.beatUnit) || 4);
    const capo = Math.max(0, Math.min(12, Number(score?.capo) || 0));
    const isDrum = isDrumScoreLike(score);
    const divisions = 960;
    const tuningLowToHigh = [...tuningHighToLow(score)].reverse();
    const staffLinesXml = tuningLowToHigh.map((m, idx) => {
      const p = midiToPitchParts(m);
      return `          <staff-tuning line="${idx + 1}"><tuning-step>${p.step}</tuning-step>${p.alter ? `<tuning-alter>${p.alter}</tuning-alter>` : ''}<tuning-octave>${p.octave}</tuning-octave></staff-tuning>`;
    }).join('\n');

    const measures = exportMeasures(score);
    const drumKeys = isDrum ? [...new Set(measures.flatMap(m => m.events.flatMap(e =>
      (e.notes || []).map(n => resolveNoteMidi(score, n)))))] : [];
    const instruments = drumKeys.map(key => `<score-instrument id="${partId}-I${key}"><instrument-name>Drum ${key}</instrument-name></score-instrument>`).join('') +
      drumKeys.map(key => `<midi-instrument id="${partId}-I${key}"><midi-channel>10</midi-channel><midi-unpitched>${key + 1}</midi-unpitched></midi-instrument>`).join('');

    const measureBlocks = measures.map((m, mIdx) => {
      const lines = [];
      lines.push(`    <measure number="${mIdx + 1}">`);
      if (mIdx === 0) {
        lines.push(`      <attributes>`);
        lines.push(`        <divisions>${divisions}</divisions>`);
        lines.push(`        <key><fifths>${Number(score?.keySharps) || 0}</fifths></key>`);
        lines.push(`        <time><beats>${bpb}</beats><beat-type>${bu}</beat-type></time>`);
        if (isDrum) {
          lines.push(`        <clef><sign>percussion</sign><line>2</line></clef>`);
        } else if (isPitchOnly(score)) {
          lines.push(`        <clef><sign>G</sign><line>2</line></clef>`);
        } else {
          const staffOnly=score.displayMode && !['both','all3','tab','tab_jianpu'].includes(score.displayMode);
          if (staffOnly) lines.push(score.instrument==='bass' ? '        <clef><sign>F</sign><line>4</line></clef>' : '        <clef><sign>G</sign><line>2</line></clef>');
          else lines.push(`        <clef><sign>TAB</sign><line>${Math.max(1,tuningLowToHigh.length-1)}</line></clef>`);
          lines.push(`        <staff-details>`);
          if (!staffOnly) lines.push(`          <staff-lines>${tuningLowToHigh.length}</staff-lines>`);
          lines.push(staffLinesXml);
          if (capo > 0) lines.push(`          <capo>${capo}</capo>`);
          lines.push(`        </staff-details>`);
        }
        lines.push(`      </attributes>`);
        lines.push(`      <direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`);
      }
      const marks = m.chordMarks?.length && m.manualChord == null ? m.chordMarks : [{ name: m.manualChord ?? m.chord, beat: 0 }];
      for (const mark of marks) {
        if (mark.name) lines.push(`      ${musicXmlHarmony(mark.name, Math.round((mark.beat || 0) * divisions))}`);
      }
      let cursor = 0;
      for (const [voice, groups] of timedVoices(m)) {
        for (const { beat, dur, notes, ev, first } of groups) {
          const start = Math.round(beat * divisions);
          if (cursor !== start) {
            const move = start < cursor ? 'backup' : 'forward';
            lines.push(`      <${move}><duration>${Math.abs(start - cursor)}</duration></${move}>`);
          }
          cursor = start + Math.max(1, Math.round(dur * divisions));
          if (first && ev.remark) lines.push(`      <direction><direction-type><words>${escXml(ev.remark)}</words></direction-type></direction>`);
          if (!notes.length) {
            lines.push(`      <note><rest/><duration>${cursor - start}</duration><voice>${voice + 1}</voice>${musicXmlRhythm(dur)}</note>`);
            continue;
          }
          // MusicXML chord tones may be shorter than the first note, never longer.
          notes.sort((a, b) => noteDuration(b, ev) - noteDuration(a, ev));
          notes.forEach((n, nIdx) => {
            const d = noteDuration(n, ev);
            const durDiv = Math.max(1, Math.round(d * divisions));
            const midi = resolveNoteMidi(score, n, score.tracks?.[Math.floor(voice / 4)]);
            const p = midiToPitchParts(midi);
            const chordTag = nIdx > 0 ? '<chord/>' : '';
            const strVal = Math.max(1, Math.min(tuningLowToHigh.length, Number(n.str) || 1));
            const fretVal = Math.max(0, Math.min(24, Number(n.fret) || 0));
            const tieTag = (n.isTiedDest ? '<tie type="stop"/>' : '') + (n.isTiedOrigin ? '<tie type="start"/>' : '');
            const lyricXml = (first && nIdx === 0 && ev.lyric) ? `<lyric number="1"><text>${escXml(ev.lyric)}</text></lyric>` : '';
            const instrument = isDrum ? `<instrument id="${partId}-I${midi}"/>` : '';
            const techXml = isDrum || isPitchOnly(score)
              ? ''
              : `<notations><technical><string>${strVal}</string><fret>${fretVal}</fret></technical></notations>`;
            const pitchXml = isDrum
              ? `<unpitched><display-step>${p.step}</display-step><display-octave>${Math.max(3, Math.min(5, p.octave))}</display-octave></unpitched>`
              : `<pitch><step>${p.step}</step>${p.alter ? `<alter>${p.alter}</alter>` : ''}<octave>${p.octave}</octave></pitch>`;
            lines.push(`      <note>${chordTag}${pitchXml}<duration>${durDiv}</duration>${tieTag}${instrument}<voice>${voice + 1}</voice>${musicXmlRhythm(d)}${techXml}${lyricXml}</note>`);
          });
        }
      }
      lines.push(`    </measure>`);
      return lines.join('\n');
    }).join('\n');

    const name=escXml(score.tracks?.[0]?.name || partName(score));
    return {
      header:`    <score-part id="${partId}"><part-name>${name}</part-name>${instruments}</score-part>`,
      body:`  <part id="${partId}">\n${measureBlocks}\n  </part>`
    };
  }

  function buildMusicXmlString(score) {
    const title = escXml(score?.title || '流动谱面工作箱 曲谱');
    const parts=exportParts(score).map(buildMusicXmlPart);
    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <work><work-title>${title}</work-title></work>
  <identification>
    <encoding><software>FlowScore Studio (流动谱面工作箱) v__OSF_APP_VERSION__ (MIT / SIL OFL 1.1)</software></encoding>
  </identification>
  <part-list>
${parts.map(p=>p.header).join('\n')}
  </part-list>
${parts.map(p=>p.body).join('\n')}
</score-partwise>
`;
  }

  function encodeVlq(val) {
    let v = Math.max(0, Math.floor(val));
    const bytes = [v & 0x7F];
    while ((v >>= 7) > 0) bytes.unshift((v & 0x7F) | 0x80);
    return bytes;
  }

  function buildMidiTrack(score,index,ppq) {
    const bpm = Math.max(30, Math.min(260, Math.round(Number(score?.bpm) || 100)));
    const usPerBeat = Math.round(60000000 / bpm);
    const bpb = Math.max(1, Number(score?.beatsPerBar) || 4);
    const bu = Math.max(2, Number(score?.beatUnit) || 4);
    const buPow = Math.max(0, Math.round(Math.log2(bu)));
    const isDrum = isDrumScoreLike(score);
    const ch = channelFor(score,index);

    const midiEvents = [];
    if (!index) midiEvents.push({
      tick: 0,
      order: 0,
      data: [0xFF, 0x51, 0x03, (usPerBeat >> 16) & 0xFF, (usPerBeat >> 8) & 0xFF, usPerBeat & 0xFF]
    });
    if (!index) midiEvents.push({
      tick: 0,
      order: 1,
      data: [0xFF, 0x58, 0x04, bpb & 0xFF, buPow & 0xFF, 24, 8]
    });
    if (score.tracks?.[0]?.name) {
      const name=new TextEncoder().encode(score.tracks[0].name);
      midiEvents.push({tick:0,order:1,data:[255,3,...encodeVlq(name.length),...name]});
    }
    if (!isDrum) {
      midiEvents.push({ tick: 0, order: 2, data: [0xC0 | ch, score.tracks?.[0]?.program ?? (isPitchOnly(score) ? 0 : 25)] });
    }

    let barStartTick = 0;
    for (const m of exportMeasures(score)) {
      for (const ev of m.events) {
        if (ev.isRestEvent || !Array.isArray(ev.notes)) continue;
        const onTick = barStartTick + Math.max(0, Math.round((Number(ev.beat) || 0) * ppq));
        for (const n of ev.notes) {
          if (n.isTiedDest) continue;
          const durTicks = Math.max(1, Math.round(noteDuration(n, ev) * ppq));
          const noteNum = Math.max(0, Math.min(127, resolveNoteMidi(score, n)));
          const vel = n.ghost ? 58 : (n.isDead ? 45 : 96);
          const noteCh = n.drumRole ? 9 : ch;
          midiEvents.push({ tick: onTick, order: 4, data: [0x90 | noteCh, noteNum, vel] });
          midiEvents.push({ tick: onTick + durTicks, order: 3, data: [0x80 | noteCh, noteNum, 0] });
        }
      }
      barStartTick += Math.round(m.effectiveBeats * ppq);
    }

    midiEvents.sort((a, b) => (a.tick - b.tick) || (a.order - b.order));
    const trackBytes = [];
    let prevTick = 0;
    for (const ev of midiEvents) {
      const delta = Math.max(0, ev.tick - prevTick);
      prevTick = ev.tick;
      trackBytes.push(...encodeVlq(delta), ...ev.data);
    }
    trackBytes.push(...encodeVlq(barStartTick - prevTick), 0xFF, 0x2F, 0x00);

    return trackBytes;
  }

  function buildMidiBytes(score) {
    const ppq=480;
    const tracks=exportParts(score).map((part,i)=>buildMidiTrack(part,i,ppq));
    const out=new Uint8Array(tracks.reduce((size,t)=>size+8+t.length,14));
    const dv=new DataView(out.buffer);
    out.set([0x4D,0x54,0x68,0x64]);
    dv.setUint32(4,6);
    dv.setUint16(8,tracks.length>1?1:0);
    dv.setUint16(10,tracks.length);
    dv.setUint16(12,ppq);
    let offset=14;
    for (const track of tracks) {
      out.set([0x4D,0x54,0x72,0x6B],offset);
      dv.setUint32(offset+4,track.length);
      out.set(track,offset+8);
      offset+=8+track.length;
    }
    return out;
  }

  function canExportSymbolicScore(score) {
    if (!score) return false;
    return !score.matteOnly;
  }

  function getGpCompatSummary(score) {
    if (!score) return '无曲谱';
    const diff = detectScoreEditDiff(score);
    const origExt = score.sourceFormat === 'gp_zip' ? 'gp' : String(score._originalSourceExt || '').toLowerCase();
    if (diff.hasOriginal && ['gp', 'gp5', 'gp4', 'gp3', 'gpx'].includes(origExt)) {
      if (!diff.metaChanged && !diff.notesChanged) {
        return `原 ${origExt.toUpperCase()} 文件无损保留（零改动直出）`;
      }
      if (origExt === 'gp' && !diff.notesChanged) {
        return '更新原 GP 的曲名、速度、拍号或变调夹，保留样式与音轨';
      }
      if (origExt === 'gp') {
        return '优先在原 GP 中更新时值。重建单轨谱面时，部分演奏细节可能丢失';
      }
      return `由原 ${origExt.toUpperCase()} 导出为标准兼容 Guitar Pro 7 (.gp)`;
    }
    return '导出标准开源兼容 Guitar Pro 7 (.gp) / MusicXML / MIDI（零版权风险）';
  }

  async function exportGp(score, opts = {}) {
    if (!canExportSymbolicScore(score)) {
      throw new Error('当前为纯图片抠图模式，请先开启实验性功能（Beta）将图片谱转为数字谱，或导入 GP/数字谱');
    }
    const res = await buildGpBlob(score, opts);
    if (typeof triggerDownload === 'function') triggerDownload(res.blob, res.filename);
    return res;
  }

  function exportMusicXml(score) {
    if (!canExportSymbolicScore(score)) {
      throw new Error('当前为纯图片抠图模式，请先开启实验性功能（Beta）完成转谱');
    }
    const xml = buildMusicXmlString(score);
    const filename = `${safeFileStem(score.title)}.musicxml`;
    const blob = new Blob([xml], { type: 'application/vnd.recordare.musicxml+xml;charset=utf-8' });
    if (typeof triggerDownload === 'function') triggerDownload(blob, filename);
    return { blob, filename };
  }

  function exportMidi(score) {
    if (!canExportSymbolicScore(score)) {
      throw new Error('当前为纯图片抠图模式，请先开启实验性功能（Beta）完成转谱');
    }
    const bytes = buildMidiBytes(score);
    const filename = `${safeFileStem(score.title)}.mid`;
    const blob = new Blob([bytes], { type: 'audio/midi' });
    if (typeof triggerDownload === 'function') triggerDownload(blob, filename);
    return { blob, filename };
  }

  async function exportSelectedFormats(score, formats = ['gp'], opts = {}) {
    const list = Array.isArray(formats) ? formats.filter(Boolean) : [];
    if (!list.length) throw new Error('请至少勾选一种曲谱导出格式');
    const results = [];
    for (const fmt of list) {
      if (fmt === 'gp') {
        results.push(await exportGp(score, opts));
      } else if (fmt === 'musicxml') {
        results.push(exportMusicXml(score));
      } else if (fmt === 'midi') {
        results.push(exportMidi(score));
      }
      if (list.length > 1) await new Promise((r) => setTimeout(r, 180));
    }
    return results;
  }

  globalScope.ScoreExporter = {
    createScoreFingerprint,
    detectScoreEditDiff,
    canExportSymbolicScore,
    getGpCompatSummary,
    buildGpifXml,
    buildGpBlob,
    buildMusicXmlString,
    buildMidiBytes,
    exportGp,
    exportMusicXml,
    exportMidi,
    exportSelectedFormats
  };
})(typeof window !== 'undefined' ? window : globalThis);
