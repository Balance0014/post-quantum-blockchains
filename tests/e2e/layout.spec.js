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

  test('the home "Updates" lines are never cut inside brackets', async ({ page, u }) => {
    await page.goto(u(''));
    const lines = await page.locator('.lp-strip .lps-t').allTextContents();
    expect(lines.length).toBeGreaterThan(0);
    for (const t of lines) {
      expect((t.match(/[(（]/g) || []).length, `"${t}"`).toBe((t.match(/[)）]/g) || []).length);
    }
  });

  test('a long text page: the contents column spans exactly the blocks beside it', async ({ page, u }) => {
    await page.goto(u('data/'));
    const n = await page.evaluate(() => { const t = document.querySelector('nav.toc:not(.dtoc)'); return [t.parentElement.children.length - 1, t.style.getPropertyValue('--toc-rows')]; });
    expect(Number(n[1]), 'the --toc-rows the page carries').toBe(n[0]);
  });
});
