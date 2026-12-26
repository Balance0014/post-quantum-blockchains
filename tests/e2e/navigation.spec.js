// Back and forward, the language switch, links that open with filters or at a section, and reading in one language.
const { test, expect, pathOf, visibleText, openEverything } = require('./helpers');

const hash = (page) => decodeURIComponent(new URL(page.url()).hash);
const other = (lang, path) => (lang === 'zh' ? path.replace('/zh/', '/') : path.replace('/post-quantum-blockchains/', '/post-quantum-blockchains/zh/'));

test.describe('Navigation', () => {
  // the address's query goes with the reader to the other language (a comparison's chains, the image maker's choices, a looked-up name); ?via= does not
  test('The language switch keeps the address\'s query: the chains of a comparison and the image maker\'s choices', async ({ page, u, lang }) => {
    for (const [path, want] of [['compare/?c=bitcoin,ethereum', 'c=bitcoin,ethereum'], ['make/?k=compare&c=bitcoin,solana', 'c=bitcoin,solana'], ['compare/?c=bitcoin,ethereum&via=x', 'c=bitcoin,ethereum']]) {
      await page.goto(u(path));
      await page.locator('#lang').click();
      await page.waitForURL((x) => x.pathname.includes('/zh/') !== (lang === 'zh'));
      expect(decodeURIComponent(new URL(page.url()).search), path).toContain(want);
      expect(new URL(page.url()).search, `${path}: a share's count does not go along`).not.toContain('via=');
    }
  });

  test('Back from a chain keeps the filters, "show all" and the scroll position', async ({ page, u, phone, secondLanguage }) => {
    test.skip(secondLanguage, 'no words here: one language is enough');
    await page.goto(u(''));
    if (phone) await page.locator('#fopen').click(); // on a phone the filters live in a sheet
    await page.locator('#fsheet details.moref').evaluate((d) => { d.open = true; });
    await page.locator('.fbtn[data-k="cat"][data-v="needs_upgrade"]').click();
    if (phone) await page.locator('#fsheet .fs-done').click();
    await page.locator('#showall button').click();
    const row = page.locator('#tbody tr.row').nth(25);
    await row.scrollIntoViewIfNeeded();
    const id = await row.getAttribute('data-id');
    // where the reader sees the row, not the scroll number: sections off screen are drawn lazily at an estimated height
    const top = async () => (await page.locator(`#tbody tr.row[data-id="${id}"]`).boundingBox()).y;
    const y = await top();
    await row.locator('a[href*="/chains/"]').first().click();
    await page.waitForURL(`**/chains/${id}/`);
    await page.goBack();
    await expect(page.locator('#showall button')).toHaveAttribute('aria-expanded', 'true');
    expect(hash(page)).toContain('cat=needs_upgrade');
    await expect(page.locator('.fbtn[data-k="cat"][data-v="needs_upgrade"]')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => Math.abs((await top()) - y), { message: 'the row is back where the reader left it' }).toBeLessThan(60);
    await page.goForward();
    await page.waitForURL(`**/chains/${id}/`);
  });

  test('Back and forward between pages', async ({ page, u, secondLanguage }) => {
    test.skip(secondLanguage, 'no words here: one language is enough');
    await page.goto(u(''));
    await page.locator('a[href$="method/"]:visible').first().click();
    await page.waitForURL('**/method/');
    await page.goto(u('data/'));
    await page.goBack(); await page.waitForURL('**/method/');
    await page.goBack(); expect(pathOf(page)).toMatch(/blockchains\/(zh\/)?$/);
    await page.goForward(); await page.waitForURL('**/method/');
  });

  test('The language switch opens the same chain page', async ({ page, u, lang }) => {
    await page.goto(u('chains/algorand/'));
    const from = pathOf(page);
    await page.locator('#lang').click();
    await page.waitForURL((url) => url.pathname === other(lang, from));
    await expect(page.locator('html')).toHaveAttribute('lang', lang === 'zh' ? 'en' : 'zh-Hans');
  });

  test('The language switch keeps the table filters', async ({ page, u, lang }) => {
    await page.goto(u('#chains?cat=needs_upgrade&stage=1'));
    await expect(page.locator('.fbtn[data-k="stage"][data-v="1"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('#lang').click();
    await page.waitForURL((url) => url.pathname === other(lang, '/post-quantum-blockchains/' + u('')));
    expect(hash(page)).toContain('cat=needs_upgrade');
    expect(hash(page)).toContain('stage=1');
    await expect(page.locator('.fbtn[data-k="stage"][data-v="1"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('The language switch keeps the section on the method page', async ({ page, u, lang }) => {
    await page.goto(u('method/'));
    await page.locator('#lang').click();
    await page.waitForURL((url) => url.pathname.endsWith(lang === 'zh' ? '/post-quantum-blockchains/method/' : '/zh/method/'));
  });

  test('A link with filters opens the table filtered and sorted', async ({ page, u, secondLanguage }) => {
    test.skip(secondLanguage, 'no words here: one language is enough');
    await page.goto(u('#chains?cat=needs_upgrade&stage=1&sort=name'));
    await expect(page.locator('.fbtn[data-k="cat"][data-v="needs_upgrade"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.fbtn[data-k="stage"][data-v="1"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#sortdd [role=option][data-v="name"]')).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#chains')).toBeInViewport();
    const n = await page.locator('#tbody tr.row').count();
    expect(n).toBeGreaterThan(0);
  });

  test('A search with no match says so, says how else to search and offers a listing request', async ({ page, u, secondLanguage }) => {
    test.skip(secondLanguage, 'no words here: one language is enough');
    await page.goto(u('#chains?q=zzqqxx'));
    await expect(page.locator('#q')).toHaveValue('zzqqxx');
    const box = page.locator('#tbody .ei');
    await expect(box).toContainText('zzqqxx');
    await expect(box).toContainText('BTC');
    await expect(box.locator('a[href*="new-project"]')).toHaveCount(1);
  });

  test('A link with a search opens the table searched', async ({ page, u, secondLanguage }) => {
    test.skip(secondLanguage, 'no words here: one language is enough');
    await page.goto(u('#chains?q=falcon'));
    await expect(page.locator('#q')).toHaveValue('falcon');
    await expect(page.locator('#tbody tr.row[data-id="algorand"]')).toBeVisible();
  });

  for (const [label, path, id] of [
    ['home chains table', '#chains', 'chains'],
    ['milestone month chart', 'milestones/#fig-months', 'fig-months'],
    ['method NIST table', 'method/#nist', 'nist'],
    ['data page API section', 'data/#api', 'api'],
  ]) {
    test(`A link to a section opens there: ${label}`, async ({ page, u, secondLanguage }) => {
      test.skip(secondLanguage, 'no words here: one language is enough');
      await page.goto(u(path));
      await expect(page.locator(`[id="${id}"]`)).toBeInViewport();
    });
  }
});

test.describe('Compare', () => {
  // 12-16: a fifth chain is not dropped without a word; the page says four is the most
  test('Adding a fifth chain says that four is the limit and keeps the four', async ({ page, u, lang }) => {
    await page.goto(u('compare/?c=bitcoin,ethereum,solana,algorand'));
    await expect(page.locator('[data-rm]')).toHaveCount(4);
    await expect(page.locator('#cmp-full')).toBeHidden();
    await page.locator('#cmp-q').fill('Sui');
    await page.locator('#cmp-q').press('Enter');
    await expect(page.locator('#cmp-full')).toBeVisible();
    await expect(page.locator('#cmp-full')).toContainText(lang === 'zh' ? '最多同时对比 4 条链' : 'Four chains is the most');
    await expect(page.locator('[data-rm]')).toHaveCount(4);
    expect(new URL(page.url()).search).toBe('?c=bitcoin,ethereum,solana,algorand');
    // removing one makes room: the message goes with the redraw
    await page.locator('[data-rm]').first().click();
    await expect(page.locator('[data-rm]')).toHaveCount(3);
    await expect(page.locator('#cmp-full')).toBeHidden();
  });
});

test.describe('Fits the screen', () => {
  /* every page in the sitemap, plus the 404 page, in six parts (0.7.8: the designers' 726 pages made one loop outrun its
     timeout on WebKit): part i visits every sixth page from the i-th, so together the parts visit each page exactly once */
  const PARTS = 6;
  for (let part = 0; part < PARTS; part++) {
    test(`Every page fits a 375 px wide phone screen (part ${part + 1} of ${PARTS})`, async ({ page, request, lang, phone }) => {
      test.skip(!phone, 'phone runs only');
      test.setTimeout(240_000);
      await page.setViewportSize({ width: 375, height: 812 });
      const xml = await (await request.get('sitemap.xml')).text();
      const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname.replace('/post-quantum-blockchains/', ''))
        .filter((p) => (lang === 'zh') === p.startsWith('zh/'));
      expect(paths.length).toBeGreaterThan(60);
      const all = [...paths, 'no-such-page/'], mine = all.filter((_, i) => i % PARTS === part);
      expect(mine.length, 'this part has pages').toBeGreaterThan(0);
      const wide = [];
      for (const p of mine) {
        await page.goto(p);
        const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
        if (sw > cw) wide.push(`/${p}: ${sw} > ${cw}`);
      }
      expect(wide, 'pages wider than the screen').toEqual([]);
    });
  }

  /* the test machine's fonts can be wider than ours: every text 10% larger must still fit a 375 px phone */
  test('With every font 10% larger, the main pages still fit a 375 px wide phone screen', async ({ page, u, phone }) => {
    test.skip(!phone, 'phone runs only');
    await page.setViewportSize({ width: 375, height: 812 });
    const wide = [];
    for (const p of ['', 'chains/bitcoin/', 'chains/raqcoin/', 'chains/quantus/', 'chains/algorand/', 'x/', 'attention/', 'method/', 'data/']) {
      await page.goto(u(p));
      const [sw, cw] = await page.evaluate(() => {
        const els = [...document.querySelectorAll('body *')], px = els.map((e) => parseFloat(getComputedStyle(e).fontSize));
        els.forEach((e, i) => { e.style.fontSize = `${px[i] * 1.1}px`; });
        return [document.documentElement.scrollWidth, document.documentElement.clientWidth];
      });
      if (sw > cw) wide.push(`/${p}: ${sw} > ${cw}`);
    }
    expect(wide, 'pages wider than the screen with 10% larger text').toEqual([]);
  });

  /* a page can fit the screen while a row inside it is cut: a menu of section pills or a pair of toggle buttons that runs off
     the edge of its own box, or a site name ending in "…". At phone widths every link, button and menu must be whole and in
     view, or sit in a box the reader can see is scrollable (a visible scrollbar); a box that scrolls with its scrollbar
     hidden counts as cut, since a mouse cannot scroll it and nothing tells a reader it moves. The stat cards are the one
     carousel: the next card shows at the edge and dots mark the position */
  for (const width of [375, 400]) {
    test(`At ${width} px no link, button, menu or site name is cut off inside its box`, async ({ page, u, phone }) => {
      test.skip(!phone, 'phone runs only');
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height: 812 });
      const cut = [];
      for (const p of ['', '#filters', 'chains/bitcoin/', 'chains/quantus/', 'attention/', 'method/', 'data/', 'about/', 'x/', 'milestones/', 'official/', 'designers/',
        'edge-cases/', 'verify/', 'changes/', 'disclaimer/']) {
        await page.goto(u(p === '#filters' ? '' : p));
        if (p === '#filters') { await page.locator('#fopen').click(); await page.waitForTimeout(400); }
        const found = await page.evaluate(() => {
          const out = [], W = document.documentElement.clientWidth;
          const shown = (e) => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.getClientRects().length > 0 && !e.closest('[hidden], [inert], dialog:not([open]), details:not([open]) > :not(summary)'); };
          const name = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''} "${(e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 30)}"`;
          const hiddenBar = (e) => getComputedStyle(e).scrollbarWidth === 'none' && !e.matches('.kpis, .toc'); // both fade or cut at the edge, so a reader sees there is more
          // boxes that scroll sideways with no scrollbar: whatever does not fit is out of sight
          for (const e of document.querySelectorAll('body *')) {
            if (!shown(e) || !/(auto|scroll)/.test(getComputedStyle(e).overflowX)) continue;
            if (hiddenBar(e) && e.scrollWidth > e.clientWidth + 1) out.push(`${name(e)} scrolls ${e.scrollWidth - e.clientWidth} px with its scrollbar hidden`);
          }
          for (const e of document.querySelectorAll('header a, header button, nav a, nav button, nav select, a.btn, button, select, summary, [role="tab"], .brand .bn')) {
            if (!shown(e) || e.closest('.sr, .visually-hidden')) continue;
            const s = getComputedStyle(e), r = e.getBoundingClientRect();
            if (r.width < 2 || r.height < 2) continue;
            if (s.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1 && e.tagName !== 'SELECT') { out.push(`${name(e)} has its own text cut (${e.scrollWidth} > ${e.clientWidth})`); continue; }
            let a = e.parentElement, inside = true, inScroller = false;
            while (a && a !== document.body) {
              const as = getComputedStyle(a);
              if (as.overflowX !== 'visible') {
                const scroller = /(auto|scroll)/.test(as.overflowX) && !hiddenBar(a) || a.matches('.kpis, .toc');
                inScroller = scroller; // a row that scrolls with its scrollbar showing: an item past the screen edge is one swipe away
                if (!scroller) { const ar = a.getBoundingClientRect(); if (r.left < ar.left - 1 || r.right > ar.right + 1) { inside = false; out.push(`${name(e)} runs past the edge of ${name(a).split(' "')[0]}`); } }
                break;
              }
              a = a.parentElement;
            }
            if (inside && !inScroller && !e.closest('.kpis, .tscroll, .of-scroll, .twrap, .tbl, table') && (r.left < -1 || r.right > W + 1)) out.push(`${name(e)} is off the screen (${Math.round(r.left)} to ${Math.round(r.right)})`);
          }
          return out;
        });
        for (const f of found) cut.push(`/${p}: ${f}`);
      }
      expect(cut, 'cut off at a phone width').toEqual([]);
    });
  }

  for (const width of [1280, 1440]) {
    test(`At ${width} px every header link sits on one line, the site name is whole and a heading never splits a defined term`, async ({ page, u, phone }) => {
      test.skip(phone, 'desktop runs only');
      await page.setViewportSize({ width, height: 900 });
      await page.goto(u(''));
      const r = await page.evaluate(() => ({
        multi: [...document.querySelectorAll('header .ng-b, header .ng-a')].filter((e) => e.getClientRects().length > 1 || e.getBoundingClientRect().height > 48).map((e) => e.textContent.trim()),
        cut: (() => { const b = document.querySelector('.brand .bn'); return !!b && getComputedStyle(b).position !== 'absolute' && b.scrollWidth > b.clientWidth; })(), /* up to 440px the name is read by screen readers and the logo alone is drawn */
        split: [...document.querySelectorAll('h1 .term.nb, h2 .term.nb, h3 .term.nb')].filter((e) => e.getClientRects().length > 1).map((e) => e.textContent.trim()),
      }));
      expect(r.multi, 'header links on two lines').toEqual([]);
      expect(r.cut, 'site name cut off').toBe(false);
      expect(r.split, 'terms split across lines in a heading').toEqual([]);
    });
  }

  for (const path of ['', 'chains/bitcoin/', 'chains/raqcoin/', 'x/', 'method/', 'data/']) {
    test(`No sideways scrolling, everything opened: /${path}`, async ({ page, u }) => {
      await page.goto(u(path));
      await openEverything(page);
      const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      expect(sw, 'page width').toBeLessThanOrEqual(cw);
    });
  }
});

test.describe('One language per page', () => {
  for (const path of ['', 'chains/bitcoin/', 'chains/raqcoin/', 'x/', 'method/', 'data/']) {
    test(`Everything opened, still one language: /${path}`, async ({ page, u, lang }) => {
      await page.goto(u(path));
      await openEverything(page);
      if (lang === 'en') {
        const text = await visibleText(page);
        expect(text.match(/[㐀-鿿]+/g) || [], 'Chinese on an English page').toEqual([]);
      } else {
        // the page's own labels (names and quoted sources are checked by scripts/lang_purity.py at build time)
        const labels = await page.evaluate(() => [...document.querySelectorAll('button, summary, label, th, h1, h2, h3, [role=status], .count, .l')]
          .filter((e) => !e.closest('[lang]:not(html)') && e.getClientRects().length).map((e) => e.innerText));
        const english = labels.filter((t) => /\b(the|and|of|with|for|not|show|more|less|all|copy|open|close)\b/i.test(t));
        expect(english, 'English labels on a Chinese page').toEqual([]);
      }
    });
  }
});
