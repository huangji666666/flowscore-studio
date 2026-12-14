let localPdfPromise;
function loadOfflinePdf() {
 if (!localPdfPromise) localPdfPromise=(async()=>{
  const moduleUrl=i=>URL.createObjectURL(new Blob([Uint8Array.from(atob(document.getElementById(`osf-pdf-${i}`).textContent),c=>c.charCodeAt(0))],{type:'text/javascript'}));
  const url=moduleUrl(0);
  try {const lib=await import(url); lib.GlobalWorkerOptions.workerSrc=moduleUrl(1); return lib;} finally {URL.revokeObjectURL(url);}
 })().catch(error=>{localPdfPromise=null;throw error;});
 return localPdfPromise;
}
function gpDrumRole(midi){
 if ([35,36].includes(midi)) return 'kick';
 if ([37,38,39,40].includes(midi)) return 'snare';
 if ([42,44].includes(midi)) return 'hihat';
 if (midi===46) return 'hihat_open';
 if (midi===55) return 'splash';
 if (midi===52) return 'china';
 if ([49,57].includes(midi)) return 'crash';
 if ([51,53,59].includes(midi)) return 'ride';
 if ([41,43].includes(midi))return 'tom3';
 if ([45,47].includes(midi))return 'tom2';
 if ([48,50].includes(midi))return 'tom1';
 return 'percussion';
}
function harmonicOffset(n,tech=n.tech){
 if(tech!=='harmonic')return 0;
 const fret=Number(n.harmonicFret);
 if(!(fret>0))return 12;
 const node=1-2**(-fret/12);
 let best=2,error=Infinity;
 for(let partial=2;partial<=16;partial++){
  const distance=Math.abs(Math.max(1,Math.round(node*partial))/partial-node);
  if(distance<error-.001){error=distance;best=partial;}
 }
 return Math.round(12*Math.log2(best))-(n.harmonicType==='Natural'?n.fret:0);
}
async function clearStudioStaticCache(){
 try {
  if(typeof window==='undefined'||!('caches' in window)||!window.caches)return;
  const prefix='openscoreflow:'+new URL('./',location.href).href+':';
  await Promise.all((await window.caches.keys()).filter(key=>key.startsWith(prefix)).map(key=>window.caches.delete(key)));
 } catch (_) {}
}
try {
 if(typeof location!=='undefined'&&/^https?:$/.test(location.protocol)&&typeof navigator!=='undefined'&&'serviceWorker' in navigator&&navigator.serviceWorker){
  const manifest=document.createElement('link');manifest.rel='manifest';manifest.href='./manifest.webmanifest';document.head.append(manifest);
  const hadSwController = Boolean(navigator.serviceWorker.controller);
  const showSwUpdateBanner=()=>{
   const b=document.getElementById('topUpdateStatusBanner');
   const t=document.getElementById('topUpdateBannerText');
   if(t&&!t.dataset.hasRemoteVer) t.textContent='检测到新版离线缓存已就绪，点击「立即更新」刷新生效';
   if(b){b.classList.remove('hidden');b.classList.add('flex');}
  };
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
   if(!hadSwController) return;
   window.__osfSwControllerUpdated = true;
   showSwUpdateBanner();
  });
  navigator.serviceWorker.register('./sw.js').then((reg)=>{
   if(reg.waiting&&navigator.serviceWorker.controller) showSwUpdateBanner();
   reg.addEventListener('updatefound',()=>{
    const nw=reg.installing;
    if(!nw) return;
    nw.addEventListener('statechange',()=>{
     if(nw.state==='installed'&&navigator.serviceWorker.controller) showSwUpdateBanner();
    });
   });
  }).catch(()=>{});
 }
} catch (_) {}

function openDirectNoteEditor(hit){
 const score=getActiveScore(), m=score.measures[hit.mIdx], dialog=document.getElementById('noteEditor');
 let ev=hit.event.sourceEvent||hit.event,n=hit.note;
 let kind=n?.drumRole?'drum':hit.kind;
 const streams=m.voiceStreams||[];
 const groups=[m.vocalEvents,m.rhEvents,m.lhEvents,...streams,m.events].filter(Boolean);
 let source=groups.find(list=>list.includes(ev));
 if(hit.draftSource)source=hit.draftSource;
 if(!source && n){source=groups.find(list=>list.some(e=>e.notes?.includes(n)));ev=source?.find(e=>e.notes?.includes(n));}
 if(!ev||!source) return false;
 if(streams.length && !streams.includes(source) && source===m.events){
  const stream=streams[n?.sourceStream??0];
  const original=stream?.find(e=>Math.abs(e.beat-ev.beat)<.012);
  if(!original) return false;
  const index=n?.sourceIndex ?? original.notes.findIndex(a=>n&&a.str===n.str&&a.fret===n.fret);
  if(n&&!original.notes[index])return false;
  ev=original;n=n?ev.notes[index]:null;source=stream;
 }
 stopPlayback();
 const form=dialog.querySelector('form'), f=form.elements;
 const si=streams.indexOf(source),tag=si>=0?(m.voiceTags?.[si]??si):0;
 const track=score.tracks?.find(t=>String(t.id)===String(n?.trackId??score.activeTrackId??score.tracks?.[Math.floor(tag/4)]?.id));
 if(track?.drums)kind='drum';
 const tuning=track?.tuning?.length?track.tuning:getTuningMidiArray(score),key=resolveScoreJianpuKeyInfo(score);
 const pitched=track?.instrument ? track.instrument==='piano' : ['jianpu','jianpu_grand','staff5_only'].includes(score.notationKind)||source===m.vocalEvents;
 const cap=track?.capo??score.capo??0;
 const written=n?(pitched&&Number.isFinite(n.midi)?n.midi:getWrittenNoteMidiForNotation(n,score,tuning,key.useCapoMidi)):60;
 const degree=midiToJianpuDegree(written,key.tonicPc);
 dialog.querySelector('h2').textContent=`${track?.name?track.name+' · ':''}第 ${m.bar} 小节 · ${source===m.vocalEvents?'人声':({staff:'五线谱',tab:tuning.length===4?'四线谱':'六线谱',jianpu:'简谱',drum:'鼓谱'})[kind]}`;
 dialog.querySelectorAll('[data-kinds]').forEach(el=>el.hidden=!el.dataset.kinds.split(' ').includes(kind));
 f.string.max=tuning.length;f.string.value=n?.str||hit.string||1; f.fret.value=n?.fret??0;
 f.degree.value=n?(n.jianpuNum??degree.num):0;f.octave.value=n?.octShift??degree.oct;f.accidental.value=n?.accidental??Number(degree.sharp);
 const names=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
 const nameOf=p=>names[p%12]+(Math.floor(p/12)-1);
 f.pitch.value=nameOf(n?written:hit.pitch??written);
 if(!n && hit.pitch!=null){const d=midiToJianpuDegree(hit.pitch,key.tonicPc);f.degree.value=d.num;f.octave.value=d.oct;f.accidental.value=Number(d.sharp);}
 f.drum.querySelector('[data-imported]')?.remove();
 if(n?.drumRole && n.midi!=null && !Array.from(f.drum.options).some(o=>+o.value===n.midi)){const o=new Option(n.drumName||n.drumRole,String(n.midi));o.dataset.imported='';f.drum.add(o);}
 f.drum.value=n?.midi || (n?.drumRole && n.fret) || 38;
 f.lengthBeats.value=n?.noteDur||ev.dur||1;f.tech.value=n?.tech||'';f.stroke.value=ev.tech?.startsWith('strum_')?ev.tech:'';
 const status=dialog.querySelector('[role=status]');status.textContent='';
 const field=()=>({tab:f.fret,staff:f.pitch,jianpu:f.degree,drum:f.drum})[kind];
 const parsePitch=()=>{const match=/^([A-G])([#b]?)(-?\d)$/i.exec(f.pitch.value.trim());return match?(+match[3]+1)*12+names.indexOf(match[1].toUpperCase())+({'#':1,b:-1,'':0})[match[2]]:NaN;};
 form.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();form.requestSubmit(form.querySelector('[value="save"]'));}};
 form.onclick=e=>{
  const delta=Number(e.target.dataset.shift);if(!delta)return;
  if(kind==='staff'){const p=parsePitch()+delta;if(p>=0&&p<=127) f.pitch.value=nameOf(p);}
  else {const input=kind==='tab'?f.string:f.octave;input.value=Math.min(+input.max,Math.max(+input.min,+input.value+delta));}
 };
 form.onsubmit=e=>{
  e.preventDefault();const action=e.submitter?.value||'save';if(action==='cancel'){dialog.close();return;}
  const rest=action==='delete'||(kind==='jianpu'&&+f.degree.value===0);
   const target={...(n||{}),tech:f.tech.value,noteDur:+f.lengthBeats.value,isDead:false,isPluckX:false};
  const requireInt=(el,min,max)=>el.value!==''&&Number.isInteger(+el.value)&&+el.value>=min&&+el.value<=max;
  if(!rest){
   if(!(target.noteDur>0&&target.noteDur<=128)){status.textContent='请输入有效时值（0 到 128 拍）';return;}
   if(kind==='tab'){
    if(!requireInt(f.fret,0,24)||!requireInt(f.string,1,tuning.length)){status.textContent='请检查弦号和品数（0 到 24）';return;}
    Object.assign(target,{str:+f.string.value,fret:+f.fret.value,midi:tuning[+f.string.value-1]+cap+(+f.fret.value)});
   } else if(kind==='drum') Object.assign(target,{midi:+f.drum.value,drumRole:gpDrumRole(+f.drum.value),step:({36:0,38:4,42:8,46:8,49:10,51:7,45:2,48:5})[+f.drum.value]??n?.step});
   else {
    if(kind==='jianpu'&&(!requireInt(f.degree,1,7)||!requireInt(f.octave,-4,4))){status.textContent='唱名为 1 到 7，八度点最多四个';return;}
    const pitch=kind==='jianpu'?60+(key.tonicPc>6?key.tonicPc-12:key.tonicPc)+[0,2,4,5,7,9,11][+f.degree.value-1]+12*(+f.octave.value)+(+f.accidental.value):parsePitch();
    if(!Number.isInteger(pitch)||pitch<0||pitch>127){status.textContent='请输入音名和八度，例如 C4 或 F#4';return;}
    const fingerPitch=pitch-(pitched||track?.instrument==='uke'?0:12)-(key.useCapoMidi?cap:0);
    const frets=tuning.map((open,i)=>({str:i+1,fret:fingerPitch-open})).filter(p=>p.fret>=0&&p.fret<=24);
    const pos=frets.find(p=>p.str===target.str)||frets[0];
    if(!pos&&!pitched){status.textContent='此音超出当前吉他弦品范围';return;}
    Object.assign(target,pos||{str:target.str||1,fret:0},{midi:pitched?pitch:fingerPitch+cap});
   }
   delete target.jianpuNum;delete target.octShift;delete target.accidental;
   if(kind==='jianpu')Object.assign(target,{jianpuNum:+f.degree.value,octShift:+f.octave.value,accidental:+f.accidental.value});
  }
  if(hit.draftSource && rest && !n){dialog.close();return;}
  if (score !== getActiveScore()) {dialog.close();return;}
  if (hit.beforeEdit) hit.beforeEdit();
  else pushUndoSnapshot();
  if(!ev.notes)ev.notes=[];
  if(hit.draftSource&&!source.includes(ev)){source.push(ev);source.sort((a,b)=>a.beat-b.beat);}
  if(!n && streams.includes(source)){
   const si=streams.indexOf(source),tag=m.voiceTags?.[si]??si;
   target.voiceIdx=tag;target.trackId=score.tracks?.[Math.floor(tag/4)]?.id;
  }
  if(rest){if(n)ev.notes.splice(ev.notes.indexOf(n),1);} else if(action==='add'||!n)ev.notes.push(target);else Object.assign(n,target);
  if(n&&kind!=='jianpu'&&!rest&&action!=='add'){delete n.jianpuNum;delete n.octShift;delete n.accidental;}
  ev.isRestEvent=ev.notes.length===0; ev.tech=f.stroke.value||ev.notes.find(x=>x.tech)?.tech||'';
  if(ev.staff5Pitches) ev.staff5Pitches=ev.notes.filter(x=>!x.isDead&&!x.drumRole).map(x=>({midi:pitched?x.midi:(tuning[x.str-1]||0)+x.fret}));
  if(ev.notes.some(x=>x.drumRole))ev.drumVoices=ev.notes.map(x=>x.drumRole).filter(Boolean);
  if(streams.includes(source)){m.mergedEvents=fusePolyphonicVoiceStreams(streams,m.effectiveBeats||score.beatsPerBar);syncScoreActiveVoiceEvents(score);}
  if(source===m.rhEvents||source===m.lhEvents){
   const notes=[...(m.rhEvents||[]),...(m.lhEvents||[])].filter(e=>e.beat===ev.beat).flatMap(e=>e.notes||[]);
   let timeline=m.events.find(e=>e.beat===ev.beat);if(!timeline){timeline={beat:ev.beat,dur:ev.dur};m.events.push(timeline);m.events.sort((a,b)=>a.beat-b.beat);} timeline.notes=notes;timeline.isRestEvent=!notes.length;
  }
  delete score._cachedPlayedTonicPc;
  refreshAllScoreChordsAndDiagrams(score);
  if (hit.afterEdit) hit.afterEdit();
  else persistScoreToBrowserCache(score);
  if(!rest) playGuitarNotes({...ev,isRestEvent:false,notes:[target]},score);
  dialog.close();syncTransportUI();
 };
 dialog.showModal();field().focus();field().select?.();return true;
}

const notationModes=['','standard','tab','both','jianpu','std_jianpu','tab_jianpu','all3'];
const layerBits={standard:1,tab:2,jianpu:4};
document.getElementById('gpBackingEnabled').onchange=e=>{const s=getActiveScore();if(s.backing){s.backing.muted=!e.target.checked;persistScoreToBrowserCache(s);syncBacking(s);}};
function syncBacking(s){
 const a=document.getElementById('gpBackingAudio');if(!s.backing||s.backing.muted||!state.isPlaying||state.currentTimeSec<0||!state.audioEnabled){a.pause();return;}
 if(a.readyState<1||state.currentTimeSec>=a.duration)return;
 if(Math.abs(a.currentTime-state.currentTimeSec)>.18)a.currentTime=state.currentTimeSec;
 a.playbackRate=state.speed||1;if(a.paused)a.play().catch(()=>{});
}
function syncNotationLayers(){
 const score=getActiveScore();
 const picker=document.getElementById('scoreTrack');
 if(picker.dataset.score!==score.id){
  picker.dataset.score=score.id;picker.replaceChildren(new Option('全部乐器',''));
  for(const t of score.tracks||[])picker.add(new Option(t.name||`轨道 ${picker.length}`,t.id));
  document.getElementById('scoreTrackField').hidden=picker.length<2;
 }
 picker.value=score.activeTrackId??'';
 for(const b of document.querySelectorAll('[data-layer]')){
  const drum=b.dataset.layer==='drums';
  b.disabled=drum && !(score.notationKind==='drum_5'||score.tracks?.some(t=>t.drums));
  b.setAttribute('aria-pressed',String(drum?(score.notationKind==='drum_5'||!!score.showDrums):!score.onlyDrums&&!!(notationModes.indexOf(state.staffMode)&layerBits[b.dataset.layer])));
 }
}
document.getElementById('scoreTrack').onchange=e=>{
 const s=getActiveScore();stopPlayback();s.activeTrackId=e.target.value||null;
 if (s.creationTemplate==='ensemble') {
  ScoreTracks.select(s,s.activeTrackId);
  refreshAllScoreChordsAndDiagrams(s);
 } else syncScoreActiveVoiceEvents(s);
 persistScoreToBrowserCache(s);resizeStage();syncTransportUI();
};

// Keep the same controls and listeners when changing between compact and desktop layouts.
const compactStage=matchMedia('(max-width: 820px), (max-height: 540px) and (max-width: 960px)');
for(const bar of document.querySelectorAll('.osf-region-topbar')){
 const tools=bar.querySelector('.osf-pill-scroller');if(!tools)continue;
 const details=document.createElement('details'),summary=document.createElement('summary');
 const video=!!bar.closest('#videoStudioArea') || !bar.closest('#stageViewportArea');
 summary.textContent=video?'剪辑设置':'谱面设置'; details.className='stage-options'; details.append(summary);tools.before(details);
 const arrange=()=>{details.open=false;details.hidden=!compactStage.matches;if(compactStage.matches)details.append(tools);else details.after(tools);};
 arrange();
 if (typeof compactStage.addEventListener === 'function') compactStage.addEventListener('change', arrange);
 else if (typeof compactStage.addListener === 'function') compactStage.addListener(arrange);
 document.addEventListener('pointerdown',e=>{if(details.open&&!details.contains(e.target))details.open=false;});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&details.open){details.open=false;summary.focus();}});
 tools.addEventListener('click',e=>{if(e.target.closest('button')&&details.open)details.open=false;});
}
document.querySelectorAll('[data-layer]').forEach(b=>b.addEventListener('click',()=>{
 const s=getActiveScore(),bit=layerBits[b.dataset.layer];
 if (s.creationTemplate==='ensemble') {
  const track=ScoreTracks.leadTrack(s);
  if (!bit || track.drums || (bit===2 && !track.tuning.length)) return;
  const mode=notationModes[notationModes.indexOf(track.displayMode)^bit];
  if (!mode) return;
  track.displayMode=mode;
  ScoreTracks.select(s,s.activeTrackId);
 } else if(!bit){if(s.notationKind==='drum_5'){state.staffMode='standard';}else if(!s.onlyDrums)s.showDrums=!s.showDrums;}
 else {const next=(s.onlyDrums?0:notationModes.indexOf(state.staffMode))^bit;if(!next&&!s.showDrums)return;s.onlyDrums=!next;if(next)state.staffMode=notationModes[next];}
 s.displayMode=state.staffMode; persistScoreToBrowserCache(s);syncNotationLayers();resizeStage();syncTransportUI();
}));
