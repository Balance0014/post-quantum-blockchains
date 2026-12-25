// 0.7.16: the ecosystem map, a style of the image maker (/make/?k=eco): every chain of the data, as its logo with its name (0.7.39;
// tickers until then: GRAM, TON's new one, said nothing to a holder of TON), in six boxes titled with the site's own stage names. What is checked: the boxes follow our own data and say nothing untrue (a chain whose main
// network is not live is never in a box that says usable now), the order inside a box, the count in each title, the picture at
// every size in both languages (no cut text, no text under the smallest size, tickers at the size a phone's feed can read, one
// footer line with the address only, "+N" adds up), the ready text, the address that opens the same image, and that the style is
// there but not the default.
const { test, expect } = require('./helpers');

const drawn = (page) => expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });

test.describe('Ecosystem map image', () => {
  test('The boxes follow the data: six stages, in order, each chain once, by rank then name, on the stage the site gives it', async ({ page, u, lang }) => {
    await page.goto(u('make/?k=eco'));
    await drawn(page);
    const r = await page.evaluate(() => {
      const f = window.PQMK.job('k=eco').f, by = (id) => D.chains.find((c) => c.id === id), out = [], keys = f.boxes.map((b) => b.k);
      if (keys.join() !== 'def,opt,test,prop,res,none') out.push(`boxes: ${keys}`);
      const all = f.boxes.flatMap((b) => b.ids);
      if (all.length !== D.chains.length || new Set(all).size !== all.length) out.push(`every chain once: ${all.length} of ${D.chains.length}`);
      for (const b of f.boxes) {
        const cs = b.ids.map(by);
        for (let i = 1; i < cs.length; i++) { const a = cs[i - 1], c = cs[i]; const ra = a.rank == null ? 1e9 : a.rank, rc = c.rank == null ? 1e9 : c.rank;
          if (ra > rc || (ra === rc && name(a).localeCompare(name(c), lang) > 0)) out.push(`${b.k}: ${a.id} before ${c.id}`); }
        for (const c of cs) {
          const live = c.category !== 'pre_mainnet';
          if (b.k === 'def' && c.stage !== 5 || b.k === 'opt' && c.stage !== 4) out.push(`${b.k}: ${c.id} stage ${c.stage}`);
          if ((b.k === 'def' || b.k === 'opt') && !live) out.push(`${b.k}: ${c.id} has no live main network`);
          const want = { test: 3, prop: 2, res: 1, none: 0 }[b.k];
          if (want != null && Math.min(c.stage, 3) !== want) out.push(`${b.k}: ${c.id} stage ${c.stage}`);
        }
        const pre = D.chains.filter((c) => c.category === 'pre_mainnet' && b.ids.includes(c.id)).map((c) => c.id).sort().join();
        if (pre !== b.pre.slice().sort().join()) out.push(`${b.k}: ringed ${b.pre} but not live are ${pre}`);
      }
      // the numbers of the headline
      const k = f.boxes[0].ids.length + f.boxes[1].ids.length;
      if (f.n !== D.chains.length || f.k !== k || f.a !== f.boxes[0].ids.length) out.push(`facts ${f.n} ${f.k} ${f.a}`);
      return { out, n: D.chains.length, sizes: f.boxes.map((b) => b.ids.length) };
    });
    expect(r.out).toEqual([]);
    expect(r.sizes.reduce((a, b) => a + b, 0)).toBe(r.n);
  });

  test('The picture at every size, in this language: whole text, legible names, a title with its count on each box, +N that adds up, the address alone in the footer', async ({ page, u, lang }) => {
    test.setTimeout(240000);
    await page.goto(u('make/?k=eco'));
    await drawn(page);
    const r = await page.evaluate(async () => {
      const P = window.PQCards, out = [], root = D.site_url.replace(/^https?:\/\//, ''), JARGON = /\bstages? ?\d|\bsafe|\bsecur|阶段|原生抗量子|安全|best|最佳|排名第|冠军/i, info = [];
      for (const by of ['', '@a_creator_with_a_long_handle_x']) for (const size of ['x', 'tg', 'og']) {
        const j = { ...window.PQMK.job(`k=eco&z=${size}${by ? '&by=' + encodeURIComponent(by) : ''}`), size }, id = `${size}${by ? ' by' : ''}`, floor = size === 'tg' ? 22 : 24;
        await P.draw(j);
        for (const t of P.cuts) out.push(`${id}: ${t}`);
        if (P.minFont < floor) out.push(`${id}: text at ${P.minFont}, under ${floor}`);
        if (P.band > 0.22) out.push(`${id}: empty band ${P.band}`);
        if (!P.foot || P.foot.lines !== 1 || !P.foot.text.startsWith(root) || /\/make\//.test(P.foot.text)) out.push(`${id}: footer ${JSON.stringify(P.foot)}`);
        for (const t of P.texts.filter((t) => t !== P.foot.text)) if (JARGON.test(t) || /…|CC BY|@balance0014|github|\d{4}-\d\d-\d\d/i.test(t)) out.push(`${id}: "${t}"`);
        const e = P.eco, say = PQSay.of(j.f);
        if (!e) { out.push(`${id}: no picture`); continue; }
        // a phone shows a 1200-px image about 360 px wide: names are at least the smallest size of the card plus 2 px
        // (a long name on its own line, or the 1200 x 630 link card, may take the smallest size for it)
        if (e.px < floor || (!by && size !== 'og' && e.px < floor + 2)) out.push(`${id}: names at ${e.px} px`);
        for (const b of e.boxes) {
          const title = say.fig.boxes.find((x) => x.k === b.k).l;
          if (!P.texts.includes(title) || !P.texts.includes(String(b.n))) out.push(`${id}: no title with a count for ${b.k}`);
          if (b.plus && !P.texts.includes(PQSay.moreOf(b.plus))) out.push(`${id}: ${b.k} hides ${b.plus} without saying "${PQSay.moreOf(b.plus)}"`);
          if (b.plus === 1) out.push(`${id}: ${b.k} says +1 (that chain could have been shown)`);
          if (b.shown + b.plus !== b.n) out.push(`${id}: ${b.k} ${b.shown}+${b.plus} != ${b.n}`);
        }
        const bare = e.names.filter(([c, t]) => { const x = D.chains.find((y) => y.id === c); return !name(x).toLowerCase().startsWith(t.toLowerCase().split(' ')[0]); });
        if (bare.length) out.push(`${id}: not a name: ${JSON.stringify(bare.slice(0, 5))}`);
        info.push([id, e.px, e.boxes.reduce((a, b) => a + b.shown, 0)]);
      }
      return { out, info };
    });
    expect(r.out).toEqual([]);
    // the square holds more of the 107 than the landscape
    const shown = Object.fromEntries(r.info.map(([id, , n]) => [id, n]));
    expect(shown.tg).toBeGreaterThanOrEqual(shown.x);
  });

  test('The maker offers it, not first: the button, the ready text, the address that opens the same image, the link to the home page', async ({ page, u, lang }) => {
    await page.goto(u('make/'));
    await drawn(page);
    await expect(page).toHaveURL(/[?&]k=overview\b/); // not the default style
    const btn = page.locator('[data-mk="kind"][data-v="eco"]');
    await expect(btn).toHaveText(lang === 'zh' ? '生态地图' : 'Ecosystem map');
    await btn.click();
    await expect(page).toHaveURL(/[?&]k=eco\b/);
    await drawn(page);
    await expect(page.locator('#mk-g-f')).toBeHidden(); // nothing of the overview's choices applies
    await expect(page.locator('#mk-scope')).toBeHidden();
    const text = await page.locator('#mk-text').inputValue();
    expect(text.split('\n')[0]).toMatch(lang === 'zh' ? /^\d+ 条区块链里，\d+ 条的主网已经支持抗量子签名/ : /^\d+ of \d+ blockchains support quantum-resistant signatures on mainnet/);
    expect(text).toContain(await page.evaluate(() => D.site_url));
    await expect(page.locator('#mk-x')).toHaveAttribute('href', /intent\/post/);
    await page.locator('[data-mk="size"][data-v="tg"]').click();
    await drawn(page);
    expect(await page.evaluate(() => { const c = document.getElementById('mk-cv'); return [c.width, c.height]; })).toEqual([1080, 1080]);
    await page.locator('#mk-by').fill('@alice');
    await page.locator('#mk-by').blur();
    await expect(page).toHaveURL(/[?&]by=%40alice\b/);
    // the address opens the same image again
    await page.reload();
    await drawn(page);
    await expect(page.locator('#mk-by')).toHaveValue('@alice');
    expect(await page.evaluate(() => [window.PQCards.eco.boxes.length, document.getElementById('mk-cv').width])).toEqual([6, 1080]);
    // the picture holds and downloads like the others
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#mk-dl').click()]);
    expect(dl.suggestedFilename()).toBe('post-quantum-eco-tg.png');
  });
});

// a chain pending listing (listing.status "watch"; a missing field is listed) is left out of the picture and the comparer's picker, and search labels it
test('A chain pending listing is not in the ecosystem image or the compare picker, and search labels it', async ({ page, u, lang }) => {
  await page.goto(u('compare/?c=bitcoin,ethereum'));
  const r = await page.evaluate(() => {
    const before = ecoFacts(), id = D.chains.find((c) => c.id === 'solana').id;
    D.chains.find((c) => c.id === id).listing = { status: 'watch' };
    const after = ecoFacts();
    return { before: before.n, after: after.n, inBox: after.boxes.some((b) => b.ids.includes(id)), wasIn: before.boxes.some((b) => b.ids.includes(id)), noField: listed(D.chains.find((c) => c.id === 'bitcoin')), watch: watching(D.chains.find((c) => c.id === id)) };
  });
  expect(r.wasIn).toBe(true);
  expect(r.inBox).toBe(false);
  expect(r.after).toBe(r.before - 1);
  expect(r.noField).toBe(true);
  expect(r.watch).toBe(true);
  // the dialog's row carries the label
  await page.keyboard.press('ControlOrMeta+KeyK');
  await page.locator('#fd-q').fill('solana');
  await expect(page.locator('#fd-l .fd-w').first()).toHaveText(lang === 'zh' ? '待收录' : 'Pending listing');
});

// two chains must not read as one project (two of them once shared the ticker QTC; two names could be cut to the same short one)
test('No two chains of the map carry the same label, and those that share a ticker are told apart, at every size', async ({ page, u }) => {
  await page.goto(u('make/?k=eco'));
  const r = await page.evaluate(async () => {
    const out = [], same = {};
    D.chains.forEach((c) => { const t = (c.ticker || '').toUpperCase(); (same[t] = same[t] || []).push(c.id); });
    const dup = Object.values(same).filter((v) => v.length > 1).flat();
    for (const size of ['x', 'tg', 'og']) {
      const job = { ...window.PQMK.job(`k=eco&z=${size}`), size };
      await PQCards.draw(job);
      const seen = {};
      for (const [id, t] of PQCards.eco.names) { (seen[t] = seen[t] || []).push(id); }
      out.push({ size, dup: Object.entries(seen).filter(([, v]) => v.length > 1).map(([t]) => t), shown: dup.filter((id) => PQCards.eco.names.some(([i]) => i === id)).length });
    }
    return { out, dup };
  });
  // 0.7.17: QTC Chain, the second QTC, is on the watchlist now, so the map has no two chains with one ticker today: the rule below holds either way
  for (const o of r.out) expect(o.dup, `${o.size}: one label on two chains`).toEqual([]);
});
