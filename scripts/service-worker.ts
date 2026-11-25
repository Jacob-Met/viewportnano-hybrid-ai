export const workerBuildToken='@VIEWPORTNANO_BUILD@';

export function serviceWorkerTemplate(required:readonly string[],assets:readonly string[]):string{
 return `const CACHE='viewportnano-${workerBuildToken}';const REQUIRED=${JSON.stringify(required)};const ASSETS=new Set(${JSON.stringify(assets)});
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(REQUIRED)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('viewportnano-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin||(!ASSETS.has(u.pathname)&&e.request.mode!=='navigate'))return;e.respondWith((async()=>{
 const cache=await caches.open(CACHE).catch(()=>null);const hit=cache?await cache.match(e.request).catch(()=>undefined):undefined;if(hit)return hit;
 try{const response=await fetch(e.request);if(response.ok&&cache&&ASSETS.has(u.pathname)&&!u.search)e.waitUntil(cache.put(e.request,response.clone()).catch(()=>{}));return response;}
 catch{if(e.request.mode==='navigate'&&cache&&(!ASSETS.has(u.pathname)||u.pathname==='/'||u.pathname==='/index.html')){const shell=await cache.match('/index.html').catch(()=>undefined);if(shell)return shell;}return Response.error();}
})());});`;
}
