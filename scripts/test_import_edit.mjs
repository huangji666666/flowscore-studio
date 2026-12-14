// Exercise real file selection, the offline recognizer and both stage renderers in the built app.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:['--enable-unsafe-swiftshader']});
const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
const errors=[];
page.on('pageerror', err=>{console.error(err);errors.push(err.message);});
page.setDefaultTimeout(8000);
const click = selector=>page.locator(selector).first().click();
async function upload(file) {
  const choice = page.waitForEvent('filechooser');
  await click('.osf-dz-pick-all');
  await (await choice).setFiles(file);
  await page.evaluate(()=>importQueue);
  await page.waitForSelector('.proof');
}
async function tabImage(blank=false) {
  const data = await page.evaluate(empty=>{
    const canvas=document.createElement('canvas');
    canvas.width=1440;canvas.height=620;
    const c=canvas.getContext('2d');
    c.fillStyle='white';c.fillRect(0,0,1440,620);
    c.fillStyle='black';c.font='bold 23px Arial';c.textAlign='center';c.textBaseline='middle';
    if (!empty) for (const y of [110,380]) {
      for (let i=0;i<6;i++) c.fillRect(80,y+i*22,1280,2);
      for (let i=0;i<=4;i++) c.fillRect(80+320*i,y,2,112);
      for (let i=0;i<16;i++) {
        const x=120+i*80,yp=y+22*(i%5);
        c.fillStyle='white';c.fillRect(x-10,yp-5,20,10);
        c.fillStyle='black';c.fillText(String(i%4+1),x,yp+2);
      }
    }
    return canvas.toDataURL().split(',')[1];
  },blank);
  return {name:blank?'blank.png':'study.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')};
}
const home = ()=>page.evaluate(()=>WorkbenchShell.goStep('import'));
const firstNotes = ()=>page.evaluate(()=>getActiveScore().measures[0].events[0].notes.map(n=>[n.str,n.fret]));
async function changeFret(fret) {
  await click('.proof-chord button');
  await page.fill('#noteEditor [name=fret]',String(fret));
  await click('#noteEditor [value=save]');
  await page.waitForFunction(()=>document.querySelector('.proof output')?.textContent.includes('已保存'));
}
try {
  await page.goto(new URL('../dist/index.html',import.meta.url).href);
  await click('#osfWelDismiss');
  const file = await tabImage();
  await upload(file);
  assert(await page.isVisible('.proof [data-recognize]'));
  await click('.proof [data-game]');
  await click('#osfLabDlgConfirm');
  await page.evaluate(()=>importQueue);
  await page.waitForSelector('[data-dl-quick=game3d-cfg]');
  assert.deepEqual(await page.evaluate(()=>[getActiveScore().matteOnly,hasScoreNotes(getActiveScore().measures),state.renderSource,state.cameraMode,state.standingInstrumentMode]),[false,true,'engraved','standing','game3d']);
  await click('#osfWriteScore');
  await click('.proof [data-compare]');
  assert(await page.isVisible('.proof-original img'));
  const original = await firstNotes();
  await changeFret(11);
  await click('.proof [data-undo]');
  assert.deepEqual(await firstNotes(),original);
  await click('.proof [data-redo]');
  await page.evaluate(()=>switchRasterView(getActiveScore(),'matte'));
  await click('#osfBtnLabBeta');
  await click('.proof [data-recognize]');
  await page.evaluate(()=>importQueue);
  assert.equal(await page.isVisible('#osfLabBetaDialog'),false);
  assert.equal(await page.evaluate(()=>WorkflowPrefs.getLabBetaEnabled()),false);
  assert.equal((await firstNotes())[0][1],11);
  await click('#osfBtnLabBeta');
  await click('#osfLabDlgConfirm');
  await home();
  await upload(await tabImage(true));
  assert.match(await page.textContent('.proof-raw p'),/未检测到谱面|未识别到/);
  await click('.proof [data-recognize]');
  await page.evaluate(()=>importQueue);
  assert.deepEqual(await page.evaluate(()=>[getActiveScore().matteOnly,getActiveScore().pageDataUrls.length,WorkbenchShell.getActiveStep()]),[true,1,'import']);
  await home();
  await upload(file);
  assert(await page.isVisible('.proof [data-play]'));
  console.log('PASS image before/after Beta, automatic 3D, correction, undo, restore, blank-page retry');
  await home();
  await click('[data-demoid=demo_standing_fingerstyle]');
  await page.waitForSelector('.proof');
  const gp = await page.evaluate(async()=>{
    const result=await ScoreExporter.buildGpBlob(getActiveScore());
    return [...new Uint8Array(await result.blob.arrayBuffer())];
  });
  await home();
  await upload({name:'fingerstyle.gp',mimeType:'application/octet-stream',buffer:Buffer.from(gp)});
  const chord = await firstNotes();
  assert(chord.length>1);
  const string = parseInt(await page.textContent('.proof-chord button strong'),10);
  await changeFret(9);
  const edited = await firstNotes();
  assert.deepEqual(edited,chord.map(([str,fret])=>[str,str===string ? 9 : fret]));
  await click('.proof [data-play]');
  await page.waitForFunction(()=>document.querySelector('.proof [data-bar]').value==='1');
  await click('.proof [data-play]');
  assert.equal(await page.evaluate(()=>state.isPlaying),false);
  await click('.proof [data-start]');
  await click('.proof [data-game]');
  await click('[data-dl-quick=game3d-cfg]');
  await click('[data-stage-view=ink]');
  await click('[data-ink-mode=graphite]');
  const frames = await page.evaluate(()=>{
    const score=getActiveScore();
    const c=document.createElement('canvas');c.width=960;c.height=540;
    const ctx=c.getContext('2d',{willReadFrequently:true});
    const check = ()=>{
      const svg = new ScoreSvgContext(c,'test');
      renderFrameDeterministic(.03,c,ctx,svg);
      renderFrameDeterministic(.03,c,ctx);
      const pixels = ctx.getImageData(0,0,c.width,c.height).data;
      let painted=0;
      for (let i=3;i<pixels.length;i+=4) if(pixels[i]) painted++;
      const markup=svg.markup();
      return [pixels[3], painted, markup.includes('#47443f'),markup.includes('NaN'), markup.includes('>9</text>')];
    };
    const initial=score.game3dConfig.mode;
    const results=Object.keys(GAME3D_MODES).map(mode=>{score.game3dConfig.mode=mode;return [mode,check()];});
    score.game3dConfig.mode=initial;
    return results;
  });
  assert.equal(frames.length,4);
  for(const [mode,[corner,painted,ink,invalid,fret]] of frames) {
    assert(corner===0 && painted>1000 && ink && !invalid && fret,`${mode}: ${[corner,painted,ink,invalid,fret]}`);
  }
  await click('[data-stage-view=layers]');
  await click('[data-dl-stage=guitar_grid]');
  await click('[data-stage-view=ink]');
  for (const [mode,tone] of [['white','dark'],['black','light'],['chalk','dark'],['graphite','light']]) {
    await click(`[data-ink-mode=${mode}]`);
    assert.equal(await page.getAttribute('#canvasFrame','data-checker-tone'),tone);
    assert.equal(await page.evaluate(()=>getPalette().bg),null);
  }
  const outputColors = await page.evaluate(()=>{
    const score = getActiveScore(), bg = document.getElementById('clipBg');
    const original = bg.value;
    const lines = {};
    try {
      for (const paper of ['black','white','alpha']) {
        bg.value = paper;
        renderVideoCompositeFrame(.18,false);
        const svg = document.getElementById('videoCompositeCanvas').nextElementSibling;
        lines[paper] = Array.from(svg.querySelectorAll('[stroke]'),e=>e.getAttribute('stroke'));
      }
      lines.saved = StageInk.read(score).line;
      return lines;
    } finally {
      bg.value = original;
    }
  });
  assert(outputColors.black.includes('#faf7ed'));
  assert(outputColors.white.includes('#363532'));
  assert(outputColors.alpha.includes('#363532'));
  assert.equal(outputColors.saved,'#363532');
  const custom = {line:'#543210',note:'#663311',hit:'#b44512'};
  for(const [field,color] of Object.entries(custom)) await page.locator(`[data-ink-field=${field}]`).fill(color);
  await page.locator('[data-ink-field=grain]').press('End');
  const ink = ()=>page.evaluate(()=>StageInk.read(getActiveScore()));
  assert.deepEqual(await ink(),{mode:'custom',...custom,grain:100});
  await click('[data-ink-mode=original]');
  assert.equal(await page.evaluate(()=>StageInk.active(getActiveScore())),false);
  await click('[data-ink-mode=custom]');
  assert.deepEqual(await ink(),{mode:'custom',...custom,grain:100});
  for(const [width,height] of [[320,640],[390,844],[844,390],[768,1024],[1440,900]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>document.querySelector('.osf-ink-tools').clientWidth>0);
    const fits = await page.evaluate(()=>{
      const panel=document.querySelector('.osf-stage-settings');
      const frame=document.querySelector('#canvasFrame').getBoundingClientRect();
      return panel.scrollWidth<=panel.clientWidth+1 && frame.width>80 && frame.height>40 && document.documentElement.scrollWidth<=innerWidth;
    });
    assert(fits,`ink panel at ${width} × ${height}`);
  }
  await click('[data-pop=fretboard] .osf-dl-close');
  await click('#osfWriteScore');
  await click('.proof [data-sync]');
  assert.equal(await page.evaluate(()=>WorkbenchShell.getActiveStep()),'sync');
  await page.reload();
  await click('#osfWelDismiss');
  await click('.desk-tabs [data-id=library]');
  await click('.desk-list article>button:nth-child(2)');
  await page.waitForSelector('.proof');
  assert.deepEqual(await firstNotes(),edited);
  assert.deepEqual(await ink(),{mode:'custom',...custom,grain:100});
  assert.deepEqual(errors,[]);
  console.log('PASS GP import, chord edit, full playback, four transparent 3D modes, dual cards, brush controls, timeline and reload');
} finally {await browser.close();}
