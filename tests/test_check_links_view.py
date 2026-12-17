"""Block explorer pages for readers (network.view_url) are not evidence: a timeout, connection error, 401, 403, 429 or 5xx on one is a
warning and never fails a run; a 404, a 410 or a host name that does not exist still fails; a link that is also a source keeps the
rules for sources. The daily patrol lists a soft failure in its issue only when it failed on an earlier day's run too."""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(os.environ.get('PQ_ROOT') or Path(__file__).resolve().parents[1])
sys.path.insert(0, str(ROOT / 'scripts'))
import check_links as C  # noqa: E402

DATA = {'chains.json': json.dumps({'chains': [{'network': {'view_url': 'https://scan.example/', 'check': {'view_url': 'https://other.example/', 'url': 'https://api.example/'}}},
                                              {'network': {'view_url': 'https://both.example/'}, 'sources': ['https://both.example/']}]}),
        'sources.json': json.dumps({'a': 'https://both.example/'})}
READ = lambda n: DATA.get(n)  # noqa: E731


class ViewOnly(unittest.TestCase):
    def test_only_links_used_nowhere_else_count(self):
        self.assertEqual(C.view_only(READ), {'https://scan.example/', 'https://other.example/'})

    def test_soft_answers(self):
        for r in [(0, 'URLError: <urlopen error timed out>'), (0, 'URLError: <urlopen error [Errno 111] Connection refused>'), (401, ''), (403, ''), (429, ''), (500, ''), (503, '')]:
            self.assertTrue(C.is_soft(*r), r)

    def test_hard_answers(self):
        for r in [(404, ''), (410, ''), (400, ''), (0, 'URLError: <urlopen error [Errno -2] Name or service not known>'), (0, 'URLError: <urlopen error [Errno 8] nodename nor servname provided, or not known>')]:
            self.assertFalse(C.is_soft(*r), r)

    def test_take_soft_leaves_the_rest_to_the_normal_rules(self):
        res = {'https://scan.example/': (403, ''), 'https://other.example/': (404, ''), 'https://both.example/': (403, ''), 'https://ok.example/': (200, '')}
        soft = C.take_soft(res, {'https://scan.example/', 'https://other.example/'})
        self.assertEqual([u for u, _, _ in soft], ['https://scan.example/'])
        self.assertEqual(sorted(res), ['https://both.example/', 'https://ok.example/', 'https://other.example/'])


class Patrol(unittest.TestCase):
    soft = [('https://scan.example/', 403, '')]

    def test_first_day_is_remembered_not_listed(self):
        entering, kept = C.judge_soft(self.soft, {}, '2026-12-16')
        self.assertEqual(entering, [])
        self.assertEqual(kept, {'https://scan.example/': '2026-12-16'})

    def test_a_second_day_is_listed_and_keeps_its_first_day(self):
        entering, kept = C.judge_soft(self.soft, {'view_soft': {'https://scan.example/': '2026-12-16'}}, '2026-12-17')
        self.assertEqual([u for u, _, _ in entering], ['https://scan.example/'])
        self.assertEqual(kept['https://scan.example/'], '2026-12-16')

    def test_a_rerun_the_same_day_does_not_list(self):
        entering, _ = C.judge_soft(self.soft, {'view_soft': {'https://scan.example/': '2026-12-16'}}, '2026-12-16')
        self.assertEqual(entering, [])

    def test_a_link_that_opens_again_is_forgotten(self):
        _, kept = C.judge_soft([], {'view_soft': {'https://scan.example/': '2026-12-16'}}, '2026-12-17')
        self.assertEqual(kept, {})

    def test_the_state_file_keeps_its_other_keys(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 's.json'
            f.write_text(json.dumps({'about': 'x', 'sources': {'a': 'b'}}), encoding='utf-8')
            C.write_state(f, {'https://scan.example/': '2026-12-16'})
            self.assertEqual(json.loads(f.read_text())['sources'], {'a': 'b'})
            C.write_state(f, {})
            self.assertNotIn('view_soft', json.loads(f.read_text()))


if __name__ == '__main__':
    unittest.main()
