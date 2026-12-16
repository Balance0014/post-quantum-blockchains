// /changes/ (Latest milestones): the milestones come first and show the newest 15 rows, the rest behind "Show all" with every row
// still in the page; the ready-made images are folded below them. On a phone the page is a few screens, not twenty-five.
const { test, expect } = require('./helpers');

test.describe('/changes/: milestones first, the rest folded', () => {
  test('order, newest rows, show all, folded images, every row in the HTML', async ({ page, u, phone, request }) => {
    const html = await (await request.get(`http://127.0.0.1:${process.env.E2E_PORT || 8090}/post-quantum-blockchains/${u('changes/')}`)).text();
    await page.goto(u('changes/'));
    const rows = page.locator('.lp-tab tbody tr');
    const total = await rows.count();
    expect(total).toBeGreaterThan(15);
    expect((html.match(/class="lp-i/g) || []).length, 'every row is in the HTML the server sends').toBe(total);
    // the order: milestones, then the folded images, then the corrections
    const pos = await page.evaluate(() => ['.lp-tab', 'details.fl-fold', 'details.cr-all'].map((s) => { const e = document.querySelector(s); return e ? [...document.querySelectorAll('*')].indexOf(e) : -1; }));
    expect(pos[0]).toBeGreaterThan(-1); expect(pos[1]).toBeGreaterThan(pos[0]);
    await expect(page.locator('details.fl-fold')).not.toHaveAttribute('open', '');
    await expect(page.locator('details.fl-fold > summary')).toBeVisible();
    // the newest 15 show; the date column runs newest first
    await expect(page.locator('.lp-tab tbody tr:visible')).toHaveCount(15);
    const dates = await page.locator('.lp-tab tbody tr:visible').evaluateAll((r) => r.map((x) => x.dataset.d));
    expect([...dates].sort().reverse()).toEqual(dates);
    const more = page.locator('button[data-lp]');
    await expect(more).toBeVisible();
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    if (phone) expect((await more.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
    await more.click();
    await expect(page.locator('.lp-tab tbody tr:visible')).toHaveCount(total);
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await more.click();
    await expect(page.locator('.lp-tab tbody tr:visible')).toHaveCount(15);
    // opening the images shows the same rows as before, with their downloads
    await page.locator('details.fl-fold > summary').click();
    await expect(page.locator('.card.flash a.fl-dl').first()).toBeVisible();
  });

  test('on a phone the first screens are the newest entries: the page is far shorter than it was', async ({ page, u, phone }) => {
    test.skip(!phone, 'phone only');
    await page.goto(u('changes/'));
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(h, 'page height in px on a phone').toBeLessThan(9000);
  });

  test('on a phone the progress list starts within one and a half screens; a day with many chains shows a few, the rest behind Show all', async ({ page, u, phone }) => {
    await page.goto(u('changes/'));
    const vh = page.viewportSize().height;
    if (phone) expect(await page.locator('.lp-tab').evaluate((t) => t.getBoundingClientRect().top + scrollY), 'where the progress list starts').toBeLessThan(1.5 * vh);
    const day = page.locator('.rel-ch').filter({ has: page.locator('.rel-x') }).first();
    const total = await day.locator('li').count();
    expect(total).toBeGreaterThan(8);
    await expect(day.locator('li:visible')).toHaveCount(8);
    const btn = day.locator('xpath=following-sibling::button[@data-rel]');
    if (phone) expect((await btn.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
    await btn.click();
    await expect(day.locator('li:visible')).toHaveCount(total);
    await btn.click();
    await expect(day.locator('li:visible')).toHaveCount(8);
  });
});
