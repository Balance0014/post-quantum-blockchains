// 0.7.34 (the owner, 12-24: "I added two chains and pressed Share: nothing happened"). Share had been tested on a page just opened and
// adding a chain had been tested by its table; nobody pressed Share after adding a chain. The rule, on every kind of page: a page that
// has been used works as one just opened. (1) after the page's own controls were used, Share opens and stays open and its link is the
// address the reader is at; (2) no listener on the whole page is set up twice (a second one undoes the first: open, then close).
const { test, expect } = require('./helpers');

// counts the listeners on window, document, <html> and <body>, by event and by the text of the function
const HOOK = () => {
  const L = new Map(), add = EventTarget.prototype.addEventListener, rem = EventTarget.prototype.removeEventListener;
  const whole = (t) => t === window || t === document || t === document.body || t === document.documentElement;
  const key = (t, ev, f, o) => [t === window ? 'window' : t === document ? 'document' : 'root', ev, typeof o === 'object' && o ? !!o.capture : !!o, String((f && f.handleEvent) || f)].join('|');
  EventTarget.prototype.addEventListener = function (ev, f, o) { const t = this || window; if (whole(t) && f && !(o && o.once)) { const k = key(t, ev, f, o); if (!L.has(k)) L.set(k, new Set()); L.get(k).add(f); } return add.call(t, ev, f, o); };
  EventTarget.prototype.removeEventListener = function (ev, f, o) { const t = this || window; if (whole(t) && f) { const s = L.get(key(t, ev, f, o)); if (s) s.delete(f); } return rem.call(t, ev, f, o); };
  window.__on = () => Object.fromEntries([...L].map(([k, s]) => [k, s.size]));
};
const ready = (page) => expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
const add = (id) => async (page) => { await page.locator('#cmp-q').fill(id); await page.locator('#cmp-q').press('Enter'); await expect.poll(() => new URL(page.url()).searchParams.get('c')).toContain(id); };
const press = (sel) => async (page) => { await page.locator(sel).first().click(); };
// path, what the reader does there (one step after another), whether the shared link is then the address itself
const USED = [
  ['compare/', [add('raqcoin'), press('[data-rm="bitcoin"]'), add('qrl')], true],
  ['compare/?c=ethereum,solana', [add('raqcoin'), add('qrl'), async (page) => { await page.goBack(); }], true],
  ['changes/', [press('.upd-tabs a[data-v="p"]'), press('.upd-tabs a[data-v="s"]')], false],
  ['x/', [async (page) => { await page.evaluate(() => { location.hash = 'm-2026-11'; }); }, async (page) => { await page.evaluate(() => { location.hash = 'x?c=solana'; }); }], false],
  ['attention/', [async (page) => { for (const i of [1, 2]) await page.locator('main [data-r]:visible, main [data-range]:visible, main .att-r button:visible').nth(i).click({ timeout: 3000 }).catch(() => {}); }], false],
];
for (const [path, steps, same] of USED) {
  test(`After its own controls were used, Share still opens and nothing on the page is set up twice: /${path}`, async ({ page, u }) => {
    await page.addInitScript(HOOK); await page.goto(u(path)); await ready(page);
    const share = page.locator('main .share-b:visible').first(), before = await page.evaluate(() => window.__on());
    let link = null, h1 = '';
    for (const [i, step] of steps.entries()) {
      await step(page); await page.waitForTimeout(500);
      await share.scrollIntoViewIfNeeded(); await share.click(); await page.waitForTimeout(400);
      await expect(share, `step ${i + 1}: Share is open`).toHaveAttribute('aria-expanded', 'true');
      const pop = page.locator('main .share-pop:visible').first(); await expect(pop, `step ${i + 1}: its panel shows`).toBeVisible();
      if (same) { const c = new URL(page.url()).searchParams.get('c'), link = new URL(await pop.getAttribute('data-u')); expect(link.searchParams.get('c'), `step ${i + 1}: the link is this comparison`).toBe(c); }
      /* the end of the way, not only the panel: its picture is drawn, and the link opens the same comparison */
      if (same && i === steps.length - 1) {
        await expect(pop.locator('.sp-img')).toHaveAttribute('data-ready', '1', { timeout: 15000 }); await expect(pop.locator('.sp-img img')).toHaveJSProperty('naturalWidth', 1200); await expect(pop.locator('.sp-wait')).toBeHidden();
        [link, h1] = [new URL(await pop.getAttribute('data-u')).search, await page.locator('h1').textContent()]; // (Firefox's innerText puts a line break at every <wbr>; what a reader copies has none)
      }
      await page.keyboard.press('Escape'); await expect(share).toHaveAttribute('aria-expanded', 'false'); await page.waitForTimeout(600);
    }
    const after = await page.evaluate(() => window.__on());
    const twice = Object.entries(after).filter(([k, n]) => n > 1 && n > (before[k] || 0)).map(([k, n]) => `${n}× ${k.slice(0, 160)}`);
    expect(twice, 'listeners on the whole page set up again').toEqual([]);
    if (link) { await page.goto(u(path.split('?')[0]) + link); await ready(page); await expect(page.locator('h1')).toHaveText(h1); }
  });
}

// 0.7.35 (the owner, 12-24: "I added chains, pressed Share, and the menus at the top no longer open"). The check above asked only about Share;
// the header bar was drawn again with each chain and its menus' listeners were lost. Every control of the header still answers after the page was used.
for (const [path, steps] of [...USED, ['make/?k=chain&c=bitcoin', [async (page) => { await page.locator('[data-mk][data-v="compare"]').first().click(); }]], ['fix/?c=btc', []], ['view/?stage=4', []]]) {
  test(`After the page was used, every menu and button at the top still answers: /${path}`, async ({ page, u, phone }) => {
    await page.goto(u(path)); await ready(page);
    for (const step of steps) { await step(page); await page.waitForTimeout(400); }
    const share = page.locator('main .share-b:visible').first(); if (await share.count()) { await share.click(); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await page.waitForTimeout(700); }
    const bs = page.locator('header.top button:visible, header.top summary:visible'), n = await bs.count(); expect(n).toBeGreaterThan(phone ? 0 : 1); // 0.7.44: at the top of a phone's page the menu alone; the theme switch is inside it
    const dead = [];
    for (let i = 0; i < n; i++) {
      const b = bs.nth(i), say = () => page.evaluate(() => [document.documentElement.dataset.theme, document.querySelectorAll('header.top [aria-expanded="true"], header.top details[open], dialog[open], [role="dialog"]:not([hidden])').length, [...document.querySelectorAll('.ng-pop, .menu-pop, dialog, [role="dialog"]')].filter((e) => e.checkVisibility()).length].join());
      const x = await say(); await b.click({ timeout: 4000 }); const did = await expect.poll(say, { timeout: 4000 }).not.toBe(x).then(() => true, () => false); if (!did) dead.push(((await b.getAttribute('aria-label')) || (await b.textContent())).trim().slice(0, 30));
      await page.keyboard.press('Escape'); await page.waitForTimeout(600);
    }
    expect(dead, 'pressed, and nothing happened').toEqual([]);
  });
}

// Every window that opens over a page: opened, a blank part of it pressed (nothing in it has the focus any more), then Escape closes it.
const OPENERS = 'header button[aria-haspopup], header button[aria-expanded][aria-controls], #app button[aria-haspopup], #app details.moref > summary, #app details.att-menu > summary';
for (const path of ['', 'x/', 'attention/', 'designers/', 'milestones/', 'compare/', 'make/', 'chains/solana/']) {
  test(`A window opened over the page closes with Escape after its blank part was pressed: /${path}`, async ({ page, u }) => {
    test.setTimeout(270_000); await page.goto(u(path)); await ready(page);
    const n = await page.evaluate((sel) => { const seen = {}; let k = 0; document.querySelectorAll(sel).forEach((e) => { const c = e.tagName + e.className; if (!e.checkVisibility() || (seen[c] = (seen[c] || 0) + 1) > 1) return; e.dataset.op = k++; }); return k; }, OPENERS);
    const stuck = [];
    for (let i = 0; i < n; i++) {
      const b = page.locator(`[data-op="${i}"]`); if (!(await b.isVisible().catch(() => false))) continue;
      // on a slow machine the row inside a sheet that is still sliding away counts as visible, and is gone a moment later: only a button that stays and cannot be pressed is a fault
      try { await b.click({ timeout: 8000 }); } catch (e) { if (!(await b.isVisible().catch(() => false))) continue; throw e; }
      await page.waitForTimeout(350);
      const isOpen = () => b.evaluate((e) => (e.tagName === 'SUMMARY' ? e.parentElement.open : e.getAttribute('aria-expanded') === 'true'));
      if (!(await isOpen())) continue;
      const at = await b.evaluate((e) => { const w = document.getElementById(e.getAttribute('aria-controls')) || (e.tagName === 'SUMMARY' ? e.nextElementSibling : null) || e.parentElement.querySelector('[role=listbox], [role=dialog]'); if (!w || !w.getClientRects().length) return null; const q = w.getBoundingClientRect();
        for (const fy of [0.01, 0.03, 0.5, 0.97, 0.99]) for (const fx of [0.5, 0.02, 0.98, 0.3]) { const x = q.left + q.width * fx, y = Math.max(3, Math.min(innerHeight - 3, q.top + q.height * fy)), h = document.elementFromPoint(x, y); if (h && w.contains(h) && !h.closest('button, a, input, summary, li, label, [role=option]')) return [x, y]; } return null; });
      if (at) { await page.mouse.click(at[0], at[1]); await page.waitForTimeout(150); }
      if (await isOpen()) { await page.keyboard.press('Escape'); await page.waitForTimeout(600); }
      if (await isOpen()) { stuck.push(await b.evaluate((e) => (e.id || e.className) + ' ' + (e.innerText || e.getAttribute('aria-label') || '').slice(0, 20))); await page.goto(u(path)); await ready(page); break; }
    }
    expect(stuck).toEqual([]);
  });
}

// Situations no test had (the table of 150, 12-24), each one walked to its end.
test('/make/: another chain picked: its text and links are there at once, never the last chain\'s while the picture is drawn; Enter picks in both boxes', async ({ page, u, lang }) => {
  await page.goto(u('make/?k=chain&c=bitcoin')); await ready(page); await expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 15000 });
  await page.evaluate(() => { const d = window.PQCards.draw; window.PQCards.draw = async (...a) => { await new Promise((r) => { setTimeout(r, 1500); }); return d(...a); }; }); // a slow drawing
  await page.locator('#mk-q').fill('Solana'); await page.locator('#mk-q').press('Enter'); await expect.poll(() => page.url()).toContain('c=solana');
  await expect(page.locator('#mk-dl')).toBeDisabled(); expect(await page.locator('#mk-text').inputValue()).toMatch(/\$SOL|Solana/); expect(decodeURIComponent(await page.locator('#mk-x').getAttribute('href'))).toContain('chains/solana/'); await expect(page.locator('#mk-land')).toHaveAttribute('href', /chains\/solana\//);
  await page.goto(u('make/?k=designer&p=vadim-lyubashevsky')); await ready(page); await page.locator('#mk-dz').fill('Rivain'); await page.locator('#mk-dz').press('Enter'); await expect.poll(() => page.url()).toContain('matthieu-rivain');
});
test('/compare/: two quick presses on × take both chains away', async ({ page, u }) => {
  await page.goto(u('compare/?c=bitcoin,ethereum,solana,qrl')); await ready(page);
  await page.evaluate(() => { const x = (id) => document.querySelector(`[data-rm="${id}"]`).click(); x('bitcoin'); setTimeout(() => x('ethereum'), 50); });
  await expect.poll(() => new URL(page.url()).searchParams.get('c')).toBe('solana,qrl');
});

/* 12-24: Enter over unfinished pinyin added a chain. One listener keeps every box from seeing the input method's keys, so every box is tried */
for (const [path, box] of [['compare/?c=ethereum,solana', '#cmp-q'], ['make/?k=chain&c=solana', '#mk-q'], ['', '#check-q'], ['changes/', '#fd-q']]) {
  test(`Enter over a Chinese word that is not finished chooses nothing: ${box}`, async ({ page, u }) => {
    await page.goto(u(path));
    if (box === '#fd-q') await page.locator('#hd-check').click();
    const q = page.locator(box), at = page.url();
    await q.fill('bitcoin');
    await page.waitForTimeout(300);
    const press = (init) => q.evaluate((e, i) => e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...i })), init);
    await press({ isComposing: true, keyCode: 229 }); await press({ keyCode: 229 }); // the second is Safari's
    await page.waitForTimeout(300);
    expect(page.url()).toBe(at);
    await expect(q).toHaveValue('bitcoin');
    await q.press('Enter'); // the word is finished: the same key now chooses
    await expect(page).toHaveURL(/bitcoin/);
  });
}

test('/compare/ on a phone: the names above the table lead to the chains\' pages', async ({ page, u, phone }) => {
  test.skip(!phone, 'phone only');
  await page.goto(u('compare/?c=ethereum,solana'));
  const a = page.locator('table.cmp thead a').nth(1);
  expect((await a.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await a.click();
  await expect(page).toHaveURL(/chains\/solana\/$/);
});

test('A title the page writes itself has its Chinese words marked too, so 抗量子 is never split', async ({ page, u, lang }) => {
  test.skip(lang !== 'zh', 'Chinese only');
  await page.goto(u('compare/?c=ethereum,solana'));
  const h = await page.locator('h1').innerHTML();
  expect(h).toMatch(/抗量子<wbr>/);
});
