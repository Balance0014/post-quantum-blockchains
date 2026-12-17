// /compare/ with no chains in the address opens on Bitcoin, Ethereum and Solana as an example, marked as one; it takes no Back
// step and is not written into the address until the reader changes something; an address that names chains (or an empty "?c=")
// behaves as before.
const { test, expect } = require('./helpers');

test.describe('/compare/: an example when nothing is picked', () => {
  test('the example is shown, marked, and leaves the address alone', async ({ page, u, lang }) => {
    await page.goto(u('compare/'));
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(3);
    await expect(page.locator('table.cmp thead').first()).toContainText(lang === 'zh' ? /比特币/ : /Bitcoin/);
    await expect(page.locator('.cmp-eg'), '0.7.14 (cuts.md row 24): the chips with × say it, no example line').toHaveCount(0);
    await expect(page.locator('[data-rm]')).toHaveCount(3);
    await expect(page.locator('.cmp-sum'), 'the static summary of the six largest chains stays for search').toHaveCount(1);
    expect(new URL(page.url()).search).toBe('');
    // a first look takes no history step: Back leaves the page
    await page.goto(u('method/'));
    await page.goto(u('compare/'));
    await page.goBack();
    expect(page.url()).toMatch(/\/method\/$/);
  });

  test('removing a chain is the reader\'s first choice: one step, the address names the rest, the mark goes', async ({ page, u }) => {
    await page.goto(u('method/'));
    await page.goto(u('compare/'));
    await page.locator('[data-rm]').first().click();
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(2);
    await expect(page.locator('.cmp-eg')).toHaveCount(0);
    expect(new URL(page.url()).search).toBe('?c=ethereum,solana');
    await page.goBack();
    expect(new URL(page.url()).search, 'Back shows the example as it was').toBe('');
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(3);
    await expect(page.locator('.cmp-eg')).toHaveCount(0);
  });

  test('adding a chain to the example works; an address that names chains, and an empty one, behave as before', async ({ page, u }) => {
    await page.goto(u('compare/'));
    await page.locator('#cmp-q').fill('Algorand'); await page.locator('#cmp-q').press('Enter');
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(4);
    expect(new URL(page.url()).search).toBe('?c=bitcoin,ethereum,solana,algorand');
    await page.goto(u('compare/?c=bitcoin,sui'));
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(2);
    await expect(page.locator('.cmp-eg')).toHaveCount(0);
    await page.goto(u('compare/?c='));
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(0);
    await expect(page.locator('.vw-none')).toBeVisible();
    await expect(page.locator('.cmp-eg')).toHaveCount(0);
  });
});
