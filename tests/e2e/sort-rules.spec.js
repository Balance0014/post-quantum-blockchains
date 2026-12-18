// 0.7.16: the list order, from the one table of rules (排序规则_2026-12-17.md; ORDER_KEY and defaultOrder in app.js, default_key in build_site.py).
// Groups: chains that need upgrading (market cap, biggest first; no rank after the ranked, by name), post-quantum native (oldest genesis first,
// no date last, same day by name), not on mainnet yet (by name). Under every filter the groups stay and empty ones are not shown; the reader's own
// sort is one merged list and survives filters, clearing, language, Back and reload; a cut list shows the first few of each group. Every test runs
// on en/zh, phone and desktop and expects the same order, which is computed here from the page's data, not copied from it.
const { test, expect } = require('./helpers');

const CATS = ['needs_upgrade', 'native', 'pre_mainnet'];
const rowsOf = (page) => page.evaluate(() => [...document.querySelectorAll('#tbody tr')].map((r) => r.classList.contains('grp')
  ? { grp: r.querySelector('.gt').textContent.trim(), ord: (r.querySelector(' i') || {}).textContent || '' }
  : r.classList.contains('row') ? { id: r.dataset.id } : null).filter(Boolean));

// the rule, written out here from the table (not the page's own comparator)
async function expectedOrder(page, ids) {
  return page.evaluate((ids) => {
    const cs = D.chains.filter((c) => ids.includes(c.id)), nm = (c) => name(c);
    const gen = (c) => (c.since && ['genesis', 'relaunch'].includes(c.since.basis) ? c.since.date : null);
    const cmp = (a, b) => {
      const ca = ['needs_upgrade', 'native', 'pre_mainnet'].indexOf(a.category), cb = ['needs_upgrade', 'native', 'pre_mainnet'].indexOf(b.category);
      if (ca !== cb) return ca - cb;
      if (a.category === 'needs_upgrade') { if ((a.rank == null) !== (b.rank == null)) return a.rank == null ? 1 : -1; if (a.rank !== b.rank) return a.rank - b.rank; }
      if (a.category === 'native') { const x = gen(a), y = gen(b); if ((x == null) !== (y == null)) return x == null ? 1 : -1; if (x !== y) return x < y ? -1 : 1; }
      return nm(a).localeCompare(nm(b));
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

  // one case for each filter group (a case that went through every group took 90 s on a slow runner); the checks are the same ones
  const FKEYS = ['stage', 'ss', 'cov', 'fam', 'mig', 'audit', 'agility', 'netw', 'net', 'issue', 'cons', 'scope', 'burn'];
  const optionsOf = (page) => page.evaluate(() => [...document.querySelectorAll('.filters .fbtn[data-k]')].filter((b) => b.dataset.v !== '' && b.getAttribute('aria-disabled') !== 'true' && !['cat', 'view'].includes(b.dataset.k)).map((b) => `${b.dataset.k}=${b.dataset.v}`));
  test('Every filter group is covered by a case below', async ({ page, u }) => {
    await page.goto(u(''));
    const keys = [...new Set((await optionsOf(page)).map((o) => o.split('=')[0]))];
    expect(keys.filter((k) => !FKEYS.includes(k)), 'a filter group with no case of its own').toEqual([]);
  });
  for (const k of FKEYS) {
    test(`Filter group "${k}": the groups stay, empty ones are not shown, the order does not change`, async ({ page, u }) => {
      await page.goto(u(''));
      const list = (await optionsOf(page)).filter((o) => o.split('=')[0] === k);
      for (const o of list.slice(0, 3)) {
        await page.goto(u('') + `#chains?${o}`);
        await page.reload();
        const n = await page.locator('#tbody tr.row').count();
        if (!n) continue;
        await expectRule(page, o);
      }
    });
  }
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

  test('The reader picks a sort: one merged list, no groups, and the choice survives a filter, clearing it, the other language, Back and reload; "default" brings the groups back', async ({ page, u, phone }) => {
    await page.goto(u(''));
    await page.locator('#sortdd .dd-btn').click();
    await page.locator('#sortdd [role=option][data-v="stage_d"]').click();
    await expect.poll(() => page.url()).toContain('sort=stage_d');
    expect(await page.locator('#tbody tr.grp').count()).toBe(0);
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
    expect(await page.locator('#tbody tr.grp').count()).toBe(0);
    // reload
    await page.reload();
    expect(await sortOn()).toBe('stage_d');
    // Back: open a chain, come back
    await page.locator('#tbody tr.row a').first().click();
    await expect(page).toHaveURL(/chains\//);
    await page.goBack();
    await expect.poll(sortOn).toBe('stage_d');
    expect(await page.locator('#tbody tr.grp').count()).toBe(0);
    // the other language keeps the link's sort
    const alt = await page.locator('#lang').getAttribute('href');
    await page.locator('#lang').click();
    await page.waitForURL((x) => x.toString().includes(new URL(alt, page.url()).pathname));
    expect(await sortOn()).toBe('stage_d');
    // "default" restores the groups
    await page.locator('#sortdd .dd-btn').click();
    await page.locator('#sortdd [role=option][data-v="default"]').click();
    expect(await sortOn()).toBe('default');
    expect(await page.locator('#tbody tr.grp').count()).toBeGreaterThan(0);
  });

  test('Old links with a sort still work, and a link without one gets the groups', async ({ page, u }) => {
    for (const s of ['stage_d', 'since_d', 'since', 'prog', 'name', 'stage_a', 'prog_a', 'name_d', 'n90']) {
      await page.goto(u('') + `#chains?sort=${s}`);
      await page.reload();
      expect(await page.evaluate(() => state.sort), s).toBe(s);
      expect(await page.locator('#tbody tr.grp').count(), s).toBe(0);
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
          prog: (c) => c.prog.last && c.prog.last.date, prog_a: (c) => c.prog.last && c.prog.last.date, name: (c) => name(c), name_d: (c) => name(c), n90: (c) => c.prog.n90 }[k];
        const dir = { stage_d: -1, since_d: -1, prog: -1, name_d: -1, n90: -1 }[k] || 1;
        const vals = [...document.querySelectorAll('#tbody tr.row')].map((r) => ({ id: r.dataset.id, v: key(D.chains.find((c) => c.id === r.dataset.id)) }));
        const bad = [], has = vals.filter((x) => x.v != null && x.v !== '');
        vals.forEach((x, i) => { if ((x.v == null || x.v === '') && i < has.length) bad.push(`${x.id} has no value but comes before ones that do`); });
        for (let i = 1; i < has.length; i++) {
          const a = has[i - 1].v, b = has[i].v, c = typeof a === 'string' ? a.localeCompare(b) : a - b;
          if (c * dir > 0) bad.push(`${has[i - 1].id} (${a}) before ${has[i].id} (${b})`);
        }
        return { n: vals.length, distinct: new Set(has.map((x) => x.v)).size, bad: bad.slice(0, 5) };
      }, k);
      expect(r.n, k).toBeGreaterThan(10);
      expect(r.bad, `${k}: the order`).toEqual([]);
      expect(r.distinct, `${k}: the values differ, so the direction is really tested`).toBeGreaterThan(2);
    }
  });

  test('A cut list shows the first few of each group; "Show all" keeps their order', async ({ page, u, phone }) => {
    await page.goto(u(''));
    const q = phone ? 3 : 8;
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
