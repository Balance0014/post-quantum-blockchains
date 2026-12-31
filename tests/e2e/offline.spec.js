// The connection drops while a page is open (a train, a lift, a phone leaving wifi). What a reader can do without the network keeps working
// (filters, the table's search, the share panel's copy), what needs the network says so or has a way on, and nothing is a dead control: a press always
// answers. Opening a chain while offline gives the worker's small page with "Try again" and "Home" (never the browser's dinosaur); when the connection is
// back, "Try again" loads the page and the first page works as before.
const { expect } = require('@playwright/test');
const { NO_FADE } = require('./helpers');
const { test, BASE } = require('./proxy');

test.use({ serviceWorkers: 'allow' });
const ready = (page) => page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
const rows = (page) => page.locator('#tbody tr.row:visible');

test.describe('Offline', () => {
  test.setTimeout(240_000);

  // a script error the reader would not see but a press that does nothing: caught as an error of the page
  const watch = (page) => { const e = []; // (a chain's logo that was never loaded fails to load offline: WebKit reports that as an error of the page; it is the picture missing, not a fault)
  page.on('pageerror', (x) => { if (!NO_FADE.test(x.message) && !/assets\/icons\//.test(x.stack || x.message)) e.push(x.message); }); return e; };

  test('home: filters, search and share work offline; a chain opened offline shows the way on; back online everything loads', async ({ page, context, site, u, lang, browserName }) => {
    const errors = watch(page);
    const go = (p) => site.origin + BASE + u(p);
    await page.goto(go(''));
    await ready(page);
    await page.reload(); // the page the worker controls
    await page.locator('html:not([data-app="wait"])').waitFor({ state: 'attached' });
    await expect(rows(page).first()).toBeVisible();
    const all = await rows(page).count();
    const which = async () => (await rows(page).allInnerTexts()).join('|').replace(/\s+/g, ' ').replace(/\| /g, '|').trim(); // which rows, not how many: 12 chains stand at stage 3 and a phone shows 12 rows (0.7.59)
    const before = await which();
    site.rules.down = true; await context.setOffline(true);

    // a filter: the table changes and says how many
    if (await page.locator('#fopen').isVisible()) await page.locator('#fopen').click(); // on a phone the filters are in a drawer
    await page.locator('button.fbtn[data-k="stage"][data-v="3"]').first().evaluate((e) => e.setAttribute('data-e2e-chip', '1'));
    const chip = page.locator('[data-e2e-chip]');
    await chip.scrollIntoViewIfNeeded();
    await chip.click();
    await expect.poll(which, { message: 'the filter changed the table offline' }).not.toBe(before);
    await chip.click(); // and back
    await expect.poll(which).toBe(before);
    if (await page.locator('.fs-x:visible').count()) await page.locator('.fs-x').click(); // the phone's filter drawer

    // the search box over the table
    const q = page.locator('#q');
    await q.fill('bitcoin');
    await expect.poll(() => rows(page).count(), { message: 'the search narrowed the table offline' }).toBeLessThan(all);
    await expect(rows(page).first()).toContainText(/Bitcoin|比特币/);
    await q.fill('');

    // share: the panel opens, copy answers (a line of text in view changes, or the clipboard holds the link)
    const share = page.locator('button.share-b:visible').first();
    await share.scrollIntoViewIfNeeded();
    await share.click();
    const panel = page.locator('#sh-page');
    await expect(panel).toBeVisible();
    const copy = panel.locator('button').filter({ hasText: /Copy link|复制链接|Copy/i }).first();
    if (await copy.count()) {
      const label = await copy.innerText();
      await copy.click();
      await expect.poll(async () => (await copy.innerText()) !== label || (await page.locator('[role=status]:visible').count()) > 0, { message: 'copy answers offline' }).toBe(true);
    }
    await page.keyboard.press('Escape');

    // opening a chain with no connection (one the browser has no copy of): the worker's small page with two ways on, never the browser's error page.
    // (Only in Chromium: asked at once and refused, Firefox and WebKit show their own error page instead of the worker's answer. Whether the worker's
    // answer shows there when the connection really drops could not be forced from here, so it is not claimed for them.)
    const again = page.getByRole('button', { name: lang === 'zh' ? '再试一次' : 'Try again' });
    await page.locator('#tbody tr.row a.nm').first().click({ noWaitAfter: true });
    if (browserName === 'chromium') {
      await expect(again, 'a page to retry from, not the browser error').toBeVisible({ timeout: 45000 });
      await expect(page.getByRole('link', { name: lang === 'zh' ? '回首页' : 'Home' })).toBeVisible();
      await again.click({ noWaitAfter: true }); // still offline: still the same small page, the press is not lost
      await expect(again).toBeVisible({ timeout: 45000 });
    }

    // the connection is back
    site.rules.down = false; await context.setOffline(false);
    // Firefox may reload its own error page for that address as the connection returns: a goto "interrupted by another navigation"
    // to the same address is that reload, and the checks below wait for the page it loads
    if (browserName === 'chromium') await again.click();
    else await page.goto(go('chains/bitcoin/')).catch((e) => { if (!/interrupted by another navigation to "[^"]*chains\/bitcoin\/"/.test(e.message)) throw e; });
    await page.locator('html:not([data-app="wait"])').waitFor({ state: 'attached', timeout: 30000 });
    await expect(page.locator('main h1').first()).toBeVisible({ timeout: 30000 });
    expect(new URL(page.url()).pathname).toMatch(/chains\//);
    await page.goto(go(''));
    await expect(rows(page).first()).toBeVisible();
    expect(errors, 'no script errors').toEqual([]);
  });

  test('a chain page: the search dialog still opens offline and finds the site\'s pages; online again it finds chains', async ({ page, site, u }) => {
    await page.goto(site.origin + BASE + u('chains/bitcoin/')); // carries one chain: the chain index is fetched the first time a search needs it
    await ready(page);
    await page.reload();
    await page.locator('html:not([data-app="wait"])').waitFor({ state: 'attached' });
    site.rules.down = true;
    await page.keyboard.press('ControlOrMeta+KeyK');
    await expect(page.locator('#fd')).toBeVisible();
    await page.locator('#fd-q').fill('method');
    // pages of the site are known without the index: something to open, or a clear line, never an empty box
    await expect.poll(async () => (await page.locator('#fd-l [role=option]').count()) + (await page.locator('#fd-l .cl-none').count())).toBeGreaterThan(0);
    await page.locator('#fd-q').fill('ethereum');
    await expect.poll(async () => (await page.locator('#fd-l [role=option]').count()) + (await page.locator('#fd-l .cl-none').count()), { message: 'an answer for a chain name offline' }).toBeGreaterThan(0);
    // the connection is back: closing and opening the dialog asks for the index again
    site.rules.down = false;
    await page.keyboard.press('Escape');
    await page.keyboard.press('ControlOrMeta+KeyK');
    await page.locator('#fd-q').fill('ethere');
    await expect(page.locator('#fd-l [role=option]').first(), 'online again the chains are found').toContainText(/Ethereum|以太坊/, { timeout: 15000 });
  });

  test('the dialog left open while the connection comes back finds chains as the reader keeps typing', async ({ page, site, u }) => {
    await page.goto(site.origin + BASE + u('chains/bitcoin/'));
    await ready(page);
    await page.reload();
    await page.locator('html:not([data-app="wait"])').waitFor({ state: 'attached' });
    site.rules.down = true;
    await page.keyboard.press('ControlOrMeta+KeyK');
    await page.locator('#fd-q').fill('ethere');
    await expect.poll(async () => (await page.locator('#fd-l [role=option]').count()) + (await page.locator('#fd-l .cl-none').count())).toBeGreaterThan(0);
    site.rules.down = false;
    // (typing again and again: the index is asked for again within a few seconds, but never on every key)
    await expect.poll(async () => { await page.locator('#fd-q').fill(''); await page.locator('#fd-q').fill('ethere'); return page.locator('#fd-l').innerText(); }, { timeout: 20000, intervals: [500] }).toMatch(/Ethereum|以太坊/);
  });
});
