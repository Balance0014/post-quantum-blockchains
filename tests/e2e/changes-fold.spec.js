// /changes/ (Updates): the stream comes first and shows the newest days, the rest behind "Show all" with every entry still in the
// page; the ready-made images are folded below it. On a phone the page is a few screens, not twenty-five.
// 0.7.31 (P216): the stream of progress and posts took the place of the table of progress rows; what it shows is tested in updates.spec.js
const { test, expect } = require('./helpers');

test.describe('/changes/: the stream first, the rest folded', () => {
  test('order, newest days, show all, folded images, every entry in the HTML', async ({ page, u, phone, request }) => {
    const html = await (await request.get(`http://127.0.0.1:${process.env.E2E_PORT || 8090}/post-quantum-blockchains/${u('changes/')}`)).text();
    await page.goto(u('changes/'));
    const total = +(await page.locator('#st-more').getAttribute('data-n'));
    expect(total).toBeGreaterThan(15);
    expect((html.match(/<li class="upd /g) || []).length, 'the page carries the newest days only').toBeLessThan(total);
    expect(Buffer.byteLength(html), 'the page as the server sends it').toBeLessThan(500000);
    // every entry is in the HTML of the month pages, which plain links reach without any script
    const months = [...html.matchAll(/<nav class="st-months"[\s\S]*?<\/nav>/g)][0][0].match(/href="[^"]*changes\/\d{4}-\d{2}\/"/g).map((h) => h.slice(6, -1));
    const ids = [];
    for (const m of months) ids.push(...[...(await (await request.get(`http://127.0.0.1:${process.env.E2E_PORT || 8090}${m}`)).text()).matchAll(/<li class="upd [^"]*" id="(u-[^"]+)"/g)].map((x) => x[1]));
    // the month pages keep every month; this page shows the last 90 days of them
    const since = await page.evaluate(() => D.since.slice(0, 7)), here = ids.filter((id) => /-(\d{4}-\d{2})(?:-\d{2})?(?:-x)?(?:-\d+)?$/.exec(id)[1] >= since);
    expect(here.length, 'every entry is on a month page').toBe(total);
    expect(new Set(ids).size).toBe(ids.length);
    // the order: the stream, then the folded images
    const pos = await page.evaluate(() => ['#stream', 'details.fl-fold'].map((s) => { const e = document.querySelector(s); return e ? [...document.querySelectorAll('*')].indexOf(e) : -1; }));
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

  test('an older entry is reached by its own address, after Back the list is as it was left, and a month page stands without script', async ({ page, u, browser }) => {
    await page.goto(u('changes/'));
    const since = await page.evaluate(() => D.since.slice(0, 7)), months = await page.locator('.st-months a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
    const month = months.filter((h) => /(\d{4}-\d{2})\/$/.exec(h)[1] >= since).pop(), gone = months.filter((h) => /(\d{4}-\d{2})\/$/.exec(h)[1] < since)[0];
    if (gone) { // an entry older than the page goes back: its address leads to the page of its month
      await page.goto(gone); const old = await page.locator('#stream .upd').last().getAttribute('id');
      await page.goto(u(`changes/#${old}`)); await page.waitForURL((x) => x.pathname === gone); await expect(page.locator(`#${old}`)).toBeInViewport();
    }
    await page.goto(month);
    const key = await page.locator('#stream .upd').last().getAttribute('id');
    await page.goto(u(`changes/#${key}`));
    await expect(page.locator(`#${key}`)).toBeInViewport();
    await expect(page.locator('#st-more')).toHaveAttribute('aria-expanded', 'true');
    await page.goto(u('changes/'));
    await page.locator('#st-more').click();
    await expect(page.locator(`#${key}`)).toBeVisible();
    const link = page.locator(`#${key} a.upd-c`);
    await link.scrollIntoViewIfNeeded();
    const at = () => page.locator(`#${key}`).evaluate((e) => e.getBoundingClientRect().top);
    const top = await at();
    await link.click();
    await expect(page).toHaveURL(/\/chains\//);
    await page.goBack();
    await expect(page.locator(`#${key}`)).toBeVisible();
    await expect.poll(async () => Math.abs((await at()) - top), { message: 'the same place' }).toBeLessThan(60);
    const plain = await browser.newContext({ javaScriptEnabled: false });
    const p = await plain.newPage();
    await p.goto(new URL(month, page.url()).href);
    await expect(p.locator(`#${key}`)).toBeVisible();
    await expect(p.locator('.st-months a[aria-current="page"]')).toHaveCount(1);
    await plain.close();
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
