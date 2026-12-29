// 0.7.55: what a phone shows before anyone scrolls is short enough to read in seconds: at most 220 Chinese characters, or 140 English words
// (a Latin word or a number inside Chinese counts as one), the header left out.
const { test, expect } = require('./helpers');

const PAGES = ['', 'topics/', 'quantum-threat/', 'did-ai-break-bitcoin/', 'ethereum-layer-2/', 'ml-dsa/', 'quantum-resistant-blockchains/', 'quantum-resistant-privacy-coins/',
  'quantum-address-check/', 'listing/', 'edge-cases/', 'questions/', 'compare/', 'attention/', 'milestones/', 'official/', 'changes/', 'designers/', 'method/', 'data/', 'about/',
  'chains/bitcoin/', 'chains/ethereum/', 'chains/qrl/'];
const seen = (zh) => {
  const w = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT), out = [];
  while (w.nextNode()) {
    const n = w.currentNode, e = n.parentElement;
    const th = e.closest('thead'), tb = th && th.getBoundingClientRect(); if (tb && (tb.width <= 2 || tb.height <= 2)) continue; // a table's head that only a screen reader gets
    if (!n.nodeValue.trim() || e.closest('script, style, svg, [hidden], [aria-hidden="true"], .sr') || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const g = document.createRange(); g.selectNodeContents(n);
    const all = [...g.getClientRects()], inView = all.filter((r) => r.top < innerHeight - 4 && r.bottom > 0 && r.left < innerWidth - 4 && r.right > 4);
    if (inView.length) out.push(n.nodeValue.trim().slice(0, Math.ceil(n.nodeValue.trim().length * inView.length / all.length)));
  }
  const t = out.join(' ');
  return [(zh ? t.match(/[\u4e00-\u9fff]|[A-Za-z0-9][\w.,%’'-]*/g) : t.match(/[^\s]+/g) || []).length, t];
};

test('The first screen of a phone is short', async ({ page, lang, isMobile }) => {
  test.skip(!isMobile, 'a phone');
  test.slow();
  const zh = lang === 'zh', bad = [];
  for (const p of PAGES) {
    await page.goto((zh ? 'zh/' : './') + p);
    const [n, t] = await page.evaluate(seen, zh);
    if (process.env.SAY) console.log(n, p || 'home', process.env.SAY === '2' ? t : '');
    if (n > (zh ? 220 : 140)) bad.push(`${p || 'home'}: ${n}: ${t.slice(0, 200)}`);
  }
  expect(bad, bad.join('\n')).toEqual([]);
});
