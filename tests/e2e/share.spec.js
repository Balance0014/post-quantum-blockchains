// 12-03 batch (boss's own use), checked in both languages:
//  - Sharing follows the mainstream pattern: every main page and every chain page has one "Share" button by its
//    title (0.7.13: one button and one panel, never a "Make an image" button beside it); the panel shows the image that goes
//    out, then X, Telegram, Reddit and LinkedIn (each the platform's official share address carrying the page's canonical URL),
//    then Copy link, Save image and Change style, then the ready-made text, citation and data as small rows below. A chart's
//    panel shares the page URL plus the chart's #anchor.
//  - What a share says (12-16 design): the conclusion with its number, then a short line that leads to the page, then the
//    link, in the page's language, in plain words, within 280 as X counts. The same facts as the page's link-preview card.
//  - /changes/ is "Updates" (动态): stage changes first, then every chain's timeline events of the last 90 days,
//    newest first, then the site's own corrections, folded.
//  - /designers/: the other submissions are grouped by round with the day NIST announced it, newest first.
//  - No "Updated" pill in the header and no data/method version label in the footer.
const { test, expect } = require('./helpers');
// 0.7.15: every platform gets the plain canonical address (0.7.5 to 0.7.14 added ?via=x / ?via=tg for X and Telegram; X shows no preview the
// first time it sees an address, and the marker made every page a second, never-seen address). An old link with ?via= still works (make.spec.js).

const NETS = [['x', 'https://x.com/intent/post?'], ['telegram', 'https://t.me/share/url?'], ['reddit', 'https://www.reddit.com/submit?'], ['linkedin', 'https://www.linkedin.com/sharing/share-offsite/?']];
const MAIN = ['', 'x/', 'attention/', 'milestones/', 'official/', 'designers/', 'changes/', 'chains/bitcoin/'];

// the rules every share text keeps (12-16), counted here on their own, not with the site's counter (say.js)
const JARGON = /\bstages? ?\d|\bsafe|\bsecur|阶段|原生抗量子|安全/i;
const xlen = (t) => [...t].reduce((n, ch) => n + (/[\u0000-\u10ff\u2000-\u200d\u2010-\u201f\u2032-\u2037]/.test(ch) ? 1 : 2), 0);
const sayFaults = (t, zh) => [
  !/^.{12,}[.。?？]$/.test(t.split('\n')[0]) && 'the first line is not a whole sentence',
  // 0.7.16 (分享配文标准): the closing line is the reason to click followed by the pointing finger the link comes after; the older kinds of text end with a line of colon
  !/\n\n.+[:：]$|\n\n.+\n👉$/.test(t) && 'no line that leads to the link',
  xlen(t) + 1 + 23 > 280 && `${xlen(t) + 24} characters`,
  JARGON.test(t) && 'site wording',
  /[「」『』【】→#…]|——|\$|https?:/.test(t.replace(/\$[A-Z]{1,6}\b/g, '')) && 'punctuation, a stray $ or a link in the text',
  zh !== /[一-鿿]/.test(t) && 'not in the page\'s language',
].filter(Boolean).map((m) => `${m}: ${t}`);

// the panel's rows in order: the image, the platform row, the action row (copy link, save image, change style), then everything else
// (the title row of the phone sheet and the one-line note for browsers that cannot download are not rows of their own)
const rowOrder = (pop) => pop.evaluate((p) => [...p.children].filter((r) => !r.matches('.sp-top, .sp-hold')).map((r) => r.classList.contains('sp-img') ? 'img' : r.classList.contains('sp-net') ? 'net' : r.classList.contains('sp-act') ? 'act' : 'other'));

test.describe('Share', () => {
  for (const p of MAIN) {
    test(`/${p}: one "Share" button by the title; the image, then the platforms, then the canonical link`, async ({ page, u, lang }) => {
      await page.goto(u(p));
      const canon = await page.locator('link[rel="canonical"]').getAttribute('href');
      // the home head (12-03) is question, coin search, answer, then Share, all in .hero; other pages put Share under the lede, or
      // after the first block where no lede follows the h1 (专页 12-10, 0.7.30: one placement rule; the test of every page checks it)
      const b = page.locator(p.startsWith('chains/') ? '.dhead .share-b' : p === '' ? '.hero > .pg-share .share-b' : '#app .pg-share .share-b[aria-controls="sh-page"]');
      await expect(b).toHaveCount(1);
      await expect(b).toHaveText(lang === 'zh' ? '分享' : 'Share');
      // 0.7.24: no hint written for technical readers in the panel
      await b.click();
      const pop = page.locator(`#${await b.getAttribute('aria-controls')}`);
      await expect(pop).toBeVisible();
      const order = await rowOrder(pop);
      expect(order.slice(0, 3)).toEqual(['img', 'net', 'act']);
      const nets = pop.locator('.sp-net a[data-net]');
      expect(await nets.evaluateAll((a) => a.map((x) => x.dataset.net))).toEqual(NETS.map((n) => n[0]));
      const say = await pop.locator('[data-shu]').getAttribute('data-t');
      expect(sayFaults(say, lang === 'zh')).toEqual([]);
      for (const [k, base] of NETS) {
        const href = await pop.locator(`a[data-net="${k}"]`).getAttribute('href');
        expect(href.startsWith(base), `${k} uses its official share address`).toBe(true);
        expect(new URL(href).searchParams.get('url'), `${k} carries the canonical URL`).toBe(canon);
        // X and Telegram take the whole text, Reddit its first line as the post's title; LinkedIn's address takes only a link
        if (k !== 'linkedin') expect(new URL(href).searchParams.get(k === 'reddit' ? 'title' : 'text'), `${k} carries the share text`).toBe(k === 'reddit' ? say.split('\n')[0] : say);
        // the address is in the url value once and never inside the text (X prints a text's address twice otherwise)
        for (const v of ['text', 'title']) { const t = new URL(href).searchParams.get(v); if (t !== null) expect(t, `${k}: no address in ${v}`).not.toMatch(/https?:|balance0014\.github\.io/); }
        expect((decodeURIComponent(href).match(/balance0014\.github\.io/g) || []).length, `${k}: the address appears once`).toBe(1);
      }
      await expect(pop.locator('[data-shu]')).toHaveAttribute('data-shu', canon);
      await expect(pop.locator('[data-cpl]')).toBeVisible();
    });
  }

  test('Copy gives the text and the link; LinkedIn, whose address takes no text, copies it and says to paste it (12-16)', async ({ page, u, lang, browserName, context }) => {
    test.skip(browserName !== 'chromium', 'the clipboard can be read back in Chromium only');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(u('chains/sui/'));
    await page.locator('.dhead .share-b').click();
    await page.locator('.dhead .share-pop .sp-txt > summary').click(); // the ready-made text is a small row below the buttons
    const b = page.locator('.dhead .share-pop [data-shu]'), say = await b.getAttribute('data-t'), url = await b.getAttribute('data-shu');
    await b.click();
    const got = await page.evaluate(() => navigator.clipboard.readText());
    expect(got.startsWith(say) && got.endsWith(url), got).toBe(true);
    await page.evaluate(() => { navigator.clipboard.writeText(''); const a = document.querySelector('.dhead a[data-net="linkedin"]'); a.addEventListener('click', (e) => e.preventDefault()); });
    await page.locator('.dhead a[data-net="linkedin"]').click();
    await expect(page.locator('#pop')).toHaveText(lang === 'zh' ? /粘贴/ : /paste/);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(got);
    // "Copy link" puts the link alone on the clipboard
    await page.locator('.dhead [data-cpl]').click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  });

  // the text and the link are joined by one rule: nothing added after a line break (or after a Chinese colon or full stop), a space after anything else
  test('Text and link join: a space after a plain ending, none after a line break or a Chinese colon', async ({ page, u, lang }) => {
    await page.goto(u(''));
    const j = await page.evaluate(() => [sayLink('Why it matters:', 'https://e.org/a/'), sayLink('Why it matters:\n', 'https://e.org/a/'), sayLink('为什么重要：', 'https://e.org/a/'), sayLink('为什么重要', 'https://e.org/a/')]);
    expect(j[0]).toBe('Why it matters: https://e.org/a/');
    expect(j[1]).toBe('Why it matters:\nhttps://e.org/a/');
    expect(j[2]).toBe(lang === 'zh' ? '为什么重要：https://e.org/a/' : '为什么重要： https://e.org/a/');
    expect(j[3]).toBe('为什么重要 https://e.org/a/');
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
      await page.locator(`${scope} .share-pop:not([hidden]) .sp-txt > summary`).click();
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
    const scope = (await f.locator('.goal-sum').textContent()).match(lang === 'zh' ? /(\d+)\s*条主网支持抗量子签名/ : /(\d+) offer post-quantum signatures on mainnet/);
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
    expect(order.slice(0, 3)).toEqual(['img', 'net', 'act']);
    const url = await pop.locator('[data-shu]').getAttribute('data-shu');
    // 0.7.26: the three home charts share an address of their own, whose preview image is that chart; other charts keep the page anchor
    const own = { 'fig-stages': 'stages', 'fig-years': 'years', 'fig-algo': 'algorithms' }[id];
    expect(url).toMatch(own ? new RegExp(`/post-quantum-blockchains/(zh/)?charts/${own}/$`) : new RegExp(`/post-quantum-blockchains/(zh/)?#${id}$`));
    expect(new URL(await pop.locator('a[data-net="x"]').getAttribute('href')).searchParams.get('url')).toBe(url);
  });
});

test.describe('Updates (/changes/)', () => {
  test('The stream of the last 90 days newest first, then the stage changes, then the site corrections folded', async ({ page, u, lang }) => {
    await page.goto(u('changes/'));
    await expect(page.locator('h1')).toHaveText(lang === 'zh' ? '动态' : 'Updates');
    const d = await page.locator('#stream .upd-d time').evaluateAll((r) => r.map((x) => x.dateTime));
    expect(d.length).toBeGreaterThan(0);
    expect(d, 'newest first, one heading per day').toEqual([...new Set(d)].sort().reverse());
    const asof = new Date(d[0]); expect(Math.round((asof - new Date(d[d.length - 1])) / 864e5)).toBeLessThanOrEqual(90);
    // an entry names its chain; one that stands for several chains (e.g. one joint letter) says how many and links each of them under its text
    const odd = await page.locator('#stream .upd').evaluateAll((ls) => ls.filter((l) => { const n = l.querySelectorAll('.upd-n a').length;
      return !l.querySelector('.upd-t').textContent.trim() || (n ? !new RegExp(`^\\s*${n}\\s?(chains|条链)$`).test(l.querySelector('.upd-c').lastChild.textContent) : !l.matches(':has(a.upd-c)')); }).map((l) => l.textContent.slice(0, 60)));
    expect(odd).toEqual([]);
    const pos = await page.evaluate(() => ['#stream', '.rel, .rel-none', 'details.cr-all'].map((s) => { const e = document.querySelector(s); return e ? [...document.querySelectorAll('*')].indexOf(e) : -1; }));
    expect(pos.every((x) => x >= 0)).toBe(true);
    expect(pos, 'the stream, then the stage changes, then the corrections').toEqual([...pos].sort((a, b) => a - b)); // 0.7.31: the stream is the page (P216)
    await expect(page.locator('details.cr-all')).not.toHaveAttribute('open', '');
    await expect(page.locator('details.cr-all > summary')).toHaveText(lang === 'zh' ? /^本站改动（\d+\s处）$/ : /^Changes to this site’s records \(\d+\)$/);
    // the menus call it by the new name too
    const nav = await page.evaluate(() => [...document.querySelectorAll('a[href]')].filter((a) => /\/changes\/$/.test(a.href)).map((a) => a.textContent.trim()));
    expect(nav).toContain(lang === 'zh' ? '动态' : 'Updates');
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
    await page.goto(u(''));
    const pending = await page.evaluate(() => window.PQ.watch[0].id); // a chain still pending listing, whichever it is today: its share text says so; the holders' line and the limit are tested on the listed chains below
    for (const [id, want] of [[pending, zh ? /^\S.*待收录名单/ : /^\S.* is pending listing/]]) {
      await page.goto(u(`chains/${id}/`));
      await page.locator('.dhead .share-b').click(); // the platform addresses are made as the panel opens
      for (const h of await page.locator('.dhead a[data-net]').evaluateAll((as) => as.filter((a) => a.dataset.net !== 'linkedin').map((a) => a.href))) {
        const q = new URL(h).searchParams, t = q.get('text') || q.get('title');
        expect(t).toMatch(want);
        expect(t, 'no $ code: the first line is a plain sentence').not.toContain('$');
      }
    }
    /* every chain whose signatures have no official wallet or tool: the first line says so */
    await page.goto(u('make/'));
    const half = await page.evaluate(() => D.chains.filter((c) => c.card.u === 'nowallet' || c.card.u === 'notool' || c.card.u === 'sdk').map((c) => c.id));
    for (const id of half) {
      await page.goto(u(`chains/${id}/`));
      const t = await page.locator('.dhead [data-shu]').getAttribute('data-t');
      expect(t.split('\n')[0], id).toMatch(zh ? /但.*官方/ : /\bbut\b.*(official|only a developer tool)/);
    }
  });
});

// 专页 12-10: every page in the sitemap has "Share", except the pages listed here, each with its reason
const NO_SHARE = {
  'make/': 'the image maker: what it makes is shared as the image and its ready text, which carry their own links',
  'fix/': 'the correction form: a form to fill in, not a page to pass on',
};
// P105: walking every sitemap page in one test ran 4.4 min on CI and then lost the page (ERR_ABORTED). Pull-request CI
// samples one page of each type; the daily full check sets FULL_SHARE=1 and walks every page, in six parts so no part
// approaches the old 4-minute wall. Local runs without CI still walk every page.
const SHARE_PARTS = 6;
const fullShare = () => process.env.FULL_SHARE === '1' || !process.env.CI;
const pageType = (p) => {
  const s = p.replace(/^zh\//, '');
  if (!s) return 'home';
  if (s.startsWith('chains/')) return 'chain';
  if (s === 'designers/' || s.startsWith('designers/')) return s === 'designers/' ? 'designers' : 'designer';
  if (s.startsWith('compare/')) return 'compare';
  if (s.startsWith('view/')) return 'view';
  if (s.startsWith('changes/')) return 'changes';
  return s.split('/')[0] || 'home';
};
const sampleByType = (paths) => {
  const seen = new Map();
  for (const p of paths) {
    const t = pageType(p);
    if (!seen.has(t)) seen.set(t, p);
  }
  return [...seen.values()];
};
const sitemapPaths = async (request, lang) => {
  const xml = await (await request.get('sitemap.xml')).text();
  return [...xml.matchAll(/<loc>[^<]*?\/post-quantum-blockchains\/([^<]*)<\/loc>/g)].map((m) => m[1])
    .filter((p) => (lang === 'zh') === p.startsWith('zh/') || (lang === 'zh' && p === 'zh/'));
};

for (let part = 0; part < SHARE_PARTS; part++) {
test(`Every page people can share has "Share" after its title and lede, in one button style, except the maker and the correction form (专页 12-10) (${part + 1}/${SHARE_PARTS})`, async ({ page, request, lang, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || isMobile, 'one pass per language: the menu is the same markup on every engine and size, tested there by the other share tests');
  test.setTimeout(240_000);
  let paths = await sitemapPaths(request, lang);
  expect(paths.length).toBeGreaterThan(100);
  const pre = lang === 'zh' ? 'zh/' : '';
  // 0.7.30: /view/, the pages about one designer and those about one pair of chains left the sitemap; people still share them
  paths.push(`${pre}view/`);
  for (const kind of ['designers', 'compare']) {
    const html = await (await request.get(`${pre}${kind}/`)).text();
    const subs = [...new Set([...html.matchAll(new RegExp(`href="[^"]*/${pre}${kind}/([a-z0-9-]+)/"`, 'g'))].map((m) => `${pre}${kind}/${m[1]}/`))];
    expect(subs.length, `${kind}: the index page links its pages`).toBeGreaterThan(10);
    paths.push(...subs);
  }
  paths.push(`${pre}view/?c=btc,eth,sol`); // a picked overview is not in the sitemap; its buttons were the ones that differed
  if (!fullShare()) {
    test.skip(part > 0, 'PR CI samples one page of each type in the first part; FULL_SHARE=1 walks every page');
    paths = sampleByType(paths);
  } else {
    paths = paths.filter((_, i) => i % SHARE_PARTS === part);
  }
  expect(paths.length, 'this part has pages').toBeGreaterThan(0);
  const missing = [], said = new Map();
  for (const p of paths) {
    if (p.replace(/^zh\//, '') in NO_SHARE) continue;
    const st = (await page.goto(p)).status();
    if (st !== 200) { missing.push(`${p} answered ${st}`); continue; } // 12-23: three of the live check's "no Share" were GitHub Pages' own 503 page
    if (!(await page.locator('.share-b[aria-controls]').count())) { missing.push(`${p}: no "Share"`); continue; }
    // 0.7.6 (专页 12-10): one placement rule (after the title, and after the lede where one follows it; before the first
    // section heading) and one button style (the buttons beside it have its height, corners and type size)
    const bad = await page.evaluate(() => {
      const b = document.querySelector('#app .share-b[aria-controls]'), sh = b.closest('.pg-share') || b.closest('.share');
      const h1 = document.querySelector('#app h1'), out = [], r = (e) => e.getBoundingClientRect();
      if (!h1) return ['no h1'];
      const nx = h1.nextElementSibling, lede = document.querySelector('#app .hero-lede') || (nx && nx.matches('p.lede, p.vw-d, p[data-desc]') ? nx : null);
      const beside = r(sh).left >= r(h1).right - 1; // 0.7.33: on a wide home page Share stands at the end of the title's own row, so the answer and the list move up by a row
      if (!beside && r(sh).top < r(h1).bottom - 1) out.push('share above the end of the title');
      if (!beside && lede && r(sh).top < r(lede).bottom - 1) out.push('share above the end of the lede');
      const h2 = document.querySelector('#app h2');
      if (lede && h2 && (h2.compareDocumentPosition(sh) & Node.DOCUMENT_POSITION_FOLLOWING)) out.push('share after the first section heading');
      // 0.7.30: something that answers the title comes before Share, in the page's text order too
      const gap = document.createRange(); gap.setStartAfter(h1); gap.setEndBefore(sh);
      if (gap.toString().trim().length < 4) out.push('share before the answer');
      const bs = [...sh.querySelectorAll('.share-b, .mk-b')].filter((e) => e.closest('.pg-share, .share') && !e.closest('[role="menu"], .pop')).map((e) => { const c = getComputedStyle(e); return `${Math.round(r(e).height)}px/${c.borderTopLeftRadius}/${c.fontSize}`; });
      if (new Set(bs).size > 1) out.push(`buttons differ: ${bs.join(' vs ')}`);
      return out;
    });
    /* what the button sends (12-16): the page's own conclusion, and no two pages the same */
    const say = await page.locator('#app .share-pop').first().getAttribute('data-t'); // the panel's own record of the text (a list's panel is made as it opens)
    bad.push(...sayFaults(say, lang === 'zh'));
    // 0.7.13: the text comes from the very facts the page's link image is drawn from (D.sf)
    const fromFacts = await page.evaluate(() => window.D && window.D.sf ? window.PQSay.of(window.D.sf).post : null);
    if (fromFacts !== null && fromFacts !== say) bad.push(`the text and the image are not from the same facts: ${say} / ${fromFacts}`);
    if (said.has(say)) bad.push(`the same share text as ${said.get(say)}: ${say}`); said.set(say, p);
    if (bad.length) missing.push(`${p}: ${bad.join('; ')}`);
  }
  expect(missing).toEqual([]);
});
}

// 0.7.6 (专页 12-10): every chart on the home and milestones pages offers itself as an image, PNG and SVG: the archived
// original of the current data version, in the page's language, with our credit and its chart ID printed on it
for (const p of ['', 'milestones/']) {
  test(`Every chart on ${p || 'the home page'} downloads as PNG and SVG in the page's language, and its data as CSV`, async ({ page, u, request, lang }) => {
    await page.goto(u(p));
    const figs = await page.locator('figure.fig').evaluateAll((fs) => fs.map((f) => ({ id: f.id, links: [...f.querySelectorAll('.sp-dl a[download]')].map((a) => a.href) })));
    expect(figs.length).toBeGreaterThanOrEqual(2);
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

// ---------------------------------------------------------------------------------------------------------------------------
// 0.7.13: one Share button, one panel, opening in place. The panel shows the image that will go out (in a box of one fixed shape),
// then X, Telegram, Reddit and LinkedIn, then copy link, save image and change style. In the filtered list it shares the filter
// that is on; the attention chart has a Share button of its own that shares the range and interval selected.
// ---------------------------------------------------------------------------------------------------------------------------
const fs = require('fs');
const CJK = /[一-鿿]/;
const openPanel = async (page, scope = '') => {
  const b = page.locator(`${scope} .share-b`).first();
  await b.scrollIntoViewIfNeeded();
  await b.click();
  const pop = page.locator(`#${await b.getAttribute('aria-controls')}`);
  await expect(pop).toBeVisible();
  return pop;
};
// the panel's picture: shown, at its size, and not blank (more than a few colours once it is scaled down)
const pictureOf = async (pop) => {
  const fig = pop.locator('.sp-img[data-ready="1"]');
  await expect(fig).toBeVisible({ timeout: 30000 });
  return fig.locator('img').evaluate(async (im) => {
    await im.decode().catch(() => {}); // WebKit can hand a canvas a picture it has not decoded yet: wait for it, then look (up to three times)
    let seen = new Set();
    for (let n = 0; n < 3 && seen.size <= 1; n++) {
      if (n) await new Promise((r) => setTimeout(r, 400));
      const c = document.createElement('canvas'); c.width = 120; c.height = 63; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 120, 63);
      const d = x.getImageData(0, 0, 120, 63).data; seen = new Set();
      for (let i = 0; i < d.length; i += 4) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
    }
    return { w: im.naturalWidth, h: im.naturalHeight, colours: seen.size, src: im.currentSrc || im.src };
  });
};
// Save image: a PNG file is downloaded, the size of the picture
const savedPNG = async (page, pop) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), pop.locator('[data-sv]').click()]);
  expect(dl.suggestedFilename()).toMatch(/\.png$/);
  const buf = fs.readFileSync(await dl.path());
  expect(buf.subarray(1, 4).toString(), 'a PNG file').toBe('PNG');
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
};

// 0.7.13: the busiest week or month, worked out again here from the daily counts (data/attention/x_daily.json and flags.json), the running
// week or month included. Complete periods fill the range (2y, 5y, all); the running one counts when it is above every complete one.
const attPeak = (range, gran) => {
  const days = JSON.parse(fs.readFileSync(require('path').join(__dirname, '../../data/attention/x_daily.json'), 'utf8')).days;
  const flags = new Set(JSON.parse(fs.readFileSync(require('path').join(__dirname, '../../data/attention/flags.json'), 'utf8')).flags.map((f) => f.week));
  const mon = (d) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t.toISOString().slice(0, 10); };
  const last = days[days.length - 1].date, per = new Map(), n = new Map();
  for (const x of days) { const k = gran === 'm' ? x.date.slice(0, 7) : mon(x.date); per.set(k, (per.get(k) || 0) + x.all); n.set(k, (n.get(k) || 0) + 1); }
  const flagged = (k) => gran === 'm' ? [...flags].some((w) => w.slice(0, 7) === k) : flags.has(k);
  const full = (k) => gran === 'm' ? n.get(k) === new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).getUTCDate() : n.get(k) === 7;
  const keys = [...per.keys()].sort(), done = keys.filter(full), run = keys.filter((k) => !full(k)).pop();
  const perN = gran === 'm' ? 12 : 52, inRange = range === 'all' ? done : done.slice(-Math.round({ '1y': 1, '2y': 2, '5y': 5 }[range] * perN));
  const best = Math.max(...inRange.filter((k) => !flagged(k)).map((k) => per.get(k)));
  const running = run !== undefined && !flagged(run) && per.get(run) > best;
  return { n: running ? per.get(run) : best, running, key: running ? run : inRange.filter((k) => !flagged(k) && per.get(k) === best)[0], last, per, inRange, flagged };
};
const panelSays = (pop) => pop.evaluate((p) => ({ u: p.dataset.u, t: p.dataset.t }));

test.describe('One Share button and one panel (0.7.13)', () => {
  test('No page has two share-type buttons side by side; one press opens the panel in place and the address does not change', async ({ page, u }) => {
    for (const p of ['', 'attention/', 'milestones/', 'designers/', 'designers/jintai-ding/', 'chains/bitcoin/', 'view/stage-4/', 'view/?c=btc,eth', 'compare/bitcoin-vs-ethereum/', 'official/']) {
      await page.goto(u(p));
      const bad = await page.evaluate(() => {
        const out = [], opensMaker = (e) => e.matches('a[href*="/make/"]') || e.matches('.mk-b, #tb-make');
        if (document.querySelector('.mk-b, #tb-make, #tb-share:not(.share-b)')) out.push('a "Make an image" or "Share this view" button is still there');
        for (const s of document.querySelectorAll('.share')) {
          const near = [...s.parentElement.children].filter((e) => e !== s && !e.matches('h1,h2,h3,p,span.eyebrow') && (e.matches('.share') || e.matches('.share-b') || opensMaker(e) || (e.matches('a.btn, button.btn') && /share|分享|image|图/i.test(e.textContent))));
          if (near.length) out.push(`${s.parentElement.className}: ${near.map((e) => e.textContent.trim()).join(' / ')} beside a Share button`);
          if (s.querySelectorAll('.share-b').length !== 1) out.push('more than one button in one share box');
        }
        return out;
      });
      expect(bad, p).toEqual([]);
      const before = page.url(), hist = await page.evaluate(() => history.length);
      const pop = await openPanel(page);
      expect(page.url(), `${p}: the address does not change`).toBe(before);
      await expect(pop.locator('.sp-img')).toHaveCount(1);
      expect(await page.evaluate(() => history.length) - hist, `${p}: at most the one step that Back closes it with`).toBeLessThanOrEqual(1);
    }
  });

  test('Home, no filter: the panel shares the home view: its card, its text, its link; the picture is never blank and its box does not move; the PNG downloads', async ({ page, u, lang }) => {
    await page.goto(u(''));
    const b = page.locator('.toolbar .share-b'); await b.scrollIntoViewIfNeeded(); await b.click();
    const pop = page.locator('#sh-tb');
    await expect(pop).toBeVisible();
    const h0 = await pop.locator('.sp-img').evaluate((e) => e.getBoundingClientRect().height);
    const pic = await pictureOf(pop);
    expect(await pop.locator('.sp-img').evaluate((e) => e.getBoundingClientRect().height), 'the picture box keeps its height while the picture loads').toBeCloseTo(h0, 0);
    expect(pic.w).toBe(1200); expect(pic.h).toBe(630); expect(pic.colours, 'not a blank picture').toBeGreaterThan(8);
    expect(pic.src, 'the page\'s own card, in its language').toContain(`/og/${lang}/home.png`);
    const { u: link, t } = await panelSays(pop), canon = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(link).toBe(canon);
    expect(sayFaults(t, lang === 'zh')).toEqual([]);
    expect(await savedPNG(page, pop)).toEqual([1200, 630]);
    expect(await pop.locator('a[data-style]').getAttribute('href')).toMatch(/make\/\?k=overview&s=top20/);
  });

  test('Home, filtered by one category: image, text and link all match the filter; back to no filter it is the home view again', async ({ page, u, lang }) => {
    await page.goto(u('') + '#chains?cat=native');
    await expect(page.locator('#active .fchip')).toHaveCount(1);
    const n = await page.evaluate(() => D.chains.filter((c) => c.category === 'native').length);
    const pop = await openPanel(page, '.toolbar');
    const pic = await pictureOf(pop), { u: link, t } = await panelSays(pop);
    expect(link, 'the filter\'s own page').toBe((await page.locator('link[rel="canonical"]').getAttribute('href')) + 'view/cat-native/');
    expect(pic.src, 'that page\'s card, in the page\'s language').toContain(`/og/${lang}/view/cat-native.png`);
    expect(pic.colours).toBeGreaterThan(8);
    expect(t.split('\n')[0], 'the text says how many chains the filter shows').toContain(String(n));
    expect(sayFaults(t, lang === 'zh')).toEqual([]);
    expect(await savedPNG(page, pop)).toEqual([1200, 630]);
    expect(await pop.locator('a[data-style]').getAttribute('href')).toMatch(/make\/\?k=overview&s=pick&c=/);
    // the link opens that very view
    await page.goto(new URL(link).pathname);
    await expect(page.locator('h1')).toContainText(String(n));
    // no filter again: the home view
    await page.goto(u('') + '#chains?cat=native');
    await page.locator('#active .fchip').click();
    const home = await openPanel(page, '.toolbar');
    expect((await panelSays(home)).u).toBe(await page.locator('link[rel="canonical"]').getAttribute('href'));
  });

  test('Home, filtered by two filters: an image drawn for exactly those chains, its text and its link with the filters in it', async ({ page, u, lang }) => {
    await page.goto(u(''));
    const { n, stage } = await page.evaluate(() => { const st = D.chains.find((c) => c.category === 'native').stage; return { stage: st, n: D.chains.filter((c) => c.category === 'native' && c.stage === st).length }; });
    await page.goto(u('') + `#chains?cat=native&stage=${stage}`);
    await expect(page.locator('#active .fchip')).toHaveCount(2);
    const pop = await openPanel(page, '.toolbar');
    const pic = await pictureOf(pop), { u: link, t } = await panelSays(pop);
    expect(pic.src.startsWith('blob:'), 'drawn for this view').toBe(true);
    expect(pic.w).toBe(1200); expect(pic.colours).toBeGreaterThan(8);
    expect(link).toMatch(new RegExp(`/view/\\?cat=native&stage=${stage}$`));
    expect(link.includes('/zh/'), 'the page\'s language in the link').toBe(lang === 'zh');
    expect(t, 'the text says how many').toContain(String(n));
    expect(sayFaults(t, lang === 'zh')).toEqual([]);
    const texts = await page.evaluate(() => window.PQCards.texts.join(' '));
    expect(CJK.test(texts), 'the image is in the page\'s language').toBe(lang === 'zh');
    expect(texts).toContain(String(n));
    expect(await savedPNG(page, pop)).toEqual([1200, 630]);
    await page.goto(new URL(link).pathname + new URL(link).search);
    await expect(page.locator('h1')).toContainText(String(n));
  });

  // the attention chart: its own Share button in its header, the range and interval that are selected
  // 0.7.15: the interval follows the window (2 and 5 years by week, since 2018 by month), so a preset is the whole choice
  for (const [range, gran, btnR, btnG] of [['1y', 'w', null, null], ['5y', 'w', '5y', null], ['all', 'm', 'all', null]]) {
    test(`Attention chart (${range}, by ${gran === 'w' ? 'week' : 'month'}): its Share button in the chart header; the picture, the text with its number, the link back to the same range, Change style`, async ({ page, u, lang }) => {
      await page.goto(u('attention/'));
      if (btnR) await page.locator(`.att-ctl [data-range="${btnR}"]`).click();
      if (btnG) await page.locator(`.att-ctl [data-gran="${btnG}"]`).click();
      await expect(page.locator(`.att-ctl [data-range="${range}"]`)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.att-fig-h .share-b')).toHaveCount(1);
      const pop = await openPanel(page, '.att-fig-h');
      const pic = await pictureOf(pop), { u: link, t } = await panelSays(pop);
      expect(pic.src.startsWith('blob:') && pic.w === 1200 && pic.h === 630 && pic.colours > 12, JSON.stringify(pic)).toBe(true);
      // the number in the text is the busiest week or month of the complete, unflagged data in the range, worked out here again
      const want = attPeak(range, gran), peak = want.n;
      expect(t.split('\n')[0], 'the conclusion has the number').toContain(peak.toLocaleString('en-US'));
      // a running week or month that is already above every complete one is the busiest, said as unfinished; otherwise the statement stands as before
      if (want.running) expect(t.split('\n')[0]).toMatch(lang === 'zh' ? /已有 .* 条.*还没过完/ : /so far.*not over yet/);
      else expect(t.split('\n')[0]).toMatch(lang === 'zh' ? (gran === 'm' ? /一个月/ : /一周/) : (gran === 'm' ? /in one month/ : /in one week/));
      expect(sayFaults(t, lang === 'zh')).toEqual([]);
      const texts = await page.evaluate(() => window.PQCards.texts);
      expect(texts.join(' '), 'the image prints the number').toContain(peak.toLocaleString('en-US'));
      expect(CJK.test(texts.join(' ')), 'the image is in the page\'s language').toBe(lang === 'zh');
      expect(texts.filter((x) => /Chinese|English|Other languages|英文|中文|其他语言/.test(x)).length, 'the key: three languages').toBe(3);
      expect(await page.evaluate(() => window.PQCards.foot.text), 'the footer is the address of the page').toBe(`balance0014.github.io/post-quantum-blockchains/${lang === 'zh' ? 'zh/' : ''}attention/`);
      expect(await page.evaluate(() => window.PQCards.cuts), 'nothing was cut').toEqual([]);
      const hash = range !== '1y' ? `range=${range}` : '';
      expect(link).toBe(`${await page.locator('link[rel="canonical"]').getAttribute('href')}${hash ? '#v?' + hash : ''}`);
      expect(await savedPNG(page, pop)).toEqual([1200, 630]);
      // the link reopens the page at the same range and interval
      await page.goto('about:blank');
      await page.goto(new URL(link).pathname + new URL(link).hash);
      await expect(page.locator(`.att-ctl [data-range="${range}"]`)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('#att-chart')).toHaveAttribute('data-gran', gran);
      // Change style opens the maker with the same content chosen
      const pop2 = await openPanel(page, '.att-fig-h');
      await pop2.locator('a[data-style]').click();
      await expect(page).toHaveURL(/\/make\/\?k=attention/);
      await expect(page.locator('#mk-cv')).toBeVisible();
      const q = new URL(page.url()).searchParams; // the maker leaves out a choice that is its default
      expect([q.get('r') || '2y', q.get('i') || 'w']).toEqual([range, gran]);
      await expect(page.locator('[data-mk="kind"][data-v="attention"]')).toHaveAttribute('aria-checked', 'true');
      await expect(page.locator(`[data-mk="range"][data-v="${range}"]`)).toHaveAttribute('aria-checked', 'true');
      await expect(page.locator(`[data-mk="gran"][data-v="${gran}"]`)).toHaveAttribute('aria-checked', 'true');
      await expect.poll(() => page.locator('#mk-text').inputValue()).toContain(t);
      await expect(page.locator('#mk-land')).toHaveAttribute('href', link);
    });
  }

  for (const [path, rel] of [['chains/bitcoin/', 'chains/bitcoin'], ['designers/', 'designers'], ['milestones/', 'milestones'], ['designers/jintai-ding/', 'designers/jintai-ding']]) {
    test(`/${path}: the panel has the page's own card in its language, the conclusion, the page's link, and the PNG downloads`, async ({ page, u, lang }) => {
      await page.goto(u(path));
      const pop = await openPanel(page);
      const pic = await pictureOf(pop), { u: link, t } = await panelSays(pop);
      expect(pic.src).toContain(`/og/${lang}/${rel}.png`);
      expect(pic.w).toBe(1200); expect(pic.h).toBe(630); expect(pic.colours).toBeGreaterThan(8);
      expect(link).toBe(await page.locator('link[rel="canonical"]').getAttribute('href'));
      expect(sayFaults(t, lang === 'zh')).toEqual([]);
      expect(await savedPNG(page, pop)).toEqual([1200, 630]);
    });
  }

  test('Escape and a tap outside close it; focus goes in and returns to the button', async ({ page, u, phone }) => {
    test.skip(phone, 'the keyboard rules are for a desktop; the phone sheet has its own test');
    await page.goto(u('chains/bitcoin/'));
    const b = page.locator('.dhead .share-b');
    const pop = await openPanel(page, '.dhead');
    expect(await page.evaluate(() => !!document.activeElement.closest('.share-pop')), 'focus is inside the panel').toBe(true);
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
    await expect(b).toBeFocused();
    await b.click(); await expect(pop).toBeVisible();
    await page.locator('h1').click();
    await expect(pop).toBeHidden();
    await b.click(); await expect(pop).toBeVisible();
    await b.click(); await expect(pop).toBeHidden(); // the button itself closes it too
  });

  test('Phones: the panel is a bottom sheet that fits 360 and 390 px, scrolls, has no sideways scroll and every target is 44 px; Back closes it first', async ({ page, u, phone }) => {
    test.skip(!phone, 'a phone test');
    for (const w of [390, 360]) {
      await page.setViewportSize({ width: w, height: 760 });
      for (const [path, scope] of [['', '.toolbar'], ['attention/', '.att-fig-h'], ['chains/bitcoin/', '.dhead']]) {
        await page.goto(u('method/')); await page.goto(u(path));
        const from = page.url();
        // what already scrolls sideways before the panel opens is not the panel's doing (WebKit at 360 px makes /attention/'s risk note 1px wider than the screen, on main too)
        const base = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        const pop = await openPanel(page, scope);
        await pictureOf(pop);
        const r = await page.evaluate(() => {
          const p = document.querySelector('.share-pop:not([hidden])'), b = p.getBoundingClientRect(), small = [];
          p.querySelectorAll('a[href], button, summary').forEach((e) => { const s = e.getBoundingClientRect(); if (!e.closest('p, .note-small, .sp-foot, .sp-src, [class*="foot"]') && s.width && s.height && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]') && s.height < 43.5) small.push(`${e.textContent.trim().slice(0, 20) || e.className} ${Math.round(s.height)}px`); });
          return { wide: [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 0.01 && e.getBoundingClientRect().width).slice(0, 4).map((e) => `${e.tagName}.${e.className}:${e.getBoundingClientRect().right}/${innerWidth}`).join(' '), over: document.documentElement.scrollWidth - innerWidth, left: b.left, right: b.right, top: b.top, bottom: b.bottom, vw: innerWidth, vh: innerHeight, fixed: getComputedStyle(p).position, scrolls: getComputedStyle(p).overflowY, small };
        });
        expect(r.over, `${path} at ${w}: the panel adds no sideways scroll (${r.wide})`).toBeLessThanOrEqual(Math.max(base, 0));
        expect(r.fixed, 'a sheet').toBe('fixed');
        expect(r.left).toBeGreaterThanOrEqual(0); expect(r.right).toBeLessThanOrEqual(r.vw); expect(r.top).toBeGreaterThanOrEqual(0); expect(r.bottom).toBeLessThanOrEqual(r.vh);
        expect(r.scrolls).toBe('auto');
        expect(r.small, `${path} at ${w}: targets under 44px`).toEqual([]);
        await page.goBack();
        await expect(pop).toBeHidden();
        expect(page.url(), 'Back closed the sheet and left the page where it was').toBe(from);
      }
    }
  });

  test('The system share sheet is offered on a phone, with the picture as a file where the browser can send one', async ({ page, u, phone }) => {
    test.skip(!phone, 'a phone test');
    await page.addInitScript(() => { navigator.canShare = () => true; navigator.share = (d) => { window.__shared = { files: (d.files || []).map((f) => [f.type, f.size]), text: d.text, url: d.url }; return Promise.resolve(); }; });
    await page.goto(u('chains/bitcoin/'));
    const pop = await openPanel(page, '.dhead');
    await pictureOf(pop);
    const more = pop.locator('.sp-sys');
    await expect(more).toBeVisible();
    await expect.poll(() => page.evaluate(() => { const p = document.querySelector('.share-pop:not([hidden])'); return !!p._file; }), { message: 'the picture is got ready as a file' }).toBe(true);
    await more.click();
    const sent = await page.evaluate(() => window.__shared);
    expect(sent.files.length).toBe(1); expect(sent.files[0][0]).toBe('image/png'); expect(sent.files[0][1]).toBeGreaterThan(5000);
    expect(sent.text, 'the text carries the link').toContain((await panelSays(pop)).u);
  });

  test.describe('A browser that cannot download (inside X or Telegram)', () => {
    test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 Telegram-Android/10.0' });
    test('Save image says to press and hold the picture, which stays an ordinary image', async ({ page, u }) => {
      await page.goto(u('chains/bitcoin/'));
      const pop = await openPanel(page, '.dhead');
      await pictureOf(pop);
      await expect(pop.locator('.sp-hold')).toBeHidden();
      await pop.locator('[data-sv]').click();
      await expect(pop.locator('.sp-hold')).toBeVisible();
      await expect(pop.locator('.sp-hold')).toHaveText(/(Press and hold|长按)/);
      await expect(pop.locator('.sp-img img')).toBeVisible();
    });
  });
});

// The facts a page carries (its "sf" object), or null with the page's answer written to `bad`. 12-22: the live check said only "SyntaxError:
// Expected property name" while the page the list's Share names, /view/net-old/, answered 404.
const factsOn = async (request, path, bad) => {
  const r = await request.get(path);
  if (r.status() !== 200) { bad.push(`${path} answered ${r.status()}`); return null; }
  const h = await r.text(), i = h.indexOf('"sf":'), k0 = h.indexOf('{', i);
  if (i < 0) { bad.push(`${path} carries no facts ("sf")`); return null; }
  let d = 0, j = k0;
  for (; j < h.length; j++) { if (h[j] === '{') d++; else if (h[j] === '}' && --d === 0) break; }
  return JSON.parse(h.slice(k0, j + 1));
};

// 0.7.13: the words of an image and of the text that goes with it are one thing. The link image of a page is drawn from the page's own
// facts (D.sf); the image maker (/make/) works the same facts out again in the browser from the page's data. For every chain page,
// every designer's page and the official page, in both languages, the two must say the same headline, supporting line and text.
for (let part = 0; part < SHARE_PARTS; part++) {
test(`The facts behind a page's image and behind its text are identical on every chain page, designer page and the official page, in both languages (0.7.13) (${part + 1}/${SHARE_PARTS})`, async ({ page, request, lang, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || isMobile, 'one pass per language');
  test.setTimeout(240_000);
  await page.goto(lang === 'zh' ? 'zh/make/' : 'make/');
  await expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });
  const pre = lang === 'zh' ? 'zh/' : '';
  let jobs = await page.evaluate(() => [['official/', 'k=gov'], ...D.chains.map((c) => [`chains/${c.id}/`, `k=chain&c=${c.id}`]), ...D.dz.map((d) => [`designers/${d[2]}/`, `k=designer&p=${d[2]}`])]);
  expect(jobs.length).toBeGreaterThan(200);
  const names = await page.evaluate(() => D.dz.map((d) => [d[0], d[2]])), bad = [];
  if (!fullShare()) {
    test.skip(part > 0, 'PR CI samples by page type in the first part; FULL_SHARE=1 walks every page');
    const chains = jobs.filter(([rel]) => rel.startsWith('chains/'));
    const designers = jobs.filter(([rel]) => rel.startsWith('designers/'));
    jobs = [jobs[0], chains[0], chains[Math.floor(chains.length / 2)], chains[chains.length - 1], designers[0], designers[designers.length - 1]].filter(Boolean);
  } else {
    jobs = jobs.filter((_, i) => i % SHARE_PARTS === part);
  }
  expect(jobs.length, 'this part has pages').toBeGreaterThan(0);
  for (const [rel, qs] of jobs) {
    const sf = await factsOn(request, pre + rel, bad);
    if (!sf) continue;
    const [a, b] = await page.evaluate(([sf, qs]) => { const w = (f) => { const o = PQSay.of(f); return JSON.stringify([o.big || null, o.h, o.sub || null, o.t || null, o.post]); }; return [w(sf), w(PQMK.job(qs).f)]; }, [sf, qs]);
    if (a !== b) bad.push(`${pre}${rel}: the page's image says ${a} but the image maker and its text say ${b}`);
  }
  // designer search hits and home-list filters. 12-23: spread over the parts like the pages. All of them sat in part 1, which took 1.4 to
  // 2.9 minutes against the live site when it passed and is cut at 3: in English its first try failed in every run from 12-19 on, and the
  // first two of its three tries on 12-19 and 12-22
  const mine = (all, sample) => fullShare() ? all.filter((_, i) => i % SHARE_PARTS === part) : all.slice(0, sample);
  let hitsChecked = 0, viewsChecked = 0;
  await page.goto(pre + 'designers/');
  for (const [name, slug] of mine(names, 8)) {
    await page.fill('#dzq-i', name); await page.keyboard.press('Enter');
    const hit = page.locator(`#dz-res li:has(a[href$="/designers/${slug}/"]) [data-t]`).first();
    await expect(page.locator('#dz-res li').first()).toBeVisible();
    if (!(await hit.count())) continue; // a name many people share lists only the first ten hits; this one is not among them
    const [t, want] = await Promise.all([hit.getAttribute('data-t'), factsOn(request, pre + `designers/${slug}/`, bad)]);
    if (!want) continue;
    const said = await page.evaluate((sf) => PQSay.of(sf).post, want);
    hitsChecked++;
    if (t !== said) bad.push(`${pre}designers/ search for ${name}: the hit's text says ${JSON.stringify(t.split('\n')[0])} but the designer's page says ${JSON.stringify(said.split('\n')[0])}`);
  }
  if (fullShare()) expect(hitsChecked).toBeGreaterThan(100 / SHARE_PARTS);
  await page.goto(pre);
  // a network status no chain has today keeps its page (0.7.30), but the home has no list to share then
  const views = await page.evaluate(() => viewIndex().filter((v) => v.k !== 'top' && v.ids.length).map((v) => [v.k, v.v, v.slug]));
  expect(views.length).toBeGreaterThan(30);
  for (const [k, v, slug] of mine(views, 6)) {
    await page.goto('about:blank');
    await page.goto(`${pre}#chains?${k}=${encodeURIComponent(v)}`);
    const o = await page.evaluate(() => { const t = tableShareOpts(); return { say: t.say, url: t.url, n: filtered().length, on: KEYS.filter((k) => state[k] != null).map((k) => `${k}=${state[k]}`) }; });
    // a retired filter (0.7.25: availability, native and testnet-only paths, "n/a" audits, no scheme) still has its /view/ page so
    // old links do not break, but the home reads it as today's filter or drops it: that page is not the list's Share any more
    if (o.on.join('&') !== `${k}=${v}`) continue;
    const sf = await factsOn(request, `${pre}view/${slug}/`, bad);
    if (!sf) continue;
    if (k === 'net' && sf.n !== +(o.n || 0)) sf.n = o.n; // the page counts on the reader's clock too, and says the same (pages.spec.js, the 36-hour rule)
    const said = await page.evaluate((sf) => PQSay.of(sf).post, sf);
    viewsChecked++;
    if (o.say !== said || !o.url.endsWith(`/view/${slug}/`)) bad.push(`${pre}#chains?${k}=${v}: the list's Share says ${JSON.stringify((o.say || '').split('\n')[0])} for ${o.url}, /view/${slug}/ says ${JSON.stringify(said.split('\n')[0])}`);
  }
  expect(bad, `${bad.length} disagreements (${jobs.length} chain and designer pages, ${hitsChecked} designer search hits, ${viewsChecked} filters)`).toEqual([]);
});
}

// 0.7.13: no image, text or maker style says "busiest" about a period that a shorter or still-running one in the same data disproves.
// All 12 combinations (range 2y, 5y, all; week, month; en, zh): the facts behind the image and the text carry the peak worked out again from
// the daily counts, the running period included, and a month's peak is never below any week that lies wholly inside the range's months.
test('Attention share image and text: the busiest period is recomputed from the daily data, the running week or month included (0.7.13)', async ({ page, browserName, isMobile, lang }) => {
  test.skip(browserName !== 'chromium' || isMobile, 'a data rule: one pass per language');
  await page.goto(lang === 'zh' ? 'zh/make/' : 'make/');
  await expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });
  const out = [];
  for (const range of ['2y', '5y', 'all']) {
    const peaks = {};
    for (const gran of ['w', 'm']) {
      const want = attPeak(range, gran), got = await page.evaluate(([r, g]) => { const f = attFacts(r, g), o = PQSay.of(f); return { f, post: o.post, h: o.h, sub: [].concat(o.sub || []).join(' ') }; }, [range, gran]);
      peaks[gran] = want.n;
      if (got.f.n !== want.n.toLocaleString('en-US')) out.push(`${range}/${gran}: image facts say ${got.f.n}, the daily data say ${want.n.toLocaleString('en-US')}`);
      if (!!got.f.run !== want.running) out.push(`${range}/${gran}: running period ${want.running ? 'is' : 'is not'} the busiest, the facts say ${!!got.f.run}`);
      if (!got.post.includes(want.n.toLocaleString('en-US'))) out.push(`${range}/${gran}: the text lacks ${want.n}`);
      if (want.running && !(lang === 'zh' ? /还没过完/ : /so far|not over/).test(got.post + got.sub)) out.push(`${range}/${gran}: the running period is not said to be unfinished`);
      if (!want.running && /so far|还没过完/.test(got.post)) out.push(`${range}/${gran}: says unfinished about a complete period`);
      if (want.running && got.f.v.length !== want.inRange.length + 1) out.push(`${range}/${gran}: the running period is not drawn`);
      // the sentence's date is the period the number belongs to
      if (gran === 'm' && want.running && !got.post.includes(lang === 'zh' ? `${+want.key.slice(0, 4)} 年 ${+want.key.slice(5)} 月` : new Date(want.key + '-15T00:00:00Z').toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }))) out.push(`${range}/${gran}: wrong month named: ${got.post}`);
    }
    // a month holds every week that lies wholly in it: the month peak is never below such a week
    const wk = attPeak(range, 'w'), mo = attPeak(range, 'm'), firstMonth = (mo.inRange[0] || '0000-00'), inside = [];
    for (const [k] of wk.per) { const end = new Date(k + 'T00:00:00Z'); end.setUTCDate(end.getUTCDate() + 6); const e = end.toISOString().slice(0, 10); if (k.slice(0, 7) === e.slice(0, 7) && k.slice(0, 7) >= firstMonth && !wk.flagged(k) && !mo.flagged(k.slice(0, 7))) inside.push([k, wk.per.get(k)]); }
    const worst = Math.max(...inside.map((x) => x[1]), 0);
    if (mo.n < worst) out.push(`${range}: the month peak ${mo.n} is below a week inside a month, ${worst}`);
  }
  expect(out).toEqual([]);
});

// 0.7.15: the X link's address is the canonical address, exactly, on every page type in both languages (a filtered view or a chart window adds
// its state after the address, never a tracking marker)
test.describe('The address X gets', () => {
  for (const p of ['', 'x/', 'attention/', 'milestones/', 'official/', 'designers/', 'designers/jintai-ding/', 'changes/', 'chains/bitcoin/', 'view/stage-4/', 'compare/bitcoin-vs-ethereum/', 'make/']) {
    test(`/${p}: X and Telegram carry the canonical address, no via`, async ({ page, u }) => {
      await page.goto(u(p));
      const canon = await page.locator('link[rel="canonical"]').getAttribute('href');
      const b = page.locator('.share-b').first();
      if (await b.count()) {
        await b.scrollIntoViewIfNeeded(); await b.click();
        const pop = page.locator(`#${await b.getAttribute('aria-controls')}`);
        for (const k of ['x', 'telegram']) {
          const url = new URL(await pop.locator(`a[data-net="${k}"]`).getAttribute('href')).searchParams.get('url');
          expect(url, `${k} url value`).toBe(canon);
        }
      } else {
        await expect(page.locator('#mk-x')).toHaveAttribute('href', /x\.com\/intent\/post/);
        const x = new URL(await page.locator('#mk-x').getAttribute('href')).searchParams.get('url'), canonMake = await page.locator('link[rel="canonical"]').getAttribute('href');
        expect(x).not.toContain('via=');
        expect(x.startsWith(canonMake.replace(/make\/$/, '')), 'the maker links to a page of the site').toBe(true);
      }
    });
  }
});
