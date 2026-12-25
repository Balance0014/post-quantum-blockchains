/* The fonts of the downloadable images (scripts/site/shots.js), as code run inside the page. The site's fonts are display=optional: on a
   page opened for the first time they can arrive too late and the charts are laid out in a system font (12-16: C01, C04 and C06 of
   0.7.9). Load them as display=block and wait. A machine without Chinese fonts prints a box for every Chinese character (12-25: the five
   Chinese charts of 0.7.36 to 0.7.38, drawn on the build machine), so a page with Chinese text also gets Noto Sans SC, the font of the
   link-preview cards. Returns the fonts, or the characters, still missing: "" when the images can be drawn. */
"use strict";
async function shotFonts() {
  const text = document.querySelector(".shots").textContent, cjk = [...new Set(text.match(/[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/g) || [])].join("");
  const l = document.createElement("link"); l.rel = "stylesheet";
  l.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500;600&family=Space+Grotesk:wght@500;600" + (cjk ? "&family=Noto+Sans+SC:wght@400;500;600" : "") + "&display=block";
  await new Promise((ok) => { l.onload = l.onerror = ok; setTimeout(ok, 15000); document.head.appendChild(l); });
  const want = ["400 13px Inter", "500 13px Inter", "600 13px Inter", "500 12px 'JetBrains Mono'", "600 12px 'JetBrains Mono'", "500 17px 'Space Grotesk'", "600 17px 'Space Grotesk'"];
  const load = (f, t) => document.fonts.load(f, t).then((x) => x.length > 0 && x.every((y) => y.status === "loaded"), () => false);
  const got = await Promise.all(want.map((f) => load(f, "Post-Quantum 0123456789")));
  const lost = want.filter((f, i) => !got[i]);
  if (cjk) {
    /* one character at a time: the font comes in about a hundred slices, and each slice says which characters it holds */
    const miss = (await Promise.all([...cjk].map((c) => load("500 13px 'Noto Sans SC'", c).then((ok) => (ok ? "" : c))))).join("");
    if (miss) lost.push(`Noto Sans SC for ${miss.slice(0, 20)}`);
    await Promise.all(["400", "600"].map((w) => document.fonts.load(`${w} 13px 'Noto Sans SC'`, cjk).catch(() => null)));
    const css = document.documentElement.style;
    css.setProperty("--f-display", '"Space Grotesk","Noto Sans SC","PingFang SC",sans-serif');
    css.setProperty("--f-body", '"Inter","Noto Sans SC","PingFang SC",sans-serif');
    css.setProperty("--f-mono", '"JetBrains Mono","Noto Sans SC","PingFang SC",monospace');
  }
  await document.fonts.ready;
  if (window.SHOT_FIT) window.SHOT_FIT(); /* the names beside the marks are placed by their width: once more, in these fonts */
  return lost.join(", ");
}
module.exports = { shotFonts };
