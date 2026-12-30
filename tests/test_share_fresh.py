#!/usr/bin/env python3
"""Share texts lead with the latest news only while it is news (0.7.17).

A chain's share text, and the text of a list, a comparison or the overview, says the freshest dated event of the data that has a plain
sentence of its own (the milestone's `news`, in both languages, from a dated and sourced event) with its date, only when it lies inside
the last 30 days of the data date. A stage change, a revision or a correction by us is not news, and "moved up a step", "had new code"
or "had a new proposal" never appear. The news is dropped before the meaning, the number or the action do not fit. Tested with a fixed clock:
the same facts at the day of the change carry it, 31 days later they do not, and a text never says "just" or "today" for it.
Also: every kind of text has a hook, a line that says why or what it means, and a closing pull, in both languages.
0.7.39: a stage change is dated by the day it happened, our own corrected mistakes are never news, "moved a step forward" is one count of 30
days everywhere, a date ahead says what is due on it, and a contract that checks signatures is told from a holder who can use them.
"""
import json
import re
import subprocess
import sys
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import said as SA  # noqa: E402
import share as S  # noqa: E402
import steps as STEPS  # noqa: E402

SAY = (ROOT / 'scripts/site/say.js').read_text(encoding='utf-8')


def say(lang, facts):
    src = (f'const lang = {json.dumps(lang)};\n{SAY}\nconst fs = require("fs");\n'
           'process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(process.argv[2], "utf8")).map((f) => PQSay.of(f).post)));')
    with tempfile.TemporaryDirectory() as t:
        Path(t, 's.js').write_text(src, encoding='utf-8')
        Path(t, 'f.json').write_text(json.dumps(facts, ensure_ascii=False), encoding='utf-8')
        r = subprocess.run(['node', str(Path(t, 's.js')), str(Path(t, 'f.json'))], capture_output=True, text=True)
        if r.returncode:
            raise RuntimeError(r.stderr)
        return json.loads(r.stdout)


def day(d, lang):
    y, m, dd = (int(x) for x in d.split('-'))
    return f'{m} 月 {dd} 日' if lang == 'zh' else f"{dd} {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1]}"


class Fresh(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        got = B.site_views()
        cls.views, cls.asof = got[4], B.data_as_of(got[4], got[3])
        cls.recs = STEPS.load()['chains']
        cls.flash = S.flash_items(cls.views, cls.asof, [])
        cls.by = {v['id']: v for v in cls.views}
        cls.up = S.up_of(cls.views)

    def test_the_window_is_thirty_days_of_the_data_date(self):
        v = self.by['zcash']
        f = S.fresh_of(v, '2026-12-17')
        self.assertEqual(f['d'], '2026-12-17')
        self.assertTrue(f['en'] and f['zh'])
        d = date.fromisoformat(f['d'])
        self.assertIsNotNone(S.fresh_of(v, (d + timedelta(days=29)).isoformat()))
        later = S.fresh_of(v, (d + timedelta(days=31)).isoformat())  # a newer entry of its own may be the news by then
        self.assertTrue(later is None or later['d'] > f['d'], 'older than 30 days is not news')
        before = S.fresh_of(v, (d - timedelta(days=1)).isoformat())
        self.assertTrue(before is None or before['d'] < f['d'], 'a change after the data date is not known yet')

    def test_a_chain_text_says_what_happened_with_its_date_inside_the_window_and_not_after_it(self):
        found = 0
        for lang in ('en', 'zh'):
            for v in self.views:
                f0 = S.fresh_of(v, '2026-12-17')
                if not f0:
                    continue
                inside = say(lang, [{'t': 'chain', 'c': S.post_of(v, lang, '2026-12-17'), 'up': self.up}])[0]
                sentence = f0[lang]
                if sentence in inside:
                    found += 1
                    self.assertIn(day(f0['d'], lang), inside)
                later = (date.fromisoformat(f0['d']) + timedelta(days=31)).isoformat()
                outside = say(lang, [{'t': 'chain', 'c': S.post_of(v, lang, later), 'up': self.up}])[0]
                if not S.fresh_of(v, later):
                    self.assertNotIn(sentence, outside, f'{lang} {v["id"]}: old news presented as new: {outside}')
        self.assertGreaterEqual(found, 28, 'every chain with news carries its sentence (both languages), but Starknet in English, whose hook is the limit a holder must know')

    def test_a_comparison_names_the_one_or_two_chains_that_have_them_and_says_mainnet(self):
        # 0.7.46: "2 of these 4 offer them today" named neither the two nor the network
        for ids, live in ((('bitcoin', 'nexus', 'zcash', 'solana'), ('nexus', 'zcash')), (('bitcoin', 'zcash', 'solana'), ('zcash',)),
                          (('bitcoin', 'ethereum', 'solana'), ()), (('bitcoin', 'algorand'), ('algorand',)), (('algorand', 'zcash', 'near', 'solana'), ())):
            for lang in ('en', 'zh'):
                first = say(lang, [{'t': 'cmp', 'cs': [S.mini(self.by[i], lang) for i in ids]}])[0].split('\n')[0]
                self.assertIn('mainnet' if lang == 'en' else '主网', first)
                self.assertNotRegex(first, r'today|今天')
                for i in live:
                    self.assertIn(S.mini(self.by[i], lang)['n'], first)
        # 0.7.60: a chain whose mainnet has stopped offers nothing today, so it is not named as one that does
        for i in json.loads((ROOT / 'data/share-lines.json').read_text(encoding='utf-8')).get('stopped') or {}:
            for lang in ('en', 'zh'):
                first = say(lang, [{'t': 'cmp', 'cs': [S.mini(self.by[k], lang) for k in ('bitcoin', i, 'zcash', 'solana')]}])[0].split('\n')[0]
                self.assertTrue(S.mini(self.by[i], lang)['n'] not in first or re.search('stopped|停', first), first)

    def test_the_news_never_pushes_out_the_meaning_the_number_or_the_action(self):
        # Bitcoin: the exposed coins and the question stay; Zcash: which coins it covers; Aztec: the reason
        for lang, cid, needles in (('en', 'bitcoin', ['Are yours among them?']), ('zh', 'bitcoin', ['你的在不在里面？']),
                                   ('en', 'zcash', ['new quantum-resistant address']), ('en', 'aztec', ['hash'])):
            p = say(lang, [{'t': 'chain', 'c': S.post_of(self.by[cid], lang, '2026-12-17'), 'up': self.up}])[0]
            for n in needles:
                self.assertIn(n, p, f'{lang} {cid}: {p}')
        p = say('en', [{'t': 'chain', 'c': S.post_of(self.by['bitcoin'], 'en', '2026-12-17'), 'up': self.up}])[0]
        self.assertRegex(p, r'\d[\d.,]*\s*(million|M)|\d{1,3},\d{3},\d{3}', 'the number of exposed coins stays: ' + p)

    def test_no_text_says_that_something_moved_or_was_revised(self):
        banned = r'moved up a step|had (new )?(code|a new proposal|new research)|was revised|progress was|往前走了一步|有新提案|有新代码|进度有调整|有新研究'
        for lang in ('en', 'zh'):
            for v in self.views:
                p = say(lang, [{'t': 'chain', 'c': S.post_of(v, lang, '2026-12-17'), 'up': self.up}])[0]
                self.assertNotRegex(p, banned, f'{lang} {v["id"]}: {p}')
            lt = S.latest_of(self.views, '2026-12-17', lang)
            for f in ({'t': 'home', 'maj': 1, 'n': 70, 'can': [], 'lt': lt}, {'t': 'list', 'n': 3, 'k': 1, 'ids': [], 'on': [], 'lt': lt}):
                self.assertNotRegex(say(lang, [f])[0], banned)
        for v in self.views:
            for t in v['timeline']:
                if t.get('news'):
                    self.assertTrue(t['news']['en'] and t['news']['zh'], v['id'])
                    self.assertNotRegex(t['news']['en'] + t['news']['zh'], banned, v['id'])

    def test_never_just_or_today(self):
        for lang in ('en', 'zh'):
            for v in self.views:
                p = say(lang, [{'t': 'chain', 'c': S.post_of(v, lang, '2026-12-17'), 'up': self.up}])[0]
                self.assertNotRegex(p, r'\b(just|today)\b|刚刚|今天', f'{v["id"]}: {p}')

    def test_lists_and_comparisons_say_the_latest_with_its_date_only_while_fresh(self):
        for lang in ('en', 'zh'):
            lt = S.latest_of(self.views, '2026-12-17', lang)
            self.assertIsNotNone(lt)
            bare = say(lang, [{'t': 'home', 'maj': 1, 'n': 70, 'can': []}])[0]
            if lang == 'en' and len(bare) + 23 + len(lt['en']) + len('On 17 December, ') + 2 > 280:  # a post holds 280 characters: news too long for it is left out, whole
                self.assertNotIn(lt['en'][:30], say(lang, [{'t': 'home', 'maj': 1, 'n': 70, 'can': [], 'lt': lt}])[0])
                lt = {**lt, 'en': 'Cronos POS Chain released version 9; accounts can use quantum-resistant keys.'}
            says = lt[lang] if lang == 'zh' else re.sub(r' now(?= )', '', lt[lang], count=1)  # 0.7.60: after "On 17 December, " its own "now" is left out
            p = say(lang, [{'t': 'home', 'maj': 1, 'n': 70, 'can': [], 'lt': lt}])[0]
            self.assertIn(day(lt['d'], lang), p)
            self.assertIn(says, p)
            if 'The other' in p or '另外' in p:  # the numbers come first, the news after them: "the other 7" keeps what it refers to
                self.assertGreater(p.index(says), p.index('The other' if lang == 'en' else '另外'), p)
            self.assertIsNone(S.latest_of(self.views, '2027-03-01', lang), 'nothing is fresh three months later')
            q = say(lang, [{'t': 'home', 'maj': 1, 'n': 70, 'can': []}])[0]
            self.assertNotIn(day(lt['d'], lang), q)

    def test_news_items_never_read_like_name_colon_sentence(self):
        """The news page's hook is a whole sentence ("Holding GRAM? On 16 December, TON accepted ..."), never "Holding GRAM? TON: There is ..."."""
        bad = []
        for lang in ('en', 'zh'):
            facts = []
            for v in self.views:
                c = S.post_of(v, lang, '2026-12-17')
                to = min(v['stage'], 5)
                facts.append({'t': 'news', 'k': 'stage', 'c': c, 'd': '2026-12-16', 'from': max(to - 1, 0), 'to': to, 'up': self.up})
                facts.append({'t': 'news', 'k': 'event', 'c': c, 'd': '2026-12-16', 'type': 'code', 'tx': {'en': 'A short title.', 'zh': '一个短标题。'}, 'up': self.up})
                facts.append({'t': 'news', 'k': 'event', 'c': c, 'd': '2026-12-16', 'type': 'code', 'up': self.up})
            for f, p in zip(facts, say(lang, facts)):
                first = p.split('\n')[0]
                head = first.split('? ', 1)[-1] if lang == 'en' else first.split('：', 1)[-1]
                if re.match(r'^[^,.:：]{1,40}[:：] ', head) and not head.startswith(('On ', '最新')) and f['c'].get('n') and head.startswith(f['c']['n']):
                    bad.append(first)
        self.assertEqual(bad, [])

    def test_every_kind_of_text_has_a_hook_a_meaning_and_a_pull_in_both_languages(self):
        by = self.by
        mini = lambda i, lang: S.post_of(by[i], lang, '2026-12-17')
        for lang in ('en', 'zh'):
            facts = {
                'chain': {'t': 'chain', 'c': mini('bitcoin', lang), 'up': self.up},
                'native chain': {'t': 'chain', 'c': mini('qrl', lang), 'up': self.up},
                'home': {'t': 'home', 'maj': 1, 'n': 70, 'can': [S.mini(by['zcash'], lang)]},
                'compare': {'t': 'cmp', 'cs': [S.mini(by['bitcoin'], lang), S.mini(by['ethereum'], lang)]},
                'government': {'t': 'of', 'y0': 2030, 'y': 2035, 'up': self.up},
            }
            for name, f in facts.items():
                p = say(lang, [f])[0]
                blocks = p.split('\n\n')
                with self.subTest(lang=lang, kind=name):
                    self.assertGreaterEqual(len(blocks), 3 if name != 'home' else 2, f'hook, meaning, pull: {p}')
                    self.assertTrue(blocks[-1].endswith('\n👉'), p)
                    self.assertRegex(blocks[-1], r'[?？]|See|看看|Find|找', 'the closing line pulls: ' + p)

    def rows(self):
        for v in self.views:
            for h in v.get('history') or []:
                if h.get('from') is not None and h['to'] != h['from']:
                    yield v, h

    def test_a_change_is_dated_by_the_day_it_happened(self):
        seen = 0
        for v, h in self.rows():
            if S.own_correction(v, h):  # no step of the chain, so no day of one: it keeps the day we rated it (below)
                continue
            days = [t['date'] for t in v.get('timeline') or [] if t.get('date') and t.get('url') == h.get('url') and len(t['date']) == 10 and t['date'] <= h['date']]
            with self.subTest(chain=v['id'], rated=h['date']):
                # an entry with the change's own address is the day; without one, a day the chain's own page gives, or the day we rated it
                own = [r['date'] for r in v['steps'] if r.get('date')] + [t['date'] for t in v.get('timeline') or [] if t.get('date')]
                # the source of a step to stage 3 can be a release: the day is then the testnet's own (Cronos 21 December, its release the 17th)
                nets = [t['date'] for t in v.get('timeline') or [] if t.get('type') == 'testnet' and h['to'] == 3 and t.get('date') and t['date'] <= h['date']]
                # the page may date the step by an entry older than the one the change names (Kaspa: 15 November 2025, its change names a proposal of October 2026)
                step = [r['date'] for r in v['steps'] if r['k'] in ('done', 'now') and h['to'] in r['lv'] and r.get('date')]
                self.assertIn(S.event_day(v, h), days + nets + [d for d in step if d < min(days)] if days else [d for d in own if d <= h['date']] + [h['date']])
                seen += S.event_day(v, h) != h['date']
        self.assertGreater(seen, 5, 'the data still holds changes rated later than they happened')
        got = {(f['id'], f['to']): f['date'] for f in self.flash}
        # found by readers, while they are in the window; Zcash and Aptos: their entry has another address than the change
        for key, d in {('solana', 3): '2026-12-17', ('injective', 1): '2026-12-04', ('zcash', 4): '2026-12-17', ('aptos', 4): '2026-12-21'}.items():
            self.assertIn(got.get(key, d), (d,), key)

    def test_a_change_of_our_rating_alone_is_never_news(self):
        """0.7.60: told by `chain_step` in data/stage-history.json, not by words in its sentence. Q-BitX's change has the address of a dated
        entry of February, and its sentence never said "our error": it was counted as a step of 29 December."""
        own = {(v['id'], h['date']): v for v, h in self.rows() if S.own_correction(v, h)}
        said = json.loads((ROOT / 'data/stage-history.json').read_text(encoding='utf-8'))['changes']
        self.assertEqual({k for k in own}, {(c, x['date']) for c, ch in said.items() for x in ch if x['chain_step'] is False and any(v['id'] == c for v in self.views)})
        for k in (('quantaureum', '2026-12-17'), ('q-bitx', '2026-12-29'), ('litecoin', '2026-12-16'), ('ozone-chain', '2026-12-16')):
            self.assertIn(k, own)
        moves = {(x['id'], x['date']) for x in B.stage_moves(self.views, '2026-01-01', self.asof)}
        for (cid, d), v in own.items():
            with self.subTest(chain=cid, rated=d):
                self.assertNotIn(f'{cid}-{d}', [f['slug'] for f in self.flash])
                self.assertNotIn((cid, d), moves)
                h = next(h for h in v['history'] if h['date'] == d and h.get('from') is not None)
                self.assertIsNone(S.event_date(v, h))
                self.assertFalse(S.up30(dict(v, history=[h]), self.asof))

    def test_a_change_without_the_mark_stops_the_check(self):
        import validate
        said = json.loads((ROOT / 'data/stage-history.json').read_text(encoding='utf-8'))
        self.assertEqual(validate.chain_step_errors(said), [])
        for bad in ({}, {'chain_step': None}, {'chain_step': 0}, {'chain_step': 'false'}):
            self.assertEqual(len(validate.chain_step_errors({'changes': {'x': [{'date': '2099-01-01', **bad}]}})), 1, bad)

    def test_one_count_of_the_chains_that_moved_in_30_days(self):
        n = sum(S.up30(v, self.asof) for v in self.views)
        fresh = [f for f in self.flash if not f.get('old') and f['to'] > f['from']]
        self.assertEqual(len(fresh), n, 'the news list offers exactly the chains the figure counts')
        self.assertEqual(sum(bool(S.card_of(v, 'en', self.asof)['up30']) for v in self.views), n, "the maker's big number")
        for lang, want in (('en', 'last 30 days'), ('zh', '近 30 天')):
            post = say(lang, [{'t': 'ch', 'n': n, 'ids': []}])[0]
            self.assertRegex(post, rf'\b{n}\b' if lang == 'en' else f'{n} 条')
            self.assertIn(want, post)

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
                line = next((x for x in o.split('\n') if re.search('目标：|[Tt]argets: ', x)), '')
                with self.subTest(lang=lang, chain=i):
                    first = re.split('[，；]' if lang == 'zh' else '[,;] ', g['s'])[0]
                    self.assertIn(first[1:], line, 'what is due on the date')
                    self.assertRegex(line, r'20\d\d')
                    open_ = raw['set_by'] == 'draft' or '还没定' in (raw.get('by') or {}).get('zh', '')
                    self.assertEqual(bool(re.search('还没定|not decided', line)), open_, line)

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


if __name__ == '__main__':
    unittest.main()
