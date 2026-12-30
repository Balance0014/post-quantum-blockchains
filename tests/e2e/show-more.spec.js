// 0.7.60 (30 December 2026, an iPhone in X, the page of Raqcoin): "Show 6 more" was pressed and nothing seemed to happen: the browser had kept the
// button still, and the new rows had grown above the screen. For every button that shows more: the first new thing stands where the button was,
// also in a browser that keeps the button still. No engine of this suite does that by itself, so the test does it: at each frame after the press
// it scrolls by as much as the button has moved. Behind it was the order: Raqcoin's six folded rows stood between two rows on show, so they opened
// over the row being read. What is folded comes after everything on show; the home table alone keeps its groups, each with its own rows folded.
const { test, expect } = require('./helpers');

const MORE = '#app :is([data-fold], [data-wf], [data-run], [data-rel], #showall button, #st-more, #xmore)';
const PAGES = ['', 'chains/raqcoin/', 'chains/bitcoin/', 'chains/ethereum/', 'changes/', 'milestones/', 'x/'];
test('Show more: nothing on show stands after what is folded, on every page with such a button', async ({ page, u }) => {
  const ids = require('../../data/chains.json').chains.map((c) => c.id);
  expect(ids.length).toBeGreaterThan(100);
  await page.goto(u('chains/raqcoin/'));
  const { bad, n } = await page.evaluate(async (urls) => {
    const bad = [], root = location.pathname.replace(/(?:zh\/)?chains\/raqcoin\/$/, ''); let n = 0;
    await Promise.all(urls.map(async (url) => {
      const doc = new DOMParser().parseFromString(await (await fetch(root + url)).text(), 'text/html');
      for (const b of doc.querySelectorAll('#app [data-fold]')) {
        n++; let folded = false;
        for (const e of b.closest('ul, ol, .sigs').querySelectorAll('li, tbody tr')) {
          if (e.contains(b)) continue;
          if (e.closest('[data-x]')) folded = true; else if (folded) { bad.push(`${url}: ${b.textContent}`); break; }
        }
      }
    }));
    return { bad, n };
  }, [...ids.map((i) => u(`chains/${i}/`)), ...PAGES.map((p) => u(p))]);
  expect(n).toBeGreaterThan(80);
  expect(bad).toEqual([]);
});

const later = (page, ms = 350) => page.waitForTimeout(ms);

for (const path of PAGES) {
  for (const holds of [false, true]) {
    test(`Show more: /${path} what opens stands where the button was${holds ? ', in a browser that keeps the button still' : ''}`, async ({ page, u }) => {
      const res = await page.goto(u(path));
      expect(res.status()).toBe(200);
      await later(page, 1700); // the page has put the reader's place back
      await page.evaluate(() => document.querySelectorAll('#app details').forEach((d) => { d.open = true; }));
      const n = await page.locator(MORE).count();
      let tried = 0;
      for (let i = 0; i < n; i++) {
        const b = page.locator(MORE).nth(i);
        if (!(await b.isVisible()) || (await b.getAttribute('aria-expanded')) === 'true') continue;
        tried++;
        await b.evaluate((x) => window.scrollBy({ top: x.getBoundingClientRect().top - innerHeight * 0.6, behavior: 'instant' }));
        await later(page, 250);
        const y = await b.evaluate((x, hold) => {
          const on = (e) => e.getClientRects().length > 0, key = (e) => (e.matches('tr') && (e.dataset.id || e.textContent)) || e; // the home table is drawn anew: the head of a group is not new because its element is
          window.T_WAS = new Set([...document.querySelectorAll('#app li, #app tr, #app .upd-day')].filter(on).map(key));
          window.T_NEW = () => [...document.querySelectorAll('#app li, #app tr, #app .upd-day')].find((e) => on(e) && !window.T_WAS.has(key(e)) && !e.contains(x));
          const y0 = x.getBoundingClientRect().top;
          // as the browser does it: once, after the layout that the press caused
          if (hold) x.addEventListener('click', () => requestAnimationFrame(() => requestAnimationFrame(() => { if (on(x)) window.scrollBy({ top: x.getBoundingClientRect().top - y0, behavior: 'instant' }); })), { once: true });
          return y0;
        }, holds);
        const name = (await b.innerText()).trim();
        await b.click();
        await later(page);
        const top = await page.evaluate(() => { const e = window.T_NEW(); return e ? e.getBoundingClientRect().top : null; });
        expect(top, `${name}: something new is on the page`).not.toBeNull();
        expect(Math.abs(top - y), `${name}: the first new thing is at ${Math.round(top)}, the button was at ${Math.round(y)}`).toBeLessThanOrEqual(33);
      }
      expect(tried, 'the page has such a button').toBeGreaterThan(0);
    });
  }
}
