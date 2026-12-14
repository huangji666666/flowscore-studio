// Each authored track owns one timeline per bar. Notation layers are views of it.
const ScoreTracks = (() => {
  const instruments = {
    guitar: {name:'吉他', tuningKey:'standard', displayMode:'both', program:25},
    uke: {name:'尤克里里', tuningKey:'ukulele', displayMode:'tab', program:24},
    bass: {name:'贝斯', tuningKey:'bass4', displayMode:'tab', program:33},
    piano: {name:'钢琴', displayMode:'standard', program:0},
    drums: {name:'架子鼓', displayMode:'standard', drums:true}
  };
  const isWritten = score => score?.creationTemplate === 'ensemble';
  function make(instrument, index, displayMode = instruments[instrument].displayMode) {
    const def = instruments[instrument];
    const tuning = def.tuningKey ? [...TUNING_PRESETS[def.tuningKey].midi] : [];
    return {id:String(index+1), instrument, name:def.name, tuning, tuningKey:def.tuningKey || (def.drums?'drum_kit':'standard'),
      drums:!!def.drums, program:def.program, capo:0, displayMode};
  }
  function options(track) {
    if (track.drums) return [['standard','五线鼓谱']];
    const choices = [['standard','五线谱']];
    if (track.tuning.length) choices.push(['tab',track.tuning.length===4?'四线谱':'六线谱']);
    choices.push(['jianpu','简谱']);
    return choices;
  }
  function notationPicker(track, changed, graphic) {
    const group = document.createElement('div');
    group.className = 'notation-picker';
    group.setAttribute('role','group');
    group.setAttribute('aria-label',`${track.name}记谱方式`);
    for (const [mode,label] of options(track)) {
      const b = document.createElement('button');
      b.type='button';
      b.dataset.notation=mode;
      if (graphic) b.innerHTML=graphic(mode,track);
      b.append(label);
      b.onclick = () => {
        const bits = notationModes.indexOf(track.displayMode) ^ layerBits[mode];
        if (!bits) return showToast('每轨至少保留一种记谱方式');
        track.displayMode=notationModes[bits];
        update();
        changed?.();
      };
      group.append(b);
    }
    function update() {
      const bits=notationModes.indexOf(track.displayMode);
      for(const b of group.children) b.setAttribute('aria-pressed',String(!!(bits & layerBits[b.dataset.notation])));
    }
    update();
    return group;
  }
  function properties(track) {
    const strings=track.tuning.length;
    return {instrument:track.instrument, tuningKey:track.tuningKey, customTuningMidi:strings?track.tuning:null,
      capo:track.capo, displayMode:track.displayMode, authority:strings?'tab6':'staff5', onlyDrums:track.drums,
      notationKind:track.drums?'drum_5':!strings?'staff5_only':track.instrument==='uke'?'ukulele_4':'coupled_5_6'};
  }
  function describe(score) {
    score.staffKindLabel=score.tracks.map(t=>t.name).join(' · ');
    if (score.tracks.length===1) {
      const t=score.tracks[0];
      const labels=options(t).filter(([mode])=>notationModes.indexOf(t.displayMode)&layerBits[mode]);
      score.staffKindLabel+=' · '+labels.map(([,label])=>label).join(' + ');
    }
  }
  function leadTrack(score) {
    return score.tracks.find(t=>t.id===score.activeTrackId) || score.tracks.find(t=>!t.drums) || score.tracks[0];
  }
  function retune(score,key,capo) {
    const track=leadTrack(score), preset=TUNING_PRESETS[key];
    if (!track.tuning.length || !preset || preset.isDrum || preset.midi.length!==track.tuning.length) {
      showToast('请选择与当前乐器弦数匹配的调弦');
      return false;
    }
    track.tuningKey=key;
    track.capo=capo;
    track.tuning=[...preset.midi];
    score.customTuningMidi=track.tuning;
    const index=score.tracks.indexOf(track);
    for (const m of score.measures) {
      for (const ev of m.voiceStreams[index]) {
        for (const n of ev.notes) n.midi=track.tuning[n.str-1]+n.fret+capo;
      }
      updateBar(score,m);
    }
    return true;
  }
  function select(score,id) {
    const track=score.tracks.find(t=>t.id===id);
    score.activeTrackId=track?.id ?? null;
    const lead=leadTrack(score);
    Object.assign(score, properties(lead));
    score.showDrums=track ? track.drums : score.tracks.some(t=>t.drums);
    delete score._cachedPlayedTonicPc;
    state.staffMode=score.displayMode;
    document.getElementById('capoSelect').value=String(score.capo);
    document.getElementById('tuningPresetSelect').value=score.tuningKey;
    syncScoreActiveVoiceEvents(score);
    describe(score);
  }
  function measure(tracks,index,beats) {
    const voiceStreams=tracks.map(()=>[{beat:0,dur:beats,isRestEvent:true,notes:[]}]);
    const mergedEvents=fusePolyphonicVoiceStreams(voiceStreams,beats);
    return {bar:index+1,row:Math.floor(index/4),effectiveBeats:beats,chord:'',isFinalBar:true,
      voiceStreams,voiceTags:tracks.map((_,i)=>i*4),mergedEvents,events:mergedEvents};
  }
  function updateBar(score,m) {
    m.mergedEvents=fusePolyphonicVoiceStreams(m.voiceStreams,m.effectiveBeats);
    const index=score.tracks.findIndex(t=>t.id===score.activeTrackId);
    m.events=index<0?m.mergedEvents:m.voiceStreams[index];
  }
  function view(score,track) {
    return {...score,...properties(track),activeTrackId:track.id,showDrums:track.drums};
  }
  function parts(score) {
    return score.tracks.map((track,i)=>{
      const measures=score.measures.map(m=>{
        const events=m.voiceStreams[i].map(e=>({...e,notes:e.notes.map(n=>({...n,voiceIdx:0}))}));
        return {...m,events,mergedEvents:null,voiceStreams:null,chord:i?'':m.chord};
      });
      return {...view(score,track),creationTemplate:track.instrument,tracks:[track],measures};
    });
  }
  return {instruments,isWritten,leadTrack,retune,make,notationPicker,properties,describe,select,measure,updateBar,view,parts};
})();
