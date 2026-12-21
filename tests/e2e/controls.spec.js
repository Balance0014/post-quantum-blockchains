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
const CONTROLS = 'button:not(.qrisk), .btn, .chip:not(.answer .facts .chip.ss), .ttag, .nptag, .att-n, [role=tab]';

const wrapped = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent && e.textContent.trim() && !e.closest('[hidden]')).map((e) => {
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
      test.setTimeout(120_000);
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
      await page.goto(u(`attention/#v?win=${A.end.slice(0, 4)}-09-01_${A.end}`));
      await expect(box).toHaveAttribute('data-gran', 'd'); // the day by day counts arrive on demand
      const n = await box.getAttribute('data-n');
      expect(+n, 'one point per day').toBe(Math.round((Date.parse(A.end) - Date.parse(`${A.end.slice(0, 4)}-09-01`)) / 864e5) + 1);
      await expect(box.locator('.att-l7')).toHaveCount(0);
      await expect(box.locator('.att-ax')).toHaveText(/day|天/);
    });
  }
});

// 0.7.14: the watermark stays on the page: a screenshot is the most common copy, and it must carry its source (12-02).
// The watermark (boss 11-29, again 12-03; 12-03 15:14 it was covered by the data): every chart carries "@balance0014" with the
// site address in the middle of its plot area (so it cannot be cropped off), drawn ABOVE the data so no fill or line covers
// it, faint (5–8% opacity, no fill box) so the data reads through, and never in the way of a click; no chart or card prints a
// credit line along its bottom.
// 0.7.8 (专页 12-10): on the charts built by fig() (home and milestones) the watermark covered words and bars ("水印不压任何
// 文字和数据"): it now sits at the right end of the row above the plot, beside the tap hint, in space nothing else uses.
test.describe('Chart watermark beside the plot', () => {
  for (const p of ['', 'milestones/']) {
    test(`/${p}: every chart has the watermark above its plot, clear of every word and mark; none along a card's bottom`, async ({ page, u }) => {
      await page.goto(u(p));
      await page.evaluate(() => document.querySelectorAll('.mf').forEach((f) => f.classList.add('open', 'in')));
      const charts = await page.evaluate(() => [...document.querySelectorAll('figure.fig')].map((f) => {
        const w = f.querySelector('.fig-b > .fig-top > svg.fig-wm'); if (!w) return { id: f.id, ok: false };
        const t = w.querySelector('text').getBoundingClientRect(), cs = getComputedStyle(w);
        const hit = [...f.querySelectorAll('.fig-b *')].filter((e) => !e.closest('.fig-top') && e.getClientRects().length && (e.children.length === 0 || e.matches('.mc i, .sr-bar i')))
          .filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top; })
          .map((e) => e.className || e.tagName);
        const b = f.querySelector('.fig-b').getBoundingClientRect();
        return { id: f.id, ok: true, text: w.textContent, op: +cs.opacity, pe: cs.pointerEvents, hit, top: t.top - b.top < 60 };
      }));
      expect(charts.length, 'charts found').toBeGreaterThan(0);
      for (const c of charts) {
        expect(c.ok, `${c.id} has a watermark`).toBe(true);
        expect(c.text, `${c.id} watermark names the X account and the site`).toMatch(/@balance0014[\s\S]*balance0014\.github\.io\/post-quantum-blockchains/);
        expect(c.hit, `${c.id} watermark covers nothing`).toEqual([]);
        expect(c.top, `${c.id} watermark sits above the plot`).toBe(true);
        // 0.7.16: the signature is no longer faint: it is read as text, 4.5:1 or more (contrast.spec.js measures it in both themes), so it must not be drawn fainter than that
        expect(c.op, `${c.id} signature is drawn at full strength, not faded`).toBeGreaterThanOrEqual(0.99);
        expect(c.pe, `${c.id} watermark takes no clicks`).toBe('none');
      }
      await expect(page.locator('.wm, .svg-wm, .fig-f .crd, figure.fig .fig-b > .wm-c')).toHaveCount(0);
    });
  }
});

test.describe('Chart watermark', () => {
  for (const p of ['official/', 'attention/']) {
    test(`/${p}: every chart has the watermark in its middle, faint and above the data; no credit line under a card`, async ({ page, u, phone }) => {
      await page.goto(u(p));
      const charts = await page.evaluate(() => [...document.querySelectorAll('.ld-grid, .att-chart')].map((c) => {
        const w = c.querySelector(':scope > .wm-c, svg .wm-c-svg'); if (!w) return { id: c.closest('[id]')?.id, ok: false };
        const cs = getComputedStyle(w), r = w.getBoundingClientRect(), b = c.getBoundingClientRect();
        return { id: c.closest('[id]')?.id || c.className, ok: true, text: w.textContent, op: +cs.opacity, pe: cs.pointerEvents,
          above: w.tagName === 'g' ? (() => { const k = [...w.parentNode.children], i = k.indexOf(w); return k.slice(i + 1).every((x) => !x.querySelector?.('path') && x.tagName !== 'path') && k.some((x) => x.tagName === 'path'); })() : +cs.zIndex > 0,
          box: w.tagName === 'g' ? !!w.querySelector('rect') : cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || [...w.children].some((x) => getComputedStyle(x).backgroundColor !== 'rgba(0, 0, 0, 0)'),
          mid: b.width === 0 || Math.abs((r.left + r.right) / 2 - (b.left + b.right) / 2) < b.width * 0.1,
          svg: [...w.querySelectorAll('*')].every((x) => !x.childElementCount ? x.closest('svg') || !x.textContent.trim() : true) && !!w.querySelector('text') };
      }));
      expect(charts.length, 'charts found').toBeGreaterThan(0);
      for (const c of charts) {
        expect(c.ok, `${c.id} has a watermark`).toBe(true);
        expect(c.text, `${c.id} watermark names the X account and the site`).toMatch(/@balance0014[\s\S]*balance0014\.github\.io\/post-quantum-blockchains/);
        expect(c.op, `${c.id} watermark is faint`).toBeLessThanOrEqual(0.08);
        expect(c.op, `${c.id} watermark still reads`).toBeGreaterThanOrEqual(0.05);
        expect(c.box, `${c.id} watermark has no fill box`).toBe(false);
        expect(c.pe, `${c.id} watermark takes no clicks`).toBe('none');
        expect(c.above, `${c.id} watermark is above the data`).toBe(true);
        // decoration at 7% would fail the text contrast audit whenever nothing covers it (Lighthouse, 12-10): its words are SVG text
        expect(c.svg, `${c.id} watermark words are SVG text, not HTML text`).toBe(true);
        expect(c.mid, `${c.id} watermark sits in the middle`).toBe(true);
      }
      await expect(page.locator('.wm, .svg-wm, .fig-f .crd')).toHaveCount(0);
    });
  }
  test('the saved attention SVG still carries the watermark', async ({ page, u }) => {
    await page.goto(u('attention/'));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-att-dl="svg"]').click()]);
    const text = require('fs').readFileSync(await dl.path(), 'utf8');
    expect(text).toContain('wm-c-svg');
    expect(text).toContain('@balance0014');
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
        let par = e.parentElement; while (par.classList.contains('zh-keep')) par = par.parentElement; // (the Chinese line-break wrapper is not text of its own)
        if (e.tagName === 'A' && getComputedStyle(e).display === 'inline' && par.textContent.trim().length > e.textContent.trim().length + 2) return null;
        const a = getComputedStyle(e, '::after'); let h = q.height;
        if (a.content !== 'none' && a.position === 'absolute') { const t = parseFloat(a.top) || 0, b = parseFloat(a.bottom) || 0; h = Math.max(h, q.height - t - b); }
        const li = e.closest('li'); if (a.content !== 'none' && li && e.matches('.lps-c')) h = Math.max(h, li.getBoundingClientRect().height - (parseFloat(a.top) || 0) - (parseFloat(a.bottom) || 0));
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

// 12-16 audit: the timeline dots on /milestones/, the chain names on /x/ and the "Updates" lines on the home page were
// tap targets under 44px. What a finger meets is measured at the point: the centre of the control and the points 21px above and
// below it must still be the control (its own box or its transparent ::after hit area). Where neighbours lie closer than 44px
// (the timeline dots, the 28px lines of the latest-progress strip) the hit area itself is measured.
test.describe('Tap targets on a phone (12-16)', () => {
  test.skip(({ isMobile, browserName }) => isMobile || browserName !== 'chromium', 'the width is set by the test itself');
  // 0.7.26 (独立验收 #4): the attention page's "Source" links and its peak markers (an SVG link: measured by its client rects)
  for (const [p, sel] of [['x/', 'main a.xc'], ['attention/', '.att-ev-b p>a'], ['attention/', 'main a[href^="#ev-"]']]) {
    test(`/${p}: ${sel} is a 44px target at 375px`, async ({ page, u }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(u(p));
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
  test('/: a line of the latest-progress strip has a 44px hit area on its chain name', async ({ page, u }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(u(''));
    const areas = await page.evaluate(() => [...document.querySelectorAll('.lp-strip .lps-c')].filter((e) => e.offsetParent).map((e) => {
      const li = e.closest('li').getBoundingClientRect(), a = getComputedStyle(e, '::after');
      return Math.round(li.height - parseFloat(a.top) - parseFloat(a.bottom));
    }));
    expect(areas.length).toBe(3);
    expect(areas.filter((h) => h < 44)).toEqual([]);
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
      const c = await page.locator(`a.pt[href="${h}"]`).first().evaluate((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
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
    const dots = await page.evaluate(() => [...document.querySelectorAll('a.pt')].filter((e) => e.offsetParent).map((e) => {
      const r = e.getBoundingClientRect(), a = getComputedStyle(e, '::after');
      return a.position === 'absolute' ? Math.round(Math.min(r.width - parseFloat(a.left) - parseFloat(a.right), r.height - parseFloat(a.top) - parseFloat(a.bottom))) : Math.round(Math.min(r.width, r.height));
    }));
    expect(dots.length).toBeGreaterThan(5);
    expect(dots.filter((d) => d < 44), 'dots with a smaller hit area').toEqual([]);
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
  for (let n; (n = tw.nextNode());) {
    if (n.nodeType === 1 ? n.tagName !== 'BR' : !n.data.trim() || hidden(n.parentElement)) continue;
    const c = box(n); if (!groups.has(c)) groups.set(c, []); groups.get(c).push(n);
  }
  for (const [c, nodes] of groups) {
    let prev = null, sp = false;
    for (const n of nodes) {
      if (n.nodeType === 1) { prev = null; continue; }
      for (let i = 0; i < n.data.length; i++) {
        if (/\s/.test(n.data[i])) { sp = true; continue; }
        const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
        const q = [...r.getClientRects()].find((x) => x.width > 0.5); if (!q) continue;
        if (prev && q.top > prev.top + prev.h * 0.6) {
          const at = `"${prev.c}${sp ? ' ' : ''}⏎${n.data[i]}" in "${c.textContent.replace(/\s+/g, ' ').trim().slice(0, 40)}"`;
          if (NOSTART.test(n.data[i]) && !n.parentElement.closest('pre, code')) out.push(`a line starts with punctuation: ${at}`);
          if ((/[\d%％]/.test(prev.c) && CJK.test(n.data[i])) || (CJK.test(prev.c) && /\d/.test(n.data[i]))) out.push(`a number is split from its word: ${at}`);
        }
        prev = { c: n.data[i], top: q.top, h: q.height }; sp = false;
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
    if (sec.querySelector('[aria-expanded], summary, [data-more]')) continue;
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
