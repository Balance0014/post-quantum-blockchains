// What big-text.spec.js applies to a page and measures on it (run inside the page). Kept apart so the checks can also be tried on their own.
// sets every element's font size once (marked), from its computed size
const scale = ({ k, min }) => {
  const els = [...document.querySelectorAll('body *:not([data-big])')];
  const sizes = els.map((e) => parseFloat(getComputedStyle(e).fontSize));
  els.forEach((e, i) => { e.setAttribute('data-big', '1'); const s = Math.max(sizes[i] * k, min); if (!(min && sizes[i] >= min && k === 1)) e.style.setProperty('font-size', s + 'px', 'important'); });
  window.dispatchEvent(new Event('resize')); // the page looks at its text size again (html.bt)
};
const problems = () => {
  const out = [];
  const se = document.scrollingElement;
  if (se.scrollWidth > innerWidth + 1) {
    // what reaches past the right edge (boxes and text, outside the boxes that scroll by themselves)
    const past = [];
    const inScroller = (e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).overflowX !== 'visible') return true; return false; };
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT), rg = document.createRange();
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      let r, el;
      if (n.nodeType === 3) { if (!n.data.trim()) continue; el = n.parentElement; rg.selectNodeContents(n); r = rg.getBoundingClientRect(); } else { el = n; r = n.getBoundingClientRect(); }
      if (r.width && r.right > innerWidth + 1 && getComputedStyle(el).position !== 'fixed' && !inScroller(el)) past.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''}`);
    }
    out.push(`the page is ${se.scrollWidth}px wide on a ${innerWidth}px screen (past the edge: ${[...new Set(past)].slice(0, 5).join(', ')})`);
  }
  const name = (n) => `${n.tagName.toLowerCase()}${n.id ? '#' + n.id : ''}${n.className && typeof n.className === 'string' ? '.' + n.className.split(' ')[0] : ''} "${(n.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30)}"`;
  // a box that hides its overflow and holds more text than it shows (an ellipsis or a clamp with the whole text in a title is the site's own way to shorten, and is not counted)
  for (const e of document.querySelectorAll('main *, header *, footer *')) {
    if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') continue;
    if (e.clientWidth <= 2 && e.clientHeight <= 2) continue; // visually hidden text for screen readers
    const cs = getComputedStyle(e);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    if (/auto|scroll/.test(cs.overflowX + cs.overflowY)) continue;
    if (!(e.textContent || '').trim()) continue;
    // the news card is a window on a longer list that moves by one entry at a time: each entry has to fit in it
    if (e.matches('.news-w') && [...e.querySelectorAll('li')].every((li) => li.offsetHeight <= e.clientHeight + 2)) continue;
    if (cs.textOverflow === 'ellipsis' || cs.webkitLineClamp !== 'none' || e.title) continue;
    if (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 2) out.push(`cut: ${name(e)} (${e.scrollWidth}x${e.scrollHeight} in ${e.clientWidth}x${e.clientHeight})`);
  }
  // a button or link that starts on the screen and runs past its right edge
  for (const e of document.querySelectorAll('button, a[href], select, [role=button]')) {
    if (!e.offsetParent) continue;
    const r = e.getBoundingClientRect();
    if (r.width > 0 && r.left >= 0 && r.right > innerWidth + 1 && !e.closest('[class*=scroll], table, .tbl, pre')) out.push(`off the right edge: ${name(e)} (${Math.round(r.right)} > ${innerWidth})`);
  }
  return out;
};

module.exports = { scale, problems };
