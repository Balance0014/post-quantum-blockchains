"""scripts/validate.py: the "For holders" sentences are tied to the stage they were written for (offline).

    python3 -B tests/test_holder_stage.py
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import validate as V  # noqa: E402


class HolderStage(unittest.TestCase):
    def test_a_moved_stage_is_reported(self):
        self.assertEqual(len(V.holder_stage_errors([{'id': 'a', 'stage': 4}], {'a': {'stage': 3}})), 1)
        self.assertEqual(len(V.holder_stage_errors([{'id': 'a', 'stage': 4}], {'a': {}})), 1)

    def test_the_same_stage_passes(self):
        self.assertEqual(V.holder_stage_errors([{'id': 'a', 'stage': 4}], {'a': {'stage': 4}}), [])


if __name__ == '__main__':
    unittest.main()
