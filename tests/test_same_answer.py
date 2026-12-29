"""0.7.53: one question, one answer. An outside reader found two pages that told a testnet project opposite things; a check of 60 questions over
all pages then found thirteen more. What a program can hold together is here: the words beside a value against the chains that have it, the
snapshot's count against its rows, the two downloads against each other. PQ_SITE: a built site."""
import csv
import json
import os
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import charts as C  # noqa: E402

SITE = Path(os.environ['PQ_SITE']) if os.environ.get('PQ_SITE') else None
JS = (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')


class SameAnswer(unittest.TestCase):
    def test_a_validator_seal_is_no_holder_s_transaction(self):
        P = {p['id']: p for p in json.loads((ROOT / 'data/projects.json').read_text(encoding='utf-8'))['projects']}
        self.assertEqual(C.status(P['aere-network']), 'optin')
        for i, p in P.items():
            if re.match(r'(?i)opt-in', p['chart_cryptography']):
                self.assertEqual(C.status(p), 'optin', f'{i}: its own row says opt-in')

    def test_validators_only_is_given_no_stage_it_does_not_reach(self):
        for x in re.findall(r'\n\s+validators: "([^"]*(?:not covered|不在其内)[^"]*)"', JS):
            self.assertNotRegex(x, r'\(stage [345]\)|（阶段 [345]）')

    @unittest.skipUnless(SITE, 'PQ_SITE')
    def test_the_availability_words_name_the_stages_of_the_chains_that_have_the_value(self):
        with open(SITE / 'data/chains.csv', encoding='utf-8', newline='') as f:
            rows = list(csv.DictReader(f))
        for v in ('default', 'optin', 'contract', 'testnet'):
            for x in re.findall(r'\n\s+%s: "([^"]*(?:\(stage |（阶段 |Stage 4 where|才算阶段)[^"]*)"' % v, JS):
                said = re.search(r'(?:[Ss]tage|阶段) (\d)', x).group(1)
                self.assertLessEqual({r['stage'] for r in rows if r['coverage'] == v}, {said}, f'{v}: {x}')

    @unittest.skipUnless(SITE, 'PQ_SITE')
    def test_the_two_downloads_agree_on_what_is_listed(self):
        with open(SITE / 'data/chains.csv', encoding='utf-8', newline='') as f:
            a = {r['id']: r['listing'] for r in csv.DictReader(f)}
        b = {c['id']: c['listing']['status'] for c in json.loads((SITE / 'data/chains.json').read_text(encoding='utf-8'))['chains']}
        self.assertEqual(a, b)


if __name__ == '__main__':
    unittest.main()
