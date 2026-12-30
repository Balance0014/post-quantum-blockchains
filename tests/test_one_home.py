#!/usr/bin/env python3
"""A rule, a sentence and a style are written in one place and read from there by every other.
On 30 December 2026 a read of the source found 41 rules written two to 22 times; the copies had drifted apart (the data page gave "quiet" the meaning of
"stalled"). This check keeps it from growing back. It counts, over the scripts, the page code, the public rules, the READMEs and the issue forms:
  sentence   the same sentence for readers, 9 words or 16 Chinese characters and more, written twice
  style      the same look (three or more declarations, two of them colour, border, font or shadow) under two selectors
  colour     a colour written as a number outside the lists of colour variables
What stood there on that day is in tests/one_home.json, with how often. More than that, or a new one, is red and is named with both places. When copies are
brought together, take the smaller count:
  python3 -B tests/test_one_home.py --record           only ever lowers the counts
  python3 -B tests/test_one_home.py --allow "<reason>"  for the rare copy that has to be one (a file that cannot read another): the reason stays in the file
Rules whose home is known are in HOMES: the number or the word may be written in that file only."""
import collections
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LIST = Path(__file__).with_name('one_home.json')
WHERE = ('scripts/*.py', 'scripts/site/*.js', 'scripts/site/*.html', 'docs/*.md', 'README*.md', '.github/ISSUE_TEMPLATE/*.yml')
EN = re.compile(r"[A-Z(]?[A-Za-z][A-Za-z0-9 ,’'()%/-]{44,}")
ZH = re.compile(r'[\u4e00-\u9fff][\u4e00-\u9fffA-Za-z0-9 ，、（）「」：%-]{15,}')
CUT = re.compile(r'<[^>]*>|\$?\{[^{}]*\}|["`|*]|\\n|[.;!?。；！？](?=\s|$|[\'"`\u4e00-\u9fff])')
HEX = re.compile(r"""(?<![&\w])#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?=['"`;,) }])""")
LOOK = re.compile(r'(background|border|box-shadow|color|font|--)')   # how a thing looks; where it stands (flex, gap, margin) may well be the same twice
# (rule, home, what a second copy looks like). A line is added when a rule is brought home, never before.
HOMES = []


def bare(text, name):
    """Without comments: they are for us, and a comment may say again what a rule is."""
    text = re.sub(r'/\*.*?\*/|<!--.*?-->', lambda m: re.sub(r'[^\n]', ' ', m[0]), text, flags=re.S)
    if name.endswith('.js'):
        return re.sub(r'(?m)(^\s*|\s)//\s.*$', ' ', text)
    return re.sub(r'(?m)(^\s*|\s)#\s.*$', ' ', text) if name.endswith('.py') else text


def sentences(files):
    at = collections.defaultdict(list)
    for name, text in files.items():
        for n, line in enumerate(bare(text, name).split('\n'), 1):
            for part in CUT.split(line):
                for m in [*EN.finditer(part), *ZH.finditer(part)]:
                    s = re.sub(r'\s+', ' ', m[0]).strip(" ,'()：、，")
                    zh = len(re.findall(r'[\u4e00-\u9fff]', s))
                    if zh >= 16 or not zh and len(s.split()) >= 9:
                        at[s].append(f'{name}:{n}')
    return {s: v for s, v in at.items() if len(v) > 1}


def styles(css):
    at = collections.defaultdict(list)
    css = re.sub(r'/\*.*?\*/', lambda m: re.sub(r'[^\n]', ' ', m[0]), css, flags=re.S)
    for m in re.finditer(r'([^{}]+)\{([^{}]+)\}', css):
        d = sorted(re.sub(r'\s+', ' ', x).strip() for x in m[2].split(';') if x.strip())
        if len(d) >= 3 and sum(bool(LOOK.match(x)) for x in d) >= 2:
            at['; '.join(d)].append(f"style.css:{css[:m.start(2)].count(chr(10)) + 1} {m[1].strip()[:50]}")
    return {k: v for k, v in at.items() if len(v) > 1}


def colours(files):
    at = collections.defaultdict(list)
    for name, text in files.items():
        if not name.endswith(('.css', '.js', '.py')):
            continue
        for n, line in enumerate(bare(text, name).split('\n'), 1):
            if not (name.endswith('.css') and re.match(r'\s*--', line)):
                at[name] += [f'{name}:{n}'] * len(HEX.findall(line))
    return {k: v for k, v in at.items() if v}


def found():
    files = {str(p.relative_to(ROOT)): p.read_text(encoding='utf-8') for w in WHERE for p in sorted(ROOT.glob(w))}
    css = (ROOT / 'scripts/site/style.css').read_text(encoding='utf-8')
    return {'sentence': sentences(files), 'style': styles(css), 'colour': colours({**files, 'scripts/site/style.css': css})}


def grown(now, was):
    """[kind, what grew, how often it stood there, how often now, where]"""
    out = []
    for kind, got in now.items():
        for k, v in got.items():
            had = was.get(kind, {}).get(k, 0 if kind == 'colour' else 1)
            if len(v) > had:
                out.append((kind, k, had, len(v), v))
    return out


class OneHome(unittest.TestCase):
    def test_no_new_copy(self):
        was = json.loads(LIST.read_text(encoding='utf-8'))
        for kind, k, had, n, v in grown(found(), was):
            with self.subTest(kind=kind):
                self.fail(f'{kind}: written {n} times, {had} before. Keep one and read it from there.\n  {k[:200]}\n  ' + '\n  '.join(v[-6:]))

    def test_a_rule_is_only_at_home(self):
        for rule, home, copy in HOMES:
            for p in (p for w in (*WHERE, 'scripts/site/*.css') for p in ROOT.glob(w)):
                name = str(p.relative_to(ROOT))
                for n, line in enumerate(p.read_text(encoding='utf-8').split('\n'), 1):
                    if name != home and re.search(copy, line):
                        with self.subTest(rule=rule):
                            self.fail(f'{rule}: its home is {home}; {name}:{n} writes it again: {line.strip()[:160]}')

    def test_the_six_stage_names(self):
        """Programs that cannot read one another each hold the six names: the same names, in both languages, or red."""
        read = lambda p: (ROOT / p).read_text(encoding='utf-8')
        want = {l: re.findall(r"'([^']+)'", re.search(rf"STAGE_NAMES = \{{.*?'{l}': \[(.*?)\]", read('scripts/build_site.py'), re.S)[1]) for l in ('en', 'zh')}
        self.assertEqual([len(v) for v in want.values()], [6, 6])
        app, say, ans = read('scripts/site/app.js'), read('scripts/site/say.js'), read('scripts/answer.py')
        q = lambda s: re.findall(r'"([^"]+)"', s)
        self.assertEqual([q(x) for x in re.findall(r'stage_names: \[(.*?)\]', app)], [want['en'], want['zh']], 'app.js')
        self.assertEqual([q(x) for x in re.search(r'const STEPS = \(\) => isZh\(\) \? \[(.*?)\] : \[(.*?)\]', say).groups()], [want['zh'], want['en']], 'say.js')
        for l in want:
            self.assertEqual(re.findall(r"'([^']+)'", re.search(rf"STEP = \{{.*?'{l}': \((.*?)\)", ans, re.S)[1]), [n.lower() for n in want[l]], f'answer.py {l}')
        self.assertEqual(re.findall(r"'([^']+)'", re.search(r'STAGE_LABELS=\[(.*?)\]', read('scripts/validate.py'))[1]), want['en'], 'validate.py')
        self.assertEqual(re.findall(r'(?m)^\| [0-5] \| ([^|]+) \| <!--r:stage', read('docs/stages.md')), want['en'], 'docs/stages.md')

    def test_the_check_sees_a_copy(self):
        en, zh = 'A quiet chain still makes blocks but its main code had no commit lately.', '这条链还在出块，只是主代码库近期没有新的提交。'
        self.assertEqual([len(v) for v in sentences({'scripts/a.py': f"x = '{en}'\n", 'scripts/site/b.js': f'const t = "{en}";\n'}).values()], [2])
        self.assertEqual(len(sentences({'docs/a.md': zh + '\n', 'scripts/site/b.js': f'"{zh}"\n'})), 1)
        self.assertEqual(sentences({'scripts/a.py': f"x = '{en}'\n# {en}\n"}), {})
        self.assertEqual(len(styles('.a{color:red;border:0;padding:1px}\n.b{padding:1px;color:red;border:0}\n.c{gap:0;margin:0;padding:0}\n.d{gap:0;margin:0;padding:0}\n')), 1)
        got = colours({'scripts/site/b.js': "c = '#ff9900'; // '#123456'\n", 'scripts/site/s.css': '  --x:#fff;\n.a{color:#abc}\n'})
        self.assertEqual({k: len(v) for k, v in got.items()}, {'scripts/site/b.js': 1, 'scripts/site/s.css': 1})
        self.assertEqual(len(grown({'colour': {'a': ['1', '2']}}, {'colour': {'a': 1}})), 1)
        self.assertEqual(grown({'colour': {'a': ['1']}}, {'colour': {'a': 1}}), [])


def record(reason=None):
    now, was = found(), json.loads(LIST.read_text(encoding='utf-8')) if LIST.exists() else None
    more = grown(now, was) if was else []
    if more and not reason:
        sys.exit(f'{len(more)} grew; --record only lowers. Bring them together, or --allow "<reason>".')
    kept = (was or {}).get('allowed', {})
    kept.update({k[:120]: reason for _, k, *_ in more})
    counts = {kind: {k: len(v) for k, v in sorted(got.items())} for kind, got in now.items()}
    LIST.write_text(json.dumps({**counts, 'allowed': kept}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print({k: (len(v), sum(map(len, v.values()))) for k, v in now.items()})


if __name__ == '__main__':
    if '--record' in sys.argv or '--allow' in sys.argv:
        record(sys.argv[sys.argv.index('--allow') + 1] if '--allow' in sys.argv else None)
    else:
        unittest.main()
