// /changes/ (Updates): the stream comes first and shows the newest days, the rest behind "Show all" with every entry still in the
// page; the ready-made images are folded below it. On a phone the page is a few screens, not twenty-five.
// 0.7.31 (P216): the stream of progress and posts took the place of the table of progress rows; what it shows is tested in updates.spec.js
const { test, expect } = require('./helpers');

test.describe('/changes/: the stream first, the rest folded', () => {
  test('order, newest days, show all, folded images, every entry in the HTML', async ({ page, u, phone, request }) => {
    const html = await (await request.get(`http://127.0.0.1:${process.env.E2E_PORT || 8090}/post-quantum-blockchains/${u('changes/')}`)).text();
    await page.goto(u('changes/'));
    const total = await page.locator('#stream .upd').count();
    expect(total).toBeGreaterThan(15);
    expect((html.match(/<li class="upd /g) || []).length, 'every entry is in the HTML the server sends').toBe(total);
    // the order: the stream, then the folded images, then the corrections
    const pos = await page.evaluate(() => ['#stream', 'details.fl-fold', 'details.cr-all'].map((s) => { const e = document.querySelector(s); return e ? [...document.querySelectorAll('*')].indexOf(e) : -1; }));
    expect(pos[0]).toBeGreaterThan(-1); expect(pos[1]).toBeGreaterThan(pos[0]);
    await expect(page.locator('details.fl-fold')).not.toHaveAttribute('open', '');
    await expect(page.locator('details.fl-fold > summary')).toBeVisible();
    const shown = page.locator('#stream .upd:visible'), first = await shown.count();
    expect(first, 'the newest whole days').toBeGreaterThanOrEqual(12);
    expect(first).toBeLessThan(total);
    const more = page.locator('#st-more');
    await expect(more).toBeVisible();
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(more, 'the button says how many there are').toContainText(String(total));
    if (phone) expect((await more.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
    await more.click();
    await expect(shown).toHaveCount(total);
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await more.click();
    await expect(shown).toHaveCount(first);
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

  // 0.7.33: the stage changes have a view of their own (updates.spec.js), all of them open. One busy day (45 entries on 23 December) had made
  // the phone page 16,000 px long: a day is cut where the count ends, and no heading stands over a day with nothing out
  test('on a phone the stream starts on the first screen; twelve entries are out in each view, however busy a day was', async ({ page, u, phone }) => {
    await page.goto(u('changes/'));
    const vh = page.viewportSize().height;
    if (phone) expect(await page.locator('#stream').evaluate((t) => t.getBoundingClientRect().top + scrollY), 'where the stream starts').toBeLessThan(vh);
    const look = () => page.evaluate(() => { const on = (e) => e.getClientRects().length > 0; return { n: [...document.querySelectorAll('#stream .upd')].filter(on).length, empty: [...document.querySelectorAll('#stream .upd-day')].filter((d) => on(d) && ![...d.querySelectorAll('.upd')].some(on)).length }; });
    expect(await look()).toEqual({ n: 12, empty: 0 });
    await page.locator('.upd-tabs a[data-v="p"]').click();
    expect(await look(), 'the progress alone').toEqual({ n: 12, empty: 0 });
  });
});
