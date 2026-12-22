#!/usr/bin/env python3
"""One rounding for a percentage change: the pages round halves away from zero (app.js N0 on the absolute value), so the share text
and the home page say the same figure. Python's own round() takes -40.5 to -40 while the page says 41."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import attention


class PctRound(unittest.TestCase):
    def test_halves_go_away_from_zero(self):
        self.assertEqual(attention.pct_round(-40.5), -41)
        self.assertEqual(attention.pct_round(40.5), 41)
        self.assertEqual(attention.pct_round(-0.4), 0)
        self.assertEqual(attention.pct_round(12.3), 12)
        self.assertEqual(attention.pct_round(-12.7), -13)

    def test_share_uses_it(self):
        text = (Path(__file__).resolve().parents[1] / 'scripts' / 'share.py').read_text(encoding='utf-8')
        self.assertIn("attention.pct_round(a['vs_prev7_pct'])", text)
        self.assertNotIn("round(a['vs_prev7_pct'])", text.replace('attention.pct_round(a', ''))


if __name__ == '__main__':
    unittest.main()
