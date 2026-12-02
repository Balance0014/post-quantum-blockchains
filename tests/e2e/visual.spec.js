// Screenshot regression: full-page pictures of the home page, the Bitcoin page and the attention page, in both themes, in this
// run's language, at this run's screen size (the four Chromium projects give English/Chinese x desktop/phone).
// Off by default, because a picture depends on the operating system's fonts: run it with VISUAL=1, and only ever compare pictures
// made on the same system. No baseline pictures are stored in the repository; the "Visual check" workflow makes them from the
// base branch and compares the branch under test on the same runner. How to run it by hand is in tests/e2e/README-visual.md.
const { test, expect } = require('./helpers');

test.skip(!process.env.VISUAL, 'set VISUAL=1 to run the screenshot comparison (see tests/e2e/README-visual.md)');

const PAGES = [['home', ''], ['bitcoin', 'chains/bitcoin/'], ['attention', 'attention/']];

test.describe('Screenshots', () => {
  test.beforeEach(({ browserName }) => { test.skip(browserName !== 'chromium', 'pictures are made with Chromium only'); });
  for (const theme of ['dark', 'light']) {
    for (const [name, path] of PAGES) {
      test(`${name} page, ${theme} theme`, async ({ page, u, lang, phone }) => {
        await page.addInitScript((t) => { try { localStorage.setItem('pq-theme', t); } catch (e) { /* none */ } }, theme);
        await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme });
        await page.goto(u(path));
        await expect(page.locator('h1')).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        // sections far down are drawn when they come near: scroll to the end and back, then let fonts and images settle
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
          window.scrollTo(0, 0);
          await document.fonts.ready;
        });
        await page.waitForLoadState('networkidle');
        await expect(page).toHaveScreenshot(`${name}-${theme}.png`, {
          fullPage: true, animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.01, timeout: 20_000,
        });
      });
    }
  }
});
