// The header's site name on a phone: from 360 px two short lines beside the logo, inside the bar, the same on every page (0.7.33; before, the home page had the name
// and the others the logo alone, so a reader who came from a search saw no name of the site). At 320 px the logo stands alone.
const { test, expect } = require('./helpers');

for (const width of [320, 375, 393, 430]) {
  test(`At ${width} px the site name is two short lines (at 320 the logo alone) on the home page, a chain page and the attention page`, async ({ page, u }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['', 'chains/bitcoin/', 'chains/aptos/', 'attention/']) {
      await page.goto(u(path));
      const r = await page.evaluate(() => {
        const b = document.querySelector('.brand .bn');
        const s = getComputedStyle(b);
        const g = document.createRange(); g.selectNodeContents(b); // the rows the words themselves take: the box may be taller than its one line
        const rows = [...g.getClientRects()].map((q) => q.top).sort((x, y) => x - y).filter((y, i, a) => !i || y - a[i - 1] > 4).length /* Firefox gives a word and the box round it tops a pixel apart */;
        const br = b.getBoundingClientRect(), hd = document.querySelector('.top').getBoundingClientRect(), nx = [...document.querySelectorAll('.top .tools > *')].find((e) => e.getClientRects().length).getBoundingClientRect();
        return { logoOnly: s.position === 'absolute', rows, inside: br.top >= hd.top && br.bottom <= hd.bottom, free: nx.left - g.getBoundingClientRect().right, cut: b.scrollWidth - b.clientWidth, wide: document.documentElement.scrollWidth - innerWidth };
      });
      expect(r.wide, `${path}: the page is wider than the screen`).toBeLessThanOrEqual(1);
      expect(r.logoOnly, path).toBe(width < 360);
      if (r.logoOnly) continue;
      expect(r.rows, `${path}: the site name is two lines`).toBe(2);
      expect(r.inside, `${path}: the name is inside the bar`).toBe(true);
      expect(r.free, `${path}: the name stops before the buttons`).toBeGreaterThanOrEqual(0);
    }
  });
}

// An iPhone draws Chinese characters a hair wider than a computer's browser: a name cut by its width broke inside 区块链 there and nowhere else. The letters are
// drawn wider here, and each line of the name must still end with a whole word.
test('The two lines of the name end with whole words, also where the letters are drawn wider', async ({ page, u }) => {
  await page.setViewportSize({ width: 393, height: 800 });
  await page.goto(u(''));
  for (const wider of ['0px', '0.4px', '1px']) {
    const lines = await page.evaluate((w) => {
      const b = document.querySelector('.brand .bn'), g = document.createRange(), out = [];
      b.style.letterSpacing = w;
      const tw = document.createTreeWalker(b, 4); let top = null;
      for (let x = tw.nextNode(); x; x = tw.nextNode()) for (let i = 0; i < x.length; i++) {
        g.setStart(x, i); g.setEnd(x, i + 1);
        const q = g.getClientRects()[0]; if (!q || !x.data[i].trim()) continue;
        if (top === null || Math.abs(q.top - top) > 4) { out.push(''); top = q.top; }
        out[out.length - 1] += x.data[i];
      }
      return out;
    }, wider);
    expect(lines, `letters ${wider} wider`).toEqual((await page.locator('html').getAttribute('lang')).startsWith('zh') ? ['抗量子区块链', '进度表'] : ['Post-Quantum', 'Blockchains']);
  }
});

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
          rows: Math.max(...mid) - Math.min(...mid), name: [...g.getClientRects()].map((x) => x.top).sort((x, y) => x - y).filter((y, i, q) => !i || y - q[i - 1] > 4).length, unnamed: shown.filter((e) => !(e.getAttribute('aria-label') || e.textContent.trim())).length };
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
