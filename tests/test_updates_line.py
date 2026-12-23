#!/usr/bin/env python3
"""The home page's Updates box says what happened in plain words (12-22 phone review: Aptos read only "Feature 107"): every line it
shows has at least three words (six characters in Chinese) and is not just an id, in both languages. A milestone's `news` sentence is
used when it has one."""
import html
import re
import sys
import unittest
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parents[1]


class UpdatesLine(unittest.TestCase):
    def test_every_line_says_something(self):
        out = built.site()
        for lang, rel in (('en', 'index.html'), ('zh', 'zh/index.html')):
            page = (out / rel).read_text(encoding='utf-8')
            lines = [html.unescape(x) for x in re.findall(r'<span class="lps-t"[^>]*>(.*?)</span>', page)]
            self.assertTrue(lines, f'{lang}: the Updates box has lines')
            for s in lines:
                self.assertFalse(re.fullmatch(r'[\w .-]*\d+', s) and len(s.split()) < 3, f'{lang}: only an id: {s}')
                if lang == 'en':
                    self.assertGreaterEqual(len(s.split()), 3, f'en: too short: {s}')
                else:
                    self.assertGreaterEqual(len(s), 6, f'zh: too short: {s}')

    def test_the_short_form_uses_news(self):
        src = (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')
        self.assertIn('e.news && T(e.news)', src)
        self.assertIn("'news': t.get('news')", (ROOT / 'scripts/build_site.py').read_text(encoding='utf-8'))


if __name__ == '__main__':
    unittest.main()
