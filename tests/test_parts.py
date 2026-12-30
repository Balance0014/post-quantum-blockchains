#!/usr/bin/env python3
"""data/parts.json, which parts of a chain use post-quantum cryptography: every chain has a row for transfers and one for blocks,
in one order, each with its two sentences, its source and the day it was read; transfers say what the chain's stage says, or why not.

  python3 -B tests/test_parts.py"""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ORDER = ('transfer', 'block', 'contract', 'p2p', 'privacy')
STATES = ('default', 'optional', 'testnet', 'code', 'planned', 'none', 'unknown', 'no_signature')
BY_STAGE = {5: ('default',), 4: ('optional',), 3: ('testnet',), 2: ('code', 'planned', 'none'), 1: ('code', 'planned', 'none'), 0: ('code', 'planned', 'none')}


def faults(chains, parts):
    out = []
    rated = {c['id']: c for c in chains}
    out += [f'{i}: no rows' for i in rated if i not in parts] + [f'{i}: not in chains.json' for i in parts if i not in rated]
    for i, rows in parts.items():
        names = [r['part'] for r in rows]
        if names[:2] != ['transfer', 'block'] or names != sorted(set(names), key=lambda x: ORDER.index(x) if x in ORDER else 99) or set(names) - set(ORDER):
            out.append(f'{i}: the parts are {names}')
        for r in rows:
            at = f"{i}.{r['part']}"
            if r['state'] not in STATES or (r['state'] == 'no_signature' and r['part'] != 'block'):
                out.append(f"{at}: state {r['state']}")
            if not r.get('en') or not r.get('zh') or not str(r.get('url', '')).startswith('https://') or not re.fullmatch(r'20\d\d-\d\d-\d\d', r.get('checked', '')):
                out.append(f'{at}: a sentence, the source or the day is missing')
            if r['part'] == 'transfer' and i in rated and r['state'] not in BY_STAGE[rated[i]['stage']] and not r.get('why_differs'):
                out.append(f"{at}: {r['state']} at stage {rated[i]['stage']}, without a reason")
    return out


class Parts(unittest.TestCase):
    def setUp(self):
        self.chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        self.parts = json.loads((ROOT / 'data/parts.json').read_text(encoding='utf-8'))['chains']

    def test_the_file(self):
        self.assertEqual(faults(self.chains, self.parts), [])

    def test_it_sees_a_fault(self):
        for change in (lambda p: p.pop('bitcoin'), lambda p: p['bitcoin'].pop(), lambda p: p['bitcoin'][0].update(state='default'),
                       lambda p: p['bitcoin'][0].update(url=''), lambda p: p['bitcoin'][0].update(state='no_signature')):
            p = json.loads(json.dumps(self.parts))
            change(p)
            self.assertTrue(faults(self.chains, p))


if __name__ == '__main__':
    r = unittest.main(exit=False, verbosity=0).result
    print('OK' if r.wasSuccessful() else 'FAILED')
    sys.exit(not r.wasSuccessful())
