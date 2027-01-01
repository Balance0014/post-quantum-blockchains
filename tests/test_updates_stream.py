#!/usr/bin/env python3
"""0.7.31 (P216, P208): Updates is one stream of what happened and what the projects say on X. Every dated row of the last 90 days and of the
month they begin in is in it once, each post stands beside the newest step we verified of that chain, a post changes nothing that is counted, and the news card on the
home page is the newest rows of the same stream. Expectations are worked out from the data; no count is written here."""
import calendar
import json
import re
import sys
import unittest
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'tests')]
import built  # noqa: E402
import build_site as B  # noqa: E402


def months_due(upto, dated):
    """The months that must have a page: every one since September 2026. The month that is running has none until something happened in it
    (1 January 2027: the first day of the year had no entry yet, and the day's data could not go out)."""
    out, y, m = [], 2026, 9
    while f'{y}-{m:02d}' <= upto[:7]:
        out.append(f'{y}-{m:02d}')
        y, m = (y, m + 1) if m < 12 else (y + 1, 1)
    return out if any(d.startswith(out[-1]) for d in dated) else out[:-1]


class Stream(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        *_, checked, cls.views = B.site_views()
        # 0.7.42: the day the page itself goes up to; the network check alone is a day behind when posts of today are in
        cls.upto = B.stream_upto(cls.views, checked, json.loads((ROOT / 'data/release.json').read_text(encoding='utf-8'))['published_on'])
        cls.lo = (date.fromisoformat(cls.upto) - timedelta(days=B.STREAM_DAYS)).isoformat()[:7]
        cls.rows = {l: B.stream(cls.views, cls.upto, l) for l in ('en', 'zh')}

    def test_every_dated_row_and_every_post_of_the_window_is_in_once(self):
        inside = lambda d: re.fullmatch(r'\d{4}-\d\d(-\d\d)?', d or '') and self.lo <= d <= self.upto
        want = sorted((v['id'], t['date']) for v in self.views for t in v['timeline'] if inside(t.get('date')))
        for lang, rows in self.rows.items():
            got = sorted((i, e['d']) for e in rows if not e.get('x') for i in (e.get('ids') or [e['id']]))
            self.assertEqual(got, want, lang)
            posts = sorted(t['url'] for v in self.views for t in v['x_talk'] if inside(t['date']))
            self.assertEqual(sorted(e['url'] for e in rows if e.get('x')), posts, lang)
            self.assertEqual(len({e['k'] for e in rows}), len(rows), 'every entry has an address of its own')
            self.assertEqual([e['d'] for e in rows], sorted((e['d'] for e in rows), reverse=True), 'newest first')
        self.assertEqual([e['k'] for e in self.rows['en']], [e['k'] for e in self.rows['zh']], 'both languages show the same entries in the same order')

    def test_the_first_day_of_a_month(self):
        had = ['2026-09-02', '2026-10-05', '2026-11-30', '2026-12-31']
        self.assertEqual(months_due('2027-01-01', had), ['2026-09', '2026-10', '2026-11', '2026-12'])
        self.assertEqual(months_due('2027-01-01', had + ['2027-01-01'])[-1], '2027-01')  # an entry, and the page is due
        self.assertEqual(months_due('2027-02-01', ['2026-09-02', '2027-02-01'])[-3:], ['2026-12', '2027-01', '2027-02'])  # a month that is over keeps its page

    def test_a_month_page_holds_its_whole_month(self):
        """0.7.41: "Every post-quantum update recorded in September 2026" stood over 2 entries of 36: the 90 days cut the month. Every built month
        page is counted against data/chains.json itself, and no published month goes: its address was given to search engines."""
        doc = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        at, listed = built.site(), {v['id'] for v in self.views}
        for pre in ('', 'zh/'):
            pages = {p.parent.name: p.read_text(encoding='utf-8') for p in (at / f'{pre}changes').glob('*/index.html') if re.fullmatch(r'\d{4}-\d\d', p.parent.name)}
            dated = [t['date'] for c in doc if c['id'] in listed for k in ('milestones', 'x_talk') for t in c.get(k) or []
                     if t.get('date') and t['date'] <= self.upto and (k == 'x_talk' or t.get('verified', True) and t.get('pq') != 'none')]
            months = months_due(self.upto, dated)
            self.assertEqual(sorted(pages), months, f'{pre}changes/: a page for every month since September 2026')
            for month, h in pages.items():
                rows = [t for c in doc if c['id'] in listed for t in c.get('milestones') or [] if re.fullmatch(month + r'(-\d\d)?', t.get('date') or '') and t['date'] <= self.upto and t.get('verified', True) and t.get('pq') != 'none']
                posts = [t for c in doc if c['id'] in listed for t in c.get('x_talk') or [] if t['date'].startswith(month) and t['date'] <= self.upto]
                cards = re.findall(r'<li class="upd (upd-[xp])[^"]*".*?</li>', h, re.S)
                one = [re.search(r'data-l="(\d+)"', x[0]) for x in re.finditer(r'<li class="upd upd-p[^"]*".*?</li>', h, re.S)]
                self.assertEqual((sum(int(x[1]) if x else 1 for x in one), cards.count('upd-x')), (len(rows), len(posts)), f'{pre}changes/{month}/: steps, posts')
                self.assertRegex(re.search(r'<p data-desc>(.*?)</p>', h, re.S)[1], rf'\b{len(cards)}\b' if not pre else rf'{len(cards)}\s?条', 'the count in its first line')

    def test_a_month_page_shares_its_own_month(self):
        """0.7.41: the ready-made text of October's page told of 24 December."""
        for pre in ('', 'zh/'):
            for p in (built.site() / f'{pre}changes').glob('*/index.html'):
                if re.fullmatch(r'\d{4}-\d\d', p.parent.name):
                    y, m = p.parent.name.split('-')
                    t = re.sub(r'<[^>]+>', '', re.search(r'<pre class="mono">(.*?)</pre>', p.read_text(encoding='utf-8'), re.S)[1])
                    name = f'{y} 年 {int(m)} 月' if pre else f'{calendar.month_name[int(m)]} {y}'
                    self.assertIn(name, t)
                    said = {int(x) for x in re.findall(r'(\d+) 月', t)} if pre else {i for i, n in enumerate(calendar.month_name) if i and re.search(rf'\b{n}\b', t)}
                    self.assertEqual(said, {int(m)}, t)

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
