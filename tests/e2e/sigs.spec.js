// the per-chain "Signature schemes in use" table (sig_sets): Raqcoin's six configurations plus legacy and mixed, no sideways page scroll
const { test, expect } = require('./helpers');

test.describe('Signature schemes in use', () => {
  test('Raqcoin lists every configuration and the page does not scroll sideways', async ({ page, u, lang }) => {
    await page.goto(u('chains/raqcoin/'));
    const rows = page.locator('table.sigtab tbody tr');
    await expect(rows).toHaveCount(8);
    const t = await page.locator('table.sigtab').innerText();
    expect(t).toContain('Rainbow(16,72,8,48)');
    expect(t).toContain('Rainbow(16,32,32,32)');
    expect(t).toMatch(lang === 'zh' ? /非标准参数/ : /Non-standard parameters/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
  test('a chain without sig_sets shows no table', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    await expect(page.locator('table.sigtab')).toHaveCount(0);
  });
});
