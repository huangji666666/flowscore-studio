// Run after npm run build, with Playwright available locally or via NODE_PATH.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', args:['--enable-unsafe-swiftshader'] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width:390, height:844 }, hasTouch:true, isMobile:true });
  page.on('pageerror', err => {console.error(err); errors.push(err.message);});
  page.setDefaultTimeout(6000);
  const click = selector => page.locator(selector).first().click();
  const ready = async () => {
    await page.waitForSelector('.desk-tabs button');
    await click('#osfWelDismiss');
  };
  await page.goto(new URL('../dist/index.html', import.meta.url).href);
  await ready();
  const tab = '.desk-tabs .osfg-tabs';
  await page.waitForSelector(`${tab}[data-motion=idle]`);
  for (const [width,height] of [[320,640],[390,844],[844,390],[768,1024],[1024,768],[1440,900],[1920,1080]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>document.querySelector('.desk-tabs').clientWidth>0);
    const fits = await page.evaluate(()=>{
      const workspace = document.querySelector('#osfStepImportView');
      const tabs = [...workspace.querySelectorAll('.desk-tabs button')];
      return workspace.scrollWidth<=workspace.clientWidth && tabs.every(button=>{
        const rect = button.getBoundingClientRect();
        return rect.width>=44 && rect.height>=44 && rect.right<=innerWidth && rect.left>=0;
      });
    });
    assert(fits, `start page overflow at ${width} × ${height}`);
  }
  await page.setViewportSize({width:390,height:844});
  await click('#osfBtnThemeSwitch');
  await click('[data-material-choice=static]');
  await page.waitForSelector(`${tab}[data-reason=static]`);
  assert.equal(await page.getAttribute('html','data-glass'),'static');
  assert.equal(await page.locator(`${tab} [aria-selected=true] .osfg-icon`).evaluate(el=>getComputedStyle(el).backdropFilter.includes('blur')),true);
  await page.reload();
  await ready();
  await page.waitForSelector(`${tab}[data-renderer=css]`);
  await click('#osfBtnThemeSwitch');
  await click('[data-material-choice=liquid]');
  await page.waitForSelector(`${tab}[data-renderer=webgl2]`);
  await page.waitForSelector('#osfMobileNav .osfg-nav[data-renderer=webgl2]');
  await click('#osfBtnThemeSwitch');
  assert.equal(await page.locator('.desk-proof,[data-glass-demo],.osfg-dialog').count(),0);
  await page.reload();
  await ready();
  await page.waitForSelector(`${tab}[data-renderer=webgl2]`);
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.waitForSelector(`${tab}[data-reason=reduced]`);
  await page.locator(`${tab} [data-id=import]`).press('ArrowRight');
  await page.waitForSelector('.desk-create');
  await page.emulateMedia({ reducedMotion:'no-preference' });
  await page.waitForSelector(`${tab}[data-renderer=webgl2]`);
  await page.fill('.desk-settings [name=title]','练习');
  await click('.desk-tabs [data-id=library]');
  await click('.desk-tabs [data-id=create]');
  assert.equal(await page.inputValue('.desk-settings [name=title]'),'练习');
  const kinds = {guitar:60,tab:60,uke:65,bass:38,piano:60,numbers:60,drums:36};
  for (const [kind,midi] of Object.entries(kinds)) {
    const instrument=({tab:'guitar',numbers:'piano'})[kind] || kind;
    await page.selectOption('[data-instrument]',instrument);
    if(kind==='tab') await click('[data-notation=standard]');
    if(kind==='numbers') {
      await click('[data-notation=jianpu]');
      await click('[data-notation=standard]');
    }
    await page.selectOption('[name=meter]','6/8');
    await page.fill('[name=tempo]','120');
    await page.fill('[name=bars]','2');
    await page.fill('.desk-settings [name=title]',kind);
    await click('.desk-settings button');
    await page.waitForSelector('.writer');
    assert.equal(await page.locator('.osfg-lens').count(),0);
    const key = ['guitar','tab','uke','bass'].includes(kind) ? '[aria-label="3弦5品"]' : '.writer-keys button';
    await click(key);
    await click('.writer [data-rest]');
    await click(key);
    await click('.writer [data-undo]');
    await click('.writer [data-redo]');
    const actual = await page.evaluate(() => {
      const s = getActiveScore(), svg = document.querySelector('.writer-preview');
      return [s.tracks[0].instrument, getExactScoreDurationSec(s),s.measures[0].events.map(e=>[e.beat,e.dur,e.notes[0]?.midi||0]), /NaN|undefined/.test(svg.innerHTML)];
    });
    assert.deepEqual(actual,[instrument,3,[[0,1,midi],[1,1,0],[2,1,midi],[3,3,0]],false]);
    if (kind==='guitar') {
      await click('.writer-beats button:nth-child(4)');
      await click('[data-stack]');
      await click('[aria-label="1弦0品"]');
      await click('[aria-label="2弦1品"]');
      assert.equal(await page.evaluate(()=>getActiveScore().measures[0].events[3].notes.length),2);
      await click('.writer [data-add]');
      await click('.writer [data-undo]');
      assert.equal(await page.locator('[data-bar] option').count(),2);
    }
    if (kind==='piano') {
      await click('.writer [data-hear]');
      await page.waitForFunction(()=>state.isPlaying && state.currentTimeSec>0);
      await page.waitForFunction(()=>!state.isPlaying);
      assert.equal(await page.evaluate(()=>state.currentTimeSec),1.5);
    }
    await click('.writer [data-stage]');
    await click('#osfWriteScore');
    await click('.writer [data-back]');
    if(kind!=='drums') await click('.desk-tabs [data-id=create]');
    console.log('PASS',kind);
  }
  await click('[aria-label="收藏 guitar"]');
  await page.reload();
  await ready();
  await click('.desk-tabs [data-id=library]');
  await page.waitForFunction(()=>document.querySelectorAll('.desk-list article').length===7);
  await click('.desk-panel [data-star]');
  assert.equal(await page.locator('.desk-list article').count(),1);
  await click('[aria-label="管理 guitar"]');
  page.once('dialog', d=>d.accept('练习 <1>'));
  await page.getByRole('button',{name:'重命名',exact:true}).click();
  await page.waitForSelector('[aria-label="管理 练习 <1>"]');
  await click('.desk-list article>button:nth-child(2)');
  await page.waitForSelector('.writer');
  assert.equal(await page.evaluate(()=>getActiveScore().measures[0].events[3].notes.length),2);
  await click('.writer [data-export]');
  await page.waitForSelector('.osf-exp-cta');
  assert(await page.locator('.osf-exp-cta').evaluateAll(nodes=>nodes.length>=3 && nodes.every(n=>n.getBoundingClientRect().right<=innerWidth)));
  await page.evaluate(()=>WorkbenchShell.goStep('import',{page:'library'}));
  await click('[aria-label="管理 练习 <1>"]');
  page.once('dialog', d=>d.accept());
  await page.getByRole('button',{name:'删除',exact:true}).click();
  await page.waitForFunction(()=>state.cachedVault.length===6);
  assert.equal(await page.evaluate(async()=> (await readAllCachedScores()).length),6);
  await page.evaluate(()=>WorkbenchShell.goStep('import',{page:'create'}));
  await page.selectOption('[data-instrument]','guitar');
  await click('[data-notation=jianpu]');
  for (let i=0;i<4;i++) await click('[data-add-track]');
  await click('[aria-label="尤克里里记谱方式"] [data-notation=standard]');
  await click('[aria-label="贝斯记谱方式"] [data-notation=jianpu]');
  await click('[aria-label="钢琴记谱方式"] [data-notation=jianpu]');
  await click('[data-add-track]');
  await click('[aria-label="移除轨道 6"]');
  await page.fill('.desk-settings [name=title]','五轨合奏');
  await page.selectOption('[name=meter]','6/8');
  await page.fill('[name=bars]','2');
  await click('.desk-settings button');
  await click('.writer [data-stack]');
  const chooseTrack=i=>page.selectOption('[aria-label="写谱轨道"]',String(i));
  for(let i=0;i<5;i++) {
    await chooseTrack(i);
    await click('.writer-keys button');
  }
  await chooseTrack(0);
  await click('.writer [data-undo]');
  assert.equal(await page.inputValue('[aria-label="写谱轨道"]'),'4');
  await click('.writer [data-redo]');
  await chooseTrack(0);
  await click('.writer [data-notation=standard]');
  await click('.writer [data-add]');
  assert.equal(await page.evaluate(()=>getActiveScore().measures.at(-1).voiceStreams.length),5);
  await click('.writer [data-undo]');
  await click('.writer [data-back]');
  await page.reload();
  await ready();
  await click('.desk-tabs [data-id=library]');
  await page.getByRole('button',{name:/^五轨合奏/}).first().click();
  await page.waitForSelector('.writer');
  const result=await page.evaluate(async()=>{
    const score=getActiveScore(),se=window.ScoreExporter;
    const formats=[[(await se.buildGpBlob(score)).blob,'gp_zip'],[se.buildMusicXmlString(score),'xml'],[se.buildMidiBytes(score),'midi']];
    const check=s=>s.tracks.map(t=>s.measures[0].events.flatMap(e=>e.notes.filter(n=>n.trackId===t.id).map(n=>[e.beat,n.midi,n.noteDur])));
    const parsed=[];
    for (const [data,kind] of formats) parsed.push(check(await parseSymbolicGpOrMusicXml(new File([data],'ensemble.'+kind),kind)));
    return [score.tracks.map(t=>t.displayMode),check(score),...parsed];
  });
  const notes=dur=>[64,69,43,60,36].map(n=>[[0,n,dur]]);
  assert.deepEqual(result,[['tab_jianpu','both','tab_jianpu','std_jianpu','standard'],notes(1),notes(.5),notes(.5),notes(.5)]);
  const audio=await page.evaluate(async()=>{
    const played=[], s=getActiveScore(), previous=audioCtx;
    const ctx=new OfflineAudioContext(2,22050,44100);
    const {playPitchedNote,playPercSample}=StudioSampler;
    try {
      audioCtx=ctx;
      synthScheduleTime=0;
      scoreRecordingBus=ctx.destination;
      StudioSampler.playPitchedNote=(...args)=>{played.push(args[3]);return playPitchedNote(...args);};
      StudioSampler.playPercSample=(...args)=>{played.push(args[2]);return playPercSample(...args);};
      playGuitarNotes(s.measures[0].events[0],s);
      const buffer=await ctx.startRendering();
      return [played,buffer.getChannelData(0).some(x=>Math.abs(x)>.01)];
    } finally {
      Object.assign(StudioSampler,{playPitchedNote,playPercSample});
      audioCtx=previous;
      scoreRecordingBus=null;
      synthScheduleTime=null;
    }
  });
  assert.deepEqual(audio,[[64,69,43,60,'kick'],true]);
  await click('.writer [data-stage]');
  await page.waitForFunction(()=>new Set(mainCanvas._hitNotes.map(h=>h.note?.trackId).filter(Boolean)).size===5);
  assert.deepEqual(await page.evaluate(()=>[...new Set(mainCanvas._hitNotes.filter(n=>n.note?.trackId==='1').map(n=>n.kind))].sort()),['jianpu','tab']);
  await click('[data-dl-quick=voices]');
  await click('[data-written-track="2"]');
  assert.equal(await page.evaluate(()=>getActiveScore().measures[0].events[0].notes[0].midi),69);
  await click('[data-written-track=""]');
  await click('[data-pop=voices] .osf-dl-close');
  console.log('PASS multi-track edit, notation, storage, stage, GP/MusicXML/MIDI');
  await page.evaluate(async()=>{await selectScoreById(state.cachedVault.find(s=>s.title==='piano').id);WorkbenchShell.goStep('stage');});
  await page.waitForSelector('#scoreCanvas');
  await click('[data-dl-quick=game3d-cfg]');
  await page.selectOption('[data-game-mode]','side_ribbon_3d');
  await click('[data-g3-preset=reading]');
  await page.locator('[data-g3-pct=scrollRate]').press('Home');
  assert.deepEqual(await page.evaluate(()=>{
    const cfg = getActiveScore().game3dConfig;
    return [cfg.mode, cfg.projection, cfg.scrollRate];
  }), ['side_ribbon_3d','flat',.25]);
  await click('[data-g3-set="projection:depth"]');
  await page.locator('[data-g3-num=pitch]').press('End');
  assert.equal(await page.evaluate(()=>getActiveScore().game3dConfig.pitch),88);
  await click('#osfG3Reset');
  await click('[data-pop=fretboard] .osf-dl-close');
  const render = await page.evaluate(()=>{
    const score = getActiveScore(), layers = ensureScoreStageLayers(score);
    const stats = {frames:0, replacements:0, full:0};
    const mirror = document.createElementNS('http://www.w3.org/2000/svg','svg');
    const observer = new MutationObserver(()=>{});
    const live = mainCanvas.nextElementSibling;
    observer.observe(live,{childList:true});
    for (const mode of ['notation','game3d','drumStage','standingDual','pianoWaterfall']) {
      layers.customActive = true;
      for (const k of ['game3d','drumStage','standingDual','pianoWaterfall']) layers[k].on=k===mode;
      for (let i=0;i<18;i++) {
        const ctx = new ScoreSvgContext(mainCanvas,'score-live');
        renderFrameDeterministic(i<16?i/30:1.6,mainCanvas,mainCtx,ctx);
        mirror.innerHTML = ctx.markup();
        if (!mirror.childElementCount || mirror.innerHTML!==live.innerHTML) throw Error(`SVG mismatch ${mode} frame ${i}`);
        stats.frames++;
        stats.full+=mirror.childElementCount;
        for (const change of observer.takeRecords()) stats.replacements+=change.addedNodes.length;
      }
    }
    observer.disconnect();
    return stats;
  });
  console.log('SVG DOM verification',render);
  assert(render.full>1000 && render.replacements < render.full);
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
