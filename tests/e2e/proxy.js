// A small proxy in front of the site for the tests that hold back, break or slow down what the host sends (first-paint.spec.js,
// host-errors.spec.js): the site passed on as it is, except for what a test sets in site.rules.
const http = require('http');
const { test: base } = require('@playwright/test');

const UPSTREAM = `http://127.0.0.1:${+process.env.E2E_PORT || 8090}`;
const BASE = '/post-quantum-blockchains/';

/* the site, passed on as it is, except for what a test holds back or breaks (rules, changed from the test) */
function startProxy() {
  const rules = { delay: [], stall: false, fail: [], seen: [], doc: null, replace: {}, upstream: '', release: null, down: false };
  const srv = http.createServer(async (req, res) => {
    try {
      const url = req.url;
      rules.seen.push(url);
      if (rules.down) { req.socket.destroy(); return; } // no connection at all (the browser's own offline switch does not reach a service worker's requests)
      const hit = (list) => list.find((r) => url.includes(r.match));
      const isDoc = /\/(\?[^/]*)?$/.test(url.split('#')[0]) && /text\/html/.test(req.headers.accept || '');
      // a page's HTML that the host answers badly: doc = { when: (path) => bool, status } or { when, hang: ms }
      if (isDoc && rules.doc && rules.doc.when(url) && rules.doc.slow) await new Promise((ok) => setTimeout(ok, rules.doc.slow)); // a slow host: the answer is the real one
      else if (isDoc && rules.doc && rules.doc.when(url)) {
        if (rules.doc.hang) { await new Promise((ok) => setTimeout(ok, rules.doc.hang)); res.destroy(); return; }
        res.writeHead(rules.doc.status, { 'content-type': 'text/plain' }); res.end(rules.doc.status === 429 ? 'Too Many Requests' : 'Service Unavailable'); return;
      }
      if (rules.replace[url.split('?')[0]]) { res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }); res.end(rules.replace[url.split('?')[0]]); return; }
      const d = hit(rules.delay);
      if (d) await new Promise((ok) => setTimeout(ok, d.ms));
      const f = hit(rules.fail);
      if (f && (f.times == null || f.times-- > 0)) { res.writeHead(f.status || 404, { 'content-type': 'text/plain' }); res.end('no'); return; }
      const r = await fetch((rules.upstream || UPSTREAM) + url, { headers: { 'accept-encoding': 'identity' } });
      let body = Buffer.from(await r.arrayBuffer());
      if (rules.inject && /text\/html/.test(r.headers.get('content-type') || '') && r.status === 200) body = Buffer.from(body.toString('utf8').replace('</body>', rules.inject + '</body>'));
      const type = r.headers.get('content-type') || 'application/octet-stream';
      // a new release going live (release-swap.spec.js): rules.release(path, text) returns the changed text of a page, script, style, worker or data file
      if (rules.release && /text|javascript|json|css/.test(type) && r.status === 200) body = Buffer.from(rules.release(url.split('?')[0], body.toString('utf8')));
      res.writeHead(r.status, { 'content-type': type, 'cache-control': 'no-store', 'content-length': body.length });
      if (rules.stall && /text\/html/.test(type) && req.headers['sec-fetch-dest'] !== 'iframe') {
        // 60% in, but never inside the head (the 404 page's head, with its inline CSS, is most of its bytes): then a little into the body (WebKit paints a half-loaded page only once it holds a couple of hundred characters, which Chinese text reaches later)
        const bi = body.indexOf('<body');
        const cut = bi > 0 && bi > body.length * 0.4 ? bi + 2500 : Math.floor(body.length * 0.6);
        res.write(body.subarray(0, cut));
        await new Promise((ok) => setTimeout(ok, rules.stall));
        res.end(body.subarray(cut));
      } else res.end(body);
    } catch (e) { try { res.destroy(); } catch (x) { /* gone */ } }
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ srv, rules, origin: `http://127.0.0.1:${srv.address().port}` })));
}

const test = base.extend({
  lang: async ({}, use, info) => use(info.project.metadata.lang),
  u: async ({ lang }, use) => use((p = '') => (lang === 'zh' ? 'zh/' : '') + p),
  site: async ({ context, page }, use) => {
    const p = await startProxy();
    // the fonts: nothing outside reaches the internet; the stylesheet answers (empty) at once, unless this test holds it
    await context.route((url) => url.origin !== p.origin, async (route) => {
      const url = new URL(route.request().url());
      if (p.rules.fonts) await new Promise((ok) => setTimeout(ok, p.rules.fonts));
      await route.fulfill({ status: 200, contentType: route.request().resourceType() === 'stylesheet' ? 'text/css' : 'text/plain', body: '' }).catch(() => {});
    });
    await use(p);
    p.srv.closeAllConnections();
    p.srv.close();
  },
});


module.exports = { test, startProxy, BASE };
