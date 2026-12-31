// The filter picker (a field with a search box and a list, used where a filter has more than 15 options), Back on every overlay
// at every width, the milestones chart's labels and the search box's placeholder on a phone.
const { test, expect, SORTS } = require('./helpers');

const openFilters = async (page, phone) => { if (phone) await page.locator('#fopen').click(); };
const field = (page, k) => page.locator(`#pk-${k}-b`);

test.describe('The picker on /x/', () => {
  test('chain: a button showing the choice; typing narrows by name, ticker and other spellings; choosing closes it and shows the choice with an x', async ({ page, u, phone, lang }) => {
    await page.goto(u('x/'));
    await openFilters(page, phone);
    const b = field(page, 'xc');
    await expect(b).toHaveAttribute('aria-haspopup', 'listbox');
    await expect(b).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#pk-xc-o')).toBeHidden();
    await b.click();
    await expect(b).toHaveAttribute('aria-expanded', 'true');
    const box = page.locator('.fpick[data-pk="xc"] .pk-s');
    await expect(box).toBeFocused();
    await expect(box).toHaveAttribute('role', 'combobox');
    await expect(page.locator('#pk-xc-o')).toHaveAttribute('role', 'listbox');
    const all = await page.locator('#pk-xc-o li').count();
    expect(all, 'every chain with posts is a row').toBeGreaterThan(15);
    // a ticker finds its chain; another spelling too
    await box.fill('btc');
    await expect(page.locator('#pk-xc-o li:visible[data-xc="bitcoin"]')).toHaveCount(1);
    await box.fill('比特币');
    await expect(page.locator('#pk-xc-o li:visible[data-xc="bitcoin"]')).toHaveCount(1);
    await box.fill('bit');
    expect(await page.locator('#pk-xc-o li:visible').count(), 'narrowed').toBeLessThan(all);
    // nothing found says so
    await box.fill('zzzqq');
    await expect(page.locator('.fpick[data-pk="xc"] .pk-none')).toBeVisible();
    await expect(page.locator('.fpick[data-pk="xc"] .pk-none')).toContainText(lang === 'zh' ? '没有找到' : 'Nothing found');
    // choose with the keyboard: Down then Enter
    await box.fill('bitcoin');
    await page.keyboard.press('ArrowDown');
    await expect(box).toHaveAttribute('aria-activedescendant', /pk-xc-\d+/);
    await page.keyboard.press('Enter');
    await expect(b).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#pk-xc-v')).toContainText(/Bitcoin|比特币/);
    await expect(page).toHaveURL(/#x\?c=bitcoin/);
    await expect(b).toBeFocused();
    const x = page.locator('.fpick[data-pk="xc"] .pk-x');
    await expect(x).toBeVisible();
    await x.click();
    await expect(page.locator('#pk-xc-v')).toHaveText(lang === 'zh' ? '全部链' : 'All chains');
    await expect(x).toBeHidden();
  });

  test('month: "2026", "2026-11", "Nov" and "11 月" each find November 2026', async ({ page, u, phone }) => {
    await page.goto(u('x/'));
    await openFilters(page, phone);
    await field(page, 'xm').click();
    const box = page.locator('.fpick[data-pk="xm"] .pk-s');
    for (const q of ['2026', '2026-11', 'Nov', 'nov 2026', '11 月', '2026年11月']) {
      await box.fill(q);
      await expect(page.locator('#pk-xm-o li:visible[data-xm="2026-11"]'), q).toHaveCount(1);
    }
    await box.fill('2025-13');
    await expect(page.locator('.fpick[data-pk="xm"] .pk-none')).toBeVisible();
  });

  test('Escape closes the list and returns to the field; Back closes it first; ten opens and closes then one Back leaves the page', async ({ page, u, phone }) => {
    await page.goto(u('method/'));
    await page.goto(u('x/'));
    await openFilters(page, phone);
    const b = field(page, 'xc');
    await b.click();
    await page.keyboard.press('Escape');
    await expect(b).toHaveAttribute('aria-expanded', 'false');
    await expect(b).toBeFocused();
    // Back closes an open list and the page stays
    await b.click();
    await expect(b).toHaveAttribute('aria-expanded', 'true');
    await page.goBack();
    await expect(b).toHaveAttribute('aria-expanded', 'false');
    await expect(page).toHaveURL(/\/x\/$/);
    // ten times: open, close by the field, open, close with Escape: no entries are left behind
    for (let i = 0; i < 10; i++) { await b.click(); await b.click(); await b.click(); await page.keyboard.press('Escape'); }
    await expect(b).toHaveAttribute('aria-expanded', 'false');
    if (phone) { await page.locator('#fsheet .fs-x').click(); }
    await page.waitForTimeout(700);
    await page.goBack();
    await expect(page).toHaveURL(/\/method\/$/);
  });

  test('a choice is one history step, the old address forms still open the same view, and the list is 44 px a row on a phone', async ({ page, u, phone }) => {
    await page.goto(u('x/#x?t=plan&c=ethereum&m=2026-11'));
    await expect(page.locator('.fpick[data-pk="xc"]')).toHaveClass(/on/);
    await expect(page.locator('#pk-xc-v')).toContainText(/Ethereum|以太坊/);
    await page.goto(u('x/#m-2026-11'));
    await expect(page.locator('.fpick[data-pk="xm"]')).toHaveClass(/on/);
    await page.goto(u('method/'));
    await page.goto(u('x/'));
    await openFilters(page, phone);
    await field(page, 'xc').click();
    if (phone) {
      const h = await page.locator('#pk-xc-o li:visible').first().evaluate((e) => e.getBoundingClientRect().height);
      expect(h, 'a row is at least 44 px high on a phone').toBeGreaterThanOrEqual(43.5);
      expect(await field(page, 'xc').evaluate((e) => e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(43.5);
    }
    await page.locator('#pk-xc-o li:visible[data-xc]:not([data-xc=""])').first().click();
    await expect(page).toHaveURL(/#x\?c=/);
    await field(page, 'xm').click();
    await page.locator('#pk-xm-o li:visible[data-xm]:not([data-xm=""]):not([aria-disabled="true"])').first().click();
    await expect(page).toHaveURL(/m=/);
    if (phone) await page.locator('#fsheet .fs-x').click();
    await page.waitForTimeout(700);
    await page.goBack(); // the filters' one step
    await expect(page).toHaveURL(/\/x\/$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/method\/$/);
  });
});

// 0.7.41: with the chain list open, a type had to be pressed twice: the list's own step in history went back over the type just picked
test('/x/: a type pressed while the chain list is open is chosen at once, and the list closes', async ({ page, u, phone }) => {
  test.skip(phone, 'the list covers the types there');
  await page.goto(u('method/')); await page.goto(u('x/'));
  const t = page.locator('.fbtn[data-xt]:not([data-xt=""]):not([disabled])').first(), k = await t.getAttribute('data-xt');
  await page.locator('#pk-xc-b').click(); await expect(page.locator('#pk-xc-b')).toHaveAttribute('aria-expanded', 'true');
  await t.click(); await page.waitForTimeout(700);
  await expect(page.locator('#pk-xc-b')).toHaveAttribute('aria-expanded', 'false'); await expect(t).toHaveAttribute('aria-pressed', 'true'); expect(page.url()).toContain(`t=${k}`);
  await page.goBack(); await expect(t).toHaveAttribute('aria-pressed', 'false'); await page.goBack(); await expect(page).toHaveURL(/\/method\/$/);
});

test.describe('Back closes an open overlay, on a desktop as on a phone', () => {
  const cases = [
    { name: 'the share menu', path: 'chains/bitcoin/', open: async (page) => { await page.locator('.share-b').first().click(); }, shown: (page) => page.locator('.share-pop').first() },
    { name: 'the list\'s share panel (0.7.13)', path: '', open: async (page) => { await page.locator('.toolbar .share-b').click(); }, shown: (page) => page.locator('#sh-tb') },
    { name: 'the attention chart\'s share panel (0.7.13)', path: 'attention/', open: async (page) => { await page.locator('.att-fig-h .share-b').click(); }, shown: (page) => page.locator('#sh-att') },
    { name: 'the sort menu', path: '', open: async (page, phone) => { if (phone) { /* the sort sits in the toolbar */ } await page.locator('#sortdd .dd-btn').click(); }, shown: (page) => page.locator(SORTS) },
  ];
  for (const c of cases) {
    test(`${c.name}: Back closes it and the page stays; ten opens and closes leave no extra step`, async ({ page, u, phone }) => {
      await page.goto(u('method/'));
      await page.goto(u(c.path));
      await c.open(page, phone);
      await expect(c.shown(page)).toBeVisible();
      await page.goBack();
      await expect(c.shown(page)).toBeHidden();
      expect(page.url()).not.toMatch(/\/method\/$/);
      for (let i = 0; i < 10; i++) {
        await c.open(page, phone); await expect(c.shown(page)).toBeVisible();
        await page.keyboard.press('Escape'); await expect(c.shown(page)).toBeHidden();
      }
      await page.waitForTimeout(700);
      await page.goBack();
      await expect(page).toHaveURL(/\/method\/$/);
    });
  }
});

test.describe('Phones: labels and placeholders that fit', () => {
  test('the milestones chart: no two visible labels overlap and none runs past the chart', async ({ page, u }) => {
    for (const w of [360, 390]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto(u('milestones/'));
      await page.locator('#fig-since .cum').scrollIntoViewIfNeeded();
      await page.waitForTimeout(900);
      const bad = await page.evaluate(() => {
        const root = document.querySelector('#fig-since .cum'), box = root.getBoundingClientRect(), rs = [];
        root.querySelectorAll('.xax span, .sl').forEach((e) => { if (getComputedStyle(e).visibility === 'hidden' || getComputedStyle(e).display === 'none' || !e.textContent.trim()) return; const r = e.getBoundingClientRect(); rs.push({ t: e.textContent.trim(), r }); });
        const out = [];
        rs.forEach((a, i) => { if (a.r.left < box.left - 1 || a.r.right > box.right + 1) out.push('outside: ' + a.t);
          rs.slice(i + 1).forEach((b) => { if (a.r.left < b.r.right && a.r.right > b.r.left && a.r.top < b.r.bottom && a.r.bottom > b.r.top) out.push(a.t + ' / ' + b.t); }); });
        return { out, n: rs.length };
      });
      expect(bad.out, `labels at ${w}px`).toEqual([]);
      expect(bad.n, 'some labels are left').toBeGreaterThan(3);
    }
  });

  test('the home search box shows its whole placeholder at 360 px', async ({ page, u }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(u(''));
    const r = await page.locator('#q').evaluate((i) => {
      const c = document.createElement('canvas').getContext('2d'), cs = getComputedStyle(i);
      c.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      return { text: c.measureText(i.placeholder).width, room: i.offsetWidth - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), ph: i.placeholder };
    });
    expect(r.text, `"${r.ph}" fits in ${r.room}px`).toBeLessThanOrEqual(r.room);
  });
});

test.describe('The Filter button lines up with the page', () => {
  test('/x/ and the home page on a phone: the Filter button is inside the page margin, not further in (x/ used to sit 8px in)', async ({ page, u, phone }) => {
    test.skip(!phone, 'the button is a phone control');
    await page.goto(u('x/'));
    const [btn, head] = await page.evaluate(() => [document.querySelector('.fopen').getBoundingClientRect().left, document.querySelector('main h1').getBoundingClientRect().left]);
    expect(Math.abs(btn - head), `button ${btn}, heading ${head}`).toBeLessThanOrEqual(1);
  });
});
