// 0.7.5 sharing, checked in both languages (requirement: 需求_0.7.5_分享传播.md):
//  - /make/ draws the image in the page: six styles, X landscape and Telegram square, an optional name; text on a posted image is
//    never under 2% of its width; the ready text keeps to its length and punctuation rules;
//    the address keeps every choice, so the link reopens the same image; the ready text carries the landing link.
//  - Each single filter and every top-20 pair has a page at a real path (/view/stage-4/, /compare/bitcoin-vs-ethereum/), kept
//    out of search engines; the general pages (/view/?…, /compare/?c=…) show any other combination.
//  - "Report an error" on a chain page opens the existing correction form with the chain and the page already filled in.
//  - A link shared to X or Telegram carries ?via=x / ?via=tg: the landing page counts one visit to /_/from/x/ (or tg) and
//    removes the marker from the address bar. Making an image counts one visit to /_/made/.
const { test, expect } = require('./helpers');

const canvas = (page) => page.evaluate(() => { const c = document.getElementById('mk-cv'); return [c.width, c.height]; });
const drawn = (page) => expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });

test.describe('Sharing: the image maker, view and compare pages', () => {
  test('No image cuts a sentence, leaves an empty band or draws its headline or key values too small: every chain, number, view, comparison of the top 20, the timeline and every news item', async ({ page, u }) => {
    // 专页 12-10: a shared image never ends text in "…"; cards.js keeps whole sentences and records in PQCards.cuts what it
    // could not fit, and scripts/site/og_cards.js fails the deploy on any (the link-preview cards); this covers the maker's images
    test.setTimeout(240000);
    await page.goto(u('make/'));
    await drawn(page);
    const cuts = await page.evaluate(async () => {
      const P = window.PQCards, out = [], t20 = P.top20().map((c) => c.id);
      const jobs = [];
      for (const z of ['x', 'tg']) {
        for (const c of D.chains) jobs.push({ kind: 'chain', size: z, id: c.id });
        for (const n of NUMS()) jobs.push({ kind: 'number', size: z, n: n.id });
        for (const s of ['top20', 'native']) for (const g of ['stage', 'fam', 'use', 'cat']) jobs.push({ kind: 'overview', size: z, scope: s, group: g });
        jobs.push({ kind: 'gov', size: z });
        for (const f of D.flash || []) jobs.push({ kind: 'flash', size: z, e: f.slug });
        // a 16:9 comparison holds 3 chains (4 take the square: the maker switches them)
        for (let i = 0; i + 4 <= t20.length; i++) jobs.push({ kind: 'compare', size: z, scope: 'pick', ids: t20.slice(i, i + (z === 'x' ? 3 : 4)) });
        for (let i = 1; i < t20.length; i++) jobs.push({ kind: 'compare', size: z, scope: 'pick', ids: [t20[0], t20[i]] });
      }
      // a reader can compare any chains: the square fits every pick (120 picks of 2 to 4 from all chains, a fixed seed);
      // a 16:9 pick that does not fit takes the square in the maker (tested below), so 16:9 is held to the top 20 above
      const all = D.chains.map((c) => c.id); let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
      for (let k = 0; k < 120; k++) { const pick = new Set(); while (pick.size < 2 + (k % 3)) pick.add(all[Math.floor(rnd() * all.length)]); jobs.push({ kind: 'compare', size: 'tg', scope: 'pick', ids: [...pick] }); }
      // and no empty band taller than 22% of the image between the first and last thing drawn (the blank-band lesson, 12-10)
      for (const j of jobs) { await P.draw(j); for (const t of P.cuts) out.push(`${JSON.stringify(j)}: ${t}`); if (P.band > 0.22) out.push(`${JSON.stringify(j)}: empty band ${P.band}`);
        if (j.kind === 'compare' && P.rows !== 5) out.push(`${JSON.stringify(j)}: ${P.rows} of 5 rows`);
        // readable at 360 px wide (专页 12-10, option A): on 16:9 the headline at least 34 px and the key values (the stage,
        // "can holders use it", the big figure, chain names on a comparison) at least 30; on the square 30 and 27. The hook
        // (the question pointing back to the site) counts as key. Body text keeps the 24 / 22 floor; only the footer fine
        // print is exempt. The government timeline, and overviews by family or category, have no key value of these kinds
        const MIN = { x: { head: 34, key: 30, hook: 30 }, tg: { head: 30, key: 27, hook: 27 } }[j.size], noKey = j.kind === 'gov' || (j.kind === 'overview' && !['stage', 'use'].includes(j.group));
        // every published exposure figure (and, on a chain's image, its stage rule) names its source on the image (专页 12-10)
        for (const id of j.kind === 'chain' ? [j.id] : j.kind === 'compare' ? j.ids : []) { const e = FACT.exposed(P.chainOf(id));
          if (e.srcL && (j.kind === 'chain' || e.big) && !P.shown.includes(`expo-src:${id}`)) out.push(`${JSON.stringify(j)}: no source for what ${id} still exposes`); }
        // 专页 12-10: a source names its publisher, never a bare domain; a ▲ has its key on the image; a row's label never
        // ends in "·" with its count on the next line; a figure is not printed again in the line under it
        for (const s of P.shown.filter((t) => t.startsWith('src:'))) if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(s.slice(4).trim())) out.push(`${JSON.stringify(j)}: source is a bare domain: ${s.slice(4)}`);
        if (P.shown.includes('up-mark') && !P.shown.includes('up-key')) out.push(`${JSON.stringify(j)}: ▲ without its key`);
        for (const s of P.shown.filter((t) => t.startsWith('addr:'))) if (s.includes('/make/')) out.push(`${JSON.stringify(j)}: the image links to the maker: ${s.slice(5)}`);
        for (const s of P.shown.filter((t) => t.startsWith('tab:'))) if (/(^\s*·|·\s*$)/.test(s.slice(4))) out.push(`${JSON.stringify(j)}: row label split at "·": ${s.slice(4)}`);
        const big = (P.shown.find((t) => t.startsWith('big:')) || '').slice(4), wt = (P.shown.find((t) => t.startsWith('what:')) || '').slice(5);
        if (big && String(j.n || '').startsWith('expo-') && wt.includes(big)) out.push(`${JSON.stringify(j)}: the figure ${big} is printed again under it`);
        for (const k of ['head', 'key', 'hook']) { const v = P.roles[k];
          if (v == null) { if (k !== 'key' || !noKey) out.push(`${JSON.stringify(j)}: no ${k} recorded`); } else if (v < MIN[k]) out.push(`${JSON.stringify(j)}: ${k} ${v} px, under ${MIN[k]}`); } }
      return { n: jobs.length, out };
    });
    expect(cuts.n).toBeGreaterThan(300);
    expect(cuts.out).toEqual([]);
  });

  test('/make/ draws each of the six styles in both sizes with legible text, and the address reopens the same image', async ({ page, u }) => {
    await page.goto(u('make/'));
    await drawn(page);
    expect(await canvas(page)).toEqual([1200, 675]);
    const styles = [['overview', ''], ['overview', '&g=fam'], ['overview', '&s=native&g=use'], ['number', '&n=use'], ['flash', ''], ['gov', ''], ['compare', '&c=bitcoin,ethereum,solana'], ['chain', '&c=bitcoin']];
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

  test('Every ready text keeps to the length and punctuation rules: every chain, number, news item, view and comparison', async ({ page, u, lang }) => {
    // 专页 12-10: the link counts as 23 characters, as X counts it; the rest keeps to 120 (zh) and 240 (en)
    await page.goto(u('make/'));
    await drawn(page);
    const bad = await page.evaluate(() => {
      const t20 = window.PQCards.top20().map((c) => c.id), qs = ['k=gov'];
      for (const c of D.chains) qs.push(`k=chain&c=${c.id}`);
      for (const n of NUMS()) qs.push(`k=number&n=${n.id}`);
      for (const f of D.flash || []) qs.push(`k=flash&e=${f.slug}`);
      for (const s of ['top20', 'native']) for (const g of ['stage', 'fam', 'use', 'cat']) qs.push(`k=overview&s=${s}&g=${g}`);
      qs.push(`k=overview&s=pick&c=${t20.slice(0, 12).join(',')}`);
      for (let i = 0; i + 4 <= t20.length; i++) qs.push(`k=compare&c=${t20.slice(i, i + 4).join(',')}`, `k=compare&c=${t20.slice(i, i + 3).join(',')}`);
      const out = [];
      for (const q of qs) {
        const { text, land, cap, url } = window.PQMK.text(q), n = [...text.replace(land, '')].length + url;
        if (!text.includes(land)) out.push(`${q}: the link is missing`);
        if (n > cap) out.push(`${q}: ${n} > ${cap}: ${text}`);
        if (/[「」『』【】→#]|——|……/.test(text)) out.push(`${q}: banned punctuation: ${text}`);
        if (/[?？][:：]/.test(text)) out.push(`${q}: "?:" in ${text}`);
        if (/\/make\//.test(land) || /\/make\//.test(text)) out.push(`${q}: sends the viewer to the maker, not the answer: ${land}`);
      }
      return out;
    });
    expect(bad).toEqual([]);
  });

  test('/make/: the ready text keeps to the length and punctuation rules in every style', async ({ page, u, lang }) => {
    for (const q of ['k=overview&s=top20', 'k=overview&s=top20&g=fam', 'k=number&n=top20', 'k=number&n=expo-bitcoin', 'k=flash', 'k=gov', 'k=compare&c=bitcoin,ethereum,qrl,pearl', 'k=chain&c=pearl']) {
      await page.goto(u(`make/?${q}`));
      await drawn(page);
      const text = await page.locator('#mk-text').inputValue();
      const link = await page.locator('#mk-land').getAttribute('href');
      expect(text, `${q}: the link is in the text`).toContain(link);
      // at most 120 characters in Chinese and 240 in English, the link counted as 23 as X counts it
      expect([...text.replace(link, '')].length + 23, `${q}: length`).toBeLessThanOrEqual(lang === 'zh' ? 120 : 240);
      expect(text, `${q}: no 「」『』【】, ——, …… or →, no hashtags`).not.toMatch(/[「」『』【】→#]|——|……/);
      // the link opens the page in the same language
      expect(link.includes('/post-quantum-blockchains/zh/'), `${q}: language of the link`).toBe(lang === 'zh');
    }
  });

  test('The news moment and the project team: ready images on /changes/ and the chain page, the badge code on every chain page', async ({ page, u, request }) => {
    await page.goto(u('chains/bitcoin/'));
    const team = page.locator('#d-team');
    await expect(team).toBeVisible();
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
    const r = await request.get(new URL(img, page.url()).href);
    expect(r.status(), img).toBe(200);
    expect(r.headers()['content-type']).toContain('image/png');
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
    expect(x.origin + x.pathname).toBe('https://x.com/intent/tweet');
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
    await page.locator('#mk-fl').selectOption(slugs[0]);
    await expect(page.locator('#mk-fl-n')).toBeHidden();
  });

  test('/make/ on a phone: changing the size moves neither the page nor the button under the finger (12-10 audit)', async ({ page, u, isMobile }) => {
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

  test('A chain listed in the last 14 days carries the "New" tag on its page and on its image (a fixture: listed today)', async ({ page, u }) => {
    // no chain of the 20 largest is new, and the real dates age out: the fixture marks Bitcoin as listed on the data's date
    await page.goto(u('make/'));
    await drawn(page);
    const r = await page.evaluate(async () => { const c = window.PQCards.chainOf('bitcoin'), was = c.listed; c.listed = D.asof;
      const tag = newTag(c); await window.PQCards.draw({ kind: 'chain', size: 'x', id: 'bitcoin' }); const x = window.PQCards.shown.includes('new:bitcoin');
      await window.PQCards.draw({ kind: 'chain', size: 'tg', id: 'bitcoin' }); const t = window.PQCards.shown.includes('new:bitcoin');
      c.listed = was; await window.PQCards.draw({ kind: 'chain', size: 'x', id: 'bitcoin' });
      return { tag, x, t, after: window.PQCards.shown.includes('new:bitcoin') }; });
    expect(r.tag).toContain('class="newb"');
    expect([r.x, r.t, r.after]).toEqual([true, true, false]);
  });

  test('A picked overview links to its own result, /view/?c=, on one line; that page shows exactly those chains (专页 12-10)', async ({ page, u, lang }) => {
    await page.goto(u('make/?k=overview&s=pick&c=btc,eth,sol,qrl,ada'));
    await drawn(page);
    for (const z of ['x', 'tg']) {
      const r = await page.evaluate(async (z) => { await window.PQCards.draw({ kind: 'overview', size: z, scope: 'pick', group: 'stage', ids: ['bitcoin', 'ethereum', 'solana', 'qrl', 'cardano'], addr: window.PQMK.text('k=overview&s=pick&c=bitcoin,ethereum,solana,qrl,cardano').land.replace(/^https?:\/\//, '') });
        return window.PQCards.shown.filter((s) => s.startsWith('addr')); }, z);
      expect(r).toContain('addr-lines:1');
      expect(r.find((s) => s.startsWith('addr:'))).toMatch(/\/view\/\?c=btc,eth,sol,qrl,ada$/);
    }
    await page.goto(u('view/?c=btc,eth,sol,qrl,ada'));
    await expect(page.locator('h1')).toContainText(lang === 'zh' ? '比特币' : 'Bitcoin');
    await expect(page.locator('h1')).toContainText('QRL');
  });

  test('Lines break only between Chinese words, never between a number and its unit or a label and its number (专页 12-10)', async ({ page, u }) => {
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

  test('A 16:9 comparison whose rows need more room (long names and notes) takes the square, and says why', async ({ page, u, lang }) => {
    await page.goto(u('make/?k=compare&c=dash,xcoin,kcc&z=x'));
    await drawn(page);
    await expect(page.locator('[data-mk="size"][data-v="tg"]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('[data-mk="size"][data-v="x"]')).toBeDisabled();
    await expect(page.locator('#mk-n')).toContainText(lang === 'zh' ? '16:9 放不下' : 'more room than 16:9');
    expect(await page.evaluate(() => window.PQCards.cuts)).toEqual([]);
  });

  test('A comparison of 4 chains takes the square: 16:9 holds 3 with every row (专页 12-10)', async ({ page, u }) => {
    await page.goto(u('make/?k=compare&c=bitcoin,ethereum,solana'));
    await expect(page.locator('[data-mk="size"][data-v="x"]')).toHaveAttribute('aria-checked', 'true');
    await page.goto(u('make/?k=compare&c=bitcoin,ethereum,solana,xrp-ledger'));
    await expect(page.locator('[data-mk="size"][data-v="x"]')).toBeDisabled();
    await expect(page.locator('[data-mk="size"][data-v="tg"]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#mk-n')).toContainText('16:9');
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
    const href = await page.locator('.appeal a:not(.fx-chain)').getAttribute('href');
    const q = new URL(href).searchParams;
    expect(q.get('template')).toBe(lang === 'zh' ? 'correction-zh.yml' : 'correction.yml');
    expect(q.get('project')).toBe('Bitcoin (id: bitcoin)');
    expect(q.get('claim')).toContain(`/post-quantum-blockchains/${lang === 'zh' ? 'zh/' : ''}chains/bitcoin/`);
    // 专页 12-10: the chain page also opens "Missing or misplaced?" with the chain picked; /fix/?c= takes an id or the short
    // id an image prints, names the chain and fills its correction form
    await expect(page.locator('.appeal a.fx-chain')).toHaveAttribute('href', /\/fix\/\?c=bitcoin$/);
    await page.goto(u('fix/?c=btc'));
    await expect(page.locator('#fx-on')).toContainText(lang === 'zh' ? '比特币' : 'Bitcoin');
    expect(new URL(await page.locator('#fx-fix').getAttribute('href')).searchParams.get('project')).toBe('Bitcoin (id: bitcoin)');
    await page.goto(u('fix/'));
    await expect(page.locator('.fx-two a[href*="template=new-project"]')).toHaveCount(1);
    await expect(page.locator('.fx-two a[href*="template=correction"]')).toHaveCount(1);
  });

  test('A visit from a link shared to X is counted once and the marker leaves the address bar', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/?via=x'));
    await expect(page).toHaveURL(/\/chains\/bitcoin\/$/);
    await expect(page.locator('iframe[src$="/_/from/x/"]')).toHaveCount(1);
    await page.goto(u('chains/bitcoin/'));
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
    const stage = D.flash.filter((f) => f.kind === 'stage'), news = D.flash.filter((f) => f.kind === 'event');
    for (const f of stage) expect(ago(f.date), f.slug).toBeLessThan(30);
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
    for (const f of news) {
      await page.locator('#mk-fl').selectOption(f.slug);
      await drawn(page);
      await expect(page).toHaveURL(new RegExp(`[?&]e=${f.slug}(&|$)`));
      const text = await page.locator('#mk-text').inputValue();
      const nm = await page.evaluate((id) => { const c = window.PQ.chains.find((x) => x.id === id); return document.documentElement.lang.startsWith('zh') && c.zh_name ? c.zh_name : c.name; }, f.id);
      // it opens with the chain and the date, then the progress line itself (or, when that is too long for a post, its kind:
      // the image carries the line whole), and it names the source
      expect(text.startsWith(`${nm}${zh ? '，' : ', '}`) || text.startsWith(`${nm} `), text.slice(0, 80)).toBe(true);
      expect(text.includes((zh && f.zh) || f.en) || /new progress \(|新进展（/.test(text), f.slug).toBe(true);
      // it names the source, unless the post's length limit (120 characters in Chinese) only holds the whole line: the image
      // and the page the link opens both carry the source
      if (!(zh ? /出处：/ : /Source: /).test(text)) expect(text.includes((zh && f.zh) || f.en), `${f.slug}: the source gave way only to the whole line`).toBe(true);
      expect(text, `${f.slug}: no stage moved`).not.toMatch(/Moved from stage|升到阶段/);
      expect(await page.evaluate(() => window.PQCards.cuts.length), f.slug).toBe(0);
      // its ready images are drawn at deploy at their fixed address
      for (const z of ['x', 'tg']) expect((await page.request.get(new URL(`${D.base}flash/${lang}/${f.slug}-${z}.png`, page.url()).href)).status(), `${f.slug} ${z}`).toBe(200);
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
    await page.locator('#mk-num').selectOption(n1);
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
      'k=compare&c=bitcoin,ethereum,qrl', 'k=gov', 'k=designer&p=jintai-ding']) {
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
