// Shared fixtures. Every test gets a page that
//  - fails the test on any script error, console error or broken file on our own site,
//  - never reaches the internet: other hosts get an empty page, so outside links can be clicked without network,
//  - may read and write the clipboard (for the copy buttons).
const base = require('@playwright/test');

// The site under test: the local server (E2E_PORT, default 8090) or, with BASE_URL, an already deployed site
const ORIGIN = process.env.BASE_URL ? new URL(process.env.BASE_URL).origin : `http://127.0.0.1:${+process.env.E2E_PORT || 8090}`;
const SITE = `${ORIGIN}/post-quantum-blockchains/`;

/* The built site on disk, for a test that reads its files. The published site has none (live-smoke.yml, job "fresh": 12 such tests were red after
   0.7.63 with nothing wrong on the site), so there the test is skipped and says why; every build runs it before it can be released. Call it inside a test. */
const NO_COPY = 'reads or changes the built copy; run on every build before a release, the published site has no such copy';
const builtDir = () => { base.test.skip(!!process.env.BASE_URL, NO_COPY); return require('path').resolve(__dirname, process.env.SERVE_DIR || '../../_serve', 'post-quantum-blockchains'); };

// Off CI the web fonts are answered with DejaVu (tests/e2e/fonts, Latin subset, its license beside it), the font that Firefox
// and WebKit on Linux, the CI machines, fall back to when Google Fonts are blocked. A run on a Mac then lays text out as wide
// as CI does: in 0.7.5 the 16:9 comparisons fit with the Mac's fallback (Helvetica) and not with CI's, which only CI found.
// In CI (CI=true) the web fonts are blocked and each engine falls back on its own, as before; FALLBACK_FONTS=<folder> picks
// another folder of the same four files, FALLBACK_FONTS= (empty) turns the stand-in off.
const FB = process.env.FALLBACK_FONTS ?? (process.env.CI ? '' : require('path').join(__dirname, 'fonts')), FB_HOST = 'fonts.gstatic.com', FB_DIR = '/pq-fallback/'; // the host the site's font-src allows
const FB_CSS = [['Inter', 'DejaVuSans'], ['Space Grotesk', 'DejaVuSans'], ['JetBrains Mono', 'DejaVuSansMono']].map(([fam, f]) =>
  `@font-face{font-family:'${fam}';font-weight:100 550;src:url(https://${FB_HOST}${FB_DIR}${f}.ttf)}@font-face{font-family:'${fam}';font-weight:551 900;src:url(https://${FB_HOST}${FB_DIR}${f}-Bold.ttf)}`).join('');
const outside = (route) => {
  const url = new URL(route.request().url());
  if (FB && url.hostname === 'fonts.googleapis.com') return route.fulfill({ status: 200, contentType: 'text/css', body: FB_CSS }); // the images drawn in the browser (cards.js)
  if (FB && url.hostname === FB_HOST && url.pathname.startsWith(FB_DIR)) return route.fulfill({ status: 200, contentType: 'font/ttf', path: require('path').join(FB, url.pathname.slice(FB_DIR.length)) });
  return route.request().resourceType() === 'document'
    ? route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>outside</title>' })
    : route.fulfill({ status: 200, contentType: { stylesheet: 'text/css', script: 'text/javascript', font: 'font/woff2' }[route.request().resourceType()] || 'text/plain', body: '' });
};

const test = base.test.extend({
  lang: async ({}, use, info) => use(info.project.metadata.lang),
  // a site path in the test's language: u('method/') is /zh/method/ in a Chinese run
  u: async ({ lang }, use) => use((p = '') => (lang === 'zh' ? 'zh/' : '') + p),
  phone: async ({ isMobile }, use) => use(!!isMobile),
  // true in the four runs that a file of FOUR (playwright.config.js) leaves out: a group inside a both-language file that has
  // no words to check skips itself with it. E2E_ALL=1 runs it everywhere
  secondLanguage: async ({}, use, info) => use(process.env.E2E_ALL !== '1' && ['en-phone', 'zh-desktop', 'webkit-zh-iphone', 'firefox-en-desktop'].includes(info.project.name)),
  page: async ({ page, context, browserName }, use, info) => {
    const errors = [];
    // WebKit cannot scroll an element inside a section drawn lazily (content-visibility: auto) into view for a click, so the lazy
    // drawing is switched off there; the same pages are tested with lazy drawing in Chromium and Firefox
    if (browserName === 'webkit') await page.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '*{content-visibility:visible !important}'; document.head.appendChild(s); }); });
    // Firefox and WebKit have no clipboard permission to grant; their copy buttons are tested without reading it back
    try { await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN }); } catch (e) { /* not supported by this engine */ }
    await context.route((url) => url.origin !== ORIGIN, outside);
    // 0.7.44: the site's fonts are its own files. Off CI the wide font takes their names (declared after them, it wins); in CI the engine falls
    // back to it by itself. page.ownFonts = true, set before the first goto, keeps the real files (own-fonts.spec.js)
    await context.route(/\/assets\/fonts\/[^/]+\.woff2$/, (route) => (page.ownFonts ? route.continue() : route.abort()));
    if (FB) await page.addInitScript((css) => { document.addEventListener('DOMContentLoaded', () => { if (window.__ownFonts) return; const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }); }, FB_CSS);
    // E2E_SLOW=<ms>: the page's frames and timers come that much late, as on a crowded machine (the cloud drew no frame for 400 ms between two scrolls).
    // A test that is right passes with it too: E2E_SLOW=400 shows in a minute what the cloud shows once in three runs (12-30, P375)
    if (+process.env.E2E_SLOW) await page.addInitScript((ms) => { const raf = window.requestAnimationFrame.bind(window), later = window.setTimeout.bind(window);
      window.requestAnimationFrame = (f) => raf(() => later(() => f(performance.now()), ms)); window.setTimeout = (f, n, ...a) => later(f, (+n || 0) + ms, ...a); }, +process.env.E2E_SLOW);
    // (an empty 200 with the right type, not a 204: WebKit logs an error for a stylesheet that is not text/css)
    // (WebKit on Linux writes "<address> due to access control checks" when the test opens the next page while the old one is just asking for a file
    // of our own, which needs no such check. Left out only between that step and the new page's arrival. 0.7.41's sixth cloud run: find.json)
    let leaving = false; page.on('framenavigated', (f) => { if (f === page.mainFrame()) leaving = false; });
    // (0.7.44: and the same words for each font file kept from the page above, whichever port the test serves it on; own-fonts.spec.js keeps the real files)
    // (0.7.45: WebKit answers a request to the page's own store with "Context is stopped" when the reader is already leaving; nobody can catch it, and the page it speaks of is gone)
    page.on('pageerror', (e) => { if (NO_FADE.test(e.message)) return; if (browserName === 'webkit' && /^(InvalidStateError: )?Context is stopped\.?$/.test(e.message)) return; if (!page.ownFonts && browserName === 'webkit' && /\/assets\/fonts\/[^/]+\.woff2 due to access control checks/.test(e.message)) return; if (!(leaving && browserName === 'webkit' && / due to access control checks/.test(e.message) && e.message.includes(new URL(ORIGIN).host))) errors.push(`script error: ${e.message}`); });
    // (Firefox reports a stand-in font download it abandons when a test moves on, and each of the site's font files kept from it above)
    page.on('console', (m) => { if (m.type() === 'error' && !NO_FADE.test(m.text()) && !/status of 404|Failed to load resource|CORS request did not succeed/.test(m.text()) && !(!page.ownFonts && /downloadable font: download failed[^]*\/assets\/fonts\//.test(m.text())) && !(FB && m.text().includes(`${FB_HOST}${FB_DIR}`))) errors.push(`console: ${m.text()}`); });
    page.on('response', (r) => {
      const t = r.request().resourceType();
      if (process.env.E2E_NO_IMAGES && /\/(og|charts|flash|board)\/.*\.(png|svg)$/.test(r.url())) return; // a local build without the images that only the cloud draws
      if (r.url().startsWith(ORIGIN) && r.status() >= 400 && t !== 'document') errors.push(`${r.status()} ${t} ${r.url()}`);
    });
    // app.js is asked for after the first paint (page.html); here the fonts answer at once, so "load" can come before it has
    // run. Every navigation waits until the page says it is ready (data-app is no longer "wait"), as long as "load" used to
    // wait for the deferred script (up to 30 s, as a busy CI machine can take longer than 5 s).
    // page.noReadyWait = true keeps a test on the page before app.js arrives.
    // (a locator, not waitForFunction: that evaluates a string in the page, which the site's script policy rightly refuses)
    const ready = () => (page.noReadyWait ? null : page.locator('html:not([data-app="wait"])').waitFor({ state: 'attached', timeout: 30000 }).catch(async () => {
      if (!page.isClosed() && await page.locator('html[data-app="wait"]').count().catch(() => 0)) errors.push(`the page never said it was ready: ${page.url()}`); // 12-29: this was swallowed, and the test failed later on something else
    }));
    for (const m of ['goto', 'reload', 'goBack', 'goForward', 'waitForURL', 'waitForLoadState']) {
      const f = page[m].bind(page);
      // (WebKit on Linux now and then fails to open a page with "WebKit encountered an internal error" (one of the three cloud runs of 12-30): asked once more, for these words only, and each time noted: table-reporter.js counts them)
      const go = (...a) => f(...a).catch((e) => { if (browserName === 'webkit' && m === 'goto' && /WebKit encountered an internal error/.test(e.message)) { info.annotations.push({ type: 'reopened', description: String(a[0]) }); return f(...a); } throw e; });
      page[m] = async (...a) => { leaving = true; const r = await go(...a).finally(() => { leaving = false; }); await ready(); return r; };
    }
    // a wait is over when the page's own clock says so too, and it has drawn since: on a busy machine the test looked before the page had done anything
    // (12-30). A page that is leaving, or whose clock stands still, holds the test up 5 s at most
    const wait = page.waitForTimeout.bind(page);
    page.waitForTimeout = async (ms) => { await wait(ms); if (ms < 50) return; /* the pace of a finger, not a wait for the page */ let over = false; await Promise.race([onPageClock(page, 0).catch(() => {}), (async () => { for (let i = 0; i < 50 && !over; i++) await wait(100).catch(() => {}); })()]); over = true; };
    await use(page);
    base.expect(errors, `no errors on ${info.title}${errors.length ? `: ${errors.slice(0, 5).join(' | ').slice(0, 900)}` : ''}`).toEqual([]);
  },
});
const expect = base.expect;

// Wait for ms on the page's own clock, then two frames. The page's timers run in order, so whatever it had set for an earlier moment has run by
// then, however slow the machine; the test's own clock (waitForTimeout) can be ahead of a page that is still busy (P375).
const onPageClock = (page, ms) => page.evaluate((n) => new Promise((done) => { setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => done())), n); }), ms);

// A site page's own address, without the origin: "/post-quantum-blockchains/zh/method/"
const pathOf = (page) => new URL(page.url()).pathname;

// Visible elements a keyboard user can reach with Tab, each tagged with data-e2e="<n>".
async function tagFocusable(page) {
  return page.evaluate(() => {
    const sel = 'a[href], button:not([disabled]), input:not([type=hidden]):not([disabled]), select, textarea, summary, [tabindex]:not([tabindex="-1"])';
    const shown = (el) => {
      if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
      for (let d = el.parentElement.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) {
        if (!d.open && !(el.tagName === 'SUMMARY' && el.parentElement === d)) return false;
      }
      const r = el.getBoundingClientRect(), s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const els = [...document.querySelectorAll(sel)].filter((el) => shown(el) && !el.closest('#pop'));
    els.forEach((el, i) => el.setAttribute('data-e2e', String(i)));
    return els.length;
  });
}

// Presses Tab until focus has visited every tagged element (or a limit), and returns the ones never reached.
async function tabThrough(page, n) {
  await page.evaluate(() => {
    window.__reached = new Set();
    document.addEventListener('focusin', (e) => { const t = e.target.closest('[data-e2e]'); if (t) window.__reached.add(t.dataset.e2e); }, true);
    document.activeElement && document.activeElement.blur();
    window.scrollTo(0, 0);
  });
  for (let i = 0; i < n + 40; i++) {
    await page.keyboard.press('Tab');
    if (i % 25 === 24 && (await page.evaluate((m) => window.__reached.size >= m, n))) break;
  }
  return page.evaluate((m) => {
    const missed = [];
    for (let i = 0; i < m; i++) if (!window.__reached.has(String(i))) {
      const el = document.querySelector(`[data-e2e="${i}"]`);
      missed.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className ? '.' + String(el.className).split(' ')[0] : ''} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40)}"`);
    }
    return missed;
  }, n);
}

// Every outside link opens in a new tab and doesn't pass the page to it; one of them is clicked to prove it.
async function outsideLinks(page) {
  const bad = await page.evaluate((origin) => [...document.querySelectorAll('a[href]')]
    .filter((a) => a.href.startsWith('http') && new URL(a.href).origin !== origin)
    .filter((a) => a.target !== '_blank' || !/noopener/.test(a.rel))
    .map((a) => a.href), ORIGIN);
  expect(bad, 'outside links without target=_blank rel=noopener').toEqual([]);
  const link = page.locator(`a[target=_blank][href^="http"]:not([href^="${ORIGIN}"]):visible`).first();
  if (await link.count()) {
    const [tab] = await Promise.all([page.context().waitForEvent('page'), link.click()]);
    await tab.waitForURL(/^https?:/); // WebKit reports an empty address until the new tab has started loading
    expect(new URL(tab.url()).origin).not.toBe(ORIGIN);
    await tab.close();
    expect(page.url().startsWith(ORIGIN)).toBe(true);
  }
}

// Every link to our own site answers 200, and every "#id" on this page has its target.
async function ownLinks(page, request) {
  const { urls, anchors } = await page.evaluate((origin) => {
    const as = [...document.querySelectorAll('a[href]')].map((a) => a.href).filter((h) => h.startsWith(origin));
    const here = location.origin + location.pathname;
    const anchors = as.filter((h) => h.startsWith(here + '#')).map((h) => decodeURIComponent(h.split('#')[1]).split('?')[0]).filter(Boolean);
    return { urls: [...new Set(as.map((h) => h.split('#')[0]))], anchors: [...new Set(anchors)] };
  }, ORIGIN);
  const broken = [];
  for (const u of urls) { const r = await request.get(u); if (r.status() !== 200) broken.push(`${r.status()} ${u}`); }
  expect(broken, 'links to our own pages').toEqual([]);
  const missing = await page.evaluate((ids) => ids.filter((id) => !document.getElementById(id)), anchors);
  expect(missing, 'in-page anchors without a target').toEqual([]);
  return urls.length;
}

// What a reader sees, with elements marked as another language taken out
async function visibleText(page) {
  return page.evaluate(() => {
    const c = document.body.cloneNode(true);
    c.querySelectorAll('script, style, svg, [lang], [hidden]').forEach((e) => e.remove());
    return c.innerText || c.textContent;
  });
}

// Opens everything that folds: details, "show all", list folds, row "More" buttons
async function openEverything(page) {
  await page.evaluate(() => {
    document.querySelectorAll('details').forEach((d) => { d.open = true; });
    const all = document.querySelector('#showall button[aria-expanded="false"]'); if (all) all.click();
    document.querySelectorAll('[data-fold][aria-expanded="false"]').forEach((b) => b.click());
  });
}

// 0.7.41: a second page of the test's browser on which a script may really fail (the shared page fails the test on any error), and what
// goes out when it does. broken: [part of a file's address, code added at its end], or [part, null] for a file that never arrives.
// The counting script of the marker page is answered by a stand-in that sends what the real one reads: the page's address and referrer
// (it is put in when the site was built without --analytics). how: "" answers, "blocked" refuses, "hang" never answers.
// (The page's own visit count, there when the site was built with --analytics, is left out.)
// sent: every request of the marker page and every one to another host, with address, referrer and body; counts: what the counter got.
async function brokenPage(page, broken, how = '') {
  await page.context().clearPermissions(); // WebKit has no clipboard permission, and opens no second page while one is asked for
  const p = await page.context().newPage(), sent = [], counts = [], frame = (r) => { try { return r.frame(); } catch (e) { return null; } };
  const [part, code] = broken;
  await p.route((url) => url.origin === ORIGIN && url.pathname.includes(part), async (route) => {
    if (code === null) return route.abort();
    const r = await route.fetch();
    return route.fulfill({ response: r, body: (await r.text()) + '\n;' + code });
  });
  const TAG = 'https://static.cloudflareinsights.com/beacon.min.js', RUM = 'https://cloudflareinsights.com/cdn-cgi/rum';
  await p.route((url) => url.href.startsWith(SITE + '_/err/'), async (route) => {
    const r = await route.fetch(), b = await r.text();
    return route.fulfill({ response: r, body: b.includes(TAG) ? b : b.replace('</body>', `<script type="module" src="${TAG}"></script></body>`) });
  });
  await p.route((url) => url.href.startsWith(TAG), (route) => (frame(route.request()) === p.mainFrame() ? outside(route) : how === 'blocked' ? route.abort() : how === 'hang' ? undefined
    : route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: `fetch("${RUM}",{method:"POST",body:JSON.stringify({location:location.href,referrer:document.referrer})})` })));
  await p.route((url) => url.href.startsWith(RUM), (route) => { counts.push(JSON.parse(route.request().postData())); return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } }); });
  p.on('request', (r) => { if (frame(r) !== p.mainFrame() || !r.url().startsWith(ORIGIN)) sent.push(`${r.url()} ${r.headers().referer || ''} ${r.postData() || ''}`); });
  return { p, sent, counts };
}

// one order of the chain list: a menu under the button on a computer, a sheet from the bottom on a phone (0.7.43)
const SORTS = ':is(#sortdd .dd-list:not([hidden]), .dd-pop.dd-sheet:not([hidden]) [role=listbox])';
async function pickSort(page, opt) { await page.locator('#sortdd .dd-btn').click(); await page.locator(`${SORTS} [role=option]${opt}`).first().click(); }

// the theme switch: a button of the header, on a phone too (0.7.60)
/* a press where the button stands: from Playwright 1.66 its own click() first scrolls the page by the height of the top bar, which no reader's press does */
async function pressAt(page, sel) { const r = await page.locator(sel).boundingBox(); await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); }
async function flipTheme(page) { await pressAt(page, '#theme'); }
/* the words a browser writes when it leaves out the fade between two pages (the tab is hidden, or the next page has none): nothing a reader sees */
const NO_FADE = /ViewTransition/;

/* long enough for what a press starts, then until every panel has stood where it is for 8 frames in a row (5 s at most): on a busy cloud machine a sheet
   had not begun to slide 300 ms after the press, so "no slide is running" was true too early (27 December). Everything that measures a panel waits with this */
const settle = async (page) => { await page.waitForTimeout(300); await page.evaluate(() => new Promise((ok) => {
  const end = performance.now() + 5000, at = () => [...document.querySelectorAll('#fsheet, .dd-pop, .dd-top, .menu-pop, .share-pop, .sp-top, #fd-l, main')].map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.height)}`; }).join();
  let was = '', n = 0; const look = () => { const x = at(); n = x === was ? n + 1 : 0; was = x; if (n >= 8 || performance.now() > end) ok(); else requestAnimationFrame(look); }; look(); })); };

module.exports = { NO_FADE, pressAt, onPageClock, settle, SORTS, pickSort, flipTheme, brokenPage, test, expect, ORIGIN, SITE, NO_COPY, builtDir, pathOf, tagFocusable, tabThrough, outsideLinks, ownLinks, visibleText, openEverything };
