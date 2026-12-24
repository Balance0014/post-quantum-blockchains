// 0.7.31 (P203): wherever a chain is named, its mark stands with its name: the project's logo, or a circle with its first letter
// at the same size and place when the site has no file for it. Never a stage digit in place of the mark.
const { test, expect } = require('./helpers');
const fs = require('fs'), path = require('path');
const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/chains.json'), 'utf8'));
const NAMES = Object.fromEntries((raw.chains || raw).map((c) => [c.id, [c.name, c.zh_name].filter(Boolean)]));

// every link to a chain's page that says the chain's name, in the whole page (folded parts too): the names without a mark
const bare = (page) => page.evaluate((NAMES) => {
  const said = (t) => t.replace(/\u00a0/g, ' ').trim(), out = [];
  let n = 0;
  for (const a of document.querySelectorAll('main a[href*="/chains/"], #app a[href*="/chains/"]')) {
    const m = (a.getAttribute('href') || '').match(/\/chains\/([a-z0-9-]+)\/$/), names = m && NAMES[m[1]];
    if (!names || !names.some((x) => said(a.textContent).includes(x))) continue;
    n++;
    /* an answer list's entry starts with the mark and ends with a link that is a question ("Is Zcash quantum resistant?") */
    const li = a.closest('.prose li'), first = li && li.firstElementChild, prev = (a.closest('.nmt') || a).previousElementSibling; /* .nmt: the home table's name with its dot */
    if (a.querySelector('.cic') || [first, prev].some((e) => e && e.matches('.cic'))) continue;
    out.push(`${m[1]}: "${said(a.textContent).slice(0, 60)}"`);
  }
  return { n, out };
}, NAMES);

for (const [p, least] of [['', 90], ['changes/', 60], ['milestones/', 25], ['designers/', 50], ['method/', 6], ['view/', 97], ['view/stage-4/', 5], ['compare/', 5],
  ['quantum-resistant-blockchains/', 25], ['ml-dsa/', 20], ['quantum-threat/', 3], ['chains/zcash/', 4], ['x/', 30]]) {
  test(`/${p}: every chain named carries its mark`, async ({ page, u, phone, lang }) => {
    test.skip(phone && lang === 'zh', 'the same page as the desktop\'s: the marks do not depend on the width');
    await page.goto(u(p));
    const { n, out } = await bare(page);
    expect(n, 'chains named').toBeGreaterThanOrEqual(least);
    expect(out).toEqual([]);
  });
}

test('A chain without a logo file gets its first letter in a circle of the same size, in the same place', async ({ page, u }) => {
  await page.goto(u('view/'));
  const r = await page.evaluate(() => { const at = (e) => { const a = e.closest('a').getBoundingClientRect(), b = e.getBoundingClientRect(); return [Math.round(b.left - a.left), Math.round(b.width), Math.round(b.height)]; };
    const let_ = [...document.querySelectorAll('.vw-list .cic.nic, table.early .cic.nic')]; /* the list by stage, and the table of early stages under it */
    const img = let_.map((e) => at(e.closest('.vw-list, table.early').querySelector('img.cic')));
    return { img, let_: let_.map(at), l: let_.map((e) => [e.dataset.l, e.closest('a').textContent.trim()]) }; });
  expect(r.let_, 'as the logos of the same list').toEqual(r.img);
  const D = await page.evaluate(() => window.PQ.chains.filter((c) => !c.icon).map((c) => c.name));
  expect(r.l.length).toBe(D.length); // exactly the chains whose file is missing
  for (const [l, t] of r.l) expect(l).toBe((D.includes(t) ? t : D.find((x) => x.charAt(0).toUpperCase() === l) || '?').charAt(0).toUpperCase());
});

test('A bar of the years chart lists its chains with logo, name and month; the undated ones stand under the chart', async ({ page, u, phone }) => {
  await page.goto(u(''));
  const want = await page.evaluate(() => { const l = window.PQ.chains.filter((c) => c.stage >= 4), y = l.filter((c) => c.since).map((c) => c.since.date.slice(0, 4)).sort().pop(); return { y, n: l.filter((c) => c.since && c.since.date.startsWith(y)).length, no: l.filter((c) => !c.since).length }; });
  const b = page.locator(`#fig-years [data-yr="${want.y}"]`);
  if (phone) await page.locator('#fig-years .mf-b').click(); // a phone opens a chart from its heading
  await b.click();
  const chips = page.locator('#yr-list .rc');
  await expect(chips).toHaveCount(want.n);
  await expect(page.locator('#yr-list .rc .cic')).toHaveCount(want.n);
  for (const t of await chips.allTextContents()) expect(t.trim(), 'no stage digit before the name').not.toMatch(/^[0-5]\D/);
  await expect(page.locator('#fig-years .und .cic')).toHaveCount(want.no);
});

test('The chart of first usable dates on /milestones/ names the chains it cannot draw, and why; its rings carry the marks', async ({ page, u, lang }) => {
  await page.goto(u('milestones/'));
  const want = await page.evaluate(() => window.PQ.chains.filter((c) => c.stage >= 4 && !c.since).map((c) => c.id).sort());
  const drawn = await page.locator('#fig-since .pt').count(), live = await page.evaluate(() => window.PQ.chains.filter((c) => c.stage >= 4).length);
  expect(drawn + want.length, 'drawn and named make the whole').toBe(live);
  if (await page.locator('#fig-since .mf-b').isVisible()) await page.locator('#fig-since .mf-b').click(); // a phone opens a chart from its heading
  const over = await page.locator('#fig-since .plot').evaluate((p) => [...p.querySelectorAll('.sl .chl')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().left < p.getBoundingClientRect().left).map((e) => e.textContent));
  expect(over, 'a name beside a dot stays inside the plot').toEqual([]);
  expect(await page.locator('#fig-since .goal-d .cic').count(), 'a mark in every ring').toBe(await page.locator('#goal-rows > li').count());
  for (const f of ['#fig-since']) {
    const l = page.locator(`${f} .und`);
    await expect(l).toHaveCount(want.length ? 1 : 0);
    if (!want.length) continue;
    expect((await l.locator('a[href*="/chains/"]').evaluateAll((a) => a.map((x) => x.getAttribute('href').match(/\/chains\/([^/]+)/)[1]))).sort(), f).toEqual(want);
    await expect(l.locator('.cic')).toHaveCount(want.length);
    await expect(l).toContainText(lang === 'zh' ? '日期暂无出处' : 'no sourced date');
  }
});

test('Lists that open: the search suggestions, the chain filter and the card of a chart dot carry the mark', async ({ page, u, phone }) => {
  await page.goto(u(''));
  await page.locator('#check-q').fill('co');
  const li = page.locator('#check-l [role=option][data-id]');
  await expect(li.first()).toBeVisible();
  expect(await page.locator('#check-l [role=option][data-id] .cic').count()).toBe(await li.count());
  await page.goto(u('milestones/'));
  expect(await page.evaluate(() => [...document.querySelectorAll('#fig-since .pt[data-card], #fig-since .goal-d[data-card]')].every((e) => !!JSON.parse(e.dataset.card).ci))).toBe(true);
  if (!phone) {
    await page.locator('#fig-since').scrollIntoViewIfNeeded();
    await page.locator('#fig-since .pt').last().hover();
    await expect(page.locator('#pop .pqc-t .cic')).toBeVisible();
    await page.goto(u('compare/'));
    await page.locator('#cmp-q').fill('s');
    const o = page.locator('.dd-combo [role=option]:visible');
    await expect(o.first()).toBeVisible();
    for (let i = 0; i < Math.min(5, await o.count()); i++) await expect(o.nth(i).locator('.cic')).toHaveCount(1);
  }
});

test('The 404 page\'s "Did you mean" names chains with their marks', async ({ page, u }) => {
  await page.goto(u('chains/bitcon-cash/'));
  const a = page.locator('.nf-r:visible .dym a');
  await expect(a.first()).toBeVisible();
  const n = await a.count();
  await expect(page.locator('.nf-r:visible .dym a .cic')).toHaveCount(n);
});

test('The home table: the dot stands right after the last word of the name, in every row; from 1200px on every name takes one line', async ({ page, u, phone }) => {
  await page.goto(u(''));
  const all = page.locator('#showall button');
  if (await all.isVisible()) await all.click();
  for (const width of phone ? [430, 412, 390, 375, 360, 344] : [1200, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const got = await page.evaluate(() => [...document.querySelectorAll('#tbody tr.row')].filter((r) => r.offsetHeight).map((r) => {
      const a = r.querySelector('.nm'), d = r.querySelector('.sdot'), g = document.createRange();
      g.selectNodeContents(a);
      const q = [...g.getClientRects()].filter((x) => x.width > 1), last = q[q.length - 1], e = d && d.getBoundingClientRect(), mid = e && (e.top + e.bottom) / 2;
      return { name: a.textContent, lines: new Set(q.map((x) => Math.round(x.top))).size, off: !!e && (mid < last.top || mid > last.bottom || e.left < last.right - 1 || e.left > last.right + 40) };
    }));
    expect(got.length).toBeGreaterThan(90);
    expect(got.filter((x) => x.off).map((x) => x.name), `${width}px: the dot is on another line than the name's last word`).toEqual([]);
    if (!phone) expect(got.filter((x) => x.lines > 1).map((x) => x.name), `${width}px: names on two lines`).toEqual([]);
  }
});
