// At normal text size the large-text rules do nothing: the header stays one line high and no heading or footer heading breaks inside a word.
// (The rules for large text are under html.bt, which the page sets only when the text is large; big-text.spec.js covers that side.)
const { test, expect } = require('./helpers');

const PAGES = ['', 'chains/bitcoin/', 'official/', 'method/'];
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1440];

test.describe('Normal text size', () => {
  test('the page is not in large-text mode', async ({ page, u }) => {
    await page.goto(u(''));
    await expect(page.locator('html')).not.toHaveClass(/\bbt\b/);
  });
  for (const p of PAGES) {
    test(`/${p}: header one line high and no heading broken inside a word, at every width`, async ({ page, u, phone }) => {
      test.skip(phone, 'the widths are set by the test');
      await page.goto(u(p));
      await page.evaluate(() => document.fonts.ready);
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: 900 });
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const r = await page.evaluate(() => {
          const top = document.querySelector('.top').getBoundingClientRect().height;
          const broken = [], rg = document.createRange();
          for (const h of document.querySelectorAll('h1, h2, h3, h4, footer :is(b, strong, .fh, [class*="-h"])')) {
            if (!h.getClientRects().length) continue;
            const tw = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
            for (let n = tw.nextNode(); n; n = tw.nextNode()) {
              for (const m of n.data.matchAll(/\S+/g)) {
                rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
                const tops = new Set([...rg.getClientRects()].filter((x) => x.width).map((x) => Math.round(x.top)));
                if (/^[A-Za-z]{4,}$/.test(m[0]) && tops.size > 1) broken.push(`${m[0]} (in ${h.tagName.toLowerCase()}.${h.className})`);
              }
            }
          }
          return { top, broken: broken.slice(0, 5) };
        });
        expect(r.top, `/${p} at ${w}: the header's height`).toBeLessThan(70);
        expect(r.broken, `/${p} at ${w}: words broken in a heading`).toEqual([]);
      }
    });
  }
});
