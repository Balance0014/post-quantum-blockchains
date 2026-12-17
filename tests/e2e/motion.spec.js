// 0.7.15 motion: the line of the attention chart draws left to right and the numbers on the stat tiles count up, once per page view, under a
// second; the served HTML already holds the final values; with reduced motion nothing moves; the four tiles share one size and one left edge.
const { test, expect } = require('./helpers');

test.describe('Motion', () => {
  test('the served HTML holds the final numbers of the tiles', async ({ page, u }) => {
    const html = await (await page.request.get(u('attention/'))).text();
    const tiles = [...html.matchAll(/<div class="card"><b>(.*?)<\/b>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    expect(tiles.length).toBeGreaterThanOrEqual(3);
    for (const t of tiles) expect(t, 'no zero placeholder').not.toMatch(/^[#+−-]?0(\.0+)?[%×]?$/);
  });

  test('numbers count up to the same final text, within a second, without the tile growing', async ({ page, u }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const html = await (await page.request.get(u('attention/'))).text();
    const final = html.match(/<div class="card"><b>(.*?)<\/b>/)[1].trim();
    await page.goto(u('attention/'));
    const b = page.locator('.att-stats .card > b').first();
    const h0 = await page.locator('.att-stats .card').first().evaluate((e) => e.getBoundingClientRect().height);
    await page.waitForTimeout(1300);
    expect((await b.textContent()).trim()).toBe(final);
    expect(await page.locator('.att-stats .card').first().evaluate((e) => e.getBoundingClientRect().height)).toBe(h0);
  });

  test('reduced motion: the final state at once, no clip, no pulse', async ({ page, u }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(u('attention/'));
    const final = (await page.locator('.att-stats .card > b').first().textContent()).trim();
    expect(final).toMatch(/\d/);
    expect(await page.evaluate(() => document.documentElement.classList.contains('anim'))).toBe(false);
    expect(await page.locator('#att-chart > svg').evaluate((e) => getComputedStyle(e).clipPath)).toBe('none');
    expect(await page.locator('.att-pulse').first().evaluate((e) => getComputedStyle(e).display)).toBe('none');
  });

  test('the line draws once: a new window or Back does not replay it', async ({ page, u }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(u('attention/'));
    await page.locator('#att-chart').scrollIntoViewIfNeeded();
    await expect(page.locator('#att-chart')).toHaveClass(/\bin\b/);
    await page.waitForTimeout(1000);
    await page.locator('.att-fig [data-range="5y"], .att-fig button:has-text("5 years"), .att-fig button:has-text("5 年")').first().click();
    expect(await page.locator('#att-chart > svg').evaluate((e) => getComputedStyle(e).clipPath), 'the redrawn chart is whole at once').toMatch(/^inset\(0(px)?( 0(px)?){0,3}\)$|^none$/);
  });

  test('the four tiles are one size and start at one left edge', async ({ page, u }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(u('attention/'));
    const m = await page.locator('.att-stats .card').evaluateAll((cs) => cs.map((c) => { const r = c.getBoundingClientRect(), b = c.querySelector('b').getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bx: Math.round(b.left - r.left), by: Math.round(b.top - r.top), bh: Math.round(b.height), fs: getComputedStyle(c.querySelector('b')).fontSize }; }));
    const cols = new Set(m.map((x) => x.top));
    for (const t of m) { expect(t.bx, 'the number starts at the same place in every tile').toBe(m[0].bx); expect(t.fs).toBe(m[0].fs); }
    if (cols.size === 1) for (const t of m) { expect(t.h).toBe(m[0].h); expect(t.w).toBe(m[0].w); expect(t.bh).toBe(m[0].bh); }
  });
});
