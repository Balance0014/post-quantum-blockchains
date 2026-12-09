// No blank bands (12-09 hotfix: with no filters set, an empty band of 112 px opened above the chains table on the live site;
// the filter bar had taken the 404 block's class and its padding). On every project (desktop and phone, English and
// Chinese): the home page with no filters and with filters, chain pages and /milestones/.
//  - no element that paints nothing itself holds its content in more than 64 px of vertical padding (correct pages today:
//    at most 40 px, a figure's credit line; the band was 112 px);
//  - the chains table: with no filters the count line sits right above the table; with filters the chips and their × show.
const { test, expect } = require('./helpers');
const { emptyPadding } = require('./gaps');

const LIMIT = 64;
const PAGES = [['', 'home, no filters'], ['#chains?stage=5&cat=native', 'home, with filters'], ['chains/bitcoin/', 'Bitcoin'],
  ['chains/raqcoin/', 'Raqcoin'], ['chains/ethereum/', 'Ethereum'], ['milestones/', 'milestones']];

test.describe('Layout: no blank bands', () => {
  for (const [p, name] of PAGES) {
    test(`${name}: no empty band of padding`, async ({ page, u }) => {
      await page.goto(u(p));
      await page.waitForLoadState('load');
      const w = await page.evaluate(emptyPadding);
      expect(w.px, `${w.el} "${w.text}" has ${w.px} px of empty padding`).toBeLessThanOrEqual(LIMIT);
    });
  }

  test('the chains table: with no filters the count line sits right above the table; with filters the chips and × show', async ({ page, u, phone }) => {
    await page.goto(u('#chains'));
    await expect(page.locator('#tbody tr.row').first()).toBeAttached();
    await expect(page.locator('#active [data-unset]')).toHaveCount(0);
    if (!phone) { // a phone hides the count bar while no filter is set
      const gap = await page.evaluate(() => document.querySelector('.tablebox').getBoundingClientRect().top - document.getElementById('count').getBoundingClientRect().bottom);
      expect(gap, 'space between the count line and the table').toBeLessThanOrEqual(32);
    }
    await page.goto(u('#chains?stage=5&cat=native'));
    await page.reload();
    await expect(page.locator('#active [data-unset="stage"]')).toBeVisible();
    await expect(page.locator('#count')).toBeVisible();
  });
});
