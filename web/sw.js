// Retire old installed Map Tools shells so the site no longer serves them offline.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  const scope = self.registration.scope;
  const keys = await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith('eql-map-tools-') && key.endsWith(':'+scope)).map(key=>caches.delete(key)));
  await self.clients.claim();
  await self.registration.unregister();
})()));
