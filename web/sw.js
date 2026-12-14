const shell = new URL('app.html', self.registration.scope).href;
const cacheName = `eql-map-tools-shell-2:${self.registration.scope}`;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache=>cache.add(new Request(shell,{cache:'reload'}))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', event => event.waitUntil(Promise.all([
  caches.delete(`eql-map-tools-shell-1:${self.registration.scope}`), self.clients.claim(),
])));
self.addEventListener('fetch', event => {
  const {request}=event;
  const url=new URL(request.url);
  if (url.href.startsWith(new URL('maps/',self.registration.scope).href)) {
    // No Cache Storage entry, even when installed. Do not reuse the HTTP cache.
    event.respondWith(fetch(request,{cache:'no-store'}));return;
  }
  if (request.mode==='navigate' && (url.href===shell || url.href===self.registration.scope)) {
    event.respondWith((async()=>{
      try {
        const response=await fetch(request,{cache:'no-cache'});
        if (url.href===shell && response.ok) await caches.open(cacheName).then(cache=>cache.put(shell,response.clone())).catch(()=>{});
        return response;
      } catch {return await caches.match(shell) || Response.error();}
    })());
  }
});
