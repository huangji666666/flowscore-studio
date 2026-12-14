function openRasterChoice(score) {
  const g = flowGroups.get('图谱处理方式') || flowGroup('图谱处理方式');
  g.innerHTML = `<section class="studio-subcard matte-settings"><strong></strong>
    <button data-mode="matte">高清底图</button><button data-mode="notes">识别音符</button>
    <button data-mode="both">原图与音符同步</button>
    <small>音符识别为实验室功能，弦品和节拍可能需要手动校正。</small><output role="status"></output></section>`;
  g.querySelector('strong').textContent = score.title;
  if(score.pageDataUrls.length>1){
    const group=flowButton('按页分组为新曲目',async()=>{
      try{
        const images=[];for(const [i,url] of score.pageDataUrls.entries()){
          const blob=await (await fetch(url)).blob();images.push(new File([blob],`第${i+1}页.png`,{type:blob.type}));
        }
        flowId('flowSheet').close();await openMultiImageRouterModal(images);
      }catch(e){setLiveImportBanner(false);showToast(e.message);}
    });g.firstElementChild.append(group);
  }
  for (const b of g.querySelectorAll('[data-mode]')) {
    b.setAttribute('aria-pressed', String(b.dataset.mode === (score.rasterView || (score.matteOnly?'matte':'notes'))));
    b.onclick = () => {
      for (const button of g.querySelectorAll('button')) button.disabled = true;
      switchRasterView(score,b.dataset.mode).then(() => {
        if (getActiveScore() === score) flowId('flowSheet').close();
      }).catch(e => {g.querySelector('output').textContent=e.message;showToast(e.message);})
        .finally(() => {setLiveImportBanner(false);for (const button of g.querySelectorAll('button')) button.disabled=false;});
    };
  }
  showFlowTools('图谱处理方式');
}

function hasScoreNotes(measures) {
  return measures?.some(m => m.events?.some(e => !e.isRestEvent && e.notes?.some(n =>
    !n.isRest && (n.drumRole || Number.isFinite(n.midi) || (n.str > 0 && (Number.isFinite(n.fret) || n.isDead || n.isPluckX))))));
}

function rasterScanPlan(score) {
  // Older projects sometimes kept edited events in the original-image view.
  const notes = score.noteMeasures || (hasScoreNotes(score.measures) ? score.measures : null);
  const covered = new Set((notes || []).map(m => m.origBox?.pageIdx ?? 0));
  const missing = score.pageDataUrls.map((_,i) => i).filter(i => !covered.has(i));
  return {notes, missing};
}

function markRecognizedScore(score, mode) {
  const modes = {tab_only:'tab',vocal_tab_pluck:'tab',vocal_tab_hybrid:'tab',ukulele_4:'tab',staff5_only:'standard',drum_5:'standard',jianpu:'jianpu',jianpu_grand:'jianpu'};
  score.displayMode ||= modes[score.notationKind] || 'both';
  score.matteOnly = false;
  score.rasterView = mode;
  score.compareEnabled = mode === 'both';
  score.betaAlgoActive = true;
  score.designSource = 'engraved';
  score.designOverlay = score.designCamera === 'standing' ? 'standing' : 'follow_stage';
  delete score.recognitionError;
}

// All entry points share one scan per score. Serialize it with file imports.
const rasterChanges = new WeakMap();
function switchRasterView(score, mode) {
  const pending = rasterChanges.get(score);
  if (pending?.mode === mode) return pending.task;
  const task = importQueue.then(async () => {
    if (getActiveScore() !== score) throw Error('已切换乐谱');
    try {
      await applyRasterView(score,mode);
    } catch (err) {
      if (getActiveScore() === score && score.matteOnly && mode !== 'matte') {
        score.recognitionError = err.message;
        window.WorkbenchShell?.refresh();
      }
      throw err;
    }
  }).finally(() => {
    if (rasterChanges.get(score)?.task === task) rasterChanges.delete(score);
  });
  rasterChanges.set(score,{mode,task});
  importQueue = task.catch(()=>{});
  return task;
}

async function recognizeActiveImage(score) {
  if (!score?.matteOnly || !score.pageDataUrls?.length || score !== getActiveScore()) return;
  try {
    await switchRasterView(score,'both');
    if (score === getActiveScore()) showToast(`已读入 ${score.measures.length} 小节，可逐音校对和试听`);
  } catch (err) {
    if (score === getActiveScore()) showToast(err.message);
  }
}

async function applyRasterView(score, mode) {
  stopPlayback();
  try {
  if (!score.matteOnly && mode==='matte') {
    score.noteMeasures = score.measures;
    score.measures = score.matteMeasures || score.measures.map(({bar,row,origBox,effectiveBeats,isFinalBar}) =>
      ({bar,row,origBox:{...origBox},effectiveBeats,isFinalBar,events:[]}));
    delete score.matteMeasures;
    score.matteOnly = true;
    score.rasterView = 'matte';
    score.compareEnabled = score.betaAlgoActive = false;
    score.designSource = getEffectivePageMatte(score,0)?.inkMode === 'white' ? 'raw_alpha_white' : 'raw_alpha_dark';
    score.designOverlay = 'orig_alpha';
    if (typeof ensureScoreMatteConfig === 'function') ensureScoreMatteConfig(score);
    if (typeof invalidateMatteCache === 'function') invalidateMatteCache(score.id);
    score.matteInitialized = true;
  } else if (score.matteOnly && mode!=='matte') {
    let {notes, missing} = rasterScanPlan(score);
    if (missing.length) {
      const pages=[];
      for (const i of missing) {
        const blob=await (await fetch(score.pageDataUrls[i])).blob();
        pages.push({file:new File([blob],`page-${i+1}.png`,{type:blob.type}),kind:'image'});
      }
      const scan=await importRasterScorePages(pages,false,null,true,score.pdfText||'');
      if (getActiveScore()!==score) throw Error('已切换项目，原谱仍保存在谱库');
      for(const m of scan.measures) m.origBox.pageIdx=missing[m.origBox.pageIdx];
      if (!notes) {
        if (score.confirmMeta?.bpmSource === 'manual') scan.bpm = score.bpm;
        if (score.editBpm === score.bpm) score.editBpm = scan.bpm;
        for(const key of ['bpm','beatsPerBar','beatUnit','keySharps','notationKind','tuningKey','capo','authority','staffKindLabel','headerTitleBox','bpmAutoAssigned','zones','beatVerifySummary','crossCheck','subtitle','displayMode']) score[key]=scan[key];
      }
      const firstScan=!notes;
      notes=[...(notes||[]),...scan.measures].sort((a,b)=>a.origBox.pageIdx-b.origBox.pageIdx);
      let prev='',row=-1;
      notes.forEach((m,i)=>{const key=`${m.origBox.pageIdx}/${m.row}`;if(key!==prev)row++;prev=key;m.row=row;m.bar=i+1;m.isFinalBar=i===notes.length-1;});
      score.debugPages ||= [];
      missing.forEach((p,i)=>{score.debugPages[p]=scan.debugPages[i];});
      if(firstScan) score._needsLyricScan=true;
    }
    if (notes !== score.measures) score.matteMeasures = score.measures;
    score.measures = notes;
    delete score.noteMeasures;
    markRecognizedScore(score, mode);
    refreshAllScoreChordsAndDiagrams(score);
  } else if (mode !== 'matte') {
    markRecognizedScore(score, mode);
  }
  state.renderSource = score.designSource;
  state.vidOverlayKind = score.designOverlay;
  await persistScoreToBrowserCache(score);
  if (getActiveScore() !== score) throw Error('已切换乐谱');
  await selectScoreById(score.id);
  if (getActiveScore() !== score) return;
  if(mode==='both') reviewMode='compare';
  if(score._needsLyricScan){delete score._needsLyricScan;await runDualGearTextAndLyricOcrOnScore(score,false);}
  if (getActiveScore() !== score) return;
  if (typeof window !== 'undefined' && window.WorkbenchShell?.refresh) {
    if (typeof window.WorkbenchShell.applyStagePreviewBackdrop === 'function') {
      const curBg = typeof window.WorkbenchShell.getStagePreviewBg === 'function'
        ? window.WorkbenchShell.getStagePreviewBg()
        : 'checker';
      window.WorkbenchShell.applyStagePreviewBackdrop(curBg || 'checker');
    }
    window.WorkbenchShell.refresh();
  }
  } finally {
    if (typeof setLiveImportBanner === 'function') setLiveImportBanner(false);
  }
}
