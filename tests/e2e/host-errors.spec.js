// The host (GitHub Pages) now and then answers a page with a 503 or a 429, or not at all, and the visitor then sees its bare error
// page. The site's service worker (scripts/site/sw.js) makes that harmless: for the HTML of a page visited before and of one never
// visited, served with a 503, a 429 or no answer at all, a click on the logo shows something readable within 5 s; when the server
// works again, the next navigation shows the live content (never an old copy while the network works). Also: the worker can be
// switched off, and a browser without one, or where registration fails, is unaffected.
const fs = require('fs');
const path = require('path');
const { expect } = require('@playwright/test');
const { test, BASE } = require('./proxy');

test.use({ serviceWorkers: 'allow' });

const MODES = [['503', { status: 503 }], ['429', { status: 429 }], ['no answer', { hang: 15000 }]];
const FRESH = '<p id="pq-test-fresh">live</p>';

const ready = (page) => page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
const logo = (page) => page.locator('a.brand').click({ noWaitAfter: true });

test.describe('The host fails a page', () => {
  test.setTimeout(90000);
  for (const [mode, rule] of MODES) {
    test(`${mode}: a page visited before shows its last copy, then the live page once the host is back`, async ({ page, site, u }) => {
      const home = BASE + u('');
      await page.goto(site.origin + home);
      await ready(page);
      await page.goto(site.origin + BASE + u('chains/bitcoin/'));
      await page.waitForTimeout(800); // the copy is stored after the answer
      // (the home page was stored when it was visited; the worker was not yet active for that first visit in some engines, so visit it again)
      await logo(page);
      await page.waitForURL((x) => x.pathname === home);
      await page.waitForTimeout(800);
      await page.goto(site.origin + BASE + u('chains/bitcoin/'));
      site.rules.doc = { when: (url) => url.split('?')[0] === home, ...rule };
      await logo(page);
      await expect.poll(() => page.evaluate(() => location.pathname).catch(() => ''), { timeout: 5500 }).toBe(home);
      await expect.poll(() => page.locator('main').innerText().then((t) => t.trim().length).catch(() => 0), { timeout: 3000 }).toBeGreaterThan(200);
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
      await expect(again).toBeVisible({ timeout: 5500 });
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
    await page.waitForTimeout(800);
    const before = await page.evaluate(() => caches.keys());
    expect(before.some((n) => n.startsWith('pq-pages-'))).toBe(true);
    const src = await (await request.get(site.origin + BASE + 'sw.js')).text();
    site.rules.replace[BASE + 'sw.js'] = src.replace(/const VERSION = "[^"]*"/, 'const VERSION = "next-build"');
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await expect.poll(() => page.evaluate(() => caches.keys()).catch(() => []), { timeout: 15000 }).not.toEqual(expect.arrayContaining(before.filter((n) => n.startsWith('pq-pages-'))));
    const after = await page.evaluate(() => caches.keys());
    expect(after.every((n) => n.endsWith('next-build') || !n.startsWith('pq-'))).toBe(true);
  });
});

test.describe('The service worker can be switched off', () => {
  test('a worker that removes itself: caches deleted, no registration left', async ({ page, site, u }) => {
    await page.goto(site.origin + BASE + u(''));
    await ready(page);
    await page.goto(site.origin + BASE + u('chains/bitcoin/'));
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => caches.keys().then((k) => k.length))).toBeGreaterThan(0);
    // what `build_site.py --no-sw` ships as sw.js
    site.rules.replace[BASE + 'sw.js'] = fs.readFileSync(path.join(__dirname, '../../scripts/site/sw-off.js'), 'utf8');
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update())).catch(() => {}); // the worker reloads the page
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.getRegistrations().then((r) => r.length)).catch(() => -1), { timeout: 15000 }).toBe(0);
    await expect.poll(() => page.evaluate(() => caches.keys().then((k) => k.length)).catch(() => -1), { timeout: 15000 }).toBe(0);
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
