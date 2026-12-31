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
    await expect(page.locator('table.cmp'), 'nothing is picked: no table (0.7.41)').toHaveCount(0);
  });

  test('a name in the address that is no chain here is named, a token as a token; the chains it does know are compared (0.7.41)', async ({ page, u, lang }) => {
    const say = page.locator('#cmp-full'), n = page.locator('table.cmp thead th[scope="col"] a');
    await page.goto(u('compare/?c=abc,def')); await expect(say).toContainText('abc, def'); await expect(n).toHaveCount(0);
    await page.goto(u('compare/?c=tether')); await expect(say).toContainText(lang === 'zh' ? '是代币，不是链' : 'is a token, not a chain');
    await page.goto(u('compare/?c=BITCOIN,Ethereum,zzqx')); await expect(n).toHaveCount(2); await expect(say).toContainText('zzqx');
    await page.locator('[data-rm]').first().click(); await expect(page.locator('[data-rm]')).toHaveCount(1); await expect(say).toBeHidden();
    await page.goto(u('compare/?c=%3Cimg%20src%3Dx%3E')); await expect(say).toContainText('<img src=x>'); await expect(say.locator('img')).toHaveCount(0);
  });

  test('a step reached before the one ahead of it is said with both days, read from the data (0.7.41)', async ({ page, u, lang }) => {
    await page.goto(u('compare/?c=bitcoin,ethereum'));
    const turned = await page.evaluate(() => Object.entries(D.side).filter(([, v]) => v.lad.some(([, d], i) => d && v.lad.slice(0, i).some(([, e]) => e && e > d))).map(([id, v]) => [id, v.lad]));
    test.skip(!turned.length, 'no chain has one now');
    for (const [id, lad] of turned) {
      await page.goto(u(`compare/?c=bitcoin,${id}`));
      const t = await page.locator(`table.cmp td[data-c="${id}"]`).first().innerText(), n0 = (d) => (lang === 'zh' ? `（(?:\\d{4}-)?${d.slice(5)}）` : `\\(${+d.slice(8)} [A-Z][a-z]{2}[^)]*\\)`);
      // every such pair (NEAR has two: testnet and mainnet, both before the proposal was merged)
      for (const [i, [, d]] of lad.entries()) {
        const j = d ? lad.findIndex(([, e], n) => n < i && e && e > d) : -1; if (j < 0) continue;
        expect(t, `${id}: step ${i + 1}`).toMatch(new RegExp(lang === 'zh' ? `${n0(d)}比.+${n0(lad[j][1])}先做到` : `Reached out of order: .+ ${n0(d)} before .+ ${n0(lad[j][1])}`));
      }
    }
  });

  test('a native chain that still has coins at classical addresses is not said to have nothing to move (0.7.51)', async ({ page, u, lang }) => {
    await page.goto(u('compare/?c=q-bitx,qrl'));
    const cell = (id) => page.locator(`table.cmp td[data-c="${id}"]`), none = lang === 'zh' ? '不用动，上线起就是抗量子地址' : 'Nothing to move: post-quantum addresses since launch';
    await expect(cell('qrl').filter({ hasText: none }).first()).toBeVisible();
    await expect(cell('q-bitx').filter({ hasText: none })).toHaveCount(0);
    await expect(cell('q-bitx').filter({ hasText: lang === 'zh' ? '传统地址里的币要转' : 'coins at classical ones need moving' }).first()).toBeVisible();
    // 0.7.63: the page's data left out what the row asks for, so Raqcoin had nothing to move here and one old address type to move on its own page
    await page.goto(u('compare/?c=raqcoin,qrl'));
    await expect(cell('raqcoin').filter({ hasText: none })).toHaveCount(0);
    await expect(cell('raqcoin').filter({ hasText: lang === 'zh' ? '大多不用动，有一种旧地址要转' : 'Most coins need no move; one old address type does' }).first()).toBeVisible();
  });
});

// 0.7.33: from a chain's page to a table of two chains took nine taps and typing; now "Compare" and one press on the other chain
test('From a chain page: "Compare", then one of the largest others, gives the table of two', async ({ page, u }) => {
  await page.goto(u('chains/zcash/'));
  await expect(page.locator('main header .badge, main .chead .badge').first(), 'the stage stands in the head').toBeInViewport();
  await page.locator('.cmp-b').click();
  await expect(page).toHaveURL(/compare\/\?c=zcash$/);
  const picks = page.locator('.cmp-one a');
  await expect(picks).toHaveCount(8);
  expect(await picks.evaluateAll((l) => l.some((a) => /[?&]c=zcash,zcash/.test(a.href))), 'never with itself').toBe(false);
  const other = new URL(await picks.first().getAttribute('href'), page.url()).searchParams.get('c').split(',')[1];
  await picks.first().click();
  await expect(page).toHaveURL(new RegExp(`c=zcash(,|%2C)${other}$`));
  await expect(page.locator('main')).toContainText('Zcash');
  await expect(page.locator('.cmp-one')).toHaveCount(0);
});

test('The comparison names both of a chain’s signatures, however long the names are', async ({ page, u }) => {
  await page.goto(u('compare/?c=ethereum,conflux'));
  await expect(page.locator('td[data-c="conflux"] .tags').first()).toBeVisible();
  const r = await page.evaluate(() => ['ethereum', 'conflux'].map((id) => ({ names: D.chains.find((c) => c.id === id).tags.t.map((t) => t[0]), text: document.querySelector(`td[data-c="${id}"] .tags`).textContent })));
  for (const { names, text } of r) for (const n of names) expect(text).toContain(n);
});

// 0.7.63: "By the end of January 2027" alone read as the day of Bitcoin's launch; it is the day of draft proposals. BNB Chain's is for contracts only
test('The target date in the comparison says what happens on that day', async ({ page, u, lang }) => {
  await page.goto(u('compare/?c=bitcoin,bnb-chain,ethereum,solana'));
  const cells = await page.locator('table.cmp').last().locator('td').evaluateAll((l) => l.filter((d) => d.querySelector('.cmp-w')).map((d) => [d.dataset.c, d.querySelector('b').textContent, d.querySelector('.cmp-w').textContent]));
  expect(cells.map((x) => x[0]), 'every chain with a date set says what it is for').toEqual(['bitcoin', 'bnb-chain', 'ethereum', 'solana']);
  const of = Object.fromEntries(cells.map(([c, , w]) => [c, w])), zh = lang === 'zh';
  expect(of.bitcoin).toContain(zh ? '不是上线' : 'not a launch');
  expect(of['bnb-chain']).toContain(zh ? '合约' : 'Contracts');
  for (const [c, day, w] of cells) expect(w.trim().length, `${c}: ${day}`).toBeGreaterThan(3);
});
