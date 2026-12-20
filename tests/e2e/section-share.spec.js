// the Share buttons of a chain page's "Signature algorithms" and "Progress" sections (12-18): a link to the section, and an image
// drawn in the browser (cards.js, job.rows); they sit beside the section title, also on a phone
const { test, expect } = require('./helpers');

for (const [chain, sections] of [['raqcoin', ['d-sigs', 'd-prog']], ['ethereum', ['d-prog']], ['nexus', ['d-prog']]]) {
  test(`${chain}: each section has its own Share button, the image draws without errors and the anchor lands`, async ({ page, u, phone }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(u(`chains/${chain}/`));
    for (const id of sections) {
      const btn = page.locator(`#sh-sec-${id}`).locator('xpath=..').locator('.share-b');
      await expect(btn).toHaveCount(1);
      const title = page.locator(id === 'd-sigs' ? '#d-sigs' : '#d-prog-h');
      const [bt, tt] = [await btn.boundingBox(), await title.boundingBox()];
      expect(Math.abs(bt.y + bt.height / 2 - (tt.y + tt.height / 2)), `${id}: the button sits on the title's line`).toBeLessThan(phone ? 40 : 30);
      await btn.scrollIntoViewIfNeeded();
      await btn.click();
      const fig = page.locator(`#sh-sec-${id} .sp-img`);
      await expect(fig).toHaveAttribute('data-ready', '1', { timeout: 20000 });
      const r = await page.evaluate(() => ({ cuts: PQCards.cuts, min: PQCards.minFont, floor: PQCards.floor, texts: PQCards.texts.length, band: PQCards.band }));
      expect(r.cuts).toEqual([]);
      expect(r.min).toBeGreaterThanOrEqual(r.floor);
      expect(r.texts).toBeGreaterThan(4);
      expect(r.band, `${id}: empty band`).toBeLessThanOrEqual(0.22);
      await page.keyboard.press('Escape');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    expect(errors).toEqual([]);
    for (const id of sections) {
      const slug = id === 'd-sigs' ? 'sigs' : 'progress';
      await page.goto(u(`chains/${chain}/share/${slug}/`));
      await expect(page).toHaveURL(new RegExp(`chains/${chain}/#${id}$`));
      await expect.poll(() => page.evaluate((i) => { const r = document.getElementById(i).getBoundingClientRect(); const nav = document.querySelector(".dtoc"); const menuBottom = nav && getComputedStyle(nav).position === "sticky" && innerWidth < 1100 ? nav.getBoundingClientRect().bottom : 0; return r.top >= menuBottom - 5 && r.top < innerHeight; }, id)).toBe(true);
    }
  });
}

test('a chain page without a table has no signature-table button', async ({ page, u }) => {
  // which chain has no signature rows moves as entries gain a table; read it from the data
  const chain = require('../../data/chains.json').chains.find((c) => !c.sig_sets);
  expect(chain, 'a chain with no signature rows').toBeTruthy();
  await page.goto(u(`chains/${chain.id}/`));
  await expect(page.locator('table.sigtab')).toHaveCount(0);
  await expect(page.locator('#sh-sec-d-sigs')).toHaveCount(0);
});
