// A reader has a page open (its HTML, its ?v= asset addresses, an old service worker) when a new version goes live. GitHub Pages ignores "?v=",
// so from then on the old addresses answer with the NEW files. The reader then asks for a file the page loads late (assets/find.json, for the search
// and the hover card), presses a link, reloads, goes Back. Nothing may break and no error screen may show; one reload shows the new version.
// Two ways to make the new release: always, a copy of this build with a new ?v= hash, a new worker version, a marker in app.js and an extra chain in
// find.json; and, when E2E_OLD_PORT names a server of an older real build (the build of an earlier commit, served the same way), that build is
// the old release and this one the new (run once by hand before a release: python3 scripts/build_site.py --out <dir>/post-quantum-blockchains
// from an older checkout, python3 scripts/serve_site.py <dir> <port>).
const { expect } = require('@playwright/test');
const { NO_FADE } = require('./helpers');
const { test, BASE } = require('./proxy');

test.use({ serviceWorkers: 'allow' });
const OLD_PORT = +process.env.E2E_OLD_PORT || 0;
const MODES = ['copy'].concat(OLD_PORT ? ['older build'] : []);
const NEWV = 'e2e0new0v1';
const EXTRA = 'Zzzquantumcoin';

// Safari's words for a font still loading when the page is left; a font that is missing answers 404 and is caught by its answer
const leftFont = (m) => /assets\/fonts\/\S+ due to access control checks/.test(m);
const ready = (page) => page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
const vOf = (html) => (html.match(/assets\/app\.js\?v=([0-9a-f]+)/) || [])[1];
const ours = (e) => !/\/og\/|fonts\.g/.test(e);

// the ?v= of the page's stylesheet address: which release the page's HTML is from
const scriptV = (page) => page.evaluate(() => ((document.querySelector('link[href*="assets/style.css"]') || { href: '' }).href.split('v=')[1] || ''));

async function setup(site, u, mode) {
  let oldV;
  if (mode === 'copy') {
    oldV = vOf(await (await fetch(`http://127.0.0.1:${+process.env.E2E_PORT || 8090}${BASE}${u('')}`)).text());
    return {
      oldV, newV: NEWV, extra: true,
      swap: () => {
        site.rules.release = (path, t) => {
          // (in a page only the addresses of its files change: its inline scripts are named by their hashes in the page's security policy)
          t = /\.(js|json)$|sw\.js$/.test(path) ? t.split(oldV).join(NEWV) : t.replace(new RegExp(`(<(?:link|script)[^>]*?v=)${oldV}`, 'g'), `$1${NEWV}`);
          if (path.endsWith('assets/app.js')) t += '\nwindow.__release = "new";';
          if (path.endsWith('assets/find.json')) { const j = JSON.parse(t); j.push({ ...j[0], icon: false, id: 'zzchain', name: EXTRA, zh_name: EXTRA, ticker: 'ZZQ', aliases: [], pinyin: [] }); t = JSON.stringify(j); }
          return t;
        };
      },
    };
  }
  site.rules.upstream = `http://127.0.0.1:${OLD_PORT}`;
  oldV = vOf(await (await fetch(`http://127.0.0.1:${OLD_PORT}${BASE}${u('')}`)).text());
  const newV = vOf(await (await fetch(`http://127.0.0.1:${+process.env.E2E_PORT || 8090}${BASE}${u('')}`)).text());
  return { oldV, newV, extra: false, swap: () => { site.rules.upstream = ''; } };
}

for (const mode of MODES) {
  test.describe(`A new release goes live under an open page (${mode})`, () => {
    test.setTimeout(240_000);

    test(`lazy file, link, Back and reload: nothing breaks, one reload shows the new version`, async ({ page, site, u }) => {
      const errors = [];
      page.on('pageerror', (e) => { if (!leftFont(e.message) && !NO_FADE.test(e.message)) errors.push(`script error: ${e.message}`); });
      page.on('console', (m) => { if (m.type() === 'error' && ours(m.text()) && !/status of 404|Failed to load resource/.test(m.text())) errors.push(`console: ${m.text()}`); });
      page.on('response', (r) => { if (r.url().startsWith(site.origin) && r.status() >= 400 && ours(r.url()) && r.request().resourceType() !== 'document') errors.push(`${r.status()} ${r.url()}`); });
      const rel = await setup(site, u, mode);
      expect(rel.newV, 'the two builds differ').not.toBe(rel.oldV);
      await page.goto(site.origin + BASE + u('chains/bitcoin/')); // a page that carries one chain: the search asks for assets/find.json
      await ready(page);
      expect(await scriptV(page)).toBe(rel.oldV);
      const findReqs = [];
      page.on('request', (r) => { if (/find\.json/.test(r.url())) findReqs.push(r.url()); });
      rel.swap(); // ---- the new version goes live ----

      // the old page asks for its late file: it gets the new one and still works
      // (an older real build may not have the search dialog yet, so the late file is only checked with the copy)
      if (rel.extra) {
        await page.keyboard.press('ControlOrMeta+KeyK');
        await expect(page.locator('#fd')).toBeVisible();
        await page.locator('#fd-q').fill(EXTRA);
        await expect(page.locator('#fd-l [role=option]').first()).toContainText(EXTRA);
        expect(findReqs.length, 'find.json was asked for once the page needed it').toBeGreaterThan(0);
        await page.keyboard.press('Escape');
      }

      // a link: the new page, new files
      await page.locator('a.brand').click();
      await page.waitForURL((x) => x.pathname === BASE + u(''));
      await expect(page.locator('#tbody tr.row').first()).toBeAttached();
      expect(await scriptV(page), 'the page reached by a link is the new version').toBe(rel.newV);
      await expect(page.locator('#pq-saved, button:has-text("Try again"), button:has-text("再试一次")')).toHaveCount(0);

      // Back: a page that works (the old copy kept by the browser or the new one), never an error screen
      await page.goBack();
      await page.waitForURL((x) => x.pathname === BASE + u('chains/bitcoin/'));
      await expect(page.locator('main h1').first()).toBeVisible();
      await expect(page.locator('#pq-saved, button:has-text("Try again"), button:has-text("再试一次")')).toHaveCount(0);
      await page.locator('html:not([data-app="wait"])').waitFor({ state: 'attached' });
      if (rel.extra) {
        await page.keyboard.press('ControlOrMeta+KeyK');
        await expect(page.locator('#fd')).toBeVisible();
        await page.keyboard.press('Escape');
      }

      // one reload: the new version
      await page.reload();
      await expect(page.locator('main h1').first()).toBeVisible();
      expect(await scriptV(page), 'one reload shows the new version').toBe(rel.newV);
      await page.locator('html:not([data-app="wait"])').waitFor({ state: 'attached' });
      if (rel.extra) expect(await page.evaluate(() => window.__release)).toBe('new');
      // the new worker takes over, deletes the old version's caches, and the next page it answers is stored under its own version
      await expect.poll(() => page.evaluate((v) => caches.keys().then((k) => k.filter((x) => x.includes(v)).length), rel.oldV), { timeout: 15000, message: 'caches of the old version are deleted' }).toBe(0);
      await page.reload();
      await expect(page.locator('main h1').first()).toBeVisible();
      await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 15000, message: 'the new worker stores pages' }).toEqual(expect.arrayContaining([`pq-pages-${rel.newV}`]));
      expect(errors, 'no errors').toEqual([]);
    });

    test(`the old page's script arrives after the release: the page still comes up`, async ({ page, site, u }) => {
      // the page's HTML is the old one; app.js is asked for after the first paint and the release lands before it arrives
      const errors = [];
      page.on('pageerror', (e) => { if (!leftFont(e.message) && !NO_FADE.test(e.message)) errors.push(`script error: ${e.message}`); });
      page.on('console', (m) => { if (m.type() === 'error' && ours(m.text()) && !/status of 404|Failed to load resource/.test(m.text())) errors.push(`console: ${m.text()}`); });
      const rel = await setup(site, u, mode);
      site.rules.delay.push({ match: 'assets/app.js', ms: 2500 });
      await page.goto(site.origin + BASE + u(''), { waitUntil: 'commit' });
      await page.locator('html').waitFor({ state: 'attached' });
      rel.swap();
      await expect(page.locator('#tbody tr.row').first()).toBeAttached({ timeout: 30000 });
      await expect(page.locator('html')).toHaveAttribute('data-app', 'ready', { timeout: 30000 });
      // the table answers a press (the old page's HTML with the new script)
      await expect(page.locator('main h1').first()).toBeVisible();
      const chip = page.locator('button.fbtn[aria-pressed="false"]:visible').first();
      if (await chip.count()) { await chip.evaluate((e) => e.setAttribute('data-e2e-chip', '1')); await chip.click(); await expect(page.locator('[data-e2e-chip]')).toHaveAttribute('aria-pressed', 'true'); }
      await page.reload();
      await expect(page.locator('#tbody tr.row').first()).toBeAttached({ timeout: 30000 });
      expect(await scriptV(page)).toBe(rel.newV);
      expect(errors, 'no errors').toEqual([]);
    });
  });
}
