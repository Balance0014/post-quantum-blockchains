#!/usr/bin/env python3
"""0.7.29: no credit line (@balance0014) on the cards in the home page and chain pages; it stays inside saved and shared images, the copy-and-paste
citation panels, and the footer. 0.7.31 (P206): the one other place is the faint watermark inside a chart's plot area, which every such chart has
(tests/e2e/controls.spec.js); it is taken out before the cards are read. And recent_work shows for 45 days only."""
import html
import importlib.util
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class CardCredit(unittest.TestCase):
    def test_cards_carry_no_credit_line(self):
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / 'post-quantum-blockchains'
            subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(out)], check=True, capture_output=True)
            bad = []
            for rel in ('index.html', 'zh/index.html', 'chains/solana/index.html', 'zh/chains/solana/index.html', 'chains/bitcoin/index.html', 'chains/qrl/index.html'):
                page = (out / rel).read_text(encoding='utf-8')
                page = re.sub(r'<script.*?</script>|<style.*?</style>|<head>.*?</head>|<footer.*?</footer>|<pre.*?</pre>|<nav.*?</nav>', '', page, flags=re.S)
                page = re.sub(r'\s(data-d|alt|title|aria-label|data-tip)="[^"]*"', '', page)
                page = re.sub(r'<svg class="wm-c".*?</svg>|<text class="wm-c-svg".*?</text>', '', page, flags=re.S)
                if '@balance0014' in html.unescape(page):
                    bad.append(rel)
            self.assertEqual([], bad)

    def test_recent_work_shows_for_45_days(self):
        spec = importlib.util.spec_from_file_location('bs', ROOT / 'scripts/build_site.py')
        bs = importlib.util.module_from_spec(spec)
        sys.path.insert(0, str(ROOT / 'scripts'))
        spec.loader.exec_module(bs)
        rw = {'date': '2026-12-01', 'en': 'New release fixes wallet sync.', 'zh': '新版本修复了钱包同步。', 'url': 'https://example.com/x'}
        self.assertEqual(rw, bs.recent_work({'recent_work': rw}, '2026-12-22'))
        self.assertEqual(rw, bs.recent_work({'recent_work': rw}, '2027-01-15'))  # day 45
        self.assertIsNone(bs.recent_work({'recent_work': rw}, '2027-01-16'))
        self.assertIsNone(bs.recent_work({}, '2026-12-22'))


if __name__ == '__main__':
    unittest.main()
