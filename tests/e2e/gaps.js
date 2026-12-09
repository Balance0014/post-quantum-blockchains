// Layout defects a reader sees as blank or broken page, measured inside <main> on the whole page with its lazily drawn
// sections drawn (content-visibility). Used by layout.spec.js. Runs in the page, so it is one function with no outside
// helpers. Returns:
//  - pad: the largest vertical padding (top + bottom, px) of an element that paints nothing itself (no background, no
//    border): a blank band. 12-09: the filter bar above the chains table took the 404 block's class (.nf) and with it
//    48 + 64 px of padding around the one count line;
//  - tail: the empty space between the last painted content of <main> and the footer. 12-09: 700 to 1,100 px on /data/,
//    /about/, /questions/, where the contents list spanned 99 grid rows and every empty row added a row gap;
//  - overlaps: lines of different text drawn over each other (boxes crossing by more than a quarter of the smaller line's
//    height). 12-09: a chain name on two lines ran over its ticker line in the phone table.
module.exports.layoutIssues = () => {
  const root = document.documentElement, had = root.classList.contains('pq-cv');
  root.classList.add('pq-cv');
  // measured from the top of the page: scrolled, a sticky table head with its own background lies over the rows it hides,
  // which a reader never sees as text on text (12-10, after "Show all"); the place is put back afterwards
  const sx = window.scrollX, sy = window.scrollY;
  window.scrollTo({ left: 0, top: 0, behavior: 'instant' });
  const main = document.querySelector('main');
  const paints = (c) => c && c !== 'transparent' && parseFloat(c.split(',')[3] || '1') > 0;
  const edge = (cs) => ['Top', 'Bottom'].some((s) => parseFloat(cs[`border${s}Width`]) > 0 && cs[`border${s}Style`] !== 'none' && paints(cs[`border${s}Color`]));
  const name = (n) => `${n.tagName.toLowerCase()}${n.id ? '#' + n.id : ''}.${[...n.classList].join('.')}`;
  const words = (n) => (n.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  // shown: on screen for a reader (not in a closed <details>, not hidden or transparent, not clipped to a pixel); placed:
  // in the page's flow, not a pop-up, a tooltip or a control's own option list drawn over it; clip: the band (top, bottom)
  // and (left, right) its overflow-hidden ancestors leave visible (a line cut off by a clamp is not drawn)
  const cache = new Map();
  const look = (el) => {
    if (!el || el === main) return { shown: true, placed: true, clip: [-Infinity, Infinity, -Infinity, Infinity] };
    if (cache.has(el)) return cache.get(el);
    const cs = getComputedStyle(el), up = look(el.parentElement);
    const v = { shown: up.shown && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true }) && !(cs.clipPath !== 'none' && el.getBoundingClientRect().width <= 1),
      placed: up.placed && !/^(absolute|fixed)$/.test(cs.position) && !/^(SELECT|OPTION)$/.test(el.tagName) && !el.matches('[popover], dialog'), clip: up.clip };
    if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') { const q = el.getBoundingClientRect(), c = [...up.clip];
      if (cs.overflowY !== 'visible') { c[0] = Math.max(c[0], q.top); c[1] = Math.min(c[1], q.bottom); }
      if (cs.overflowX !== 'visible') { c[2] = Math.max(c[2], q.left); c[3] = Math.min(c[3], q.right); }
      v.clip = c; }
    cache.set(el, v);
    return v;
  };
  const shown = (el) => look(el).shown;

  let pad = { px: 0, el: '', text: '' }, end = 0, last = '';
  const lines = [];
  const walk = document.createTreeWalker(main, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (n.nodeType === 3) {
      if (!n.data.trim()) continue;
      const lk = look(n.parentElement); if (!lk.shown || !lk.placed) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const q of r.getClientRects()) {
        const l = Math.max(q.left, lk.clip[2]), r = Math.min(q.right, lk.clip[3]), mid = (q.top + q.bottom) / 2;
        if (q.width <= 1 || q.height <= 1 || r - l <= 1 || mid < lk.clip[0] || mid > lk.clip[1]) continue;
        lines.push({ t: q.top + scrollY, b: q.bottom + scrollY, l, r, n });
        if (q.bottom + scrollY > end) { end = q.bottom + scrollY; last = n.data.trim().slice(0, 60); }
      }
      continue;
    }
    const cs = getComputedStyle(n);
    if (cs.display === 'none' || !n.getClientRects().length || !shown(n) || !look(n).placed) continue;
    const q = n.getBoundingClientRect(), seen = edge(cs) || paints(cs.backgroundColor) || cs.backgroundImage !== 'none';
    if (q.width && q.height && (seen || /^(IMG|SVG|CANVAS|INPUT|SELECT|TEXTAREA|VIDEO)$/i.test(n.tagName)) && q.bottom + scrollY > end) { end = q.bottom + scrollY; last = name(n); }
    if (seen || cs.position === 'fixed' || cs.position === 'absolute') continue; // a box you can see is not a blank band
    const px = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    if (px > pad.px) pad = { px: Math.round(px), el: name(n), text: words(n) };
  }

  const foot = document.querySelector('footer');
  const tail = { px: Math.round(foot.getBoundingClientRect().top + scrollY - end), last };

  lines.sort((a, b) => a.t - b.t);
  const overlaps = [];
  for (let i = 0; i < lines.length && overlaps.length < 5; i++) {
    const a = lines[i];
    for (let j = i + 1; j < lines.length && lines[j].t < a.b; j++) {
      const c = lines[j]; if (c.n === a.n) continue;
      const h = Math.min(a.b, c.b) - c.t, w = Math.min(a.r, c.r) - Math.max(a.l, c.l);
      if (w > 4 && h > 0.25 * Math.min(a.b - a.t, c.b - c.t)) { overlaps.push(`"${a.n.data.trim().slice(0, 30)}" × "${c.n.data.trim().slice(0, 30)}" (${Math.round(h)} px)`); break; }
    }
  }
  if (!had) root.classList.remove('pq-cv');
  window.scrollTo({ left: sx, top: sy, behavior: 'instant' });
  return { pad, tail, overlaps };
};
