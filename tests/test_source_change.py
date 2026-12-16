"""scripts/source_change.py (patrol, 12-16): which milestone sources it follows, how it reduces each to one short line, and
that a first run only records while a later difference is reported. Offline: the GitHub lookups are replaced."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import patrol  # noqa: E402
import source_change as S  # noqa: E402


def chain(*urls, watch=()):
    return {'id': 'x', 'watch': list(watch), 'milestones': [{'source_url': u} for u in urls]}


class Follow(unittest.TestCase):
    def test_kinds(self):
        k = S.kinds([chain('https://github.com/a/b/releases/tag/v1.0%2B9', 'https://github.com/a/b/issues/7',
                           'https://github.com/a/b/blob/abc123/docs/p.mediawiki#x', 'https://eips.ethereum.org/EIPS/eip-8288',
                           'https://github.com/a/b/pull/3', 'https://github.com/a/b/blob/abc123/src/main.rs#L5',
                           'https://x.com/a/status/1', 'https://example.org/post')])
        self.assertEqual(k['https://github.com/a/b/releases/tag/v1.0%2B9'], ('release', ('a/b', 'v1.0+9')))
        self.assertEqual(k['https://github.com/a/b/issues/7'], ('issue', ('a/b', '7')))
        self.assertEqual(k['https://github.com/a/b/blob/abc123/docs/p.mediawiki#x'], ('proposal', ('a/b', 'docs/p.mediawiki')))
        self.assertEqual(k['https://eips.ethereum.org/EIPS/eip-8288'], ('proposal', ('ethereum/EIPs', 'EIPS/eip-8288.md')))
        self.assertEqual(len(k), 4)  # pull requests (pr_drift.py), code lines, X and other pages are not followed

    def test_a_file_under_watch_is_left_to_the_patrol(self):
        w = {'type': 'file', 'repo': 'bitcoin/bips', 'path': 'bip-0360.mediawiki', 'pattern': 'x', 'label': 'BIP-360'}
        k = S.kinds([chain('https://github.com/bitcoin/bips/blob/abc/bip-0360.mediawiki', watch=[w])])
        self.assertEqual(k, {})

    def test_the_real_data_follows_something_and_never_x(self):
        chains = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
        k = S.kinds(chains)
        self.assertGreater(len(k), 20)
        self.assertFalse([u for u in k if 'x.com' in u or 'twitter.com' in u or 't.co/' in u])


class Lines(unittest.TestCase):
    def test_status_line(self):
        self.assertEqual(S.status_line('---\neip: 8288\nstatus: Draft\ncategory: Core\n---'), 'Draft')
        self.assertEqual(S.status_line('<pre>\n  BIP: 360\n  Status: Draft\n  Type: Specification'), 'Draft')
        self.assertEqual(S.status_line('| Status | **Review** |'), 'Review')
        self.assertEqual(S.status_line('Status:   Last   Call  '), 'Last Call')
        self.assertIsNone(S.status_line('# A README with no status line\nThe project status is fine.'))

    def test_release_and_issue_lines_change_only_with_the_page(self):
        r = {'published_at': '2026-01-02T03:04:05Z', 'draft': False, 'prerelease': False, 'name': 'v1', 'tag_name': 'v1',
             'body': 'notes', 'assets': [1]}
        a = S.release_line(r)
        self.assertEqual(a, S.release_line(dict(r, assets=[1, 2], body='more notes')))  # download counts and notes are not followed
        self.assertNotEqual(a, S.release_line(dict(r, prerelease=True)))
        it = {'state': 'open', 'state_reason': None, 'title': 'T', 'comments': 3}
        self.assertEqual(S.issue_line(it), S.issue_line(dict(it, comments=9)))
        self.assertNotEqual(S.issue_line(it), S.issue_line(dict(it, state='closed', state_reason='completed')))


class Compare(unittest.TestCase):
    def test_compare(self):
        old = {'a': 'Draft', 'b': 'Final', 'c': 'x'}
        new = {'a': 'Draft', 'b': 'Review', 'c': 'x', 'd': 'new source'}
        self.assertEqual(S.compare(old, new), [('b', 'Final', 'Review')])  # a source with no line before is only recorded

    def test_a_404_is_gone_and_other_failures_raise(self):
        real = patrol.gh
        try:
            def gone(path):
                raise RuntimeError('HTTPError: HTTP Error 404: Not Found')
            patrol.gh = gone
            self.assertEqual(S.read('release', ('a/b', 'v1')), 'gone')
            def down(path):
                raise RuntimeError('URLError: timed out')
            patrol.gh = down
            with self.assertRaises(RuntimeError):
                S.read('issue', ('a/b', '1'))
        finally:
            patrol.gh = real

    def test_first_run_records_and_a_later_run_reports(self):
        import subprocess
        import tempfile
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            (t / 'chains.json').write_text(json.dumps({'chains': [chain('https://github.com/a/b/issues/7')]}))
            src = ("import sys, json; sys.path.insert(0, %r); import patrol, source_change as S\n"
                   "patrol.gh_token = lambda: None\n"
                   "state = sys.argv[1]\n"
                   "patrol.gh = lambda p: ({'state': state, 'state_reason': None, 'title': 'T'}, {})\n"
                   "sys.argv = ['x', '--write', '--data', %r, '--state', %r, '--report', %r]\n"
                   "sys.exit(S.main())\n") % (str(ROOT / 'scripts'), str(t / 'chains.json'), str(t / 'state.json'), str(t / 'r.md'))

            def run(state):
                p = subprocess.run([sys.executable, '-B', '-c', src, state], capture_output=True, text=True)
                return p.returncode, p.stdout
            code, out = run('open')
            self.assertEqual(code, 0)
            self.assertIn('first run', out)
            self.assertFalse((t / 'r.md').exists())
            self.assertEqual(run('open')[0], 0)
            code, out = run('closed')
            self.assertEqual(code, 1)
            self.assertIn('CHANGED', out)
            self.assertIn('issues/7', (t / 'r.md').read_text())


if __name__ == '__main__':
    unittest.main(verbosity=2)
