// 0.7.5 sharing, checked in both languages (requirement: 需求_0.7.5_分享传播.md):
//  - /make/ draws the image in the page: eight styles, X landscape and Telegram square, an optional name; text on a posted image
//    is never under 2% of its width; image and ready text use plain words, none of our own stage names (12-16 design);
//    the ready text starts with the conclusion and fits one post on X;
//    the address keeps every choice, so the link reopens the same image; the ready text carries the landing link.
//  - Each single filter and every top-20 pair has a page at a real path (/view/stage-4/, /compare/avalanche-vs-sui/), kept
//    out of search engines; the general pages (/view/?…, /compare/?c=…) show any other combination. Two things are for search
//    (12-16): the pairs among the six largest chains (/compare/bitcoin-vs-ethereum/) and the status list at /view/.
//  - "Report an error" on a chain page opens the existing correction form with the chain and the page already filled in.
//  - An old link marked ?via=x / ?via=tg (0.7.5 to 0.7.14 shared links carried it; now they are the plain address) still counts one visit to
//    /_/from/x/ (or tg) and the page removes the marker from the address bar. Making an image counts one visit to /_/made/.
const { test, expect } = require('./helpers');

// 0.7.25: on a desktop a select opens the site's own menu (the select itself is hidden); since 0.7.28 a touch screen does too, and a
// phone gets it as a sheet from the bottom, moved to the end of the page while it is open: the open menu is found wherever it is
async function choose(page, sel, value) {
  if (await page.locator(sel).isVisible()) return page.locator(sel).selectOption(value);
  const i = await page.locator(sel).evaluate((s, v) => [...s.options].findIndex((o) => o.value === v), value);
  await page.locator(`${sel} + .ddsel .dd-btn`).click();
  await page.locator(`.dd-pop:not([hidden]) [role=option][data-i="${i}"]`).click();
  await expect(page.locator(sel)).toHaveValue(value);
}

const canvas = (page) => page.evaluate(() => { const c = document.getElementById('mk-cv'); return [c.width, c.height]; });
const drawn = (page) => expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });

test.describe('Sharing: the image maker, view and compare pages', () => {
  test('No image cuts a sentence, prints one text over another, leaves an empty band, uses our own stage words or goes under the smallest text size; its footer is one line, the address: every chain, number, view, comparison of the top 20, the timeline and every news item, in all three sizes', { tag: '@fit' }, async ({ page, u, lang }) => {
    // 专页 12-10: a shared image never ends text in "…"; cards.js keeps whole sentences and records in PQCards.cuts what it
    // could not fit, and scripts/site/og_cards.js fails the deploy on any (the link-preview cards); this covers the maker's images
    test.setTimeout(480000);
    await page.goto(u('make/'));
    await drawn(page);
    // 0.7.41: a Chinese word is never split between two lines (「115 条区块 / 链里」 stood on the home page's own image): our terms and the chains' Chinese names
    const han = (re, l) => l.filter((w) => re.test(w || '')), zhWords = [...new Set(['区块链', '抗量子', '持币人', '基金会', '公钥', '私钥', '签名', ...han(/^[一-鿿]{2,3}$/, require('../../data/glossary.json').terms.flatMap((t) => t.match.zh)), ...han(/^[一-鿿]{2,}$/, require('../../data/chains.json').chains.map((c) => c.zh_name))])];
    const r = await page.evaluate(async (zhWords) => {
      const P = window.PQCards, out = [], t20 = D.chains.filter((c) => c.rank != null).sort((a, b) => a.rank - b.rank).slice(0, 20).map((c) => c.id), root = D.site_url.replace(/^https?:\/\//, '');
      const qs = ['k=gov'];
      for (const c of D.chains) qs.push(`k=chain&c=${c.id}`);
      for (const n of NUMS()) qs.push(`k=number&n=${n.id}`);
      for (const s of ['top20', 'native']) for (const g of ['stage', 'fam', 'use', 'cat']) qs.push(`k=overview&s=${s}&g=${g}`);
      for (const f of D.flash || []) qs.push(`k=flash&e=${f.slug}`);
      for (let i = 0; i + 4 <= t20.length; i++) qs.push(`k=compare&c=${t20.slice(i, i + 4).join(',')}`);
      for (let i = 1; i < t20.length; i++) qs.push(`k=compare&c=${t20[0]},${t20[i]}`);
      for (const d of mkDz()) qs.push(`k=designer&p=${d[2]}`);
      // 0.7.13: the attention chart, every range and interval
      for (const r of ['2y', '5y', 'all']) for (const i of ['w', 'm']) qs.push(`k=attention&r=${r}&i=${i}`);
      // a reader can compare any chains: 120 picks of 2 to 4 from all chains, a fixed seed, and the longest names
      const all = D.chains.map((c) => c.id); let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
      for (let k = 0; k < 120; k++) { const pick = new Set(); while (pick.size < 2 + (k % 3)) pick.add(all[Math.floor(rnd() * all.length)]); qs.push(`k=compare&c=${[...pick].join(',')}`); }
      const long = D.chains.slice().sort((a, b) => name(b).length - name(a).length).map((c) => c.id);
      qs.push(`k=compare&c=${long[0]},${long[1]}`, `k=compare&c=${long.slice(0, 4).join(',')}`);
      // our own words for the stages, and "safe" (requirement 12-16): on no image
      const JARGON = /\bstages? ?\d|\bsafe|\bsecur|阶段|原生抗量子|安全/i;
      let n = 0;
      // the home page's own link preview: the maker has no style for it, the cloud draws it with the same words and code
      const on = D.chains.filter((c) => c.stage >= 4).map((c) => c.id), home = { kind: 'page', path: '', f: { t: 'home', all: [D.chains.length, on.length], ids: on } };
      for (const q of [...qs, 'home']) for (const size of ['x', 'tg', 'og']) {
        const by = size === 'x' ? '@a_long_maker_name' : '', j = { ...(q === 'home' ? home : window.PQMK.job(q)), size, by }, id = `${q} ${size}`, floor = size === 'tg' ? 22 : 24; n++;
        await P.draw(j);
        for (const t of P.cuts) out.push(`${id}: ${t}`);
        for (const [a, b] of lang === 'zh' ? P.breaks : []) for (const w of zhWords) for (let i = 1; i < w.length; i++) if (a.endsWith(w.slice(0, i)) && b.startsWith(w.slice(i))) out.push(`${id}: 「${w}」 is split: ${a} / ${b}`);
        // no empty band taller than 22% of the image between the first and last thing drawn (the blank-band lesson, 12-10)
        if (P.band > 0.22) out.push(`${id}: empty band ${P.band}`);
        if (P.minFont < floor) out.push(`${id}: text at ${P.minFont} px, under ${floor}`);
        if (!P.foot || P.foot.lines !== 1 || !P.foot.text.startsWith(root)) out.push(`${id}: footer ${JSON.stringify(P.foot)} is not one line with the address`);
        if (/\/make\//.test((P.foot || {}).text)) out.push(`${id}: the image links to the maker`);
        // nothing but the address under the figure: no date, version, licence, source or call to action
        for (const t of P.texts.filter((t) => t !== P.foot.text)) if (JARGON.test(t) || /…|CC BY|@balance0014|\d{4}-\d\d-\d\d|github/i.test(t)) out.push(`${id}: "${t}"`);
        // no number is printed twice (the steps' own names, "Round 2", are labels, not facts; 12 月 12 日 is one date, not two numbers)
        const said = PQSay.of(j.f), nums = PQSay.plain([said.h, (Array.isArray(said.sub) ? said.sub[0] : said.sub) || ''].join(' ')).replace(/\d+\s*月\s*\d+\s*日/g, '').match(/\d[\d.,]*\d|\d{2,}/g) || [];
        if (new Set(nums).size !== nums.length) out.push(`${id}: a number appears twice: ${nums.join(' ')}`);
      }
      return { n, out };
    }, zhWords);
    expect(r.n).toBeGreaterThan(900);
    expect(r.out).toEqual([]);
  });

  test('A chain whose official wallet does not support its signatures says so in the headline, and the words of every image follow the data', async ({ page, u, lang }) => {
    await page.goto(u('make/'));
    await drawn(page);
    const out = await page.evaluate(() => {
      const bad = [];
      for (const c of D.chains) {
        const o = PQSay.of({ t: 'chain', c: mini(c) }), h = PQSay.plain(o.h), u = c.card.u;
        if (u === 'nowallet' && !/official wallet|官方钱包/.test(h)) bad.push(`${c.id}: the headline leaves out the wallet: ${h}`);
        if (u === 'notool' && !/official tool|官方工具/.test(h)) bad.push(`${c.id}: the headline leaves out the tool: ${h}`);
        if (u === 'sdk' && !/developers|开发/.test(h)) bad.push(`${c.id}: the headline leaves out who the tool is for: ${h}`);
        if (c.stage < 4 && o.tone !== 'no') bad.push(`${c.id}: not orange`);
        if (c.stage >= 4 && o.tone !== 'yes') bad.push(`${c.id}: not green`);
        if (o.fig.at !== c.stage) bad.push(`${c.id}: stands on step ${o.fig.at}, stage ${c.stage}`);
      }
      return bad;
    });
    expect(out).toEqual([]);
  });

  test('All text on the images meets WCAG AA on the ground it is drawn on (12-16)', async ({ page, u }) => {
    await page.goto(u('make/'));
    await drawn(page);
    const low = await page.evaluate(() => {
      const C = window.PQCards.colors, lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      return [['ink', C.ink], ['ink2', C.ink2], ['bold', C.bold], ['foot', C.foot], ['label', C.label], ...Object.entries(C.TONE).map(([k, v]) => [k, v[0]])].map(([k, c]) => [k, cr(c, C.bg)]).filter(([, r]) => r < 4.5);
    });
    expect(low).toEqual([]);
  });

  test('The card of the 20 largest chains holds whatever number is live: none, one, three, four or ten, with or without an official wallet (12-16)', async ({ page, u }) => {
    await page.goto(u('make/'));
    await drawn(page);
    const bad = await page.evaluate(async () => {
      const P = window.PQCards, out = [];
      const live = (n, half) => [...D.chains].filter((c) => c.rank != null).sort((a, b) => a.rank - b.rank).slice(0, 20).sort((a, b) => name(b).length - name(a).length).slice(0, n).map((c, i) => ({ id: c.id, n: name(c), s: 4, u: i >= n - half ? 'nowallet' : 'switch' }));
      for (const [n, half] of [[0, 0], [1, 0], [1, 1], [3, 0], [3, 1], [4, 0], [4, 1], [10, 2]]) for (const size of ['og', 'x', 'tg']) for (const q of ['k=number&n=top20', 'k=overview&s=top20']) {
        const j = { ...window.PQMK.job(q), size }, id = `${n} live, ${half} without a wallet, ${q}, ${size}`; j.f = { ...j.f, can: live(n, half) };
        await P.draw(j);
        out.push(...P.cuts.map((t) => `${id}: ${t}`), ...PQSay.faults(PQSay.of(j.f)).map((t) => `${id}: ${t}`));
        if (P.band > 0.22) out.push(`${id}: empty band ${P.band}`);
        if (P.minFont < (size === 'tg' ? 22 : 24)) out.push(`${id}: text at ${P.minFont} px`);
        if (!P.foot || P.foot.lines !== 1) out.push(`${id}: the footer is not one line`);
      }
      return out;
    });
    expect(bad).toEqual([]);
  });

  test('/make/ with "Pick my own" and no chain yet: an empty state, with no image, text, link or button left from before (12-16)', async ({ page, u, lang }) => {
    for (const [q, n] of [['k=overview&s=pick', 1], ['k=compare&c=bitcoin', 2], ['k=chain', 1]]) {
      await page.goto(u('make/?k=chain&c=ethereum'));
      await drawn(page);
      await page.goto(u(`make/?${q}`));
      if (q === 'k=chain') { // this style opens with a chain: take it off
        await drawn(page);
        await page.locator('#mk-on .chip-x').first().click();
      }
      await expect(page.locator('#mk-none'), q).toBeVisible();
      await expect(page.locator('#mk-none')).toContainText(lang === 'zh' ? `至少加 ${n} 条` : n === 1 ? 'Add a chain' : `at least ${n} chains`);
      await expect(page.locator('#mk-cv')).toBeHidden();
      await expect(page.locator('#mk-wait')).toBeHidden();
      await expect(page.locator('#mk-land-p')).toBeHidden();
      expect(await page.locator('#mk-text').inputValue(), q).toBe('');
      for (const id of ['mk-dl', 'mk-copy-t']) await expect(page.locator(`#${id}`)).toBeDisabled();
      for (const id of ['mk-x', 'mk-tg']) expect(await page.locator(`#${id}`).getAttribute('href'), `${q} ${id}`).toBe(null);
    }
    // the same when the reader switches to "Pick my own" on the page; adding a chain brings everything back
    await page.goto(u('make/?k=overview'));
    await drawn(page);
    await page.locator('[data-mk="scope"][data-v="pick"]').click();
    await expect(page.locator('#mk-none')).toBeVisible();
    await page.locator('#mk-q').fill('Bitcoin');
    await page.locator('#mk-q').dispatchEvent('change');
    await drawn(page);
    await expect(page.locator('#mk-none')).toBeHidden();
    await expect(page.locator('#mk-cv')).toBeVisible();
    await expect(page.locator('#mk-text')).toHaveValue(/post-quantum-blockchains/);
    await expect(page.locator('#mk-x')).toHaveAttribute('href', /intent\/post/);
  });

  test('/make/ draws each of the eight styles in both sizes with legible text, and the address reopens the same image', async ({ page, u }) => {
    await page.goto(u('make/'));
    await drawn(page);
    expect(await canvas(page)).toEqual([1200, 675]);
    const styles = [['overview', ''], ['overview', '&g=fam'], ['overview', '&s=native&g=use'], ['number', '&n=use'], ['flash', ''], ['gov', ''], ['compare', '&c=bitcoin,ethereum,solana'], ['compare', '&c=bitcoin,ethereum,solana,xrp-ledger'], ['designer', '&p=jintai-ding'], ['chain', '&c=bitcoin'], ['attention', '&r=5y&i=m'],
      ['said', '&c=algorand'], ['said', '&t=light&c=solana'], ['steps', '&c=bitcoin,ethereum,solana,xrp-ledger'], ['steps', '&t=light&c=bitcoin,bnb-chain,solana,algorand,qrl']]; // 0.7.37
    for (const [k, extra] of styles) {
      for (const z of ['x', 'tg']) {
        await page.goto(u(`make/?k=${k}${extra}&z=${z}`));
        await drawn(page);
        // X: landscape 16:9; Telegram: square (专页 12-10)
        expect(await canvas(page), `${k}${extra} ${z}`).toEqual(z === 'x' ? [1200, 675] : [1080, 1080]);
        // never under 2% of the width: 24 px on the 1200 landscape, 22 on the 1080 square
        expect(await page.evaluate(() => window.PQCards.minFont), `${k}${extra} ${z}: smallest text`).toBeGreaterThanOrEqual(z === 'x' ? 24 : 22);
        const q = new URL(page.url()).searchParams;
        expect(q.get('k'), 'the style stays in the address').toBe(k);
        if (extra.includes('c=')) expect(q.get('c'), 'the chains stay in the address').toBe(extra.split('c=')[1]);
        expect(q.get('t'), 'the light ground stays in the address').toBe(extra.includes('t=light') ? 'light' : null);
      }
    }
    // an address made before the six styles opens the same image under its new name
    await page.goto(u('make/?k=tier&s=top20'));
    await drawn(page);
    await expect(page).toHaveURL(/[?&]k=overview\b/);
    // a choice made on the page goes into the address; reloading shows the same choice
    await page.goto(u('make/'));
    await drawn(page);
    await page.locator('[data-mk="size"][data-v="tg"]').click();
    await expect(page).toHaveURL(/[?&]z=tg\b/);
    await page.locator('[data-mk="group"][data-v="cat"]').click();
    await expect(page).toHaveURL(/[?&]g=cat\b/);
    await page.locator('#mk-by').fill('@alice');
    await page.locator('#mk-by').blur();
    await expect(page).toHaveURL(/[?&]by=%40alice\b/);
    await page.reload();
    await drawn(page);
    expect(await canvas(page)).toEqual([1080, 1080]);
    await expect(page.locator('#mk-by')).toHaveValue('@alice');
  });

  test('Every ready text starts with the conclusion, uses plain words and fits one post on X: every chain, number, news item, view and comparison', async ({ page, u, lang }) => {
    // 12-16: at most 280 as X counts: a link is 23 characters, a Chinese character is 2
    await page.goto(u('make/'));
    await drawn(page);
    const bad = await page.evaluate(() => {
      const t20 = D.chains.filter((c) => c.rank != null).sort((a, b) => a.rank - b.rank).slice(0, 20).map((c) => c.id), qs = ['k=gov'];
      for (const c of D.chains) qs.push(`k=chain&c=${c.id}`);
      for (const n of NUMS()) qs.push(`k=number&n=${n.id}`);
      for (const f of D.flash || []) qs.push(`k=flash&e=${f.slug}`);
      for (const s of ['top20', 'native']) for (const g of ['stage', 'fam', 'use', 'cat']) qs.push(`k=overview&s=${s}&g=${g}`);
      qs.push(`k=overview&s=pick&c=${t20.slice(0, 12).join(',')}`);
      for (let i = 0; i + 4 <= t20.length; i++) qs.push(`k=compare&c=${t20.slice(i, i + 4).join(',')}`, `k=compare&c=${t20.slice(i, i + 3).join(',')}`);
      for (const r of ['2y', '5y', 'all']) for (const i of ['w', 'm']) qs.push(`k=attention&r=${r}&i=${i}`); // the link carries the range after a #, which is not a hashtag in the text
      for (const id of Object.keys(D.said)) qs.push(`k=said&c=${id}`); // 0.7.37
      for (let i = 0; i + 5 <= t20.length; i++) for (const n of [2, 3, 4, 5]) qs.push(`k=steps&c=${t20.slice(i, i + n).join(',')}`);
      const out = [];
      for (const q of qs) {
        const { text, land, cap, url } = window.PQMK.text(q), bare = text.replace(land, ''), first = bare.split('\n')[0];
        // counted here on its own, not with the site's counter (say.js)
        const n = [...bare].reduce((k, ch) => k + (/[\u0000-\u10ff\u2000-\u200d\u2010-\u201f\u2032-\u2037]/.test(ch) ? 1 : 2), 0) + url;
        if (cap !== 280 || url !== 23) out.push(`${q}: counts to ${cap}, a link as ${url}`);
        if (!/[.。?？]$/.test(first)) out.push(`${q}: does not start with a whole sentence: ${first}`);
        if (/\bstages? ?\d|\bsafe|\bsecur|阶段|原生抗量子|安全/i.test(bare)) out.push(`${q}: site wording: ${text}`);
        if (/…/.test(text) || /\$/.test(text.replace(/\$[A-Z]{1,6}\b/g, ''))) out.push(`${q}: cut or with a stray $: ${text}`);
        if (PQSay.of(window.PQMK.job(q).f).post !== bare.trimEnd()) out.push(`${q}: the text and the image are not from the same facts`);
        if (!text.includes(land)) out.push(`${q}: the link is missing`);
        if (n > cap) out.push(`${q}: ${n} > ${cap}: ${text}`);
        if (/[「」『』【】→#]|——|……/.test(bare)) out.push(`${q}: banned punctuation: ${text}`);
        if (/[?？][:：]/.test(text)) out.push(`${q}: "?:" in ${text}`);
        if (/\/make\//.test(land) || /\/make\//.test(text)) out.push(`${q}: sends the viewer to the maker, not the answer: ${land}`);
      }
      return out;
    });
    expect(bad).toEqual([]);
  });

  test('/make/: the ready text keeps to the length and punctuation rules in every style', async ({ page, u, lang }) => {
    for (const q of ['k=overview&s=top20', 'k=overview&s=top20&g=fam', 'k=number&n=top20', 'k=number&n=expo-bitcoin', 'k=flash', 'k=gov', 'k=compare&c=bitcoin,ethereum,qrl,pearl', 'k=compare&c=bnb-chain,solana,near', 'k=chain&c=pearl', 'k=attention&r=5y&i=m', 'k=attention&r=all', 'k=said&c=algorand', 'k=said&c=ethereum', 'k=steps&c=bitcoin,ethereum,solana', 'k=steps&c=bitcoin,bnb-chain,solana,algorand,qrl']) {
      await page.goto(u(`make/?${q}`));
      await drawn(page);
      const text = await page.locator('#mk-text').inputValue();
      const link = await page.locator('#mk-land').getAttribute('href');
      expect(text, `${q}: the link is in the text`).toContain(link);
      // at most 280 as X counts it: a Chinese character 2, the link 23
      expect([...text.replace(link, '')].reduce((n, ch) => n + (ch.codePointAt(0) > 0x10ff && !/[\u2010-\u201f]/.test(ch) ? 2 : 1), 0) + 23, `${q}: length`).toBeLessThanOrEqual(280);
      expect(text.replace(link, ''), `${q}: no 「」『』【】, ——, …… or →, no hashtags`).not.toMatch(/[「」『』【】→#]|——|……/);
      // 0.7.36: a space between Chinese and Latin letters or numbers, also where two parts of the sentence meet ("BNB Chain还在提案")
      if (lang === 'zh') expect(text.replace(link, '').match(/[㐀-鿿][A-Za-z0-9]|[A-Za-z0-9][㐀-鿿]/g), `${q}: a space between Chinese and Latin`).toBeNull();
      // the link opens the page in the same language
      expect(link.includes('/post-quantum-blockchains/zh/'), `${q}: language of the link`).toBe(lang === 'zh');
    }
  });

  test('The news moment and the project team: ready images on /changes/ and the chain page, the badge code on every chain page', async ({ page, u, request }) => {
    await page.goto(u('chains/bitcoin/'));
    const team = page.locator('#d-team');
    await expect(team).toBeVisible();
    // 0.7.29: on a phone the section is a closed fold with its heading and count; a tap opens it
    if (!(await team.locator('details').evaluate((d) => d.open))) await team.locator('summary').click();
    await expect(team.locator('img[src*="/badges/"]')).toBeVisible();
    await expect(team.locator('a[href*="make/?k="]')).toHaveCount(1);
    expect(await team.innerText(), 'stage names only').not.toMatch(/certif|secure|rat(ed|ing)|认证|安全|评级/i);
    // the badge code has one home, the Share menu's embed section: the team's button opens it with the HTML and Markdown
    await team.locator('a.tm-code').click();
    await expect(page.locator('#d-embed')).toHaveAttribute('open', '');
    await expect(page.locator('#d-embed pre').first()).toBeVisible();
    const code = (await page.locator('#d-embed pre').allTextContents()).join('\n');
    expect(code, 'HTML').toContain('<img');
    expect(code, 'Markdown').toContain('](https://');
    await page.goto(u('changes/'));
    const fl = page.locator('.card.flash');
    if (!(await fl.count())) return; // no stage change or milestone in the last 7 days of the data
    const img = await fl.locator('a.fl-dl').first().getAttribute('href');
    if (!process.env.E2E_NO_IMAGES) { // a local build has no pictures: only the cloud draws them
      const r = await request.get(new URL(img, page.url()).href);
      expect(r.status(), img).toBe(200);
      expect(r.headers()['content-type']).toContain('image/png');
    }
    // the same item on its chain's page
    const chain = await fl.locator('th a[href*="/chains/"]').first().getAttribute('href');
    await page.goto(new URL(chain, page.url()).href);
    await expect(page.locator('.card.flash a.fl-dl')).toHaveCount(2);
  });

  test('/make/: the ready text links to the page the image shows, the download is a PNG and counts one image made', async ({ page, u, lang }) => {
    await page.goto(u('make/?k=chain&c=bitcoin'));
    await drawn(page);
    const site = `https://balance0014.github.io/post-quantum-blockchains/${lang === 'zh' ? 'zh/' : ''}`;
    await expect(page.locator('#mk-text')).toHaveValue(new RegExp(`${site.replace(/\./g, '\\.')}chains/bitcoin/`));
    const x = new URL(await page.locator('#mk-x').getAttribute('href'));
    expect(x.origin + x.pathname).toBe('https://x.com/intent/post');
    expect(x.searchParams.get('text'), 'the address is not in the text').not.toMatch(/https?:|balance0014\.github\.io/);
    expect(x.searchParams.get('url'), 'the address, once, in its own value, plain').toBe(`${site}chains/bitcoin/`);
    expect(x.searchParams.get('text')).toContain('\n');
    const dl = page.waitForEvent('download');
    await page.locator('#mk-dl').click();
    expect((await dl).suggestedFilename()).toMatch(/\.png$/);
    // 专页 12-10: every way out counts, by style and by how it left (/_/made/<style>/<kind>/), and each marker page exists
    await expect(page.locator('iframe[src$="/_/made/chain/download/"]')).toHaveCount(1);
    await page.locator('#mk-copy-t').click();
    await expect(page.locator('iframe[src$="/_/made/chain/text/"]')).toHaveCount(1);
    await page.evaluate(() => { const a = document.getElementById('mk-x'); a.removeAttribute('target'); a.addEventListener('click', (e) => e.preventDefault(), { once: true }); });
    await page.locator('#mk-x').click();
    await expect(page.locator('iframe[src$="/_/made/chain/x/"]')).toHaveCount(1);
    for (const m of ['chain/download', 'chain/text', 'chain/x', 'page/link', 'flash/download']) expect((await page.request.get(`_/made/${m}/`)).status(), m).toBe(200);
  });

  test('/make/: Download saves the PNG shown and Copy puts the ready text (and, where the browser can, the image) on the clipboard (12-10 audit)', async ({ page, u, browserName, context }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(u('make/?k=chain&c=bitcoin'));
    await drawn(page);
    const dl = page.waitForEvent('download');
    await page.locator('#mk-dl').click();
    const d = await dl;
    expect(d.suggestedFilename()).toBe('post-quantum-chain-x.png');
    const b = require('fs').readFileSync(await d.path());
    expect(b.subarray(0, 8).toString('hex'), 'a PNG').toBe('89504e470d0a1a0a');
    expect([b.readUInt32BE(16), b.readUInt32BE(20)], 'the size shown').toEqual(await canvas(page));
    await page.locator('#mk-copy-t').click();
    if (browserName === 'chromium') {
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await page.locator('#mk-text').inputValue());
      await expect(page.locator('#mk-copy')).toBeVisible();
      await page.locator('#mk-copy').click();
      /* the copy finishes when the button says so: canvas to PNG and the clipboard write are asynchronous */
      await expect(page.locator('#mk-copy')).toHaveText(/Image copied|图片已复制/);
      expect(await page.evaluate(async () => { const [it] = await navigator.clipboard.read(); return it.types.includes('image/png') ? (await it.getType('image/png')).size : 0; })).toBeGreaterThan(10000);
    }
  });

  test('/make/: "Stage change" keeps the chain already chosen when it has one, else says why it shows another (12-10 audit)', async ({ page, u }) => {
    await page.goto(u('make/?k=flash'));
    await drawn(page);
    const slugs = await page.locator('#mk-fl option').evaluateAll((os) => os.map((o) => o.value));
    test.skip(!slugs.length, 'no stage change in the data');
    const idOf = (s) => s.replace(/-\d{4}-\d\d-\d\d(-p[0-9a-f]{6})?$/, ''), has = new Set(slugs.map(idOf)); // a progress item: <chain>-<date>-p<hex> (0.7.8 item 13)
    const a = idOf(slugs[slugs.length - 1]);
    const b = ['bitcoin', 'ethereum', 'tron', 'dogecoin', 'monero'].find((c) => !has.has(c));
    await page.goto(u(`make/?k=chain&c=${a}`));
    await drawn(page);
    await page.locator('[data-mk="kind"][data-v="flash"]').click();
    await drawn(page);
    expect(idOf(await page.locator('#mk-fl').inputValue()), 'the same chain').toBe(a);
    await expect(page.locator('#mk-fl-n')).toBeHidden();
    await page.goto(u(`make/?k=chain&c=${b}`));
    await drawn(page);
    const nm = (await page.locator('#mk-on .chip-x').first().textContent()).replace(/\s*×$/, '').trim();
    await page.locator('[data-mk="kind"][data-v="flash"]').click();
    await drawn(page);
    await expect(page.locator('#mk-fl')).toHaveValue(slugs[0]);
    await expect(page.locator('#mk-fl-n')).toBeVisible();
    await expect(page.locator('#mk-fl-n')).toContainText(nm);
    await choose(page, '#mk-fl', slugs[0]);
    await expect(page.locator('#mk-fl-n')).toBeHidden();
    // 0.7.41: the same when the address itself asks for a chain, or for an item that has gone since: its newest item, else the reason
    for (const q of [`k=flash&c=${b}`, `k=flash&e=${b}-2026-01-02`]) {
      await page.goto(u(`make/?${q}`));
      await drawn(page);
      await expect(page.locator('#mk-fl'), q).toHaveValue(slugs[0]);
      await expect(page.locator('#mk-fl-n'), q).toContainText(nm);
    }
    await page.goto(u(`make/?k=flash&c=${a}`));
    await drawn(page);
    expect(idOf(await page.locator('#mk-fl').inputValue()), 'the chain the address asks for').toBe(a);
    await expect(page.locator('#mk-fl-n')).toBeHidden();
  });

  test('/make/ on a phone: changing the size moves neither the page nor the button under the finger (12-10 audit)', { tag: '@fit' }, async ({ page, u, isMobile }) => {
    test.skip(!isMobile, 'phones: the image sits above the choices');
    await page.goto(u('make/?k=chain&c=bitcoin'));
    await drawn(page);
    for (const z of ['tg', 'x', 'tg']) {
      const btn = page.locator(`[data-mk="size"][data-v="${z}"]`);
      await btn.scrollIntoViewIfNeeded();
      const y0 = await page.evaluate(() => scrollY), t0 = (await btn.boundingBox()).y, h0 = (await page.locator('#mk-cv-box').boundingBox()).height;
      await btn.click();
      await expect.poll(() => canvas(page)).toEqual(z === 'tg' ? [1080, 1080] : [1200, 675]);
      await drawn(page);
      expect(Math.abs((await page.evaluate(() => scrollY)) - y0), `${z}: the page scrolled`).toBeLessThanOrEqual(1);
      expect(Math.abs((await btn.boundingBox()).y - t0), `${z}: the button moved`).toBeLessThanOrEqual(1);
      expect(Math.abs((await page.locator('#mk-cv-box').boundingBox()).height - h0), `${z}: the image box changed height`).toBeLessThanOrEqual(1);
    }
  });

  test('/make/ on a phone: the image stays in view while a style is chosen, covers no choice, and lets go while something is typed (0.7.36)', { tag: '@fit' }, async ({ page, u, isMobile }) => {
    test.skip(!isMobile, 'phones: the choices are under the image');
    await page.goto(u('make/?k=chain&c=bitcoin'));
    await drawn(page);
    const cv = page.locator('#mk-cv-box'), shown = () => page.evaluate(() => { const r = document.getElementById('mk-cv-box').getBoundingClientRect(), h = document.querySelector('.top').getBoundingClientRect().bottom; return r.top >= h - 2 && r.bottom <= innerHeight; });
    for (const k of ['compare', 'gov', 'chain']) {
      const b = page.locator(`[data-mk="kind"][data-v="${k}"]`);
      await b.focus(); await b.scrollIntoViewIfNeeded();
      expect(await b.evaluate((x) => { const r = x.getBoundingClientRect(); return x.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), `${k}: the button is not under the image`).toBe(true);
      await b.click(); await drawn(page);
      await expect.poll(shown, { message: `${k}: the changed image is on the screen` }).toBe(true);
    }
    await page.locator('#mk-by').focus();
    expect(await cv.evaluate((x) => getComputedStyle(x).position), 'room for the keyboard').toBe('relative');
  });

  test('A chain listed in the last 14 days carries the "New" tag on its page (a fixture: listed today)', async ({ page, u }) => {
    // no chain of the 20 largest is new, and the real dates age out: the fixture marks Bitcoin as listed on the data's date.
    // The image says one thing (12-16 design), so the tag is on the page only
    await page.goto(u('make/'));
    await drawn(page);
    expect(await page.evaluate(() => { const c = D.chains.find((x) => x.id === 'bitcoin'), was = c.listed; c.listed = D.asof; const t = newTag(c); c.listed = was; return t; })).toContain('class="newb"');
  });

  test('A picked overview links to its own result, /view/?c=, on one line; that page shows exactly those chains (专页 12-10)', async ({ page, u, lang }) => {
    await page.goto(u('make/?k=overview&s=pick&c=btc,eth,sol,qrl,ada'));
    await drawn(page);
    for (const z of ['x', 'tg']) {
      const foot = await page.evaluate(async (z) => { await window.PQCards.draw({ ...window.PQMK.job('k=overview&s=pick&c=bitcoin,ethereum,solana,qrl,cardano'), size: z }); return window.PQCards.foot; }, z);
      expect(foot.lines).toBe(1);
      expect(foot.text).toMatch(/\/view\/\?c=btc,eth,sol,qrl,ada$/);
    }
    await page.goto(u('view/?c=btc,eth,sol,qrl,ada'));
    await expect(page.locator('h1')).toContainText(lang === 'zh' ? '比特币' : 'Bitcoin');
    await expect(page.locator('h1')).toContainText('QRL');
    // 0.7.38: the tab says what the heading says; an app's link preview reads the served page, the same for every list, so its title counts no chains
    const plain = (s) => s.replace(/[\u2060\u200b]/g, '').replace(/\s+/g, ' ').trim(); // a heading carries invisible marks for its line breaks, and a browser squeezes a title's spaces
    expect(plain(await page.title())).toBe(plain(await page.locator('h1').textContent()));
    const served = await (await page.request.get(u('view/?c=btc,eth,sol,qrl,ada'))).text();
    for (const k of ['property="og:title"', 'name="twitter:title"']) expect(served.match(new RegExp(`<meta ${k} content="([^"]+)"`))[1]).not.toMatch(/\d|All |全部/);
  });

  test('Lines break only between Chinese words, never between a number and its unit or a label and its number (专页 12-10)', { tag: '@fit' }, async ({ page, u }) => {
    await page.goto(u('make/'));
    await drawn(page);
    const bad = await page.evaluate(() => {
      const seg = new Intl.Segmenter('zh', { granularity: 'word' }), out = [];
      for (const t of ['暂无抗量子签名方案', '余额最大的 1,000 个账户里有 2,050 万枚 ETH', '604 万枚 BTC（占已发行量的 30.2%）', '20.5 million ETH in the 1,000 largest accounts', '6.04 million BTC (30.2% of issued supply)',
        'Basis: no post-quantum signature on mainnet (stage 2)', '依据：主网没有抗量子签名（阶段 2）', 'Bitcoin · Stage 2 · Proposal',
        'CIP-0206 runs on a public testnet; see #113, BIP-360, BIP 360 and ML-DSA-65 in data v0.7.5', 'CIP-0206 在公开测试网上运行，见 #113、BIP-360 和 ML-DSA-65，数据版本 v0.7.5']) {
        const starts = new Set([...seg.segment(t)].map((g) => g.index));
        for (let wd = 40; wd <= 600; wd += 6) { const ls = window.PQCards.wrapAt(t, wd); let off = 0;
          for (let i = 0; i < ls.length - 1; i++) { off = t.indexOf(ls[i + 1], off + ls[i].length - 1); const a = t.slice(0, off).trimEnd(), b = t.slice(off);
            if (/[一-鿿]$/.test(a) && /^[一-鿿]/.test(b) && !starts.has(off)) out.push(`${t} @${wd}: inside a word: ${ls[i]} | ${ls[i + 1]}`);
            if (/\d$/.test(a) && /^([万亿千百枚个条项年月日天倍%％]|million|billion)/.test(b)) out.push(`${t} @${wd}: number and unit apart: ${ls[i]} | ${ls[i + 1]}`);
            if (/[万亿千百]$/.test(a) && /^[枚个条]/.test(b)) out.push(`${t} @${wd}: unit split: ${ls[i]} | ${ls[i + 1]}`);
            if (/(?:[Ss]tage|阶段|BIP)$/.test(a) && /^[#v]?\d/.test(b)) out.push(`${t} @${wd}: label and number apart: ${ls[i]} | ${ls[i + 1]}`);
            if (/[（「(]$/.test(a)) out.push(`${t} @${wd}: a line ends in an opening bracket: ${ls[i]} | ${ls[i + 1]}`); }
          for (const id of ['#113', 'BIP-360', 'CIP-0206', 'ML-DSA-65', 'v0.7.5', '(stage 2)', '（阶段 2）']) if (t.includes(id) && !ls.some((l) => l.includes(id))) out.push(`${t} @${wd}: "${id}" split: ${ls.join(' | ')}`); } }
      return out; });
    expect(bad).toEqual([]);
  });

  test('A comparison of 2 to 4 chains, long names too, fits 16:9 as well as the square (12-16 design)', { tag: '@fit' }, async ({ page, u }) => {
    for (const c of ['dash,xcoin,kcc', 'bitcoin,ethereum,solana,xrp-ledger', 'kcc,gate-layer']) {
      await page.goto(u(`make/?k=compare&c=${c}&z=x`));
      await drawn(page);
      await expect(page.locator('[data-mk="size"][data-v="x"]')).toBeEnabled();
      await expect(page.locator('[data-mk="size"][data-v="x"]')).toHaveAttribute('aria-checked', 'true');
      expect(await canvas(page)).toEqual([1200, 675]);
      expect(await page.evaluate(() => window.PQCards.cuts), c).toEqual([]);
    }
  });

  test('A filter view has a page of its own at a real path, out of search engines, listing exactly its chains', async ({ page, u }) => {
    await page.goto(u('view/stage-4/'));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    const n = await page.locator('table.ledger tbody tr').count();
    expect(n).toBeGreaterThan(0);
    await expect(page.locator('h1')).toContainText(String(n));
    // the general page shows the same chains for the same filter
    await page.goto(u('view/?stage=4'));
    await expect(page.locator('table.ledger tbody tr')).toHaveCount(n);
    await page.goto(u('view/top-20/'));
    await expect(page.locator('table.ledger tbody tr')).toHaveCount(20);
  });

  test('A comparison: every top-20 pair at a real path; up to four chains on the general page; removing one updates the link', async ({ page, u }) => {
    await page.goto(u('compare/avalanche-vs-sui/'));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(2);
    // 0.7.30: so is a pair among the six largest chains, which has its own title
    await page.goto(u('compare/bitcoin-vs-ethereum/'));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(2);
    await page.goto(u('compare/?c=bitcoin,ethereum,solana'));
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(3);
    await page.locator('.chip-x[data-rm="solana"]').click();
    await expect(page).toHaveURL(/[?&]c=bitcoin,ethereum$/);
    await expect(page.locator('table.cmp thead th[scope="col"] a')).toHaveCount(2);
  });

  test('"Report an error" opens the correction form with the chain, the page and its stage filled in', async ({ page, u, lang }) => {
    await page.goto(u('chains/bitcoin/'));
    const href = await page.locator('.wy-foot a[target]').getAttribute('href');
    const q = new URL(href).searchParams;
    expect(q.get('template')).toBe(lang === 'zh' ? 'correction-zh.yml' : 'correction.yml');
    expect(q.get('project')).toBe('Bitcoin (id: bitcoin)');
    expect(q.get('claim')).toContain(`/post-quantum-blockchains/${lang === 'zh' ? 'zh/' : ''}chains/bitcoin/`);
    // 专页 12-10: the chain page also opens "Missing or misplaced?" with the chain picked; /fix/?c= takes an id or the short
    // id an image prints, names the chain and fills its correction form
    await expect(page.locator('.answer a[href*="template=correction"], .answer a[href*="/fix/"]'), '0.7.14: one link into the correction form, not two').toHaveCount(1);
    await page.goto(u('fix/?c=btc'));
    await expect(page.locator('#fx-on')).toContainText(lang === 'zh' ? '比特币' : 'Bitcoin');
    expect(new URL(await page.locator('#fx-fix').getAttribute('href')).searchParams.get('project')).toBe('Bitcoin (id: bitcoin)');
    await page.goto(u('fix/'));
    await expect(page.locator('.fx-two a[href*="template=new-project"]')).toHaveCount(1);
    await expect(page.locator('.fx-two a[href*="template=correction"]')).toHaveCount(1);
  });

  test('An old link marked ?via=x still counts once and the marker leaves the address bar', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/?via=x'));
    await expect(page).toHaveURL(/\/chains\/bitcoin\/$/);
    await expect(page.locator('iframe[src$="/_/from/x/"]')).toHaveCount(1);
    await page.goto(u('chains/bitcoin/'));
    await expect(page.locator('iframe[src*="/_/from/"]')).toHaveCount(0);
  });

  // 0.7.32: a letter to a project or an author links with ?via=mail, on any page and beside what the address already says; the visit counts
  // once under from/mail, nothing about the reader goes along, and the address left in the bar is the plain one
  test('A link from a letter (?via=mail) counts one visit to its own marker page and leaves the plain address', async ({ page, u, request, baseURL }) => {
    const sent = [];
    page.on('request', (r) => { if (/\/_\//.test(r.url())) sent.push([r.method(), new URL(r.url()).pathname + new URL(r.url()).search]); });
    for (const [link, left] of [['?via=mail', ''], ['chains/bitcoin/?via=mail', 'chains/bitcoin/'], ['compare/?c=bitcoin,ethereum&via=mail#cmp', 'compare/?c=bitcoin%2Cethereum#cmp']]) {
      sent.length = 0;
      await page.goto(u(link));
      await expect.poll(() => sent.length, { message: link }).toBe(1);
      expect(sent[0][0]).toBe('GET');
      expect(sent[0][1], 'the marker page, with nothing added').toMatch(/\/_\/from\/mail\/$/);
      expect(decodeURIComponent(page.url())).toBe(decodeURIComponent(new URL(u(left), baseURL).href));
    }
    const marker = await request.get('_/from/mail/');
    expect(marker.status(), 'the marker page is on the site').toBe(200);
    expect(await marker.text()).toContain('noindex');
    await page.goto(u('chains/bitcoin/?via=letter')); // a word that is not one of the three counts nothing
    await expect(page.locator('iframe[src*="/_/from/"]')).toHaveCount(0);
  });
});

// 0.7.8 item 13 (专页 12-10): News gives something to post every day; Back undoes one choice at a time; the other language
// keeps every choice
test.describe('/make/: News, Back and the other language (0.7.8 item 13)', () => {
  test('News: stage changes of the last 30 days and new progress of the last 7, in two groups; a progress item opens with its own line and source', async ({ page, u, lang }) => {
    await page.goto(u('make/?k=flash'));
    await drawn(page);
    const D = await page.evaluate(() => window.PQ), zh = lang === 'zh';
    const ago = (d) => (Date.parse(`${D.release.date}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 864e5;
    const stage = D.flash.filter((f) => f.kind === 'stage' && !f.old) /* old: only its own address opens it */, news = D.flash.filter((f) => f.kind === 'event');
    for (const f of stage) expect(ago(f.date), f.slug).toBeLessThan(30);
    // 0.7.39: a change is dated by the day it happened, never the day we changed our record; the picture and the text say that day, and what happened
    for (const f of stage) {
      const said = await page.evaluate((e) => { const o = PQSay.of(PQMK.job(`k=flash&e=${e}`).f); return { sub: [].concat(o.sub).join(' '), text: PQMK.text(`k=flash&e=${e}`).text }; }, f.slug), [, m, d] = f.date.split('-').map(Number);
      const day = zh ? `${m} 月 ${d} 日` : `${d} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]}`;
      expect(said.sub, `${f.slug}: the picture`).toContain(day);
      if (f.nd) expect(said.sub, `${f.slug}: a day we only found it on says so`).toMatch(/查到|Found on/);
      else expect(said.text, `${f.slug}: the text`).toContain(day);
      if (f.news && f.to < 4) expect(said.text.toLowerCase(), `${f.slug}: what happened`).toContain(f.news[lang].slice(1).toLowerCase());
    }
    for (const f of news) {
      expect(ago(f.date), f.slug).toBeLessThan(7);
      expect(f.url, `${f.slug}: a progress item has its source`).toMatch(/^https?:\/\//);
      expect(f.slug, 'a fixed address: <chain>-<date>-p<6 hex>').toBe(`${f.id}-${f.date}-p${f.slug.slice(-6)}`);
      expect(stage.some((s) => s.id === f.id && s.date === f.date), `${f.slug} is not a stage change listed twice`).toBe(false);
    }
    expect(await page.locator('[data-mk="kind"][data-v="flash"]').textContent()).toBe(zh ? '快讯' : 'News');
    const groups = await page.locator('#mk-fl optgroup').evaluateAll((gs) => gs.map((g) => [g.label, g.querySelectorAll('option').length]));
    expect(groups).toEqual([[zh ? '阶段变化' : 'Stage change', stage.length], [zh ? '新进展' : 'New progress', news.length]].filter(([, n]) => n));
    test.skip(!news.length, 'no new progress in the last 7 days of the data');
    test.setTimeout(240_000 + news.length * 5_000); // a busy week has 20 and more: each is chosen, drawn and its two pictures asked for
    for (const f of news) {
      await choose(page, '#mk-fl', f.slug);
      await drawn(page);
      await expect(page).toHaveURL(new RegExp(`[?&]e=${f.slug}(&|$)`));
      const text = await page.locator('#mk-text').inputValue();
      const nm = await page.evaluate((id) => { const c = window.PQ.chains.find((x) => x.id === id); return document.documentElement.lang.startsWith('zh') && c.zh_name ? c.zh_name : c.name; }, f.id);
      // it opens with the chain and, in one plain sentence, what is new and when; the link carries the item and its source
      const short = nm.replace(/ (Protocol|Network)$/, ''), first = text.split('\n')[0], [, m, d] = f.date.split('-').map(Number);
      expect([short, await page.evaluate((id) => window.PQ.chains.find((x) => x.id === id).name, f.id)].some((w) => first.includes(w)), first).toBe(true); // a news sentence may use the name the project itself uses (Dash, not 达世币)
      // 0.7.16: the line opens with who it is for ("Holding ZEC?"), the chain's name follows in the same line
      expect(first, f.slug).toContain(zh ? `${m} 月 ${d} 日` : `${d} ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]}`);
      expect(text, `${f.slug}: no stage moved`).not.toMatch(/took a step|往前走了一步/);
      expect(await page.evaluate(() => window.PQCards.cuts.length), f.slug).toBe(0);
      // its ready images are drawn at deploy at their fixed address
      if (!process.env.E2E_NO_IMAGES) for (const z of ['x', 'tg']) expect((await page.request.get(new URL(`${D.base}flash/${lang}/${f.slug}-${z}.png`, page.url()).href)).status(), `${f.slug} ${z}`).toBe(200);
    }
  });

  test('Back (one rule): the first choice is a step, later ones replace it; one Back returns the controls and the image to arrival, the next leaves /make/', async ({ page, u }) => {
    await page.goto(u(''));
    await page.goto(u('make/?k=overview'));
    await drawn(page);
    const start = new URL(page.url()).search;
    const qs = () => new URL(page.url()).searchParams;
    await page.locator('[data-mk="kind"][data-v="number"]').click();
    await expect.poll(() => qs().get('k')).toBe('number');
    await page.locator('[data-mk="size"][data-v="tg"]').click();
    await expect.poll(() => qs().get('z')).toBe('tg');
    await drawn(page);
    const n0 = qs().get('n') || 'top20', n1 = await page.locator('#mk-num option').evaluateAll((os, n) => os.map((o) => o.value).find((v) => v !== n), n0);
    await choose(page, '#mk-num', n1);
    await expect.poll(() => qs().get('n')).toBe(n1);
    const n = await page.evaluate(() => history.length);
    // a name typed slowly, one key at a time
    await page.locator('#mk-by').pressSequentially('@abc', { delay: 450 });
    await expect.poll(() => qs().get('by')).toBe('@abc');
    await drawn(page);
    const chosen = new URL(page.url()).search;
    expect(await page.evaluate(() => history.length), 'four choices and a typed name took one entry in all').toBe(n);
    // Back: the page as it was on arrival, in the address, the controls and the image
    await page.goBack();
    await expect.poll(() => new URL(page.url()).search).toBe(start);
    await expect(page.locator('#mk-by')).toHaveValue('');
    await expect(page.locator('#mk-num')).toHaveValue(n0 === 'top20' ? await page.locator('#mk-num').inputValue() : n0);
    await expect(page.locator('[data-mk="kind"][data-v="overview"]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('[data-mk="size"][data-v="x"]')).toHaveAttribute('aria-checked', 'true');
    await drawn(page);
    expect(await page.locator('#mk-cv').evaluate((c) => [c.width, c.height]), 'the image is back at 16:9').toEqual([1200, 675]);
    // Forward: every choice is back
    await page.goForward();
    await expect.poll(() => new URL(page.url()).search).toBe(chosen);
    await expect(page.locator('#mk-by')).toHaveValue('@abc');
    await expect(page.locator('[data-mk="kind"][data-v="number"]')).toHaveAttribute('aria-checked', 'true');
    await page.goBack();
    await expect.poll(() => new URL(page.url()).search).toBe(start);
    await page.goBack();
    await expect(page).not.toHaveURL(/\/make\//);
  });

  test('The other language keeps every choice of every style', async ({ page, u, lang }) => {
    await page.goto(u('make/?k=flash'));
    await drawn(page);
    const e = await page.evaluate(() => (window.PQ.flash[0] || {}).slug || '');
    for (const q of ['k=overview&s=pick&g=fam&c=btc,eth,qrl', 'k=overview&s=native&g=use', 'k=number&n=use', ...(e ? [`k=flash&e=${e}`] : []), 'k=chain&c=qrl',
      'k=compare&c=bitcoin,ethereum,qrl', 'k=gov', 'k=designer&p=jintai-ding', 'k=attention&r=5y&i=m', 'k=said&c=algorand&t=light', 'k=steps&c=bitcoin,ethereum,solana,qrl,algorand&t=light']) {
      await page.goto(u(`make/?${q}&z=tg&by=%40me`));
      await drawn(page);
      const before = new URL(page.url()).searchParams;
      await page.locator('#lang').click();
      await expect(page).toHaveURL(new RegExp(`/${lang === 'zh' ? '' : 'zh/'}make/\\?`));
      await drawn(page);
      const after = new URL(page.url()).searchParams;
      expect([...after].sort().join('&'), q).toBe([...before].sort().join('&'));
      for (const [k, v] of before) expect(after.get(k), `${q}: ${k}`).toBe(v);
    }
  });
});

// 0.7.37: two styles. "Said and found" sets what a project said in public beside what we found at the source (data/said.json, 2 to 4 pairs
// a chain); "Timelines" puts 2 to 5 chains on one time axis (data/steps.json and the dated steps of the chain pages). Both on a dark or a
// light ground (?t=light).
test.describe('/make/: said and found, and timelines (0.7.37)', () => {
  test('Every chain with pairs, and timelines of 2 to 5 of any chains: whole sentences, no text under the smallest size, both sizes, both grounds', async ({ page, u }) => {
    test.setTimeout(480000);
    await page.goto(u('make/'));
    await drawn(page);
    const r = await page.evaluate(async () => {
      const P = window.PQCards, out = [], qs = [], ids = Object.keys(D.said), all = D.chains.map((c) => c.id), root = D.site_url.replace(/^https?:\/\//, ''), flat = (a) => a.join('').replace(/\s+/g, '');
      for (const id of ids) qs.push(`k=said&c=${id}`);
      let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
      for (let k = 0; k < 100; k++) { const pick = new Set(); while (pick.size < 2 + (k % 4)) pick.add(all[Math.floor(rnd() * all.length)]); qs.push(`k=steps&c=${[...pick].join(',')}`); }
      const long = D.chains.slice().sort((a, b) => name(b).length - name(a).length).map((c) => c.id);
      qs.push(`k=steps&c=${long.slice(0, 5).join(',')}`, `k=steps&c=${long.slice(0, 2).join(',')}`);
      const JARGON = /\bstages? ?\d|\bsafe|\bsecur|阶段|原生抗量子|安全/i;
      let n = 0;
      for (const q of qs) for (const size of ['x', 'tg']) for (const theme of ['dark', 'light']) {
        const j = { ...window.PQMK.job(q), size, theme }, id = `${q} ${size} ${theme}`; n++;
        await P.draw(j);
        for (const t of P.cuts) out.push(`${id}: ${t}`);
        if (P.minFont < (size === 'tg' ? 22 : 24)) out.push(`${id}: text at ${P.minFont} px`);
        if (!P.foot || P.foot.lines !== 1 || !P.foot.text.startsWith(root)) out.push(`${id}: footer ${JSON.stringify(P.foot)}`);
        if (P.handle) out.push(`${id}: the handle is drawn behind the words`);
        for (const t of P.texts.filter((t) => t !== P.foot.text)) if (JARGON.test(t) || /…|@balance0014|\d{4}-\d\d-\d\d/i.test(t)) out.push(`${id}: "${t}"`);
        const im = flat(P.texts), c = new URLSearchParams(q).get('c').split(',');
        if (j.kind === 'said') { // the words of the data, whole, on the image and in the text a screen reader gets
          for (const [, a, , b] of D.said[c[0]]) for (const t of [a, b]) if (!im.includes(flat([t])) || !P.alt.includes(t)) out.push(`${id}: not on the image or not read aloud: ${t}`);
        } else for (const [i, row] of P.board.rows.entries()) if (row.id !== c[i] || !row.name || !im.includes(flat([row.name]))) out.push(`${id}: ${c[i]} has no row with its name`);
      }
      return { n, out, ids: ids.length };
    });
    expect(r.ids, 'chains with pairs').toBeGreaterThanOrEqual(12); // a chain leaves when a pair of it has to be read again
    expect(r.n).toBeGreaterThan(450);
    expect(r.out).toEqual([]);
  });

  test('The colour of a verdict says no more than its words: green only for what is confirmed with nothing held back', async ({ page, u, lang }) => {
    await page.goto(u('make/'));
    await drawn(page);
    const r = await page.evaluate(async (zh) => {
      const P = window.PQCards, out = [], seen = new Set(), off = zh ? /测试网|开发网|主网(?:上的开关)?(?:都|也|现在)?还?(?:没|不能|关着)/ : /testnet|test network|devnet|not on mainnet|switch is still off/i, on = zh ? /主网 \d/ : /mainnet on \d/i;
      const ft = CanvasRenderingContext2D.prototype.fillText; let ink = new Map();
      CanvasRenderingContext2D.prototype.fillText = function (t) { ink.set(t, this.fillStyle); return ft.apply(this, arguments); };
      try {
        for (const id of Object.keys(D.said)) for (const theme of ['dark', 'light']) {
          ink = new Map(); const j = { ...window.PQMK.job(`k=said&c=${id}`), theme }; await P.draw(j);
          const T = (theme === 'light' ? P.light : P.colors).TONE, o = PQSay.of(j.f);
          for (const r of o.fig.rows) { seen.add(r.k); const green = ink.get(r.v) === T.yes[0];
            if (green !== (r.k === 'ok')) out.push(`${id} ${theme}: "${r.v}" is ${ink.get(r.v)}`);
            if (green && (off.test(r.s) || off.test(r.f)) && !on.test(r.f)) out.push(`${id} ${theme}: green beside "${r.f}"`); }
        }
      } finally { CanvasRenderingContext2D.prototype.fillText = ft; }
      const h = PQSay.of(window.PQMK.job('k=said&c=algorand').f).fig.heads[0];
      return { out, seen: [...seen].sort(), h };
    }, lang === 'zh');
    expect(r.out).toEqual([]);
    expect(r.seen).toEqual(['limit', 'none', 'off', 'ok', 'part', 'plan']);
    // the left column is our short version, not a quotation, and says so
    expect(r.h).toBe(lang === 'zh' ? '项目方说的（大意）' : 'What the project said, in short');
  });

  test('Text on the light ground, and on the tiles of both grounds, meets WCAG AA', async ({ page, u }) => {
    await page.goto(u('make/'));
    await drawn(page);
    const low = await page.evaluate(() => {
      const lum = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      return ['colors', 'light'].flatMap((g) => { const C = window.PQCards[g]; return [['ink', C.ink], ['ink2', C.ink2], ['foot', C.foot], ['label', C.label], ...['v', 'yes', 'no'].map((k) => [k, C.TONE[k][0]])].flatMap(([k, c]) => [['ground', C.bg], ['tile', C.tile]].map(([w, b]) => [g, k, w, cr(c, b)])); }).filter((x) => !(x[3] >= 4.5));
    });
    expect(low).toEqual([]);
  });

  test('Said and found, by hand: choose the style, a chain, the square and the light ground; the text follows, the file is what is shown, the link reopens it', async ({ page, u, lang }) => {
    await page.goto(u('make/'));
    await drawn(page);
    await expect(page.locator('#mk-theme-f'), 'the other styles have one ground').toBeHidden();
    await page.locator('[data-mk="kind"][data-v="said"]').click();
    await expect(page).toHaveURL(/[?&]k=said\b/);
    await drawn(page);
    await expect(page.locator('#mk-theme-f')).toBeVisible();
    const first = await page.locator('#mk-text').inputValue();
    // only the chains that have an image in this style are offered
    expect(await page.locator('#mk-list option').evaluateAll((os) => os.map((o) => o.dataset.c).sort())).toEqual(await page.evaluate(() => Object.keys(D.said).sort()));
    await page.locator('#mk-q').fill('Algorand');
    await page.locator('#mk-q').press('Enter');
    await expect(page).toHaveURL(/[?&]c=algorand\b/);
    await drawn(page);
    const text = await page.locator('#mk-text').inputValue();
    expect(text).not.toBe(first);
    expect(text).toContain('Algorand');
    expect(text).toContain(`https://balance0014.github.io/post-quantum-blockchains/${lang === 'zh' ? 'zh/' : ''}chains/algorand/`);
    await page.locator('[data-mk="size"][data-v="tg"]').click();
    await expect.poll(() => canvas(page)).toEqual([1080, 1080]);
    // the ground by the keyboard
    await page.locator('[data-mk="theme"][data-v="light"]').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/[?&]t=light\b/);
    await expect(page.locator('[data-mk="theme"][data-v="light"]')).toHaveAttribute('aria-checked', 'true');
    await drawn(page);
    const corner = () => page.evaluate(() => [...document.getElementById('mk-cv').getContext('2d').getImageData(4, 4, 1, 1).data].slice(0, 3));
    expect(Math.min(...await corner()), 'a light ground').toBeGreaterThan(230);
    // read aloud: every statement and finding
    const aloud = await page.locator('#mk-cv').getAttribute('aria-label');
    for (const [, a, , b] of await page.evaluate(() => D.said.algorand)) for (const t of [a, b]) expect(aloud).toContain(t);
    const dl = page.waitForEvent('download');
    await page.locator('#mk-dl').click();
    const d = await dl;
    expect(d.suggestedFilename()).toBe('post-quantum-said-tg-light.png');
    const b = require('fs').readFileSync(await d.path());
    expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([1080, 1080]);
    await expect(page.locator('iframe[src$="/_/made/said/download/"]')).toHaveCount(1);
    for (const m of ['said/download', 'said/text', 'said/x', 'steps/download', 'steps/text', 'steps/x']) expect((await page.request.get(`_/made/${m}/`)).status(), m).toBe(200);
    const words = () => page.evaluate(() => JSON.stringify([window.PQCards.texts, window.PQCards.board, window.PQCards.alt])); // not the pixels: a browser may smooth a logo another way the second time
    const shown = await words(), url = page.url();
    await page.goto(u('make/'));
    await drawn(page);
    await page.goto(url);
    await drawn(page);
    expect(await words(), 'the link draws the same image').toBe(shown);
    expect(await canvas(page)).toEqual([1080, 1080]);
    expect(Math.min(...await corner())).toBeGreaterThan(230);
    await expect(page.locator('#mk-text')).toHaveValue(text);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'nothing runs past the side of the screen').toBeLessThanOrEqual(1);
    // the other styles go on being drawn on their own ground
    await page.locator('[data-mk="kind"][data-v="chain"]').click();
    await expect(page).toHaveURL(/[?&]k=chain\b/);
    await expect(page).not.toHaveURL(/[?&]t=/);
    await drawn(page);
    expect(Math.max(...await corner()), 'dark, as before').toBeLessThan(60);
  });

  test('A chain without pairs has no image of said and found, never an empty one: the page says so and which chain it shows; typing its name changes nothing', async ({ page, u, lang }) => {
    await page.goto(u('make/'));
    await drawn(page);
    const none = await page.evaluate(() => D.chains.filter((c) => !D.said[c.id]).sort((a, b) => (a.rank || 999) - (b.rank || 999)).slice(0, 3).map((c) => [c.id, name(c)])), no = lang === 'zh' ? '还没有对照' : 'has no such comparison yet';
    expect(none.length).toBe(3);
    for (const [id, nm] of none) {
      await page.goto(u(`make/?k=said&c=${id}`));
      await drawn(page);
      await expect(page.locator('#mk-q-n')).toContainText(nm);
      await expect(page.locator('#mk-q-n')).toContainText(no);
      const shown = new URL(page.url()).searchParams.get('c');
      expect(await page.evaluate((c) => !!D.said[c] && window.PQCards.board.rows.length >= 2, shown), 'a chain that has one is shown instead').toBe(true);
      await expect(page.locator('#mk-q-n')).toContainText(await page.evaluate((c) => name(D.chains.find((x) => x.id === c)), shown));
    }
    // from another style, with a chain that has none
    await page.goto(u(`make/?k=chain&c=${none[0][0]}`));
    await drawn(page);
    await page.locator('[data-mk="kind"][data-v="said"]').click();
    await expect(page).toHaveURL(/[?&]k=said\b/);
    await expect(page.locator('#mk-q-n')).toContainText(no);
    await page.goto(u('make/?k=said&c=algorand'));
    await drawn(page);
    await expect(page.locator('#mk-q-n')).toHaveText('');
    await page.locator('#mk-q').fill(none[0][1]);
    await page.locator('#mk-q').press('Enter');
    await expect(page.locator('#mk-q-n')).toContainText(no);
    await expect(page).toHaveURL(/[?&]c=algorand\b/);
  });

  test('Timelines, by hand: two to five chains, no sixth; only days on record; the text, the file and the link follow', async ({ page, u, lang }) => {
    await page.goto(u('make/?k=steps&c=bitcoin,ethereum'));
    await drawn(page);
    const t2 = await page.locator('#mk-text').inputValue();
    for (const [n, want] of [['Solana', 'bitcoin,ethereum,solana'], ['Algorand', 'bitcoin,ethereum,solana,algorand'], ['QRL', 'bitcoin,ethereum,solana,algorand,qrl']]) {
      await page.locator('#mk-q').fill(n);
      await page.locator('#mk-q').press('Enter');
      await expect.poll(() => new URL(page.url()).searchParams.get('c')).toBe(want);
    }
    await drawn(page);
    const t5 = await page.locator('#mk-text').inputValue();
    expect(t5).not.toBe(t2);
    // five do not fit the comparison (four): the link opens the list of exactly these chains
    expect(t5).toMatch(/\/view\/\?c=btc,eth,sol,algo,qrl/);
    // the days on the image are the days on record, and nothing is said of a step that has none
    const bad = await page.evaluate(() => { const T = window.PQCards.texts.join(' | '), out = []; if (/没有日期|No date/.test(T)) out.push(T);
      for (const r of window.PQCards.board.rows) if (r.lines.filter((l) => !/目标|主网升级|Target|Mainnet upgrade|计划|Plan/i.test(l)).length > D.tl[r.id].m.length) out.push(`${r.id}: ${r.lines.join(' | ')}`); return out; });
    expect(bad).toEqual([]);
    if (await page.locator('#mk-q').isVisible() && await page.locator('#mk-q').isEnabled()) { await page.locator('#mk-q').fill('NEAR'); await page.locator('#mk-q').press('Enter'); }
    expect(new URL(page.url()).searchParams.get('c'), 'never a sixth').toBe('bitcoin,ethereum,solana,algorand,qrl');
    await page.locator('#mk-on .chip-x').first().click();
    await expect.poll(() => new URL(page.url()).searchParams.get('c')).toBe('ethereum,solana,algorand,qrl');
    await drawn(page);
    await expect(page.locator('#mk-text')).toHaveValue(/\/compare\/\?c=eth,sol,algo,qrl/);
    await page.locator('[data-mk="size"][data-v="tg"]').click();
    await expect.poll(() => canvas(page)).toEqual([1080, 1080]);
    await page.locator('[data-mk="theme"][data-v="light"]').click();
    await expect(page).toHaveURL(/[?&]t=light\b/);
    await drawn(page);
    const aloud = await page.locator('#mk-cv').getAttribute('aria-label');
    for (const n of lang === 'zh' ? ['以太坊', 'Solana', 'Algorand', 'QRL'] : ['Ethereum', 'Solana', 'Algorand', 'QRL']) expect(aloud).toContain(n);
    const dl = page.waitForEvent('download');
    await page.locator('#mk-dl').click();
    expect((await dl).suggestedFilename()).toBe('post-quantum-steps-tg-light.png');
    const url = page.url(), text = await page.locator('#mk-text').inputValue();
    await page.reload();
    await drawn(page);
    expect(page.url()).toBe(url);
    expect(await canvas(page)).toEqual([1080, 1080]);
    await expect(page.locator('#mk-text')).toHaveValue(text);
  });

  test('Timelines: no line of a year or of the day of the data runs through a word', { tag: '@fit' }, async ({ page, u }) => {
    // every upright line and every word of the drawing is caught; a line may stand beside a word, never in it
    test.setTimeout(240000);
    await page.goto(u('make/'));
    await drawn(page);
    const hits = await page.evaluate(async () => {
      const P = CanvasRenderingContext2D.prototype, { fillText: ft, moveTo: mt, lineTo: lt, beginPath: bp, stroke: st } = P, out = [];
      let words = [], lines = [], path = [], pen = null, seen = 0;
      P.fillText = function (t, x, y) { const w = this.measureText(t).width, px = parseFloat(/(\d+(?:\.\d+)?)px/.exec(this.font)[1]), X = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x; if (this.canvas.width > 1000 && t.trim()) words.push([t, X, X + w, y - px * 0.7, y]); return ft.apply(this, arguments); };
      P.beginPath = function () { path = []; return bp.apply(this, arguments); };
      P.moveTo = function (x, y) { pen = [x, y]; return mt.apply(this, arguments); };
      P.lineTo = function (x, y) { if (pen && Math.abs(pen[0] - x) < 0.1 && Math.abs(pen[1] - y) > 3) path.push([x, Math.min(y, pen[1]), Math.max(y, pen[1])]); pen = [x, y]; return lt.apply(this, arguments); };
      P.stroke = function () { lines.push(...path); return st.apply(this, arguments); };
      try {
        const all = D.chains.map((c) => c.id); let seed = 5; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
        const qs = ['bitcoin,ethereum,solana,xrp-ledger', 'bitcoin,bnb-chain,solana,algorand,qrl']; for (let k = 0; k < 60; k++) { const pick = new Set(); while (pick.size < 2 + (k % 4)) pick.add(all[Math.floor(rnd() * all.length)]); qs.push([...pick].join(',')); }
        for (const c of qs) for (const size of ['x', 'tg']) { words = []; lines = []; await window.PQCards.draw({ ...window.PQMK.job(`k=steps&c=${c}`), size }); seen += lines.length;
          for (const [X, a, b] of lines) for (const [t, l, r, top, bot] of words) if (X > l + 1 && X < r - 1 && a < bot - 1 && b > top + 1) out.push(`${c} ${size}: a line through "${t}"`); }
      } finally { Object.assign(P, { fillText: ft, moveTo: mt, lineTo: lt, beginPath: bp, stroke: st }); }
      if (seen < 300) out.push(`only ${seen} lines were seen: the check looks at nothing`);
      return out;
    });
    expect(hits).toEqual([]);
  });
});
