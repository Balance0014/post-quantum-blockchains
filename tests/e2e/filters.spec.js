// The home filters and the search boxes (12-18, after a chain on the watchlist (RAQ) was in no filter option and 格, 多变量 and UOV found nothing).
// The class of bug these catch: an option list made from what happens to appear, so a chain falls in no option, an option is always empty,
// two rows say the same, or a word a reader types finds nothing. They read the page's own data, so a new chain or a new value is checked
// without a line changed here.
//  (a) every filter row shown: every chain (listed, and pending listing where it carries the field) is in at least one option; a row that is
//      not marked "a chain can be in several" puts each chain in exactly one, so the numbers a reader sees add up to the one on "All";
//      the marked rows say so behind their options and in the "?" text (0.7.62: 6 + 41 beside "All 120" on the audit row; the test had let the row leave out what it hid);
//  (b) no option with no chain is drawn, except the network-status states (a chain can reach one any day);
//  (c) every chain, listed or pending listing, is found by its name, its Chinese name and its ticker in the table's search box and in the header finder;
//  (d) the old addresses (fam=mldsa, netw=testnet) still open a filter; RAQ is reachable from "Not selected by NIST" and "Multivariate".
// Chromium only: the page and the matcher are the same script in every engine.
const { test, expect, openEverything } = require('./helpers');

test.describe('Filters and search: partitions, empty options, words', () => {
  test.beforeEach(async ({ browserName, page, phone, u }) => {
    test.skip(browserName !== 'chromium', 'the page is the same script in every engine; Chromium covers it');
    await page.goto(u(''));
  });

  test('(a) every row: each chain in at least one option; single rows add up to the total; multi rows say so', async ({ page, lang }) => {
    const r = await page.evaluate(() => {
      const keys = [...new Set([...document.querySelectorAll('.fbtn[data-k]')].map((b) => b.dataset.k))].filter((k) => k !== 'view'); // "4-5 · On mainnet" is a shortcut inside the stage row, not a row that splits the chains
      const all = D.chains.concat(D.watch || []), out = [];
      for (const k of keys) {
        const f = F[k], multi = MULTI.includes(k);
        const pool = D.chains.concat(W_KEYS.includes(k) ? D.watch || [] : []);
        // the options as drawn (a zero option is not drawn, so a chain can only be in the ones drawn or in none)
        const vals = [...document.querySelectorAll(`.fbtn[data-k="${k}"]:not([data-v=""])`)].map((b) => (k === 'stage' ? +b.dataset.v : b.dataset.v));
        const n = (c) => vals.filter((v) => f.test(c, v)).length;
        const none = pool.filter((c) => n(c) === 0).map((c) => c.id);
        const sum = pool.reduce((a, c) => a + n(c), 0);
        const row = document.querySelector(`.fbtn[data-k="${k}"]`).closest('.frow');
        const num = (b) => +b.querySelector('.n').textContent.replace(/\D/g, ''), seen = vals.reduce((a, v) => a + num(row.querySelector(`.fbtn[data-k="${k}"][data-v="${v}"]`)), 0);
        const note = row.querySelector('.lab-m'), said = row.querySelector('.fmul'), tip = row.querySelector('.lab .term.i').dataset.def;
        out.push({ k, multi, none, sum, seen, all: num(row.querySelector(`.fbtn[data-k="${k}"][data-v=""]`)), said: said ? said.textContent.trim() : '', total: pool.length, twice: pool.filter((c) => n(c) > 1).map((c) => c.id), note: note ? note.textContent.trim() : '', tipNote: /counts? (in|under) both|各算一次/.test(tip), watchRow: W_KEYS.includes(k) });
      }
      return { out, keys, nAll: all.length };
    });
    expect(r.keys.sort()).toEqual(expect.arrayContaining(['cat', 'stage', 'ss', 'fam', 'sgn', 'mig', 'audit', 'net']));
    expect(r.keys).not.toContain('netw');
    for (const o of r.out) {
      expect(o.none, `${o.k}: chains in no option`).toEqual([]);
      expect(o.note, `${o.k}: no second line under the label (0.7.25: the ? text says it), so every label is one line`).toBe('');
      if (o.multi) {
        expect(o.said, `${o.k}: the row says that a chain can be in several`).not.toBe('');
        expect(o.tipNote, `${o.k}: note in the ? text`).toBe(true);
      } else {
        expect(o.twice, `${o.k}: chains in two options`).toEqual([]);
        expect(o.sum, `${o.k}: options add up to the total`).toBe(o.total);
        expect(o.seen, `${o.k}: the numbers on the options add up to the one on "All"`).toBe(o.all);
        expect(o.said, `${o.k}: no such words where a chain is in one`).toBe('');
      }
    }
    expect(r.out.filter((o) => o.multi).map((o) => o.k).sort()).toEqual(['fam', 'sgn', 'ss']);
  });

  test('(b) no option with no chain is drawn, except the network-status states', async ({ page }) => {
    const bad = await page.evaluate(() => [...document.querySelectorAll('.fbtn[data-k]:not([data-v=""])')]
      .filter((b) => b.dataset.k !== 'net' && b.dataset.k !== 'cons' && optionN(b.dataset.k, b.dataset.k === 'stage' ? +b.dataset.v : b.dataset.v) === 0).map((b) => `${b.dataset.k}=${b.dataset.v}`));
    expect(bad).toEqual([]);
    // the network-status row keeps its empty states, greyed
    const netOpts = await page.evaluate(() => [...document.querySelectorAll('.fbtn[data-k="net"]:not([data-v=""])')].map((b) => b.dataset.v));
    expect(netOpts).toEqual(['ok', 'quiet', 'stalled', 'unknown', 'old']);
    // 0.7.25: a state no chain is in today is hidden (kept in the page, so an address that chooses it still shows it)
    const shownZero = await page.evaluate(() => [...document.querySelectorAll('.fbtn[data-k]:not([data-v=""]):not([hidden])')].filter((b) => b.dataset.k !== 'stage' && D.chains.filter((c) => F[b.dataset.k].test(c, b.dataset.v)).length === 0 && b.getAttribute('aria-pressed') !== 'true').map((b) => `${b.dataset.k}=${b.dataset.v}`));
    expect(shownZero).toEqual([]);
  });

  test('(d) old addresses keep working; RAQ is reachable from the NIST status and the family', async ({ page, u, lang }) => {
    for (const [hash, k, v] of [['#chains?fam=mldsa', 'fam', 'lattice'], ['#chains?fam=falcon', 'fam', 'lattice'], ['#chains?fam=slhdsa', 'fam', 'hash'], ['#chains?fam=other', 'fam', 'notsig'], ['#chains?fam=own', 'fam', 'notsig'], ['#chains?netw=testnet', 'cat', 'pre_mainnet']]) {
      await page.goto(u('') + hash);
      expect(await page.evaluate(([k, v]) => state[k], [k, v]), hash).toBe(v);
    }
    await page.goto(u('') + '#chains?netw=mainnet'); // nothing to map: it opens the table, no error (the fixture fails the test on a script error)
    for (const hash of ['#chains?ss=dropped', '#chains?ss=var', '#chains?fam=multivariate']) { // Rainbow: not selected; UOV with non-standard parameters: variant only; Raqcoin is listed (12-18)
      await page.goto(u('') + hash);
      await expect(page.locator('#tbody')).toContainText('Raqcoin');
    }
    // no rated chain matches, a chain pending listing does: the table says so and the words link to the block
    await page.goto(u('') + '#chains?mig=planned&stage=5');
    await expect(page.locator('#tbody tr.none')).toContainText(lang === 'zh' ? '下方待收录名单有 1 条' : '1 pending listing below');
    await expect(page.locator('#tbody tr.none a[data-gowatch]')).toHaveCount(1);
    // 0.7.25: a chip shows one number, the rated chains it lists; no unexplained "+1" beside it, and no chip that lists no rated chain
    await page.goto(u(''));
    await expect(page.locator('.fbtn .nw')).toHaveCount(0);
    const plus = await page.evaluate(() => [...document.querySelectorAll('.fbtn[data-k]')].filter((b) => /\+\d/.test(b.textContent.replace(/^\s*4\+5/, ''))).map((b) => b.textContent));
    expect(plus).toEqual([]);
    await expect(page.locator('.fbtn[data-k="cat"][data-v="pre_mainnet"]')).toBeHidden();
    // an address that chooses such an option still shows its chip, pressed
    await page.goto(u('') + '#chains?cat=pre_mainnet');
    await expect(page.locator('.fbtn[data-k="cat"][data-v="pre_mainnet"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('one status vocabulary: Raqcoin\'s page and a row say the NIST-track words, never the retired "not a NIST or IETF standard"', async ({ page, u, lang }) => {
    await page.goto(u('chains/raqcoin/'));
    await openEverything(page); // the table of its sets stands in a fold (0.7.45)
    const t = await page.locator('main').innerText();
    expect(t).toMatch(lang === 'zh' ? /NIST 第\s3\s轮入围方案（决赛名单），2022\s年未被选用/ : /NIST round 3 finalist, not selected/i);
    expect(t).not.toMatch(/非 NIST\/IETF 标准|Not a NIST or IETF standard/i);
    // every status label on the page is the algorithm map's word for it
    await page.goto(u(''));
    const same = await page.evaluate(() => Object.entries({ std: 'fips', sel: 'draft', hash: 'sp800208', round3: 'round3', dropped: 'dropped' }).every(([k, n]) => L('ss')[k] === L('nist')[n]));
    expect(same).toBe(true);
  });

  test('(c) every chain is found by name, Chinese name and ticker in the table box and in the header finder', async ({ page }) => {
    const bad = await page.evaluate(async () => {
      const bad = [];
      await fdChains();
      for (const c of D.chains.concat(D.watch || [])) {
        const listed = D.chains.includes(c);
        for (const q of [c.name, c.zh_name, c.ticker].filter(Boolean)) {
          state.q = q; FOUND.clear();
          const inTable = listed ? filtered().some((x) => x.id === c.id) : watchRows().some((x) => x.id === c.id);
          if (!inTable) bad.push(`table box: ${q} -> ${c.id}`);
          const hit = fdFind(q).chains.some((x) => x.id === c.id);
          if (!hit) bad.push(`finder: ${q} -> ${c.id}`);
        }
      }
      state.q = '';
      return bad;
    });
    expect(bad).toEqual([]);
  });

  test('(c) the words for a family and a scheme find their chains: 格, 多变量, UOV, Rainbow, MAYO, 哈希, lattice, Falcon, SPHINCS, XMSS', async ({ page }) => {
    const r = await page.evaluate(() => {
      const out = {};
      for (const q of ['格', '格密码', 'lattice', '多变量', 'multivariate', 'UOV', 'Rainbow', '哈希', 'hash-based', 'ML-DSA', 'Falcon', 'SLH-DSA', 'SPHINCS', 'XMSS', 'Dilithium']) {
        state.q = q; FOUND.clear(); out[q] = { rows: filtered().length, watch: watchRows().length };
      }
      state.q = 'UOV'; FOUND.clear();
      const raq = filtered().some((c) => c.id === 'raqcoin');
      state.q = '';
      return { out, raq };
    });
    for (const [q, n] of Object.entries(r.out)) expect(n.rows + n.watch, q).toBeGreaterThan(0);
    expect(r.raq).toBe(true);
  });

  test('a search on the watchlist shows in the result line and the watchlist, and ASE and QAN find their rows', async ({ page, lang }) => {
    await page.locator('#q').fill('QAN');
    await expect(page.locator('#watchlist')).toBeVisible();
    await expect(page.locator('#watchlist')).toContainText(/qan/i);
    await page.locator('#q').fill('ASE');
    await expect(page.locator('#watchlist')).toContainText(/asentum/i);
    // 0.7.25: the count line counts the listed chains only; the chains pending listing are counted in their own block
    await expect(page.locator('#count')).not.toContainText(lang === 'zh' ? '待收录名单' : 'pending listing');
  });

  test('phone width: the option counts and the notes do not scroll the page sideways', async ({ page, phone }) => {
    test.skip(!phone, 'phone projects only');
    await page.goto(page.url().split('#')[0] + '#chains?fam=multivariate');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});
