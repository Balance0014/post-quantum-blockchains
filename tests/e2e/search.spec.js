// The search acceptance list (改单 0.7.4 搜索, tests/fixtures/search-cases.json) in every box a reader can type a chain
// name into: the home "Check a coin" box, the table filter and the 404 page, in English and Chinese, on a 375 px phone
// and a desktop. tests/test_search.py runs the same list on the matcher itself; this checks each box uses it.
// Runs in Chromium only (the four Chromium projects): the matcher is plain script and the boxes are the same in every engine.
const { test, expect } = require('./helpers');
const CASES = require('../fixtures/search-cases.json').cases;

const forLang = (lang) => CASES.filter((k) => !k.lang || k.lang === lang);
const label = (k) => `"${k.q}"`;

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
      if (!k.go && !k.none && ids.length && !(await list.locator('li.cl-dym').isVisible())) bad.push(`${label(k)}: no "Did you mean" after Enter`);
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
      if (!k.go && !k.none && !(await page.locator('#tbody tr.dymrow .dym').isVisible())) bad.push(`${label(k)}: no "Did you mean" above the table after Enter`);
      if (k.none && lang === 'zh' && !(await page.locator('#tbody .empty a[href*="new-project-zh.yml"]').count())) bad.push(`${label(k)}: the listing request is not the Chinese form`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  test('404 page search: Enter opens the same chain as the home box, and nothing found says so', async ({ page, u, lang }) => {
    test.setTimeout(240_000);
    const opened = await catchOpens(page);
    const bad = [];
    for (const k of forLang(lang).filter((x) => x.go || x.none)) {
      opened.length = 0;
      await page.goto(u('no-such-page-xyz/'));
      const f = page.locator('.nf-l:visible .nf-q');
      await f.locator('input').fill(k.q);
      await f.locator('input').press('Enter');
      await page.waitForTimeout(k.go ? 250 : 60);
      if (k.go && !opened.includes(k.go)) bad.push(`${label(k)}: Enter opened ${opened[0] || 'nothing'}, expected ${k.go}`);
      if (k.none && !(await page.locator('.nf-l:visible .nf-r b').isVisible())) bad.push(`${label(k)}: no "not found"`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
