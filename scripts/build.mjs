import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const read = path => fs.readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const html = read('src/index_shell.html');
const vendor = 'src/vendor/';
const libs = ['jszip-3.10.1/dist/jszip.min.js','mp4-muxer-5.2.2/build/mp4-muxer.js','webm-muxer-5.1.4/build/webm-muxer.js'];
const pdf = ['pdf.min.mjs','pdf.worker.min.mjs'].map(name => fs.readFileSync(vendor+'pdfjs-dist-4.10.38/build/'+name).toString('base64'));
const v27Packs = [
  ['osf-asset-soundbank', 'studio_soundbank_v27.bin'],
  ['osf-asset-omr', 'omr_templates_v27.bin']
].map(([id, file]) => `<script type="application/octet-stream" id="${id}">${fs.readFileSync(vendor + file).toString('base64')}</script>`).join('\n');
const modules = [read(vendor+'react-18.3.1/runtime.js'),read('src/glass/liquid_glass.js'),read('src/render/image_sharp_and_pdf.js'),read('src/render/drum_stage.js'),read('src/render/guitar_game_3d.js'),read('src/render/guitar_segments.js'),read('src/omr/printed_tab.js'), ...['omr/02','ui/03','render/04','audio/05','video/06','ocr/07','ui/08'].map(prefix => {
  const [dir, stem] = prefix.split('/');
  return read(`src/${dir}/${fs.readdirSync(`src/${dir}`).find(n => n.startsWith(stem+'_'))}`);
}),read('src/ui/score_tracks.js'),read('src/audio/score_exporter.js'),read('src/video/timeline_clip_engine.js'),read('src/video/overlay_layers_engine.js'),read('src/video/clip_controls.js'),read('src/video/alpha_export.js'),read('src/ui/review.js'),read('src/ui/workspaces.js'),read('src/ui/timeline_dock.js'),read('src/ui/jianying_timeline.js'),read('src/ui/window_controller.js'),read('src/ui/stage_direct_editor.js'),read('src/ui/workflow_pages.js'),read('src/ui/mix_studio_page.js'),read('src/ui/score_desk.js'),read('src/ui/score_writer.js'),read('src/ui/score_proof.js'),read('src/ui/workbench_shell.js')];
modules.unshift(read('src/ui/01_boot_and_gp_musicxml_parsers.js'),read('src/audio/mix_master_engine.js'),read('src/audio/studio_sampler.js'),read('src/render/score_svg.js'),read('src/render/stage_ink.js'),read('src/omr/omr_template_engine.js'),read('src/render/matte_worker.js'),read('src/omr/matte_structure.js'),read('src/render/motion_fx_engine.js'),read('src/ui/command_history.js'),read('src/audio/bgm_sync_engine.js'),read('src/render/export_fonts.js'),read('src/ui/raster_choice.js'),read('src/ui/matte_inspector.js'));
const workerSource = read('src/render/matte_worker.js').replace(/<\/script/gi, '<\\/script');
modules.unshift(read('src/ui/local_jobs.js'));
const mixWorkerSource = read('src/audio/mix_master_engine.js').replace(/<\/script/gi, '<\\/script');
const workerAssets = `<script type="text/plain" id="matteWorkerSource">${workerSource}</script><script type="text/plain" id="mixWorkerSource">${mixWorkerSource}</script>`;
const licenses = fs.readdirSync(vendor,{recursive:true}).map(p=>String(p).replace(/\\/g,'/')).filter(p=>/license/i.test(p)).sort().map(p=>p+'\n'+read(vendor+p)).join('\n\n');
const fonts = [['Inter','inter-latin-wght-normal.woff2','100 900'],['EB Garamond','eb-garamond-latin-500-normal.woff2','500'],['OpenScoreFlow CJK','osf-cjk.woff2','400'],['OpenScoreFlow Music','osf-music.woff2','400']].map(([family,file,weight])=>`@font-face{font-family:'${family}';font-weight:${weight};font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(vendor+file).toString('base64')}) format('woff2')}`).join('\n');
const cmap = read(vendor+'export-font-cmap.json').replace(/</g,'\\u003c');
const changelogEntries = (() => {
  const entries = [];
  let cur = null;
  for (const rawLine of read('CHANGELOG.md').split('\n')) {
    const line = rawLine.trim();
    if (line.startsWith('## ')) {
      const heading = line.slice(3).trim();
      const m = heading.match(/^(\d{4}-\d{2}-\d{2})\s*[·\-–]\s*(v[\d.]+)\s*(.*)$/);
      cur = {
        heading,
        date: m ? m[1] : '',
        version: m ? m[2] : heading.split(/\s+/)[0],
        title: m ? m[3].trim() : heading,
        items: []
      };
      entries.push(cur);
    } else if (cur && line.startsWith('- ')) {
      cur.items.push(line.slice(2).trim());
    }
  }
  return entries;
})();
const changelogJson = JSON.stringify(changelogEntries).replace(/</g, '\\u003c').replace(/<\/script/gi, '<\\/script');
const resources = `<style>${fonts}\n${read(vendor+'utilities.css')}</style><script type="application/json" id="exportFontCoverage">${cmap}</script><script type="application/json" id="osfChangelogData">${changelogJson}</script>` + libs.map(path=>`<script>${read(vendor+path).replace(/<\/script/gi,'<\\/script')}</script>`).join('\n') + pdf.map((data,i)=>`<script type="application/octet-stream" id="osf-pdf-${i}">${data}</script>`).join('\n') + '\n' + v27Packs + `<script type="text/plain" id="openSourceLicenses">${licenses.replace(/<\/script/gi,'<\\/script')}</script>`;
const pkg = JSON.parse(read('package.json'));
const rawOut = html.replace('<!-- OSF_LOCAL_DEPS -->',()=>`<style id="osfEmbeddedScoreFonts">${fonts}</style>`+resources.replace(fonts, '')+workerAssets).replace('/* {{OSF_STYLES_CSS}} */',()=>read('src/styles/studio_responsive_v19.css')+'\n'+read('src/styles/apple_studio.css')+'\n'+read('src/styles/workbench_v25.css')+'\n'+read('src/styles/score_desk.css')+'\n'+read('src/styles/liquid_glass.css')).replace('/* {{OSF_BUNDLE_JS}} */',()=>modules.join('\n').replace(/<\/script/gi,'<\\/script')).replaceAll('__OSF_APP_VERSION__', pkg.version);
const buildHash = createHash('sha256').update(rawOut).digest('hex');
const out = rawOut.replaceAll('__OSF_BUILD_HASH__', buildHash);
fs.mkdirSync('dist',{recursive:true});
const sizeBytes = Buffer.byteLength(out);
const sha256 = createHash('sha256').update(out).digest('hex');
const buildDate = new Date().toISOString().slice(0, 10);
const legacyRedirect = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>流动谱面工作箱</title><meta http-equiv="refresh" content="0;url=./"><script>location.replace("./"+location.search+location.hash);</script><a href="./">打开流动谱面工作箱</a></html>\n';
fs.writeFileSync('dist/index.html',out);
fs.writeFileSync('dist/OpenScoreFlow_Studio.html',legacyRedirect);
fs.writeFileSync('dist/version.json',JSON.stringify({product:'流动谱面工作箱',slug:pkg.name,version:pkg.version,buildDate,buildHash,entry:'index.html',sizeBytes,sha256},null,2)+'\n');
for (const name of ['sw.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','repair.html','_headers']) fs.copyFileSync('src/pwa/'+name,'dist/'+name);
fs.writeFileSync('dist/sw.js',read('dist/sw.js').replaceAll('BUILD_HASH',buildHash));
const total=fs.readdirSync('dist').reduce((n,p)=>n+fs.statSync('dist/'+p).size,0);
if (sizeBytes>25*1024*1024) throw Error('dist/index.html exceeds Cloudflare Pages 25 MiB single-file limit');
if (total>30000000) throw Error('Offline release exceeds 30 MB');
console.log(`Built v${pkg.version} dist/index.html (${sizeBytes} bytes), installed assets ${total} bytes, buildHash ${buildHash.slice(0,12)}, SHA-256 ${sha256}`);
