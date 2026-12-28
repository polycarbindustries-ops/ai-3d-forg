const VERSION="titan-shell-v6-disabled",SHELL_CACHE=VERSION,ASSET_CACHE="titan-static-v6-disabled",MAX_STATIC_ENTRIES=45;
const SHELL=["./","./index.html"];
self.addEventListener("install",event=>{event.waitUntil(caches.open(SHELL_CACHE).then(cache=>cache.addAll(SHELL)).catch(()=>{}));self.skipWaiting();});
self.addEventListener("activate",event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>![SHELL_CACHE,ASSET_CACHE].includes(key)).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=="GET"||url.origin!==self.location.origin||url.pathname.includes("/api/"))return;
  if(request.mode==="navigate"){
    event.respondWith(fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(SHELL_CACHE).then(cache=>cache.put(request,copy));}return response;}).catch(async()=>await caches.match(request)||await caches.match("./index.html")||Response.error()));
    return;
  }
  if(!/\\.(?:js|css|svg|png|webp|woff2?)$/i.test(url.pathname))return;
  event.respondWith((async()=>{
    const cache=await caches.open(ASSET_CACHE);
    try{
      const response=await fetch(request,{cache:"no-cache"});
      if(response.ok&&response.type!=="opaque"){
        await cache.put(request,response.clone());
        const keys=await cache.keys();
        for(const key of keys.slice(0,Math.max(0,keys.length-MAX_STATIC_ENTRIES)))await cache.delete(key);
      }
      return response;
    }catch{
      return await cache.match(request)||Response.error();
    }
  })());
});
