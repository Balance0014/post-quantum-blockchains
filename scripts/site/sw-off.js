/* The switch-off worker (build_site.py --no-sw ships this as sw.js): a browser that has the site's service worker asks for sw.js
   on its next visit, gets this one, which deletes every cache, unregisters itself and reloads the open pages. Pages built with
   --no-sw register nothing. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  try { for (const k of await caches.keys()) if (k.startsWith("pq-")) await caches.delete(k); } catch (x) { /* no cache */ }
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url).catch(() => {});
})()));
