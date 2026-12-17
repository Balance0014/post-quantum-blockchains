#!/usr/bin/env python3
"""Share texts lead with the latest news only while it is news (0.7.17).

A chain's share text, and the text of a list, a comparison or the overview, says the freshest dated change of the data (a stage change,
or a dated event with a source) with its date, only when it lies inside the last 30 days of the data date. Tested with a fixed clock:
the same facts at the day of the change carry it, 31 days later they do not, and a text never says "just" or "today" for it.
Also: every kind of text has a hook, a line that says why or what it means, and a closing pull, in both languages.
"""
import json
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
        self.assertEqual((f['d'], f['k']), ('2026-12-17', 's'))
        d = date.fromisoformat(f['d'])
        self.assertIsNotNone(S.fresh_of(v, (d + timedelta(days=29)).isoformat()))
        self.assertIsNone(S.fresh_of(v, (d + timedelta(days=31)).isoformat()), 'older than 30 days is not news')
        before = S.fresh_of(v, (d - timedelta(days=1)).isoformat())
        self.assertTrue(before is None or before['d'] < f['d'], 'a change after the data date is not known yet')

    def test_a_chain_text_carries_the_date_inside_the_window_and_not_after_it(self):
        for lang in ('en', 'zh'):
            for cid in ('aztec', 'aptos', 'tron'):  # not Zcash: its hook already says it moved to something you can use, so the date is not repeated
                v = self.by[cid]
                f0 = S.fresh_of(v, '2026-12-17')
                if not f0:
                    continue
                inside = say(lang, [{'t': 'chain', 'c': S.post_of(v, lang, '2026-12-17'), 'up': self.up}])[0]
                if day(f0['d'], lang) not in inside:  # a text too long for X drops the date before the chain's own value line
                    self.assertGreaterEqual(len(inside.split('\n\n')), 3, inside)
                    continue
                later = (date.fromisoformat(f0['d']) + timedelta(days=31)).isoformat()
                self.assertIsNone(S.fresh_of(v, later) if S.fresh_of(v, later) and S.fresh_of(v, later)['d'] == f0['d'] else None)
                nw = S.fresh_of(v, later)
                outside = say(lang, [{'t': 'chain', 'c': S.post_of(v, lang, later), 'up': self.up}])[0]
                if not nw:
                    self.assertNotIn(day(f0['d'], lang), outside, f'{lang} {cid}: old news presented as new: {outside}')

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
            self.assertIn(lt['n'], p)
            self.assertIsNone(S.latest_of(self.views, '2027-03-01', lang), 'nothing is fresh three months later')
            q = say(lang, [{'t': 'home', 'maj': 1, 'n': 70, 'can': []}])[0]
            self.assertNotIn(day(lt['d'], lang), q)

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
