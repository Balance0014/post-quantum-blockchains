#!/usr/bin/env python3
"""Every sub-module share URL has a crawlable static page and a planned (or drawn) OG PNG.

  python3 -B tests/test_share_pages.py
"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import share as S  # noqa: E402


class SharePages(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.site = Path(cls.tmp.name) / 'site'
        subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(cls.site)], check=True, cwd=ROOT, stdout=subprocess.DEVNULL)
        cls.views = B.site_views()[4]
        cls.watch = [v for v in cls.views if (v.get('listing') or {}).get('status') == 'watch']
        data, mc, mcap, checked, views, watch = B.site_all()
        cls.listed, cls.watch = views, watch
        spec = cls.site / 'og' / 'jobs.json'
        cls.jobs = {j['file'] for j in json.loads(spec.read_text(encoding='utf-8'))['jobs']} if spec.is_file() else set()

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def pages(self):
        out = []
        for v in self.listed + self.watch:
            if v.get('sig_sets'):
                out.append((f"chains/{v['id']}/share/sigs/", f"chains/{v['id']}/", '#d-sigs'))
            if any(m.get('date') for m in v.get('timeline') or []):
                out.append((f"chains/{v['id']}/share/progress/", f"chains/{v['id']}/", '#d-prog'))
        out.append(('designers/share/sizes/', 'designers/', '#sig-sizes'))
        return out

    def test_every_share_url_has_a_static_page_and_an_og_png(self):
        for lang, prefix in (('en', ''), ('zh', 'zh/')):
            for rel, canon, frag in self.pages():
                page = self.site / prefix / rel / 'index.html'
                card = f'og/{lang}/{S.og_rel(rel)}'
                with self.subTest(lang=lang, rel=rel):
                    self.assertTrue(page.is_file(), page)
                    html = page.read_text(encoding='utf-8')
                    self.assertIn('twitter:card" content="summary_large_image"', html)
                    self.assertIn(card, html)
                    self.assertIn(f'rel="canonical" href="https://balance0014.github.io/post-quantum-blockchains/{prefix}{canon}"', html)
                    self.assertIn(frag, html)
                    self.assertTrue((self.site / card).is_file() or card in self.jobs, card)

    def test_mochimo_sig_rows_do_not_repeat_the_same_label(self):
        v = next(x for x in self.listed if x['id'] == 'mochimo')
        rows = S.sigs_rows(v, 'zh')
        self.assertTrue(rows)
        self.assertNotIn('非标准参数 · 非标准参数', rows[0][1])


if __name__ == '__main__':
    unittest.main()
