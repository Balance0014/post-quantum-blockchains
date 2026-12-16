/* The site's service worker (12-16). It only makes the host's rare bad answers harmless: GitHub Pages now and then answers a page
   with a 5xx or a 429, or not at all, and the visitor then sees the host's bare error page, or a white one, instead of ours.
   Pages: network first, always. A 5xx, a 429, a network error or no answer is asked again once (a second request is also sent
   after 2.5 s without an answer, and the first stays alive: a slow connection still wins); after 4 s at most the last copy of
   that page this browser has is shown, else a small built-in page in the visitor's language and theme with a "Try again" button.
   An old copy is never shown while the network works: the data changes daily. A normal 404 passes through unchanged.
   Files under assets/: network first, from the cache when the network fails.
   The cache is small (PAGES pages, ASSETS files) and versioned with the build; older versions are deleted when this one starts.
   Switch it off: build with `python3 scripts/build_site.py --no-sw`; that ships scripts/site/sw-off.js as sw.js (it deletes every
   cache, unregisters itself and reloads the open pages) and no page registers a worker any more. If navigator.serviceWorker is
   missing or registration fails nothing changes: the page never depends on the worker. */
const VERSION = "__VERSION__", PAGES = 40, ASSETS = 160, WAIT = 4000, HEDGE = 2500;
const PC = "pq-pages-" + VERSION, AC = "pq-assets-" + VERSION;
const scope = new URL(self.registration.scope).pathname;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("pq-") && k !== PC && k !== AC) await caches.delete(k);
  await self.clients.claim();
})()));

const bad = (r) => !r || (r.type !== "opaqueredirect" && (r.status >= 500 || r.status === 429));
async function trim(cache, max) { const ks = await cache.keys(); for (let i = 0; i < ks.length - max; i++) await cache.delete(ks[i]); }

/* the page's fresh answer, or null after WAIT ms or when both tries failed */
function fresh(req) {
  return new Promise((resolve) => {
    let done = false, tries = 0, failed = 0, retried = false;
    const fin = (r) => { if (!done) { done = true; resolve(r); } };
    const attempt = () => {
      tries++;
      fetch(req).then((r) => { if (!bad(r)) fin(r); else miss(); }, miss);
    };
    const retry = () => { if (!retried && !done) { retried = true; attempt(); } };
    const miss = () => { failed++; if (!retried) setTimeout(retry, 300); else if (failed >= tries) fin(null); };
    attempt();
    setTimeout(retry, HEDGE);
    setTimeout(() => fin(null), WAIT);
  });
}

const FALLBACK = (zh, home) => `<!doctype html><html lang="${zh ? "zh-Hans" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${zh ? "暂时打不开" : "Cannot load right now"}</title>
<script>var t=null;try{t=localStorage.getItem("pq-theme")}catch(e){}document.documentElement.setAttribute("data-theme",t==="light"?"light":"dark")</script>
<style>html{background:#0d0c13;color:#ece9ff;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}html[data-theme=light]{background:#f8f8fb;color:#14131f}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box}main{max-width:420px}h1{font-size:22px;margin:0 0 8px}p{margin:0 0 20px;opacity:.8}button,a.b{font:inherit;display:inline-block;padding:11px 20px;min-height:44px;box-sizing:border-box;border-radius:999px;border:1px solid #8c7de4;background:#643fd1;color:#fff;cursor:pointer;text-decoration:none;margin-right:8px}a.b{background:none;color:inherit}</style></head><body><main>
<h1>${zh ? "暂时打不开这个页面" : "This page cannot load right now"}</h1><p>${zh ? "网站所在的服务器刚才没有回应，数据没有丢。过几秒再试一次。" : "The server that hosts the site did not answer just now. Nothing is lost; try again in a few seconds."}</p>
<button type="button" onclick="location.reload()">${zh ? "再试一次" : "Try again"}</button><a class="b" href="${home}">${zh ? "回首页" : "Home"}</a></main></body></html>`;

async function page(e) {
  const req = e.request, c = await caches.open(PC);
  const r = await fresh(req);
  if (r) {
    if (r.status === 200 && r.type === "basic" && /text\/html/.test(r.headers.get("content-type") || "")) e.waitUntil(c.put(req.url, r.clone()).then(() => trim(c, PAGES)));
    return r;
  }
  const old = await c.match(req.url, { ignoreSearch: true });
  if (old) return old;
  const zh = new URL(req.url).pathname.startsWith(scope + "zh/");
  return new Response(FALLBACK(zh, scope + (zh ? "zh/" : "")), { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

async function asset(e) {
  const req = e.request, c = await caches.open(AC);
  try {
    const r = await fetch(req);
    if (r.status === 200) e.waitUntil(c.put(req, r.clone()).then(() => trim(c, ASSETS)));
    else if (bad(r)) { const old = await c.match(req); if (old) return old; }
    return r;
  } catch (x) {
    const old = await c.match(req);
    if (old) return old;
    throw x;
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== "GET" || u.origin !== self.location.origin || !u.pathname.startsWith(scope)) return;
  if (req.mode === "navigate") e.respondWith(page(e));
  else if (u.pathname.startsWith(scope + "assets/")) e.respondWith(asset(e));
});
