// 0.7.63: a phone is not a narrow desk. A long table is one line a chain (its name and the answer), and the rest of it opens under that line;
// a page may not grow longer on a phone than what was read and agreed (screens of 664 px at 390 px wide, the reader's first look, everything closed).
const { test, expect } = require('./helpers');
const open = (page, url) => page.goto(url); // waits until the page says it is ready (helpers.js)

const LONGEST = {
  'quantum-address-check/': 7, 'ml-dsa/': 9, 'quantum-threat/': 8, 'edge-cases/': 4, 'official/': 5.7 /* 5 until 0.7.66. The total page agreed on 31 December 2026, 19:48: the content belongs there, the number was too small. NIST's dates of 30 December: under 384 bits deprecated now and not after 2027, the rest after 2032, and what that says of secp256k1 */, 'designers/': 8, 'questions/': 9.5,
  '': 8.5, 'x/': 14, 'attention/': 7, 'milestones/': 6, 'data/': 5.5, 'make/': 4.5, 'topics/': 6, 'quantum-resistant-blockchains/': 13.5, 'quantum-resistant-privacy-coins/': 8.5,
  'ethereum-layer-2/': 9.5, 'did-ai-break-bitcoin/': 8 /* 7.5 until 0.7.66, agreed the same way: the statement of five US agencies of 30 December, and that it does not name secp256k1 */, 'verify/': 4, 'method/': 9, 'listing/': 8, 'about/': 4, 'disclaimer/': 4, 'fix/': 3, 'chains/bitcoin/': 9.5 /* 0.7.63: moving old coins and exposed keys came out of a closed box; 0.7.64: the row of days above the chart of posts */, 'chains/zcash/': 11, 'chains/qrl/': 9.5, 'chains/abelian/': 8.5,
};
const FOLDED = ['quantum-address-check/', 'ml-dsa/', 'quantum-threat/', 'edge-cases/'];

test.describe('a phone has its own layout', () => {
  test.beforeEach(({ page }) => test.skip((page.viewportSize() || {}).width > 760, 'phones only'));

  for (const [slug, max] of Object.entries(LONGEST)) {
    test(`/${slug} is no longer than ${max} screens`, async ({ page, u, lang }) => {
      const most = lang === 'en' ? max * 1.1 : max; // the same text is about a tenth longer in English
      await open(page, u(slug));
      const n = await page.evaluate(() => { document.querySelectorAll('main details[open]').forEach((d) => { d.open = false; }); return document.documentElement.scrollHeight / 664; });
      expect(n, `${slug || 'home'} is ${n.toFixed(1)} screens long`).toBeLessThanOrEqual(most);
    });
  }

  for (const slug of FOLDED) {
    test(`/${slug}: a line a chain, with its answer; a tap opens the rest under it and moves nothing above`, async ({ page, u }) => {
      await open(page, u(slug));
      const rows = await page.locator('.tb-fold tbody tr:not(.tb-c)').evaluateAll((l) => l.map((r) => ({ h: r.getBoundingClientRect().height, t: r.innerText.trim(), name: r.querySelector('th').innerText.trim() })));
      expect(rows.length).toBeGreaterThan(5);
      expect(rows.filter((r) => r.h > 76).map((r) => `${r.name}: ${Math.round(r.h)} px`)).toEqual([]);
      expect(rows.filter((r) => r.t === r.name.split('\n')[0]).map((r) => r.name), 'a line without its answer').toEqual([]);
      const one = page.locator('.tb-fold tbody tr:not(.tb-c)').nth(2), b = one.locator('.tb-x'), link = slug === 'edge-cases/' ? one.locator('td').last() : one.locator('a[target="_blank"]').first(); // the edge cases have no source in the table: the chain's page has them
      await b.scrollIntoViewIfNeeded();
      await expect(link).toBeHidden();
      const y = (await b.boundingBox()).y;
      await b.click();
      await expect(b).toHaveAttribute('aria-expanded', 'true');
      await expect(link).toBeVisible();
      expect(Math.abs((await b.boundingBox()).y - y)).toBeLessThan(2);
      const top = await link.evaluate((a) => { const r = a.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === a || a.contains(e); });
      expect(top, 'the source under the line can be pressed').toBe(true);
      const nm = one.locator('th a[href*="/chains/"]'); // open, the name is a link of its own; the button lay over it (0.7.63)
      if (await nm.count()) expect(await nm.first().evaluate((a) => { const r = a.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === a || a.contains(e); }), 'the name in an open line can be pressed').toBe(true);
      await b.click();
      await expect(link).toBeHidden();
    });
  }
});
