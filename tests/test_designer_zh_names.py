#!/usr/bin/env python3
"""A designer's Chinese name is shown on the site only when it has a source page. Every entry of data/nist-signature-people-zh.json
that carries a "source" must give an http(s) address and a name in Chinese characters; the build reads the same rule.

  python3 -B tests/test_designer_zh_names.py
"""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CJK = re.compile(r'^[一-鿿·]{2,6}$')


class ZhNames(unittest.TestCase):
    def test_a_shown_name_has_a_source_and_characters(self):
        names = json.loads((ROOT / 'data' / 'nist-signature-people-zh.json').read_text(encoding='utf-8'))['names']
        shown = {k: v for k, v in names.items() if v.get('source')}
        self.assertGreaterEqual(len(shown), 7)
        for k, v in shown.items():
            self.assertRegex(v['source'], r'^https?://', k)
            self.assertRegex(v.get('zh', ''), CJK, k)


if __name__ == '__main__':
    unittest.main()
