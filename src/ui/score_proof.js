// Imported scores keep their original events and voice ids. Only the selected bar is copied for undo.
const ScoreProof = (() => {
  function mount(host, score, saves, back) {
    const root = document.createElement('section');
    root.className = 'desk writer proof';
    const raw = !!score.matteOnly;
    const original = !!score.pageDataUrls?.length;
    const start = locateMeasureAtTotalBeats(score, Math.max(0,state.currentTimeSec)/getSecPerBeat(score));
    let bar = start.barIdx, beat = start.beatInBar, geometry, single = false;
    let playingHere = false, lastSave = Promise.resolve();
    const undo = [], redo = [];
    const measure = () => score.measures[bar];
    const timeAt = () => (getMeasureStartBeat(score,bar)+beat)*getSecPerBeat(score);
    const find = selector => root.querySelector(selector);
    host.append(root);
    root.innerHTML = `<header class="desk-line"><button data-back>乐谱库</button>
      <div class="writer-heading"><h1></h1><output aria-live="polite"></output></div>
      <button data-sync class="desk-main">剪辑对轨</button></header>
      <div class="proof-tools"><label><input type="number" data-tempo aria-label="乐谱速度" min="30" max="240" step="any" inputmode="decimal"> BPM</label>
        <select aria-label="演奏轨道" data-track hidden></select>
        <button data-stage>${raw?'底图设计':'谱面演示'}</button><button data-game>3D 跟弹</button></div>
      <div class="writer-paper">
        <div class="desk-line"><button data-prev aria-label="上一小节">‹</button><select aria-label="选择小节" data-bar></select><button data-next aria-label="下一小节">›</button>
          ${original && !raw?'<button data-compare aria-pressed="false">对照原图</button>':''}</div>
        ${original?`<div class="proof-original" ${raw?'':'hidden'}><img alt="原谱选区"></div>`:''}
        ${raw?'':`<svg class="writer-preview" role="img" aria-label="当前小节谱面"></svg><div class="proof-beats" role="group" aria-label="选择拍位"></div>`}
      </div>
      ${raw?`<section class="proof-raw"><p role="status"></p><button class="desk-main" data-recognize></button><button data-calibrate>校准小节线</button></section>`:
      `<section class="proof-notes"><div class="desk-line"><strong></strong><button data-add-note>添加音符</button></div>
        <p class="proof-remarks" hidden></p><div class="proof-chord" role="group" aria-label="编辑同拍音符"></div></section>
       <div class="writer-bottom desk-line"><button data-undo>撤销</button><button data-redo>重做</button>
        <button data-hear>本小节</button><button data-start aria-label="回到开头">回到开头</button><button data-play class="desk-main">播放</button></div>`}`;
    const preview = find('.writer-preview');
    const tracks = find('[data-track]');
    const barSelect = find('[data-bar]');
    const tempo = find('[data-tempo]');
    const status = find('output');
    const rawStatus = find('[role=status]');
    const image = find('img');
    const compare = find('[data-compare]');
    if (!raw && score.tracks?.length > 1) {
      tracks.hidden = false;
      tracks.add(new Option('全部轨道',''));
      for (const track of score.tracks) tracks.add(new Option(track.name || `轨道 ${track.id}`,track.id));
      tracks.value = score.activeTrackId ?? '';
      tracks.onchange = () => {
        stop();
        score.activeTrackId = tracks.value || null;
        state.voiceDisplayMode = !score.activeTrackId && score.voiceSplit?.enabled ? score.voiceSplit.layout || 'dual_row' : 'merged';
        syncScoreActiveVoiceEvents(score);
        refreshAllScoreChordsAndDiagrams(score);
        draw();
        save();
      };
    }
    function syncMeta() {
      find('h1').textContent = score.title;
      if (document.activeElement !== tempo) tempo.value = score.bpm;
      const meter = `${score.beatsPerBar}/${score.beatUnit}`;
      const source = raw ? '原图' : original ? '识别谱 · 请校对' : score.isPublicDemo ? '示范谱' : '编辑乐谱';
      status.textContent = saves.get(score) === false ? '仅本页保留，请导出' : `${source} · ${meter}${saves.get(score)?' · 已保存':''}`;
      if (raw) {
        const {notes, missing} = rasterScanPlan(score);
        const hint = !notes ? '当前是透明底图。识别音符后就能改谱、试听和跟弹。'
          : missing.length ? `已保留校对过的音符，还有 ${missing.length} 页待识别。` : '已保留校对过的音符，可直接恢复。';
        rawStatus.textContent = score.recognitionError || hint;
        find('[data-recognize]').textContent = !missing.length ? '恢复已编辑的乐谱'
          : score.recognitionError ? '重新识别' : notes ? '识别新增谱页 · Beta' : '识别音符 · Beta';
      }
    }
    function keepDemo() {
      if (!score.isPublicDemo) return;
      delete score.isPublicDemo;
      delete state.demoDraft;
      score.id = state.activeScoreId = `score_${osfRandomId()}`;
      state.cachedVault.unshift(score);
      renderVaultBar();
    }
    function save() {
      keepDemo();
      score.savedAt = Date.now();
      status.textContent = '保存中…';
      lastSave = lastSave.then(async () => {
        saves.set(score,await persistScoreToBrowserCache(score));
        if (root.isConnected) syncMeta();
      });
    }
    function stop() {
      if (state.isPlaying) stopPlayback();
    }
    function seek(i,t=0) {
      stop();
      bar = i;
      beat = t;
      state.currentTimeSec = timeAt();
      draw();
    }
    function snapshot() { return {bar,beat,data:structuredClone(measure())}; }
    function restore(from,to) {
      stop();
      const item = from.pop();
      if (!item) return;
      bar = item.bar;
      beat = item.beat;
      to.push(snapshot());
      score.measures[bar] = item.data;
      syncScoreActiveVoiceEvents(score);
      delete score._cachedPlayedTonicPc;
      refreshAllScoreChordsAndDiagrams(score);
      seek(bar,beat);
      save();
    }
    // Resolve the original streams even when the visible staff is a merged projection.
    function sources() {
      const m = measure();
      if (m.voiceStreams?.length) return m.voiceStreams.map((events,i)=>{
        const n = events.find(e=>e.notes?.length)?.notes[0];
        const tag = n?.voiceIdx ?? m.voiceTags?.[i] ?? i;
        const track = score.tracks?.find(t=>t.id===n?.trackId) || score.tracks?.[Math.floor(tag/4)];
        return {events,track,label:`${track?.name||''} 声部 ${tag%4+1}`};
      }).filter(row=>score.activeTrackId==null || String(row.track?.id)===String(score.activeTrackId));
      if (m.rhEvents || m.lhEvents) return [{events:m.rhEvents,label:'右手'},{events:m.lhEvents,label:'左手'}].filter(row=>row.events);
      return [{events:m.events,label:''}];
    }
    function noteKind(row,n) {
      if (n?.drumRole || row.track?.drums || isDrumTrack(score)) return 'drum';
      if (n?.jianpuNum || score.notationKind==='jianpu' || score.notationKind==='jianpu_grand') return 'jianpu';
      if (row.track?.instrument==='piano' || score.notationKind==='staff5_only' || (n && !n.str)) return 'staff';
      return 'tab';
    }
    function noteName(row,n) {
      if (!n) return '休止';
      const kind = noteKind(row,n);
      if (kind==='drum') return ({kick:'底鼓',snare:'军鼓',crash:'吊镲',ride:'叮叮镲',hihat:'踩镲',hihat_open:'开镲',tom1:'高嗵',tom2:'中嗵',tom3:'低嗵'})[n.drumRole] || n.drumRole;
      if (kind==='tab') return `${n.str}弦 ${n.isDead || n.isPluckX?'×':n.fret+'品'}`;
      if (n.jianpuNum) return `${n.accidental===1?'♯':n.accidental===-1?'♭':''}${n.jianpuNum}`;
      return `${NOTE_NAMES_12[n.midi%12]}${Math.floor(n.midi/12)-1}`;
    }
    function edit(row,event,note) {
      stop();
      state.currentTimeSec = timeAt();
      const next = row.events.find(e=>e.beat>beat+.001);
      const remaining = (next?.beat ?? getMeasureEffectiveBeats(measure(),score))-beat;
      const draft = event || {beat,dur:Math.min(remaining,score.eventTimeUnit==='quarter'?4/score.beatUnit:1),notes:[]};
      const opened = openDirectNoteEditor({kind:noteKind(row,note),mIdx:bar,event:draft,note,draftSource:row.events,
        beforeEdit() {keepDemo();undo.push(snapshot());if (undo.length>40) undo.shift();redo.length=0;},
        afterEdit() {draw();save();}
      });
      if (!opened) showToast('请选择包含音符的声部');
    }
    function drawNotes() {
      const rows = sources();
      const buttons = [];
      const current = row => row.events.find(e=>Math.abs(e.beat-beat)<.001);
      for (const row of rows) {
        const event = current(row);
        if (!event) continue;
        for (const n of event.notes?.length ? event.notes : [null]) {
          const button = flowButton('',()=>edit(row,event,n));
          const title = document.createElement('strong');
          title.textContent = noteName(row,n);
          const info = document.createElement('small');
          info.textContent = (rows.length>1?row.label+' · ':'')+`${+Number(n?.noteDur||event.dur).toFixed(3)} 拍`;
          button.append(title,info);
          buttons.push(button);
        }
      }
      const remarks = find('.proof-remarks');
      const labels = new Set(rows.flatMap(r=>r.events.map(e=>e.remark).filter(Boolean)));
      if (score.letRing) labels.add('自然延音');
      remarks.textContent = [...labels].join(' · ');
      remarks.hidden = !remarks.textContent;
      const group = find('.proof-chord');
      group.replaceChildren(...buttons);
      if (!buttons.length) group.textContent = rows.length?'此处可添加音符':'此小节没有该轨的声部，请切换轨道';
      find('.proof-notes strong').textContent = `第 ${+(beat+1).toFixed(3)} 拍 · 点音符修改`;
      const add = find('[data-add-note]');
      add.disabled = !rows.length;
      add.onclick = () => {
        const row = rows.find(r=>current(r)) || rows[0];
        edit(row,current(row),null);
      };
      find('[data-undo]').disabled = !undo.length;
      find('[data-redo]').disabled = !redo.length;
    }
    function drawOriginal() {
      if (!image || image.parentElement.hidden) return;
      const box = measure().origBox || {};
      const url = score.pageDataUrls[box.pageIdx || 0];
      if (image.getAttribute('src') !== url) image.src = url;
      const x=box.x0||0, y=box.sysY0||0, w=(box.x1||1)-x, h=(box.sysY1||1)-y;
      const img = loadedPageImagesMap.get(score.id)?.[box.pageIdx||0];
      const aspect = img ? img.naturalWidth/img.naturalHeight : 1;
      image.parentElement.style.aspectRatio = `${w*aspect}/${h}`;
      image.style.width = `${100/w}%`;
      image.style.transform = `translate(${-x*100}%,${-y*100}%)`;
    }
    function draw() {
      barSelect.value = bar;
      find('[data-prev]').disabled = bar===0;
      find('[data-next]').disabled = bar===score.measures.length-1;
      drawOriginal();
      if (raw) return;
      const m=measure();
      const display = isDrumTrack(score) ? 'standard' : score.displayMode || (['jianpu','jianpu_grand'].includes(score.notationKind)?'jianpu':score.notationKind==='staff5_only'?'standard':'both');
      geometry = ScoreWriter.engravePreview(preview,score,m,display,beat,Math.max(386, m.events.length*34+62));
      const points = new Set(m.events.map(e=>e.beat));
      const step = score.eventTimeUnit==='quarter'?4/score.beatUnit:1;
      for(let t=0;t<getMeasureEffectiveBeats(m,score);t+=step) points.add(t);
      const times = [...points].sort((a,b)=>a-b);
      const buttons = times.map(t=>{
        const button = flowButton(String(+(t+1).toFixed(3)),()=>seek(bar,t));
        button.setAttribute('aria-label',`第 ${button.textContent} 拍`);
        button.setAttribute('aria-pressed',String(Math.abs(t-beat)<.001));
        return button;
      });
      find('.proof-beats').replaceChildren(...buttons);
      preview.onclick = event => {
        const p = new DOMPoint(event.clientX,event.clientY).matrixTransform(preview.getScreenCTM().inverse());
        const target = (p.x-geometry.measureStart)/geometry.stepWidth;
        seek(bar,times.reduce((a,b)=>Math.abs(a-target)<Math.abs(b-target)?a:b));
      };
      drawNotes();
    }
    function move(sec) {
      if (raw) return;
      const pos = locateMeasureAtTotalBeats(score,Math.max(0,sec)/getSecPerBeat(score));
      if (pos.barIdx !== bar) {
        bar = pos.barIdx;
        beat = 0;
        draw();
      }
      geometry.cursor.setAttribute('x',geometry.measureStart+geometry.stepWidth*pos.beatInBar-1);
    }
    barSelect.replaceChildren(...score.measures.map((_,i)=>new Option(`第 ${i+1} / ${score.measures.length} ${raw?'段':'小节'}`,i)));
    find('[data-back]').onclick = async()=>{stop();await lastSave;if (root.isConnected) back();};
    find('[data-sync]').onclick = ()=>WorkbenchShell.goStep('sync');
    find('[data-stage]').onclick = ()=>WorkbenchShell.goStep('stage');
    find('[data-game]').onclick = ()=>StageDirectEditor.enterGame(score);
    find('[data-prev]').onclick = ()=>seek(bar-1);
    find('[data-next]').onclick = ()=>seek(bar+1);
    barSelect.onchange = ()=>seek(+barSelect.value);
    tempo.onchange = ()=>{
      if (!tempo.value || !tempo.checkValidity()) {tempo.value=score.bpm;return showToast('请输入 30 到 240 之间的速度');}
      stop();keepDemo();
      score.confirmMeta ||= {};
      score.confirmMeta.bpmSource='manual';
      applyUnifiedScoreBpm(+tempo.value);
      state.currentTimeSec = timeAt();
      syncMeta();
    };
    if (raw) {
      find('[data-calibrate]').onclick = ()=>WorkbenchShell.goStep('confirm',{tool:'barlines'});
      find('[data-recognize]').onclick = ()=>ScoreDesk.recognize(score,'write');
    } else {
      if (compare) compare.onclick = ()=>{
        image.parentElement.hidden = !image.parentElement.hidden;
        compare.setAttribute('aria-pressed',String(!image.parentElement.hidden));
        drawOriginal();
      };
      find('[data-undo]').onclick = ()=>restore(undo,redo);
      find('[data-redo]').onclick = ()=>restore(redo,undo);
      find('[data-start]').onclick = ()=>seek(0);
      find('[data-hear]').onclick = ()=>{
        if (state.isPlaying) return stop();
        single=true;
        startPlayback({previewBar:bar});
      };
      find('[data-play]').onclick = ()=>{
        if (state.isPlaying) return stop();
        single=false;
        startPlayback({previewScore:true});
      };
    }
    beat = measure().events.reduce((t,e)=>e.beat<=beat?e.beat:t,0);
    syncMeta();
    draw();
    return {score,syncMeta,move,destroy:stop,rewind:()=>seek(0), playback(playing){
      if (raw || playingHere===playing) return;
      playingHere=playing;
      find('[data-play]').textContent = playing && !single?'暂停':'播放';
      find('[data-hear]').textContent = playing && single?'停止':'本小节';
      find(single?'[data-play]':'[data-hear]').disabled = playing;
      if (!playing && geometry) {
        if (!single) {
          const pos=locateMeasureAtTotalBeats(score,Math.max(0,state.currentTimeSec)/getSecPerBeat(score));
          bar=pos.barIdx;
          beat=measure().events.reduce((t,e)=>e.beat<=pos.beatInBar?e.beat:t,0);
        }
        draw();
      }
    }};
  }
  return {mount};
})();
