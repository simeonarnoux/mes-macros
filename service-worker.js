// Mes Macros • une même version des scripts et du catalogue, même hors connexion.
const PREFIX = 'mes-macros-' + self.registration.scope + '-';
const CACHE = PREFIX + '4.0';
const FILES = ['./','./index.html','./style.css?v=3.5','./interface.css?v=4.0','./aliments.js?v=3.1',
  './roles.js?v=3.3','./catalogue.js?v=4.0','./repas.js?v=4.0','./import-aliments.js?v=4.0','./cuisine.js?v=4.0','./composition.js?v=4.0','./cuisine.css?v=4.0','./fiche.js?v=4.0',
  './celebrations.css?v=3.5','./celebrations.js?v=4.0','./script.js?v=4.0',
  './manifest.json','./apple-touch-icon.png','./icon-192.png?v=3.5.1','./icon-512.png?v=3.5.1','./interface.ttf'];
const URLS=FILES.map(p=>new URL(p,self.registration.scope).href);
self.addEventListener('install', event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(URLS.map(url=>new Request(url,{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    for(const k of keys) {
      if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);
      if(/^mes-macros-v2(\.|$)/.test(k)){
        const old=await caches.open(k);
        if(await old.match(new URL('index.html',self.registration.scope).href))await caches.delete(k);
      }
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||!req.url.startsWith(self.registration.scope))return;
  const url=new URL(req.url);
  const main=req.mode==='navigate' && [self.registration.scope,new URL('index.html',self.registration.scope).href].includes(url.origin+url.pathname);
  if(!main&&!URLS.includes(req.url))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const cached=await cache.match(main?URLS[1]:req.url);
    return cached||fetch(req);
  })());
});
