#!/usr/bin/env python3
"""The latest step of a chain is its own (0.7.56, answer.own_step). A vault another company sells for Bitcoin stood as Bitcoin's latest step,
and read as if the chain itself could sign that way. Other people's work stays on the timeline and is never the latest step.

  python3 -B tests/test_own_step.py [built site]   (builds one when none is given)
"""
import json
import re
import sys
import unittest
from html import unescape
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import answer  # noqa: E402

CHAINS = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
flat = lambda s: re.sub(r'\W+', '', unescape(re.sub(r'<[^>]+>', '', s))).lower()  # noqa: E731


class OwnStep(unittest.TestCase):
    def test_the_rule(self):
        self.assertTrue(answer.own_step({'type': 'testnet'}))
        self.assertTrue(answer.own_step({'own': True}))
        self.assertFalse(answer.own_step({'type': 'thirdparty'}))
        self.assertFalse(answer.own_step({'type': 'testnet', 'own': False}))

    def test_no_page_calls_other_peoples_work_the_latest_step(self):
        site, seen = built.site(), 0
        for c in CHAINS:
            others = [m for m in c.get('milestones') or [] if not answer.own_step(m)]
            for lang, pre in (('en', ''), ('zh', 'zh/')):
                page = site / f"{pre}chains/{c['id']}/index.html"
                if not others or not page.exists():
                    continue
                m = re.search(r'<meta name="description" content="([^"]*)"', page.read_text(encoding='utf-8'))
                seen += 1
                for o in others:
                    for words in (o['name'] if lang == 'en' else o['zh'], (o.get('news') or {}).get(lang, '')):
                        say = flat(words)[:40 if lang == 'en' else 16]
                        self.assertFalse(say and say in flat(m[1]), f"{c['id']} {lang}: {o['date']}")
        self.assertGreater(seen, 0, 'no chain has a step by others: the test looks at nothing')


if __name__ == '__main__':
    unittest.main(argv=sys.argv[:1])
