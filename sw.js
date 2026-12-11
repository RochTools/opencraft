/* OpenCraft: minimal service worker (makes the app installable). Always uses the network, so updates are never stale. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',()=>{});
