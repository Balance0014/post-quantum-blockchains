// 0.7.64 (31 December 2026, a phone, the Topics page: "I cannot tell which words belong to which picture"): what belongs together is seen at once.
// A picture and its words share a frame; the space above a heading is clearly larger than the space to what it heads
const { test, expect } = require('./helpers');

test('Topics: a picture and its words are one framed card, and the cards stand apart', async ({ page, u }) => {
  await page.goto(u('topics/')); await expect(page.locator('.tpc-a').first()).toBeVisible();
  const r = await page.evaluate(() => { const L = [...document.querySelectorAll('.tpc-a')], c = getComputedStyle(L[0]), bx = L.map((e) => e.getBoundingClientRect()), sub = bx.slice(1).map((b, i) => (Math.abs(b.left - bx[i].left) < 2 ? b.top - bx[i].bottom : b.left - bx[i].right)).filter((x) => x > 0);
    return { n: L.length, frame: parseFloat(c.borderTopWidth) > 0 && c.borderTopStyle === 'solid', inside: L.every((e) => { const o = e.getBoundingClientRect(); return [...e.children].every((k) => { const q = k.getBoundingClientRect(); return q.left >= o.left && q.right <= o.right && q.bottom <= o.bottom; }); }), gap: Math.min(...sub), within: Math.max(...L.map((e) => e.querySelector('.tpc-k').getBoundingClientRect().top - e.querySelector('.tp-cv').getBoundingClientRect().bottom)) }; });
  expect(r.n).toBeGreaterThan(3); expect(r.frame).toBe(true); expect(r.inside).toBe(true); expect(r.gap).toBeGreaterThan(r.within * 1.4);
});

const PAGES = ['', 'attention/', 'x/', 'changes/', 'chains/bitcoin/', 'chains/raqcoin/', 'designers/', 'official/', 'milestones/', 'method/', 'data/', 'listing/', 'compare/'];
test('a heading stands nearer to what it heads than to what came before', async ({ page, u, phone }) => {
  test.skip(!phone, 'the phone has one column: there the space alone says what belongs together'); test.setTimeout(90000); const bad = [];
  for (const p of PAGES) {
    await page.goto(u(p)); await expect.poll(() => page.evaluate(() => document.documentElement.dataset.app)).toBe('ready'); await page.evaluate(() => document.documentElement.classList.add('pq-cv')); await page.waitForTimeout(250);
    bad.push(...(await page.evaluate(() => { const vis = (e) => e.offsetParent && e.getBoundingClientRect().height > 1, out = [];
      const near = (h, k) => { for (let b = h; b && b.id !== 'app'; b = b.parentElement) { let q = b[k]; while (q && !vis(q)) q = q[k]; if (q) return q; } return null; };
      for (const h of document.querySelectorAll('#app h2')) { if (!vis(h) || h.closest('.card,.nw-b,li,details,.sr,.vh') || h.matches('.sr,.vh')) continue; const a = near(h, 'previousElementSibling'), z = near(h, 'nextElementSibling'); if (!a || !z) continue; const r = h.getBoundingClientRect(), up = r.top - a.getBoundingClientRect().bottom, dn = z.getBoundingClientRect().top - r.bottom; if (up < dn * 1.4) out.push(`${h.textContent.trim().slice(0, 24)}: ${Math.round(up)} above, ${Math.round(dn)} below`); } return out; })).map((x) => `/${p} ${x}`));
  }
  expect(bad).toEqual([]);
});
