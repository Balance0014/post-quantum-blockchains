// 0.7.26 (独立验收 #1): a chart's own share address (charts/stages|years|algorithms/) opens the home page at that chart. On a phone
// the browser jumped while the sections below still had their estimated height, and /charts/years/ and /charts/algorithms/
// landed at the footer. After the page settles, the chart's heading must be on the screen, near its top.
const { test, expect } = require('./helpers');

const CHARTS = [['stages', 'fig-stages'], ['years', 'fig-years'], ['algorithms', 'fig-algo']];

test.describe('A chart share address opens at its chart', () => {
  for (const [slug, id] of CHARTS) {
    test(`charts/${slug}/ lands on #${id}`, async ({ page, u, phone }) => {
      test.skip(!phone, 'the phone case (the desktop is covered by the same check in share.spec.js)');
      await page.goto(u(`charts/${slug}/`));
      await expect(page).toHaveURL(new RegExp(`#${id}$`));
      await page.waitForTimeout(2000); /* the page settles: fonts, lazily drawn sections */
      const h = page.locator(`#${id}-h`);
      await expect(h).toBeInViewport();
      const top = await h.evaluate((e) => e.getBoundingClientRect().top);
      expect(top, 'the chart heading sits near the top of the screen').toBeLessThan(page.viewportSize().height / 3);
      // 0.7.27 (独立验收 0.7.26 #3): and wholly below the sticky header, not partly under it
      const under = await page.locator('header.top').evaluate((e) => e.getBoundingClientRect().bottom);
      expect(top, 'the chart heading is below the header').toBeGreaterThanOrEqual(under + 8);
    });
  }
});

// 0.7.26 (独立验收 #3): a link to one dot of the designers' size chart opens at that dot, its card open, the dot itself not covered
test('designers/#v?point=falcon512 opens at the chosen dot, uncovered, with its card', async ({ page, u }) => {
  await page.goto(u('designers/#v?point=falcon512'));
  await page.waitForTimeout(2000);
  await expect(page.locator('.sigsz-sheet:not([hidden])')).toBeVisible();
  const dot = page.locator('.sigsz-pt[data-id="falcon512"]');
  // (measured by its box: WebKit's toBeInViewport reads an SVG group as 0)
  const box = await dot.evaluate((g) => { const r = (g.querySelector('.sigsz-dot') || g).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight }; });
  expect(box.top >= 0 && box.bottom <= box.h, `the chosen dot is on screen (${JSON.stringify(box)})`).toBe(true);
  const hit = await dot.evaluate((g) => { const r = (g.querySelector('.sigsz-dot') || g).getBoundingClientRect(), c = document.querySelector('.sigsz-sheet:not([hidden])').getBoundingClientRect();
    return r.bottom <= c.top || r.top >= c.bottom || r.right <= c.left || r.left >= c.right; });
  expect(hit, 'the chosen dot is not under the card or the sheet').toBe(true);
});
