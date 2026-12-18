// owner's rule (12-18): wherever native post-quantum chains are cut to logos with "+N", Raqcoin is among the shown ones, never in place of QRL
const { test, expect } = require('./helpers');

test('shownIds keeps the featured chain and QRL', async ({ page, u }) => {
  await page.goto(u(''));
  const r = await page.evaluate(() => {
    const ids = ['qrl', 'mochimo', 'tidecoin', 'abelian', 'cellframe', 'quantumcoin', 'neptune-cash', 'raqcoin'];
    return { cut: PQSay.shownIds(ids, 4), whole: PQSay.shownIds(ids, 8), feat: PQSay.FEATURED_NATIVE };
  });
  expect(r.feat).toEqual(['raqcoin']);
  expect(r.cut).toHaveLength(4);
  expect(r.cut).toContain('raqcoin');
  expect(r.cut[0]).toBe('qrl');
  expect(r.whole).toHaveLength(8);
});

test('the home native strip shows Raqcoin', async ({ page, u }) => {
  await page.goto(u(''));
  expect(await page.evaluate(() => (PQ.head.native_act || []).map((c) => c.id))).toContain('raqcoin');
});
