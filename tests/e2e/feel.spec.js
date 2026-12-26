// 0.7.14 (Batch A, items A1 A5 A6 A7): the classes the redesign pass removed stay removed. Each check is written for the whole class, on the
// page types that carry it, in both languages, on desktop and phone: it fails on any member, not on one named element.
const { test, expect } = require('./helpers');

const PAGES = ['', 'chains/bitcoin/', 'changes/', 'view/', 'compare/', 'method/', 'milestones/', 'official/', 'x/', 'attention/'];

test.describe('Feel: one class, one check', () => {
  // 0.7.33: the header search was on every page but the home page, where it came in on scrolling: from the home page to any other, every item beside it moved
  test('A1: the header is the same on every page: the same items on the same spots, the home page included', async ({ page, u, phone }) => {
    const look = () => page.evaluate(() => [...document.querySelectorAll('.top a, .top button')].filter((e) => e.getClientRects().length && !e.closest('.ng-pop, .menu-pop')).map((e) => { const r = e.getBoundingClientRect(); return [e.id || e.className.split(' ')[0] + ':' + e.textContent.trim(), Math.round(r.left), Math.round(r.right)]; }));
    await page.goto(u('')); await page.evaluate(() => document.fonts.ready);
    let home = await look();
    if (phone) { expect(home.map((x) => x[0]), 'a phone’s home page has its own box').not.toContain('hd-check'); await page.evaluate(() => scrollTo({ top: 700, behavior: 'instant' })); await expect(page.locator('#hd-check')).toBeVisible(); const all = await look(); expect(all.filter((x) => x[0] !== 'hd-check'), 'nothing moves when the search comes in').toEqual(home); home = all; }
    expect(home.map((x) => x[0])).toContain('hd-check');
    for (const p of ['compare/', 'chains/bitcoin/', 'changes/', 'method/', 'quantum-resistant-blockchains/']) {
      await page.goto(u(p)); await page.evaluate(() => document.fonts.ready);
      const at = await look();
      expect(at.map((x) => x[0]), `/${p}: the same items`).toEqual(home.map((x) => x[0]));
      at.forEach((x, i) => { expect(Math.abs(x[1] - home[i][1]), `/${p}: ${x[0]} moved`).toBeLessThanOrEqual(1); expect(Math.abs(x[2] - home[i][2]), `/${p}: ${x[0]} is another width`).toBeLessThanOrEqual(1); });
    }
    await page.goto(u('no-such-page/'));
    await expect(page.locator('#nf-check, #hd-check')).toHaveCount(0); // the 404 page is itself a search
  });

  test('A1: one name per page: the menu entry, the heading and the title of /changes/ share one word', async ({ page, u, lang }) => {
    await page.goto(u('changes/'));
    const word = lang === 'zh' ? '动态' : 'Updates';
    await expect(page.locator('h1')).toHaveText(word);
    await expect(page).toHaveTitle(new RegExp(word));
    const nav = await page.locator('#nav a[href$="/changes/"], #mnav a[href$="/changes/"]').allTextContents();
    expect(nav.map((x) => x.trim())).toContain(word);
  });

  test('A1: version archive pages are noindex and out of the sitemap', async ({ page, u, request }) => {
    const sm = await (await request.get('sitemap.xml')).text();
    expect(sm).not.toMatch(/\/v\/\d/);
    const html = await (await request.get('v/0.7/')).text();
    expect(html).toMatch(/name="robots" content="noindex/);
  });

  test('A5: a defined term inside a table is not a tab stop', async ({ page, u }) => {
    for (const p of ['', 'compare/', 'method/', 'changes/']) {
      await page.goto(u(p));
      await expect(page.locator('table .term[tabindex="0"]'), p).toHaveCount(0);
    }
  });

  test('A5: every disclosure shows a chevron', async ({ page, u }) => {
    for (const p of PAGES) {
      await page.goto(u(p));
      const bad = await page.evaluate(() => [...document.querySelectorAll('summary')].filter((s) => s.offsetParent && !s.querySelector('svg,.chev')
        && getComputedStyle(s, '::after').content === 'none' && getComputedStyle(s, '::before').content === 'none').map((s) => s.textContent.trim().slice(0, 30)));
      expect(bad, p).toEqual([]);
    }
  });

  test('A6: no key cell is cut without its full text in reach, and no title attribute holds a date', async ({ page, u }) => {
    for (const p of PAGES) {
      await page.goto(u(p));
      const cut = await page.evaluate(() => [...document.querySelectorAll('#tbody .c-latest .x, #tbody .c-algo .a, .upd-t, .upd-ck')]
        .filter((e) => e.offsetParent && !(e.closest('.upd') && getComputedStyle(e).overflow === 'visible') // 0.7.31: a card of the stream grows with its text, nothing in it is clipped
          && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)
          && !(e.title && e.title.length >= e.textContent.trim().length)) // a teaser line that is cut carries its full text, and its row or link opens the page that holds it
        .map((e) => e.textContent.trim().slice(0, 40)));
      expect(cut, `${p}: cut cells`).toEqual([]);
      const titles = await page.evaluate(() => [...document.querySelectorAll('[title]:not(.latest .x):not(.algo .a):not(a.arc)')].map((e) => e.getAttribute('title'))
        .filter((t) => !/^[^\s]+\/[^\s]*$/.test(t.trim())) // 12-22: a bare address (a source link's full address in its hover) may hold a date in its path (0.7.28: a GitHub proposal file named 2026-12-16-...); the hover that says a date in words still fails
        .filter((t) => /\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)|\d{4}-\d\d-\d\d|\d{4}年|\d+月\d+日/.test(t)));
      expect(titles, `${p}: a date only in a hover`).toEqual([]);
    }
  });

  test('A7: every press has feedback and hover is for devices that hover (the style sheet)', async ({ request }) => {
    const css = await (await request.get('assets/style.css')).text();
    // every :hover rule sits inside @media (hover:hover)
    let rest = css, at;
    while ((at = rest.indexOf('@media (hover:hover){')) >= 0) {
      let i = at + '@media (hover:hover){'.length, d = 1;
      while (d && i < rest.length) { if (rest[i] === '{') d++; else if (rest[i] === '}') d--; i++; }
      rest = rest.slice(0, at) + rest.slice(i);
    }
    expect(rest.includes(':hover'), 'a :hover rule outside @media (hover:hover) sticks after a tap').toBe(false);
    for (const sel of ['a[href]:active', 'button:not(:disabled):active', 'summary:active', '[role=button]:active', '[role=tab]:active']) {
      expect(css.includes(sel), `${sel} has a rule`).toBe(true);
    }
  });

  test('A7: on a phone every link and button outside running text has a 44 px hit area', async ({ page, u, phone }) => {
    test.skip(!phone, 'phone only');
    for (const p of ['', 'view/', 'method/', 'about/', 'x/', 'changes/', 'chains/bitcoin/']) {
      await page.goto(u(p));
      await page.evaluate(() => document.querySelectorAll('main details').forEach((d) => { d.open = true; })); // a link in a closed fold cannot be brought on screen, so nothing could be measured there: every fold is opened first
      const small = await page.evaluate(() => [...document.querySelectorAll('a[href],button,summary')].filter((e) => {
        if (!e.offsetParent) return false;
        const b = e.getBoundingClientRect();
        if (b.width === 0 || b.height >= 40) return false;
        if (e.matches('.pt, .of-n, .news-p')) return false; // .news-p: the news card's Pause button is off the screen on a phone until the keyboard reaches it (updates.spec.js)
        // // marks on a dense chart: neighbours overlap by design, the table beside it holds the same rows
        const prose = e.closest('p,h1,h2,h3');
        if (e.tagName === 'A' && prose && prose.textContent.length > e.textContent.length * 2.2) return false;
        e.scrollIntoView({ block: 'center' });
        const b2 = e.getBoundingClientRect(), x = b2.left + b2.width / 2, y = b2.top + b2.height / 2;
        let top = false, bot = false;
        for (const dy of [-20, 20]) { const yy = y + dy; if (yy < 0 || yy > innerHeight) continue; const h = document.elementFromPoint(x, yy); if (h && (h === e || e.contains(h))) { if (dy < 0) top = true; else bot = true; } }
        return !(top && bot);
      }).map((e) => `${e.tagName}.${e.className} "${e.textContent.trim().slice(0, 24)}"`));
      expect(small, `${p}: hit area under 44 px`).toEqual([]);
    }
  });

  test('A7: every keyboard stop on the image maker and the comparer shows a focus ring', async ({ page, u, phone }) => {
    test.skip(phone, 'keyboard');
    for (const p of ['make/', 'compare/', '']) {
      await page.goto(u(p));
      const lost = [];
      for (let i = 0; i < 45; i++) {
        await page.keyboard.press('Tab');
        const r = await page.evaluate(() => {
          const e = document.activeElement;
          if (!e || e === document.body) return null;
          const c = getComputedStyle(e), par = e.closest('.search, label, .seg, .chip, .mkc') && getComputedStyle(e.closest('.search, label, .seg, .chip, .mkc'));
          const ring = (s) => s && ((s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none'));
          return ring(c) || ring(par) ? null : `${e.tagName}.${e.className} "${(e.textContent || e.value || '').trim().slice(0, 20)}"`;
        });
        if (r) lost.push(r);
      }
      expect(lost, `${p}: Tab stops with no ring`).toEqual([]);
    }
  });
});
