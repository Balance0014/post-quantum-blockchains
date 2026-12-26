#!/usr/bin/env python3
"""0.7.44: no word goes away once it is painted. The fonts are files of the site, named in the page's own <head>; a font stylesheet that comes after
the first paint made an iPhone take every word away for 0.1 to 0.2 s and draw it again. Checked: every built page names them before its body and asks
no other site for a font; the files are there, with their licences, under names that change with their bytes; the service worker keeps them.

  python3 -B tests/test_own_fonts.py          the site at PQ_SITE when it is given, otherwise only the sources
"""
import hashlib
import os
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(os.environ.get('PQ_ROOT') or Path(__file__).resolve().parents[1])
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402

FACE = re.compile(r"@font-face\{font-family:'([^']+)';font-weight:[\d ]+;font-display:optional;src:url\(([^)]+)\) format\('woff2'\);unicode-range:[^}]+\}")


class OwnFonts(unittest.TestCase):
    def test_the_rules_name_files_that_exist(self):
        faces = FACE.findall(B.font_css('/x/'))
        self.assertEqual(len(faces), 6)
        self.assertEqual({f for f, _ in faces}, {'Inter', 'JetBrains Mono', 'Space Grotesk'})
        self.assertEqual({u.split('/')[-1] for _, u in faces}, set(B.font_files()))
        for name, b in B.font_files().items():
            self.assertEqual(b[:4], b'wOF2', name)
            self.assertIn(hashlib.sha256(b).hexdigest()[:8], name)

    def test_each_font_has_its_licence(self):
        for _, f, _ in B.FONT_FACES:
            self.assertIn('SIL OPEN FONT LICENSE Version 1.1', (B.FONT_DIR / f'{f}-OFL.txt').read_text(encoding='utf-8'))

    def test_the_service_worker_keeps_them(self):
        sw = (ROOT / 'scripts/site/sw.js').read_text(encoding='utf-8')
        self.assertIn('k !== FC', sw, 'a new version of the site does not throw the fonts away')
        self.assertLess(sw.index('"assets/fonts/")) e.respondWith(font(e))'), sw.index('"assets/")) e.respondWith(asset(e))'))

    @unittest.skipUnless(os.environ.get('PQ_SITE'), 'no built site given')
    def test_every_page(self):
        site, n = Path(os.environ['PQ_SITE']), 0
        for p in site.rglob('*.html'):
            h = p.read_text(encoding='utf-8')
            if '<header class="top">' not in h:  # an embed or a redirect has no web font
                continue
            head = h.split('<body', 1)[0]
            self.assertEqual(len(FACE.findall(head)), 6, p)
            self.assertIn('<style id="ff" media="not all"', head, f'{p}: a first visit does not wait for them (0.7.45)')
            self.assertNotRegex(h, r'<link[^>]+fonts\.(?:googleapis|gstatic)', str(p))
            n += 1
        self.assertGreater(n, 300)
        for name in B.font_files():
            self.assertTrue((site / 'assets/fonts' / name).is_file(), name)


if __name__ == '__main__':
    sys.exit(unittest.main(verbosity=2))
