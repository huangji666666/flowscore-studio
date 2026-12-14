// The intake pages share a navigator, not form state or score copies.
const ScoreDesk = (() => {
  const saves = new WeakMap();
  const pages = [{id:'import',label:'导入'}, {id:'create',label:'新建'}, {id:'library',label:'乐谱库'}];
  let page = 'import', host, panel, tabs, rendered, writer, updateList;
  const tracks = [ScoreTracks.make('guitar',0)];
  let draft = { title:'', bars:'8', meter:'4/4', tempo:'96' };
  let search = '', favorites = false;
  const open = id => WorkbenchShell.goStep('import', {page:id});
  const choose = id => { page = id; };
  function edit(score) {
    if (score !== getActiveScore()) return;
    open('write');
    if (score.matteOnly && !score.recognitionError && !score.noteMeasures && WorkflowPrefs.getLabBetaEnabled()) {
      recognizeActiveImage(score);
    }
  }
  function recognize(score, destination) {
    const step = WorkbenchShell.getActiveStep();
    const run = async () => {
      await recognizeActiveImage(score);
      if (score !== getActiveScore() || score.matteOnly || step !== WorkbenchShell.getActiveStep()) return;
      if (destination === 'write') edit(score);
      if (destination === 'game') StageDirectEditor.enterGame(score);
    };
    if (!WorkflowPrefs.getLabBetaEnabled() && rasterScanPlan(score).missing.length) WorkbenchShell.promptEnableLabBeta(run);
    else return run();
  }
  function leave() {
    tabs?.destroy();
    tabs = null;
    panel = null;
    writer?.destroy();
    writer = null;
    rendered = null;
    updateList = null;
    host?.replaceChildren();
  }
  function render(container) {
    host = container;
    const score = getActiveScore();
    if (page === 'write') {
      if (writer?.score === score && writer.matte === !!score.matteOnly) {writer.syncMeta();return;}
      leave();
      host.scrollTop = 0;
      const editor = score.creationTemplate ? ScoreWriter : ScoreProof;
      if (score.isPublicDemo && score !== state.demoDraft) state.demoDraft = structuredClone(score);
      writer = editor.mount(host, getActiveScore(), saves, () => open('library'));
      writer.matte = !!score.matteOnly;
      return;
    }
    if (!tabs) {
      leave();
      host.innerHTML = `<div class="desk"><header class="desk-head"><div class="desk-tabs"></div></header><section class="desk-panel"></section></div>`;
      panel = host.querySelector('.desk-panel');
      tabs = LiquidGlass.mountTabs(host.querySelector('.desk-tabs'), {items:pages,active:page,onChange:id=>{
        if (id === page) return;
        choose(id);
        render(container);
      }});
    }
    if (rendered !== page) {
      tabs.setActive(page);
      // A previous import may still be decoding when another tab opens.
      const next = panel.cloneNode(false);
      panel.replaceWith(next);
      panel = next;
      updateList = null;
      host.scrollTop = 0;
    } else if (page === 'create') return;
    rendered = page;
    panel.dataset.page = page;
    if (page === 'import') {
      WorkflowPages.renderImportStep(panel);
    } else if (page === 'create') renderCreate();
    else if (updateList) updateList();
    else renderLibrary();
  }
  function miniature(mode,track={}) {
    const count=mode==='jianpu'?0:mode==='tab'?track.tuning.length:5;
    const line=i=>20+(i-(count-1)/2)*5;
    const staff=Array.from({length:count},(_,i)=>`M3 ${line(i)}h90`).join('');
    const notes=[0,2,3,0].map((fret,i)=>{
      const x=14+i*22,y=25-i*2.5;
      if (mode==='tab') return `<text x="${x}" y="${line([1,2,1,0][i])+4}" stroke="var(--osf-surface)" stroke-width="3" paint-order="stroke">${fret}</text>`;
      if (mode==='jianpu') return `<text x="${x}" y="25" font-size="18">${[1,2,3,5][i]}</text>`;
      const head=track.drums && i%2 ? `<path d="M${x-3} ${y-3}l6 6m0-6-6 6" stroke="currentColor" stroke-width="1.7"/>` : `<ellipse cx="${x}" cy="${y}" rx="4" ry="2.9" transform="rotate(-22 ${x} ${y})"/>`;
      return head+`<path d="M${x+3.5} ${y}v-14" stroke="currentColor" stroke-width="1.4"/>`;
    }).join('');
    return `<svg viewBox="0 0 96 40" aria-hidden="true"><path d="${staff}" stroke="currentColor" opacity=".42"/><g fill="currentColor" text-anchor="middle" font-size="13" font-weight="650">${notes}</g></svg>`;
  }
  function renderCreate() {
    panel.innerHTML = `<h1>新建乐谱</h1><form class="desk-create">
      <fieldset><legend>乐器轨道 <small>每轨可多选谱式</small></legend><div class="desk-tracks"></div>
        <button type="button" data-add-track><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 3v14M3 10h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>添加轨道</button></fieldset>
      <fieldset class="desk-settings"><legend>乐谱设置</legend>
        <label>曲名<input name="title" maxlength="80" placeholder="未命名乐谱" autocomplete="off"></label>
        <div class="desk-pair"><label>拍号<select name="meter">${['4/4','3/4','2/4','6/8','3/8','9/8','12/8','2/2','5/4','7/8'].map(m=>`<option>${m}</option>`).join('')}</select></label>
        <label>速度 · BPM<input name="tempo" type="number" min="30" max="260" required inputmode="numeric"></label></div>
        <label>起始小节数<input name="bars" type="number" min="1" max="128" required inputmode="numeric"></label>
        <button class="desk-main" type="submit">创建并写谱</button></fieldset></form>`;
    const form = panel.querySelector('form');
    function renderTracks() {
      const rows=tracks.map((track,i)=>{
        const row=document.createElement('section');
        row.className='desk-track';
        row.innerHTML=`<div class="desk-line"><label for="instrument-${i}">轨道 ${i+1}</label><select id="instrument-${i}" data-instrument></select></div>`;
        const select=row.querySelector('select');
        for (const [key,def] of Object.entries(ScoreTracks.instruments)) select.add(new Option(def.name,key));
        select.value=track.instrument;
        select.onchange=()=>{
          tracks[i]=ScoreTracks.make(select.value,i);
          renderTracks();
          form.querySelector(`#instrument-${i}`).focus({preventScroll:true});
        };
        if (tracks.length>1) {
          const remove=document.createElement('button');
          remove.type='button';
          remove.textContent='移除';
          remove.setAttribute('aria-label',`移除轨道 ${i+1}`);
          remove.onclick=()=>{tracks.splice(i,1);renderTracks();};
          row.firstElementChild.append(remove);
        }
        row.append(ScoreTracks.notationPicker(track,null,miniature));
        return row;
      });
      form.querySelector('.desk-tracks').replaceChildren(...rows);
    }
    form.querySelector('[data-add-track]').onclick=()=>{
      const next=Object.keys(ScoreTracks.instruments).find(k=>!tracks.some(t=>t.instrument===k)) || 'guitar';
      tracks.push(ScoreTracks.make(next,tracks.length));
      renderTracks();
      form.querySelector('.desk-track:last-child').scrollIntoView({block:'nearest'});
    };
    renderTracks();
    for (const [field,value] of Object.entries(draft)) form.elements.namedItem(field).value = value;
    form.oninput = () => { draft = Object.fromEntries(new FormData(form)); };
    form.onsubmit = async e => {
      e.preventDefault();
      const submit = form.querySelector('[type=submit]');
      if (submit.disabled) return;
      submit.disabled = true;
      const data = Object.fromEntries(new FormData(form));
      const parts=tracks.map((t,i)=>{
        const part=ScoreTracks.make(t.instrument,i,t.displayMode);
        if (tracks.filter(o=>o.instrument===t.instrument).length>1) part.name+=` ${tracks.slice(0,i+1).filter(o=>o.instrument===t.instrument).length}`;
        return part;
      });
      const [beatsPerBar,beatUnit] = data.meter.split('/').map(Number);
      const title = data.title.trim() || `未命名乐谱 ${state.cachedVault.length+1}`;
      const score = normalizeScoreSchemaV2({
        id:`score_${osfRandomId()}`, title, badge:title, hasAuthoredTitle:!!data.title.trim(), creationTemplate:'ensemble', tracks:parts,
        bpm:+data.tempo, beatsPerBar, beatUnit, ...ScoreTracks.properties(parts.find(t=>!t.drums)||parts[0]),
        showDrums:parts.some(t=>t.drums), savedAt:Date.now(), frameSetup:{mode:'score_only'},
        designSource:'engraved', designCamera:'page', debugPages:[], chordDiagrams:[],
        measures:Array.from({length:+data.bars},(_,i)=>({...ScoreTracks.measure(parts,i,beatsPerBar),isFinalBar:i+1===+data.bars}))
      });
      ScoreTracks.describe(score);
      state.cachedVault.unshift(score);
      draft.title = '';
      search = '';
      favorites = false;
      const saved = await persistScoreToBrowserCache(score);
      saves.set(score, saved);
      if (form.isConnected) await openScore(score,'write');
    };
  }
  async function openScore(score,destination) {
    const origin = panel;
    await selectScoreById(score.id);
    if (!origin.isConnected || origin !== panel || state.activeScoreId !== score.id) return;
    state.vidAspectMode = score.frameSetup?.mode || 'score_only';
    if (destination==='write') edit(score);
    else WorkbenchShell.goStep(destination);
  }
  function renderLibrary() {
    panel.innerHTML = `<div class="desk-line"><h1>乐谱库</h1><button class="desk-main" type="button" data-new>新建乐谱</button></div>
      <div class="desk-line"><input type="search" placeholder="搜索曲名或谱式" aria-label="搜索乐谱"><button type="button" data-star aria-pressed="${favorites}">收藏</button></div>
      <div class="desk-list"></div><div class="desk-line desk-foot"><span>乐谱保存在当前浏览器，清除网站数据前请先导出。</span><button type="button" data-clear>清空乐谱库</button></div>`;
    panel.querySelector('[data-new]').onclick = () => open('create');
    const input = panel.querySelector('input');
    input.value = search;
    input.oninput = () => {search = input.value; list();};
    panel.querySelector('[data-star]').onclick = e => {
      favorites = !favorites;
      e.currentTarget.setAttribute('aria-pressed',String(favorites));
      list();
    };
    panel.querySelector('[data-clear]').onclick = async () => {
      if (!confirm(`从本机删除全部 ${state.cachedVault.length} 份乐谱及关联伴奏？此操作无法撤销。`)) return;
      await clearAllBrowserCacheVault();
    };
    const box = panel.querySelector('.desk-list');
    updateList = list;
    function list() {
      if (!box.isConnected) return;
      box.replaceChildren();
      panel.querySelector('[data-clear]').hidden = !state.cachedVault.length;
      const results = state.cachedVault.filter(s => (!favorites || s.favorite) && `${s.title} ${s.staffKindLabel||''}`.toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>b.savedAt-a.savedAt);
      if (!results.length) {
        box.innerHTML = `<div class="desk-empty">${miniature('standard')}<strong>${!state.cachedVault.length?'还没有乐谱':favorites?'没有匹配的收藏':'没有匹配的乐谱'}</strong></div>`;
        if (!state.cachedVault.length) box.firstChild.append(flowButton('导入已有乐谱',()=>open('import')));
      }
      for (const score of results) {
        const row = document.createElement('article');
        const name = score.title;
        const star = flowButton('',async()=>{
          score.favorite = !score.favorite;
          list();
          await persistScoreToBrowserCache(score);
        });
        star.setAttribute('aria-label',`${score.favorite?'取消收藏':'收藏'} ${name}`);
        star.setAttribute('aria-pressed',String(!!score.favorite));
        star.innerHTML = `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="${score.favorite?'currentColor':'none'}"><path stroke-linejoin="round" d="m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3-5.8 3 1.1-6.5-4.7-4.6 6.5-.9Z"/></svg>`;
        const item = flowButton('',()=>openScore(score,'write'));
        const title = document.createElement('strong'), meta = document.createElement('span');
        title.textContent = name;
        meta.textContent = `${score.staffKindLabel || (score.matteOnly?'图片谱':'数字谱')} · ${score.measures.length} 小节 · ${score.bpm} BPM`;
        item.append(title,meta);
        const actions = document.createElement('div');
        const more = flowButton('•••',()=>{actions.hidden = !actions.hidden;more.setAttribute('aria-expanded',String(!actions.hidden));});
        more.setAttribute('aria-label',`管理 ${name}`);
        more.setAttribute('aria-expanded','false');
        actions.hidden = true;
        actions.append(flowButton('画幅',()=>openScore(score,'confirm')), flowButton('谱面',()=>openScore(score,'stage')), flowButton('重命名',async()=>{
          const value = prompt('乐谱名称',score.title)?.trim();
          if (!value) return;
          score.title = value.slice(0,80);
          score.badge = score.title;
          if (score.creationTemplate) score.hasAuthoredTitle = true;
          score.savedAt = Date.now();
          await persistScoreToBrowserCache(score);
          renderVaultBar();
          list();
        }), flowButton('删除',async()=>{
          if (!confirm(`删除本机乐谱「${name}」及关联伴奏？此操作无法撤销。`)) return;
          await deleteScoreFromBrowserCache(score.id);
          state.cachedVault = state.cachedVault.filter(s=>s.id!==score.id);
          loadedPageImagesMap.delete(score.id);
          if (state.activeScoreId===score.id) await selectScoreById(state.cachedVault[0]?.id || 'public_domain_romance');
          else { renderVaultBar(); list(); }
        }));
        row.append(star,item,more,actions);
        box.append(row);
      }
    }
    list();
  }
  function play() {
    if (writer.matte) return showToast('请先识别音符，再试听');
    const button = host.querySelector('.writer [data-play]:enabled') || host.querySelector('.writer [data-hear]');
    button.click();
  }
  return {render,choose,leave,edit,recognize,play,rewind:()=>writer?.rewind(),isEditing:()=>!!writer,move:sec=>writer?.move(sec),playback:playing=>writer?.playback(playing)};
})();
