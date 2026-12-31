// Text at 150% on a phone is a page 268 CSS pixels wide (0.7.31, the phone check of 0.7.30, rows 2 to 9). One rule in style.css serves the whole site;
// here every kind of page is opened at that width: nothing is wider than the screen, nothing is cut at its edge, no name lies under a pill or a bar.
const { test, expect } = require('./helpers');

const PAGES = ['', 'changes/', 'x/', 'attention/', 'milestones/', 'designers/', 'data/', 'method/', 'listing/', 'compare/', 'compare/bitcoin-vs-ethereum/', 'view/', 'view/stage-1/',
  'quantum-resistant-blockchains/', 'quantum-threat/', 'topics/', 'did-ai-break-bitcoin/', 'ml-dsa/', 'about/', 'quantum-resistant-privacy-coins/', 'ethereum-layer-2/', 'quantum-address-check/', 'chains/bitcoin/', 'chains/ethereum/', 'chains/raqcoin/', 'chains/bittensor/', 'chains/qbit/', 'chains/solana/'];

test.describe('Text at 150% on a phone', () => {
  test.use({ viewport: { width: 268, height: 560 } });
  for (const p of PAGES) {
    test(`/${p}: nothing runs past the edge of the screen`, async ({ page, u }) => {
      const r = await page.goto(u(p));
      expect(r.status()).toBe(200);
      const got = await page.evaluate(() => {
        const W = document.documentElement.clientWidth, own = (e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).overflowX !== 'visible') return true; return false; };
        const shut = (e) => { const d = e.closest('details:not([open])'); return !!d && d !== e && !e.closest('summary'); }; // Firefox gives the text of a closed fold a box, zero wide; nobody sees it
        return { page: document.documentElement.scrollWidth - W, out: [...document.querySelectorAll('main *, #app *')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && q.right > W + 1 && !e.closest('svg svg, [hidden]') && !shut(e) && getComputedStyle(e).position !== 'fixed' && !own(e); }).slice(0, 4).map((e) => `${e.tagName}.${e.className.baseVal ?? e.className} "${e.textContent.trim().slice(0, 30)}"`) };
      });
      if (got.page > 0) got.out.push(...await page.evaluate(() => { const W = document.documentElement.clientWidth; return [...document.querySelectorAll('body *')].flatMap((e) => ['::before', '::after'].filter((s) => { const a = getComputedStyle(e, s); return a.content !== 'none' && a.position === 'absolute' && e.getBoundingClientRect().right - parseFloat(a.right) > W; }).map((s) => `${e.tagName}.${e.className}${s} "${e.textContent.trim().slice(0, 30)}"`)).slice(0, 4); }));
      expect(got.page, `the page slides sideways: ${got.out.join(' | ')}`).toBeLessThanOrEqual(0);
      expect(got.out).toEqual([]);
    });
  }

  test('The home page: a stage pill lies on no name, dot or bar, and the year labels of the attention strip stand apart', async ({ page, u }) => {
    await page.goto(u(''));
    const hits = await page.evaluate(() => {
      const x = (a, b) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(); return p.width && q.width && p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1; };
      const o = [];
      document.querySelectorAll('.ledger tr.row').forEach((r) => { const b = r.querySelector('.c-stage .badge'); if (b) r.querySelectorAll('.nm, .sdot').forEach((e) => { if (x(b, e)) o.push(r.dataset.id); }); });
      document.querySelectorAll('.srow').forEach((r) => { if (x(r.querySelector('.badge'), r.querySelector('.sr-bar'))) o.push(r.className); });
      return o;
    });
    expect(hits).toEqual([]);
    await page.goto(u('attention/'));
    const ys = await page.locator('.nv-yrs span').evaluateAll((s) => s.map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => [r.left, r.right]));
    for (let i = 1; i < ys.length; i++) expect(ys[i][0] - ys[i - 1][1], 'years apart').toBeGreaterThan(4);
  });
});

test.describe('Small faults of the phone check', () => {
  test('The one-year chart names its quarters in both languages; the site is named on the home page', async ({ page, u, phone }) => {
    test.skip(!phone, 'phone only');
    await page.goto(u('attention/'));
    expect(await page.evaluate(() => [...document.querySelectorAll('#att-chart > svg text')].filter((t) => /^\d+ 月$|^[A-Z][a-z]{2}$|^\d{4} 年 \d+ 月$|^[A-Z][a-z]{2} \d{4}$/.test(t.textContent.trim())).length)).toBeGreaterThanOrEqual(3);
    await page.goto(u(''));
    const bn = () => page.locator('.brand .bn').evaluate((e) => ({ w: e.getBoundingClientRect().width, cut: e.scrollWidth > e.clientWidth + 1 }));
    await expect.poll(async () => (await bn()).cut, { message: 'the name is whole, also in the wider stand-in font' }).toBe(false);
    expect((await bn()).w).toBeGreaterThan(60); // two short lines since 0.7.33
  });

  test('Algorithm table: a note has side padding, a link does not push its sentence apart, no English word is left in a Chinese parameter cell', async ({ page, u, phone, lang }) => {
    test.skip(!phone, 'phone only');
    await page.goto(u('chains/raqcoin/'));
    const r = await page.evaluate(() => ({ pad: [...document.querySelectorAll('.sig-n td')].map((e) => { const g = document.createRange(), w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); g.selectNodeContents(w.nextNode()); const n = document.querySelector('.sig-r .sg-n').getBoundingClientRect().left; return Math.abs(g.getBoundingClientRect().left - n); }), // 0.7.60: no tint behind it any more, so it stands exactly under the name
     
      gaps: [...document.querySelectorAll('.sig-n td')].filter((v) => v.querySelector('a') && v.textContent.length > 60).map((v) => { const g = document.createRange(); g.selectNodeContents(v); const t = [...new Set([...g.getClientRects()].filter((q) => q.height < 40).map((q) => Math.round(q.top)))].sort((a, b) => a - b); return Math.max(...t.slice(1).map((y, i) => y - t[i])); }) }));
    expect(r.pad.length).toBeGreaterThan(0); expect(r.gaps.length).toBeGreaterThan(0); expect(Math.max(...r.pad)).toBeLessThanOrEqual(1);
    expect(Math.max(...r.gaps), 'even lines').toBeLessThan(32);
    if (lang === 'zh') for (const c of ['ethereum', 'bittensor']) { await page.goto(u(`chains/${c}/`)); expect((await page.locator('.sigtab .mono').allTextContents()).join(' ')).not.toMatch(/signatures|padded/); }
  });

  test('A progress entry begins with a capital and shows no backticks; the code box breaks its address after a slash', async ({ page, u, lang }) => {
    for (const c of ['bitcoin', 'bittensor']) {
      await page.goto(u(`chains/${c}/`));
      const t = await page.locator('li.tl .txt, li.tl .l-tech').allTextContents();
      expect(t.length).toBeGreaterThan(2);
      expect(t.filter((x) => x.includes('`') || (lang === 'en' && /^[a-z]+ /.test(x.trim())))).toEqual([]);
    }
    await page.goto(u('data/'));
    const s = page.locator('#sn-one');
    expect(await s.evaluate((e) => e.querySelectorAll('wbr').length)).toBeGreaterThan(3);
    expect(await s.evaluate((e) => e.getBoundingClientRect().width / e.parentElement.getBoundingClientRect().width)).toBeGreaterThan(0.6);
  });
});
