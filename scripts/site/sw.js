/* The site's service worker (12-16). It only makes the host's rare bad answers harmless: GitHub Pages now and then answers a page
   with a 5xx or a 429, or not at all, and the visitor then sees the host's bare error page, or a white one, instead of ours.
   Pages: network first, always. A 5xx, a 429, a network error or no answer is asked again once (a second request is also sent
   after 2.5 s without an answer, and the first stays alive: a slow connection still wins). A slow answer is not a failure: while
   a navigation waits the browser keeps showing the previous page. Only when both tries have failed (or no answer came at all: 25 s)
   is a small built-in page shown in the visitor's language and theme with a "Try again" button; if this browser has a saved
   copy of the page it is shown instead, as soon as both tries have failed or after 8 s without an answer, with one line on top
   that says it is a saved copy and from when. An old copy is never shown while the network works: the data changes daily.
   A normal 404 passes through unchanged. Every cache call fails soft: a cache that throws never turns into a browser error.
   Files under assets/: network first, from the cache when the network fails. The fonts (assets/fonts/): from the cache first, for good; their
   names change with their bytes (0.7.44).
   The cache is small (PAGES pages, ASSETS files) and versioned with the build; older versions are deleted when this one starts.
   Switch it off: build with `python3 scripts/build_site.py --no-sw`; that ships scripts/site/sw-off.js as sw.js (it deletes every
   cache, unregisters itself and reloads the open pages) and no page registers a worker any more. If navigator.serviceWorker is
   missing or registration fails nothing changes: the page never depends on the worker. */
const VERSION = "__VERSION__", PAGES = 40, ASSETS = 160, WAIT = 25000, WAIT_COPY = 8000, HEDGE = 2500;
const PC = "pq-pages-" + VERSION, AC = "pq-assets-" + VERSION, FC = "pq-fonts";
const scope = new URL(self.registration.scope).pathname;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  try { for (const k of await caches.keys()) if (k.startsWith("pq-") && k !== PC && k !== AC && k !== FC) await caches.delete(k); } catch (x) { /* no cache: nothing to clean */ }
  try { if (self.registration.navigationPreload) await self.registration.navigationPreload.enable(); } catch (x) { /* not supported */ }
  await self.clients.claim();
})()));

const bad = (r) => !r || (r.type !== "opaqueredirect" && (r.status >= 500 || r.status === 429));
async function trim(cache, max) { const ks = await cache.keys(); for (let i = 0; i < ks.length - max; i++) await cache.delete(ks[i]); }
/* the cache, or null: opening it can throw (storage full, blocked, corrupt) and the page must not depend on it */
const open = async (name) => { try { return await caches.open(name); } catch (x) { return null; } };
const find = async (c, req, o) => { try { return c ? (await c.match(req, o)) || null : null; } catch (x) { return null; } };

/* the page's fresh answer, or null after WAIT ms or when both tries failed */
function fresh(req, wait, pre) {
  return new Promise((resolve) => {
    let done = false, tries = 0, failed = 0, retried = false;
    const fin = (r) => { if (!done) { done = true; resolve(r); } };
    const attempt = () => {
      tries++;
      (tries === 1 && pre ? pre.then((r) => r || fetch(req)) : fetch(req)).then((r) => { if (!bad(r)) fin(r); else miss(); }, miss);
    };
    const retry = () => { if (!retried && !done) { retried = true; attempt(); } };
    const miss = () => { failed++; if (!retried) setTimeout(retry, 300); else if (failed >= tries) fin(null); };
    attempt();
    setTimeout(retry, HEDGE);
    setTimeout(() => fin(null), wait);
  });
}

const FALLBACK = (zh, home) => `<!doctype html><html lang="${zh ? "zh-Hans" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${zh ? "暂时打不开" : "Cannot load right now"}</title>
<script>var t=null;try{t=localStorage.getItem("pq-theme")}catch(e){}document.documentElement.setAttribute("data-theme",t==="light"?"light":"dark")</script>
<style>html{background:#0d0c13;color:#ece9ff;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}html[data-theme=light]{background:#f2f2f7;color:#14131f}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box}main{max-width:420px}h1{font-size:22px;margin:0 0 8px}p{margin:0 0 20px;opacity:.8}button,a.b{font:inherit;display:inline-block;padding:11px 20px;min-height:44px;box-sizing:border-box;border-radius:999px;border:1px solid #8c7de4;background:#643fd1;color:#fff;cursor:pointer;text-decoration:none;margin-right:8px}a.b{background:none;color:inherit}</style></head><body><main>
<h1>${zh ? "暂时打不开这个页面" : "This page cannot load right now"}</h1><p>${zh ? "网站所在的服务器刚才没有回应，数据没有丢。过几秒再试一次。" : "The server that hosts the site did not answer just now. Nothing is lost; try again in a few seconds."}</p>
<button type="button" onclick="location.reload()">${zh ? "再试一次" : "Try again"}</button><a class="b" href="${home}">${zh ? "回首页" : "Home"}</a></main></body></html>`;

/* the saved copy with its line on top: when it was saved (the visitor's own clock) and a link that loads the page again */
function labelled(old, req, zh) {
  const at = Number(old.headers.get("x-pq-saved")) || 0;
  return old.text().then((html) => {
    let when = "";
    try { when = new Intl.DateTimeFormat(zh ? "zh-CN" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(at)); } catch (x) { when = new Date(at).toString(); }
    const u = req.url.split("#")[0];
    const line = zh ? `这是 ${when} 存下的页面，服务器刚才没有回应。<a href="${u}" style="color:#fff;text-decoration:underline;margin-left:.5em">重新加载</a>` : `Saved copy from ${when}. The server did not answer. <a href="${u}" style="color:#fff;text-decoration:underline;margin-left:.5em">Reload</a>`;
    const bar = `<p id="pq-saved" role="status" style="margin:0;padding:10px 16px;background:#2a2938;color:#fff;font:14px/1.4 system-ui,sans-serif;text-align:center">${line}</p>`;
    const out = /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (m) => m + bar) : bar + html;
    return new Response(out, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  });
}

async function page(e) {
  const req = e.request, zh = new URL(req.url).pathname.startsWith(scope + "zh/");
  const c = await open(PC), old = await find(c, req.url, { ignoreSearch: true });
  const r = await fresh(req, old ? WAIT_COPY : WAIT, e.preloadResponse);
  if (r) {
    if (c && r.status === 200 && r.type === "basic" && /text\/html/.test(r.headers.get("content-type") || "")) {
      e.waitUntil(r.clone().text().then((t) => { const h = new Headers({ "content-type": "text/html; charset=utf-8", "x-pq-saved": String(Date.now()) }); return c.put(req.url, new Response(t, { headers: h })).then(() => trim(c, PAGES)); }).catch(() => {}));
    }
    return r;
  }
  if (old) { try { return await labelled(old, req, zh); } catch (x) { /* unreadable copy: the built-in page */ } }
  return new Response(FALLBACK(zh, scope + (zh ? "zh/" : "")), { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

async function asset(e) {
  const req = e.request, c = await open(AC);
  try {
    const r = await fetch(req);
    /* a retry address ("?r=...", scripts/site/fail.js) is new each time: never stored, so retries do not fill the cache */
    if (c && r.status === 200 && !new URL(req.url).searchParams.has("r")) e.waitUntil(c.put(req, r.clone()).then(() => trim(c, ASSETS)).catch(() => {}));
    else if (bad(r)) { const old = await find(c, req); if (old) return old; }
    return r;
  } catch (x) {
    const old = await find(c, req);
    if (old) return old;
    throw x;
  }
}

async function font(e) {
  const req = e.request, c = await open(FC), old = await find(c, req);
  if (old) return old;
  const r = await fetch(req);
  if (c && r.status === 200) e.waitUntil(c.put(req, r.clone()).then(() => trim(c, 12)).catch(() => {}));
  return r;
}

self.addEventListener("fetch", (e) => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== "GET" || u.origin !== self.location.origin || !u.pathname.startsWith(scope)) return;
  /* llms.txt, zh/llms.txt, sitemap.xml, sitemap-designers.xml and the data files are plain files that people and crawlers open on their own: never saved,
     never answered with the HTML error page or a saved copy; the browser asks the host every time */
  if (/\.(txt|xml|json|csv)$/.test(u.pathname)) return;
  if (req.mode === "navigate") e.respondWith(page(e));
  else if (u.pathname.startsWith(scope + "assets/fonts/")) e.respondWith(font(e));
  else if (u.pathname.startsWith(scope + "assets/")) e.respondWith(asset(e));
});
