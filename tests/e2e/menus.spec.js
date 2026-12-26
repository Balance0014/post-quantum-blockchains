// 0.7.25: every <select> on a desktop opens the site's own menu (the sort menu's look and keys), never the system's grey list.
// 0.7.28 (老板 12-21: the iPhone's grey picker "和整个我们的风格完全不一致"): a phone gets the same menu as a sheet from the bottom of
// the screen. A long list has a search box and group headings.
const { test, expect } = require('./helpers');

test.describe('Menus: the site\'s own, on a desktop and as a sheet on a phone', () => {
  test('the scatter picker: a styled menu with families as headings, a search box, keys', async ({ page, u, phone }) => {
    test.skip(phone, 'the phone\'s sheet is the next test');
    await page.goto(u('designers/'));
    const sel = page.locator('#sigsz-choice');
    await expect(sel).toBeHidden();
    const btn = page.locator('#sig-sizes .ddsel .dd-btn');
    await expect(btn).toBeVisible();
    await btn.click();
    const pop = page.locator('#sig-sizes .dd-pop');
    await expect(pop).toBeVisible();
    // the site's surface and border, not the system's white list
    const look = await pop.evaluate((el) => { const s = getComputedStyle(el); return [s.backgroundColor, s.borderTopStyle, s.position]; });
    const surface = await page.evaluate(() => { const d = document.createElement('div'); d.style.background = 'var(--surface)'; document.body.appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; });
    expect(look).toEqual([surface, 'solid', 'fixed']);
    await expect(pop.locator('.dd-g')).toHaveCount(await page.evaluate(() => new Set(scatterPoints('main').map((p) => p.family)).size));
    const q = pop.locator('.dd-q');
    await expect(q).toBeFocused();
    await q.fill('falcon');
    const vis = pop.locator('[role=option]:visible');
    expect(await vis.count()).toBeGreaterThan(0);
    for (const t of await vis.allTextContents()) expect(t.toLowerCase()).toContain('falcon');
    const first = await pop.locator('[role=option].act').getAttribute('data-i');
    await page.keyboard.press('Enter');
    await expect(pop).toBeHidden();
    await expect(btn).toBeFocused();
    const v = await sel.evaluate((s, i) => s.options[+i].value, first);
    await expect(sel).toHaveValue(v);
    await expect(page.locator('#sigsz-sheet')).toBeVisible(); // the page's own change handler ran
    await expect(btn).toContainText(/falcon/i);
    // Escape closes without a choice
    await btn.press('ArrowDown');
    await expect(pop).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    expect(await sel.inputValue()).toBe(v);
  });

  test('on a phone a menu is a sheet from the bottom: the site\'s surface, 44px lines, families as headings; tap, ×, Escape and Back close it', async ({ page, u, phone }) => {
    test.skip(!phone, 'a phone');
    await page.goto(u('designers/'));
    const sel = page.locator('#sigsz-choice');
    await expect(sel).toBeHidden();
    const btn = page.locator('#sig-sizes .ddsel .dd-btn');
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    const pop = page.locator('.dd-pop.dd-sheet:not([hidden])');
    await expect(pop).toBeVisible();
    await expect(pop).toHaveAttribute('role', 'dialog');
    await expect(pop).toHaveAttribute('aria-label', /.+/);
    await expect(pop.locator('[role=listbox]')).toBeFocused(); // not the search box: no keyboard jumps up over the list
    await expect(page.locator('.dd-scrim')).toBeVisible();
    await pop.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished))); // it slides in (0.7.43)
    const vp = page.viewportSize(), box = await pop.boundingBox();
    expect(Math.round(box.width), 'as wide as the screen').toBe(vp.width);
    expect(Math.abs(box.y + box.height - vp.height), 'on the bottom edge').toBeLessThan(2);
    const surface = await page.evaluate(() => { const d = document.createElement('div'); d.style.background = 'var(--surface)'; document.body.appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; });
    expect(await pop.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(surface);
    await expect(pop.locator('.dd-g')).toHaveCount(await page.evaluate(() => new Set(scatterPoints('main').map((p) => p.family)).size));
    const hs = await pop.locator('[role=option]').evaluateAll((os) => os.slice(0, 8).map((o) => o.getBoundingClientRect().height));
    expect(Math.min(...hs), 'a line is a 44px target').toBeGreaterThanOrEqual(44);
    const o = pop.locator('[role=option]').nth(2), t = (await o.textContent()).trim();
    await o.click();
    await expect(page.locator('.dd-pop:not([hidden])')).toHaveCount(0);
    await expect(page.locator('.dd-scrim')).toBeHidden();
    await expect(page.locator('#sigsz-sheet')).toBeVisible(); // the page's own change handler ran
    await expect(btn).toContainText(t);
    await page.locator('#sigsz-sheet [data-sigszx]').click(); // (the point's own card, a sheet of the chart, closed again)
    await expect(page.locator('#sigsz-sheet')).toBeHidden();
    // Escape and × close it without a choice; the focus goes back to the button
    for (const how of ['Escape', 'x']) {
      await btn.click();
      await expect(pop).toBeVisible();
      if (how === 'Escape') await page.keyboard.press('Escape'); else await pop.locator('.dd-x').click();
      await expect(page.locator('.dd-pop:not([hidden])')).toHaveCount(0);
      await expect(btn).toBeFocused();
    }
    // Back closes it and stays on the page
    const at = page.url();
    await btn.click();
    await expect(pop).toBeVisible();
    await page.goBack();
    await expect(page.locator('.dd-pop:not([hidden])')).toHaveCount(0);
    expect(page.url()).toBe(at);
    await expect(sel).toHaveValue(await sel.inputValue());
  });

  test('a short list: arrows, type-ahead and a click', async ({ page, u, phone, lang }) => {
    test.skip(phone, 'the phone\'s sheet is tested above');
    await page.setViewportSize({ width: 600, height: 800 });
    await page.goto(u('make/?k=number'));
    const btn = page.locator('#mk-num-f .ddsel .dd-btn');
    await expect(btn).toBeVisible();
    await expect(page.locator('#mk-num')).toBeHidden();
    await btn.focus();
    await page.keyboard.press('Enter');
    const list = page.locator('#mk-num-f .dd-list');
    await expect(list).toBeFocused();
    await expect(page.locator('#mk-num-f .dd-q')).toHaveCount(0);
    const opts = page.locator('#mk-num-f [role=option]');
    const last = (await opts.last().textContent()).trim();
    await page.keyboard.press('End');
    await expect(opts.last()).toHaveClass(/act/);
    await page.keyboard.press('Home');
    if (lang === 'en') { // type-ahead: the letter typed moves to the next option that starts with it
      await page.keyboard.press(last[0]);
      await expect(page.locator('#mk-num-f [role=option].act')).toContainText(last[0]);
    }
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await btn.click();
    const id = await page.evaluate(() => document.querySelector('#mk-num').options[2].value);
    await opts.nth(2).click();
    await expect(page.locator('#mk-num')).toHaveValue(id);
    await expect(page).toHaveURL(new RegExp(`[?&]n=${id}(&|$)`));
  });

  // CI 0.7.25: Firefox on Linux reports no hovering pointer ((hover:none), no (pointer:fine)) while a mouse is in use, as a headless
  // browser can. That is a desktop, not a touch screen (nothing coarse, no touch points): it gets the site menu and the card beside the dot
  test('a desktop that reports no hovering pointer still gets the site menu and the card beside the dot', async ({ page, u, phone }) => {
    test.skip(phone, 'a touch screen gets the sheets');
    await page.addInitScript(() => {
      const mm = window.matchMedia.bind(window);
      window.matchMedia = (q) => { const n = q.replace(/\s+/g, ''); return /^\(hover:none\)$|^\(pointer:none\)$/.test(n) ? mm('(min-width:0px)') : /\(hover:hover\)|\(pointer:fine\)/.test(n) ? mm('(max-width:0px)') : mm(q); };
    });
    await page.goto(u('designers/'));
    expect(await page.evaluate(() => matchMedia('(hover:none)').matches && !matchMedia('(pointer:fine)').matches)).toBe(true);
    await expect(page.locator('#sigsz-choice')).toBeHidden();
    await expect(page.locator('#sig-sizes .ddsel .dd-btn')).toBeVisible();
    const pt = page.locator('.sigsz-pt').first();
    await pt.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await pt.locator('.sigsz-dot').click({ force: true });
    await expect(page.locator('#sigsz-sheet')).toHaveClass(/sigsz-pop/);
  });
});

// 0.7.41 (on a real iPhone, 12-25): a tap on a menu line can send one more click first, on <html> at (-1,-1). "Press elsewhere closes it"
// heard it, the menu shut, and the real press landed on the page under it. One rule in every page's head keeps that click from all of them
const stray = (page) => page.evaluate(() => { document.documentElement.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: -1, clientY: -1 })); });
test('The extra click at (-1,-1) that iPhone Safari sends closes nothing; a press elsewhere still does', async ({ page, u, phone }) => {
  await page.goto(u('chains/bitcoin/'));
  await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  const open = async () => {
    if (phone) { await page.locator('header details.menu > summary').click(); return page.locator('header .menu-pop'); }
    const b = page.locator('header .ng-b').first(); await b.click(); return page.locator(`#${await b.getAttribute('aria-controls')}`);
  };
  const elsewhere = () => page.locator('main h1').first().click({ position: { x: 2, y: 2 }, force: true });
  let pop = await open(); await expect(pop).toBeVisible();
  await stray(page); await expect(pop, 'the header menu').toBeVisible();
  if (phone) await page.locator('header details.menu > summary').click(); else await elsewhere();
  await expect(pop).toBeHidden();
  const share = page.locator('main .share-b').first();
  await share.click(); const panel = page.locator(`#${await share.getAttribute('aria-controls')}`);
  await expect(panel).toBeVisible();
  await stray(page); await expect(panel, 'the Share panel').toBeVisible();
  await page.keyboard.press('Escape'); await expect(panel).toBeHidden();
  // the 404 page carries its own header script: the same rule stands in its head
  await page.goto('/post-quantum-blockchains/no-such-page-0741/');
  if (!phone) { pop = await open(); await expect(pop).toBeVisible(); await stray(page); await expect(pop, 'the 404 page\'s menu').toBeVisible(); }
});
