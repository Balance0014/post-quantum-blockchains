// The host (GitHub Pages) now and then answers a page with a 503 or a 429, or not at all, and the visitor then sees its bare error
// page. The site's service worker (scripts/site/sw.js) makes that harmless: for the HTML of a page visited before and of one never
// visited, served with a 503, a 429 or no answer at all, a click on the logo shows something readable (a no-answer waits for the
// copy 8 s, for the built-in page until both tries fail); a slow host ends on the live page or the labelled copy, never the built-in page; when the server
// works again, the next navigation shows the live content (never an old copy while the network works). Also: the worker can be
// switched off, and a browser without one, or where registration fails, is unaffected.
const fs = require('fs');
const path = require('path');
const { expect } = require('@playwright/test');
const { test, BASE } = require('./proxy');

test.use({ serviceWorkers: 'allow' });

const MODES = [['503', { status: 503 }], ['429', { status: 429 }], ['no answer', { hang: 10000 }]];
const FRESH = '<p id="pq-test-fresh">live</p>';

const ready = (page) => page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
// the copy is stored after the answer: wait until the worker has it (P375)
const stored = (page) => expect.poll(() => page.evaluate(async () => { for (const k of await caches.keys()) if (k.startsWith('pq-pages-') && await (await caches.open(k)).match(location.href.split('#')[0])) return true; return false; }).catch(() => false), { timeout: 15000 }).toBe(true);
const logo = (page) => page.locator('a.brand').click({ noWaitAfter: true });

test.describe('The host fails a page', () => {
  test.setTimeout(240_000);
  for (const [mode, rule] of MODES) {
    test(`${mode}: a page visited before shows its last copy, then the live page once the host is back`, async ({ page, site, u }) => {
      const home = BASE + u('');
      await page.goto(site.origin + home);
      await ready(page);
      await page.goto(site.origin + BASE + u('chains/bitcoin/'));
      await stored(page); // the copy is stored after the answer
      // (the home page was stored when it was visited; the worker was not yet active for that first visit in some engines, so visit it again)
      await logo(page);
      await page.waitForURL((x) => x.pathname === home);
      await stored(page);
      await page.goto(site.origin + BASE + u('chains/bitcoin/'));
      site.rules.doc = { when: (url) => url.split('?')[0] === home, ...rule };
      await logo(page);
      await expect.poll(() => page.evaluate(() => location.pathname).catch(() => ''), { timeout: process.env.CI ? 30000 : 12000 }).toBe(home); // the worker waits 8 s by design; a slow CI runner needs more
      await expect.poll(() => page.locator('main').innerText().then((t) => t.trim().length).catch(() => 0), { timeout: process.env.CI ? 15000 : 3000 }).toBeGreaterThan(200);
      await expect(page.locator('#pq-saved'), 'the copy says it is a copy').toBeVisible();
      await expect(page.locator('#pq-saved a')).toHaveAttribute('href', /post-quantum-blockchains\/(zh\/)?$/);
      await expect(page.locator('#pq-test-fresh')).toHaveCount(0);
      // the host works again: the next navigation is live, not the old copy
      site.rules.doc = null; site.rules.inject = FRESH;
      await page.goto(site.origin + BASE + u('chains/bitcoin/'));
      await logo(page);
      await expect(page.locator('#pq-test-fresh')).toHaveCount(1, { timeout: 8000 });
    });

    test(`${mode}: a page never visited shows a small page of ours with "Try again", which loads the live page once the host is back`, async ({ page, site, u, lang }) => {
      const home = BASE + u('');
      await page.goto(site.origin + BASE + u('chains/bitcoin/'));
      await ready(page);
      site.rules.doc = { when: (url) => url.split('?')[0] === home, ...rule };
      await logo(page);
      const again = page.getByRole('button', { name: lang === 'zh' ? '再试一次' : 'Try again' });
      // (a no-answer is a socket closed after 10 s, which the browser itself asks again once: each try costs two waits)
      await expect(again).toBeVisible({ timeout: 45000 });
      await expect(page.locator('html')).toHaveAttribute('lang', lang === 'zh' ? 'zh-Hans' : 'en');
      site.rules.doc = null; site.rules.inject = FRESH;
      await again.click();
      await expect(page.locator('#pq-test-fresh')).toHaveCount(1, { timeout: 8000 });
      await expect(page.locator('#tbody tr.row').first()).toBeAttached();
    });
  }

  test('A normal 404 passes through unchanged', async ({ page, site, u }) => {
    await page.goto(site.origin + BASE + u(''));
    await ready(page);
    const r = await page.goto(site.origin + BASE + u('no-such-page/'));
    expect(r.status()).toBe(404);
    await expect(page.locator('.nf-l:not([hidden]) h1')).toBeVisible();
  });

  test('The built-in page follows the visitor\'s theme', async ({ page, site, u }) => {
    await page.goto(site.origin + BASE + u('chains/bitcoin/'));
    await ready(page);
    await page.evaluate(() => localStorage.setItem('pq-theme', 'light'));
    site.rules.doc = { when: (url) => url.split('?')[0] === BASE + u(''), status: 503 };
    await logo(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light', { timeout: 6000 });
  });

  test('The cache is versioned with the build: a new version deletes the older ones', async ({ page, site, u, request }) => {
    await page.goto(site.origin + BASE + u(''));
    await ready(page);
    await page.goto(site.origin + BASE + u('chains/bitcoin/'));
    await stored(page);
    const before = await page.evaluate(() => caches.keys());
    expect(before.some((n) => n.startsWith('pq-pages-'))).toBe(true);
    const src = await (await request.get(site.origin + BASE + 'sw.js')).text();
    site.rules.replace[BASE + 'sw.js'] = src.replace(/const VERSION = "[^"]*"/, 'const VERSION = "next-build"');
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await expect.poll(() => page.evaluate(() => caches.keys()).catch(() => []), { timeout: 15000 }).not.toEqual(expect.arrayContaining(before.filter((n) => n.startsWith('pq-pages-'))));
    const after = await page.evaluate(() => caches.keys());
    expect(after.every((n) => n.endsWith('next-build') || n === 'pq-fonts' || !n.startsWith('pq-')), 'the fonts stay: their names change with their bytes').toBe(true);
  });
});

// the visitor has stored a copy of the home page (visited before), or has not
async function visit(page, site, u, stored) {
  const home = BASE + u('');
  if (stored) {
    await page.goto(site.origin + home);
    await ready(page);
    await page.goto(site.origin + BASE + u('chains/bitcoin/'));
    await stored(page);
    await logo(page);
    await page.waitForURL((x) => x.pathname === home);
    await stored(page);
    await page.goto(site.origin + BASE + u('chains/bitcoin/'));
  } else {
    await page.goto(site.origin + BASE + u('chains/bitcoin/'));
    await ready(page);
  }
  return home;
}

test.describe('A slow host is not a failed one', () => {
  test.setTimeout(240_000);
  for (const slow of [6000, 12000]) for (const stored of [false, true]) {
    test(`an answer after ${slow / 1000} s, ${stored ? 'with' : 'without'} a saved copy: the live page or the labelled copy, never the built-in page`, async ({ page, site, u }) => {
      const home = await visit(page, site, u, stored);
      site.rules.doc = { when: (url) => url.split('?')[0] === home, slow }; site.rules.inject = FRESH;
      await logo(page);
      const live = page.locator('#pq-test-fresh'), saved = page.locator('#pq-saved');
      await expect(live.or(saved)).toBeVisible({ timeout: 40000 }).catch(async () => { await expect(live.or(saved)).toBeAttached({ timeout: 100 }); });
      await expect(page.getByRole('button', { name: /Try again|再试一次/ })).toHaveCount(0);
      if (!stored || slow < 8000) await expect(live).toHaveCount(1); // no copy: it waits for the host (25 s); a copy: 8 s
      else await expect(saved).toBeVisible();
    });
  }

  test('a cache that throws: the page still comes from the network, and the built-in page when the network fails too', async ({ page, site, u }) => {
    const src = fs.readFileSync(path.join(__dirname, '../../scripts/site/sw.js'), 'utf8').replace('__VERSION__', 'throwing');
    const boom = () => 'Object.defineProperty(self,"caches",{value:{open:()=>{throw new Error("quota")},keys:()=>Promise.reject(new Error("quota")),delete:()=>Promise.reject(new Error("quota"))},configurable:true});\n';
    site.rules.replace[BASE + 'sw.js'] = boom() + src;
    await page.goto(site.origin + BASE + u('chains/bitcoin/'));
    await ready(page);
    await page.reload(); // now controlled by the worker
    site.rules.inject = FRESH;
    await logo(page);
    await expect(page.locator('#pq-test-fresh')).toHaveCount(1, { timeout: 10000 });
    await page.goto(site.origin + BASE + u('chains/bitcoin/'));
    site.rules.doc = { when: (url) => url.split('?')[0] === BASE + u(''), status: 503 };
    await logo(page);
    await expect(page.getByRole('button', { name: /Try again|再试一次/ })).toBeVisible({ timeout: 20000 });
  });
});

test.describe('The service worker can be switched off', () => {
  test('a worker that removes itself: caches deleted, no registration left', async ({ page, site, u }) => {
    await page.goto(site.origin + BASE + u(''));
    await ready(page);
    await page.goto(site.origin + BASE + u('chains/bitcoin/'));
    await stored(page);
    await page.evaluate(() => caches.open('other-project-cache'));
    expect(await page.evaluate(() => caches.keys().then((k) => k.length))).toBeGreaterThan(1);
    // what `build_site.py --no-sw` ships as sw.js
    site.rules.replace[BASE + 'sw.js'] = fs.readFileSync(path.join(__dirname, '../../scripts/site/sw-off.js'), 'utf8');
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update())).catch(() => {}); // the worker reloads the page
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length)).catch(() => -1), { timeout: 15000 }).toBe(0);
    await expect.poll(() => page.evaluate(() => caches.keys()).catch(() => ['x']), { timeout: 15000 }, 'only the site\'s own pq- caches go; another project on this origin keeps its cache').toEqual(['other-project-cache']);
  });

  test('without navigator.serviceWorker, or when registration fails, the page is as before', async ({ page, site, u }) => {
    await page.addInitScript(() => { try { Object.defineProperty(navigator, 'serviceWorker', { value: undefined, configurable: true }); } catch (e) { /* not allowed */ } });
    await page.goto(site.origin + BASE + u(''));
    await expect(page.locator('#tbody tr.row').first()).toBeAttached();
    site.rules.replace[BASE + 'sw.js'] = 'syntax error here (';
    const p2 = await page.context().newPage();
    await p2.goto(site.origin + BASE + u('chains/bitcoin/'));
    await expect(p2.locator('main h1')).toBeVisible();
  });
});
