"""What a reader types stays as typed, in every box of the site (0.7.41).

On an iPhone with an English keyboard "usdt trc20" became "User trc20" and found nothing; "trx" was about to become "Tex", "sui" "Duo". Only the
address box had switched the keyboard's corrections off. Every text box carries the four attributes now, and a new one that leaves them out fails here.

Run: python3 tests/test_inputs.py  (with PQ_SITE=<a built site>, the boxes that are in the built pages are read as well)
"""
import os
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NEED = ('autocomplete="off"', 'autocapitalize="none"', 'autocorrect="off"', 'spellcheck="false"')
NOT_TYPED = re.compile(r'type="(?:checkbox|radio|hidden|submit|button|range|file|color)"')
RAW = "const RAW = '" + ' '.join(NEED) + "';"


def missing(text):
    """The text boxes in a source or a page that let a keyboard change what is typed."""
    boxes = [t for t in re.findall(r'<input\b[^>]*>|<textarea\b[^>]*>', text) if not NOT_TYPED.search(t) and not re.search(r'\breadonly\b', t) and t != '<input list>']
    return [t[:120] for t in boxes if not all(a in t for a in NEED) and '${RAW}' not in t], len(boxes)


class Inputs(unittest.TestCase):
    def test_every_box_in_the_sources(self):
        total = 0
        for f in sorted([*(ROOT / 'scripts').glob('*.py'), *(ROOT / 'scripts/site').glob('*.js'), *(ROOT / 'scripts/site').glob('*.html')]):
            text = f.read_text(encoding='utf-8')
            bad, n = missing(text)
            total += n
            self.assertEqual(bad, [], f.name)
            # a box made in script has to be looked at by hand: there is none
            self.assertNotRegex(text, r'''createElement\(["'](?:input|textarea)["']\)|\bel\(["'](?:input|textarea)["']''', f.name)
            self.assertNotRegex(text, r'contenteditable="(?:true|plaintext-only|)"', f.name)
        self.assertGreaterEqual(total, 13)
        self.assertIn(RAW, (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8'))

    def test_the_check_sees_a_box_that_forgot(self):
        ok = f'<input id="q" type="search" {" ".join(NEED)}>'
        self.assertEqual(missing(ok)[0], [])
        for a in NEED:
            self.assertEqual(len(missing(ok.replace(' ' + a, ''))[0]), 1, a)
        self.assertEqual(len(missing('<textarea id="note"></textarea>')[0]), 1)

    @unittest.skipUnless(os.environ.get('PQ_SITE'), 'no built site')
    def test_every_box_in_the_built_pages(self):
        site, seen = Path(os.environ['PQ_SITE']), 0
        for page in ('', 'zh/', 'compare/', 'verify/', 'attention/', 'make/', 'quantum-address-check/', '404.html'):
            f = site / page if page.endswith('.html') else site / page / 'index.html'
            if f.exists():
                bad, n = missing(f.read_text(encoding='utf-8'))
                seen += n
                self.assertEqual(bad, [], page or 'home')
        self.assertGreaterEqual(seen, 5)


if __name__ == '__main__':
    unittest.main(verbosity=2)
