"""Milestones marked progress: false (third-party contracts, unmerged prototypes, ordinary releases) are counted nowhere
and shown everywhere with the one tag. This recounts from
the raw data/chains.json, without build_site's helpers, and compares with what the site's four places use (the chain
timeline, the latest milestones list, the home chart and the home numbers), so a new filter that treats them differently
in one place fails here with the numbers side by side.

It also locks what the code paths do with such a row (欠账总表 §6.6, 12-09; until 25 December in test_progress_marks.py): left out of
every count, and shown in every list as the same grey row (0.7.14: the per-row tag "Not counted as progress" is gone, since it sat on
most rows; the rule is in the latest-milestone column's definition).

  python3 -B tests/test_progress_counts.py"""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import listing as LST  # noqa: E402

MONTH = re.compile(r'^\d{4}-\d{2}(-\d{2})?$')


class SameEverywhere(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # the chains the site counts: a chain pending listing is in no count (scripts/listing.py)
        cls.raw = LST.listed(json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains'])
        cls.data, _, _, cls.checked, cls.views = B.site_views()
        cls.shown = {c['id']: [m for m in c['milestones'] if m.get('verified', True)] for c in cls.raw}

    def test_there_are_uncounted_rows(self):
        self.assertTrue(any(m.get('progress') is False for ms in self.shown.values() for m in ms))

    def test_chain_timeline_shows_every_row_and_marks_the_uncounted(self):
        for v in self.views:
            marked = sum(1 for t in v['timeline'] if t.get('np'))
            expect = sum(1 for m in self.shown[v['id']] if m.get('progress') is False)
            self.assertEqual(marked, expect, f"{v['id']}: timeline marks {marked} rows, data has {expect} with progress: false")

    def test_an_uncounted_row_is_never_said_to_leave_the_stage_alone(self):
        """A roadmap is not counted as a milestone, yet it is what puts a chain at stage 1: on 25 December, 17 chains said "now at
        stage 1" above a timeline whose only key read "does not count as progress" (and, on hover, "no effect on the stage")."""
        only = [v['id'] for v in self.views if v['stage'] >= 1 and (t := [x for x in v['timeline'] if not x.get('checked')]) and all(x.get('np') for x in t)]
        self.assertTrue(only, 'no chain is at a stage on uncounted rows alone: this test has nothing to look at')
        js = (ROOT / 'scripts' / 'site' / 'app.js').read_text(encoding='utf-8')
        said = re.findall(r'(?:^    |[ {])np(?:_tag)?: "([^"]+)"', js, re.M)
        self.assertEqual(len(said), 4, 'the key and the definition, in both languages (the tag on each row left in 0.7.61)')
        for t in said:
            self.assertNotRegex(t, r'(?i)as progress|no effect on the stage|不计入进展|不影响阶段', f'{len(only)} chains stand at their stage on such rows: {only[:3]}')

    def test_home_chart_counts_only_counted_rows(self):
        expect = sum(1 for ms in self.shown.values() for m in ms
                     if m['type'] in B.CHART_TYPES and MONTH.match(m.get('date') or '') and not m.get('checked') and m.get('progress', True))
        self.assertEqual(len(B.milestone_events(self.views)), expect)

    def test_home_numbers_count_only_counted_rows(self):
        for c in self.raw:
            ev = [m for m in self.shown[c['id']] if not m.get('checked') and m.get('progress', True) and B.DATED.match(m.get('date') or '')]
            p = B.progress(c, self.checked)
            self.assertEqual(p['latest'] is None, not ev, c['id'])
            if ev:
                self.assertEqual(p['latest']['date'], max((m['date'] for m in ev), key=B.day_of), c['id'])
            self.assertNotIn(p['latest'] and p['latest']['en'], [m['name'] for m in self.shown[c['id']] if m.get('progress') is False], c['id'])

    def test_latest_milestones_list_keeps_the_uncounted_rows_marked(self):
        recent = B.recent_events(self.views, self.checked)
        self.assertTrue(recent)
        by = {(v['id'], t['date'], t['en']): t.get('np') for v in self.views for t in v['timeline']}
        rows = {v['id']: v['timeline'] for v in self.views}
        for e in recent:
            if e.get('ids'):  # one row for several chains (tests/test_recent_group.py): each of them has its own uncounted row behind it
                self.assertTrue(e['np'], e['en'])
                for i in e['ids']:
                    own = [t for t in rows[i] if t['date'] == e['date'] and t.get('url') == e.get('url') and t.get('grp')]
                    self.assertEqual([t.get('np') for t in own], [True], i)
                continue
            self.assertEqual(e['np'], by[(e['id'], e['date'], e['en'])])


    def test_counts_leave_them_out(self):
        # one chain with a not-counted row: mark every row of it not counted, and no count may move
        v = next(v for v in self.views if any(t.get('np') for t in v['timeline']))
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
        # 0.7.61: "not counted as a milestone" is our own bookkeeping: the row says what it is ("Proposal · Draft") and is grey; what grey means stands at the column's head
        self.assertNotRegex(js, r'np_tag|ot counted as a milestone|（不算里程碑）')
        for name, pat in (('chain timeline', r'm\.np \? " np"'), ('latest-milestone column', r'l\.np \? " np"')):
            self.assertRegex(js, pat, name)
        # 0.7.31 (P216): Updates lists everything that happened, on /changes/ and in the home page's news card; the rule stands once, under the stream
        self.assertIn('plans, drafts and outside contributors’ code: the project’s own roadmap can support stage 1 at most, the rest do not change a chain’s stage', js)
        self.assertIn('计划、草案和外部贡献者的代码：项目自己发布的路线图最多支撑阶段 1，其余不改变阶段', js)
        self.assertNotIn('<span class="nptag">', js, 'a per-row tag on most rows says nothing; the column header holds the rule')
        self.assertIn('Grey rows are plans, research and drafts not merged yet, and are left out of that number', js)
        self.assertIn('灰色的行是计划、研究和还没合并的草案，不在这个条数里', js)
        self.assertNotRegex(js, r'不影响阶段"|No effect on the stage"')


if __name__ == '__main__':
    unittest.main(verbosity=2)
