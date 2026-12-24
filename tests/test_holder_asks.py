#!/usr/bin/env python3
"""The questions a holder asks (`asks` in data/holders.json, 0.7.31) and the plan's timing: validate.asks_errors passes the real
data and stops an answer without a source, one resting on an X post, a verdict, a date outside `when`, a long sentence, a
scheme the chain's record does not name, and a dated plan that is not called a target.

  python3 -B tests/test_holder_asks.py
"""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import validate as V  # noqa: E402

CHAIN = [{'id': 'a', 'stage': 1, 'algo': {'en': 'Signs with ECDSA.', 'zh': '用 ECDSA 签名。'}}]
OK = {'a': {'when': {'en': 'Target: Q1 2027.', 'zh': '目标：2027 年第一季度。'},
            'asks': [{'k': 'exposed', 'en': 'Yes. The address is the key.', 'zh': '已经公开。地址就是公钥。', 'src': [{'url': 'https://example.org/spec', 'en': 'Spec', 'zh': '规范'}]},
                     {'k': 'later', 'en': 'Move coins to a new address.', 'zh': '把币转到新地址。', 'src': [{'url': 'https://example.org/spec', 'en': 'Spec', 'zh': '规范'}]}]}}


class Asks(unittest.TestCase):
    def bad(self, edit, want):
        h = copy.deepcopy(OK)
        edit(h['a'])
        out = V.asks_errors(CHAIN, h)
        self.assertTrue(any(want in x for x in out), f'{want!r} not in {out}')

    def test_real_data(self):
        read = lambda f: json.loads((ROOT / 'data' / f).read_text(encoding='utf-8'))
        self.assertEqual(V.asks_errors(read('chains.json')['chains'], read('holders.json')), [])
        self.assertEqual(V.asks_errors(CHAIN, OK), [])

    def test_each_rule(self):
        first = lambda h: h['asks'][0]
        self.bad(lambda h: first(h).update(src=[]), 'no source')
        for u in ('https://x.com/a/status/1', 'https://twitter.com/a', 'https://mobile.twitter.com/a'):
            self.bad(lambda h: first(h)['src'][0].update(url=u), 'rests on an X post')
        self.bad(lambda h: first(h).update(en='Yes. Your coins are safe.'), 'verdict')
        self.bad(lambda h: first(h).update(zh='你的币很安全。'), 'verdict')
        self.bad(lambda h: first(h).update(en='It comes in 2027.'), 'a date goes in `when`')
        self.bad(lambda h: first(h).update(en='Yes, ' + 'very ' * 20 + 'long.'), 'at most 3 sentences')
        self.bad(lambda h: first(h).update(en='Yes. Then use Falcon-512.'), 'Falcon-512')
        self.bad(lambda h: first(h).update(zh=''), 'empty')
        self.bad(lambda h: h['asks'].reverse(), 'in this order')
        self.bad(lambda h: first(h).update(k='other'), 'in this order')
        self.bad(lambda h: h.update(when={'en': 'Mainnet in Q1 2027.', 'zh': '目标：2027 年第一季度。'}), 'without calling it a target')
        self.bad(lambda h: h.update(when={'en': 'Target: Q1 2027.', 'zh': '2027 年第一季度上线。'}), 'without calling it a target')

    def test_a_site_whose_name_ends_in_x_is_not_x(self):
        h = copy.deepcopy(OK)
        h['a']['asks'][0]['src'][0]['url'] = 'https://dex.com/spec'
        self.assertEqual(V.asks_errors(CHAIN, h), [])


if __name__ == '__main__':
    unittest.main(verbosity=1)
