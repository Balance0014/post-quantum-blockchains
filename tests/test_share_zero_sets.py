#!/usr/bin/env python3
"""No share text claims a count of zero signature parameter sets, or a standard or break status for sets that do not exist
(0.7.29, 12-22: Nimiq's page, linked from Nimiq's own X account, offered "Holding $NIM? Nimiq lists 0 signature parameter sets.
It is a pre-standard version; no published break found." under its signature section, with a link to a share page that is not
built; Ozone Chain had the same. A chain with no parameter set has no post-quantum signature to describe.)

Built site, every chain page in English and Chinese: every ready-made share text on the page, and the link each one posts.
Run: python3 -B tests/test_share_zero_sets.py   (PQ_SITE=<built site folder> reuses a build)"""
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402

SAY = (ROOT / 'scripts/site/say.js').read_text(encoding='utf-8')
ZERO = {'en': re.compile(r'(?<![\d.,])0 (?:[\w-]+ ){0,3}parameter sets?\b', re.I), 'zh': re.compile(r'(?<![\d.])0\s*个[^。\n]{0,12}参数集')}
# the standard and break tail of a signature count (say.js sigs): it may only follow a count of one or more
TAIL = {'en': re.compile(r'pre-standard|non-standard|NIST-standard|\b(?:It|All) (?:is|are) standard|published break', re.I),
        'zh': re.compile(r'标准前版本|非标准参数|是标准参数|公开攻击')}
POP = re.compile(r'<div class="share-pop" id="([^"]+)"[^>]*?data-u="([^"]*)"[^>]*?data-t="([^"]*)"')


class ZeroSets(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = None
        if os.environ.get('PQ_SITE'):
            cls.site = Path(os.environ['PQ_SITE'])
        else:
            cls.tmp = tempfile.TemporaryDirectory()
            cls.site = Path(cls.tmp.name) / 'site'
            subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(cls.site)], check=True, cwd=ROOT, stdout=subprocess.DEVNULL)
        chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        cls.none = {c['id'] for c in chains if 'sig_sets' in c and not c['sig_sets']}
        cls.site_url = B.ORIGIN + B.PUBLIC_BASE  # the site's root; a Chinese page's links carry zh/ after it
        cls.pages = {}
        for lang, base in (('en', cls.site / 'chains'), ('zh', cls.site / 'zh' / 'chains')):
            for p in sorted(base.glob('*/index.html')):
                html = p.read_text(encoding='utf-8')
                cls.pages[(lang, p.parent.name)] = [(i, unescape(u), unescape(t)) for i, u, t in POP.findall(html)]

    @classmethod
    def tearDownClass(cls):
        if cls.tmp:
            cls.tmp.cleanup()

    def test_every_chain_page_was_read(self):
        self.assertGreater(len(self.pages), 150)
        self.assertTrue(self.none, 'the data has chains with no parameter set (Nimiq, Ozone Chain); this test is about them')
        for cid in self.none:
            for lang in ('en', 'zh'):
                self.assertIn((lang, cid), self.pages)

    def test_no_share_text_counts_zero_parameter_sets(self):
        for (lang, cid), pops in self.pages.items():
            for pid, _, t in pops:
                with self.subTest(lang=lang, chain=cid, share=pid):
                    self.assertIsNone(ZERO[lang].search(t), t)

    def test_a_chain_with_no_set_has_no_signature_share_and_no_status_tail(self):
        for cid in sorted(self.none):
            for lang in ('en', 'zh'):
                with self.subTest(lang=lang, chain=cid):
                    pops = self.pages[(lang, cid)]
                    self.assertNotIn('sh-sec-d-sigs', [p for p, _, _ in pops], 'no share for an empty signature section')
                    for pid, _, t in pops:
                        self.assertIsNone(TAIL[lang].search(t), f'{pid}: {t}')

    def test_every_share_link_on_a_chain_page_is_a_built_page(self):
        for (lang, cid), pops in self.pages.items():
            for pid, u, _ in pops:
                if not u.startswith(self.site_url):
                    continue
                rel = u[len(self.site_url):].split('#')[0].split('?')[0]
                with self.subTest(lang=lang, chain=cid, share=pid):
                    self.assertTrue((self.site / rel / 'index.html').exists() or (self.site / rel).is_file(), u)

    def test_say_js_never_writes_a_zero_count_or_a_tail_for_no_set(self):
        for lang in ('en', 'zh'):
            src = (f'const lang = {json.dumps(lang)};\n{SAY}\n'
                   'const out = [0, 1, 2].map((n) => { const o = PQSay.of({ t: "sigs", c: { id: "x", n: "Example", k: "EX" }, n, std: 0, brk: 0, cb: 0, sch: "Falcon" });'
                   ' return { n, post: o.post, faults: PQSay.faults(o) }; });\nprocess.stdout.write(JSON.stringify(out));')
            with tempfile.TemporaryDirectory() as t:
                Path(t, 's.js').write_text(src, encoding='utf-8')
                run = subprocess.run(['node', str(Path(t, 's.js'))], capture_output=True, text=True)
            self.assertEqual(run.returncode, 0, run.stderr)
            for o in json.loads(run.stdout):
                with self.subTest(lang=lang, n=o['n']):
                    self.assertEqual(o['faults'], [], o['post'])
                    self.assertIsNone(ZERO[lang].search(o['post']), o['post'])
                    if o['n'] == 0:
                        self.assertIsNone(TAIL[lang].search(o['post']), o['post'])
                    else:  # a real count keeps its status line
                        self.assertIsNotNone(TAIL[lang].search(o['post']), o['post'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
