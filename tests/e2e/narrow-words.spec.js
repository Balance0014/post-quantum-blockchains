// 0.7.60: in the narrow boxes at the top of an article ("Yes, opt-in", three beside each other) a word with a hyphen stays on one line.
// Not at 320 px: that is a page at 400 % zoom, where style.css lets every phrase break rather than widen the page.
const { test, expect } = require('./helpers');

test('A word with a hyphen is not cut in the boxes at the top of a page', async ({ page, u, phone }) => {
  test.skip(!phone, 'a narrow screen');
  let seen = 0;
  for (const w of [360, 390]) {
    await page.setViewportSize({ width: w, height: 844 });
    for (const p of ['quantum-resistant-blockchains/', 'quantum-threat/']) {
      await page.goto(u(p));
      const { n, cut } = await page.evaluate(() => {
        const cut = []; let n = 0;
        document.querySelectorAll('.qls-bar a, .nums a').forEach((a) => {
          const t = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
          while (t.nextNode()) for (const m of t.currentNode.nodeValue.matchAll(/[A-Za-z]+-[A-Za-z]+/g)) {
            const g = document.createRange(); g.setStart(t.currentNode, m.index); g.setEnd(t.currentNode, m.index + m[0].length); n++;
            if (new Set([...g.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top))).size > 1) cut.push(m[0]);
          }
        });
        return { n, cut };
      });
      seen += n; expect(cut, `/${p} at ${w} px`).toEqual([]);
    }
  }
  if (await page.locator('html').getAttribute('lang') === 'en') expect(seen).toBeGreaterThan(0);
});
