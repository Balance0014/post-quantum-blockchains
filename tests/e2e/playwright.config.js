// Runs in CI only (.github/workflows/e2e.yml). The website is built into $SERVE_DIR/post-quantum-blockchains and
// served the way GitHub Pages serves it. A test whose result can differ by language runs in all eight projects below; a file named in
// FOUR runs in four of them.
const { defineConfig, devices } = require('@playwright/test');

const PORT = +process.env.E2E_PORT || 8090; // E2E_PORT lets several checkouts run the suite at once
// BASE_URL points the run at an already deployed site (the daily live check) and skips the local web server
const BASE = (process.env.BASE_URL || `http://127.0.0.1:${PORT}/post-quantum-blockchains/`).replace(/\/?$/, '/');
const phone = devices['Pixel 7']; // Chromium with a touch screen, 412 by 915
// WebKit with a touch screen; the full 390 by 844 screen, as a page saved to the home screen has it (the preset's 664 is Safari with its toolbars)
const iphone = { ...devices['iPhone 14'], viewport: { width: 390, height: 844 } };
const live = !!process.env.BASE_URL;
// What a press, a sort, Back, a search or a download does is the same in both languages (0.7.35; until then every test ran eight times, 950 test
// minutes a round). These files run in four projects that still hold both languages, both screens and all three engines, and every
// pair of language and screen once: English desktop and Chinese phone in Chromium, Chinese desktop in Firefox, English iPhone in WebKit.
// 0.7.44: ten more files. Of the failures of 34 red rounds, the other four projects alone saw 48, and nearly all of those were about room: a line
// that wraps, a page that slides sideways. So a test of a file named here that measures room carries the tag @fit and runs in all eight; a
// file that is mostly about room is not named here at all. E2E_ALL=1 runs everything everywhere (one file, one project, by hand).
const FOUR = ['address-check', 'answers', 'answers-on-screen', 'attention-chart', 'attention-dates', 'attention-window', 'back-rule', 'buttons-answer', 'chain-marks',
  'changes-fold', 'consistency', 'contrast', 'downloads', 'early-clicks', 'featured', 'feel', 'find-dialog', 'first-paint', 'host-errors', 'hover-card', 'in-app',
  'keep-top', 'listing', 'make', 'motion', 'negative', 'offline', 'pages', 'picker', 'pickers-charts', 'place', 'popups', 'position', 'release-swap', 'return',
  'search', 'search-tokens', 'sort-rules', 'table', 'time-zones', 'used'];
for (const f of FOUR) if (!require('fs').existsSync(`${__dirname}/${f}.spec.js`)) throw new Error(`playwright.config.js: FOUR names ${f}.spec.js, which is not here`); // a file renamed and forgotten here would run eight times again
// matched against "<project> <file> <titles> <tags>"
const grepInvert = process.env.E2E_ALL === '1' || live ? undefined : new RegExp(`(?:^|[ /])(?:${FOUR.join('|')})\\.spec\\.js (?!.*@fit\\b)`);
module.exports = defineConfig({
  testDir: '.',
  // against a deployed site only the small live check runs, unless FULL_SHARE=1 (the daily full share walk)
  testMatch: live ? (process.env.FULL_SHARE === '1' ? /(live|share)\.spec\.js$/ : /live\.spec\.js$/) : /\.spec\.js$/,
  // for a page that hangs, not a measure of speed: the same 312 Firefox tests took 7.3 minutes on one cloud machine and 16.7 on the next
  // (26 Dec), and 35 tests that usually take 45 to 60 s stood too near 90. How fast a page is: Lighthouse
  timeout: process.env.CI ? 240_000 : 90_000,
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
    { name: 'en-phone', grepInvert, metadata: { lang: 'en' }, use: { ...phone, locale: 'en-US' } },
    { name: 'zh-desktop', grepInvert, metadata: { lang: 'zh' }, use: { viewport: { width: 1280, height: 800 }, locale: 'zh-CN' } },
    { name: 'zh-phone', metadata: { lang: 'zh' }, use: { ...phone, locale: 'zh-CN' } },
    // other engines: Safari's engine on an iPhone, and Firefox on a desktop, each in both languages
    { name: 'webkit-en-iphone', metadata: { lang: 'en' }, use: { ...iphone, locale: 'en-US' } },
    { name: 'webkit-zh-iphone', grepInvert, metadata: { lang: 'zh' }, use: { ...iphone, locale: 'zh-CN' } },
    { name: 'firefox-en-desktop', grepInvert, metadata: { lang: 'en' }, use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 }, locale: 'en-US' } },
    { name: 'firefox-zh-desktop', metadata: { lang: 'zh' }, use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 }, locale: 'zh-CN' } },
  ],
  webServer: live ? undefined : {
    command: `python3 ../../scripts/serve_site.py "${process.env.SERVE_DIR || '../../_serve'}" ${PORT}`,
    url: `http://127.0.0.1:${PORT}/post-quantum-blockchains/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
