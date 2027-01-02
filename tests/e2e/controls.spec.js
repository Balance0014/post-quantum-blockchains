// Two layout rules (12-03), checked at three widths (375, 768, 1440) in both languages:
//  - a control's words stay on one line: every button, pill, chip and label has one line box of text (counted with
//    Range.getClientRects on its text), so Chinese never breaks a word like 本周 into 本 / 周; too long, it ends in an
//    ellipsis. Row-style buttons that hold a full sentence (.qrisk) and the status tag in a chain page's answer line, which
//    can be a phrase and wraps instead of being cut (12-03), are not controls of this kind.
//  - text in a chart never overlaps: within one chart, the boxes of its labels and its numbered flags are pairwise apart,
//    for every range and scale the chart offers.
const { test, expect } = require('./helpers');

const WIDTHS = [375, 768, 1440];
const PAGES = ['', 'chains/bitcoin/', 'chains/near/', 'chains/raqcoin/', 'chains/algorand/', 'chains/qrl/', 'chains/starknet/', 'chains/stellar/',
  'official/', 'attention/', 'x/', 'milestones/', 'method/', 'data/', 'designers/', 'about/', 'edge-cases/', 'verify/'];
const CONTROLS = 'button:not(.qrisk), .btn, .chip, .ttag, .nptag, .att-n, [role=tab]';

const wrapped = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent && e.textContent.trim() && !e.closest('[hidden], details:not([open])')).map((e) => {
  const tops = []; const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n;
  while ((n = tw.nextNode())) { if (!n.textContent.trim()) continue; const r = document.createRange(); r.selectNodeContents(n);
    for (const q of r.getClientRects()) if (q.width > 1 && q.height > 1) tops.push(q.top); }
  const lines = tops.sort((a, b) => a - b).filter((t, i, a) => i === 0 || t - a[i - 1] > 8).length;
  return lines > 1 ? `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} "${e.textContent.trim().replace(/\s+/g, ' ').slice(0, 40)}" ${lines} lines` : null;
}).filter(Boolean);

const overlaps = () => [...document.querySelectorAll('figure svg, .att-chart svg')].flatMap((svg) => {
  const id = svg.closest('[id]')?.id || '?';
  const boxes = [...svg.querySelectorAll('text, circle[r="11"]')].filter((t) => !t.closest('.wm-c-svg, .wm-c') && !(t.tagName === 'text' && t.closest('a') && t.closest('a').querySelector('circle')))
    .map((t) => ({ t, r: t.getBoundingClientRect(), s: (t.textContent || '').trim() || 'flag' })).filter((b) => b.r.width > 0);
  const out = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i].r, b = boxes[j].r;
    if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) out.push(`${id}: "${boxes[i].s}" overlaps "${boxes[j].s}"`);
  }
  return out;
});

test.describe('Controls and chart labels', () => {
  test.skip(({ isMobile, browserName }) => isMobile || browserName !== 'chromium', 'the widths are set by the test itself; one engine is enough for layout');
  for (const w of WIDTHS) {
    test(`At ${w}px every control's words stay on one line`, async ({ page, u }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: w, height: 900 });
      const bad = [];
      for (const p of PAGES) { await page.goto(u(p)); bad.push(...(await page.evaluate(wrapped, CONTROLS)).map((x) => `/${p} ${x}`)); }
      expect(bad).toEqual([]);
    });

    test(`At ${w}px no two labels in a chart overlap (home, milestones, attention in every range and scale)`, async ({ page, u }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width: w, height: 900 });
      const bad = [];
      for (const p of ['', 'milestones/']) { await page.goto(u(p)); bad.push(...(await page.evaluate(overlaps)).map((x) => `/${p} ${x}`)); }
      await page.goto(u('attention/'));
      // 0.7.15: the presets, and windows of the reader's own (days, weeks, months), each linear and log (the scale sits in a small menu)
      const end = await page.evaluate(() => window.PQ.att.end);
      const wins = [['preset', '3m'], ['preset', '1y'], ['preset', '5y'], ['preset', 'all'], ['win', `${+end.slice(0, 4) - 1}-03-01_${end}`], ['win', `${+end.slice(0, 4) - 4}-02-10_${+end.slice(0, 4) - 2}-11-20`], ['win', `${end.slice(0, 7)}-01_${end}`]];
      for (const [k, v] of wins) for (const lg of ['false', 'true']) {
        if (k === 'preset') await page.locator(`.att-ctl [data-range="${v}"]`).click(); else await page.goto(u(`attention/#v?win=${v}`));
        await page.locator('.att-menu > summary').click(); await page.locator(`.att-ctl [data-log="${lg}"]`).click();
        await page.waitForTimeout(150);
        bad.push(...(await page.evaluate(overlaps)).map((x) => `/attention/ ${v} log=${lg} ${x}`));
      }
      expect(bad).toEqual([]);
    });

    // 0.7.15 (replaces the weeks/months buttons of 12-09): the interval follows the window: days up to 150 days, weeks to about 5 years, months beyond.
    // The weekly chart leaves the week in progress off (the 7-day dot says it); months add up to the days
    test(`At ${w}px the attention chart's interval follows its window`, async ({ page, u }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(u('attention/'));
      const A = await page.evaluate(() => window.PQ.att);
      const box = page.locator('#att-chart');
      await page.locator('.att-ctl [data-range="all"]').click();
      await expect(box).toHaveAttribute('data-gran', 'm');
      await expect(box.locator('.att-l7')).toHaveCount(0);
      const days = await (await page.request.get('data/attention/x_daily.json')).json();
      const sum = days.days.filter((d) => d.date.startsWith(A.months[A.months.length - 2][0])).reduce((n, d) => n + d.all, 0);
      const m = A.months[A.months.length - 2];
      expect(m[1] + m[2] + m[3], 'a month is the sum of its days').toBe(sum);
      await page.locator('.att-ctl [data-range="1y"]').click();
      await expect(box).toHaveAttribute('data-gran', 'w');
      await expect(box.locator('.att-l7')).toHaveCount(1);
      await expect(box.locator('.att-run')).toHaveCount(0);
      const from = new Date(Date.parse(A.end) - 121 * 864e5).toISOString().slice(0, 10); // 122 days, in any part of the year (0.7.69: it was 1 September of the last day's year)
      await page.goto(u(`attention/#v?win=${from}_${A.end}`));
      await expect(box).toHaveAttribute('data-gran', 'd'); // the day by day counts arrive on demand
      const n = await box.getAttribute('data-n');
      expect(+n, 'one point per day').toBe(122);
      await expect(box.locator('.att-l7')).toHaveCount(0);
      await expect(box.locator('.att-ax')).toHaveText(/day|天/);
    });
  }
});

// 0.7.31 (P206, 老板 12-23; it replaces 12-21's "no signature on the page"): every large chart with a plot area has one faint "@balance0014"
// in the middle of the plot, about two fifths of its width, under the data. Tables, lists, answers and number cards have none.
test.describe('Chart watermark', () => {
  test.skip(({ secondLanguage }) => secondLanguage, 'the mark is the same in both languages');
  // the box a chart is drawn in: its grid lines when it is an SVG, else the box less the column of names left of the plot (--wx)
  const measure = () => [...document.querySelectorAll('main .wm-c, main .wm-c-svg')].filter((w) => w.getClientRects().length).map((w) => {
    const svg = w.classList.contains('wm-c-svg') ? w.closest('svg') : null, host = svg || w.parentElement, r = w.getBoundingClientRect(), cs = getComputedStyle(w);
    let l, rt, t, b, under;
    if (svg) {
      const ls = [...svg.querySelectorAll('line')].filter((x) => !x.closest('g') && !x.classList.contains('att-cur')).map((x) => x.getBoundingClientRect()).filter((x) => x.width > 100 || x.height > 100);
      l = Math.min(...ls.map((x) => x.left)); rt = Math.max(...ls.map((x) => x.right)); t = Math.min(...ls.map((x) => x.top)); b = Math.max(...ls.map((x) => x.bottom));
      const data = svg.querySelector(':scope > path, .sigsz-pt'); under = !!(w.compareDocumentPosition(data) & Node.DOCUMENT_POSITION_FOLLOWING);
    } else {
      const h = host.getBoundingClientRect(), first = host.querySelector('.rt, .ld-track'); l = first ? first.getBoundingClientRect().left : h.left; rt = h.right; t = h.top; b = h.bottom;
      under = cs.zIndex === '-1' && getComputedStyle(host).isolation === 'isolate' && host.firstElementChild === w;
    }
    return { on: host.id || (/ld-grid/.test(host.className) ? 'ld-grid' : host.closest('[id]').id), text: w.textContent, wide: r.width / (rt - l), x: ((r.left + r.right) / 2 - (l + rt) / 2) / (rt - l), y: ((r.top + r.bottom) / 2 - (t + b) / 2) / (b - t), o: +cs.opacity, under, off: r.left < l - 1 || r.right > rt + 1, clicks: cs.pointerEvents, hid: w.getAttribute('aria-hidden') };
  });
  // page: the charts that have it (on a phone the deadlines are a list)
  const ON = { '': ['fig-years'], 'milestones/': ['fig-since', 'fig-months'], 'official/': ['ld-grid'], 'attention/': ['att-chart', 'att-wiki'], 'designers/': ['sigsz-plot'], 'chains/qrl/': [], 'compare/': [], 'changes/': [], 'data/': [] };
  for (const [p, want] of Object.entries(ON)) for (const theme of ['dark', 'light']) {
    test(`/${p}: the charts with a plot area carry the watermark, nothing else does (${theme})`, async ({ page, u, phone }) => {
      await page.addInitScript((t) => localStorage.setItem('pq-theme', t), theme);
      await page.goto(u(p));
      await page.evaluate(() => { const s = document.createElement('style'); s.textContent = '*{content-visibility:visible!important;transition:none!important;animation:none!important}'; document.head.append(s); document.querySelectorAll('.mf').forEach((f) => f.classList.add('open', 'in')); });
      if (want.length) await expect(page.locator('main .wm-c, main .wm-c-svg').first()).toBeAttached();
      const got = await page.evaluate(measure);
      expect(got.map((g) => (g.on === 'mbody' ? 'fig-months' : g.on)).sort()).toEqual(want.filter((x) => !(phone && /ld-grid/.test(x))).sort());
      for (const g of got) {
        expect(g.text, g.on).toBe('@balance0014');
        expect(g.wide, `${g.on}: about two fifths of the plot`).toBeGreaterThan(0.36); expect(g.wide, g.on).toBeLessThan(0.44);
        // the attention chart's steps aside for its label and flags (attention-dates.spec.js); every other one is in the middle
        const free = g.on === 'att-chart';
        expect(Math.abs(g.x), `${g.on}: in the middle, sideways`).toBeLessThan(free ? 0.31 : 0.03); expect(Math.abs(g.y), `${g.on}: in the middle, up and down`).toBeLessThan(free ? 0.5 : 0.08);
        expect(g.o, `${g.on}: faint, but there`).toBeGreaterThanOrEqual(0.07); expect(g.o, g.on).toBeLessThanOrEqual(0.12);
        expect(g.under, `${g.on}: under the data`).toBe(true); expect(g.off, `${g.on}: inside the plot`).toBe(false);
        expect([g.clicks, g.hid], `${g.on}: not in the way of a finger or a screen reader`).toEqual(['none', 'true']);
      }
      await expect(page.locator('main :is(table, .answer, .card.entry, .kpis, #fig-stages, #fig-algo, .stream) :is(.wm-c, .wm-c-svg)')).toHaveCount(0);
    });
  }
  test('another range of the milestones chart and of the attention chart keeps it', async ({ page, u }) => {
    await page.goto(u('milestones/'));
    for (const r of ['all', 'm3']) { await page.evaluate((x) => document.querySelector(`[data-rng="${x}"]`).click(), r); await expect(page.locator('#mbody .wm-c')).toHaveCount(1); }
    await page.goto(u('attention/'));
    for (const r of ['3m', '5y', 'all']) { await page.locator(`.att-ctl [data-range="${r}"]`).click(); await expect(page.locator('#att-chart .wm-c-svg')).toHaveCount(1); }
  });
  test('an image made from a chart carries it too; an image without a chart does not', async ({ page, u }) => {
    for (const [p, sel, want] of [['compare/?c=bitcoin,qrl', '.pg-share .share-b', false], ['attention/', '.att-fig-h .share-b', true]]) {
      await page.goto(u(p));
      await page.evaluate(() => document.querySelectorAll('.mf').forEach((f) => f.classList.add('open', 'in')));
      await page.locator(sel).first().scrollIntoViewIfNeeded();
      await page.locator(sel).first().click();
      await expect.poll(() => page.evaluate(() => (window.PQCards && window.PQCards.texts.length ? window.PQCards.handle : null)), { message: `${p}: the share image is drawn` }).toBe(want);
    }
    // the images of the size chart and the yearly chart are drawn when the site is built (og_cards.js), with the same code
    expect(await page.evaluate(async () => { const pt = (id, fam, pk, sig) => ({ id, name: id, fam, pk, sig, n: 1, ids: ['qrl'] }), out = [];
      for (const job of [{ kind: 'scatter', path: 'designers/share/sizes/', f: { t: 'scatter', n: 2, pts: [pt('ml-dsa-44', 'lattice', 1312, 2420), pt('xmss', 'hash', 64, 2500)] } },
        { kind: 'page', path: 'charts/years/', f: { t: 'yrs', y0: 2024, y: 2026, k: 17, years: [[2024, 0], [2025, 2], [2026, 17]] } }]) { await PQCards.draw({ size: 'og', ...job }); out.push(PQCards.handle); }
      return out; })).toEqual([true, true]);
    // 0.7.67: a new year has no launch yet, then one. Both are drawn, and the bar of the busiest year stays inside the picture (1 January 2027: 17 / 0 stopped the whole deploy)
    expect(await page.evaluate(async () => { const top = [];
      for (const k of [0, 1]) { const cv = await PQCards.draw({ kind: 'page', size: 'og', path: 'charts/years/', f: { t: 'yrs', y0: 2024, y: 2026, k: 17, years: [[2024, 0], [2025, 2], [2026, 17], [2027, k]] } }); top.push([...cv.getContext('2d').getImageData(0, 0, cv.width, 12).data].join()); }
      return top[0] === top[1]; }), 'nothing is drawn over the top edge').toBe(true);
  });
});

// O5 (12-03, acceptance E9): on a 375px phone every tap target on /official/, /designers/ and a designer's page (0.7.8) is at least 44px tall and 24px
// wide. A target's area includes a transparent ::after hit area (the timeline markers keep their 28px look). Links inside
// running text and glossary terms are exempt, as WCAG 2.5.8 exempts inline targets.
test.describe('Tap targets on a phone', () => {
  test.skip(({ isMobile, browserName }) => isMobile || browserName !== 'chromium', 'the width is set by the test itself');
  for (const p of ['official/', 'designers/', 'designers/jintai-ding/']) {
    test(`/${p}: every tap target is at least 44px tall at 375px`, async ({ page, u }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(u(p));
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      const small = await page.evaluate(() => [...document.querySelectorAll('a[href], button, summary, input, select')].filter((e) => e.offsetParent).map((e) => {
        const q = e.getBoundingClientRect(); if (!q.width) return null;
        const par = e.parentElement;
        if (e.tagName === 'A' && getComputedStyle(e).display === 'inline' && /^(P|LI|DD|TD|SPAN)$/.test(par.tagName) && par.textContent.trim().length > e.textContent.trim().length + 2) return null;
        const a = getComputedStyle(e, '::after'); let h = q.height, w = q.width;
        if (a.content !== 'none' && a.position === 'absolute') { const t = parseFloat(a.top) || 0, b = parseFloat(a.bottom) || 0, l = parseFloat(a.left) || 0, r = parseFloat(a.right) || 0; h = Math.max(h, q.height - t - b); w = Math.max(w, q.width - l - r); }
        return h < 43.5 || w < 24 ? `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} "${e.textContent.trim().slice(0, 30)}" ${Math.round(w)}x${Math.round(h)}` : null;
      }).filter(Boolean));
      expect(small).toEqual([]);
    });
  }
});

// 12-16 second walk: on every page type a link or button that is a line of its own is at least 44px tall at 375px (the hit area of a
// transparent ::after counts; a link inside running text is exempt, as WCAG 2.5.8 exempts inline targets). Run in both languages.
test.describe('Tap targets on a phone: every page type', () => {
  test.skip(({ isMobile, browserName }) => isMobile || browserName !== 'chromium', 'the width is set by the test itself');
  for (const p of ['', 'chains/bitcoin/', 'compare/', 'compare/?c=', 'compare/bitcoin-vs-ethereum/', 'changes/', 'make/', 'method/', 'about/', 'milestones/', 'attention/', 'x/', 'questions/', 'view/', 'fix/', 'notes/', 'verify/', 'official/', 'designers/', 'edge-cases/']) {
    test(`/${p}: no link or button that is a line of its own is under 44px tall`, async ({ page, u }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(u(p));
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      const small = await page.evaluate(() => [...document.querySelectorAll('a[href], button, summary')].filter((e) => e.offsetParent).map((e) => {
        const q = e.getBoundingClientRect(); if (!q.width) return null;
        // 0.7.50: the logos of the milestones charts, packed by date. The first tap only shows whose it is and the day (home-interactions.spec.js), so a slip opens no page; each stays 24px
        if (e.matches('#fig-since a.sl[data-card]') || (e.matches('#fig-since .goal-s a[data-card]') && q.width >= 24 && q.height >= 24)) return null;
        let par = e.parentElement; while (par.classList.contains('zh-keep') || par.classList.contains('nb-w') || par.classList.contains('nb-l') || (par.tagName === 'SPAN' && /^\[.*\]$/.test(par.textContent.trim()) && par.textContent.trim().length === e.textContent.trim().length + 2)) par = par.parentElement; // 0.7.56: a long "[source]" at the end of a sentence has the wrapper without the class
        // (a line-break wrapper is not text of its own: the Chinese one, and 0.7.28 the one that keeps "〔source〕" on one line)
        if (e.tagName === 'A' && getComputedStyle(e).display === 'inline' && par.textContent.trim().length > e.textContent.trim().length + 2) return null;
        const a = getComputedStyle(e, '::after'); let h = q.height;
        if (a.content !== 'none' && a.position === 'absolute') { const t = parseFloat(a.top) || 0, b = parseFloat(a.bottom) || 0; h = Math.max(h, q.height - t - b, parseFloat(a.height) || 0); } // (its own height: 0.7.44, the box it fills can be a line around the number)
        return h < 43.5 ? `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} "${e.textContent.trim().slice(0, 30)}" ${Math.round(q.width)}x${Math.round(h)} in ${par.className.slice(0, 24)}` : null;
      }).filter(Boolean));
      expect(small).toEqual([]);
      // the other way round: a link inside a sentence (words or punctuation follow it) keeps the line's height (made a 44px box, it pushed the "）" after it to the next line)
      const boxed = await page.evaluate(() => [...document.querySelectorAll('main a[href]')].filter((e) => e.offsetParent && getComputedStyle(e).display === 'inline-flex' && parseFloat(getComputedStyle(e).minHeight) >= 44)
        .filter((e) => !e.matches('.hq-n a')) // the home page's list of chain names: each name and its comma are one list item, side by side
        .filter((e) => { const h = e.parentElement.classList.contains('zh-keep') ? e.parentElement : e; return [h.nextSibling, e.nextSibling].some((n) => n && n.nodeType === 3 && /^\s*[\p{L}\p{N}）)。.，,、；;：:!?！？]/u.test(n.data)); })
        .map((e) => `"${e.textContent.trim().slice(0, 30)}" in "${e.parentElement.closest('p, li, td, dd, div').textContent.trim().slice(0, 60)}"`));
      expect(boxed, 'links inside a sentence made 44px boxes').toEqual([]);
    });
  }
});

// 12-16 audit: the timeline dots on /milestones/, the chain names on /x/ and the news line on the home page were
// tap targets under 44px. What a finger meets is measured at the point: the centre of the control and the points 21px above and
// below it must still be the control (its own box or its transparent ::after hit area). Where neighbours lie closer than 44px
// (the timeline dots) the hit area itself is measured.
test.describe('Tap targets on a phone (12-16)', () => {
  test.skip(({ isMobile, browserName }) => isMobile || browserName !== 'chromium', 'the width is set by the test itself');
  // 0.7.26 (独立验收 #4): the attention page's "Source" links and its peak markers (an SVG link: measured by its client rects)
  for (const [p, sel] of [['x/', 'main a.upd-c'], ['changes/', 'main a.upd-c'], ['attention/', '.att-ev-b p>a'], ['attention/', 'main a[href^="#ev-"]']]) {
    test(`/${p}: ${sel} is a 44px target at 375px`, async ({ page, u }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(u(p));
      await page.evaluate(() => document.querySelectorAll('.att-ev details').forEach((d) => { d.open = true; })); // 0.7.31: a peak opens with a tap
      const short = await page.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => {
        e.scrollIntoView({ block: 'center' });
        const r = e.getBoundingClientRect(), x = r.left + Math.min(r.width / 2, 20), cy = r.top + r.height / 2;
        let up = 0, down = 0;
        for (let d = 1; d <= 30; d++) { const t = document.elementFromPoint(x, cy - d); if (t && e.contains(t)) up = d; else break; }
        for (let d = 1; d <= 30; d++) { const t = document.elementFromPoint(x, cy + d); if (t && e.contains(t)) down = d; else break; }
        return up + down + 1 < 43.5 ? `${e.textContent.trim().slice(0, 20)} ${up + down + 1}px` : null;
      }).filter(Boolean), sel);
      expect(short).toEqual([]);
    });
  }
  test('/: the news line of the first screen is a 44px target across its whole width', async ({ page, u }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(u(''));
    await page.locator('.news-w').scrollIntoViewIfNeeded(); // 0.7.44: it stands under the six stages
    const r = await page.locator('.news-w').boundingBox();
    expect(r.height).toBeGreaterThanOrEqual(43.5);
    const hit = await page.evaluate((b) => [b.x + 8, b.x + b.width / 2, b.x + b.width - 8].map((x) => [b.y + 2, b.y + b.height - 2].every((y) => !!document.elementFromPoint(x, y).closest('a.news-a'))), r);
    expect(hit).toEqual([true, true, true]);
  });
  // 12-16: on a desktop the timeline dots and the chain names on /x/ have a hit area of at least 24 by 24 px (the dots keep their look);
  // where the dots lie close, a click on a dot's centre goes to that dot, not to the one drawn over it.
  test('/milestones/ and /x/: desktop hit areas of at least 24px; a click on a dot reaches that dot', async ({ page, u, phone }) => {
    test.skip(phone, 'desktop sizes; the phone sizes are tested above and below');
    await page.goto(u('milestones/'));
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('a.pt')].filter((e) => e.offsetParent).length)).toBeGreaterThan(5);
    const box = (sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent).map((e) => {
      const r = e.getBoundingClientRect(), a = getComputedStyle(e, '::after');
      return a.position === 'absolute' ? [Math.round(r.width - parseFloat(a.left) - parseFloat(a.right)), Math.round(r.height - parseFloat(a.top) - parseFloat(a.bottom))] : [Math.round(r.width), Math.round(r.height)];
    }), sel);
    // polled: the chart grows into place for 600 ms, and a dot measured on the way is a pixel short
    await expect.poll(async () => (await box('a.pt')).filter(([w, h]) => w < 24 || h < 24), { message: 'dots with a smaller hit area' }).toEqual([]);
    const hrefs = await page.evaluate(() => [...document.querySelectorAll('a.pt')].filter((e) => e.offsetParent).map((e) => e.getAttribute('href')));
    for (const h of hrefs.slice(0, 40).filter((_, i) => i % 3 === 0)) {
      await page.goto(u('milestones/'));
      // two chains that started days apart stand 7 px apart: the page picks the dot nearest to the pointer once its script runs; before that the browser takes the one drawn on top
      await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
      const c = await page.locator(`a.pt[href="${h}"]`).first().evaluate((e) => { e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await page.mouse.click(c[0], c[1]);
      await expect(page, `a click on the dot for ${h}`).toHaveURL(new RegExp(`${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
    }
    await page.goto(u('x/'));
    expect((await box('a.xc')).filter(([, h]) => h < 24), 'chain names with a smaller hit area').toEqual([]);
  });

  test('/milestones/: a timeline dot has a 44px hit area', async ({ page, u }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(u('milestones/'));
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('a.pt')].filter((e) => e.offsetParent).length)).toBeGreaterThan(5);
    const dotSizes = () => page.evaluate(() => [...document.querySelectorAll('a.pt')].filter((e) => e.offsetParent).map((e) => {
      const r = e.getBoundingClientRect(), a = getComputedStyle(e, '::after');
      return a.position === 'absolute' ? Math.round(Math.min(r.width - parseFloat(a.left) - parseFloat(a.right), r.height - parseFloat(a.top) - parseFloat(a.bottom))) : Math.round(Math.min(r.width, r.height));
    }));
    expect((await dotSizes()).length).toBeGreaterThan(5);
    await expect.poll(async () => (await dotSizes()).filter((d) => d < 44), 'dots with a smaller hit area once the chart has grown in').toEqual([]);
  });
});

// 0.7.8 (专页 12-10): Chinese on a narrow phone, 360 and 390 px (the commonest Android and iPhone widths), in Chromium and
// WebKit. Every line of a page's text is read character by character (Range.getClientRects), per line box (a <br> ends a
// line): a line never starts with closing punctuation or a "·" separator (code in a copy box may), and a number never ends
// a line while the Chinese character next to it starts the next (7 / 天, 第 / 3). No box cuts off part of a list (its items
// half hidden or more) unless its section has a control that opens it, and nothing runs off the side of the screen. The
// first page also checks the checker: a sample of each fault, put on the page, must be reported.
const ZH_PAGES = [...PAGES, 'changes/', 'questions/', 'compare/', 'make/', 'fix/', 'disclaimer/', 'view/?c=btc,eth,sol'];
const zhLines = () => {
  const NOSTART = /[，。、；：？！）」』】》〉”’%％·…,.;:?!)\]}]/, CJK = /[㐀-鿿]/, out = [];
  const hid = new Map(), hidden = (e) => {
    if (!e || e === document.documentElement) return false;
    if (!hid.has(e)) { const s = getComputedStyle(e); hid.set(e, s.display === 'none' || s.visibility === 'hidden' || e.hidden || hidden(e.parentElement)); }
    return hid.get(e);
  };
  const box = (n) => { let x = n.parentElement; while (x && /^(inline|contents)$/.test(getComputedStyle(x).display)) x = x.parentElement; return x; };
  const main = document.querySelector('main'), groups = new Map();
  const tw = document.createTreeWalker(main, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  // an element that is its own box (a 44px source link drawn inline-block since 0.7.28, a row of chips) ends the run of text before
  // it: the text after it is not judged against the text before it (0.7.29: "出处：" at a line's end, then the link on the next
  // line with "· " beside it, was read as a line starting with "·"; "Falcon-1024", its chips, then "设计者" as a number split
  // from its word). Text inside the box is judged on its own, as before
  const own = (e) => e.tagName === 'BR' || (!/^(inline|contents|none)$/.test(getComputedStyle(e).display) && !hidden(e));
  for (let n; (n = tw.nextNode());) {
    if (n.nodeType === 1 ? !own(n) : !n.data.trim() || hidden(n.parentElement)) continue;
    const c = box(n); if (!groups.has(c)) groups.set(c, []); groups.get(c).push(n);
  }
  for (const [c, nodes] of groups) {
    let prev = null, sp = false;
    for (const n of nodes) {
      if (n.nodeType === 1) { prev = null; sp = false; continue; }
      for (let i = 0; i < n.data.length; i++) {
        if (/\s/.test(n.data[i])) { sp = true; continue; }
        const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
        const q = [...r.getClientRects()].find((x) => x.width > 0.5); if (!q) continue;
        if (prev && q.top > prev.top + prev.h * 0.6) {
          const at = `"${prev.c}${sp ? ' ' : ''}⏎${n.data[i]}" in "${c.textContent.replace(/\s+/g, ' ').trim().slice(0, 40)}"`;
          if (NOSTART.test(n.data[i]) && !n.parentElement.closest('pre, code')) out.push(`a line starts with punctuation: ${at}`);
          if ((/[\d%％]/.test(prev.c) && CJK.test(n.data[i]) && !prev.day) || (CJK.test(prev.c) && /\d/.test(n.data[i]))) out.push(`a number is split from its word: ${at}`);
        }
        prev = { c: n.data[i], top: q.top, h: q.height, day: !!n.parentElement.closest('.dy') }; sp = false; // 0.7.63: a whole day (12-27) is a word of its own, a line may end after it
      }
    }
  }
  for (const e of main.querySelectorAll('*')) {
    const s = getComputedStyle(e);
    if (!/hidden|clip/.test(s.overflowX + s.overflowY) || hidden(e) || e.clientWidth < 2 || e.clientHeight < 2) continue;
    const r = e.getBoundingClientRect();
    const inScroller = (x) => { for (let y = x.parentElement; y && y !== e; y = y.parentElement) if (/auto|scroll/.test(getComputedStyle(y).overflowX + getComputedStyle(y).overflowY)) return true; return false; };
    const items = [...e.querySelectorAll('li, tr, a, button, .chip, .ttag')].filter((x) => !hidden(x) && x.getClientRects().length && !inScroller(x));
    const cut = items.filter((x) => { const q = x.getBoundingClientRect(), a = q.width * q.height;
      return a > 0 && Math.max(0, Math.min(q.right, r.right) - Math.max(q.left, r.left)) * Math.max(0, Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top)) < a / 2; });
    if (!cut.length) continue;
    const sec = e.closest('section, figure, details, .card, [id]') || e.parentElement;
    if (sec.querySelector('[aria-expanded], summary, [data-more]') || e.closest('.news')) continue; // the news card shows its entries one after another, and each opens the page that holds them all (updates.spec.js)
    out.push(`a list is cut off: ${e.tagName.toLowerCase()}.${[...e.classList].join('.')} hides ${cut.length} of ${items.length} items, and nothing opens it`);
  }
  const se = document.scrollingElement;
  if (se.scrollWidth > innerWidth + 1) out.push(`the page is ${se.scrollWidth}px wide on a ${innerWidth}px screen`);
  return out;
};
// a sample of each fault, to show the checker finds them
const zhFaults = () => {
  const d = document.createElement('div'); d.id = 'zh-faults'; d.lang = 'zh-Hans'; d.style.font = '16px sans-serif';
  d.innerHTML = '<p style="line-break:anywhere;word-break:break-all;width:1em;margin:0">比特币、以太坊</p><p style="margin:0"><span>最近 7</span> 天的帖子</p>'
    + '<ul style="overflow:hidden;height:20px;margin:0;padding:0"><li style="height:20px">一</li><li style="height:20px">二</li><li style="height:20px">三</li></ul>';
  document.querySelector('main').append(d);
  const p2 = d.children[1]; p2.style.width = `${p2.firstChild.getBoundingClientRect().width + 2}px`;
};

test.describe('Chinese on a narrow phone', () => {
  test.skip(({ lang, browserName, isMobile }) => lang !== 'zh' || !(browserName === 'webkit' || (browserName === 'chromium' && !isMobile)), 'Chinese, in Chromium (Android) and WebKit (iPhone); the widths are set by the test');
  for (const w of [360, 390]) {
    test(`At ${w}px no Chinese line starts with closing punctuation or splits a number from its word, no list is cut off, nothing runs off the screen`, async ({ page, u }) => {
      test.setTimeout(300_000);
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto(u(''));
      await page.evaluate(zhFaults);
      const found = (await page.evaluate(zhLines)).join('\n');
      expect(found, 'the checker reports a sample of each fault').toMatch(/punctuation: "币⏎、"[\s\S]*split from its word: "7 ⏎天"[\s\S]*list is cut off: ul\. hides 2 of 3/);
      const bad = [];
      for (const p of ZH_PAGES) { await page.goto(u(p)); bad.push(...(await page.evaluate(zhLines)).map((x) => `/${p} ${x}`)); }
      expect(bad).toEqual([]);
    });
  }
});

test('English headings never break inside "post-quantum"; the size chart\'s note on unused families is one run of text', async ({ page, u, lang }) => {
  if (lang === 'en') {
    for (const p of ['', 'milestones/', 'quantum-resistant-privacy-coins/', 'quantum-resistant-blockchains/']) {
      await page.goto(u(p));
      await page.evaluate(() => document.querySelectorAll('.mf').forEach((f) => f.classList.add('open', 'in')));
      expect(await page.evaluate(() => [...document.querySelectorAll('main h1, main h2, main h3')].flatMap((h) => {
        const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT), out = [];
        for (let n = w.nextNode(); n; n = w.nextNode()) for (const m of n.data.matchAll(/post-quantum/gi)) {
          const g = document.createRange();
          g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length);
          if ([...g.getClientRects()].map((q) => q.top).sort((x, y) => x - y).filter((y, i, a) => !i || y - a[i - 1] > 4).length > 1) out.push(h.textContent.trim());
        }
        return out;
      })), `/${p}`).toEqual([]);
    }
  }
  await page.goto(u('designers/'));
  const note = page.locator('.sigsz-unused');
  await expect(note).toBeVisible();
  expect(await note.evaluate((e) => getComputedStyle(e).display), 'its words and terms are not laid out as columns').toBe('block');
});
