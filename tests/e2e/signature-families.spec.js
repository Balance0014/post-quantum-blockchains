// 0.7.31 (P209): the family table on the home page holds every listed chain, by the signature family it has chosen and its stage. A
// number opens its chains; the "Signature family" filter and the signature-size chart count the same chains.
const { test, expect } = require('./helpers');

const open = async (page, u, phone) => {
  await page.goto(u(''));
  const fig = page.locator('#fig-algo');
  await fig.scrollIntoViewIfNeeded();
  if (phone) await fig.locator('.mf-b').click();
  await expect(fig.locator('.amx')).toBeVisible();
  return fig;
};

test('Every listed chain is in the table; each number opens exactly its chains, by logo and name', async ({ page, u, phone, lang }) => {
  const fig = await open(page, u, phone);
  const want = await page.evaluate(() => D.chains.map((c) => ({ id: c.id, stage: c.stage, fams: c.sfam })));
  const seen = {}; // chain -> the rows it was listed in
  for (const b of await fig.locator('[data-am]').all()) {
    const [f, k] = (await b.getAttribute('data-am')).split('-');
    await b.click();
    await expect(b).toHaveAttribute('aria-expanded', 'true');
    const got = await fig.locator('#am-list li a').evaluateAll((as) => as.map((a) => ({ id: a.getAttribute('href').match(/\/chains\/([^/]+)/)[1], mark: !!a.querySelector('.cic'), name: a.textContent.trim() })));
    expect(got.length, `${f} ${k}`).toBe(+(await b.textContent()));
    expect(got.every((x) => x.mark && x.name)).toBe(true);
    const ok = want.filter((c) => c.fams.includes(f) && (k === 'all' || (k === '01' ? c.stage < 2 : c.stage === +k))).map((c) => c.id).sort();
    expect(got.map((x) => x.id).sort(), `${f} ${k}`).toEqual(ok);
    if (k === 'all') for (const x of got) (seen[x.id] = seen[x.id] || []).push(f);
  }
  expect(Object.keys(seen).sort()).toEqual(want.map((c) => c.id).sort());
  // the title says how many chains there are, the line under it how many are in more than one row
  const num = async (q) => (await fig.locator(q).textContent()).match(/\d+/g).map(Number);
  expect((await num('.fig-h h3'))[0]).toBe(want.length);
  expect(await num('.fig-h > p')).toEqual([Object.values(seen).filter((r) => r.length > 1).length]);
  // the small line under a family names schemes, in every row: never chains (01-02: the proof row listed its four coins)
  await expect(fig.locator('tbody th .cic')).toHaveCount(0);
  // the families on NIST's list that no chain chose are one row with a 0
  const rest = fig.locator('.am-rest');
  await expect(rest).toContainText(lang === 'zh' ? 'NIST 名单上有' : 'On NIST\'s list');
  await expect(rest.locator('.am-t')).toHaveText('0');
});

test('A family a chain has only proposed says so beside the name', async ({ page, u, phone, lang }) => {
  const fig = await open(page, u, phone);
  const c = await page.evaluate(() => { const c = D.chains.find((x) => x.sfro && Object.values(x.sfro).includes('proposed') && x.stage >= 4); const f = Object.keys(c.sfro)[0]; return { id: c.id, f, s: c.stage }; });
  await fig.locator(`[data-am="${c.f}-${c.s}"]`).click();
  await expect(fig.locator('#am-list li', { has: page.locator(`a[href$="chains/${c.id}/"]`) }).locator('small')).toHaveText(lang === 'zh' ? ' · 提案' : ' · proposed', { useInnerText: false });
});

test('The table, the filter and the size chart give the same numbers', async ({ page, u, phone }) => {
  const fig = await open(page, u, phone);
  const table = await fig.locator('tr[data-fam]').evaluateAll((rs) => Object.fromEntries(rs.map((r) => [r.dataset.fam, +r.querySelector('.am-t').textContent])));
  const filter = await page.locator('.fbtn[data-k="fam"]:not([data-v=""])').evaluateAll((bs) => Object.fromEntries(bs.map((b) => [b.dataset.v, +b.querySelector('.n').textContent])));
  expect(filter).toEqual(table);
  await page.goto(u('designers/'));
  await page.locator('[data-sigszm="all"]').click();
  const why = async (k) => +(await page.locator(`[data-why="${k}"] b span`).textContent()).match(/\d+/)[0];
  expect(await why('none'), 'not chosen yet').toBe(table.none);
  expect(await why('proof'), 'a proof instead of a signature').toBe(table.notsig);
});
