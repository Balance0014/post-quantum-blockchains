// The listing bar (0.7.16): the Pending listing block under the main table, a watch chain's page, the rules page.
//  - the block lists chains pending listing, shows a few rows and folds the rest, and draws nothing when the list is empty;
//  - a chain pending listing is not in the main table, not in the table count, and its page says what is missing;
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
    await expect(box.locator('h3')).toContainText(lang === 'zh' ? '待收录名单' : 'Pending listing');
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
    await expect(note).toContainText(lang === 'zh' ? '待收录' : 'Pending listing');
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

  test('Cmd+K finds a watch chain and shows its Pending listing badge, on the home page and on a chain page', async ({ page, u, lang }) => {
    for (const path of ['', 'chains/bitcoin/']) {
      await page.goto(u(path));
      await page.keyboard.press('ControlOrMeta+KeyK');
      await page.locator('#fd-q').fill('zetaphy');
      const row = page.locator('#fd-l [role=option]', { hasText: 'ZETAPHY' }).first();
      await expect(row, path || 'home').toBeVisible();
      await expect(row.locator('.fd-w')).toHaveText(lang === 'zh' ? '待收录' : 'Pending listing');
      await expect(row.locator('b.gs')).not.toHaveClass(/sundefined/); // the stage mark is the chain's own
      await row.click();
      await expect(page).toHaveURL(/chains\/zetaphy\//);
    }
  });

  test('search finds a watch chain and tags it', async ({ page, u, lang }) => {
    await page.goto(u(''));
    const q = page.locator('#q');
    await q.fill('zetaphy');
    await expect(page.locator('body')).toContainText(lang === 'zh' ? '待收录' : 'Pending listing');
  });

  // 0.7.31 (P207): a row was the name and what is missing; it is the three tests side by side now (pending-list.spec.js)
  test('watchlist rows: logo, name and the three tests only (no badge, no date it was put on the list)', async ({ page, u, lang }) => {
    await page.goto(u(''));
    const row = page.locator('#watchlist .watch-i').first();
    await expect(row.locator('th a img, th a svg, th a .ci, th a [class*=ic]').first()).toBeAttached();
    await expect(row.locator('.wtag')).toHaveCount(0);
    await expect(row.locator('td')).toHaveCount(3);
    expect(await row.innerText()).not.toMatch(/2026-12-17|Since/); // the day it was put on the list is not shown; the day a missing point can first be met is ("from 2026-12-25")
    expect((await row.locator('td').allInnerTexts()).join(' ').length).toBeLessThan(120);
    // the rule: one short line on a desktop wide enough, no stacked cards
    if ((page.viewportSize() || {}).width >= 1000) expect((await row.boundingBox()).height).toBeLessThan(80);
  });

  test('chain page of a watch project: the facts card opens with its first row, no empty strip or divider', { tag: '@fit' }, async ({ page, u }) => {
    await page.goto(u('chains/zetaphy/'));
    const first = page.locator('#watch-note tr').first();
    await expect(first.locator('th')).toContainText(/Status|状态/);
    const b = await first.locator('th').evaluate((e) => { const c = getComputedStyle(e); return [c.borderTopWidth, c.paddingTop]; });
    expect(b[0]).toBe('0px');
    expect(b[1]).toBe('0px');
    await expect(page.locator('.dhead .badge.pend')).toBeVisible();
  });

  test('rules page: the three tests are one numbered list, no bullet on top of the number', async ({ page, u }) => {
    await page.goto(u('listing/'));
    const ol = page.locator('.prose ol.ol-n').first();
    await expect(ol.locator('li')).toHaveCount(3);
    expect(await ol.evaluate((e) => getComputedStyle(e.querySelector('li')).listStyleType)).toBe('decimal');
    expect(await ol.innerText()).not.toMatch(/^\s*\d+[.、]/m);
    // no list on the page keeps a typed number in front of its text
    for (const t of await page.locator('.prose li').allInnerTexts()) expect(t).not.toMatch(/^\d+\.\s/);
  });

  test('table filter: a name only a watch project has says so and links to it', async ({ page, u, lang }) => {
    await page.goto(u('') + '#chains');
    await page.locator('#q').fill('zetaphy');
    const empty = page.locator('#tbody .empty');
    await expect(empty).toBeVisible();
    await expect(empty).toContainText(lang === 'zh' ? '待收录名单' : 'Pending listing');
    await expect(empty.locator('a[href*="chains/zetaphy/"]')).toHaveCount(1);
    await expect(empty).not.toContainText(/No chains match|没有符合/);
  });

  test('check a coin: a watch project opens its own page with the badge', async ({ page, u }) => {
    await page.goto(u(''));
    await page.locator('#check-q').fill('zetaphy');
    await page.locator('#check-q').press('Enter');
    await expect(page).toHaveURL(/chains\/zetaphy\/$/);
    await expect(page.locator('.dhead .badge.pend')).toBeVisible();
  });

  test('an old make address for a watch chain says it is pending listing and links to the page', async ({ page, u }) => {
    await page.goto(u('make/?k=chain&c=zetaphy'));
    const note = page.locator('.mk-watch');
    await expect(note).toBeVisible();
    await expect(note.locator('.wtag')).toBeVisible();
    await expect(note.locator('a[href*="chains/zetaphy/"]')).toHaveCount(1);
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
    await box.locator('> summary').click(); // 0.7.45: the list itself is a fold, and Back finds it open
    const before = await page.evaluate(() => Math.round(window.scrollY));
    const link = box.locator('.watch-n a').first();
    const href = await link.getAttribute('href');
    await link.click();
    await expect(page).toHaveURL(new RegExp(href.replace(/^\.?\//, '').replace(/\/$/, '')));
    await page.goBack();
    await expect(page.locator('#watchlist .watch-n a').first()).toBeVisible();
    await page.waitForTimeout(400);
    expect(Math.abs((await page.evaluate(() => Math.round(window.scrollY))) - before)).toBeLessThan(200);
    // the language switch on a watch chain's page stays on that chain's page
    await page.goto(u('chains/zetaphy/'));
    const other = lang === 'zh' ? 'chains/zetaphy/' : 'zh/chains/zetaphy/';
    await page.goto(other);
    await expect(page.locator('#watch-note')).toBeVisible();
    await expect(page.locator('#watch-note')).toContainText(lang === 'zh' ? 'Pending listing' : '待收录');
  });

  // 0.7.31 (P207): a wide screen shows eleven of the one-line rows, a phone four of its cards
  test('the watchlist folds and opens', async ({ page, u, phone }) => {
    await page.goto(u(''));
    const box = page.locator('#watchlist');
    const total = await box.locator('.watch-i').count(), first = phone ? 4 : 11;
    test.skip(total <= first, 'every row fits');
    await expect(box.locator('.watch-i:visible'), 'shut at first (0.7.45)').toHaveCount(0);
    await box.locator('> summary').click();
    await expect(box.locator('.watch-i:visible')).toHaveCount(first);
    await box.locator('[data-wf]').click();
    await expect(box.locator('.watch-i:visible')).toHaveCount(total);
    await box.locator('[data-wf]').click();
    await expect(box.locator('.watch-i:visible')).toHaveCount(first);
  });

  test('narrow screens: 320 and 390 wide, light and dark', { tag: '@fit' }, async ({ page, u }) => {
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
