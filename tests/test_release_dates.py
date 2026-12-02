#!/usr/bin/env python3
"""The offline part of scripts/release_dates.py on fixtures: a release milestone needs a date, a code line must be pinned
to a commit, a stale EVENT_DATED entry is reported, and a chainparams line is placed in the right params class."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import release_dates as R  # noqa: E402

PARAMS = '''#include <chainparams.h>
class CMainParams : public CChainParams {
public:
    CMainParams() {
        consensus.PQRulesHeight = 0;
    }
};
class CTestNetParams : public CChainParams {
public:
    CTestNetParams() {
        consensus.PQRulesHeight = 0;
    }
};
'''


def chain(*ms):
    return [{'id': 'x', 'milestones': list(ms)}]


class Offline(unittest.TestCase):
    def setUp(self):
        self.saved = dict(R.EVENT_DATED)
        R.EVENT_DATED.clear()

    def tearDown(self):
        R.EVENT_DATED.clear()
        R.EVENT_DATED.update(self.saved)

    def test_release_without_date(self):
        bad = R.offline_problems(chain({'name': 'Release v1', 'date': None, 'source_url': 'https://github.com/o/r/releases/tag/v1'}))
        self.assertEqual(len(bad), 1)
        self.assertIn('no date', bad[0])

    def test_release_with_date_is_fine(self):
        self.assertEqual(R.offline_problems(chain({'name': 'Release v1', 'date': '2026-10-23', 'source_url': 'https://github.com/o/r/releases/tag/v1'})), [])

    def test_line_on_a_branch(self):
        bad = R.offline_problems(chain({'name': 'Code', 'date': None, 'source_url': 'https://github.com/o/r/blob/main/src/a.cpp#L10'}))
        self.assertEqual(len(bad), 1)
        self.assertIn('branch "main"', bad[0])

    def test_line_on_a_commit_is_fine(self):
        self.assertEqual(R.offline_problems(chain({'name': 'Code', 'date': None, 'source_url': 'https://github.com/o/r/blob/5edd438a/src/a.cpp#L10'})), [])

    def test_stale_exemption(self):
        R.EVENT_DATED[('x', '2026-01-01', 'https://github.com/o/r/releases/tag/v9')] = 'gone'
        bad = R.offline_problems(chain())
        self.assertEqual(len(bad), 1)
        self.assertIn('matches no milestone', bad[0])

    def test_exemption_in_use(self):
        u = 'https://github.com/o/r/releases/tag/v1'
        R.EVENT_DATED[('x', '2026-01-01', u)] = 'mainnet start'
        self.assertEqual(R.offline_problems(chain({'name': 'Mainnet starts', 'date': '2026-01-01', 'source_url': u})), [])


class ParamsClass(unittest.TestCase):
    def test_mainnet_line(self):
        self.assertEqual(R.enclosing_class(PARAMS, 5), 'CMainParams')

    def test_testnet_line(self):
        self.assertEqual(R.enclosing_class(PARAMS, 11), 'CTestNetParams')

    def test_before_any_class(self):
        self.assertIsNone(R.enclosing_class(PARAMS, 1))

    def test_url_pattern(self):
        m = R.PARAMS_URL.match('https://github.com/pqch-core/pqch/blob/5edd438a542813c85171dc6176bddcbd04f8f700/src/kernel/chainparams.cpp#L141')
        self.assertEqual((m.group(1), m.group(3), m.group(4)), ('pqch-core/pqch', 'src/kernel/chainparams.cpp', '141'))


if __name__ == '__main__':
    unittest.main(verbosity=2)
