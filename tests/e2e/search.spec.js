// The search acceptance list (改单 0.7.4 搜索, tests/fixtures/search-cases.json) in every box a reader can type a chain
// name into: the home "Check a coin" box, the table filter, the 404 page, compare and the image maker, in English and Chinese,
// on a 375 px phone and a desktop. tests/test_search.py runs the same list on the matcher itself; this checks each box uses it.
// The list runs in Chromium only (the four Chromium projects): the matcher is plain script and the boxes are the same in every
// engine. What the boxes say for a token, and for a chain the filters hide, runs in all.
const { test, expect } = require('./helpers');
const CASES = require('../fixtures/search-cases.json').cases;

const forLang = (lang) => CASES.filter((k) => !k.lang || k.lang === lang);
const label = (k) => `"${k.q}"`;
const isToken = (lang) => (lang === 'zh' ? '是代币，不是链' : 'is a token, not a chain');

// a chain page the box opens is recorded and not loaded, so the list stays on one page
async function catchOpens(page) {
  const opened = [];
  await page.route(/\/chains\/[^/]+\/(index\.html)?$/, (r) => {
    if (r.request().isNavigationRequest()) { opened.push(r.request().url().match(/\/chains\/([^/]+)\//)[1]); return r.fulfill({ status: 204, body: '' }); }
    return r.continue();
  });
  return opened;
}

test.describe('Search: the acceptance list in every box', () => {
  test.beforeEach(async ({ browserName, page, phone }) => {
    test.skip(browserName !== 'chromium', 'the matcher is plain script; Chromium covers it');
    if (phone) await page.setViewportSize({ width: 375, height: 760 });
  });

  test('Home "Check a coin": Enter opens only the chain the list names; otherwise "Did you mean" or "not found"', async ({ page, u, lang }) => {
    test.setTimeout(240_000);
    const opened = await catchOpens(page);
    await page.goto(u(''));
    const inp = page.locator('#check-q'), list = page.locator('#check-l');
    const bad = [];
    for (const k of forLang(lang)) {
      opened.length = 0;
      await page.locator('#check-x').evaluate((e) => { e.hidden = true; e.textContent = ''; });
      await inp.fill('');
      await inp.fill(k.q);
      const ids = await list.locator('[role=option][data-id]').evaluateAll((els) => els.map((e) => e.dataset.id));
      await inp.press('Enter');
      await page.waitForTimeout(k.go ? 250 : 60);
      if (k.go && !opened.includes(k.go)) bad.push(`${label(k)}: Enter opened ${opened[0] || 'nothing'}, expected ${k.go}`);
      if (!k.go && opened.length) bad.push(`${label(k)}: Enter opened ${opened[0]}, expected none`);
      if (k.first && ids[0] !== k.first) bad.push(`${label(k)}: first row ${ids[0]}, expected ${k.first}`);
      for (const i of k.has || []) if (!ids.includes(i) && !(await list.locator('li[data-all]').count())) bad.push(`${label(k)}: ${i} not listed`);
      for (const i of k.absent || []) if (ids.includes(i)) bad.push(`${label(k)}: ${i} listed`);
      if (k.token) { const t = await page.locator('#check-x:not([hidden]), #check-l:not([hidden])').allInnerTexts(); if (!t.join().includes(isToken(lang)) || !t.join().includes(k.token)) bad.push(`${label(k)}: not said to be the token ${k.token}`); }
      if (!k.go && !k.none && !k.token && ids.length && !(await list.locator('li.cl-dym').isVisible())) bad.push(`${label(k)}: no "Did you mean" after Enter`);
      if (k.none) {
        const x = page.locator('#check-x');
        if (!(await x.isVisible()) || !(await x.locator('a[href*="new-project"]').count())) bad.push(`${label(k)}: no "not found" with the listing request`);
        else if (lang === 'zh' && !(await x.locator('a[href*="new-project-zh.yml"]').count())) bad.push(`${label(k)}: the listing request is not the Chinese form`);
      }
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  test('Table filter: the first row left is the chain the home box opens, and Enter opens the same', async ({ page, u, lang }) => {
    test.setTimeout(240_000);
    const opened = await catchOpens(page);
    await page.goto(u('') + '#chains');
    const q = page.locator('#q');
    const bad = [];
    // a project pending listing is never a table row: a search only it answers says so in the table's empty state and links to its page
    const watch = await page.evaluate(() => (window.PQ.watch || []).map((w) => w.id));
    for (const k of forLang(lang)) {
      opened.length = 0;
      await q.fill(k.q);
      const ids = await page.locator('#tbody tr.row').evaluateAll((els) => els.map((e) => e.dataset.id));
      const want = k.go || k.first;
      if (want && watch.includes(want)) {
        if (ids.includes(want)) bad.push(`${label(k)}: ${want} is pending listing and must not be a table row`);
        if (!ids.length && !(await page.locator(`#tbody .empty a[href*="chains/${want}/"]`).count())) bad.push(`${label(k)}: the empty table does not link to ${want}, which is pending listing`);
      } else if (want && ids[0] !== want) bad.push(`${label(k)}: first row ${ids[0]}, expected ${want}`);
      for (const i of k.has || []) if (!watch.includes(i) && !ids.includes(i)) bad.push(`${label(k)}: ${i} not in the table`);
      if (k.none && ids.length) bad.push(`${label(k)}: expected no rows, got ${ids.slice(0, 3)}`);
      await q.press('Enter');
      await page.waitForTimeout(k.go ? 250 : 60);
      if (k.go && !opened.includes(k.go)) bad.push(`${label(k)}: Enter opened ${opened[0] || 'nothing'}, expected ${k.go}`);
      if (!k.go && opened.length) bad.push(`${label(k)}: Enter opened ${opened[0]}, expected none`);
      if (k.token) { const t = (await page.locator('#tbody .dymrow, #tbody .none').allInnerTexts()).join(); if (!t.includes(isToken(lang)) || !t.includes(k.token)) bad.push(`${label(k)}: the table does not say it is the token ${k.token}`); }
      for (const i of k.absent || []) if (ids.includes(i)) bad.push(`${label(k)}: ${i} in the table`);
      if (!k.go && !k.none && !k.token && !(await page.locator('#tbody tr.dymrow .dym').isVisible())) bad.push(`${label(k)}: no "Did you mean" above the table after Enter`);
      if (k.none && lang === 'zh' && !(await page.locator('#tbody .empty a[href*="new-project-zh.yml"]').count())) bad.push(`${label(k)}: the listing request is not the Chinese form`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  test('404 page search: Enter opens the same chain as the home box, and nothing found says so', async ({ page, u, lang }) => {
    test.setTimeout(240_000);
    const opened = await catchOpens(page);
    const bad = [];
    for (const k of forLang(lang).filter((x) => x.go || x.none || x.token)) {
      opened.length = 0;
      await page.goto(u('no-such-page-xyz/'));
      const f = page.locator('.nf-l:visible .nf-q');
      await f.locator('input').fill(k.q);
      await f.locator('input').press('Enter');
      await page.waitForTimeout(k.go ? 250 : 60);
      if (k.go && !opened.includes(k.go)) bad.push(`${label(k)}: Enter opened ${opened[0] || 'nothing'}, expected ${k.go}`);
      if (k.none && !(await page.locator('.nf-l:visible .nf-r b').isVisible())) bad.push(`${label(k)}: no "not found"`);
      if (k.token && !k.go && !(await page.locator('.nf-l:visible .nf-r').innerText()).includes(isToken(lang))) bad.push(`${label(k)}: not said to be a token`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

test.describe('Search: no wrong door where a chain is picked, and nothing hidden is called missing', () => {
  // compare and the image maker add the chain Enter names: the same one, or none and the reason
  for (const [path, box, say] of [['compare/?c=ritual,kusama', '#cmp-q', '#cmp-full'], ['make/?k=compare&s=pick&c=ritual,kusama', '#mk-q', '#mk-q-n']]) for (let part = 0; part < 4; part++) {
    test(`${path.split('?')[0]}: Enter adds the chain the list names, or none and says why (part ${part + 1} of 4)`, async ({ page, u, lang }) => {
      test.setTimeout(240_000);
      const bad = [], picked = () => page.evaluate(() => (new URL(location.href).searchParams.get('c') || '').split(',').map((x) => (typeof mkShort === 'object' ? mkShort.id(x) : x)).filter(Boolean));
      const open = async () => { await page.goto(u(path)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready'); };
      await open();
      const was = await picked(), here = await page.evaluate(() => D.chains.filter(listed).map((c) => c.id));
      for (const k of forLang(lang).filter((x, i) => i % 4 === part)) { // in parts (12-26): 3.5 minutes in one test on the Firefox runner
        if (k.go && !here.includes(k.go)) continue; // pending listing: not to be picked here
        await page.locator(box).fill(k.q);
        const names = await page.evaluate((q) => find(q).hits.some((h) => h.tier < 4), k.q); // a start of a name: the reader sees the first option marked, and Enter takes it
        if (!k.go && !k.token && names) { await page.locator(box).fill(''); continue; }
        await page.locator(box).press('Enter');
        if (k.go) { await expect.poll(picked, `${label(k)} adds ${k.go}`).toContain(k.go); expect((await picked()).length, label(k)).toBe(3); await open(); continue; }
        const t = await page.locator(say).innerText().catch(() => '');
        if ((await picked()).join() !== was.join()) { bad.push(`${label(k)}: added ${await picked()}`); await open(); continue; }
        if (!t || (k.token && (!t.includes(isToken(lang)) || !t.includes(k.token)))) bad.push(`${label(k)}: says "${t}"`);
      }
      expect(bad, bad.join('\n')).toEqual([]);
    });
  }

  // a chain picker with a search box of its own (posts, the badge's chain list): a token is said to be one and Enter takes nothing
  for (const [path, open, inp] of [['x/', '#pk-xc-b', '.fpick[data-pk="xc"] .pk-s'], ['data/', '.dd-btn >> nth=0', '.dd-q']]) test(`${path}: the chain list says a token is a token`, async ({ page, u, lang, phone }) => {
    await page.goto(u(path));
    if (!(await page.locator(open).first().isVisible())) await page.locator('#fopen').click(); // on a phone the filters are behind one button
    await page.locator(open).first().click();
    const q = page.locator(inp).first(), none = page.locator('.pk-none:visible, .dd-none:visible');
    for (const w of ['泰达币', 'tether', 'wbtc']) {
      await q.fill(w);
      await expect(none, w).toContainText(isToken(lang));
      await expect(page.locator('.pk-o [role=option].act:visible, .dd-list [role=option].act:visible'), `${w}: nothing is marked for Enter`).toHaveCount(0);
    }
    await q.fill('比特幣');
    await expect(page.locator('.pk-o [role=option]:visible, .dd-list [role=option]:visible').first()).toContainText(/Bitcoin|比特币/);
  });

  // 0.7.41: with a stage picked, "bitcoin" said the table has no such chain (Quantum Bitcoin, pending listing, answered for it)
  test('Every chain of the table that a filter hides is said to be in the table, by every name it has', async ({ page, u }) => {
    await page.goto(u(''));
    const bad = await page.evaluate(() => {
      const out = [], q = document.getElementById('q'), own = {}, K = (c) => [c.name, c.zh_name, c.ticker, ...(c.aliases || [])].filter(Boolean);
      D.chains.concat(D.watch || []).forEach((c) => K(c).forEach((k) => { (own[norm(k)] = own[norm(k)] || new Set()).add(c.id); }));
      D.chains.forEach((c) => K(c).forEach((k) => {
        Object.assign(state, DEFAULT, { stage: c.stage ? 0 : 5, q: k }); q.value = k; renderTable(false);
        const e = document.querySelector('#tbody .empty'), a = e && [...e.querySelectorAll('.hid a')].map((x) => x.pathname.split('/').slice(-2)[0]);
        if (document.querySelectorAll('#tbody tr.row').length) return; /* another chain of the name is at that stage */
        if (!e || !e.textContent.includes(L('nf_hid')(a.length)) || (own[norm(k)].size === 1 && a[0] !== c.id)) out.push(`${k} (${c.id}): ${e ? e.textContent.slice(0, 80) : 'no answer'}`);
      }));
      Object.assign(state, DEFAULT); renderTable(false);
      return out;
    });
    expect(bad, `${bad.length} names\n${bad.slice(0, 40).join('\n')}`).toEqual([]);
  });
});
