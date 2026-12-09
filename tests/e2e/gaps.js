// Blank bands inside <main>: an element that paints nothing itself (no background, no border) but holds its content inside
// a lot of vertical padding shows as an empty band on the page. 12-09: the filter bar above the chains table took the
// 404 block's class (.nf) and with it 48 + 64 px of padding around the one count line. Used by layout.spec.js.
// Returns the largest such padding (top + bottom, CSS px) with the element and its text, on the whole page, its lazily drawn
// sections drawn.
module.exports.emptyPadding = () => {
  const root = document.documentElement, had = root.classList.contains('pq-cv');
  root.classList.add('pq-cv'); // lazily drawn sections (content-visibility) laid out for real
  const paints = (c) => c && c !== 'transparent' && parseFloat(c.split(',')[3] || '1') > 0;
  let worst = { px: 0, el: '', text: '' };
  for (const n of document.querySelector('main').querySelectorAll('*')) {
    const cs = getComputedStyle(n);
    if (cs.display === 'none' || cs.position === 'fixed' || cs.position === 'absolute' || !n.getClientRects().length) continue;
    const border = ['Top', 'Bottom'].some((s) => parseFloat(cs[`border${s}Width`]) > 0 && cs[`border${s}Style`] !== 'none' && paints(cs[`border${s}Color`]));
    if (border || paints(cs.backgroundColor) || cs.backgroundImage !== 'none') continue; // a box you can see is not a blank band
    const px = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    if (px > worst.px) worst = { px: Math.round(px), el: `${n.tagName.toLowerCase()}${n.id ? '#' + n.id : ''}.${[...n.classList].join('.')}`, text: n.textContent.trim().replace(/\s+/g, ' ').slice(0, 60) };
  }
  if (!had) root.classList.remove('pq-cv');
  return worst;
};
