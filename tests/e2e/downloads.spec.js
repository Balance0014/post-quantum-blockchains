// Every download and copy control on the site, clicked for real in every engine (Chromium, WebKit, Firefox):
//  - a download saves a file larger than 0 bytes; a PNG decodes to a width and height; an SVG parses as XML and carries
//    our watermark (@balance0014); JSON parses; CSV has a header line;
//  - a copy button puts the text on the clipboard (Chromium reads it back) or, where the browser refuses, selects the
//    text so it can be copied by hand; either way the reader gets the text.
// Added after the /attention/ PNG button saved nothing in Chrome (12-03): the saved SVG carried a font list with double
// quotes inside a style attribute, so it was not valid XML and the PNG step failed without an error.
const { NO_FADE, test, expect } = require('./helpers');
const fs = require('fs');

const PAGES = ['attention/', '', 'milestones/', 'data/', 'changes/', 'chains/bitcoin/'];

// how far the "Copied" note reaches past the button it stands on (0.7.38: under "Copy link" it lay on the next heading, above "Copy text" on the text)
// or falls short of it (it fills the button, so no half-covered word shows). It is read in the page as the note opens: it is gone after 1.6 s
const watchNote = (page) => page.evaluate(() => {
  const pop = document.getElementById('pop');
  window.__off = null;
  if (window.__noteOb) return;
  window.__noteOb = new MutationObserver(() => {
    const b = document.querySelector('button.done, a.done'); if (pop.hidden || !b || !/^(Copied|已复制)$/.test(pop.textContent)) return;
    const p = pop.getBoundingClientRect(), q = b.getBoundingClientRect();
    window.__off = Math.max(q.left - p.left, p.right - q.right, q.top - p.top, p.bottom - q.bottom, p.left - q.left, q.right - p.right, p.top - q.top, q.bottom - p.bottom);
  });
  window.__noteOb.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
});
const noteOff = async (page) => { await expect.poll(() => page.evaluate(() => window.__off), 'the "Copied" note opens').not.toBeNull(); return page.evaluate(() => window.__off); };

const png = (b) => (b.length > 24 && b.readUInt32BE(0) === 0x89504e47 ? { w: b.readUInt32BE(16), h: b.readUInt32BE(20) } : null);

for (const [name, path, open, sel] of [['the share panel', 'chains/ethereum/', '.pg-share button.share-b', '#sh-chain [data-cpl]'], ['the image maker', 'make/?k=chain&c=zcash', null, '#mk-copy-t']]) {
  test(`"Copied" in ${name} stands on the button pressed and covers no words beside it`, async ({ page, u, browserName }) => {
    test.skip(browserName !== 'chromium', 'the note is for a copy that worked; the others may refuse it to a script');
    await page.goto(u(path));
    if (open) await page.locator(open).first().click();
    const b = page.locator(sel);
    await b.scrollIntoViewIfNeeded();
    await watchNote(page);
    await b.click();
    expect(await noteOff(page)).toBeLessThanOrEqual(14);
  });
}

async function checkFile(page, d) {
  const name = d.suggestedFilename(), file = await d.path(), b = fs.readFileSync(file);
  expect(b.length, `${name} is not empty`).toBeGreaterThan(0);
  const ext = name.split('.').pop().toLowerCase();
  if (ext === 'png') {
    const s = png(b);
    expect(s, `${name} is a PNG`).not.toBeNull();
    expect(s.w * s.h, `${name} has a width and height`).toBeGreaterThan(0);
  } else if (ext === 'svg') {
    const t = b.toString('utf8');
    const err = await page.evaluate((x) => { const doc = new DOMParser().parseFromString(x, 'image/svg+xml'); const e = doc.querySelector('parsererror'); return e ? e.textContent.slice(0, 200) : ''; }, t);
    expect(err, `${name} parses as SVG`).toBe('');
    expect(t, `${name} carries the watermark`).toContain('@balance0014');
  } else if (ext === 'json') {
    expect(() => JSON.parse(b.toString('utf8')), `${name} parses as JSON`).not.toThrow();
  } else if (ext === 'csv') {
    expect(b.toString('utf8').split('\n')[0].split(',').length, `${name} has a header line`).toBeGreaterThan(1);
  }
  return name;
}

// make a control reachable the way a reader does: open its share panel or its folded section first
async function reveal(page, el) {
  if (await el.isVisible()) return;
  const pop = await el.evaluate((n) => { const p = n.closest('.share-pop'); return p && p.hidden ? p.id : ''; });
  if (pop) {
    // a reader closes the share menu that is open (on a phone a sheet over the page) before opening the next one
    if (await page.locator('.share-pop:not([hidden])').count()) await page.keyboard.press('Escape');
    const sb = page.locator(`.share-b[aria-controls="${pop}"]`);
    // phones show some charts folded: open the chart first, as a reader taps its chevron
    if (!(await sb.isVisible())) { const mf = sb.locator('xpath=ancestor::figure[1]').locator('.mf-b[aria-expanded="false"]'); if (await mf.count()) await mf.click(); }
    await sb.click();
  }
  while (await el.evaluate((n) => !!n.closest('details:not([open])'))) await el.evaluate((n) => n.closest('details:not([open])').querySelector('summary').click());
  // the data page's three citation formats sit behind one switch: a reader presses the format's tab
  const tab = await el.evaluate((n) => { const b = n.closest('[data-cf-box]'); return b && b.hidden ? b.dataset.cfBox : ''; });
  if (tab) await page.locator(`[data-cf-tab="${tab}"]`).click();
}

test.describe('Downloads and copies', () => {
  for (const p of PAGES) {
    test(`/${p}: every download saves a real file`, async ({ page, u }) => {
      await page.goto(u(p));
      const ctl = page.locator('a[download]:not([data-dn]), button[data-att-dl]'); // not the hidden link the page adds beside a button for one second as it saves (fileDown): counted, it moved every number after it, and the controls behind it were never pressed
      const n = await ctl.count();
      if (p === 'attention/') expect(n, 'the chart offers SVG and PNG').toBeGreaterThanOrEqual(2);
      // the updates page gains a download with each news item (over 100 by 0.7.33; 3 to 6 minutes when each was pressed): the same code serves
      // them all, so the first eight and the last four are pressed and of the others the file itself is asked for
      const press = (i) => n <= 24 || i < 8 || i >= n - 4;
      test.setTimeout(Math.max(90_000, 30_000 + Math.min(n, 24) * 3_000 + n * 500));
      for (let i = 0; i < n; i++) {
        const el = ctl.nth(i), href = press(i) ? '' : await el.evaluate((a) => (a.tagName === 'A' && /^http/.test(a.href) ? a.href : ''));
        if (href) { const r = await page.request.get(href); expect(r.ok(), `${href}: ${r.status()}`).toBe(true); expect((await r.body()).length, href).toBeGreaterThan(200); continue; }
        await reveal(page, el);
        const wait = page.waitForEvent('download', { timeout: 15_000 });
        if (await el.isVisible()) await el.click(); else await el.evaluate((a) => a.click());
        const dl = await wait;
        await checkFile(page, dl);
        // the saved attention chart keeps the watermark under its data, not only the name in a corner
        if (await el.getAttribute('data-att-dl') === 'svg') expect(fs.readFileSync(await dl.path(), 'utf8'), 'the saved chart has its watermark').toContain('wm-c-svg');
        // Chromium ignores the eleventh download within one second; a reader never clicks that fast, a fast machine does
        await page.waitForTimeout(120);
      }
    });
  }

  test('The archived images of the current version download as real PNG and SVG files', async ({ page, u, request }) => {
    await page.goto(u('verify/'));
    const v = await page.locator('.page a.mono[href*="/v/"]').first().getAttribute('href');
    await page.goto(v);
    const links = page.locator('a[download]:not([data-dn])');
    expect(await links.count()).toBeGreaterThan(4); // a version after 0.7.32 has its five charts here as PNG; the rest opens in the repository (docs/archive.md)
    for (const i of [0, 1, 2, 3]) { // the first charts: the same code serves all of them
      const el = links.nth(i);
      const wait = page.waitForEvent('download', { timeout: 15_000 });
      await el.evaluate((a) => a.click());
      await checkFile(page, await wait);
    }
  });

  for (const p of PAGES) {
    test(`/${p}: every copy button gives the reader its text`, async ({ page, u, browserName }) => {
      await page.goto(u(p));
      const btns = page.locator('[data-copy], [data-copy-feed]');
      const n = await btns.count(), copied = [];
      if (p === 'chains/bitcoin/' || p === 'data/') expect(n, 'the embed code has its copy buttons').toBeGreaterThan(0);
      for (let i = 0; i < n; i++) {
        const b = btns.nth(i);
        await reveal(page, b);
        const want = await b.evaluate((x) => { const id = x.dataset.copy; const el = id && document.getElementById(id); return (el ? el.textContent : '').trim(); });
        await page.evaluate(() => getSelection().removeAllRanges());
        if (browserName === 'chromium') await watchNote(page);
        await b.click();
        if (browserName === 'chromium') {
          const got = () => page.evaluate(() => navigator.clipboard.readText().then((t) => t.trim()));
          if (want) await expect.poll(got).toBe(want); else await expect.poll(got).not.toBe('');
          copied.push(await got());
          // a snippet's button says it copied, on itself and in the note beside it
          if (want) {
            await expect(b, 'this button shows it copied').toHaveClass(/\bdone\b/);
            expect(await noteOff(page), 'px of the "Copied" note outside the button (over what stands beside it) or short of it').toBeLessThanOrEqual(14);
          }
        } else {
          // WebKit and Firefox may refuse the clipboard to a script; then the text is selected for the reader instead
          await expect.poll(() => b.evaluate((x) => x.classList.contains('done') || getSelection().toString().trim().length > 0)).toBe(true);
        }
      }
      if (p === 'chains/bitcoin/' && browserName === 'chromium') expect(copied.join('\n'), "a chain page's code is about that chain").toContain('chains/bitcoin/');
    });
  }
});

// 0.7.41: "Save image" on an iPhone asked "download?" and put the picture in Files. There every button and link that saves a picture opens the share
// sheet with the file (its "Save Image" puts it in the photos), from the press itself: a sheet asked for later is refused by Safari. The browser's own
// sheet cannot be driven from here, so the two calls are answered by the test; on every other device the same controls download, as the tests above press.
test.describe('On an iPhone a picture goes to the share sheet, from the press itself', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' });
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const SHARE = (how) => {
    let tap = false; addEventListener('click', () => { tap = true; setTimeout(() => { tap = false; }, 0); }, true); window.__sent = [];
    const put = (k, value) => Object.defineProperty(navigator, k, { value, configurable: true });
    put('canShare', () => how !== 'no files'); put('share', (d) => { window.__sent.push([(d.files || []).map((f) => [f.type, f.size > 0, f.name]), tap, d.text || '']); return how === 'ok' ? Promise.resolve() : Promise.reject(new DOMException('x', how)); });
  };
  test.beforeEach(({ phone }) => { test.skip(!phone, 'a phone\'s'); });
  const PLACES = [
    ['the share panel', 'chains/bitcoin/', '.dhead .share-b', '[data-sv]'], ['the share panel on the home page', '', '.toolbar .share-b', '[data-sv]'], ['a drawn picture', 'compare/?c=bitcoin,qrl', '.pg-share .share-b', '[data-sv]'],
    ['a chart\'s PNG', 'milestones/', '.fig-sh .share-b, figure .share-b', '.sp-dl a[href$=".png"]'], ['the attention chart\'s PNG', 'attention/', '', '[data-att-dl="png"]'],
    ['the image maker', 'make/?k=chain&c=zcash', '', '#mk-dl'], ['a stage change\'s image', 'changes/', '', '.fl-dl'], ['an archived chart', 'v/0.7/', '', 'a[download][href$=".png"]'],
  ];
  const at = async (page, u, [, path, open, sel], how) => {
    await page.addInitScript(SHARE, how); await page.route(/\.png(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
    await page.goto(u(path)); await expect(page.locator('html')).toHaveAttribute('data-app', 'ready');
    if (open) await page.locator(open).locator('visible=true').first().click();
    const b = page.locator((open ? '.share-pop:not([hidden]) ' : '') + sel).first(); await b.evaluate((e) => { for (let d = e.closest('details:not([open])'); d; d = d.parentElement.closest('details:not([open])')) d.open = true; });
    await expect(b).toBeEnabled({ timeout: 15_000 }); await b.scrollIntoViewIfNeeded(); await expect(b).toBeVisible({ timeout: 15_000 }); await page.waitForTimeout(1500); return b;
  };
  for (const place of PLACES) test(`${place[0]}: the picture is ready, and the press opens the sheet with it`, async ({ page, u }) => {
    let down = 0; page.on('download', () => { down++; });
    const b = await at(page, u, place, 'ok'); await b.click(); await page.waitForTimeout(600);
    const sent = await page.evaluate(() => window.__sent); expect(sent.length, 'the sheet opened once').toBe(1);
    expect(sent[0][0].length, 'one file').toBe(1); expect(sent[0][0][0].slice(0, 2)).toEqual(['image/png', true]); expect(sent[0][0][0][2]).toMatch(/^[\w.-]+\.png$/);
    expect(sent[0][1], 'asked for in the press itself, not after a wait').toBe(true); expect(sent[0][2], 'the picture alone').toBe(''); expect(down, 'and nothing was downloaded').toBe(0);
  });
  for (const [how, falls] of [['AbortError', false], ['NotAllowedError', true], ['no files', true]]) test(`The sheet ${how === 'AbortError' ? 'closed again: nothing more happens' : `cannot be used (${how}): the picture is downloaded as before`}`, async ({ page, u }) => {
    const errs = []; page.on('pageerror', (e) => { if (!NO_FADE.test(e.message)) errs.push(e.message); }); let down = 0; page.on('download', () => { down++; });
    for (const place of [PLACES[0], PLACES[4], PLACES[5], PLACES[7]]) { down = 0; const b = await at(page, u, place, how); await b.click(); await page.waitForTimeout(900); expect(down, place[0]).toBe(falls ? 1 : 0); }
    expect(errs).toEqual([]);
  });
  test('A picture that is not ready at the press: it is said, and the next press opens the sheet', async ({ page, u, lang }) => {
    const b = await at(page, u, PLACES[7], 'NotAllowedError');
    await page.evaluate(() => { PIC.clear(); }); await b.click();
    await expect(page.locator('#pop')).toContainText(lang === 'zh' ? '再点一次' : 'Press again');
    await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: () => { window.__again = 1; return Promise.resolve(); }, configurable: true }); }); await b.click(); await expect.poll(() => page.evaluate(() => window.__again)).toBe(1);
  });
});
