#!/usr/bin/env python3
"""The "New" tag reads the day a chain was first listed (data/stage-history.json "first"; 专页 12-10). scripts/validate.py
(listed_errors) passes a chain of the first release without an entry and a later chain with a dated entry, and fails a
later chain without one (it would silently never be tagged) and an entry without a date. Runs offline on fixtures, then
on the real source data:

  python3 -B tests/test_listed.py
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import validate as V  # noqa: E402

HIST = {'first_default': {'date': '2026-11-27', 'version': '0.5.0'},
        'first': {'newchain': {'date': '2026-12-02', 'version': '0.6.0'}}}


class Listed(unittest.TestCase):
    def test_first_release_and_dated_later_chain_pass(self):
        self.assertEqual(V.listed_errors([{'id': 'bitcoin'}, {'id': 'newchain'}], HIST, {'bitcoin'}), [])

    def test_later_chain_without_entry_fails(self):
        bad = V.listed_errors([{'id': 'bitcoin'}, {'id': 'added'}], HIST, {'bitcoin'})
        self.assertEqual(len(bad), 1)
        self.assertIn('added', bad[0])

    def test_entry_without_date_fails(self):
        h = json.loads(json.dumps(HIST))
        h['first']['newchain'] = {'version': '0.6.0'}
        self.assertTrue(V.listed_errors([{'id': 'newchain'}], h, set()))

    def test_real_data(self):
        chains = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
        hist = json.loads((ROOT / 'data' / 'stage-history.json').read_text(encoding='utf-8'))
        self.assertEqual(V.listed_errors(chains, hist, V.first_release_ids()), [])


if __name__ == '__main__':
    unittest.main()
