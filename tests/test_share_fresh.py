#!/usr/bin/env python3
"""Share texts lead with the latest news only while it is news (0.7.17).

A chain's share text, and the text of a list, a comparison or the overview, says the freshest dated event of the data that has a plain
sentence of its own (the milestone's `news`, in both languages, from a dated and sourced event) with its date, only when it lies inside
the last 30 days of the data date. A stage change, a revision or a correction by us is not news, and "moved up a step", "had new code"
or "had a new proposal" never appear. The news is dropped before the meaning, the number or the action do not fit. Tested with a fixed clock:
the same facts at the day of the change carry it, 31 days later they do not, and a text never says "just" or "today" for it.
Also: every kind of text has a hook, a line that says why or what it means, and a closing pull, in both languages.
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
import share as S  # noqa: E402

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
        cls.views = B.site_views()[4]
        cls.by = {v['id']: v for v in cls.views}
        cls.up = S.up_of(cls.views)

    def test_the_window_is_thirty_days_of_the_data_date(self):
        v = self.by['zcash']
        f = S.fresh_of(v, '2026-12-17')
        self.assertEqual(f['d'], '2026-12-17')
        self.assertTrue(f['en'] and f['zh'])
        d = date.fromisoformat(f['d'])
        self.assertIsNotNone(S.fresh_of(v, (d + timedelta(days=29)).isoformat()))
        self.assertIsNone(S.fresh_of(v, (d + timedelta(days=31)).isoformat()), 'older than 30 days is not news')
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
        self.assertGreaterEqual(found, 27, 'every chain with news carries its sentence (both languages), but Starknet in English, whose hook is the limit a holder must know, and Aptos in English (0.7.28: its 17 Dec testnet news does not fit beside the stage-4 "switch over yourself" hook)')

    def test_the_news_never_pushes_out_the_meaning_the_number_or_the_action(self):
        # Bitcoin: the exposed coins and the question stay; Zcash: what to do; Aztec: the reason
        for lang, cid, needles in (('en', 'bitcoin', ['Are yours among them?']), ('zh', 'bitcoin', ['你的在不在里面？']),
                                   ('en', 'zcash', ['move']), ('en', 'aztec', ['hash'])):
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
            p = say(lang, [{'t': 'home', 'maj': 1, 'n': 70, 'can': [], 'lt': lt}])[0]
            self.assertIn(day(lt['d'], lang), p)
            self.assertIn(lt[lang], p)
            if 'The other' in p or '另外' in p:  # the numbers come first, the news after them: "the other 7" keeps what it refers to
                self.assertGreater(p.index(lt[lang]), p.index('The other' if lang == 'en' else '另外'), p)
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


if __name__ == '__main__':
    unittest.main()
