const prefix = 'openscoreflow:'+self.registration.scope+':';
const name = prefix+'4057261c670907131b83453b56b066a77537e6e781ce0c63adc77a2265da3394';
const scopeUrl = new URL('./', self.registration.scope).href;
const paths = ['','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','version.json','repair.html'];
const urls = paths.map(p=>new URL(p,scopeUrl).href);
const entryUrl = urls[0];
const versionUrl = urls[paths.indexOf('version.json')];
const repairUrl = urls[paths.indexOf('repair.html')];
const repairAliases = new Set([repairUrl, new URL('repair', scopeUrl).href]);
const entryAliases = new Set([
  scopeUrl,
  new URL('index.html', scopeUrl).href,
  new URL('OpenScoreFlow_Studio.html', scopeUrl).href,
  new URL('OpenScoreFlow_Studio', scopeUrl).href
]);
async function cleanResponse(res) {
  if (!res || !res.redirected) return res;
  const headers = new Headers(res.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  return new Response(await res.arrayBuffer(), {
    status: res.status,
    statusText: res.statusText,
    headers
  });
}
self.addEventListener('install', event=>event.waitUntil((async()=>{
  const cache=await caches.open(name);
  try {
    for (const url of urls) {
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (!res || !res.ok) throw Error('Asset fetch failed: ' + url);
      await cache.put(url, await cleanResponse(res));
    }
    const idxRes = await cache.match(entryUrl);
    const verRes = await cache.match(versionUrl);
    if (!idxRes || !verRes) throw Error('Missing core assets');
    const idxText = await idxRes.text();
    const verJson = await verRes.json();
    const m = idxText.match(/<meta\s+name="osf-build-hash"\s+content="([a-f0-9]+)"/i);
    const pageHash = m ? m[1] : '';
    const expected = '4057261c670907131b83453b56b066a77537e6e781ce0c63adc77a2265da3394';
    if (!pageHash || pageHash !== expected || (verJson.buildHash || verJson.sha256) !== expected) {
      throw Error('Incomplete deployment');
    }
    await self.skipWaiting();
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
  if(e.request.method!=='GET') return;
  const url=new URL(e.request.url); url.search=''; url.hash='';
  if(repairAliases.has(url.href)){
    e.respondWith(
      fetch(e.request,{cache:'no-store'})
        .then(res=>(e.request.mode==='navigate'&&res.redirected?cleanResponse(res):res))
        .catch(()=>caches.open(name).then(cache=>cache.match(repairUrl)))
    );
    return;
  }
  const cacheKey = entryAliases.has(url.href) ? entryUrl : url.href;
  if(!urls.includes(cacheKey)||cacheKey===versionUrl) return;
  e.respondWith(caches.open(name).then(async cache=>{
    const hit = await cache.match(cacheKey);
    if (hit && !hit.redirected) return hit;
    return fetch(e.request);
  }));
});
