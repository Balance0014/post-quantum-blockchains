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

// 0.7.61: "Show all days" was pressed, the rows opened under the resting mouse, and Bitcoin's card came up over them
test('A card opens for a mouse that moves, not for a page that moves under it', async ({ page, u, phone }) => {
  test.skip(phone, 'no card on a touch screen');
  await page.goto(u('milestones/'));
  await page.waitForTimeout(900);
  const link = page.locator('main#main a[href*="chains/"]:visible').first(), pop = page.locator('#pop');
  await page.mouse.move(640, 500); await page.mouse.move(640, 520);
  // the page is what moves: a link to a chain comes to lie under the pointer
  await page.evaluate(() => { const a = document.createElement('div'); a.id = 'under'; a.style.cssText = 'position:fixed;left:600px;top:500px;width:90px;height:40px;z-index:9';
    const l = document.createElement('a'); l.href = document.querySelector('main#main a[href*="chains/bitcoin/"]').getAttribute('href'); l.textContent = 'Bitcoin'; l.style.cssText = 'position:absolute;inset:0;display:block'; a.append(l); document.getElementById('main').append(a); });
  await page.waitForTimeout(900);
  await expect(pop, 'the mouse has not moved').toBeHidden();
  await page.mouse.move(646, 524);
  await expect(pop, 'the mouse has moved').toBeVisible({ timeout: 4000 });
  expect(await link.count()).toBe(1);
});
