#!/usr/bin/env python3
"""data/parts.json, which parts of a chain use post-quantum cryptography: every chain has its rows, they pass scripts/parts.py, and that
check sees a fault when there is one.

  python3 -B tests/test_parts.py"""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import parts as PARTS  # noqa: E402

CHAINS = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']


class Parts(unittest.TestCase):
    def test_every_chain_has_its_rows(self):
        self.assertEqual([c['id'] for c in CHAINS if not PARTS.rows_of(c['id'])], [])
        self.assertEqual(PARTS.errors(PARTS.load(), CHAINS), [])

    def test_a_fault_is_seen(self):
        for change in (lambda p: p.pop(), lambda p: p[0].update(state='default'), lambda p: p[0].update(url=''), lambda p: p[0].update(state='no_signature')):
            doc = copy.deepcopy(PARTS.load())
            change(doc['chains']['bitcoin'])
            self.assertTrue(PARTS.errors(doc, CHAINS))


if __name__ == '__main__':
    r = unittest.main(exit=False, verbosity=0).result
    print('OK' if r.wasSuccessful() else 'FAILED')
    sys.exit(not r.wasSuccessful())
