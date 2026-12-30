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

  test('USDT: TRON is named first; "usdt trc20" finds TRON itself, in the table and in the box that Enter opens (0.7.41)', async ({ page, u, lang }) => {
    await page.goto(u(''));
    await page.locator('#q').fill('usdt');
    await expect(page.locator('#tbody tr.none .tok a').first()).toHaveAttribute('href', /\/chains\/tron\/$/);
    await page.locator('#q').fill(lang === 'zh' ? '泰达币 trc20' : 'USDT-TRC20');
    await expect(page.locator('#tbody tr.row')).toHaveCount(1); await expect(page.locator('#tbody tr.row[data-id="tron"]')).toHaveCount(1);
    await page.locator('#q').fill(''); await page.goto(u(''));
    const box = page.locator('.check input').first(); await box.fill('usdt trc20'); await box.press('Enter');
    await expect(page).toHaveURL(/\/chains\/tron\/$/);
  });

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

  /* 0.7.41: the box held the end of the address, unselected: what was typed ran on from it ("nothing比特币") and Enter did nothing; /en/ was read as Ethereum, BNB Chain and NEAR */
  test('the 404 box: empty when the address says no chain, else its guess, selected; a name typed and Enter opens the chain', async ({ page, u, lang }) => {
    const nf = page.locator('.nf-l:not([hidden])'), q = nf.locator('.nf-q input'), name = lang === 'zh' ? '比特币' : 'bitcoin';
    for (const p of ['nothing/', 'en/', 'chains/abc/', 'usdt-price/']) { await page.goto(u(p)); await expect(q, p).toHaveValue(''); await expect(nf.locator('.nf-r a[href*="chains/"]'), p).toHaveCount(0); }
    await page.goto(u('chains/bitcion/')); await expect(q).toHaveValue('bitcion'); await expect(nf.locator('.nf-r a[href*="chains/bitcoin/"]').first()).toBeVisible();
    await q.click(); await page.keyboard.type(name); await expect(q).toHaveValue(name);
    await q.press('Enter'); await expect(page).toHaveURL(/chains\/bitcoin\/$/);
  });
  /* 12-30: on a busy machine the box selected its words after the first letter, and the second replaced it ("itcoin") */
  test('the 404 box: what is typed straight after the press is kept whole, also when the page is slow', async ({ page, u }) => {
    await page.addInitScript(() => { const later = window.setTimeout.bind(window); window.setTimeout = (f, n, ...a) => later(f, (+n || 0) + 250, ...a); });
    await page.goto(u('chains/bitcion/')); const q = page.locator('.nf-l:not([hidden]) .nf-q input'); await expect(q).toHaveValue('bitcion');
    await q.click(); await page.keyboard.type('bitcoin', { delay: 90 }); await expect(q).toHaveValue('bitcoin');
  });

  test('a long run of one letter is not taken for an address', async ({ page, u, lang }) => {
    await page.goto(u('')); await page.locator('#check-q').fill('a'.repeat(300));
    await expect(page.locator('#check-l, #check-x').locator('visible=true').first()).toBeVisible(); await expect(page.locator('.check')).not.toContainText(lang === 'zh' ? '像是一个地址' : 'looks like an address'); await expect(page.locator('.check')).not.toContainText(lang === 'zh' ? '看起来是一个地址' : 'looks like an address');
  });

  /* a name we have no page for: every box says so, gives the reason when the data has one, and links to the listing rules */
  const CASES = [
    ['Zzqx Coin', { en: 'We have no page for “Zzqx Coin”.', zh: '本站没有「Zzqx Coin」的页面。' }, { en: 'we have not listed it', zh: '本站还没有收录它' }],
    ['lido dao', { en: 'Lido DAO (LDO) is a token, not a chain (governance token', zh: 'Lido DAO（LDO）是代币，不是链（治理代币' }, null], // outside the 25 biggest
    ['vision', { en: 'Vision (VSN) has no page yet. Vision Chain is', zh: 'Vision（VSN）暂时没有页面。Vision Chain 是' }, null],
  ];
  const says = async (box, lang, [q, head, why]) => {
    await expect(box, q).toContainText(head[lang]);
    if (why) await expect(box, q).toContainText(why[lang]);
    await expect(box.locator('a.nf-rules'), q).toHaveAttribute('href', new RegExp(`${lang === 'zh' ? '/zh' : ''}/listing/$`));
  };
  test('a pasted address is not repeated back, on the 404 page as in the other boxes', async ({ page, u, lang }) => {
    const a = '0x' + 'ab12'.repeat(10);
    await page.goto(u('no-such-page/'));
    const nf = page.locator('.nf-l:not([hidden])');
    await nf.locator('.nf-q input').fill(a);
    await nf.locator('.nf-q input').press('Enter');
    await expect(nf.locator('.nf-r')).toContainText(lang === 'zh' ? '这看起来是一个地址' : 'This looks like an address');
    await expect(nf.locator('.nf-r')).not.toContainText('ab12');
    await expect(nf.locator('.nf-r a')).toHaveAttribute('href', /quantum-address-check\/$/);
  });

  /* 12-30: an address pasted into the list's box stood whole in the chip above it and made a phone's page 1,400 px wider; a long word did the same in the Updates search */
  test('a very long text in any search box leaves the page as wide as the screen, and an address is not repeated', async ({ page, u }) => {
    for (const [at, box] of [['', '#q'], ['changes/', '#nw-q'], ['attention/', '#nw-q'], ['no-such-page/', '.nf-l:not([hidden]) .nf-q input']]) {
      await page.goto(u(at)); const q = page.locator(box);
      for (const text of ['0x' + 'ab12'.repeat(10), 'a'.repeat(300)]) {
        await q.fill(text); await page.waitForTimeout(500);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), at + text.slice(0, 6)).toBeLessThanOrEqual(0);
      }
      if (!at) { await q.fill('0x' + 'ab12'.repeat(10)); await expect(page.locator('#active .fchip')).toHaveCount(1); await expect(page.locator('#active')).not.toContainText('ab12ab12'); }
    }
  });

  test('a name that is only near another coin\'s is said to have no page before the guess', async ({ page, u, lang }) => {
    const no = lang === 'zh' ? '本站没有「QOM」的页面' : 'We have no page for “QOM”';
    await page.goto(u(''));
    await page.locator('#check-q').fill('QOM');
    await expect(page.locator('#check-l .cl-none')).toContainText(no);
    await expect(page.locator('#check-l [role="option"]').first()).toContainText('QoreChain');
    await page.goto(u('method/')); await page.locator('#hd-check').click();
    await page.locator('#fd-q').fill('QOM');
    await expect(page.locator('#fd-l .cl-none')).toContainText(no);
    await expect(page.locator('#fd-l [role="option"]').first()).toContainText('QoreChain');
    await page.locator('#fd-q').fill('bitcion'); // a slip with one clear answer: just the answer
    await expect(page.locator('#fd-l [role="option"]').first()).toContainText(lang === 'zh' ? '比特币' : 'Bitcoin');
    await expect(page.locator('#fd-l .cl-none')).toHaveCount(0);
  });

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

  /* 0.7.42: a press on "Check" takes the focus from the box first; the list drawn right after it was closed 0.1 s later by the box's own
     "left" timer, so a name typed in part looked as if nothing had happened. A phone does it on every tap */
  for (const gap of [0, 60, 200]) test(`a name typed in part, then "Check" ${gap} ms after the box loses the focus: the names stay on the screen until a press elsewhere`, async ({ page, u, lang }) => {
    const list = page.locator('#check-l'), press = (ms) => page.evaluate((ms) => new Promise((ok) => {
      const i = document.getElementById('check-q'), b = [...document.querySelectorAll('#check .check-go, #check .btn')].find((x) => x.offsetParent);
      i.focus(); i.blur(); const go = () => { b.click(); ok(); }; if (ms) setTimeout(go, ms); else go(); }), ms);
    for (const [q, id] of [['bitc', 'bitcoin'], ['ethe', 'ethereum']]) {
      await page.goto(u('')); await page.locator('#check-q').fill(q); await press(gap); await page.waitForTimeout(400);
      if (!/\/chains\//.test(page.url())) { await expect(list, q).toBeVisible(); await expect(list.locator(`[data-id="${id}"]`), q).toBeVisible(); }
      else expect(page.url(), q).toContain(`/chains/${id}/`);
    }
    await page.goto(u('')); await page.locator('#check-q').fill('DOGS'); await press(gap); await page.waitForTimeout(400);
    await expect(page.locator('#check-l .cl-none, #check-x .ei').filter({ visible: true }).first(), 'DOGS').toContainText(lang === 'zh' ? '本站没有' : 'We have no page');
    /* the list of a pressed "Check" closes at a press elsewhere, at Escape, and when the name is typed on and left */
    await page.locator('#check-q').fill('bitc'); await press(gap); await page.waitForTimeout(400);
    if (await list.isVisible()) { await page.locator('main h1').first().click(); await expect(list).toBeHidden();
      await page.locator('#check-q').fill('bitc'); await press(gap); await expect(list).toBeVisible(); await page.keyboard.press('Escape'); await expect(list).toBeHidden(); }
    await page.locator('#check-q').fill('ethe'); await expect(list).toBeVisible(); await page.locator('#check-q').blur(); await expect(list, 'left while typing').toBeHidden();
  });

  test('the header search: its names stay when the phone keyboard is put away', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/')); await page.locator('#hd-check').click(); await page.locator('#fd-q').fill('ethe');
    await expect(page.locator('#fd-l [role="option"]').first()).toBeVisible(); await page.locator('#fd-q').press('Enter'); if (/ethereum/.test(page.url())) return;
    await page.locator('#fd-q').blur(); await page.waitForTimeout(400); await expect(page.locator('#fd-l [role="option"]').first()).toBeVisible();
  });
});
