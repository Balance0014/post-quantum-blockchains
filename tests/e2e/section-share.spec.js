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
      await expect.poll(() => page.evaluate((i) => { const r = document.getElementById(i).getBoundingClientRect(); const nav = document.querySelector("nav.toc"); const menuBottom = nav && getComputedStyle(nav).position === "sticky" && innerWidth < 1100 ? nav.getBoundingClientRect().bottom : 0; return r.top >= menuBottom - 5 && r.top < innerHeight; }, id)).toBe(true);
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

test('Phones: the image buttons under "Images to share" stand clear of their date line and of each other', async ({ page, u, phone }) => {
  test.skip(!phone, 'the rule is for touch screens');
  // the card is there for seven days after a step: take the chains that have it today, newest step first (25 December: TRON's had gone)
  const newest = [...require('../../data/chains.json').chains].filter((c) => c.latest_step && c.latest_step.date).sort((x, y) => (x.latest_step.date < y.latest_step.date ? 1 : -1)).slice(0, 20);
  let seen = 0;
  for (const c of newest) {
    if (seen === 2) break;
    const path = `chains/${c.id}/`;
    await page.goto(u(path));
    if (!(await page.locator('.fl-t').count())) continue;
    seen++;
    const card = page.locator('.fl-t').first();
    await card.evaluate((x) => { for (let d = x.closest('details'); d; d = d.parentElement.closest('details')) d.open = true; });
    const hits = await card.evaluate((t) => {
      const R = (n) => (n.nodeType === 3 ? (() => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()]; })() : [n.getBoundingClientRect()]);
      const out = [], over = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const btns = [...t.querySelectorAll('.btn')], words = [], w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) if (w.currentNode.data.trim() && !w.currentNode.parentElement.closest('.btn')) words.push(w.currentNode);
      btns.forEach((b, j) => { for (const x of words) if (R(x).some((r) => over(R(b)[0], r))) out.push(`${b.innerText} over "${x.data.trim().slice(0, 40)}"`);
        for (const c of btns.slice(j + 1)) if (over(R(b)[0], R(c)[0])) out.push(`${b.innerText} over ${c.innerText}`); });
      return btns.length ? out : ['no buttons'];
    });
    expect(hits, path).toEqual([]);
  }
  expect(seen, 'chains with a card').toBe(2);
});
