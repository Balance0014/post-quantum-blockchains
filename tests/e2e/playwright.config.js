// Runs in CI only (.github/workflows/e2e.yml). The website is built into $SERVE_DIR/post-quantum-blockchains and
// served the way GitHub Pages serves it. Four runs of every test: English and Chinese, desktop and phone.
const { defineConfig, devices } = require('@playwright/test');

const PORT = +process.env.E2E_PORT || 8090; // E2E_PORT lets several checkouts run the suite at once
// BASE_URL points the run at an already deployed site (the daily live check) and skips the local web server
const BASE = (process.env.BASE_URL || `http://127.0.0.1:${PORT}/post-quantum-blockchains/`).replace(/\/?$/, '/');
const phone = devices['Pixel 7']; // Chromium with a touch screen, 412 by 915
// WebKit with a touch screen; the full 390 by 844 screen, as a page saved to the home screen has it (the preset's 664 is Safari with its toolbars)
const iphone = { ...devices['iPhone 14'], viewport: { width: 390, height: 844 } };
const live = !!process.env.BASE_URL;
module.exports = defineConfig({
  testDir: '.',
  // against a deployed site only the small live check runs, unless FULL_SHARE=1 (the daily full share walk)
  testMatch: live ? (process.env.FULL_SHARE === '1' ? /(live|share)\.spec\.js$/ : /live\.spec\.js$/) : /\.spec\.js$/,
  timeout: 90_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  workers: process.env.CI ? 4 : 2,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['./table-reporter.js'], ['html', { outputFolder: 'report/html', open: 'never' }]],
  outputDir: 'test-results',
  // screenshot baselines (visual.spec.js) are made by the run itself, never committed: see README-visual.md
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  use: {
    baseURL: BASE,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // the site's service worker (host-errors.spec.js turns it on for its own tests) would answer navigations that other tests route
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'en-desktop', metadata: { lang: 'en' }, use: { viewport: { width: 1280, height: 800 }, locale: 'en-US' } },
    { name: 'en-phone', metadata: { lang: 'en' }, use: { ...phone, locale: 'en-US' } },
    { name: 'zh-desktop', metadata: { lang: 'zh' }, use: { viewport: { width: 1280, height: 800 }, locale: 'zh-CN' } },
    { name: 'zh-phone', metadata: { lang: 'zh' }, use: { ...phone, locale: 'zh-CN' } },
    // other engines: Safari's engine on an iPhone, and Firefox on a desktop, each in both languages
    { name: 'webkit-en-iphone', metadata: { lang: 'en' }, use: { ...iphone, locale: 'en-US' } },
    { name: 'webkit-zh-iphone', metadata: { lang: 'zh' }, use: { ...iphone, locale: 'zh-CN' } },
    { name: 'firefox-en-desktop', metadata: { lang: 'en' }, use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 }, locale: 'en-US' } },
    { name: 'firefox-zh-desktop', metadata: { lang: 'zh' }, use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 }, locale: 'zh-CN' } },
  ],
  webServer: live ? undefined : {
    command: `python3 ../../scripts/serve_site.py "${process.env.SERVE_DIR || '../../_serve'}" ${PORT}`,
    url: `http://127.0.0.1:${PORT}/post-quantum-blockchains/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
