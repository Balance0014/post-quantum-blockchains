#!/usr/bin/env python3
"""Which chains outside the top 200 are listed (12-23): the same sentences in docs/stages.md, docs/methodology.md, the /listing/ page
and llms.txt (scripts/listing.py RULE), and validate.py's check catches a stage 0 chain that came in with no reason.

Run: python3 -B tests/test_listing_rule.py"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import listing as LST  # noqa: E402
import rules  # noqa: E402


class Rule(unittest.TestCase):
    def test_one_wording_everywhere(self):
        for f in ('docs/stages.md', 'docs/methodology.md'):
            self.assertIn(LST.RULE['en'], (ROOT / f).read_text(encoding='utf-8'), f)
        page = json.loads((ROOT / 'data/pages/listing.json').read_text(encoding='utf-8'))
        self.assertIn(LST.RULE, [rules.fill_doc(b['p']) for s in page['sections'] for b in s['body'] if 'p' in b])
        build = (ROOT / 'scripts/build_site.py').read_text(encoding='utf-8')
        for lang in ('en', 'zh'):
            self.assertIn('LST.RULE["%s"]' % lang, build)

    def test_the_check(self):
        c = {'id': 'x', 'kind': 'upgrading', 'mcap_rank': None, 'stage': 0}
        self.assertEqual(len(LST.outside_rule_errors([c], set())), 1)
        why = {'why': 'talked_about', 'date': '2026-12-23', 'source': 'https://example.org/'}
        for ok in ({'stage': 1}, {'mcap_rank': 7}, {'kind': 'native'}, {'listing': {'status': 'watch', 'missing': ['code']}}, {'found_by': why}):
            self.assertEqual(LST.outside_rule_errors([{**c, **ok}], set()), [], ok)
        self.assertEqual(LST.outside_rule_errors([c], {'x'}), [], 'it was in the top 200 before')
        self.assertEqual(len(LST.outside_rule_errors([{**c, 'found_by': {'why': 'we like it'}}], set())), 1)


if __name__ == '__main__':
    unittest.main(verbosity=2)
