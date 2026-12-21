// Things going wrong: odd input, a filter that matches nothing, a page or file that is not there, scripts that are off.
// Each case must end in words a reader can use, never in a blank table, a white page or a script error
// (the shared fixture already fails any test that raises a script error or a console error).
const { test, expect, pathOf } = require('./helpers');

const noSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);

test.describe('Check a coin with input it cannot match', () => {
  test.beforeEach(async ({ page, u }) => { await page.goto(u('')); });

  test('empty input: Enter stays on the home page and nothing breaks', async ({ page }) => {
    const here = page.url();
    await page.locator('#check-q').focus();
    await page.press('#check-q', 'Enter');
    await page.fill('#check-q', '   ');
    await page.press('#check-q', 'Enter');
    expect(page.url().split('#')[0]).toBe(here.split('#')[0]);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('#check-q')).toBeVisible();
  });

  test('gibberish: says nothing matched and offers the listing request', async ({ page }) => {
    await page.fill('#check-q', 'qzxqzxqzx');
    await page.press('#check-q', 'Enter');
    await expect(page.locator('#check-x')).toBeVisible();
    await expect(page.locator('#check-x')).not.toHaveText('');
    await expect(page.locator('#check-x')).toContainText('qzxqzxqzx');
  });

  test('300 characters: handled without a script error, and the page does not scroll sideways', async ({ page }) => {
    const long = 'a'.repeat(150) + 'b'.repeat(150);
    await page.fill('#check-q', long);
    await expect(page.locator('#check-l')).toBeVisible();
    await expect(page.locator('#check-l [role=option]')).toHaveCount(0);
    await page.press('#check-q', 'Enter');
    await expect(page.locator('#check-x')).toBeVisible();
    expect(await noSideways(page), 'no sideways scroll').toBe(true);
  });

  for (const [label, q] of [
    ['a script tag', '<script>window.__xss = 1</script>'],
    ['quotes', `"';--" onmouseover="window.__xss=1"`],
    ['emoji', '🚀🪙 coin'],
    ['percent and hash signs', '100% #btc %zz %E0%A4%A'],
    ['an image tag with a handler', '<img src=x onerror="window.__xss=1">'],
  ]) {
    test(`special characters (${label}): shown as text, never run`, async ({ page }) => {
      page.on('dialog', (d) => { d.dismiss(); throw new Error('a dialog opened: ' + d.message()); });
      await page.fill('#check-q', q);
      await expect(page.locator('#check-l')).toBeVisible();
      await expect(page.locator('#check-l')).toContainText(q.trim().slice(0, 12));
      await page.press('#check-q', 'Enter');
      await expect(page.locator('#check-x')).toBeVisible();
      expect(await page.evaluate(() => window.__xss), 'the input was not executed').toBeUndefined();
      expect(await page.locator('#check-l script, #check-x script, #check-l img[src="x"], #check-x img[src="x"]').count()).toBe(0);
      // the page is still the home page and still answers a real query
      await page.fill('#check-q', 'bitcoin');
      await page.press('#check-q', 'Enter');
      await page.waitForURL('**/chains/bitcoin/');
    });
  }

  test('special characters in the table search (address hash) are shown as text and the page keeps working', async ({ page, u }) => {
    for (const q of ['<b>x</b>', '%', '#', '"', '🚀', '%E0%A4%A']) {
      await page.goto(u('#chains?q=' + encodeURIComponent(q)));
      await expect(page.locator('#tbody tr.none .ei')).toBeVisible();
      expect(await page.locator('#tbody b').evaluateAll((bs) => bs.some((b) => b.textContent === 'x' && b.closest('.ei')))).toBe(false);
    }
    // a hash that is not valid percent-encoding must not break the page
    await page.goto(u('#chains?q=%E0%A4%A'));
    await expect(page.locator('h1')).toBeVisible();
  });
});

test.describe('A filter that matches nothing', () => {
  test('says so, offers to clear, and clearing brings the rows back', async ({ page, u }) => {
    // a native chain at stage 0 does not exist: the combination is reachable only from an address
    await page.goto(u('#chains?cat=native&stage=0'));
    const empty = page.locator('#tbody tr.none .ei');
    await expect(empty).toBeVisible();
    await expect(empty).not.toHaveText('');
    await expect(page.locator('#tbody tr.row')).toHaveCount(0);
    await expect(empty.locator('[data-clear]')).toBeVisible();
    await empty.locator('[data-clear]').click();
    await expect(page.locator('#tbody tr.row').first()).toBeVisible();
    await expect(page.locator('#tbody tr.none')).toHaveCount(0);
  });

  test('a search plus a filter with no rows shows the empty state, not a blank table', async ({ page, u }) => {
    await page.goto(u('#chains?cat=needs_upgrade&q=zzqqxx'));
    await expect(page.locator('#tbody tr.none .ei')).toBeVisible();
    expect((await page.locator('#tbody').innerText()).trim().length).toBeGreaterThan(20);
  });
});

test.describe('Pages that do not exist', () => {
  test('a chain page that does not exist gives the 404 page with the header, a search and a way back', async ({ page, u, lang }) => {
    const r = await page.goto(u('chains/no-such-chain-xyz/'));
    expect(r.status()).toBe(404);
    await expect(page.locator('h1:visible').first()).not.toHaveText(''); // without scripts the 404 page shows both languages (0.7.26)
    await expect(page.locator('.nf-l:visible')).toHaveCount(1);
    await expect(page.locator('html')).toHaveAttribute('lang', lang === 'zh' ? 'zh-Hans' : 'en');
    await expect(page.locator('.nf-l:visible .nf-q input')).toBeVisible();
    await expect(page.locator('.nf-l:visible a[href*="#chains"]')).toBeVisible();
    await expect(page.locator('a.brand')).toBeVisible();
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /noindex/);
  });

  test('the 404 page search finds a chain from the missing address and from a typed word', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin-typo/'));
    await page.locator('.nf-l:visible input').fill('bitcoin');
    await page.locator('.nf-l:visible button[type=submit]').click();
    await page.waitForURL('**/chains/bitcoin/');
  });

  test('the 404 page with a word that matches nothing says so', async ({ page, u }) => {
    await page.goto(u('chains/zzqqxxnone/'));
    await page.locator('.nf-l:visible input').fill('zzqqxxnone');
    await page.locator('.nf-l:visible button[type=submit]').click();
    await expect(page.locator('.nf-l:visible .nf-r')).not.toHaveText('');
  });

  test('a missing file and a deep missing path answer 404 with the same page', async ({ page, u, request }) => {
    for (const p of ['no-such-page.html', 'chains/', 'a/b/c/d/e/']) {
      const r = await page.goto(u(p));
      if (p === 'chains/') continue; // may be a folder index; only that it does not fail with a script error
      expect(r.status(), p).toBe(404);
      await expect(page.locator('h1:visible').first()).not.toHaveText(''); // without scripts the 404 page shows both languages (0.7.26)
    }
  });
});

test.describe('When data or scripts are missing', () => {
  test('data files and the data folder fail to load: the home page still shows its table', async ({ page, u }) => {
    await page.route(/\/data\/.+\.(json|csv)(\?.*)?$/, (route) => route.abort());
    await page.goto(u(''));
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('#tbody tr.row').first()).toBeVisible();
    await page.locator('#check-q').fill('bitc');
    await expect(page.locator('#check-l [role=option]').first()).toBeVisible();
  });

  test('text typed before the script has arrived is kept: the suggestions open once it runs', async ({ page, u }) => {
    // app.js is asked for after the first paint (page.html); on a slow network a reader can type first
    await page.route('**/assets/app.js*', async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
    page.noReadyWait = true;
    // not "load": the page asks for app.js after its first paint, and "load" then waits for the script
    await page.goto(u(''), { waitUntil: 'domcontentloaded' });
    expect(await page.evaluate(() => document.documentElement.getAttribute('data-app')), 'typed before app.js ran').toBe('wait');
    await page.locator('#check-q').fill('ethereum');
    await page.locator('#check-q').press('Enter');
    expect(new URL(page.url()).search, 'Enter before the script does not reload the page').toBe('');
    await expect(page.locator('html')).toHaveAttribute('data-app', 'ready', { timeout: 10000 });
    // 0.7.16 early-clicks: the Enter pressed before the script came is done once it is ready, and "ethereum" is one chain's exact name, so
    // the reader lands on its page (before, the suggestions opened); a name with several matches still opens the list, tested below
    await expect(page).toHaveURL(/chains\/ethereum\//);
  });

  test('text typed before the script has arrived is kept, and a name with several matches opens the suggestions', async ({ page, u }) => {
    await page.route('**/assets/app.js*', async (route) => { await new Promise((r) => setTimeout(r, 3000)); await route.continue(); });
    page.noReadyWait = true;
    await page.goto(u(''), { waitUntil: 'domcontentloaded' });
    await page.locator('#check-q').fill('eth');
    await expect(page.locator('html')).toHaveAttribute('data-app', 'ready', { timeout: 10000 });
    await expect(page.locator('#check-l [role=option]').first()).toBeVisible();
    await expect(page.locator('#check-q')).toHaveValue('eth');
  });

  test('a link with filters, the script arriving after the first paint: the filter chips, their × and the count show', async ({ page, u }) => {
    // 12-09: on phones the bar was hidden by .list-h:has(.active-f:empty); painted empty before app.js ran, WebKit (iPhone)
    // kept it hidden after the chips were filled in, so the × could not be tapped
    await page.route('**/assets/app.js*', async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
    await page.goto(u('#chains?stage=5&cat=native'));
    await expect(page.locator('#tbody tr.row').first()).toBeAttached();
    const x = page.locator('#active [data-unset="stage"]');
    await expect(x).toBeVisible();
    await expect(page.locator('#count')).toBeVisible();
    await x.click({ timeout: 10000 });
    await expect(page.locator('#active [data-unset]')).toHaveCount(1);
  });

  test('the script file fails to load: the page is not white, it shows the table (written ahead of time) and the data links', async ({ page, u }) => {
    await page.route('**/assets/app.js*', (route) => route.abort());
    await page.goto(u(''));
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('#tbody tr.row').first()).toBeVisible();
    expect((await page.locator('main').innerText()).length).toBeGreaterThan(500);
    await expect(page.locator('a[href$="chains.csv"], a[href*="/data/"]').first()).toBeAttached();
  });
});

test.describe('JavaScript turned off', () => {
  test.use({ javaScriptEnabled: false });

  test('the home page still shows the main table, with links to the data', async ({ page, u }) => {
    await page.goto(u(''));
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.locator('#tbody tr.row').count(), 'chain rows written ahead of time').toBeGreaterThan(5);
    const csv = page.locator('a[href$="chains.csv"]');
    await expect(csv.first()).toBeAttached();
    expect((await page.locator('main').innerText()).length).toBeGreaterThan(400);
  });

  test('a chain page and the 404 page are readable without scripts', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    await expect(page.locator('h1')).toBeVisible();
    expect((await page.locator('main').innerText()).length).toBeGreaterThan(300);
    const r = await page.goto(u('chains/nope-nope/'));
    expect(r.status()).toBe(404);
    await expect(page.locator('h1:visible').first()).not.toHaveText(''); // without scripts the 404 page shows both languages (0.7.26)
    expect(pathOf(page)).toContain('nope-nope');
  });
});

test.describe('A script error', () => {
  test('A script error offers one "Report a problem" link with the page and the message filled in, and is kept only in this browser', async ({ page, u }) => {
    await page.goto(u('chains/bitcoin/'));
    // an error event as the browser raises it for an uncaught error (dispatched, so the suite's own error watch stays quiet)
    await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'example failure' })));
    const bar = page.locator('.errbar');
    await expect(bar).toBeVisible();
    const href = await bar.locator('a').getAttribute('href');
    expect(href).toMatch(/\/issues\/new\?template=site-problem(-zh)?\.yml/); // Chinese pages open the Chinese form (0.7.26)
    expect(href).toContain('page=' + encodeURIComponent(new URL(page.url()).pathname));
    expect(href).toContain('error=example%20failure');
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('pq-errors') || '[]'));
    expect(kept.at(-1)).toMatchObject({ m: 'example failure' });
    expect(Object.keys(kept.at(-1)).sort()).toEqual(['m', 'p', 't']);
    await bar.locator('button').click();
    await expect(bar).toHaveCount(0);
  });
});
