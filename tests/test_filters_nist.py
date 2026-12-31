"""The home page filters follow NIST's own terms (12-18). Two rows are about what NIST calls things, and a wrong word there is a
wrong claim, so the words are checked here, not only the counts (those are in tests/e2e/filters.spec.js, which runs the page):

  - "Signature family" (fam) lists NIST's mathematical families and nothing else, in NIST's order of naming, EN and ZH;
  - no published scheme is filed under "own design" alone: a scheme NIST names (UOV, Rainbow, ML-DSA, ...) sits in its family;
  - "Standard status" (ss) follows NIST's track for each scheme named: Rainbow is "not selected", UOV a "round 3 candidate",
    ML-DSA and SLH-DSA "standard", FN-DSA "selected, in development", XMSS and LMS "SP 800-208";
  - every chain, listed or pending listing, lands in at least one option of both rows.

  python3 -B tests/test_filters_nist.py
"""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402

APP = (ROOT / 'scripts/site/app.js').read_text(encoding='utf-8')

# NIST's family names (IR 8528 table headings) and the site's Chinese for them, in the order the row shows them
FAM_EN = {'lattice': 'Lattice-based', 'hash': 'Hash-based', 'multivariate': 'Multivariate', 'code': 'Code-based', 'isogeny': 'Isogeny-based',
          'mpcith': 'MPC-in-the-Head', 'symmetric': 'Symmetric-based', 'notsig': 'Proof instead of a signature', 'own': 'Own design, not published', 'none': 'Not chosen yet'}
FAM_ZH = {'lattice': '格密码', 'hash': '哈希签名', 'multivariate': '多变量', 'code': '编码密码', 'isogeny': '同源密码',
          'mpcith': 'MPC-in-the-Head', 'symmetric': '基于对称密码的签名', 'notsig': '用证明代替签名', 'own': '自研方案', 'none': '还没选定'}


def labels(lang):
    """The `sfam: {...}` label object of a language, read from app.js."""
    blocks = re.findall(r'^  sfam: \{ ([^}]*) \},$', APP, re.M)
    assert len(blocks) == 2, 'app.js should hold the sfam labels of both languages once each'
    b = blocks[0 if lang == 'en' else 1]
    return {k: v for k, v in re.findall(r'(\w+): "([^"]*)"', b)}


class Terms(unittest.TestCase):
    def test_family_labels_are_nists(self):
        self.assertEqual(labels('en'), FAM_EN)
        self.assertEqual(labels('zh'), FAM_ZH)

    def test_order_and_keys_match_the_build(self):
        self.assertEqual(list(FAM_EN), list(B.SIG_FAMILIES))
        self.assertIn('const SFAMS = ' + str([f for f in B.SIG_FAMILIES if f != 'own']).replace("'", '"'), APP)  # 0.7.31: 'own' names a row of a chain page, no longer a filter option

    def test_no_loose_words_for_a_published_scheme(self):
        for lang, d in (('en', FAM_EN), ('zh', FAM_ZH)):
            for k, v in d.items():
                if k not in ('own', 'none'):
                    self.assertFalse(re.search(r'自研|其他|[Oo]ther|[Cc]ustom|杂凑', v), f'{lang} {k}: {v}')
        self.assertNotIn('杂凑', ''.join(FAM_ZH.values()))

    def test_one_status_vocabulary(self):
        """The statuses are the NIST track and the same keys everywhere (build, rows, chain pages, filter, exports); 'nonstd' is not one."""
        self.assertEqual(tuple(B.STATUSES), ('std', 'sel', 'hash', 'round3', 'dropped', 'var', 'custom', 'none'))
        self.assertEqual(tuple(B.SS_FILTER), tuple(B.STATUSES))
        self.assertIn('const STATUSES = ["std", "sel", "hash", "round3", "dropped", "var", "custom", "none"]', APP)
        self.assertEqual(set(B.CSV_STATUS), set(B.STATUSES))

    def test_status_words_are_the_maps(self):
        """The Standard status labels (UI ss) are the algorithm map's own words (UI nist), in both languages."""
        pairs = {'std': 'fips', 'sel': 'draft', 'hash': 'sp800208', 'round3': 'round3', 'dropped': 'dropped'}
        ss_all = re.findall(r'^    ss: \{ (std: .*?) \},$', APP, re.M)
        nist_all = re.findall(r'^  nist: \{ (fips: .*?) \},$', APP, re.M)
        self.assertEqual((len(ss_all), len(nist_all)), (2, 2))
        for ss, nist in zip(ss_all, nist_all):
            S = dict(re.findall(r'(\w+): "([^"]*)"', ss))
            N = dict(re.findall(r'(\w+): "([^"]*)"', nist))
            for k, n in pairs.items():
                self.assertEqual(S[k], N[n], k)

    def test_no_retired_status_words(self):
        """The old status 'Not a NIST or IETF standard' (CSV published_not_standard) is on no page or export; only data/retired-terms.json,
        the changelog and the frozen archive/ snapshots may say it."""
        import json
        words = ('非 NIST/IETF 标准', 'Not a NIST or IETF standard', 'not a NIST or IETF standard', 'published_not_standard')
        places = [ROOT / 'scripts/site' / f for f in ('app.js', 'say.js', 'style.css', 'cards.js')] + [ROOT / 'scripts/build_site.py', ROOT / 'data/chains.json', ROOT / 'data/schema/chain-v1.json']
        for f in places:
            text = f.read_text(encoding='utf-8')
            for w in words:
                self.assertNotIn(w, text, f'{f.name}: {w}')
        *_, views, watch = B.site_all()
        for v in views + watch:
            csv = B.status_csv(v)
            self.assertNotIn('published_not_standard', csv)
            self.assertTrue(all(st in B.STATUSES for _, st in v['schemes']), v['id'])
            self.assertNotIn('nonstd', json.dumps(v['schemes']))
        terms = {t['term'] for t in json.loads((ROOT / 'data/retired-terms.json').read_text(encoding='utf-8'))['terms']}
        for w in ('Not a NIST or IETF standard', '非 NIST/IETF 标准', 'published_not_standard'):
            self.assertIn(w, terms, f'{w} should be a retired term')


class Classes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        *_, views, watch = B.site_all()
        cls.all = views + watch
        cls.by = {v['id']: v for v in cls.all}

    def test_every_chain_is_in_a_family_and_a_status(self):
        for v in self.all:
            self.assertTrue(v['sfam'], f"{v['id']}: no signature family")
            self.assertTrue(v['ssf'], f"{v['id']}: no standard status")
            self.assertTrue(set(v['sfam']) <= set(B.SIG_FAMILIES) and set(v['ssf']) <= set(B.SS_FILTER))

    def test_a_named_scheme_sits_in_its_nist_family(self):
        for v in self.all:
            for n in v['nist']:
                if n['scheme'] and n['fam'] != 'other':
                    self.assertIn(n['fam'], v['pfam'], f"{v['id']}: {n['scheme']} is {n['fam']}")
            if 'own' in v['pfam'] and len(v['pfam']) == 1:
                self.assertIn('custom', {st for _, st in v['schemes']}, f"{v['id']}: filed as own design but has a published scheme")

    WANT = (('ML-DSA', 'std'), ('SLH-DSA', 'std'), ('Falcon', 'sel'), ('FN-DSA', 'sel'), ('XMSS', 'hash'), ('LMS', 'hash'), ('Rainbow', 'dropped'), ('UOV', 'round3'), ('SQIsign', 'round3'))

    def want(self, scheme):  # a row may hold two schemes ("Ed25519 + ML-DSA-44 + SLH-DSA"): the first that NIST names
        return next((w for k, w in self.WANT if k in (scheme or '')), None)

    def test_scheme_to_status(self):
        """One status per scheme as used, read from the signature table (0.7.63; the hand-kept tags said otherwise for 18 chains): the standard's own
        parameters count with the standard, a variant or parameters of its own only as 'var', and WOTS+ alone is never SP 800-208. A chain at
        stage 4 or 5 counts by what its mainnet runs: Algorand's ML-DSA, on a preview network only, is not its status yet."""
        rows = {c['id']: [s for s in c.get('sig_sets') or [] if s.get('track') and s['role'] != 'legacy' and (c['stage'] < 4 or s['role'] in B.LIVE_ROLES)]
                for c in json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']}
        seen = 0
        for v in self.all:
            own = rows[v['id']]
            for s in own:
                want = self.want(s['scheme'])
                if want and s['param_std']:
                    seen += 1
                    self.assertIn(want, v['ssf'], f"{v['id']}: {s['scheme']}")
                elif s['track'] == 'var' or s['scheme'] == 'WOTS+':
                    seen += 1
                    self.assertIn('var', v['ssf'], f"{v['id']}: {s['scheme']}")
            if not own:  # no table yet: the tags are all there is
                for n in v['nist']:
                    want = 'var' if n['var'] or n['scheme'] == 'WOTS+' else self.want(n['scheme'])
                    if want:
                        self.assertIn(want, v['ssf'], f"{v['id']}: {n['scheme']}")
            std = {self.want(s['scheme']) for s in own if s['param_std']} if own else {self.want(n['scheme']) for n in v['nist'] if not n['var']}
            self.assertLessEqual({'std', 'hash'} & set(v['ssf']), std, f"{v['id']}: a standard's option without its parameters")
        self.assertGreater(seen, 90)

    def test_multivariate_chains(self):
        for v in self.all:
            text = (v['algo'].get('en') or '').lower()
            if 'rainbow' in text or 'uov' in text:
                self.assertIn('multivariate', v['sfam'], v['id'])

    def test_every_family_of_the_table_is_named(self):
        """A chain below stage 4 shows every family its signature table lists (Neo's page left out SQIsign's, isogeny)."""
        sets = {c['id']: c for c in json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']}
        for v in self.all:
            c = sets[v['id']]
            if c['stage'] < 4:
                missing = {s['family'] for s in c.get('sig_sets') or [] if s['role'] != 'legacy'} - set(v['sfam'])
                self.assertEqual(missing, set(), v['id'])

    def test_a_standards_card_says_what_is_not_the_standard(self):
        """0.7.63: the designers page listed QRL under "SP 800-208, final standard" beside the chains that run a standard; its XMSS is older."""
        people = B.people_view(json.loads((ROOT / 'data/nist-signature-people.json').read_text(encoding='utf-8')), json.loads((ROOT / 'data/nist-signature-labels.json').read_text(encoding='utf-8')))
        uses, _ = B.designer_uses(self.all, people)
        marked = {u['id'] for aid in uses for u in uses[aid] if u.get('var')}
        self.assertLessEqual({'qrl', 'algorand', 'raqcoin'}, marked)
        self.assertFalse(marked & {'bittensor', 'aptos', 'nervos-ckb', 'tidecoin', 'nexus'}, 'a standard, or Falcon before its standard is out')

if __name__ == '__main__':
    unittest.main()
