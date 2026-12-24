#!/usr/bin/env python3
"""0.7.29: every page says things in post-quantum terms. The built home page and chain pages (both languages) carry no commit or
release counts as activity, and every dated timeline row names post-quantum work (a plain sentence or a scheme name)."""
import html
import re
import sys
import unittest
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parents[1]
BANNED = re.compile(r'代码提交|代码发布|code commit|code release|\d\s*次提交', re.I)
PQ = re.compile(r'quantum|ML-DSA|SLH-DSA|Falcon|XMSS|Dilithium|SPHINCS|ML-KEM|抗量子|Rainbow|WOTS|Winternitz', re.I)


def text_of(frag):
    return html.unescape(re.sub(r'<[^>]+>', ' ', frag))


class PqPages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = built.site()

    def pages(self):
        for rel in ('index.html', 'zh/index.html'):
            yield rel, (self.out / rel).read_text(encoding='utf-8')
        for base in (self.out / 'chains', self.out / 'zh' / 'chains'):
            for f in sorted(base.glob('*/index.html')):
                yield str(f.relative_to(self.out)), f.read_text(encoding='utf-8')

    def test_no_commit_or_release_lines_in_home_and_chain_pages(self):
        bad = []
        for rel, page in self.pages():
            body = re.sub(r'<script.*?</script>|<style.*?</style>|<span class="why">.*?</span>', '', page, flags=re.S)
            for m in BANNED.finditer(text_of(body)):
                bad.append(f'{rel}: {m.group(0)}')
        self.assertEqual([], bad[:20])

    def test_every_dated_timeline_row_names_post_quantum_work(self):
        bad = []
        for rel, page in self.pages():
            for m in re.finditer(r'<li class="tl [^"]*">(.*?)</li>', page, flags=re.S):
                t = text_of(m.group(1))
                if re.search(r'\d{4}', t) and not PQ.search(t):
                    bad.append(f'{rel}: {t.strip()[:100]}')
        self.assertEqual([], bad[:20])


    def test_hybrid_line_agrees_with_the_signature_table(self):
        """"Hybrid signature: No" under a table that says two signatures are needed together (PQCH, Neural Engine Byte; until 0.7.31)."""
        bad = []
        for rel, page in self.pages():
            if rel.startswith('chains/'):
                t = re.sub(r'\s+', ' ', text_of(re.sub(r'<script.*?</script>', '', page, flags=re.S)))
                if 'Hybrid signature No' in t and re.search(r'\(hybrid signature\)|both signatures required|together with (?:Schnorr|ECDSA|Ed25519)', t):
                    bad.append(rel)
        self.assertEqual([], bad)


if __name__ == '__main__':
    unittest.main()
