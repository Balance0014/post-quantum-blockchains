# Browser tests

```bash
SERVE_DIR=<folder with the built site> npx playwright test
```

runs the tests in eight projects: Chromium (desktop and Pixel 7, English and Chinese), WebKit (iPhone, English and
Chinese) and Firefox (desktop, English and Chinese). CI runs the same projects on Ubuntu.

A file whose result cannot differ by language (a press, a sort, Back, a download) is named in `ONE_LANGUAGE` in
`playwright.config.js` and runs in four of the eight, which between them hold both languages, both screens and all three
engines. `E2E_ALL=1` runs it in any project you name. A single test or group in another file that has no words to check
(a press, Back, Tab) says `test.skip(secondLanguage, …)` and runs in the same four.

One thing is checked once: before adding a test, look for the one that already looks at that page and control, and add to it.

## Before a push: the touched pages, on all three engines

A page is touched when it loads a changed file, not only when the change was meant for it. Every page loads
`scripts/site/app.js`, `style.css` and `cards.js`, so a change to any of them touches every page. The touched pages are
tested on a desktop, an Android phone and an iPhone screen, because Firefox and WebKit lay text out differently from
Chromium; CI then runs the whole set once for the version.

In 0.7.5, a local run passed on the pages a change was meant for, on two of the three engines. CI then found a comparison
image that no longer fit 16:9 on Firefox and WebKit, and the home page's coin list pushed below two phone screens.

## The same fonts as CI

The tests never reach the internet, so the site's web fonts (Google Fonts) never load and every engine falls back to a system
font. On a Mac that is Helvetica. On the Ubuntu CI machines, Firefox and WebKit fall back to DejaVu Sans, which is wider.
So that a Mac run lays text out as CI does, `helpers.js` answers the web fonts with DejaVu from `fonts/` (a Latin subset;
its license is in `fonts/LICENSE.txt`) whenever `CI` is not set. In CI each engine falls back on its own, as before.

- `FALLBACK_FONTS=<folder>` uses another folder holding the same four files.
- `FALLBACK_FONTS=` (empty) turns the stand-in off.
