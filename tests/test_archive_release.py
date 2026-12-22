"""At release time the archive of the version being released holds the data being released (0.7.29 acceptance, 12-22: the
archive was frozen before the last data fixes, and /v/0.7.29/data/chains.json differed from the release on 17 chains).
scripts/archive.py --release-check compares each archived data file with the one the build serves, on the branch
release-<version> (or with RELEASE_CHECK=1); data-checks.yml runs it on every pull request, and it only judges a release."""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(os.environ.get('PQ_ROOT') or Path(__file__).resolve().parents[1])
sys.path.insert(0, str(ROOT / 'scripts'))
import archive as A  # noqa: E402


def write(folder, files):
    (folder / 'data').mkdir(parents=True, exist_ok=True)
    for name in A.DATA_FILES:
        (folder / 'data' / name).write_text(files.get(name, f'{name}\n'), encoding='utf-8')


def chains(*rows):
    return json.dumps({'version': '1', 'chains': [{'id': i, 'recent_work': t} for i, t in rows]}, ensure_ascii=False)


class Drift(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.arc, self.site = Path(self.tmp.name) / 'arc', Path(self.tmp.name) / 'site'

    def tearDown(self):
        self.tmp.cleanup()

    def test_same_files_no_drift(self):
        write(self.arc, {'chains.json': chains(('a', 'x'), ('b', 'y'))})
        write(self.site, {'chains.json': chains(('a', 'x'), ('b', 'y'))})
        self.assertEqual(A.data_drift(self.arc, self.site), [])

    def test_a_changed_line_names_the_chain(self):
        write(self.arc, {'chains.json': chains(('a', 'old line'), ('b', 'y'))})
        write(self.site, {'chains.json': chains(('a', 'new line'), ('b', 'y'))})
        d = A.data_drift(self.arc, self.site)
        self.assertEqual(len(d), 1)
        self.assertIn('1 chains differ (a)', d[0])

    def test_a_csv_that_differs_is_named(self):
        write(self.arc, {'chains.csv': 'id\na\n'})
        write(self.site, {'chains.csv': 'id\na\nb\n'})
        self.assertEqual(A.data_drift(self.arc, self.site), ['chains.csv: differs'])

    def test_a_missing_file_is_drift(self):
        write(self.arc, {})
        write(self.site, {})
        (self.arc / 'data' / 'stage-history.csv').unlink()
        self.assertEqual(A.data_drift(self.arc, self.site), ['stage-history.csv: not archived'])


class WhenItJudges(unittest.TestCase):
    def test_the_release_branch_of_this_version(self):
        self.assertTrue(A.release_time('0.7.29', branch='release-0.7.29', env={}))

    def test_another_branch_or_version(self):
        self.assertFalse(A.release_time('0.7.29', branch='main', env={}))
        self.assertFalse(A.release_time('0.7.29', branch='release-0.7.28', env={}))
        self.assertFalse(A.release_time('0.7.29', branch='review-1222', env={}))

    def test_forced(self):
        self.assertTrue(A.release_time('0.7.29', branch='main', env={'RELEASE_CHECK': '1'}))

    def test_the_workflow_runs_it_on_the_built_site(self):
        wf = (ROOT / '.github' / 'workflows' / 'data-checks.yml').read_text(encoding='utf-8')
        self.assertIn('scripts/archive.py --release-check _site', wf)


if __name__ == '__main__':
    sys.exit(unittest.main(verbosity=2))
