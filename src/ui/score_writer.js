// One local edit replaces only its measure. The existing stage and exporters read those same events.
const ScoreWriter = (() => {
  const pitches = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  const drums = {36:'底鼓',38:'军鼓',42:'踩镲',46:'开镲',49:'吊镲',51:'叮叮镲',48:'高嗵',45:'低嗵'};
  const degrees = [0,2,4,5,7,9,11];
  const pitchName = midi => pitches[midi%12] + (Math.floor(midi/12)-1);
  const rest = (beat,dur) => ({beat,dur,isRestEvent:true,notes:[]});
  function engravePreview(preview,view,measure,display,beat,size) {
    const ctx = new ScoreSvgContext(preview,'writer');
    const palette = {...getPalette(),ink:'#181c24',inkSub:'#596274',staffLine:'#8896a9',bg:'#fff',accent:'#0071e3'};
    const stageMode = state.staffMode;
    let geom;
    try {
      state.staffMode = display;
      geom = drawStandardMeasureEngraving(ctx,view,measure,12,36,size-24,36,22,46,palette,beat,false,1,true);
    } finally { state.staffMode = stageMode; }
    const measureStart = 12+geom.clefPad;
    const stepWidth = geom.usableW/getMeasureEffectiveBeats(measure,view);
    const x = measureStart+stepWidth*beat;
    ctx.globalAlpha = .45;
    ctx.fillStyle = '#0071e3';
    ctx.fillRect(x-1,22,2,geom.sysBot-11);
    preview.setAttribute('viewBox',`0 0 ${size} ${geom.sysBot+30}`);
    preview.innerHTML = ctx.markup();
    const cursor = preview.lastElementChild;
    // Keep ledger lines, stacked notes and their stems inside the writing area.
    const bounds = preview.getBBox();
    const top = Math.min(0,bounds.y-6);
    const bottom = Math.max(geom.sysBot+30,bounds.y+bounds.height+6);
    if (top || bottom>geom.sysBot+30) preview.setAttribute('viewBox',`0 ${top} ${size} ${bottom-top}`);
    preview.classList.toggle('tall',bottom-top>150);
    preview.style.aspectRatio=`${size} / ${bottom-top}`;
    return {cursor,measureStart,stepWidth};
  }
  function mount(host,score,saves,back) {
    const ensemble = ScoreTracks.isWritten(score);
    const tracks = ensemble ? score.tracks : [];
    let index = Math.max(0,tracks.findIndex(t=>t.id===(score.activeTrackId || score.writerTrackId)));
    let kind, strings, tuning, display, input;
    function setTrack(i) {
      index=i;
      const track=tracks[i];
      kind=track?.instrument || score.creationTemplate;
      strings=['guitar','tab','uke','bass'].includes(kind);
      tuning=track?.tuning || getTuningMidiArray(score);
      display=track?.displayMode || score.displayMode || ({tab:'tab',uke:'tab',numbers:'jianpu',piano:'standard',drums:'standard'}[kind] || 'both');
      input=track?.input || (strings?'fret':kind==='drums'?'drums':display==='jianpu'?'numbers':'piano');
      if (track) score.writerTrackId=track.id;
    }
    setTrack(index);
    const start = locateMeasureAtTotalBeats(score, Math.max(0,state.currentTimeSec)/getSecPerBeat(score));
    let bar = start.barIdx, beat = start.beatInBar < start.measureBeats ? start.beatInBar : 0, denominator = score.beatUnit, octave = 4, chordMode = false;
    let serial = 0, lastSave = Promise.resolve();
    const undo = [], redo = [];
    const root = document.createElement('section');
    root.className = 'desk writer';
    host.append(root);
    root.innerHTML = `<header class="desk-line"><button data-back>乐谱库</button><h1></h1><button data-stage>谱面演示</button></header>
      <div class="desk-line writer-meta"><span></span><output aria-live="polite"></output></div>
      <div class="writer-track" hidden></div>
      <div class="writer-paper"><div class="desk-line"><button data-prev aria-label="上一小节">‹</button><select aria-label="选择小节" data-bar></select><button data-next aria-label="下一小节">›</button><button data-add>加小节</button></div>
      <svg class="writer-preview" role="img" aria-label="当前小节谱面"></svg><div class="writer-beats" role="group" aria-label="小节内容"></div></div>
      <div class="writer-controls"><div class="writer-tools"><label><span>时值</span><select aria-label="音符时值" data-dur>${[1,2,4,8,16,32].map(d=>`<option value="${d}">1/${d}</option>`).join('')}</select></label><button data-stack aria-pressed="false">叠音</button><button data-rest>休止</button><button data-forward>下一音</button></div>
      <div class="writer-keys"></div></div><div class="desk-line writer-bottom"><button data-undo>撤销</button><button data-redo>重做</button><button data-hear>本小节</button><button data-play>播放</button><button data-export>导出</button><button class="desk-main" data-sync>剪辑对轨</button></div>`;
    const find = selector => root.querySelector(selector);
    const showSave = saved => {
      saves.set(score, saved);
      find('output').textContent = saved === false ? '仅本页保留，请导出' : '已存到本机';
    };
    if (ensemble) {
      root.classList.add('writer-ensemble');
      const heading=document.createElement('div');
      heading.className='writer-heading';
      find('header').insertBefore(heading,find('[data-stage]'));
      heading.append(find('h1'),find('.writer-meta'));
    }
    if (saves.has(score)) showSave(saves.get(score));
    function syncMeta() {
      find('h1').textContent = score.title;
      find('.writer-meta span').textContent = `${ensemble?(tracks.length+' 轨'):score.staffKindLabel} · ${score.beatsPerBar}/${score.beatUnit} · ${score.bpm} BPM`;
    }
    syncMeta();
    find('[data-dur]').value = denominator;
    const barSelect = find('[data-bar]');
    const beats = find('.writer-beats');
    const keys = find('.writer-keys');
    const current = () => score.measures[bar];
    const events = () => ensemble ? current().voiceStreams[index] : current().events;
    const length = () => getMeasureEffectiveBeats(current(),score);
    const step = () => score.beatUnit/denominator;
    const position = () => {state.currentTimeSec = (getMeasureStartBeat(score,bar)+beat)*getSecPerBeat(score);};
    // Return to the closest onset when coming back from a moving preview.
    beat = events().reduce((last, event) => event.beat <= beat ? event.beat : last, 0);
    const active = () => events().find(e=>Math.abs(e.beat-beat)<1e-5);
    function save() {
      score.savedAt = Date.now();
      const id = ++serial;
      find('output').textContent = '保存中…';
      lastSave = lastSave.then(async()=>{
        if (id!==serial) return;
        const saved = await persistScoreToBrowserCache(score);
        if (id===serial) showSave(saved);
      });
    }
    function label(note) {
      if (strings) return `${note.str}弦 ${note.fret}品`;
      if (note.drumRole) return drums[note.midi] || note.drumRole;
      if (input==='numbers' && note.jianpuNum) return note.jianpuNum + (note.octShift>0?'↑'.repeat(note.octShift):'↓'.repeat(-note.octShift));
      return pitchName(note.midi);
    }
    const preview = find('.writer-preview');
    let cursor, measureStart, stepWidth;
    function engrave() {
      const size = Math.max(400, events().length*36+62);
      const track=tracks[index];
      const view=ensemble ? ScoreTracks.view(score,track) : score;
      const measure=ensemble ? {...current(),events:events(),projectedTrack:track.drums?'drums':'pitched',voiceStreams:null,chord:'',sourceMeasure:current()} : current();
      ({cursor,measureStart,stepWidth}=engravePreview(preview,view,measure,display,beat,size));
      preview.onclick = e => {
        const point = new DOMPoint(e.clientX,e.clientY).matrixTransform(preview.getScreenCTM().inverse());
        const slot = Math.round((point.x-measureStart)/stepWidth/step());
        seek(bar,Math.min(Math.max(0,slot),Math.ceil(length()/step())-1)*step());
      };
    }
    function draw(updateTime=true) {
      if (barSelect.options.length!==score.measures.length) {
        barSelect.replaceChildren(...score.measures.map((_,i)=>new Option(`第 ${i+1} / ${score.measures.length} 小节`,i)));
      }
      barSelect.value = bar;
      find('[data-prev]').disabled = bar===0;
      find('[data-next]').disabled = bar===score.measures.length-1;
      find('[data-undo]').disabled = !undo.length;
      find('[data-redo]').disabled = !redo.length;
      find('[data-stack]').setAttribute('aria-pressed',String(chordMode));
      const points = new Set(events().map(e=>e.beat));
      for (let i=0;i<length();i+=step()) points.add(i);
      points.add(beat);
      const buttons = [...points].sort((a,b)=>a-b).map(time=>{
        const event = events().find(e=>Math.abs(e.beat-time)<1e-5);
        const b = flowButton('',()=>seek(bar,time));
        b.setAttribute('aria-pressed',String(time===beat));
        const small = document.createElement('small');
        small.textContent = `第 ${+(time+1).toFixed(3)} 拍`;
        const notes = document.createElement('strong');
        notes.textContent = event?.notes?.length ? event.notes.map(label).join('\n') : event?.isRestEvent?'休止':'·';
        const dur = document.createElement('small');
        dur.textContent = event ? `${+event.dur.toFixed(3)} 拍` : '';
        b.append(small,notes,dur);
        return b;
      });
      beats.classList.toggle('six-slots', buttons.length===6);
      beats.replaceChildren(...buttons);
      engrave();
      const selected = beats.querySelector('[aria-pressed=true]');
      const selectedTop = selected.offsetTop;
      if (selectedTop < beats.scrollTop || selectedTop+selected.offsetHeight > beats.scrollTop+beats.clientHeight) beats.scrollTop = selectedTop;
      if (updateTime) position();
    }
    function stop() {
      if (state.isPlaying) stopPlayback();
      find('[data-hear]').textContent = '本小节';
    }
    function seek(index,time=0) {
      stop();
      bar = index;
      beat = time;
      draw();
    }
    function forward() {
      const next = beat + (active()?.notes.length ? active().dur : step());
      if (next<length()-1e-5) seek(bar,next);
      else if (bar+1<score.measures.length) seek(bar+1);
      else {draw();showToast('已到谱尾，可以继续加小节');}
    }
    function apply(change,revert=false,advance=false) {
      stop();
      if (index!==change.track) {
        setTrack(change.track);
        if (score.activeTrackId!=null) ScoreTracks.select(score,tracks[index].id);
        drawTrack();
        drawKeys();
      }
      if (change.append) {
        if (revert) score.measures.pop();
        else score.measures.push(change.append);
        score.measures[change.bar].isFinalBar = revert;
      } else {
        const measure = score.measures[change.bar];
        const updated = structuredClone(revert ? change.before : change.after);
        if (ensemble) {
          measure.voiceStreams[index]=updated;
          ScoreTracks.updateBar(score,measure);
        } else measure.events=updated;
        if (!measure.manualChord && !measure.chordFrets) {
          measure.chord = '';
          measure._smartDiagram = null;
        }
      }
      bar = change.bar + (change.append && !revert ? 1 : 0);
      beat = change.beat;
      delete score._cachedPlayedTonicPc;
      refreshAllScoreChordsAndDiagrams(score);
      save();
      if (advance) forward();
      else draw();
    }
    function commit(change,advance=false) {
      change.track=index;
      undo.push(change);
      if (undo.length>60) undo.shift();
      redo.length=0;
      apply(change,false,advance);
    }
    function enter(note) {
      const before = events();
      const ev = active();
      const dur = chordMode && note && ev?.notes.length ? ev.dur : step();
      const end = beat+dur;
      if (end>length()+1e-5) return showToast('本小节剩余拍数不足，请缩短时值');
      const after = [];
      for (const e of before) {
        if (e.beat+e.dur<=beat+1e-5 || e.beat>=end-1e-5) {after.push(e);continue;}
        if (e.notes?.length && e!==ev) return showToast('此处已有音符，请先选中它或缩短时值');
        if (e.beat<beat-1e-5) after.push(rest(e.beat,beat-e.beat));
        if (e.beat+e.dur>end+1e-5) after.push(rest(end,e.beat+e.dur-end));
      }
      const next = rest(beat,dur);
      if (note) {
        next.isRestEvent = false;
        if (chordMode && ev) next.notes = ev.notes.filter(n=>strings?n.str!==note.str:n.midi!==note.midi);
        if (ensemble) Object.assign(note,{trackId:tracks[index].id,voiceIdx:index*4});
        next.notes.push({...note,noteDur:dur});
        if (kind==='drums') next.drumVoices = next.notes.map(n=>n.drumRole);
        if (kind==='piano') next.staff5Pitches = next.notes.map(n=>({midi:n.midi}));
      }
      after.push(next);
      after.sort((a,b)=>a.beat-b.beat);
      commit({bar,beat,before:structuredClone(before),after}, !note || !chordMode);
      if (note) playGuitarNotes(next,score);
    }
    function drawTrack() {
      if (!ensemble) return;
      const box=find('.writer-track');
      box.hidden=false;
      const select=document.createElement('select');
      select.setAttribute('aria-label','写谱轨道');
      tracks.forEach((t,i)=>select.add(new Option(`${i+1} · ${t.name}`,i)));
      select.value=index;
      select.onchange=()=>{
        stop();
        setTrack(+select.value);
        if (score.activeTrackId!=null) ScoreTracks.select(score,tracks[index].id);
        drawTrack();
        drawKeys();
        draw();
        save();
      };
      box.replaceChildren(select,ScoreTracks.notationPicker(tracks[index],()=>{
        display=tracks[index].displayMode;
        ScoreTracks.select(score,score.activeTrackId);
        draw();
        save();
      }));
    }
    function drawKeys() {
      keys.replaceChildren();
      keys.classList.remove('writer-pads');
      find('.writer-tools > select')?.remove();
      const capo=tracks[index]?.capo ?? score.capo ?? 0;
      if (strings) {
        const strip = document.createElement('div');
        strip.className = 'writer-neck';
        const frets = document.createElement('select');
        frets.setAttribute('aria-label','指板品位范围');
        for (const offset of [0,5,10,15,20]) frets.add(new Option(`${offset}–${Math.min(24,offset+5)}品`,offset));
        function fretboard() {
          strip.replaceChildren();
          tuning.forEach((base,index)=>{
            const name = document.createElement('span');
            name.textContent = `${index+1}弦`;
            strip.append(name);
            for(let i=0;i<6;i++) {
              const fret = +frets.value+i;
              const b = flowButton(String(fret),()=>enter({str:index+1,fret,midi:base+fret+capo}));
              b.setAttribute('aria-label',`${index+1}弦${fret}品`);
              if (fret>24) b.disabled = true;
              strip.append(b);
            }
          });
        }
        frets.onchange = fretboard;
        fretboard();
        find('.writer-tools').append(frets);
        keys.append(strip);
      } else if (kind==='drums') {
        keys.classList.add('writer-pads');
        for(const [key,name] of Object.entries(drums)) keys.append(flowButton(name,()=>enter({midi:+key,drumRole:gpDrumRole(+key)})));
      } else {
        const method=document.createElement('select');
        method.setAttribute('aria-label','输入方式');
        method.add(new Option('音名键盘','piano'));
        method.add(new Option('简谱数字','numbers'));
        method.value=input;
        method.onchange=()=>{
          input=method.value;
          if (ensemble) tracks[index].input=input;
          drawKeys();draw();save();
        };
        const range = document.createElement('select');
        range.setAttribute('aria-label','八度');
        for(let i=1;i<8;i++) range.add(new Option(`第 ${i} 组 · C${i}`,i));
        range.value = octave;
        range.onchange = () => {octave=+range.value;drawKeys();};
        const group = document.createElement('div');
        group.className = input==='numbers'?'writer-digits':'writer-piano';
        const tones = input==='numbers'?degrees:pitches.map((_,i)=>i);
        tones.forEach((tone,i)=>{
          const midi = (octave+1)*12+tone;
          const b = flowButton(input==='numbers'?String(i+1):pitchName(midi),()=>enter(input==='numbers'?{midi,jianpuNum:i+1,octShift:octave-4}:{midi}));
          if (!degrees.includes(tone)) b.className='sharp';
          group.append(b);
        });
        keys.append(method,range,group);
      }
    }
    find('[data-back]').onclick = async () => {
      stop();
      await lastSave;
      if (root.isConnected) back();
    };
    find('[data-stage]').onclick = () => {stop();position();WorkbenchShell.goStep('stage');};
    find('[data-export]').onclick = () => WorkbenchShell.goStep('export');
    find('[data-prev]').onclick = () => seek(bar-1);
    find('[data-next]').onclick = () => seek(bar+1);
    barSelect.onchange = () => seek(+barSelect.value);
    find('[data-add]').onclick = () => {
      const n=score.measures.length;
      commit({bar:n-1,beat:0,append:ensemble?ScoreTracks.measure(tracks,n,score.beatsPerBar):{bar:n+1,row:Math.floor(n/4),effectiveBeats:score.beatsPerBar,isFinalBar:true,chord:'',events:[rest(0,score.beatsPerBar)]}});
    };
    find('[data-dur]').onchange = e => {stop();denominator=+e.target.value;draw();};
    find('[data-stack]').onclick = e => {
      chordMode = !chordMode;
      e.currentTarget.setAttribute('aria-pressed', String(chordMode));
    };
    find('[data-rest]').onclick = () => enter(null);
    find('[data-forward]').onclick = forward;
    find('[data-undo]').onclick = () => {const change=undo.pop();redo.push(change);apply(change,true);};
    find('[data-redo]').onclick = () => {const change=redo.pop();undo.push(change);apply(change);};
    find('[data-sync]').onclick = () => WorkbenchShell.goStep('sync');
    let single = false, playingHere = false;
    find('[data-play]').onclick = () => {
      if (state.isPlaying) return stop();
      single=false;
      startPlayback({previewScore:true});
    };
    find('[data-hear]').onclick = () => {
      if (state.isPlaying) {stop();return;}
      single=true;
      startPlayback({previewBar:bar});
    };
    root.addEventListener('keydown',event=>{
      if(event.target.tagName==='SELECT') return;
      if ((event.ctrlKey||event.metaKey) && event.key.toLowerCase()==='z') {
        event.preventDefault();event.stopPropagation();find(event.shiftKey?'[data-redo]':'[data-undo]').click();
      }
    });
    drawTrack();
    drawKeys();
    draw();
    return {
      score, syncMeta, destroy:stop, rewind:()=>seek(0),
      playback(playing) {
        if (playingHere === playing) return;
        playingHere = playing;
        find('[data-hear]').textContent = playing && single?'停止':'本小节';
        find('[data-play]').textContent = playing && !single?'暂停':'播放';
        find(single?'[data-play]':'[data-hear]').disabled = playing;
        if (!playing && !single) {
          const point = locateMeasureAtTotalBeats(score,Math.max(0,state.currentTimeSec)/getSecPerBeat(score));
          bar = point.barIdx;
          beat = events().reduce((t,e)=>e.beat<=point.beatInBar?e.beat:t,0);
          draw(false);
        } else if (!playing) cursor.setAttribute('x', measureStart+stepWidth*beat-1);
      },
      move(sec) {
        const point=locateMeasureAtTotalBeats(score, Math.max(0,sec)/getSecPerBeat(score));
        if (!single && bar!==point.barIdx) {
          bar=point.barIdx;
          beat=0;
          draw(false);
        }
        const t = point.beatInBar;
        cursor.setAttribute('x', measureStart+stepWidth*Math.min(length(),Math.max(0,t))-1);
      }
    };
  }
  return {mount,engravePreview};
})();
