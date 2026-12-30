// Chinese headings break only between words (0.7.34). Safari has no word-break:auto-phrase, and an iPhone draws Chinese characters a hair wider than a computer's
// browser, so 截至, 阶段 and 签名 were split at the end of a line there and nowhere else. The letters are drawn at three widths here.
const { test, expect } = require('./helpers');

// 0.7.38: the title of /compare/ read 「比 特 币、 以太 坊」 in Firefox. A break mark straight inside a row of boxes (display:flex) is a box of its
// own there, and the row's gap stands around it. No other test drew a title that such a row lays out, in Firefox, in Chinese
test('Chinese: the letters of a title, a table head or a fold title stand together (no gap where a line may break)', async ({ page, u }) => {
  await page.goto(u(''));
  test.skip(!(await page.locator('html').getAttribute('lang')).startsWith('zh'), 'Chinese only');
  for (const path of ['', 'compare/?c=bitcoin,ethereum', 'compare/?c=bitcoin,ethereum,solana,zcash', 'view/?c=btc,eth,sol', 'view/', 'make/', 'chains/bitcoin/', 'method/']) {
    await page.goto(u(path));
    await expect(page.locator('#app .wb').first()).toBeAttached();
    const [n, far] = await page.evaluate(() => {
      const out = [], han = /[\u4e00-\u9fff]/, g = document.createRange(); let n = 0;
      for (const h of document.querySelectorAll('#app .wb')) {
        if (!h.getClientRects().length) continue;
        const tw = document.createTreeWalker(h, 4), size = parseFloat(getComputedStyle(h).fontSize); let p = null, c = '', box = null;
        for (let t = tw.nextNode(); t; t = tw.nextNode()) { const own = t.parentElement.closest('pq-w') ? t.parentElement.closest('pq-w').parentElement : t.parentElement;
          for (let i = 0; i < t.length; i++) { g.setStart(t, i); g.setEnd(t, i + 1); const r = g.getClientRects()[0]; if (!r) continue;
            if (p && own === box && han.test(c) && han.test(t.data[i]) && Math.abs(r.top - p.top) < r.height / 2) { n++; if (r.left - p.right > size * 0.2) out.push(`${h.textContent.trim().slice(0, 24)}: ${c} ${t.data[i]}`); }
            p = r; c = t.data[i]; box = own; } }
      }
      return [n, out];
    });
    expect(n, `/${path}: pairs of letters looked at`).toBeGreaterThan(0);
    expect(far, `/${path}: letters pulled apart`).toEqual([]);
  }
});

test('Chinese: no heading, table head or fold title splits a word at the end of a line, however wide the letters', async ({ page, u, isMobile }) => {
  test.skip(!isMobile, 'a phone line is the narrow one');
  await page.goto(u(''));
  test.skip(!(await page.locator('html').getAttribute('lang')).startsWith('zh'), 'Chinese only');
  for (const path of ['', 'attention/', 'method/', 'official/', 'edge-cases/', 'questions/', 'changes/', 'chains/cronos/', 'view/sgn-both/', 'view/sgn-pqs/']) {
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
      if (path.startsWith('view/sgn-')) expect(await page.locator('#app .vw-s.wb').count(), `/${path}: the sentences under the title are marked too`).toBeGreaterThan(0);
      expect(cut, `/${path}, letters ${wider} wider: words split over two lines`).toEqual([]);
    }
  }
});
