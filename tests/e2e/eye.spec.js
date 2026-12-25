// 0.7.39: what readers from outside found by looking, and no test had looked for (eye.js of the reading on 25 December 2026):
// a small card that shows one thing and, half a second later, another; and a name that is written into a chart and then hidden.
// The other two things it looked for are tested elsewhere: marks beside names in chain-marks.spec.js, "not found" beside a day on record in tests/test_one_story.py
const { test, expect } = require('./helpers');

const PAGES = ['', 'milestones/', 'designers/', 'official/', 'attention/', 'x/', 'changes/', 'method/', 'compare/?c=bitcoin,ethereum,solana', 'quantum-resistant-blockchains/', 'ml-dsa/', 'edge-cases/', 'chains/bitcoin/', 'chains/zcash/', 'chains/quantaureum/', 'chains/blazar-bot-chain/'];
const TIPS = 'main [data-card], main [data-tip], main .term, main [data-def]';

for (const p of PAGES) {
  test(`/${p}: a card says the same after a second as at first`, async ({ page, u, phone, lang }) => {
    test.skip(phone, 'cards open under a resting pointer');
    test.skip(lang === 'zh', 'one language: the same script draws both');
    test.setTimeout(60000);
    await page.goto(u(p));
    await page.waitForTimeout(500);
    const T = page.locator(TIPS), n = await T.count(), step = Math.max(1, Math.floor(n / 8));
    const said = () => page.evaluate(() => { const q = document.getElementById('pop'); return q && !q.hidden ? `${q.querySelectorAll('img, .cic, svg').length} ${q.innerText.replace(/\s+/g, ' ')}` : ''; });
    let seen = 0;
    for (let i = 0; i < n; i += step) {
      const e = T.nth(i);
      if (!(await e.isVisible())) continue;
      await page.mouse.move(2, 2);
      if (!(await e.scrollIntoViewIfNeeded({ timeout: 1000 }).then(() => e.hover({ timeout: 1000 })).then(() => true, () => false))) continue; // under another part of the page: not a place a pointer reaches
      await page.waitForTimeout(150);
      const a = await said();
      await page.waitForTimeout(900);
      const b = await said();
      if (a) { seen++; expect(b, `card ${i} of ${n}`).toBe(a); }
    }
    if (n > 8) expect(seen, 'cards seen').toBeGreaterThan(0);
  });
}

test('No name is written into a chart and then hidden', async ({ page, u, phone }) => {
  test.setTimeout(60000);
  for (const p of ['', 'milestones/', 'designers/', 'official/', 'attention/', 'view/']) {
    await page.goto(u(p));
    await page.waitForTimeout(400);
    const hid = await page.evaluate(() => [...document.querySelectorAll('main .plot .sl, main .plot .lab, main svg text')].filter((e) => { const s = getComputedStyle(e), box = e.closest('.plot, svg'); return e.textContent.trim() && box && box.getClientRects().length && (s.visibility === 'hidden' || (s.display === 'none' && !e.closest('details:not([open])'))); }).map((e) => e.textContent.trim().slice(0, 30)));
    expect(hid, `/${p}`).toEqual([]);
  }
});

// 0.7.39: one more date in a quarter widened the dates chart, and its last line (2030) was drawn outside the card at 1280 and 1440 px. The page itself did not scroll sideways, so no other test saw it
test('Nothing in a chart is drawn outside its card', async ({ page, u, phone }) => {
  test.setTimeout(90000);
  for (const w of phone ? [null] : [1440, 1280, 1100, 800]) {
    if (w) await page.setViewportSize({ width: w, height: 900 });
    for (const p of ['', 'milestones/', 'designers/', 'official/', 'attention/', 'x/', 'view/', 'chains/bitcoin/']) {
      await page.goto(u(p));
      await page.waitForTimeout(300);
      const out = await page.evaluate(() => [...document.querySelectorAll('main figure, main .card')].flatMap((f) => {
        const r = f.getBoundingClientRect();
        if (!r.width) return [];
        const clipped = (e) => { for (let x = e.parentElement; x && x !== f.parentElement; x = x.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(x).overflowX)) return true; return false; };
        return [...f.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.height && getComputedStyle(e).visibility !== 'hidden' && (b.right > r.right + 1 || b.left < r.left - 1) && !e.closest('.sr, .vh, [hidden]') && !clipped(e); }).slice(0, 3).map((e) => `${f.id || f.className}: ${e.tagName.toLowerCase()}.${e.getAttribute('class')} ${Math.round(e.getBoundingClientRect().left)}–${Math.round(e.getBoundingClientRect().right)} of ${Math.round(r.left)}–${Math.round(r.right)}`);
      }));
      expect(out, `/${p} at ${w || 'phone'}`).toEqual([]);
    }
  }
});
