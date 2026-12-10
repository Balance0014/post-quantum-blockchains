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
  'official/', 'attention/', 'x/', 'milestones/', 'method/', 'data/', 'designers/', 'about/', 'edge-cases/', 'verify/', 'use/'];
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
      for (const g of ['w', 'm']) for (const r of ['2y', '5y', 'all']) for (const lg of ['false', 'true']) {
        await page.locator(`.att-ctl [data-gran="${g}"]`).click();
        await page.locator(`.att-ctl [data-range="${r}"]`).click(); await page.locator(`.att-ctl [data-log="${lg}"]`).click();
        bad.push(...(await page.evaluate(overlaps)).map((x) => `/attention/ ${g} ${r} log=${lg} ${x}`));
      }
      expect(bad).toEqual([]);
    });

    // 欠账总表 §6.8 (12-09): the attention chart reads by week or by month; the weekly chart leaves the week in progress off
    // (the key gives its count), so the rolling 7 days is the only thing at its right edge; months add up to the days
    test(`At ${w}px the attention chart switches between weeks and months`, async ({ page, u }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto(u('attention/'));
      const A = await page.evaluate(() => window.PQ.att);
      const box = page.locator('#att-chart');
      await page.locator('.att-ctl [data-gran="m"]').click();
      await expect(box).toHaveAttribute('data-gran', 'm');
      await expect(box).toHaveAttribute('data-n', '24');
      await expect(box.locator('.att-l7')).toHaveCount(0);
      await expect(page.locator('.att-k-l7')).toBeHidden();
      const days = await (await page.request.get('data/attention/x_daily.json')).json();
      const sum = days.days.filter((d) => d.date.startsWith(A.months[A.months.length - 2][0])).reduce((n, d) => n + d.all, 0);
      const m = A.months[A.months.length - 2];
      expect(m[1] + m[2] + m[3], 'a month is the sum of its days').toBe(sum);
      await page.locator('.att-ctl [data-gran="w"]').click();
      await expect(box).toHaveAttribute('data-n', '104');
      await expect(box.locator('.att-l7')).toHaveCount(1);
      await expect(box.locator('.att-run')).toHaveCount(0);
      const lastW = A.weeks[A.weeks.length - 1];
      if (!lastW[5]) await expect(page.locator('.att-k-runl')).toContainText(new Intl.NumberFormat('en-US').format(lastW[1] + lastW[2] + lastW[3]));
    });
  }
});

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
        expect(c.op, `${c.id} watermark is faint`).toBeLessThanOrEqual(0.4);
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
});

// O5 (12-03, acceptance E9): on a 375px phone every tap target on /official/ and /designers/ is at least 44px tall and 24px
// wide. A target's area includes a transparent ::after hit area (the timeline markers keep their 28px look). Links inside
// running text and glossary terms are exempt, as WCAG 2.5.8 exempts inline targets.
test.describe('Tap targets on a phone', () => {
  test.skip(({ isMobile, browserName }) => isMobile || browserName !== 'chromium', 'the width is set by the test itself');
  for (const p of ['official/', 'designers/']) {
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
