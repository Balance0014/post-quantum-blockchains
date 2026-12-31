#!/usr/bin/env python3
"""0.7.67 (scripts/stale.py): a number without a reading for three days is late, on the page and in the daily run; one read weekly is late three days after the next was due."""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import stale as S


class Stale(unittest.TestCase):
    def test_days(self):
        self.assertFalse(S.late('day', '2026-12-29', '2026-12-31'))
        self.assertTrue(S.late('day', '2026-12-28', '2026-12-31'))
        self.assertFalse(S.late('week', '2026-12-28', '2027-01-06'))
        self.assertTrue(S.late('week', '2026-12-28', '2027-01-07'))
        self.assertFalse(S.late('twice', '2026-12-27', '2027-01-02'))

    def test_a_bad_record_is_found(self):
        """Every kind of number is looked at: each one set back in a copy of the data is found by name."""
        with tempfile.TemporaryDirectory() as t:
            root = Path(t)
            (root / 'data/attention').mkdir(parents=True)
            for f in ('usage.json', 'network.json', 'market_cap.json', 'attention/x_community.json', 'attention/summary.json'):
                shutil.copy(ROOT / 'data' / f, root / 'data' / f)

            def spoil(f, change):
                p = root / 'data' / f
                d = json.loads(p.read_text(encoding='utf-8'))
                change(d)
                p.write_text(json.dumps(d), encoding='utf-8')
            old = '2026-01-01'
            spoil('usage.json', lambda d: d['chains']['raqcoin'].update(as_of=old))
            spoil('network.json', lambda d: (d['chains']['bitcoin']['block'].update(queried_at_utc=old + 'T00:00:00Z'), d['chains']['bitcoin']['code'].update(queried_at_utc=old + 'T00:00:00Z')))
            spoil('market_cap.json', lambda d: d.update(queried_at_utc=old))
            spoil('attention/x_community.json', lambda d: d['chains']['bitcoin'].update(days=[{'date': old, 'count': 1}]))
            spoil('attention/summary.json', lambda d: d['last7'].update(to=old))
            got = {w for w, k, d in S.readings(root) if S.late(k, d, '2026-02-01') and d == old}
            self.assertEqual(got, {'addresses, raqcoin', 'block, bitcoin', 'code, bitcoin', 'market-cap ranks', 'posts on X, bitcoin', 'posts on X, all'})

    def test_the_daily_run_turns_red(self):
        flow = (ROOT / '.github/workflows/patrol.yml').read_text(encoding='utf-8')
        self.assertLess(flow.index('        id: stale\n'), flow.index('scripts/patrol_unfinished.py "$RUNNER_TEMP"'))


if __name__ == '__main__':
    unittest.main()
