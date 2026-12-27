// what of a chain page is shared, and where the addresses shared before lead
const { test, expect } = require('./helpers');

// 0.7.45: the page has one Share menu; the addresses of the two sections that were shared before still land on them
for (const [chain, sections] of [['raqcoin', ['d-sigs', 'd-prog']], ['ethereum', ['d-prog']]]) {
  test(`${chain}: one Share menu, and the old addresses of its sections land on them`, async ({ page, u }) => {
    await page.goto(u(`chains/${chain}/`));
    await expect(page.locator('[id^="sh-sec-"]')).toHaveCount(0);
    for (const id of sections) {
      await page.goto(u(`chains/${chain}/share/${id === 'd-sigs' ? 'sigs' : 'progress'}/`));
      await expect(page).toHaveURL(new RegExp(`chains/${chain}/#${id}$`));
      await expect(page.locator(`#${id}`)).toBeInViewport();
    }
  });
}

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
