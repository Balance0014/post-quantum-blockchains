// What a holder on a phone reads first and can find out by touch (0.7.32, the phone walk of 0.7.31):
//  - a chain page opens its first card with what holders do today; the steps and the holder's further questions follow. A computer keeps the steps first;
//  - the † of the home list is explained in words right over the first cards that carry it, in the sentence a computer shows in a tip, and
//    a finger on the mark opens that tip;
//  - enlarged to 150%, the hint in the coin search is whole and a chart's title has the whole width of its card.
const { test, expect } = require('./helpers');

const CHAINS = ['bitcoin', 'ethereum', 'tron', 'algorand', 'starknet', 'litecoin', 'raqcoin', 'qrl', 'zcash', 'mochimo'];

test('A chain page: what holders do today is on a phone\'s first screen, over the steps; on a computer it follows the steps', async ({ page, u, phone }) => {
  for (const c of CHAINS) {
    await page.goto(u(`chains/${c}/`));
    const at = await page.evaluate(() => { const y = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; }; const card = y('.answer'), asks = [...document.querySelectorAll('#ha-act .ask')].map((e) => e.getBoundingClientRect().top);
      return { card, h: y('#ha-act > h2'), act: y('#ha-act > .hs-b'), first: y('#ha-act > .hs-b p'), steps: y('#ha-plan'), sig: y('#ha-sig'), asks: asks.length ? Math.min(...asks) : null, H: innerHeight, w: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
    expect(at.w, `${c}: slides sideways`).toBeLessThanOrEqual(0);
    expect(at.act.top, `${c}: the answer under its question`).toBeGreaterThanOrEqual(at.h.bottom - 1 - (phone ? 0 : 40));
    if (at.asks !== null) expect(at.asks, `${c}: the further questions under the steps`).toBeGreaterThan(at.steps.bottom - 1);
    if (phone) {
      expect(at.h.top - at.card.top, `${c}: the card opens with it`).toBeLessThan(40);
      expect(at.first.bottom, `${c}: on the first screen`).toBeLessThanOrEqual(at.H);
      expect(at.act.bottom, `${c}: over the steps`).toBeLessThanOrEqual(at.steps.top);
      expect(at.sig.top, `${c}: the signature used now under the steps`).toBeGreaterThanOrEqual(at.steps.bottom);
    } else expect(at.h.top, `${c}: a computer keeps the steps first`).toBeGreaterThanOrEqual(at.steps.bottom);
  }
});

test('every coin has the same cells in the home list: no † and no sentence of its own under a stage', async ({ page, u }) => {
  await page.goto(u(''));
  await expect(page.locator('#tbody .dg, #tbody .con-n, .dg-key')).toHaveCount(0);
});

// 0.7.40: on a chain's page a finger on the mark went to the link or the word beside it, and nothing explained the mark
test('A finger on a dagger of a chain page opens its explanation', async ({ page, u }, info) => {
  test.skip(!/-i?phone$/.test(info.project.name), 'touch, on a phone');
  let seen = 0;
  for (const id of ['mochimo', 'neptune-privacy', 'quantaureum', 'cellframe']) {
    await page.goto(u(`chains/${id}/`));
    await expect(page.locator('html[data-app="ready"]')).toBeAttached();
    for (const m of await page.locator('main .dg:visible').all()) {
      await m.evaluate((e) => e.scrollIntoView({ block: 'center' })); /* off the bars at the top */
      const tip = await m.getAttribute('data-tip'), r = await m.boundingBox(), url = page.url();
      expect(tip, `${id}: every dagger has its sentence`).toBeTruthy();
      await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
      await expect(page.getByText(tip, { exact: true }).last(), `${id}: ${tip}`).toBeVisible();
      expect(page.url()).toBe(url);
      await page.keyboard.press('Escape'); seen++;
    }
  }
  expect(seen, 'daggers touched').toBeGreaterThan(3);
});

test.describe('Enlarged to 150% on a phone', () => {
  for (const width of [260, 275]) {
    test(`At ${width} px the hint in the coin search is whole and a chart's title has its card's width`, async ({ page, u }) => {
      await page.setViewportSize({ width, height: 560 });
      await page.goto(u(''));
      const got = () => page.evaluate(() => { const i = document.querySelector('#check-q'), s = getComputedStyle(i), c = document.createElement('canvas').getContext('2d'); c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        return { hint: i.placeholder, over: c.measureText(i.placeholder).width - (i.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)),
          heads: [...document.querySelectorAll('#chartsb .fig-t')].filter((e) => e.getClientRects().length).map((e) => { const h = e.querySelector('h2,h3').getBoundingClientRect(), w = e.getBoundingClientRect(); return h.width / w.width; }) }; });
      await expect.poll(async () => (await got()).over, { message: 'the hint fits its field' }).toBeLessThanOrEqual(0);
      const g = await got();
      expect(g.hint).toContain('BTC');
      expect(g.heads.length).toBeGreaterThan(0);
      expect(Math.min(...g.heads), 'the narrowest title against its card').toBeGreaterThan(0.95);
      const split = await page.locator('.hero-lede .nw').evaluateAll((es) => es.filter((e) => new Set([...e.getClientRects()].map((r) => Math.round(r.bottom / 8))).size > 1).map((e) => e.textContent));
      expect(split, 'a number and its measure word on two lines').toEqual([]);
      // back at a normal width, the whole hint
      await page.setViewportSize({ width: 412, height: 839 });
      await expect(page.locator('#check-q')).toHaveAttribute('placeholder', await page.evaluate(() => L('check_ph')));
    });
  }
});

/* 0.7.32: the list page opens with the 15 largest coins as small cards. In two columns on a phone "Not yet · Proposal" broke after the dot on
   ten of the fifteen; on a computer the four questions under them took two lines beside half a page of empty room */
test('The 15 largest coins on the list page: an answer and its step stay on one line, the four questions share one row on a computer', async ({ page, u, lang }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(u('quantum-resistant-blockchains/'));
  const cards = await page.evaluate(() => [...document.querySelector('#largest ~ .qls-cards').querySelectorAll('small')].map((s) => {
    const g = document.createRange(); g.selectNodeContents(s);
    return { t: s.textContent, lines: new Set([...g.getClientRects()].map((r) => Math.round(r.top))).size };
  }));
  expect(cards).toHaveLength(15);
  // the two longest steps, "No public work" and "Mainnet opt-in", take a second line
  expect(cards.filter((c) => c.t.length <= (lang === 'zh' ? 10 : 18) && c.lines > 1)).toEqual([]);
  await page.setViewportSize({ width: 1280, height: 900 });
  const tops = await page.evaluate(() => [...document.querySelector('#largest ~ .row-btns').querySelectorAll('a')].map((a) => Math.round(a.getBoundingClientRect().top)));
  expect(tops).toHaveLength(4);
  expect(new Set(tops).size).toBe(1);
});
