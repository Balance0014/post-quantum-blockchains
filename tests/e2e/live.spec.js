// A small check that runs against a deployed site: BASE_URL=https://balance0014.github.io/post-quantum-blockchains/ npx playwright test
// (then only this file runs, in English on a desktop; .github/workflows/live-smoke.yml does it every day). Without BASE_URL it runs
// against the local build like every other file. It follows what a visitor does: check a coin, open its page, look at the attention
// page, open the Share menu and its citation.
const { test, expect, pathOf } = require('./helpers');

test.describe('Live smoke', () => {
  test('Check a coin opens the chain page, which has its stage and a Share menu with the citation', async ({ page, u, lang }) => {
    await page.goto(u(''));
    await expect(page.locator('h1')).toBeVisible();
    await page.fill('#check-q', 'bitcoin');
    await page.press('#check-q', 'Enter');
    await page.waitForURL('**/chains/bitcoin/');
    await expect(page.locator('h1')).toContainText(lang === 'zh' ? '比特币' : 'Bitcoin');
    await expect(page.locator('.wy-s.now .nm')).toBeVisible(); // 0.7.31: the step the chain is on (before, its stage badge)
    await page.locator('.dhead .share-b').click();
    const pop = page.locator('#sh-chain');
    await expect(pop).toBeVisible();
    await pop.locator('.sp-cite > summary').click();
    await expect(pop.locator('.sp-cite pre').first()).toContainText('post-quantum-blockchains/' + (lang === 'zh' ? 'zh/' : '') + 'chains/bitcoin/');
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
  });

  test('The attention page and the data file answer', async ({ page, u, request }) => {
    const r = await page.goto(u('attention/'));
    expect(r.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
    expect((await page.locator('main').innerText()).length).toBeGreaterThan(300);
    const d = await request.get(new URL('data/chains.json', page.url().replace(/\/(zh\/)?attention\/.*/, '/')).href);
    expect(d.status()).toBe(200);
    expect((await d.json()).chains.length).toBeGreaterThan(50);
  });

  test('The home page lists the chains and its address is the one the page names as canonical', async ({ page, u }) => {
    await page.goto(u(''));
    await expect(page.locator('#tbody tr.row').first()).toBeVisible();
    const canon = await page.locator('link[rel=canonical]').getAttribute('href');
    expect(new URL(canon).pathname).toBe(pathOf(page));
  });
});
