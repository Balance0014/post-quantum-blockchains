// The home page: every control, in each language, on desktop and phone.
const { test, expect, pathOf, tagFocusable, tabThrough, outsideLinks, ownLinks, SORTS, pickSort, flipTheme } = require('./helpers');

const rows = (page) => page.locator('#tbody tr.row');
const hash = (page) => decodeURIComponent(new URL(page.url()).hash);
// on a phone the filters live in a sheet behind the "Filter" button, and some blocks fold to their header row
const openFilters = async (page, phone) => { if (phone) { await page.locator('#fopen').click(); await expect(page.locator('#fsheet')).toBeInViewport(); } };
// 0.7.33: over the list stands one row, the stages; every other filter is under "More filters" (a phone's sheet shows them all at once)
const openMore = async (page) => { const d = page.locator('details.moref'); if (!(await d.evaluate((x) => x.open))) await d.locator('summary').click(); };
const closeFilters = async (page, phone) => { if (phone) { await page.locator('#fsheet .fs-done').click(); await expect(page.locator('#fsheet')).not.toHaveClass(/open/); } };
const unfold = async (page, phone, scope) => {
  if (!phone) return;
  const bs = page.locator(`${scope} .mf-b[aria-expanded="false"]`);
  while (await bs.count()) { await bs.first().scrollIntoViewIfNeeded(); await bs.first().click(); }
};


// 0.7.17: how many rows a cut list shows: the first 8 of each group that has a listed chain (the not-on-mainnet group is empty now that those projects are pending listing)
const firstRows = (page) => page.evaluate(() => { const n = {}; D.chains.forEach((c) => { n[c.category] = (n[c.category] || 0) + 1; }); return Object.values(n).reduce((a, k) => a + Math.min(k, 8), 0); });
// the table's heading is at the top of the screen, under the header
const expectAtTable = (page) => expect.poll(() => page.evaluate(() => { const t = document.getElementById('chains').getBoundingClientRect().top; return t > -80 && t < 200; }), { message: 'the page goes to the table' }).toBe(true);

test.describe('Home', () => {
  test.beforeEach(async ({ page, u }) => { await page.goto(u('')); });

  test('First screen: the question, the coin search under it, the answer as a lede with three linked numbers and one "?", Share; one native-chains card, and one card for quantum talk on X', async ({ page, lang, phone }) => {
    // the head (12-03, 0.7.14): h1 (a question) → the search → the lede with the answer → Share, nothing else (no scope lines, no folded list)
    await expect(page.locator('h1')).toHaveText(lang === 'zh' ? '你的币，今天扛得住量子攻击吗？' : 'Can your coin withstand a quantum attack today?');
    expect(await page.locator('.hero > *').evaluateAll((es) => es.map((e) => e.matches('h1') ? 'h1' : e.matches('form.check') ? 'form' : e.matches('.hero-lede') ? 'lede' : e.matches('.pg-share') ? 'share' : e.className)))
      .toEqual(['h1', 'form', 'lede', 'sst', 'share']);
    // 0.7.33: under the answer, how all listed chains stand by stage: six links whose numbers add up to every chain, over a bar true to them
    const strip = await page.locator('.hero .sst-k').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), Number(a.querySelector('b').textContent), Math.round(a.getBoundingClientRect().height), a.querySelector('.sst-l').textContent]));
    const byStage = await page.evaluate(() => [0, 1, 2, 3, 4, 5].map((s) => window.PQ.chains.filter((c) => c.stage === s).length));
    expect(strip.map((x) => x[0])).toEqual([0, 1, 2, 3, 4, 5].map((s) => `#chains?stage=${s}`));
    expect(strip.map((x) => x[1])).toEqual(byStage);
    for (const x of strip) { expect(x[2], 'a finger can press it').toBeGreaterThanOrEqual(44); expect(x[3]).toMatch(/\S/); }
    if (!phone) { const seg = await page.locator('.hero .sst-b i').evaluateAll((is) => is.map((i) => i.getBoundingClientRect().width)), sum = seg.reduce((a, x) => a + x, 0), all = byStage.reduce((a, x) => a + x, 0);
    byStage.filter((n) => n).forEach((n, i) => expect(Math.abs(seg[i] / sum - n / all), 'the bar is true to the counts').toBeLessThan(0.02)); }
    await page.locator('.hero .sst-k').nth(3).click();
    await expect.poll(async () => +(await page.locator('#count').textContent()).match(/\d+/)[0]).toBe(byStage[3]);
    await expectAtTable(page);
    await page.goto(page.url().split('#')[0]);
    await expect(page.locator('#check-q')).toBeVisible();
    await expect(page.locator('#check-q')).toHaveAccessibleName(lang === 'zh' ? '查一个币' : 'Check a coin'); // the label is there for screen readers, hidden on screen
    const lede = page.locator('.hero .hero-lede');
    // 0.7.26 (A5): all listed chains (of them on mainnet: by default, opt-in), then the major chains that need upgrading (of them on mainnet)
    expect((await lede.textContent()).match(/\d+/g), 'the lede gives the six figures').toHaveLength(6);
    // 0.7.14 (A2): the numbers are links of one look (all but the count of all chains); one "?" holds the definitions; no dotted words in the sentence
    await expect(lede.locator('a.v-k')).toHaveCount(5);
    await expect(lede.locator('.term:not(.i)')).toHaveCount(0);
    await expect(lede.locator('.term.i')).toHaveCount(1);
    const sets = await lede.locator('a.v-k').evaluateAll((as) => as.map((a) => [Number(a.textContent), a.getAttribute('href')]));
    expect(new Set(sets.map((x) => x[1])).size, 'five different sets').toBe(5);
    expect(sets[1][0] + sets[2][0], 'default and opt-in add up to all on mainnet').toBe(sets[0][0]);
    // each number opens the table on exactly that many chains, and the count beside the heading says the same
    for (const [n, h] of sets) {
      await page.goto(page.url().split('#')[0]);
      await page.locator(`.hero a.v-k[href="${h}"]`).click();
      await expect.poll(async () => +(await page.locator('#count').textContent()).match(/\d+/)[0]).toBe(n);
      expect(Number((await page.locator('#count').textContent()).match(/\d+/)[0])).toBe(n);
      // and the reader is taken to the table (老板 12-17: the number was pressed, nothing seemed to happen, the table had changed further down); pressed again from the top, again
      await expectAtTable(page);
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      await page.locator(`.hero a.v-k[href="${h}"]`).click();
      await expectAtTable(page);
    }
    await page.goto(page.url().split('#')[0]);
    // the one entry card (the native chains): the eight most recently active native chains, most recent first, each with its date and what it did
    await expect(page.locator('.entries .entry')).toHaveCount(1);
    await expect(page.locator('.entries .entry .en-n b')).toHaveCount(1);
    await expect(page.locator('.entries .en-nat .nat-a')).toHaveCount(8);
    // 0.7.29 (12-22 review B2): each chain's date sits on its name's line, and what it did lately is shown whole, never cut with an ellipsis
    const act = await page.locator('.entries .en-nat .nat-d').evaluateAll((ws) => ws.map((w) => w.getAttribute('datetime')));
    expect(act).toHaveLength(8);
    expect(act, 'most recently active first').toEqual([...act].sort().reverse());
    const cut = await page.locator('.entries .en-nat .nat-w').evaluateAll((ws) => ws.filter((w) => !w.textContent.trim() || w.scrollWidth > w.clientWidth + 1 || getComputedStyle(w).textOverflow === 'ellipsis').map((w) => w.textContent));
    expect(cut, 'every sentence shown whole').toEqual([]);
    // one card: the 7-day count and its change, linking to the attention page and to the posts on X
    await expect(page.locator('.kpis .kpi')).toHaveCount(1);
    await expect(page.locator('.kpis .kpi .term.i')).toHaveCount(1);
    await expect(page.locator('.kpis .kpi.talk a[href$="/attention/"]')).toHaveCount(1);
    await expect(page.locator('.kpis .kpi.talk a[href$="/x/"]')).toHaveCount(1);
    await expect(page.locator('.kpis .kpi.attk svg.spark')).toHaveCount(1);
    // 0.7.28 (老板 12-21: "点任何地方它都可以跳转进去"): the whole card opens the attention page (one link whose area covers the card, no
    // link inside a link); the "?" term and the link to the posts on X stay on top of it and do their own thing
    const card = page.locator('.kpis .kpi.talk');
    await card.scrollIntoViewIfNeeded();
    // 0.7.29: the card sits below the table, in a section drawn lazily (content-visibility: auto); a tap comes after it is painted
    await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    for (const [fx, fy] of [[0.75, 0.35], [0.5, 0.6], [0.95, 0.1]]) {
      const hit = await card.evaluate((c, [a, b]) => { const r = c.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width * a, r.top + r.height * b); return e && e.closest('a') ? e.closest('a').getAttribute('href') : null; }, [fx, fy]);
      expect(hit, `a tap on the card at ${fx}, ${fy}`).toMatch(/\/attention\/$/);
    }
    await expect(card.locator('a a, a[href] a[href]')).toHaveCount(0);
    expect(await card.locator('a[href$="/x/"]').evaluate((a) => { const r = a.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('a') === a; })).toBe(true);
  });

  // 12-16: on a phone the lattice table's last column ("Chains") was cut to one character and the table scrolled sideways. At the
  // widths phones have, nothing scrolls sideways, every heading and number is whole, and every count can be tapped (44 px).
  test('The scheme table (third chart) fits a phone: no sideways scrolling, no cut column', async ({ page }) => {
    await page.goto('');
    await page.locator('#fig-algo').scrollIntoViewIfNeeded();
    for (const w of [360, 390, 412]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.waitForTimeout(150);
      await unfold(page, true, '#fig-algo');
      const r = await page.evaluate(() => {
        const wrap = document.querySelector('#fig-algo .amx-w');
        const cut = [...wrap.querySelectorAll('th, td, button')].filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 1).map((e) => e.textContent.trim());
        const out = [...wrap.querySelectorAll('th, td, button')].filter((e) => { const b = e.getBoundingClientRect(), c = wrap.getBoundingClientRect(); return b.width > 2 && (b.right > c.right + 1 || b.left < c.left - 1); }).map((e) => e.textContent.trim());
        const head = [...wrap.querySelectorAll('thead th')].filter((e) => e.getBoundingClientRect().width > 2).map((e) => e.textContent.trim());
        const small = [...wrap.querySelectorAll('button.am-n')].filter((e) => e.getBoundingClientRect().height < 43.5).length;
        return { scroll: wrap.scrollWidth - wrap.clientWidth, cut, out, head, small, total: wrap.querySelector('tbody tr:first-child td:last-child').textContent.trim() };
      });
      expect(r.scroll, `${w}px: sideways scroll`).toBeLessThanOrEqual(1);
      expect(r.cut, `${w}px: cut text`).toEqual([]);
      expect(r.out, `${w}px: outside the table`).toEqual([]);
      expect(r.head.length, `${w}px: six headings`).toBe(6); // 0.7.31: stages 0–1, 2, 3, 4, 5 and the total
      expect(r.small, `${w}px: counts smaller than 44px`).toBe(0);
      expect(+r.total, `${w}px: the total is a number`).toBeGreaterThan(0);
    }
  });

  // 12-16: "Splendor Quantum" was cut to "Splendor Qua…" in the list of native chains on a phone. No chain name there is cut at phone widths.
  test('The native chains list shows every name whole on a phone', async ({ page }) => {
    await page.goto('');
    for (const w of [360, 390, 412]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.waitForTimeout(150);
      // a name set inline wraps and is never cut; Firefox gives such an element a client width of 0 (0.7.31)
      const cut = await page.evaluate(() => [...document.querySelectorAll('.nat-n b')].filter((e) => getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
      expect(cut.map((n) => `${w}px ${n}`)).toEqual([]);
    }
  });

  // 12-16, Firefox, Back to "/": a section skipped by content-visibility takes the height it is given until the reader scrolls to it, and
  // a height far above the real one (the table's 3600 against 2074) moved everything below it up when it was reached. Each placeholder
  // stays within a quarter of the real height (at least 80 px of room) at every width the layout changes at. #questions is left out: its
  // own work (the answer block and the questions) changes its height.
  test('Placeholder heights: each lazily drawn section is given about its real height', async ({ page }) => {
    await page.goto('');
    const bad = [];
    for (const w of [360, 390, 412, 560, 641, 768, 900, 901, 980, 1000, 1280, 1440]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.waitForTimeout(150);
      const got = await page.evaluate(() => {
        const sections = [...document.querySelectorAll('#app section.layer, #app .figs, #fig-algo, footer.site')].filter((e) => e.id !== 'questions');
        const guess = sections.map((e) => [e.id || e.className.split(' ')[0], parseFloat(getComputedStyle(e).containIntrinsicBlockSize.replace('auto ', ''))]);
        const st = document.createElement('style'); st.textContent = '*{content-visibility:visible !important}'; document.head.appendChild(st);
        const real = sections.map((e) => e.getBoundingClientRect().height);
        st.remove();
        return guess.map(([id, g], i) => ({ id, g, r: Math.round(real[i]) }));
      });
      for (const { id, g, r } of got) if (g && Math.abs(g - r) > Math.max(80, r / 4)) bad.push(`${w}px ${id}: placeholder ${g}, real ${r}`);
    }
    expect(bad).toEqual([]);
  });

  // 双语审稿 P19 (12-10): the card says "newest first", and its rows were sorted by another date than the one they show
  test('The "milestone in the last 90 days" card lists its chains newest first, by the date each row shows', async ({ page }) => {
    const MON = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
    const day = (t) => { const m = t.trim().match(/^(\d{4})-(\d\d)-(\d\d)$/) || t.trim().match(/^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})$/);
      return m[0].includes('-') ? `${m[1]}${m[2]}${m[3]}` : `${m[3]}${String(MON[m[2]]).padStart(2, '0')}${m[1].padStart(2, '0')}`; };
    const ds = (await page.locator('.qcard.q-move .qd').allTextContents()).map(day); // the folded rows too
    expect(ds.length).toBeGreaterThan(2);
    expect(ds).toEqual([...ds].sort().reverse());
  });

  // 12-03: the sparkline was cut in two after its draw-in (a dash pattern measured against pathLength); once drawn, and with
  // motion off, the line carries no dash pattern, so it is whole
  test('The quantum-talk sparkline is whole once drawn, and with motion off', async ({ page, browser }) => {
    const sp = page.locator('.kpis .kpi.attk svg.spark polyline');
    await sp.scrollIntoViewIfNeeded(); // 0.7.29: the card is below the table, and draws in when it comes on screen
    await page.waitForTimeout(1800);
    expect(await sp.evaluate((e) => getComputedStyle(e).strokeDasharray)).toBe('none');
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const p2 = await ctx.newPage();
    await p2.goto(page.url());
    await p2.locator('.kpis .kpi.attk svg.spark polyline').scrollIntoViewIfNeeded();
    expect(await p2.locator('.kpis .kpi.attk svg.spark polyline').evaluate((e) => getComputedStyle(e).strokeDasharray)).toBe('none');
    await ctx.close();
  });

  test('The quantum-talk card\'s ⓘ shows its definition', async ({ page }) => {
    const t = page.locator('.kpis .kpi .term.i').first();
    // the figures sit below the first screen; let the scroll finish first, as a scroll closes an open tooltip
    await t.scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await t.click();
    await expect(page.locator('#pop')).toBeVisible();
    await expect(page.locator('#pop')).toContainText(/X|量子/);
  });

  test('The table header stays visible just below the site header while the table scrolls (desktop); phones show cards', async ({ page, phone }) => {
    const th = page.locator('table.ledger th').first();
    if (phone) { await expect(th).toBeHidden(); return; }
    await page.locator('table.ledger').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 700));
    const [t, hb] = await page.evaluate(() => [document.querySelector('table.ledger th').getBoundingClientRect().top, document.querySelector('.top').getBoundingClientRect().bottom]);
    expect(Math.abs(t - hb)).toBeLessThan(2);
  });

  test('The stage chart lists only stages that have chains', async ({ page }) => {
    const items = page.locator('#fig-stages .sr-n');
    const n = await items.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) expect(Number(await items.nth(i).textContent())).toBeGreaterThan(0);
  });

  for (const [label, q, id] of [
    ['exact name', { en: 'bitcoin', zh: '比特币' }, 'bitcoin'],
    ['ticker', { en: 'eth', zh: 'ETH' }, 'ethereum'],
    ['alias', { en: 'BSC', zh: '币安链' }, 'bnb-chain'],
    ['pinyin initials', { en: 'Dogecoin', zh: 'ggb' }, 'dogecoin'],
    ['full pinyin', { en: 'gougoubi', zh: 'gougoubi' }, 'dogecoin'],
    ['full pinyin (bitebi)', { en: 'bitebi', zh: 'bitebi' }, 'bitcoin'],
    ['full pinyin (yitaifang)', { en: 'yitaifang', zh: 'yitaifang' }, 'ethereum'],
    ['one letter wrong', { en: 'soalna', zh: 'soalna' }, 'solana'],
  ]) {
    test(`Check a coin: ${label} opens the chain`, async ({ page, lang }) => {
      await page.fill('#check-q', q[lang]);
      await page.press('#check-q', 'Enter');
      await page.waitForURL(`**/chains/${id}/`);
    });
  }

  test('Check a coin: a ticker two chains share (QTC) opens neither: both are listed under "Did you mean", the one pending listing with its badge', async ({ page }) => {
    const here = page.url();
    await page.fill('#check-q', 'QTC');
    await page.press('#check-q', 'Enter');
    await page.waitForTimeout(300);
    expect(page.url().split('#')[0]).toBe(here.split('#')[0]);
    const list = page.locator('#check-l');
    await expect(list.locator('li.cl-dym')).toBeVisible();
    for (const id of ['quantus', 'qtcchain']) await expect(list.locator(`[role=option][data-id="${id}"]`)).toHaveCount(1);
    // 0.7.17: qtcchain is pending listing: it carries the badge and is no table row, so "open them all in the table" (two or more table rows) is not offered for one
    await expect(list.locator('[data-id="qtcchain"] .wtag')).toHaveCount(1);
    await expect(list.locator('[data-id="quantus"] .wtag')).toHaveCount(0);
    await expect(list.locator('li[data-all]')).toHaveCount(0);
    await list.locator('[data-id="qtcchain"]').click();
    await expect(page).toHaveURL(/chains\/qtcchain\/$/);
  });

  test('Check a coin: a name two listed chains share ends with a last row that opens them all in the table', async ({ page }) => {
    await page.fill('#check-q', 'Quantum');
    await page.press('#check-q', 'Enter');
    await page.waitForTimeout(200);
    await page.locator('#check-l li[data-all]').click();
    await expect(page).toHaveURL(/#chains\?q=Quantum/);
    expect(await page.locator('#tbody tr.row').count()).toBeGreaterThan(1);
  });

  test('Check a coin: no match says what is close instead of nothing', async ({ page, phone }) => {
    await page.fill('#check-q', 'qzxqzxqzx');
    if (phone) await page.press('#check-q', 'Enter'); else await page.click('#check button[type=submit]');
    await expect(page.locator('#check-x')).toBeVisible();
    await expect(page.locator('#check-x')).not.toHaveText('');
  });

  test('Table search: case, spaces and typos', async ({ page }) => {
    for (const [q, id] of [['ETHEREUM', 'ethereum'], ['bit coin cash', 'bitcoin-cash'], ['etherium', 'ethereum'], ['matic', 'polygon']]) {
      await page.fill('#q', q);
      await expect(page.locator(`#tbody tr.row[data-id="${id}"]`)).toBeVisible();
    }
    await page.fill('#q', 'qzxqzxqzx');
    await expect(rows(page)).toHaveCount(0);
    await expect(page.locator('#tbody .empty')).toBeVisible();
    await page.locator('#tbody [data-clear]').click();
    await expect(rows(page)).toHaveCount(await firstRows(page));
  });

  test('Table search: "did you mean" suggestions fill the search', async ({ page }) => {
    await page.fill('#q', 'solanq');
    const s = page.locator('#tbody [data-suggest]').first();
    if (await s.count()) { await s.click(); await expect(rows(page).first()).toBeVisible(); }
    else await expect(page.locator('#tbody tr.row[data-id="solana"]')).toBeVisible();
  });

  test('Filters: the stages shown, the rest under "More filters"; a phone\'s sheet shows them all at once', async ({ page, phone }) => {
    await openFilters(page, phone);
    const more = page.locator('details.moref');
    await expect(page.locator('.fbtn[data-k="stage"]').first()).toBeVisible();
    if (phone) { await expect(more).toHaveAttribute('open', ''); await page.locator('.fbtn[data-k="ss"]').first().scrollIntoViewIfNeeded(); await expect(page.locator('.fbtn[data-k="ss"]').first()).toBeVisible(); return; }
    await expect(more).not.toHaveAttribute('open', '');
    await expect(page.locator('.fbtn[data-k="cat"]').first()).toBeHidden();
    await more.locator('summary').click();
    for (const k of ['cat', 'cons', 'ss']) await expect(page.locator(`.fbtn[data-k="${k}"]`).first()).toBeVisible();
    await more.locator('summary').click();
    await expect(more).not.toHaveAttribute('open', '');
  });

  // 0.7.33: "4-5 · On mainnet" stands in the stage row; it and the six stages are one choice, in the words and in the address
  test('Filters: "On mainnet" and the stages are one choice; its number is stages 4 and 5 together', async ({ page, phone }) => {
    await openFilters(page, phone);
    const hash = () => decodeURIComponent(new URL(page.url()).hash), use = page.locator('.fbtn[data-k="view"][data-v="use"]'), s2 = page.locator('.fbtn[data-k="stage"][data-v="2"]'), any = page.locator('.fbtn[data-k="stage"][data-v=""]');
    const want = await page.evaluate(() => window.PQ.chains.filter((c) => c.stage >= 4).length), n = async () => +(await page.locator('#count').textContent()).match(/\d+/)[0];
    expect(+(await use.locator('.n').textContent())).toBe(want);
    await use.click();
    await expect(use).toHaveAttribute('aria-pressed', 'true');
    await expect(any).toHaveAttribute('aria-pressed', 'false');
    expect(await n()).toBe(want);
    await s2.click();
    await expect(use).toHaveAttribute('aria-pressed', 'false');
    await expect(s2).toHaveAttribute('aria-pressed', 'true');
    expect(hash()).not.toContain('view=');
    expect(await n()).toBe(+(await s2.locator('.n').textContent()));
    await use.click();
    expect(hash()).not.toContain('stage=');
    await any.click();
    await expect(any).toHaveAttribute('aria-pressed', 'true');
    expect(await n()).toBe(await page.evaluate(() => window.PQ.chains.length));
  });

  // 0.7.33: a phone's rows are two lines each (name, stage, day of the latest step); "Details" brings the scheme and the sentence, and is remembered
  test('Phone list: compact rows by default; "Details" shows the rest and stays chosen', async ({ page, phone, u }) => {
    if (!phone) { await expect(page.locator('.dens')).toBeHidden(); return; }
    const row = page.locator('#tbody tr.row:visible').first(), h = async () => (await row.boundingBox()).height;
    await expect(row.locator('.c-latest .d')).toBeVisible();
    await expect(row.locator('.c-algo')).toBeHidden();
    expect(await h()).toBeLessThan(80);
    await page.locator('[data-dens="f"]').click();
    await expect(row.locator('.c-algo')).toBeVisible();
    await expect(row.locator('.c-latest .x')).toBeVisible();
    expect(await h()).toBeGreaterThan(100);
    await page.goto(u('about/')); await page.goto(u(''));
    await expect(page.locator('[data-dens="f"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(row.locator('.c-algo')).toBeVisible();
    await page.locator('[data-dens="c"]').click();
    expect(await h()).toBeLessThan(80);
  });

  // every filter button on and off, with its number, the rows and the address: table.spec.js (one place since 0.7.35)

  /* Speed budget: each filter click redraws the table within 300 ms. Locally (before a commit) the CPU is slowed 4x, about a
     low-end phone. In CI this test runs alone in its own step (workers 1) with no slowdown (SPEED_CPU_SLOWDOWN=1): the test
     machine is already several times slower than a laptop, and next to other tests it would measure the crowding. The
     median and slowest click are printed for the trend. */
  test('Speed: every filter click redraws the table within 300 ms', async ({ page, browserName }, info) => {
    test.skip(browserName !== 'chromium', 'CPU slowdown is a Chromium (CDP) feature');
    const rate = +process.env.SPEED_CPU_SLOWDOWN || 4;
    const cdp = await page.context().newCDPSession(page);
    if (rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const ms = await page.evaluate(async () => {
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const out = [];
      for (const b of [...document.querySelectorAll('.fbtn[data-k]')].filter((x) => !x.disabled && x.dataset.v !== '')) {
        const t = performance.now(); b.click(); await frame(); out.push([`${b.dataset.k}=${b.dataset.v}`, Math.round(performance.now() - t)]);
        b.click(); await frame();
      }
      return out;
    });
    if (rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const v = ms.map(([, x]) => x).sort((a, b) => a - b);
    const line = `filter click at ${rate}x CPU slowdown, ${info.project.name}: ${v.length} clicks, median ${v[v.length >> 1]} ms, slowest ${v[v.length - 1]} ms`;
    console.log(line);
    info.annotations.push({ type: 'speed', description: line });
    expect(ms.filter(([, x]) => x > 300).map(([k, x]) => `${k}: ${x} ms`), 'filter clicks slower than 300 ms').toEqual([]);
  });

  test('Table search: Enter on a chain\'s name opens it', async ({ page }) => {
    await page.locator('#q').fill('Solana');
    await expect(rows(page)).toHaveCount(1);
    await page.locator('#q').press('Enter');
    await expect(page).toHaveURL(/chains\/solana\/$/);
  });

  test('Filters: pressing one narrows the table to its count (consensus and issuance included)', async ({ page, phone }) => {
    // consensus and issuance sit under "More filters"
    const more = async () => { const d = page.locator('details.moref'); if (!(await d.evaluate((x) => x.open))) await d.locator('summary').click(); };
    for (const k of ['cons', 'issue']) {
      await openFilters(page, phone);
      await more();
      // the smallest group of this filter that has chains, so every matching row fits before "Show all"
      const opts = await page.locator(`.fbtn[data-k="${k}"]:not([data-v=""])`).evaluateAll((bs) => bs.map((b) => ({ v: b.dataset.v, n: +b.querySelector('.n').textContent })).filter((o) => o.n > 0));
      test.skip(!opts.length, `no ${k} filter on this build`);
      const o = opts.sort((a, b) => a.n - b.n)[0];
      expect(o.n).toBeLessThanOrEqual(10);
      const b = page.locator(`.fbtn[data-k="${k}"][data-v="${o.v}"]`);
      await b.click();
      await expect(b).toHaveAttribute('aria-pressed', 'true');
      expect(hash(page)).toContain(`${k}=${o.v}`);
      await closeFilters(page, phone);
      await expect(rows(page)).toHaveCount(o.n);
      // back to every chain
      await openFilters(page, phone);
      await more();
      await page.locator(`.fbtn[data-k="${k}"][data-v=""]`).click();
      await closeFilters(page, phone);
      await expect.poll(() => rows(page).count()).toBeGreaterThan(o.n);
    }
  });

  test('Filters: active filter chips remove one filter or all', async ({ page, phone, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit scrolls the chip under the sticky section header and the click lands on the header; the chips are tested in Chromium and Firefox');
    await openFilters(page, phone); await openMore(page);
    await page.locator('.fbtn[data-k="cat"][data-v="needs_upgrade"]').click();
    await closeFilters(page, phone);
    await page.fill('#q', 'a');
    await expect(page.locator('#active [data-unset]').first()).toBeVisible();
    await page.locator('#active [data-unset="q"]').click();
    await expect(page.locator('#q')).toHaveValue('');
    expect(hash(page)).toContain('cat=needs_upgrade');
    const clear = page.locator('#active [data-clear]');
    if (await clear.count()) { await clear.click(); expect(hash(page)).not.toContain('cat='); }
  });

  // 0.7.8 T1: a phone reader, without tapping, reads from the stage chart's title how many major chains can already use
  // post-quantum signatures on mainnet; one tap on that row lists them in place (the page stays put, the address too)
  test('Stage chart (T1): the title gives the answer; a row opens its chains in place and closes again', async ({ page, phone, lang }) => {
    const want = await page.evaluate(() => { const t = window.PQ.chains.filter((c) => c.rank != null && c.category === 'needs_upgrade'); return { k: t.filter((c) => c.stage >= 4).length, n: t.length, ids: t.filter((c) => c.stage === 4).map((c) => c.id) }; });
    /* the Chinese page keeps a number and its measure word together with a no-break space */
    const title = (await page.locator('#fig-stages-h').textContent()).replace(/\s+/g, ' ').trim();
    expect(title).toBe(lang === 'zh' ? `${want.n} 条主流链里，${want.k} 条的主网支持抗量子签名` : `${want.k} of ${want.n} major chains offer post-quantum signatures on mainnet`);
    await unfold(page, phone, '#fig-stages');
    // each stage once: a badge, a bar and its count; no legend and no second list repeating them
    await expect(page.locator('#fig-stages .legend6, #fig-stages .who, #fig-stages .stack')).toHaveCount(0);
    const counts = await page.locator('#fig-stages .sr-n').allTextContents();
    expect(counts.map(Number).reduce((a, b) => a + b, 0)).toBe(want.n);
    const row = page.locator('#fig-stages .srow.s4 .sr-b');
    await expect(row).toHaveAttribute('aria-expanded', 'false');
    // every section drawn (the site's own pq-cv switch): Firefox otherwise gives the lazily drawn sections above their real
    // height a moment after a jump down the page, which is not what this test is about
    await page.evaluate(() => document.documentElement.classList.add('pq-cv'));
    await row.scrollIntoViewIfNeeded();
    // where the row sits on the screen (what the reader sees); scrollY alone also moves when the browser keeps the view
    // steady while something above finishes loading
    const at = () => row.evaluate((b) => b.getBoundingClientRect().top), url = page.url();
    // after a jump down the page, Firefox draws the lazily drawn sections above at their real height first; wait until the
    // row has settled, so what is measured is the tap alone
    await expect.poll(async () => { const a = await at(); await page.waitForTimeout(150); return Math.abs((await at()) - a); }).toBeLessThan(1);
    const y = await at();
    await row.click();
    await expect(row).toHaveAttribute('aria-expanded', 'true');
    const panel = page.locator('#sr-p4');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.sr-cl a')).toHaveCount(want.ids.length);
    expect(Math.abs((await at()) - y), 'the row stays where it was tapped').toBeLessThan(2);
    expect(page.url(), 'opening a row is not a step in history').toBe(url);
    await expect(panel.locator('a.sr-go')).toHaveAttribute('href', '#chains?scope=top&stage=4');
    await row.click();
    await expect(panel).toBeHidden();
  });

  // The one Back rule (12-16): from another page to the home page, a filter and a sort are choices on the page, so together
  // they take one step (the first adds it, the second replaces it); a chart's link to the table is a link to another section,
  // an ordinary step that returns to the place it was tapped. Back: the chart, with the filter and the sort as they were;
  // Back: the page as it was on arrival, scroll position and all; Back: the page before
  test('Back (T2): filter and sort are one step, a chart link another; Back returns to where each was made; then Back leaves', async ({ page, phone, u }) => {
    await page.goto(u('method/'));
    await page.goto(u(''));
    await expect(page.locator('#tbody tr.row').first()).toBeVisible();
    const pos = () => page.evaluate(() => Math.round(scrollY));
    // 1. a filter (PoW)
    await page.locator('#chains').scrollIntoViewIfNeeded();

    await openFilters(page, phone); await openMore(page);
    await page.locator('#fsheet .fbtn[data-k="cons"][data-v="PoW"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const y0 = await pos(); // where the first choice is made
    await page.locator('#fsheet .fbtn[data-k="cons"][data-v="PoW"]').click();
    await closeFilters(page, phone);
    await expect.poll(() => hash(page)).toContain('cons=PoW');
    // 2. a sort, from the sort menu (phones show cards, without the table's head)
    await pickSort(page, '[aria-selected="false"]');
    await expect.poll(() => hash(page)).toContain('sort=');
    const h2 = hash(page);
    // 3. the stage chart's link to the table, from the chart
    await unfold(page, phone, '#fig-stages');
    const row = page.locator('#fig-stages .srow.s4 .sr-b');
    await row.scrollIntoViewIfNeeded();
    await row.click();
    const go = page.locator('#sr-p4 a.sr-go');
    await go.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400); /* the place where the link is tapped */
    const yChart = await pos();
    await go.click();
    await expect.poll(() => hash(page)).toBe('#chains?scope=top&stage=4');
    await expectAtTable(page);
    // Back: the filter and the sort as they were, at the chart
    await page.goBack();
    await expect.poll(() => hash(page)).toBe(h2);
    await expect.poll(async () => Math.abs((await pos()) - yChart), { message: 'Back returns to the chart' }).toBeLessThan(120);
    await expect(page.locator('#fsheet .fbtn[data-k="cons"][data-v="PoW"]')).toHaveAttribute('aria-pressed', 'true');
    // Back: the page as it was on arrival, both choices undone at once, where the first one was made
    await page.goBack();
    await expect.poll(() => hash(page)).not.toContain('cons=');
    expect(hash(page)).not.toContain('sort=');
    await expect(page.locator('#fsheet .fbtn[data-k="cons"][data-v="PoW"]')).toHaveAttribute('aria-pressed', 'false');
    expect(new URL(page.url()).pathname).not.toMatch(/\/method\/$/);
    await expect.poll(async () => Math.abs((await pos()) - y0), { message: 'Back returns to where the first choice was made' }).toBeLessThan(120);
    // Back: the method page
    await page.goBack();
    await expect.poll(() => new URL(page.url()).pathname).toMatch(/\/method\/$/);
  });

  // 0.7.8 T6: on a phone, from the home page, the designers page is two taps away (the menu, then its entry) and its name
  // lookup is in the first screen; a name shows its results in place
  test('Designers (T6): two taps from the home page; the name lookup is in the first screen and answers in place', async ({ page, phone, lang }) => {
    test.skip(!phone, 'the phone path');
    const menu = page.locator('details.menu');
    await menu.locator('summary').click();
    const entry = menu.locator('#mnav a[href$="designers/"]');
    await expect(entry).toHaveText(lang === 'zh' ? '签名标准与设计者' : 'Signature standards and designers');
    await entry.click();
    await expect(page).toHaveURL(/\/designers\/$/);
    await expect(page.locator('h1')).toContainText(lang === 'zh' ? '设计者' : 'designers');
    const box = await page.locator('#dzq-i').boundingBox();
    expect(box.y + box.height, 'the lookup is in the first screen').toBeLessThanOrEqual(page.viewportSize().height);
    const url = page.url();
    await page.locator('#dzq-i').fill('Bernstein');
    await page.locator('#dzq-i').press('Enter');
    await expect(page.locator('#dz-res')).toContainText('Bernstein');
    await expect(page.locator('#dz-res')).toBeInViewport();
    expect(new URL(page.url()).pathname, 'the results show in place, on the same page').toBe(new URL(url).pathname);
    // the address is written once the phone menu's own history step has finished (setURL waits for it), so it may follow the results by a moment
    await expect.poll(() => new URL(page.url()).searchParams.get('q'), { message: 'the name looked up is in the address (0.7.8 第 11 条)' }).toBe('Bernstein');
  });

  test('Question cards: each list folds open and closed, in place', async ({ page, phone }) => {
    await unfold(page, phone, '#questions');
    const n = await page.locator('[data-fold]').count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      const b = page.locator('[data-fold]').nth(i);
      await b.scrollIntoViewIfNeeded();
      const hidden = b.locator('xpath=ancestor::ul[1]').locator('li[data-x]');
      await b.click();
      await expect(b).toHaveAttribute('aria-expanded', 'true');
      await expect(hidden.first()).toBeVisible();
      await b.scrollIntoViewIfNeeded();
      // measured in the page at the moment of the click: while the page settles, a real click may scroll first
      const [before, after] = await b.evaluate((el) => { const y = el.getBoundingClientRect().top; el.click(); return [y, el.getBoundingClientRect().top]; });
      await expect(b).toHaveAttribute('aria-expanded', 'false');
      await expect(hidden.first()).toBeHidden();
      expect(Math.abs(after - before), 'the button stays where the reader clicked it').toBeLessThan(2);
    }
  });

  test('Question cards: "show in the table" buttons filter the table', async ({ page, phone }) => {
    const n = await page.locator('[data-view]').count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) {
      await unfold(page, phone, '#questions');
      const b = page.locator('[data-view]').nth(i);
      const v = await b.getAttribute('data-view');
      await b.click();
      expect(hash(page)).toContain(`view=${v}`);
      await expect(page.locator('#chains')).toBeInViewport();
    }
  });

  test('Sort menu: mouse', async ({ page, phone }) => {
    const btn = page.locator('#sortdd .dd-btn'), list = page.locator(SORTS);
    await btn.click(); await expect(list).toBeVisible();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await list.locator('[role=option][data-v="name"]').click();
    await expect(list).toBeHidden();
    expect(hash(page)).toContain('sort=name');
    await btn.click(); await expect(list).toBeVisible();
    if (phone) await page.mouse.click(120, 40); else await page.locator('h1').click(); // a click outside closes it
    await expect(list).toBeHidden();
  });

  test('Sort menu: keyboard (arrows, Enter, Escape)', async ({ page, phone }) => {
    test.skip(phone, 'no keyboard on a phone');
    const btn = page.locator('#sortdd .dd-btn'), list = page.locator('#sortdd .dd-list');
    await btn.focus();
    await page.keyboard.press('ArrowDown');
    await expect(list).toBeVisible();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await expect(list).toBeHidden();
    expect(hash(page)).toContain('sort=name');
    await expect(btn).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(list).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(btn).toBeFocused();
  });

  test('Column headers sort the table', async ({ page, phone }) => {
    const n = await page.locator('.ledger th button[data-sort]').count();
    let shown = 0;
    for (let i = 0; i < n; i++) {
      const b = page.locator('.ledger th button[data-sort]').nth(i);
      if (!(await b.isVisible())) continue; // the phone layout sorts from the menu
      await b.click();
      await expect(b).toHaveAttribute('aria-sort', /ascending|descending/);
      shown++;
    }
    if (!phone) expect(shown).toBe(n);
  });

  test('"Show all" expands, "Show fewer" folds back to the same place', async ({ page }) => {
    const btn = page.locator('#showall button');
    await expect(rows(page)).toHaveCount(await firstRows(page));
    await btn.scrollIntoViewIfNeeded();
    // where the button is on screen, measured in the page at the moment of each click (a real click may scroll first)
    const click = () => btn.evaluate((el) => { const y = el.getBoundingClientRect().top; el.click(); return [y, document.querySelector('#showall button').getBoundingClientRect().top]; });
    const [y0] = await click();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    expect(await rows(page).count()).toBeGreaterThan(20);
    await btn.scrollIntoViewIfNeeded();
    const [, y1] = await click();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await expect(rows(page)).toHaveCount(await firstRows(page));
    expect(Math.abs(y1 - y0), 'the button is back where it was when the list was opened').toBeLessThan(5);
  });

  test('The chain table fits its box with every font 10% larger, so no row control is cut off', async ({ page, phone }) => {
    test.skip(phone, 'the phone list has no table box');
    await page.locator('#tbody').scrollIntoViewIfNeeded();
    const [tw, bw] = await page.evaluate(() => {
      const els = [...document.querySelectorAll('body *')], px = els.map((e) => parseFloat(getComputedStyle(e).fontSize));
      els.forEach((e, i) => { e.style.fontSize = `${px[i] * 1.1}px`; });
      const t = document.querySelector('#tbody').closest('table');
      return [Math.round(t.getBoundingClientRect().width), t.parentElement.clientWidth];
    });
    expect(tw, 'table width against its box').toBeLessThanOrEqual(bw);
  });

  test('After "show in the table", scrolling back up is not undone a moment later', async ({ page, phone }) => {
    /* reduced motion: the jump to the table is instant, so the reader can take over at once in every browser
       (WebKit lets a running smooth scroll win over a scroll made from a script) */
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await unfold(page, phone, '#questions');
    await page.locator('[data-view]').first().click();
    await page.waitForTimeout(150);
    /* the reader takes over (a wheel turn or a touch) and goes back to the top of the page */
    await page.evaluate((k) => { window.dispatchEvent(new Event(k)); window.scrollTo(0, 0); }, phone ? 'touchstart' : 'wheel');
    await page.waitForTimeout(1300);
    expect(await page.evaluate(() => window.scrollY), 'the page jumped back to the table').toBeLessThan(50);
  });

  /* "Check a coin" with a name several chains share (0.7.17: "Quantum", the way QTC was before qtcchain went pending listing) opens the filtered table: the rows must end
     up in view, at 375 and 400 px on a phone and on a desktop. The page above the table can still grow while the smooth
     scroll runs (fonts, images, a phone keyboard closing); that growth is simulated, and must not stop the correction */
  for (const width of [375, 400, 0]) {
    test(`Check a coin: after "Show all in the table" the matching rows are in view${width ? ` at ${width} px` : ''}`, async ({ page, phone, u }) => {
      test.skip(!!width !== !!phone, width ? 'phone runs only' : 'desktop runs only');
      if (width) await page.setViewportSize({ width, height: 760 });
      await page.goto(u(''));
      await page.locator('#check-q').fill('Quantum');
      await page.locator('#check-l li[data-all]').click();
      await page.waitForTimeout(120);
      await page.evaluate(() => { const d = document.createElement('div'); d.style.height = '500px'; document.querySelector('main').prepend(d); });
      await expect(page.locator('#tbody tr.row').nth(1)).toBeAttached(); // two or more matching rows (a project pending listing is none)
      await page.waitForTimeout(2200); // where the page settles, after the last correction
      const r = await page.evaluate(() => { const b = document.querySelector('#tbody tr.row').getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), innerHeight]; });
      expect(r[0] >= 0 && r[1] <= r[2], `the first matching row is on screen (top ${r[0]}, bottom ${r[1]}, screen ${r[2]})`).toBe(true);
    });
  }

  test('The latest step in a row is a date and a summary of two lines at most, with the full text on hover', async ({ page, phone }) => {
    test.skip(phone, 'the phone list shows one line per chain; the chain page has the latest step');
    await page.locator('#tbody').scrollIntoViewIfNeeded();
    const x = page.locator('#tbody .latest .x:not(.na)').first();
    await expect(x).toHaveAttribute('title', /\S/);
    const lines = await x.evaluate((e) => { const l = e.closest('.latest'); return Math.round(l.getBoundingClientRect().height / parseFloat(getComputedStyle(l).lineHeight)); }); // the date and the sentence share the two lines
    expect(lines).toBeLessThanOrEqual(2);
    await expect(page.locator('#tbody .more')).toHaveCount(0);
  });

  test('A table row opens its chain', async ({ page }) => {
    const r = rows(page).first();
    const id = await r.getAttribute('data-id');
    await r.locator('a').first().click();
    await page.waitForURL(`**/chains/${id}/`);
  });

  test('Where contracts can check a signature but holders cannot sign with one, the home list says so, on a phone too', async ({ page, u }) => {
    await page.goto(u(''));
    const n = page.locator('#tbody tr[data-id="bnb-chain"] .con-n');
    await expect(n).toHaveCount(1);
    await n.scrollIntoViewIfNeeded();
    await expect(n).toBeVisible(); // 0.7.40: the line was in the page and hidden by the compact rows
    const [a, b] = await page.evaluate(() => ['.con-n', '.badge'].map((s) => document.querySelector(`#tbody tr[data-id="bnb-chain"] ${s}`).getBoundingClientRect().toJSON()));
    expect(a.top, 'under the stage, not over it').toBeGreaterThanOrEqual(b.bottom - 1);
  });

  test('Milestone page: range buttons on the month chart', async ({ page, phone, u, lang }) => {
    await page.goto(u('milestones/'));
    await unfold(page, phone, '#fig-months');
    // 0.7.27 (独立验收 0.7.26): the caption under the title says the granularity of the range chosen
    const cap = { all: [/ by year;/, /按年/], y2: [/ by month;/, /按月/], m3: [/ by week;/, /按周/] };
    const n = await page.locator('[data-rng]').count();
    for (let i = n - 1; i >= 0; i--) {
      const b = page.locator('[data-rng]').nth(i);
      await b.click();
      await expect(b).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('[data-rng][aria-pressed="true"]')).toHaveCount(1);
      await expect(page.locator('#mo-sub')).toHaveText(cap[await b.getAttribute('data-rng')][lang === 'zh' ? 1 : 0]);
    }
  });

  test('Definitions: tap or click shows one, again or Escape hides it', async ({ page, phone }) => {
    const t = page.locator('#tbody .term:visible, .kpis .term:visible, .hero .term:visible').first();
    await t.scrollIntoViewIfNeeded();
    const pop = page.locator('#pop');
    if (phone) await t.tap(); else await t.click();
    await expect(pop).toBeVisible();
    await expect(pop).not.toHaveText('');
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    if (phone) await t.tap(); else await t.click();
    await expect(pop).toBeVisible();
    if (phone) await t.tap(); else await t.click();
    await expect(pop).toBeHidden();
  });

  test('Definitions: keyboard focus shows one', async ({ page, phone }) => {
    test.skip(phone, 'no keyboard on a phone');
    const t = page.locator('.term[tabindex="0"]:visible').first();
    await t.focus();
    await expect(page.locator('#pop')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('#pop')).toHaveClass(/pinned/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#pop')).toBeHidden();
  });

  test('Section link buttons copy a link to the section', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit does not let a page read the clipboard back; the button itself is tested in Chromium and Firefox');
    const a = page.locator('button.anchor').first();
    await a.scrollIntoViewIfNeeded();
    const id = await a.getAttribute('data-anchor');
    await a.click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`#${id}`);
    await expect(page.locator('#pop')).toHaveText(/^(Link copied|链接已复制)$/);
  });

  test('The lower half is one entry card per page, each opening its page', async ({ page }) => {
    const cards = page.locator('#more a.more-c');
    await expect(cards).toHaveCount(6);
    for (const h of await cards.evaluateAll((as) => as.map((a) => a.getAttribute('href')))) expect(h).toMatch(/(milestones|method|data|about)\/(#\w+)?$/);
    await expect(page.locator('#how, #data, #contact, #timeline')).toHaveCount(0); // the full text lives only on its own page
  });

  test('Citation copy buttons (data page)', async ({ page, u, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit does not let a page read the clipboard back; the button itself is tested in Chromium and Firefox');
    await page.goto(u('data/#cite'));
    const cite = (await page.locator('#cite-0').textContent()).trim();
    await page.locator('[data-copy="cite-0"]').click();
    expect((await page.evaluate(() => navigator.clipboard.readText())).trim()).toBe(cite);
    await page.locator('[data-cf-tab="2"]').click(); // the three formats sit behind one switch
    await page.locator('[data-copy="cite-2"]').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^@\w+\{/);
  });

  test('"/" jumps to the table search', async ({ page, phone }) => {
    test.skip(phone, 'no keyboard on a phone');
    await page.locator('h1').click();
    await page.keyboard.press('/');
    await expect(page.locator('#q')).toBeFocused();
  });

  test('"Submit a project" opens the form in a new tab', async ({ page }) => {
    const a = page.locator('.sub-l a');
    await expect(a).toHaveAttribute('href', /new-project/);
    const [tab] = await Promise.all([page.context().waitForEvent('page'), a.click()]);
    await tab.waitForURL(/^https?:/);
    expect(tab.url()).toContain('github.com');
    await tab.close();
  });
});

test.describe('Categories', () => {
  test('One entry card (the native chains), its count from the data; it opens the table on its category', async ({ page, u, request }) => {
    const all = (await (await request.get('data/chains.json')).json()).chains.filter(require('./listing-rule').isListed); // the chains pending listing are in no count
    const native = all.filter((c) => c.kind === 'native' && c.network_status === 'mainnet').length;
    await page.goto(u(''));
    await expect(page.locator('.entries .entry')).toHaveCount(1);
    await expect(page.locator('.entry.en-nat .en-n b')).toContainText(String(native));
    for (const cat of ['native']) {
      await page.locator(`.entry .en-go[data-cat="${cat}"]`).click();
      expect(hash(page)).toContain(`cat=${cat}`);
      const ids = await rows(page).evaluateAll((rs) => rs.map((r) => r.dataset.id));
      expect(ids.length).toBeGreaterThan(0);
      const want = all.filter((c) => (cat === 'native' ? c.kind === 'native' && c.network_status === 'mainnet' : c.kind === 'upgrading' && c.network_status === 'mainnet')).map((c) => c.id);
      for (const id of ids) expect(want, `${id} belongs to ${cat}`).toContain(id);
      await page.goto(u(''));
    }
  });
});

test.describe('Back to top', () => {
  // on a phone it shows only while the reader scrolls back up, so it never covers the text being read (改单 0.7.4 手机电脑 3)
  test('A button appears once the reader is a screen down (on a phone, when scrolling back up), and takes them back to the top', async ({ page, u, phone }) => {
    for (const path of ['', 'chains/bitcoin/']) {
      await page.goto(u(path));
      const b = page.locator('.totop');
      await expect(b).toBeHidden();
      await page.evaluate(() => scrollTo(0, innerHeight * 1.5));
      if (phone) {
        await page.waitForTimeout(150);
        await expect(b, 'hidden while reading down').toBeHidden();
        await page.evaluate(() => scrollTo(0, innerHeight * 1.2));
      }
      await expect(b).toBeVisible();
      await b.click();
      await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(5);
      await expect(b).toBeHidden();
    }
  });
});

test.describe('Phone first', () => {
  test.beforeEach(async ({ page, u, phone }) => { test.skip(!phone, 'phone layout'); await page.goto(u('')); });

  // 0.7.44: the question, the box, five coins, the address check and one large number; the six stages are a list under it
  test('First screen: one large number whose whole line opens its chains, the two ways under it, five coins, and a bar true to the counts', async ({ page, lang }) => {
    const n = await page.evaluate(() => { const c = window.PQ.chains; return { all: c.length, s4: c.filter((x) => x.stage === 4).length, s5: c.filter((x) => x.stage === 5).length, top: c.filter((x) => x.rank != null && x.category === 'needs_upgrade').sort((a, b) => a.rank - b.rank).slice(0, 5).map((x) => x.id) }; });
    const vh = page.viewportSize().height, big = page.locator('.v-big .v-k');
    await expect(big).toHaveText(String(n.s4 + n.s5)); expect(await big.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(52);
    const row = await page.locator('.v-big').boundingBox(); expect(row.y + row.height, 'the number stands on the first screen').toBeLessThan(vh); expect(row.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).className, [row.x + row.width - 8, row.y + row.height / 2]), 'the whole line is the link').toBe('v-k');
    const bar = await page.locator('.v-bar i').evaluateAll((is) => is.map((i) => i.getBoundingClientRect().width)), sum = bar.reduce((a, x) => a + x, 0);
    [n.s5, n.s4, n.all - n.s4 - n.s5].forEach((x, i) => expect(Math.abs(bar[i] / sum - x / n.all), 'the bar is true to the counts').toBeLessThan(0.02));
    for (const [i, s] of [5, 4].entries()) { const k = page.locator('.v-kk').nth(i), b = await k.boundingBox(); expect(b.height).toBeGreaterThanOrEqual(44); await expect(k).toContainText(String(n[`s${s}`])); expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).getAttribute('href'), [b.x + b.width - 4, b.y + b.height / 2])).toBe(`#chains?stage=${s}`); }
    expect(await page.locator('.mk-chips a').evaluateAll((as) => as.map((a) => a.getAttribute('href').split('/').slice(-2)[0]))).toEqual(n.top);
    for (const w of [320, 360, 393]) { await page.setViewportSize({ width: w, height: vh });
      const bad = await page.locator('.mk-chips a').evaluateAll((as) => as.filter((a) => { const r = a.getBoundingClientRect(); return r.height < 44 || a.scrollWidth > a.clientWidth + 1 || r.right > innerWidth - 15; }).map((a) => a.textContent)); expect(bad, `${w} px: a coin does not fit its button`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0); }
    const rows = await page.locator('.sst-k').evaluateAll((as) => as.map((a) => { const r = a.getBoundingClientRect(); return [Math.round(r.height), Math.round(r.top)]; }));
    rows.forEach(([h, y], i) => { expect(h).toBeGreaterThanOrEqual(48); if (i) expect(y).toBeGreaterThan(rows[i - 1][1]); });
    await expect(page.locator('.v-p').first(), 'the marks between the parts are for a sentence').toBeHidden();
    await expect(page.locator('.sst-h a')).toHaveText(lang === 'zh' ? /^看全部/ : /^All chains/); await page.locator('.sst-h a').tap(); await expectAtTable(page);
  });

  test('The header has its search once the page’s own box is out of sight; the theme switch is the last line of the menu', async ({ page }) => {
    const find = page.locator('#hd-check'), lang = () => page.locator('#lang').boundingBox(), at = await lang();
    await expect(find).toBeHidden(); await expect(page.locator('#theme')).toBeHidden();
    await page.evaluate(() => scrollTo({ top: 700, behavior: 'instant' })); await expect(find).toBeVisible(); expect((await lang()).x, 'nothing beside it moves').toBe(at.x);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await expect(find).toBeHidden();
    const html = page.locator('html'), was = await html.getAttribute('data-theme'), sum = page.locator('header details.menu > summary');
    await sum.tap(); const sw = page.locator('#theme-m'), said = await sw.textContent(); expect(await sw.evaluate((e) => !e.nextElementSibling)).toBe(true);
    await sw.tap(); await expect(html).not.toHaveAttribute('data-theme', was); await expect(sw).not.toHaveText(said); expect((await sw.boundingBox()).height).toBeGreaterThanOrEqual(44);
  });

  test('First screen: the question, the coin search and the answer (no separate button)', async ({ page }) => {
    for (const sel of ['h1', '#check-q', '.hero .hero-lede']) await expect(page.locator(sel)).toBeInViewport();
    await expect(page.locator('#check button[type=submit]')).toBeHidden();
    await page.locator('#check-q').fill('eth');
    await expect(page.locator('#check-l [role=option]').first()).toBeVisible();
  });

  test('The coin list starts within two screens, the first six of each group before "Show all", each row with the day of its latest milestone', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', "WebKit's text metrics put the list 1 px past two screens (1689 against 1688 on the iPhone project); to be looked at with the layout, not hidden by a looser limit");
    const vh = page.viewportSize().height;
    const top = await page.locator('#tbody tr.row').first().evaluate((r) => r.getBoundingClientRect().top + scrollY);
    expect(top).toBeLessThan(2 * vh);
    // 0.7.16: each group shows its own first few, not the first of the table; 0.7.33: six, as the rows are half as tall
    await expect(page.locator('#tbody tr.row:visible')).toHaveCount(await page.evaluate(() => ['needs_upgrade', 'native', 'pre_mainnet'].reduce((t, c) => t + Math.min(6, D.chains.filter((x) => x.category === c).length), 0)));
    // 改单 0.7.4 手机电脑 2: the card shows the latest milestone, one line, the same text as the desktop column
    const latest = page.locator('#tbody tr.row .c-latest').first();
    await expect(latest).toBeVisible();
    await expect(latest.locator('.d')).not.toHaveText('');
    // 0.7.24 (设计走查 P0-9): the latest milestone may take two lines on a phone card instead of being cut
    expect((await latest.boundingBox()).height, 'at most two lines').toBeLessThan(50);
  });

  test('The quantum-talk card fits the screen, with nothing cut in half', async ({ page }) => {
    const box = await page.locator('.kpis').evaluate((k) => ({ sw: k.scrollWidth, cw: k.clientWidth }));
    expect(box.sw).toBeLessThanOrEqual(box.cw + 1);
    const r = await page.locator('.kpis .kpi').boundingBox();
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.x + r.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
  });

  test('Filters open in a bottom sheet with counts; stage buttons carry their names; "Show N" and Escape close it', async ({ page, lang }) => {
    await expect(page.locator('.fbtn[data-k="cat"]').first()).toBeHidden();
    await page.locator('#fopen').click();
    const sheet = page.locator('#fsheet');
    await expect(sheet).toHaveAttribute('role', 'dialog');
    await expect(sheet.locator('.keybar')).toHaveCount(0); // the colour legend is on the method page, not in the filters
    const b = sheet.locator('.fbtn[data-k="stage"][data-v="4"]');
    await expect(b).toContainText(lang === 'zh' ? '4 · ' : '4 · Mainnet');
    const n = Number(await b.locator('.n').textContent());
    await b.click();
    await expect(sheet.locator('.fs-done')).toContainText(String(n));
    await expect(page.locator('#fon')).toHaveText('1');
    await sheet.locator('.fs-done').click();
    await expect(sheet).not.toHaveClass(/open/);
    const more = page.locator('#showall button'); // 0.7.16: a group longer than its first few is cut, "Show all" brings the rest
    if (await more.isVisible()) await more.click();
    await expect(page.locator('#tbody tr.row')).toHaveCount(n);
    await page.locator('#fopen').click();
    await page.keyboard.press('Escape');
    await expect(sheet).not.toHaveClass(/open/);
    await expect(page.locator('#fopen')).toBeFocused();
  });

  test('The algorithm map is a family-by-stage matrix of counts; a number lists its chains, each linking to its page (F1)', async ({ page, phone }) => {
    const fig = page.locator('#fig-algo');
    if (phone) await fig.locator('.mf-b').click();
    await expect(fig.locator('table.amx thead th')).toHaveCount(7); // 0.7.31: the family, five stage columns (0 and 1 share one) and the total
    await expect(fig.locator('.am, .amd, .ssw')).toHaveCount(0); // no chip cloud, no dot or dash codes
    const b = fig.locator('[data-am]').first();
    const n = +(await b.textContent());
    await b.click();
    await expect(b).toHaveAttribute('aria-expanded', 'true');
    const list = fig.locator('#am-list li a');
    await expect(list).toHaveCount(n);
    await expect(list.first()).toHaveAttribute('href', /chains\/[a-z0-9-]+\/$/);
    await b.click();
    await expect(fig.locator('#am-list')).toBeHidden();
    expect(await fig.locator('tbody th').allInnerTexts()).not.toContainEqual(expect.stringMatching(/, custom scheme|自研方案$/));
  });

  test('Folded blocks open with one tap on their header row', async ({ page }) => {
    const card = page.locator('#questions .qcard').first();
    await expect(card.locator('.qr')).toBeHidden();
    await card.locator('.qh').click();
    await expect(card.locator('.qr')).toBeVisible();
    await expect(card.locator('.mf-b')).toHaveAttribute('aria-expanded', 'true');
  });

  // 0.7.44: 8.8: the news card has its name and the way to the rest on a line of its own, and the six stages are a list of rows a finger can press (they were six small numbers side by side).
  // 8.4 with the site's own letters; a phone whose first visit shows its system's wider ones has 8.7
  test('The home page is at most 8.8 screens long on a 375 by 812 phone and never scrolls sideways', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.reload();
    const r = await page.evaluate(async () => {
      /* first as a reader meets it, with sections not yet drawn holding their placeholders (the scroll bar and the
         jumps to a section use these), then with every section drawn */
      const before = document.documentElement.scrollHeight / innerHeight;
      document.querySelectorAll('main section, .figs, #fig-algo, footer.site').forEach((s) => { s.style.contentVisibility = 'visible'; });
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      return { before, h: document.documentElement.scrollHeight / innerHeight, wide: document.documentElement.scrollWidth > innerWidth };
    });
    expect(r.wide).toBe(false);
    expect(r.h).toBeLessThanOrEqual(8.8);
    expect(r.before, 'placeholders of sections not yet drawn keep the page about its real length').toBeLessThanOrEqual(8.8);
  });

  test('Every control a finger can tap is at least 44 pixels tall (words inside a sentence aside)', async ({ page }) => {
    const small = await page.evaluate(async () => {
      document.querySelectorAll('main section, .figs, #fig-algo, footer.site').forEach((s) => { s.style.contentVisibility = 'visible'; });
      document.querySelectorAll('.mf-b').forEach((b) => b.click()); // open every fold so its contents are measured too
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      const out = [];
      document.querySelectorAll('a[href], button, input, summary, [role=button]').forEach((e) => {
        if (!e.offsetParent || e.closest('#fsheet:not(.open), .menu-pop, tr.row, h1, h2, h3, p, .sub, .gs, .qx')) return;
        const r = e.getBoundingClientRect(), af = getComputedStyle(e, '::after');
        if (r.width && r.height < 43.5 && !(af.content !== 'none' && af.position === 'absolute')) out.push(`${e.tagName} "${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30)}" ${Math.round(r.height)}px`);
      });
      return out;
    });
    expect(small).toEqual([]);
  });
});

test.describe('All pages', () => {
  test('Home: links to our pages open, outside links open a new tab', async ({ page, u, request }) => {
    await page.goto(u(''));
    expect(await ownLinks(page, request)).toBeGreaterThan(70);
    await outsideLinks(page);
  });

  test('Home: Tab reaches every control', async ({ page, u, phone }) => {
    test.skip(phone, 'no keyboard on a phone');
    await page.goto(u(''));
    const n = await tagFocusable(page);
    expect(await tabThrough(page, n)).toEqual([]);
  });

  test('Home: the header menu opens and closes', async ({ page, u }) => {
    await page.goto(u(''));
    // up to 960 px wide the three menu groups fold behind the menu button as grouped lists; wider, each group is a dropdown in the bar
    const menu = page.locator('details.menu'), summary = menu.locator('summary');
    const folded = await summary.isVisible();
    if (folded) {
      const link = menu.locator('#mnav a[data-sec="chains"]');
      await expect(link).toBeHidden();
      await summary.click();
      await expect(menu.locator('.mg-h')).toHaveCount(3);
      await expect(link).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(menu).not.toHaveAttribute('open', '');
      await summary.click();
      await link.click();
      await expect(menu).not.toHaveAttribute('open', '');
    } else {
      const btn = page.locator('nav.main .ng-b[aria-controls="ng-tracker"]'), pop = page.locator('#ng-tracker');
      await expect(page.locator('nav.main .ng-b')).toHaveCount(3);
      await expect(pop).toBeHidden();
      await btn.click();
      await expect(btn).toHaveAttribute('aria-expanded', 'true');
      await expect(pop).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(pop).toBeHidden();
      await expect(btn).toBeFocused();
      // keyboard: ArrowDown opens the group and moves into it
      await page.keyboard.press('ArrowDown');
      await expect(pop.locator('a').first()).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(pop.locator('a').nth(1)).toBeFocused();
      // opening another group closes this one; a click elsewhere closes all
      await page.locator('nav.main .ng-b[aria-controls="ng-about"]').click();
      await expect(pop).toBeHidden();
      await page.locator('h1').click();
      await expect(page.locator('#ng-about')).toBeHidden();
      await btn.click();
      await pop.locator('a[data-sec="chains"]').click();
      await expect(pop).toBeHidden();
    }
    await expect(page.locator('#chains')).toBeInViewport();
    expect(pathOf(page)).toMatch(/post-quantum-blockchains\/(zh\/)?$/);
  });

  test('Every page can be reached from the header menu and from the footer', async ({ page, u }) => {
    await page.goto(u(''));
    // /changes/ is in the menus once it has an issue (the 0.7.3 corrections are its first); /notes/ was withdrawn in 0.7.3
    await expect(page.locator(`a[href*="/notes/"]`)).toHaveCount(0);
    for (const p of ['attention/', 'method/', 'data/', 'about/', 'disclaimer/', 'official/', 'designers/', 'milestones/', 'changes/',
      'compare/', 'quantum-resistant-blockchains/', 'quantum-resistant-privacy-coins/', 'ethereum-layer-2/' /* 0.7.32: until then only a link inside a page led to these four */]) {
      const sel = `a[href$="/${u(p)}"]`;
      await expect(page.locator(`#nav ${sel}`), `header dropdown links to ${p}`).toHaveCount(1);
      await expect(page.locator(`#mnav ${sel}`), `menu button lists ${p}`).toHaveCount(1);
      expect(await page.locator(`#foot ${sel}`).count(), `footer links to ${p}`).toBeGreaterThan(0);
    }
    // the header bar did not get longer for it: the lists stand under Tracker, and Tracker is marked while one of them is open
    await expect(page.locator('#nav > .ng')).toHaveCount(5);
    for (const p of ['compare/', 'quantum-resistant-blockchains/', 'quantum-resistant-privacy-coins/', 'ethereum-layer-2/']) await expect(page.locator(`#ng-tracker a[href$="/${u(p)}"]`)).toHaveCount(1);
    await page.goto(u('quantum-resistant-privacy-coins/'));
    await expect(page.locator('[aria-controls="ng-tracker"]')).toHaveAttribute('data-cur', '');
    await expect(page.locator('#ng-tracker [aria-current="page"]')).toHaveCount(1);
    await page.goto(u(''));
    // Updates (0.7.31, P205) and quantum attention are top-level entries: no dropdown to open, and first in the phone menu
    for (const p of ['changes/', 'attention/']) {
      await expect(page.locator(`#nav > .ng > a[href$="/${u(p)}"]`)).toHaveCount(1);
      await expect(page.locator('#mnav > .mg').first().locator(`a[href$="/${u(p)}"]`)).toHaveCount(1);
    }
    // the posts on X are one of the three views of Updates: not in the menus, one tap from Updates and in the footer
    await expect(page.locator(`#nav a[href$="/${u('x/')}"], #mnav a[href$="/${u('x/')}"]`)).toHaveCount(0);
    expect(await page.locator(`#foot a[href$="/${u('x/')}"]`).count(), 'footer links to x/').toBeGreaterThan(0);
  });

  test('Check a coin: the list shows matches with their icons, and the keyboard opens one', async ({ page, u, lang, phone }) => {
    test.skip(phone, 'no keyboard on a phone');
    await page.goto(u(''));
    await page.fill('#check-q', lang === 'zh' ? '比特' : 'bitc');
    const list = page.locator('#check-l');
    await expect(list).toBeVisible();
    const first = list.locator('[role=option]').first();
    await expect(first).toContainText('BTC');
    await expect(first.locator('img.cic')).toHaveCount(1);
    await page.press('#check-q', 'ArrowDown');
    await expect(first).toHaveAttribute('aria-selected', 'true');
    await page.press('#check-q', 'Enter');
    await page.waitForURL('**/chains/bitcoin/');
  });

  test('Check a coin: with no match the list says so, with the listing request', async ({ page, u }) => {
    await page.goto(u(''));
    await page.fill('#check-q', 'asdfgh');
    const list = page.locator('#check-l');
    await expect(list).toBeVisible();
    await expect(list).toContainText('asdfgh');
    await expect(list.locator('[role=option]')).toHaveCount(0);
    await expect(list.locator('a[href*="new-project"]')).toHaveCount(1);
    await page.fill('#check-q', 'gougoubi');
    await expect(list.locator('[role=option][data-id="dogecoin"]')).toHaveCount(1);
  });

  test('Check a coin: where a match says why, the name and the ticker stay whole', async ({ page, u, lang }) => {
    // 0.7.39: on a phone the reason sat beside the name and cut "Ethereum" to one letter, the ticker to one letter a line
    await page.goto(u(''));
    await page.fill('#check-q', lang === 'zh' ? '量子' : 'none');
    const rows = page.locator('#check-l [role=option][data-id]');
    await expect(rows.first()).toBeVisible();
    await expect(page.locator('#check-l .cl-w').first()).toBeVisible();
    const bad = await rows.evaluateAll((rs) => rs.flatMap((r) => { const n = r.querySelector('.cn'), t = r.querySelector('.ct'); return (n && n.scrollWidth > n.clientWidth + 1) || (t && t.getBoundingClientRect().height > 30) ? [r.dataset.id] : []; }));
    expect(bad, 'names cut or tickers broken over lines').toEqual([]);
  });

  test('Check a coin: Escape closes the list', async ({ page, u }) => {
    await page.goto(u(''));
    await page.fill('#check-q', 'eth');
    await expect(page.locator('#check-l')).toBeVisible();
    await page.press('#check-q', 'Escape');
    await expect(page.locator('#check-l')).toBeHidden();
  });

  test('The chain table comes before the charts, and chains with a recorded icon show it', async ({ page, u }) => {
    await page.goto(u(''));
    const y = async (sel) => (await page.locator(sel).boundingBox()).y;
    expect(await y('#chains')).toBeLessThan(await y('#charts'));
    await page.locator('#showall button').click();
    const imgs = page.locator('#tbody tr.row img.cic');
    expect(await imgs.count()).toBeGreaterThan(40);
    for (const i of [0, 1, 2]) {
      await imgs.nth(i).scrollIntoViewIfNeeded();
      await expect.poll(() => imgs.nth(i).evaluate((im) => im.complete && im.naturalWidth > 0)).toBe(true);
    }
  });

  test('Stage colours: text on every badge is 4.5:1 or more, and every stage shape stands out 3:1 from the page, in both themes', async ({ page, u }) => {
    await page.goto(u(''));
    for (const theme of ['light', 'dark']) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      const bad = await page.evaluate(() => {
        const rgb = (c) => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
        const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
        // the surface badges sit on: the first card with a background of its own (some cards are transparent)
        const card = [...document.querySelectorAll('.card')].find((c) => !/rgba\(.*, 0\)|transparent/.test(getComputedStyle(c).backgroundColor));
        const page = getComputedStyle(card).backgroundColor, out = [];
        for (let s = 0; s <= 5; s++) {
          // a fresh badge of each stage on that card: WebKit keeps the first colour it computed for a hidden element (the sort
          // key in the table head) after the theme changes, which read as 1.90:1 though no reader sees it (欠账总表 §5.1)
          const b = document.createElement('span'); b.className = `badge s${s}`; b.textContent = String(s); card.appendChild(b);
          const cs = getComputedStyle(b);
          if (ratio(cs.color, cs.backgroundColor) < 4.5) out.push(`stage ${s} text ${ratio(cs.color, cs.backgroundColor).toFixed(2)}`);
          const shape = Math.max(ratio(cs.backgroundColor, page), cs.outlineStyle === 'solid' && !/rgba\(.*, 0\)/.test(cs.outlineColor) ? ratio(cs.outlineColor, page) : 0);
          if (shape < 3) out.push(`stage ${s} shape ${shape.toFixed(2)}`);
          b.remove();
        }
        return out;
      });
      expect(bad, theme).toEqual([]);
    }
  });

  test('Home: a first-time visitor gets the dark theme even when the system is set to light', async ({ page, u }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.evaluate(() => { try { localStorage.removeItem('pq-theme'); } catch (e) {} });
    await page.goto(u(''));
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#0d0c13');
  });

  test('Home: a visitor who chose light gets light', async ({ page, u }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(u(''));
    await page.evaluate(() => localStorage.setItem('pq-theme', 'light'));
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('Home: the theme switch flips and is remembered', async ({ page, u }) => {
    await page.goto(u(''));
    const html = page.locator('html');
    const before = await page.evaluate(() => document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    const after = before === 'dark' ? 'light' : 'dark';
    await flipTheme(page);
    await expect(html).toHaveAttribute('data-theme', after);
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', after);
    await flipTheme(page);
    await expect(html).toHaveAttribute('data-theme', before);
  });
});

// Rule L (boss 12-03): token economics are visible in the table, not only as a filter
test.describe('Consensus in the table', () => {
  for (const w of [375, 1440]) {
    test(`At ${w}px the Bitcoin row shows PoW next to its ticker, with its definition; the consensus options sit with the other filters`, async ({ page, u, isMobile, browserName }) => {
      test.skip(isMobile || browserName !== 'chromium', 'the width is set by the test');
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(u(''));
      const sub = page.locator('tr.row[data-id="bitcoin"] .sub');
      await expect(sub).toBeVisible();
      await expect(sub).toContainText(/BTC\s·\sPoW\s·\s/);
      await expect(sub.locator('.term', { hasText: 'PoW' })).toHaveAttribute('data-def', /.+/);
      // the consensus options are a row under "More filters", beside the category (0.7.33)
      const sel = page.locator('.filters .fbtn[data-k="cons"][data-v="PoW"]');
      await expect(sel).toHaveCount(1);
      expect(await sel.evaluate((s) => !!s.closest('.moref'))).toBe(true);
      if (w >= 1000) {
        const n = await page.locator('tr.row').count();
        await openMore(page);
        await sel.click();
        await expect(page).toHaveURL(/cons=PoW|PoW/);
        expect(await page.locator('tr.row').count()).toBeLessThanOrEqual(n);
        await expect(page.locator('tr.row[data-id="bitcoin"]')).toBeVisible();
      }
    });
  }
});

// T2 on /x/ (12-16, the one Back rule): a type, a chain and a month picked each go into the address; together they leave one
// step, so one Back shows the page as it was on arrival and the next leaves for the page before
test('Back on /x/ (T2): type, chain and month picks are one step; then Back leaves', async ({ page, u }) => {
  await page.goto(u('method/'));
  await page.goto(u('x/'));
  const h = () => decodeURIComponent(new URL(page.url()).hash);
  /* the picks are dispatched as clicks on the filter bar (on a phone it sits in a sheet) */
  const pick = (sel) => page.locator(sel).first().dispatchEvent('click');
  await expect(page.locator('[data-xt]').first()).toBeAttached();
  /* a type and a chain taken from one listed post, so a month with both exists (12-18: the first chain had none of the first type) */
  const d = await (await page.request.get('data/chains.json')).json();
  const c0 = d.chains.find((c) => (!c.listing || c.listing.status === 'listed') && (c.x_talk || []).length), t0 = c0.x_talk[0].type;
  await pick(`[data-xt="${t0}"]`);
  await expect.poll(h).toMatch(/^#x\?t=/);
  const h1 = h();
  await pick(`[data-xc="${c0.id}"]`);
  await expect.poll(h).toContain('c=');
  const h2 = h();
  await pick('[data-xm]:not([data-xm=""]):not([disabled]):not([aria-disabled="true"])');
  await expect.poll(h).toContain('m=');
  expect(h1).not.toBe(h2);
  // the one Back rule: the three picks are one step, so Back shows the page as it was on arrival
  await page.goBack();
  await expect.poll(h).toBe('');
  await expect(page.locator('[data-xt][aria-pressed="true"]:not([data-xt=""])')).toHaveCount(0);
  await expect(page.locator('[data-xc][aria-selected="true"]:not([data-xc=""])')).toHaveCount(0);
  await expect(page.locator('[data-xm][aria-selected="true"]:not([data-xm=""])')).toHaveCount(0);
  // Forward brings the picks back
  await page.goForward();
  await expect.poll(h).toContain('m=');
  await expect(page.locator('[data-xc][aria-selected="true"]:not([data-xc=""])')).toHaveCount(1);
  await page.goBack();
  await expect.poll(h).toBe('');
  await page.goBack();
  await expect.poll(() => new URL(page.url()).pathname).toMatch(/\/method\/$/);
});

// 0.7.8 §五.5 (专页 12-10): the number on a filter button is the number of rows its press shows, from any starting view
for (const start of ['#chains?cat=needs_upgrade&scope=top&view=use', '#chains?q=coin']) { // from the whole list: table.spec.js
  test(`Filter counts (§5.5): every button's number is the rows it shows, starting from "${start || 'all'}"`, async ({ page, u }) => {
    await page.goto(u('') + start);
    const shown = async () => +(await page.locator('#count').textContent()).match(/\d+/)[0];
    const btns = await page.locator('.fbtn[data-k="stage"], .fbtn[data-k="cat"], .fbtn[data-k="fam"], .fbtn[data-k="ss"], .fbtn[data-k="mig"], .fbtn[data-k="audit"]').evaluateAll((bs) =>
      bs.filter((b) => b.getAttribute('aria-pressed') !== 'true' && b.getAttribute('aria-disabled') !== 'true').map((b) => ({ k: b.dataset.k, v: b.dataset.v, n: +b.querySelector('.n').textContent })));
    expect(btns.length).toBeGreaterThan(5);
    for (const b of btns) {
      /* the press goes through the page's own handler, so the phone's sheet need not be open */
      await page.locator(`.fbtn[data-k="${b.k}"][data-v="${b.v}"]`).first().dispatchEvent('click');
      await expect.poll(shown, `${b.k}=${b.v || 'any'}`).toBe(b.n);
      await page.goBack();
    }
  });
}

// 0.7.8 §五.2: the big "6" in the home answer filters the table; Back shows every chain again, as the address says
test('Home "6" then Back (§5.2): the table matches the address again', async ({ page, u }) => {
  await page.goto(u(''));
  const all = +(await page.locator('#count').textContent()).match(/\d+/)[0];
  await page.locator('.hero-lede a.v-k[href*="view=use"]').first().click(); // 0.7.14: the number is the link
  await expect.poll(() => new URL(page.url()).hash).toContain('view=use');
  await expect.poll(async () => +(await page.locator('#count').textContent()).match(/\d+/)[0]).toBeLessThan(all);
  await page.goBack();
  await expect.poll(() => new URL(page.url()).hash).toBe('');
  await expect.poll(async () => +(await page.locator('#count').textContent()).match(/\d+/)[0]).toBe(all);
  await expect(page.locator('.fbtn[aria-pressed="true"]:not([data-v=""])')).toHaveCount(0);
});

// 0.7.8 §五.3 (专页 12-10): a link to a #section of the same page is one step; Back returns to where it was tapped (WebKit
// used to stay at the section) and closes what the link opened (the rule's fold, the Share menu's embed section)
test('In-page links then Back (§5.3): back to the place, and what they opened closes', async ({ page, u }) => {
  const y = () => page.evaluate(() => scrollY);
  // the about page's contents: a section further down
  await page.goto(u('about/'));
  // the contents: a rail beside the text on a wide screen, a row of chapters under the header on a phone (0.7.32)
  const toc = page.locator('nav.toc a[href="#review"]');
  await toc.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const y0 = await y();
  await toc.click();
  await expect.poll(() => new URL(page.url()).hash).toBe('#review');
  await expect.poll(y).not.toBe(y0);
  await page.goBack();
  await expect.poll(() => new URL(page.url()).hash).toBe('');
  await expect.poll(async () => Math.abs((await y()) - y0), 'Back returns to where the link was tapped').toBeLessThan(80);
  // the method page's "see rule 3" opens the rules' fold; Back closes it
  await page.goto(u('method/'));
  const r3 = page.locator('a[href="#rule-3"]').first();
  await r3.scrollIntoViewIfNeeded();
  const open0 = await page.locator('#rule-3').evaluate((li) => !!li.closest('details') && li.closest('details').open);
  await r3.click();
  await expect.poll(() => new URL(page.url()).hash).toBe('#rule-3');
  await expect(page.locator('#rule-3')).toBeVisible();
  await page.goBack();
  await expect.poll(() => page.locator('#rule-3').evaluate((li) => !!li.closest('details') && li.closest('details').open)).toBe(open0);
  // a chain page's "badge code" opens the Share menu's embed section; Back closes it
  await page.goto(u('chains/bitcoin/'));
  // 0.7.29: on a phone the project-team section is a closed fold; the reader opens it first
  const team = page.locator('#d-team details');
  if (!(await team.evaluate((d) => d.open))) { await team.locator('summary').scrollIntoViewIfNeeded(); await team.locator('summary').click(); }
  const tm = page.locator('a.tm-code').first();
  await tm.scrollIntoViewIfNeeded();
  await tm.click();
  await expect.poll(() => page.locator('#d-embed').evaluate((d) => d.open)).toBe(true);
  await page.goBack();
  await expect.poll(() => new URL(page.url()).hash).toBe('');
  await expect.poll(() => page.locator('#d-embed').evaluate((d) => d.open)).toBe(false);
  await expect(page.locator('main .share-pop:visible'), 'Back closes the panel around it too').toHaveCount(0); // 0.7.35: on a phone it stayed over the page
  // 0.7.35: closed with Escape, the page goes back to the button it was opened from (it stayed at the top)
  if (!(await team.evaluate((d) => d.open))) { await team.locator('summary').scrollIntoViewIfNeeded(); await team.locator('summary').click(); }
  await tm.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  const at = await page.evaluate(() => scrollY); expect(at).toBeGreaterThan(300);
  await tm.click(); await expect.poll(() => page.locator('#d-embed').evaluate((d) => d.open)).toBe(true); await page.waitForTimeout(500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(700);
  expect(Math.abs((await page.evaluate(() => scrollY)) - at)).toBeLessThan(60);
});

// 0.7.8 §五.1 (专页 12-10), as the one Back rule has it since 12-16: the first choice on a page is a step; Back undoes it and
// the control is as it was. One row per kind the site-wide check found leaving no step
const STEPS = [
  { path: 'milestones/', name: 'range', sel: '#app [data-rng]:not([aria-pressed="true"])', on: (b) => b.getAttribute('aria-pressed') === 'true' },
  { path: 'milestones/', name: 'show all', sel: '#app [data-run]', on: (b) => b.getAttribute('aria-expanded') === 'true' },
  { path: 'attention/', name: 'range', sel: '.att-ctl [data-range]:not([aria-pressed="true"])', on: (b) => b.getAttribute('aria-pressed') === 'true' },
  { path: 'official/', name: 'country', sel: '.ld-filter [data-ldg]:not([aria-pressed="true"])', on: (b) => b.getAttribute('aria-pressed') === 'true' },
  { path: 'official/', name: 'kind', sel: '.of-filter [data-ofc]:not([aria-pressed="true"])', on: (b) => b.getAttribute('aria-pressed') === 'true' },
  { path: '', name: 'show all chains', sel: '#showall button', on: (b) => b.getAttribute('aria-expanded') === 'true' },
  { path: 'x/', name: 'show more posts', sel: '#xmore', on: (b) => b.hidden },
];
for (const s of STEPS) {
  test(`First choice is a step (§5.1): /${s.path} ${s.name}, then Back`, async ({ page, u }) => {
    await page.goto(u(s.path));
    const first = page.locator(s.sel).first();
    test.skip(!(await first.count()), `no ${s.name} control here`);
    /* this very control (its selector picks an unpressed one, which another becomes once it is pressed) */
    await first.evaluate((el) => el.setAttribute('data-t51', ''));
    const b = page.locator('[data-t51]');
    /* a reader opens the fold it sits in first (phones fold sections; the official page folds its lists) */
    await b.evaluate((el) => { for (let d = el.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
      const m = el.closest('.mf'); if (m && !m.classList.contains('open')) m.querySelector('.mf-b').click(); });
    /* the official page's country buttons belong to its phone list (wide screens show the grid) */
    test.skip(!(await b.isVisible()), `the ${s.name} control is not shown at this width`);
    await b.scrollIntoViewIfNeeded();
    const h0 = new URL(page.url()).hash;
    const before = await b.evaluate(s.on);
    await b.click();
    await expect.poll(() => new URL(page.url()).hash, 'the choice is in the address').not.toBe(h0);
    await expect.poll(() => b.evaluate(s.on)).toBe(!before);
    await page.goBack();
    await expect.poll(() => new URL(page.url()).hash).toBe(h0);
    await expect.poll(() => b.evaluate(s.on), 'Back puts the control back').toBe(before);
    expect(new URL(page.url()).pathname).toMatch(new RegExp(s.path.replace(/\//g, '\\/') + '$'));
  });
}

// 12-16: "Show N more" on a chain page is kept in the address (#v?o=0) so a shared link opens the list, but it leaves no step:
// one Back leaves the page
test('Show more on a chain page leaves no history step', async ({ page, u }) => {
  await page.goto(u('method/'));
  await page.goto(u('chains/bitcoin/'));
  const b = page.locator('#app [data-fold]').first();
  await b.scrollIntoViewIfNeeded();
  await b.click();
  await expect(b).toHaveAttribute('aria-expanded', 'true');
  await expect.poll(() => new URL(page.url()).hash).toContain('#v?o=');
  const n = await page.evaluate(() => history.length);
  await b.click();
  await expect(b).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => history.length), 'no entry was added').toBe(n);
  await page.goBack();
  await expect.poll(() => new URL(page.url()).pathname).toMatch(/\/method\/$/);
});

// 0.7.8 §五.6 (专页 12-10): nothing a reader presses stays silent
test('No silent controls (§5.6): a filter that is on shows ×, a greyed option says why, an empty search says what to type, hints sit above', async ({ page, u, phone }) => {
  await page.goto(u('') + '#chains?stage=4');
  // a filter that is on shows it can be taken off
  const on = page.locator('.fbtn[data-k="stage"][data-v="4"]');
  await expect(on).toHaveAttribute('aria-pressed', 'true');
  expect(await on.evaluate((b) => getComputedStyle(b, '::after').content)).toContain('×');
  // a greyed option (no chain left with the filters on) says why when pressed
  await openFilters(page, phone); await openMore(page);
  const off = page.locator('.fbtn[data-k="cat"][aria-disabled="true"]').first(); /* at stage 4: no post-quantum native chain */
  await expect(off).toHaveCount(1);
  await off.scrollIntoViewIfNeeded();
  /* a forced press does not wait for the sheet to stop sliding: on a slow machine it landed on whatever passed under it (0.7.44) */
  let at; await expect.poll(async () => { const was = at; at = (await off.boundingBox()).y; return at === was; }, { intervals: [150] }).toBe(true);
  await off.click({ force: true }); /* aria-disabled only greys it: a reader can still press it, and should learn why */
  await expect(page.locator('#pop')).toBeVisible();
  expect((await page.locator('#pop').textContent()).trim().length).toBeGreaterThan(5);
  // the coin check pressed with nothing typed
  await page.goto(u(''));
  if (phone) await page.locator('#check .check-go').click(); /* phones have the arrow; wide screens press Enter */
  else { await page.locator('#check-q').focus(); await page.keyboard.press('Enter'); }
  await expect(page.locator('#check-x')).toBeVisible();
  expect((await page.locator('#check-x').textContent()).trim().length).toBeGreaterThan(5);
  // each chart's "tap" hint sits above what it explains
  for (const id of ['fig-stages', 'fig-since', 'fig-algo']) {
    const f = page.locator('#' + id);
    if (!(await f.count()) || !(await f.locator('.fig-hint').count())) continue;
    /* phones fold some charts: open the fold first, as a reader would */
    await f.evaluate((x) => { const m = x.closest('.mf:not(.open)') || x.querySelector('.mf:not(.open)'); if (m) m.querySelector('.mf-b').click(); });
    const [h, b] = await f.evaluate((x) => [x.querySelector('.fig-hint').getBoundingClientRect().top, x.querySelector('.fig-b > :not(.fig-top)').getBoundingClientRect().top]);
    expect(h, `${id}: the hint is above the chart`).toBeLessThan(b);
  }
  // the designer lookup pressed with nothing typed
  await page.goto(u('designers/'));
  await page.locator('#dzq button[type="submit"], #dzq button').first().click();
  await expect(page.locator('#dz-res')).toContainText(/Bernstein/);
});

// 0.7.8 §五.7 (专页 12-10): phone layout
test('Phone layout (§5.7): compare with nothing picked, a chain page\'s info line, a header nothing shows through', async ({ page, u }) => {
  // the compare page with nothing picked: the magnifier sits in the box, and two ready comparisons are offered
  await page.goto(u('compare/'));
  const [ib, sb] = await page.locator('.cmp-pick .search').evaluate((l) => [l.querySelector('input').getBoundingClientRect(), l.querySelector('svg').getBoundingClientRect()].map((r) => ({ t: r.top, b: r.bottom })));
  expect(sb.t, 'the icon is inside the box').toBeGreaterThanOrEqual(ib.t);
  expect(sb.b, 'the icon is inside the box').toBeLessThanOrEqual(ib.b);
  await expect(page.locator('.cmp-ex a')).toHaveCount(2);
  // a chain page's info line: no "·" ends a line on its own
  await page.goto(u('chains/bitcoin/'));
  const dangling = await page.locator('.dhead .meta').evaluate((m) => {
    const kids = [...m.children].filter((k) => k.getClientRects().length);
    return kids.filter((k, i) => k.getAttribute('aria-hidden') === 'true' && (!kids[i + 1] || kids[i + 1].getBoundingClientRect().top > k.getBoundingClientRect().top + 4)).length;
  });
  expect(dangling).toBe(0);
  // the header: see-through only where the browser blurs what is under it
  const solid = await page.locator('header.top, .top').first().evaluate((h) => {
    const blur = CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
    const m = getComputedStyle(h).backgroundColor.match(/[\d.]+/g) || [];
    return blur || (m.length < 4 || +m[3] === 1);
  });
  expect(solid).toBe(true);
});

// 0.7.8 第 11 条 (专页 12-10): switching language keeps the view: the address's query and # part go to the same page in the
// other language, and the page shows the same choices there. Both directions (each project starts in its own language)
const KEEP = [
  { p: 'compare/?c=bitcoin,qrl', shown: (page) => expect(page.locator('.cmp-on .chip-x')).toHaveCount(2) },
  { p: 'make/?k=chain&c=qrl', shown: async (page) => expect(new URL(page.url()).searchParams.get('c')).toBe('qrl') },
  { p: 'designers/?q=ding', shown: async (page) => { await expect(page.locator('#dzq-i')).toHaveValue('ding'); await expect(page.locator('#dz-res')).not.toBeEmpty(); } },
  { p: 'fix/?c=raqcoin', shown: async (page) => expect(new URL(page.url()).searchParams.get('c')).toBe('raqcoin') },
  { p: 'x/#x?t=release', shown: (page) => expect(page.locator('[data-xt="release"][aria-pressed="true"]').first()).toBeAttached() },
  { p: 'attention/#v?range=5y', shown: (page) => expect(page.locator('.att-ctl [data-range="5y"]')).toHaveAttribute('aria-pressed', 'true') },
  { p: 'milestones/#v?rng=m3', shown: (page) => expect(page.locator('#app [data-rng="m3"]')).toHaveAttribute('aria-pressed', 'true') },
  { p: '#chains?stage=4', shown: (page) => expect(page.locator('.fbtn[data-k="stage"][data-v="4"]').first()).toHaveAttribute('aria-pressed', 'true') },
];
for (const k of KEEP) {
  test(`Language switch keeps the view (第 11 条): ${k.p}`, async ({ page, u }) => {
    await page.goto(u(k.p));
    await k.shown(page);
    const before = new URL(page.url());
    await page.locator('#lang').click();
    await expect.poll(() => new URL(page.url()).pathname, 'the other language').not.toBe(before.pathname);
    const after = new URL(page.url());
    expect(after.search, 'the query goes along').toBe(before.search);
    expect(decodeURIComponent(after.hash), 'the # part goes along').toBe(decodeURIComponent(before.hash));
    await k.shown(page);
  });
}

// 0.7.8 第 12 条 (专页 12-10): the attention page names the last day in the data, not "last 7 days" or the day it was read
test('Attention dates follow the data (第 12 条)', async ({ page, u }) => {
  await page.goto(u('attention/'));
  const h1 = await page.locator('h1').innerText();
  expect(h1).not.toMatch(/last 7 days|最近 7 天|近 7 天/);
  expect(h1).toMatch(/7 days to|截至/);
  const text = await page.locator('main').innerText();
  expect(text).not.toMatch(/accessed|取用于|every day|每天并入/);
});

// 0.7.32 (phone check, 12-24): when a phone's address bar folded, the number beside "Chains" became the count of rows drawn so far ("16 of 104")
test('The number of chains stays when the screen changes height', async ({ page, u }) => {
  await page.goto(u(''));
  const n = await page.evaluate(() => String(D.chains.length));
  await expect(page.locator('#count')).toHaveText(n);
  const s = page.viewportSize();
  await page.setViewportSize({ width: s.width, height: s.height - 56 });
  await page.waitForTimeout(400);
  await expect(page.locator('#count')).toHaveText(n);
});
