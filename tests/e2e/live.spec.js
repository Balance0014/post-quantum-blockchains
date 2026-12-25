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

  // 0.7.41: the page people paste an address into, with one published address of each chain (tests/address_examples.json; answers that do not
  // change). A service that is down gets "could not check" on the page: allowed for a few, never another answer
  test('The address check answers one address of every chain, and says so when it cannot', async ({ page, u, lang }) => {
    test.skip(!process.env.BASE_URL, 'asks the public services: only against the published site');
    test.setTimeout(420000);
    const ui = require('../../data/pages/quantum-address-check.json').ui, ex = require('../address_examples.json').examples, said = Object.values(ui.e).map((x) => x[lang]), none = ['unsure', 'down', 'differ'].map((k) => ui.v[k][lang]);
    // helpers.js keeps every outside request away (a test is no visitor): the services this page asks, and only they, are let through
    const hosts = new Set(Object.values(require('../../scripts/site/address.js').HOSTS).flat(Infinity).map((h) => (/^https?:/.test(h) ? new URL(h).host : h)));
    await page.route((x) => hosts.has(x.host), (r) => r.continue());
    const title = page.locator('#adr-h'), msg = page.locator('#adr-m'), press = async (t) => { await page.goto(u('quantum-address-check/')); await page.fill('#adr-in', t); await page.click('#adr button[type=submit]'); };
    const answered = async () => { const h = await title.isVisible() ? (await title.innerText()).trim() : '', m = await msg.isVisible() ? (await msg.innerText()).trim() : ''; return h || (said.includes(m) ? m : ''); };
    const bad = [], out = [];
    for (const x of ex) {
      await press(x.input);
      // a text that is an address on two chains, or that looks like a key (0x and 64 digits), is asked about first: the reader says which chain
      const pick = page.locator('.adr-p button', { hasText: await page.evaluate((c) => D.doc.adr[c].n, x.chain) }).first();
      if (await pick.waitFor({ timeout: 700 }).then(() => true, () => false)) await pick.click();
      let got = ''; await expect.poll(async () => (got = await answered()), { timeout: 60000, message: `${x.chain}: no answer at all` }).not.toBe('');
      if (got === x.head[lang]) continue;
      (x.lookup && none.includes(got) ? out : bad).push(`${x.chain}: "${got}", not "${x.head[lang]}"`);
      if (x.lookup) await page.waitForTimeout(1500);
    }
    if (out.length) console.log('could not check: ' + out.join(' | '));
    expect(bad, bad.join('\n')).toEqual([]);
    expect(out.length, out.join('\n')).toBeLessThanOrEqual(4);
    await press(ex.find((x) => x.chain === 'btc').input.slice(0, -1) + '2'); // a letter wrong: said, and nothing answered
    await expect.poll(async () => said.includes((await msg.innerText()).trim())).toBe(true);
    await expect(title).toBeHidden();
  });
});
