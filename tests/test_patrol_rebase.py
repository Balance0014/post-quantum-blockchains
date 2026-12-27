"""The patrol publishes the day's data although main moved while it ran, and changes no word a person wrote (issue #198).

  python3 -B tests/test_patrol_rebase.py
"""
import contextlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import patrol_rebase as R  # noqa: E402

# a small stand-in for the real programs: the page dates are made from the words and the heights, the ranks from market_cap.json
MAKE = """python3 -c "
import json
r = lambda f: json.load(open('data/' + f + '.json'))
c, n = r('chains'), r('network')
for x in c['chains']: x['rank'] = r('market_cap')['ranks'].get(x['id'])
json.dump(c, open('data/chains.json', 'w'))
json.dump({x['id']: [x['words'], n['chains'].get(x['id'])] for x in c['chains']}, open('data/page-dates.json', 'w'))
" """


def git(d, *a):
    return subprocess.run(['git', '-c', 'user.name=t', '-c', 'user.email=t@example.com', *a], cwd=d, check=True, capture_output=True, text=True).stdout


def put(d, **files):
    for f, v in files.items():
        (d / 'data' / (f.replace('_dates', '-dates') + '.json')).write_text(json.dumps(v))


class Merge(unittest.TestCase):
    def test_field_by_field(self):
        base = {'a': {'h': 1, 'note': 'x'}, 'b': {'h': 1}, 'at': '26'}
        patrol = {'a': {'h': 9, 'note': 'x'}, 'b': {'h': 9}, 'at': '27'}
        main = {'a': {'h': 1, 'note': 'a person wrote this'}, 'b': {'h': 5}, 'c': {'h': 2}, 'at': '26'}
        self.assertEqual(R.merge(base, patrol, main), {'a': {'h': 9, 'note': 'a person wrote this'}, 'b': {'h': 5}, 'c': {'h': 2}, 'at': '27'})

    def test_what_main_took_out_stays_out(self):
        self.assertEqual(R.merge({'a': {'h': 1}, 'b': 1}, {'a': {'h': 2}, 'b': 1}, {'b': 1}), {'b': 1})

    def test_records_with_an_id(self):
        r = lambda i, v: {'id': i, 'v': v}
        self.assertEqual(R.merge([r('a', 1), r('b', 1)], [r('a', 2), r('b', 1), r('n', 1)], [r('a', 1), r('b', 7)]), [r('a', 2), r('b', 7), r('n', 1)])


class BlockData(unittest.TestCase):
    def test_new_and_changed_chains_are_read_again(self):
        c = lambda i, probe: {'id': i, 'network': {'probe': probe}, 'words': 'any'}
        base, main = {'chains': [c('a', 1), c('b', 1), c('gone', 1)]}, {'chains': [c('new', 1), c('a', 1), c('b', 2)]}
        patrol = {'at': 27, 'chains': {'a': 'A', 'b': 'B', 'gone': 'G'}}
        got, again = R.block_data(base, main, patrol, {'at': 26, 'chains': {'new': 'N', 'a': 'old', 'b': 'old'}})
        self.assertEqual((got, again), ({'at': 27, 'chains': {'new': 'N', 'a': 'A', 'b': 'B'}}, ['new', 'b']))


class Publish(unittest.TestCase):
    """The day of issue #198: a version is merged between the patrol's checkout and its push."""

    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.t = Path(t.name)
        git(self.t, 'init', '-q', '--bare', '-b', 'main', 'origin.git')
        self.person = self.clone('person')
        (self.person / 'data').mkdir()
        self.write(self.person, 'old words', 100, 5)
        git(self.person, 'commit', '-q', '-m', 'start')
        git(self.person, 'push', '-q', 'origin', 'HEAD:main')
        self.bot = self.clone('bot')
        self.write(self.bot, 'old words', 200, 4)
        git(self.bot, 'commit', '-q', '-m', 'Daily patrol')
        self.release('new words')

    def clone(self, name):
        git(self.t, 'clone', '-q', 'origin.git', name)
        git(self.t / name, 'config', 'user.name', 't')
        git(self.t / name, 'config', 'user.email', 't@example.com')
        return self.t / name

    def write(self, d, words, height, rank):
        put(d, chains={'chains': [{'id': 'x', 'words': words, 'rank': rank}]}, network={'chains': {'x': height}}, market_cap={'ranks': {'x': rank}},
            page_dates={'x': [words, height]})
        git(d, 'add', '-A')

    def release(self, words):
        self.write(self.person, words, 100, 5)
        git(self.person, 'commit', '-q', '-m', 'a version')
        git(self.person, 'push', '-q', 'origin', 'HEAD:main')

    def run_it(self, check='true', net_check='true', **kw):
        here = os.getcwd()
        os.chdir(self.bot)
        try:
            with mock.patch.object(R, 'REGEN', {False: [MAKE], True: ['true']}), mock.patch.object(R, 'CHECK', {False: check, True: net_check}), contextlib.redirect_stdout(io.StringIO()):
                return R.publish(**kw)
        finally:
            os.chdir(here)

    def on_main(self, f):
        return json.loads(git(self.t / 'origin.git', 'show', f'main:data/{f}.json'))

    def test_a_rebase_does_fail_here(self):
        with self.assertRaises(subprocess.CalledProcessError):
            git(self.bot, 'pull', '-q', '--rebase', 'origin', 'main')

    def test_the_data_goes_out_and_the_words_stay(self):
        self.assertEqual(self.run_it(), 'full')
        self.assertEqual(self.on_main('chains')['chains'], [{'id': 'x', 'words': 'new words', 'rank': 4}])
        self.assertEqual(self.on_main('network')['chains'], {'x': 200})
        self.assertEqual(self.on_main('page-dates'), {'x': ['new words', 200]})
        self.assertEqual(git(self.t / 'origin.git', 'log', '--format=%s', 'main').split('\n')[:3], ['Daily patrol', 'a version', 'start'])

    def test_main_moves_again_during_the_checks(self):
        real, left = R.sh, ['newer words']

        def sh(cmd, log=None):
            if cmd == 'true' and left:
                self.release(left.pop())
            return real(cmd, log)
        with mock.patch.object(R, 'sh', sh):
            self.assertEqual(self.run_it(), 'full')
        self.assertEqual(self.on_main('page-dates'), {'x': ['newer words', 200]})

    def test_red_on_the_new_main_still_publishes_the_blocks(self):
        self.assertEqual(self.run_it(check='false'), 'net')
        self.assertEqual((self.on_main('network')['chains'], self.on_main('chains')['chains'][0]), ({'x': 200}, {'id': 'x', 'words': 'new words', 'rank': 5}))

    def test_nothing_goes_out_when_both_are_red(self):
        self.assertEqual(self.run_it(check='false', net_check='false'), 'none')
        self.assertEqual(self.on_main('network')['chains'], {'x': 100})


class Workflow(unittest.TestCase):
    def test_every_committed_file_is_read_or_made(self):
        y = (ROOT / '.github/workflows/patrol.yml').read_text(encoding='utf-8')
        self.assertEqual(set(re.search(r'git add (data/[^\n]*)', y).group(1).split()), set(R.READ + R.MADE))
        self.assertNotIn('--rebase', y)
        self.assertEqual(y.count('scripts/patrol_rebase.py'), 2)


if __name__ == '__main__':
    unittest.main()
