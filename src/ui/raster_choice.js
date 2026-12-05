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
      importQueue = importQueue.then(async () => {
        if (getActiveScore() !== score) return;
        await switchRasterView(score,b.dataset.mode);
        if (getActiveScore() === score) flowId('flowSheet').close();
      }).catch(e => {g.querySelector('output').textContent=e.message;showToast(e.message);})
        .finally(() => {setLiveImportBanner(false);for (const button of g.querySelectorAll('button')) button.disabled=false;});
    };
  }
  showFlowTools('图谱处理方式');
}

async function switchRasterView(score, mode) {
  stopPlayback();
  try {
  if (!score.matteOnly && mode==='matte') {
    score.noteMeasures = score.measures;
    score.measures = score.matteMeasures || score.measures.map(({bar,row,origBox,effectiveBeats,isFinalBar}) =>
      ({bar,row,origBox:{...origBox},effectiveBeats,isFinalBar,events:[]}));
    delete score.matteMeasures;
    score.matteOnly = true;
    if (typeof ensureScoreMatteConfig === 'function') ensureScoreMatteConfig(score);
    if (typeof invalidateMatteCache === 'function') invalidateMatteCache(score.id);
    score.matteInitialized = true;
  } else if (score.matteOnly && mode!=='matte') {
    let notes=score.noteMeasures;
    const covered = new Set((notes||[]).map(m=>m.origBox.pageIdx));
    const missing = score.pageDataUrls.map((_,i)=>i).filter(i=>!covered.has(i));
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
        for(const key of ['bpm','beatsPerBar','beatUnit','keySharps','notationKind','tuningKey','capo','authority','staffKindLabel','headerTitleBox','bpmAutoAssigned','zones','beatVerifySummary','crossCheck','subtitle']) score[key]=scan[key];
      }
      const firstScan=!notes;
      notes=[...(notes||[]),...scan.measures].sort((a,b)=>a.origBox.pageIdx-b.origBox.pageIdx);
      let prev='',row=-1;
      notes.forEach((m,i)=>{const key=`${m.origBox.pageIdx}/${m.row}`;if(key!==prev)row++;prev=key;m.row=row;m.bar=i+1;m.isFinalBar=i===notes.length-1;});
      missing.forEach((p,i)=>{score.debugPages[p]=scan.debugPages[i];});
      if(firstScan) score._needsLyricScan=true;
    }
    score.matteMeasures=score.measures;score.measures=notes;delete score.noteMeasures;
    score.matteOnly=false;
    refreshAllScoreChordsAndDiagrams(score);
  }
  score.rasterView=mode;
  score.compareEnabled=mode==='both';
  const useEngraved = mode === 'notes' || mode === 'both';
  score.betaAlgoActive = useEngraved;
  score.designSource = useEngraved ? 'engraved' : 'raw_alpha_dark';
  score.designOverlay = useEngraved ? 'ribbon' : 'orig_alpha';
  if (typeof state !== 'undefined') {
    state.renderSource = score.designSource;
    state.vidOverlayKind = score.designOverlay;
    if (useEngraved && state.cameraMode !== 'standing') state.cameraMode = 'page';
  }
  await persistScoreToBrowserCache(score);
  await selectScoreById(score.id);
  if(mode==='both') reviewMode='compare';
  if(score._needsLyricScan){delete score._needsLyricScan;await runDualGearTextAndLyricOcrOnScore(score,false);}
  refreshProjectWorkspace(true);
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
