// 0.7.16: a button pressed (or a select changed) before app.js has come is done once when the script is ready, as the reader meant it;
// text typed early is kept and acted on; a link is never held back; and when app.js does not come, the page says so and links work.
// app.js is delayed by 3 s here (the route holds the request), the page is used while data-app is still "wait".
const { test, expect } = require('./helpers');

const holdApp = (page, ms) => page.route(/\/assets\/app\.js/, async (route) => { await new Promise((r) => setTimeout(r, ms)); route.continue().catch(() => {}); });
const early = async (page, u, path = '') => {
  page.noReadyWait = true;
  await page.goto(u(path), { waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('data-app', 'wait', { timeout: 1500 });
};
// a programmatic click goes through the same capture listener as a finger; the phone keeps its filters in a sheet, so the tap is sent to the button itself
const tap = (page, sel) => page.locator(sel).first().evaluate((b) => b.click());
const ready = (page) => expect(page.locator('html')).toHaveAttribute('data-app', 'ready', { timeout: 15000 });

test.describe('A tap before app.js is not lost', () => {
  // 0.7.45: the page's own jump to #chains counted as "the reader has scrolled away", and the first press did nothing
  test('Show all pressed as soon as it shows, on an address that jumps to the list', async ({ page, u, phone }) => {
    await holdApp(page, 1500);
    await early(page, u, '#chains');
    if (await page.locator('#showall').getAttribute('hidden') !== null) test.skip(true, 'nothing more to show');
    await tap(page, '#showall button');
    await ready(page);
    await expect(page.locator('#showall button')).toHaveAttribute('aria-expanded', 'true');
  });
  test('a filter pressed early is on, once, when the script is ready', async ({ page, u }) => {
    await holdApp(page, 3000);
    await early(page, u);
    await tap(page, '.fbtn[data-k="stage"][data-v="3"]');
    await ready(page);
    await expect(page.locator('.fbtn[data-k="stage"][data-v="3"]').first()).toHaveAttribute('aria-pressed', 'true'); // twice would have turned it off again
    const n = await page.locator('#tbody tr.row').count();
    expect(n, 'the table shows only the filtered chains').toBeGreaterThan(0);
    expect(n).toBeLessThan(+(await page.evaluate(() => window.PQ.chains.length)));
  });

  test('a sort pressed early gives the order of one press', async ({ page, u, browser }) => {
    await holdApp(page, 3000);
    await early(page, u);
    await tap(page, '.ledger th button[data-sort="name"]');
    await ready(page);
    const early1 = await page.locator('#tbody tr.row').evaluateAll((r) => r.slice(0, 12).map((x) => x.dataset.id));
    const again = await (await browser.newContext({ viewport: page.viewportSize() })).newPage(); await again.goto(u(''));
    await again.locator('html[data-app="ready"]').waitFor({ state: 'attached' });
    await again.locator('.ledger th button[data-sort="name"]').first().evaluate((b) => b.click());
    await again.waitForTimeout(400);
    const late1 = await again.locator('#tbody tr.row').evaluateAll((r) => r.slice(0, 12).map((x) => x.dataset.id));
    expect(early1).toEqual(late1);
    await again.context().close();
  });

  // 0.7.67: what is drawn and pressed like a button is one: a dot of the size chart, the space next to it, a "?" beside a heading
  for (const [what, near] of [['a dot of the size chart', 0], ['just beside a dot', 1]]) test(`${what} pressed early opens its card when the script is ready`, async ({ page, u }) => {
    await holdApp(page, 2500);
    await early(page, u, 'designers/');
    const at = await page.locator('.sigsz-pt:not(.sigsz-ref)').first().evaluate((g, near) => { g.scrollIntoView({ block: 'center' }); const r = (g.querySelector('.sigsz-dot') || g).getBoundingClientRect(); return [near ? r.right + 6 : r.left + r.width / 2, r.top + r.height / 2]; }, near);
    await page.waitForTimeout(300);
    await page.mouse.click(...at);
    await ready(page);
    await expect(page.locator('#sigsz-sheet')).toBeVisible();
  });
  test('the "?" beside a heading pressed early says what it has to say when the script is ready', async ({ page, u }) => {
    await holdApp(page, 2500);
    await early(page, u, 'chains/bitcoin/');
    await tap(page, '.term.i[role="button"]');
    await ready(page);
    await expect(page.locator('#pop')).toBeVisible();
  });

  test('Share pressed early opens its panel when the script is ready', async ({ page, u }) => {
    await holdApp(page, 3000);
    await early(page, u, 'chains/bitcoin/');
    await tap(page, '.share-b');
    await ready(page);
    await expect(page.locator('.share-b').first()).toHaveAttribute('aria-expanded', 'true');
  });

  test('the search shortcut pressed early opens the search when the script is ready', async ({ page, u, phone }) => {
    test.skip(phone, 'a keyboard shortcut');
    await holdApp(page, 3000);
    await early(page, u, 'chains/bitcoin/');
    await page.keyboard.press('ControlOrMeta+KeyK');
    await ready(page);
    await expect(page.locator('#fd')).toBeVisible();
    await expect(page.locator('#fd-q')).toBeFocused();
  });

  test('text typed early is kept and searched', async ({ page, u }) => {
    await holdApp(page, 3000);
    await early(page, u);
    await page.locator('#q').fill('bitcoin');
    await ready(page);
    await expect(page.locator('#q')).toHaveValue('bitcoin');
    await expect.poll(() => page.locator('#tbody tr.row').count()).toBeLessThan(+(await page.evaluate(() => window.PQ.chains.length)));
    await expect(page.locator('#tbody tr.row').first()).toContainText(/Bitcoin|比特币/);
  });

  for (const [path, box] of [['changes/', '#nw-q'], ['attention/', '#nw-q'], ['designers/', '#dzq-i']]) {
    test(`letters typed early into the box of ${path} are kept and answered (0.7.64)`, async ({ page, u }) => {
      await holdApp(page, 3000);
      await early(page, u, path);
      await page.locator(box).fill(path === 'designers/' ? 'Bernstein' : 'bitcoin');
      await ready(page);
      await expect(page.locator(box)).toHaveValue(path === 'designers/' ? 'Bernstein' : 'bitcoin');
      if (path !== 'designers/') await expect(page.locator('#nw-r')).toContainText(/Bitcoin|比特币/);
    });
  }

  test('a tap is not done when the reader has scrolled away before the script is ready', async ({ page, u }) => {
    await holdApp(page, 3000);
    await early(page, u);
    await tap(page, '.fbtn[data-k="stage"][data-v="3"]');
    await page.evaluate(() => { dispatchEvent(new Event(navigator.maxTouchPoints ? 'touchmove' : 'wheel')); scrollTo(0, 1200); }); // the reader's finger or wheel, not the page's own jump
    await ready(page);
    await expect(page.locator('.fbtn[data-k="stage"][data-v="3"]').first()).toHaveAttribute('aria-pressed', 'false');
  });

  test('a link works at once, with no script', async ({ page, u }) => {
    await holdApp(page, 6000);
    await early(page, u);
    await page.locator('a[href*="/method/"]').first().evaluate((a) => a.click());
    await expect(page).toHaveURL(/\/method\//);
  });
});

test.describe('app.js that does not come', () => {
  test('the failure line shows, links work, and the early tap is not done later by something else', async ({ page, u }) => {
    await page.route(/\/assets\/app\.js/, (route) => route.abort());
    await early(page, u);
    await tap(page, '.fbtn[data-k="stage"][data-v="3"]');
    await expect(page.locator('html')).toHaveAttribute('data-app', 'failed', { timeout: 15000 });
    await expect(page.locator('#pq-fail')).toBeVisible();
    // the page is not white: its title, the table written ahead of time and the data links are there
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('#tbody tr.row').first()).toBeVisible();
    expect((await page.locator('main').innerText()).length).toBeGreaterThan(500);
    await expect(page.locator('a[href$="chains.csv"], a[href*="/data/"]').first()).toBeAttached();
    await expect(page.locator('.fbtn[data-k="stage"][data-v="3"]').first()).toHaveAttribute('aria-pressed', 'false');
    await page.locator('a[href*="/method/"]').first().evaluate((a) => a.click());
    await expect(page).toHaveURL(/\/method\//);
  });
});

test('A name sent with Enter while the page is still arriving is looked up, not lost to a reload', async ({ page, u }) => {
  // 0.7.64: what keeps a form on its page stood at the end of the page. Sent before that line had arrived (a slow line: 13 of 40 tries on the published
  // site), the browser loaded the page again and the name was gone. Here it is sent the moment the form is in the page, before any script after it
  await page.addInitScript(() => {
    if (top !== window) return;
    sessionStorage.loads = +(sessionStorage.loads || 0) + 1;
    if (sessionStorage.loads !== '1') return;
    new MutationObserver((_, o) => {
      const b = document.querySelector('#dzq button[type=submit]');
      if (!b) return;
      o.disconnect(); sessionStorage.app = document.documentElement.getAttribute('data-app') || 'none';
      document.getElementById('dzq-i').value = 'Bernstein'; b.click();
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(u('designers/'));
  await expect(page.locator('#dz-res')).toContainText('Bernstein');
  expect(await page.evaluate(() => [sessionStorage.app, sessionStorage.loads]), 'sent before the end of the page, and loaded once').toEqual(['none', '1']);
});
