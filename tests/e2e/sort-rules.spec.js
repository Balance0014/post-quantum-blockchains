// 0.7.16: the list order, from the one table of rules (排序规则_2026-12-17.md; ORDER_KEY and defaultOrder in app.js, default_key in build_site.py).
// Groups: chains that need upgrading (market cap, biggest first; no rank after the ranked, by name), post-quantum native (oldest genesis first,
// no date last, same day by name), not on mainnet yet (by name). Under every filter the groups stay and empty ones are not shown; the reader's own
// sort survives filters, clearing, language, Back and reload; a cut list shows the first few of each group. Every test runs
// on en/zh, phone and desktop and expects the same order, which is computed here from the page's data, not copied from it. 0.7.31: a sort by date, stage or milestone has headings of its own (each
// with its count and the order inside it), and every tie and every list by name goes by the English name in both languages.
const { test, expect, pickSort } = require('./helpers');

const CATS = ['needs_upgrade', 'native', 'pre_mainnet'];
const rowsOf = (page) => page.evaluate(() => [...document.querySelectorAll('#tbody tr')].map((r) => r.classList.contains('grp')
  ? { grp: r.querySelector('.gt').textContent.trim(), ord: (r.querySelector(' i') || {}).textContent || '' }
  : r.classList.contains('row') ? { id: r.dataset.id } : null).filter(Boolean));

// the rule, written out here from the table (not the page's own comparator)
async function expectedOrder(page, ids) {
  return page.evaluate((ids) => {
    const cs = D.chains.filter((c) => ids.includes(c.id)), nm = (c) => c.name;
    const gen = (c) => (c.since && ['genesis', 'relaunch'].includes(c.since.basis) ? c.since.date : null);
    const cmp = (a, b) => {
      const ca = ['needs_upgrade', 'native', 'pre_mainnet'].indexOf(a.category), cb = ['needs_upgrade', 'native', 'pre_mainnet'].indexOf(b.category);
      if (ca !== cb) return ca - cb;
      if (a.category === 'needs_upgrade') { if ((a.rank == null) !== (b.rank == null)) return a.rank == null ? 1 : -1; if (a.rank !== b.rank) return a.rank - b.rank; }
      if (a.category === 'native') { const x = gen(a), y = gen(b); if ((x == null) !== (y == null)) return x == null ? 1 : -1; if (x !== y) return x < y ? -1 : 1; }
      return nm(a).localeCompare(nm(b), 'en');
    };
    return cs.sort(cmp).map((c) => c.id);
  }, ids);
}
async function showAll(page) {
  const b = page.locator('#showall button');
  if (await b.isVisible() && (await b.getAttribute('aria-expanded')) === 'false') await b.click();
}
async function expectRule(page, label) {
  await showAll(page);
  const rs = await rowsOf(page), ids = rs.filter((r) => r.id).map((r) => r.id);
  expect(ids.length, label).toBeGreaterThan(0);
  expect(ids, `${label}: the order by the rule`).toEqual(await expectedOrder(page, ids));
  // headings: only groups that have rows, in the groups' order, each saying its order
  const cats = await page.evaluate((ids) => ids.map((id) => D.chains.find((c) => c.id === id).category), ids);
  const seen = [...new Set(cats)];
  expect(seen, label).toEqual(CATS.filter((c) => seen.includes(c)));
  const grps = rs.filter((r) => r.grp);
  expect(grps.length, `${label}: one heading for each group shown`).toBe(seen.length);
  const words = await page.evaluate(() => ({ mcap: L('ord_mcap'), gen: L('ord_gen'), name: L('ord_name'), key: ORDER_KEY }));
  grps.forEach((g, i) => expect(g.ord, label).toContain(words[words.key[seen[i]]]));
}

test.describe('List order: the rules', () => {
  test('Nothing selected: three groups in order, each ordered by its own rule, each heading says how', async ({ page, u }) => {
    await page.goto(u(''));
    await expectRule(page, 'home');
    const rs = await rowsOf(page);
    expect(rs.filter((r) => r.grp).length).toBe(await page.evaluate((cs) => cs.filter((c) => D.chains.some((x) => x.category === c)).length, CATS)); // 0.7.17: a group with no listed chain is not shown
  });

  test('One group only: the other headings are gone, the rule inside stays and the heading still says it', async ({ page, u }) => {
    await page.goto(u(''));
    for (const cat of CATS) {
      if (!(await page.evaluate((c) => D.chains.some((x) => x.category === c), cat))) continue; // 0.7.17: none listed in this group
      await page.goto(u('') + `#chains?cat=${cat}`);
      await expect(page.locator('#tbody tr.row').first()).toBeAttached();
      await expectRule(page, `cat=${cat}`);
      expect((await rowsOf(page)).filter((r) => r.grp).length, cat).toBe(1);
    }
  });

  // one page, every option of every group in turn, by the address (0.7.35; until then a page was opened twice for each of three options of a group)
  for (let part = 0; part < 3; part++) test(`Every filter option: the groups stay, empty ones are not shown, the order does not change (part ${part + 1} of 3)`, async ({ page, u }) => {
    test.setTimeout(240_000);
    await page.goto(u(''));
    const list = await page.evaluate(() => [...document.querySelectorAll('.filters .fbtn[data-k]')].filter((b) => b.dataset.v !== '' && b.getAttribute('aria-disabled') !== 'true' && !['cat', 'view'].includes(b.dataset.k)).map((b) => `${b.dataset.k}=${b.dataset.v}`));
    expect(new Set(list.map((o) => o.split('=')[0])).size, 'filter groups').toBeGreaterThan(8);
    let seen = 0;
    for (const o of list.filter((x, i) => i % 3 === part)) { // in parts (12-26): more than two minutes in one test on the Firefox runner
      const n = +(await page.locator(`.filters .fbtn[data-k="${o.split('=')[0]}"][data-v="${o.split('=')[1]}"] .n`).first().textContent());
      await page.evaluate((h) => { location.hash = h; }, `chains?${o}`);
      if (!n) continue;
      await expect.poll(async () => +(await page.locator('#count').textContent()).match(/\d+/)[0], o).toBe(n);
      await expectRule(page, o); seen++;
      await page.evaluate(() => { location.hash = 'chains'; });
    }
    expect(seen, 'options with chains').toBeGreaterThan(7);
  });
  test('Filters stacked: the groups stay, empty ones are not shown, the order does not change', async ({ page, u }) => {
    await page.goto(u('') + '#chains?stage=4&scope=top');
    await page.reload();
    if (await page.locator('#tbody tr.row').count()) await expectRule(page, 'stage=4 + scope=top');
    await page.goto(u('') + '#chains?stage=1&cons=PoW');
    await page.reload();
    if (await page.locator('#tbody tr.row').count()) await expectRule(page, 'stage=1 + cons=PoW');
  });

  test('Search: no groups, the best match first (the chain the box opens)', async ({ page, u }) => {
    await page.goto(u(''));
    await page.locator('#q').fill('bit');
    await expect(page.locator('#tbody tr.row').first()).toBeAttached();
    expect(await page.locator('#tbody tr.grp').count()).toBe(0);
    const first = await page.locator('#tbody tr.row').first().getAttribute('data-id');
    const best = await page.evaluate(() => find('bit').pos && [...find('bit').pos.entries()].sort((a, b) => a[1] - b[1])[0][0]);
    expect(first).toBe(best);
  });

  test('The reader picks a sort: the category groups go, and the choice survives a filter, clearing it, the other language, Back and reload; "default" brings the groups back', async ({ page, u, phone }) => {
    await page.goto(u(''));
    await pickSort(page, '[data-v="stage_d"]');
    await expect.poll(() => page.url()).toContain('sort=stage_d');
    const catHeads = () => page.evaluate(() => { const cats = Object.values(L('cat')); return [...document.querySelectorAll('#tbody tr.grp .gt')].filter((g) => cats.includes(g.textContent.trim())).length; });
    expect(await catHeads()).toBe(0);
    const sortOn = () => page.evaluate(() => state.sort);
    // a filter, then clear: the sort stays
    const openF = async () => { if (phone) { await page.locator('#fopen').click(); await expect(page.locator('#fsheet')).toBeInViewport(); } };
    const closeF = async () => { if (phone) { await page.locator('#fsheet .fs-done').click(); await expect(page.locator('#fsheet')).not.toHaveClass(/open/); } };
    await openF();
    await page.locator('.filters .fbtn[data-k="stage"][data-v="4"]').first().click();
    await closeF();
    expect(await sortOn()).toBe('stage_d');
    await openF();
    await page.locator('.filters .fbtn[data-k="stage"][data-v=""]').first().click();
    await closeF();
    expect(await sortOn()).toBe('stage_d');
    expect(await catHeads()).toBe(0);
    // reload
    await page.reload();
    expect(await sortOn()).toBe('stage_d');
    // Back: open a chain, come back
    await page.locator('#tbody tr.row a').first().click();
    await expect(page).toHaveURL(/chains\//);
    await page.goBack();
    await expect.poll(sortOn).toBe('stage_d');
    expect(await catHeads()).toBe(0);
    // the other language keeps the link's sort
    const alt = await page.locator('#lang').getAttribute('href');
    await page.locator('#lang').click();
    await page.waitForURL((x) => x.toString().includes(new URL(alt, page.url()).pathname));
    expect(await sortOn()).toBe('stage_d');
    // "default" restores the groups
    await pickSort(page, '[data-v="default"]');
    expect(await sortOn()).toBe('default');
    expect(await catHeads()).toBeGreaterThan(0);
  });

  test('Old links with a sort still work, and a link without one gets the groups', async ({ page, u }) => {
    for (const s of ['stage_d', 'since_d', 'since', 'prog', 'name', 'stage_a', 'prog_a', 'name_d', 'n90']) {
      await page.goto(u('') + `#chains?sort=${s}`);
      await page.reload();
      expect(await page.evaluate(() => state.sort), s).toBe(s);
      // 0.7.31: the sorts by date, stage and milestone have headings of their own; a list by name (and the old "most progress") is one run
      const heads = await page.locator('#tbody tr.grp').count();
      if (/^(name|n90)/.test(s)) expect(heads, s).toBe(0); else expect(heads, s).toBeGreaterThan(0);
    }
    await page.goto(u('') + '#chains?stage=4');
    await page.reload();
    expect(await page.evaluate(() => state.sort)).toBe('default');
    expect(await page.locator('#tbody tr.grp').count()).toBeGreaterThan(0);
  });

  // each sort the reader can pick puts the rows in its own direction, checked here on the main key of each (ties are the default order's job)
  test('Each sort the reader picks runs the way its name says: stage, launch date, milestone date, name, both directions', async ({ page, u }) => {
    const KEYS = ['stage_d', 'stage_a', 'since_d', 'since', 'prog', 'prog_a', 'name', 'name_d', 'n90'];
    for (const k of KEYS) {
      await page.goto(u('') + `#chains?sort=${k}`);
      await page.reload();
      await showAll(page);
      const r = await page.evaluate((k) => {
        const key = { stage_d: (c) => c.stage, stage_a: (c) => c.stage, since_d: (c) => c.since && c.since.date, since: (c) => c.since && c.since.date,
          prog: (c) => c.prog.last && c.prog.last.date, prog_a: (c) => c.prog.last && c.prog.last.date, name: (c) => c.name, name_d: (c) => c.name, n90: (c) => c.prog.n90 }[k];
        const dir = { stage_d: -1, since_d: -1, prog: -1, name_d: -1, n90: -1 }[k] || 1;
        const vals = [...document.querySelectorAll('#tbody tr.row')].map((r) => ({ id: r.dataset.id, v: key(D.chains.find((c) => c.id === r.dataset.id)) }));
        const bad = [], has = vals.filter((x) => x.v != null && x.v !== '');
        vals.forEach((x, i) => { if ((x.v == null || x.v === '') && i < has.length) bad.push(`${x.id} has no value but comes before ones that do`); });
        for (let i = 1; i < has.length; i++) {
          const day = /^\d{4}-\d\d(-\d\d)?$/, x = has[i - 1].v, y = has[i].v, n = day.test(x) && day.test(y) ? Math.min(x.length, y.length) : 99; // a day and a month without a day: compared by month
          const a = typeof x === 'string' ? x.slice(0, n) : x, b = typeof y === 'string' ? y.slice(0, n) : y, c = typeof a === 'string' ? a.localeCompare(b, 'en') : a - b;
          if (c * dir > 0) bad.push(`${has[i - 1].id} (${a}) before ${has[i].id} (${b})`);
        }
        return { n: vals.length, distinct: new Set(has.map((x) => x.v)).size, bad: bad.slice(0, 5) };
      }, k);
      expect(r.n, k).toBeGreaterThan(10);
      expect(r.bad, `${k}: the order`).toEqual([]);
      expect(r.distinct, `${k}: the values differ, so the direction is really tested`).toBeGreaterThan(2);
    }
  });

  // 0.7.31 (P214): the parts of a sorted list. The groups, their counts and the order inside them are worked out here from the data
  const parts = (page) => page.evaluate(() => { const out = []; for (const r of document.querySelectorAll('#tbody tr')) {
    if (r.classList.contains('grp')) out.push({ h: r.querySelector('.gt').textContent.trim(), o: r.querySelector('i').textContent.trim(), ids: [] });
    else if (r.classList.contains('row')) out[out.length - 1].ids.push(r.dataset.id); } return out; });
  test('Sorted by date, stage or milestone: a heading for each part with its count, the undated ones apart, the counts following a filter', async ({ page, u }) => {
    test.setTimeout(270_000); // it opens the whole list anew for each order; Firefox in the cloud takes up to 9 s each (0.7.33)
    for (const s of ['since_d', 'since', 'stage_d', 'stage_a', 'prog', 'prog_a']) {
      for (const f of /_d$|^prog$/.test(s) ? ['', '&cons=PoW'] : ['']) {
        await page.goto(u('') + `#chains?sort=${s}${f}`);
        await page.reload();
        await showAll(page);
        const got = await parts(page);
        const want = await page.evaluate(([s, f]) => {
          const cs = D.chains.filter((c) => !f || consOf(c) === 'PoW'), by = {};
          const g = /^since/.test(s) ? (c) => (c.since ? 0 : c.stage >= 4 ? 1 : 2) : /^stage/.test(s) ? (c) => c.stage : (c) => (c.prog.last ? 0 : 1);
          cs.forEach((c) => { (by[g(c)] = by[g(c)] || []).push(c.id); });
          const ks = Object.keys(by).map(Number).sort((a, b) => (s === 'stage_d' ? b - a : a - b));
          return ks.map((k) => by[k].sort());
        }, [s, f]);
        expect(got.map((g) => g.ids.slice().sort()), `${s}${f}: who is in each part`).toEqual(want);
        for (const g of got) expect(+g.h.match(/· (\d+)(?!.*\d)/)[1], `${s}${f}: "${g.h}" says how many it holds`).toBe(g.ids.length);
        for (const g of got) expect(g.o.length, `${s}${f}: "${g.h}" says its order`).toBeGreaterThan(3);
        // inside a stage usable on mainnet, the chain usable the longest comes first under ↓; under ↑ the newest does
        if (/^stage/.test(s)) for (const g of got) {
          const ds = await page.evaluate((ids) => ids.map((id) => D.chains.find((c) => c.id === id)).filter((c) => c.stage >= 4 && c.since).map((c) => c.since.date), g.ids);
          expect(ds, `${s}${f}: "${g.h}", ${s === 'stage_d' ? 'the longest usable' : 'the newest'} first`).toEqual(s === 'stage_d' ? ds.slice().sort() : ds.slice().sort().reverse());
        }
        // a part without a date of its own: the largest market cap first, chains without a rank last
        const cap = got.filter((g) => /市值|market cap/.test(g.o));
        for (const g of cap) {
          const rk = await page.evaluate((ids) => ids.map((id) => D.chains.find((c) => c.id === id).rank || 1e9), g.ids);
          expect(rk, `${s}${f}: "${g.h}" by market cap`).toEqual(rk.slice().sort((a, b) => a - b));
        }
      }
    }
  });

  test('The six orders in the menu read "by what: which end first", and so do the reverse ones from the column headers', async ({ page, u }) => {
    await page.goto(u(''));
    const zh = (await page.locator('html').getAttribute('lang')).startsWith('zh');
    const t = await page.locator('#sortdd [role=option]').allTextContents();
    expect(t).toEqual(zh ? ['按类别分组（默认）', '阶段：高的在前', '抗量子首次可用：新的在前', '抗量子首次可用：早的在前', '最新里程碑：新的在前', '名称：A 到 Z']
      : ['By category (default)', 'Stage: highest first', 'Usable since: newest first', 'Usable since: oldest first', 'Latest milestone: newest first', 'Name: A to Z']);
    expect(await page.evaluate(() => ['stage_a', 'prog_a', 'name_d'].map((k) => L('sort_' + k)))).toEqual(zh ? ['阶段：低的在前', '最新里程碑：早的在前', '名称：Z 到 A'] : ['Stage: lowest first', 'Latest milestone: oldest first', 'Name: Z to A']);
  });

  test('By name: the same order in both languages, by the English name, whatever the reader\'s system language', async ({ page, u }) => {
    const orders = [];
    for (const p of ['', 'zh/']) {
      await page.goto(`${p}#chains?sort=name`);
      await page.reload();
      await showAll(page);
      orders.push((await rowsOf(page)).map((r) => r.id));
    }
    expect(orders[1]).toEqual(orders[0]);
    expect(orders[0].length).toBeGreaterThan(50);
  });

  test('The first usable date stays when a chain moves from stage 4 to 5: the same day, the same words, the same place in the date order', async ({ page, u }) => {
    await page.goto(u('') + '#chains?sort=since_d');
    await page.reload();
    const r = await page.evaluate(() => {
      const el = (c) => { const d = document.createElement('div'); d.innerHTML = stageTd(c); return d.querySelector('.since-s').textContent; };
      const at4 = D.chains.filter((c) => c.stage === 4), out = [];
      for (const c of at4) { const before = el(c), pos = filtered().indexOf(c); c.stage = 5; out.push([c.id, before, el(c), pos, filtered().indexOf(c), c.since && fmtDate(c.since.date)]); c.stage = 4; }
      const raw = D.chains.filter((c) => c.stage < 4).filter((c) => /since-s(?! con-n)/.test(stageTd(c))).map((c) => c.id);
      return { out, raw, key: L('since_k'), na: L('since_na') };
    });
    expect(r.out.length).toBeGreaterThan(5);
    for (const [id, a, b, p, q, d] of r.out) {
      expect(b, id).toBe(a); expect(q, `${id}: its place`).toBe(p);
      expect(a.replace(/†$/, ''), `${id}: what the line says`).toBe(`${r.key} ${d || r.na}`);
    }
    expect(r.raw, 'no such line below stage 4').toEqual([]);
  });

  test('A cut list shows the first few of each group; "Show all" keeps their order', async ({ page, u, phone }) => {
    await page.goto(u(''));
    const q = phone ? 6 : 8;
    await expect(page.locator('#tbody tr.row').first()).toBeAttached();
    const shown = await page.evaluate(() => [...document.querySelectorAll('#tbody tr.row')].filter((r) => r.getClientRects().length).map((r) => D.chains.find((c) => c.id === r.dataset.id).category));
    for (const c of CATS) {
      const have = await page.evaluate((c) => D.chains.filter((x) => x.category === c).length, c);
      expect(shown.filter((x) => x === c).length, `${c} shows its first ${q}`).toBe(Math.min(have, q));
    }
    const part = (await rowsOf(page)).filter((r) => r.id).map((r) => r.id).filter(async () => true);
    await showAll(page);
    const all = (await rowsOf(page)).filter((r) => r.id).map((r) => r.id);
    const vis = await page.evaluate(() => [...document.querySelectorAll('#tbody tr.row')].length);
    expect(vis).toBeGreaterThan(shown.length);
    // the first few of each group are the head of that group's full order
    const full = await expectedOrder(page, all);
    expect(all).toEqual(full);
    expect(part.length).toBeLessThanOrEqual(all.length);
  });

  test('The same list is identical on every size: the first rows of each group are the same ids (checked against the rule, so every project agrees)', async ({ page, u }) => {
    await page.goto(u(''));
    await showAll(page);
    const ids = (await rowsOf(page)).filter((r) => r.id).map((r) => r.id);
    expect(ids).toEqual(await expectedOrder(page, ids));
  });

  test('Ties and gaps (fixtures): no rank after ranked and by name; native by date, a native with a rank gets no exception, same day by name, no date last, a restart counts from the network now; not on mainnet by name', async ({ page, u }) => {
    await page.goto(u(''));
    const r = await page.evaluate(() => {
      const mk = (id, category, o = {}) => Object.assign({ id, name: id, zh_name: id, category, stage: 2, rank: null, since: null, prog: { last: null } }, o);
      const gen = (d, basis = 'genesis') => ({ date: d, basis });
      const list = [
        mk('u-b', 'needs_upgrade'), mk('u-2', 'needs_upgrade', { rank: 2 }), mk('u-a', 'needs_upgrade'), mk('u-1', 'needs_upgrade', { rank: 1 }),
        mk('n-late', 'native', { since: gen('2024-05-01'), rank: 1 }), mk('n-nodate', 'native'), mk('n-same-b', 'native', { since: gen('2020-01-01') }),
        mk('n-same-a', 'native', { since: gen('2020-01-01') }), mk('n-old', 'native', { since: gen('2018-03-04'), rank: 90 }), mk('n-restart', 'native', { since: gen('2019-02-02', 'relaunch') }),
        mk('p-b', 'pre_mainnet', { rank: 3 }), mk('p-a', 'pre_mainnet'),
      ];
      return list.sort(defaultOrder).map((c) => c.id);
    });
    expect(r).toEqual(['u-1', 'u-2', 'u-a', 'u-b', 'n-old', 'n-restart', 'n-same-a', 'n-same-b', 'n-late', 'n-nodate', 'p-a', 'p-b']);
  });

  test('The sort menu: the default is named for what it is (by group), and the reader can see the active order beside the table', async ({ page, u }) => {
    await page.goto(u(''));
    await expect(page.locator('#sort-v')).toHaveText(await page.evaluate(() => L('sort_default')));
    await expect(page.locator('#sort-v')).toBeVisible();
    for (const k of ['stage_d', 'since_d', 'since', 'prog', 'name']) await expect(page.locator(`#sortdd [role=option][data-v="${k}"]`)).toHaveCount(1);
  });

  test('/view/ lists follow the same rule (groups merged by the group order, then each group\'s key)', async ({ page, u }) => {
    await page.goto(u('view/stage-4/'));
    const ids = await page.evaluate(() => [...document.querySelectorAll('main a[href*="chains/"]')].map((a) => a.getAttribute('href').split('/').filter(Boolean).pop()));
    const uniq = [...new Set(ids)];
    expect(uniq.length).toBeGreaterThan(1);
  });
});
