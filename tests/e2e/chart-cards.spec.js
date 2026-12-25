// 0.7.15: one card for every chart popup (cardHTML in app.js). The reader's questions at a chart: how much, up or down, is it unusual, what happened.
// A card is made only when it has a change, a share, a rank or an event; it never covers the point it is about (beside the line on a desktop,
// a fixed place under the chart on a phone; the milestone marks' card sits above or below the mark, on a phone on the other half of the screen).
const { test, expect } = require('./helpers');

const hit = (a, b, pad = 0) => a.x < b.x + b.width + pad && b.x < a.x + a.width + pad && a.y < b.y + b.height + pad && b.y < a.y + a.height + pad;
const KINDS = /\b(chg|share|rank|event)\b/;

test.describe('Chart cards', () => {
  test('attention: every card has a change, a share, a rank or an event; no statistics jargon; the date and the number come first', async ({ page, u }) => {
    await page.goto(u('attention/'));
    const box = page.locator('#att-chart'), tip = page.locator('#att-tip');
    await box.focus();
    await box.press('End');
    const seen = new Set();
    for (let i = 0; i < 40; i++) {
      await expect(tip.locator('.pqc')).toHaveCount(1);
      const kinds = await tip.locator('.pqc').getAttribute('data-pqc');
      expect(kinds, 'a card without change, share, rank or event').toMatch(KINDS);
      const t = await tip.innerText();
      expect(t, 'the lay reader cannot use a median of normal weeks').not.toMatch(/median|中位/i);
      expect(await tip.locator('.pqc > *').first().evaluate((e) => e.className), 'the date is the first line').toBe('pqc-d');
      expect(t).toMatch(/\d/);
      seen.add(kinds);
      await box.press('ArrowLeft'); await box.press('ArrowLeft'); await box.press('ArrowLeft');
    }
    expect([...seen].some((k) => /chg/.test(k)), 'a card with its change on the week before').toBe(true);
    await expect(tip.locator('.pqc-c').first()).toContainText(/%/);
  });

  test('attention: a peak flag opens a card with the event, its short name and a source link', async ({ page, u }) => {
    await page.goto(u('attention/#v?range=5y'));
    const flag = page.locator('#att-chart svg a[href^="#ev-"]').first();
    await expect(flag).toHaveCount(1);
    await flag.dispatchEvent('click');
    const e = page.locator('#att-tip .pqc-e');
    await expect(e.first()).toBeVisible();
    await expect(e.first().locator('b')).toHaveText(/\S{3,}/);
    await expect(e.first().locator('a[target="_blank"]')).toHaveAttribute('href', /^https:\/\//);
  });

  test('attention: each peak is one row with its day, what happened, its multiple as a bar and the time back; the quote opens with a tap', async ({ page, u, phone }) => {
    await page.goto(u('attention/'));
    const rows = await page.locator('.att-ev').evaluateAll((ls) => ls.map((li) => ({ id: li.id, h: li.getBoundingClientRect().height, open: li.querySelector('details').open, day: !!li.querySelector('.att-day').textContent.trim(),
      what: li.querySelector('.att-what').textContent.trim(), x: li.querySelector('.att-mult') && parseFloat(li.querySelector('.att-mult b').textContent), w: li.querySelector('.att-mult') && li.querySelector('.att-mult i i').getBoundingClientRect().width / li.querySelector('.att-mult > i').getBoundingClientRect().width,
      back: li.querySelector('.att-back') && li.querySelector('.att-back').textContent.trim(), q: !!li.querySelector('a[target="_blank"]') })));
    const peaks = rows.filter((r) => r.id), eps = await page.evaluate(() => D.att.episodes.filter((e) => e.events.length));
    expect(peaks).toHaveLength(eps.length);
    const top = Math.max(...eps.map((e) => e.ratio));
    for (const r of peaks) {
      const e = eps[+r.id.slice(3) - 1];
      expect(r.open).toBe(false); expect(r.day && r.what.length > 3 && r.back.length > 2 && r.q, r.id).toBe(true);
      expect(r.x, r.id).toBeCloseTo(e.ratio, 1); expect(r.w, r.id).toBeCloseTo(e.ratio / top, 1);
      expect(r.h, `${r.id}: half of what a peak took in 0.7.30 (each further event, with its own day, is a line more on a phone)`).toBeLessThan(phone ? 126 + 24 * (e.events.length - 1) : 70);
    }
    const last = page.locator(`#${peaks[peaks.length - 1].id}`);
    await expect(last.locator('blockquote')).toBeHidden();
    await last.locator('summary').click();
    await expect(last.locator('blockquote')).toBeVisible();
    await page.goto('about:blank');
    await page.goto(u('attention/#' + peaks[0].id)); // the address of a peak opens its row
    await expect(page.locator(`#${peaks[0].id} a[target="_blank"]`).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test('attention: the card does not cover the point (beside the line on a desktop, under the chart on a phone)', async ({ page, u, phone }) => {
    await page.goto(u('attention/'));
    const svg = page.locator('#att-chart > svg'), tip = page.locator('#att-tip');
    await svg.scrollIntoViewIfNeeded();
    const b = await svg.boundingBox();
    for (const f of [0.15, 0.5, 0.9]) {
      const x = b.x + b.width * f, y = b.y + b.height * 0.6;
      if (phone) await page.touchscreen.tap(x, y); else { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); }
      await expect(tip.locator('.pqc')).toHaveCount(1);
      const line = await page.locator('#att-chart .att-cur').boundingBox(), card = await tip.boundingBox(), c = await svg.boundingBox();
      expect(hit({ ...line, x: line.x - 6, width: line.width + 12 }, card), `the card covers the line at ${f}`).toBe(false);
      if (phone) expect(card.y, 'under the chart').toBeGreaterThanOrEqual(c.y + c.height - 1);
      expect(card.x).toBeGreaterThanOrEqual(0); expect(card.x + card.width).toBeLessThanOrEqual(page.viewportSize().width);
    }
  });

  test('page views chart: a month shows its views, the change on the month before and, when unusual, one plain line', async ({ page, u, phone }) => {
    await page.goto(u('attention/'));
    const box = page.locator('#att-wiki');
    await box.scrollIntoViewIfNeeded();
    const b = await box.locator(':scope > svg').boundingBox();
    const x = b.x + b.width * 0.8, y = b.y + b.height * 0.5;
    if (phone) await page.touchscreen.tap(x, y); else await page.mouse.move(x, y);
    const card = page.locator('#wk-tip .pqc');
    await expect(card).toHaveCount(1);
    await expect(card).toHaveAttribute('data-pqc', KINDS);
    await expect(card.locator('.pqc-c')).toContainText(/%/);
    expect(await box.locator(':scope > svg .wm-c-svg').count(), 'one watermark in the plot (0.7.31)').toBe(1);
  });

  test('milestones: every mark with a card has a rank, change, share or event; the card never covers its mark', async ({ page, u, phone }) => {
    await page.goto(u('milestones/'));
    const bad = await page.evaluate(() => [...document.querySelectorAll('[data-card]')].map((e) => JSON.parse(e.dataset.card)).filter((o) => !(o.rank || o.hi || (o.chg && o.chg.p != null) || (o.bar && o.bar.some((b) => b[1])) || (o.ev && o.ev.length))).length);
    expect(bad, 'a card without change, share, rank or event').toBe(0);
    expect(await page.locator('[data-card]').count(), 'marks with cards').toBeGreaterThan(30);
    expect(await page.locator('[data-tip]:not(.dg):not(.sdot)').count(), 'no old text-only tooltip left on a chart mark').toBe(0);
    for (const sel of ['.cum a.pt', '.goal-d[data-card]', '#mbody .mc[data-card]']) {
      await page.goto(u('milestones/')); // a fresh page for each kind of mark (Firefox kept the pointer where the last card was)
      const el = page.locator(sel).nth(sel.includes('pt') ? 5 : 2);
      if (phone && !(await el.isVisible())) continue; // the phone shows one milestone chart at a time (a tab); the dots chart is always there
      await el.scrollIntoViewIfNeeded();
      await page.waitForTimeout(900); // the chart grows in once when it scrolls into view; point at it when it has stopped
      const eb = await el.boundingBox();
      if (phone) await page.touchscreen.tap(eb.x + eb.width / 2, eb.y + eb.height / 2); else await el.hover();
      const pop = page.locator('#pop');
      await expect(pop.locator('.pqc'), sel).toBeVisible();
      let pb, now; // Firefox can report no box for an instant while the card is being placed: both are read again until they are there
      await expect(async () => { pb = await pop.boundingBox(); now = await el.boundingBox(); expect(pb && now, `${sel}: card and mark are on the page`).toBeTruthy(); }).toPass({ timeout: 4000 });
      expect(hit(pb, now), `${sel}: the card covers its mark`).toBe(false);
      expect(pb.x).toBeGreaterThanOrEqual(0); expect(pb.x + pb.width).toBeLessThanOrEqual(page.viewportSize().width + 1);
      expect(await pop.locator('.pqc').getAttribute('data-pqc')).toMatch(KINDS);
      await page.keyboard.press('Escape');
      if (phone) await page.touchscreen.tap(2, 300);
    }
  });
});
