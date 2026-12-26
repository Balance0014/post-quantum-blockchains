// 0.7.43: what a phone's reader does with a finger. A swipe to the right on a page below another goes back; the menu, the filter sheet and the
// sort sheet are dragged away; every one follows the finger, can be taken back before it lifts, and has a button that does the same.
// Real touches in Chromium (the browser decides itself whether a touch scrolls the page); the same steps as made events in WebKit.
const { test, expect, pathOf } = require('./helpers');
const ROOT = '/post-quantum-blockchains/';
test.beforeEach(({ phone }) => test.skip(!phone, 'fingers only'));

/* a finger along the points [x, y], `ms` apart; lift: false leaves it on the glass (call the returned function to lift it) */
async function finger(page, pts, { ms = 16, lift = true, hold = 0 } = {}) {
  const chromium = page.context().browser().browserType().name() === 'chromium';
  const cdp = chromium ? (page._cdp = page._cdp || await page.context().newCDPSession(page)) : null;
  const send = async (type, [x, y]) => {
    if (cdp) return cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    return page.evaluate(([k, X, Y]) => {
      const n = k.toLowerCase(), at = n === 'touchstart' ? (window.__t = document.elementFromPoint(X, Y)) : window.__t;
      const e = new Event(n, { bubbles: true, cancelable: true }), p = { clientX: X, clientY: Y, identifier: 1, target: at };
      e.touches = n === 'touchend' ? [] : [p]; e.changedTouches = [p]; at.dispatchEvent(e);
    }, [type, x, y]);
  };
  await send('touchStart', pts[0]);
  if (hold) await page.waitForTimeout(hold);
  for (const p of pts.slice(1)) { await send('touchMove', p); await page.waitForTimeout(ms); }
  const up = () => send('touchEnd', pts[pts.length - 1]).catch(() => { /* the page has gone */ });
  if (lift) await up();
  return up;
}
const line = (x0, y0, x1, y1, n = 12) => Array.from({ length: n + 1 }, (_, i) => [Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n)]);
const shift = (page, sel) => page.evaluate((s) => { const m = getComputedStyle(document.querySelector(s)).transform; return m === 'none' ? 0 : Math.round(new DOMMatrix(m).m41 || new DOMMatrix(m).m42); }, sel);
/* a height on the screen where a swipe is the page's own: plain text under the finger, nothing that slides by itself */
const plain0 = (page) => page.evaluate(() => { for (let y = innerHeight - 90; y > 120; y -= 12) { const e = document.elementFromPoint(120, y);
  if (e && e.closest('#app') && !e.closest('svg, input, select, textarea, button, a, .term')) { let ok = true; for (let x = e; x && x.id !== 'app'; x = x.parentElement) if (x.scrollWidth > x.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(x).overflowX)) ok = false; if (ok) return y; } } return 0; });
/* (while one page fades into the next the whole screen belongs to the fade: ask again) */
const plain = async (page) => { let y = 0; await expect.poll(async () => (y = await plain0(page)), { timeout: 4000 }).toBeGreaterThan(0); return y; };

test.describe('a swipe to the right goes back', () => {
  test('from a chain page to the list it was opened from, at the same place', async ({ page, u }) => {
    await page.goto(u(''));
    const row = page.locator('#tbody tr.row').nth(5); await row.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const y0 = await page.evaluate(() => scrollY);
    await row.locator('a.nm').click(); await page.waitForURL(/\/chains\//); await page.waitForSelector('html[data-app="ready"]');
    const y = await plain(page);
    await finger(page, line(100, y, 320, y + 10));
    await page.waitForURL((x) => !/\/chains\/[^/]+\//.test(x.pathname));
    expect(pathOf(page)).toBe(ROOT + u(''));
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y0 - 60);
  });
  test('sections and choices opened on the page are passed over: one swipe leaves it', async ({ page, u }) => {
    await page.goto(u('')); await page.goto(u('method/')); await page.goto(u('chains/bitcoin/'), { referer: page.url() });
    for (const h of ['d-sigs', 'd-ev']) await page.evaluate((k) => { const e = document.getElementById(k); if (e) location.hash = k; }, h);
    await page.waitForTimeout(400); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200);
    const y = await plain(page);
    await finger(page, line(100, y, 320, y));
    await expect.poll(() => pathOf(page)).toBe(ROOT + u('method/'));
  });
  test('opened from elsewhere it goes to the page its link names, also after the language switch', async ({ page, u, lang }) => {
    await page.goto('https://search.example/'); await page.goto(u('chains/bitcoin/'), { referer: 'https://search.example/' });
    await page.locator('#lang').click(); await page.waitForURL((x) => /\/zh\//.test(x.pathname) === (lang === 'en')); await page.waitForSelector('html[data-app="ready"]');
    const y = await plain(page);
    await finger(page, line(100, y, 320, y));
    await expect.poll(() => pathOf(page)).toBe(ROOT + (lang === 'en' ? 'zh/' : ''));
  });
  test('the page follows the finger, and brought back or let go early it stays', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    const y = await plain(page), from = page.url();
    let up = await finger(page, line(100, y, 200, y), { lift: false });
    expect(await shift(page, '#app')).toBeGreaterThan(80);
    await page.waitForTimeout(120); await up(); await page.waitForTimeout(400); // held still, then let go: 100 of 393 px is not far enough
    expect(page.url()).toBe(from); expect(await shift(page, '#app')).toBe(0);
    await finger(page, [...line(100, y, 330, y), ...line(330, y, 120, y)]); await page.waitForTimeout(400);
    expect(page.url()).toBe(from); expect(await shift(page, '#app')).toBe(0);
    await expect(page.locator('.sb-m')).toBeHidden();
  });
  test('never from a scroll, a slanted move, a move to the left, the very edge or a long press', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    const from = page.url(), y = await plain(page);
    const moves = [line(120, 560, 200, 160), line(120, 560, 260, 400), line(300, y, 60, y), line(8, y, 330, y), [...line(120, 520, 120, 400), ...line(120, 400, 350, 400)]];
    for (const m of moves) { await finger(page, m); await page.waitForTimeout(260); expect(page.url(), JSON.stringify([m[0], m[m.length - 1]])).toBe(from); expect(await shift(page, '#app')).toBe(0); }
    await finger(page, line(100, y, 320, y), { hold: 700 }); await page.waitForTimeout(260); expect(page.url()).toBe(from);
  });
  test('never from a table, a row of buttons or a chart that moves sideways itself, on every kind of page with a way up', async ({ page, u }) => {
    test.slow();
    for (const p of ['chains/bitcoin/', 'chains/ethereum/', 'chains/algorand/', 'view/top-20/', 'changes/2026-12/']) {
      await page.goto(u(p)); const from = page.url();
      const n = await page.evaluate(() => { const l = [...document.querySelectorAll('#app *')].filter((e) => e.getClientRects().length && ((/auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1) || (e.tagName === 'svg' && e.getBoundingClientRect().width > 120)) && !e.parentElement.closest('[data-slides]')); l.forEach((e, i) => e.setAttribute('data-slides', i)); return l.length; });
      for (let i = 0; i < Math.min(n, 8); i++) {
        const el = page.locator(`[data-slides="${i}"]`); if (!(await el.isVisible())) continue;
        await el.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(120);
        const b = await el.boundingBox(); if (!b || b.height < 8) continue;
        const y = Math.min(Math.max(b.y + b.height / 2, 80), 700);
        await finger(page, line(Math.max(60, b.x + 20), y, 340, y)); await page.waitForTimeout(220);
        expect(page.url(), `${p} #${i}`).toBe(from); expect(await shift(page, '#app'), `${p} #${i}`).toBe(0);
      }
    }
  });
  test('the pages with no way up do not move', async ({ page, u }) => {
    for (const p of ['', 'method/', 'changes/']) { await page.goto(u(p)); const y = 400; const up = await finger(page, line(100, y, 300, y), { lift: false }); expect(await shift(page, '#app'), p).toBe(0); await up(); expect(pathOf(page)).toBe(ROOT + u(p)); }
  });
});
