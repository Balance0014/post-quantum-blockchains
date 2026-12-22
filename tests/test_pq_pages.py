#!/usr/bin/env python3
"""0.7.29: every page says things in post-quantum terms. The built home page and chain pages (both languages) carry no commit or
release counts as activity, and every dated timeline row names post-quantum work (a plain sentence or a scheme name)."""
import html
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BANNED = re.compile(r'代码提交|代码发布|code commit|code release|\d\s*次提交', re.I)
PQ = re.compile(r'quantum|ML-DSA|SLH-DSA|Falcon|XMSS|Dilithium|SPHINCS|ML-KEM|抗量子|Rainbow|WOTS|Winternitz', re.I)


def text_of(frag):
    return html.unescape(re.sub(r'<[^>]+>', ' ', frag))


class PqPages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.out = Path(cls.tmp.name) / 'post-quantum-blockchains'
        subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(cls.out)], check=True, capture_output=True)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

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


if __name__ == '__main__':
    unittest.main()
