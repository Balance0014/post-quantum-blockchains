#!/usr/bin/env python3
"""What a share text calls a NIST standard is one (0.7.31: Neo's said "2 use NIST-standard parameters" for two round 3 candidates).

The count comes from data/chains.json, by the track of each set in use: FIPS 204 and 205 ('std') and SP 800-208 ('hash'). share.py
writes it for the link previews, app.js for the page and its share panel; both are held to the same rule here."""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import share as S  # noqa: E402

CHAINS = [c for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains'] if c.get('sig_sets')]
APP = (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')


class Standard(unittest.TestCase):
    def test_only_standards_are_counted(self):
        for c in CHAINS:
            cur = [r for r in c['sig_sets'] if r['role'] != 'legacy'] or c['sig_sets']
            want = sum(1 for r in cur if r['param_std'] and not r.get('conformance') and r['track'] in ('std', 'hash'))
            self.assertEqual(sum(1 for r in cur if S.is_std(r)), want, c['id'])

    def test_a_candidate_is_never_a_standard(self):
        seen = [r for c in CHAINS for r in c['sig_sets'] if r['track'] in ('round3', 'sel')]
        self.assertTrue(seen, 'the data still holds candidates to test with')
        self.assertFalse([r['params'] for r in seen if S.is_std(r)])

    def test_the_page_uses_the_same_rule(self):
        self.assertIn('const isStd = (r) => !!r.param_std && !r.conformance && ["std", "hash"].includes(r.track);', APP)
        left = [ln.strip()[:120] for ln in APP.splitlines() if re.search(r'filter\(\(r\) => r\.param_std\)', ln)]
        self.assertEqual(left, [], 'a count of standard sets goes through isStd')


if __name__ == '__main__':
    unittest.main()
