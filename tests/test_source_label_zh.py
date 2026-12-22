#!/usr/bin/env python3
"""A source label the data writes the same in both languages ("GitHub · owner/repo · file") gets its Chinese form from the build,
the way the page names a repository elsewhere (12-22 audit: six such labels read in English on Chinese pages)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import build_site


class SourceLabelZh(unittest.TestCase):
    def test_github_label(self):
        got = build_site.source_label_zh({'en': 'GitHub · tidecoin/tidecoin · README.md', 'zh': 'GitHub · tidecoin/tidecoin · README.md'})
        self.assertEqual(got['en'], 'GitHub · tidecoin/tidecoin · README.md')
        self.assertEqual(got['zh'], 'GitHub 代码库 tidecoin/tidecoin · README.md')

    def test_a_written_chinese_label_is_kept(self):
        label = {'en': 'Mainnet transaction 1fc216…', 'zh': '主网交易 1fc216…'}
        self.assertEqual(build_site.source_label_zh(label), label)
        self.assertIsNone(build_site.source_label_zh(None))


if __name__ == '__main__':
    unittest.main()
