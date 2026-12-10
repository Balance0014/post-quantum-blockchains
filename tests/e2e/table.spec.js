// Every control of the chains table, on desktop and phone (boss 12-03: Stage 5 + PoW sorted by Stage did nothing visible and
// the dates under the badges ran against the arrow). The expected order and counts are computed here from the data, not
// taken from the page's own sort code:
//  - every order in the Sort menu and every column header in both directions: the rows follow the stated keys, ties on the
//    stage are broken by the post-quantum launch date ("since"), chains without that date or without a milestone come last
//    in both directions, and the arrow and the menu always name the order on screen;
//  - every filter chip and menu option alone and combined with one other filter: the chip's count, the "N of 106" count and
//    the rows agree with the data; the remove × and "Clear all" put the counts back;
//  - the sort and the filters survive a reload and Back.
const { test, expect } = require('./helpers');

const RAW = require('../../data/chains.json').chains;
const TOTAL = RAW.length;

const hash = (page) => decodeURIComponent(new URL(page.url()).hash);
const shown = async (page) => +(await page.locator('#count').textContent()).match(/\d+/)[0];
const ids = (page) => page.locator('#tbody tr.row').evaluateAll((r) => r.map((x) => x.dataset.id));
async function allRows(page) {
  const b = page.locator('#showall button');
  if (await b.isVisible() && (await b.getAttribute('aria-expanded')) === 'false') await b.click();
}
const go = async (page, u, q) => { await page.goto(u(q ? `#chains?${q}` : '#chains')); await expect(page.locator('#tbody tr.row').first()).toBeAttached(); };

// the order checks, run in the page so names compare in the page's language; each returns the first pair out of order
const CHECK = (sort) => {
  const D = window.PQ, byId = Object.fromEntries(D.chains.map((c) => [c.id, c]));
  const zh = document.documentElement.lang.startsWith('zh');
  const nm = (c) => (zh && c.zh_name) || c.name;
  const sk = (d) => d ? d.replace('-Q1', '-02').replace('-Q2', '-05').replace('-Q3', '-08').replace('-Q4', '-11').padEnd(10, '-15').slice(0, 10) : '';
  const und = (c) => (c.since ? 0 : c.stage >= 4 ? 1 : 2), sd = (c) => (c.since ? c.since.date : '');
  const pd = (c) => (c.prog.last ? sk(c.prog.last.date) : '');
  const cmp = {
    stage_d: (a, b) => b.stage - a.stage || und(a) - und(b) || sd(b).localeCompare(sd(a)),
    stage_a: (a, b) => a.stage - b.stage || und(a) - und(b) || sd(a).localeCompare(sd(b)),
    since_d: (a, b) => und(a) - und(b) || sd(b).localeCompare(sd(a)),
    since: (a, b) => und(a) - und(b) || sd(a).localeCompare(sd(b)),
    prog: (a, b) => !pd(a) - !pd(b) || pd(b).localeCompare(pd(a)),
    prog_a: (a, b) => !pd(a) - !pd(b) || pd(a).localeCompare(pd(b)),
    name: (a, b) => nm(a).localeCompare(nm(b)),
    name_d: (a, b) => nm(b).localeCompare(nm(a)),
  }[sort];
  const rows = [...document.querySelectorAll('#tbody tr.row')].map((r) => byId[r.dataset.id]);
  if (!cmp) return null;
  for (let i = 1; i < rows.length; i++) if (cmp(rows[i - 1], rows[i]) > 0) return `${sort}: ${rows[i - 1].id} before ${rows[i].id}`;
  return null;
};

// what each filter value means, written from the data fields (the page's ss, consensus and issuance tests are checked by count)
const PRED = {
  cat: (c, v) => c.category === v, stage: (c, v) => c.stage === +v, scope: (c, v) => c.scope === v, design: (c, v) => c.design === v,
  cov: (c, v) => c.cov === v, netw: (c, v) => c.netw === v, net: (c, v) => c.net.status === v, audit: (c, v) => c.audit === v,
  mig: (c, v) => !!c.mig && c.mig.value === v, fam: (c, v) => c.fam.includes(v),
};
// the page's data (built from data/chains.json), filtered here in the test, not by the page
const matchIds = async (page, f) => (await page.evaluate(() => window.PQ.chains))
  .filter((c) => Object.entries(f).every(([k, v]) => !PRED[k] || PRED[k](c, v))).map((c) => c.id).sort();

test.describe('Chains table: sorting', () => {
  test('The page data is the data file: every chain in data/chains.json is in the table', async ({ page, u }) => {
    await go(page, u); await allRows(page);
    expect(await shown(page)).toBe(TOTAL);
    expect((await ids(page)).sort()).toEqual(RAW.map((c) => c.id).sort());
    // the stage in the table is the stage in the data file
    const st = await page.evaluate(() => Object.fromEntries(window.PQ.chains.map((c) => [c.id, c.stage])));
    for (const c of RAW) expect(st[c.id], c.id).toBe(c.stage);
  });

  test('Every order in the Sort menu: rows follow it, the menu names it, the address keeps it', async ({ page, u }) => {
    await go(page, u);
    const opts = await page.locator('#sortdd [role=option]').evaluateAll((o) => o.map((x) => [x.dataset.v, x.textContent.trim()]));
    expect(opts.map((o) => o[0])).toEqual(['default', 'stage_d', 'since_d', 'since', 'prog', 'name']);
    for (const [v, text] of opts) {
      await page.locator('#sortdd .dd-btn').click();
      await page.locator(`#sortdd [role=option][data-v="${v}"]`).click();
      await expect(page.locator('#sort-v')).toHaveText(text);
      await expect(page.locator(`#sortdd [role=option][data-v="${v}"]`)).toHaveAttribute('aria-selected', 'true');
      if (v === 'default') expect(hash(page)).not.toContain('sort='); else expect(hash(page)).toContain(`sort=${v}`);
      await allRows(page);
      expect(await page.evaluate(CHECK, v)).toBeNull();
      // the launch-date orders say where the chains without a date went
      await expect(page.locator('#sort-nd')).toBeVisible({ visible: v.startsWith('since') });
      if (v.startsWith('since')) {
        const tail = await page.evaluate(() => { const D = window.PQ, by = Object.fromEntries(D.chains.map((c) => [c.id, c]));
          const r = [...document.querySelectorAll('#tbody tr.row')].map((x) => !!by[x.dataset.id].since); return r.indexOf(false) === -1 || r.slice(r.indexOf(false)).every((x) => !x); });
        expect(tail, 'undated chains all come after the dated ones').toBe(true);
      }
    }
  });

  test('Column headers sort both ways, with the arrow and the menu matching the rows', async ({ page, u, phone }) => {
    test.skip(phone, 'the phone layout has no column headers; it sorts from the menu');
    await go(page, u);
    for (const [k, first, second] of [['stage', 'stage_d', 'stage_a'], ['prog', 'prog', 'prog_a'], ['name', 'name', 'name_d']]) {
      const b = page.locator(`.ledger th button[data-sort="${k}"]`);
      for (const s of [first, second]) {
        await b.click();
        expect(hash(page)).toContain(`sort=${s}`);
        const asc = ['stage_a', 'prog_a', 'name'].includes(s);
        await expect(b.locator('.ar')).toHaveText(asc ? '↑' : '↓');
        await expect(b.locator('xpath=ancestor::th[1]')).toHaveAttribute('aria-sort', asc ? 'ascending' : 'descending');
        await expect(page.locator('#sort-v')).not.toHaveText('');
        await allRows(page);
        expect(await page.evaluate(CHECK, s)).toBeNull();
      }
    }
  });

  test('Stage 5 and PoW sorted by stage: ties fall back to the launch date, newest first under ↓', async ({ page, u }) => {
    const cons = await page.goto(u('')).then(() => page.locator('.fbtn[data-k="cons"][data-v="PoW"]').count());
    test.skip(!cons, 'no consensus filter in this build');
    await go(page, u, 'stage=5&cons=PoW&sort=stage_d');
    const d = await page.locator('#tbody tr.row .since-s').evaluateAll((s) => s.map((x) => x.textContent));
    expect(d.length).toBeGreaterThan(1);
    expect(await page.evaluate(CHECK, 'stage_d')).toBeNull();
    // a † sits on the line of its date, never alone on a line
    for (const s of await page.locator('#tbody .since-s:has(.dg), #tbody .sbw:has(.dg)').all()) {
      const lines = await s.evaluate((e) => { const r = [...e.getClientRects()]; return new Set(r.map((x) => Math.round(x.top))).size; });
      expect(lines).toBe(1);
      await expect(s.locator('.dg')).toHaveAttribute('data-tip', /.+/);
    }
  });
});

// the filter groups in the sheet, each checked in its own test so they run in parallel and each stays far from the time
// limit (12-10: one test for all 55 options took 8.4 min in WebKit on the CI machine). The first test fails if the page has a
// group this list lacks, so no option goes unchecked.
const FILTER_GROUPS = ['cat', 'stage', 'cons', 'ss', 'cov', 'fam', 'mig', 'audit', 'netw', 'net', 'issue'];
async function openFilters(page, u) {
  await go(page, u);
  if (await page.locator('#fopen').isVisible()) await page.locator('#fopen').click(); // phones: the filters open in a sheet
  await page.locator('#fsheet details.moref').evaluate((d) => { d.open = true; });
}
// every option of one group alone and with one other: chip counts, the shown count and the rows agree with the data
async function checkGroup(page, group, bad) {
  const chips = await page.locator(`#fsheet .fbtn[data-k="${group}"]`).evaluateAll((b) => b.filter((x) => x.dataset.v !== '').map((x) => [x.dataset.k, x.dataset.v]));
  const chip = (k, v) => page.locator(`#fsheet .fbtn[data-k="${k}"][data-v="${v}"]`);
  for (const [k, v] of chips) {
    const n = +(await chip(k, v).locator('.n').textContent());
    if (await chip(k, v).getAttribute('aria-disabled') === 'true') { if (n !== 0) bad.push(`${k}=${v} greyed with ${n}`); continue; }
    await chip(k, v).click();
    if (await shown(page) !== n) bad.push(`${k}=${v}: chip says ${n}, table shows ${await shown(page)}`);
    if (PRED[k]) { const want = await matchIds(page, { [k]: v }); if (want.length !== n) bad.push(`${k}=${v}: data has ${want.length}, chip says ${n}`); }
    if (k === 'stage' && RAW.filter((c) => c.stage === +v).length !== n) bad.push(`stage=${v}: data/chains.json has ${RAW.filter((c) => c.stage === +v).length}, chip says ${n}`);
    // one other filter: the first option of another group that still has chains
    const other = await page.locator(`#fsheet .fbtn[data-k]:not([data-k="${k}"]):not([data-v=""]):not([aria-disabled="true"])`).evaluateAll((b) => b.map((x) => [x.dataset.k, x.dataset.v, +x.querySelector('.n').textContent]).find((x) => x[2] > 0));
    if (other) {
      await chip(other[0], other[1]).click();
      if (await shown(page) !== other[2]) bad.push(`${k}=${v} + ${other[0]}=${other[1]}: chip said ${other[2]}, table shows ${await shown(page)}`);
      if (PRED[k] && PRED[other[0]]) { const want = await matchIds(page, { [k]: v, [other[0]]: other[1] }); if (want.length !== other[2]) bad.push(`${k}=${v} + ${other[0]}=${other[1]}: data has ${want.length}`); }
      await chip(other[0], other[1]).click();
    }
    await chip(k, v).click(); // off again
    if (await shown(page) !== TOTAL) bad.push(`${k}=${v}: switching it off left ${await shown(page)}`);
  }
  return chips.length;
}

test.describe('Chains table: filters', () => {
  test('The filter sheet has exactly the groups checked below, each with options', async ({ page, u }) => {
    await openFilters(page, u);
    const ks = await page.locator('#fsheet .fbtn[data-k]').evaluateAll((b) => [...new Set(b.filter((x) => x.dataset.v !== '').map((x) => x.dataset.k))]);
    expect(ks.sort()).toEqual([...FILTER_GROUPS].sort());
    expect(await page.locator('#fsheet .fbtn[data-k]:not([data-v=""])').count()).toBeGreaterThan(20);
  });

  for (const group of FILTER_GROUPS) {
    test(`Filter "${group}": every option alone and with one other: chip counts, the shown count and the rows agree with the data`, async ({ page, u, browserName }) => {
      await openFilters(page, u);
      const n = await page.locator(`#fsheet .fbtn[data-k="${group}"]:not([data-v=""])`).count();
      expect(n, `options in "${group}"`).toBeGreaterThan(0);
      // a filter click takes about 10 ms in every engine; the rest is the test driving the browser, slowest in WebKit on CI
      test.setTimeout(60_000 + n * (browserName === 'webkit' ? 8_000 : 4_000)); // the same rate as the one test had; at most 116 s (7 options)
      const bad = [];
      await checkGroup(page, group, bad);
      expect(bad).toEqual([]);
    });
  }

  test('The menus in the filter sheet (consensus and any other): the count beside each value is the rows shown', async ({ page, u }) => {
    await openFilters(page, u);
    const bad = [];
    for (const sel of await page.locator('#fsheet .fsel[data-k]').all()) {
      const k = await sel.getAttribute('data-k');
      const vals = await sel.locator('option:not([value=""]):not([disabled])').evaluateAll((o) => o.map((x) => [x.value, +(x.textContent.match(/(\d+)\D*$/) || [0, -1])[1]]));
      for (const [v, n] of vals) {
        await sel.selectOption(v);
        if (n >= 0 && await shown(page) !== n) bad.push(`${k}=${v}: menu says ${n}, table shows ${await shown(page)}`);
        await sel.selectOption('');
      }
    }
    expect(bad).toEqual([]);
  });

  // 欠账总表 §6.8: the charts below the table follow its filters (PoW, say), say so above them, and come back with one tap
  test('The charts follow the filters: PoW leaves only PoW chains in every chart, and "Show all chains" brings them back', async ({ page, u }) => {
    await go(page, u);
    const stackN = () => page.locator('#chartsb .stack button[data-stage]').evaluateAll((bs) => bs.reduce((a, b) => a + (+getComputedStyle(b).getPropertyValue('--n') || 0), 0));
    const all = await stackN();
    await expect(page.locator('#chf')).toBeHidden();
    if (await page.locator('#fopen').isVisible()) await page.locator('#fopen').click();
    await page.locator('#fsheet .fbtn[data-k="cons"][data-v="PoW"]').click();
    if (await page.locator('.fs-done').isVisible()) await page.locator('.fs-done').click();
    await expect(page.locator('#chf')).toBeVisible();
    await expect(page.locator('#chf')).toContainText(String(await shown(page)));
    const n = await stackN();
    expect(n, 'the stage chart counts only PoW chains').toBeLessThan(all);
    // the redrawn year chart draws its bars (no entrance animation left waiting)
    const fy = page.locator('#fig-years');
    const fold = fy.locator('.mf-b');
    if (await fold.isVisible() && await fold.getAttribute('aria-expanded') !== 'true') await fold.click(); // folded on a phone
    const bars = page.locator('#fig-years .mbars i');
    if (await bars.count()) await expect.poll(() => bars.first().evaluate((i) => i.getBoundingClientRect().height)).toBeGreaterThan(0);
    expect(n).toBeGreaterThan(0);
    // the same count from the page's data: ranked chains that need upgrading and pass the filter
    const want = await page.evaluate(() => window.PQ.chains.filter((c) => c.rank != null && c.category === 'needs_upgrade').map((c) => c.id));
    await allRows(page);
    const rows = await page.locator('#tbody tr.row[data-id]').evaluateAll((rs) => rs.map((r) => r.dataset.id));
    expect(n).toBe(want.filter((id) => rows.includes(id)).length);
    await page.locator('#chf [data-clear]').click();
    await expect(page.locator('#chf')).toBeHidden();
    expect(await stackN()).toBe(all);
  });

  // 专页 12-10: the charts follow the filters, never the search box; with a search term, matching or not, the line says so
  test('With a search term, matching or not, the line above the charts says the search box does not change them', async ({ page, u, lang }) => {
    await go(page, u);
    const all = await page.evaluate(() => window.PQ.chains.length);
    const says = lang === 'zh' ? '搜索框' : 'search box';
    await page.locator('#q').fill('zzqqxx');
    await expect(page.locator('#chf')).toBeVisible();
    await expect(page.locator('#chf')).toContainText(says);
    await expect(page.locator('#chf')).toContainText(String(all));
    await page.locator('#q').fill('bitcoin');
    await expect(page.locator('#chf')).toContainText(says);
    await page.locator('#q').fill('');
    await expect(page.locator('#chf')).toBeHidden();
  });

  // 欠账总表 §6.8: an option with no chain is greyed but still answers a tap: the table stays as it is and a note says why
  test('An option with no chain says so when tapped, and changes nothing', async ({ page, u, lang }) => {
    await go(page, u);
    if (await page.locator('#fopen').isVisible()) { await page.locator('#fopen').click(); await expect(page.locator('#fsheet')).toHaveClass(/open/); await page.waitForTimeout(400); } // the sheet slides in
    await page.locator('#fsheet details.moref').evaluate((d) => { d.open = true; });
    const z = page.locator('#fsheet .fbtn[aria-disabled="true"]').first();
    test.skip(!(await z.count()), 'every option has chains today');
    await expect(z.locator('.n')).toHaveText('0');
    await z.evaluate((b) => b.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(400); // a scroll closes any note, so let it end before the tap
    await z.click({ force: true }); // Playwright waits on aria-disabled; a reader can tap it
    await expect(page.locator('#pop')).toBeVisible();
    await expect(page.locator('#pop')).toContainText(lang === 'zh' ? '目前没有链属于这一项' : 'No chain is in this group yet');
    expect(await shown(page)).toBe(TOTAL);
    await expect(z).toHaveAttribute('aria-pressed', 'false');
  });

  // 12-03: consensus is a row of options like Category and Stage — All, the common kinds by count, then Other (the rarer kinds,
  // each named with its meaning in the row's ?); every option, clicked once, shows as many rows as its number says
  test('Consensus: one row of options, most chains first, each showing as many rows as its number', async ({ page, u, lang }) => {
    await go(page, u);
    if (await page.locator('#fopen').isVisible()) await page.locator('#fopen').click();
    const row = page.locator('#fsheet .fbtn[data-k="cons"]');
    const opts = await row.evaluateAll((b) => b.map((x) => [x.dataset.v, x.textContent.replace(/\d+$/, '').trim(), +x.querySelector('.n').textContent]));
    expect(opts[0][0], 'All first').toBe('');
    expect(opts[0][2]).toBe(TOTAL);
    expect(opts[opts.length - 1][0], 'Other last').toBe('other');
    expect(opts[opts.length - 1][1]).toBe(lang === 'zh' ? '其他' : 'Other');
    const main = opts.slice(1, -1);
    // the kinds with 5 or more chains get their own option (consMain() in app.js): most chains first, a tie in key order. The
    // counts move with the data (0.7.7: Kaia to PoA, MemeCore to DPoS made DPoS 7 and BFT, PoA, Rollup 6 each), so the test
    // checks the rule, not one day's order
    expect([...main.map((o) => o[0])].sort()).toEqual(['BFT', 'DPoS', 'PoA', 'PoS', 'PoW', 'Rollup']);
    expect(main.map((o) => o[0]), 'a tie in key order').toEqual([...main].sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0])).map((o) => o[0]));
    expect(main.map((o) => o[2]), 'most chains first').toEqual([...main.map((o) => o[2])].sort((a, b) => b - a));
    expect(opts.slice(1).reduce((a, o) => a + o[2], 0), 'the options add up to All').toBe(TOTAL);
    // the row's ? names what Other holds, and the Other chip's own tip lists each kind with its meaning
    await expect(page.locator('#fsheet .frow:has(.fbtn[data-k="cons"]) .lab .term[data-def]')).toHaveAttribute('data-def', /Hybrid|混合/);
    const ot = await page.locator('#fsheet .fbtn[data-k="cons"][data-v="other"]').getAttribute('data-tip');
    expect(ot.split('\n').length, 'Other lists each rarer kind on its own line').toBeGreaterThanOrEqual(4);
    for (const [v, , n] of opts) {
      await page.locator(`#fsheet .fbtn[data-k="cons"][data-v="${v}"]`).click();
      expect(await shown(page), `cons=${v || 'all'}`).toBe(n);
      expect(await page.locator('#tbody tr.row').count() <= n).toBe(true);
    }
    // the chips look and behave like the other rows: same height and radius as a Category chip
    const st = await page.evaluate(() => ['cons', 'cat'].map((k) => { const s = getComputedStyle(document.querySelector(`#fsheet .fbtn[data-k="${k}"]`)); return [s.height, s.borderTopLeftRadius, s.borderTopWidth]; }));
    expect(st[0]).toEqual(st[1]);
  });

  test('The remove × and "Clear all" put the counts back; reload and Back keep the sort and the filters', async ({ page, u, phone }) => {
    await go(page, u, 'stage=5&cat=native&sort=since_d');
    const n2 = await shown(page);
    await expect(page.locator('#active [data-unset]')).toHaveCount(2);
    await page.locator('#active [data-unset="stage"]').click();
    const n1 = await shown(page);
    expect(n1).toBeGreaterThanOrEqual(n2);
    expect(n1).toBe((await matchIds(page, { cat: 'native' })).length);
    // reload: the same filters, order and rows
    const before = await ids(page);
    await page.reload(); await expect(page.locator('#tbody tr.row').first()).toBeAttached();
    expect(hash(page)).toContain('cat=native'); expect(hash(page)).toContain('sort=since_d');
    expect(await ids(page)).toEqual(before);
    // Back from a chain page: the same filters and order
    await page.locator('#tbody tr.row a.nm').first().click();
    await page.waitForURL(/\/chains\/[^/]+\/$/);
    await page.goBack(); await expect(page.locator('#tbody tr.row').first()).toBeAttached();
    expect(hash(page)).toContain('cat=native'); expect(hash(page)).toContain('sort=since_d');
    expect(await ids(page)).toEqual(before);
    await expect(page.locator('#sort-v')).toHaveText(await page.locator('#sortdd [role=option][data-v="since_d"]').textContent());
    // Clear all
    await page.locator('#active [data-clear]').click();
    expect(await shown(page)).toBe(TOTAL);
    await expect(page.locator('#active [data-unset]')).toHaveCount(0);
    if (!phone) await expect(page.locator('.fbtn[aria-pressed="true"]:not([data-v=""])')).toHaveCount(0);
  });
});
