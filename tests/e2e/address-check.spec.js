// 0.7.31: the address check (/quantum-address-check/) as a holder uses it: paste, press, read. The outside endpoints are answered here
// from the recording (tests/fixtures/address-answers.json), so nothing leaves the machine. Checked: every kind of result in words;
// sources that are down, busy, slow or odd never become an answer; keys and phrases are refused with no request; the address appears
// nowhere but in the box; sharing; keyboard and focus; a phone's sizes; the page without scripts; and the site's searches, which point
// an address here instead of repeating it.
const fs = require('fs');
const path = require('path');
const { test, expect, SITE, ORIGIN, brokenPage } = require('./helpers');

const read = (p) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', p), 'utf8'));
const CASES = read('address_cases.json').cases;
const REC = read('fixtures/address-answers.json');
const DOC = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/pages/quantum-address-check.json'), 'utf8'));
const U = DOC.ui, HOSTS = require('../../scripts/site/address.js').HOSTS;
const by = (id) => CASES.find((c) => c.id === id);
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const M = 'https://mempool.space/api', B = 'https://blockstream.info/api';

// Answers the endpoints from the recording of one case; how(url) may return "down", "busy", "odd" or "hang" for a host, or {n, code}: an Ethereum account. Returns the
// addresses asked, for the privacy checks.
async function answer(page, id, how = () => '') {
  const asked = [], rec = () => { const i = typeof id === 'function' ? id() : id; return i ? REC[i].answers : {}; };
  await page.context().route((url) => HOSTS.includes(url.origin), async (route) => {
    const r = route.request(), url = r.url(), body = r.postData();
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    asked.push({ url, body, headers: r.headers() });
    const h = how(url);
    if (h === 'down') return route.fulfill({ status: 503, headers: CORS, body: '' }); // (a refused connection: tests/address_rules.js; Firefox writes one to its console)
    if (h === 'busy') return route.fulfill({ status: 429, headers: CORS, contentType: 'text/plain', body: 'Too Many Requests' });
    if (h === 'odd') return route.fulfill({ status: 200, headers: CORS, contentType: 'text/html', body: '<!doctype html><title>Welcome</title>' });
    if (h === 'hang') return undefined;
    if (h && h.n !== undefined) return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(JSON.parse(body).map((x) => ({ jsonrpc: '2.0', id: x.id, result: { eth_chainId: '0x1', eth_getTransactionCount: '0x' + h.n.toString(16), eth_getCode: h.code || '0x', eth_getBalance: '0x1', eth_blockNumber: '0x1973fee' }[x.method] }))) });
    const k = body ? `${url.replace(/\/$/, '')} ${body}` : url, hit = [k, k.replace(M, B), k.replace(B, M)].find((x) => x in rec());
    if (!hit) return route.fulfill({ status: 503, headers: CORS, body: '' });
    return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(rec()[hit]) });
  });
  return asked;
}
const box = (page) => page.locator('#adr-in'), go = (page) => page.locator('#adr button[type=submit]'), title = (page) => page.locator('#adr-h'), msg = (page) => page.locator('#adr-m');
async function check(page, text) { await box(page).fill(text); await go(page).click(); }
// everything the page shows or keeps, the box itself left out
const elsewhere = (page) => page.evaluate(() => { const i = document.getElementById('adr-in'), v = i.value; i.value = ''; const s = document.documentElement.outerHTML + location.href + document.title + JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie + JSON.stringify(history.state); i.value = v; return s; });

const HEAD = { yes: 'yes', no: 'no' };
const headOf = (c) => (c.expect.vis === true ? HEAD.yes : c.expect.vis === false ? HEAD.no : /contract|netcode/.test(c.expect.k) ? 'contract' : c.expect.k);

test.describe('The address check', () => {
  test('Every kind of address gives its result in words, and the address stays in the box', async ({ page, u, lang }) => {
    test.setTimeout(150000);
    let now = '';
    const asked = await answer(page, () => now);
    for (const c of CASES.filter((x) => !x.expect.k.startsWith('err:'))) {
      now = c.id; asked.length = 0;
      await page.goto(u('quantum-address-check/'));
      await check(page, c.input);
      await expect(title(page), c.id).toHaveText(U.v[headOf(c)][lang]);
      await expect(page.locator('.adr-why'), c.id).not.toBeEmpty();
      await expect(page.locator('#adr-out'), c.id).not.toContainText(/\{|undefined|NaN|null/);
      const visible = c.expect.vis !== null;
      await expect(page.locator('.adr-r h3'), `${c.id}: what it means, what to do`).toHaveCount(visible ? 2 : 0);
      if (c.expect.vis === false) await expect(page.locator('.adr-lim'), `${c.id}: the limits are on the result`).toHaveText(U.lim[REC[c.id] && c.input.startsWith('0x') ? 'eth' : 'btc'][lang]);
      expect((await elsewhere(page)).toLowerCase(), `${c.id}: the address is only in the box`).not.toContain(c.input.toLowerCase());
      expect(page.url()).toBe(SITE + u('quantum-address-check/'));
      expect(asked.length).toBeGreaterThan(1);
      for (const a of asked) expect(a.headers.referer, 'no referrer').toBeUndefined();
    }
  });

  test('No source, one source, a busy one, an odd one: a clear message, never a wrong answer', async ({ page, u, lang }) => {
    let mode = () => 'down';
    await answer(page, 'p2pkh-received', (x) => mode(x));
    await page.goto(u('quantum-address-check/'));
    const c = by('p2pkh-received'), src = page.locator('#adr-out details li');
    for (const [h, why] of [['down', 'down'], ['busy', 'busy'], ['odd', 'odd']]) {
      mode = () => h;
      await check(page, c.input);
      await expect(title(page), h).toHaveText(U.v.down[lang]);
      await expect(src.first(), h).toContainText(U.src[why][lang]);
      await expect(page.locator('.adr-go'), 'nothing to share').toHaveCount(0);
      await box(page).fill('');
    }
    // one of the two is down: the other must show its data is current. The recording is older than three hours, so there is no answer
    mode = (x) => (x.startsWith(M) ? 'busy' : '');
    await check(page, c.input);
    await expect(title(page)).toHaveText(U.v.down[lang]);
    await expect(src.nth(1)).toContainText(U.src.old[lang]);
    await box(page).fill('');
  });

  test('A 3… address whose keys could not be read is not a dead end: what to assume, what to do, where to go next (0.7.36)', async ({ page, u, lang }) => {
    await answer(page, 'p2sh-spent-coins', (x) => (/\/txs/.test(x) ? 'down' : ''));
    await page.goto(u('quantum-address-check/'));
    await check(page, by('p2sh-spent-coins').input);
    await expect(title(page)).toHaveText(U.v.unread[lang]);
    await expect(page.locator('#adr-out')).toContainText(U.m.unread[lang]);
    await expect(page.locator('.adr-r h3')).toHaveCount(2);
    await expect(page.locator('.adr-r section li, .adr-r > ul li')).toHaveCount(2);
    await expect(page.locator('.adr-go a')).toHaveAttribute('href', /chains\/bitcoin\/$/);
    await expect(page.locator('.adr-go .share-b'), 'no finding, so nothing to share').toHaveCount(0);
  });

  test('A 1… address that was never spent from says that an early payment would not be seen, and never that it holds nothing', async ({ page, u, lang }) => {
    let now = '';
    await answer(page, () => now);
    for (const id of ['p2pk-block9', 'p2pkh-received', 'p2pkh-unused', 'p2wpkh-received', 'p2pk-genesis', 'p2pkh-spent-coins']) {
      now = id;
      await page.goto(u('quantum-address-check/'));
      await check(page, by(id).input);
      await expect(title(page), id).toBeVisible();
      const early = !!by(id).expect.early;
      await expect(page.locator('.adr-w'), id).toHaveText(early ? [U.early[lang]] : []);
      if (early) await expect(page.locator('.adr-r'), id).toContainText(U.m.early[lang]);
      if (early) await expect(page.locator('.adr-f'), id).not.toHaveText(/\b0 BTC/);
      if (early) await expect(page.locator('.adr-w + h3'), 'the note stands with the finding, above everything else').toHaveCount(1);
    }
  });

  test('Ethereum: the two sources differ, or only one answers', async ({ page, u, lang }) => {
    let pn, pk;
    await answer(page, '', (x) => (x.includes('pocket') ? pk : x.startsWith('https://ethereum-rpc') ? pn : { n: 0 }));
    await page.goto(u('quantum-address-check/'));
    const src = page.locator('#adr-out details li'), one = (s) => [U.one[lang].replace('{src}', s)], addr = by('eth-never-sent').input;
    for (const [a, b, head, warn] of [[{ n: 0 }, { n: 5 }, 'differ', []], [{ n: 5 }, { n: 0 }, 'differ', []], [{ n: 0 }, { n: 1, code: '0x60' }, 'differ', []],
      ['down', { n: 5 }, 'yes', one('Pocket Network')], ['down', { n: 0 }, 'down', []], ['down', { n: 1, code: '0x60' }, 'down', []], [{ n: 5 }, 'busy', 'yes', []]]) {
      [pn, pk] = [a, b];
      await box(page).fill('');
      await check(page, addr);
      const n = JSON.stringify([a, b]);
      await expect(title(page), n).toHaveText(U.v[head][lang]);
      await expect(page.locator('.adr-w'), n).toHaveText(warn);
      await expect(page.locator('.adr-go'), n).toHaveCount(head === 'yes' ? 1 : 0);
      if (head === 'down') await expect(src.nth(1), n).toContainText(U.src.alone[lang]);
      if (warn.length) await expect(page.locator('.adr-f'), 'no balance on one unnamed operator’s word').not.toContainText('ETH');
    }
  });

  test('A source that never answers: the reader is told, and one that shows the key is enough', async ({ page, u, lang }) => {
    await answer(page, 'p2wpkh-spent-coins', (x) => (x.startsWith(M) ? 'hang' : ''));
    await page.goto(u('quantum-address-check/'));
    await check(page, by('p2wpkh-spent-coins').input);
    await expect(title(page)).toHaveText(U.v.yes[lang], { timeout: 3000 });
    await answer(page, 'eth-never-sent', () => 'hang');
    await box(page).fill('');
    await check(page, by('eth-never-sent').input);
    await expect(msg(page)).toHaveText(U.busy[lang]);
    await expect(msg(page)).toHaveText(U.slow[lang], { timeout: 6000 });
    await expect(title(page)).toHaveText(U.v.down[lang], { timeout: 12000 });
  });

  test('Keys, phrases and mistakes are refused, cleared where secret, and nothing is sent', async ({ page, u, lang }) => {
    const asked = await answer(page, '');
    await page.goto(u('quantum-address-check/'));
    for (const c of CASES.filter((x) => x.expect.k.startsWith('err:'))) {
      const e = c.expect.k.slice(4);
      await check(page, c.input);
      await expect(msg(page), c.id).toHaveText(U.e[e][lang]);
      await expect(box(page), c.id).toHaveValue(e === 'secret' || e === 'xpub' ? '' : c.input);
      await expect(box(page), c.id).toBeFocused();
      await expect(box(page)).toHaveAttribute('aria-invalid', 'true');
      if (e === 'secret' || e === 'xpub') expect(await elsewhere(page), c.id).not.toContain(c.input.slice(0, 20));
    }
    await box(page).fill('');
    await go(page).click();
    await expect(msg(page)).toHaveText(U.e.empty[lang]);
    expect(asked).toEqual([]);
  });

  test('A pasted key is cleared at once, before the button', async ({ page, u, lang, browserName }) => {
    test.skip(browserName !== 'chromium', 'only Chromium lets a test fill the clipboard');
    await page.goto(u('quantum-address-check/'));
    await page.evaluate((t) => navigator.clipboard.writeText(t), by('no-seed').input);
    await box(page).focus();
    await page.keyboard.press('ControlOrMeta+KeyV');
    await expect(box(page)).toHaveValue('');
    await expect(msg(page)).toHaveText(U.e.secret[lang]);
  });

  test('The answer belongs to the address in the box: changing it takes the answer away, a late one is dropped', async ({ page, u, lang }) => {
    let hold = true;
    await answer(page, 'eth-contract', () => (hold ? 'hang' : ''));
    await page.goto(u('quantum-address-check/'));
    await check(page, by('eth-contract').input);
    await expect(msg(page)).toHaveText(U.busy[lang]);
    await box(page).fill('0x');
    await expect(msg(page)).toHaveText('');
    hold = false;
    await check(page, by('eth-contract').input);
    await expect(title(page)).toHaveText(U.v.contract[lang]);
    await box(page).press('End');
    await box(page).pressSequentially('0');
    await expect(title(page)).toHaveCount(0);
  });

  test('Share this finding: text, link and image say the result and not the address', async ({ page, u, lang }) => {
    const c = by('p2pkh-twin');
    await answer(page, c.id);
    await page.goto(u('quantum-address-check/'));
    await check(page, c.input);
    await page.locator('.adr-go .share-b').click();
    const pop = page.locator('#sh-addr');
    await expect(pop).toBeVisible();
    await expect(pop.locator('.sp-img[data-ready="1"] img'), 'the image is drawn').toBeVisible({ timeout: 15000 });
    const text = await pop.locator('.sp-txt pre').textContent();
    expect(text).toContain(lang === 'zh' ? '公钥已经公开在链上' : 'already visible on chain');
    expect(text).toContain('/quantum-address-check/');
    const all = decodeURIComponent(await pop.evaluate((p) => p.outerHTML));
    expect(all).not.toContain(c.input);
    expect(all).toContain(U.shnote[lang]);
    await page.keyboard.press('Escape');
    await expect(pop).toBeHidden();
  });

  test('This page keeps nothing: broken, or with the sources out of reach, it counts nothing, and the address is in nothing that goes out or stays (0.7.41)', async ({ page, u }) => {
    const c = by('p2pkh-twin');
    await answer(page, c.id);
    // both errors carry the address in their text, one of them thrown and one a promise nobody caught
    const { p, sent, counts } = await brokenPage(page, ['assets/address.js', 'document.addEventListener("submit",function(){var v=document.getElementById("adr-in").value;setTimeout(function(){throw new TypeError("cannot read "+v)},300);Promise.reject(new RangeError(v))},true)']);
    await p.goto(u('quantum-address-check/'));
    await check(p, c.input);
    await expect(title(p)).toBeVisible();
    await expect(p.locator('.errbar a'), 'the page did break').toHaveAttribute('href', /site-problem/);
    for (const h of HOSTS) await p.route(`${h}/**`, (r) => r.abort());
    await check(p, c.input);
    await expect(title(p)).toBeVisible();
    await p.waitForTimeout(1500); // the counter of the other pages goes out right after the load
    expect(counts, 'no count of an error').toEqual([]);
    const mine = sent.filter((s) => !HOSTS.some((h) => s.startsWith(h))); // the sources the page names do get the address
    expect(mine.filter((s) => /\/_\/|cloudflareinsights/.test(s)), 'no count of any kind').toEqual([]);
    expect(mine.join('\n').toLowerCase()).not.toContain(c.input.toLowerCase());
    expect((await elsewhere(p)).toLowerCase(), 'nor in the report link, nor in this browser').not.toContain(c.input.toLowerCase());
    await p.close();
  });

  test('With the keyboard alone: into the box, Enter, and focus is on the result', async ({ page, u, phone, lang }) => {
    test.skip(phone, 'a phone has no keyboard');
    await answer(page, 'p2tr-coins');
    await page.goto(u('quantum-address-check/'));
    for (let i = 0; i < 60 && !(await box(page).evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(box(page)).toBeFocused();
    await page.keyboard.type(by('p2tr-coins').input);
    await page.keyboard.press('Enter');
    await expect(title(page)).toHaveText(U.v.yes[lang]);
    await expect(title(page)).toBeFocused();
    await expect(page.locator('.adr-r')).toHaveAttribute('aria-labelledby', 'adr-h');
    await expect(box(page)).toHaveAccessibleName(U.label[lang]);
    await expect(msg(page)).toHaveAttribute('role', 'status');
  });

  test('It fits the screen: the button is in reach, nothing runs off the side, targets are big enough', async ({ page, u, phone }) => {
    await answer(page, 'p2wsh-spent-coins');
    await page.goto(u('quantum-address-check/'));
    const size = page.viewportSize(), b = await go(page).boundingBox(), i = await box(page).boundingBox();
    expect(b.height).toBeGreaterThanOrEqual(44); expect(i.height).toBeGreaterThanOrEqual(44);
    expect(b.y + b.height, 'the form is on the first screen').toBeLessThan(page.viewportSize().height);
    expect(parseFloat(await box(page).evaluate((e) => getComputedStyle(e).fontSize)), 'an iPhone zooms into smaller text').toBeGreaterThanOrEqual(16);
    await check(page, by('p2wsh-spent-coins').input);
    await expect(title(page)).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // the two cards hold what is in them, at the narrowest phones too (22 Dec: at 360 px the button stood outside its card, and the page did not scroll, so the line above saw nothing)
    await page.locator('#adr-out summary').click(); // open: Firefox keeps the old width of what a closed fold hides
    for (const width of [page.viewportSize().width, 360, 320]) {
      await page.setViewportSize({ width, height: 740 });
      expect(await page.evaluate(() => [...document.querySelectorAll('#adr *, .adr-r *')].filter((e) => { const r = e.getBoundingClientRect(), b = e.closest('#adr, .adr-r').getBoundingClientRect(); return r.width && (r.right > b.right + 0.5 || r.left < b.left - 0.5); }).map((e) => e.className || e.tagName)), `${width} px`).toEqual([]);
    }
    await page.setViewportSize(size);
    if (phone) for (const s of ['.adr-go .share-b', '.adr-go .btn', '#adr-out summary']) expect((await page.locator(s).first().boundingBox()).height, s).toBeGreaterThanOrEqual(40);
  });

  test('Without scripts: the question is answered, the form says why it cannot run and leads nowhere', async ({ browser, u, lang, isMobile, viewport }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, viewport, ...(browser.browserType().name() === 'firefox' ? {} : { isMobile }) });
    const page = await ctx.newPage();
    await ctx.route((url) => url.origin !== new URL(SITE).origin, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await page.goto(SITE + u('quantum-address-check/'));
    await expect(page.locator('h1')).toHaveText(DOC.title[lang]);
    await expect(page.locator('#adr noscript p')).toHaveText(U.nojs[lang]);
    await expect(page.locator('#adr noscript p')).toBeVisible();
    for (const s of DOC.sections) await expect(page.locator(`#${s.id}`)).toHaveText(s.h[lang]);
    await box(page).fill(by('eth-sent').input);
    await box(page).press('Enter');
    expect(page.url()).not.toContain('0x');
    await ctx.close();
  });

  test('An address typed into a coin search is pointed here, not repeated and not put in a link', async ({ page, u, lang }) => {
    const a = by('eth-sent').input, link = `a[href$="/${u('quantum-address-check/')}"]`;
    await page.goto(u(''));
    await page.locator('#check-q').fill(a);
    await page.locator('#check-q').press('Enter');
    await expect(page.locator(`#check-x ${link}`)).toBeVisible(); // the list under the box is closed: what it said is written below it
    expect(page.url()).not.toContain('0x');
    await page.locator('#check-q').fill('');
    await page.locator('#q').fill(a);
    await expect(page.locator(`#chains ${link}`).first()).toBeVisible();
    expect(page.url()).not.toContain('0x');
    await page.locator('#q').fill('');
    await page.keyboard.press('ControlOrMeta+KeyK');
    await page.locator('#fd-q').fill(a);
    await expect(page.locator(`#fd-l ${link}`).first()).toBeVisible();
  });

  test('Holders find it from the home page, the two chains and the common questions', async ({ page, u }) => {
    for (const p of ['', 'chains/bitcoin/', 'chains/ethereum/', 'questions/']) {
      await page.goto(u(p));
      await expect(page.locator(`main a[href$="/${u('quantum-address-check/')}"]`).first(), p).toBeVisible();
    }
  });
});
