// Phones and desktops get the same product (改单 0.7.4 手机电脑, 12-09): the same sections in the same order, the same
// default order of the lists (first 20 entries) and the same filter options; only the layout differs (a table on a desktop,
// cards on a phone, the filters in a "Filter" sheet on a phone). Each page is read at 390 px and at 1280 px, English and
// Chinese (the en-desktop and zh-desktop projects), and the two readings must match.
const { test, expect } = require('./helpers');
const DATA = require('../../data/chains.json').chains;

const PAGES = ['', 'chains/bitcoin/', 'milestones/', 'x/', 'attention/', 'method/'];

// what a reader gets on a page, layout aside
const read = (page) => page.evaluate(() => {
  const shown = (e) => !!e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  // a section counts when its heading is on the page (a folded block still shows its heading); the sticky contents menu,
  // the filter sheet and the header are layout
  const heads = [...document.querySelectorAll('main h2, main h3.xmh')].filter((h) => !h.closest('.fsheet, .toc, header, .menu') && shown(h)).map((h) => h.textContent.replace(/\s+/g, ' ').trim());
  const rows = [...document.querySelectorAll('#tbody tr.row[data-id]')].slice(0, 20).map((r) => r.dataset.id);
  const posts = [...document.querySelectorAll('#xlist li[data-t]')].slice(0, 20).map((l) => `${l.dataset.c}:${l.dataset.t}`);
  const filters = [...document.querySelectorAll('.fbtn')].map((b) => Object.entries(b.dataset).filter(([k]) => /^(k|v|xt|xc|xm)$/.test(k)).map(([k, v]) => `${k}=${v}`).join('&')).filter(Boolean);
  return { heads, rows, posts, filters };
});

test.describe('Phone and desktop: same content, order and filters', () => {
  for (const p of PAGES) {
    test(`/${p}: sections, default order (first 20) and filter options are the same at 390 px and 1280 px`, async ({ page, u, phone, browserName }) => {
      test.skip(phone || browserName !== 'chromium', 'one run per language: the test sets both widths itself');
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(u(p));
      const desk = await read(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(u(p));
      const ph = await read(page);
      expect(desk.heads.length, 'the page has sections').toBeGreaterThan(0);
      expect(ph.heads, 'sections, in order').toEqual(desk.heads);
      expect(ph.rows, 'the table\'s default order, first 20').toEqual(desk.rows);
      expect(ph.posts, 'the post list\'s order, first 20').toEqual(desk.posts);
      expect(ph.filters, 'filter options').toEqual(desk.filters);
    });
  }

  // the one default order (改单 0.7.4 手机电脑 1): big chains first by market-cap rank; chains with no rank after them, by
  // stage, then the newest milestone; in every group, on both widths
  test('Home table: chains that need upgrading are in market-cap order (the other groups: sort-rules.spec.js)', async ({ page, u, browserName }) => {
    test.skip(browserName !== 'chromium', 'the order comes from the data, the same in every engine');
    await page.goto(u(''));
    const rows = await page.evaluate(() => {
      const by = Object.fromEntries(window.PQ.chains.map((c) => [c.id, c]));
      return [...document.querySelectorAll('#tbody tr.row[data-id]')].map((r) => by[r.dataset.id]).map((c) => ({ id: c.id, cat: c.category, rank: c.rank, stage: c.stage, last: c.prog.last ? c.prog.last.date : '' }));
    });
    expect(rows.length).toBeGreaterThan(0);
    const bad = [];
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i];
      if (a.cat !== b.cat || a.cat !== 'needs_upgrade') continue; // 0.7.16: only this group is ordered by market cap; the other two have their own rule (sort-rules.spec.js)
      const ar = a.rank || 9999, br = b.rank || 9999;
      if (ar > br) bad.push(`${a.id} (#${a.rank}) before ${b.id} (#${b.rank})`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
    // the stage 4–5 card lists its chains in the same order, by today's ranks in the page data (the daily patrol moves
    // them, so no chain is named here)
    const use = await page.evaluate(() => {
      const by = Object.fromEntries(window.PQ.chains.map((c) => [c.id, c]));
      return [...document.querySelectorAll('.q-use .ql a')].map((a) => by[a.getAttribute('href').split('/').filter(Boolean).pop()]).filter(Boolean).map((c) => ({ id: c.id, cat: c.category, rank: c.rank }));
    });
    const badUse = [];
    for (let i = 1; i < use.length; i++) {
      const a = use[i - 1], b = use[i];
      if (a.cat === b.cat && (a.rank || 9999) > (b.rank || 9999)) badUse.push(`${a.id} (#${a.rank}) before ${b.id} (#${b.rank}) in the stage 4–5 card`);
    }
    expect(badUse, badUse.join('\n')).toEqual([]);
  });

  // 改单 0.7.4 手机电脑 6: the key numbers show their final value from the first frame (no count-up)
  test('Home: the key numbers show their final value at once', async ({ page, u }) => {
    await page.goto(u(''));
    const first = await page.locator('.sst .sst-n b').allTextContents(); expect(first.length).toBe(6);
    await page.waitForTimeout(1200);
    expect(await page.locator('.sst .sst-n b').allTextContents()).toEqual(first);
    await expect(page.locator('.cu')).toHaveCount(0);
  });
});

// 0.7.30: the tag beside a chain named ML-DSA for Aptos, QRL, Tidecoin and TRON, which none of them uses. The first tag is a scheme the chain
// uses (stage 4 and 5: on mainnet; stage 3: on its public testnet), and a scheme not in use on mainnet says so in its own tag.
const NAMES = [[/ML-DSA|Dilithium/i, 'mldsa'], [/Falcon|FN-DSA/i, 'falcon'], [/SLH-DSA|SPHINCS/i, 'slhdsa'], [/XMSS/i, 'xmss'], [/WOTS|Winternitz/i, 'wots'], [/Rainbow/i, 'rainbow'], [/UOV/i, 'uov'], [/SQIsign/i, 'sqisign']];
const keyOf = (t) => (NAMES.find(([re]) => re.test(t)) || [])[1];
const NOT_LIVE = /testnet|test network|proposed|experimental|verification only|测试网|提案|实验版本|只做验证/;
const badTags = (c, tags) => {
  const sets = c.sig_sets || [], live = ['default', 'selectable', 'validators'], use = c.stage >= 4 ? live : ['testnet', 'dedicated_testnet'];
  const inUse = sets.filter((s) => use.includes(s.role)).map((s) => keyOf(s.scheme)), k0 = keyOf(tags[0] || ''), bad = [];
  if (!tags.length) return [`${c.id}: no tag`];
  const ks = tags.map(keyOf).filter(Boolean); if (new Set(ks).size < ks.length) bad.push(`${c.id}: one scheme named twice: ${tags.join(' | ')}`);
  if (k0 && !inUse.includes(k0) && !inUse.includes(undefined)) bad.push(`${c.id}: the first tag is "${tags[0]}", in use: ${inUse}`);
  for (const t of tags) { const k = keyOf(t), mine = sets.filter((s) => keyOf(s.scheme) === k); if (!k || !mine.length) { if (c.stage === 3 && !NOT_LIVE.test(t)) bad.push(`${c.id}: "${t}" does not say it is on a testnet only`); continue; }
    const on = mine.some((s) => live.includes(s.role)); if (on === NOT_LIVE.test(t)) bad.push(`${c.id}: "${t}" (${mine.map((s) => s.role)})`); }
  return bad;
};
const RATED = DATA.filter((c) => c.stage >= 3);

test('The first algorithm tag is a scheme the chain uses, on the home table', async ({ page, u }) => {
  await page.goto(u(''));
  const all = page.locator('#showall button');
  if (await all.isVisible() && (await all.getAttribute('aria-expanded')) === 'false') await all.click();
  const rows = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#tbody tr.row[data-id]')].map((r) => [r.dataset.id, [...r.querySelectorAll('.c-algo .tags .chip')].flatMap((e) => { const i = e.textContent.search(/\s·\s/); return e.textContent.slice(0, i).split(/、|, /).map((n) => n.trim() + e.textContent.slice(i)); })])));
  const here = RATED.filter((c) => rows[c.id]);
  expect(here.length, 'rated chains in the table').toBeGreaterThan(25);
  expect(here.flatMap((c) => badTags(c, rows[c.id].slice(0, 1)))).toEqual([]);
});

// 0.7.31 (P215): the column names signatures in tags; the sentence it held ran to eight lines
test('No signature cell of the home table is over two lines', async ({ page, u }) => {
  await page.goto(u(''));
  const all = page.locator('#showall button');
  if (await all.isVisible() && (await all.getAttribute('aria-expanded')) === 'false') await all.click();
  const tall = await page.evaluate(() => [...document.querySelectorAll('#tbody .c-algo')].filter((e) => e.offsetParent).filter((e) => { const r = document.createRange(); r.selectNodeContents(e); const tops = [...r.getClientRects()].filter((q) => q.width > 1 && q.height < 24).map((q) => q.top).sort((a, b) => a - b); return tops.filter((y, i) => !i || y - tops[i - 1] > 7).length > 2; }).map((e) => e.innerText));
  expect(tall).toEqual([]);
});

// 0.7.45: the page says it in lines, one a role. A scheme stands under a role only if a set of the chain has that role, and no role on mainnet is missing
test('Every signature line of a chain page names only schemes of its role, and leaves out none that mainnet uses', async ({ lang }) => {
  test.setTimeout(240_000); // the built HTML on disk, no browser
  const fs = require('fs'), path = require('path'), bad = [], text = (h) => h.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const root = path.join(process.env.SERVE_DIR || path.join(__dirname, '../../_serve'), 'post-quantum-blockchains', lang === 'zh' ? 'zh' : '', 'chains');
  const ROLE = lang === 'zh' ? { 默认: 'default', 可选: 'selectable', 验证者: 'validators', 测试网: 'testnet' } : { Default: 'default', Optional: 'selectable', Validators: 'validators', Testnet: 'testnet' };
  let seen = 0;
  for (const c of RATED) {
    const m = fs.readFileSync(path.join(root, c.id, 'index.html'), 'utf8').match(/<section[^>]*id="ha-sig"[\s\S]*?<\/section>/), sets = c.sig_sets || [];
    if (!m) { bad.push(`${c.id}: no signatures on the page`); continue; }
    const said = Object.fromEntries([...m[0].matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)].map((x) => [ROLE[text(x[1])] || text(x[1]), text(x[2])]));
    const keysOf = (t) => NAMES.filter(([re]) => re.test(t)).map(([, k]) => k), live = new Set(sets.filter((s) => s.role !== 'testnet' && s.role !== 'proposed' && s.role !== 'experimental').flatMap((s) => keysOf(s.scheme)));
    for (const role of ['default', 'selectable', 'validators', 'testnet']) {
      const want = new Set(sets.filter((s) => s.role === role).flatMap((s) => keysOf(s.scheme))), has = NAMES.filter(([re]) => re.test(said[role] || '')).map(([, k]) => k);
      for (const k of has) { seen++; if (!want.has(k) && !(role === 'default' && live.has(k))) bad.push(`${c.id}: ${k} under ${role}, not in its table`); }
      if (role !== 'testnet') for (const k of want) if (!Object.values(said).some((t) => (NAMES.find(([, x]) => x === k) || [/$^/])[0].test(t))) bad.push(`${c.id}: ${k} (${role}) is not said`);
    }
  }
  expect(seen, 'schemes read').toBeGreaterThan(30);
  expect(bad).toEqual([]);
});
