"""The comparison (0.7.31, P215): the five steps of each chain, its target date and the audit result agree with the chain's own steps and with every other place."""
import json
import sys
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import steps as ST  # noqa: E402


class CompareSteps(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data, _, _, _, cls.views = B.site_views()
        cls.recs = ST.load()['chains']
        cls.today = max(v['reviewed'] for v in cls.views) if 'reviewed' in cls.views[0] else date.today().isoformat()

    def test_every_chain_has_five_steps_and_stands_on_its_stage(self):
        for v in self.views:
            lad = ST.ladder(v['steps'])
            self.assertEqual(len(lad), 5, v['id'])
            now = [i + 1 for i, (k, _) in enumerate(lad) if k == 'now']
            self.assertEqual(now, [v['stage']] if v['stage'] else [], v['id'])
            for k, d in lad:
                self.assertIn(k, ('done', 'open', 'now', 'next', 'none', 'later', 'skip'), v['id'])
                self.assertFalse(d and k in ('next', 'none', 'later', 'skip'), f"{v['id']}: a date on a step not taken")

    def test_the_target_date_is_the_one_of_the_group_page(self):
        chains = {c['id']: c for c in self.data['chains']}
        n = 0
        for v in self.views:
            if v['stage'] in (1, 2):
                rec = self.recs[v['id']]
                for lang in ('en', 'zh'):
                    g = ST.goal_of(rec, lang, self.today)
                    row = ST.early_of(chains[v['id']], rec, lang, self.today)[2]
                    self.assertEqual(row['t'], g['t'] if g else row['t'], v['id'])
                    n += bool(g)
        self.assertGreater(n, 4)

    def test_an_audit_search_of_ours_reaches_the_view_and_never_covers_a_record_in_the_data(self):
        chains = {c['id']: c for c in self.data['chains']}
        own = [i for i, r in self.recs.items() if 'audit' in r]
        self.assertTrue(own)
        for v in self.views:
            want = chains[v['id']].get('audit') or self.recs.get(v['id'], {}).get('audit') or {}
            self.assertEqual((v['audit'] or {}).get('value'), want.get('value'), v['id'])
        for i in own:
            self.assertIsNone(chains[i].get('audit'), i)
        bad = {'chains': {own[0]: dict(self.recs[own[0]], audit={'value': 'none_found', 'en': 'x'})}}
        self.assertTrue([e for e in ST.errors(bad, self.data['chains']) if '.audit' in e])


if __name__ == '__main__':
    unittest.main()
