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

    def test_a_source_does_not_cut_a_sentence_in_two(self):
        # 「…地址的签名 论文 ↗ 代码 ↗ 至今仍被验证」 (Raqcoin, 12-31): the note before the links had no full stop
        site, bad = Path(built.site()), []
        link = r'(?:\s*<a [^>]*>[^<]{1,24}\s↗</a>)+'
        for f in sorted(site.glob('zh/chains/*/index.html')):
            h = f.read_text(encoding='utf-8')
            for m in re.finditer(rf'([\u4e00-\u9fffA-Za-z0-9]{{2,14}}){link}\s*([\u4e00-\u9fff]{{2,14}})', h[h.find('<main'):]):
                bad.append(f'{f.parent.name}: {m.group(1)} … {m.group(2)}')
        self.assertEqual(bad, [])


if __name__ == '__main__':
    unittest.main()
