// 0.7.16: search from anywhere. Cmd+K (Ctrl+K) on every page and the header's search button open one small dialog over the matcher the
// site's other search boxes use (chains by name, ticker, alias and pinyin, and the site's main pages). Checked: where it opens, what it
// finds, keys, focus (in, trapped, back where it was), what a screen reader is given, Back closes it, it does not open over another
// dialog, a phone gets a sheet at the top with 44 px targets, the key hint is for desktops only, nothing moves under reduced motion
// and nothing under the dialog shifts.
const { test, expect } = require('./helpers');

const PAGES = ['', 'chains/bitcoin/', 'method/', 'compare/', 'make/', 'changes/', 'data/', 'attention/', 'x/', 'designers/', 'view/stage-4/', 'milestones/'];
const OPEN = 'ControlOrMeta+KeyK';
const dlg = (page) => page.locator('#fd');

test.describe('Search from anywhere', () => {
  test('Ctrl or Cmd + K opens it on every kind of page, Esc closes it and puts focus back where it was', async ({ page, u }) => {
    for (const p of PAGES) {
      await page.goto(u(p));
      const lang = page.locator('#lang');
      await lang.focus();
      await page.keyboard.press(OPEN);
      await expect(dlg(page), p).toBeVisible();
      await expect(page.locator('#fd-q'), p).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(dlg(page), p).toBeHidden();
      await expect(lang, `${p}: focus returns`).toBeFocused();
    }
  });

  test('It finds chains by name, ticker, alias and pinyin, and the main pages, with the matcher of the other search boxes', async ({ page, u, lang }) => {
    await page.goto(u('chains/bitcoin/')); // a page that carries one chain: the index file answers
    await page.keyboard.press(OPEN);
    const q = page.locator('#fd-q');
    const first = async (t) => { await q.fill(t); await expect(page.locator('#fd-l [role=option]').first()).toBeVisible(); return (await page.locator('#fd-l [role=option]').first().innerText()).replace(/\s+/g, ' '); };
    expect(await first('bitcon')).toMatch(/Bitcoin|比特币/);
    expect(await first('eth')).toMatch(/Ethereum|以太坊/);
    expect(await first('matic')).toMatch(/Polygon|POL/);
    expect(await first('比特')).toMatch(/比特币|Bitcoin/);
    expect(await first('dilithium')).toBeTruthy();
    if (lang === 'zh') { expect(await first('bitebi')).toMatch(/比特币/); expect(await first('yitaifang')).toMatch(/以太坊/); }
    // a page
    await q.fill('method');
    await expect(page.locator('#fd-l [role=option]', { hasText: lang === 'zh' ? '方法' : 'Method' }).first()).toBeVisible();
    await q.fill('下载');
    await expect(page.locator('#fd-l [role=option]').first()).toContainText(lang === 'zh' ? '数据' : /./);
    // nothing found: it says so, with the way to ask for a listing, and no empty list
    await q.fill('asdfgh');
    await expect(page.locator('#fd-l .cl-none')).toContainText('asdfgh');
    await expect(page.locator('#fd-l [role=option]')).toHaveCount(0);
    await expect(page.locator('#fd-l .cl-none a').first()).toBeVisible();
    // the same words rank the same as the home page's box: the first hit for a ticker is that chain
    await q.fill('sol');
    await expect(page.locator('#fd-l [role=option]').first()).toContainText('Solana');
  });

  test('Arrow keys move, Enter opens, a typed exact name opens on Enter, a list of guesses does not', async ({ page, u }) => {
    await page.goto(u('method/'));
    await page.keyboard.press(OPEN);
    const q = page.locator('#fd-q');
    await q.fill('bitcoin');
    await page.keyboard.press('ArrowDown');
    const act = await q.getAttribute('aria-activedescendant');
    expect(act).toMatch(/^fd-o\d+$/);
    await expect(page.locator(`#${act}`)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowUp');
    const wrapped = await q.getAttribute('aria-activedescendant');
    expect(wrapped).not.toBe(act);
    await q.fill('solana');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/chains\/solana\/$/);
    // a guess: Enter opens nothing, the list stays
    await page.goto(u('method/'));
    await page.keyboard.press(OPEN);
    await page.locator('#fd-q').fill('bitcn');
    await page.keyboard.press('Enter');
    await expect(dlg(page)).toBeVisible();
    await expect(page).toHaveURL(/\/method\/$/);
  });

  test('Focus is trapped inside; the dialog is a modal dialog with a combobox and a listbox; the page behind is inert; the count is announced', async ({ page, u }) => {
    await page.goto(u(''));
    await page.keyboard.press(OPEN);
    const box = page.locator('#fd .fd-box');
    await expect(box).toHaveAttribute('role', 'dialog');
    await expect(box).toHaveAttribute('aria-modal', 'true');
    await expect(page.locator('#fd-q')).toHaveAttribute('role', 'combobox');
    await expect(page.locator('#fd-q')).toHaveAttribute('aria-controls', 'fd-l');
    await expect(page.locator('#fd-l')).toHaveAttribute('role', 'listbox');
    expect(await page.evaluate(() => ['header.top', 'main', 'footer.site'].every((s) => document.querySelector(s).inert))).toBe(true);
    await page.locator('#fd-q').fill('sui');
    await expect(page.locator('#fd-s')).toHaveText(/\d+/);
    await expect(page.locator('#fd-s')).toHaveAttribute('role', 'status');
    // Tab goes round: field, Close, field; Shift+Tab the other way
    const where = () => page.evaluate(() => document.activeElement.id || document.activeElement.className);
    expect(await where()).toBe('fd-q');
    await page.keyboard.press('Tab');
    expect(await where()).toMatch(/fd-x/);
    await page.keyboard.press('Tab');
    expect(await where()).toBe('fd-q');
    await page.keyboard.press('Shift+Tab');
    expect(await where()).toMatch(/fd-x/);
    for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => !!document.activeElement.closest('#fd'))).toBe(true); }
    await page.keyboard.press('Escape');
    expect(await page.evaluate(() => ['header.top', 'main', 'footer.site'].every((s) => !document.querySelector(s).inert))).toBe(true);
  });

  test('It does not open over another dialog', async ({ page, u, phone }) => {
    await page.goto(u(''));
    // the Share panel is a dialog
    await page.locator('.hero .share-b, .pg-share .share-b, .share-b').first().click();
    await expect(page.locator('.share-pop:not([hidden])').first()).toBeVisible();
    await page.keyboard.press(OPEN);
    await expect(dlg(page)).toBeHidden();
    await page.keyboard.press('Escape');
    // the phone's filter sheet
    if (phone) {
      await page.locator('#fopen').click();
      await expect(page.locator('#fsheet.open')).toBeVisible();
      await page.keyboard.press(OPEN);
      await expect(dlg(page)).toBeHidden();
    }
  });

  test('The header button opens it where it used to jump to the home page; the key is named in its tip; the button is 44 px on a phone', async ({ page, u, phone }) => {
    await page.goto(u('chains/bitcoin/'));
    const btn = page.locator('#hd-check');
    await expect(btn).toBeVisible();
    const here = page.url();
    await btn.click();
    await expect(dlg(page)).toBeVisible();
    expect(page.url()).toBe(here);
    await expect(page.locator('#fd-q')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(btn).toBeFocused();
    const hint = () => btn.evaluate((e) => ({ d: getComputedStyle(e, '::after').display, c: getComputedStyle(e, '::after').content, i: getComputedStyle(e, '::before').display }));
    const h = await hint();
    if (phone) {
      expect(h.c, 'no key hint on a phone').not.toMatch(/K/);
      expect(h.i, 'an icon in place of the words').toBe('block');
      const r = await btn.boundingBox();
      expect(r.width).toBeGreaterThanOrEqual(44);
      expect(r.height).toBeGreaterThanOrEqual(44);
      await expect(btn).toHaveAccessibleName(/./);
    } else {
      await expect(btn, '0.7.44: a button with words on it opens no tip; the key is named to a screen reader').toHaveAttribute('aria-keyshortcuts', 'Control+K Meta+K');
      await expect(btn).not.toHaveAttribute('data-tip', /./);
      expect(h.i, 'the search field keeps its magnifier on a desktop too (12-18 header restyle: a quiet field with the icon, the words and the key hint)').toBe('block');
    }
  });

  test('Back closes it, on a phone and on a desktop, and leaves the page where it was', async ({ page, u }) => {
    await page.goto(u('method/'));
    const url = page.url();
    await page.keyboard.press(OPEN);
    await expect(dlg(page)).toBeVisible();
    await page.goBack();
    await expect(dlg(page)).toBeHidden();
    expect(page.url()).toBe(url);
    // Esc leaves no step behind: one Back still leaves the site's page
    await page.keyboard.press(OPEN);
    await page.keyboard.press('Escape');
    await expect(dlg(page)).toBeHidden();
    expect(page.url()).toBe(url);
  });

  test('A link inside it (nothing found: how a project gets listed) shuts it before the page is left, so Back does not find it lying over the page', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    await page.keyboard.press(OPEN);
    await page.locator('#fd-q').fill('zzqqxxyy');
    const a = page.locator('#fd-l a[href*="/post-quantum-blockchains/"]:not([target="_blank"])').first();
    await expect(a).toBeVisible();
    await page.evaluate(() => addEventListener('pagehide', () => sessionStorage.setItem('zz-fd', String(document.getElementById('fd').hidden))));
    const from = page.url();
    await a.click();
    await expect.poll(() => page.url()).not.toBe(from);
    expect(await page.evaluate(() => sessionStorage.getItem('zz-fd'))).toBe('true');
    await page.goBack();
    await expect(page).toHaveURL(from);
    await expect(dlg(page)).toBeHidden();
  });

  test('On a phone it is a sheet across the top of the screen with the keyboard up; every row and button is 44 px', async ({ page, u, phone }) => {
    test.skip(!phone, 'phone only');
    await page.goto(u('chains/bitcoin/'));
    await page.locator('#hd-check').tap();
    await expect(dlg(page)).toBeVisible();
    await page.waitForTimeout(250);
    const vw = await page.evaluate(() => innerWidth), r = await page.locator('#fd .fd-box').boundingBox();
    expect(r.x).toBe(0);
    expect(Math.round(r.width)).toBe(vw);
    await expect.poll(async () => (await page.locator('#fd .fd-box').boundingBox()).y, 'it has come down').toBe(0);
    await expect(page.locator('#fd-q')).toBeFocused(); // focus is what raises the keyboard
    for (const sel of ['#fd .fd-x', '#fd-q', '#fd-l [role=option]']) {
      const b = await page.locator(sel).first().boundingBox();
      expect(b.height, sel).toBeGreaterThanOrEqual(43.5);
    }
    // a tap outside (on the shade under the sheet) closes it
    await page.touchscreen.tap(vw / 2, (await page.evaluate(() => innerHeight)) - 20);
    await expect(dlg(page)).toBeHidden();
  });

  test('On a desktop it is a small dialog in the middle of the screen', async ({ page, u, phone }) => {
    test.skip(phone, 'desktop only');
    await page.goto(u('chains/bitcoin/'));
    await page.keyboard.press(OPEN);
    await page.waitForTimeout(250);
    const vw = await page.evaluate(() => innerWidth), r = await page.locator('#fd .fd-box').boundingBox();
    expect(r.width).toBeLessThanOrEqual(600);
    expect(Math.abs(r.x + r.width / 2 - vw / 2)).toBeLessThan(2);
    expect(r.y).toBeGreaterThan(40);
    await page.mouse.click(5, 5); // the shade
    await expect(dlg(page)).toBeHidden();
  });

  test('Nothing under it shifts when it opens or closes; nothing moves with reduced motion; the index file is asked for once and only where the page lacks the chains', async ({ page, u }) => {
    const reqs = [];
    page.on('request', (r) => { if (/assets\/find\.json/.test(r.url())) reqs.push(r.url()); });
    await page.goto(u(''));
    await page.keyboard.press(OPEN);
    await expect(dlg(page)).toBeVisible();
    await page.keyboard.press('Escape');
    expect(reqs, 'the home page has every chain').toEqual([]);
    await page.goto(u('chains/bitcoin/'));
    const pos = () => page.evaluate(() => ['#lang', '#theme', 'h1'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(','); }).join(' | ') + ` ${document.documentElement.scrollWidth}`);
    const before = await pos();
    await page.keyboard.press(OPEN);
    await expect(dlg(page)).toBeVisible();
    await page.locator('#fd-q').fill('sol');
    await expect(page.locator('#fd-l [role=option]').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press(OPEN);
    await page.keyboard.press('Escape');
    expect(await pos()).toBe(before);
    expect(reqs.length).toBe(1);
    // reduced motion: no transition on the dialog
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.keyboard.press(OPEN);
    expect(await page.evaluate(() => ['#fd .fd-box', '#fd .fd-bg'].map((s) => getComputedStyle(document.querySelector(s)).transitionDuration).join())).toMatch(/^0s,0s$/);
  });

  test('A row names its stage next to the number (never "upgrading" beside a stage 0), in the dialog and in the home suggestions', async ({ page, u }) => {
    await page.goto(u(''));
    const names = await page.evaluate(() => L('stage_names'));
    const want = await page.evaluate(() => { const c = D.chains.find((x) => x.stage === 0 && x.category === 'needs_upgrade'); return { id: c.id, q: c.ticker, name: stageName(0) }; });
    await page.keyboard.press(OPEN);
    await page.locator('#fd-q').fill(want.q);
    const row = page.locator(`#fd-l [role=option][data-url*="/chains/${want.id}/"]`);
    await expect(row).toContainText(want.name);
    await expect(row).not.toContainText(/upgrading|升级中/);
    await page.keyboard.press('Escape');
    expect(names.length).toBe(6);
    await page.locator('#check-q').fill(want.q);
    const r2 = page.locator(`#check-l li[data-id="${want.id}"]`).first();
    await expect(r2).toContainText(want.name);
    await expect(r2).not.toContainText(/upgrading|升级中/);
  });
});
