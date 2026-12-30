#!/usr/bin/env python3
"""A chain whose network status is unknown never shows its last block as the latest (12-22 audit): the chain page and the status dot
call it "Last block read (not current)" and say how many days before the check it was, in both languages."""
import re
import unittest
from pathlib import Path

APP = (Path(__file__).resolve().parents[1] / 'scripts' / 'site' / 'app.js').read_text(encoding='utf-8')


class UnknownBlock(unittest.TestCase):
    def test_both_languages_have_the_words(self):
        for key in ('blk_old', 'blk_ago', 'blocks_old'):
            self.assertEqual(len(re.findall(rf'\b{key}:', APP)), 2, key)

    def test_page_and_dot_use_them(self):
        self.assertIn('old = oldDays(c);', APP)
        self.assertIn('old ? L("blk_old") : T(c.net.hname) || L("blk_l")', APP)
        self.assertIn('old ? (lang === "zh" ? "，" : ", ") + L("blk_ago")(old, fmtDate(q)) : ""', APP)  # 0.7.61: the days and the day of the check, in the same brackets
        self.assertIn('L("blocks_old")(blkT(b.t), oldDays(c))', APP)

    def test_only_the_unknown_status_with_a_day_old_block(self):
        self.assertIn('(c.net.st0 || c.net.status) === "unknown" && c.net.block.ok && c.net.block.age >= 1440', APP)


if __name__ == '__main__':
    unittest.main()
