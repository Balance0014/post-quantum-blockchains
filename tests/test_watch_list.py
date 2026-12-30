#!/usr/bin/env python3
"""A line of "Watch for" on a chain page can be read by itself: none opens with a word that points back to another line ("It has no date.", "它没有定日期").

0.7.61 set these sentences one a line, and 60 of them lost what "it" was. app.js keeps such a sentence on the line of the one before it; a first
sentence has none before it, so its own words must name the thing (data/chains.json, note).

  python3 -B tests/test_watch_list.py"""
import json
import re
import unittest
from html import unescape
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parent.parent
BACK = {'zh/': re.compile('^(?:它|他们|这(?!里)|该|其(?!他|余)|此(?!前)|所以|因此|但|不过|而|并且|也|后者|前者|两者|两种说法|两份|届时)'),
        '': re.compile(r'^(?:It|Its|They|Their|These|Those|Both|But|However|So|This(?! page)|Neither (?:is|has|of|can)|Either|The two (?:drafts|pull requests))\b')}


class WatchList(unittest.TestCase):
    def test_each_line_stands_alone(self):
        site, bad, seen = Path(built.site()), [], 0
        for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']:
            for pre, back in BACK.items():
                m = re.search(r'<ul class="nt-b">(.*?)</ul>', (site / pre / 'chains' / c['id'] / 'index.html').read_text(encoding='utf-8'), re.S)
                for li in re.findall(r'<li(?![^>]*more-n)[^>]*>(.*?)</li>', m[1], re.S) if m else []:
                    t = unescape(re.sub(r'<[^>]+>', '', li)).strip()
                    seen += 1
                    if back.search(t):
                        bad.append(f"{pre}{c['id']}: {t[:80]}")
        self.assertGreater(seen, 300)
        self.assertEqual(bad, [])


if __name__ == '__main__':
    unittest.main()
