// A search for a well-known token says it is a token, not a chain, and does not offer a near miss of some chain; "shib" is not Dash.
const { test, expect } = require('./helpers');

test.describe('Search: tokens and near misses', () => {
  for (const [q, name] of [['usdt', /Tether|Tether/], ['tether', /Tether/], ['usdc', /USDC/], ['shib', /Shiba Inu/], ['link', /Chainlink/]]) {
    test(`the table search for "${q}" says it is a token and names the chains tokens live on`, async ({ page, u, lang }) => {
      await page.goto(u(''));
      await page.locator('#q').fill(q);
      const none = page.locator('#tbody tr.none');
      await expect(none).toBeVisible();
      await expect(none).toContainText(lang === 'zh' ? '是代币，不是链' : 'is a token, not a chain');
      await expect(none.locator('b').first()).toContainText(lang === 'zh' ? /./ : name);
      await expect(none.locator('a[href$="/chains/ethereum/"]')).toHaveCount(1);
      await expect(none, 'no near miss of some chain').not.toContainText(/Did you mean|你是不是想找/);
      await expect(page.locator('#tbody tr.row')).toHaveCount(0);
    });
  }

  test('"shib" finds nothing in a chain list (it was inside the pinyin of Dash); a real prefix and a real ticker still find their chain', async ({ page, u }) => {
    await page.goto(u(''));
    await page.locator('#q').fill('dash');
    await expect(page.locator('#tbody tr.row[data-id="dash"]')).toHaveCount(1);
    await page.locator('#q').fill('shib');
    await expect(page.locator('#tbody tr.row[data-id="dash"]')).toHaveCount(0);
    await page.locator('#q').fill('eth');
    await expect(page.locator('#tbody tr.row[data-id="ethereum"]')).toHaveCount(1);
  });

  test('the 404 page says the same for a token', async ({ page, u, lang }) => {
    await page.goto(u('no-such-page/'));
    const box = page.locator('.nf-l:not([hidden]) .nf-q input').first();
    await box.fill('usdt');
    await box.press('Enter');
    await expect(page.locator('.nf-l:not([hidden]) .nf-r').first()).toContainText(lang === 'zh' ? '是代币，不是链' : 'is a token, not a chain');
  });
});
