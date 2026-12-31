// 0.7.16 (D): in both themes, every visible text on these pages, SVG text included, reaches 4.5:1 (3:1 for large text: 24 px, or 18.66 px bold).
// The background of a text is found by laying the backgrounds of its ancestors over each other (a page, a card, a badge); a text over a picture
// or a gradient is measured against the colour under it that is nearest to the text. The only text left out is the big faint watermark behind
// the attention chart (the faint one; the decorative 404 numeral; the small signature under each chart is measured like any text), and what WCAG leaves out: a disabled control.
const { test, expect, flipTheme } = require('./helpers');

const PAGES = ['', 'attention/', 'milestones/', 'changes/', 'x/', 'compare/bitcoin-vs-ethereum/', 'make/', 'method/', 'designers/', 'view/',
  'chains/litecoin/', 'chains/solana/', 'chains/bitcoin/', 'chains/raqcoin/', 'chains/near/', 'chains/zcash/', 'chains/starknet/', 'chains/mochimo/', '404.html',
  'listing/', 'chains/zetaphy/' /* 0.7.17: the listing bar: the rules page, and a chain pending listing (there is no removed project yet, so no removed page) */];

const AUDIT = () => {
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (s) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = s; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const mix = (a, b, t) => [0, 1, 2].map((i) => a[i] * t + b[i] * (1 - t));
  const page = rgb(getComputedStyle(document.documentElement).backgroundColor), bodyBg = rgb(getComputedStyle(document.body).backgroundColor);
  const out = {};
  const w = document.createTreeWalker(document.body, 4);
  while (w.nextNode()) {
    const t = w.currentNode.data.trim(); if (!t) continue;
    const e = w.currentNode.parentElement; if (e.closest('.wm-c, .wm-c-svg, .nf .code, script, style, noscript, [disabled], [aria-disabled="true"], .ar')) continue; // the watermark; a disabled control; the sort arrow, a shape beside a word that is already there
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const c = getComputedStyle(e); if (c.visibility === 'hidden' || c.display === 'none') continue;
    let hidden = false; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0 || (s.clipPath !== 'none' && /inset\(100%|inset\(0 100%/.test(s.clipPath))) { hidden = true; break; } }
    if (hidden) continue;
    const svg = e.closest('svg');
    const col = rgb(svg ? c.fill : c.color);
    let bg = [0, 0, 0];
    const chain = []; for (let x = svg ? svg.parentElement : e; x; x = x.parentElement) chain.push(x);
    bg = mix(bodyBg[3] ? bodyBg : page, [255, 255, 255], 1);
    for (const x of chain.reverse()) { const b = rgb(getComputedStyle(x).backgroundColor); if (b[3] > 0) bg = mix(b, bg, b[3]); }
    // Each scatter count sits inside the colored circle that precedes the text in its SVG group.
    const dot = svg && e.classList.contains('sigsz-n') && e.previousElementSibling;
    if (dot && dot.matches('circle.sigsz-dot')) {
      const color = rgb(getComputedStyle(dot).fill);
      bg = mix(color, bg, color[3]);
    }
    let op = 1; for (let x = e; x; x = x.parentElement) op *= +getComputedStyle(x).opacity; if (svg) op *= +c.fillOpacity;
    const f = mix(col, bg, col[3] * op);
    const a = L(f), b = L(bg), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const px = parseFloat(c.fontSize), big = px >= 24 || (px >= 18.66 && +c.fontWeight >= 700);
    if (k < (big ? 3 : 4.5)) {
      const key = (e.tagName + '.' + (e.className.baseVal ?? e.className)).slice(0, 50) + ' in ' + (e.closest('[id],section,header,footer,nav,dialog') || document.body).tagName;
      if (!out[key]) out[key] = { k: +k.toFixed(2), t: t.slice(0, 30), n: 0 };
      out[key].n++;
    }
  }
  return out;
};

test.describe('Contrast: every text, both themes', () => {
  for (const theme of ['light', 'dark']) {
    test(`${theme}: every text reaches 4.5:1 (3:1 large)`, async ({ page, u }) => {
      test.setTimeout(240_000);
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      const bad = {};
      for (const p of PAGES) {
        await page.goto(u(p));
        await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
        await page.waitForTimeout(500);
        // a chain page's timeline shows six rows at first: the rest are measured too
        if (await page.locator('#d-prog .tl-more button').count()) await page.locator('#d-prog .tl-more button').click();
        // the chart pages grow in when they scroll into view: scroll through so every drawn text is on the page
        await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } scrollTo(0, 0); });
        const r = await page.evaluate(AUDIT);
        if (Object.keys(r).length) bad[p || 'home'] = r;
      }
      expect(bad, `texts under the contrast line in the ${theme} theme`).toEqual({});
    });
    // 0.7.17: the home page with the watchlist opened to every row
    test(`${theme}: the home page with the watchlist expanded reaches 4.5:1 (3:1 large)`, async ({ page, u }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.goto(u(''));
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      const box = page.locator('#watchlist');
      await box.scrollIntoViewIfNeeded();
      await box.locator('> summary').click(); // 0.7.45: the list itself is a fold
      await box.locator('[data-wf]').click();
      await expect(box.locator('.watch-i').first()).toBeVisible();
      expect(await box.locator('.watch-i').evaluateAll((r) => r.filter((e) => !e.getClientRects().length).length), 'every row shown').toBe(0);
      await page.waitForTimeout(400);
      // the theme really is the one asked for: the page colour is light in light, dark in dark
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor.match(/\d+/g).slice(0, 3).map(Number));
      const lum = (bg[0] + bg[1] + bg[2]) / 3;
      expect(theme === 'light' ? lum > 200 : lum < 80, `the ${theme} theme is on (background ${bg})`).toBe(true);
      expect(await page.evaluate(AUDIT), `texts under the contrast line in the ${theme} theme`).toEqual({});
    });
  }
});

test.describe('Theme: the chosen one is kept, with no flash of the other', () => {
  test('light chosen once: a page change, the other language, Back and a reload all open light from the first paint', async ({ page, u }) => {
    // every value the theme attribute takes while a page loads, and what the page's colour was at the first frame
    await page.addInitScript(() => {
      window.__themes = []; window.__bg = [];
      const note = () => { if (!document.documentElement) return; const t = document.documentElement.getAttribute('data-theme'); if (window.__themes[window.__themes.length - 1] !== t) window.__themes.push(t); };
      new MutationObserver(note).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-theme'] });
      document.addEventListener('readystatechange', () => { note(); window.__bg.push(document.documentElement ? getComputedStyle(document.documentElement).colorScheme : ''); });
      requestAnimationFrame(() => { if (document.documentElement) window.__bg.push('frame:' + getComputedStyle(document.documentElement).colorScheme); });
      note();
    });
    await page.goto(u(''));
    await flipTheme(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    const shows = async (what) => {
      await expect(page.locator('html'), what).toHaveAttribute('data-theme', 'light');
      const seen = await page.evaluate(() => ({ themes: window.__themes, bg: window.__bg }));
      if (seen.themes[0] === null) seen.themes.shift(); // the bare page before its first line has run (Firefox 162 lets the test in that early); the colours below say what was painted
      expect(seen.themes.filter((t) => t !== 'light'), `${what}: the dark theme showed while loading`).toEqual([]);
      expect(seen.bg.filter((b) => b && !/light/.test(b)), `${what}: the page was dark at a first frame`).toEqual([]);
    };
    await page.goto(u('milestones/')); await shows('another page');
    await page.goto(u('attention/')); await shows('a third page');
    await page.goBack(); await shows('Back');
    await page.reload(); await shows('reload');
    const other = page.url().includes('/zh/') ? page.url().replace('/zh/', '/') : page.url().replace('/post-quantum-blockchains/', '/post-quantum-blockchains/zh/');
    await page.goto(other); await shows('the other language');
  });
});
