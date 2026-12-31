#!/usr/bin/env python3
"""0.7.67: two content rules are checked before a release (scripts/validate.py): at most three points under "Good to know", and two pages behind every X account whose posts are listed."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import validate as V

CHAINS = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
POST = [{'url': 'https://x.com/someone/status/1'}]


class Rules(unittest.TestCase):
    def test_the_data_keeps_both(self):
        for c in CHAINS:
            self.assertEqual(V.watch_long(c['id'], (c.get('four') or {}).get('watch') or {}), [])
            self.assertEqual(V.account_gaps(c['id'], c.get('x_talk') or [], V.X_ACCOUNTS), [])

    def test_no_account_is_left_over(self):
        used = {(c['id'], t['url'].split('/')[3]) for c in CHAINS for t in c.get('x_talk') or []}
        self.assertEqual({(i, h) for i, a in V.X_ACCOUNTS.items() for h in a} - used, set())

    def test_a_fourth_point_is_found(self):
        self.assertTrue(V.watch_long('x', {'en': 'One. Two. Three. Four.', 'zh': '一。二。三。'}))
        self.assertTrue(V.watch_long('x', {'en': 'One.', 'zh': '一。二。三。四。'}))
        self.assertEqual(V.watch_long('x', {'en': 'Version 1.2 is out, e.g. on testnet. Two.', 'zh': '一。二。'}), [])

    def test_an_account_without_a_page_is_found(self):
        ok = {'person': 'https://example.org/team', 'account': 'https://github.com/someone'}
        self.assertEqual(V.account_gaps('x', POST, {'x': {'someone': ok}}), [])
        for bad in ({}, {'person': ok['person']}, {'account': ok['account']}, dict(ok, account='https://x.com/someone'), dict(ok, account='https://icoholder.com/a')):
            self.assertTrue(V.account_gaps('x', POST, {'x': {'someone': bad}}), bad)


if __name__ == '__main__':
    unittest.main()
