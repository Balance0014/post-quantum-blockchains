#!/usr/bin/env python3
"""One form for every coin (0.7.30, P217). Read from the built site, in English and Chinese:

  1. The top part of every chain page (everything above the progress list) has the same blocks in the same order. A block that depends on
     a state (pending listing, news of the last weeks, a correction, a check over 90 days old) is there exactly for the chains in that
     state, whichever coin they are; any other block, card cell, heading or small label is on every page or on none. "Caveats" had stood
     on 4 of 113 pages, "No identified team" and a parameter note on one, a fourth card cell on one.
  2. A home row carries the name, the ticker line and the "New" tag, nothing else.
  3. What a record says about an older parameter set stands on that chain's own page: no list, label, card, share text, search text or
     feed elsewhere says it, and no share text of that page. Above the progress list the page gives the reason to move once, in the
     slot on what holders can do. The method page keeps the rule for "Partly", with no coin named.
  4. The address of the category page that held one coin leads to that coin's page.

Run: python3 -B tests/test_chain_slots.py   (PQ_SITE=<built site folder> reuses a build)"""
import json
import re
import sys
import unittest
from collections import defaultdict
from html import unescape
from html.parser import HTMLParser
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import listing as LST  # noqa: E402

VOID = {'br', 'img', 'meta', 'link', 'input', 'hr', 'source', 'wbr'}
LANGS = {'en': '', 'zh': 'zh/'}
CELLS = {'en': ['Signature in use now', 'What holders do'], 'zh': ['现在用的签名', '持币人要做什么']}
# the slots, in order; None: on every page. A state's rule is a function of the chain's own record, or 'some' for what only the build
# knows (news and corrections are dated): then the block has to be there for several chains, never for one
SLOTS = [
    ('header h1', None), ('header ans', None), ('header meta', None), ('header pg-share', None),
    ('watch-note', lambda c, lang: LST.is_watch(c)),
    ('toc', None), # 0.7.32: the contents lead the page, so a phone's row of chapters is there from the first screen
    ('card ha-plan', None), ('card ha-sig', None), ('card ha-act', None),
    ('card ha-sq', lambda c, lang: lang == 'en' and not LST.is_watch(c)),
    ('card row-btns', lambda c, lang: not LST.is_watch(c)),
    ('card corr-line', 'some'), ('card wy-foot', None),
    ('stale', 'some'), ('d-algo', None), ('d-cov', None),
]
# the small labels a header may carry, each by a rule that holds for any chain: first listed in the last 14 days, pending listing,
# and since 0.7.33 the stage badge beside the name (its number is the chain's stage)
LABELS = {'newb', 'wtag', 'pend', 'badge', 'plain', 's0', 's1', 's2', 's3', 's4', 's5'}
PLAIN = {'catm', 'mono', 'nb', 'nb-w', 'term', 'vh'}


class Tree(HTMLParser):
    def __init__(self, h):
        super().__init__(convert_charrefs=True)
        self.root = {'tag': 'root', 'a': {}, 'c': []}
        self.st = [self.root]
        self.feed(re.sub(r'<script.*?</script>|<svg.*?</svg>|<!--.*?-->', '', h, flags=re.S))

    def handle_starttag(self, t, a):
        n = {'tag': t, 'a': dict(a), 'c': []}
        self.st[-1]['c'].append(n)
        if t not in VOID:
            self.st.append(n)

    def handle_startendtag(self, t, a):
        self.st[-1]['c'].append({'tag': t, 'a': dict(a), 'c': []})

    def handle_endtag(self, t):
        for i in range(len(self.st) - 1, 0, -1):
            if self.st[i]['tag'] == t:
                del self.st[i:]
                break

    def handle_data(self, d):
        self.st[-1]['c'].append(d)


def kids(n):
    return [x for x in n['c'] if not isinstance(x, str)]


def cls(n):
    return (n['a'].get('class') or '').split()


def walk(n):
    for x in kids(n):
        yield x
        yield from walk(x)


def text(n):
    return n if isinstance(n, str) else ''.join(text(x) for x in n['c'])


def name_of(n):
    """A block's name: the slot it is known by, else its tag, id and classes as they are, which no slot has."""
    known = [w for w, _ in SLOTS]
    c = [n['a'].get('id') or ''] + cls(n) + [n['tag']]
    for w in c:
        for pre in ('', 'header ', 'card '):
            if w and pre + w in known:
                return w
    return n['tag'] + ('#' + n['a']['id'] if n['a'].get('id') else '') + ''.join('.' + x for x in cls(n))


def top_of(page):
    """The blocks above the progress list, in order; the card's row names; the classes of small labels in the header and the card."""
    page = next(n for n in walk(Tree(page).root) if cls(n) == ['page'])
    out, cells, labels = [], [], set()
    for n in kids(page):
        if n['tag'] == 'header':
            out += ['header ' + name_of(x) for x in kids(n)]
            labels |= {w for x in kids(n) if 'meta' in cls(x) for y in walk(x) for w in cls(y)}
        elif 'answer' in cls(n):
            for x in kids(n):
                if x['a'].get('id') == 'holders':
                    out += ['card ' + name_of(y) for y in kids(x)]
                    cells = [text(kids(y)[0]).strip() for y in kids(x)][:2]
                    # the holder's questions (asks in data/holders.json, nine chains) follow the holder's row, each a block of its own
                    if any([w['tag'] for w in kids(y) if 'ask' not in cls(w)] != ['h2', 'div'] or any('ask' in cls(w) for w in kids(y)[:2]) for y in kids(x)):
                        out.append('card holders: a row of another shape')
                    continue
                out.append('card ' + name_of(x))
        elif 'dmain' in cls(n):
            for x in kids(n):
                if x['a'].get('id') == 'd-prog':
                    break
                out.append(name_of(x))
        elif 'crumb' in cls(n) or 'cnav' in cls(n):
            continue
        else:
            out.append('toc' if 'toc' in cls(n) else name_of(n))
    return out, cells, labels


class Built(unittest.TestCase):
    @classmethod
    def setUpClass(cls_):
        cls_.site = built.site()
        cls_.chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']

    def html(self, rel):
        return (self.site / rel).read_text(encoding='utf-8')


class SameSlots(Built):
    def test_every_chain_page_has_the_same_blocks_in_the_same_order(self):
        order = [w for w, _ in SLOTS]
        for lang, pre in LANGS.items():
            on = defaultdict(set)
            for c in self.chains:
                with self.subTest(lang=lang, chain=c['id']):
                    blocks, cells, _ = top_of(self.html(f"{pre}chains/{c['id']}/index.html"))
                    self.assertEqual([b for b in blocks if b not in order], [], 'a block no other coin has a slot for')
                    self.assertEqual(blocks, sorted(set(blocks), key=order.index), 'each slot once, in the one order')
                    self.assertEqual(cells, CELLS[lang], 'the first card has the same two rows')
                    for w, rule in SLOTS:
                        if rule is None or callable(rule):
                            self.assertEqual(w in blocks, rule is None or bool(rule(c, lang)), f'{w}: there for every chain in this state, and for no other')
                    for b in blocks:
                        on[b].add(c['id'])
            for w, rule in SLOTS:
                if rule == 'some':
                    self.assertNotEqual(len(on[w]), 1, f'{lang}: {w} is on one page only: {on[w]}')

    def test_no_small_label_of_its_own(self):
        for lang, pre in LANGS.items():
            for c in self.chains:
                with self.subTest(lang=lang, chain=c['id']):
                    _, _, labels = top_of(self.html(f"{pre}chains/{c['id']}/index.html"))
                    own = labels - LABELS - PLAIN
                    self.assertEqual(own, set(), 'a label no rule of the page gives')

    def test_the_badge_beside_the_name_is_the_stage(self):
        for lang, pre in LANGS.items():
            for c in self.chains:
                with self.subTest(lang=lang, chain=c['id']):
                    head = re.search(r'<header class="dhead.*?</header>', self.html(f"{pre}chains/{c['id']}/index.html"), re.S)
                    got = re.findall(r'class="badge[^"]*\bs([0-5])\b', head[0]) + re.findall(r'class="badge pend">[^<]*?·\s([0-5])\s', head[0]) if head else None
                    self.assertEqual(set(got or []), {str(c['stage'])})

    def test_the_question_headings_are_the_same_words(self):
        for lang, pre in LANGS.items():
            heads = defaultdict(set)
            for c in self.chains:
                nm = c.get('zh_name') or c['name'] if lang == 'zh' else c['name']
                h = self.html(f"{pre}chains/{c['id']}/index.html")
                got = tuple(re.sub(r'\s+', ' ', unescape(re.sub(r'<[^>]+>', '', x))).replace('\xa0', ' ').replace(nm, '…').replace(' ', '') for x in re.findall(r'<section class="hs" id="ha-(?:sig|plan|act)"><h2>(.*?)</h2>', h, re.S))
                heads[got].add(c['id'])
            self.assertEqual(len(heads), 1, {k: sorted(v)[:4] for k, v in heads.items()})

    def test_a_home_row_has_the_name_the_ticker_line_and_the_new_tag_only(self):
        for lang, pre in LANGS.items():
            cells = re.findall(r'<tr class="row[^"]*" data-id="([^"]+)">\s*<td class="c-chain">(.*?)</td>', self.html(pre + 'index.html'), re.S)
            self.assertGreater(len(cells), 10)  # the rows in the page as it is sent; tests/e2e/pages.spec.js reads all of them
            for cid, cell in cells:
                own = {re.split(r'\s+', x)[0] for x in re.findall(r'<span class="([^"]+)"', cell)} - {'cic', 'nmr', 'nmt', 'sub', 'newb', 'rk', 'sdot', 'term'}
                self.assertEqual(own, set(), f'{lang} {cid}: {cell[:300]}')


class RowsReadRight(Built):
    """0.7.31: with a set for each scheme a chain has chosen, and an introduction for every chain, what the rows say."""
    def test_parameter_sets_are_in_the_page_s_language_and_an_unnamed_set_is_not_called_standard(self):
        unnamed = 0
        for lang, pre in LANGS.items():
            for c in self.chains:
                if not c.get('sig_sets'):
                    continue
                cells = [re.sub(r'<[^>]+>', '|', x) for x in re.findall(r'<td data-l="(?:Parameters|参数集)"><div class="v">(.*?)</div>', self.html(f"{pre}chains/{c['id']}/index.html"))]
                self.assertEqual(len(cells), len(c['sig_sets']), f"{lang} {c['id']}")
                for x in cells:
                    with self.subTest(lang=lang, chain=c['id'], cell=x):
                        if lang == 'zh':
                            self.assertNotRegex(x, r'parameter set|not stated|defined in|height')
                        if 'not stated' in x or '未写明' in x:
                            unnamed += 1
                            self.assertNotRegex(x, r'(?i)standard|标准')
        self.assertEqual(unnamed, 2 * sum(r['params'] == 'parameter set not stated' for c in self.chains for r in c.get('sig_sets') or []))

    def test_a_former_name_is_said_once(self):
        with_former = [c for c in self.chains if c.get('formerly')]
        self.assertTrue(with_former)
        for lang, pre in LANGS.items():
            for c in with_former:
                m = re.search(r'<span class="k">(?:About the project|项目介绍)</span><span class="v">(.*?)</span>', self.html(f"{pre}chains/{c['id']}/index.html"), re.S)
                self.assertEqual(re.sub(r'<br>.*', '', m.group(1), flags=re.S).count(c['formerly']), 1, f"{lang} {c['id']}")


# a name that means this chain, and the words for the older set; both in one piece of text
WHO = re.compile(r'Raqcoin|\bRAQ\b|ABCMint')
OLD = re.compile(r'(?i)\bbroken\b|\bbreaks?\b|攻破|公开攻击|旧密钥|旧参数|old(?:er)? (?:keys?|param)|genesis-era|classical attack|forged|still accepts')
LABEL = re.compile(r'Old parameters broken|旧参数已被攻破|still accepts old keys|仍接受旧密钥|Rainbow\(16,32,32,32\)[^"<]{0,80}(?:broken|攻破)')


def pieces(path, t):
    """The texts a reader, a crawler or a share gets from a file, one by one: text blocks, attributes and strings in the page's data."""
    if path.suffix != '.html':
        yield from re.split(r'\n|(?<=")[,:]', t)
        return
    for s in re.findall(r'<script[^>]*>(.*?)</script>', t, re.S):
        yield from re.findall(r'"((?:[^"\\]|\\.)*)"', s)
    t = re.sub(r'<(script|style)[^>]*>.*?</\1>', '', t, flags=re.S)
    yield from (unescape(m) for m in re.findall(r'(?:content|title|alt|data-[a-z-]+|aria-label)="([^"]*)"', t))
    yield from unescape(re.sub(r'<[^>]+>', '', re.sub(r'</(?:p|li|td|th|tr|div|h\d|dd|dt|section|summary|pre)>|<br>', '\n', t))).split('\n')


class OwnPageOnly(Built):
    def test_nothing_outside_the_page_carries_the_matter_of_the_older_set(self):
        bad, read = [], 0
        for f in sorted(self.site.rglob('*')):
            rel = f.relative_to(self.site).as_posix()
            # the page itself, the data files (nothing is removed from the data), the archived versions, the page program (its strings are checked below)
            if f.suffix not in ('.html', '.json', '.txt', '.xml', '.svg') or re.match(r'v/|data/|og/jobs\.json|(?:zh/)?chains/raqcoin/index\.html', rel):
                continue
            read += 1
            t = f.read_text(encoding='utf-8')
            if WHO.search(t):
                bad += [f'{rel}: {x.strip()[:160]}' for x in pieces(f, t) if WHO.search(x) and OLD.search(x)]
            bad += [f'{rel}: {m.group(0)}' for m in LABEL.finditer(t)]
        self.assertGreater(read, 1500)
        self.assertEqual(bad, [])

    def test_the_page_program_has_no_label_filter_or_share_text_for_it(self):
        for f in ('app.js',):
            t = (self.site / 'assets' / f).read_text(encoding='utf-8')
            self.assertEqual([m.group(0) for m in LABEL.finditer(t)], [])
            self.assertNotIn('view-broken', t)

    def test_its_share_texts_and_images_do_not_say_it(self):
        for lang, pre in LANGS.items():
            pops = [unescape(x) for x in re.findall(r'<div class="share-pop" id="[^"]+"[^>]*?data-t="([^"]*)"', self.html(pre + 'chains/raqcoin/index.html'))]
            self.assertGreaterEqual(len(pops), 3)
            for t in pops:
                self.assertIsNone(OLD.search(t), t)
                self.assertNotRegex(t, r'(?i)public analysis|公开分析', 'said in the parameter row, as for every coin')
        spec = self.site / 'og' / 'jobs.json'
        if not spec.exists():  # the cards are drawn: the plan is gone
            return
        jobs = [j for j in json.loads(spec.read_text(encoding='utf-8'))['jobs'] if 'raqcoin' in j['file']]
        self.assertGreaterEqual(len(jobs), 6)
        for j in jobs:
            job = json.loads(json.dumps(j['job']))
            R = job.get('rows')
            if R and R['kind'] == 'prog':  # the image shows the newest step only
                R['rows'] = R['rows'][:1]
            if R and R['kind'] == 'sigs':
                self.assertIsNone(R['brk'], 'no tile about breaks: "None found" would be wrong, a count would be the matter itself')
            self.assertIsNone(OLD.search(json.dumps(job, ensure_ascii=False)), j['file'])

    def test_the_page_says_why_an_old_address_should_move_once_in_the_holder_slot(self):
        for lang, pre in LANGS.items():
            h = self.html(pre + 'chains/raqcoin/index.html')
            top = h[h.index('<header class="dhead'):h.index('id="d-prog"')]
            top = re.sub(r'<script.*?</script>', '', top, flags=re.S)
            slot = re.search(r'<section class="hs" id="ha-act"[^>]*>.*?</section>', top, re.S).group(0)
            said = lambda x: re.findall(r'(?i)\bbroken\b|攻破', re.sub(r'<[^>]+>', '', x))
            card = top[:top.index(slot)] + top[top.index(slot) + len(slot):top.index('id="d-algo"')]
            self.assertEqual(len(said(slot)), 1, f'{lang}: the reason, once')
            self.assertEqual(said(card), [], f'{lang}: and in no other slot of the header or the card')

    def test_the_rule_for_partly_is_said_once_on_the_method_page_with_no_coin(self):
        for lang, pre, rx in (('en', '', r'still accepts keys on publicly broken parameters'), ('zh', 'zh/', r'仍接受用已公开攻破的参数生成的密钥')):
            body = re.sub(r'<script.*?</script>', '', self.html(pre + 'method/index.html'), flags=re.S).replace('\xa0', ' ')
            self.assertEqual(len(re.findall(rx, body)), 1)

    def test_the_old_category_address_leads_to_the_page(self):
        for lang, pre in LANGS.items():
            h = self.html(pre + 'view/view-broken/index.html')
            to = f'/post-quantum-blockchains/{pre}chains/raqcoin/'
            self.assertIn(f'<meta http-equiv="refresh" content="0; url={to}">', h)
            self.assertIn('<meta name="robots" content="noindex">', h)
            self.assertIn(f'<a href="{to}">', h)
        self.assertNotIn('view-broken', self.html('sitemap.xml'))

    def test_our_own_notes_do_not_reach_the_page(self):
        """0.7.32: notes written for ourselves (versions, reasons, names of tests) were sent with every chain page."""
        for p in ('index.html', 'zh/index.html', 'chains/bitcoin/index.html', 'zh/chains/bitcoin/index.html', 'compare/index.html', 'designers/index.html'):
            with self.subTest(page=p):
                self.assertEqual([x[:80] for x in re.findall(r'<!--.*?-->', self.html(p), re.S) if 'Cloudflare' not in x and len(x) > 24], [])

    def test_a_chain_has_one_name(self):
        """0.7.31: "Gate Layer / GateChain" was the one record with two names, and the one row of two lines on a computer. The other name
        belongs in aliases, where search finds it."""
        chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        self.assertEqual([c['name'] for c in chains if re.search(r'[/|(（]|, ', c['name'])], [])
        self.assertIn('GateChain', next(c for c in chains if c['id'] == 'gate-layer')['aliases'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
