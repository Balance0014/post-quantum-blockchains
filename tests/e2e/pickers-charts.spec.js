// 0.7.25 third batch (walkthrough B): one picker on every page, /x/ counts and empty state, chart views in the address,
// crowded charts eased apart, one selected look, nothing said twice.
const { test, expect } = require('./helpers');

test.describe('One site picker for every list a field opens', () => {
  test('/compare/ "Add a chain": the site menu on a desktop (compared chains dimmed, Enter adds); the phone keeps its own list', async ({ page, u, phone }) => {
    await page.goto(u('compare/'));
    const q = page.locator('#cmp-q');
    if (phone) {
      await expect(q).toHaveAttribute('list', 'cmp-list');
      await expect(page.locator('.dd-combo')).toHaveCount(0);
      // no browser glyph (the datalist ▾, the search ×) drawn in the box: the style sheet hides both (a pseudo-element's computed style cannot be read back)
      expect(await page.evaluate(() => [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch { return []; } }).some((r) => /cmp-pick input::-webkit-calendar-picker-indicator/.test(r.cssText) && /cmp-pick input::-webkit-search-cancel-button/.test(r.cssText)))).toBe(true);
      return;
    }
    await expect(q).not.toHaveAttribute('list', /./);
    await expect(q).toHaveAttribute('role', 'combobox');
    await q.fill('so');
    const pop = page.locator('.dd-combo');
    await expect(pop).toBeVisible();
    expect(await pop.evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
    for (const t of await pop.locator('[role=option]:visible').allTextContents()) expect(t.toLowerCase()).toContain('so');
    await expect(pop.locator('[role=option][aria-disabled="true"]', { hasText: 'Solana' })).toHaveCount(1); // already compared
    await expect(pop.locator('[role=option].act')).not.toHaveAttribute('aria-disabled', 'true');
    const pick = (await pop.locator('[role=option].act').getAttribute('data-v'));
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\?c=bitcoin,ethereum,solana,/);
    await expect(page.locator('table.cmp thead')).toContainText(pick);
    // Escape closes the list and keeps the text; a click outside closes it too
    await page.locator('#cmp-q').fill('eth');
    await expect(page.locator('.dd-combo')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.dd-combo')).toBeHidden();
    await expect(page.locator('#cmp-q')).toHaveValue('eth');
  });

  test('/make/ chain and designer boxes use the same menu on a desktop', async ({ page, u, phone }) => {
    test.skip(phone, 'a phone keeps its own suggestions');
    await page.goto(u('make/?k=designer'));
    const dz = page.locator('#mk-dz');
    await expect(dz).toHaveAttribute('role', 'combobox');
    await dz.fill('ding');
    const pop = page.locator('#mk-dz-f .dd-combo');
    await expect(pop).toBeVisible();
    await expect(pop.locator('[role=option]:visible').first()).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.locator('#mk-dz-n')).not.toBeEmpty();
    await expect(dz).toHaveValue('');
    await expect(page.locator('#mk-q')).toHaveAttribute('role', 'combobox');
  });

  test('the /x/ filter picker runs on the same keys (arrows, Enter, Escape back to the button)', async ({ page, u, phone }) => {
    await page.goto(u('x/'));
    if (phone) await page.locator('#fopen').click();
    const b = page.locator('.fpick[data-pk="xc"] .pk-b');
    await b.click();
    const s = page.locator('.fpick[data-pk="xc"] .pk-s');
    await expect(s).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('.fpick[data-pk="xc"] .pk-o li.act')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(page.locator('.fpick[data-pk="xc"] .pk-p')).toBeHidden();
    await expect(b).toBeFocused();
  });
});

test.describe('/x/: the counts follow the other choices; an empty combination says so', () => {
  test('a chain sets the type counts; a type with none is disabled; no posts → one line and a way back', async ({ page, u, phone }) => {
    await page.goto(u('x/#x?c=tezos'));
    const want = await page.evaluate(() => { const X = D.xposts.filter((t) => t.chain === 'tezos'); return Object.fromEntries([['', X.length], ...[...new Set(D.xposts.map((t) => t.type))].map((k) => [k, X.filter((t) => t.type === k).length])]); });
    for (const [k, n] of Object.entries(want)) {
      const chip = page.locator(`.fbtn[data-xt="${k}"]`);
      if (!(await chip.count())) continue;
      await expect(chip.locator('.n')).toHaveText(String(n));
      if (!n) await expect(chip).toBeDisabled();
    }
    await expect(page.locator('#xnone')).toBeHidden();
    // a combination with no post (from an address): one line, and Clear all brings everything back
    const zero = Object.entries(want).find(([, n]) => n === 0);
    if (zero) {
      await page.goto(u(`x/#x?t=${zero[0]}&c=tezos`));
      await expect(page.locator('#xnone')).toBeVisible();
      await expect(page.locator('#xlist .xmon:not([hidden])')).toHaveCount(0);
      await page.locator('#xnone [data-xclear]').click();
      await expect(page.locator('#xnone')).toBeHidden();
      await expect(page.locator('#xcount')).toHaveText(String(await page.evaluate(() => D.xposts.length)));
    }
    // an official account's post says so once (the tag), without a second line for who that is; anyone else's post names the person
    const dup = await page.evaluate(() => [...document.querySelectorAll('#xlist .upd-x')].filter((h) => /Official|官方/.test(h.querySelector('.upd-k').textContent) === !!h.querySelector('.upd-w')).length);
    expect(dup).toBe(0);
    if (phone) return;
    // the picker's clear button stays clear of the next row's label
    await page.goto(u('x/#x?c=tezos'));
    const x = await page.locator('.fpick[data-pk="xc"] .pk-x').boundingBox();
    for (const lab of await page.locator('.xbar .fs-b .frow .lab').all()) {
      const r = await lab.boundingBox(); if (!r) continue;
      expect(x.x + x.width <= r.x || x.x >= r.x + r.width || x.y + x.height <= r.y || x.y >= r.y + r.height).toBe(true);
    }
  });
});

test.describe('Charts: crowding, readout, scale break, hover after a pick', () => {
  test('/designers/ dots never cover each other, and a dot moved off its value is joined to it', { tag: '@fit' }, async ({ page, u }) => {
    await page.goto(u('designers/#v?sizes=all'));
    await expect(page.locator('[data-sigszm="all"]')).toHaveAttribute('aria-pressed', 'true');
    const r = await page.evaluate(() => [...document.querySelectorAll('.sigsz-dot')].map((c) => ({ x: +c.getAttribute('cx'), y: +c.getAttribute('cy'), r: +c.getAttribute('r'), vx: +c.dataset.vx, vy: +c.dataset.vy })));
    // 0.7.26 (B3): a dot stays near its value; one moved off it is joined to its true point by a line
    const moved = r.filter((d) => Math.hypot(d.x - d.vx, d.y - d.vy) > d.r * 0.85).length;
    for (const d of r) expect(Math.hypot(d.x - d.vx, d.y - d.vy)).toBeLessThanOrEqual(d.r * 2.5 + 0.01);
    await expect(page.locator('.sigsz-lead')).toHaveCount(moved);
    // and no two dots cover each other
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
      const a = r[i], b = r[j];
      expect(Math.hypot(a.x - b.x, a.y - b.y), `dots ${i} and ${j}`).toBeGreaterThanOrEqual((a.r + b.r) * 0.9);
    }
    // big dots under small ones
    const rs = r.map((d) => d.r);
    expect(rs).toEqual([...rs].sort((a, b) => b - a));
  });

  test('/designers/ with a card open, hovering another dot still shows its sizes', async ({ page, u, phone }) => {
    test.skip(phone, 'a desktop mouse');
    await page.goto(u('designers/'));
    const pts = page.locator('.sigsz-pt:not(.sigsz-ref)');
    await pts.nth(0).locator('.sigsz-dot').click();
    await expect(page.locator('#sigsz-sheet')).toBeVisible();
    const other = await pts.nth((await pts.count()) - 1).locator('.sigsz-dot').boundingBox();
    await page.mouse.move(other.x + other.width / 2, other.y + other.height / 2);
    await expect(page.locator('#sigsz-tip')).toBeVisible();
    await expect(page.locator('#sigsz-sheet')).toBeVisible();
  });

  test('/attention/ on a log scale: the last-7-days label is above the plot, off the data', { tag: '@fit' }, async ({ page, u }) => {
    await page.goto(u('attention/#v?log=true'));
    const g = await page.evaluate(() => { const s = document.querySelector('#att-chart svg'), t = s.querySelector('.att-l7 text'), grid = [...s.querySelectorAll('line')].filter((l) => l.getAttribute('x1') !== l.getAttribute('x2')).map((l) => +l.getAttribute('y1')).filter(Number.isFinite);
      const bb = t && t.getBBox(); return { b: bb ? { y: bb.y, height: bb.height } : null, top: Math.min(...grid) }; });
    expect(g.b).not.toBeNull();
    expect(g.b.y + g.b.height * 2).toBeLessThanOrEqual(g.top + 2); // both lines of the label end above the top gridline
  });

  test('/milestones/ marks where the axis changes scale', async ({ page, u }) => {
    await page.goto(u('milestones/'));
    const zoom = await page.locator('#fig-since .xax small').count();
    await expect(page.locator('#fig-since .xbrk')).toHaveCount(zoom ? 1 : 0);
    await expect(page.locator('#fig-since .cum-brk')).toHaveCount(zoom ? 1 : 0);
    if (zoom) await expect(page.locator('#fig-since .xbrk')).toBeVisible();
  });

  test('/official/ on a phone: the deadline years are a row of buttons, none on another', { tag: '@fit' }, async ({ page, u, phone }) => {
    test.skip(!phone, 'the phone layout');
    await page.goto(u('official/'));
    await page.evaluate(() => { document.getElementById('all').open = true; });
    const bs = await page.locator('.of-axis .of-dy').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    expect(bs.length).toBeGreaterThan(0);
    for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const a = bs[i], b = bs[j]; expect(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5).toBe(true);
    }
    await expect(page.locator('.of-axis .of-n').first()).toBeHidden();
    await page.locator('.of-axis .of-dy').first().click();
    await expect(page.locator('#of-panel')).not.toBeEmpty();
  });
});

test.describe('Chart views travel in the address and Back is not flooded', () => {
  test('/designers/ family, Mainnet/All and the chosen point', async ({ page, u, phone }) => {
    await page.goto(u('method/'));
    await page.goto(u('designers/'));
    await page.locator('[data-sigszm="all"]').click();
    const f = await page.locator('[data-sigszf]').first().getAttribute('data-sigszf');
    await page.locator(`[data-sigszf="${f}"]`).click();
    await expect(page).toHaveURL(/sizes=all/);
    await expect(page).toHaveURL(new RegExp(`family=${f}`));
    const shared = page.url();
    // two presses of Back leave the page (the first choice took one entry, the second replaced it)
    await page.goBack();
    await page.goBack();
    await expect(page).toHaveURL(/\/method\/$/);
    // the address opens the same view
    await page.goto(shared);
    await expect(page.locator('[data-sigszm="all"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(`[data-sigszf="${f}"]`)).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('One selected look; nothing said twice', () => {
  test('/make/ toggles use the site\'s selected style (the accent, as a filter chip)', async ({ page, u }) => {
    await page.goto(u('make/'));
    const on = page.locator('.mk-seg button[aria-checked="true"]').first();
    const [bg, chip] = await on.evaluate((el) => { const d = document.createElement('button'); d.className = 'fbtn'; d.setAttribute('aria-pressed', 'true'); document.body.appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return [getComputedStyle(el).backgroundColor, c]; });
    expect(bg).toBe(chip);
  });

  test('/official/ says whom a deadline binds in the rows, not again above them, and has no lone number', async ({ page, u, lang }) => {
    await page.goto(u('official/'));
    const n = await page.evaluate((zh) => (document.querySelector('#app').textContent.match(zh ? /约束的?是?政府系统/g : /bind government systems/g) || []).length, lang === 'zh');
    expect(n).toBe(0); // 0.7.63: the paragraph repeated the table; each row says for whom (deadlines.spec.js)
    await expect(page.locator('.of-mean')).toHaveCount(0);
  });
});
