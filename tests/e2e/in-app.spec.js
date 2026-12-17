// The page opened inside the apps people read links in: X, Telegram, WeChat and Instagram, on iPhone and on Android. Their built-in browsers often cannot
// download a file, refuse the clipboard, have no system share sheet and block pop-ups (window.open gives nothing). Everything the site offers to take away
// must still have a way: the finished picture is shown to be held and saved, a refused copy leaves the text selected with the words, and no press is dead.
// (make-hold.spec.js covers the image maker's two cases with one user agent; this covers the four apps, both systems, and every page that saves or copies.)
const { test, expect } = require('./helpers');

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UP1A.231105.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36';
const APPS = [
  ['X on iPhone', `${IOS} Twitter for iPhone`], ['X on Android', `${AND} TwitterAndroid`],
  ['Telegram on iPhone', `${IOS} Telegram-iOS`], ['Telegram on Android', `${AND} Telegram-Android/10.14.0`],
  ['WeChat on iPhone', `${IOS} MicroMessenger/8.0.50(0x18003230) NetType/WIFI Language/zh_CN`],
  ['WeChat on Android', `${AND} MMWEBID/1234 MicroMessenger/8.0.47.2560(0x28002F35) WeChat/arm64 Weixin NetType/WIFI Language/zh_CN`],
  ['Instagram on iPhone', `${IOS} Instagram 330.0.0.20.113 (iPhone14,5; iOS 17_5; en_US; en-US; scale=3.00; 1170x2532; 575987512)`],
  ['Instagram on Android', `${AND} Instagram 330.0.0.29.111 Android (34/14; 420dpi; 1080x2400; Google/google; Pixel 7; panther; panther; en_US; 575987512)`],
];

// what such a browser does: no system share, a clipboard that refuses, pop-ups that never open
const inAppBrowser = () => {
  const refuse = () => Promise.reject(new DOMException('refused', 'NotAllowedError'));
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: refuse, write: refuse, readText: refuse }, configurable: true });
  window.ClipboardItem = window.ClipboardItem || function () {};
  document.execCommand = () => false;
  try { delete navigator.share; delete navigator.canShare; } catch (e) { /* kept */ }
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  window.__opened = 0;
  window.open = () => { window.__opened++; return null; };
};

// the ready-made share pictures (og/...png) are made by the real build only; a local build has none, so a stand-in picture answers for them
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const standIn = (page) => page.route(/\/og\/.*\.png$/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PIXEL }));

for (const [app, ua] of APPS) {
  test.describe(app, () => {
    test.use({ userAgent: ua });

    test('pages load; a chain\'s share panel shows the picture to hold and a refused copy says so and leaves the text', async ({ page, u, phone }) => {
      test.skip(!phone, 'phones only');
      await page.addInitScript(inAppBrowser);
      await standIn(page);
      for (const p of ['', 'chains/bitcoin/', 'make/', 'attention/', 'data/']) { await page.goto(u(p)); await expect(page.locator('main h1, #app h1').first()).toBeVisible(); }
      await page.goto(u('chains/bitcoin/'));
      const sb = page.locator('button.share-b:visible').first();
      const pop = page.locator('#' + (await sb.getAttribute('aria-controls')));
      await sb.click();
      await expect(pop).toBeVisible();
      // the picture: ready, then "Save image" shows it with the line to press and hold
      await expect(pop.locator('.sp-img[data-ready]')).toHaveCount(1, { timeout: 20000 });
      await expect(pop.locator('.sp-hold')).toBeHidden();
      await pop.locator('[data-sv]').click();
      await expect(pop.locator('.sp-hold')).toBeVisible();
      await expect(pop.locator('.sp-img img')).toHaveAttribute('src', /./);
      // copy the link: refused, so the words and the link, selected
      await pop.locator('[data-cpl]').click();
      const tip = page.locator('#pop:not([hidden])');
      await expect(tip).toBeVisible();
      await expect(tip).toContainText(/post-quantum-blockchains|github\.io|127\.0\.0\.1/);
      expect(await page.evaluate(() => String(getSelection()).length), 'the link is selected for a hand copy').toBeGreaterThan(10);
      // the system sheet button is not offered where there is no system share
      await expect(pop.locator('.sp-sys:visible')).toHaveCount(0);
    });

    test('/make/: Download and both copies end with the picture shown to hold; /attention/: PNG and SVG do too', async ({ page, u, phone }) => {
      test.skip(!phone, 'phones only');
      await page.addInitScript(inAppBrowser);
      await page.goto(u('make/'));
      await expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });
      await expect(page.locator('#mk-hold')).toBeHidden();
      await page.locator('#mk-dl').click();
      await expect(page.locator('#mk-hold')).toBeVisible();
      await expect(page.locator('#mk-hold-i')).toHaveAttribute('src', /^blob:/);
      await page.goto(u('make/'));
      await expect(page.locator('#mk-dl')).toBeEnabled({ timeout: 20000 });
      if (await page.locator('#mk-copy:visible').count()) { await page.locator('#mk-copy').click(); await expect(page.locator('#mk-hold')).toBeVisible(); }
      await page.locator('#mk-copy-t').click();
      await expect(page.locator('#pop:not([hidden]), #mk-copy-t.done, [role=status]:visible').first()).toBeVisible();
      // the attention chart's saved files
      await page.goto(u('attention/'));
      for (const kind of ['png', 'svg']) {
        await page.goto(u('attention/'));
        const b = page.locator(`[data-att-dl="${kind}"]`);
        await b.scrollIntoViewIfNeeded();
        await b.click();
        await expect(page.locator('#att-hold:not([hidden]) img[src^="blob:"]'), `${kind}: the picture to hold`).toBeVisible({ timeout: 10000 });
      }
      expect(await page.evaluate(() => window.__opened), 'nothing waits on a pop-up').toBe(0);
    });
  });
}
