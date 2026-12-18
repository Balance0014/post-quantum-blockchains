"""Milestones marked progress: false (third-party contracts, unmerged prototypes, ordinary releases) are counted nowhere
and shown everywhere with the one tag. tests/test_progress_marks.py locks the code paths and the tag; this recounts from
the raw data/chains.json, without build_site's helpers, and compares with what the site's four places use (the chain
timeline, the latest milestones list, the home chart and the home numbers), so a new filter that treats them differently
in one place fails here with the numbers side by side.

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


if __name__ == '__main__':
    unittest.main(verbosity=2)
