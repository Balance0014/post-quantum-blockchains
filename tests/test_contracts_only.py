#!/usr/bin/env python3
"""A mainnet, and quantum-resistant signatures a holder can use there, are two facts (0.7.67).

  1. A date on which only contracts will check post-quantum signatures is not a date for "Mainnet opt-in": accounts still cannot sign with
     them. BNB Chain and Monad stood in that row (31 December 2026).
  2. A chain built for post-quantum signatures whose mainnet runs, but on which none has been seen, says it has a mainnet and is not among
     the chains that are "post-quantum native" there (QANplatform).

Run: python3 -B tests/test_contracts_only.py"""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import steps as S  # noqa: E402


class TwoFacts(unittest.TestCase):
    def test_contracts_only_is_no_opt_in(self):
        chains, seen, bad = json.loads((ROOT / 'data/steps.json').read_text(encoding='utf-8'))['chains'], 0, []
        for cid, r in chains.items():
            for t in r.get('targets') or []:
                if re.match(r'(Contracts only|only contracts)', t['en'], re.I) or t['zh'].startswith('只限合约'):
                    seen += 1
                    if t['due'] != 'contracts':
                        bad.append(f"{cid}: {t['en'][:60]} is due \"{t['due']}\"")
        self.assertGreater(seen, 0)
        self.assertEqual(bad, [])

    def test_where_it_stands(self):
        self.assertEqual(S.step_of_target('contracts', 2), 3)
        self.assertIn('contracts', S.ONLY)

    def test_mainnet_without_the_signatures(self):
        c = {'network_status': 'mainnet', 'kind': 'native', 'stage': 2}
        self.assertEqual(B.category_of(c), 'pre_mainnet')
        self.assertEqual(B.category_of({**c, 'stage': 5}), 'native')
        self.assertEqual(B.category_of({**c, 'kind': 'upgrading'}), 'needs_upgrade')


if __name__ == '__main__':
    unittest.main()
