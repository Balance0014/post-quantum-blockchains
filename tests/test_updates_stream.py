#!/usr/bin/env python3
"""0.7.31 (P216, P208): Updates is one stream of what happened and what the projects say on X. Every dated row of the last 90 days is in it
once, each post stands beside the newest step we verified of that chain, a post changes nothing that is counted, and the news card on the
home page is the newest rows of the same stream. Expectations are worked out from the data; no count is written here."""
import re
import sys
import unittest
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402


class Stream(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        *_, cls.upto, cls.views = B.site_views()
        cls.lo = (date.fromisoformat(cls.upto) - timedelta(days=B.STREAM_DAYS)).isoformat()
        cls.rows = {l: B.stream(cls.views, cls.upto, l) for l in ('en', 'zh')}

    def test_every_dated_row_and_every_post_of_the_window_is_in_once(self):
        inside = lambda d: len(d or '') == 10 and self.lo < d <= self.upto
        want = sorted((v['id'], t['date']) for v in self.views for t in v['timeline'] if inside(t.get('date')))
        for lang, rows in self.rows.items():
            got = sorted((i, e['d']) for e in rows if not e.get('x') for i in (e.get('ids') or [e['id']]))
            self.assertEqual(got, want, lang)
            posts = sorted(t['url'] for v in self.views for t in v['x_talk'] if inside(t['date']))
            self.assertEqual(sorted(e['url'] for e in rows if e.get('x')), posts, lang)
            self.assertEqual(len({e['k'] for e in rows}), len(rows), 'every entry has an address of its own')
            self.assertEqual([e['d'] for e in rows], sorted((e['d'] for e in rows), reverse=True), 'newest first')
        self.assertEqual([e['k'] for e in self.rows['en']], [e['k'] for e in self.rows['zh']], 'both languages show the same entries in the same order')

    def test_the_posts_stand_in_the_same_order_on_both_pages(self):
        urls = [e['url'] for e in self.rows['en'] if e.get('x')]
        self.assertEqual(urls, [t['url'] for t in B.x_history(self.views)][:len(urls)])

    def test_posts_do_not_push_progress_out_of_a_day(self):
        # while a day still has both kinds to show, they take turns
        rows = self.rows['en']
        for d in {e['d'] for e in rows}:
            kinds = [bool(e.get('x')) for e in rows if e['d'] == d]
            both = 2 * min(kinds.count(True), kinds.count(False))
            self.assertTrue(all(a != b for a, b in zip(kinds[:both], kinds[1:both])), d)

    def test_what_we_verified_is_a_step_before_a_plan(self):
        row = lambda d, t, **k: {'date': d, 'type': t, 'en': f'{t} {d}', 'zh': None, **k}
        v = {'timeline': [row('2026-12-20', 'research'), row('2026-11-02', 'testnet', news={'en': 'On a testnet', 'zh': '上了测试网'}), row('2026-12-22', 'code', checked=True), row('2026-10-01', 'mainnet')]}
        self.assertEqual(B.checked_step(v), {'d': '2026-11-02', 't': {'en': 'On a testnet', 'zh': '上了测试网'}})
        self.assertEqual(B.checked_step({'timeline': [row('2026-12-20', 'research'), row('2026-01-20', 'research')]})['d'], '2026-12-20')
        self.assertIsNone(B.checked_step({'timeline': [row('', 'mainnet')]}))

    def test_each_post_carries_its_chains_step_and_stage(self):
        stage = {v['id']: v['stage'] for v in self.views}
        for lang, rows in self.rows.items():
            steps = B.stream_chains(self.views, rows, lang)
            for e in rows:
                for i in e.get('ids') or [e['id']]:
                    self.assertEqual(steps[i]['s'], stage[i])
                if e.get('x'):
                    v = next(v for v in self.views if v['id'] == e['id'])
                    s = B.checked_step(v)
                    self.assertEqual((steps[e['id']].get('d'), steps[e['id']].get('t')), (s['d'], s['t'][lang]) if s else (None, None), e['id'])

    def test_a_post_changes_nothing_that_is_counted(self):
        bare = [{**v, 'x_talk': []} for v in self.views]
        self.assertEqual(B.milestone_months(bare, self.upto), B.milestone_months(self.views, self.upto))
        self.assertEqual(sorted(e['k'] for e in B.stream(bare, self.upto, 'en')), sorted(e['k'] for e in self.rows['en'] if not e.get('x')))

    def test_the_home_card_is_the_top_of_the_stream(self):
        for rows in self.rows.values():
            top = B.one_per_chain(rows, B.NEWS_N)
            self.assertEqual(len(top), B.NEWS_N)
            self.assertEqual(len({e['id'] for e in top}), len(top), 'one entry per chain')
            keys = [e['k'] for e in rows]
            at = [keys.index(e['k']) for e in top]
            self.assertEqual(at, sorted(at), 'in the order of the stream')
            for i, e in enumerate(rows[:at[-1]]):
                self.assertTrue(i in at or not e.get('id') or any(rows[j]['id'] == e['id'] for j in at if j < i), f'{e["k"]} is newer and was left out')
        self.assertRegex((ROOT / 'scripts/build_site.py').read_text(encoding='utf-8'), re.escape("one_per_chain(streams[lang], NEWS_N)"))


if __name__ == '__main__':
    unittest.main(verbosity=2)
