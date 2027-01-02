// The reader's place never flashes (boss 12-03: switching 中文/English first showed the new page at the top, then jumped back).
// Every frame the browser renders after the navigation is sampled from the very start of the new document (an init script on
// requestAnimationFrame, which runs before each paint): a frame that shows the page (body not hidden) while the reader was
// mid-page must already be at the reader's place, never at the top. The same holds for Back and a reload, on every page type,
// and the theme is right from the first rendered frame.
const { test, expect, flipTheme } = require('./helpers');

const sample = () => {
  const fr = []; window.__fr = fr;
  const tick = () => {
    const b = document.body, de = document.documentElement;
    fr.push({ y: Math.round(window.scrollY), vis: !!b && !!document.getElementById('app') && getComputedStyle(b).visibility !== 'hidden', theme: de ? de.getAttribute('data-theme') : null }); // Firefox runs this before the root element exists
    if (fr.length < 240) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
// the frames that showed the page; none may sit near the top
const shownFrames = async (page) => { await page.waitForTimeout(1800); return (await page.evaluate(() => window.__fr)).filter((f) => f.vis); };

// where to put the reader on each page type (an element in the middle of the page), and a state to set first
const CASES = [
  { p: '', at: '#charts' },
  { p: '', at: '#tbody tr.row:nth-child(6)', q: '#chains?stage=5&sort=since_d' },
  { p: 'chains/ethereum/', at: '.timeline' },
  { p: 'x/', pick: true },
  { p: 'attention/', frac: 0.5 },
  // on a phone the charts start folded and the page is short: the reader opens them all first, and the open charts come back too
  { p: 'milestones/', frac: 0.7, unfold: true },
];

// the reader is back: the anchor is on screen (or, for a place given as a share of the page, well below the top)
const back = async (page, c) => { if (c.at) await expect(page.locator(c.at).first()).toBeInViewport(); else expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(300); };
async function goMid(page, u, c) {
  await page.goto(u(c.p + (c.q || '')));
  if (c.unfold) { for (const b of await page.locator('.mf:not(.open) .mf-b').all()) if (await b.isVisible()) await b.click(); c.opened = await page.locator('.mf.open').count(); }
  if (c.pick) {
    const o = await page.locator('.xbar [data-xc]:not([data-xc=""])').nth(1).getAttribute('data-xc'), phone = await page.locator('#fopen').isVisible();
    if (phone) await page.locator('#fopen').click();
    await page.locator('#pk-xc-b').click();
    await page.locator(`.xbar [data-xc="${o}"]`).click();
    if (phone) await page.locator('#xdone').click();
    c.picked = o;
    // the first month of this chain's posts that starts a screen down (0.7.68: in a new month the list opens with a month this chain has nothing in)
    const i = await page.locator('#xlist .xmon').evaluateAll((l) => l.findIndex((e) => e.offsetHeight && e.getBoundingClientRect().top + window.scrollY > 900));
    expect(i, 'a month a screen down').toBeGreaterThan(0);
    c.at = `#xlist .xmon:nth-of-type(${i + 1})`;
  }
  if (c.frac) await page.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), c.frac);
  else { await page.locator(c.at).first().scrollIntoViewIfNeeded(); await page.evaluate((s) => { const e = document.querySelector(s); window.scrollBy(0, e.getBoundingClientRect().top - 120); }, c.at); }
  await page.waitForTimeout(400); // the place is saved after a 0.2 s pause in scrolling
  // a page still settling (fonts, folded charts opening) can move the reader once; put them back mid-page and wait again
  if (c.frac && await page.evaluate(() => window.scrollY) < 600) { await page.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), c.frac); await page.waitForTimeout(400); }
  const y = await page.evaluate(() => window.scrollY);
  expect(y, 'the reader is mid-page').toBeGreaterThan(600);
  return y;
}

test.describe('The reader\'s place never flashes', () => {
  test.beforeEach(async ({ page }) => { await page.addInitScript(sample); });

  // 12-10, a page fault, not the CI machine: on the slower Firefox CI runner the first frame after the language switch showed
  // the top (y 0, body visible). The rule that holds the page hidden (html.pq-hold body) was only in the full stylesheet, not
  // in the inline style, and Firefox lays out and paints before that sheet arrives. pq-hold and pq-cv are now in
  // RUNTIME_CLASSES, so the inline style carries them; tests/test_early_classes.py keeps it so.
  for (const c0 of CASES) {
    test(`/${c0.p}${c0.q || ''}${c0.frac ? ' (half way down)' : ''}${c0.pick ? ' (a chain picked)' : ''}: the language switch, Back and a reload never show the top`, async ({ page, u, lang, browserName }) => {
      const c = { ...c0 };
      await goMid(page, u, c);
      // 1. the language switch
      await page.locator('#lang').click();
      await page.waitForURL((url) => url.pathname.includes('/zh/') !== (lang === 'zh'));
      let fr = await shownFrames(page);
      expect(fr.length, 'frames sampled').toBeGreaterThan(0);
      expect(fr.filter((f) => f.y < 300), 'frames that showed the top after the language switch').toEqual([]);
      await back(page, c);
      if (c.pick) await expect(page.locator(`.xbar [data-xc="${c.picked}"]`)).toHaveAttribute('aria-selected', 'true');
      if (c.unfold) await expect(page.locator('.mf.open'), 'the charts the reader opened are open again').toHaveCount(c.opened);
      if (c.q) expect(decodeURIComponent(new URL(page.url()).hash)).toContain('stage=5');
      // 2. away and Back (the language switch takes the place of its entry and adds none, 12-16, so Back from the other language
      // goes where Back went from the first; this is Back to the page the switch opened)
      await page.goto(u('method/'));
      await page.goBack();
      fr = await shownFrames(page);
      expect(fr.filter((f) => f.y < 300), 'frames that showed the top after Back').toEqual([]);
      await back(page, c);
      if (c.pick) await expect(page.locator(`.xbar [data-xc="${c.picked}"]`)).toHaveAttribute('aria-selected', 'true');
      if (c.unfold) await expect(page.locator('.mf.open'), 'the charts the reader opened are open again').toHaveCount(c.opened);
      // 3. a reload. Playwright's Firefox reports page.reload() and location.reload() as a "navigate", not a "reload"
      // (Chromium and WebKit report "reload", as Firefox itself does), so a reload cannot be told apart there (欠账总表 §5.2)
      if (browserName === 'firefox') return;
      await page.reload();
      fr = await shownFrames(page);
      expect(fr.filter((f) => f.y < 300), 'frames that showed the top after a reload').toEqual([]);
      await back(page, c);
    });
  }

  // 0.7.42: after one second the page is shown whether or not all of it has arrived. On a slow line that was its top, then a jump; now it is the reader's
  // place, when that part has come. Here all but the end of the page comes at once and the end 1.4 s later; and a page that never ends is shown all the same
  for (const [wait, name] of [[1400, 'a slow line: the switch to the other language does not show the top'], [6000, 'a page that stops half way is shown all the same']]) test(name, async ({ page, u, lang }) => {
    const http = require('http'), from = new URL(test.info().project.use.baseURL);
    const srv = http.createServer((q, r) => http.get({ host: from.hostname, port: from.port, path: q.url, headers: { ...q.headers, host: from.host, 'accept-encoding': 'identity' } }, (x) => {
      const all = []; x.on('data', (d) => all.push(d)); x.on('end', () => { const b = Buffer.concat(all), h = { ...x.headers }; delete h['content-length']; delete h['transfer-encoding']; r.writeHead(x.statusCode, h);
        if (!srv.slow || !/html/.test(h['content-type'] || '')) return r.end(b);
        const cut = wait > 3000 ? b.length >> 1 : b.indexOf('id="pq-end"') - 200; r.write(b.subarray(0, cut)); setTimeout(() => r.end(b.subarray(cut)), wait); }); }));
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    await page.context().route((url) => url.port === String(srv.address().port), (r) => r.continue()); // helpers.js answers every other host itself
    try {
      const at = (p) => new URL(u(p), `http://127.0.0.1:${srv.address().port}${from.pathname}`).href, c = CASES[0];
      await goMid(page, at, c);
      srv.slow = true;
      await page.locator('#lang').click({ noWaitAfter: true });
      await expect.poll(() => new URL(page.url()).pathname.includes('/zh/'), { timeout: 60000 }).toBe(lang !== 'zh');
      if (wait > 3000) { await expect(page.locator('body')).toBeVisible({ timeout: 4500 }); return; }
      const fr = await (async () => { await page.waitForLoadState('load'); return shownFrames(page); })();
      expect(fr.length, 'frames sampled').toBeGreaterThan(0);
      expect(fr.filter((f) => f.y < 300), 'frames that showed the top').toEqual([]);
      await back(page, c);
    } finally { srv.closeAllConnections(); srv.close(); }
  });

  test('The theme is right from the first rendered frame: dark by default, light once chosen', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    let fr = await shownFrames(page);
    expect([...new Set(fr.map((f) => f.theme))]).toEqual(['dark']);
    await flipTheme(page);
    await page.reload();
    fr = await shownFrames(page);
    expect([...new Set(fr.map((f) => f.theme))]).toEqual(['light']);
    await page.goto(u('attention/'));
    fr = await shownFrames(page);
    expect([...new Set(fr.map((f) => f.theme))]).toEqual(['light']);
  });
});

// 0.7.8 (专页 12-10): the theme's first frame, on its own. A visitor who never chose a theme sees the dark page from the very
// first frame the browser paints, also when the system is set to light (where a page that followed the system would flash
// light). Each frame is sampled from the start of the document (requestAnimationFrame runs before each paint), and the colour
// the frame paints behind the page is worked out as the browser does: the root's background, else the body's (which the
// canvas takes), else the canvas colour of the page's colour scheme. Firefox runs the first callback before the root element
// exists; that frame holds none of the page and is not counted, nor is one before the first lines of <head> have come (12-30: no colour
// scheme, no theme, no body: the browser still shows the page before); from <meta name="color-scheme"> on, each must be dark.
const paint = () => {
  const fr = []; window.__paint = fr;
  const clear = (c) => !c || c === 'transparent' || /^rgba\(.*,\s*0\)$/.test(c);
  const tick = () => {
    const de = document.documentElement, b = document.body;
    if (!de || !b && !de.hasAttribute('data-theme') && !document.querySelector('meta[name="color-scheme"]')) fr.push(null);
    else {
      const h = getComputedStyle(de), bb = b && getComputedStyle(b).backgroundColor;
      fr.push(!clear(h.backgroundColor) ? h.backgroundColor : !clear(bb) ? bb : /^(only )?dark$/.test(h.colorScheme.trim()) ? 'canvas-dark' : 'canvas-light');
    }
    if (fr.length < 30) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
const lum = (c) => c === 'canvas-dark' ? 0 : c === 'canvas-light' ? 1 : ((m) => (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255)(c.match(/[\d.]+/g).map(Number));
const painted = async (page) => { await expect.poll(() => page.evaluate(() => window.__paint.length)).toBeGreaterThanOrEqual(5); return (await page.evaluate(() => window.__paint)).filter(Boolean); };

test.describe('The first frame is dark for a visitor who never chose a theme, also with the system set to light', () => {
  test.use({ colorScheme: 'light' });
  test.beforeEach(async ({ page }) => { await page.addInitScript(paint); });
  test('Home, a chain page, method, milestones and attention paint dark from their first frame', async ({ page, u }) => {
    for (const p of ['', 'chains/bitcoin/', 'method/', 'milestones/', 'attention/']) {
      await page.goto(u(p));
      const fr = await painted(page);
      expect(fr.length, `/${p}: frames sampled`).toBeGreaterThan(0);
      expect(fr.filter((c) => lum(c) > 0.2), `/${p}: frames painted light`).toEqual([]);
      expect(await page.evaluate(() => [localStorage.getItem('pq-theme'), document.documentElement.getAttribute('data-theme'), document.querySelector('meta[name="theme-color"]').content]), `/${p}`)
        .toEqual([null, 'dark', '#0d0c13']);
    }
  });
  test('The measure sees a light frame: a reader who chose light gets light from the first frame', async ({ page, u }) => {
    await page.addInitScript(() => { try { localStorage.setItem('pq-theme', 'light'); } catch (e) {} });
    await page.goto(u('chains/bitcoin/'));
    const fr = await painted(page);
    expect(fr.length).toBeGreaterThan(0);
    expect(fr.filter((c) => lum(c) <= 0.2), 'frames painted dark').toEqual([]);
  });
});

// 0.7.6 (专页 12-10): after Back the milestones page shows every view state as the reader left it: each chart open or
// folded, "Show all" under the running-time chart, and the months chart's range
test('Milestones: every chart fold, "Show all" and the months range come back after leaving the page and pressing Back', async ({ page, u }) => {
  await page.goto(u('milestones/'));
  const state = () => page.evaluate(() => ({
    mf: [...document.querySelectorAll('.mf[id]')].map((e) => `${e.id}:${e.classList.contains('open') ? 'open' : 'shut'}`),
    run: document.getElementById('goal-rows').classList.contains('all'),
    rng: (document.querySelector('[data-rng][aria-pressed="true"]') || {}).dataset?.rng || null,
  }));
  const before = await state();
  for (const b of await page.locator('.mf[id] .mf-b').all()) if (await b.isVisible()) await b.click();
  const fr = page.locator('#fig-since .mf-b'); // "Show all" sits in this chart (charts fold only on phones; the first one starts open)
  if (await fr.isVisible() && !(await page.locator('#fig-since.open').count())) await fr.click();
  await page.locator('[data-run]').click();
  const other = page.locator('[data-rng]:not([aria-pressed="true"])').first();
  if (await other.count()) { const fm = page.locator('#fig-months .mf-b'); if (!(await other.isVisible()) && await fm.isVisible()) await fm.click(); await other.click(); }
  const set = await state();
  expect(set, 'the test changed every state').not.toEqual(before);
  await page.waitForTimeout(400); // the place and states are saved after a 0.2 s pause
  await page.goto(u('method/'));
  await page.goBack();
  await expect.poll(state).toEqual(set);
});
