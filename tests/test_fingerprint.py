"""The archived chain cards survive the daily patrol (0.7.4, 12-09): ranks, blocks, releases and commits are not in the
card fingerprint, so a chain page keeps its own card; a new stage changes it."""
import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import build_site as B  # noqa: E402


class Fingerprint(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        _, _, _, cls.checked, cls.views = B.site_views()

    def fps(self, views):
        return B.shot_fingerprint(views, B.milestone_months(views, self.checked)), B.card_fingerprint(views)

    def patrolled(self):
        """What a daily patrol run changes: the rank order, block heights, the latest release, commits."""
        vs = copy.deepcopy(self.views)
        ranked = sorted((v for v in vs if v['rank'] is not None), key=lambda v: v['rank'])
        ranked[0]['rank'], ranked[1]['rank'] = ranked[1]['rank'], ranked[0]['rank']
        for v in vs:
            v['checked'] = '2099-01-01'
            v['latest'] = {'date': '2099-01-01', 'en': 'v99.0 released', 'zh': 'v99.0 发布', 'checked': True}
            for k in ('net', 'netw', 'stale_days', 'looked', 'listed', 'supply'):  # block, release and commit readings
                v[k] = 'patrol 2099-01-01'
        return vs

    def test_patrol_changes_neither_fingerprint_and_the_card_stays(self):
        fp, cfp = self.fps(self.views)
        self.assertEqual(self.fps(self.patrolled()), (fp, cfp))
        cur = {'version': '9.9', 'date': '2099-01-01', 'fingerprint': fp, 'cards_fingerprint': cfp,
               'files': ['C01', 'cards/bitcoin']}
        p_fp, p_cfp = self.fps(self.patrolled())
        self.assertIn('cards/bitcoin', B.matching_shots(cur, p_fp, p_cfp)['files'])

    def test_a_new_stage_changes_the_card_fingerprint(self):
        fp, cfp = self.fps(self.views)
        vs = copy.deepcopy(self.views)
        v = next(v for v in vs if v['id'] == 'bitcoin')
        v['stage'] = (v['stage'] + 1) % 6
        self.assertNotEqual(B.card_fingerprint(vs), cfp)

    def test_top_membership_is_left_out_of_the_stable_fingerprint(self):
        """A patrol can move a coin out of the top: the full chart fingerprint notices, the stable one (what archive.py
        --check fails on) does not; a stage change moves both."""
        months = B.milestone_months(self.views, self.checked)
        full, stable = B.shot_fingerprint(self.views, months), B.shot_fingerprint(self.views, months, with_top=False)
        vs = copy.deepcopy(self.views)
        out = next(v for v in vs if v['rank'] is not None)
        out['rank'] = None
        self.assertNotEqual(B.shot_fingerprint(vs, months), full)
        self.assertEqual(B.shot_fingerprint(vs, months, with_top=False), stable)
        vs = copy.deepcopy(self.views)
        v = next(v for v in vs if v['stage'] >= 2 and v['nist'])
        v['stage'] = 5 if v['stage'] != 5 else 4
        self.assertNotEqual(B.shot_fingerprint(vs, B.milestone_months(vs, self.checked), with_top=False), stable)

    def test_cards_and_charts_match_separately(self):
        cur = {'version': '9.9', 'date': '2099-01-01', 'fingerprint': 'a', 'cards_fingerprint': 'b', 'files': ['C01', 'cards/bitcoin']}
        self.assertEqual(B.matching_shots(cur, 'x', 'b')['files'], ['cards/bitcoin'])
        self.assertEqual(B.matching_shots(cur, 'a', 'x')['files'], ['C01'])
        self.assertIsNone(B.matching_shots(cur, 'x', 'y'))
        old = {k: v for k, v in cur.items() if k != 'cards_fingerprint'}  # archives before 0.7.4 have no card fingerprint
        self.assertEqual(B.matching_shots(old, 'a', 'b')['files'], ['C01'])

    def test_a_top_move_drops_only_c01(self):
        cur = {'version': '9.9', 'date': '2099-01-01', 'fingerprint': 'a', 'stable_fingerprint': 's', 'cards_fingerprint': 'b',
               'files': ['C01', 'C02', 'C06', 'cards/bitcoin']}
        self.assertEqual(B.matching_shots(cur, 'x', 'b', 's')['files'], ['C02', 'C06', 'cards/bitcoin'])
        self.assertEqual(B.matching_shots(cur, 'x', 'b', 'y')['files'], ['cards/bitcoin'])
        self.assertEqual(B.matching_shots(cur, 'a', 'b', 'y')['files'], ['C01', 'C02', 'C06', 'cards/bitcoin'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
