#!/usr/bin/env python3
"""What the share images and texts say about days, counts and steps (0.7.39).

A stage change was dated by the day this site changed its record, so the maker said Injective moved on 24 December where /changes/ says 23;
one of our own mistakes, corrected, was offered as news ("stage 2 to 5"); "moved a step forward" had two windows and two numbers; the
timeline's text gave bare dates without saying what is due on them; the pictures had step names of their own. Each of these is held here to
the data it comes from.

  python3 -B tests/test_share_dates.py
"""
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import said as SA  # noqa: E402
import share as S  # noqa: E402
import steps as STEPS  # noqa: E402

SAY = (ROOT / 'scripts/site/say.js').read_text(encoding='utf-8')
APP = (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']


def say(lang, facts, expr='PQSay.of(f)'):
    """The words PQSay writes for each record, in Node."""
    with tempfile.TemporaryDirectory() as t:
        Path(t, 'f.json').write_text(json.dumps(facts, ensure_ascii=False), encoding='utf-8')
        Path(t, 's.js').write_text(f'const lang = {json.dumps(lang)};\n{SAY}\nconst fs = require("fs");\nprocess.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(process.argv[2], "utf8")).map((f) => {expr})));', encoding='utf-8')
        run = subprocess.run(['node', str(Path(t, 's.js')), str(Path(t, 'f.json'))], capture_output=True, text=True)
        if run.returncode:
            raise RuntimeError(run.stderr)
        return json.loads(run.stdout)


def day(lang, d):
    y, m, n = map(int, d.split('-'))
    return f'{m} 月 {n} 日' if lang == 'zh' else f'{n} {MONTHS[m - 1]}'


class ShareDates(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        got = B.site_views()
        cls.views, cls.asof = got[4], B.data_as_of(got[4], got[3])
        cls.recs = STEPS.load()['chains']
        cls.flash = S.flash_items(cls.views, cls.asof, [])
        cls.by = {v['id']: v for v in cls.views}

    def rows(self):
        for v in self.views:
            for h in v.get('history') or []:
                if h.get('from') is not None and h['to'] != h['from']:
                    yield v, h

    def test_a_change_is_dated_by_the_day_it_happened(self):
        seen = 0
        for v, h in self.rows():
            days = [t['date'] for t in v.get('timeline') or [] if t.get('date') and t.get('url') == h.get('url') and len(t['date']) == 10 and t['date'] <= h['date']]
            with self.subTest(chain=v['id'], rated=h['date']):
                self.assertIn(S.event_day(v, h), days or [h['date']])
                seen += S.event_day(v, h) != h['date']
        self.assertGreater(seen, 5, 'the data still holds changes rated later than they happened')
        got = {(f['id'], f['to']): f['date'] for f in self.flash}
        for key, d in {('solana', 3): '2026-12-17', ('injective', 1): '2026-12-23'}.items():  # the two the tester found, while they are in the window
            self.assertIn(got.get(key, d), (d,), key)

    def test_our_own_corrected_mistake_is_never_news(self):
        own = [(v['id'], h['date']) for v, h in self.rows() if S.own_correction(v, h)]
        self.assertIn(('quantaureum', '2026-12-17'), own)
        for cid, d in own:
            self.assertNotIn(f'{cid}-{d}', [f['slug'] for f in self.flash])
        for v, h in self.rows():  # a chain that really moved is not taken for one: the source of the change is an event with a day
            if S.event_row(v, h):
                self.assertFalse(S.own_correction(v, h), v['id'])

    def test_one_count_of_the_chains_that_moved_in_30_days(self):
        n = sum(S.up30(v, self.asof) for v in self.views)
        fresh = [f for f in self.flash if not f.get('old') and f['to'] > f['from']]
        self.assertEqual(len(fresh), n, 'the news list offers exactly the chains the figure counts')
        self.assertEqual(sum(bool(S.card_of(v, 'en', self.asof)['up30']) for v in self.views), n, "the maker's big number")
        for lang, want in (('en', 'last 30 days'), ('zh', '近 30 天')):
            post = say(lang, [{'t': 'ch', 'n': n, 'ids': []}])[0]['post']
            self.assertRegex(post, rf'\b{n}\b' if lang == 'en' else f'{n} 条')
            self.assertIn(want, post)
        self.assertRegex(APP, r'st\.n === "up30"\) \{ const cs = cap\(\(c\) => c\.card\.up30\); return \{ t: "ch", n: cs\.length', 'the maker and /changes/ use the same words')

    def test_a_change_says_what_happened_or_that_we_only_found_it_then(self):
        for lang in ('en', 'zh'):
            facts = [S.news_facts(f, self.by[f['id']], lang) for f in self.flash]
            for f, o in zip(self.flash, say(lang, facts)):
                sub = ' '.join([o['sub']] if isinstance(o['sub'], str) else o['sub'])
                with self.subTest(lang=lang, item=f['slug']):
                    self.assertIn(day(lang, f['date']), sub)
                    if f.get('nd'):
                        self.assertRegex(sub, r'查到|Found on')
                    else:
                        self.assertIn(day(lang, f['date']), o['post'])
                    if f['to'] < 4:
                        self.assertTrue(f.get('news'), 'the change has a sentence that says what happened')
                        self.assertIn(f['news'][lang][1:].rstrip('.。').lower(), o['post'].lower())

    def test_every_date_ahead_says_what_is_due_on_it(self):
        ids = [v['id'] for v in self.views if any(not t['past'] for t in STEPS.targets_of(self.recs.get(v['id'], {}), self.asof))]
        self.assertGreater(len(ids), 10)
        for lang in ('en', 'zh'):
            tl = {i: SA.time_of(self.by[i], self.recs[i], lang, self.asof) for i in ids}
            facts = [{'t': 'tl', 'cs': [S.mini(self.by[i], lang)], 'd': self.asof, 'tl': {i: tl[i]}} for i in ids if (tl[i].get('g') or {}).get('a') and not tl[i]['g'].get('p')]
            self.assertGreater(len(facts), 10)
            for f, o in zip(facts, say(lang, facts)):
                i = f['cs'][0]['id']
                g = f['tl'][i]['g']
                raw = next(t for t in self.recs[i]['targets'] if t[lang] == g['s'] and STEPS.span(t['date'])[1].isoformat() == g['b'])
                line = next((x for x in o['post'].split('\n') if re.search('目标：|[Tt]argets: ', x)), '')
                with self.subTest(lang=lang, chain=i):
                    first = re.split('[，；]' if lang == 'zh' else '[,;] ', g['s'])[0]
                    self.assertIn(first[1:], line, 'what is due on the date')
                    self.assertRegex(line, r'20\d\d')
                    open_ = raw['set_by'] == 'draft' or '还没定' in (raw.get('by') or {}).get('zh', '')
                    self.assertEqual(bool(re.search('还没定|not decided', line)), open_, line)

    def test_the_three_the_owner_reads_first_keep_every_date_in_one_post(self):
        for lang, words in (('zh', ('比特币', '以太坊', 'Solana')), ('en', ('Bitcoin', 'Ethereum', 'Solana'))):
            ids = ('bitcoin', 'ethereum', 'solana')
            f = {'t': 'tl', 'cs': [S.mini(self.by[i], lang) for i in ids], 'd': self.asof, 'tl': {i: SA.time_of(self.by[i], self.recs[i], lang, self.asof) for i in ids}}
            line = next(x for x in say(lang, [f])[0]['post'].split('\n') if re.search('目标：|[Tt]argets: ', x))
            for w, i in zip(words, ids):
                if (f['tl'][i].get('g') or {}).get('a') and not f['tl'][i]['g'].get('p'):
                    self.assertIn(w, line)

    def test_the_pictures_use_the_sites_own_step_names(self):
        for lang, i in (('en', 0), ('zh', 1)):
            want = [json.loads(m) for m in re.findall(r'stage_names: (\[[^\]]*\])', APP)][i]
            self.assertEqual(say(lang, [0], 'PQSay.STEPS()')[0], want)

    def test_a_contract_that_checks_signatures_is_told_from_a_holder_who_can_use_them(self):
        run = {'code': {'covers': 'contracts_only', 'state': 'running_testnet'}}
        live = {'code': {'covers': 'contracts_only', 'state': 'running_mainnet'}}
        self.assertEqual(STEPS.contract_checks(2, run), 'testnet')
        self.assertEqual(STEPS.contract_checks(2, live, 'For contracts only'), 'mainnet')
        self.assertEqual(STEPS.contract_checks(2, live, 'ML-DSA (live on mainnet for contract accounts; no option for ordinary accounts)'), 'accounts')
        for stage, rec in ((3, run), (1, live), (2, {}), (2, {'code': {'covers': 'nodes_validators', 'state': 'running_mainnet'}}), (2, {'code': {'covers': 'contracts_only', 'state': 'no_record'}})):
            self.assertIsNone(STEPS.contract_checks(stage, rec))
        got = {v['id']: v['cchk'] for v in self.views if v['cchk']}
        self.assertTrue(got, 'the data still holds such a chain')
        for lang, line in (('zh', '还不能用它转账'), ('en', "can't use them")):
            mark = say(lang, [{'t': 'board', 'd': self.asof, 'rows': [S.mini(self.by[i], lang) for i in got]}])[0]['fig']['rows']
            for r in mark:
                with self.subTest(lang=lang, chain=r['id']):
                    self.assertIn(line, r['c'])
                    self.assertEqual('普通账户' in r['c'] or 'accounts' in r['c'], got[r['id']] == 'accounts' or bool(r.get('nc')), 'holders are told no only where it is true of every account')

    def test_only_the_round_under_way_is_said_to_be_under_way(self):
        rows = say('en', [{'t': 'des', 'n': 'X', 'g': 9, 'gs': [[s, s, False] for s in ('on3', 'r3f', 'r3a', 'on2', 'r2', 'on1', 'r1', 'wd')], 'solo': 0, 'ch': 0}])[0]['fig']['rows']
        self.assertEqual([r['n'] for r in rows if re.search('now|still', r['l'])], ['on3'])
        self.assertEqual([r['n'] for r in rows if r['st'] == 'on'], ['on3'])


if __name__ == '__main__':
    unittest.main()
