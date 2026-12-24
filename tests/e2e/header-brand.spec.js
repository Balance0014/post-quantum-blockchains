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

// 0.7.33 (24 December): the bar was 88% full at 1000 px, with four boxed buttons and nowhere more than 21 px of open space. Of twenty top products, the two
// with a long name beside the mark (Cloudflare, TradingView) keep the menu 110 px or more away from it. Ours stands in the middle, on the same spot of every page.
for (const width of [961, 1000, 1100, 1199, 1200, 1280, 1440]) {
  test(`At ${width} px the menu stands in the middle with open space on both sides, one box at most, and the bar ends on the screen`, async ({ page, u, isMobile }) => {
    test.skip(isMobile, 'the width is set by the test');
    await page.setViewportSize({ width, height: 800 });
    const at = new Set();
    for (const path of ['', 'chains/bitcoin/', 'changes/']) {
      await page.goto(u(path));
      const r = await page.evaluate(() => {
        const q = (s) => document.querySelector(s).getBoundingClientRect(), shown = [...document.querySelectorAll('.top a, .top button')].filter((e) => e.getClientRects().length && !e.closest('.ng-pop, .menu-pop'));
        const boxed = shown.filter((e) => { const s = getComputedStyle(e); return parseFloat(s.borderTopWidth) > 0 && !/rgba\(0, 0, 0, 0\)|transparent/.test(s.borderTopColor); });
        const mid = shown.map((e) => { const b = e.getBoundingClientRect(); return (b.top + b.bottom) / 2; });
        const n = document.querySelector('.brand .bn'), g = document.createRange(); g.selectNodeContents(n);
        return { gap: q('.tools').left - q('#nav').right, left: q('#nav').left - q('.brand').right, x: Math.round(q('#nav').left), off: Math.abs((q('#nav').left + q('#nav').right) / 2 - document.documentElement.clientWidth / 2), right: Math.max(...shown.map((e) => e.getBoundingClientRect().right)), W: document.documentElement.clientWidth, boxed: boxed.map((e) => e.id || e.className), h: q('.top').height,
          rows: Math.max(...mid) - Math.min(...mid), name: new Set([...g.getClientRects()].map((x) => Math.round(x.top))).size, unnamed: shown.filter((e) => !(e.getAttribute('aria-label') || e.textContent.trim())).length };
      });
      const room = width < 1000 ? 24 : 40; // the tests draw every letter wider than readers see: with our own letters it is 60 px and more
      expect(r.left, `/${path}: open space between the name and the menu`).toBeGreaterThanOrEqual(room);
      expect(r.gap, `/${path}: open space between the menu and the tools`).toBeGreaterThanOrEqual(room);
      expect(r.off, `/${path}: the menu is on the page's middle line`).toBeLessThanOrEqual(2);
      at.add(r.x);
      expect(r.right, `/${path}: the last button is on the screen`).toBeLessThanOrEqual(r.W - 12);
      expect(r.boxed, `/${path}: only the search is boxed`).toEqual(r.boxed.filter((x) => x === 'hd-check'));
      expect(r.name, `/${path}: the name is one line, or two in English where the bar is narrow`).toBeLessThanOrEqual(width < 1200 ? 2 : 1);
      expect(r.rows, `/${path}: one row`).toBeLessThanOrEqual(2);
      expect(r.h).toBeLessThanOrEqual(64);
      expect(r.unnamed, `/${path}: every icon has a name for a screen reader`).toBe(0);
    }
    expect(at.size, 'the menu does not move from page to page').toBe(1);
  });
}
