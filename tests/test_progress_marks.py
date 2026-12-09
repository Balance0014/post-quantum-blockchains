"""Milestones marked progress: false are treated the same in all four places (欠账总表 §6.6, 12-09): left out of every
count (the chain's progress, the milestone chart, the home page) and shown in every list (chain timeline, latest
milestones, latest-milestone column) with the one tag "Not counted as progress" / 「不计入进展」."""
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

    def test_every_list_shows_the_one_tag(self):
        js = (ROOT / 'scripts' / 'site' / 'app.js').read_text(encoding='utf-8')
        self.assertIn('np_tag: "Not counted as progress"', js)
        self.assertIn('np_tag: "不计入进展"', js)
        # the home page's three latest leave them out; every other place that reads .np shows the tag
        self.assertIn("recent3=[e for e in recent if not e['np']]", (ROOT / 'scripts' / 'build_site.py').read_text(encoding='utf-8'))
        for name, pat in (('chain timeline', r'm\.np \? `<span class="nptag">'), ('latest milestones', r'e\.np \? `<span class="nptag">'),
                          ('latest-milestone column', r'l\.np \? `<span class="nptag">')):
            self.assertRegex(js, pat, name)
        self.assertNotRegex(js, r'不影响阶段"|No effect on the stage"')


if __name__ == '__main__':
    unittest.main(verbosity=2)
