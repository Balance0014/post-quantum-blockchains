// One number for one thing (0.7.17): the Share texts of the milestones charts (fig-since, fig-years) and of the milestones
// page say what data/chains.json says, computed here on its own: listed chains at stage 4 or 5, pq_mainnet_since, the data date as "today".
const { test, expect } = require('./helpers');
const RAW = require('../../data/chains.json').chains.filter(require('./listing-rule').isListed);
const ASOF = require('../../data/release.json').published_on;

test('The milestones and the chart Share texts agree with the data, in both languages', async ({ page, u, lang }) => {
  const zh = lang === 'zh';
  const live = RAW.filter((c) => c.stage >= 4), dated = live.filter((c) => c.pq_mainnet_since && c.pq_mainnet_since.date).sort((a, b) => a.pq_mainnet_since.date.localeCompare(b.pq_mainnet_since.date));
  const year = +dated[dated.length - 1].pq_mainnet_since.date.slice(0, 4), inYear = dated.filter((c) => +c.pq_mainnet_since.date.slice(0, 4) === year).length;
  expect(inYear, 'the year named has a launch').toBeGreaterThan(0); // 1 January 2027: the new year had none yet
  const perYear = {}; dated.forEach((c) => { const y = c.pq_mainnet_since.date.slice(0, 4); perYear[y] = (perYear[y] || 0) + 1; });
  const busy = Math.max(...Object.values(perYear)), busyYear = Object.keys(perYear).filter((y) => perYear[y] === busy).sort()[0];
  const y0 = +dated[0].pq_mainnet_since.date.slice(0, 4);
  const texts = async (path) => { await page.goto(u(path)); return page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-t]')].map((e) => [(e.closest('[id]') || {}).id, e.getAttribute('data-t')]))); };
  const ms = await texts('milestones/'), home = await texts('');
  const first = (t) => t.split('\n')[0];
  // the milestones page carries its conclusion (the live count, the same number its image leads with) and the first chain's year;
  // since 0.7.25 it no longer says "this year" (one paragraph, not two). The first chart keeps both numbers.
  const firstYear = String(y0);
  expect(first(ms['sh-page']), 'sh-page').toContain(String(live.length));
  expect(ms['sh-page'], 'sh-page').toContain(firstYear);
  expect(first(ms['sh-fig-since']), 'sh-fig-since').toContain(String(live.length)); expect(first(ms['sh-fig-since']), 'sh-fig-since').toContain(String(inYear));
  for (const id of ['sh-page', 'sh-fig-since']) expect(first(ms[id]), id).not.toMatch(zh ? /谁最晚/ : /who is last/);
  expect(ms['sh-fig-since']).toContain(String(year));
  // the year chart on the home page: first year, busiest year and its count
  const yrs = Object.entries(home).find(([k]) => k === 'sh-fig-years');
  expect(yrs, 'the year chart has a Share text').toBeTruthy();
  const t = yrs[1];
  expect(t).toContain(String(y0)); expect(t).toContain(busyYear); expect(t).toContain(String(busy));
  // every chart text of the two pages keeps one count of live chains: no other count of "blockchains" next to these
  // 0.7.41: "141 steps by 115 blockchains" named the 115 listed chains; the steps are of the chains that have one
  // 0.7.60: those in the range the chart opens with, its last 24 months
  const from = new Date(Date.UTC(+ASOF.slice(0, 4), +ASOF.slice(5, 7) - 24, 1)).toISOString().slice(0, 7);
  const steps = RAW.flatMap((c) => c.milestones.filter((t) => ['proposal', 'testnet', 'mainnet'].includes(t.type) && /^\d{4}-\d{2}/.test(t.date || '') && t.date.slice(0, 7) >= from && !t.checked && t.progress !== false).map(() => c.id));
  expect(first(ms['sh-fig-months']), 'sh-fig-months').toMatch(new RegExp(`(^|\\D)${new Set(steps).size}\\D`));
});
