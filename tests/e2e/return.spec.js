// 0.7.34 (the owner, 12-24: "it is Back again, we keep stepping into this one"): a reader who opens a list or a section, picks a tab or
// scrolls, goes to another page and comes back, or reloads, finds the page as they left it. The rule is the site's (PLACE in app.js),
// not a page's, so it is tested on one page of every kind with everything that page can open; a new kind of page goes into the list.
// Until 0.7.33 the home page did it for itself and the other pages did not: the Updates page lost its tab and its opened list.
const { test, expect, onPageClock } = require('./helpers');

const PAGES = ['', 'changes/', 'x/', 'milestones/', 'attention/', 'designers/', 'official/', 'compare/', 'method/', 'data/', 'listing/', 'make/', 'about/', 'chains/bitcoin/', 'chains/solana/', 'did-ai-break-bitcoin/'];
// a reload as the reader's key makes it: the test tool's own reload counts as a new visit in Firefox (navigation type "navigate")
const reload = async (page) => { await Promise.all([page.waitForNavigation(), page.evaluate(() => { setTimeout(() => location.reload(), 0); })]); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready'); };
const settled = (page) => onPageClock(page, 1900); // the place is put back in steps for up to 1.6 s

// everything on the page a reader can open or close where it stands (menus, sheets and tooltips are not kept: they close by design)
const look = (page) => page.evaluate(() => {
  const menu = '#fsheet, .share, [popover], dialog, [role=dialog], .att-menu, .moref, .fmore, #tbody';
  const shown = (e) => e.getClientRects().length > 0 && (!e.checkVisibility || e.checkVisibility()) && !e.parentElement.closest('details:not([open])'); // (what stands in a closed section has a box in Chromium)
  const b = [...document.querySelectorAll('#app button[aria-expanded]:not([aria-haspopup]):not([role])')].filter((e) => !e.closest(menu));
  const d = [...document.querySelectorAll('#app details')].filter((e) => !e.closest(menu));
  return { b: b.map((e) => (e.getAttribute('aria-expanded') === 'true' ? 1 : 0)), d: d.map((e) => (e.open ? 1 : 0)), bs: b.map(shown), ds: d.map(shown) };
});
// opens (or closes) up to four of each kind, by pressing them as a reader does; a list of one choice (the bars of a chart) is left at its last
async function open(page) {
  const press = async (kind, i) => page.evaluate(([kind, i]) => {
    const menu = '#fsheet, .share, [popover], dialog, [role=dialog], .att-menu, .moref, .fmore, #tbody';
    const all = [...document.querySelectorAll(kind === 'b' ? '#app button[aria-expanded]:not([aria-haspopup]):not([role])' : '#app details')].filter((e) => !e.closest(menu));
    const e = all[i], t = kind === 'b' ? e : e.querySelector('summary');
    t.scrollIntoView({ block: 'center' }); t.setAttribute('data-press', '1');
  }, [kind, i]).then(async () => { const t = page.locator('[data-press]').first(); await t.click({ timeout: 8000 }); await page.evaluate(() => document.querySelectorAll('[data-press]').forEach((x) => x.removeAttribute('data-press'))); });
  for (const kind of ['b', 'd']) {
    const s = await look(page), idx = s[kind + 's'].map((v, i) => (v ? i : -1)).filter((i) => i >= 0), pick = idx.length > 4 ? [idx[0], idx[1], idx[Math.floor(idx.length / 2)], idx[idx.length - 1]] : idx;
    for (const i of pick) if ((await look(page))[kind + 's'][i]) await press(kind, i);
  }
}
// a place in the lower half of the page: what stands at the top of the screen
const scrollDown = async (page) => { for (let i = 0; i < 3; i++) { await page.evaluate(() => scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * 0.6)); await page.waitForTimeout(150); } await page.waitForTimeout(400); };
const top = (page) => page.evaluate(() => { const c = [...document.querySelectorAll('#app h2, #app h3, #app li, #app summary, #app tr')].map((e) => [e, e.getBoundingClientRect()]).filter(([e, r]) => r.height && r.top >= 0 && r.top < innerHeight).slice(0, 3); return c.map(([e]) => e.textContent.trim().slice(0, 60)); });

for (const path of PAGES) {
  test(`Back, a reload and the language switch bring the page back as it was left: /${path}`, async ({ page, u }) => {
    test.setTimeout(270_000);
    await page.goto(u(path)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    await open(page); await scrollDown(page);
    const was = await look(page), seen = await top(page);
    await page.goto(u('disclaimer/')); await page.goBack(); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready'); await settled(page);
    const back = await look(page);
    expect([back.b, back.d], 'opened lists and sections after Back').toEqual([was.b, was.d]);
    if (seen.length) expect((await top(page)).some((t) => seen.includes(t)), `after Back the screen still shows ${JSON.stringify(seen)}`).toBe(true);
    await reload(page); await settled(page);
    const again = await look(page);
    expect([again.b, again.d], 'opened lists and sections after a reload').toEqual([was.b, was.d]);
    if (seen.length) expect((await top(page)).some((t) => seen.includes(t)), `after a reload the screen still shows ${JSON.stringify(seen)}`).toBe(true);
    // the language switch is the same page too: what was open is open in the other language, where the page has the same lists
    const from = page.url().split('#')[0]; await page.locator('#lang').evaluate((a) => a.click()); await page.waitForURL((x) => String(x).split('#')[0] !== from);
    await expect(page.locator('html')).toHaveAttribute('data-app', 'ready'); await settled(page);
    const other = await look(page);
    if (other.b.length === was.b.length && other.d.length === was.d.length) expect([other.b, other.d], 'opened lists and sections after the language switch').toEqual([was.b, was.d]);
    else test.info().annotations.push({ type: 'other lists in the other language', description: `${was.b.length}+${was.d.length} and ${other.b.length}+${other.d.length}` });
  });
}

// a view named by a plain "#name": the tab or the month is on after Back and after a reload, and the address says so
for (const [path, name, on] of [['changes/', '#progress', '.upd-tabs a[data-v="p"]'], ['changes/', '#stages', '.upd-tabs a[data-v="s"]']]) {
  test(`The tab ${name} of /${path} is still on after Back and after a reload`, async ({ page, u, phone }) => {
    await page.goto(u(path)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    await page.locator(on).click(); await expect(page.locator(on)).toHaveAttribute('aria-current', 'page');
    await page.evaluate(() => scrollTo(0, 900)); await page.waitForTimeout(500);
    for (const how of ['back', 'reload', 'back quickly']) {
      if (how === 'reload') await reload(page); else { await page.goto(u('disclaimer/')); await page.goBack(); }
      await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
      await expect(page.locator(on), how).toHaveAttribute('aria-current', 'page');
      if (how !== 'back quickly') await settled(page);
      await expect.poll(() => new URL(page.url()).hash, how).toBe(name);
    }
    /* the first tab again: the kept name does not come back into the address */
    await page.locator('.upd-tabs a[data-v=""]').click(); await settled(page);
    expect(new URL(page.url()).hash).toBe(''); await expect(page.locator('.upd-tabs a[data-v=""]')).toHaveAttribute('aria-current', 'page');
  });
}
test('A month picked on the posts page is still on after Back and after a reload', async ({ page, u }) => {
  await page.goto(u('x/')); const m = await page.locator('.xmon').nth(1).getAttribute('data-m');
  await page.goto(u('x/') + '#m-' + m); await reload(page);
  const on = () => page.evaluate(() => [...document.querySelectorAll('.xmon')].filter((e) => e.getClientRects().length).map((e) => e.dataset.m));
  await expect.poll(on).toEqual([m]); await page.evaluate(() => scrollTo(0, 900)); await page.waitForTimeout(500);
  await page.goto(u('disclaimer/')); await page.goBack(); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready'); await settled(page);
  expect(await on()).toEqual([m]); await reload(page); await settled(page); expect(await on()).toEqual([m]);
});
// the head of the page takes the "#name" off the address for 1.6 s; a reader who leaves in that time comes back to an address without it
for (const [path, name, sel, attr] of [['x/', '#m-2026-11', '.xmon', 'data-m'], ['changes/', '#stages', '.upd-tabs a[aria-current]', 'data-v']]) {
  test(`Reloaded and left at once, then Back: ${name} of /${path} is still on and the address says so`, async ({ page, u }) => {
    await page.goto(u(path) + name); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready'); await page.evaluate(() => scrollTo(0, 700)); await page.waitForTimeout(400);
    const on = () => page.evaluate(([s, a]) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => e.getAttribute(a)), [sel, attr]);
    const was = await on(); expect(was.length).toBe(1);
    await reload(page); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    for (const round of ['once', 'twice']) { await page.goto(u('disclaimer/')); await page.goBack(); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready'); await expect.poll(on, round).toEqual(was); }
    await settled(page); expect(new URL(page.url()).hash).toBe(name);
  });
}

// one search for every box: the same words, the same chain first
test('Every box that finds a chain finds the same one first', async ({ page, u, phone, lang }) => {
  const WORDS = [['btc', 'bitcoin'], ['ada', 'cardano'], ['doge', 'dogecoin'], ['kas', 'kaspa'], ['eth', 'ethereum']];
  await page.goto(u('')); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  for (const [w, id] of WORDS) { await page.locator('#check-q').fill(w); await expect(page.locator('#check-l li[data-id]').first(), `home: ${w}`).toHaveAttribute('data-id', id); }
  await page.goto(u('x/')); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  if (phone) await page.locator('#fopen').click();
  await page.locator('#pk-xc-b').click();
  const xs = await page.evaluate(() => [...document.querySelectorAll('#pk-xc-o [data-xc]')].map((o) => o.dataset.xc));
  for (const [w, id] of WORDS.filter(([, id]) => xs.includes(id))) { await page.locator('.fpick[data-pk="xc"] .pk-s').fill(w); await expect(page.locator('#pk-xc-o li:not([hidden])').first(), `posts: ${w}`).toHaveAttribute('data-xc', id); }
  if (phone) return; /* a phone's own list of suggestions is the browser's: it is given the ticker beside the name */
  for (const [path, box] of [['compare/', '#cmp-q'], ['make/', '#mk-q']]) {
    await page.goto(u(path)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    if (!(await page.locator(box).isVisible())) continue;
    for (const [w, id] of WORDS) { await page.locator(box).fill(w); await expect(page.locator('.dd-combo:not([hidden]) li[data-c]:not([hidden])').first(), `${path}: ${w}`).toHaveAttribute('data-c', id); }
  }
});
test('The compare box: a ticker adds the chain and the box is ready for the next; a name no chain has stays and is said', async ({ page, u, phone }) => {
  await page.goto(u('compare/') + '?c=bitcoin'); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  await page.locator('#cmp-q').fill('ada'); await page.locator('#cmp-q').press('Enter');
  await expect.poll(() => new URL(page.url()).searchParams.get('c')).toBe('bitcoin,cardano');
  if (!phone) await expect(page.locator('#cmp-q')).toBeFocused();
  await page.locator('#cmp-q').fill('zzzqqq'); await page.locator('#cmp-q').press('Enter');
  await expect(page.locator('#cmp-full')).toBeVisible(); await expect(page.locator('#cmp-full')).toContainText('zzzqqq'); await expect(page.locator('#cmp-q')).toHaveValue('zzzqqq');
  await page.locator('#cmp-q').fill('sol'); await expect(page.locator('#cmp-full')).toBeHidden();
});
test('The home box: what was said about one name is gone with the next, and is said once', async ({ page, u }) => {
  await page.goto(u('')); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  await page.locator('#check-q').fill('zzzqqq'); await page.locator('#check-q').press('Enter');
  await expect(page.locator('#check-x')).toBeVisible(); await expect(page.locator('#check-l')).toBeHidden();
  await page.locator('#check-q').fill('kas'); await expect(page.locator('#check-x')).toBeHidden(); await expect(page.locator('#check-l li[data-id]').first()).toHaveAttribute('data-id', 'kaspa');
});
