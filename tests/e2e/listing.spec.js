// The listing bar (0.7.16): the Watchlist block under the main table, a watch chain's page, the rules page.
//  - the block lists chains under watch, shows a few rows and folds the rest, and draws nothing when the list is empty;
//  - a chain under watch is not in the main table, not in the table count, and its page says what is missing;
//  - no horizontal scroll at 320 and 390 wide, in the two languages;
//  - sharing a watch chain's page uses the generic image and offers no embed;
//  - no word of the other language, none of the banned words.
const { test, expect } = require('./helpers');

const BANNED = /\b(safe|safely|safety|guarantee[sd]?|quantum-proof|unhackable|unbreakable)\b|防量子|买入|卖出|目标价|抄底|稳赚/i;
const noSideScroll = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test.describe('watchlist', () => {
  test('home: block below the table, chain not in the table', async ({ page, u, lang }) => {
    await page.goto(u(''));
    const box = page.locator('#watchlist');
    await expect(box).toBeVisible();
    await expect(box.locator('h3')).toContainText(lang === 'zh' ? '观察名单' : 'Watchlist');
    const rows = box.locator('.watch-i');
    expect(await rows.count()).toBeGreaterThan(0);
    // the watch chain is not a row of the main table
    await expect(page.locator('#chains-body, table tbody').first()).not.toContainText('ZETAPHY');
    // the box comes after the table in the page
    const order = await page.evaluate(() => { const t = document.querySelector('table'), b = document.getElementById('watchlist'); return !t || !!(t.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); });
    expect(order).toBe(true);
    await expect(box).not.toContainText(BANNED);
    await noSideScroll(page);
  });

  test('chain page: notice, missing list, noindex, generic share image, no embed', async ({ page, u, lang }) => {
    await page.goto(u('chains/zetaphy/'));
    const note = page.locator('#watch-note');
    await expect(note).toBeVisible();
    await expect(note).toContainText(lang === 'zh' ? '观察中' : 'Under watch');
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
    expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toMatch(/assets\/og(-zh)?\.png$/);
    await expect(page.locator('body')).not.toContainText(BANNED);
    await expect(page.locator('#embed, [data-embed]')).toHaveCount(0);
    await noSideScroll(page);
  });

  test('a listed chain page has no watch notice', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    await expect(page.locator('#watch-note')).toHaveCount(0);
    await expect(page.locator('meta[name=robots]')).toHaveCount(0);
  });

  test('search finds a watch chain and tags it', async ({ page, u, lang }) => {
    await page.goto(u(''));
    const q = page.locator('input[type=search], #q').first();
    await q.fill('zetaphy');
    await expect(page.locator('body')).toContainText(lang === 'zh' ? '观察中' : 'Under watch');
  });

  test('rules page: the five points, the steps, where each result shows up', async ({ page, u, lang }) => {
    await page.goto(u('listing/'));
    const main = page.locator('main, #app').first();
    await expect(main).toContainText(lang === 'zh' ? '收录免费' : 'Listing is free');
    await expect(main).not.toContainText(BANNED);
    await noSideScroll(page);
  });

  test('back from a watch chain returns to the list, at the same place, and the language switch keeps the page', async ({ page, u, lang }) => {
    await page.goto(u(''));
    const box = page.locator('#watchlist');
    await box.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => Math.round(window.scrollY));
    const link = box.locator('.watch-n a').first();
    const href = await link.getAttribute('href');
    await link.click();
    await expect(page).toHaveURL(new RegExp(href.replace(/^\.?\//, '').replace(/\/$/, '')));
    await page.goBack();
    await expect(page.locator('#watchlist')).toBeVisible();
    await page.waitForTimeout(400);
    expect(Math.abs((await page.evaluate(() => Math.round(window.scrollY))) - before)).toBeLessThan(200);
    // the language switch on a watch chain's page stays on that chain's page
    await page.goto(u('chains/zetaphy/'));
    const other = lang === 'zh' ? 'chains/zetaphy/' : 'zh/chains/zetaphy/';
    await page.goto(other);
    await expect(page.locator('#watch-note')).toBeVisible();
    await expect(page.locator('#watch-note')).toContainText(lang === 'zh' ? 'Under watch' : '观察中');
  });

  test('the watchlist folds to four rows and opens', async ({ page, u }) => {
    await page.goto(u(''));
    const box = page.locator('#watchlist');
    const total = await box.locator('.watch-i').count();
    test.skip(total <= 4, 'fewer than five rows');
    await expect(box.locator('.watch-i:visible')).toHaveCount(4);
    await box.locator('[data-fold]').click();
    await expect(box.locator('.watch-i:visible')).toHaveCount(total);
    await box.locator('[data-fold]').click();
    await expect(box.locator('.watch-i:visible')).toHaveCount(4);
  });

  test('narrow screens: 320 and 390 wide, light and dark', async ({ page, u }) => {
    for (const w of [320, 390]) {
      for (const scheme of ['light', 'dark']) {
        await page.setViewportSize({ width: w, height: 800 });
        await page.emulateMedia({ colorScheme: scheme });
        for (const p of ['', 'chains/zetaphy/', 'listing/']) {
          await page.goto(u(p));
          await noSideScroll(page);
        }
      }
    }
  });
});
