#!/usr/bin/env python3
"""scripts/workflow_check.py: an outside tool that is not pinned to one exact version is named (0.7.55).
Run: python3 -B tests/test_workflow_check.py"""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import workflow_check as W


class Pinned(unittest.TestCase):
    def test_loose_tools_are_named(self):
        text = '\n'.join(['      - uses: actions/checkout@v4', '      - uses: actions/checkout@' + 'a' * 40 + ' # v4.4.0', '      - uses: ./here',
                          '        run: npx --yes oxlint scripts', '        run: npx --yes oxlint@1.99.0 scripts', '        run: pip install --quiet Pillow && true',
                          '        run: python3 -m pip install --quiet ruff==0.15.0', '      # - uses: old/one@v1'])
        self.assertEqual([x.split(' is ')[0].split(' has ')[0] for x in W.loose(text)], ['actions/checkout@v4', 'npx oxlint', 'pip package Pillow'])

    def test_every_workflow_of_ours(self):
        for f in sorted((ROOT / '.github/workflows').glob('*.yml')):
            self.assertEqual(W.loose(f.read_text(encoding='utf-8')), [], f.name)


if __name__ == '__main__':
    unittest.main()
