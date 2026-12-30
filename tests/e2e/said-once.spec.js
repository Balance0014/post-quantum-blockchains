// A screen says a thing once, and in signs a reader who writes no code knows (31 December: "120" stood behind the list's heading, on the
// button under it and in the line above it; a "/" stood in the search box for a key on the keyboard). Until then the checks asked whether a
// number is right and whether a word can be read, and none asked whether the reader would miss it.
const { test, expect } = require('./helpers');

const PAGES = ['', 'changes/', 'x/', 'attention/', 'milestones/', 'designers/', 'official/', 'data/', 'compare/', 'make/', 'topics/', 'questions/', 'quantum-threat/',
  'quantum-resistant-blockchains/', 'quantum-address-check/', 'verify/', 'method/', 'listing/', 'chains/bitcoin/', 'chains/zcash/', 'chains/qrl/'];
// signs that stand alone and that everyone reads: arrows, a cross to close, a question mark, ticks, separators and brackets
const KNOWN = /^[\s←→↑↓↗›‹×✓✕?？+\-–—−·•:：,，.。、;；!！/|()（）「」『』〔〕\[\]{}“”"'’…&%=<>≥≤*†#@$~]+$/u;
const ALONE = /^[\s/|&=<>#@$~*⌘⌥⇧⌃]+$/u; // of these, the ones that say nothing when nothing stands around them

for (const path of PAGES) {
  test(`said once, in signs a reader knows: /${path}`, async ({ page, u }) => {
    await page.goto(u(path));
    const got = await page.evaluate(() => {
      const main = document.querySelector('main') || document.body, see = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest('.sr, .vh, code, pre, svg, script, style, noscript');
      const wide = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; }, top = (e) => e.getBoundingClientRect().top + scrollY;
      const words = []; const w = document.createTreeWalker(main, NodeFilter.SHOW_TEXT); let t;
      while ((t = w.nextNode())) { const s = t.data.replace(/\s+/g, ' ').trim(), e = t.parentElement; if (s && see(e) && wide(e)) words.push([s, e]); }
      const num = (s) => (s.match(/(?<![\d.,:-])\d[\d,]*(?![\d.,:%-])/g) || []).map((n) => +n.replace(/,/g, ''));
      // the number behind a heading, and whatever says the same number within a screen of it (rows of a table have numbers of their own)
      const twice = [...main.querySelectorAll('.count')].filter((e) => see(e) && wide(e)).map((e) => [e, num(e.textContent)[0]]).filter(([, n]) => n >= 10)
        .map(([e, n]) => [n, words.filter(([s, x]) => x !== e && !e.contains(x) && !x.closest('tbody, li, dd') && Math.abs(top(x) - top(e)) < innerHeight * .6 && num(s).includes(n)).map(([s]) => s.slice(0, 40))]).filter(([, l]) => l.length);
      return { twice, signs: [...new Set(words.map(([s]) => s).filter((s) => !/[\p{L}\p{N}]/u.test(s)))], keys: [...main.querySelectorAll('kbd')].filter(see).map((e) => e.textContent) };
    });
    expect(got.twice, 'a number behind a heading that the same screen says again').toEqual([]);
    expect(got.keys, 'a key of the keyboard as a sign').toEqual([]);
    expect(got.signs.filter((s) => !KNOWN.test(s) || ALONE.test(s)), 'a sign with no word beside it that a reader may not know').toEqual([]);
  });
}
