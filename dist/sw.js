const prefix = 'openscoreflow:'+self.registration.scope+':';
const name = prefix+'531f2bd250e0bdfd5792cf209e6a42022c8b4b2f4f91c97492d74ce6b59353fb';
const paths = ['index.html','OpenScoreFlow_Studio.html','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','version.json','repair.html'];
const urls = paths.map(p=>new URL(p,self.registration.scope).href);
const versionUrl = urls[paths.indexOf('version.json')];
const repairUrl = urls[paths.indexOf('repair.html')];
self.addEventListener('install', event=>event.waitUntil((async()=>{
  const cache=await caches.open(name);
  try {
    for (const url of urls) {
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (!res || !res.ok) throw Error('Asset fetch failed: ' + url);
      await cache.put(url, res);
    }
    const idxRes = await cache.match(urls[0]);
    const verRes = await cache.match(versionUrl);
    if (!idxRes || !verRes) throw Error('Missing core assets');
    const idxText = await idxRes.text();
    const verJson = await verRes.json();
    const m = idxText.match(/<meta\s+name="osf-build-hash"\s+content="([a-f0-9]+)"/i);
    const pageHash = m ? m[1] : '';
    const expected = '531f2bd250e0bdfd5792cf209e6a42022c8b4b2f4f91c97492d74ce6b59353fb';
    if (!pageHash || pageHash !== expected || (verJson.buildHash || verJson.sha256) !== expected) {
      throw Error('Incomplete deployment');
    }
  } catch (err) {
    await caches.delete(name);
    throw err;
  }
})()));
self.addEventListener('message',e=>{
  if(e.data==='activate') self.skipWaiting();
  if(e.data==='clear_app_cache'){
    e.waitUntil((async()=>{
      for(const key of await caches.keys()) if(key.startsWith(prefix)) await caches.delete(key);
    })());
  }
});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith(prefix)&&key!==name) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url); url.search='';
  if(e.request.method!=='GET') return;
  if(url.href===repairUrl){
    e.respondWith(fetch(e.request,{cache:'no-store'}).catch(()=>caches.match(repairUrl)));
    return;
  }
  if(url.href===self.registration.scope || url.href===urls[1]) url.href=urls[0];
  if(!urls.includes(url.href)||url.href===versionUrl) return;
  e.respondWith(caches.open(name).then(async cache=>(await cache.match(url.href))||fetch(e.request)));
});
