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

  /* a name we have no page for: every box says so, gives the reason when the data has one, and links to the listing rules */
  const CASES = [
    ['Zzqx Coin', { en: 'We have no page for “Zzqx Coin”.', zh: '本站没有「Zzqx Coin」的页面。' }, { en: 'no one has submitted it yet', zh: '还没有人提交过' }],
    ['lido dao', { en: 'Lido DAO (LDO) is a token, not a chain (governance token', zh: 'Lido DAO（LDO）是代币，不是链（治理代币' }, null], // outside the 25 biggest
    ['vision', { en: 'Vision (VSN) has no page yet. Vision Chain is', zh: 'Vision（VSN）暂时没有页面。Vision Chain 是' }, null],
  ];
  const says = async (box, lang, [q, head, why]) => {
    await expect(box, q).toContainText(head[lang]);
    if (why) await expect(box, q).toContainText(why[lang]);
    await expect(box.locator('a.nf-rules'), q).toHaveAttribute('href', new RegExp(`${lang === 'zh' ? '/zh' : ''}/listing/$`));
  };
  test('the two home boxes, the header search and the 404 page say why there is no page', async ({ page, u, lang }) => {
    await page.goto(u(''));
    for (const k of CASES) { await page.locator('#q').fill(k[0]); await says(page.locator('#tbody tr.none'), lang, k); }
    for (const k of CASES) { await page.locator('#check-q').fill(k[0]); await says(page.locator('#check-l .cl-none'), lang, k); }
    await page.goto(u('chains/bitcoin/'));
    await page.locator('#hd-check').click();
    for (const k of CASES) { await page.locator('#fd-q').fill(k[0]); await says(page.locator('#fd-l .cl-none'), lang, k); }
    await page.goto(u('no-such-page/'));
    const nf = page.locator('.nf-l:not([hidden])');
    for (const k of CASES) { await nf.locator('.nf-q input').fill(k[0]); await nf.locator('.nf-q input').press('Enter'); await says(nf.locator('.nf-r'), lang, k); }
    await page.locator('.nf-l:not([hidden]) a.nf-rules').click();
    await expect(page).toHaveURL(/\/listing\/$/);
  });
});
