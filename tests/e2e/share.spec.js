// 12-03 batch (boss's own use), checked in both languages:
//  - Sharing follows the mainstream pattern: every main page and every chain page has one "Share this page" button by its
//    title; the menu offers X, Telegram, Reddit and LinkedIn first (each the platform's official share address carrying the
//    page's canonical URL), then the link with its Copy button, then citation and data as secondary rows. A chart's menu shares
//    the page URL plus the chart's #anchor.
//  - What a share says (12-16 design): the conclusion with its number, then a short line that leads to the page, then the
//    link, in the page's language, in plain words, within 280 as X counts. The same facts as the page's link-preview card.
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

// the rules every share text keeps (12-16), counted here on their own, not with the site's counter (say.js)
const JARGON = /\bstages? ?\d|opt[- ]?in\b|mainnet default|\bsafe|\bsecur|阶段|主网可选|主网默认|原生抗量子|安全/i;
const xlen = (t) => [...t].reduce((n, ch) => n + (/[\u0000-\u10ff\u2000-\u200d\u2010-\u201f\u2032-\u2037]/.test(ch) ? 1 : 2), 0);
const sayFaults = (t, zh) => [
  !/^.{12,}[.。?？]$/.test(t.split('\n')[0]) && 'the first line is not a whole sentence',
  !/\n\n.+[:：]$/.test(t) && 'no line that leads to the link',
  xlen(t) + 1 + 23 > 280 && `${xlen(t) + 24} characters`,
  JARGON.test(t) && 'site wording',
  /[「」『』【】→#…]|——|\$[A-Z]|https?:/.test(t) && 'punctuation, a cashtag or a link in the text',
  zh !== /[一-鿿]/.test(t) && 'not in the page\'s language',
].filter(Boolean).map((m) => `${m}: ${t}`);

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
      const say = await pop.locator('[data-shu]').getAttribute('data-t');
      expect(sayFaults(say, lang === 'zh')).toEqual([]);
      for (const [k, base] of NETS) {
        const href = await pop.locator(`a[data-net="${k}"]`).getAttribute('href');
        expect(href.startsWith(base), `${k} uses its official share address`).toBe(true);
        expect(new URL(href).searchParams.get('url'), `${k} carries the canonical URL`).toBe(via(canon, k));
        // X and Telegram take the whole text, Reddit its first line as the post's title; LinkedIn's address takes only a link
        if (k !== 'linkedin') expect(new URL(href).searchParams.get(k === 'reddit' ? 'title' : 'text'), `${k} carries the share text`).toBe(k === 'reddit' ? say.split('\n')[0] : say);
      }
      await expect(pop.locator('[data-shu]')).toHaveAttribute('data-shu', canon);
    });
  }

  test('Copy gives the text and the link; LinkedIn, whose address takes no text, copies it and says to paste it (12-16)', async ({ page, u, lang, browserName, context }) => {
    test.skip(browserName !== 'chromium', 'the clipboard can be read back in Chromium only');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(u('chains/sui/'));
    await page.locator('.dhead .share-b').click();
    const b = page.locator('.dhead .share-pop [data-shu]'), say = await b.getAttribute('data-t'), url = await b.getAttribute('data-shu');
    await b.click();
    const got = await page.evaluate(() => navigator.clipboard.readText());
    expect(got.startsWith(say) && got.endsWith(url), got).toBe(true);
    await page.evaluate(() => { navigator.clipboard.writeText(''); const a = document.querySelector('.dhead a[data-net="linkedin"]'); a.addEventListener('click', (e) => e.preventDefault()); });
    await page.locator('.dhead a[data-net="linkedin"]').click();
    await expect(page.locator('#pop')).toHaveText(lang === 'zh' ? /粘贴/ : /paste/);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(got);
  });

  // 12-16: in Chinese the embedded card's credit line copied as "</a>; · <a ..." (a nowrap span began inside the escaped ">"). The code
  // a reader copies is the same in both languages apart from its words.
  test('The embed code has no stray ";" after a link, in either language', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    const code = await page.evaluate(() => [...document.querySelectorAll('#d-embed pre, .share-pop pre')].map((e) => e.textContent).join('\n'));
    expect(code).toContain('color:#5b5873');
    expect(code).not.toMatch(/<\/a>;|<\/a>\u00a0;|;\s·\s*<a /);
    expect(code).toMatch(/<\/a> ·\s*<a href="https:\/\/github\.com\/Balance0014/);
  });

  // 12-16: the box under "Text and link" showed the link alone while Copy put the text and the link on the clipboard. It shows exactly
  // what is copied, on a chain page, a chart and a designer; and the chart menu's small print is the source and the date, one line.
  test('The "Text and link" box shows exactly what Copy copies', async ({ page, u }) => {
    for (const [path, scope] of [['chains/sui/', '.dhead'], ['', '#fig-years'], ['designers/jintai-ding/', '.pg-share']]) {
      await page.goto(u(path));
      const fold = page.locator(`${scope} .mf-b[aria-expanded="false"]`); if (await fold.count() && await fold.first().isVisible()) await fold.first().click();
      await page.locator(`${scope} .share-b`).first().click();
      const copy = page.locator(`${scope} .share-pop:not([hidden]) [data-shu]`), say = await copy.getAttribute('data-t'), url = await copy.getAttribute('data-shu');
      const shown = (await page.locator(`${scope} .share-pop:not([hidden]) .sp-l pre`).innerText()).replace(/\n+$/, '');
      const want = /\s$/.test(say) || (/[\u4e00-\u9fff]/.test(say) && /[：。]$/.test(say)) ? say + url : `${say} ${url}`;
      expect(shown.replace(/\s+/g, ' '), path).toBe(want.replace(/\s+/g, ' '));
      expect(shown, `${path}: the text is on the page, not the link alone`).not.toBe(url);
    }
    await page.goto(u(''));
    const fold = page.locator('#fig-years .mf-b[aria-expanded="false"]'); if (await fold.count() && await fold.first().isVisible()) await fold.first().click();
    await page.locator('#fig-years .share-b').click();
    const small = await page.locator('#fig-years .share-pop .sp-src').innerText();
    expect(small, 'one short line: the source and the date').not.toMatch(/\n/);
    expect(small.length, small).toBeLessThan(100);
  });

  test('Every chart says its own conclusion (12-16)', async ({ page, u, lang }) => {
    const seen = new Set(), bad = [];
    for (const p of ['', 'milestones/']) {
      await page.goto(u(p));
      for (const [id, t] of await page.locator('figure.fig[id] .share-pop').evaluateAll((ps) => ps.map((x) => [x.closest('figure').id, x.querySelector('[data-shu]').dataset.t]))) {
        bad.push(...sayFaults(t, lang === 'zh').map((f) => `${id}: ${f}`));
        if (seen.has(t)) bad.push(`${id}: the same text as another chart`); seen.add(t);
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(5);
    expect(bad).toEqual([]);
  });

  test('The milestones chart shares the same number its own scope line states, in both languages (12-16)', async ({ page, u, lang }) => {
    await page.goto(u('milestones/'));
    const f = page.locator('figure#fig-since');
    const t = await f.locator('.share-pop [data-shu]').first().evaluate((x) => x.dataset.t);
    const scope = (await f.evaluate((x) => x.textContent)).match(lang === 'zh' ? /阶段\s*4、5\s*的\s*(\d+)\s*条/ : /the (\d+) chains at stage 4 or 5/);
    expect(scope, 'the scope line').not.toBeNull();
    expect(t.match(/\d+/)[0], t).toBe(scope[1]);
  });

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
    // (a row that stands for several chains, e.g. one joint letter, says how many and links each of them under its text)
    for (const r of await rows.all()) {
      const names = r.locator('.lp-names a');
      if (await names.count()) await expect(r.locator('.lp-c')).toHaveText(new RegExp(`^${await names.count()}\\s?(chains|条链)$`));
      else await expect(r.locator('.lp-c a')).toHaveCount(1);
      await expect(r.locator('.ttag')).toHaveCount(1);
    }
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
  // 12-16: the share text names the chain and what its holders can do today; a limit the data records stays in the sentence
  test('A chain page shares what its holders can do today, with the limit the data records', async ({ page, u, lang }) => {
    const zh = lang === 'zh';
    for (const [id, want] of [['raqcoin', zh ? /^Raqcoin .*抗量子签名/ : /^Raqcoin .*quantum-resistant/]]) {
      await page.goto(u(`chains/${id}/`));
      for (const h of await page.locator('a[data-net]').evaluateAll((as) => as.filter((a) => a.dataset.net !== 'linkedin').map((a) => a.href))) {
        const q = new URL(h).searchParams, t = q.get('text') || q.get('title');
        expect(t).toMatch(want);
        expect(t, 'no $ code: the first line is a plain sentence').not.toContain('$');
      }
    }
    /* every chain whose signatures have no official wallet or tool: the first line says so */
    await page.goto(u('make/'));
    const half = await page.evaluate(() => D.chains.filter((c) => c.card.u === 'nowallet' || c.card.u === 'notool').map((c) => c.id));
    for (const id of half) {
      await page.goto(u(`chains/${id}/`));
      const t = await page.locator('.dhead [data-shu]').getAttribute('data-t');
      expect(t.split('\n')[0], id).toMatch(zh ? /但.*官方/ : /\bbut\b.*official/);
    }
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
  const missing = [], said = new Map();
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
    /* what the button sends (12-16): the page's own conclusion, and no two pages the same */
    const say = await page.locator('#app [data-shu]').first().getAttribute('data-t');
    bad.push(...sayFaults(say, lang === 'zh'));
    if (said.has(say)) bad.push(`the same share text as ${said.get(say)}: ${say}`); said.set(say, p);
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
