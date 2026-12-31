// The same page opened by a reader in Los Angeles, Shanghai or Auckland, with the browser's clock a few minutes either side of their midnight (and of UTC's),
// shows the same calendar dates as a reader in UTC. The rule in the code: every date on the site is a UTC date (the build's check date, the data's dates); a
// "N days ago" is counted from today's UTC date (agoDays in scripts/site/app.js), so it changes at UTC midnight, wherever the reader is; the one count that
// also counted in UTC (the "N years to 2032" line on /official/ used the browser's local year in the script until 12-17; the page itself never re-ran it).
// The browser's clock is fixed with page.clock, so nothing here depends on how long a machine takes.
const base = require('@playwright/test');
const { NO_FADE, test, expect, ORIGIN } = require('./helpers');

const PAGES = ['', 'changes/', 'milestones/', 'attention/', 'official/', 'chains/bitcoin/'];
// a local wall-clock moment as an instant: Date.UTC for the wall clock minus the zone's offset on that day (no daylight change on these days)
const OFFSET = { 'America/Los_Angeles': -8, 'Asia/Shanghai': 8, 'Pacific/Auckland': 13, UTC: 0 }; // hours, December to February
// the days come from the data (day 0) and the day after (day 1), so the clock is never before the data (12-18: fixed 17/18 December went stale once
// the X counts reached the 17th, and a reader in UTC on the 17th saw "0" for a day still to come)
let DAY0;
// day 0 is the later of the network check date and the day after the last counted day: no reader sees the build before either
const getJSON = async (request, p) => (await request.get(p)).json();
const checkDay = async (request) => (DAY0 ??= Math.max(Date.parse((await getJSON(request, 'data/network.json')).checked_at_utc.slice(0, 10)),
  Date.parse((await getJSON(request, 'data/attention/summary.json')).data_through) + 864e5));
const local = (tz, d, h, m) => new Date(DAY0 + d * 864e5 + (h * 60 + m) * 6e4 - OFFSET[tz] * 36e5);

async function text(browser, o, tz, at, path) {
  // reduced motion: the figures that count up from 0 (initMotion) run on the page clock, which is fixed here, so one context could stop mid-count;
  // this test is about dates, and with reduced motion every figure shows its final value at once
  const ctx = await browser.newContext({ ...o, timezoneId: tz, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.route((url) => url.origin !== ORIGIN, (r) => r.fulfill({ status: 200, contentType: r.request().resourceType() === 'document' ? 'text/html' : 'text/plain', body: '' }));
  // 0.7.44: no font files. A font that is late is left out for that page (font-display: optional), and which names find room on a chart goes by
  // the letters' width: of two openings one had a name more, and the test about dates failed
  await ctx.route(/\/assets\/fonts\//, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => { if (!NO_FADE.test(e.message)) errors.push(e.message); });
  await page.clock.setFixedTime(at);
  await page.goto(ORIGIN + '/post-quantum-blockchains/' + path);
  await page.locator('html:not([data-app="wait"])').waitFor({ state: 'attached', timeout: 30000 });
  // the text has settled when two reads a moment apart agree
  let prev = '', cur = await page.evaluate(() => document.body.innerText);
  for (let i = 0; i < 20 && cur !== prev; i++) { prev = cur; await page.waitForTimeout(150); cur = await page.evaluate(() => document.body.innerText); }
  const year = await page.evaluate(() => new Date().getFullYear());
  await ctx.close();
  expect(errors, `no script errors at ${at.toISOString()} in ${tz}`).toEqual([]);
  return { t: cur, year };
}
// the lines that differ, as "zone | UTC"
const diff = (a, b) => { const A = a.split('\n'), B = b.split('\n'), out = []; for (let i = 0; i < Math.max(A.length, B.length); i++) if (A[i] !== B[i]) out.push(`${A[i]}  |  ${B[i]}`); return out.slice(0, 8); };

test.describe('Dates in other time zones', () => {
  test.setTimeout(240000);
  const moments = (tz) => (tz === 'Pacific/Auckland'
    ? [['local 23:55 on the check day', local(tz, 0, 23, 55)], ['local 00:05 the day after', local(tz, 1, 0, 5)], ['just after UTC midnight', local('UTC', 1, 0, 5)]]
    : [['local 23:55 on the check day', local(tz, 0, 23, 55)], ['local 00:05 the day after', local(tz, 1, 0, 5)]]);
  for (const tz of ['America/Los_Angeles', 'Asia/Shanghai', 'Pacific/Auckland']) {
    test(`${tz}: every page shows the dates a reader in UTC sees, either side of midnight`, async ({ browser, u, request }, info) => {
      const o = info.project.use;
      await checkDay(request);
      for (const [what, at] of moments(tz)) {
        for (const p of PAGES) {
          const [z, ref] = [await text(browser, o, tz, at, u(p)), await text(browser, o, 'UTC', at, u(p))];
          // (the countdown to 2032 on /official/ goes by the reader's own year: only around 31 December can it differ)
          expect(diff(z.t, ref.t), `/${u(p)} at ${what} (${at.toISOString()}): lines that differ from UTC`).toEqual([]);
        }
      }
    });
  }

  test('"N days ago" follows one rule: whole days from today\'s UTC date, never negative, and it moves at UTC midnight only', async ({ browser, u, request }, info) => {
    const o = info.project.use, tz = 'Pacific/Auckland';
    await checkDay(request);
    const ago = (t) => (t.match(/\d+ (?:days?|天) ?(?:ago|前)|昨天|今天|yesterday|today(?!['’]s)|(?:a|1) day ago/gi) || []);
    const before = await text(browser, o, tz, local('UTC', 0, 23, 55), u('')); // 12:55 the next day in Auckland, still the check day in UTC
    const after = await text(browser, o, tz, local('UTC', 1, 0, 5), u('')); // 13:05 in Auckland, the next day in UTC too
    const utcBefore = await text(browser, o, 'UTC', local('UTC', 0, 23, 55), u(''));
    expect(ago(before.t), 'Auckland sees what UTC sees before UTC midnight').toEqual(ago(utcBefore.t));
    // 0.7.29 (12-22 review B2): the native-chains card writes each chain's date instead of "N days ago", so the home page may hold no
    // day count at all; when it holds one, that
    // count, it moves at UTC midnight ("today" in the page's question, "…withstand a quantum attack today?", is not a count)
    const counts = (t) => ago(t.split('\n').filter((l) => !/quantum attack today\?|今天扛得住量子攻击/.test(l)).join('\n'));
    if (counts(before.t).length || counts(after.t).length) expect(before.t, 'the day moves at UTC midnight').not.toBe(after.t);
    // (that nothing moves at Auckland's own midnight is the test above: every page in Auckland at local 00:05 reads as in UTC)
    expect([...ago(before.t), ...ago(after.t)].every((x) => !/-/.test(x)), 'never a negative count').toBe(true);
  });

  test('/official/: the years to 2032 are the same on both sides of New Year for every reader (counted in UTC)', async ({ browser, u, request }, info) => {
    const o = info.project.use, Y = new Date(await checkDay(request)).getUTCFullYear(); // the New Year after the data, so the clock is never before it
    // 23:55 UTC on 31 December is already 1 January in Auckland; 00:05 UTC on 1 January is still 31 December in Los Angeles
    for (const at of [new Date(Date.UTC(Y, 11, 31, 23, 55)), new Date(Date.UTC(Y + 1, 0, 1, 0, 5))]) {
      const ref = await text(browser, o, 'UTC', at, u('official/'));
      for (const tz of ['Pacific/Auckland', 'America/Los_Angeles']) {
        const r = await text(browser, o, tz, at, u('official/'));
        expect(diff(r.t, ref.t), `${tz} at ${at.toISOString()}: lines that differ from UTC`).toEqual([]);
      }
    }
  });

  // 0.7.53: every reader saw the same day, and it was the day the page was written: "Today · 29 December" on 2 January, 9 years to 2035 in 2027
  test('/official/: "Today", "this year" and the years to 2032 follow the day the page is opened', async ({ page, u, request }) => {
    const Y = new Date(await checkDay(request)).getUTCFullYear() + 1;
    await page.clock.setFixedTime(new Date(Date.UTC(Y, 0, 2, 12)));
    await page.goto(u('official/'));
    await expect(page.locator('.of-cd b')).toHaveText(String(2032 - Y));
    await expect.poll(() => page.locator('.ld-now').textContent()).toContain(String(Y));
    expect(await page.locator('.ld-ty').evaluateAll((es) => es.map((e) => e.closest('.ld-yg').dataset.y))).toEqual((await page.locator(`.ld-yg[data-y="${Y}"]`).count()) ? [String(Y)] : []);
    // the line stands after the last deadline that has passed
    const [before, after] = await page.evaluate(() => { const n = document.querySelector('.ld-now'), all = [...document.querySelectorAll('.ld-it')], is = (e) => n.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING;
      return [all.filter((e) => !is(e)).map((e) => e.dataset.at), all.filter(is).map((e) => e.dataset.at)]; });
    expect(before.filter((d) => d >= `${Y}-01-02`)).toEqual([]);
    expect(after.filter((d) => d < `${Y}-01-02`)).toEqual([]);
  });
});
