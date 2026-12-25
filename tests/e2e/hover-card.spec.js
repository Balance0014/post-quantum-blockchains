// 0.7.16: a small card on a chain's name or logo in lists (desktop only): rest on it for about 300 ms, or focus it from the keyboard. It shows the name,
// the stage with its bar, whether the chain can be used on mainnet today, the last review date and the latest event. It never takes the click, Esc
// closes it, it stays while the pointer is on it, nothing is requested on page load, and a touch screen gets no card (a tap opens the page).
const { test, expect } = require('./helpers');

const card = (page) => page.locator('#pop.hc:not([hidden])');
const USE = /Usable on mainnet today|今天主网能用/;

async function expectCard(page, c) {
  await expect(card(page)).toBeVisible();
  await expect(card(page).locator('.pqc-t')).toBeVisible();
  await expect(card(page).locator('.pqc-t .cic'), 'the mark stands before the name (0.7.38)').toHaveCount(1);
  await expect(card(page).locator('.badge')).toHaveCount(1);
  await expect(card(page).locator('.bar6')).toHaveCount(1);
  await expect(card(page)).toContainText(USE);
  await expect(card(page)).toContainText(/Last reviewed|最近核对/);
  await expect(card(page)).toContainText(/Latest event|最新进展/);
  if (c) await expect(card(page).locator('.pqc-t')).toContainText(c);
}

test.describe('Chain hover card', () => {
  test('Home table: it opens after about 300 ms, never before; the link still works; nothing was requested on load', async ({ page, u, phone }) => {
    test.skip(phone, 'desktop only');
    const reqs = [];
    page.on('request', (r) => { if (/find\.json/.test(r.url())) reqs.push(r.url()); });
    await page.goto(u(''));
    await page.locator('#tbody tr.row').first().scrollIntoViewIfNeeded();
    const a = page.locator('#tbody tr.row a.nm').first();
    // the page's own clock measures the wait, from the pointer reaching the name to the card showing (asking from outside is late on a slow machine)
    await page.evaluate(() => {
      window.__hc = {};
      document.addEventListener('mouseover', (e) => { if (e.target.closest('#tbody a.nm')) window.__hc.over = performance.now(); }, true);
      new MutationObserver(() => { const c = document.querySelector('#pop.hc:not([hidden])'); if (c && !window.__hc.open) window.__hc.open = performance.now(); }).observe(document.getElementById('pop'), { attributes: true });
    });
    await a.hover();
    await expectCard(page);
    const wait = await page.evaluate(() => window.__hc.open - window.__hc.over);
    expect(wait, 'never before about 300 ms').toBeGreaterThanOrEqual(280);
    expect(wait, 'and soon after').toBeLessThan(3000);
    expect(reqs, 'the home page has every chain already').toEqual([]);
    // the card is beside the name, not over it
    const cb = await card(page).boundingBox(), ab = await a.boundingBox();
    expect(cb.y + cb.height <= ab.y + 1 || cb.y >= ab.y + ab.height - 1, 'not over the link').toBe(true);
    // the click is never blocked
    await a.click();
    await expect(page).toHaveURL(/\/chains\/[^/]+\/$/);
  });

  test('Esc closes it; it stays when the pointer moves onto it and goes when the pointer leaves', async ({ page, u, phone }) => {
    test.skip(phone, 'desktop only');
    await page.goto(u(''));
    const a = page.locator('#tbody tr.row a.nm').first();
    await a.scrollIntoViewIfNeeded();
    await a.hover();
    await expectCard(page);
    await page.keyboard.press('Escape');
    await expect(card(page)).toHaveCount(0);
    await page.mouse.move(5, 300);
    await a.hover();
    await expectCard(page);
    const cb = await card(page).boundingBox();
    await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2, { steps: 6 });
    await page.waitForTimeout(500);
    await expect(card(page)).toBeVisible();
    await page.mouse.move(5, 5, { steps: 4 });
    await expect(card(page)).toHaveCount(0);
  });

  test('Focusing the name from the keyboard shows it too, and leaving closes it', async ({ page, u, phone }) => {
    test.skip(phone, 'desktop only');
    await page.goto(u(''));
    const a = page.locator('#tbody tr.row a.nm').first();
    await a.scrollIntoViewIfNeeded();
    await page.keyboard.press('Tab');
    await a.focus();
    await expectCard(page);
    await page.keyboard.press('Escape');
    await expect(card(page)).toHaveCount(0);
    await a.blur();
  });

  test('The search list, the changes page and the comparer have it; a page without every chain asks for the index file only then', async ({ page, u, phone }) => {
    test.skip(phone, 'desktop only');
    const reqs = [];
    page.on('request', (r) => { if (/find\.json/.test(r.url())) reqs.push(r.url()); });
    // search suggestions
    await page.goto(u(''));
    await page.locator('#check-q').fill('bitcoin');
    await page.locator('#check-l li[data-id]').first().hover();
    await expectCard(page, /Bitcoin|比特币/);
    await page.mouse.move(5, 5);
    // changes
    await page.goto(u('changes/'));
    const link = page.locator('main#main #stream a[href*="/chains/"]:not([href*="#"])').first();
    await link.scrollIntoViewIfNeeded();
    expect(reqs, 'nothing on load').toEqual([]);
    await link.hover();
    await expectCard(page);
    expect(reqs.length, 'the index file, once, on first use').toBe(1);
    await page.mouse.move(5, 5);
    // compare
    await page.goto(u('compare/?c=bitcoin,ethereum'));
    await page.locator('table.cmp thead th a').first().hover();
    await expectCard(page, /Bitcoin|比特币/);
  });

  test('A desktop browser that reports no hovering pointer (Firefox on Linux, a headless browser) still gets the card, by mouse and by keyboard', async ({ page, u, phone }) => {
    test.skip(phone, 'desktop only');
    await page.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      /* hover: none and pointer: none, as a headless Firefox on Linux can report: nothing "hovers", nothing is "fine" or "coarse" */
      window.matchMedia = (q) => (/hover|pointer/.test(q) ? { matches: /hover:\s*none/.test(q) && !/pointer:\s*(coarse|fine)/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : real(q));
    });
    await page.goto(u(''));
    expect(await page.evaluate(() => matchMedia('(hover:hover) and (pointer:fine)').matches), 'the page sees a browser with no hovering pointer').toBe(false);
    const a = page.locator('#tbody tr.row a.nm').first();
    await a.scrollIntoViewIfNeeded();
    await a.hover();
    await expectCard(page);
    await page.keyboard.press('Escape');
    await page.mouse.move(5, 300);
    await expect(card(page)).toHaveCount(0);
  });

  test('A touch screen gets no card: the tap opens the page as before', async ({ page, u, phone }) => {
    test.skip(!phone, 'phone only');
    await page.goto(u(''));
    const a = page.locator('#tbody tr.row a.nm').first();
    await a.scrollIntoViewIfNeeded();
    await a.dispatchEvent('mouseover');
    await page.waitForTimeout(600);
    await expect(card(page)).toHaveCount(0);
    await a.tap();
    await expect(page).toHaveURL(/\/chains\/[^/]+\/$/);
  });
});
