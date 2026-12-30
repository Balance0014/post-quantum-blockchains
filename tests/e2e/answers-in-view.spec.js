// 0.7.60 (30 December 2026): two presses changed something, and all of it was off the screen. buttons-answer.spec.js counted any change; these look at where it is.
const { test, expect } = require('./helpers');

test('Official deadlines: what a date says opens on the screen, under its row, and the date stays put', async ({ page, u }) => {
  await page.goto(u('official/'));
  await page.waitForTimeout(1700);
  const dates = page.locator('.ld-grid .ld-n'), n = await dates.count();
  test.skip(!(await dates.first().isVisible()), 'on a phone each date is a line of a list');
  expect(n).toBeGreaterThan(10);
  for (let i = 0; i < n; i++) {
    const d = dates.nth(i);
    await d.evaluate((x) => window.scrollBy({ top: x.getBoundingClientRect().top - innerHeight * 0.55, behavior: 'instant' }));
    const name = await d.getAttribute('aria-label');
    await d.click();
    const r = await d.evaluate((x) => { const p = document.getElementById('ld-panel'), q = p.getBoundingClientRect(), h = document.querySelector('header.top').getBoundingClientRect().bottom, b = x.getBoundingClientRect();
      return { below: x.closest('.ld-row').nextElementSibling === p, top: q.top, first: p.querySelector('.of-pt').getBoundingClientRect().bottom, v: innerHeight, seen: b.top >= h - 1 && b.bottom <= innerHeight }; });
    expect(r.below, `${name}: under its own row`).toBe(true);
    expect(r.seen, `${name}: the date pressed is still on the screen`).toBe(true);
    expect(r.first, `${name}: what it says is on the screen`).toBeLessThanOrEqual(r.v);
  }
});

test('Size chart: mainnet or all is pressed and the chart that changes is on the screen', async ({ page, u }) => {
  await page.goto(u('designers/'));
  await page.waitForTimeout(1700);
  const b = page.locator('[data-sigszm="all"]');
  await b.evaluate((x) => window.scrollBy({ top: x.getBoundingClientRect().top - innerHeight * 0.4, behavior: 'instant' }));
  const dots = () => page.evaluate(() => { const h = document.querySelector('header.top').getBoundingClientRect().bottom;
    return [...document.querySelectorAll('#sigsz-plot .sigsz-pt')].map((e) => [e.textContent.trim(), e.getBoundingClientRect()]).filter(([, r]) => r.top > h && r.bottom < innerHeight).map(([t]) => t).join('|'); });
  const before = await dots();
  await b.click();
  await page.waitForTimeout(400);
  const after = await dots();
  expect(after.split('|').length, 'points of the chart on the screen').toBeGreaterThan(5);
  expect(after).not.toBe(before);
});
