const prefix = 'openscoreflow:'+self.registration.scope+':';
const name = prefix+'421cdcb409541b78acee1f1d0467505b11e86f804b2d4a3de1c0ac2d1f676944';
const paths = ['index.html','OpenScoreFlow_Studio.html','manifest.webmanifest','icon.svg','version.json'];
const urls = paths.map(p=>new URL(p,self.registration.scope).href);
self.addEventListener('install', event=>event.waitUntil((async()=>{
  const cache=await caches.open(name);
  await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})));
  const bytes=await (await cache.match(urls[1])).arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  if (name!==prefix+hash) { await caches.delete(name); throw Error('Incomplete deployment'); }
})()));
self.addEventListener('message',e=>{if(e.data==='activate') self.skipWaiting();});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith(prefix)&&key!==name) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url); url.search='';
  if(e.request.method!=='GET') return;
  if(url.href===self.registration.scope) url.pathname+='index.html';
  if(!urls.includes(url.href)||url.href===urls[4]) return;
  e.respondWith(caches.open(name).then(async cache=>(await cache.match(url.href))||fetch(e.request)));
});
