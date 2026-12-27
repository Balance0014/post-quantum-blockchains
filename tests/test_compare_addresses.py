"""0.7.46: a comparison's address keeps answering. /compare/<a>-vs-<b>/ is built for the 20 largest coins in the order of their rank;
on 27 December 2026 TON left the 20 and 19 addresses in each language answered 404. Every pair ever published (data/og-published.json)
is a page, or leads to one. Run: python3 -B tests/test_compare_addresses.py   (PQ_SITE=<built site folder> reuses a build)"""
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'tests'), str(ROOT / 'scripts')]
import built  # noqa: E402
import og_published as OGP  # noqa: E402


class Addresses(unittest.TestCase):
    def test_every_pair_ever_published_answers(self):
        site, n = built.site(), 0
        for card in OGP.load()['cards']:
            m = re.fullmatch(r'(en|zh)/compare/([a-z0-9-]+-vs-[a-z0-9-]+)\.png', card)
            if not m:
                continue
            n += 1
            f = site / ('zh' if m[1] == 'zh' else '') / 'compare' / m[2] / 'index.html'
            self.assertTrue(f.is_file(), f'{card}: its page is gone')
            to = re.search(r'http-equiv="refresh" content="0; url=/post-quantum-blockchains/([^"?]*)(\?c=[a-z0-9-]+,[a-z0-9-]+)?"', f.read_text(encoding='utf-8'))
            if to:
                self.assertTrue((site / to[1] / 'index.html').is_file(), f'{card}: leads to {to[1]}, which is not there')
                self.assertEqual(to[1].startswith('zh/'), m[1] == 'zh', card)
        self.assertGreater(n, 380)


if __name__ == '__main__':
    unittest.main()
