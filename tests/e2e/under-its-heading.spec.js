// 0.7.63: what stands under a heading belongs to it, and the entry lit in the contents list is the part on the screen.
// Read on a phone on 31 December: the scheme of the XRP Ledger filled the screen with "What happened recently" lit above it, a mark said
// "pre-standard version" and not of which scheme, and whether the coins people already hold can move stood at the very end, in the closed "Basics".
const { test, expect } = require('./helpers');
const data = require('../../data/chains.json').chains;

test.beforeEach(({}, info) => test.skip(!['en-phone', 'zh-desktop'].includes(info.project.name), 'one phone, one desktop'));

const PAGES = ['chains/xrp-ledger/', 'chains/bitcoin/', 'chains/bittensor/', 'chains/raqcoin/', 'quantum-threat/', 'ml-dsa/'];
for (const p of PAGES) test(`/${p}: the entry lit is the part being read`, async ({ page, u }) => {
  await page.goto(u(p));
  const bad = await page.evaluate(async () => {
    const wait = (n) => new Promise((k) => setTimeout(k, n)), toc = document.querySelector('nav.toc');
    document.querySelectorAll('main details').forEach((d) => { d.open = true; }); await wait(250);
    const tab = [...toc.querySelectorAll('a[href^="#"]')], sec = tab.map((a) => document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1)))), bad = [];
    for (let y = 0; y < document.documentElement.scrollHeight - innerHeight - 40; y += Math.round(innerHeight * .55)) {
      scrollTo({ top: y, behavior: 'instant' }); await wait(120);
      const top = sec.map((s) => s.getBoundingClientRect().top), on = tab.findIndex((a) => a.hasAttribute('aria-current'));
      // wrong when the next part already fills the lower half of the screen and more, or when the part lit has not come into the upper half yet
      if ((on + 1 < top.length && top[on + 1] < innerHeight * .3) || (on > 0 && top[on] > innerHeight * .5)) bad.push(`${tab[on].textContent.trim()} at ${y}`);
    }
    return bad;
  });
  expect(bad).toEqual([]);
});

test('A chain page: the signature box says whether existing coins can move and who designed its schemes; Basics has nothing about signatures', async ({ page, u, lang }) => {
  const zh = lang === 'zh';
  for (const id of ['xrp-ledger', 'qrl', 'bitcoin', 'cellframe', 'bittensor', 'adi']) {
    const c = data.find((x) => x.id === id);
    await page.goto(u(`chains/${id}/`));
    const got = await page.evaluate(() => { document.querySelectorAll('main details').forEach((d) => { d.open = true; }); const t = (e) => e.textContent.replace(/\s+/g, ' ').trim(), R = document.querySelector('#ha-sig');
      return { basics: [...document.querySelectorAll('#d-bg .kv .k')].map(t), sig: [...R.querySelectorAll('dt')].map(t), dz: [...R.querySelectorAll('.dz-lk a')].map(t), marks: [...document.querySelectorAll('main .badge, main .chip')].map(t) }; });
    for (const w of zh ? ['签名方案', '已有的币怎么换', '公钥已暴露的币'] : ['Signature scheme', 'Moving existing coins', 'Coins with exposed public keys']) expect(got.basics, `${id}: Basics`).not.toContain(w);
    if (c.stage >= 2 && c.migration) expect(got.sig, id).toContain(zh ? '已有的币怎么换' : 'Moving existing coins');
    if (c.exposure) expect(got.sig, id).toContain(zh ? '公钥已暴露的币' : 'Coins with exposed public keys');
    const own = (c.sig_sets || []).map((r) => r.scheme).join(' ');
    for (const n of got.dz) expect(own, `${id}: ${n} is a scheme of this chain`).toMatch({ 'ML-DSA': /ML-DSA|Dilithium/, Falcon: /falcon|FN-DSA/i, 'SLH-DSA': /SLH-DSA|SPHINCS\+/ }[n]);
    expect(got.marks.filter((m) => /^(标准前版本|Pre-standard version)$/.test(m)), `${id}: a mark names its scheme`).toEqual([]);
  }
});

test('an address handed out earlier still lands on what it was about', async ({ page, u }) => { // 0.7.63: the rows moved to other headings; the old places stay
  for (const [p, id, word] of [['chains/zcash/', 'd-cov', /Moving existing coins|已有的币/], ['chains/zcash/', 'd-algo', /./], ['chains/zcash/', 'd-hist', /./], ['edge-cases/', 'kaspa', /Kaspa/], ['edge-cases/', 'validators', /XDC/], ['edge-cases/', 'test-networks', /Ethereum|以太坊/]]) {
    await page.goto(u(`${p}#${id}`), { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    const at = page.locator(`[id="${id}"]`);
    await expect(at, `${p}#${id}`).toHaveCount(1);
    expect(await at.evaluate((e) => (e.closest('tr, .kv, li, section') || e).innerText), `${p}#${id}`).toMatch(word);
    await expect.poll(() => at.evaluate((e) => { const r = (e.closest('tr, .kv') || e).getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }), { message: `${p}#${id} is on the screen` }).toBe(true);
    await page.waitForTimeout(400); // and it stays: the page went on holding the place it was opened at, and pulled the reader back to it
    expect(await at.evaluate((e) => { const r = (e.closest('tr, .kv') || e).getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }), `${p}#${id} stays on the screen`).toBe(true);
  }
});

test('a second address asked for while the page still settles is where the page stays', async ({ page, u }) => { // 0.7.63: for 2.5 s the page was pulled back to the first one
  await page.goto(u('chains/zcash/#d-cov'), { waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
  await page.goto(u('chains/zcash/#d-hist'));
  await page.evaluate(() => new Promise((r) => { setTimeout(r, 2700); }));
  expect(await page.locator('#d-hist').evaluate((e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })).toBe(true);
});
