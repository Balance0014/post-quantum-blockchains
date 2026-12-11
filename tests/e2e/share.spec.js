// 12-03 batch (boss's own use), checked in both languages:
//  - Sharing follows the mainstream pattern: every main page and every chain page has one "Share this page" button by its
//    title; the menu offers X, Telegram, Reddit and LinkedIn first (each the platform's official share address carrying the
//    page's canonical URL), then the link with its Copy button, then citation and data as secondary rows. A chart's menu shares
//    the page URL plus the chart's #anchor.
//  - /changes/ is "Latest milestones" (最新进展): stage changes first, then every chain's timeline events of the last 90 days,
//    newest first, then the site's own corrections, folded.
//  - /designers/: the other submissions are grouped by round with the day NIST announced it, newest first.
//  - No "Updated" pill in the header and no data/method version label in the footer.
const { test, expect } = require('./helpers');
// 0.7.5: links shared to X and Telegram carry ?via=x / ?via=tg, so the landing page can count the visit back
// (requirement §5); the page then removes it from the address bar. Reddit and LinkedIn get the plain canonical URL.
const via = (u, k) => { const m = { x: 'x', telegram: 'tg' }[k]; if (!m) return u; const [a, h] = u.split('#'); return `${a}${a.includes('?') ? '&' : '?'}via=${m}${h !== undefined ? '#' + h : ''}`; };

const NETS = [['x', 'https://x.com/intent/tweet?'], ['telegram', 'https://t.me/share/url?'], ['reddit', 'https://www.reddit.com/submit?'], ['linkedin', 'https://www.linkedin.com/sharing/share-offsite/?']];
const MAIN = ['', 'x/', 'attention/', 'milestones/', 'official/', 'designers/', 'changes/', 'chains/bitcoin/'];

// the menu's rows in order: platform row, then the link row, then everything else
const rowOrder = (pop) => pop.evaluate((p) => [...p.children].map((r) => r.classList.contains('sp-net') ? 'net' : r.querySelector('[data-shu]') ? 'link' : 'other'));

test.describe('Share this page', () => {
  for (const p of MAIN) {
    test(`/${p}: one "Share this page" button by the title; platforms first, then the canonical link`, async ({ page, u, lang }) => {
      await page.goto(u(p));
      const canon = await page.locator('link[rel="canonical"]').getAttribute('href');
      // the home head (12-03) is question, coin search, answer, then Share, all in .hero; other pages put Share under the h1, or
      // under the lede where one follows the h1 (0.7.6, 专页 12-10: one placement rule; the sitemap test checks every page)
      const b = page.locator(p.startsWith('chains/') ? '.dhead .share-b' : p === '' ? '.hero > .pg-share .share-b' : 'h1 + .pg-share .share-b, h1 + :is(p.lede, p.vw-d, p[data-desc]) + .pg-share .share-b');
      await expect(b).toHaveCount(1);
      await expect(b).toHaveText(lang === 'zh' ? '分享这一页' : 'Share this page');
      await b.click();
      const pop = page.locator(`#${await b.getAttribute('aria-controls')}`);
      await expect(pop).toBeVisible();
      const order = await rowOrder(pop);
      expect(order.slice(0, 2)).toEqual(['net', 'link']);
      const nets = pop.locator('.sp-net a[data-net]');
      expect(await nets.evaluateAll((a) => a.map((x) => x.dataset.net))).toEqual(NETS.map((n) => n[0]));
      const og = await page.locator('meta[property="og:title"]').getAttribute('content');
      for (const [k, base] of NETS) {
        const href = await pop.locator(`a[data-net="${k}"]`).getAttribute('href');
        expect(href.startsWith(base), `${k} uses its official share address`).toBe(true);
        expect(new URL(href).searchParams.get('url'), `${k} carries the canonical URL`).toBe(via(canon, k));
        // a chain page adds the coin's $ code after its name (12-03, boss); every other page sends its title as it is
        const want = p.startsWith('chains/bitcoin') ? og.replace(lang === 'zh' ? '比特币' : 'Bitcoin', lang === 'zh' ? '比特币 $BTC ' : 'Bitcoin $BTC') : og;
        if (k !== 'linkedin') expect(new URL(href).searchParams.get(k === 'reddit' ? 'title' : 'text'), `${k} carries the page title`).toBe(want);
      }
      await expect(pop.locator('[data-shu]')).toHaveAttribute('data-shu', canon);
    });
  }

  test('A chart menu: platforms first, then the page URL with the chart anchor; citation and data below', async ({ page, u }) => {
    await page.goto(u(''));
    const fig = page.locator('figure.fig[id]').first();
    const id = await fig.getAttribute('id');
    const b = fig.locator('.share-b');
    const fold = fig.locator('.mf-b[aria-expanded="false"]'); if (await fold.count() && await fold.isVisible()) await fold.click();
    await b.click();
    const pop = page.locator(`#${await b.getAttribute('aria-controls')}`);
    const order = await rowOrder(pop);
    expect(order.slice(0, 2)).toEqual(['net', 'link']);
    const url = await pop.locator('[data-shu]').getAttribute('data-shu');
    expect(url).toMatch(new RegExp(`/post-quantum-blockchains/(zh/)?#${id}$`));
    expect(new URL(await pop.locator('a[data-net="x"]').getAttribute('href')).searchParams.get('url')).toBe(via(url, 'x'));
  });
});

test.describe('Latest milestones (/changes/)', () => {
  test('Stage changes first, then the last 90 days of timeline events newest first, then the site corrections folded', async ({ page, u, lang }) => {
    await page.goto(u('changes/'));
    await expect(page.locator('h1')).toHaveText(lang === 'zh' ? '最新进展' : 'Latest milestones');
    const rows = page.locator('.lp-tab tbody tr');
    expect(await rows.count()).toBeGreaterThan(0);
    const d = await rows.evaluateAll((r) => r.map((x) => x.dataset.d));
    expect(d, 'newest first').toEqual([...d].sort().reverse());
    const asof = new Date(d[0]); expect(Math.round((asof - new Date(d[d.length - 1])) / 864e5)).toBeLessThanOrEqual(90);
    // every row: date, chain link, type tag, one line of text, and its source
    for (const r of await rows.all()) { await expect(r.locator('.lp-c a')).toHaveCount(1); await expect(r.locator('.ttag')).toHaveCount(1); }
    const pos = await page.evaluate(() => ['.rel, .rel-none', '.lp-tab', 'details.cr-all'].map((s) => { const e = document.querySelector(s); return e ? [...document.querySelectorAll('*')].indexOf(e) : -1; }));
    expect(pos.every((x) => x >= 0)).toBe(true);
    expect(pos, 'stage changes, then events, then corrections').toEqual([...pos].sort((a, b) => a - b));
    await expect(page.locator('details.cr-all')).not.toHaveAttribute('open', '');
    await expect(page.locator('details.cr-all > summary')).toHaveText(lang === 'zh' ? /^本站更正（\d+\s处）$/ : /^Site corrections \(\d+\)$/);
    // the menus call it by the new name too
    const nav = await page.evaluate(() => [...document.querySelectorAll('a[href]')].filter((a) => /\/changes\/$/.test(a.href)).map((a) => a.textContent.trim()));
    expect(nav).toContain(lang === 'zh' ? '最新进展' : 'Latest milestones');
  });
});

test.describe('Signature designers: rounds by date', () => {
  test('Every other submission is grouped by round, each with its NIST date and source, newest first', async ({ page, u, lang }) => {
    await page.goto(u('designers/'));
    await expect(page.locator('#others')).toContainText(lang === 'zh' ? '新的在前' : 'newest first');
    const d = await page.locator('details.dz-g[data-d]').evaluateAll((g) => g.map((x) => x.dataset.d));
    expect(d.length).toBeGreaterThan(3);
    expect(d).toEqual([...d].sort().reverse());
    for (const g of await page.locator('details.dz-g[data-d]').all()) {
      await expect(g.locator('summary .dz-d')).toHaveText(/\d/);
      await expect(g.locator('.dz-gs a[href^="https://csrc.nist.gov/"]')).toHaveCount(1);
    }
  });

  test('The search box is one clean field: the wrapper draws no border or fill, the input does', async ({ page, u }) => {
    await page.goto(u('designers/'));
    const s = await page.evaluate(() => { const w = getComputedStyle(document.querySelector('.dzq .search')), i = getComputedStyle(document.querySelector('#dzq-i'));
      return { wb: w.borderTopWidth, wbg: w.backgroundColor, ib: i.borderTopWidth }; });
    expect(s.wb).toBe('0px');
    expect(s.wbg).toBe('rgba(0, 0, 0, 0)');
    expect(parseFloat(s.ib)).toBeGreaterThan(0);
  });
});

test.describe('No meta labels in the chrome', () => {
  for (const p of ['', 'chains/bitcoin/', 'method/']) {
    test(`/${p}: no "Updated" pill in the header, no version label in the footer`, async ({ page, u }) => {
      await page.goto(u(p));
      await expect(page.locator('#asof, .asof, .fver2')).toHaveCount(0);
      // the bar itself (the folded "More" lists keep their link to each version's archive)
      expect(await page.locator('footer.site .fbar').evaluate((b) => [...b.children].filter((x) => !x.matches('.fmore')).map((x) => x.textContent).join(' '))).not.toMatch(/v\d+\.\d+/);
    });
  }
  // 12-03 (boss): a chain page shares its own title with the coin's $ code after the name (X makes it a link), the same
  // sentence on every network; a code two chains share is left out
  test('A chain page shares its title with the coin\'s $ code; a shared code is left out', async ({ page, u, lang }) => {
    await page.goto(u('chains/raqcoin/'));
    const hrefs = await page.locator('a[data-net]').evaluateAll((as) => as.filter((a) => a.dataset.net !== 'linkedin').map((a) => a.href));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const h of hrefs) {
      const q = new URL(h).searchParams, t = q.get('text') || q.get('title');
      expect(t).toContain(lang === 'zh' ? ' $RAQ ' : 'Raqcoin $RAQ ');
      expect(t, 'X links a $ code only after a space').toMatch(/(^|\s)\$RAQ\b/);
    }
    await page.goto(u('chains/qtcchain/'));
    const t2 = await page.locator('a[data-net="x"]').first().getAttribute('data-t');
    expect(t2).not.toContain('$');
  });
});

// 专页 12-10: every page in the sitemap has "Share this page", except the pages listed here, each with its reason
const NO_SHARE = {
  'make/': 'the image maker: what it makes is shared as the image and its ready text, which carry their own links',
  'fix/': 'the correction form: a form to fill in, not a page to pass on',
};
test('Every page in the sitemap has "Share this page" after its title and lede, in one button style, except the maker and the correction form (专页 12-10)', async ({ page, request, lang, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || isMobile, 'one pass per language: the menu is the same markup on every engine and size, tested there by the other share tests');
  test.setTimeout(240000);
  const xml = await (await request.get('sitemap.xml')).text();
  const paths = [...xml.matchAll(/<loc>[^<]*?\/post-quantum-blockchains\/([^<]*)<\/loc>/g)].map((m) => m[1])
    .filter((p) => (lang === 'zh') === p.startsWith('zh/') || (lang === 'zh' && p === 'zh/'));
  expect(paths.length).toBeGreaterThan(100);
  paths.push(`${lang === 'zh' ? 'zh/' : ''}view/?c=btc,eth,sol`); // a picked overview is not in the sitemap; its buttons were the ones that differed
  const missing = [];
  for (const p of paths) {
    if (p.replace(/^zh\//, '') in NO_SHARE) continue;
    await page.goto(p);
    if (!(await page.locator('.share-b[aria-controls]').count())) { missing.push(`${p}: no "Share this page"`); continue; }
    // 0.7.6 (专页 12-10): one placement rule (after the title, and after the lede where one follows it; before the first
    // section heading) and one button style (the buttons beside it have its height, corners and type size)
    const bad = await page.evaluate(() => {
      const b = document.querySelector('#app .share-b[aria-controls]'), sh = b.closest('.pg-share') || b.closest('.share');
      const h1 = document.querySelector('#app h1'), out = [], r = (e) => e.getBoundingClientRect();
      if (!h1) return ['no h1'];
      const nx = h1.nextElementSibling, lede = document.querySelector('#app .hero-lede') || (nx && nx.matches('p.lede, p.vw-d, p[data-desc]') ? nx : null);
      if (r(sh).top < r(h1).bottom - 1) out.push('share above the end of the title');
      if (lede && r(sh).top < r(lede).bottom - 1) out.push('share above the end of the lede');
      const h2 = document.querySelector('#app h2');
      if (h2 && (h2.compareDocumentPosition(sh) & Node.DOCUMENT_POSITION_FOLLOWING)) out.push('share after the first section heading');
      const bs = [...sh.querySelectorAll('.share-b, .mk-b')].filter((e) => e.closest('.pg-share, .share') && !e.closest('[role="menu"], .pop')).map((e) => { const c = getComputedStyle(e); return `${Math.round(r(e).height)}px/${c.borderTopLeftRadius}/${c.fontSize}`; });
      if (new Set(bs).size > 1) out.push(`buttons differ: ${bs.join(' vs ')}`);
      return out;
    });
    if (bad.length) missing.push(`${p}: ${bad.join('; ')}`);
  }
  expect(missing).toEqual([]);
});

// 0.7.6 (专页 12-10): every chart on the home and milestones pages offers itself as an image, PNG and SVG: the archived
// original of the current data version, in the page's language, with our credit and its chart ID printed on it
for (const p of ['', 'milestones/']) {
  test(`Every chart on ${p || 'the home page'} downloads as PNG and SVG in the page's language, and its data as CSV`, async ({ page, u, request, lang }) => {
    await page.goto(u(p));
    const figs = await page.locator('figure.fig').evaluateAll((fs) => fs.map((f) => ({ id: f.id, links: [...f.querySelectorAll('.sp-dl a[download]')].map((a) => a.href) })));
    expect(figs.length).toBeGreaterThanOrEqual(3);
    for (const f of figs) {
      // fig-stages (C01) draws which chains are in the top: after the daily ranks move a coin in or out, its archived
      // image no longer matches and the build leaves its PNG and SVG out until the next data version (scripts/archive.py).
      const exts = f.links.map((h) => h.split('.').pop());
      if (f.id === 'fig-stages' && exts.length === 1) expect(exts, `${f.id}: CSV while its image waits for the next version`).toEqual(['csv']);
      else expect(exts, `${f.id}: PNG, SVG, then CSV`).toEqual(['png', 'svg', 'csv']);
      for (const h of f.links) {
        const r = await request.get(h); expect(r.ok(), h).toBe(true);
        const body = await r.body();
        if (h.endsWith('.csv')) { expect(body.toString().split('\n')[0].split(',').length, `${h} has a header line`).toBeGreaterThan(1); continue; }
        expect(h.includes('-zh.'), `${f.id}: the page's language`).toBe(lang === 'zh');
        expect(body.length, h).toBeGreaterThan(2000);
        if (h.endsWith('.png')) expect(body.subarray(1, 4).toString(), h).toBe('PNG');
        else {
          const ok = await page.evaluate((t) => { const d = new DOMParser().parseFromString(t, 'image/svg+xml'); return !d.querySelector('parsererror') && d.documentElement.nodeName === 'svg'; }, body.toString());
          expect(ok, `${h} parses as SVG`).toBe(true);
        }
      }
    }
  });
}
