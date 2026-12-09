"""Market-cap ranks (0.7.4, 12-09): a coin new to the top N that nobody has classified no longer freezes the ranks. The
daily run records the day it was first seen in market_cap.json "pending" and keeps that day while the coin stays
unclassified; the data checks accept it for PENDING_DAYS and fail after that.

  python3 -B tests/test_rank_pending.py
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import rank as R  # noqa: E402

COIN = {'rank': 150, 'id': 'newcoin', 'symbol': 'NEW', 'name': 'New Coin'}


class Pending(unittest.TestCase):
    def test_new_coin_gets_today(self):
        self.assertEqual(R.pending_since({}, [COIN], '2026-12-09'), [{'id': 'newcoin', 'since': '2026-12-09'}])

    def test_day_is_carried_over(self):
        old = {'pending': [{'id': 'newcoin', 'since': '2026-12-01'}]}
        self.assertEqual(R.pending_since(old, [COIN], '2026-12-09'), [{'id': 'newcoin', 'since': '2026-12-01'}])

    def test_within_the_window_is_not_overdue(self):
        market = {'pending': [{'id': 'newcoin', 'since': '2026-12-02'}]}
        self.assertEqual(R.overdue(market, [COIN], '2026-12-09'), [])

    def test_past_the_window_is_overdue(self):
        market = {'pending': [{'id': 'newcoin', 'since': '2026-12-01'}]}
        self.assertEqual(R.overdue(market, [COIN], '2026-12-09'), [COIN])

    def test_never_recorded_is_overdue(self):
        self.assertEqual(R.overdue({}, [COIN], '2026-12-09'), [COIN])

    def test_report_says_ranks_still_update(self):
        market = {'top': 200, 'coins': [COIN], 'pending': [{'id': 'newcoin', 'since': '2026-12-09'}]}
        text = R.daily_report({'coins': []}, market, {'chains': []}, [COIN])
        self.assertIn('unclassified since 2026-12-09', text)
        self.assertIn('still update', text)


if __name__ == '__main__':
    unittest.main()
