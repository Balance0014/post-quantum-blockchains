"""0.7.45 took the wallets and the day of an old key's end off the chain pages while the data still had them: a holder of ZEC could not find
which wallet to use, and a holder of RAQ not whether a key is an old one. So: what holders.json says of the wallet or command (where), of the coin
meant (which), and the day of the upgrade that ended an old key, stands on the chain's page in both languages."""
import html
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import sigline  # noqa: E402

CHAINS = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
HOLDERS = json.loads((ROOT / 'data/holders.json').read_text(encoding='utf-8'))


def flat(t):
    return re.sub(r'\s+', '', t)


def section(page):
    """The words and addresses of the page's own block on signatures, as a reader without script gets them."""
    m = re.search(r'<section class="hs" id="ha-sig">.*?</section>', page, re.S)
    return (flat(html.unescape(re.sub(r'<[^>]+>', '', m[0]))), html.unescape(m[0])) if m else ('', '')


class WhereOnPage(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = None
        site = os.environ.get('PQ_SITE')
        if not site:
            cls.tmp = tempfile.TemporaryDirectory()
            site = cls.tmp.name + '/site'
            subprocess.run([sys.executable, str(ROOT / 'scripts/build_site.py'), '--out', site, '--base', '/post-quantum-blockchains/'], check=True, capture_output=True)
        cls.site = Path(site)

    @classmethod
    def tearDownClass(cls):
        if cls.tmp:
            cls.tmp.cleanup()

    def page(self, cid, lang):
        return section((self.site / ('zh' if lang == 'zh' else '') / 'chains' / cid / 'index.html').read_text(encoding='utf-8'))

    def test_the_wallet_or_command_is_on_the_page_with_its_source(self):
        n = 0
        for c in CHAINS:
            if c['stage'] != 4:
                continue
            w = HOLDERS[c['id']].get('where') or {}
            for lang in ('en', 'zh'):
                self.assertTrue(w.get(lang), f"{c['id']}: stage 4 without `where` ({lang})")
                words, raw = self.page(c['id'], lang)
                self.assertIn(flat(w[lang]), words, f"{c['id']}.{lang}: where it works is in the data and not on the page")
                # 0.7.67: one source stands beside the words, the others are in the list at the foot of the page
                foot = html.unescape(((self.site / ('zh' if lang == 'zh' else '') / 'chains' / c['id'] / 'index.html').read_text(encoding='utf-8')).split('id="d-ev"')[-1])
                if w['src']:
                    self.assertTrue(any(s['url'] in raw for s in w['src']), f"{c['id']}.{lang}: no source beside it")
                for s in w['src']:
                    self.assertTrue(s['url'] in raw or s['url'] in foot, f"{c['id']}.{lang}: its source is not on the page")
                n += 1
        self.assertGreater(n, 20)

    def test_the_coin_meant_is_on_the_page(self):
        for cid, h in HOLDERS.items():
            for k in ('which',):
                for lang in ('en', 'zh') if isinstance(h, dict) and h.get(k) else ():
                    self.assertIn(flat(h[k][lang]), self.page(cid, lang)[0], f'{cid}.{k}.{lang}')

    def test_an_old_key_comes_with_the_day_that_ended_it(self):
        seen = set()
        for c in CHAINS:
            for r in sigline.rows(c, 'legacy') if c['stage'] >= 4 else []:
                for lang in ('en', 'zh'):
                    t = sigline.made_before(c, r, lang)
                    if t:
                        seen.add(c['id'])
                        self.assertIn(flat(t), self.page(c['id'], lang)[0], f"{c['id']}.{lang}: {r['scheme']}")
        self.assertLessEqual({'raqcoin', 'quantumcoin'}, seen)

    def test_no_day_is_made_up(self):
        base = {'stage': 5, 'sig_sets': [{'role': 'default', 'scheme': 'B', 'since_date': '2023-02-01'}, {'role': 'legacy', 'scheme': 'A', 'since': {'en': 'Start not found'}}]}
        self.assertEqual(sigline.made_before(base, base['sig_sets'][1], 'en'), '')
        base['sig_sets'][1]['since'] = {'en': '2018-06-18'}
        self.assertEqual(sigline.made_before(base, base['sig_sets'][1], 'en'), 'made before 1 February 2023')
        base['sig_sets'][0]['since_date'] = '2018-01-01'
        self.assertEqual(sigline.made_before(base, base['sig_sets'][1], 'zh'), '')


class ShareWords(unittest.TestCase):
    def test_no_share_text_tells_a_holder_to_move_coins(self):
        lines = json.loads((ROOT / 'data/share-lines.json').read_text(encoding='utf-8'))
        order = re.compile(r'(?:^|[.;:] )(?:Move|Transfer|Send|Switch|Swap|Buy|Sell|Withdraw)\b|\byou (?:must|should|need to)\b|再把|请把|赶紧|尽快|必须', re.I)
        bad = [f'{k}.{lang}: {t}' for k, v in lines.items() for x in (v, v.get('hook') or {}) for lang in ('en', 'zh') for t in [x.get(lang) or ''] if order.search(t)]
        self.assertEqual(bad, [])


if __name__ == '__main__':
    unittest.main()
