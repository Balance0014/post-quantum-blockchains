// 0.7.44 (the boss): a button or link that has words on it opens no explanation when the pointer passes over it. Only a button that is an icon
// alone, a term with a dotted line and the date of an archived source may. What a tip said stands behind an ⓘ or "?" beside it.
const { test, expect } = require('./helpers');

const PAGES = ['', 'chains/zcash/', 'chains/bitcoin/', 'changes/', 'milestones/', 'attention/', 'compare/', 'make/', 'ml-dsa/', 'method/', 'data/', 'quantum-address-check/', 'designers/', 'official/', 'x/', 'about/',
  'edge-cases/', 'verify/', 'archive/', 'quantum-resistant-blockchains/'];
/* may open one: [what, why] */
const MAY = [['.arc', 'the date an outside source was archived'], ['.hd-star', 'an icon alone at every width (its words are for screen readers)'], ['.term, .dg, .sdot', 'a term, a dagger, a dot: each its own mark']];

test('No button or link with words on it opens an explanation on hover', async ({ page, u, phone }) => {
  test.skip(phone, 'a finger does not hover');
  test.slow();
  const bad = [];
  for (const p of PAGES) {
    await page.goto(u(p));
    await page.waitForLoadState('load');
    bad.push(...await page.evaluate(([p, may]) => {
      /* a link in a closed fold counts too: there innerText is empty */
      const say = (e) => (e.getAttribute('title') || e.getAttribute('data-tip') || '').trim(), one = (s) => s.replace(/\s+/g, ' ').trim();
      return [...document.querySelectorAll('a, button, summary')].filter((o) => !o.matches(may) && one(o.getClientRects().length && o.innerText != null ? o.innerText : o.textContent).replace(/[^\p{L}\p{N}]/gu, '')).flatMap((o) => [o, ...o.querySelectorAll('[title], [data-tip]')]
        .filter((e) => !e.matches(may) && say(e) && one(say(e)) !== one(e.textContent)) // the words themselves, for a name cut short, explain nothing
        .map((e) => `/${p}: ${o.tagName.toLowerCase()}.${o.className} "${one(o.textContent).slice(0, 30)}" says "${say(e).slice(0, 60)}"`));
    }, [p, MAY.map((m) => m[0]).join(', ')]));
  }
  expect([...new Set(bad)]).toEqual([]);
});

test('A filter says what its options mean behind its "?", and an option with no chain says why when it is pressed', async ({ page, u, lang, phone }) => {
  test.skip(phone, 'a finger does not hover');
  await page.goto(u('#chains'));
  const q = (k) => page.locator(`#fsheet .frow:has(.fbtn[data-k="${k}"]) .lab .term[data-def]`).first();
  await expect(q('stage')).toHaveAttribute('data-def', lang === 'zh' ? /4\+5 · / : /4\+5 · /);
  await expect(q('cat')).toHaveAttribute('data-def', /CoinGecko/);
  await expect(q('cons')).toHaveAttribute('data-def', /[Rr]ollup/);
  await expect(page.locator('.fbtn[data-tip], .fbtn[title]')).toHaveCount(0);
  await page.locator('#fsheet details.moref').evaluate((d) => { d.open = true; });
  const off = page.locator('#fsheet .fbtn[aria-disabled="true"]:visible').first();
  if (await off.count()) { await off.click(); await expect(page.locator('#pop')).toBeVisible(); await expect(page.locator('#pop')).toContainText(lang === 'zh' ? '没有链' : 'No chain'); }
});
