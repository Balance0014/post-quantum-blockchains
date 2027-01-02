// Every control of the chains table, on desktop and phone (boss 12-03: Stage 5 + PoW sorted by Stage did nothing visible and
// the dates under the badges ran against the arrow). The expected order and counts are computed here from the data, not
// taken from the page's own sort code:
//  - every order in the Sort menu and every column header in both directions: the rows follow the stated keys, ties on the
//    stage are broken by the day post-quantum signatures were first usable ("since", oldest first under ↓, newest first under ↑), chains without that date or without a milestone come last
//    in both directions, and the arrow and the menu always name the order on screen;
//  - every filter chip and menu option alone and combined with one other filter: the chip's count, the "N of 106" count and
//    the rows agree with the data; the remove × and "Clear all" put the counts back;
//  - the sort and the filters survive a reload and Back.
const { test, expect, pickSort } = require('./helpers');

const RAW = require('../../data/chains.json').chains.filter(require('./listing-rule').isListed); // 0.7.17: the table lists the listed chains; the watchlist is a block of its own
const TOTAL = RAW.length;

const hash = (page) => decodeURIComponent(new URL(page.url()).hash);
const shown = async (page) => +(await page.locator('#count').textContent()).match(/\d+/)[0];
const ids = (page) => page.locator('#tbody tr.row').evaluateAll((r) => r.map((x) => x.dataset.id));
async function allRows(page) {
  const b = page.locator('#showall button');
  if (await b.isVisible() && (await b.getAttribute('aria-expanded')) === 'false') await b.click();
}
const go = async (page, u, q) => { await page.goto(u(q ? `#chains?${q}` : '#chains')); await expect(page.locator('#tbody tr.row').first()).toBeAttached(); };

// the order checks, run in the page; each returns the first pair out of order. 0.7.31: names compare by the English name in both languages
const CHECK = (sort) => {
  const D = window.PQ, byId = Object.fromEntries(D.chains.map((c) => [c.id, c]));
  const sk = (d) => d ? d.replace('-Q1', '-02').replace('-Q2', '-05').replace('-Q3', '-08').replace('-Q4', '-11').padEnd(10, '-15').slice(0, 10) : '';
  const und = (c) => (c.since ? 0 : c.stage >= 4 ? 1 : 2), sd = (c) => (c.since ? c.since.date : '');
  const pd = (c) => (c.prog.last ? sk(c.prog.last.date) : '');
  const cmp = {
    stage_d: (a, b) => b.stage - a.stage || und(a) - und(b) || sd(a).localeCompare(sd(b)), // boss 01-02: under ↓ the longest usable first; under ↑ the newest
    stage_a: (a, b) => a.stage - b.stage || und(a) - und(b) || sd(b).localeCompare(sd(a)),
    since_d: (a, b) => und(a) - und(b) || sd(b).localeCompare(sd(a)),
    since: (a, b) => und(a) - und(b) || sd(a).localeCompare(sd(b)),
    prog: (a, b) => !pd(a) - !pd(b) || pd(b).localeCompare(pd(a)),
    prog_a: (a, b) => !pd(a) - !pd(b) || pd(a).localeCompare(pd(b)),
    name: (a, b) => a.name.localeCompare(b.name, 'en'),
    name_d: (a, b) => b.name.localeCompare(a.name, 'en'),
  }[sort];
  const rows = [...document.querySelectorAll('#tbody tr.row')].map((r) => byId[r.dataset.id]);
  if (!cmp) return null;
  for (let i = 1; i < rows.length; i++) if (cmp(rows[i - 1], rows[i]) > 0) return `${sort}: ${rows[i - 1].id} before ${rows[i].id}`;
  return null;
};

// what each filter value means, written from the data fields (the page's ss, consensus and issuance tests are checked by count)
const PRED = {
  cat: (c, v) => c.category === v, stage: (c, v) => c.stage === +v, scope: (c, v) => c.scope === v, design: (c, v) => c.design === v,
  cov: (c, v) => c.cov === v, agility: (c, v) => (c.agility || 'unknown') === v, sgn: (c, v) => c.sgn.includes(v), net: (c, v) => c.net.status === v,
  // 12-18: the partitions follow the schemes a chain has: no scheme is its own option in migration (noscheme) and audit (na); a missing value is "unknown"
  audit: (c, v) => (c.audit || (c.stage >= 3 ? 'unknown' : 'na')) === v,
  mig: (c, v) => (c.mig ? c.mig.value : (c.ssf || []).includes('none') ? 'noscheme' : 'unknown') === v, fam: (c, v) => (c.sfam || []).includes(v),
};
// the page's data (built from data/chains.json), filtered here in the test, not by the page
const matchIds = async (page, f) => (await page.evaluate(() => window.PQ.chains))
  .filter((c) => Object.entries(f).every(([k, v]) => !PRED[k] || PRED[k](c, v))).map((c) => c.id).sort();

test.describe('Chains table: sorting', () => {
  // 0.7.35: pressing "8 chains" on a phone opened a list of six and a button for the rest
  test('a choice of 15 chains or fewer is shown whole, without "Show all"', async ({ page, u }) => {
    let short = 0;
    for (const s of [0, 1, 2, 3, 4, 5]) {
      const n = RAW.filter((c) => c.stage === s).length; if (!n) continue;
      await page.goto('about:blank'); await go(page, u, 'stage=' + s);
      const seen = await page.locator('#tbody tr.row').evaluateAll((r) => r.filter((x) => x.getClientRects().length).length);
      const more = await page.locator('#showall button').isVisible();
      if (n <= 15) { short++; expect([s, seen, more]).toEqual([s, n, false]); } else expect([s, more]).toEqual([s, true]);
    }
    expect(short, 'at least one stage has 15 chains or fewer').toBeGreaterThan(0);
  });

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
      await pickSort(page, `[data-v="${v}"]`);
      await expect(page.locator('#sort-v')).toHaveText(text);
      await expect(page.locator(`#sortdd [role=option][data-v="${v}"]`)).toHaveAttribute('aria-selected', 'true');
      if (v === 'default') expect(hash(page)).not.toContain('sort='); else expect(hash(page)).toContain(`sort=${v}`);
      await allRows(page);
      expect(await page.evaluate(CHECK, v)).toBeNull();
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

  test('Stage 5 and PoW sorted by stage: ties fall back to the launch date, oldest first under ↓', async ({ page, u }) => {
    const cons = await page.goto(u('')).then(() => page.locator('.fbtn[data-k="cons"][data-v="PoW"]').count());
    test.skip(!cons, 'no consensus filter in this build');
    await go(page, u, 'stage=5&cons=PoW&sort=stage_d');
    const d = await page.locator('#tbody tr.row .since-s').evaluateAll((s) => s.map((x) => x.textContent));
    expect(d.length).toBeGreaterThan(1);
    expect(await page.evaluate(CHECK, 'stage_d')).toBeNull();
    // a † sits on the line of its date, never alone on a line
    for (const s of await page.locator('#tbody .since-s:has(.dg), #tbody .sbw:has(.dg)').all()) {
      if (!(await s.isVisible())) continue; // the date is drawn twice (a wide and a narrow form); only the one on screen has a line to check
      const lines = await s.evaluate((e) => { const r = [...e.getClientRects()]; return new Set(r.map((x) => Math.round(x.top))).size; });
      expect(lines).toBe(1);
      await expect(s.locator('.dg')).toHaveAttribute('data-tip', /.+/);
    }
  });
});

// the filter groups in the sheet, each checked in its own test so they run in parallel and each stays far from the time
// limit (12-10: one test for all 55 options took 8.4 min in WebKit on the CI machine). The first test fails if the page has a
// group this list lacks, so no option goes unchecked.
const FILTER_GROUPS = ['cat', 'stage', 'view', 'cons', 'ss', 'fam', 'sgn', 'mig', 'audit', 'agility', 'net', 'issue']; // 0.7.25: no availability row
const addr = (page) => decodeURIComponent(new URL(page.url()).hash);
async function openFilters(page, u) {
  await go(page, u);
  if (await page.locator('#fopen').isVisible()) await page.locator('#fopen').click(); // phones: the filters open in a sheet
  await page.locator('#fsheet details.moref').evaluate((d) => { d.open = true; });
}
// every option of one group alone and with one other: chip counts, the shown count and the rows agree with the data
async function checkGroup(page, group, bad) {
  const chips = await page.locator(`#fsheet .fbtn[data-k="${group}"]`).evaluateAll((b) => b.filter((x) => x.dataset.v !== '' && !x.hidden).map((x) => [x.dataset.k, x.dataset.v]));
  /* a desktop's "More filters" panel closes when a chip outside it is pressed (0.7.25): open it again before pressing one inside */
  const chip = (k, v) => { const l = page.locator(`#fsheet .fbtn[data-k="${k}"][data-v="${v}"]`); return { locator: (s) => l.locator(s), getAttribute: (a) => l.getAttribute(a),
    click: async () => { const inside = await l.evaluate((b) => !!b.closest('details.moref > *:not(summary)')); // 0.7.33: the panel lies over the second row of the stage chips: a reader closes it to press one of those
      await page.locator('#fsheet details.moref').evaluate((d, o) => { d.open = o || matchMedia('(max-width:640px)').matches; }, inside);
      await l.scrollIntoViewIfNeeded(); /* a phone's sheet grows to its full height once it is scrolled (0.7.43, 180 ms): scroll first, then wait until it stands still. A mouse pressed on a moving chip is let go beside it (0.7.45, 1 press in 90) */
      await l.evaluate((b) => new Promise((ok) => { let y = NaN, same = 0; const f = () => { const t = b.getBoundingClientRect().top; same = t === y ? same + 1 : 0; y = t; if (same >= 8) ok(); else requestAnimationFrame(f); }; f(); }));
      await l.click(); } }; };
  for (const [k, v] of chips) {
    const n = +(await chip(k, v).locator('.n').textContent());
    if (await chip(k, v).getAttribute('aria-disabled') === 'true') { if (n !== 0) bad.push(`${k}=${v} greyed with ${n}`); continue; }
    await chip(k, v).click();
    if (await shown(page) !== n) bad.push(`${k}=${v}: chip says ${n}, table shows ${await shown(page)}`);
    if (await chip(k, v).getAttribute('aria-pressed') !== 'true') bad.push(`${k}=${v}: pressed, the chip does not look pressed`);
    if (!addr(page).includes(`${k}=${v}`)) bad.push(`${k}=${v}: pressed, the address does not say it`);
    if (PRED[k]) { const want = await matchIds(page, { [k]: v }); if (want.length !== n) bad.push(`${k}=${v}: data has ${want.length}, chip says ${n}`); }
    if (k === 'stage' && RAW.filter((c) => c.stage === +v).length !== n) bad.push(`stage=${v}: data/chains.json has ${RAW.filter((c) => c.stage === +v).length}, chip says ${n}`);
    // one other filter: the first option of another group that still has chains
    const other = await page.locator(`#fsheet .fbtn[data-k]:not([data-k="${k}"]):not([data-v=""]):not([aria-disabled="true"]):not([hidden])`).evaluateAll((b, k0) => b.map((x) => [x.dataset.k, x.dataset.v, +x.querySelector('.n').textContent]).find((x) => x[2] > 0 && !(k0 === 'stage' && x[0] === 'view') && !(k0 === 'view' && x[0] === 'stage')), k); // a stage and "On mainnet" are one choice (0.7.33)
    if (other) {
      await chip(other[0], other[1]).click();
      if (await shown(page) !== other[2]) bad.push(`${k}=${v} + ${other[0]}=${other[1]}: chip said ${other[2]}, table shows ${await shown(page)}`);
      if (PRED[k] && PRED[other[0]]) { const want = await matchIds(page, { [k]: v, [other[0]]: other[1] }); if (want.length !== other[2]) bad.push(`${k}=${v} + ${other[0]}=${other[1]}: data has ${want.length}`); }
      await chip(other[0], other[1]).click();
    }
    await chip(k, v).click(); // off again
    if (await shown(page) !== TOTAL) bad.push(`${k}=${v}: switching it off left ${await shown(page)}`);
    if (await chip(k, v).getAttribute('aria-pressed') !== 'false' || addr(page).includes(`${k}=${v}`)) bad.push(`${k}=${v}: switched off, the chip or the address still says it`);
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
    test(`Filter "${group}": every option on, with one other, and off: the chip, its count, the shown count, the rows and the address agree with the data`, async ({ page, u, browserName }) => {
      await openFilters(page, u);
      const n = await page.locator(`#fsheet .fbtn[data-k="${group}"]:not([data-v=""])`).count();
      expect(n, `options in "${group}"`).toBeGreaterThan(0);
      // a filter click takes about 10 ms in every engine; the rest is the test driving the browser, slowest in WebKit on CI
      test.setTimeout(240_000 + n * (browserName === 'webkit' ? 8_000 : 4_000)); // the same rate as the one test had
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

  // 0.7.8 T3 (专页 12-10): the charts under the table always count every chain: a filter or a search changes the table, never
  // a chart (a chart that followed the filters lost whole rows, such as the algorithm map's multivariate row, and said why
  // only in a line the reader had to find)
  test('The charts count every chain (T3): a filter and a search leave every chart as it was', async ({ page, u }) => {
    await go(page, u);
    const look = () => page.evaluate(() => ({
      stages: [...document.querySelectorAll('#fig-stages .sr-n')].map((e) => e.textContent),
      years: [...document.querySelectorAll('#fig-years .yv')].map((e) => e.textContent),
      algo: [...document.querySelectorAll('#fig-algo .amx tbody tr')].map((r) => r.textContent),
    }));
    const all = await look();
    const top = await page.evaluate(() => window.PQ.chains.filter((c) => c.rank != null && c.category === 'needs_upgrade').length);
    expect(all.stages.map(Number).reduce((a, b) => a + b, 0)).toBe(top);
    await expect(page.locator('#chf')).toHaveCount(0); // no "the charts follow the filters" line
    if (await page.locator('#fopen').isVisible()) await page.locator('#fopen').click();
    await page.locator('#fsheet details.moref').evaluate((d) => { d.open = true; });
    await page.locator('#fsheet .fbtn[data-k="cons"][data-v="PoW"]').click();
    if (await page.locator('.fs-done').isVisible()) await page.locator('.fs-done').click();
    expect(await shown(page)).toBeLessThan(await page.evaluate(() => window.PQ.chains.length));
    expect(await look(), 'a filter leaves the charts as they were').toEqual(all);
    await page.locator('#q').fill('bitcoin');
    expect(await look(), 'a search leaves the charts as they were').toEqual(all);
  });

  // 欠账总表 §6.8: an option with no chain is greyed but still answers a tap: the table stays as it is and a note says why
  test('An option with no chain says so when tapped, and changes nothing', async ({ page, u, lang }) => {
    await go(page, u);
    if (await page.locator('#fopen').isVisible()) { await page.locator('#fopen').click(); await expect(page.locator('#fsheet')).toHaveClass(/open/); await page.waitForTimeout(400); } // the sheet slides in
    await page.locator('#fsheet details.moref').evaluate((d) => { d.open = true; });
    const z = page.locator('#fsheet .fbtn[aria-disabled="true"]:not([hidden])').first();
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
    const opts = await row.evaluateAll((b) => b.map((x) => [x.dataset.v, x.textContent.slice(0, x.textContent.length - x.querySelector('.n').textContent.length).trim(), +x.querySelector('.n').textContent]));
    expect(opts[0][0], 'All first').toBe('');
    expect(opts[0][2]).toBe(TOTAL);
    expect(opts[opts.length - 1][0], 'Other last').toBe('other');
    expect(opts[opts.length - 1][1]).toBe(lang === 'zh' ? '其他 / 二层' : 'Other / L2'); // 0.7.25: the layer 2s are in it, so it says so
    const main = opts.slice(1, -1);
    // the kinds with 5 or more chains get their own option (consMain() in app.js): most chains first, a tie in key order. The
    // counts move with the data (0.7.7: Kaia to PoA, MemeCore to DPoS made DPoS 7 and BFT, PoA, Rollup 6 each), so the test
    // checks the rule, not one day's order
    // 0.7.17: the table lists the listed chains only; PoA fell to 4 when the watchlist took chains out and is back at 5 with the three-test listing rule (12-18):
    // the rule is "5 or more chains", and the kinds that have that are there
    expect([...main.map((o) => o[0])].sort()).toEqual(['BFT', 'DPoS', 'Hybrid', 'PoA', 'PoS', 'PoW']);
    for (const o of main) expect(o[2], `${o[0]}: an option of its own needs 5 or more chains`).toBeGreaterThanOrEqual(5);
    expect(main.map((o) => o[0]), 'a tie in key order').toEqual([...main].sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0])).map((o) => o[0]));
    expect(main.map((o) => o[2]), 'most chains first').toEqual([...main.map((o) => o[2])].sort((a, b) => b - a));
    expect(opts.slice(1).reduce((a, o) => a + o[2], 0), 'the options add up to All').toBe(TOTAL);
    // the row's ? names what Other holds and says what a rollup is (0.7.44: the chip itself opens nothing)
    const q = page.locator('#fsheet .frow:has(.fbtn[data-k="cons"]) .lab .term[data-def]');
    await expect(q).toHaveAttribute('data-def', /Hybrid|混合/);
    await expect(q, 'the kinds under 5 chains, by name').toHaveAttribute('data-def', /Proof of (Storage|Transfer)|存储证明|转移证明/);
    await expect(q).toHaveAttribute('data-def', /rollup|Rollup/);
    for (const [v, , n] of opts) {
      await page.locator('#fsheet details.moref').evaluate((d) => { d.open = true; }); // a computer's panel closes after a choice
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

  test('A chain another filter hides is not "not found": the answer names it and one press shows it', async ({ page, u, lang }) => {
    await page.goto(u('#chains?stage=3')); // Bitcoin is at stage 2: with stage 3 on, a search for it said "No chain found" and offered Bitcoin
    await page.locator('#q').fill('btc');
    const empty = page.locator('#tbody .empty');
    await expect(empty).toContainText(lang === 'zh' ? '表里有这条链' : 'This chain is listed');
    await expect(empty.locator('a[href$="/chains/bitcoin/"]')).toHaveCount(1);
    await empty.locator('[data-unfilter]').click();
    await expect(page.locator('#tbody tr.row')).toHaveCount(1);
    await expect(page.locator('#q')).toHaveValue('btc');
    // one chain left: its share picture names the chain and speaks of one, not "None of these 1 blockchains has"
    const f = await page.evaluate(() => { const c = D.chains.find((x) => x.id === 'bitcoin'), s = PQSay.of ? PQSay.of(listFacts([c])) : PQSay.list(listFacts([c])); return [s.h, s.t, s.who, s.post]; });
    expect(f.join(' ')).not.toMatch(/these 1 |这 1 条|哪几条|which ones/i);
    expect(f[1]).toContain(lang === 'zh' ? '比特币还用不上' : 'Bitcoin has no');
  });
});
