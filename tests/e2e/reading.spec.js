// 0.7.32: room to read on long pages (the 12-22 review, points 6 and 7; checklist item 98).
//  - A computer: running text is at most 680 px wide (it ran to 1,100), the contents list is a rail at its right that stays on the screen and marks the
//    section being read, and every table shows all its columns.
//  - A phone: the chapters are one row that stays under the header, instead of an "On this page" menu: always there, one line high, the chapter being
//    read marked and in view, every entry a finger's size, each leading to its section with its heading clear of the row.
//  - Nothing slides sideways from 320 to 1920 px, nor at doubled text; the row is worked with the keyboard.
const { test, expect } = require('./helpers');
const { scale, problems } = require('./bigtext');

const TEXT = ['about/', 'disclaimer/', 'method/', 'data/', 'edge-cases/', 'listing/', 'questions/', 'quantum-threat/', 'topics/', 'did-ai-break-bitcoin/', 'ml-dsa/', 'ethereum-layer-2/', 'quantum-resistant-privacy-coins/', 'quantum-address-check/'];
// two chapters need no list of them (app.js tocNav): topics/
const noList = async (page, p) => { if (await page.locator('nav.toc').count()) return false; expect(await page.locator('#app article h2[id]').count(), `/${p}: a page with more chapters has the list`).toBeLessThan(4); return true; };
const CHAINS = ['chains/bitcoin/', 'chains/ethereum/', 'chains/solana/', 'chains/whitechain/'];
const READ = 680;
const ART = ['quantum-threat/', 'did-ai-break-bitcoin/', 'ml-dsa/', 'ethereum-layer-2/', 'quantum-resistant-privacy-coins/']; // 0.7.60: a topic is an article, one column of 720 px, as the layout chosen for it has it
const readOf = (p) => (ART.includes(p) ? 720 : READ);

// The widest line of every running text on the page: a block whose own text takes two lines or more, outside tables and code
const lines = () => {
  document.querySelectorAll('#app details').forEach((d) => { d.open = true; });
  const block = (e) => { while (e && getComputedStyle(e).display.startsWith('inline')) e = e.parentElement; return e; }, by = new Map(), out = [];
  const w = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const n = w.currentNode; if (!n.nodeValue.trim() || n.parentElement.closest('table, .share-pop, nav, svg, script, style, pre')) continue;
    const e = block(n.parentElement), g = document.createRange(); g.selectNodeContents(n); by.set(e, [...(by.get(e) || []), ...g.getClientRects()]);
  }
  by.forEach((rs, e) => {
    const ln = []; rs.filter((r) => r.width > 1).forEach((r) => { const y = (r.top + r.bottom) / 2, l = ln.find((x) => Math.abs(x.y - y) < 10); if (l) { l.a = Math.min(l.a, r.left); l.b = Math.max(l.b, r.right); } else ln.push({ y, a: r.left, b: r.right }); });
    if (ln.length > 1) out.push([Math.round(Math.max(...ln.map((l) => l.b - l.a))), Math.round(Math.max(...ln.map((l) => l.b))), e.textContent.trim().slice(0, 50)]);
  });
  return out.sort((a, b) => b[0] - a[0]);
};

test.describe('Room to read on a computer', () => {
  test.beforeEach(({ phone }) => test.skip(phone, 'a wide screen'));

  test('Running text is at most 680 px wide, with the contents list at its right; no table hides a column', async ({ page, u }) => {
    test.setTimeout(240_000);
    for (const p of [...TEXT, ...CHAINS]) {
      await page.goto(u(p));
      const got = await page.evaluate(lines);
      if (p === 'topics/') { expect(await page.locator('#app article a').count(), 'the list of topics').toBeGreaterThanOrEqual(6); continue; } // cards, no running text
      expect(got.length, `/${p}: running text found`).toBeGreaterThan(0);
      expect(got.filter((x) => x[0] > readOf(p) + 1), `/${p}: text wider than ${readOf(p)} px`).toEqual([]);
      if (TEXT.includes(p) && p !== 'data/') expect(got[0][0], `/${p}: the text uses its column`).toBeGreaterThan(READ * 0.8);
      if (await noList(page, p)) continue;
      const r = await page.evaluate(() => { const t = document.querySelector('nav.toc').getBoundingClientRect();
        return { left: t.left, right: t.right, top: t.top, W: document.documentElement.clientWidth, wide: Math.max(...[...document.querySelectorAll('nav.toc')].map((n) => [...n.parentElement.children].filter((e) => e !== n && e.offsetParent).map((e) => e.getBoundingClientRect().right)).flat()),
          clipped: [...document.querySelectorAll('.tscroll, .scalebox')].filter((b) => b.offsetParent && b.scrollWidth > b.clientWidth + 1).map((b) => `${b.className}: ${b.scrollWidth} px of table in ${b.clientWidth}`) }; });
      expect(r.left, `/${p}: the contents list stands right of everything else`).toBeGreaterThanOrEqual(r.wide + 16);
      expect(r.right).toBeLessThanOrEqual(r.W);
      expect(r.top, `/${p}: from the first screen`).toBeLessThan(200);
      expect(r.clipped, `/${p}: a table wider than its box`).toEqual([]);
    }
  });

  test('The contents list stays on the screen and shows where the reader is, section by section', async ({ page, u }) => {
    for (const p of ['method/', 'edge-cases/', 'chains/ethereum/']) {
      await page.goto(u(p));
      const ids = await page.locator('nav.toc a').evaluateAll((as) => as.map((a) => a.getAttribute('href').slice(1)));
      expect(ids.length).toBeGreaterThan(5);
      for (const id of [...ids.slice(1), ids[1]]) { // every entry in turn, then back up: the one tapped is the one marked, where it lands
        await page.locator(`nav.toc a[href="#${id}"]`).click();
        await expect(page.locator('nav.toc a[aria-current="location"]'), `${p}#${id}`).toHaveAttribute('href', `#${id}`);
        await expect(page.locator('nav.toc a[aria-current="location"]')).toBeInViewport();
        const t = await page.evaluate(() => [document.querySelector('nav.toc a[aria-current]').getBoundingClientRect().top, document.querySelector('header.top').getBoundingClientRect().bottom]);
        expect(t[0], 'below the header').toBeGreaterThanOrEqual(t[1]);
      }
      // and without a tap: a section scrolled to its place takes the mark
      await page.evaluate((i) => { const e = document.getElementById(i); scrollTo({ top: e.getBoundingClientRect().top + scrollY - 90, behavior: 'instant' }); }, ids[3]);
      await expect(page.locator('nav.toc a[aria-current="location"]')).toHaveAttribute('href', `#${ids[3]}`);
      // 0.7.62: a heading in the top third of the screen is being read (on Bittensor's page it stood at 188 px of 900 with the entry before it lit)
      // (after a section taller than a third of the screen: the heading of a shorter one would still stand at the top, and keeps the mark)
      const third = await page.evaluate((all) => { const y = all.map((i) => document.getElementById(i).getBoundingClientRect().top + scrollY); const k = y.findIndex((v, n) => n > 0 && v - y[n - 1] > innerHeight / 3 && v < document.documentElement.scrollHeight - innerHeight);
        scrollTo({ top: y[k] - innerHeight / 3 + 20, behavior: 'instant' }); return all[k]; }, ids);
      expect(third, p).toBeTruthy();
      await expect(page.locator('nav.toc a[aria-current="location"]'), `${p}#${third} in the top third`).toHaveAttribute('href', `#${third}`);
    }
  });
});

test.describe('Chapters on a phone', () => {
  test.beforeEach(({ phone }) => test.skip(!phone, 'a phone'));
  const at = (page) => page.evaluate(() => { const n = document.querySelector('nav.toc'), r = n.getBoundingClientRect(), h = document.querySelector('header.top').getBoundingClientRect(), c = n.querySelector('a[aria-current]'), k = c && c.getBoundingClientRect();
    return { top: Math.round(r.top - h.bottom), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(innerWidth - r.right), cur: k ? [Math.round(k.left), Math.round(innerWidth - k.right)] : null, menus: n.querySelectorAll('select, .ddsel').length }; });

  test('One row that stays under the header whichever way the reader scrolls, the chapter being read marked and in view', async ({ page, u }) => {
    test.setTimeout(240_000);
    // the questions page opens with its list of questions on a phone, so it has no such row there (it has the rail on a computer)
    for (const p of [...TEXT.filter((x) => x !== 'questions/'), ...CHAINS]) {
      await page.goto(u(p));
      if (await noList(page, p)) continue;
      const place = await page.evaluate(() => { const n = document.querySelector('nav.toc'); return n.getBoundingClientRect().top + scrollY; });
      const end = await page.evaluate(() => document.querySelector('nav.toc').parentElement.getBoundingClientRect().bottom + scrollY - 200);
      const go = async (y) => { await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), y); await page.waitForTimeout(60); };
      for (const y of [0.3, 0.6, 0.9, 0.5].map((k) => Math.round(place + (end - place) * k))) {
        await go(y);
        const r = await at(page);
        expect(Math.abs(r.top), `/${p} at ${y}: right under the header`).toBeLessThanOrEqual(1);
        expect(r.h, `/${p}: one row, no taller than the menu it replaces`).toBeLessThanOrEqual(48);
        expect([r.left, r.right], `/${p}: from edge to edge`).toEqual([0, 0]);
        expect(r.menus).toBe(0);
        await expect.poll(async () => { const c = (await at(page)).cur; return !!c && c[0] >= -1 && c[1] >= -1; }, { message: `/${p} at ${y}: the chapter being read is in view in the row` }).toBe(true);
      }
    }
  });

  test('Every chapter is one tap away: a finger-sized entry whose words begin its heading, and the heading lands clear of the row', async ({ page, u }) => {
    for (const p of ['edge-cases/', 'about/', 'chains/ethereum/']) {
      await page.goto(u(p));
      const links = page.locator('nav.toc a');
      for (let i = 0; i < await links.count(); i++) {
        const a = links.nth(i), id = (await a.getAttribute('href')).slice(1), b = await a.boundingBox();
        expect(b.height, 'height').toBeGreaterThanOrEqual(44); expect(b.width, 'width').toBeGreaterThanOrEqual(36);
        await a.click();
        await expect.poll(() => new URL(page.url()).hash).toBe(`#${id}`);
        await expect.poll(() => page.evaluate((x) => { const e = document.getElementById(x), h = e.matches('h2') ? e : e.querySelector('h2') || e, n = document.querySelector('nav.toc').getBoundingClientRect(), r = h.getBoundingClientRect(); return r.top >= n.bottom - 1 && r.top < innerHeight; }, id), { message: `/${p}#${id}: its heading is on the screen, below the row` }).toBe(true);
        if (id !== 'ha-plan') { // (the first card of a chain page has no heading of its own)
          const [lab, head] = await page.evaluate((x) => { const f = (s) => s.replace(/\s*[（(][^（()）]*[)）]/g, '').replace(/\s+/g, ''); const e = document.getElementById(x); return [f(document.querySelector(`nav.toc a[href="#${x}"]`).textContent), f((e.matches('h2') ? e : e.querySelector('h2') || e).textContent)]; }, id);
          expect(head.startsWith(lab), `"${lab}" begins "${head}"`).toBe(true);
        }
      }
    }
  });

  test('With a keyboard: Tab goes through the chapters, the one in focus is on the screen, Enter goes there', async ({ page, u }) => {
    await page.goto(u('method/'));
    const links = page.locator('nav.toc a'), n = await links.count();
    await links.first().focus();
    await page.keyboard.press('Tab');
    const key = await links.nth(1).evaluate((e) => e === document.activeElement) ? 'Tab' : 'Alt+Tab'; // Safari on a Mac goes from link to link with Option+Tab
    if (key !== 'Tab') await links.first().focus();
    for (let i = key === 'Tab' ? 2 : 1; i < n; i++) await page.keyboard.press(key);
    await expect(links.last()).toBeFocused();
    await expect(links.last()).toBeInViewport({ ratio: 0.9 });
    await page.keyboard.press('Enter');
    await expect.poll(() => new URL(page.url()).hash).toBe(`#${(await links.last().getAttribute('href')).slice(1)}`);
    await expect(page.locator('nav.toc')).toHaveAttribute('aria-label', /.+/);
  });

  test('At doubled text the row is still one row of whole words, and nothing slides sideways', async ({ page, u }) => {
    for (const p of ['edge-cases/', 'ml-dsa/', 'chains/ethereum/']) {
      await page.goto(u(p));
      await page.evaluate(scale, { k: 2, min: 0 });
      await page.waitForTimeout(100);
      const r = await page.evaluate(() => { const n = document.querySelector('nav.toc'); return { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, h: n.getBoundingClientRect().height, H: innerHeight, cut: [...n.querySelectorAll('a')].filter((a) => a.scrollHeight > a.clientHeight + 1 || a.scrollWidth > a.clientWidth + 1).map((a) => a.textContent) }; });
      expect(r.page, `/${p}: ${(await page.evaluate(problems)).join('; ')}`).toBeLessThanOrEqual(0);
      expect(r.cut).toEqual([]);
      expect(r.h, `/${p}: under a fifth of the screen`).toBeLessThan(r.H / 5);
    }
  });
});

test('No sideways scroll on a page with contents, 320 to 1920 px', async ({ page, u, phone }) => {
  test.skip(phone, 'sets its own widths');
  test.setTimeout(240_000);
  for (const w of [320, 390, 640, 768, 1024, 1099, 1100, 1280, 1920]) {
    await page.setViewportSize({ width: w, height: 800 });
    for (const p of ['method/', 'data/', 'edge-cases/', 'chains/ethereum/']) {
      await page.goto(u(p));
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `/${p} at ${w} px`).toBeLessThanOrEqual(0);
      const row = await page.evaluate(() => document.querySelector('nav.toc').getBoundingClientRect().height);
      if (w < 1100) expect(row, `/${p} at ${w} px: one row`).toBeLessThanOrEqual(48);
    }
  }
});

// 0.7.41: the widths used to be measured with every fold shut, so what only a fold holds ran off a phone unseen (the designers' labels, a
// table of changes, links on the method page). Every fold and "show more" is opened first, then everything is held to its column.
const wide = () => {
  const skip = 'nav.toc, .anchor, .term.i, td a, th a, .menu, .att-menu, .moref, .share, .ddsel, .ng, #pop, .totop, #fd';
  document.querySelectorAll('main details').forEach((d) => { if (!d.closest(skip)) d.open = true; });
  document.querySelectorAll('main button[aria-expanded="false"]:not([aria-haspopup]):not([role=combobox])').forEach((b) => { if (!b.closest(skip) && b.getClientRects().length) b.click(); });
  const d = document.documentElement, W = d.clientWidth, out = [];
  if (d.scrollWidth > W) { // say which one: a part under 2 px out, or the unseen finger area of a link, is not in the list below
    const far = []; for (const e of document.querySelectorAll('body *')) { if (!e.checkVisibility()) continue; const r = e.getBoundingClientRect(); if (r.right > W + 0.2) far.push([r.right, e, '']); for (const q of ['::before', '::after']) { const s = getComputedStyle(e, q), x = r.right - parseFloat(s.right); if (!/none|normal/.test(s.content) && s.position === 'absolute' && x > W + 0.2) far.push([x, e, q]); } }
    out.push(`the page is ${d.scrollWidth} px wide in ${W}: ${far.sort((a, b) => b[0] - a[0]).slice(0, 3).map(([x, e, q]) => `${e.tagName.toLowerCase()}.${e.getAttribute('class')}${q} "${e.textContent.trim().slice(0, 24)}" to ${x.toFixed(1)}`).join(', ')}`);
  }
  for (const e of document.querySelectorAll('main *')) {
    if (e.closest(skip) || (e.closest('svg') && e.tagName !== 'svg') || !e.checkVisibility({ visibilityProperty: true })) continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    let box = e.parentElement; while (box.tagName !== 'MAIN' && !(box.matches('.card, .fig, .dcard, details, article, section, .page') && box.getClientRects().length)) box = box.parentElement;
    let held = false; for (let p = e; p && p !== box; p = p.parentElement) { const s = getComputedStyle(p); if ((p !== e && s.overflowX !== 'visible') || /fixed|absolute/.test(s.position)) { held = true; break; } }
    const c = box.getBoundingClientRect(), by = Math.round(Math.max(r.right - Math.min(c.right, W), Math.max(c.left, 0) - r.left));
    if (!held && by > 1) out.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} "${e.textContent.trim().slice(0, 30)}" out by ${by}`);
  }
  return out.slice(0, 6);
};
const WIDE = ['', 'method/', 'designers/', 'changes/', 'changes/2026-11/', 'attention/', 'x/', 'chains/bitcoin/', 'chains/qbit/', 'chains/neptune-privacy/', 'chains/blazar-bot-chain/', 'ml-dsa/', 'official/', 'milestones/', 'data/'];
test('With every fold open, nothing sticks out of its column at 320, 360 and 390 px', async ({ page, u, phone }) => {
  test.skip(!phone, 'phone widths');
  test.setTimeout(360000);
  const bad = [];
  for (const p of WIDE) {
    await page.setViewportSize({ width: 320, height: 800 });
    const res = await page.goto(u(p)); if (res && res.status() === 404) continue; // a chain that has since been listed or moved
    await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    for (const w of [320, 360, 390]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.evaluate(wide); // opens what is shut; measured once the layout has settled
      await page.waitForTimeout(150);
      let out = await page.evaluate(wide);
      for (let k = 0; k < 6 && out.length; k++) { await page.waitForTimeout(250); out = await page.evaluate(wide); } // on a busy machine the layout settles later; a real overflow stays
      if (out.length) bad.push(`/${p} at ${w}: ${out.join(' | ')}`);
    }
  }
  expect(bad).toEqual([]);
});

test('The scale menu of the attention chart: its choices are a finger wide and on the screen', async ({ page, u, phone }) => {
  test.skip(!phone, 'the narrow screen is where they shrank');
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(u('attention/'));
  await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  const m = page.locator('#app details.att-menu').first();
  await m.locator('summary').click();
  const bs = await m.locator('.att-menu-b button').evaluateAll((es) => es.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.width, r.right]; }));
  expect(bs.length).toBeGreaterThan(1);
  for (const [left, width, right] of bs) { expect(width).toBeGreaterThanOrEqual(44); expect(left).toBeGreaterThanOrEqual(0); expect(right).toBeLessThanOrEqual(320); }
});
