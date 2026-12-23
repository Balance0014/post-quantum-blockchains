"""Milestones marked progress: false are treated the same in all four places (欠账总表 §6.6, 12-09): left out of every
count (the chain's progress, the milestone chart, the home page) and shown in every list (chain timeline, latest
milestones until 0.7.31, latest-milestone column) as the same grey row (0.7.14: the per-row tag "Not counted as progress" is gone, since
it sat on most rows; the rule is in the latest-milestone column's definition)."""
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402


class ProgressMarks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data, _, _, cls.checked, cls.views = B.site_views()
        cls.np = [(v, t) for v in cls.views for t in v['timeline'] if t.get('np')]

    def test_there_are_rows_to_check(self):
        self.assertTrue(self.np, 'no milestone is marked progress: false; this test checks nothing')

    def test_counts_leave_them_out(self):
        # one chain with a not-counted row: mark every row of it not counted, and no count may move
        v, _ = self.np[0]
        c = next(c for c in self.data['chains'] if c['id'] == v['id'])
        flipped = dict(c, milestones=[dict(m, progress=False) for m in c.get('milestones', [])])
        p = B.progress(flipped, self.checked)
        self.assertEqual((p['n90'], p['latest']), (0, None))
        months = B.milestone_months(self.views, self.checked)
        events = B.milestone_events(self.views)
        only = [dict(x, timeline=[t for t in x['timeline'] if not t.get('np')]) for x in self.views]
        self.assertEqual(B.milestone_months(only, self.checked), months)
        self.assertEqual(B.milestone_events(only), events)
        home = B.recent_events(self.views, self.checked)
        self.assertTrue(all('np' in e for e in home))

    def test_every_list_greys_them_the_same_way(self):
        js = (ROOT / 'scripts' / 'site' / 'app.js').read_text(encoding='utf-8')
        self.assertIn('np_tag: "Not counted as progress"', js)
        self.assertIn('np_tag: "不计入进展"', js)
        for name, pat in (('chain timeline', r'm\.np \? " np"'), ('latest-milestone column', r'l\.np \? " np"')):
            self.assertRegex(js, pat, name)
        # 0.7.31 (P216): Updates lists everything that happened, on /changes/ and in the home page's news card; the rule stands once, under the stream
        self.assertIn('plans, drafts and outside contributors’ code, which do not change a chain’s stage', js)
        self.assertIn('计划、草案和外部贡献者的代码，这些不改变阶段', js)
        self.assertNotIn('<span class="nptag">', js, 'a per-row tag on most rows says nothing; the column header holds the rule')
        self.assertIn('Grey rows are not counted as progress', js)
        self.assertIn('灰色的行不计入进展', js)
        self.assertNotRegex(js, r'不影响阶段"|No effect on the stage"')


if __name__ == '__main__':
    unittest.main(verbosity=2)
