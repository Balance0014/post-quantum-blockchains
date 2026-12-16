// The "7 days to <date>" label on the /attention/ chart and the @balance0014 watermark in the middle of it must never be
// drawn over each other, or over any other text of the chart, whatever the last day of the data is. (12-14, PR #63: data
// through 2026-12-12 put the label 8 px over the watermark on every phone; nothing in the drawing code kept them apart,
// it only happened to work for the earlier dates.) The page is loaded with its attention data rewritten before app.js
// runs: the last day of the data is each of 7 days in a row (so the week still running is on day 1 to day 7) and three
// more dates whose month names are short and long; and the last 7 days' count is set very low, middle, high and above
// every week drawn. Checked on the chart in the page and on the SVG its "SVG" button saves (the saved PNG is that SVG
// drawn on a canvas); both come from the same attChart().
const { test, expect } = require('./helpers');

const ENDS = ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-09-30', '2026-05-04', '2026-02-28'];
const LEVELS = [0.03, 0.35, 0.8, 1.3]; // the last 7 days' count as a share of the busiest of the last 104 complete weeks

// the page's attention data with the last day and the last 7 days' count set (runs in the page before app.js)
const rewrite = ({ end, level }) => {
  let pq;
  const day = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const mon = (d) => day(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
  Object.defineProperty(window, 'PQ', { configurable: true, get: () => pq, set: (v) => {
    pq = v;
    const A = v && v.att; if (!A) return;
    // weeks after the last day are gone; the week that holds it is the week still running if it is not over
    A.weeks = A.weeks.filter((w) => w[0] <= mon(end)).map((w) => (day(w[0], 6) > end ? [w[0], w[1], w[2], w[3], null, 0, w[6]] : w));
    const mx = Math.max(...A.weeks.filter((w) => w[5]).slice(-104).map((w) => w[1] + w[2] + w[3]));
    A.end = end; A.last7 = { ...A.last7, from: day(end, -6), to: end, all: Math.round(level * mx) };
  } });
};

// the texts of a chart (an <svg> in the page) that are drawn over another text
const clashes = (s) => {
  const texts = [...s.querySelectorAll('text')].filter((t) => t.textContent.trim()).map((t) => ({ t: t.textContent.trim().slice(0, 40), r: t.getBoundingClientRect(), g: t.closest('.att-l7') ? 'label' : t.closest('.wm-c-svg') ? 'watermark' : 'other' }));
  const out = [];
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i].r, b = texts[j].r;
    // the two lines of the label, and of the watermark, sit at a fixed distance; Firefox gives a text the full line height of
    // its font, so their boxes cross a little with clear space between the letters. They count when they cross by a quarter of
    // the smaller line, the rule of gaps.js; any other pair counts as soon as it touches
    const slack = texts[i].g === texts[j].g && texts[i].g !== 'other' ? 0.25 * Math.min(a.height, b.height) : 0;
    if (a.right > b.left && b.right > a.left && a.bottom > b.top + slack && a.top < b.bottom - slack) out.push(`"${texts[i].t}" (${texts[i].g}) × "${texts[j].t}" (${texts[j].g})`);
  }
  return out;
};

// the label names the last day the test set, not the one in the repository's data
const says = (end) => new RegExp(`(^|\\D)0?${+end.slice(8)}(\\D|$)`);
// the desktop page keeps the chart drawn at build time until a control is used: press the range that is on, so it is drawn from the rewritten data
// (again if the press came before app.js was listening)
const redraw = (page, end) => expect(async () => {
  await page.locator('.att-ctl [data-range][aria-pressed="true"]').click();
  await expect(page.locator('#att-chart .att-l7 text').last()).toHaveText(says(end), { timeout: 500 });
}).toPass({ timeout: 15_000 });

test.describe('Attention chart: no text over text, for any last day of the data', () => {
  for (const end of ENDS) for (const level of LEVELS) {
    test(`in the page: data through ${end}, last 7 days at ${Math.round(level * 100)}% of the busiest week`, async ({ page, u }) => {
      await page.addInitScript(rewrite, { end, level });
      await page.goto(u('attention/'));
      await redraw(page, end);
      const svg = page.locator('#att-chart svg').first();
      await expect(svg.locator('.att-l7')).toHaveCount(1);
      await expect(svg.locator('.att-l7 text').last()).toContainText(end.slice(0, 4));
      expect(await svg.evaluate(clashes), 'text drawn over text in the chart').toEqual([]);
    });
  }

  // the saved picture is drawn at 720 px wide on every screen, with its own placing
  for (const end of ENDS) for (const level of [0.35, 1.3]) {
    test(`saved SVG: data through ${end}, last 7 days at ${Math.round(level * 100)}% of the busiest week`, async ({ page, u }) => {
      await page.addInitScript(rewrite, { end, level });
      await page.goto(u('attention/'));
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-att-dl="svg"]').click()]);
      const fs = require('fs'), file = await dl.path(), text = fs.readFileSync(file, 'utf8');
      expect(dl.suggestedFilename()).toContain(end);
      // the file is put in the page (a separate, hidden-from-reader box with the picture's own size) and measured like the page chart
      await page.evaluate((svg) => { const d = document.createElement('div'); d.id = 'saved-att'; d.style.cssText = 'position:absolute;left:0;top:0;width:720px;opacity:1'; d.innerHTML = svg; document.body.appendChild(d); }, text);
      const svg = page.locator('#saved-att svg');
      await expect(svg.locator('.att-l7')).toHaveCount(1);
      expect(await svg.evaluate(clashes), 'text drawn over text in the saved chart').toEqual([]);
    });
  }
});
