// 0.7.25: every <select> on a desktop opens the site's own menu (the sort menu's look and keys), never the system's grey list;
// on a phone the select is left as it is, so the phone's own picker opens. A long list has a search box and group headings.
const { test, expect } = require('./helpers');

test.describe('Menus: the site\'s own on a desktop, the system picker on a phone', () => {
  test('the scatter picker: a styled menu with families as headings, a search box, keys', async ({ page, u, phone }) => {
    await page.goto(u('designers/'));
    const sel = page.locator('#sigsz-choice');
    if (phone) {
      await expect(sel).toBeVisible();
      await expect(page.locator('#sig-sizes .ddsel')).toHaveCount(0);
      return;
    }
    await expect(sel).toBeHidden();
    const btn = page.locator('#sig-sizes .ddsel .dd-btn');
    await expect(btn).toBeVisible();
    await btn.click();
    const pop = page.locator('#sig-sizes .dd-pop');
    await expect(pop).toBeVisible();
    // the site's surface and border, not the system's white list
    const look = await pop.evaluate((el) => { const s = getComputedStyle(el), r = getComputedStyle(document.documentElement); return [s.backgroundColor, s.borderTopStyle, s.position]; });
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

  test('a short list: arrows, type-ahead and a click; "On this page" jumps', async ({ page, u, phone, lang }) => {
    test.skip(phone, 'a phone keeps the system picker');
    await page.setViewportSize({ width: 600, height: 800 }); // the jump menu shows on a narrow window
    await page.goto(u('edge-cases/'));
    const btn = page.locator('.toc .ddsel .dd-btn');
    await expect(btn).toBeVisible();
    await expect(page.locator('.toc select.tocsel')).toBeHidden();
    await btn.focus();
    await page.keyboard.press('Enter');
    const list = page.locator('.toc .dd-list');
    await expect(list).toBeFocused();
    await expect(page.locator('.toc .dd-q')).toHaveCount(0);
    const opts = page.locator('.toc [role=option]');
    const last = (await opts.last().textContent()).trim();
    await page.keyboard.press('End');
    await expect(opts.last()).toHaveClass(/act/);
    await page.keyboard.press('Home');
    if (lang === 'en') { // type-ahead: the letter typed moves to the next option that starts with it
      await page.keyboard.press(last[0]);
      await expect(page.locator('.toc [role=option].act')).toContainText(last[0]);
    }
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await btn.click();
    const id = await page.evaluate(() => document.querySelector('.toc select.tocsel').options[2].value);
    await opts.nth(1).click();
    await expect(page).toHaveURL(new RegExp('#' + id + '$'));
  });

  // CI 0.7.25: Firefox on Linux reports no hovering pointer ((hover:none), no (pointer:fine)) while a mouse is in use, as a headless
  // browser can. That is a desktop, not a touch screen (nothing coarse, no touch points): it gets the site menu and the card beside the dot
  test('a desktop that reports no hovering pointer still gets the site menu and the card beside the dot', async ({ page, u, phone }) => {
    test.skip(phone, 'a touch screen keeps the system picker and the sheet');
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
