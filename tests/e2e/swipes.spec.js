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
    await expect(page.locator('#chains h2').first(), 'at the list, which the link names').toBeInViewport();
  });
  test('the page follows the finger, and brought back or let go early it stays', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    const y = await plain(page), from = page.url();
    let up = await finger(page, line(100, y, 200, y), { lift: false });
    expect(await shift(page, '#app')).toBeGreaterThan(80);
    await page.waitForTimeout(120); await up(); await page.waitForTimeout(400); // held still, then let go: 100 of 393 px is not far enough
    expect(page.url()).toBe(from); await expect.poll(() => shift(page, '#app'), { timeout: 2000 }).toBe(0);
    await finger(page, [...line(100, y, 330, y), ...line(330, y, 120, y)]); await page.waitForTimeout(400);
    expect(page.url()).toBe(from); await expect.poll(() => shift(page, '#app'), { timeout: 2000 }).toBe(0);
    await expect(page.locator('.sb-m')).toBeHidden();
  });
  test('a finger whose end never came (a call, a system window) does not leave the page halfway', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    const from = page.url(), gone = async (then) => {
      const at = await page.evaluate(() => { const e = document.querySelector('#app h1'), send = (n, x) => { const v = new Event(n, { bubbles: true, cancelable: true }); v.touches = v.changedTouches = [{ clientX: x, clientY: 200, identifier: 1, target: e }]; e.dispatchEvent(v); };
        send('touchstart', 100); for (let x = 110; x <= 190; x += 10) send('touchmove', x); return new DOMMatrix(getComputedStyle(document.getElementById('app')).transform).m41; });
      expect(at).toBeGreaterThan(60);
      await page.evaluate(then); await page.waitForTimeout(450);
      expect(await shift(page, '#app')).toBe(0); await expect(page.locator('.sb-m')).toBeHidden(); expect(page.url()).toBe(from); };
    await gone(() => { const e = document.querySelector('footer.site'), v = new Event('touchstart', { bubbles: true }); v.touches = v.changedTouches = [{ clientX: 60, clientY: 500, identifier: 2, target: e }]; e.dispatchEvent(v); }); // the next touch, anywhere
    await gone(() => document.dispatchEvent(new Event('visibilitychange'))); // or coming back to the page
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

/* where a panel stands: its box, and whether the page behind can still be scrolled */
const box = (page, sel) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight }; });
/* long enough for what a press starts, then until every panel has stood where it is for 8 frames in a row (5 s at most): on a busy cloud machine a sheet was
   still sliding after 300 ms (26 December), or had not begun to, so "no slide is running" was true too early (27 December) */
const settle = async (page) => { await page.waitForTimeout(300); await page.evaluate(() => new Promise((ok) => {
  const end = performance.now() + 5000, at = () => [...document.querySelectorAll('#fsheet, .dd-pop, .dd-top, .menu-pop, .share-pop, .sp-top, #fd-l, main')].map((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.height)}`; }).join();
  let was = '', n = 0; const look = () => { const x = at(); n = x === was ? n + 1 : 0; was = x; if (n >= 8 || performance.now() > end) ok(); else requestAnimationFrame(look); }; look(); })); };
const openFilters = async (page) => { await page.locator('#fopen').tap(); await expect(page.locator('#fsheet')).toHaveClass(/\bopen\b/); await settle(page); };

test.describe('the menu is a drawer from the right', () => {
  const openMenu = async (page) => { await page.locator('header details.menu > summary').tap(); await expect(page.locator('details.menu[open]')).toHaveCount(1); await settle(page); };
  test('about half the screen, the page seen beside it, and four ways to close it that stay on the page', async ({ page, u }) => {
    await page.goto(u('method/')); await page.goto(u('#chains?stage=4')); await settle(page);
    const from = page.url(), y0 = await page.evaluate(() => scrollY);
    const shut = async (how) => { await expect(page.locator('details.menu[open]'), how).toHaveCount(0); await settle(page); expect(page.url(), how).toBe(from); expect(Math.abs(await page.evaluate(() => scrollY) - y0), how).toBeLessThan(3); };
    await openMenu(page);
    const b = await box(page, '.menu-pop');
    expect(b.w).toBeGreaterThanOrEqual(280); expect(b.w).toBeLessThanOrEqual(b.vw * .87); expect(b.x + b.w).toBe(b.vw); expect(b.y).toBe(0); expect(b.h).toBe(b.vh);
    await page.touchscreen.tap(30, 400); await shut('a tap beside it');
    await openMenu(page); await finger(page, line(b.x + 60, 400, b.vw - 10, 404)); await shut('a swipe to the right');
    await openMenu(page); await page.goBack(); await shut('Back');
    await openMenu(page); await page.locator('header details.menu > summary').tap(); await shut('×');
    await openMenu(page); await finger(page, [...line(b.x + 60, 400, b.vw - 20, 404), ...line(b.vw - 20, 404, b.x + 70, 404)]); await settle(page); await expect(page.locator('details.menu[open]'), 'brought back it stays').toHaveCount(1);
    expect((await box(page, '.menu-pop')).x).toBe(b.x);
    await finger(page, line(b.x + 60, 600, b.x + 66, 300)); await settle(page); await expect(page.locator('details.menu[open]'), 'a scroll of the menu leaves it open').toHaveCount(1);
    expect(Math.abs(await page.evaluate(() => scrollY) - y0), 'the page behind holds still').toBeLessThan(3);
  });
  test('on its side and with large text nothing is cut or folded onto another', async ({ page, u }) => {
    for (const [w, h, big] of [[844, 390, 0], [393, 760, 1], [320, 568, 0]]) {
      await page.setViewportSize({ width: w, height: h }); await page.goto(u(''));
      if (big) await page.addStyleTag({ content: 'html{font-size:200%}:root{--t-base:30px;--t-xs:24px}' });
      await openMenu(page);
      const bad = await page.evaluate(() => { const p = document.querySelector('.menu-pop'), out = p.scrollWidth > p.clientWidth + 1 ? ['wider than the drawer'] : []; let last = -1;
        for (const a of p.querySelectorAll('a')) { const r = a.getBoundingClientRect(); if (r.height < 44) out.push(`${a.textContent.trim()}: ${r.height}`); if (r.top < last - 1) out.push(`${a.textContent.trim()} over the one before`); last = r.bottom; } return out; });
      expect(bad, `${w}×${h}${big ? ' large text' : ''}`).toEqual([]);
      const last = page.locator('.menu-pop a').last(); await last.scrollIntoViewIfNeeded(); await expect(last).toBeInViewport();
      const x = await page.locator('header details.menu > summary').boundingBox(); expect(x.width).toBeGreaterThanOrEqual(44); expect(await page.evaluate(([a, b]) => !!document.elementFromPoint(a, b).closest('summary'), [x.x + x.width / 2, x.y + x.height / 2])).toBe(true);
    }
  });
});

test.describe('the sheets from the bottom', () => {
  test('the filters open at half the screen, are dragged away by their title and keep what was chosen', async ({ page, u }) => {
    await page.goto(u('#chains')); await settle(page);
    await openFilters(page);
    let b = await box(page, '#fsheet'); expect(b.h).toBeLessThanOrEqual(b.vh / 2 + 1); expect(Math.abs(b.y + b.h - b.vh)).toBeLessThan(2);
    await page.locator('#fsheet .fbtn[data-k="stage"][data-v="4"]').tap(); await settle(page);
    const t = await box(page, '#fsheet .fs-h'), mid = t.y + t.h / 2;
    await finger(page, [...line(150, mid, 150, mid + 220), ...line(150, mid + 220, 150, mid + 6)]); await settle(page);
    await expect(page.locator('#fsheet'), 'brought back it stays').toHaveClass(/open/); expect(await shift(page, '#fsheet')).toBe(0);
    await finger(page, line(150, b.vh - 130, 150, b.vh - 330)); await settle(page);
    await expect(page.locator('#fsheet'), 'a finger on the options scrolls them').toHaveClass(/open/);
    const c = await box(page, '#fsheet .fs-h');
    await finger(page, line(150, c.y + c.h / 2, 150, Math.min(c.y + 330, b.vh - 4))); await settle(page);
    await expect(page.locator('#fsheet')).not.toHaveClass(/open/); await expect(page.locator('#fsbg')).toBeHidden();
    await expect(page).toHaveURL(/stage=4/); await expect(page.locator('#fsheet .fbtn[data-k="stage"][data-v="4"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).not.toHaveClass(/sheet-open/);
  });
  test('Share opens at half the screen, grows when it is scrolled, and is dragged away by its title', async ({ page, u }) => {
    for (const [path, which] of [['chains/bitcoin/', 0], ['milestones/', 1]]) {
      await page.goto(u(path)); await settle(page);
      const btn = page.locator('main .share-b').nth(which), pop = page.locator('.share-pop:not([hidden])'), sel = '.share-pop:not([hidden])';
      const open = async () => { await btn.tap(); await expect(pop).toBeVisible(); await settle(page); };
      await open(); const y = await page.evaluate(() => scrollY);
      let b = await box(page, sel); expect(b.h, path).toBeLessThanOrEqual(b.vh / 2 + 1);
      for (const net of ['x', 'telegram']) await expect(pop.locator(`[data-net="${net}"]`), `${path}: ${net} without a scroll`).toBeInViewport({ ratio: 1 });
      await pop.locator('details.sp-txt > summary').tap(); await expect(pop, 'a part opened in it makes room').toHaveClass(/tall/); await settle(page);
      await pop.locator('.sp-x').tap(); await open(); await expect(pop, 'the next time it opens at half again').not.toHaveClass(/tall/);
      if (await pop.evaluate((e) => { e.scrollTop = 40; return e.scrollTop > 4; })) await expect(pop).toHaveClass(/tall/);
      await settle(page);
      await expect(pop.locator('.sp-x'), 'the close button stays while the rest scrolls').toBeInViewport({ ratio: 1 });
      await pop.evaluate((e) => { e.scrollTop = 0; }); await settle(page);
      b = await box(page, sel); let t = await box(page, `${sel} .sp-top`); const mid = t.y + t.h / 2;
      await finger(page, [...line(90, mid, 90, mid + 220), ...line(90, mid + 220, 90, mid + 6)]); await settle(page); await expect(pop, 'brought back it stays').toBeVisible(); expect(await shift(page, sel)).toBe(0);
      await finger(page, line(90, mid, 90, Math.min(mid + 420, b.vh - 4))); await expect(pop).toHaveCount(0); await expect(btn).toHaveAttribute('aria-expanded', 'false');
      expect(await page.evaluate(() => [scrollY, getComputedStyle(document.documentElement).overflowY]), 'the page behind has not moved and scrolls again').toEqual([y, 'visible']);
      await open(); await page.touchscreen.tap(150, 40); await expect(pop, 'a tap outside').toHaveCount(0);
      await open(); await page.goBack(); await expect(pop, 'Back').toHaveCount(0); await expect(btn).toBeVisible();
      await open(); await pop.locator('.sp-x').tap(); await expect(pop, 'the close button').toHaveCount(0);
    }
  });
  test('the order of the list is chosen in the same kind of sheet', async ({ page, u }) => {
    await page.goto(u('#chains')); await settle(page);
    const first = () => page.locator('#tbody tr.row').first().getAttribute('data-id'), was = await first(), sheet = page.locator('.dd-pop.dd-sheet');
    const open = async () => { await page.locator('#sortdd .dd-btn').tap(); await expect(sheet).toBeVisible(); await settle(page); };
    await open();
    const b = await box(page, '.dd-pop.dd-sheet'); expect(b.x).toBe(0); expect(b.w).toBe(b.vw); expect(Math.abs(b.y + b.h - b.vh)).toBeLessThan(2);
    await page.touchscreen.tap(150, 60); await expect(sheet).toHaveCount(0); expect(await first(), 'a tap outside changes nothing').toBe(was);
    await open(); const t = await box(page, '.dd-top'); await finger(page, line(150, t.y + 20, 150, b.vh - 6)); await expect(sheet).toHaveCount(0);
    await open(); await page.goBack(); await expect(sheet).toHaveCount(0); await expect(page.locator('#sortdd .dd-btn')).toBeVisible();
    await open(); await sheet.locator('[role=option][data-v="name"]').tap(); await expect(sheet).toHaveCount(0);
    await expect.poll(first).not.toBe(was); await expect(page).toHaveURL(/sort=name/);
    await open(); await expect(sheet.locator('[aria-selected="true"]')).toHaveAttribute('data-v', 'name');
    await expect(sheet.locator('[role=option]').first()).toBeInViewport();
  });
});

test.describe('one touch, one thing', () => {
  /* opened at #chains, the page goes back to the head of the list once, up to 0.6 s after a script has scrolled it (a finger's scroll is left alone):
     the row is brought to the middle again until it has stayed there for 0.7 s, then its place is read */
  const still = async (row) => { for (let k = 0; k < 8; k++) { await row.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); const y = () => row.evaluate((e) => Math.round(e.getBoundingClientRect().y)); const a = await y(); await row.page().waitForTimeout(700); if (await y() === a) return; } throw new Error('the row never stayed where it was scrolled to'); };
  // 0.7.45: held for half a second an iPhone sends no click: it picked the word nearest to the finger and the menu stayed
  test('a finger that rests on the dimmed page closes the menu and the filters, and no word there can be picked', async ({ page, u }) => {
    const rest = (sel) => page.locator(sel).evaluate((el) => { const cs = getComputedStyle(el), pick = cs.userSelect || cs.webkitUserSelect, t = { identifier: 1, target: el, clientX: 20, clientY: 400 }; for (const [k, on] of [['touchstart', [t]], ['touchend', []]]) { const e = new Event(k, { bubbles: true, cancelable: true }); Object.defineProperties(e, { touches: { value: on }, changedTouches: { value: [t] } }); el.dispatchEvent(e); } return pick; });
    await page.goto(u('')); await page.locator('header details.menu > summary').tap(); await expect(page.locator('.menu-pop')).toBeVisible();
    expect(await rest('header details.menu')).toBe('none'); await expect(page.locator('.menu-pop')).toBeHidden();
    await page.goto(u('#chains')); await settle(page); await page.locator('#fopen').tap(); await expect(page.locator('#fsheet')).toHaveClass(/open/); await settle(page);
    expect(await rest('#fsbg')).toBe('none'); await expect(page.locator('#fsheet')).not.toHaveClass(/open/);
  });
  test('a row of the list opens its chain wherever it is touched', async ({ page, u }) => {
    test.slow();
    for (const n of [0, 3]) {
      for (let i = 0; i < 7; i++) {
        await page.goto(u('#chains')); await settle(page);
        const row = page.locator('#tbody tr.row').nth(n), id = await row.getAttribute('data-id'); await still(row);
        /* five places in the row, then its small marks: the rank, the consensus, the status dot */
        const at = await row.evaluate((e, k) => { const r = e.getBoundingClientRect(), m = [e.querySelector('.rk'), e.querySelector('.sdot')]; if (k > 4) { const q = m[k - 5]; if (!q) return null; const s = q.getBoundingClientRect(); return [s.x + s.width / 2, s.y + s.height / 2]; } return [r.x + r.width * [.08, .3, .5, .75, .95][k], r.y + r.height * [.2, .5, .85, .5, .3][k]]; }, i);
        if (!at) continue;
        await page.touchscreen.tap(...at); await expect(page).toHaveURL(new RegExp(`/chains/${id}/`), { timeout: 60000 }); /* that it opens, not how fast it loads. Not waitForURL with "commit": when that signal comes before the wait begins, it waits for ever */
      }
    }
  });
  test('in the search window a finger on the results puts the keyboard away and keeps the words', async ({ page, u }) => {
    await page.goto(u('method/')); await page.locator('#hd-check').tap(); const q = page.locator('#fd-q'); await expect(q).toBeFocused();
    await q.fill('a'); await expect(page.locator('#fd-l [role=option]').first()).toBeVisible();
    const b = await box(page, '#fd-l'); await finger(page, line(150, Math.min(b.y + b.h - 30, 600), 150, b.y + 60)); await settle(page);
    await expect(q).not.toBeFocused(); await expect(page.locator('#fd')).toBeVisible(); await expect(q).toHaveValue('a');
    await q.tap(); await expect(q).toBeFocused(); await page.keyboard.type('l'); await expect(q).toHaveValue('al');
  });
  test('the mark and the name of a line about a chain open its page', async ({ page, u }) => {
    for (const p of ['ml-dsa/', 'quantum-resistant-privacy-coins/', 'did-ai-break-bitcoin/', 'edge-cases/', 'quantum-threat/']) {
      await page.goto(u(p)); await page.evaluate(() => document.querySelectorAll('details.fold-l').forEach((d) => { d.open = true; }));
      const off = await page.evaluate(() => [...document.querySelectorAll('.prose :is(ul,ol) img.cic, .qa-coin img.cic')].filter((i) => !(i.closest('a') || { getAttribute: () => '' }).getAttribute('href').includes('/chains/')).map((i) => i.closest('li, .qa-coin').textContent.trim().slice(0, 50)));
      expect(off, p).toEqual([]);
    }
    await page.goto(u('ml-dsa/')); const a = page.locator('.prose li a.li-c').first(), to = await a.getAttribute('href'); await a.locator('img').tap(); await page.waitForURL((x) => x.pathname === to);
    expect((await page.goBack(), await page.locator('.prose li a.li-c').count())).toBeGreaterThan(40);
    await expect(page.locator('.prose li').first().locator('a[href*="/chains/"]')).toHaveCount(2); // the question link stays
  });
  test('no box but the address one speaks of a name or an address: an iPhone would offer to fill in a contact', async ({ page, u }) => { // tried on a real one, 26 December: the words decide it, not the kind of box
    for (const p of ['', 'compare/', 'designers/', 'quantum-address-check/']) { await page.goto(u(p));
      const said = await page.locator('input:not([type=checkbox]):not([type=radio]):not([type=hidden])').evaluateAll((l) => l.filter((i) => i.id !== 'adr-in').map((i) => [i.id, i.placeholder, i.dataset.phS, i.getAttribute('aria-label'), i.name, ...[...(i.labels || [])].map((x) => x.textContent)].join(' ')));
      expect(said.filter((t) => /\b(?:name|address|email|phone)\b/i.test(t)), p || 'home').toEqual([]); }
  });
});

test('In the lists about chains no line begins with a closing bracket or a question mark', async ({ page, u }) => {
  for (const path of ['ml-dsa/', 'quantum-resistant-blockchains/']) {
    await page.goto(u(path)); await page.waitForSelector('html[data-app="ready"]');
    for (const w of [320, 360, 390, 430]) {
      await page.setViewportSize({ width: w, height: 760 });
      const bad = await page.evaluate(() => { const out = [], r = document.createRange();
        for (const li of document.querySelectorAll('ul.by-coin li')) { const t = document.createTreeWalker(li, NodeFilter.SHOW_TEXT); let mid = null, none = false; // none: Safari gives the first character of a new line no width and the place where the line before ended
          while (t.nextNode()) for (let i = 0; i < t.currentNode.length; i++) { r.setStart(t.currentNode, i); r.setEnd(t.currentNode, i + 1); const q = r.getClientRects()[0]; if (!q || !q.width) { none = !!q; continue; }
            const m = (q.top + q.bottom) / 2; if (mid !== null && !none && m - mid > 10 && /[〕\]？?]/.test(t.currentNode.data[i])) out.push(li.textContent.slice(0, 40)); mid = m; none = false; } }
        return [out, document.documentElement.scrollWidth - innerWidth]; });
      expect(bad, `${path} at ${w}`).toEqual([[], 0]);
    }
  }
});
