#!/usr/bin/env python3
"""What search engines and AI assistants read about each page, on a site built from the real data:

- descriptions: a chain page's opens with the page's own answer (Yes, Partly or Not yet), the day it was checked and the reason,
  then the stage, within the length limit and in whole sentences the page itself shows (0.7.30); the
  home page's says what the site is, with the chain count, in 155 characters (80 in Chinese);
- one date per chain page: the description's "last checked" date, the FAQPage dateModified, the answer sentence and the
  "Checked" date in the page header are the same (the sitemap's lastmod is the day the page's words changed: tests/test_page_dates.py); the home page, its Dataset, llms.txt and llms-full.txt give the
  data date the home page shows;
- structured data: each object in its own script element; WebSite, Dataset and a one-question FAQPage on the home pages;
  BreadcrumbList and a FAQPage on every chain page (the first question is the page's own, "Is Bitcoin (BTC) quantum resistant?", answered with
  the answer sentence and the step the chain is on; then the headings of the card under the chain's name, a holder's own questions, and in English
  only "Is Bitcoin quantum safe?", answered with facts), each question and answer written on the page itself;
- llms-full.txt lists every chain with its stage, basis, check date and page, and carries the credit.

Also the description trimmer (build_site.fit_text) on small cases. Runs without network (Node renders the pages):

  python3 -B tests/test_seo_head.py
"""
import json
import re
import sys
import unittest
from datetime import datetime
from html import unescape
from html.parser import HTMLParser
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import embeds as E  # noqa: E402

O = B.ORIGIN + B.PUBLIC_BASE
# a sample for the date checks: the two largest chains, chains with a "Corrected" line, stage 0, 4 and 5, and chains whose
# claims were checked on other days
# a chain pending listing (scripts/listing.py) has a page but no sitemap entry, FAQ or date line: the sample is the listed ones
_WATCH = {c['id'] for c in json.loads((Path(__file__).resolve().parents[1] / 'data/chains.json').read_text(encoding='utf-8'))['chains'] if not __import__('listing').is_listed(c)}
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
    # a basis in parts (0.7.4) puts a ↗ source icon after each part, a step (0.7.31) its source links; neither is a word of the sentence (as in chain_card)
    p.feed(re.sub(r'<a class="(?:bp-src|wy-a)"[^>]*>.*?</a>', '', page, flags=re.S))
    return re.sub(r'\s+', ' ', ''.join(p.out))


def meta(page, name):
    m = re.search(rf'<meta (?:name|property)="{name}" content="([^"]*)"', page)
    return unescape(m.group(1)) if m else None


def blocks(page):
    return [json.loads(m.group(1)) for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)]


def header_date(page, lang):
    """The day at the top of the page: said once, in the answer sentence (0.7.30)."""
    top = shown('<main>' + re.sub(r'<div class="pg-share">.*', '', page[page.index('<h1'):page.index('class="card answer')], flags=re.S) + '</main>')
    if lang == 'en':
        days = re.findall(r'checked (\d{1,2} \w{3} \d{4})', top)
        assert len(days) == 1, days
        return datetime.strptime(days[0], '%d %b %Y').strftime('%Y-%m-%d')
    days = re.findall(r'(\d{4}-\d{2}-\d{2}) 核对', top)
    assert len(days) == 1, days
    return days[0]


def text_after(text, start):
    """Whether `start` is what follows the page's question (H1), its first question mark."""
    return re.split(r'[?？]', text, maxsplit=1)[1].strip().startswith(start)


def sentences(text):
    return [s for s in re.split(r'(?<=[.!?。！？])\s*', text) if s.strip()]


class FitText(unittest.TestCase):
    """build_site.fit_text: whole sentences first, then a cut between words that keeps the qualifiers."""

    def test_sizes_are_not_phone_numbers(self):
        # 12-23, seen on an iPhone: Safari made call links of key sizes ("548-4615 B", "7856 / 16224") on the chain pages
        page = (ROOT / 'scripts/site/page.html').read_text(encoding='utf-8')
        self.assertIn('<meta name="format-detection" content="telephone=no">', page)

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
        cls.site = built.site()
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
                # 0.7.30: the page's own answer first (the word, the day, the reason), then the stage
                head = re.match(r'.+?: (Yes|Partly|Not yet) \(last checked (\d{4}-\d{2}-\d{2})\)\. ' if lang == 'en' else r'.+?：(能|部分能|还不能)（最近核对 (\d{4}-\d{2}-\d{2})）：', d)
                self.assertIsNotNone(head, f'the description starts with the answer and the check date: {d}')
                rest = re.sub(r' ?Stage \d on the 0–5 scale: [^.]+\.|阶段 \d（0–5）：[^。]+。', '', d[head.end():]).strip()
                self.assertTrue(rest, f'the description carries the reason too: {d}')
                self.assertRegex(rest, r'[。？！]$' if lang == 'zh' else r'[.?!]$', f'ends in the middle of a sentence: {d}')
                text = shown(page)
                self.assertTrue(text_after(text, f"{head.group(1)}{', checked' if lang == 'en' else '，'}"), f'the page does not open with the same answer: {d}')
                for s in sentences(rest):
                    self.assertIn(s.strip(), text, f'{d}: not on the page')
                self.assertEqual(d, meta(page, 'og:description'))

    def test_a_description_names_the_stage_the_page_shows(self):
        """12-25: the 18 chains pending listing said "has no stage yet" in search results and link previews, above a page that shows one.
        Every chain page, listed or pending, in both languages: each description (search, link preview, structured data) that speaks of a
        stage gives the number and the name of the badge under the title; a pending chain's always does, and says that it is pending."""
        seen = {'listed': 0, 'watch': 0}
        for lang, pre in (('en', ''), ('zh', 'zh/')):
            for f in sorted((self.site / pre / 'chains').glob('*/index.html')):
                page = f.read_text(encoding='utf-8')
                head = page[page.index('</h1>'):page.index('class="pg-share"', page.index('</h1>'))] if '</h1>' in page and 'class="pg-share"' in page else page
                badge = re.search(r'<span class="badge s(\d)"><b>(\d)</b>([^<]+)</span>', head) or re.search(r'<span class="badge pend">[^<]*?·\s((\d))\s([^<]+)</span>', head)  # 0.7.39: a pending chain's stage is in a grey badge
                if not badge:
                    continue  # a chain moved out has no badge
                n, name = badge.group(2), unescape(badge.group(3))
                pending = 'class="badge pend"' in head
                seen['watch' if pending else 'listed'] += 1
                descs = [meta(page, k) for k in ('description', 'og:description', 'twitter:description')]
                descs += [b['description'] for b in blocks(page) if 'description' in b]
                with self.subTest(chain=f.parent.name, lang=lang):
                    for d in descs:
                        self.assertNotRegex(d, r'(?i)no stage|not (?:been )?rated|unrated|(?:没有|尚未|还没|未)评定', 'the page shows a stage')
                        said = re.findall(r'(?i)stage (\d)[^.]*?(?:: ([^.]+))?\.' if lang == 'en' else r'阶段 (\d)[^。]*?(?:：([^。]+))?。', d)
                        self.assertEqual({k for k, _ in said} - {n}, set(), d)
                        # stage 0 of a listed chain is worded as what it lacks, a public plan (build_site.chain_desc)
                        if n != '0' or pending:
                            self.assertEqual({w.lower() for _, w in said} - {name.lower()}, set(), d)
                        if pending:
                            self.assertTrue(said, f'no stage in it: {d}')
                            self.assertIn('待收录' if lang == 'zh' else 'pending listing', d)
        self.assertEqual(seen['listed'], 2 * len(self.chains))
        self.assertEqual(seen['watch'], 2 * len(_WATCH))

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
                    ans = re.search(r'<p class="ans [^"]*">(.*?)</p>', page, re.S).group(1)
                    self.assertIn(reviewed if lang == 'zh' else B.say_date(reviewed, 'en'), shown('<main>' + ans + '</main>'))

    def test_home_data_and_llms_files_give_the_data_date(self):
        asof = datetime.strptime(re.search(r'data as of (\d{1,2} \w{3} \d{4})', shown(self.home['en'])).group(1), '%d %b %Y').strftime('%Y-%m-%d')
        self.assertIn(f'数据截至 {asof}', shown(self.home['zh']))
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

    def test_chain_pages_have_breadcrumbs_and_questions_written_on_the_page(self):
        for (cid, lang), page in self.pages.items():
            with self.subTest(chain=cid, lang=lang):
                pre = 'zh/' if lang == 'zh' else ''
                by = {b['@type']: b for b in blocks(page)}
                crumbs = by['BreadcrumbList']['itemListElement']
                self.assertEqual([x['item'] for x in crumbs], [O + pre, f'{O}{pre}chains/{cid}/'])
                self.assertEqual([x['position'] for x in crumbs], [1, 2])
                qs = by['FAQPage']['mainEntity']
                # 0.7.31: the plan is told by the steps, whose heading is no question, so it is part of the first answer; each question a
                # holder asks (data/holders.json) is one here too. "quantum safe?" is asked in English only
                self.assertEqual(len(qs), (4 if lang == 'en' else 3) + page.count('<div class="ask">'), [q['name'] for q in qs])
                self.assertIn('<section class="steps" id="ha-plan"><h2>', page)
                text = shown(page)
                h1 = shown('<main>' + re.search(r'<h1[^>]*>(.*?)</h1>', page, re.S).group(1) + '</main>').strip()
                self.assertEqual(qs[0]['name'], h1, 'the first question is the page heading')
                nm = next(c.get('zh_name') if lang == 'zh' and c.get('zh_name') else c['name'] for c in self.chains if c['id'] == cid)
                for q in qs:
                    # the page's words, with nothing but the chain's name before a heading that stands under it on the page
                    self.assertIn(q['name'] if q['name'] in text else q['name'].removeprefix(f"{nm}{'：' if lang == 'zh' else ': '}"), text)
                    # word for word; a label that ends its line on the page ("ECDSA", "Timing") gets its full stop or colon here
                    for s in sentences(q['acceptedAnswer']['text']):
                        for part in [s] if s.strip() in text else re.split(r'(?<=[:：])', s):
                            self.assertIn(part.strip().rstrip('.:。：'), text, f'{q["name"]}: not on the page: {s}')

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
