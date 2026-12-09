"""A stage change must carry the text that names a stage with it (0.7.4, 12-09: Cardano moved to stage 2 while its next
step still said "would mean stage 2" and its edge case still said "-> stage 1"). scripts/validate.py stage_text_errors.

  python3 -B tests/test_stage_text.py
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import validate as V  # noqa: E402


def chain(stage, nxt):
    return {'id': 'x', 'stage': stage, 'four': {'next': {'en': nxt, 'zh': ''}}}


class StageText(unittest.TestCase):
    def test_next_step_must_be_ahead(self):
        self.assertTrue(V.stage_text_errors([chain(2, 'A merged CIP would mean stage 2.')], {}, {}))
        self.assertFalse(V.stage_text_errors([chain(2, 'Running on a testnet would mean stage 3.')], {}, {}))

    def test_chinese_and_holders(self):
        self.assertTrue(V.stage_text_errors([chain(4, '')], {'x': {'signal': {'zh': '主网可选，即到阶段 4。'}}}, {}))

    def test_edge_case_heading_matches(self):
        edge = {'sections': [{'id': 'x', 'h': {'en': 'X: a merged proposal → stage 1', 'zh': 'X：已合并 →阶段 2'}}]}
        self.assertEqual(len(V.stage_text_errors([chain(2, '')], {}, edge)), 1)


if __name__ == '__main__':
    unittest.main()
