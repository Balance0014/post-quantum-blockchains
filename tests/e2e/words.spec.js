// Chinese headings break only between words (0.7.34). Safari has no word-break:auto-phrase, and an iPhone draws Chinese characters a hair wider than a computer's
// browser, so 截至, 阶段 and 签名 were split at the end of a line there and nowhere else. The letters are drawn at three widths here.
const { test, expect } = require('./helpers');

test('Chinese: no heading, table head or fold title splits a word at the end of a line, however wide the letters', async ({ page, u, isMobile }) => {
  test.skip(!isMobile, 'a phone line is the narrow one');
  await page.goto(u(''));
  test.skip(!(await page.locator('html').getAttribute('lang')).startsWith('zh'), 'Chinese only');
  for (const path of ['', 'attention/', 'method/', 'official/', 'edge-cases/', 'questions/', 'changes/', 'chains/cronos/']) {
    await page.goto(u(path));
    for (const wider of ['0px', '0.35px', '0.8px']) {
      const [n, cut] = await page.evaluate((w) => {
        // words.html puts a <wbr> between any two words, so a line that ends inside one piece of text, between two Chinese characters, ends inside a word
        const out = [], han = /[\u4e00-\u9fff]/; let n = 0;
        for (const h of document.querySelectorAll('#app .wb')) {
          if (!h.getClientRects().length) continue; n++;
          h.style.letterSpacing = w;
          const g = document.createRange(), tw = document.createTreeWalker(h, 4);
          for (let t = tw.nextNode(); t; t = tw.nextNode()) for (let i = 1, p = null; i <= t.length; i++) {
            g.setStart(t, i - 1); g.setEnd(t, i); const r = g.getClientRects()[0];
            if (p && r && han.test(t.data[i - 1]) && han.test(t.data[i - 2]) && r.top > p.top + p.height / 2) out.push(`${t.data.slice(Math.max(0, i - 7), i - 1)} / ${t.data.slice(i - 1, i + 5)}`);
            p = r;
          }
          h.style.letterSpacing = '';
        }
        return [n, out];
      }, wider);
      expect(n, `/${path}: the headings are marked`).toBeGreaterThan(0);
      expect(cut, `/${path}, letters ${wider} wider: words split over two lines`).toEqual([]);
    }
  }
});
