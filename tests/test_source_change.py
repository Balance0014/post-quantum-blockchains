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
        self.assertEqual(k['https://github.com/a/b/pull/3'], ('pull', ('a/b', '3')))
        self.assertEqual(len(k), 5)  # code lines, X and other pages are not followed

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


class PullRequests(unittest.TestCase):
    """12-16: a state change of a pull request we cite (a number assigned, a merge, ready for review) needs its own dated row."""
    PR = {'state': 'open', 'merged_at': None, 'draft': False, 'title': 'BIP draft: SHRINCS: a hash-based semi-stateful signature scheme'}

    def test_pull_line(self):
        self.assertEqual(S.pull_line(self.PR), 'open|ready|BIP draft: SHRINCS: a hash-based semi-stateful signature scheme')
        self.assertEqual(S.pull_line(dict(self.PR, draft=True)).split('|')[1], 'draft')
        self.assertEqual(S.pull_line(dict(self.PR, state='closed', merged_at='2026-12-14T10:55:32Z')).split('|')[0], 'merged')
        self.assertEqual(S.pull_line(dict(self.PR, state='closed')).split('|')[0], 'closed')
        self.assertEqual(S.pull_line(dict(self.PR, comments=40, title='T | x')), 'open|ready|T | x')  # comments are not followed

    def test_bip_363_number_assignment_is_a_rename(self):
        before = S.pull_line(self.PR)
        after = S.pull_line(dict(self.PR, title='BIP 363: SHRINCS: a hash-based semi-stateful signature scheme'))
        self.assertEqual(S.events('pull', before, after), ['renamed'])
        text = S.report_text([('https://github.com/bitcoin/bips/pull/2407', before, after)],
                             {'https://github.com/bitcoin/bips/pull/2407': ('pull', ('bitcoin/bips', '2407'))}, [])
        self.assertIn('renamed: needs its own dated entry', text)
        self.assertIn('BIP 363: SHRINCS', text)

    def test_merge_close_reopen_and_ready(self):
        o = S.pull_line(self.PR)
        self.assertEqual(S.events('pull', o, S.pull_line(dict(self.PR, state='closed', merged_at='2026-12-16T04:55:16Z'))), ['merged'])
        self.assertEqual(S.events('pull', o, S.pull_line(dict(self.PR, state='closed'))), ['closed'])
        self.assertEqual(S.events('pull', S.pull_line(dict(self.PR, state='closed')), o), ['reopened'])
        self.assertEqual(S.events('pull', S.pull_line(dict(self.PR, draft=True)), o), ['marked ready for review'])
        self.assertEqual(S.events('pull', o, S.pull_line(dict(self.PR, draft=True))), ['turned back into a draft'])
        self.assertEqual(S.events('pull', o, o), [])

    def test_an_issue_rename_and_other_kinds(self):
        a, b = 'open|None|CIP-???? | ML-DSA-44 KES Leaf', 'open|None|CIP-0213? | ML-DSA-44 KES Leaf'
        self.assertEqual(S.events('issue', a, b), ['renamed'])
        self.assertEqual(S.events('release', a, b), [])
        self.assertEqual(S.events('proposal', 'Draft', 'Review'), [])
        text = S.report_text([('u', 'Draft', 'Review')], {'u': ('proposal', ('a/b', 'p.md'))}, [])
        self.assertNotIn('needs its own dated entry', text)

    def test_extra_sources_and_one_address_per_pull_request(self):
        c = {'id': 'x', 'milestones': [{'source_url': 'https://github.com/a/b/pull/1594#issuecomment-5',
                                         'extra_sources': ['https://github.com/a/b/pull/1595', {'url': 'https://github.com/a/b/pull/1596/files'},
                                                           'https://github.com/a/b/pull/1594']}]}
        self.assertEqual(sorted(S.kinds([c])), ['https://github.com/a/b/pull/1594', 'https://github.com/a/b/pull/1595',
                                                 'https://github.com/a/b/pull/1596'])

    def test_a_later_run_reports_a_rename(self):
        import subprocess
        import tempfile
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            (t / 'chains.json').write_text(json.dumps({'chains': [chain('https://github.com/bitcoin/bips/pull/2407')]}))
            src = ("import sys, json; sys.path.insert(0, %r); import patrol, source_change as S\n"
                   "patrol.gh_token = lambda: None\n"
                   "title = sys.argv[1]\n"
                   "patrol.gh = lambda p: ({'state': 'open', 'merged_at': None, 'draft': False, 'title': title}, {})\n"
                   "sys.argv = ['x', '--write', '--data', %r, '--state', %r, '--report', %r]\n"
                   "sys.exit(S.main())\n") % (str(ROOT / 'scripts'), str(t / 'chains.json'), str(t / 'state.json'), str(t / 'r.md'))

            def run(title):
                p = subprocess.run([sys.executable, '-B', '-c', src, title], capture_output=True, text=True)
                return p.returncode, p.stdout
            self.assertEqual(run('BIP draft: SHRINCS')[0], 0)
            code, out = run('BIP 363: SHRINCS')
            self.assertEqual(code, 1)
            self.assertIn('BIP 363', out)
            self.assertIn('needs its own dated entry', (t / 'r.md').read_text())


if __name__ == '__main__':
    unittest.main(verbosity=2)
