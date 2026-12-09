"""The patrol's "latest release" (0.7.4, 12-09): the release GitHub marks "Latest"; a name with pre / alpha / beta / rc never
counts. The newest release by date picked BNB Chain's pre-alpha and an old Bitcoin maintenance line (30.x) before.

  python3 -B tests/test_patrol_release.py
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import patrol  # noqa: E402


def rel(tag, date, pre=False, name=None):
    return {'tag_name': tag, 'name': name or tag, 'published_at': f'{date}T00:00:00Z', 'created_at': f'{date}T00:00:00Z',
            'draft': False, 'prerelease': pre}


class LatestRelease(unittest.TestCase):
    def run_with(self, releases, latest):
        def gh(path):
            if path.endswith('/releases/latest'):
                if latest is None:
                    raise RuntimeError('404')
                return latest, None
            if '/releases?' in path:
                return releases, None
            if path.startswith('repos/') and path.count('/') == 2:
                return {'default_branch': 'main'}, None
            return [], None
        old_gh, old_count = patrol.gh, patrol.count_commits
        patrol.gh, patrol.count_commits = gh, lambda repo, since: (0, 0)
        try:
            return patrol.code_activity('o/r', '2026-09-01T00:00:00Z')
        finally:
            patrol.gh, patrol.count_commits = old_gh, old_count

    def test_github_latest_wins_over_a_newer_maintenance_line(self):
        out = self.run_with([rel('v30.2', '2026-12-05'), rel('v31.0', '2026-11-20')], rel('v31.0', '2026-11-20'))
        self.assertEqual((out['release'], out['release_date'], out['prerelease']), ('v31.0', '2026-11-20', False))

    def test_pre_alpha_never_counts(self):
        out = self.run_with([rel('v1.6.0-pre-alpha', '2026-12-04'), rel('v1.5.2', '2026-10-01')], rel('v1.6.0-pre-alpha', '2026-12-04'))
        self.assertEqual(out['release'], 'v1.5.2')

    def test_rc_beta_and_prerelease_flag_skipped_without_a_latest(self):
        out = self.run_with([rel('v2.0.0-rc2', '2026-12-04'), rel('v2.0.0-beta.1', '2026-11-30'), rel('v1.9.0', '2026-11-01', pre=True),
                             rel('v1.8.1', '2026-10-01')], None)
        self.assertEqual(out['release'], 'v1.8.1')

    def test_words_that_only_contain_the_letters_are_fine(self):
        for tag in ('v1.0.0', 'release-2', 'arc-1.0', 'Preview 2'):
            self.assertIsNone(patrol.UNSTABLE.search(tag), tag)
        for tag in ('v28.0rc1', 'v3.1-alpha', 'v1.0.0-RC.2', 'v1.6.0-pre-alpha'):
            self.assertIsNotNone(patrol.UNSTABLE.search(tag), tag)


if __name__ == '__main__':
    unittest.main()
