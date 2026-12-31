#!/usr/bin/env python3
"""0.7.63: a figure on a chain's own page is the figure of the comparison too. /compare/ took the coins with exposed public keys from the
reader that prepares pictures, which leaves out what a picture cannot say: ten of thirteen chains showed a general sentence instead.

  python3 -B tests/test_same_figure.py"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import build_site as B  # noqa: E402
import share as S  # noqa: E402


class SameFigure(unittest.TestCase):
    def test_exposed_coins(self):
        have, none = 0, 0
        for v in B.site_views()[4]:
            fig = (v.get('expo') or {}).get('figure')
            for lang in ('en', 'zh'):
                got = S.card_of(v, lang, '2026-12-31')['expo']
                if fig:
                    have += 1
                    self.assertEqual(got and got['fig'], (v['expo'].get('figure_zh') if lang == 'zh' else None) or fig, v['id'])
                    self.assertTrue(got['url'] and got['pub'] and got['what'], v['id'])
                else:
                    none += 1
                    self.assertFalse(got, v['id'])
        self.assertGreater(have, 10)
        self.assertGreater(none, 100)


if __name__ == '__main__':
    unittest.main()
