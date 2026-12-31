// The small marks of the menu (0.7.63): a dot behind "Updates" and a flame behind "Attention". Both stand at the shoulder of their word, so the
// words keep one left edge; green belongs to a network that runs; what moves can be seen to move, stops by itself within five seconds
// (WCAG 2.2.2), and never moves for a reader who has turned motion off.
const { test, expect } = require('./helpers');

const marks = (page, phone) => page.evaluate((phone) => {
  const root = document.querySelector(phone ? '#mnav' : '#nav');
  return [...root.querySelectorAll('.q-dot:not([hidden]), .flame')].map((m) => {
    const a = m.closest('a'), t = [...a.childNodes].find((n) => n.nodeType === 3 && n.data.trim()), r = document.createRange(); r.selectNodeContents(t);
    const w = r.getBoundingClientRect(), b = m.getBoundingClientRect(), k = m.classList.contains('flame') ? m.querySelector('g') : m;
    const s = getComputedStyle(k, k === m ? '::after' : null);
    return { what: m.classList.contains('flame') ? 'flame' : 'dot', after: b.left >= w.right - 4, high: b.top + b.height / 2 < w.top + w.height / 2, size: Math.round(b.width), color: getComputedStyle(m).backgroundColor,
      name: s.animationName, secs: parseFloat(s.animationDelay) + parseFloat(s.animationDuration) * (s.animationIterationCount === 'infinite' ? Infinity : +s.animationIterationCount) };
  });
}, phone);

test.describe('Small marks', () => {
  test.beforeEach(async ({ page, u, phone }) => {
    await page.goto(u('changes/'));
    const d = await page.locator('#stream .upd-d time').first().getAttribute('datetime');
    await page.clock.setFixedTime(new Date(Date.parse(d + 'T00:00:00Z') + 20 * 36e5));
    await page.goto(u('about/'));
    if (phone) await page.locator('details.menu summary').click();
  });

  test('behind the word, at its shoulder; the dot is not the green of a running network', async ({ page, phone }) => {
    const m = await marks(page, phone), ok = await page.evaluate(() => { const e = document.createElement('i'); e.style.color = 'var(--ok)'; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; });
    expect(m.length).toBeGreaterThan(0);
    for (const x of m) { expect(x.after, `${x.what} stands behind its word`).toBe(true); expect(x.high, `${x.what} stands high`).toBe(true); expect(x.size).toBeLessThanOrEqual(14); }
    expect(m.filter((x) => x.what === 'dot').map((x) => x.color)).not.toContain(ok);
  });

  test('the phone menu says in words what each mark means', async ({ page, phone }) => {
    test.skip(!phone, 'the bar of a wide screen has the marks alone');
    const said = await page.evaluate(() => [...document.querySelectorAll('#mnav a:has(.q-dot:not([hidden]), .flame)')].map((a) => { const s = getComputedStyle(a, '::after'); return [s.content.split('/')[0].trim(), a.scrollWidth - a.clientWidth, a.getBoundingClientRect().height]; }));
    expect(said.length).toBeGreaterThan(0);
    for (const [words, over, tall] of said) { expect(words).toMatch(/[\u4e00-\u9fff]{2}|[A-Za-z]{3}/); expect(over, words).toBeLessThanOrEqual(0); expect(tall, words).toBeLessThanOrEqual(60); }
  });

  test('moves for at most five seconds; not at all with reduced motion', async ({ page, phone }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const x of await marks(page, phone)) { expect(x.name, `${x.what} moves`).not.toBe('none'); expect(x.secs, `${x.what} stops`).toBeLessThanOrEqual(5); }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const x of await marks(page, phone)) expect(x.name === 'none' || x.secs < 0.1, `${x.what} rests`).toBe(true);
  });
});

test('the line of the timeline goes through the middle of its dots', async ({ page, u }) => { // the date column grew by 8 px and the line stayed (0.7.63)
  await page.goto(u('chains/bitcoin/'));
  const off = await page.evaluate(() => { const n = (v) => parseFloat(v) || 0; return [...document.querySelectorAll('.tl')].filter((e) => e.checkVisibility() && e.querySelector(':scope > .pin')).slice(0, 6).map((e) => { const l = getComputedStyle(e, '::before'), p = e.querySelector(':scope > .pin'), d = getComputedStyle(p, '::before');
    return Math.round(Math.abs(e.getBoundingClientRect().left + n(l.left) + n(l.width) / 2 - (p.getBoundingClientRect().left + n(d.left) + n(d.width) / 2))); }); });
  expect(off.length).toBeGreaterThan(2); expect(Math.max(...off), 'px between the line and the middle of a dot').toBeLessThanOrEqual(1);
});

test('the words on a button or a mark are one piece: no gap inside them', async ({ page, u }) => { // a flex button sets every child apart; a word kept whole ("800-208") in the middle of the text became a child of its own (0.7.63)
  for (const p of ['', 'method/', 'questions/', 'chains/bitcoin/', 'data/', 'make/', 'changes/']) {
    await page.goto(u(p), { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    const bad = await page.evaluate(() => [...document.querySelectorAll('button, a.btn, .fbtn, .nk, #app *')].filter((e) => /flex/.test(getComputedStyle(e).display) && parseFloat(getComputedStyle(e).columnGap) > 0 && [...e.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim()) && e.querySelector(':scope > .nb-w')).map((e) => e.textContent.trim()));
    expect(bad, `/${p}`).toEqual([]);
  }
});

test('an icon is drawn in its own shape: none is squeezed by the column it stands in', async ({ page, u }) => { // the arrows of the first chart were 6 px wide and read as a dot (0.7.63)
  for (const p of ['', 'changes/', 'milestones/', 'designers/', 'quantum-threat/', 'chains/bitcoin/', 'chains/raqcoin/', 'make/']) {
    await page.goto(u(p), { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    const bad = await page.evaluate(() => { document.querySelectorAll('details').forEach((d) => { d.open = true; });
      return [...new Set([...document.querySelectorAll('svg[width],img[width]')].filter((e) => e.checkVisibility() && +e.getAttribute('width') <= 64).map((e) => { const s = getComputedStyle(e); return { k: `${e.getAttribute('class') || e.tagName} in .${(e.parentElement.getAttribute('class') || '').split(' ')[0]}`, a: +e.getAttribute('width') / +e.getAttribute('height'), w: parseFloat(s.width), h: parseFloat(s.height) }; }).filter((x) => x.w && x.w / x.h < x.a - 0.08).map((x) => `${x.k}: drawn ${x.w} by ${x.h}`))]; });
    expect(bad, `/${p}`).toEqual([]);
  }
});
