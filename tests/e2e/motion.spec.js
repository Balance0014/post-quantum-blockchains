// 0.7.15 motion: the line of the attention chart draws left to right, once per page view, under a second; with reduced motion nothing
// moves. 0.7.24: the numbers no longer count up. 0.7.29 (breathing room): the four tiles became one main number with three lines under it
// (.att-main: .att-big and .att-line); the served HTML holds every final number, and the three lines' numbers start at one left edge.
const { test, expect } = require('./helpers');

test.describe('Motion', () => {
  const NUMS = /<div class="att-big"><b>(.*?)<\/b>|<div class="att-line">|<div>[^<]*<b>(.*?)<\/b>/g;
  test('the served HTML holds the final numbers of the main block', async ({ page, u }) => {
    const html = await (await page.request.get(u('attention/'))).text();
    const main = html.slice(html.indexOf('<div class="card att-main">'), html.indexOf('<section', html.indexOf('<div class="card att-main">')));
    const nums = [...main.matchAll(NUMS)].map((m) => (m[1] || m[2] || '').replace(/<[^>]+>/g, '').trim()).filter(Boolean);
    expect(nums.length, 'the main number and the lines under it').toBeGreaterThanOrEqual(3);
    for (const t of nums) expect(t, 'no zero placeholder').not.toMatch(/^[#+−-]?0(\.0+)?[%×]?$/);
  });

  test('numbers show their final text from the start (0.7.24: no count-up), without the block growing', async ({ page, u }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const html = await (await page.request.get(u('attention/'))).text();
    const final = html.match(/<div class="att-big"><b>(.*?)<\/b>/)[1].trim();
    await page.goto(u('attention/'));
    const b = page.locator('.att-main .att-big > b').first();
    const h0 = await page.locator('.att-main').evaluate((e) => e.getBoundingClientRect().height);
    expect((await b.textContent()).trim(), 'the final number at once').toBe(final);
    await page.waitForTimeout(1300);
    expect((await b.textContent()).trim()).toBe(final);
    expect(await page.locator('.att-main').evaluate((e) => e.getBoundingClientRect().height)).toBe(h0);
  });

  test('reduced motion: the final state at once, no clip, no pulse', async ({ page, u }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(u('attention/'));
    const final = (await page.locator('.att-main .att-big > b').first().textContent()).trim();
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

  test('the numbers of the three lines start at one left edge and share one size', async ({ page, u, lang }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(u('attention/'));
    const m = await page.locator('.att-main .att-line > div > b:first-child').evaluateAll((bs) => bs.filter((b) => b.parentElement.firstChild === b).map((b) => ({ x: Math.round(b.getBoundingClientRect().left), fs: getComputedStyle(b).fontSize })));
    // 0.7.55: in Chinese the yearly line reads as a sentence (what it is compared with, then the number), so its number does not lead
    expect(m.length, 'lines led by their number').toBeGreaterThanOrEqual(lang === 'zh' ? 1 : 2);
    const all = await page.locator('.att-main .att-line b').evaluateAll((bs) => bs.map((b) => getComputedStyle(b).fontSize));
    expect(all.length, 'both comparisons').toBeGreaterThanOrEqual(2); expect(new Set(all).size, 'one size').toBe(1);
    for (const t of m) { expect(t.x, 'every number starts at the same place').toBe(m[0].x); expect(t.fs).toBe(m[0].fs); }
  });
});

// 0.7.15 M1-M3: the livelier lists
test.describe('Lists in motion', () => {
  test('M1: a clicked chain row carries two names, once; the chain heading carries the same two; Back clears them and keeps the place', async ({ page, u }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(u(''));
    test.skip(!(await page.evaluate(() => 'startViewTransition' in document)), 'this browser has no view transitions: it just navigates');
    await page.evaluate(() => window.scrollTo(0, 500));
    const y = await page.evaluate(() => scrollY);
    const a = page.locator('#tbody tr.row a.nm').nth(2);
    await a.scrollIntoViewIfNeeded();
    const y2 = await page.evaluate(() => scrollY);
    const names = await a.evaluate((el) => { el.addEventListener('click', (e) => e.preventDefault(), { once: true }); el.click(); return [...document.querySelectorAll('[data-vt]')].map((e) => e.style.viewTransitionName); });
    expect(names.sort(), 'the clicked row: its logo and its name, nothing else').toEqual(['chain-logo', 'chain-name']);
    await page.reload(); await page.evaluate((v) => window.scrollTo(0, v), y2);
    await page.locator('#tbody tr.row a.nm').nth(2).click();
    await expect(page).toHaveURL(/\/chains\/[^/]+\/$/);
    const dup = await page.evaluate(() => { const c = {}; document.querySelectorAll('*').forEach((e) => { const n = getComputedStyle(e).viewTransitionName; if (n && n !== 'none') c[n] = (c[n] || 0) + 1; }); return c; });
    expect(dup['chain-logo']).toBe(1); expect(dup['chain-name']).toBe(1);
    await page.goBack();
    await expect(page.locator('#tbody tr.row').first()).toBeVisible();
    await page.waitForTimeout(700);
    expect(await page.locator('[data-vt]').count(), 'no name left on the list').toBe(0);
    expect(Math.abs((await page.evaluate(() => scrollY)) - y2), 'the place is kept').toBeLessThan(3);
    void y;
  });

  test('M2: two fast filter clicks end in the same rows and count as without motion', async ({ page, u, browser }) => {
    const run = async (rm) => {
      const ctx = await browser.newContext({ ...(await page.context()._options || {}), reducedMotion: rm, viewport: page.viewportSize() });
      const pg = await ctx.newPage(); await pg.goto(u(''));
      // a page of our own (not the fixture's) does not wait for app.js, which the home loads after the first paint: a click before it is lost, on a loaded machine too
      await expect(pg.locator('html')).toHaveAttribute('data-app', 'ready', { timeout: 30000 });
      await pg.evaluate(() => { const b = (v) => document.querySelector(`.fbtn[data-k="stage"][data-v="${v}"]`).click(); b(2); b(3); });
      await pg.waitForTimeout(500);
      const r = await pg.evaluate(() => ({ ids: [...document.querySelectorAll('#tbody tr.row')].map((r) => r.dataset.id), count: document.getElementById('count').textContent, tf: [...document.querySelectorAll('#tbody tr.row')].every((r) => !r.style.transform && !r.style.opacity) }));
      await ctx.close(); return r;
    };
    const a = await run('no-preference'), b = await run('reduce');
    expect(a.ids).toEqual(b.ids); expect(a.count).toBe(b.count); expect(a.tf, 'no row is left mid-move').toBe(true);
    expect(a.ids.length).toBeGreaterThan(0);
  });

  test('M2: typing in the search box animates nothing', async ({ page, u }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(u(''));
    const q = page.locator('#q');
    await q.fill('bit');
    const moved = await page.evaluate(() => [...document.querySelectorAll('#tbody tr.row')].some((r) => r.style.transition || r.style.transform || r.style.opacity || getComputedStyle(r).animationName !== 'none'));
    expect(moved).toBe(false);
  });

  test('M3: /changes/ stage rows read 0 name to 1 name; the bar ends on the new stage, also with reduced motion; the row is no taller', async ({ page, u }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(u('changes/#stages')); // a view of their own since 0.7.33
    const bar = page.locator('.stbar').first();
    await expect(bar).toHaveAttribute('aria-hidden', 'true');
    const row = bar.locator('xpath=ancestor::li[1]');
    const stg = (await row.locator('.rel-s').textContent()).replace(/\s+/g, ' ');
    expect(stg).toMatch(/^\s*\d\s*→\s*\d\s+\S/);
    const end = await bar.evaluate((e) => { const n = +e.style.getPropertyValue('--n'), w = e.querySelector('b'); return { n, x: new DOMMatrix(getComputedStyle(w).transform).m41, step: parseFloat(getComputedStyle(e).getPropertyValue('--w')) + parseFloat(getComputedStyle(e).getPropertyValue('--g')) }; });
    expect(Math.round(end.x)).toBe(Math.round(end.n * end.step));
    const h = await row.evaluate((e) => e.getBoundingClientRect().height);
    await row.evaluate((e) => e.querySelectorAll('.stbar').forEach((b) => { b.style.display = 'none'; }));
    expect(h, 'the bar does not make the row taller').toBe(await row.evaluate((e) => e.getBoundingClientRect().height));
  });
  test('M3: with motion the lit step starts on the old stage and ends on the new one', async ({ page, u }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(u('changes/#stages')); // a view of their own since 0.7.33
    const bar = page.locator('.stbar').first();
    await bar.scrollIntoViewIfNeeded();
    await page.waitForTimeout(900);
    const x = await bar.evaluate((e) => new DOMMatrix(getComputedStyle(e.querySelector('b')).transform).m41);
    const n = await bar.evaluate((e) => +e.style.getPropertyValue('--n') * (parseFloat(getComputedStyle(e).getPropertyValue('--w')) + parseFloat(getComputedStyle(e).getPropertyValue('--g'))));
    expect(Math.round(x)).toBe(Math.round(n));
  });
});
