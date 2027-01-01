// 0.7.25 (走查A, second batch): the home filters and a chain page's contents as a desktop (mouse, keyboard) and a phone (fingers) each
// expect them. One test per class of fault found in the walkthrough:
//  - a chip clicked with the mouse looked chosen after it was let go; the rows' chips started at different places;
//  - "More filters" opened 850 px of rows that pushed the results down, and a "Show N chains" button landed on that wall;
//  - 200+ title="" bubbles in the system's grey beside the site's own tips;
//  - a chain's card covered the names of the rows under it;
//  - a chain page's contents never said where the reader was, and left out "For holders";
//  - Back during the count's roll left a half-way number ("16 of 97") over the full list;
//  - the filter decisions of 0.7.25 (no availability row, no options that repeat another row, "Other / L2", old links mapped);
//  - the phone's filter sheet: Back closes it and keeps what was chosen in it (back-rule.spec.js).
const { test, expect } = require('./helpers');

const away = (page) => page.mouse.move(2, 400);

test.describe('Home filters: look, place and behaviour', () => {
  test.beforeEach(async ({ page, u }) => {
    await page.goto(u(''));
    await expect(page.locator('#tbody tr.row').first()).toBeAttached();
  });

  test('a chip pressed and let go with the mouse looks like the chips beside it; every row\'s chips start at one place', async ({ page, phone }) => {
    test.skip(phone, 'a mouse and a desktop row of filters');
    const chip = page.locator('#fsheet .fbtn[data-k="stage"][data-v="2"]'), other = page.locator('#fsheet .fbtn[data-k="stage"][data-v="4"]');
    await chip.scrollIntoViewIfNeeded();
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed', 'false');
    await away(page);
    const look = (l) => l.evaluate((b) => { const s = getComputedStyle(b); return [s.backgroundColor, s.borderTopColor, s.color, s.outlineStyle === 'none' ? 'none' : s.outlineColor + ' ' + s.outlineWidth]; });
    await expect.poll(async () => JSON.stringify(await look(chip)) === JSON.stringify(await look(other)), 'the chip looks like the others once its colours have eased').toBe(true);
    // the ring is the keyboard's alone (:focus-visible): a mouse press leaves none
    expect(await chip.evaluate((b) => b.matches(':focus-visible'))).toBe(false);
    await page.locator('#chains .moref summary').click();
    const xs = await page.evaluate(() => [...document.querySelectorAll('#fsheet .moref > .filters > .frow')].map((r) => Math.round(r.querySelector('.fopts').getBoundingClientRect().left)));
    expect(xs.length).toBeGreaterThan(2);
    expect(new Set(xs).size, `chips start at ${xs}`).toBe(1);
  });

  /* 2026-12-31: the FIPS 206 choice ran off a phone's screen with its number, and the status dots touched their words */
  test('every choice of the open filters is whole on the screen, its mark clear of its words', async ({ page, phone }) => {
    if (phone) await page.locator('#fopen').click();
    const box = page.locator(phone ? '#fsheet' : '#chains .moref');
    await box.locator(phone ? '.moref > summary' : 'summary').first().click();
    await expect(box.locator('.fbtn[data-k="net"]').first()).toBeVisible();
    const bad = await box.evaluate((s) => { const o = [];
      for (const b of s.querySelectorAll('.fbtn')) { const r = b.getBoundingClientRect(), n = b.querySelector('.n'); if (!r.width) continue;
        if (r.right > innerWidth - 4 || n && n.getBoundingClientRect().right > r.right) o.push('cut: ' + b.textContent.trim());
        for (const d of b.querySelectorAll('.dot, i')) { const g = document.createRange(); if (!d.nextSibling || d.nextSibling.nodeName === 'I') continue; g.selectNodeContents(d.nextSibling.nodeType === 3 ? b : d.nextSibling); if (d.nextSibling.nodeType === 3) g.selectNode(d.nextSibling);
          if (g.getClientRects()[0].left - d.getBoundingClientRect().right < 3) o.push('touches: ' + b.textContent.trim()); } }
      return o; });
    expect(bad).toEqual([]);
  });

  test('desktop: "More filters" opens over the table without moving it; its summary names what is set; Escape or a press outside closes it', async ({ page, phone }) => {
    test.skip(phone, 'on a phone it is a section of the filter sheet');
    const d = page.locator('#chains .moref'), sum = d.locator('summary'), tb = page.locator('.tablebox');
    await sum.scrollIntoViewIfNeeded();
    const y0 = (await tb.boundingBox()).y;
    await sum.click();
    await expect(d).toHaveAttribute('open', '');
    expect(Math.abs((await tb.boundingBox()).y - y0), 'the table did not move').toBeLessThan(2);
    const panel = d.locator(':scope > .filters');
    expect(await panel.evaluate((e) => getComputedStyle(e).position)).toBe('absolute');
    const opt = panel.locator('.fbtn[data-k="audit"][data-v="none_found"]');
    await opt.click();
    await expect(opt).toHaveAttribute('aria-pressed', 'true');
    // 0.7.33: a choice closes the panel, so the list it made is in view; the choice stands over the list as a chip
    await expect(d, 'a choice closes the panel').not.toHaveAttribute('open', '');
    await expect(sum).toBeFocused();
    await expect(page.locator('#active [data-unset="audit"]')).toBeVisible();
    await expect(page.locator('#moresum')).toHaveText(await page.evaluate(() => L('audit').none_found));
    await sum.click();
    await opt.focus();
    await page.keyboard.press('Escape');
    await expect(d).not.toHaveAttribute('open', '');
    await expect(sum).toBeFocused();
    await sum.click();
    await expect(d).toHaveAttribute('open', '');
    await page.locator('#chains-h').click();
    await expect(d).not.toHaveAttribute('open', '');
    // opened by a link that sets one of its filters, it stays closed: the results come first
    await page.goto(page.url().split('#')[0] + '#chains?agility=yes');
    await page.reload();
    await expect(page.locator('#chains .moref')).not.toHaveAttribute('open', '');
  });

  test('a "Show N chains in the table" button lands on the rows, not on the filters', async ({ page, phone }) => {
    const b = page.locator('button.qcta:not([disabled])').first();
    test.skip(!(await b.count()), 'no such button today');
    if (!phone) { const s = page.locator('#chains .moref summary'); await s.scrollIntoViewIfNeeded(); await s.click(); }
    if (!(await b.isVisible())) { const f = page.locator('.qcta').first().locator('xpath=ancestor::*[contains(@class,"mf")][1]').locator('.mf-b').first(); if (await f.count()) await f.click(); }
    test.skip(!(await b.isVisible()), 'folded on this screen');
    await b.scrollIntoViewIfNeeded();
    await b.click();
    await expect(page.locator('#tbody tr.row').first()).toBeInViewport({ timeout: 4000 });
    await expect(page.locator('#chains .moref')).not.toHaveAttribute('open', '');
  });

  test('desktop: a chain\'s card starts past the names column, so the names under it stay readable', async ({ page, phone }) => {
    test.skip(phone, 'no card on a touch screen');
    const nm = page.locator('#tbody tr.row a.nm').nth(1);
    await nm.scrollIntoViewIfNeeded();
    await away(page);
    await nm.hover();
    await expect(page.locator('#pop.hc')).toBeVisible();
    const [left, right] = await page.evaluate(() => [document.getElementById('pop').getBoundingClientRect().left, document.querySelector('#tbody tr.row td.c-chain').getBoundingClientRect().right]);
    expect(left).toBeGreaterThanOrEqual(right);
  });

  test('the stage chart says whose count it is (the top N), as the table\'s stage chips count every chain', async ({ page }) => {
    const [tag, want] = await page.evaluate(() => [(document.querySelector('#fig-stages .sr-hd') || {}).textContent, L('f_top')]);
    expect(tag.replace(/\s+/g, ' ')).toBe(want.replace(/\s+/g, ' '));
  });

  test('Back right after a filter: the count is the list\'s, never a number left half-way', async ({ page }) => {
    await page.evaluate(() => { document.querySelector('.fbtn[data-k="cat"][data-v="native"]').click(); history.back(); });
    await expect.poll(() => page.evaluate(() => location.hash)).not.toContain('cat=');
    await expect.poll(() => page.evaluate(() => { const e = document.getElementById('count'); return !e.classList.contains('rolling') && !e.dataset.roll; })).toBe(true);
    const c = await page.evaluate(() => { const e = document.getElementById('count'); return { rolling: e.classList.contains('rolling'), roll: e.dataset.roll || '', text: e.textContent, want: L('shown')(D.chains.length, D.chains.length) }; });
    expect(c.rolling).toBe(false);
    expect(c.roll).toBe('');
    expect(c.text).toBe(c.want);
  });

  test('filter choices: no availability row, every row the full set (0.7.63), "Other / L2", old links still open the same chains', async ({ page, u, lang }) => {
    await expect(page.locator('.fbtn[data-k="cov"]')).toHaveCount(0);
    for (const [k, v] of [['mig', 'native'], ['mig', 'testnet'], ['audit', 'na'], ['ss', 'none']]) await expect(page.locator(`.fbtn[data-k="${k}"][data-v="${v}"]`), `${k}=${v}`).toHaveCount(1);
    const other = page.locator('#fsheet .fbtn[data-k="cons"][data-v="other"]');
    await expect(other).toContainText(lang === 'zh' ? '其他 / 二层' : 'Other / L2');
    const [tip, l2] = await Promise.all([page.locator('#fsheet .frow:has(.fbtn[data-k="cons"]) .lab .term[data-def]').getAttribute('data-def'), page.evaluate(() => evLab('consensus', 'Rollup'))]);
    expect(tip).toContain(l2);
    await expect(page.locator('#count')).not.toContainText(lang === 'zh' ? '待收录' : 'pending');
    for (const [hash, k, v] of [['#chains?mig=native', 'mig', 'native'], ['#chains?mig=testnet', 'mig', 'testnet'], ['#chains?audit=na', 'audit', 'na'], ['#chains?ss=none', 'ss', 'none'], ['#chains?cov=testnet', 'stage', 3], ['#chains?cov=default', 'stage', 5]]) {
      await page.goto(u('') + hash);
      expect(await page.evaluate(([k]) => state[k], [k]), hash).toBe(v);
      expect(await page.evaluate(() => state.cov), hash).toBe(undefined);
    }
    for (const hash of ['#chains?cov=optin']) { // nothing says the same: read without it, no error
      await page.goto(u('') + hash);
      await expect.poll(() => page.evaluate(() => isDefault()), hash).toBe(true);
    }
  });
});

test.describe('Titles and contents', () => {
  test('desktop: a title becomes the site\'s own tip on hover (no grey system bubble); the element keeps its name', async ({ page, u, phone }) => {
    test.skip(phone, 'a pointer that hovers');
    await page.goto(u('chains/bitcoin/'));
    await page.locator('.tl-more button[data-fold]').first().click(); // the newest steps may have no archive copy yet (1 January 2027: none of the six shown had one)
    const a = page.locator('a.arc:visible').first(); // 0.7.44: a link with words has none; the archive's date is one that stays
    const [t, name] = [await a.getAttribute('title'), (await a.innerText()).trim()];
    expect(t).toBeTruthy();
    await a.scrollIntoViewIfNeeded();
    await away(page);
    await a.hover();
    await expect(a).not.toHaveAttribute('title', /./);
    await expect(a).toHaveAttribute('data-tip', t);
    await expect(page.locator('#pop')).toBeVisible();
    await expect(page.locator('#pop')).toContainText(t.slice(0, 24));
    expect((await a.innerText()).trim()).toBe(name);
  });

  test('a chain page\'s contents start with where it stands and mark the section being read, on a phone too', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    await expect(page.locator('nav.toc a').first()).toHaveAttribute('href', '#ha-plan'); // 0.7.31: the way from stage to stage is the first card
    await page.evaluate(() => { const e = document.getElementById('d-prog'); scrollTo(0, e.getBoundingClientRect().top + scrollY - 80); });
    await expect(page.locator('nav.toc a[href="#d-prog"]')).toHaveAttribute('aria-current', 'location');
    await expect(page.locator('nav.toc a[aria-current]')).toHaveCount(1);
    await expect(page.locator('nav.toc a[href="#d-prog"]')).toBeInViewport(); // the row moves along with the reader
    expect((await page.locator('nav.toc a[href="#d-prog"]').textContent()).trim()).toBe((await page.locator('#d-prog-h').textContent()).trim());
  });
});
