#!/usr/bin/env python3
"""scripts/validate.py reads the date of an X post from its status ID (a snowflake ID: milliseconds since the X epoch,
shifted left by 22 bits) and fails when the stored date is not that UTC date. This runs it on a fixture, offline:
x.com is never requested.

  python3 -B tests/test_x_dates.py
"""
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import validate as V  # noqa: E402


def status_id(iso):
    """The smallest status ID made at this UTC time."""
    ms = round(datetime.fromisoformat(iso.replace('Z', '+00:00')).timestamp() * 1000)
    return (ms - V.X_EPOCH_MS) << 22


def post(date, sid, user='example'):
    return {'date': date, 'url': f'https://x.com/{user}/status/{sid}'}


class XDates(unittest.TestCase):
    def test_known_posts(self):
        # posts whose UTC time is known (09-25 14:51:15 UTC for the first, as the post itself shows)
        self.assertEqual(V.x_post_date('https://x.com/TheQuantumCoin/status/2103497564310130765'), '2026-09-25')
        self.assertEqual(V.x_post_date('https://x.com/dominic_w/status/2108578477674827873'), '2026-10-09')
        self.assertEqual(V.x_post_date('https://x.com/justinsuntron/status/2096499977208098997'), '2026-09-06')

    def test_utc_day_boundary(self):
        # the day is the UTC day, whatever the time zone of the machine running the check
        self.assertEqual(V.x_post_date(post('', status_id('2026-11-21T23:59:59.999Z'))['url']), '2026-11-21')
        self.assertEqual(V.x_post_date(post('', status_id('2026-11-22T00:00:00.000Z'))['url']), '2026-11-22')

    def test_no_status_id(self):
        self.assertIsNone(V.x_post_date('https://x.com/example'))

    def test_mismatch_is_reported(self):
        good = post('2026-11-24', 2125296895728001173, 'Algorand')
        bad = post('2026-11-21', 2124503420052856872, 'Algorand')  # made on 2026-11-22 UTC
        chains = [{'id': 'fixture', 'x_talk': [good, bad]}, {'id': 'empty'}]
        self.assertEqual(V.x_date_errors(chains), [('fixture', bad['url'], '2026-11-21', '2026-11-22')])
        self.assertEqual(V.x_date_errors([{'id': 'fixture', 'x_talk': [good]}]), [])

    def test_repository_data_passes(self):
        import json
        chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        self.assertEqual(V.x_date_errors(chains), [])


if __name__ == '__main__':
    unittest.main(verbosity=1)
