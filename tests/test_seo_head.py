#!/usr/bin/env python3
"""What search engines and AI assistants read about each page, on a site built from the real data:

- descriptions: a chain page's is its stage and check date plus the start of its own "Can holders use post-quantum
  signatures today?" answer, within the length limit, cut only between words and never past what the page says; the
  home page's says what the site is, with the chain count, in 155 characters (80 in Chinese);
- one date per chain page: the description's "last checked" date, the FAQPage dateModified, the sitemap lastmod and the
  "Data checked" date in the page header are the same; the home page, its Dataset, llms.txt and llms-full.txt give the
  data date the home page shows;
- structured data: each object in its own script element; WebSite, Dataset and a one-question FAQPage on the home pages;
  BreadcrumbList and a FAQPage of four questions on every chain page (the last is the searcher's own, "Is Bitcoin quantum
  safe?", answered with facts: tests/test_search_answers.py), each question and answer written on the page itself;
- llms-full.txt lists every chain with its stage, basis, check date and page, and carries the credit.

Also the description trimmer (build_site.fit_text) on small cases. Runs without network (Node renders the pages):

  python3 -B tests/test_seo_head.py
"""
import json
import re
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime
from html import unescape
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import embeds as E  # noqa: E402

O = B.ORIGIN + B.PUBLIC_BASE
# a sample for the date checks: the two largest chains, chains with a "Corrected" line, stage 0, 4 and 5, and chains whose
# claims were checked on other days
# a chain under watch (scripts/listing.py) has a page but no sitemap entry, FAQ or date line: the sample is the listed ones
_WATCH = {c['id'] for c in json.loads((Path(__file__).resolve().parents[1] / 'data/chains.json').read_text(encoding='utf-8'))['chains'] if (c.get('listing') or {}).get('status') == 'watch'}
SAMPLE = tuple(c for c in ('bitcoin', 'ethereum', 'algorand', 'raqcoin', 'qrl', 'kaspa', 'aptos', 'tron', 'thorchain', 'retium') if c not in _WATCH)


class Shown(HTMLParser):
    """The text a reader sees inside <main>: text nodes joined as the browser shows them (an inline tag adds no space),
    without scripts, styles and the (i) note buttons."""
    SKIP = {'script', 'style', 'template', 'svg'}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.depth, self.skip, self.out = 0, [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'main':
            self.depth += 1
        icon = tag == 'span' and 'term' in (a.get('class') or '').split() and 'i' in (a.get('class') or '').split()
        if tag in self.SKIP or icon or self.skip:
            self.skip.append(tag)

    def handle_endtag(self, tag):
        if self.skip and self.skip[-1] == tag:
            self.skip.pop()
        if tag == 'main':
            self.depth -= 1

    def handle_data(self, data):
        if self.depth and not self.skip:
            self.out.append(data)


def shown(page):
    p = Shown()
    # a basis in parts (0.7.4) puts a ↗ source icon after each part; an icon is not a word of the sentence (as in chain_card)
    p.feed(re.sub(r'<a class="bp-src"[^>]*>.*?</a>', '', page, flags=re.S))
    return re.sub(r'\s+', ' ', ''.join(p.out))


def meta(page, name):
    m = re.search(rf'<meta (?:name|property)="{name}" content="([^"]*)"', page)
    return unescape(m.group(1)) if m else None


def blocks(page):
    return [json.loads(m.group(1)) for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)]


def header_date(page, lang):
    """The "Data checked" date in a chain page's header, as YYYY-MM-DD."""
    head = re.search(r'<header class="dhead">.*?<div class="meta">(.*?)</div>', page, re.S).group(1)
    # the date right after the term titled "Checked" (0.7.14 renamed it from "Data checked" and dropped the "Next re-check" date)
    d = re.search(r'data-title="(?:Data checked|Checked|数据核对|最近核对)">[^<]*</span>\s*<span class="mono">([^<]+)</span>', head).group(1)
    return d if lang == 'zh' else datetime.strptime(d, '%d %b %Y').strftime('%Y-%m-%d')


def sentences(text):
    return [s for s in re.split(r'(?<=[.!?。！？])\s*', text) if s.strip()]


class FitText(unittest.TestCase):
    """build_site.fit_text: whole sentences first, then a cut between words that keeps the qualifiers."""

    def test_short_text_is_kept_whole(self):
        self.assertEqual(B.fit_text('Nothing at the protocol level.', 40, 'en'), 'Nothing at the protocol level.')

    def test_whole_sentences_before_a_cut(self):
        self.assertEqual(B.fit_text('No mainnet yet. The official SDK signs only with ML-DSA-44.', 20, 'en'), 'No mainnet yet.')
        self.assertEqual(B.fit_text('币安链主网上没有抗量子选项。BEP-736 已以草案状态合并。', 16, 'zh'), '币安链主网上没有抗量子选项。')

    def test_cut_between_words_with_an_ellipsis(self):
        text = 'Nothing at the protocol level: the documentation describes no post-quantum signature option.'
        for room in range(25, len(text)):
            out = B.fit_text(text, room, 'en')
            self.assertLessEqual(len(out), room)
            if out:
                self.assertTrue(out.endswith('…'), out)
                kept = out[:-1]
                self.assertTrue(text.startswith(kept), out)
                self.assertIn(text[len(kept)], ' ,;:', f'{out!r} cuts a word')

    def test_numbers_and_dates_stay_whole(self):
        text = 'A holder cannot create a post-quantum address, and partial wallet support was removed on 26 Oct 2026 pending a full wallet.'
        for room in range(30, len(text)):
            out = B.fit_text(text, room, 'en')
            self.assertNotRegex(out, r'(?:\b26|Oct)…$')

    def test_a_qualifier_is_never_cut_off(self):
        text = 'Since block 3,426,263 the default QuantumCoin signature is a hybrid of Ed25519 and ML-DSA with an embedded SLH-DSA key.'
        for room in range(30, len(text)):
            out = B.fit_text(text, room, 'en')
            self.assertNotRegex(out, r'(?:Ed25519|ML-DSA|\band|\bof|\bwith|\ba)…$', out)
        zh = '自区块 3,426,263 起，QuantumCoin 默认使用 Ed25519 加 ML-DSA 的混合签名，并嵌入 SLH-DSA 公钥。'
        for room in range(10, len(zh)):
            self.assertFalse(B.fit_text(zh, room, 'zh').endswith('Ed25519…'), room)

    def test_chinese_cut_keeps_full_width_punctuation(self):
        text = '协议层暂无：主网账户仍用 secp256k1 签名，ML-DSA 和 Falcon-512 验签预编译只是 EIP 草案。'
        out = B.fit_text(text, 30, 'zh')
        self.assertTrue(out.endswith('…') and text.startswith(out[:-1]), out)
        self.assertFalse(re.search(r'[,;:()?!]', out), out)

    def test_nothing_when_too_little_fits(self):
        self.assertEqual(B.fit_text('Every Mochimo transfer is signed with a WOTS+ one-time signature.', 12, 'en'), '')


class BuiltSite(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.site = Path(cls.tmp.name) / 'site'
        subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(cls.site)], check=True, cwd=ROOT,
                       stdout=subprocess.DEVNULL)
        sys.path.insert(0, str(ROOT / 'scripts'))
        import listing as LST
        # the chains the site counts and lists; a chain on the watchlist (scripts/listing.py) is in no total, table or sitemap
        cls.chains = LST.listed(json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains'])
        cls.sitemap = dict(re.findall(r'<loc>([^<]+)</loc><lastmod>([^<]+)</lastmod>', (cls.site / 'sitemap.xml').read_text(encoding='utf-8')))
        cls.pages = {}
        for c in cls.chains:
            for lang, pre in (('en', ''), ('zh', 'zh/')):
                cls.pages[c['id'], lang] = (cls.site / pre / 'chains' / c['id'] / 'index.html').read_text(encoding='utf-8')
        cls.home = {lang: (cls.site / pre / 'index.html').read_text(encoding='utf-8') for lang, pre in (('en', ''), ('zh', 'zh/'))}

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def faq(self, page):
        return next(b for b in blocks(page) if b['@type'] == 'FAQPage')

    def test_every_link_has_an_address(self):
        """12-17: share links whose address was filled in later took every page's Lighthouse SEO score from 100 to 92."""
        bare = [f'{f.relative_to(self.site)}: {a}' for f in sorted(self.site.rglob('*.html')) if 'v' not in f.relative_to(self.site).parts[:2]
                for a in re.findall(r'<a\b[^>]*>', f.read_text(encoding='utf-8')) if not re.search(r'\shref=', a)]
        self.assertEqual(bare[:10], [])

    def test_chain_descriptions_stay_within_the_limits_and_quote_the_page(self):
        for (cid, lang), page in self.pages.items():
            with self.subTest(chain=cid, lang=lang):
                d = meta(page, 'description')
                self.assertLessEqual(len(d), B.DESC_MAX[lang], d)
                head = re.match(r'.*?(?:\(last checked \d{4}-\d{2}-\d{2}\)\.|（最近核对 \d{4}-\d{2}-\d{2}）。)', d)
                self.assertIsNotNone(head, f'the description starts with the stage and the check date: {d}')
                rest = d[head.end():].strip()
                self.assertTrue(rest, f'the description carries the holders answer too: {d}')
                # what follows the stage is the page's own question and answer, word for word, in whole sentences (12-16: it
                # was cut in the middle of one): it ends where a sentence of the answer ends and starts where one starts
                qa = self.faq(page)['mainEntity'][1]
                answer = f"{qa['name']}{'' if lang == 'zh' else ' '}{qa['acceptedAnswer']['text']}"
                self.assertRegex(rest, r'[。？！]$' if lang == 'zh' else r'[.?!]$', f'ends in the middle of a sentence: {d}')
                self.assertIn(rest, answer, d)
                at = answer.index(rest)
                self.assertRegex(answer[:at], r'(^|[。？！])$' if lang == 'zh' else r'(^|[.?!] )$', f'starts in the middle of a sentence: {d}')
                self.assertRegex(answer[at + len(rest):], r'^' if lang == 'zh' else r'^($| )', d)
                self.assertEqual(d, meta(page, 'og:description'))

    def test_home_description_says_what_the_site_is(self):
        n = str(len(self.chains))
        for lang, limit in (('en', 155), ('zh', 80)):
            d = meta(self.home[lang], 'description')
            self.assertLessEqual(len(d), limit, d)
            self.assertIn(n, d)
            self.assertRegex(d, r'0.*5')
            self.assertNotRegex(d, r'^[^.。]*[?？]', 'the home description does not open with a question')
        ds = next(b for b in blocks(self.home['en']) if b['@type'] == 'Dataset')
        self.assertEqual(ds['description'], meta(self.home['en'], 'description'))

    def test_one_date_per_chain_page(self):
        for cid in SAMPLE:
            for lang, pre in (('en', ''), ('zh', 'zh/')):
                with self.subTest(chain=cid, lang=lang):
                    page = self.pages[cid, lang]
                    said = re.search(r'(?:last checked|最近核对) (\d{4}-\d{2}-\d{2})', meta(page, 'description')).group(1)
                    reviewed = next(c['last_reviewed'] for c in self.chains if c['id'] == cid)
                    self.assertEqual(header_date(page, lang), reviewed, 'the header shows last_reviewed')
                    self.assertEqual(said, reviewed)
                    self.assertEqual(self.faq(page)['dateModified'], reviewed)
                    self.assertEqual(self.sitemap[f'{O}{pre}chains/{cid}/'], reviewed)

    def test_home_data_and_llms_files_give_the_data_date(self):
        asof = datetime.strptime(re.search(r'data as of (\d{1,2} \w{3} \d{4})', shown(self.home['en'])).group(1), '%d %b %Y').strftime('%Y-%m-%d')
        self.assertIn(f'数据截至 {asof}', shown(self.home['zh']))
        for pre in ('', 'zh/'):
            self.assertEqual(self.sitemap[O + pre], asof)
        for lang in ('en', 'zh'):
            self.assertEqual(next(b for b in blocks(self.home[lang]) if b['@type'] == 'Dataset')['dateModified'], asof)
        for name in ('llms.txt', 'llms-full.txt'):
            text = (self.site / name).read_text(encoding='utf-8')
            self.assertIn(f'Data as of {asof};', text, name)
        llms = (self.site / 'llms.txt').read_text(encoding='utf-8')
        self.assertIn(f'data checked {asof})', llms)
        self.assertNotIn('Network data as of', llms)

    def test_each_structured_data_object_has_its_own_script(self):
        for page in [*self.home.values(), self.pages['bitcoin', 'en'], self.pages['bitcoin', 'zh']]:
            for b in blocks(page):
                self.assertIsInstance(b, dict)
                self.assertEqual(b['@context'], 'https://schema.org')
                self.assertTrue(b['@type'])

    def test_home_pages_have_website_and_dataset(self):
        for lang, pre in (('en', ''), ('zh', 'zh/')):
            types = {b['@type']: b for b in blocks(self.home[lang])}
            self.assertEqual(types['WebSite']['url'], O + pre)
            self.assertEqual(types['WebSite']['name'], B.TEXT[lang]['brand'])
            self.assertEqual(types['WebSite']['inLanguage'], 'zh-Hans' if lang == 'zh' else 'en')
            self.assertIn('Dataset', types)

    def test_chain_pages_have_breadcrumbs_and_four_questions_written_on_the_page(self):
        for (cid, lang), page in self.pages.items():
            with self.subTest(chain=cid, lang=lang):
                pre = 'zh/' if lang == 'zh' else ''
                by = {b['@type']: b for b in blocks(page)}
                crumbs = by['BreadcrumbList']['itemListElement']
                self.assertEqual([x['item'] for x in crumbs], [O + pre, f'{O}{pre}chains/{cid}/'])
                self.assertEqual([x['position'] for x in crumbs], [1, 2])
                qs = by['FAQPage']['mainEntity']
                self.assertEqual(len(qs), 4, [q['name'] for q in qs])
                text = shown(page)
                for i, q in enumerate(qs):
                    self.assertIn(q['name'], text)
                    a = q['acceptedAnswer']['text']
                    if i:  # "Can holders use…" and "What to watch next": one block each, word for word
                        self.assertIn(a, text)
                    for s in sentences(a):
                        self.assertIn(s, text, f'{q["name"]}: not on the page: {s}')

    def test_llms_full_lists_every_chain(self):
        text = (self.site / 'llms-full.txt').read_text(encoding='utf-8')
        self.assertIn(E.REPO_SHORT, text)
        self.assertIn(E.HANDLE, text)
        self.assertIn(f'{O}llms-full.txt', (self.site / 'llms.txt').read_text(encoding='utf-8'))
        entries = re.split(r'\n## ', text)[1:]
        self.assertEqual(len(entries), len(self.chains))
        for c in self.chains:
            with self.subTest(chain=c['id']):
                e = next(x for x in entries if f'- Page: {O}chains/{c["id"]}/ ' in x)
                self.assertIn(f"- Stage {c['stage']} on the 0–5 scale: {B.STAGE_NAMES['en'][c['stage']]}\n", e)
                self.assertIn(f"- Basis: {' '.join(c['stage_basis']['en'].split())}\n", e)
                self.assertIn(f"- Last checked: {c['last_reviewed']}\n", e)


if __name__ == '__main__':
    unittest.main(verbosity=2)
