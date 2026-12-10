#!/usr/bin/env python3
"""scripts/attention.py --merge <Grok reply>, on a small fixture in a temporary folder (no network, the repo data is not touched):
only complete UTC days are merged, the same day's ai_only comes off all and ai_only_en off en, a day already present is replaced
(and listed when it moves by more than 1%), the cleaning count in summary.json grows only for new days, and Chinese text gets
full-width punctuation.

  python3 -B tests/test_attention_merge.py
"""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import attention as AT  # noqa: E402

START = '2026-11-02'  # a Monday


def day(i):
    import datetime as dt
    return (dt.date.fromisoformat(START) + dt.timedelta(days=i)).isoformat()


def rows(vals, first):
    import datetime as dt
    return [{'date': (dt.date.fromisoformat(first) + dt.timedelta(days=i)).isoformat(), 'count': v} for i, v in enumerate(vals)]


class Merge(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.saved = (AT.DIR, AT.DAILY, AT.WEEKLY, AT.FLAGS, AT.SUMMARY)
        AT.DIR, AT.DAILY, AT.WEEKLY, AT.FLAGS, AT.SUMMARY = (self.tmp, self.tmp / 'x_daily.json', self.tmp / 'x_weekly.json',
                                                           self.tmp / 'flags.json', self.tmp / 'summary.json')
        days = [{'date': day(i), 'all': 1000, 'en': 700, 'zh': 100, 'other': 200} for i in range(7)]  # one complete week
        AT.DAILY.write_text(json.dumps({'start': START, 'end': day(6), 'days': days}), encoding='utf-8')
        AT.SUMMARY.write_text(json.dumps({'cleaning': {'ai_only_removed': 10,
                                                       'en': 'Removed 10 posts that matched only the query\'s AI clause.',
                                                       'zh': '已剔除只因查询里 AI 那一句命中、全文没有任何量子词的 10 条;'}}), encoding='utf-8')

    def tearDown(self):
        AT.DIR, AT.DAILY, AT.WEEKLY, AT.FLAGS, AT.SUMMARY = self.saved

    def reply(self, **extra):
        # day 6 is replaced (1000 -> 1200 after cleaning), days 7-9 are new; day 8 is partial, day 9 is the run's own day
        first = day(6)
        r = {'run_at': day(9) + 'T08:00:00Z', 'all': rows([1250, 1100, 900, 500], first), 'en': rows([800, 700, 600, 300], first),
             'zh': rows([100, 100, 100, 50], first), 'ai_only': rows([50, 10, 0, 5], first), 'ai_only_en': rows([40, 8, 0, 4], first)}
        r['all'][2]['partial'] = True
        r.update(extra)
        p = self.tmp / 'grok.json'
        p.write_text(json.dumps(r), encoding='utf-8')
        return p

    def run_merge(self, p, **kw):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            AT.merge_grok(p, **kw)
        return buf.getvalue()

    def test_only_complete_days_with_ai_only_subtracted(self):
        out = self.run_merge(self.reply())
        days = {x['date']: x for x in json.loads(AT.DAILY.read_text(encoding='utf-8'))['days']}
        self.assertEqual(days[day(7)], {'date': day(7), 'all': 1090, 'en': 692, 'zh': 100, 'other': 298})
        self.assertEqual(days[day(6)]['all'], 1200)  # replaced: 1250 - 50
        self.assertEqual(days[day(6)]['en'], 760)
        self.assertNotIn(day(8), days)  # marked partial
        self.assertNotIn(day(9), days)  # the day of the run
        self.assertEqual(json.loads(AT.DAILY.read_text(encoding='utf-8'))['end'], day(7))
        self.assertIn(f'{day(6)}: now 1,000, reply gives 1,200 (+20.0%)', out)
        self.assertIn('left out ' + day(8), out)

    def test_dry_run_writes_nothing(self):
        before = AT.DAILY.read_text(encoding='utf-8')
        self.run_merge(self.reply(), dry=True)
        self.assertEqual(AT.DAILY.read_text(encoding='utf-8'), before)

    def test_cleaning_count_grows_for_new_days_only_and_zh_is_full_width(self):
        self.run_merge(self.reply())
        c = json.loads(AT.SUMMARY.read_text(encoding='utf-8'))['cleaning']
        self.assertEqual(c['ai_only_removed'], 20)  # day 7's 10; day 6 was already counted
        self.assertIn('Removed 20 posts that matched only', c['en'])
        self.assertIn('的 20 条；', c['zh'])

    def test_weekly_table_is_rebuilt_from_the_merged_days(self):
        self.run_merge(self.reply())
        weeks = AT.weekly(json.loads(AT.DAILY.read_text(encoding='utf-8'))['days'], flags={})
        self.assertEqual([(w['week'], w['complete']) for w in weeks], [(START, True), (day(7), False)])
        self.assertEqual(weeks[0]['all'], 6 * 1000 + 1200)

    def test_a_gap_is_refused(self):
        r = json.loads(self.reply().read_text(encoding='utf-8'))
        for k in ('all', 'en', 'zh', 'ai_only', 'ai_only_en'):
            r[k] = rows([5, 5], day(9))
        r['run_at'] = day(12) + 'T00:00:00Z'
        p = self.tmp / 'gap.json'
        p.write_text(json.dumps(r), encoding='utf-8')
        with self.assertRaises(SystemExit):
            self.run_merge(p)

    def test_zh_punct(self):
        self.assertEqual(AT.fix_zh('共 1,500 条, 见(附录): 12:30;'), '共 1,500 条， 见（附录）： 12:30；')



class Last7Base(unittest.TestCase):
    """0.7.8 第 12 条 (专页 12-10): the multiple's base is the 52 complete weeks before the 7 days begin, never a week that
    shares a day with them; on the repo's own data and on a run of days that ends mid-week."""

    def check(self, days):
        weeks = AT.weekly(days, AT.load_flags())
        l = AT.last7(days, weeks)
        self.assertLess(l['base_to'], l['from'], 'the base ends before the 7 days begin')
        base = [w for w in weeks if AT.normal(w) and l['base_from'] <= w['week'] and AT.week_end(w['week']) <= l['base_to']]
        self.assertEqual(len(base), 52)
        self.assertEqual(l['avg52'], round(sum(w['all'] for w in base) / 52))
        return l

    def test_repo_data(self):
        days = AT.load_daily()['days']
        l = self.check(days)
        self.assertEqual(l['to'], days[-1]['date'], 'the 7 days end on the last day in the data')

    def test_mid_week(self):
        days = AT.load_daily()['days']
        for cut in range(1, 8):
            self.check(days[:-cut])

if __name__ == '__main__':
    unittest.main()
