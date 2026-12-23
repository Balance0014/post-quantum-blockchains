// The header's site name never wraps onto two lines: on a chain page at 375px (the search button takes room the home page does not need),
// and at 320 to 430px on every kind of page, in both languages. Up to 440px the logo stands alone beside the search button; the home page, which has no such button, names the site (0.7.31).
const { test, expect } = require('./helpers');

for (const width of [320, 375, 393, 430]) {
  test(`At ${width} px the site name is one line (or the logo alone) on the home page, a chain page and the attention page`, async ({ page, u }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['', 'chains/bitcoin/', 'chains/aptos/', 'attention/']) {
      await page.goto(u(path));
      const r = await page.evaluate(() => {
        const b = document.querySelector('.brand .bn');
        const s = getComputedStyle(b);
        const g = document.createRange(); g.selectNodeContents(b); // the rows the words themselves take: the box may be taller than its one line
        const rows = new Set([...g.getClientRects()].map((q) => Math.round(q.top))).size;
        return { logoOnly: s.position === 'absolute', rows, wide: document.documentElement.scrollWidth - innerWidth };
      });
      expect(r.wide, `${path}: the page is wider than the screen`).toBeLessThanOrEqual(1);
      if (!r.logoOnly) expect(r.rows, `${path}: the site name takes more than one line`).toBe(1);
    }
  });
}
