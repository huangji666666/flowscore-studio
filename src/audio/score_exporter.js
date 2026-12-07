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

  function getScoreTuningLowToHigh(score, track = null) {
    const src = (track && Array.isArray(track.tuning) && track.tuning.length >= 4)
      ? track.tuning
      : (Array.isArray(score?.customTuningMidi) && score.customTuningMidi.length >= 4
        ? score.customTuningMidi
        : (typeof getTuningMidiArray === 'function' ? getTuningMidiArray(score) : [64, 59, 55, 50, 45, 40]));
    return [...src].reverse();
  }

  function computeNotesDigest(score) {
    if (!score || !Array.isArray(score.measures)) return '';
    return score.measures.map((m) => {
      const evs = Array.isArray(m.events) ? m.events : [];
      return `${m.bar || 0}:${m.effectiveBeats || ''}:${m.chord || ''}:` + evs.map((e) => {
        const ns = Array.isArray(e.notes) ? e.notes : [];
        return `${e.beat || 0}/${e.dur || 1}/${e.isRestEvent ? 'R' : ns.map((n) => `${n.str || 0}.${n.fret || 0}.${n.midi || 0}.${n.drumRole || ''}.${n.tech || ''}`).join(',')}`;
      }).join(';');
    }).join('|');
  }

  function createScoreFingerprint(score) {
    if (!score) return null;
    return {
      title: String(score.title || ''),
      bpm: Math.round(Number(score.bpm) || 100),
      beatsPerBar: Number(score.beatsPerBar) || 4,
      beatUnit: Number(score.beatUnit) || 4,
      capo: Number(score.capo) || 0,
      notesDigest: computeNotesDigest(score)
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
    const notesChanged = init.notesDigest !== cur.notesDigest;
    return {
      hasOriginal: Boolean(score._originalSourceBytes && score._originalSourceBytes.byteLength > 0),
      metaChanged,
      notesChanged
    };
  }

  function isDrumScoreLike(score) {
    if (!score) return false;
    if (typeof isDrumTrack === 'function' && isDrumTrack(score)) return true;
    return Boolean(score.onlyDrums || score.notationKind === 'drum_5' || score.tuningKey === 'drum_kit');
  }

  function resolveNoteMidi(score, note, track = null) {
    if (Number.isFinite(Number(note?.midi)) && Number(note.midi) > 0) return Math.round(Number(note.midi));
    const tuningHigh = (track && Array.isArray(track.tuning) && track.tuning.length >= 4)
      ? track.tuning
      : (typeof getTuningMidiArray === 'function' ? getTuningMidiArray(score) : [64, 59, 55, 50, 45, 40]);
    const strIdx = Math.max(0, Math.min(tuningHigh.length - 1, (Number(note?.str) || 1) - 1));
    const fret = Math.max(0, Number(note?.fret) || 0);
    const capo = Number(track?.capo ?? score?.capo ?? 0) || 0;
    return Math.max(12, Math.min(120, tuningHigh[strIdx] + fret + capo));
  }

  function mapDurationToGpRhythm(durBeats) {
    const d = Math.max(0.0625, Number(durBeats) || 1);
    const candidates = [
      { v: 'Whole', dots: 0, beats: 4 },
      { v: 'Half', dots: 1, beats: 3 },
      { v: 'Half', dots: 0, beats: 2 },
      { v: 'Quarter', dots: 1, beats: 1.5 },
      { v: 'Quarter', dots: 0, beats: 1 },
      { v: 'Eighth', dots: 1, beats: 0.75 },
      { v: 'Eighth', dots: 0, beats: 0.5 },
      { v: '16th', dots: 1, beats: 0.375 },
      { v: '16th', dots: 0, beats: 0.25 },
      { v: '32nd', dots: 0, beats: 0.125 }
    ];
    let best = candidates[4];
    let bestErr = Infinity;
    for (const c of candidates) {
      const err = Math.abs(c.beats - d);
      if (err < bestErr) {
        bestErr = err;
        best = c;
      }
    }
    return best;
  }

  function buildGpTables(score) {
    const isDrum = isDrumScoreLike(score);
    const tracks = Array.isArray(score.tracks) && score.tracks.length
      ? score.tracks
      : [{
          id: '0',
          name: isDrum ? 'Drumkit' : 'Guitar',
          drums: isDrum,
          tuning: typeof getTuningMidiArray === 'function' ? getTuningMidiArray(score) : [64, 59, 55, 50, 45, 40],
          capo: Number(score.capo) || 0
        }];
    const primaryTrack = tracks[0];
    const numStrings = Math.max(4, Math.min(8, (primaryTrack.tuning?.length) || 6));
    const measures = Array.isArray(score.measures) && score.measures.length
      ? score.measures
      : [{ bar: 1, events: [{ beat: 0, dur: score.beatsPerBar || 4, isRestEvent: true, notes: [] }] }];

    const masterBarsXml = [];
    const barsXml = [];
    const voicesXml = [];
    const beatsXml = [];
    const notesXml = [];
    const rhythmMap = new Map();
    const rhythmsXml = [];

    let nextBarId = 0;
    let nextVoiceId = 0;
    let nextBeatId = 0;
    let nextNoteId = 0;

    function getRhythmId(durBeats) {
      const r = mapDurationToGpRhythm(durBeats);
      const key = `${r.v}_${r.dots}`;
      if (!rhythmMap.has(key)) {
        const id = rhythmMap.size;
        rhythmMap.set(key, id);
        rhythmsXml.push(
          `    <Rhythm id="${id}"><NoteValue>${r.v}</NoteValue>${r.dots ? `<AugmentationDot count="${r.dots}"/>` : ''}</Rhythm>`
        );
      }
      return rhythmMap.get(key);
    }

    const defaultBpb = Math.max(1, Number(score.beatsPerBar) || 4);
    const defaultBu = Math.max(2, Number(score.beatUnit) || 4);

    measures.forEach((m) => {
      const mBeats = Number(m.effectiveBeats) > 0 ? Math.round(Number(m.effectiveBeats) * (defaultBu / 4)) : defaultBpb;
      const barId = nextBarId++;
      const voiceId = nextVoiceId++;
      const beatIds = [];
      const evs = (Array.isArray(m.events) && m.events.length)
        ? [...m.events].sort((a, b) => (a.beat || 0) - (b.beat || 0))
        : [{ beat: 0, dur: defaultBpb, isRestEvent: true, notes: [] }];

      for (const ev of evs) {
        const beatId = nextBeatId++;
        beatIds.push(beatId);
        const rId = getRhythmId(ev.dur || 1);
        const noteIds = [];
        const notes = (!ev.isRestEvent && Array.isArray(ev.notes)) ? ev.notes : [];
        for (const n of notes) {
          const nid = nextNoteId++;
          noteIds.push(nid);
          const midi = resolveNoteMidi(score, n, primaryTrack);
          const str1 = Math.max(1, Math.min(numStrings, Number(n.str) || 1));
          const gpStr0 = Math.max(0, numStrings - str1);
          const fret = Math.max(0, Math.min(24, Number(n.fret) || 0));
          const props = [
            `        <Property name="Midi"><Number>${midi}</Number></Property>`,
            `        <Property name="String"><String>${gpStr0}</String></Property>`,
            `        <Property name="Fret"><Fret>${fret}</Fret></Property>`
          ];
          if (n.isDead) props.push('        <Property name="Muted"><Enable/></Property>');
          if (n.tech === 'harmonic') props.push('        <Property name="Harmonic"><Enable/></Property>');
          if (n.tech === 'hammer' || n.tech === 'pull') props.push('        <Property name="HopoDestination"><Enable/></Property>');
          if (n.tech === 'slide_up' || n.tech === 'slide_down') props.push('        <Property name="Slide"><Flags>1</Flags></Property>');
          if (n.tech === 'bend_full' || n.tech === 'bend_half') props.push('        <Property name="Bend"><Enable/></Property>');
          const tieXml = n.isTiedDest ? '<Tie origin="false" destination="true"/>' : '';
          notesXml.push(
            `    <Note id="${nid}">\n      <Properties>\n${props.join('\n')}\n      </Properties>${tieXml}${score.letRing ? '<LetRing/>' : ''}\n    </Note>`
          );
        }
        const freeText = ev.remark ? `<FreeText><![CDATA[${ev.remark}]]></FreeText>` : '';
        const notesRef = noteIds.length ? `<Notes>${noteIds.join(' ')}</Notes>` : '';
        beatsXml.push(
          `    <Beat id="${beatId}"><Rhythm ref="${rId}"/>${notesRef}${freeText}</Beat>`
        );
      }

      voicesXml.push(`    <Voice id="${voiceId}"><Beats>${beatIds.join(' ')}</Beats></Voice>`);
      barsXml.push(`    <Bar id="${barId}"><Clef>${isDrum ? 'Neutral' : 'G2'}</Clef><Voices>${voiceId} -1 -1 -1</Voices></Bar>`);
      const secXml = m.sectionLabel ? `<Section><Text><![CDATA[${m.sectionLabel}]]></Text></Section>` : '';
      masterBarsXml.push(
        `    <MasterBar><Time>${Math.max(1, mBeats)}/${defaultBu}</Time>${secXml}<Bars>${barId}</Bars></MasterBar>`
      );
    });

    const lowToHigh = getScoreTuningLowToHigh(score, primaryTrack);
    return {
      isDrum,
      primaryTrack,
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
    const capo = Math.max(0, Math.min(12, Number(score?.capo) || 0));
    const tables = buildGpTables(score);
    const channel = tables.isDrum ? 9 : 0;
    const trackName = tables.primaryTrack?.name || (tables.isDrum ? 'Drumkit' : 'Acoustic Guitar');

    return `<?xml version="1.0" encoding="utf-8"?>
<GPIF>
  <GPVersion>7.0.0</GPVersion>
  <GPRevision required="12021" recommended="12023">12023</GPRevision>
  <Encoding><EncodingDescription>FlowScore Studio (流动谱面工作箱) Open GPIF</EncodingDescription></Encoding>
  <Score>
    <Title><![CDATA[${title}]]></Title>
    <SubTitle><![CDATA[${score?.subtitle || ''}]]></SubTitle>
    <Artist><![CDATA[]]></Artist>
    <Tabber><![CDATA[流动谱面工作箱 (FlowScore Studio)]]></Tabber>
    <Instructions><![CDATA[Generated with SIL OFL 1.1 & MIT open-source tooling]]></Instructions>
  </Score>
  <MasterTrack>
    <Tracks>0</Tracks>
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
    <Track id="0">
      <Name><![CDATA[${trackName}]]></Name>
      <ShortName><![CDATA[${trackName.slice(0, 6)}]]></ShortName>
      <MidiConnection><Port>0</Port><PrimaryChannel>${channel}</PrimaryChannel><SecondaryChannel>${channel === 9 ? 9 : 1}</SecondaryChannel><ForceOneChannelPerString>false</ForceOneChannelPerString></MidiConnection>
      <Properties>
        <Property name="CapoFret"><Fret>${capo}</Fret></Property>
        <Property name="Tuning"><Pitches>${tables.lowToHigh.join(' ')}</Pitches></Property>
      </Properties>
      <Staves>
        <Staff>
          <Properties>
            <Property name="CapoFret"><Fret>${capo}</Fret></Property>
            <Property name="Tuning"><Pitches>${tables.lowToHigh.join(' ')}</Pitches></Property>
          </Properties>
        </Staff>
      </Staves>
    </Track>
  </Tracks>
  <MasterBars>
${tables.masterBarsXml}
  </MasterBars>
  <Bars>
${tables.barsXml}
  </Bars>
  <Voices>
${tables.voicesXml}
  </Voices>
  <Beats>
${tables.beatsXml}
  </Beats>
  <Notes>
${tables.notesXml}
  </Notes>
  <Rhythms>
${tables.rhythmsXml}
  </Rhythms>
</GPIF>
`;
  }

  function patchOriginalGpifXml(origXml, score, diff) {
    let xml = String(origXml || '');
    if (!xml) return buildGpifXml(score);

    if (diff.metaChanged) {
      const title = String(score.title || '');
      if (/<Score>[\s\S]*?<Title>[\s\S]*?<\/Title>/i.test(xml)) {
        xml = xml.replace(/(<Score>[\s\S]*?<Title>)[\s\S]*?(<\/Title>)/i, `$1<![CDATA[${title}]]>$2`);
      }
      const bpm = Math.max(30, Math.min(260, Math.round(Number(score.bpm) || 100)));
      if (/<Type>\s*Tempo\s*<\/Type>[\s\S]*?<Value>[\s\S]*?<\/Value>/i.test(xml)) {
        xml = xml.replace(/(<Type>\s*Tempo\s*<\/Type>[\s\S]*?<Value>)\s*[\d.]+(\s+\d+)?\s*(<\/Value>)/i, `$1${bpm}$2$3`);
      }
      const capo = Math.max(0, Math.min(12, Number(score.capo) || 0));
      if (/<Property\s+name="CapoFret">\s*<Fret>\d+<\/Fret>/i.test(xml)) {
        xml = xml.replace(/(<Property\s+name="CapoFret">\s*<Fret>)\d+(<\/Fret>)/i, `$1${capo}$2`);
      }
    }

    if (diff.notesChanged) {
      const tables = buildGpTables(score);
      const replaceBlock = (tag, inner) => {
        const re = new RegExp(`<${tag}>[\\s\\S]*?<\\/${tag}>`, 'i');
        if (re.test(xml)) {
          xml = xml.replace(re, `<${tag}>\n${inner}\n  </${tag}>`);
        }
      };
      replaceBlock('MasterBars', tables.masterBarsXml);
      replaceBlock('Bars', tables.barsXml);
      replaceBlock('Voices', tables.voicesXml);
      replaceBlock('Beats', tables.beatsXml);
      replaceBlock('Notes', tables.notesXml);
      replaceBlock('Rhythms', tables.rhythmsXml);
    }

    return xml;
  }

  async function buildGpBlob(score, opts = {}) {
    const preferOriginalFormat = opts.preferOriginalFormat !== false;
    const diff = detectScoreEditDiff(score);
    const origExt = String(score?._originalSourceExt || '').toLowerCase();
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

    if (preferOriginalFormat && diff.hasOriginal && origExt === 'gp' && score._originalGpifXml) {
      const zip = await ZipCtor.loadAsync(score._originalSourceBytes);
      const gpifEntry = zip.file('Content/score.gpif') || zip.file(/\.gpif$/i)[0];
      const entryPath = gpifEntry ? gpifEntry.name : 'Content/score.gpif';
      const patchedXml = patchOriginalGpifXml(score._originalGpifXml, score, diff);
      zip.file(entryPath, patchedXml);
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

  function mapDurToMxmlType(durBeats) {
    const d = Math.max(0.0625, Number(durBeats) || 1);
    if (d >= 3.5) return 'whole';
    if (d >= 1.75) return 'half';
    if (d >= 0.85) return 'quarter';
    if (d >= 0.42) return 'eighth';
    if (d >= 0.2) return '16th';
    return '32nd';
  }

  function buildMusicXmlString(score) {
    const title = escXml(score?.title || '流动谱面工作箱 曲谱');
    const bpm = Math.max(30, Math.min(260, Math.round(Number(score?.bpm) || 100)));
    const bpb = Math.max(1, Number(score?.beatsPerBar) || 4);
    const bu = Math.max(2, Number(score?.beatUnit) || 4);
    const capo = Math.max(0, Math.min(12, Number(score?.capo) || 0));
    const isDrum = isDrumScoreLike(score);
    const divisions = 24;
    const tuningLowToHigh = getScoreTuningLowToHigh(score);
    const staffLinesXml = tuningLowToHigh.map((m, idx) => {
      const p = midiToPitchParts(m);
      return `          <staff-tuning line="${idx + 1}"><tuning-step>${p.step}</tuning-step>${p.alter ? `<tuning-alter>${p.alter}</tuning-alter>` : ''}<tuning-octave>${p.octave}</tuning-octave></staff-tuning>`;
    }).join('\n');

    const measures = Array.isArray(score?.measures) && score.measures.length
      ? score.measures
      : [{ bar: 1, events: [{ beat: 0, dur: bpb, isRestEvent: true, notes: [] }] }];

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
        } else {
          lines.push(`        <clef><sign>TAB</sign><line>5</line></clef>`);
          lines.push(`        <staff-details>`);
          lines.push(`          <staff-lines>${tuningLowToHigh.length}</staff-lines>`);
          lines.push(staffLinesXml);
          if (capo > 0) lines.push(`          <capo>${capo}</capo>`);
          lines.push(`        </staff-details>`);
        }
        lines.push(`      </attributes>`);
        lines.push(`      <direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type><sound tempo="${bpm}"/></direction>`);
      }
      if (m.chord) {
        const rootMatch = String(m.chord).trim().match(/^([A-G])([#♯b♭]?)(.*)$/);
        if (rootMatch) {
          const alt = rootMatch[2] === '#' || rootMatch[2] === '♯' ? 1 : (rootMatch[2] === 'b' || rootMatch[2] === '♭' ? -1 : 0);
          lines.push(`      <harmony><root><root-step>${rootMatch[1]}</root-step>${alt ? `<root-alter>${alt}</root-alter>` : ''}</root><kind text="${escXml(rootMatch[3])}">major</kind></harmony>`);
        }
      }
      const evs = (Array.isArray(m.events) && m.events.length)
        ? [...m.events].sort((a, b) => (a.beat || 0) - (b.beat || 0))
        : [{ beat: 0, dur: bpb, isRestEvent: true, notes: [] }];

      for (const ev of evs) {
        const durDiv = Math.max(1, Math.round((Number(ev.dur) || 1) * divisions));
        const typeStr = mapDurToMxmlType(ev.dur || 1);
        const notes = (!ev.isRestEvent && Array.isArray(ev.notes)) ? ev.notes : [];
        if (!notes.length) {
          lines.push(`      <note><rest/><duration>${durDiv}</duration><voice>1</voice><type>${typeStr}</type></note>`);
          continue;
        }
        notes.forEach((n, nIdx) => {
          const midi = resolveNoteMidi(score, n);
          const p = midiToPitchParts(midi);
          const chordTag = nIdx > 0 ? '<chord/>' : '';
          const strVal = Math.max(1, Math.min(tuningLowToHigh.length, Number(n.str) || 1));
          const fretVal = Math.max(0, Math.min(24, Number(n.fret) || 0));
          const tieTag = n.isTiedDest ? '<tie type="stop"/>' : '';
          const lyricXml = (nIdx === 0 && ev.lyric) ? `<lyric number="1"><text>${escXml(ev.lyric)}</text></lyric>` : '';
          const techXml = isDrum
            ? ''
            : `<notations><technical><string>${strVal}</string><fret>${fretVal}</fret></technical></notations>`;
          const pitchXml = isDrum
            ? `<unpitched><display-step>${p.step}</display-step><display-octave>${Math.max(3, Math.min(5, p.octave))}</display-octave></unpitched>`
            : `<pitch><step>${p.step}</step>${p.alter ? `<alter>${p.alter}</alter>` : ''}<octave>${p.octave}</octave></pitch>`;
          lines.push(`      <note>${chordTag}${pitchXml}<duration>${durDiv}</duration>${tieTag}<voice>1</voice><type>${typeStr}</type>${techXml}${lyricXml}</note>`);
        });
      }
      lines.push(`    </measure>`);
      return lines.join('\n');
    }).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <work><work-title>${title}</work-title></work>
  <identification>
    <encoding><software>FlowScore Studio (流动谱面工作箱) v__OSF_APP_VERSION__ (MIT / SIL OFL 1.1)</software></encoding>
  </identification>
  <part-list>
    <score-part id="P1"><part-name>${isDrum ? 'Drums' : 'Guitar'}</part-name></score-part>
  </part-list>
  <part id="P1">
${measureBlocks}
  </part>
</score-partwise>
`;
  }

  function encodeVlq(val) {
    let v = Math.max(0, Math.floor(val));
    const bytes = [v & 0x7F];
    while ((v >>= 7) > 0) bytes.unshift((v & 0x7F) | 0x80);
    return bytes;
  }

  function buildMidiBytes(score) {
    const ppq = 480;
    const bpm = Math.max(30, Math.min(260, Math.round(Number(score?.bpm) || 100)));
    const usPerBeat = Math.round(60000000 / bpm);
    const bpb = Math.max(1, Number(score?.beatsPerBar) || 4);
    const bu = Math.max(2, Number(score?.beatUnit) || 4);
    const buPow = Math.max(0, Math.round(Math.log2(bu)));
    const isDrum = isDrumScoreLike(score);
    const ch = isDrum ? 9 : 0;

    const midiEvents = [];
    midiEvents.push({
      tick: 0,
      order: 0,
      data: [0xFF, 0x51, 0x03, (usPerBeat >> 16) & 0xFF, (usPerBeat >> 8) & 0xFF, usPerBeat & 0xFF]
    });
    midiEvents.push({
      tick: 0,
      order: 1,
      data: [0xFF, 0x58, 0x04, bpb & 0xFF, buPow & 0xFF, 24, 8]
    });
    if (!isDrum) {
      midiEvents.push({ tick: 0, order: 2, data: [0xC0 | ch, 25] });
    }

    let barStartTick = 0;
    const measures = Array.isArray(score?.measures) ? score.measures : [];
    for (const m of measures) {
      const mBeats = Number(m.effectiveBeats) > 0 ? Number(m.effectiveBeats) : (bpb * (4 / bu));
      const evs = Array.isArray(m.events) ? m.events : [];
      for (const ev of evs) {
        if (ev.isRestEvent || !Array.isArray(ev.notes)) continue;
        const onTick = barStartTick + Math.max(0, Math.round((Number(ev.beat) || 0) * ppq));
        const durTicks = Math.max(60, Math.round((Number(ev.dur) || 0.5) * ppq * 0.92));
        for (const n of ev.notes) {
          if (n.isTiedDest) continue;
          const noteNum = Math.max(21, Math.min(108, resolveNoteMidi(score, n)));
          const vel = n.ghost ? 58 : (n.isDead ? 45 : 96);
          const noteCh = n.drumRole ? 9 : ch;
          midiEvents.push({ tick: onTick, order: 4, data: [0x90 | noteCh, noteNum, vel] });
          midiEvents.push({ tick: onTick + durTicks, order: 3, data: [0x80 | noteCh, noteNum, 0] });
        }
      }
      barStartTick += Math.max(ppq, Math.round(mBeats * ppq));
    }

    midiEvents.sort((a, b) => (a.tick - b.tick) || (a.order - b.order));
    const trackBytes = [];
    let prevTick = 0;
    for (const ev of midiEvents) {
      const delta = Math.max(0, ev.tick - prevTick);
      prevTick = ev.tick;
      trackBytes.push(...encodeVlq(delta), ...ev.data);
    }
    trackBytes.push(0x00, 0xFF, 0x2F, 0x00);

    const totalLen = 14 + 8 + trackBytes.length;
    const out = new Uint8Array(totalLen);
    const dv = new DataView(out.buffer);
    out.set([0x4D, 0x54, 0x68, 0x64], 0);
    dv.setUint32(4, 6, false);
    dv.setUint16(8, 0, false);
    dv.setUint16(10, 1, false);
    dv.setUint16(12, ppq, false);
    out.set([0x4D, 0x54, 0x72, 0x6B], 14);
    dv.setUint32(18, trackBytes.length, false);
    out.set(trackBytes, 22);
    return out;
  }

  function canExportSymbolicScore(score) {
    if (!score) return false;
    return !score.matteOnly;
  }

  function getGpCompatSummary(score) {
    if (!score) return '无曲谱';
    const diff = detectScoreEditDiff(score);
    const origExt = String(score._originalSourceExt || '').toLowerCase();
    if (diff.hasOriginal && ['gp', 'gp5', 'gp4', 'gp3', 'gpx'].includes(origExt)) {
      if (!diff.metaChanged && !diff.notesChanged) {
        return `原 ${origExt.toUpperCase()} 文件无损保留（零改动直出）`;
      }
      if (origExt === 'gp' && !diff.notesChanged) {
        return '原 GP 工程壳无损微调（仅更新曲名/BPM/变调夹，保留原版样式与全部音轨）';
      }
      if (origExt === 'gp') {
        return '原 GP 工程壳兼容导出（保留样式表与资源，同步已修改小节）';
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
