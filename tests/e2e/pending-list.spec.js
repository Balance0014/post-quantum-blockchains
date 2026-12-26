// The pending list under the main table (0.7.31, P207): what it is in one sentence, and each chain's three tests side by side: node code
// public, mainnet producing blocks, 90 days in a row with a bar, the day reached so far and the date they are complete. Everything is worked
// out from data/chains.json by the rules of scripts/listing.py (tests/test_pending_gates.py holds the rules; this file what a reader sees).
const { test, expect } = require('./helpers');
const { isListed } = require('./listing-rule');
const CHAINS = require('../../data/chains.json').chains, WAIT = CHAINS.filter((c) => !isListed(c));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const rowsOf = (page) => page.locator('#watchlist .watch-i').evaluateAll((trs) => trs.map((tr) => ({
  id: tr.querySelector('a').getAttribute('href').match(/\/chains\/([^/]+)\//)[1], icon: !!tr.querySelector('.watch-n a :is(img, .mono-i, [class*=cic])'), shown: !!tr.getClientRects().length,
  t: [...tr.querySelectorAll('td')].map((td) => td.innerText.replace(/\s+/g, ' ').trim()), bar: (tr.querySelector('.w-bar i') || { style: {} }).style.width || null })));

test.describe('pending list', () => {
  test('says what it is and that nothing joins the table by itself; its numbers are the data\'s', async ({ page, u, lang }) => {
    await page.goto(u(''));
    const box = page.locator('#watchlist'), n = CHAINS.length - WAIT.length;
    await expect(box.locator('.watch-h .count')).toHaveText(String(WAIT.length));
    await expect(box.locator('p.note-small')).toContainText(lang === 'zh' ? `这 ${WAIT.length} 条不算在主表的 ${n} 条里` : `These ${WAIT.length} are not among the ${n} chains`);
    await expect(box.locator('p.note-small')).toContainText(lang === 'zh' ? '不会自动进' : 'Nothing moves up by itself');
    await expect(box.locator('a[href$="listing/"]')).toHaveCount(1);
  });

  test('each row answers the three tests from the data', async ({ page, u, lang }) => {
    // a day of our own, so the count of days can be worked out here as well
    await page.clock.setFixedTime(new Date('2027-01-05T09:00:00Z'));
    await page.goto(u(''));
    const zh = lang === 'zh', at = Date.parse('2027-01-05'), day = (d) => (zh ? d : `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`);
    await expect.poll(async () => (await rowsOf(page)).length).toBe(WAIT.length);
    await page.locator('#watchlist > summary').click(); // 0.7.45: the list itself is a fold
    for (const r of await rowsOf(page)) {
      const c = WAIT.find((x) => x.id === r.id), miss = c.listing.missing, live = c.network_status === 'mainnet', on = c.listing.eligible_on;
      expect(r.icon, `${c.id}: its mark`).toBe(true);
      if (!r.shown) continue; // innerText of a folded row is unstyled; the fold is tested below
      expect(r.t[0], `${c.id}: code`).toContain(miss.includes('code') ? (zh ? '没公开' : 'Not public') : '✓');
      expect(r.t[1], `${c.id}: mainnet`).toMatch(live ? /✓|No recent blocks|近期无新区块/ : /No mainnet yet|主网还没上线/);
      if (live && miss.includes('mainnet_90d') && on) {
        const n = Math.max(0, Math.min(90, 90 - (Date.parse(on) - at) / 864e5));
        expect(r.t[2], c.id).toBe(n < 90 ? (zh ? `${n} / 90 天 · ${day(on)} 满` : `${n} / 90 days · complete ${day(on)}`) : (zh ? '90 / 90 天 · 等我们核实' : '90 / 90 days · our check comes next'));
        expect(parseFloat(r.bar), `${c.id}: the bar shows the same number`).toBeCloseTo(n / 0.9, 0);
      } else { expect(r.bar, `${c.id}: no bar without a count`).toBeNull(); }
    }
  });

  test('a few rows show, the rest open and close with the button, which says how many', async ({ page, u, phone }) => {
    await page.goto(u(''));
    const first = phone ? 4 : 11, b = page.locator('#watchlist [data-wf]'), shown = async () => (await rowsOf(page)).filter((r) => r.shown).length;
    test.skip(WAIT.length <= first, 'every row fits');
    await page.locator('#watchlist > summary').click();
    expect(await shown()).toBe(first);
    expect((await b.innerText()).match(/\d+/)[0]).toBe(String(WAIT.length - first));
    await b.scrollIntoViewIfNeeded();
    await b.press('Enter');
    await expect(b).toHaveAttribute('aria-expanded', 'true');
    expect(await shown()).toBe(WAIT.length);
    const y = async () => (await b.boundingBox()).y, was = await y();
    await b.press('Enter');
    expect(await shown()).toBe(first);
    expect(Math.abs(await y() - was), 'the button stays where it was pressed').toBeLessThan(2);
  });

  test('no column is cut and nothing scrolls sideways; on a phone each answer carries its question', async ({ page, u, phone, lang }) => {
    for (const w of phone ? [320, 390] : [1240, 700]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto(u(''));
      await page.locator('#watchlist > summary').click();
      const r = await page.locator('#watchlist').evaluate((b) => ({ cut: [...b.querySelectorAll('.watch-i :is(th, td, .w-d)')].filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent),
        wide: b.getBoundingClientRect().right > innerWidth + 0.5 || document.documentElement.scrollWidth > innerWidth + 1, tall: [...b.querySelectorAll('.watch-i')].filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().height)) }));
      expect(r.cut, `${w}px`).toEqual([]);
      expect(r.wide, `${w}px`).toBe(false);
      if (!phone) expect(Math.max(...r.tall), `${w}px: one line a row`).toBeLessThan(60);
      else await expect(page.locator('#watchlist .watch-i').first()).toContainText(lang === 'zh' ? '节点代码' : 'Node code');
    }
  });
});
