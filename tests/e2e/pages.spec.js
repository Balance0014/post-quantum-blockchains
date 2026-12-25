// The chain pages, the method page, the data page, the weekly changes page and the 404 page.
const { test, expect, ORIGIN, pathOf, tagFocusable, tabThrough, outsideLinks, ownLinks, openEverything } = require('./helpers');
// the X page's filters: on a phone they are in the "Filter" sheet, opened for the pick and closed with "Show N posts"
async function xPick(page, sel) {
  const open = page.locator('#fopen');
  const phone = await open.isVisible();
  if (phone) await open.click();
  // the chain and month filters are pickers (a field with a search box): the list is opened, then the option pressed
  const k = /data-(xc|xm)=/.exec(sel);
  if (k) await page.locator(`#pk-${k[1]}-b`).click();
  await page.locator(`.xbar ${sel}`).click();
  if (phone) await page.locator('#xdone').click();
}

const clip = (page) => page.evaluate(() => navigator.clipboard.readText());

// the in-page contents: each link lands on its section
async function contents(page) {
  const links = page.locator('nav.toc a[href^="#"]');
  const n = await links.count();
  expect(n).toBeGreaterThan(1);
  for (let i = 0; i < n; i++) {
    const a = links.nth(i);
    const id = (await a.getAttribute('href')).slice(1);
    await a.scrollIntoViewIfNeeded();
    await a.click();
    await expect(page.locator(`[id="${id}"]`)).toBeInViewport();
    expect(new URL(page.url()).hash).toBe(`#${id}`);
  }
}

// every copy button puts its snippet on the clipboard
async function copyButtons(page) {
  const btns = page.locator('[data-copy]:visible');
  const n = await btns.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const b = btns.nth(i);
    const text = (await page.locator(`[id="${await b.getAttribute('data-copy')}"]`).textContent()).trim();
    await b.scrollIntoViewIfNeeded();
    await b.click();
    expect((await clip(page)).trim()).toBe(text);
    await expect(b, 'this button shows it copied').toHaveClass(/\bdone\b/);
    await expect(page.locator('#pop'), 'the "Copied" note next to the button').toHaveText(/^(Copied|已复制)$/);
  }
}

// every address inside the embed code: the published site, and the same page or image exists in this build
async function embedLinks(page, request) {
  const codes = await page.locator('.snip pre').allTextContents();
  expect(codes.length).toBeGreaterThan(0);
  const urls = [...new Set(codes.flatMap((c) => [...c.matchAll(/(?:href="|\]\(|src=")(https:\/\/[^"\s)]+)/g)].map((m) => m[1])))];
  expect(urls.length).toBeGreaterThan(2);
  // the credit line names the repository and the X account (from data version 0.6.0)
  expect(urls).toContain('https://github.com/Balance0014/post-quantum-blockchains');
  expect(codes.join('\n')).toContain('@balance0014');
  for (const url of urls) {
    if (/^https:\/\/x\.com\//.test(url)) continue; // the author's X profile: scripts never request X
    if (url === 'https://github.com/Balance0014/post-quantum-blockchains') continue; // the repository, checked by the link checker
    expect(url, 'embed links use the published address').toMatch(/^https:\/\/balance0014\.github\.io\/post-quantum-blockchains\//);
    const local = url.replace('https://balance0014.github.io/post-quantum-blockchains/', '');
    expect((await request.get(local)).status(), url).toBe(200);
  }
  return urls;
}

// Tests that visit every chain page go in batches of 15, one test each: all of them in one test took Firefox past the 90 s
// limit on a slow CI machine (12-09). The ids come from the data file; the first test checks the site lists the same chains.
const CHAIN_IDS = require('../../data/chains.json').chains.filter(require('./listing-rule').isListed).map((c) => c.id); // a chain pending listing has a page but is in no list or count
const BATCHES = Array.from({ length: Math.ceil(CHAIN_IDS.length / 15) }, (_, i) => CHAIN_IDS.slice(i * 15, i * 15 + 15));

// a sentence that stands twice in the running text of a page (Rule C, 'Each thing said once' below)
const repeated = (main) => {
  /* per-item fields: a designer card's NIST status and names, a flagged week's reason on the attention page */
  const SKIP = 'table, summary, .note-small, small, figure, figcaption, .xl, nav, footer, [hidden], .disclaimer, button, .chip, .ttag, .l2, .of-meta, .kv .k, .dz-st, .dz-names, .att-ev, .upd-w, .upd-ck'; // 0.7.31: on a card of the stream, who posted and "We verified" (the chain's newest step, side by side with the post)
  const zh = document.documentElement.lang.startsWith('zh');
  const seen = new Map();
  const BLOCK = 'p, dd, blockquote, li, .txt, .basis';
  for (const e of main.querySelectorAll(BLOCK)) {
    if (e.closest(SKIP) || e.querySelector(BLOCK)) continue; // the innermost block only, so no text is read twice
    const c = e.cloneNode(true); c.querySelectorAll(SKIP).forEach((x) => x.remove());
    for (let s of c.textContent.split(zh ? /(?<=[。！？；])/ : /(?<=[.!?;])\s+/)) {
      s = s.replace(/\s+/g, ' ').trim();
      const n = zh ? (s.match(/[一-鿿]/g) || []).length / 2 : s.split(' ').length;
      // a card of the stream names its chain at the top and not in the sentence, so two chains may have done the same thing (0.7.31)
      if (n >= 8) { const of = e.closest('.upd')?.querySelector('.upd-c')?.textContent.trim() || ''; seen.set(of + s, (seen.get(of + s) || 0) + 1); }
    }
  }
  return [...seen].filter(([, v]) => v > 1).map(([s, v]) => `${v}× ${s.slice(0, 90)}`);
};

test.describe('Chain pages', () => {
  test('The site lists every chain of the data file (the batches below cover them all)', async ({ request }) => {
    const all = (await (await request.get('data/chains/index.json')).json()).chains;
    const ids = all.filter((c) => c.listing === 'listed').map((c) => c.id);
    expect(ids.length).toBeGreaterThan(60);
    expect([...ids].sort()).toEqual([...CHAIN_IDS].sort());
    // the API also names the chains pending listing, marked so; the data file's watch chains are exactly those
    const WATCH_IDS = require('../../data/chains.json').chains.filter((c) => !require('./listing-rule').isListed(c)).map((c) => c.id);
    expect(all.filter((c) => c.listing === 'watch').map((c) => c.id).sort()).toEqual([...WATCH_IDS].sort());
  });
  BATCHES.forEach((batch, i) => test(`Every chain page loads, with its answer and a way back, and says nothing twice (${i + 1}/${BATCHES.length})`, async ({ page, u, phone }) => {
    const twice = [];
    for (const id of batch) {
      const r = await page.goto(u(`chains/${id}/`));
      expect(r.status(), id).toBe(200);
      await expect(page.locator('h1'), id).toBeVisible();
      await expect(page.locator('.crumb a'), id).toBeVisible();
      if (!phone) { const r2 = await page.locator('main').evaluate(repeated); if (r2.length) twice.push(`${id}: ${r2.join(' | ')}`); } // the text is the same at every width
    }
    expect(twice).toEqual([]);
  }));

  // 0.7.4 (12-09): the network row gives the block's own time (UTC) and the day it was checked, never "N min ago";
  // a check more than 36 hours old shows no status at all ("Running" included), on every chain page alike
  test('Network status: block time and check day, and no status once the check is 36 hours old', async ({ page, u, request }) => {
    const net = await (await request.get('data/network.json')).json();
    const b = net.chains.bitcoin.block, q = Date.parse(b.queried_at_utc || net.checked_at_utc);
    const fact = page.locator('#d-bg .kv-stack .term').first(); // 0.7.31: the status stands in the chain's Basics, a closed fold
    for (const [hours, old] of [[1, false], [37, true]]) {
      await page.clock.setFixedTime(new Date(q + hours * 36e5));
      await page.goto(u('chains/bitcoin/'));
      // the prerendered page is drawn again in the browser, with the visitor's clock
      if (old) await expect(fact, `${hours} h after the check`).toHaveText(/^\s*(Not checked in the last 36 hours|超过\s36\s小时未查询)\s*$/);
      else await expect(fact, `${hours} h after the check`).toHaveText(/^\s*(Running|运行中|No recent blocks|近期无新区块|Check unavailable|暂时无法检查)/);
      await openEverything(page); // 0.7.29: the block time and the check day are in the chain's Basics, a closed fold
      const body = await page.locator('main').innerText();
      expect(body, 'no "minutes ago" for a block').not.toMatch(/\d+ min (old|ago)|\d+\s分钟前/);
      expect(body).toContain(b.time_utc.slice(11, 16) + ' UTC');
      const d = (b.queried_at_utc || net.checked_at_utc).slice(0, 10), [y, m, dd] = d.split('-');
      const en = `${+dd} ${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m - 1]} ${y}`; // rule H: English pages write "2 Dec 2026"
      expect(body).toMatch(new RegExp(`checked on ${en}|查询于\\s${d}`));
    }
  });

  // 12-10: one clock for the 36-hour rule (the patrol run's start), so the home filter and the chain pages never disagree:
  // just past 36 hours every chain is "not checked", a chain the patrol could not read included, and none is left elsewhere
  test('Network status: the 36-hour rule turns every chain at once, on the home filter and on the chain pages', async ({ page, u, request }) => {
    const net = await (await request.get('data/network.json')).json();
    const listed = new Set((await (await request.get('data/chains.json')).json()).chains.filter(require('./listing-rule').isListed).map((c) => c.id)); // the pending-listing chains are in no count
    const run = Date.parse(net.checked_at_utc), ids = Object.keys(net.chains).filter((id) => listed.has(id));
    const unread = ids.find((id) => net.chains[id].status === 'unknown') || ids[0];
    await page.clock.setFixedTime(new Date(run + 36.2 * 36e5));
    await page.goto(u(''));
    const n = async (v) => +(await page.locator(`.fbtn[data-k="net"][data-v="${v}"] .n`).first().textContent());
    expect(await n('old'), 'every chain counts as not checked').toBe(ids.length);
    for (const v of ['ok', 'quiet', 'stalled', 'unknown']) expect(await n(v), v).toBe(0);
    await page.goto(u(`chains/${unread}/`));
    const fact = page.locator('#d-bg .kv-stack .term').first(); // 0.7.31: the status stands in the chain's Basics, a closed fold
    await expect(fact).toHaveText(/^\s*(Not checked in the last 36 hours|超过\s36\s小时未查询)\s*$/);
  });

  // 0.7.30: on the home list, "Not checked in the last 36 hours" + Share gave /view/net-old/, a page the build never made (404 in both
  // languages): a status no chain had at the build. Every status has its page now, and the page is worked out on the reader's clock
  test('Network status: at any clock, the filtered list shares an address that opens the same list, with its image', async ({ page, u, request }) => {
    test.setTimeout(120000);
    const net = await (await request.get('data/network.json')).json(), run = Date.parse(net.checked_at_utc);
    // a build whose cards are still to be drawn (scripts/og_cards.py) lists them in og/jobs.json
    const jobs = await request.get('og/jobs.json'), plan = jobs.ok() ? (await jobs.json()).jobs.map((j) => j.file) : null;
    let seen = 0;
    for (const hours of [1, 36.2, 200]) {
      await page.clock.setFixedTime(new Date(run + hours * 36e5));
      await page.goto('about:blank'); await page.goto(u(''));
      const views = await page.evaluate(() => F.net.vals.map((v) => { Object.assign(state, DEFAULT, { net: v }); const t = tableShareOpts(); return { v, ids: filtered().map((c) => c.id), url: t.url, say: t.say }; }));
      expect(views.find((x) => x.v === 'old').ids.length > 0, `${hours} h: "old" has chains only after 36 hours`).toBe(hours > 36);
      for (const { v, ids, url, say } of views) {
        const slug = `view/net-${v}/`;
        if (ids.length) { seen++; expect(url, `${hours} h, ${v}: the address the list shares`).toMatch(new RegExp(slug + '$')); }
        const res = await page.goto(u(slug));
        expect(res.status(), `${hours} h: /${slug}`).toBe(200);
        expect(await page.locator('table.ledger tbody tr').count(), `${hours} h, ${v}: chains on the page`).toBe(ids.length);
        if (ids.length) expect((await page.locator('h1').innerText()).replace(/\s/g, ' '), `${hours} h, ${v}: the title counts them`).toMatch(new RegExp(`(^| )${ids.length} `));
        else if (hours > 36) await expect(page.locator(`.vw-none a[href$="view/net-old/"]`), `${hours} h, ${v}: says where the chains are`).toHaveCount(1);
        const txt = await page.evaluate(() => { const e = document.querySelector('.pg-share [data-t], .pg-share [data-say]'); return e ? e.dataset.t || e.dataset.say : null; });
        if (ids.length && txt) expect(txt.split('\n')[0], `${hours} h, ${v}: the page and the list share the same text`).toBe(say.split('\n')[0]);
        const img = await page.locator('meta[property="og:image"]').getAttribute('content');
        const file = img.split('/post-quantum-blockchains/')[1];
        expect(plan ? plan.includes(file) : (await request.get(file)).status() === 200, `${slug}: its preview image ${img} is drawn`).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(2);
  });

  for (const id of ['bitcoin', 'algorand', 'raqcoin']) {
    test(`${id}: contents links land on each section`, async ({ page, u }) => {
      await page.goto(u(`chains/${id}/`));
      await contents(page);
    });
  }

  test('The embed code sits in the Share menu, folded into one line that opens and closes', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    await page.locator('.dhead .share-b').click();
    const d = page.locator('#d-embed'), s = d.locator('summary');
    await expect(d).not.toHaveAttribute('open', '');
    await s.click(); await expect(d).toHaveAttribute('open', '');
    await expect(d.locator('.snip').first()).toBeVisible();
    await s.click(); await expect(d).not.toHaveAttribute('open', '');
  });

  test('A link to the embed code opens the Share menu and the code in it', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/#d-embed'));
    await expect(page.locator('#d-embed')).toHaveAttribute('open', '');
    await expect(page.locator('#d-embed .snip').first()).toBeVisible();
  });

  test('Copy buttons copy the badge, card and credit code', async ({ page, u, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit does not let a page read the clipboard back; the buttons themselves are tested in Chromium and Firefox');
    await page.goto(u('chains/bitcoin/'));
    await page.locator('.dhead .share-b').click();
    await page.locator('#d-embed > summary').click();
    await copyButtons(page);
    expect(await clip(page)).toContain('chains/bitcoin/');
  });

  test('Every link in the embed code, the credit line included, opens our site', async ({ page, u, request }) => {
    await page.goto(u('chains/bitcoin/'));
    const urls = await embedLinks(page, request);
    expect(urls).toContain(`https://balance0014.github.io/post-quantum-blockchains/${u('')}`);
  });

  test('The badge and card images load', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    await page.locator('.dhead .share-b').click();
    await page.locator('#d-embed > summary').click();
    const imgs = page.locator('#d-embed img');
    await imgs.first().scrollIntoViewIfNeeded();
    const n = await imgs.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      await imgs.nth(i).scrollIntoViewIfNeeded();
      await expect.poll(() => imgs.nth(i).evaluate((im) => im.complete && im.naturalWidth > 0)).toBe(true);
    }
  });

  test('"X discussion" stays out of the page when nothing is recorded', async ({ page, u, request }) => {
    const all = await (await request.get('data/chains.json')).json();
    const quiet = all.chains.find((c) => !(c.x_talk || []).length && !c.no_team && !c.x_community_7d);
    await page.goto(u(`chains/${quiet.id}/`));
    await expect(page.locator('.xtalk')).toHaveCount(0);
    await expect(page.locator('.xtalk .xl li')).toHaveCount(0);
  });

  test('A chain with no posts on X has no X block, whoever is behind it; what is known of that stands in its introduction', async ({ page, u, request, lang }) => {
    const all = await (await request.get('data/chains.json')).json();
    const c = all.chains.find((x) => x.no_team);
    test.skip(!c, 'no chain is marked no_team');
    await page.goto(u(`chains/${c.id}/`));
    await expect(page.locator('.xtalk')).toHaveCount(0);
    await openEverything(page);
    await expect(page.locator('#d-bg')).toContainText(lang === 'zh' ? '没有公开的公司或团队' : 'no publicly known company or team');
  });


  test('"X discussion" shows the three newest posts, and "Show more" opens and closes the rest', async ({ page, u, request }) => {
    const all = await (await request.get('data/chains.json')).json();
    const busy = all.chains.find((c) => (c.x_talk || []).length > 3);
    test.skip(!busy, 'no chain has more than three posts yet');
    const n = busy.x_talk.length;
    await page.goto(u(`chains/${busy.id}/`));
    await expect(page.locator('.xtalk')).toBeHidden();
    await page.locator('.prog-x > summary').click();
    const items = page.locator('.xtalk ol.xl > li:not(.more-n)');
    await expect(items).toHaveCount(n);
    await expect(page.locator('.xtalk ol.xl > li:not(.more-n):visible')).toHaveCount(3);
    const more = page.locator('.xtalk [data-fold]');
    await more.scrollIntoViewIfNeeded();
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.xtalk ol.xl > li:not(.more-n):visible')).toHaveCount(n);
    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.xtalk ol.xl > li:not(.more-n):visible')).toHaveCount(3);
    const links = await page.locator('.xtalk a[href*="/status/"]').evaluateAll((as) => as.map((x) => x.href));
    expect(links.length).toBe(n);
    for (const h of links) expect(h).toMatch(/^https:\/\/(x|twitter)\.com\/[A-Za-z0-9_]+\/status\/\d+/);
  });

  test('"All chains" goes back to the home page', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    await page.locator('.crumb a').click();
    expect(pathOf(page)).toMatch(/post-quantum-blockchains\/(zh\/)?$/);
  });

  test('The foot of a chain page links the chains before and after it in the table and up to six related ones', async ({ page, u }) => {
    await page.goto(u('chains/near/'));
    const nav = page.locator('nav.cnav');
    await expect(nav.locator('a.cn-s')).toHaveCount(2);
    const rel = nav.locator('.cn-rel a.cn-c');
    expect(await rel.count()).toBeGreaterThan(0);
    expect(await rel.count()).toBeLessThanOrEqual(6);
    // before and after = the rows around NEAR in the home table's default order today (the daily patrol moves the ranks,
    // so the neighbours come from the table, never a fixed id)
    const prevHref = await nav.locator('a.cn-s.prev').getAttribute('href');
    const nextHref = await nav.locator('a.cn-s.next').getAttribute('href');
    const tail = (h) => h.split('/').filter(Boolean).pop();
    await page.goto(u('') + '#chains');
    await expect(page.locator('#tbody tr.row').first()).toBeAttached();
    const all = page.locator('#showall button');
    if (await all.isVisible() && (await all.getAttribute('aria-expanded')) === 'false') await all.click();
    const order = await page.locator('#tbody tr.row[data-id]').evaluateAll((rs) => rs.map((r) => r.dataset.id));
    const at = order.indexOf('near');
    expect(at, 'NEAR is in the home table').toBeGreaterThan(0);
    expect(at, 'NEAR is not the last row').toBeLessThan(order.length - 1);
    expect(tail(prevHref)).toBe(order[at - 1]);
    expect(tail(nextHref)).toBe(order[at + 1]);
    await page.goto(u('chains/near/'));
    await page.locator('nav.cnav a.cn-s.next').click();
    await expect(page.locator('nav.cnav')).toBeAttached();
    expect(pathOf(page)).toMatch(new RegExp(`chains/${order[at + 1]}/$`));
    // the scheme names in the Algorithm block go to the designers page, when it is built
    await page.goto(u('chains/near/'));
    const dz = page.locator('.dz-lk a').first();
    if (await dz.count()) await expect(dz).toHaveAttribute('href', /designers\/#a-[a-z-]+$/);
  });

  test('Links to our pages open, outside links open a new tab', async ({ page, u, request }) => {
    for (const id of ['bitcoin', 'qrl', 'near']) {
      await page.goto(u(`chains/${id}/`));
      await ownLinks(page, request);
      await outsideLinks(page);
    }
  });

  test('Tab reaches every control', async ({ page, u, phone }) => {
    test.skip(phone, 'no keyboard on a phone');
    await page.goto(u('chains/bitcoin/'));
    expect(await tabThrough(page, await tagFocusable(page))).toEqual([]);
  });
});

test.describe('Method page', () => {
  test.beforeEach(async ({ page, u }) => { await page.goto(u('method/')); });

  test('Contents links land on each section', async ({ page }) => { await contents(page); });

  test('NIST status table and the X paragraph are there', async ({ page }) => {
    await expect(page.locator('#nist')).toBeAttached();
    await expect(page.locator('#xtalk')).toBeAttached();
  });

  // 欠账总表 §6.3 (12-09): each section reads as one line with its detail folded; a link to an anchor inside a fold opens it
  test('Each section leads with one line; a link into a fold opens it', async ({ page, u }) => {
    const folds = page.locator('.how details.m-more');
    expect(await folds.count()).toBeGreaterThan(10);
    expect(await page.locator('.how details.m-more[open]').count()).toBe(0);
    for (const id of ['rules', 'stage-evidence', 'categories', 'updates']) await expect(page.locator(`#${id} + details.m-more > summary .m-tl`)).toBeVisible(); // 0.7.14: the one line is the fold's toggle
    await expect(page.locator('#stages ~ .scalebox').first()).toBeVisible();
    await page.goto(u('method/#rule-3'));
    await expect(page.locator('#rule-3')).toBeVisible();
  });

  test('The left-out list opens and closes', async ({ page }) => {
    const d = page.locator('details.left');
    // 欠账总表 §6.3: the list sits in the folded detail of "Coverage"; that fold opens first
    const outer = page.locator('details.m-more', { has: d });
    await outer.locator('> summary').click();
    await expect(outer).toHaveAttribute('open', '');
    await d.locator('summary').scrollIntoViewIfNeeded();
    await d.locator('summary').click();
    await expect(d).toHaveAttribute('open', '');
    await expect(d.locator('tbody tr, li').first()).toBeVisible(); // the header row is hidden on a phone
    await d.locator('summary').click();
    await expect(d).not.toHaveAttribute('open', '');
  });

  test('"Submit a project" opens the form in a new tab', async ({ page }) => {
    const a = page.locator('.subbox a[href*="new-project"]'); // 0.7.14: the closing card holds two buttons
    await a.scrollIntoViewIfNeeded();
    const [tab] = await Promise.all([page.context().waitForEvent('page'), a.click()]);
    await tab.waitForURL(/^https?:/);
    expect(tab.url()).toContain('new-project');
    await tab.close();
  });

  test('Links to our pages open, outside links open a new tab', async ({ page, request }) => {
    await ownLinks(page, request);
    await outsideLinks(page);
  });

  test('Tab reaches every control', async ({ page, phone }) => {
    test.skip(phone, 'no keyboard on a phone');
    expect(await tabThrough(page, await tagFocusable(page))).toEqual([]);
  });
});

test.describe('Data page', () => {
  test.beforeEach(async ({ page, u }) => { await page.goto(u('data/')); });

  test('Contents links land on each section', async ({ page }) => { await contents(page); });

  test('Embed picker: choosing a chain and a language updates the code', async ({ page }) => {
    const sel = page.locator('#emb-c');
    const code = page.locator('#emb-b #sn-md');
    if (await sel.isVisible()) { await sel.scrollIntoViewIfNeeded(); await sel.selectOption('algorand'); }
    else { // a desktop (0.7.25) and a touch screen (0.7.28): the site's own menu stands in for the select, which keeps the value; on a phone it is a sheet moved to the end of the page while open
      const i = await sel.evaluate((s) => [...s.options].findIndex((o) => o.value === 'algorand'));
      await page.locator('#emb-c + .ddsel .dd-btn').click();
      await page.locator(`.dd-pop:not([hidden]) [role=option][data-i="${i}"]`).click();
      await expect(sel).toHaveValue('algorand');
    }
    await expect(code).toContainText('chains/algorand/');
    for (const l of ['zh', 'en']) {
      const b = page.locator(`[data-elang="${l}"]`);
      await b.click();
      await expect(b).toHaveAttribute('aria-pressed', 'true');
      if (l === 'zh') await expect(code).toContainText('/zh/');
      else await expect(code).not.toContainText('/zh/chains/');
    }
  });

  test('Copy buttons copy each snippet', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit does not let a page read the clipboard back; the buttons themselves are tested in Chromium and Firefox');
    await copyButtons(page);
  });

  test('Every link in the embed code, the credit line included, opens our site, in both languages', async ({ page, request }) => {
    for (const l of ['en', 'zh']) {
      const b = page.locator(`[data-elang="${l}"]`);
      await b.scrollIntoViewIfNeeded();
      await b.click();
      const urls = await embedLinks(page, request);
      expect(urls).toContain(`https://balance0014.github.io/post-quantum-blockchains/${l === 'zh' ? 'zh/' : ''}`);
    }
  });

  test('a developer network is said to be a test network where the page first names it', async ({ page, u, lang }) => {
    for (const id of ['ethereum', 'conflux']) {
      await page.goto(u(`chains/${id}/`));
      const first = (await page.locator('main').innerText()).split('\n').find((l) => (lang === 'zh' ? /开发网络/ : /developer network|development network/i).test(l));
      expect(first, id).toContain(lang === 'zh' ? '（开发者用的测试网）' : '(a test network for developers)');
    }
  });

  test('The API files answer, with the license in each chain file', async ({ page, request }) => {
    const idx = await request.get('data/chains/index.json');
    expect(idx.status()).toBe(200);
    expect(idx.headers()['content-type']).toContain('json');
    const one = await (await request.get('data/chains/bitcoin.json')).json();
    expect(one.schema).toBe('post-quantum-blockchains/chain@1');
    expect(one.license.name).toBe('CC BY 4.0');
    for (const f of ['data/chains.json', 'data/chains.csv']) expect((await request.get(f)).status(), f).toBe(200);
  });

  test('"Submit a project" and "Used by" open GitHub in a new tab', async ({ page }) => {
    for (const sel of ['.subbox a[href*="new-project"]', 'a[href*="used-by"]']) {
      const a = page.locator(sel).first();
      await page.evaluate(() => document.querySelectorAll('details.dref').forEach((d) => { d.open = true; })); // the reference list is one fold
      await a.scrollIntoViewIfNeeded();
      const [tab] = await Promise.all([page.context().waitForEvent('page'), a.click()]);
      await tab.waitForURL(/^https?:/);
      expect(tab.url()).toContain('github.com');
      await tab.close();
    }
  });

  test('Links to our pages open, outside links open a new tab', async ({ page, request }) => {
    await ownLinks(page, request);
    await outsideLinks(page);
  });

  test('Tab reaches every control', async ({ page, phone }) => {
    test.skip(phone, 'no keyboard on a phone');
    expect(await tabThrough(page, await tagFocusable(page))).toEqual([]);
  });
});

// the posts on X the home card and the x/ page count: the 90 days up to the network check, worked out here from the data;
// the x/ page lists every post (all)
async function xWindow(request) {
  const [all, net] = await Promise.all([(await request.get('data/chains.json')).json(), (await request.get('data/network.json')).json()]);
  const to = net.checked_at_utc.slice(0, 10), from = new Date(Date.parse(to) - 90 * 864e5).toISOString().slice(0, 10);
  all.chains = all.chains.filter(require('./listing-rule').isListed); // the watchlist's chains are not counted
  const posts = all.chains.flatMap((c) => (c.x_talk || []).filter((t) => t.date >= from && t.date <= to).map((t) => ({ ...t, chain: c.id })));
  const every = all.chains.flatMap((c) => (c.x_talk || []).map((t) => ({ ...t, chain: c.id })));
  return { posts, every, chains: new Set(posts.map((t) => t.chain)).size, total: all.chains.length };
}

test.describe('Discussion on X', () => {
  test('Home: the quantum-talk card opens the X page, which lists what the data holds', async ({ page, u, request }) => {
    const w = await xWindow(request);
    await page.goto(u(''));
    await page.locator('.kpis .kpi.talk a[href$="/x/"]').click();
    await page.waitForURL(`**/${u('x/')}`);
    await expect(page.locator('#xlist li[data-t]')).toHaveCount(w.every.length);
  });

  // 12-03: the list shows the newest LIM posts that match until "Show more"; a chosen month shows all of that month
  const LIM = 20;
  test('X page: counts, every post, and the type filters', async ({ page, u, request }) => {
    const w = await xWindow(request);
    await page.goto(u('x/'));
    await expect(page.locator('[data-x="chains"]')).toHaveText(String(w.chains));
    await expect(page.locator('[data-x="posts"]')).toHaveText(String(w.posts.length));
    await expect(page.locator('[data-x="accounts"]')).toHaveText(String(new Set(w.posts.map((t) => t.who)).size));
    const items = page.locator('#xlist li[data-t]');
    await expect(items).toHaveCount(w.every.length);
    const days = await page.evaluate(() => [...document.querySelectorAll('#xlist li[data-t]')].map((l) => Date.parse(l.closest('.upd-day').querySelector('time').dateTime))); // 0.7.31: the day is the heading over its posts
    expect(days.every((d) => !Number.isNaN(d)), 'every date reads').toBe(true);
    expect(days, 'newest first').toEqual([...days].sort((a, b) => b - a));
    const links = await page.locator('#xlist a[href*="/status/"]').evaluateAll((as) => as.map((x) => x.href));
    expect(links.length).toBe(w.every.length);
    for (const h of links) expect(h).toMatch(/^https:\/\/(x|twitter)\.com\/[A-Za-z0-9_]+\/status\/\d+/);
    expect(await page.locator('#xlist a[href*="/chains/"]').count(), 'each post links its chain').toBe(w.every.length);
    // one heading per month with posts; months are a row of options like the home filters (改单 0.7.4 手机电脑 8), newest
    // first, each with its count; on a phone the rows are in the "Filter" sheet
    const months = [...new Set(w.every.map((t) => t.date.slice(0, 7)))];
    await expect(page.locator('#xlist .xmon')).toHaveCount(months.length);
    await expect(page.locator('.xjump, .xbar a[href^="#x-"]:visible, .xbar select')).toHaveCount(0);
    if (months.length > 1) {
      const opts = page.locator('.xbar [data-xm]');
      await expect(opts).toHaveCount(months.length + 1);
      const vals = await opts.evaluateAll((os) => os.map((o) => o.dataset.xm).slice(1));
      expect(vals, 'newest first').toEqual([...months].sort().reverse());
      const m = months[months.length - 1], k = w.every.filter((t) => t.date.startsWith(m)).length;
      await expect(page.locator(`.xbar [data-xm="${m}"] .n`)).toHaveText(String(k));
      await xPick(page, `[data-xm="${m}"]`);
      await expect(page).toHaveURL(new RegExp(`#m-${m}$`));
      await expect(page.locator('#xlist .xmon:visible')).toHaveCount(1);
      await expect(page.locator('#xlist li[data-t]:visible')).toHaveCount(k);
      // the address opens the same view
      await page.goto(u(`x/#m-${m}`));
      await expect(page.locator('#xlist li[data-t]:visible')).toHaveCount(k);
      await expect(page.locator(`.xbar [data-xm="${m}"]`)).toHaveAttribute('aria-selected', 'true');
      await xPick(page, '[data-xm=""]');
      await expect(page.locator('#xlist li[data-t]:visible')).toHaveCount(Math.min(LIM, w.every.length));
    }
    const btns = page.locator('.xbar [data-xt]');
    const n = await btns.count();
    expect(n).toBeGreaterThan(2);
    for (let i = 1; i < n; i++) {
      const b = btns.nth(i), type = await b.getAttribute('data-xt'), want = w.every.filter((t) => t.type === type).length;
      await xPick(page, `[data-xt="${type}"]`);
      await expect(b).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('#xlist li[data-t]:visible')).toHaveCount(Math.min(LIM, want));
      await expect(page.locator('#xcount')).toContainText(String(want));
    }
    await xPick(page, '[data-xt=""]');
    await expect(page.locator('#xlist li[data-t]:visible')).toHaveCount(Math.min(LIM, w.every.length));
    // "Show more (N)" opens the rest
    if (w.every.length > LIM) {
      await expect(page.locator('#xmore')).toHaveText(new RegExp(String(w.every.length - LIM)));
      await page.locator('#xmore').click();
      await expect(page.locator('#xlist li[data-t]:visible')).toHaveCount(w.every.length);
      await expect(page.locator('#xmore')).toBeHidden();
    }
  });

  test('X page: three figures, the role chips in one row, and a chain filter that works with the type filter', async ({ page, u, request, phone }) => {
    const w = await xWindow(request);
    await page.goto(u('x/'));
    await expect(page.locator('.xks .xk')).toHaveCount(3);
    await expect(page.locator('.xks .xk').first().locator('b')).toHaveText(String(w.every.length));
    await expect(page.locator('[data-x="posts30"]')).toHaveText(/^\d+$/);
    const tops = await page.locator('.xroles li').evaluateAll((ls) => ls.map((l) => Math.round(l.getBoundingClientRect().top)));
    if (!phone) expect(new Set(tops).size, 'the role chips share one row').toBe(1);
    // the chain with the most posts, then one of its types
    const by = {}; for (const t of w.every) by[t.chain] = (by[t.chain] || 0) + 1;
    const [id, n] = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    // chains tied on the most posts are ordered by name on the page, so any of them may come first (12-18: Bitcoin and Ethereum at 15)
    const top = Object.keys(by).filter((c) => by[c] === n);
    await xPick(page, `[data-xc="${id}"]`); // past "+N more" or not, the chain with the most posts is among the first options
    await expect(page.locator(`.xbar [data-xc]`).nth(1)).toHaveAttribute('data-xc', new RegExp(`^(${top.join('|')})$`));
    await expect(page.locator('#xcount')).toContainText(String(n));
    await expect(page.locator('#xlist li[data-t]:visible')).toHaveCount(Math.min(LIM, n));
    expect(await page.locator('#xlist li[data-t]:visible').evaluateAll((ls) => ls.every((l) => l.dataset.c === ls[0].dataset.c))).toBe(true);
    const type = w.every.find((t) => t.chain === id).type, k = w.every.filter((t) => t.chain === id && t.type === type).length;
    await xPick(page, `[data-xt="${type}"]`);
    await expect(page.locator('#xcount')).toContainText(String(k));
    await expect(page.locator('#xlist li[data-t]:visible')).toHaveCount(Math.min(LIM, k));
  });

  test('X page: links to our pages open, outside links open a new tab, the rule links to the method', async ({ page, u, request }) => {
    await page.goto(u('x/'));
    await expect(page.locator('.xrule a[href$="method/#xtalk"]')).toHaveCount(1);
    await expect(page.locator(`.upd-tabs a[href$="/${u('x/')}"]`)).toHaveAttribute('aria-current', 'page'); // 0.7.31 (P205): one of the three views of Updates, not a menu entry
    await ownLinks(page, request);
    await outsideLinks(page);
  });
});

test.describe('Weekly changes page', () => {
  test('Loads and links each change to its chain, when there is a weekly issue', async ({ page, u, request }) => {
    const r = await request.get(u('changes/'));
    test.skip(r.status() === 404, 'no weekly issue published yet, so the page is not built');
    await page.goto(u('changes/'));
    await expect(page.locator('h1, h2').first()).toBeVisible();
    await ownLinks(page, request);
    await outsideLinks(page);
  });
});

// 12-03: with the daily patrol, a patrol issue can land on a day that already has a corrections issue. same_day_build.py builds
// that case at /pqb-same-day/ (e2e.yml runs it): /changes/ stays "Updates", and each issue opens at its own address
test.describe('Changes: a patrol issue on the same day as a corrections issue', () => {
  test('/changes/ stays "Updates" and lists both issues; each opens at its own address', async ({ page, request, lang }) => {
    const B = `/pqb-same-day/${lang === 'zh' ? 'zh/' : ''}`;
    if ((await request.get(B + 'changes/')).status() !== 200) {
      expect(process.env.CI, 'CI builds the same-day site first (e2e.yml)').toBeFalsy();
      test.skip(true, 'run python3 -B tests/e2e/same_day_build.py <serve dir> first');
    }
    await page.goto(B + 'changes/');
    await expect(page.locator('h1')).toHaveText(lang === 'zh' ? '动态' : 'Updates');
    await expect(page.locator('#stream .upd').first()).toBeVisible();
    await expect(page.locator('#app')).not.toContainText(lang === 'zh' ? '浏览器测试用的巡查变化。' : 'Fixture patrol change for the browser test.');
    const hrefs = await page.locator('section.watch a').evaluateAll((as) => as.map((a) => new URL(a.href).pathname));
    const patrol = hrefs.find((h) => /\/changes\/\d{4}-\d{2}-\d{2}-patrol\/$/.test(h));
    expect(patrol, 'the list links the patrol issue at changes/<date>-patrol/').toBeTruthy();
    const corr = patrol.replace(/-patrol\/$/, '/');
    expect(hrefs, 'and the corrections issue of the same day at changes/<date>/').toContain(corr);
    // the patrol issue's own page shows its change
    await page.locator('section.watch details.att-fold > summary').click(); // the issue list is one fold on /changes/ (0.7.14): a reader opens it first
    await page.locator(`section.watch a[href$="${patrol.split('/changes/')[1]}"]`).click();
    await expect(page).toHaveURL(new RegExp(`${patrol}$`));
    await expect(page.locator('.clist')).toContainText(lang === 'zh' ? '浏览器测试用的巡查变化。' : 'Fixture patrol change for the browser test.');
    // the corrections issue keeps its address and its corrections
    expect((await page.goto(corr)).status()).toBe(200);
    await expect(page.locator('h1')).not.toHaveText(lang === 'zh' ? '动态' : 'Updates');
    expect(await page.locator('.cr-g').count()).toBeGreaterThan(0);
    await expect(page.locator('#app')).not.toContainText(lang === 'zh' ? '浏览器测试用的巡查变化。' : 'Fixture patrol change for the browser test.');
  });
});

test.describe('Reference pages (built once their data file is in data/)', () => {
  test('Signature standards (§6.2): each standard leads with its NIST status and the chains using it; its designers sit in a fold; every other submission starts folded', async ({ page, u, request }) => {
    test.skip((await request.get(u('designers/'))).status() !== 200, 'designers page not built');
    await page.goto(u('designers/'));
    // 0.7.8 (专页 12-10): the designer lookup comes first, right under the lede, then the standards
    const top = async (sel) => (await page.locator(sel).first().boundingBox()).y;
    expect(await top('#dzq')).toBeLessThan(await top('.dz-std'));
    // FIPS 204 and 205 final on 13 Aug 2024, FIPS 206 in development, SP 800-208 final on 29 Oct 2020 (NIST's pages)
    const card = (id) => page.locator(`#a-${id}`);
    for (const id of ['crystals-dilithium', 'sphincs-plus']) {
      await expect(card(id).locator('.dz-h')).toContainText(/Final standard|正式标准/);
      await expect(card(id).locator('.dz-st')).toContainText(/August 13, 2024|2024 年 8 月 13 日|2024-08-13/); // the date in NIST's note
    }
    await expect(card('falcon').locator('.dz-h')).toContainText(/In development|制定中/);
    await expect(card('falcon').locator('.reach')).toContainText(/no draft yet|尚无草案/);
    await expect(card('sp800-208').locator('.dz-h')).toContainText(/Final standard|正式标准/);
    await expect(card('sp800-208').locator('.reach')).toContainText(/2020-10-29|29 Oct 2020|2020 年 10 月 29 日/);
    const data = await (await request.get('data/chains.json')).json();
    const xmss = data.chains.filter((c) => (c.algo_chips || []).includes('xmss')).map((c) => c.id);
    for (const id of xmss) await expect(page.locator(`#a-sp800-208 .dz-use a[href$="chains/${id}/"]`)).toHaveCount(1);
    for (const card of await page.locator('.dz-card:has(.dz-who)').all()) {
      const n = await card.locator('.authors li').count();
      expect(n).toBeGreaterThan(0);
      await expect(card.locator('.authors li:visible')).toHaveCount(0);
      await card.locator('.dz-who summary').click();
      await expect(card.locator('.authors li:visible')).toHaveCount(n);
    }
    await expect(page.locator('details.dz-g[open]')).toHaveCount(0);
    expect(await page.locator('.dz-std').innerText()).not.toContain('404');
  });

  // 0.7.31 (P215): the dates the chains set themselves, in place of the bars of how long each has run
  test('Milestones: the dates ahead stand beside the line on a desktop and under it on a phone; the list shows eight, then all; nothing runs over', async ({ page, u, phone }) => {
    await page.goto(u('milestones/'));
    await expect(page.locator('#fig-years, #run-rows')).toHaveCount(0);
    const line = await page.locator('#fig-since .cum .plot').boundingBox(), ahead = await page.locator('#fig-since .goal-p').boundingBox();
    if (phone) expect(ahead.y).toBeGreaterThan(line.y + line.height);
    else { expect(ahead.x).toBeGreaterThanOrEqual(line.x + line.width); expect(Math.abs(ahead.y - line.y), 'the same top').toBeLessThanOrEqual(1); }
    const out = await page.locator('#fig-since .goal-p').evaluate((p) => { const nist = p.querySelector('.goal-n').getBoundingClientRect(); return [...p.querySelectorAll('.goal-c')].flatMap((c) => { const b = c.querySelector('.goal-s').getBoundingClientRect();
      return [...c.querySelectorAll('.goal-d')].filter((d) => { const r = d.getBoundingClientRect(); return Math.abs(r.width - r.height) > 1 || r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || (r.right > nist.left && r.left < nist.right && r.top < nist.bottom && r.bottom > nist.top); }).map((d) => c.innerText.trim()); }); });
    expect(out, 'every ring round and inside its own quarter or year, none under the NIST line\'s label').toEqual([]);
    const rows = page.locator('#goal-rows > li'), n = await rows.count();
    await expect(page.locator('#goal-rows > li:visible')).toHaveCount(Math.min(n, 8));
    if (n > 8) { await page.locator('[data-run]').click(); await expect(page.locator('#goal-rows > li:visible')).toHaveCount(n); }
  });

  test('Signature designers: each scheme card lists the chains that use it, each linking to its chain page', async ({ page, u, request }) => {
    const r = await request.get(u('designers/'));
    test.skip(r.status() === 404, 'data/nist-signature-people.json not published yet, so the page is not built');
    await page.goto(u('designers/'));
    const use = page.locator('#a-crystals-dilithium .dz-use');
    await expect(use.locator('a').first()).toHaveAttribute('href', /chains\/[a-z0-9-]+\/$/);
    await expect(page.locator('.dz-card .dz-use')).toHaveCount(4);
    // affiliations show under the names, once the designers' fold is open (§6.2)
    await page.locator('#a-crystals-dilithium .dz-who summary').click();
    await expect(page.locator('#a-crystals-dilithium .authors .org').first()).toBeVisible();
  });

  test('Signature designers: a name in the record is found, a name outside it gets the neutral answer', async ({ page, u, request }) => {
    const r = await request.get(u('designers/'));
    test.skip(r.status() === 404, 'data/nist-signature-people.json not published yet, so the page is not built');
    await page.goto(u('designers/'));
    const q = page.locator('#dzq-i');
    await expect(q).toBeVisible();
    const name = (await page.locator('.dz-card .authors b').first().textContent()).trim();
    await q.fill(name.split(' ').pop());
    await q.press('Enter');
    await expect(page.locator('.dz-hits li.card').first()).toContainText(name);
    /* one wrong letter from four letters on, two from eight; ü as u or ue */
    for (const [typed, found] of [['dukas', 'Léo Ducas'], ['Bernstien', 'Bernstein'], ['lyubashevski', 'Lyubashevsky'], ['huelsing', 'Hülsing'], ['hulsing', 'Hülsing'], ['杜卡斯', 'Léo Ducas'], ['dukasi', 'Léo Ducas']]) {
      await q.fill(typed);
      await q.press('Enter');
      await expect(page.locator('.dz-hits'), typed).toContainText(found);
    }
    await q.fill('Bernxxxin');
    await q.press('Enter');
    await expect(page.locator('.dz-none')).toBeVisible();
    await expect(page.locator('#dz-res .dym [data-dz]').first()).toContainText('Bernstein');
    await q.fill('Zzqq Nobody');
    await q.press('Enter');
    await expect(page.locator('.dz-none')).toBeVisible();
    await expect(page.locator('.dz-hits')).toHaveCount(0);
  });

  test('Official timeline: a point opens its original sentence and link', async ({ page, u, request }) => {
    const r = await request.get(u('official/'));
    test.skip(r.status() === 404, 'data/authority-timeline.json not published yet, so the page is not built');
    await page.goto(u('official/'));
    await expect(page.locator('.of-today')).toBeAttached();
    await page.locator('details.of-all > summary').click(); // the full timeline sits in "All sources", closed at first
    // a phone draws the second timeline as a row of year buttons (0.7.25) instead of crowded points: a year opens its files
    const pt = page.locator('.of-n').last();
    const n = (await pt.isVisible()) ? pt : page.locator('.of-axis .of-dy').last();
    await n.scrollIntoViewIfNeeded();
    await n.click();
    await expect(page.locator('#of-panel a[href^="https://"]').first()).toBeVisible();
    await expect(page).toHaveURL(/official\/$/);
  });

  test('Token economics: rows carry no tags (one line per chain); the chain name\'s hover names them and the filters keep them', async ({ page, u, phone }) => {
    test.skip(phone, 'phone rows are one line without tags; the same values are filters in the sheet');
    await page.goto(u('#chains'));
    await expect(page.locator('#tbody .etags')).toHaveCount(0);
    const nm = page.locator('#tbody tr.row a.nm[title]').first();
    test.skip(!(await nm.count()), 'data/token-economics.json not published yet');
    expect((await nm.getAttribute('title')).length).toBeGreaterThan(2);
    await expect(page.locator('.fbtn[data-k="cons"]').first()).toBeAttached();
    const hs = await page.locator('#tbody tr.row').evaluateAll((rs) => rs.slice(0, 8).map((r) => r.getBoundingClientRect().height));
    for (const h of hs) expect(h, 'a table row stays short').toBeLessThan(100);
  });

  test('The chain title carries the project icon, and a chain without a recorded icon shows its first letter instead', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    await expect(page.locator('h1 img.cic')).toHaveCount(1);
    await expect.poll(() => page.locator('h1 img.cic').evaluate((im) => im.complete && im.naturalWidth > 0)).toBe(true);
    // whichever listed chain has no logo file now (0.7.31: read from the data; aere-network got its logo)
    await page.goto(u(''));
    const bare = await page.evaluate(() => { const c = window.PQ.chains.find((x) => !x.icon); return c && [c.id, c.name[0].toUpperCase()]; });
    if (!bare) return;
    await page.goto(u(`chains/${bare[0]}/`));
    await expect(page.locator('h1 img.cic')).toHaveCount(0);
    await expect(page.locator('h1 .cic.nic')).toHaveAttribute('data-l', bare[1]);
  });

  test('Token economics: a chain page shows consensus, issuance, burning and the supply cap with sources', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    const cap = page.locator('.kv:has(.v .mono)').filter({ hasText: '21,000,000 BTC' });
    test.skip(!(await cap.count()), 'data/token-economics.json not published yet');
    await expect(cap.locator('a[href^="https://"]')).toHaveCount(1);
    // a row with no value ('not verified') is not shown (G4), except the supply cap, which always has its row (O3, 12-03)
    await page.goto(u('chains/kaia/')); // Hyperliquid's cap was found on 2026-12-24
    const unv = page.locator('.kv').filter({ has: page.locator('.v', { hasText: /^(Not verified|未核实)$/ }) });
    await expect(unv).toHaveCount(1);
    await expect(unv.locator('.k')).toHaveText(/Supply cap|总量上限|Max supply|最大供应量/);
    // every chain has a record since 0.7.3 (12-03); a recorded cap of none reads "No maximum" with its source
    await page.goto(u('chains/verona/'));
    const none = page.locator('.kv').filter({ has: page.locator('.v', { hasText: /^(No maximum|无上限)/ }) });
    await expect(none).toHaveCount(1);
    await expect(none.locator('a[href^="https://"]')).toHaveCount(1);
  });
});

test.describe('404 page', () => {
  test('A missing address shows the 404 page in its language, and its search opens the table or the chain', async ({ page, lang, u }) => {
    const r = await page.goto(u('chains/no-such-chain/'));
    await expect(page.locator(`#nfq-${lang === 'zh' ? 'en' : 'zh'}`)).toBeHidden();
    expect(r.status()).toBe(404);
    const form = page.locator(`#nfq-${lang}`);
    await expect(form).toBeVisible();
    await expect(form).toHaveValue('no such chain');
    // a word that matches several chains opens the table filtered by it
    await form.fill('dilithium');
    await form.press('Enter');
    await page.waitForURL(/#chains\?q=dilithium$/);
    await expect(page.locator('#tbody tr.row').first()).toBeVisible();
    expect(page.url().includes('/zh/')).toBe(lang === 'zh');
    // an exact chain name opens that chain's page
    await page.goto(u('chains/no-such-chain/'));
    await page.locator(`#nfq-${lang}`).fill('bitcoin');
    await page.locator(`#nfq-${lang}`).press('Enter');
    await page.waitForURL(/chains\/bitcoin\/$/);
    expect(page.url().includes('/zh/')).toBe(lang === 'zh');
  });

  test('Its links go to the table and the method page', async ({ page, request }) => {
    await page.goto('chains/no-such-chain/');
    const hrefs = await page.locator('.nf a.btn').evaluateAll((as) => as.map((a) => a.href));
    expect(hrefs.length).toBe(2); // 0.7.14: the table and the method page; the second "method" button went (one way to each)
    for (const h of hrefs) expect((await request.get(h.split('#')[0])).status(), h).toBe(200);
    expect(hrefs.every((h) => h.startsWith(ORIGIN))).toBe(true);
  });
});

test.describe('Lists of X posts say each thing once', () => {
  for (const path of ['chains/bitcoin/', 'chains/ethereum/', 'x/']) {
    test(`/${path}: "X post checked" at most once per list, and a person's role once per run of their posts`, async ({ page, u, lang }) => {
      await page.goto(u(path));
      const word = lang === 'zh' ? 'X 帖核对' : 'X post checked'; // 12-03: each kind of date has its own name
      // 0.7.31 (P216): /x/ lists the posts as cards under a heading per day; the check date stands once per month, a run is within a day
      const r = await page.evaluate((word) => [...document.querySelectorAll('ol.xl, .xmon ol.upds')].map((ol) => {
        const box = ol.closest('.xmon') || ol.parentElement, n = (box.textContent.match(new RegExp(word, 'g')) || []).length;
        const li = [...ol.children].filter((x) => x.querySelector('.xh, .upd-w')).map((x) => ({ who: (x.querySelector('.xh b, .upd-w b') || {}).textContent, c: x.dataset.c,
          rel: x.querySelector('.xr') ? x.querySelector('.xr').textContent : x.querySelector('.upd-w') ? x.querySelector('.upd-w').textContent.split(' · ').slice(1).join() : '', at: [...ol.children].indexOf(x) }));
        let rep = 0;
        li.forEach((x, i) => { const y = li[i - 1]; if (y && x.at === y.at + 1 && x.c === y.c && x.rel && x.who === y.who && x.rel === y.rel) rep++; });
        return { n, rep };
      }), word);
      expect(r.length).toBeGreaterThan(0);
      expect(r.filter((x) => x.n > 1), 'lists with the check date more than once').toEqual([]);
      expect(r.filter((x) => x.rep), 'a role repeated on the next post by the same person').toEqual([]);
    });
  }
});

test.describe('Chain page top card says each thing once', () => {
  for (const id of ['bitcoin', 'tron', 'algorand', 'raqcoin']) {
    test(`/chains/${id}/: one credit line, one verdict sentence, the long algorithm label only in its section`, async ({ page, u, lang }) => {
      await page.goto(u(`chains/${id}/`));
      // 12-03: the page's Share menu moved by the title; its foot holds the one credit line of the page
      await expect(page.locator('main .crd'), 'one credit line on the page').toHaveCount(1);
      await expect(page.locator('.dhead .share-pop .crd'), 'credit line in the page\'s Share menu').toHaveCount(1);
      // 0.7.28 (老板 12-21): the faint "site · @balance0014" mark at the foot of the card (O8, 12-03) is gone; the credit goes with the Share menu
      await expect(page.locator('.answer > .sc-mark')).toHaveCount(0);
      /* 0.7.30: the answer under the title is the one sentence, at every stage; 0.7.31: the card opens with the steps */
      await expect(page.locator('.dhead .ans')).toHaveCount(1);
      expect(await page.locator('.answer > *').first().evaluate((el) => el.matches('section.steps'))).toBe(true);
      await expect(page.locator('.answer .wy-s.now')).toHaveCount(1);
      const facts = await page.locator('.answer').innerText();
      expect(facts, 'top card algorithm row is short').not.toMatch(/NIST round 3|第三轮/);
    });
  }
});

test.describe('Sharing and citing', () => {
  const local = (h) => h.replace(/^https:\/\/balance0014\.github\.io/, '').replace(/^\/post-quantum-blockchains\//, '');

  test('Every chart (home and milestones) has one Share menu in its head; the menu holds the link, the citation, the chart as PNG and SVG, and the data', async ({ page, u, lang, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit does not let a page read the clipboard back; the popover and its copy button are tested in Chromium and Firefox');
    // three charts on the home page and two on the milestones page (0.7.31: the dates ahead are part of its first; the by-year chart is on the home page only since 12-03)
    for (const [p, n] of [['milestones/', 2], ['', 3]]) {
      await page.goto(u(p));
      // Share is a small button in the card head; the credit line is printed on the archived images, not on the page
      await expect(page.locator('figure.fig .fig-h .share-b')).toHaveCount(n);
      await expect(page.locator('figure.fig .wm, figure.fig .fig-f')).toHaveCount(0);
      // no share card or "other formats" in any share menu (0.7.3); since 0.7.6 (专页 12-10) each chart's menu offers the chart
      // itself as PNG and SVG, one row, and nothing else as an image
      await expect(page.locator('.share-pop img:not(.sp-img img), .share-pop .sp-card, .share-pop .sp-more')).toHaveCount(0); // 0.7.13: the one picture is the panel's own, the image that goes out
      // fig-stages (C01) draws which chains are in the top: after the daily ranks move a coin in or out, the build leaves its
      // PNG and SVG out until the next data version (scripts/archive.py), so that one chart may offer the CSV only
      const c01wait = p === '' && (await page.locator('#fig-stages .share-pop .sp-dl a[href$=".png"]').count()) === 0;
      const ni = n - (c01wait ? 1 : 0);
      await expect(page.locator('figure.fig .share-pop .sp-dl a[href$=".png"]')).toHaveCount(ni);
      await expect(page.locator('figure.fig .share-pop .sp-dl a[href$=".svg"]')).toHaveCount(ni);
      await expect(page.locator('.share-pop :not(.sp-dl) > a[href$=".png"], .share-pop :not(.sp-dl) > a[href$=".svg"]')).toHaveCount(0);
      // one menu, one order on every chart (专页 12-10; 0.7.13): share targets, a divider, the ready-made text and link (a small row), one Download group
      // (PNG, SVG, CSV), then Cite
      const orders = await page.locator('figure.fig .share-pop').evaluateAll((ps) => ps.map((pop) => [...pop.children].map((e) =>
        e.matches('.sp-net') ? 'targets' : e.querySelector('.sp-l') ? 'link' : e.matches('hr.sp-div') ? 'divider'
          : e.matches('.sp-dlg') ? `download:${[...e.querySelectorAll('.sp-dl a')].map((a) => a.textContent.trim()).join(',')}` : e.matches('.sp-cite') ? 'cite' : 'other')
        .filter((k) => k !== 'other').join(' > ')));
      const want = Array(n).fill('targets > divider > link > download:PNG,SVG,CSV > cite');
      if (c01wait) want[0] = 'targets > divider > link > download:CSV > cite';
      expect(orders).toEqual(want);
    }
    // the attention chart offers its image in the same order
    await page.goto(u('attention/'));
    await expect(page.locator('[data-att-dl]')).toHaveText(['PNG', 'SVG']);
    await page.goto(u(''));
    const fold = page.locator('#fig-stages .mf-b[aria-expanded="false"]'); // phones show the chart folded at first
    if (await fold.isVisible()) await fold.click();
    const b = page.locator('#fig-stages .share-b');
    await b.scrollIntoViewIfNeeded();
    await b.click();
    await expect(b).toHaveAttribute('aria-expanded', 'true');
    const pop = page.locator('#sh-fig-stages');
    await expect(pop).toBeVisible();
    await pop.locator('.sp-txt > summary').click(); // 0.7.13: the ready-made text is a small row below the buttons
    await pop.locator('[data-shu]').click();
    const said = await clip(page), link = `https://balance0014.github.io/post-quantum-blockchains/${lang === 'zh' ? 'zh/' : ''}charts/stages/`; // 0.7.26 (A4): the chart's own address, with its own preview image
    expect(said.endsWith(link), said).toBe(true);
    expect(said.slice(0, -link.length).trimEnd(), 'the chart\'s share text, then the link (12-16)').toBe(await pop.locator('[data-shu]').getAttribute('data-t'));
    await pop.locator('.sp-cite > summary').click();
    await expect(pop.locator('.sp-cite pre')).toHaveCount(3);
    await expect(pop.locator('.sp-cite pre').nth(0)).toHaveText(lang === 'zh'
      ? /^出处：抗量子区块链进度表（balance0014\.github\.io\/post-quantum-blockchains\/zh\/#fig-stages） · github\.com\/Balance0014\/post-quantum-blockchains · 作者 @balance0014（x\.com\/balance0014），数据核对日期：\S+，数据版本 v[\d.]+。$/
      : /^Data: Post-Quantum Blockchains \(balance0014\.github\.io\/post-quantum-blockchains\/#fig-stages\) · github\.com\/Balance0014\/post-quantum-blockchains · by @balance0014 \(x\.com\/balance0014\), data checked .+, data version v[\d.]+\.$/);
    await expect(pop.locator('.sp-cite pre').nth(1)).toHaveText(/^Zhao, B\. \(\d{4}\)\. Post-Quantum Blockchains \(data version v[\d.]+\) \[Data set\]\. Retrieved .+, from https:\/\//);
    await pop.locator('.sp-cite [data-shc]').nth(2).click();
    expect(await clip(page)).toMatch(/^@misc\{pqblockchains\d{4},\n  author = \{Zhao, Balance\},\n  title = \{Post-Quantum Blockchains\},/);
    await expect(page.locator('#pop'), 'the "Copied" note').toHaveText(/^(Copied|已复制)$/);
    await expect(pop.locator('a[href$=".csv"]')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    await expect(b).toBeFocused();
  });

  test('A chain page keeps its own card as the link preview but offers no image to download; the share panel ends with the ID of the archived original, once (not in the hero)', async ({ page, u, request, lang }) => {
    await page.goto(u('chains/bitcoin/'));
    const og = await page.locator('meta[property="og:image"]').getAttribute('content');
    // the card is drawn at deploy time (0.7.5) at og/<lang>/chains/<id>.png
    expect(og).toMatch(new RegExp(`/og/${lang}/chains/bitcoin\\.png\\?v=[0-9a-f]{10}$`)); // one address for good, ?v moves with its pixels (12-10)
    expect((await request.get(local(og))).status()).toBe(200);
    await expect(page.locator('.dhead .share-b')).toHaveCount(1);
    await page.locator('.dhead .share-b').click();
    // no share card or image download; the embed section keeps its badge previews
    await expect(page.locator('.dhead .share-pop .sp-card, .dhead .share-pop a[href$=".png"], .dhead .share-pop a[href*="/cards/"]')).toHaveCount(0);
    await expect(page.locator('.dhead .share-pop img:not(.embx img):not(.sp-img img)')).toHaveCount(0);
    await expect(page.locator('.dhead .share-pop [data-shu]')).toHaveAttribute('data-shu', new RegExp('post-quantum-blockchains/' + (lang === 'zh' ? 'zh/' : '') + 'chains/bitcoin/$'));
    await expect(page.locator('.answer > .crd, .answer .crd-row > .crd')).toHaveCount(0);
    const crd = page.locator('.dhead .share-pop .crd');
    await expect(crd).toHaveCount(1);
    // 0.7.29 (老板 12-21, "@balance0014 … 可以不用展现"): no address, @balance0014, version or date on the page; the credit rides on what
    // leaves (shared text, cards, the citation panel). The foot keeps the ID, which opens the original
    await expect(crd).toHaveText(lang === 'zh' ? /^编号\s+v[\d.]+-bitcoin$/ : /^ID\s+v[\d.]+-bitcoin$/);
    // the ID opens the original on /verify/, or the data of its version when the pictures were not kept (docs/archive.md)
    const id = (await crd.first().locator('a').textContent()).trim();
    await page.goto(u('verify/'));
    await page.locator('#vf-q').fill(id);
    await page.locator('#vf-f button[type=submit]').click();
    await expect(page).toHaveURL(/(\/v\/[\d.]+\/#bitcoin|\/verify\/\?id=v[\d.]+-bitcoin)$/);
    if (page.url().includes('?id=')) await expect(page.locator('#vf-a li a').first()).toHaveAttribute('href', new RegExp(`/archive/v/${id.replace(/^v|-bitcoin$/g, '')}/data/chains\\.csv$`));
  });

  test('Every page has a link preview image that exists (a chain without an archived card falls back to the site card)', async ({ page, u, request }) => {
    for (const p of ['', 'chains/bitcoin/', 'chains/zcash/', 'chains/cardano/', 'designers/', 'attention/', 'questions/', 'changes/', 'method/', 'view/top-20/', 'view/stage-4/', 'compare/bitcoin-vs-ethereum/', 'make/', 'fix/']) {
      await page.goto(u(p));
      for (const sel of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
        const img = await page.locator(sel).getAttribute('content');
        // 12-10: each card sits at og/<lang>/<page>.png?v=<the first 10 hex of the SHA-256 of the file's bytes>
        // (scripts/og_cards.py). The file must be served, and a v that no longer matches its bytes fails: a redrawn card
        // gets a new v, so X and Telegram fetch it again instead of showing their cached copy.
        expect(img, `${p} ${sel}`).toMatch(/\/og\/(en|zh)\/[a-z0-9/._-]+\.png\?v=[0-9a-f]{10}$/);
        const res = await request.get(local(img));
        expect(res.status(), `${p} ${sel} ${img}`).toBe(200);
        const v = img.split('?v=')[1];
        expect(require('crypto').createHash('sha256').update(await res.body()).digest('hex').slice(0, 10), `${p} ${sel}: ?v is the hash of ${img}`).toBe(v);
      }
    }
  });

  test('A source with a web-archive copy shows "Archived" with the snapshot date on hover; x.com sources never do', async ({ page, u, request }) => {
    const arc = (await (await request.get('data/source-archive.json')).json()).snapshots;
    const chains = (await (await request.get('data/chains.json')).json()).chains;
    const c = chains.find((x) => (x.milestones || []).some((m) => arc[m.source_url]));
    test.skip(!c, 'no snapshot recorded yet');
    await page.goto(u(`chains/${c.id}/`));
    const fold = page.locator('#d-prog [data-fold][aria-expanded="false"]'); if (await fold.count()) await fold.first().click();
    const a = page.locator('#d-prog a.arc').first();
    await expect(a).toHaveText(/^(Archived|存档) ↗$/);
    await expect(a).toHaveAttribute('href', /^https:\/\/web\.archive\.org\/web\/\d{14}\//);
    await expect(a).toHaveAttribute('title', /\d{4}-\d\d-\d\d|\d{1,2} [A-Z][a-z]{2} \d{4}/);
    await expect(a).toHaveAttribute('aria-label', /\d{4}-\d\d-\d\d|\d{1,2} [A-Z][a-z]{2} \d{4}/);
    expect(Object.keys(arc).filter((x) => /^https?:\/\/([a-z0-9-]+\.)*(x|twitter)\.com\//.test(x))).toEqual([]);
  });

  test('A chart ID opens the original in its version\'s archive; an unknown ID says so', async ({ page, u }) => {
    await page.goto(u('verify/'));
    await page.locator('#vf-q').fill('v0.5-not-a-chart');
    await page.locator('#vf-f button[type=submit]').click();
    await expect(page.locator('#vf-m')).toBeVisible();
    await page.locator('#vf-q').fill('v0.5-c03');
    await page.locator('#vf-f button[type=submit]').click();
    await expect(page).toHaveURL(/\/v\/0\.5\/#C03$/);
    await expect(page.locator('#C03 img')).toBeVisible();
    // the page says once that these are the original files; the items do not repeat it
    await expect(page.locator('.arch > .note-small a')).toHaveCount(1);
    await expect(page.locator('#C03 .note-small')).toHaveCount(0);
  });

  test('An ID of a version without pictures leads to its data files, the ones it was drawn from first; so does the version\'s own address', async ({ page, u }) => {
    await page.goto(u('verify/'));
    const only = await page.evaluate(() => window.PQ.archs.filter((x) => x.f != null).map((x) => x.v));
    test.skip(!only.length, 'every version so far keeps its pictures');
    const v = only[0], data = `/raw/main/archive/v/${v}/data/`;
    for (const [id, file] of [['C03', 'chart-milestones-month.csv'], ['bitcoin', 'chains.csv']]) {
      await page.locator('#vf-q').fill(`v${v}-${id}`);
      await page.locator('#vf-f button[type=submit]').click();
      await expect(page).toHaveURL(new RegExp(`/verify/\\?id=v${v.replace(/\./g, '\\.')}-${id}$`));
      await expect(page.locator('#vf-a h2')).toHaveText(`v${v}-${id}`);
      await expect(page.locator('#vf-a li a').first()).toHaveAttribute('href', new RegExp(`${data}${file}$`));
    }
    await page.locator('#vf-q').fill(`v${v}-not-a-chart`);
    await page.locator('#vf-f button[type=submit]').click();
    await expect(page.locator('#vf-m')).toBeVisible();
    await expect(page.locator('#vf-a')).toBeHidden();
    await page.goto(u(`v/${v}/`));
    await expect(page).toHaveURL(/\/verify\/\?id=v[\d.]+$/);
    await expect(page.locator('#vf-a li a')).not.toHaveCount(0);
  });
});

test.describe('Warning labels', () => {
  /* No warning label (a risk note, "old parameters broken") stands in an overview place: the home page's cards and charts, the X page,
     the attention page, lists and summary strips, the share cards behind link previews. */
  const LABEL = '.chip.warn, .en-w, p.risk, .risk[role="note"]';
  const TEXT = /old parameters broken|旧参数已被攻破/i;
  const OVERVIEW = [
    ['', '#overview, #charts, #questions, #more'],
    ['x/', 'main'], ['attention/', 'main'], ['milestones/', 'main'], ['changes/', 'main'],
  ];
  for (const [p, scope] of OVERVIEW) {
    test(`No warning label in the overview places of /${p}`, async ({ page, u }) => {
      await page.goto(u(p));
      await page.waitForLoadState('networkidle');
      const area = page.locator(scope);
      expect(await area.count(), `${scope} exists`).toBeGreaterThan(0);
      const found = await area.locator(LABEL).evaluateAll((es) => es.map((e) => `${e.className}: ${e.textContent.trim().slice(0, 60)}`));
      expect(found, 'warning labels in an overview place').toEqual([]);
      const text = (await area.allInnerTexts()).join('\n');
      expect(text.match(TEXT), 'warning wording in an overview place').toBeNull();
    });
  }
  // 0.7.30 (P217): one form for every coin. What a coin's record says about an older parameter set stands in the rows every coin has (the
  // signature table, the dated progress), and the category page that held one coin leads to that coin
  test('Raqcoin reads like every other coin: no line, label or colour of its own; the old set in the signature table; the old view address opens its page', async ({ page, u }) => {
    await page.goto(u('chains/raqcoin/'));
    await expect(page.locator('.answer .risk, .answer .facts-note, .answer .lims, .list-notes, .nteam, #watch-note')).toHaveCount(0);
    // the one exception: why an old address should move, said once, in the slot on what holders can do
    await expect(page.locator('#ha-act')).toContainText(/broken in 2022|2022\s*年已被攻破/);
    const top = await page.evaluate(() => { const a = document.querySelector('.answer').cloneNode(true); a.querySelector('#ha-act').remove(); return document.querySelector('.dhead').textContent + a.textContent; }); // the slot stands first on a phone, so it is taken out, not cut from the text
    expect(top).not.toMatch(/broken|caveat|攻破|需要注意/i);
    await expect(page.locator('table.sigtab tr.sig-r', { hasText: 'Rainbow(16,32,32,32)' })).toContainText(/2022/);
    await openEverything(page);
    await expect(page.locator('#d-bg .ln-independent')).toHaveText(/single source|只有一个来源/);
    await page.goto(u('#chains?view=broken'));
    await expect(page.locator('#tbody tr.row')).toHaveCount(1);
    await expect(page.locator('#tbody tr.row')).toHaveAttribute('data-id', 'raqcoin');
    await page.goto(u('view/view-broken/'));
    await expect(page).toHaveURL(new RegExp(u('chains/raqcoin/') + '$'));
    await expect(page.locator('.dhead h1')).toContainText('Raqcoin');
  });
  test('The table rows carry no warning, audit or recoverability label', async ({ page, u }) => {
    await page.goto(u('#chains'));
    await page.locator('#showall button').click().catch(() => {});
    await expect(page.locator('#tbody tr.row').first()).toBeAttached();
    expect(await page.locator('#tbody').locator('.chip.warn, .fls, .fl, .mg, .bar6').count()).toBe(0);
    expect(((await page.locator('#tbody').allInnerTexts()).join('\n')).match(/old parameters broken|旧参数已被攻破|no audit found|未找到审计/i)).toBeNull();
    // 0.7.30: the name cell is the same for every coin: the icon (letters where there is no logo: .cic), the name, the ticker line and, for two weeks, "New"
    const cells = await page.locator('#tbody tr.row td.c-chain').evaluateAll((es) => es.map((e) => ({ id: e.parentNode.dataset.id, own: [...e.querySelectorAll('span')].map((x) => x.classList[0]).filter((k) => !['cic', 'nmr', 'nmt', 'sub', 'newb', 'rk', 'sdot', 'term'].includes(k)) })));
    expect(cells.length).toBeGreaterThan(90);
    expect(cells.filter((x) => x.own.length)).toEqual([]);
  });
  test('The native-chain card on the home page: four chains on a phone, one per row, with a link to all; from 641px every chain it names, side by side', async ({ page, u }) => {
    await page.goto(u(''));
    const li = page.locator('.en-nat .en-l li');
    const n = await li.count();
    expect(n).toBeGreaterThanOrEqual(8);
    expect(await li.evaluateAll((es) => es.filter((e) => e.getBoundingClientRect().height > 0).length), 'shown').toBe(await page.evaluate(() => innerWidth <= 640) ? 4 : n);
    await expect(page.locator('.en-nat .en-go')).toBeVisible();
    const w = await page.locator('.en-nat .en-l').evaluate((ul) => ({ ul: ul.getBoundingClientRect().width, li: [...ul.children].filter((e) => e.offsetHeight).map((e) => e.getBoundingClientRect().width) }));
    // 0.7.29 (12-22 review B2): each chain's recent line is shown whole, so a phone gives each chain the full row; a wider screen sets them side by side
    const narrow = await page.evaluate(() => innerWidth <= 640);
    for (const x of w.li) if (narrow) expect(x, 'each chain takes the row').toBeGreaterThan(w.ul * 0.95); else expect(x, 'chains side by side').toBeLessThan(w.ul * 0.6);
  });
  test('The share cards behind link previews carry no warning label', async ({ page, u }) => {
    await page.goto(u('?shot=1'));
    await expect(page.locator('.shot-card').first()).toBeAttached();
    expect(await page.locator('.shot-card').locator(LABEL).count()).toBe(0);
    const text = (await page.locator('.shot-card').allTextContents()).join('\n');
    expect(text.match(TEXT)).toBeNull();
  });
});

test.describe('Side-by-side blocks', () => {
  /* Blocks laid out next to each other in one row must look like a pair: neither may be far taller than its
     neighbour, or the shorter one sits on a large empty area. Each block is measured at its natural height (not
     stretched to the row). Fails when, in one row, the taller is more than 1.5 times and more than 200 px taller than
     the shorter. A sidebar (the contents list beside a long page) is meant to be short and is left out. */
  const PAGES = ['', 'questions/', 'milestones/', 'attention/', 'x/', 'method/', 'data/', 'about/', 'official/', 'designers/', 'verify/', 'changes/', 'chains/bitcoin/', 'chains/quantus/', 'chains/raqcoin/'];
  for (const p of PAGES) {
    test(`/${p}: blocks in one row are of similar height`, async ({ page, u, isMobile }) => {
      test.skip(isMobile, 'phones stack every block in one column');
      await page.goto(u(p));
      await page.waitForLoadState('networkidle');
      const bad = await page.evaluate(() => {
        document.querySelectorAll('main *').forEach((s) => { if (getComputedStyle(s).contentVisibility === 'auto') s.style.contentVisibility = 'visible'; });
        const out = [];
        const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.position !== 'absolute' && cs.position !== 'fixed'; };
        const name = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
        const natural = (k) => { const a = k.style.alignSelf, h = k.style.height; k.style.alignSelf = 'start'; k.style.height = 'auto'; const v = k.getBoundingClientRect().height; k.style.alignSelf = a; k.style.height = h; return v; };
        for (const box of document.querySelectorAll('main *')) {
          if (!/grid|flex/.test(getComputedStyle(box).display) || !vis(box)) continue;
          const kids = [...box.children].filter((k) => vis(k) && !/^(NAV|ASIDE)$/.test(k.tagName) && getComputedStyle(k).position !== 'sticky' && k.getBoundingClientRect().width >= 220 && k.getBoundingClientRect().height >= 120);
          if (kids.length < 2) continue;
          const rows = [];
          for (const k of kids) { const t = k.getBoundingClientRect().top; const row = rows.find((r) => Math.abs(r.t - t) < 4); if (row) row.k.push(k); else rows.push({ t, k: [k] }); }
          for (const r of rows) {
            if (r.k.length < 2) continue;
            const m = r.k.map((k) => ({ k, h: natural(k) }));
            const hi = Math.max(...m.map((x) => x.h)), lo = Math.min(...m.map((x) => x.h));
            if (hi > lo * 1.5 && hi - lo > 200) out.push(`${name(box)}: ${m.map((x) => `${name(x.k)} ${Math.round(x.h)}px`).join(' vs ')}`);
          }
        }
        return [...new Set(out)];
      });
      expect(bad, 'unbalanced side-by-side blocks').toEqual([]);
    });
  }
});

// Rule B: a chain's timeline is its key events, newest first (every dated list on the site is; boss rule), by the day each
// happened; our own checks are not rows
test.describe('Chain timelines', () => {
  const IDS = ['bitcoin', 'ethereum', 'solana', 'raqcoin', 'near', 'qrl', 'monero', 'kaspa', 'tron', 'dash'];
  // the same convention as build_site.day_of: a month counts as its 15th, a quarter as the 15th of its middle month
  const day = (s) => { const q = /^(\d{4})-Q([1-4])$/.exec(s || ''); if (q) return `${q[1]}-${String((q[2] - 1) * 3 + 2).padStart(2, '0')}-15`;
    const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(s || ''); return m ? `${m[1]}-${m[2]}-${m[3] || '15'}` : null; };
  test('Rows run newest to oldest, dateless rows sit in their own list at the end, and no row is one of our checks', async ({ page, u, request }) => {
    const all = await (await request.get('data/chains.json')).json();
    for (const id of IDS) {
      const ms = ((all.chains || all).find((c) => c.id === id) || {}).milestones || [];
      await page.goto(u(`chains/${id}/`));
      const rows = page.locator('#d-prog .tlbox > ol.timeline > li.tl');
      const texts = await rows.locator('.txt').allTextContents();
      for (const t of texts) expect(t, `${id}: a check is not an event`).not.toMatch(/\bchecked \d|network check|chain data check|核对于\s\d/i);
      const dates = ms.filter((m) => m.verified !== false && m.date).map((m) => day(m.date));
      expect(dates, `${id}: dates in the data run oldest to newest`).toEqual([...dates].sort());
      // dated rows are all in the main list, newest first (the data keeps them oldest first); a dateless row is never above a dated one
      expect(await rows.count(), id).toBe(dates.length);
      const shown = await rows.evaluateAll((ls) => ls.map((l) => l.dataset.d));
      expect(shown, `${id}: rows run newest first`).toEqual([...shown].sort().reverse());
      if (dates.length) expect(shown[0], `${id}: the first row is the latest event`).toBe(dates[dates.length - 1]);
      await expect(page.locator('#d-prog .tlbox > ol.timeline .when.nd'), id).toHaveCount(0);
      const nd = ms.filter((m) => m.verified !== false && !m.date).length;
      await expect(page.locator('#d-prog .tl-nd li.tl'), id).toHaveCount(nd);
      await expect(page.locator('#d-prog .tl', { hasText: /Closed without merge|未合并即关闭/ }), id).toHaveCount(0);
    }
  });

  test('At most six rows show at first; the rest open with one button and fold again', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    const rows = page.locator('#d-prog .tlbox > ol.timeline > li.tl');
    const n = await rows.count();
    test.skip(n <= 6, 'needs a chain with more than six rows');
    await expect(page.locator('#d-prog .tlbox > ol.timeline > li.tl:visible')).toHaveCount(6);
    const b = page.locator('#d-prog .tl-more button');
    await b.click();
    await expect(page.locator('#d-prog .tlbox > ol.timeline > li.tl:visible')).toHaveCount(n);
    await b.click();
    await expect(page.locator('#d-prog .tlbox > ol.timeline > li.tl:visible')).toHaveCount(6);
  });

  test('The timeline leads with its latest event, without a duplicate summary', async ({ page, u }) => {
    for (const id of ['bitcoin', 'raqcoin', 'ethereum']) {
      await page.goto(u(`chains/${id}/`));
      await expect(page.locator('#d-prog .section-h .note-small:not(.sp-hold)'), id).toHaveCount(0);
      await expect(page.locator('#d-prog'), id).not.toContainText(/in the last 90 days|近\s90\s天已录入/);
      const order = await page.locator('#d-prog').evaluate((s) => { const t = s.querySelector('.tlbox, .tl-nothing'), x = s.querySelector('.xtalk');
        return !t || !x || !!(t.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING); });
      expect(order, `${id}: X block after the timeline`).toBe(true);
    }
  });

  test('A row has one type label; a status that repeats it is not written', async ({ page, u }) => {
    for (const id of ['bitcoin', 'ethereum', 'raqcoin']) {
      await page.goto(u(`chains/${id}/`));
      const bad = await page.locator('#d-prog li.tl').evaluateAll((ls) => ls.filter((li) => li.querySelectorAll('.ttag').length !== 1
        || /^(Status|状态)[:：]\s*(Merged|Released|Live|Running|Testnet|Published|Live on mainnet|Live on testnet|Public)\s*(·|$)/i.test((li.querySelector('.l2') || {}).textContent || '')).map((li) => li.textContent.slice(0, 80)));
      expect(bad, id).toEqual([]);
    }
  });
});

// Rule H: one date style a page; one "Last checked" on a chain page
test.describe('Dates', () => {
  const PAGES = ['', 'questions/', 'chains/bitcoin/', 'chains/raqcoin/', 'chains/cardano/', 'method/', 'official/', 'designers/', 'x/', 'edge-cases/', 'attention/', 'milestones/', 'changes/', 'about/'];
  test('English pages write days as "27 Nov 2026"; Chinese pages as 2026-11-27, never as 年月日', async ({ page, u, lang }) => {
    for (const p of PAGES) {
      const r = await page.goto(u(p));
      if (r.status() !== 200) continue;
      const text = await page.locator('main').evaluate((m) => { const c = m.cloneNode(true);
        c.querySelectorAll('code, pre, blockquote, textarea, script, style, [hidden]').forEach((e) => e.remove()); return c.textContent; });
      const re = lang === 'zh' ? /\d{4} ?年 ?\d{1,2} ?月 ?\d{1,2} ?日/ : /\b\d{4}-\d{2}-\d{2}\b/;
      expect(text.match(re), `${p || 'home'}: ${(text.match(new RegExp(`.{0,40}${re.source}.{0,20}`)) || [''])[0]}`).toBeNull();
    }
  });
  // 0.7.4 §6.6 (12-09): next to the check date, the next monthly re-check: the first Monday of a month after it, or
  // "under way this month" once that Monday has passed
  // 0.7.14 (A3, cuts.md row 10): the header says when the chain was checked; the schedule (a first Monday each month) is the method page's
  test('A chain page header shows the check date and no re-check schedule (that is on the method page)', async ({ page, u, lang }) => {
    for (const id of ['bitcoin', 'raqcoin']) {
      await page.goto(u(`chains/${id}/`));
      const ans = await page.locator('.dhead .ans').innerText(), meta = await page.locator('.dhead .meta').innerText();
      expect(ans, `${id}: the check date`).toMatch(lang === 'zh' ? /\d{4}-\d{2}-\d{2}\s核对：/ : /, checked \d{1,2} \w{3} \d{4}:/);
      expect(meta, `${id}: the date is said once`).not.toMatch(/\d{4}/);
      expect(ans + meta).not.toMatch(/Next re-check|Re-check under way|下次复核/);
    }
    await page.goto(u('method/'));
    await expect(page.locator('main')).toContainText(lang === 'zh' ? /每月/ : /first Monday|every month|once a month/i);
  });

  test('A chain page shows one "Data checked", whose ⓘ lists each part\'s own date', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    await expect(page.locator('main')).not.toContainText(/Network data checked|网络数据核对于|Sources checked|出处核对于/);
    // 0.7.30: the date is in the answer, once; its definition lists each part's own date
    const day = page.locator('.dhead .ans .term').filter({ hasText: /^(checked \d|\d{4}-\d{2}-\d{2}\s核对)/ });
    await expect(day).toHaveCount(1);
    await expect(day).toHaveAttribute('data-def', /(Network and code data|网络和代码数据)[:：]/);
  });
  // 12-03 (boss, review 11): every date on a chain page is named for what it is (data checked, corrected, X post checked, site
  // check, supply data checked), and one name never carries two different dates on the same page
  for (const id of ['bitcoin', 'ethereum', 'raqcoin', 'qrl']) {
    test(`/chains/${id}/: one name, one date`, async ({ page, u, lang }) => {
      await page.goto(u(`chains/${id}/`));
      const t = await page.locator('main').evaluate((m) => m.innerText);
      const NAMES = lang === 'zh' ? ['数据核对', 'X 帖核对', '本站核查', '供应数据核对', '最近核对'] : ['Data checked', 'X post checked', 'Site check', 'supply data checked', 'Last checked', 'last checked'];
      const D = lang === 'zh' ? '(\\d{4}-\\d{2}-\\d{2})' : '(\\d{1,2} [A-Z][a-z]{2} \\d{4})';
      const bad = [];
      for (const n of NAMES) {
        const ds = new Set([...t.matchAll(new RegExp(`(?<![\\w\\u4e00-\\u9fff])${n}[ :：]*${D}`, 'g'))].map((m) => m[1]));
        if (ds.size > 1) bad.push(`${n}: ${[...ds].join(', ')}`);
      }
      expect(bad).toEqual([]);
      expect(t, 'the old shared name is gone').not.toMatch(lang === 'zh' ? /最近核对/ : /[Ll]ast checked/);
    });
  }
});

// Rule I: a skip link, and text contrast on the chain-page timeline and the home table
test.describe('Accessibility', () => {
  test('The first Tab shows "Skip to content", which moves focus to the content', async ({ page, u, phone }) => {
    test.skip(phone, 'keyboard');
    await page.goto(u('chains/bitcoin/'));
    await page.keyboard.press('Tab');
    const s = page.locator('a.skip');
    await expect(s).toBeFocused();
    await expect(s).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page.locator('main#main')).toBeFocused();
  });

  const settle = (page) => page.evaluate(() => Promise.race([Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 3000))]));
  const contrast = (sel) => (els) => {
    /* computed colours come as rgb()/rgba() (0–255) or, from color-mix(), as color(srgb r g b / a) (0–1) */
    const rgb = (c) => { const k = c.startsWith('color(') ? 255 : 1, m = c.replace(/^color\(srgb/, '').match(/[\d.]+/g).map(Number);
      return { r: m[0] * k, g: m[1] * k, b: m[2] * k, a: m.length > 3 ? m[3] : 1 }; };
    const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const bgOf = (e) => { for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c.a > 0.5) return c; } return rgb(getComputedStyle(document.body).backgroundColor); };
    const out = [];
    for (const e of els) {
      if (!e.textContent.trim() || !e.getClientRects().length) continue;
      const cs = getComputedStyle(e); let op = 1; for (let n = e; n; n = n.parentElement) op *= +getComputedStyle(n).opacity;
      const fg = rgb(cs.color), bg = bgOf(e), a = fg.a * op;
      const mix = { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a) };
      const [L1, L2] = [lum(mix), lum(bg)].sort((x, y) => y - x), ratio = (L1 + 0.05) / (L2 + 0.05);
      const size = parseFloat(cs.fontSize), large = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700);
      if (ratio < (large ? 3 : 4.5)) out.push(`${e.className || e.tagName} "${e.textContent.trim().slice(0, 30)}" ${ratio.toFixed(2)}`);
    }
    return out;
  };
  for (const theme of ['dark', 'light']) {
    test(`Text on the chain-page timeline and in the home table reaches 4.5:1 (${theme})`, async ({ page, u, phone }) => {
      for (const p of ['chains/bitcoin/', 'chains/raqcoin/', 'chains/near/']) {
        await page.goto(u(p));
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
        await settle(page);
        if (await page.locator('#d-prog .tl-more button').count()) await page.locator('#d-prog .tl-more button').click();
        const bad = await page.locator('#d-prog li.tl .ttag, #d-prog li.tl .nptag, #d-prog li.tl .txt, #d-prog li.tl .when, #d-prog li.tl .l2, #d-prog .section-h .note-small').evaluateAll(contrast());
        expect(bad, p).toEqual([]);
      }
      await page.goto(u(''));
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await page.locator('#tbody').scrollIntoViewIfNeeded();
      await settle(page);
      const bad = await page.locator('#tbody tr:nth-child(-n+40) td :is(span, a, b, small, button, div):not(svg *), #tbody tr:nth-child(-n+40) td').evaluateAll(contrast());
      expect(bad, 'home table').toEqual([]);
    });
  }
});

// Rule C: one thing is said once on a page. A sentence of 8 words or more (16 characters in Chinese) in the page's running
// text may not appear twice. Per-item labels are not running text: table cells, list-row headers, source and date lines
// (small print), the posts in an X list, chart captions, navigation, footer and the disclaimer.
test.describe('Each thing said once', () => {
  const PAGES = ['', 'questions/', 'method/', 'about/', 'edge-cases/', 'official/', 'designers/', 'milestones/', 'attention/', 'x/', 'changes/', 'data/'];
  test('Running text on the main pages has no sentence twice', async ({ page, u }) => {
    for (const p of PAGES) {
      const r = await page.goto(u(p));
      if (r.status() !== 200) continue;
      expect(await page.locator('main').evaluate(repeated), p || 'home').toEqual([]);
    }
  });
  // on every chain page: in 'Every chain page loads' above (one opening of each page since 0.7.35)
  // 12-03: a Chinese date followed by a time kept its space ("2025-11-28 00:00 UTC", never "2025-11-2800:00")
  test('A date followed by a time keeps the space between them', async ({ page, u, lang }) => {
    await page.goto(u('chains/bitcoin/')); // the time of its last block, in Basics
    const t = await page.locator('#app').evaluate((e) => e.textContent); // a phone folds some sections; their text is still the page's
    expect(t).not.toMatch(/\d{4}-\d{2}-\d{2}\d{2}:\d{2}/);
    // a block of the day of the check is written with its time alone
    expect(t).toMatch(lang === 'zh' ? /(\d{4}-\d{2}-\d{2} |[^\d\s-]\s*)\d{2}:\d{2} UTC/ : /\d{1,2} [A-Z][a-z]{2} \d{4}/);
  });
  // 12-03: the rules above and below the designers' count line run the full width of the column
  test('The designers count line spans its column', async ({ page, u }) => {
    await page.goto(u('designers/'));
    const [w, pw] = await page.locator('.dz-counts').evaluate((e) => [e.getBoundingClientRect().width, document.getElementById('standards').getBoundingClientRect().width]);
    expect(w).toBeGreaterThan(pw * 0.97);
  });
});

// 0.7.6 (专页 12-10): the method versions table has no "Chains re-rated" column (the CSV keeps it)
test('The method versions table shows version, date and what changed, and no re-rated chains column', async ({ page, u, lang }) => {
  await page.goto(u('method/'));
  await expect(page.locator('table.mvt thead th')).toHaveText(lang === 'zh' ? ['版本', '生效日期', '改了什么'] : ['Version', 'In effect from', 'What changed']);
  await expect(page.locator('table.mvt tbody tr').first().locator('td')).toHaveCount(3);
});

// 0.7.6 (专页 12-10 audit: "a back-to-top button on long pages"): it is on every page since 0.7.4. On a computer it shows
// past the first screen; on a phone only while the reader scrolls back up, so it never sits on the text being read.
for (const p of ['method/', 'edge-cases/', 'chains/bitcoin/', 'x/']) {
  test(`Back to top on a long page (${p}): shows when wanted, 44 px, returns to the top and to the title`, async ({ page, u, isMobile }) => {
    await page.goto(u(p));
    const b = page.locator('.totop'), vh = page.viewportSize().height;
    await page.evaluate((y) => window.scrollTo(0, y), vh * 2.5); await page.waitForTimeout(250);
    if (isMobile) {
      await expect(b, 'hidden while reading down a phone screen').toBeHidden();
      await page.evaluate((y) => window.scrollTo(0, y), vh * 2.2); await page.waitForTimeout(250);
    }
    await expect(b).toBeVisible();
    const box = await b.boundingBox(); expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    await expect(b).toHaveAttribute('aria-label', /.+/);
    await b.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5);
    await expect(page.locator('main h1, main').first()).toBeFocused();
  });
}

// 0.7.7 patch (专页 12-10): a section's one-line opening states its rule; it never restates the heading. A section with no
// single rule has no opening line (its heading already says what it covers), so no "What this covers:" lines.
// Near-copy: the share of the line's content words (zh: characters) that the heading already has; above 0.6 fails.
const STOP_EN = new Set('a an the and or of to in on at by for from with its it is are be what each how this that these those all every any as into than then their there which who whom your our we can do does not no only'.split(' '));
const STOP_ZH = new Set([...'的和与及以每个一了是在有不也或而就都其这那各什么怎么如何']);
const words = (t, zh) => new Set(zh ? [...t].filter((c) => /[\u4e00-\u9fff]/.test(c) && !STOP_ZH.has(c)).concat((t.match(/[A-Za-z0-9]+/g) || []).map((w) => w.toLowerCase()))
  : (t.toLowerCase().match(/[a-z0-9]+/g) || []).filter((w) => !STOP_EN.has(w)).map((w) => w.replace(/(ies|es|s)$/, '')));
const overlap = (line, head, zh) => { const L = words(line, zh), H = words(head, zh); return L.size ? [...L].filter((w) => H.has(w)).length / L.size : 0; };
test('The near-copy measure trips on lines that restate their heading (the two that were removed)', () => {
  expect(overlap('each filter, and what each of its options means.', 'Filters and what each option means', false)).toBeGreaterThan(0.6);
  expect(overlap('首页上每个数字是怎么算的。', '首页数字怎么算', true)).toBeGreaterThan(0.6);
});
for (const p of ['method/', 'edge-cases/']) {
  test(`/${p}: each section's opening line states its rule, never restates the heading`, async ({ page, u, lang }) => {
    await page.goto(u(p));
    const secs = await page.evaluate(() => [...document.querySelectorAll('#app h2')].map((h) => {
      const n = h.nextElementSibling, t = n && (n.matches('p.m-tl') ? n : n.matches('details.m-more') ? n.querySelector(':scope > summary .m-tl') : null);
      return { id: h.id, head: h.textContent.trim(), line: t ? t.textContent.trim() : null };
    }).filter((s) => s.line));
    expect(secs.length, 'the pages keep their rule lines').toBeGreaterThan(p === 'method/' ? 8 : 1);
    for (const s of secs) {
      expect(s.line, `${s.id}: no "What this covers:" line`).not.toMatch(/^(What this covers|本节内容)/);
      expect(overlap(s.line, s.head, lang === 'zh'), `${s.id}: "${s.line}" restates "${s.head}"`).toBeLessThanOrEqual(0.6);
      expect(s.line.length, `${s.id}: one line`).toBeLessThan(lang === 'zh' ? 70 : 160);
    }
  });
}
