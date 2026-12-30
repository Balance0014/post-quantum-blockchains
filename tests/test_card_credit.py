#!/usr/bin/env python3
"""0.7.29: no credit line (@balance0014) on the cards in the home page and chain pages; it stays inside saved and shared images, the copy-and-paste
citation panels, and the footer. 0.7.31 (P206): the one other place is the faint watermark inside a chart's plot area, which every such chart has
(tests/e2e/controls.spec.js); it is taken out before the cards are read."""
import html
import re
import sys
import unittest
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parents[1]


class CardCredit(unittest.TestCase):
    def test_cards_carry_no_credit_line(self):
        out = built.site()
        bad = []
        for rel in ('index.html', 'zh/index.html', 'chains/solana/index.html', 'zh/chains/solana/index.html', 'chains/bitcoin/index.html', 'chains/qrl/index.html'):
            page = (out / rel).read_text(encoding='utf-8')
            page = re.sub(r'<script.*?</script>|<style.*?</style>|<head>.*?</head>|<footer.*?</footer>|<pre.*?</pre>|<nav.*?</nav>', '', page, flags=re.S)
            page = re.sub(r'\s(data-d|alt|title|aria-label|data-tip)="[^"]*"', '', page)
            page = re.sub(r'<svg class="wm-c".*?</svg>|<text class="wm-c-svg".*?</text>', '', page, flags=re.S)
            if '@balance0014' in html.unescape(page):
                bad.append(rel)
        self.assertEqual([], bad)


if __name__ == '__main__':
    unittest.main()
