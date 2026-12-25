#!/usr/bin/env python3
"""What a project said beside what we found (data/said.json, scripts/said.py, 0.7.37): the pairs go out of date when the record of their
chain moves, and then the check has to stop them and the page has to leave them out. Every case here breaks a copy of the data on purpose.

Run: python3 -B tests/test_said_pairs.py"""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import listing as LST  # noqa: E402
import said as S  # noqa: E402

DOC = S.load()
CH = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
CID = next(iter(DOC['chains']))
DAY = DOC['chains'][CID]['checked']


def broken(change):
    """The errors, and the chains the page offers, after `change(entry in said.json, entry in chains.json)` on copies."""
    d, ch = copy.deepcopy(DOC), copy.deepcopy(CH)
    change(d['chains'][CID], next(c for c in ch if c['id'] == CID))
    return [e for e in S.errors(d, ch) if e.startswith(CID)], set(S.page(d, ch, {c['id'] for c in ch}, 'zh', DAY))


class Pairs(unittest.TestCase):
    def stopped(self, change, word):
        bad, shown = broken(change)
        self.assertTrue(bad and word in bad[0], (word, bad))
        self.assertNotIn(CID, shown, 'the page still offers pairs that are out of date')

    def test_the_data_as_it_is(self):
        self.assertEqual(S.errors(DOC, CH), [])
        self.assertIn(CID, S.page(DOC, CH, {c['id'] for c in CH}, 'en', DAY))

    def test_a_newer_step(self):
        def later(r, c):
            c['latest_step']['date'] = '2099-01-09'
            c['milestones'].append(dict(c['milestones'][-1], date='2099-01-09'))
        self.stopped(later, 'the newest step')

    def test_a_step_added_on_a_day_already_read(self):
        self.stopped(lambda r, c: c['milestones'].append(copy.deepcopy(c['milestones'][-1])), 'steps')

    def test_read_before_the_newest_step(self):
        self.stopped(lambda r, c: r.update(checked='2020-01-01'), 'read on 2020-01-01')

    def test_a_new_stage(self):
        self.stopped(lambda r, c: c.update(stage=(c['stage'] + 1) % 6), 'the stage was')

    def test_a_chain_that_is_not_listed(self):
        bad, _ = broken(lambda r, c: c.update(listing=next(w['listing'] for w in CH if LST.is_watch(w))))
        self.assertTrue(any('not listed' in b for b in bad), bad)

    def test_words_sources_and_verdicts(self):
        def first(side, **kw):
            return lambda r, c: r['rows'][0][side].update(kw)
        for change, word in ((first('said', url='https://example.org/'), '.said'), (lambda r, c: (r['rows'][0]['found'].pop('read', None), r['rows'][0]['found'].update(url='https://example.org/')), 'not a source'),
                             (first('found', zh='长' * 60 + '。'), 'characters'), (first('said', en='Half a sentence'), 'a whole sentence'), (first('found', k='false'), '.found.k'),
                             (first('found', k='ok', zh='测试网能用了；主网还没有。'), 'never ok'), (first('found', k='ok', en='It is on the testnet.'), 'never ok'), (lambda r, c: r.update(rows=r['rows'][:1]), 'pairs')):
            bad, _ = broken(change)
            self.assertTrue(any(word in b for b in bad), (word, bad))

    def test_green_beside_a_testnet_that_was_followed_by_mainnet(self):
        self.assertFalse(S.held_back('zh', {'zh': '年底上测试网，明年上主网。'}, {'zh': '都提前了：测试网 11 月 24 日，主网 12 月 9 日。'}))
        self.assertTrue(S.held_back('zh', {'zh': '抗量子签名已放进协议。'}, {'zh': '代码在里面；主网上的开关还关着。'}))

    def test_two_steps_on_one_day(self):
        """0.7.41 (Sei, Akash): the first step on record is found by day alone, and of two steps on one day the later one is drawn,
        once. A step may have no kind, which must not be compared with a word."""
        rows = [{'k': 'done', 'lv': [1], 'date': '2026-07-27', 't': None}, {'k': 'done', 'lv': [2], 'date': '2026-07-27', 't': 'code'}]
        for steps in (rows, [dict(rows[0], t='proposal'), dict(rows[1], t=None)]):
            for stage in (1, 2):
                m = S.time_of({'stage': stage, 'steps': steps}, {}, 'en', DAY)['m']
                self.assertEqual([(d, lv) for _, d, lv in m], [('2026-07-27', 2)])

    def test_a_plan_leaves_after_its_last_day(self):
        n = 0
        for c in CH:
            for p in (DOC['chains'].get(c['id']) or {}).get('rows', []):
                if p['found']['k'] == 'plan':
                    n += 1
                    self.assertNotIn(p, S.rows_of(DOC, c, '2099-01-01'))
        self.assertGreater(n, 10)


if __name__ == '__main__':
    unittest.main()
