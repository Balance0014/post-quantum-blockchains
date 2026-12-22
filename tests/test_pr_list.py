"""scripts/pr_list.py (patrol, 12-22): pull requests from the plain listing of GitHub, GitLab and Gitea. Offline."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import patrol  # noqa: E402
import pr_list as P  # noqa: E402


def gh(n, updated, created='2026-12-01T00:00:00Z', merged=None):
    return {'html_url': f'https://github.com/o/r/pull/{n}', 'number': n, 'title': f't{n}', 'body': None, 'state': 'closed' if merged else 'open', 'draft': False, 'created_at': created,
            'updated_at': updated, 'closed_at': merged, 'user': None, 'merged_at': merged, 'base': {'ref': 'main', 'repo': {'default_branch': 'main'}}, 'author_association': 'MEMBER'}


class Listing(unittest.TestCase):
    def setUp(self):
        self.real, self.realhttp, self.realtoken, self.paths = patrol.gh, patrol.http, patrol.TOKEN, []
        P._ready.clear()

    def tearDown(self):
        patrol.gh, patrol.http, patrol.TOKEN = self.real, self.realhttp, self.realtoken
        P._ready.clear()

    def pages(self, *pages):
        def fake(path):
            self.paths.append(path)
            n = int(path.rsplit('page=', 1)[1])
            return (pages[n - 1] if n <= len(pages) else []), {}
        patrol.gh = fake

    def test_it_stops_at_the_first_one_older_than_the_window(self):
        self.pages([gh(3, '2026-12-22T00:00:00Z'), gh(2, '2026-12-20T00:00:00Z'), gh(1, '2026-12-18T00:00:00Z')])
        self.assertEqual([p['number'] for p in P.listing('o/r', '2026-12-20')], [3, 2])

    def test_it_reads_the_next_page_and_drops_a_repeat(self):
        first = [gh(1000 - i, '2026-12-22T00:00:00Z') for i in range(P.PER_PAGE)]
        self.pages(first, [first[-1], gh(5, '2026-12-21T00:00:00Z'), gh(4, '2026-12-01T00:00:00Z')])
        self.assertEqual(len(P.listing('o/r', '2026-12-20')), P.PER_PAGE + 1)
        self.assertEqual(len(self.paths), 2)

    def test_a_listing_that_never_ends_is_an_error_not_a_short_answer(self):
        self.pages(*[[gh(p * 1000 + i, '2026-12-22T00:00:00Z') for i in range(P.PER_PAGE)] for p in range(P.MAX_PAGES + 1)])
        with self.assertRaises(RuntimeError):
            P.listing('o/r', '2026-12-20')

    def test_by_creation_date_an_old_one_touched_today_ends_the_reading(self):
        self.pages([gh(3, '2026-12-22T00:00:00Z', '2026-12-21T00:00:00Z'), gh(1, '2026-12-22T00:00:00Z', '2026-11-01T00:00:00Z')])
        self.assertEqual([p['number'] for p in P.listing('o/r', '2026-12-20', by='created')], [3])
        self.assertIn('sort=created', self.paths[0])

    def test_the_merge_the_branch_and_the_author_come_with_it(self):
        self.pages([gh(3, '2026-12-22T00:00:00Z', merged='2026-12-21T00:00:00Z')])
        p = P.listing('o/r', '2026-12-20')[0]
        self.assertEqual((p['pull_request']['merged_at'], p['base'], p['default_branch'], p['author_association'], p['user']['login'], p['body']),
                         ('2026-12-21T00:00:00Z', 'main', 'main', 'MEMBER', '', ''))

    def batch(self, answer):
        patrol.TOKEN = 't'
        def fake(url, method='GET', body=None, headers=None, timeout=0):
            self.paths.append(body['query'])
            if isinstance(answer, Exception):
                raise answer
            return json.dumps({'data': answer}), {}
        patrol.http = fake

    @staticmethod
    def node(n, day, state='OPEN'):
        return {'url': f'https://github.com/o/r/pull/{n}', 'number': n, 'title': f't{n}', 'state': state, 'isDraft': False, 'createdAt': f'{day}T00:00:00Z', 'updatedAt': f'{day}T00:00:00Z',
                'closedAt': None, 'mergedAt': f'{day}T00:00:00Z' if state == 'MERGED' else None, 'baseRefName': 'dev', 'authorAssociation': 'MEMBER', 'author': None}

    def test_many_repositories_are_read_in_one_request_and_not_asked_for_again(self):
        repo = lambda *nodes, more=False: {'defaultBranchRef': {'name': 'dev'}, 'pullRequests': {'pageInfo': {'hasNextPage': more}, 'nodes': list(nodes)}}
        self.batch({'r0': repo(self.node(2, '2026-12-21', 'MERGED'), self.node(1, '2026-12-01'), more=True), 'r1': repo(), 'r2': repo(self.node(9, '2026-12-22'), more=True), 'r3': None})
        self.pages([gh(77, '2026-12-22T00:00:00Z'), gh(1, '2026-12-01T00:00:00Z')])
        P.prefetch(['o/a', 'o/b', 'o/c', 'o/d'])
        self.assertEqual(len(self.paths), 1)
        p = P.listing('o/a', '2026-12-20')
        self.assertEqual([(x['number'], x['state'], x['pull_request']['merged_at'][:10], x['base'], x['default_branch'], x['user']['login']) for x in p], [(2, 'closed', '2026-12-21', 'dev', 'dev', '')])
        self.assertEqual(P.listing('O/B', '2026-12-20'), [])  # no pull request at all: that is all of them
        self.assertEqual(len(self.paths), 1)
        # the newest ones do not reach back to the window's start, or the repository gave nothing: the plain listing is read
        self.assertEqual([x['number'] for x in P.listing('o/c', '2026-12-20')], [77])
        self.assertEqual([x['number'] for x in P.listing('o/d', '2026-12-20')], [77])
        self.assertEqual(len(self.paths), 3)

    def test_a_failed_batch_falls_back_to_the_plain_listing(self):
        self.batch(RuntimeError('HTTP Error 502'))
        self.pages([gh(77, '2026-12-22T00:00:00Z')])
        P.prefetch(['o/a'])
        self.assertEqual([x['number'] for x in P.listing('o/a', '2026-12-20')], [77])

    def test_a_repository_without_pull_requests_is_read_by_its_commits(self):
        def fake(path):
            if '/pulls' in path:
                raise RuntimeError('HTTPError: HTTP Error 404: Not Found')
            if '/commits' in path:
                return [{'sha': 'abcdef0123', 'html_url': 'https://github.com/o/r/commit/abcdef0123', 'author': None, 'commit': {'message': 'add ML-DSA-65\n\nmore', 'committer': {'date': '2026-12-21T00:00:00Z'}}}], {}
            return {'has_pull_requests': self.has}, {}
        patrol.gh, self.has = fake, False
        p = P.listing('o/r', '2026-12-20')[0]
        self.assertEqual((p['title'], p['number'], p['pull_request']['merged_at'][:10], p['base'] == p['default_branch']), ('add ML-DSA-65', 'abcdef0', '2026-12-21', True))
        self.has = True  # any other 404 is still a repository that was not read
        with self.assertRaises(RuntimeError):
            P.listing('o/r', '2026-12-20')

    def test_gitlab_has_the_same_shape(self):
        def fake(url):
            self.paths.append(url)
            if 'merge_requests' in url:
                return json.dumps([{'web_url': 'https://gitlab.com/o/r/-/merge_requests/7', 'iid': 7, 'title': 't', 'description': None, 'state': 'merged', 'created_at': '2026-12-20T00:00:00Z',
                                    'updated_at': '2026-12-22T00:00:00Z', 'merged_at': '2026-12-22T00:00:00Z', 'closed_at': None, 'author': {'username': 'a'}, 'target_branch': 'develop'}]), {}
            return json.dumps({'default_branch': 'develop'}), {}
        patrol.http = fake
        p = P.listing('o/r', '2026-12-20', 'gitlab.com')[0]
        self.assertEqual((p['state'], p['pull_request']['merged_at'][:10], p['base'], p['default_branch']), ('closed', '2026-12-22', 'develop', 'develop'))
        self.assertIn('gitlab.com/api/v4/projects/o%2Fr/merge_requests', self.paths[0])


if __name__ == '__main__':
    unittest.main(verbosity=2)
