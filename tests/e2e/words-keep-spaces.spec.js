// 0.7.63: the footer of every Chinese page on a phone read "CC BY4.0". A link made flex for a finger-sized target sets the pieces of its
// words apart as columns, and the spaces between them are gone. Text beside another element inside a flex box needs a gap, or a box of its own.
const { test, expect } = require('./helpers');

const PAGES = ['', 'chains/bitcoin/', 'chains/raqcoin/', 'method/', 'official/', 'designers/', 'compare/bitcoin-vs-ethereum/', 'questions/', 'quantum-resistant-blockchains/', 'data/', 'attention/', 'changes/'];

for (const path of PAGES) test(`no space between two words is lost: /${path}`, async ({ page, u }) => {
  await page.goto(u(path));
  await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  const lost = await page.evaluate(() => {
    document.querySelectorAll('details').forEach((d) => { d.open = true; });
    const out = [];
    for (const e of document.querySelectorAll('body *')) {
      const s = getComputedStyle(e);
      if (!/flex|grid/.test(s.display) || (parseFloat(s.columnGap) || 0) >= 3 || !e.getClientRects().length) continue;
      const kids = [...e.childNodes];
      kids.forEach((t, i) => {
        if (t.nodeType !== 3 || !t.data.trim()) return;
        const next = kids[i + 1], prev = kids[i - 1];
        if ((next && next.nodeType === 1 && /[ \n]$/.test(t.data)) || (prev && prev.nodeType === 1 && /^[ \n]/.test(t.data))) out.push(`${e.tagName}.${e.className.baseVal ?? e.className}: ${e.textContent.trim().slice(0, 60)}`);
      });
    }
    return [...new Set(out)];
  });
  expect(lost).toEqual([]);
});
