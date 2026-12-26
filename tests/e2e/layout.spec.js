// No blank bands, no blank screen above the footer, no text drawn over text (12-09 hotfix; the defects are described in
// gaps.js). On every project (desktop and phone, English and Chinese, three engines), on the home page with no filters
// and with filters, chain pages, /milestones/, the long text pages with a contents column, /changes/ and /attention/;
// and in the states a reader gets to: the list opened, sorted, searched to nothing, and the light theme.
// Limits, set from the correct pages of 12-09: empty padding at most 64 px (correct pages: 40 at most; the band was 112);
// empty space above the footer at most 120 px (correct pages: 75 at most; the blank screen was 760 to 1,170); no overlap.
const { test, expect } = require('./helpers');
const { layoutIssues } = require('./gaps');

const PAD = 64, TAIL = 120;
const PAGES = [['', 'home, no filters'], ['#chains?stage=5&cat=native', 'home, with filters'],
  ['#chains?cat=native', 'home, post-quantum native chains (long names that wrap on a phone)'],
  ['chains/bitcoin/', 'Bitcoin'], ['chains/raqcoin/', 'Raqcoin'], ['chains/ethereum/', 'Ethereum'], ['milestones/', 'milestones'],
  ['data/', 'data'], ['questions/', 'questions'], ['about/', 'about'], ['method/', 'method'], ['changes/', 'changes'], ['attention/', 'attention']];

test.describe('Layout: no blank bands, no blank screen, no text over text', () => {
  for (const [p, name] of PAGES) {
    test(name, async ({ page, u }) => {
      await page.goto(u(p));
      if (p.startsWith('#')) await page.reload(); // the filters are read from the address on load
      await page.waitForLoadState('load');
      const { pad, tail, overlaps } = await page.evaluate(layoutIssues);
      expect(pad.px, `${pad.el} "${pad.text}" has ${pad.px} px of empty padding`).toBeLessThanOrEqual(PAD);
      expect(tail.px, `${tail.px} px of empty page between "${tail.last}" and the footer`).toBeLessThanOrEqual(TAIL);
      expect(overlaps, 'text drawn over other text').toEqual([]);
    });
  }

  // 12-10: the same three measures in states a reader reaches by using the page, not only on first load: the whole list
  // opened ("Show all"), another sort order, the light theme (a reader's kept choice), a search that finds nothing.
  const STATES = [
    ['the home list opened with "Show all"', '#chains', async (page) => {
      const b = page.locator('#showall:not([hidden]) > button');
      await expect(b, 'the list has a "Show all" button').toHaveCount(1);
      await b.click();
      await expect(b).toHaveAttribute('aria-expanded', 'true');
    }],
    ['the home list sorted by lowest stage first', '#chains?sort=stage_a', null],
    ['the home list sorted by name', '#chains?sort=name', null],
    ['a search that finds no chain', '#chains?q=zzqqxxvv', async (page) => {
      await expect(page.locator('#tbody tr.none')).toHaveCount(1);
    }],
    ['home, light theme', '', null, 'light'], ['Bitcoin, light theme', 'chains/bitcoin/', null, 'light'],
    ['data, light theme', 'data/', null, 'light'], ['home with filters, light theme', '#chains?stage=5&cat=native', null, 'light'],
  ];
  for (const [name, p, act, theme] of STATES) {
    test(name, async ({ page, u }) => {
      if (theme) await page.addInitScript((t) => { try { localStorage.setItem('pq-theme', t); } catch (e) {} }, theme);
      await page.goto(u(p));
      if (p.startsWith('#')) await page.reload(); // the list state is read from the address on load
      await page.waitForLoadState('load');
      if (theme) await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      if (act) await act(page);
      const { pad, tail, overlaps } = await page.evaluate(layoutIssues);
      expect(pad.px, `${pad.el} "${pad.text}" has ${pad.px} px of empty padding`).toBeLessThanOrEqual(PAD);
      expect(tail.px, `${tail.px} px of empty page between "${tail.last}" and the footer`).toBeLessThanOrEqual(TAIL);
      expect(overlaps, 'text drawn over other text').toEqual([]);
    });
  }

  test('the chains table: with no filters the count line sits right above the table; with filters the chips and × show', async ({ page, u, phone }) => {
    await page.goto(u('#chains'));
    await expect(page.locator('#tbody tr.row').first()).toBeAttached();
    await expect(page.locator('#active [data-unset]')).toHaveCount(0);
    // 0.7.14 (A4): the count sits beside the heading, and no empty count bar is left above the table
    await expect(page.locator('.sec-h #count, .h2row #count')).toHaveCount(1);
    await expect(page.locator('.list-h #count')).toHaveCount(0);
    const bar = await page.evaluate(() => { const l = document.querySelector('.list-h'); return l ? l.getBoundingClientRect().height : 0; });
    expect(bar, 'no blank bar between the filters and the table').toBeLessThanOrEqual(1);
    await page.goto(u('#chains?stage=5&cat=native'));
    await page.reload();
    await expect(page.locator('#active [data-unset="stage"]')).toBeVisible();
    await expect(page.locator('#count')).toBeVisible();
  });

  test('a page with contents: the rail spans exactly the blocks beside it', async ({ page, u }) => {
    for (const p of ['data/', 'about/', 'chains/bitcoin/']) {
      await page.goto(u(p));
      const n = await page.evaluate(() => { const t = document.querySelector('nav.toc'); return [t.parentElement.children.length - 1, t.style.getPropertyValue('--toc-rows')]; });
      expect(Number(n[1]), `${p}: the --toc-rows the page carries`).toBe(n[0]);
    }
  });

  test('the files on the data page: a longer description does not pull the text of the cards beside it apart', async ({ page, u }) => {
    await page.goto(u('data/'));
    await page.locator('#reference').evaluate((d) => { d.open = true; });
    const gaps = await page.locator('.file').evaluateAll((els) => els.map((e) => { const [n, s] = [...e.children].map((x) => x.getBoundingClientRect()); return s.top - n.bottom; }));
    expect(gaps.length).toBeGreaterThan(4);
    expect(Math.max(...gaps) - Math.min(...gaps), 'the same space between name and description on every card').toBeLessThanOrEqual(1);
  });
});

// 0.7.31: the steps of a chain page's first card stand on one grid on every coin's page: circles in one column on one line, texts from one left
// edge, nothing off the card, a phone puts the text under the step's name. (The three cells this replaced had the tags of the Aere Network page
// in a tall column, 老板 12-23.)
test('chain page, first card: the steps stand on one grid', async ({ page, u, phone }) => {
  const at = {};
  for (const id of ['aere-network', 'algorand', 'raqcoin', 'solana', 'bitcoin', 'beldex', 'ethereum']) for (const w of phone ? [360, 390] : [1240, 760]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(u(`chains/${id}/`));
    await page.addStyleTag({ content: '.wy-a::after{display:none!important}' }); // a link's finger area may reach past its line: nothing that is seen
    const r = await page.locator('.answer').evaluate((card) => {
      const box = card.getBoundingClientRect(), R = (e) => e.getBoundingClientRect();
      const li = [...card.querySelectorAll('.wy-s')].map((x) => { const n = R(x.querySelector('.no')), nm = R(x.querySelector('.nm')), b = R(x.querySelector('.wy-b')); return { no: Math.round(n.left - box.left), size: [Math.round(n.width), Math.round(n.height)], nm: Math.round(nm.left - box.left), b: Math.round(b.left - box.left), under: b.top >= nm.bottom - 1, end: b.right, inner: x.querySelector('.wy-b').scrollWidth - x.querySelector('.wy-b').clientWidth }; });
      return { li, right: box.right, rows: [...card.querySelectorAll('.hs-b')].map((x) => Math.round(R(x).left - box.left)) };
    });
    const where = `${id} at ${w}px`;
    expect(new Set(r.li.map((x) => `${x.no}|${x.nm}|${x.b}|${x.size}|${x.under}`)).size, `${where}: every row on the same grid`).toBe(1);
    expect(r.li[0].size, where).toEqual([28, 28]);
    expect(r.li[0].under, `${where}: the text under the name on a phone, beside it on a desktop`).toBe(!!phone);
    for (const x of r.li) { expect(x.end, where).toBeLessThanOrEqual(r.right); expect(x.inner, `${where}: nothing cut`).toBeLessThanOrEqual(0); }
    if (w === 1240) expect(new Set([r.li[0].b, ...r.rows]).size, `${where}: the rows below start on the same edge`).toBe(1);
    (at[w] = at[w] || new Set()).add(`${r.li[0].no}|${r.li[0].nm}|${r.li[0].b}`);
  }
  for (const [w, s] of Object.entries(at)) expect(s.size, `the same grid on every coin's page at ${w}px`).toBe(1);
});
