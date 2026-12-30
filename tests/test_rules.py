"""A rule is written once, in data/rules.json, and every page, form and reply takes it from there (0.7.54; scripts/rules.py)."""
import copy
import json
import re
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import rules  # noqa: E402

READERS = re.compile(r'scripts/site/[\w-]+\.js$|scripts/[\w-]+\.py$|data/pages/[^/]+\.json$|docs/[\w-]+\.md$|README(?:\.zh-CN)?\.md$|CONTRIBUTING\.md$|\.github/ISSUE_TEMPLATE/')
# the 90 days of the mainnet or of the wait in Pending listing; other 90 days on the site (posts, commits, progress) are no rule of listing
BY_HAND = re.compile(r'\b90[ -]days? in a row|\b90-day (?:test|rule|point)|\b90 days in Pending|90 days pending|run (?:for )?90 days|满 ?90 天|90 天(?:检验|规则|这一条)|/ 90 (?:days|天)')
PLAIN = re.compile(r'[\W_]+')


def texts():
    names = subprocess.run(['git', 'ls-files', '--cached', '--others', '--exclude-standard'], cwd=ROOT, capture_output=True, text=True, check=True).stdout.splitlines()
    return {f: (ROOT / f).read_text(encoding='utf-8') for f in names if READERS.match(f) and (ROOT / f).exists()}


def outside(text):
    return rules.MARK.sub(lambda m: m.group(1) + m.group(5), text)


class Rules(unittest.TestCase):
    def test_no_number_of_a_rule_by_hand(self):
        bad = [f'{f}: {m.group(0)}' for f, t in texts().items() for m in BY_HAND.finditer(re.sub(r'(?m)^\s*(?:#|/\*).*$', '', outside(t)))]
        self.assertEqual(bad, [], 'take it from data/rules.json')

    def test_sentences_about_a_chain_say_the_number_of_today(self):
        # what the data says of one chain ("90 days in a row on mainnet, reached on 23 March 2027") stands beside a day counted from the number,
        # so it is written with the day; after a change of the number every such sentence is named here, to be read again with its day
        said = re.compile(r'(\d+)(?:[ -]days? in a row|-day mainnet rule)|连续运行满 ?(\d+) ?天')
        day, bad, n = rules.words('mainnet_days'), [], 0
        for f in ('data/chains.json', 'data/holders.json', 'data/network.json', 'data/schema/chain-v1.json'):
            for i, line in enumerate((ROOT / f).read_text(encoding='utf-8').splitlines(), 1):
                for m in said.finditer(line):
                    n += 1
                    if (m.group(1) or m.group(2)) != day:
                        bad.append(f'{f}:{i}: {m.group(0)}')
        self.assertGreater(n, 5, 'the pattern no longer finds these sentences')
        self.assertEqual(bad, [], f'the rule says {day} days')

    def test_no_second_copy_of_a_rule(self):
        # a sentence of ten words or more (24 characters in Chinese) that stands in a page, a form or a script by itself, whatever its punctuation
        flat = {f: PLAIN.sub('', outside(t)) for f, t in texts().items()}
        bad = []
        for name, t in rules.RULES['texts'].items():
            for lang in ('en', 'zh'):
                for s in re.split(r'(?<=[.。；;])\s*', rules.words(name, lang)):
                    if len(s.split()) >= 10 if lang == 'en' else len(s) >= 24:
                        bad += [f'{f}: {name}.{lang}: {s[:70]}' for f, x in flat.items() if PLAIN.sub('', s) in x]
        self.assertEqual(bad, [], 'written by hand beside data/rules.json')

    def test_the_market_cap_cut_said_by_hand_in_the_share_texts(self):
        # say.js is read by the pictures' program as it is, so its words hold the number itself
        said = re.findall(r'(?:top |前 )(\d{3})', (ROOT / 'scripts/site/say.js').read_text(encoding='utf-8'))
        self.assertGreater(len(said), 3)
        self.assertEqual(set(said), {str(rules.RULES['numbers']['top_n'])})

    def test_every_place_has_its_words_and_every_rule_a_place(self):
        used = set()
        for f, t in texts().items():
            for m in [*rules.PLACE.finditer(t), *rules.MARK.finditer(t)]:
                g = m.groups()
                name, lang = (g[1], g[2]) if len(g) > 2 else g
                if f.endswith('.py') and name not in rules.RULES['numbers'] and name not in rules.RULES['texts']:
                    continue  # {{x}} is also how a program writes a brace; a wrong name stops the build
                self.assertTrue(name in rules.RULES['numbers'] or name in rules.RULES['texts'], f'{f}: {name}')
                used.add(name)
        for t in rules.RULES['texts'].values():
            used |= set(re.findall(r'\{([a-z_]+)\}', t['en'] + t['zh']))
        self.assertEqual(sorted((set(rules.RULES['texts']) | set(rules.RULES['numbers'])) - used), [], 'in data/rules.json, shown nowhere')

    def test_a_number_nobody_gives_stops_the_build(self):
        r = {'numbers': {'days': 90}, 'texts': {'a': {'en': 'Top {no_such}', 'zh': '前 {days}'}}}
        self.assertEqual(rules.words('a', 'zh', r), '前 90')
        self.assertRaises(SystemExit, rules.words, 'a', 'en', r)

    def test_a_change_reaches_every_reader(self):
        new = copy.deepcopy(rules.RULES)
        new['numbers'].update(mainnet_days=91, pending_days=92)
        app = rules.fill_js((ROOT / 'scripts/site/app.js').read_text(encoding='utf-8'), new)
        self.assertGreaterEqual(app.count('91'), 10)
        pages = {f.name: json.dumps(rules.fill_doc(json.loads(f.read_text(encoding='utf-8')), rules=new), ensure_ascii=False) for f in (ROOT / 'data/pages').glob('*.json')}
        for name, t in {'app.js': app, **pages, **rules.outputs(new)}.items():
            self.assertEqual([m.group(0) for m in BY_HAND.finditer(re.sub(r'<!--/?r\b[^>]*-->', '', t))], [], name)
            self.assertNotIn('{{', re.sub(r'\$\{\{|=\{\{', '', t) if name != 'app.js' else ''.join(m.group(0) for m in rules.PLACE.finditer(t)), name)
        self.assertIn('91', rules.outputs(new)['docs/methodology.md'])

    def test_words_fit_any_quote(self):
        r = {'numbers': {'n': 3}, 'texts': {'a': {'en': 'He said "no" `x` ${Y} {n}', 'zh': '甲'}}}
        self.assertEqual(rules.fill_js('"{{a.en}}"', r), '"He said \\"no\\" \\`x\\` \\${Y} 3"')
        with self.assertRaises(SystemExit):
            rules.fill('{{b.en}}', rules=r)
        with self.assertRaises(SystemExit):
            rules.fill('{{a}}', rules=r)


if __name__ == '__main__':
    unittest.main()
