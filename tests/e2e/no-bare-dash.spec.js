// no rendered table cell or key-value is a bare dash: "no value" says which kind (None yet, Not stated) (12-18)
const { test, expect } = require('./helpers');

const PAGES = ['', 'chains/bitcoin/', 'chains/ethereum/', 'chains/raqcoin/', 'chains/solana/', 'compare/bitcoin-vs-ethereum/', 'method/', 'milestones/'];
for (const p of PAGES) {
  test(`no bare dash cell on /${p}`, async ({ page, u }) => {
    await page.goto(u(p));
    if (p === '') await page.evaluate(() => { if (typeof state === 'object') { state.all = true; } });
    const bad = await page.evaluate(() => [...document.querySelectorAll('td, dd, .kv-v, .kv dd')].filter((e) => /^[\s]*[—–-][\s]*$/.test(e.textContent)).map((e) => e.outerHTML.slice(0, 120)));
    expect(bad).toEqual([]);
  });
}

test('the availability column says None yet, with the full sentence as its tooltip', async ({ page, u, lang }) => {
  await page.goto(u(''));
  const r = await page.evaluate(() => ({ none: L('cov').none, d: DF.cov.none, cells: [...document.querySelectorAll('#tbody .cov .cv.none')].length }));
  expect(r.none).toBe(lang === 'zh' ? '尚无' : 'None yet');
  expect(r.d.length).toBeGreaterThan(20);
  expect(r.cells).toBeGreaterThan(0);
  const words = await page.evaluate(() => Object.values(L('cov')));
  expect(words).toEqual(lang === 'zh' ? ['主网默认', '主网可用', '仅合约钱包', '仅验证节点', '仅测试网', '尚无'] : ['Mainnet default', 'Mainnet, opt-in', 'Contract wallets only', 'Validators only', 'Testnet only', 'None yet']);
});

test('every listed chain has exactly one of the six availability values and the filter row sums to the listed total', async ({ page, u }) => {
  await page.goto(u(''));
  const r = await page.evaluate(() => {
    const vals = COVS.slice(), cs = PQ.chains;
    const per = Object.fromEntries(vals.map((v) => [v, cs.filter((c) => c.cov === v).length]));
    return { vals, total: cs.length, per, bad: cs.filter((c) => !vals.includes(c.cov)).map((c) => c.id) };
  });
  expect(r.vals).toEqual(['default', 'optin', 'contract', 'validators', 'testnet', 'none']);
  expect(r.bad).toEqual([]);
  expect(Object.values(r.per).reduce((a, b) => a + b, 0)).toBe(r.total);
});

test('every listed chain has exactly one crypto-agility value, the filter row sums to the listed total, and the chain page shows it', async ({ page, u, lang }) => {
  await page.goto(u(''));
  const r = await page.evaluate(() => ({ vals: AGILS.slice(), per: Object.fromEntries(AGILS.map((v) => [v, PQ.chains.filter((c) => (c.agility || 'unknown') === v).length])), total: PQ.chains.length, bad: PQ.chains.filter((c) => !AGILS.includes(c.agility || 'unknown')).map((c) => c.id) }));
  expect(r.vals).toEqual(['yes', 'fork', 'unknown']);
  expect(r.bad).toEqual([]);
  expect(Object.values(r.per).reduce((a, b) => a + b, 0)).toBe(r.total);
  await page.goto(u('chains/raqcoin/'));
  await expect(page.locator('#d-algo .algo-summary .algo-fact', { hasText: lang === 'zh' ? '密码敏捷性' : 'Crypto-agility' }).locator('dd')).toContainText(lang === 'zh' ? '已具备' : 'Supported');
});
