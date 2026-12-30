// 0.7.15: the attention chart's time navigator. The reader zooms the time axis with a strip under the chart (drag an end, drag the
// middle, arrow keys); the interval follows the window; the window lives in the address, so Back, the language switch, a reload and a
// shared link all bring it back; one Reset; the y axis fits the window; the handles are 44 px and the page still scrolls up and down.
const { test, expect } = require('./helpers');

test.describe('/attention/ time navigator', () => {
  // 0.7.35: the saved chart said "per week" under a chart of months, and its last line ran out of the picture; a shared link left the log scale behind
  test('the saved chart says the interval it draws, whole inside the picture; Share keeps the scale', async ({ page, u }) => {
    const fs = require('fs');
    for (const [q, unit, axis] of [['', /per week|每周/, /week|周/], ['range=all', /per month|每月/, /month|月/], ['win=2026-09-01_2026-10-15', /per day|每天/, /day|天/]]) {
      await page.goto('about:blank'); await page.goto(u('attention/' + (q ? '#v?' + q : '')));
      await expect(page.locator('#att-chart .att-ax')).toHaveText(axis);
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-att-dl="svg"]').click()]);
      const svg = fs.readFileSync(await dl.path(), 'utf8');
      const out = await page.evaluate((s) => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;left:0;top:0;width:720px'; d.append(document.importNode(new DOMParser().parseFromString(s, 'image/svg+xml').documentElement, true)); document.body.append(d); const v = d.firstElementChild, vb = v.viewBox.baseVal; const r = [...v.querySelectorAll(':scope > text')].slice(-2).map((e) => { const b = e.getBBox(); return [e.textContent, b.x + b.width <= vb.width, b.y + b.height <= vb.height]; }); d.remove(); return r; }, svg);
      expect(out[0][0], q || 'default').toMatch(unit);
      expect(out[1][0]).toMatch(/@balance0014$/);
      for (const [x, w, h] of out) expect([x, w, h]).toEqual([x, true, true]);
    }
    await page.goto(u('attention/#v?range=5y&log=true'));
    await page.locator('.att-sh .share-b').click();
    await expect(page.locator('#sh-att')).toBeVisible();
    expect(await page.locator('#sh-att').evaluate((e) => decodeURIComponent(e.innerHTML))).toMatch(/range=5y(&amp;|&)log=true/);
  });

  test('a window in the address is drawn, as days when it is narrow; the strip says where it is', async ({ page, u }) => {
    await page.goto(u('attention/#v?win=2026-09-01_2026-12-15'));
    const box = page.locator('#att-chart');
    await expect(box).toHaveAttribute('data-gran', 'd');
    await expect(box.locator('.att-ax')).toHaveText(/day|天/);
    await expect(page.locator('.nv-l')).toHaveAttribute('aria-valuetext', /2026/);
    await expect(page.locator('.att-reset')).toBeVisible();
    await expect(page.locator('.att-ctl [data-range][aria-pressed="true"]')).toHaveCount(0);
  });

  // the shortest window is 14 days: an address that names fewer is widened to 14 (the left end stays), one that names 14 or more is left alone
  test('a window shorter than 14 days is widened to 14; longer ones are not touched', async ({ page, u }) => {
    const ends = async () => page.evaluate(() => { const v = (s) => +document.querySelector(s).getAttribute('aria-valuenow'); return [v('.nv-l'), v('.nv-r')]; });
    const seen = {};
    for (const [win, days] of [['2026-09-01_2026-09-14', 14], ['2026-09-01_2026-09-03', 14], ['2026-09-01_2026-09-20', 20], ['2026-09-01_2026-09-15', 15]]) {
      await page.goto(u(`attention/#v?win=${win}`));
      await expect(page.locator('.nv-l')).toHaveAttribute('aria-valuenow', /\d+/);
      const [l, r] = await ends();
      expect(r - l + 1, win).toBe(days);
      seen[win] = [l, r];
    }
    expect(seen['2026-09-01_2026-09-03'], 'a too-short window keeps its first day and takes the days after it').toEqual(seen['2026-09-01_2026-09-14']);
  });

  test('the y axis fits the window: a spike outside it no longer flattens the rest', async ({ page, u }) => {
    const top = () => page.evaluate(() => Math.max(...[...document.querySelectorAll('#att-chart svg text')].map((t) => t.textContent.trim()).filter((t) => /^\d+(k|\s?万)?$/.test(t)).map((t) => parseInt(t, 10) * (t.endsWith('k') ? 1000 : t.endsWith('万') ? 10000 : 1))));
    await page.goto(u('attention/'));
    const all = await top();
    await page.goto(u('attention/#v?win=2025-01-01_2025-06-30'));
    await expect(page.locator('#att-chart')).toHaveAttribute('data-gran', 'w');
    expect(await top(), 'the quiet half year has its own scale').toBeLessThan(all / 4);
  });

  test('dragging the right end of the strip zooms; one step in history; Back and Reset bring the old window', async ({ page, u }) => {
    await page.goto(u('attention/'));
    const box = page.locator('#att-chart'), h = page.locator('.nv-l');
    await h.scrollIntoViewIfNeeded();
    const n0 = await box.getAttribute('data-n'), b = await h.boundingBox();
    await page.mouse.move(b.x + b.width - 6, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width + 60, b.y + b.height / 2, { steps: 6 });
    await page.mouse.move(b.x + b.width + 140, b.y + b.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect(page).toHaveURL(/#v\?win=\d{4}-\d\d-\d\d_\d{4}-\d\d-\d\d/);
    expect(+(await box.getAttribute('data-n'))).toBeLessThan(+n0);
    await expect(page.locator('.att-ctl [data-range][aria-pressed="true"]')).toHaveCount(0);
    await page.goBack();
    await expect(page).not.toHaveURL(/win=/);
    await expect(page.locator('.att-ctl [data-range="1y"]')).toHaveAttribute('aria-pressed', 'true');
    await page.goForward();
    await expect(page).toHaveURL(/win=/);
    await page.locator('.att-reset').click();
    await expect(page).not.toHaveURL(/win=/);
    await expect(page.locator('.att-ctl [data-range="1y"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.att-reset')).toBeHidden();
  });

  test('the arrow keys move an end and the middle; the page never scrolls sideways', async ({ page, u }) => {
    await page.goto(u('attention/'));
    const l = page.locator('.nv-l');
    await l.focus();
    const a0 = await l.getAttribute('aria-valuenow');
    for (let i = 0; i < 6; i++) await l.press('ArrowRight');
    expect(+(await l.getAttribute('aria-valuenow'))).toBeGreaterThan(+a0);
    await expect(page).toHaveURL(/win=/);
    const r = page.locator('.nv-r'), b0 = await r.getAttribute('aria-valuenow');
    await r.focus(); await r.press('ArrowLeft');
    expect(+(await r.getAttribute('aria-valuenow'))).toBeLessThan(+b0);
    await page.locator('.nv-win').focus(); await page.locator('.nv-win').press('ArrowLeft');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });

  test('a phone can use it: both handles are 44 px, and the strip leaves vertical scrolling to the page', async ({ page, u, phone }) => {
    await page.goto(u('attention/'));
    const nav = page.locator('#att-nav');
    await nav.scrollIntoViewIfNeeded();
    for (const s of ['.nv-l', '.nv-r']) { const b = await page.locator(s).boundingBox(); expect(b.width, s).toBeGreaterThanOrEqual(44); expect(b.height, s).toBeGreaterThanOrEqual(44); }
    expect(await nav.evaluate((e) => getComputedStyle(e).touchAction)).toBe('pan-y');
    if (phone) expect((await nav.boundingBox()).width).toBeLessThanOrEqual(page.viewportSize().width);
  });

  test('the window survives the language switch and a shared link', async ({ page, u, lang }) => {
    await page.goto(u('attention/#v?win=2025-03-01_2026-02-01'));
    await expect(page.locator('#att-chart')).toHaveAttribute('data-gran', 'w');
    const pop = page.locator('#sh-att');
    await page.locator('.att-fig-h .share-b').scrollIntoViewIfNeeded();
    await page.locator('.att-fig-h .share-b').click();
    await expect(pop).toBeVisible();
    const link = await pop.evaluate((p) => p.dataset.u);
    expect(link, 'the shared address carries the window').toContain('#v?win=2025-03-01_2026-02-01');
    expect(link, 'no tracking parameter').not.toContain('via=');
    await page.keyboard.press('Escape');
    await page.goto('about:blank');
    await page.goto(new URL(link).pathname + new URL(link).hash);
    await expect(page.locator('#att-chart')).toHaveAttribute('data-gran', 'w');
    await expect(page.locator('.nv-l')).toHaveAttribute('aria-valuetext', /2025/);
    const other = page.locator('#lang');
    await other.click();
    await expect(page).toHaveURL(lang === 'zh' ? /\/post-quantum-blockchains\/attention\/#v\?win=2025-03-01_2026-02-01/ : /\/zh\/attention\/#v\?win=2025-03-01_2026-02-01/);
    await expect(page.locator('.nv-l')).toHaveAttribute('aria-valuetext', /2025/);
    await expect(page.locator('#att-chart')).toHaveAttribute('data-gran', 'w');
  });

  // 0.7.31 (P206): one watermark in the plot, on the page and in the saved image alike (controls.spec.js)
  test('the zoomed chart keeps its watermark and the shared image keeps the window', async ({ page, u }) => {
    await page.goto(u('attention/#v?win=2026-09-01_2026-12-15'));
    await expect(page.locator('#att-chart svg').first()).toBeVisible();
    await expect(page.locator('#att-chart .wm-c-svg')).toHaveCount(1);
    await page.locator('.att-fig-h .share-b').scrollIntoViewIfNeeded();
    await page.locator('.att-fig-h .share-b').click();
    const t = await page.locator('#sh-att').evaluate((p) => p.dataset.t);
    expect(t.split('\n')[0]).toMatch(/\d/);
    await expect.poll(() => page.evaluate(() => window.PQCards && window.PQCards.texts ? window.PQCards.texts.join(' ') : ''), { message: 'the image is drawn' }).toMatch(/\d/);
  });
});

// 0.7.15 (after review): handles that never touch, presets in one row, a true hint, an aligned download row
test.describe('Attention strip: handles, presets, rows', () => {
  for (const w of [320, 390]) for (const pos of ['right', 'left', 'middle']) {
    test(`At ${w}px the smallest window at the ${pos}: two separate 44px handles inside the strip, the middle can still be dragged`, async ({ page, u }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto(u('attention/'));
      const A = await page.evaluate(() => window.PQ.att), d = (s, n) => new Date(Date.parse(s + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
      const [a, b] = pos === 'right' ? [d(A.end, -12), A.end] : pos === 'left' ? [A.start, d(A.start, 12)] : [d(A.start, 1400), d(A.start, 1412)];
      await page.goto(u(`attention/#v?win=${a}_${b}`));
      const nav = page.locator('#att-nav'); await nav.scrollIntoViewIfNeeded();
      const [n, l, r, m] = await Promise.all(['#att-nav', '.nv-l', '.nv-r', '.nv-win'].map((s) => page.locator(s === '#att-nav' ? s : `#att-nav ${s}`).boundingBox()));
      expect(l.width).toBeGreaterThanOrEqual(43.5); expect(r.width).toBeGreaterThanOrEqual(43.5);
      expect(l.height).toBeGreaterThanOrEqual(43.5);
      expect(l.x + l.width, 'the handles do not overlap').toBeLessThanOrEqual(r.x + 0.5);
      expect(l.x + l.width, 'the left handle stays outside the window').toBeLessThanOrEqual(m.x + 0.5);
      expect(r.x, 'the right handle stays outside the window').toBeGreaterThanOrEqual(m.x + m.width - 0.5);
      expect(l.x).toBeGreaterThanOrEqual(n.x - 0.5); expect(r.x + r.width).toBeLessThanOrEqual(n.x + n.width + 0.5);
      // the middle: a press on it and a drag moves the window (a touch-sized press on its middle line)
      const before = await page.locator('#att-nav .nv-win').getAttribute('style');
      const cx = m.x + m.width / 2, cy = m.y + m.height / 2, to = pos === 'left' ? cx + 60 : cx - 60;
      await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(to, cy, { steps: 4 }); await page.mouse.up();
      expect(await page.locator('#att-nav .nv-win').getAttribute('style'), 'the window moved').not.toBe(before);
    });
  }

  test('presets are 3 months, 1 year, 5 years, All; Reset only off the default; an old range=2y link still opens two years', async ({ page, u }) => {
    await page.goto(u('attention/'));
    const bs = page.locator('.att-ctl [data-range]');
    expect(await bs.evaluateAll((e) => e.map((x) => x.dataset.range))).toEqual(['3m', '1y', '5y', 'all']);
    await expect(page.locator('.att-ctl [data-range="1y"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.att-reset')).toBeHidden();
    await page.locator('.att-ctl [data-range="3m"]').click();
    await expect(page).toHaveURL(/range=3m/);
    await expect(page.locator('#att-chart')).toHaveAttribute('data-gran', /d|w/);
    await expect(page.locator('.att-reset')).toBeVisible();
    await page.goto(u('attention/#v?range=2y'));
    await expect(page.locator('#att-chart')).toHaveAttribute('data-n', /^(10[3-9]|11\d)$/);
  });

  test('the presets and Scale sit in one row on a phone, with and without Reset; the hint is true; the download row is flush', async ({ page, u, phone }) => {
    for (const w of [320, 390]) for (const hash of ['', '#v?range=5y']) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto(u('attention/' + hash));
      const tops = await page.locator('.att-ctl > *:not([hidden])').evaluateAll((e) => e.map((x) => Math.round(x.getBoundingClientRect().top)));
      if (w <= 390) expect(new Set(tops).size, `one row at ${w}px ${hash}: ${tops}`).toBe(1);
      const ctl = await page.locator('.att-ctl').boundingBox(), fig = await page.locator('.att-fig').first().boundingBox();
      expect(ctl.x + ctl.width, 'no sideways overflow').toBeLessThanOrEqual(fig.x + fig.width + 1);
    }
    await page.goto(u('attention/'));
    const hint = await page.locator('.att-nvh').boundingBox(), nav = await page.locator('#att-nav').boundingBox();
    expect(hint.y, 'the hint says "above": it is under the strip').toBeGreaterThan(nav.y);
    await expect(page.locator('.att-nvh')).toHaveText(/above|上面/);
    const f = await page.locator('.att-f .row-btns').boundingBox(), c = await page.locator('.att-fig > .att-ctl, .att-fig .att-ctl').first().boundingBox();
    expect(Math.abs(f.x - c.x), 'the PNG / SVG row starts where the rows above start').toBeLessThanOrEqual(1);
  });
});
