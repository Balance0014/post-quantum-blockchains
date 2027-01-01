// 0.7.31 (P203): wherever a chain is named, its mark stands with its name: the project's logo, or a circle with its first letter
// at the same size and place when the site has no file for it. Never a stage digit in place of the mark.
const { test, expect, openEverything } = require('./helpers');
const fs = require('fs'), path = require('path');
const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/chains.json'), 'utf8'));
const NAMES = Object.fromEntries((raw.chains || raw).map((c) => [c.id, [c.name, c.zh_name].filter(Boolean)]));

// every link to a chain's page that says the chain's name, in the whole page (folded parts too): the names without a mark
const bare = (page) => page.evaluate((NAMES) => {
  const said = (t) => t.replace(/\u00a0/g, ' ').trim(), out = [];
  let n = 0;
  for (const a of document.querySelectorAll('main a[href*="/chains/"], #app a[href*="/chains/"]')) {
    const m = (a.getAttribute('href') || '').match(/\/chains\/([a-z0-9-]+)\/$/), names = m && NAMES[m[1]];
    if (!names || !names.some((x) => said(a.textContent).includes(x))) continue;
    n++;
    /* an answer list's entry starts with the mark, inside the link that is the chain's name (0.7.43), and ends with a link that is a question ("Is Zcash quantum resistant?") */
    const li = a.closest('.prose li'), first = li && li.firstElementChild, prev = (a.closest('.nmt') || a).previousElementSibling; /* .nmt: the home table's name with its dot */
    if (a.querySelector('.cic') || [first, prev].some((e) => e && (e.matches('.cic') || (e.matches('.li-c') && e.querySelector('.cic'))))) continue;
    out.push(`${m[1]}: "${said(a.textContent).slice(0, 60)}"`);
  }
  return { n, out };
}, NAMES);

for (const [p, least] of [['', 110], ['changes/', 60], ['milestones/', 25], ['designers/', 50], ['method/', 6], ['view/', 97], ['view/stage-4/', 5], ['compare/', 5],
  ['quantum-resistant-blockchains/', 25], ['ml-dsa/', 20], ['quantum-threat/', 3], ['chains/zcash/', 4], ['x/', 30]]) {
  test(`/${p}: every chain named carries its mark`, async ({ page, u, phone, lang }) => {
    test.skip(phone && lang === 'zh', 'the same page as the desktop\'s: the marks do not depend on the width');
    await page.goto(u(p));
    if (p === '') await openEverything(page); // 0.7.45: the six stages no longer list their chains, so the whole table is opened
    const { n, out } = await bare(page);
    expect(n, 'chains named').toBeGreaterThanOrEqual(least);
    expect(out).toEqual([]);
  });
}

test('A chain without a logo file gets its first letter in a circle of the same size, in the same place', async ({ page, u }) => {
  await page.goto(u('view/'));
  const r = await page.evaluate(() => { const at = (e) => { const a = e.closest('a').getBoundingClientRect(), b = e.getBoundingClientRect(); return [Math.round(b.left - a.left), Math.round(b.width), Math.round(b.height)]; };
    const let_ = [...document.querySelectorAll('.vw-list .cic.nic, table.early .cic.nic')]; /* the list by stage, and the table of early stages under it */
    const img = let_.map((e) => at(e.closest('.vw-list, table.early').querySelector('img.cic')));
    return { img, let_: let_.map(at), l: let_.map((e) => [e.dataset.l, e.closest('a').textContent.trim()]) }; });
  expect(r.let_, 'as the logos of the same list').toEqual(r.img);
  const D = await page.evaluate(() => window.PQ.chains.filter((c) => !c.icon).map((c) => c.name));
  expect(r.l.length).toBe(D.length); // exactly the chains whose file is missing
  for (const [l, t] of r.l) expect(l).toBe((D.includes(t) ? t : D.find((x) => x.charAt(0).toUpperCase() === l) || '?').charAt(0).toUpperCase());
});

test('A bar of the years chart lists its chains with logo, name and month; the undated ones stand under the chart', async ({ page, u, phone }) => {
  await page.goto(u(''));
  const want = await page.evaluate(() => { const l = window.PQ.chains.filter((c) => c.stage >= 4), y = l.filter((c) => c.since).map((c) => c.since.date.slice(0, 4)).sort().pop(); return { y, n: l.filter((c) => c.since && c.since.date.startsWith(y)).length, no: l.filter((c) => !c.since).length }; });
  const b = page.locator(`#fig-years [data-yr="${want.y}"]`);
  if (phone) await page.locator('#fig-years .mf-b').click(); // a phone opens a chart from its heading
  await b.click();
  const chips = page.locator('#yr-list .rc');
  await expect(chips).toHaveCount(want.n);
  await expect(page.locator('#yr-list .rc .cic')).toHaveCount(want.n);
  for (const t of await chips.allTextContents()) expect(t.trim(), 'no stage digit before the name').not.toMatch(/^[0-5]\D/);
  await expect(page.locator('#fig-years .und .cic')).toHaveCount(want.no);
});

test('The chart of first usable dates on /milestones/ names the chains it cannot draw, and why; its rings carry the marks', async ({ page, u, lang, phone }) => {
  await page.goto(u('milestones/'));
  const want = await page.evaluate(() => window.PQ.chains.filter((c) => c.stage >= 4 && !c.since).map((c) => c.id).sort());
  const drawn = await page.locator('#fig-since .pt').count(), live = await page.evaluate(() => window.PQ.chains.filter((c) => c.stage >= 4).length);
  expect(drawn + want.length, 'drawn and named make the whole').toBe(live);
  await expect(page.locator('#fig-since .plot')).toBeVisible(); // (the first chart of the page is open on a phone: a press on its heading would close it)
  // 0.7.38: names that found no room were left out with their marks: seven of the eleven chains before this year could not be told. Each mark is seen, on its own, inside the chart, over its own dot
  await page.locator('#fig-since .cum').scrollIntoViewIfNeeded();
  const m = () => page.locator('#fig-since .plot').evaluate((p) => {
    const box = p.getBoundingClientRect(), y = window.PQ.chains.filter((c) => c.stage >= 4 && c.since).map((c) => c.since.date.slice(0, 4)).sort().pop(), old = window.PQ.chains.filter((c) => c.stage >= 4 && c.since && c.since.date.slice(0, 4) < y).map((c) => c.id).sort();
    const at = [...p.querySelectorAll('.sl')].map((e) => { const i = e.querySelector('.cic'), r = i.getBoundingClientRect(), n = e.getBoundingClientRect(), card = JSON.parse(e.dataset.card).ci, dot = p.querySelector(`.pt[href*="/chains/${card}/"]`).getBoundingClientRect();
      return { id: card, seen: r.width >= 12 && getComputedStyle(e).visibility === 'visible' && n.left >= box.left - 8 && n.right <= box.right + 1 && n.top >= box.top - 1, over: n.bottom <= dot.top + 6 && n.left <= dot.right && n.right >= dot.left, r: [r.left, r.top, r.right, r.bottom] }; });
    const hit = at.flatMap((a, i) => at.slice(i + 1).filter((b) => Math.min(a.r[2], b.r[2]) - Math.max(a.r[0], b.r[0]) > 1 && Math.min(a.r[3], b.r[3]) - Math.max(a.r[1], b.r[1]) > 1).map((b) => `${a.id}/${b.id}`));
    return { old, ids: at.map((a) => a.id).sort(), bad: at.filter((a) => !a.seen || !a.over).map((a) => a.id), hit };
  });
  for (const w of phone ? [360, 390] : [1440, 1200]) {
    await page.setViewportSize({ width: w, height: 900 });
    await expect.poll(async () => { const r = await m(); return [r.ids.join() === r.old.join() && r.old.length > 5, ...r.bad, ...r.hit]; }, `${w} px: a mark for every chain before the year of the newest launch`).toEqual([true]);
  }
  // both halves say what they are, in the page's own numbers, side by side at the same height with one ground line; under each other on a phone
  const h = page.locator('#fig-since .cum-h');
  const n = await page.evaluate(() => { const c = window.PQ.chains, l = c.filter((x) => x.stage >= 4), nat = l.filter((x) => x.category === 'native').length, g = new Set(window.PQ.ahead.goals.map((x) => x.id)).size; return { all: c.length, live: l.length, nat, late: l.length - nat, tool: l.filter((x) => x.category !== 'native' && x.ht).length, goal: g, main: new Set(window.PQ.ahead.goals.filter((x) => /^(mainnet|default)$/.test(x.due)).map((x) => x.id)).size, rest: window.PQ.ahead.plan.length + window.PQ.ahead.none.length }; });
  const num = async (l) => ((await l.textContent()).match(/\d+/g) || []).map(Number);
  expect((await page.locator('#fig-since .cum-t td').allTextContents()).map(Number), 'live, a mainnet date, only an earlier date, none').toEqual([n.live, n.main, n.goal - n.main, n.rest]); // 0.7.39: "43 with a target date" counted dates for a proposal as dates for a launch; 0.7.61: a table of four rows, once
  expect(n.live + n.goal + n.rest).toBe(n.all); // the total stands once, in the scope above the table (0.7.40)
  expect(await num(page.locator('#fig-since .scope-l').first())).toEqual([n.all]);
  expect(await num(h.nth(0).locator('h3')), 'the number stands once, in the table above').toEqual([]);
  expect((await num(h.nth(0).locator('p'))), 'the native ones, then those added later: with a wallet or command to switch with, and without').toEqual([n.nat, n.late, n.tool, n.late - n.tool]); // 0.7.46: the later ones are told apart
  expect(await num(h.nth(1).locator('h3'))).toEqual([n.goal]);
  if (!phone) {
    const [a, b, p, g] = await Promise.all([h.nth(0), h.nth(1), page.locator('#fig-since .plot'), page.locator('#fig-since .goal-s').first()].map((x) => x.boundingBox()));
    expect(Math.abs(a.y - b.y), 'the two headings at one height').toBeLessThanOrEqual(1);
    expect(Math.abs(p.y + p.height - g.y - g.height), 'one ground line').toBeLessThanOrEqual(1.5);
  }
  expect(await page.locator('#fig-since .goal-d .cic').count(), 'a mark in every ring').toBe(await page.locator('#goal-rows > li').count());
  for (const f of ['#fig-since']) {
    const l = page.locator(`${f} .und`);
    await expect(l).toHaveCount(want.length ? 1 : 0);
    if (!want.length) continue;
    expect((await l.locator('a[href*="/chains/"]').evaluateAll((a) => a.map((x) => x.getAttribute('href').match(/\/chains\/([^/]+)/)[1]))).sort(), f).toEqual(want);
    await expect(l.locator('.cic')).toHaveCount(want.length);
    await expect(l).toContainText(lang === 'zh' ? '日期暂无出处' : 'we haven’t found a source for their start dates');
  }
});

test('Lists that open: the search suggestions, the chain filter and the card of a chart dot carry the mark', { tag: '@fit' }, async ({ page, u, phone }) => {
  await page.goto(u(''));
  await page.locator('#check-q').fill('co');
  const li = page.locator('#check-l [role=option][data-id]');
  await expect(li.first()).toBeVisible();
  expect(await page.locator('#check-l [role=option][data-id] .cic').count()).toBe(await li.count());
  await page.goto(u('milestones/'));
  expect(await page.evaluate(() => [...document.querySelectorAll('#fig-since .pt[data-card], #fig-since .goal-d[data-card]')].every((e) => !!JSON.parse(e.dataset.card).ci))).toBe(true);
  if (!phone) {
    await page.locator('#fig-since').scrollIntoViewIfNeeded();
    await page.locator('#fig-since .pt').last().hover();
    await expect(page.locator('#pop .pqc-t .cic')).toBeVisible();
    // 0.7.38: after 0.3 s the card any chain's name has took the place of this one, without the mark and the day; the check above looked at the first moment only
    const day = await page.locator('#fig-since .pt').last().evaluate((e) => JSON.parse(e.dataset.card).d);
    await page.waitForTimeout(1000);
    await expect(page.locator('#pop .pqc-t .cic')).toBeVisible();
    await expect(page.locator('#pop .pqc-d')).toHaveText(day);
    await expect(page.locator('#pop.hc')).toHaveCount(0);
    await page.goto(u('compare/'));
    await page.locator('#cmp-q').fill('s');
    const o = page.locator('.dd-combo [role=option]:visible');
    await expect(o.first()).toBeVisible();
    for (let i = 0; i < Math.min(5, await o.count()); i++) await expect(o.nth(i).locator('.cic')).toHaveCount(1);
  }
});

test('The 404 page\'s "Did you mean" names chains with their marks', async ({ page, u }) => {
  await page.goto(u('chains/bitcon-cash/'));
  const a = page.locator('.nf-r:visible .dym a');
  await expect(a.first()).toBeVisible();
  const n = await a.count();
  await expect(page.locator('.nf-r:visible .dym a .cic')).toHaveCount(n);
});

test('The home table: the dot stands right after the last word of the name, in every row; from 1200px on every name takes one line', { tag: '@fit' }, async ({ page, u, phone }) => {
  await page.goto(u(''));
  const all = page.locator('#showall button');
  if (await all.isVisible()) await all.click();
  for (const width of phone ? [430, 412, 390, 375, 360, 344] : [1200, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const got = await page.evaluate(() => [...document.querySelectorAll('#tbody tr.row')].filter((r) => r.offsetHeight).map((r) => {
      const a = r.querySelector('.nm'), d = r.querySelector('.sdot'), g = document.createRange();
      g.selectNodeContents(a);
      const q = [...g.getClientRects()].filter((x) => x.width > 1), last = q[q.length - 1], e = d && d.getBoundingClientRect(), mid = e && (e.top + e.bottom) / 2;
      return { name: a.textContent, lines: new Set(q.map((x) => Math.round(x.top))).size, off: !!e && (mid < last.top || mid > last.bottom || e.left < last.right - 1 || e.left > last.right + 40) };
    }));
    expect(got.length).toBeGreaterThan(90);
    expect(got.filter((x) => x.off).map((x) => x.name), `${width}px: the dot is on another line than the name's last word`).toEqual([]);
    if (!phone) expect(got.filter((x) => x.lines > 1).map((x) => x.name), `${width}px: names on two lines`).toEqual([]);
  }
});

/* 0.7.39: a small card that shows one thing and, half a second later, another (the 0.7.37 milestones card lost its mark this way) */
const CARD_PAGES = ['', 'milestones/', 'designers/', 'official/', 'attention/', 'x/', 'changes/', 'method/', 'compare/?c=bitcoin,ethereum,solana', 'quantum-resistant-blockchains/', 'ml-dsa/', 'edge-cases/', 'chains/bitcoin/', 'chains/zcash/', 'chains/quantaureum/', 'chains/blazar-bot-chain/'];
const TIPS = 'main [data-card], main [data-tip], main .term, main [data-def]';

for (const p of CARD_PAGES) {
  test(`/${p}: a card says the same after a second as at first`, async ({ page, u, phone, lang }) => {
    test.skip(phone, 'cards open under a resting pointer');
    test.skip(lang === 'zh', 'one language: the same script draws both');
    test.setTimeout(240_000);
    await page.goto(u(p));
    await page.waitForTimeout(500);
    const T = page.locator(TIPS), n = await T.count(), step = Math.max(1, Math.floor(n / 8));
    const said = () => page.evaluate(() => { const q = document.getElementById('pop'); return q && !q.hidden ? `${q.querySelectorAll('img, .cic, svg').length} ${q.innerText.replace(/\s+/g, ' ')}` : ''; });
    let seen = 0;
    for (let i = 0; i < n; i += step) {
      const e = T.nth(i);
      if (!(await e.isVisible())) continue;
      await page.mouse.move(2, 2);
      if (!(await e.scrollIntoViewIfNeeded({ timeout: 1000 }).then(() => e.hover({ timeout: 1000 })).then(() => true, () => false))) continue; // under another part of the page: not a place a pointer reaches
      await page.waitForTimeout(150);
      const a = await said();
      await page.waitForTimeout(900);
      const b = await said();
      if (a) { seen++; expect(b, `card ${i} of ${n}`).toBe(a); }
    }
    if (n > 8) expect(seen, 'cards seen').toBeGreaterThan(0);
  });
}

test('Timeline of mainnet launches: every dot shows its own card when the pointer stops on it', async ({ page, u, phone }) => {
  // 0.7.39: dots that stand close showed the neighbour's card; in Firefox still so when the pointer stopped at once
  test.skip(phone, 'a pointer; on a phone the tap is tested above');
  await page.goto(u('milestones/'));
  const pts = page.locator('#fig-since .pt'), n = await pts.count(), wrong = [];
  await page.locator('#fig-since .cum').scrollIntoViewIfNeeded(); await page.waitForTimeout(700);
  for (let i = 0; i < n; i++) {
    const b = await pts.nth(i).boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await page.mouse.move(x - 3, y + 40); await page.mouse.move(x, y, { steps: 3 }); await page.waitForTimeout(120);
    const got = await page.evaluate((k) => { const w = JSON.parse(document.querySelectorAll('#fig-since .pt')[k].dataset.card).t, q = document.getElementById('pop'); return !q.hidden && q.innerText.includes(w) ? '' : `${w}: ${q.hidden ? 'no card' : q.innerText.replace(/\s+/g, ' ').slice(0, 40)}`; }, i);
    if (got) wrong.push(got);
  }
  expect(n).toBeGreaterThan(30); expect(wrong).toEqual([]);
});

// 0.7.56: before the script had given the marks their places, they were seen in one heap over the chart
test('On /milestones/ no mark of the first chart is seen before it has its place', async ({ browser, baseURL, u }) => {
  const cx = await browser.newContext({ javaScriptEnabled: false, baseURL }), p = await cx.newPage();
  await p.goto(u('milestones/'));
  expect(await p.locator('#fig-since .sl').count()).toBeGreaterThan(5);
  await expect(p.locator('#fig-since .sl').filter({ visible: true })).toHaveCount(0);
  await expect(p.locator('#fig-since .pt').filter({ visible: true })).not.toHaveCount(0);
  await cx.close();
});
