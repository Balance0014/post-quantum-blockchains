#!/usr/bin/env python3
"""0.7.63: a length in the signature table stands under "Public key" or "Signature", never bare under a name ("SHRINCS 48 B, 548-4615 B, 5777 B").

  python3 -B tests/test_sig_table_bytes.py"""
import re
import unittest
from html import unescape
from pathlib import Path

import built  # tests/built.py: the one built site


class Bytes(unittest.TestCase):
    def test_every_length_says_what_it_is_the_length_of(self):
        site, bad, rows = Path(built.site()), [], 0
        for f in sorted(site.glob('chains/*/index.html')) + sorted(site.glob('zh/chains/*/index.html')):
            for r in re.findall(r'<tr class="sig-r"><td>(.*?)</td>', f.read_text(encoding='utf-8'), re.S):
                rows += 1
                t = unescape(re.sub(r'<[^>]+>', '', r))
                if re.search(r'\d B\b', t):
                    bad.append(f'{f.parent.relative_to(site)}: {t[:80]}')
        self.assertGreater(rows, 200)
        self.assertEqual(bad, [])


if __name__ == '__main__':
    unittest.main()
