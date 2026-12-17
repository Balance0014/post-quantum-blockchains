"""A partial patrol run (--only) must not make the chains it did not read look freshly checked."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import patrol


class PartialRun(unittest.TestCase):
    def run_patrol(self, *argv):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root / 'data').mkdir()
            net = {'kind': 'x', 'probe': None, 'no_probe_reason': 'none'}
            chains = [{'id': i, 'name': {'en': i, 'zh': i}, 'network': net} for i in ('a', 'b')]
            (root / 'data/chains.json').write_text(json.dumps({'chains': chains}))
            old = {'checked_at_utc': '2026-12-16T15:35:23Z', 'window_start': '2026-09-17', 'chains': {'a': {'mark': 1}, 'b': {'mark': 1}}}
            (root / 'data/network.json').write_text(json.dumps(old))
            with mock.patch.object(patrol, 'ROOT', root), mock.patch.object(patrol, 'gh_token', lambda: ''), \
                    mock.patch.object(patrol, 'threshold_minutes', lambda c: 60), mock.patch.object(patrol, 'status', lambda e: 'unknown'), \
                    mock.patch.object(patrol, 'changes', lambda *a: []), mock.patch.object(sys, 'argv', ['patrol.py', *argv]):
                patrol.main()
            return json.loads((root / 'data/network.json').read_text())

    def test_only_keeps_the_full_run_time(self):
        got = self.run_patrol('--only', 'a')
        self.assertEqual((got['checked_at_utc'], got['window_start']), ('2026-12-16T15:35:23Z', '2026-09-17'))
        self.assertIn('mark', got['chains']['b'])
        self.assertNotIn('mark', got['chains']['a'])

    def test_full_run_moves_it(self):
        self.assertGreater(self.run_patrol()['checked_at_utc'], '2026-12-16T15:35:23Z')


if __name__ == '__main__':
    unittest.main()
