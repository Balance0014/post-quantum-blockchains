"""scripts/site/app.js and search.js are plain scripts: a top-level function declared twice is not an error, the later
one silently replaces the earlier. That is how a count-up of the home numbers outlived the version that had removed it
(0.7.4, 12-09). No top-level function or const name may appear twice.

  python3 -B tests/test_app_js.py
"""
import re
import sys
import unittest
from collections import Counter
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / 'scripts' / 'site'


class OneDeclaration(unittest.TestCase):
    def test_no_name_declared_twice(self):
        for f in ('app.js', 'search.js'):
            s = (SITE / f).read_text(encoding='utf-8')
            names = re.findall(r'^(?:async )?function (\w+)\(', s, re.M) + re.findall(r'^(?:const|let) (\w+) =', s, re.M)
            twice = sorted(n for n, k in Counter(names).items() if k > 1)
            self.assertEqual(twice, [], f'{f}: declared more than once at the top level: {twice}')


class LoadedAfterFirstPaint(unittest.TestCase):
    """app.js is requested by a small inline loader after the first paint, never by a <script src> tag the browser fetches
    while the page is still loading: Lighthouse counts such a request toward the largest paint (zh home fell to 93-94).
    The loader marks the page data-app="wait" until app.js says "ready"; app.js reads text typed before it arrived."""
    def test_loader(self):
        s = (SITE / 'page.html').read_text(encoding='utf-8')
        self.assertNotRegex(s, r'<script[^>]*\bsrc="[^"]*app\.js', 'page.html: app.js must come from the after-paint loader')
        for part in ('requestAnimationFrame(function(){setTimeout(go,0)})', 's.src="{{base}}assets/app.js?v={{v}}"', 'd.setAttribute("data-app","wait")'):
            self.assertIn(part, s)
        a = (SITE / 'app.js').read_text(encoding='utf-8')
        self.assertIn('setAttribute("data-app", "ready")', a)



class EmbedPreviewsKeepTheirPlace(unittest.TestCase):
    """The badge previews above the embed code carry their real width and height, so the Copy buttons do not jump when the
    images arrive (an iPhone moved the first one 80 px and a tap landed on the next row, 12-09)."""
    def test_previews_have_width_and_height(self):
        js = (SITE / 'app.js').read_text(encoding='utf-8')
        for img in re.findall(r'<img src="\$\{local\(e\.(?:short|badge|card)\[l\]\)\}"[^>]*>', js):
            self.assertIn('width="', img, img)
            self.assertIn('height="', img, img)

    def test_widths_match_the_badge_files(self):
        sys.path.insert(0, str(SITE.parent))
        import build_site, embeds
        for st in range(6):
            v = {'stage': st, 'name': 'Bitcoin', 'zh_name': '比特币'}
            for l in ('en', 'zh'):
                w = build_site.embed_widths(st)[l]
                self.assertEqual(w[0], int(re.search(r'width="(\d+)"', embeds.short_svg(v, build_site.STAGE_NAMES[l], l)).group(1)))
                self.assertEqual(w[1], int(re.search(r'width="(\d+)"', embeds.badge_svg(v, build_site.STAGE_NAMES[l], l)).group(1)))


class NoHasEmpty(unittest.TestCase):
    """No CSS rule may depend on :has(... :empty): WebKit (Safari, iPhone) keeps such a rule matched after the script fills
    the box in once the page has painted, and the page is painted before app.js runs. 12-09: on phones the filter bar of a
    link with filters stayed hidden, with no × to tap. A class set by the script (.list-h.no-filters) does the job instead."""
    def test_no_has_empty_in_the_stylesheet(self):
        css = (SITE / 'style.css').read_text(encoding='utf-8')
        self.assertEqual(re.findall(r':has\([^{]*?:empty', css), [])

if __name__ == '__main__':
    unittest.main()
