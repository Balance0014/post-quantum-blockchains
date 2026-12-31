# Browser tests

```bash
SERVE_DIR=<folder with the built site> npx playwright test
```

runs the tests in eight projects: Chromium (desktop and Pixel 7, English and Chinese), WebKit (iPhone, English and
Chinese) and Firefox (desktop, English and Chinese). CI runs the same projects on Ubuntu.

A file about what a page does or says (a press, a sort, Back, a search, a download) is named in `FOUR` in
`playwright.config.js` and runs in four of the eight, which between them hold both languages, both screens and all three
engines. What only one of the other four finds is about room: a line that wraps, a page that slides sideways. So a test
that measures room runs in all eight: in a file of `FOUR` it carries the tag `@fit` (`test('…', { tag: '@fit' }, …)`), and a
file that is mostly about room is not named there. `E2E_ALL=1` runs a file in any project you name. A single test or group in another file that has no words to check
(a press, Back, Tab) says `test.skip(secondLanguage, …)` and runs in the same four.

Which of the eight a pull request runs follows what it changes (`scripts/browser_plan.py`): code of a page, all of them; only data, texts and
pictures, all of Chromium and the tests about room in the other two engines; after a finished whole run without a change to a page's code since,
what was red. The run says what it left out: `gh run view <id>`. All of them by hand: `gh workflow run e2e.yml --ref <branch>`.

One thing is checked once: before adding a test, look for the one that already looks at that page and control, and add to it.

## Before a push: the touched pages, on all three engines

A page is touched when it loads a changed file, not only when the change was meant for it. Every page loads
`scripts/site/app.js`, `style.css` and `cards.js`, so a change to any of them touches every page. The touched pages are
tested on a desktop, an Android phone and an iPhone screen, because Firefox and WebKit lay text out differently from
Chromium; CI then runs the whole set once for the version.

In 0.7.5, a local run passed on the pages a change was meant for, on two of the three engines. CI then found a comparison
image that no longer fit 16:9 on Firefox and WebKit, and the home page's coin list pushed below two phone screens.

## The same fonts as CI

The tests never reach the internet, and the site's own font files are not answered either (helpers.js), so every engine falls back to a system
font. On a Mac that is Helvetica. On the Ubuntu CI machines, Firefox and WebKit fall back to DejaVu Sans, which is wider.
So that a Mac run lays text out as CI does, `helpers.js` answers the web fonts with DejaVu from `fonts/` (a Latin subset;
its license is in `fonts/LICENSE.txt`) whenever `CI` is not set. In CI each engine falls back on its own, as before.

- `FALLBACK_FONTS=<folder>` uses another folder holding the same four files.
- `FALLBACK_FONTS=` (empty) turns the stand-in off.
