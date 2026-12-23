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

  test('a long text page: the contents column spans exactly the blocks beside it', async ({ page, u }) => {
    await page.goto(u('data/'));
    const n = await page.evaluate(() => { const t = document.querySelector('nav.toc:not(.dtoc)'); return [t.parentElement.children.length - 1, t.style.getPropertyValue('--toc-rows')]; });
    expect(Number(n[1]), 'the --toc-rows the page carries').toBe(n[0]);
  });

  test('the files on the data page: a longer description does not pull the text of the cards beside it apart', async ({ page, u }) => {
    await page.goto(u('data/'));
    await page.locator('#reference').evaluate((d) => { d.open = true; });
    const gaps = await page.locator('.file').evaluateAll((els) => els.map((e) => { const [n, s] = [...e.children].map((x) => x.getBoundingClientRect()); return s.top - n.bottom; }));
    expect(gaps.length).toBeGreaterThan(4);
    expect(Math.max(...gaps) - Math.min(...gaps), 'the same space between name and description on every card').toBeLessThanOrEqual(1);
  });
});

// 0.7.31 (老板 12-23, the Aere Network page): with two or three schemes the tags stood in a tall column and the other values floated in the middle
// of an empty area. Every value of the first card's row starts right under its label, the values of one line at one height, and the tags stand side
// by side, wrapping only when the next one has no room.
test('chain page, first card: each value starts under its label and the tags stand side by side', async ({ page, u, phone }) => {
  const one = require('../../data/chains.json').chains.filter(require('./listing-rule').isListed).find((c) => !c.algo_chips.length || c.algo_chips.join() === 'none');
  for (const id of ['aere-network', 'algorand', 'raqcoin', 'solana', ...(one ? [one.id] : [])]) for (const w of phone ? [360, 390] : [1240, 760]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto(u(`chains/${id}/`));
    const r = await page.locator('.answer .facts').evaluate((dl) => {
      const box = dl.getBoundingClientRect(), chips = [...dl.querySelectorAll('.chip.ss')].map((e) => e.getBoundingClientRect());
      const cells = [...dl.children].map((d) => { const dt = d.querySelector('dt').getBoundingClientRect(), first = [], rg = document.createRange(), tw = document.createTreeWalker(d.querySelector('dd'), NodeFilter.SHOW_TEXT);
        while (tw.nextNode()) { rg.selectNodeContents(tw.currentNode); first.push(...[...rg.getClientRects()].filter((x) => x.width > 1 && x.height > 8)); } return { top: Math.round(dt.top), right: dt.left, gap: Math.min(...first.map((x) => x.top)) - dt.bottom, end: d.getBoundingClientRect().right }; });
      return { cells, over: cells.some((c) => c.end > box.right + 1), early: chips.filter((c, i) => i && c.top > chips[i - 1].top + 4 && chips[i - 1].right + 6 + c.width <= dl.children[0].getBoundingClientRect().right).length };
    });
    const at = `${id} at ${w}px`;
    for (const c of r.cells) { expect(c.gap, `${at}: the value is right under its label`).toBeGreaterThanOrEqual(0); expect(c.gap, `${at}: the value is right under its label`).toBeLessThan(9); }
    if (!phone) expect(new Set(r.cells.map((c) => c.top)).size, `${at}: one row`).toBe(1);
    expect(r.early, `${at}: a tag wrapped although it had room`).toBe(0);
    expect(r.over, at).toBe(false);
  }
});
