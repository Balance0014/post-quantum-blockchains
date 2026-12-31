"""Text density check for the built website: repeated sentences, long explanation blocks, and the judgment words in use.

Usage:
  python3 -B scripts/density.py [--site _site] [--pages home,chains/bitcoin/,...] [--all] [--report | --strict]

Reads the built HTML (scripts/build_site.py writes each page with its content already rendered, so the static HTML is what a reader
sees before any script runs). For every page, in both languages:
  1. Repeated sentences: a sentence of 12 or more characters that appears more than once on the same page.
  2. Long explanation blocks: a visible paragraph, list item, definition or caption longer than 40 characters (Chinese pages)
     or 90 characters (English pages). Text inside tables, charts (svg), menus, buttons and form fields, and the "ⓘ" definition
     popovers (they are attributes, not page text) does not count.
  3. Repeated phrases: 10+ characters (Chinese) or 30+ (English) shared by two or more different blocks of the page, so
     one fact written in several places shows up even when the sentences around it differ. Menus, tables, buttons, the
     footer and the credit line under figures are left out.
  4. Judgment words, listed with where they occur; they are only reported, never counted against the limits.
--report prints everything and always exits 0. --strict exits 1 when any page has a repeated sentence or a long block over the
limits. --baseline FILE (used in CI) exits 1 when a page has more long blocks, repeated sentences or repeated phrases than FILE records,
so the text can only get shorter (X post summaries are held to their own limit instead, see XPOST_LIMIT); after a pass that shortens pages, record the new counts with --write-baseline FILE.
"""
import argparse
import collections
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

LIMIT = {'zh': 40, 'en': 90}
# 0.7.56: the most one paragraph may hold: 70 Chinese characters or 45 English words. In Chinese a Latin word or a number counts as one, as it is
# read. The pages in WITHIN have no paragraph over it, ever; elsewhere the baseline holds the count until each is rewritten.
PARA = {'zh': 70, 'en': 45}
WITHIN = {'topics/', 'quantum-threat/', 'did-ai-break-bitcoin/', 'listing/', 'quantum-address-check/', 'edge-cases/', 'ethereum-layer-2/', 'ml-dsa/',
          'quantum-resistant-privacy-coins/', 'questions/'}
MIN_REPEAT = 12
DEFAULT_PAGES = ['', 'chains/bitcoin/', 'chains/raqcoin/', 'attention/', 'method/', 'about/', 'data/', 'disclaimer/']
JUDGE_ZH = ['正式', '官方', '首个', '唯一', '最', '全部', '已采纳', '已上线', '已完成', '能用', '被攻破', '安全']
JUDGE_EN = ['official', 'first', 'only', 'all', 'adopted', 'launched', 'completed', 'broken']

BLOCK = {'p', 'li', 'dd', 'dt', 'figcaption', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'summary', 'div', 'section', 'article', 'ul', 'ol', 'dl', 'main',
         'header', 'footer', 'aside', 'details', 'figure', 'br'}
EXPLAIN = {'p', 'li', 'dd', 'figcaption', 'blockquote'}  # blocks that count as explanations (not headings, labels or buttons)
SKIP_TAGS = {'script', 'style', 'svg', 'noscript', 'template', 'table', 'nav', 'button', 'select', 'textarea', 'label', 'head', 'pre', 'code'}
SKIP_CLASS = {'ev-l',  # how often a number is read and its day: one short label, the same under every number that changes (0.7.67)
              'nt-b', 'nt-d', 'sr', 'chips', 'chip', 'term', 'toc', 'kpis', 'embed', 'snip', 'fig-b', 'fig-f', 'acts', 'cite', 'dli',
              'fmul',  # the label at the end of a filter row whose numbers count a chain more than once (0.7.63)
              'own'}  # own: "(the project's own word)" after a row of the timeline, a label (0.7.45)
WM_CLASS = {'crd', 'wm', 'svg-wm'}  # the credit/watermark line under a figure or card: left out of the phrase check
MIN_PHRASE = {'zh': 10, 'en': 30}
# A timeline row's fixed status line, "Status: <status> · Source ↗" (app.js tlItem), is the same template on every row, so
# two unmerged proposals are not "one fact written twice". Such a block, whole, is left out of the phrase and sentence
# checks (0.7.4, 12-09): only this exact prefix and suffix, with a short status between them and no other separator.
TEMPLATE_ROWS = {'en': ('Status: ', ' · Source ↗'), 'zh': ('状态：', ' · 出处 ↗')}


ARCHIVED = {'en': ' Archived ↗', 'zh': ' 存档 ↗'}  # 12-22: the patrol's source_archive.py adds this link after the source on some rows


def is_template_row(text, lang):
    pre, suf = TEMPLATE_ROWS[lang]
    if text.endswith(suf + ARCHIVED[lang]):
        text = text[:-len(ARCHIVED[lang])]
    mid = text[len(pre):-len(suf)] if text.startswith(pre) and text.endswith(suf) else None
    return mid is not None and 0 < len(mid) <= 40 and ' · ' not in mid
# X posts in the list (/x/ and the chain pages), 0.7.12 (12-16): new posts arrive every day by design, so a post's summary (the
# <p> directly inside <div class="xb">) is not counted among a page's long blocks and cannot make a page "denser" than its
# baseline. Instead each summary has its own hard limit, just above the longest summary approved on 2026-12-16 (256 English
# characters, 102 Chinese); an overlong summary fails the check whatever the baseline says. Six summaries already live on
# the site are longer than that; they are reviewed and listed here by post id, and nothing else is exempt.
XPOST_LIMIT = {'en': 260, 'zh': 105}
XPOST_LISTED = {'2127406241932558499', '2127448554340041174', '2127887339263549790', '2127838995283431916', '2103497564310130765', '2108230669214072966'}
# The "who" line of a post (name, role, relation, type) is a label: the same speaker's label under several posts is not one
# fact written twice, so those lines stay out of the repeated-phrase check. A post's summary is still compared with our own
# text: a phrase of the usual length shared by a summary and any of our own blocks counts; one shared only between posts does not.
# 0.7.30: a chain page opens with its answer in one sentence (p.ans), the summary of what the page then sets out, so sharing words
# with the detail below is its job: it is left out of the phrase and long-block counts and held to its own limit instead, whatever the
# baseline says. The signature's name (p.hs-k, "ECDSA") is a label under its heading, not a sentence.
ANSWER_LIMIT = {'en': 125, 'zh': 65}
# 0.7.31 (P209): the stream on /changes/ and /x/, and the news card on the home page (the stream's newest rows), change with the day's
# data, so a count of them would turn red the morning after a new entry. An entry is therefore not counted; its sentence is held to a hard
# limit of its own instead: a post's (p.upd-t in li.upd-x) to XPOST_LIMIT, a progress sentence to ENTRY_LIMIT. Its head (div.upd-h,
# p.upd-w) and "We checked" (div.upd-ck, the chain's newest step under each of its posts, by design) are labels, and the one link to its
# own source is not counted either (ENTRY_SRC). Everything else on these pages is counted as before.
ENTRY_LIMIT = {'en': 170, 'zh': 80}  # as validate.py holds the plain-words sentence (news) of a milestone
# 0.7.60: a row of a chain page's folded sources says which statement the source stands behind (span.pv-t), so it repeats that statement by its job; the
# groups are named by the chapters. Such a row is a label, held to the length of a paragraph (PARA).
LABEL = ('xh', 'answer', 'entry', 'source')  # kinds left out of the repeats: labels, and sentences with a limit of their own
STATUS_HREF = re.compile(r'/status/(\d+)')
VOID = {'br', 'img', 'input', 'meta', 'link', 'hr', 'source', 'wbr', 'col', 'area', 'base', 'track'}


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.out, self.cur, self.cur_tag, self.hidden, self.wm, self.cur_wm = [], [], [], None, 0, 0, False
        self.cur_kind, self.posts, self.cur_id, self.in_entry = None, [], None, False

    def start_block(self, tag, kind=None):
        self.flush()
        self.cur_tag = tag
        self.cur_kind = kind

    def flush(self):
        text = re.sub(r'\s+', ' ', ''.join(self.cur)).strip()
        if self.in_entry and not self.cur_kind:  # an entry's words outside its sentence: the stage badge at its end
            self.cur_kind = 'xh'
        self.in_entry = False
        self.cur, wm, self.cur_wm = [], self.cur_wm, False
        if text:
            self.out.append((self.cur_tag, text, wm, self.cur_kind))
            if self.cur_kind == 'post':
                self.posts.append({'text': text, 'id': self.cur_id})
        self.cur_kind = self.cur_id = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in VOID:
            if tag == 'br':
                self.flush()
            return
        skip = (tag in SKIP_TAGS or 'hidden' in a or a.get('aria-hidden') == 'true' or a.get('role') == 'tooltip'
                or bool(SKIP_CLASS & set((a.get('class') or '').split())))
        wm = bool(WM_CLASS & set((a.get('class') or '').split())) or tag == 'footer'
        classes = set((a.get('class') or '').split())
        parent_xb = bool(self.stack) and self.stack[-1][0] == 'div' and 'xb' in self.stack[-1][3]
        self.stack.append((tag, skip, wm, classes))
        self.hidden += skip
        self.wm += wm
        own = STATUS_HREF.search(a.get('href') or '') if tag == 'a' else None
        if own and self.cur_kind == 'post':  # in the stream the link stands in the sentence's own paragraph
            self.cur_id = own.group(1)
        elif own and self.posts and self.posts[-1]['id'] is None:
            self.posts[-1]['id'] = own.group(1)
        if 'upd-src' in classes and not skip:  # its words ("Post", "Source") are not the sentence's
            self.stack[-1] = (tag, True, wm, classes)
            self.hidden += 1
        if tag in BLOCK:
            if tag in ('h3', 'li') and any('pvs' in s[3] for s in self.stack):
                self.start_block(tag, 'source')
                return
            entry = next((s[3] for s in reversed(self.stack) if s[3] & {'upd', 'news-l'}), None)
            if entry:
                self.start_block(tag, 'xh' if 'news-l' in entry or 'upd-t' not in classes else 'post' if 'upd-x' in entry else 'entry')
                return
            self.start_block(tag, 'post' if tag == 'p' and parent_xb else 'xh' if tag == 'div' and 'xh' in classes else
                             'answer' if tag == 'p' and 'ans' in classes else 'xh' if tag == 'p' and 'hs-k' in classes else None)

    def handle_endtag(self, tag):
        while self.stack:
            t, skip, wm, _ = self.stack.pop()
            self.hidden -= skip
            self.wm -= wm
            if t == tag:
                break
        if tag in BLOCK:
            self.flush()
            self.cur_tag = None

    def handle_data(self, data):
        if not self.hidden:
            self.cur.append(data)
            self.in_entry = self.in_entry or any(s[3] & {'upd', 'news-l'} for s in self.stack)
            self.cur_wm = self.cur_wm or (self.wm > 0 and bool(data.strip()))


def size(text, lang):
    """How long a paragraph is to read: characters and Latin words in Chinese, words in English."""
    return len(re.findall(r'[\u4e00-\u9fff]|[A-Za-z0-9][\w.,%’\'-]*', text) if lang == 'zh' else text.split())


def sentences(text, lang):
    parts = re.split(r'(?<=[。！？；!?;])|(?<=\.)\s+', text)
    return [p.strip() for p in parts if p and p.strip()]


# 0.7.4 (12-09): the daily patrol writes today's date as the network date, so a page whose review date is also today
# repeats a bare date and turned main red overnight. A repeated phrase that is, whole, only a date (YYYY-MM-DD) or a
# piece cut from the front of one ("2026-12-0") is not counted; numbers in general and sentences with a date still are.
# 12-22: also a date led by one Chinese preposition (于/在) and with an optional time ("在 2026-12-21 06:30 UTC"): the 12-21
# patrol failed on BNB Chain only because two milestones on the same day shared "于 2026-12-2"; a shared day is not a fact
# written twice. 0.7.30: "截至 2026-12-22" (as of) under two figures is the same case. A date with any more words around it still counts.
DATE_ONLY = re.compile(r'(?:(?:[于在]|截至)\s*)?\d{4}-\d{2}-\d{0,2}(?:\s+\d{2}:\d{2}(?:\s*UTC)?)?')
# 0.7.32 (12-24): two events of one chain on one day are two rows that begin with the same date and name (Conflux, 7 December): a label, not a
# sentence written twice. Only a short name after the date is let through.
DATE_NAME = re.compile(r'\d{4}-\d{2}-\d{2}\s*[^\s\d，。；：、,.;:]{1,6}')

# 0.7.45: what opens the details of a timeline row ("Proposal · Draft;"), a row's two links, and the
# signature that begins a chain's line on a page of many chains are labels: the same one on two rows is not a sentence written twice. Whole matches only.
ROW_TYPE = r"(?:Research|Proposal|Code|Testnet|Mainnet|Planned|Wallet|Third party|Tracker|Network|研究|提案|代码|测试网|主网|计划|钱包|第三方|本站|网络)"  # app.js types
ROW_LABEL = re.compile(ROW_TYPE + r" · [^·；;。]{1,50}[；;]|(?:Source|出处) ↗ (?:Archived|存档) ↗|(?:Mainnet: |主网：)[^；;。]{1,40}[；;]")


def repeated_phrases(blocks, n, kinds=None):
    """Phrases of n or more characters that appear in two or more different blocks of the page (the same fact written
    in several places). Each phrase is grown to its longest shared form, and a phrase inside a longer one is not counted."""
    norm = [re.sub(r'\s+', ' ', b) for b in blocks]
    kinds = kinds or [None] * len(norm)
    where = collections.defaultdict(set)
    for i, b in enumerate(norm):
        for k in range(len(b) - n + 1):
            where[b[k:k + n]].add(i)
    # a phrase shared only by X post summaries is not counted (see the note on XPOST_LIMIT); one that reaches our own text is
    shared = {g for g, s in where.items() if len(s) > 1 and g.strip() and not g.strip().isdigit()
              and any(kinds[i] != 'post' for i in s)}
    found = set()
    for b in norm:
        k = 0
        while k <= len(b) - n:
            if b[k:k + n] in shared:
                e = k
                while e + 1 <= len(b) - n and b[e + 1:e + 1 + n] in shared:
                    e += 1
                found.add(b[k:e + n].strip())
                k = e + n
            else:
                k += 1
    return sorted(p for p in found if not any(p != q and p in q for q in found) and not DATE_ONLY.fullmatch(p.strip()) and not DATE_NAME.fullmatch(p.strip()))


# 12-23: nor the "Archived" copy beside a source: the daily patrol adds one whenever it finds one (data/source-archive.json), and
# counting it held back a whole day of chain data on 12-23 (issue #152: Ethereum 72 > 69, Celestia 23 > 22).
EXT_LINK = re.compile(r'<a [^>]*href="https?://(?!(?:(?:balance0014\.github\.io|github\.com/Balance0014)[/"]|web\.archive\.org/web/))[^"]*"')
SRC_ALONE = re.compile(r'<br>\s*<span class="note-small">\s*(?:Source|出处)')  # a fact's source link that takes a line of its own
CHIP = re.compile(r'class="chip[ "]')
# 0.7.30 (12-23): every post on X that is listed must carry the link to its own original, so counting that link made each new post
# "denser" than the baseline and blocked it. One link per post is therefore not counted: the first link to an X status inside the
# post's block (div.xb), once per status id on the page. A second external link inside a post still counts, and so does every link
# outside the posts.
XPOST_BLOCK = '<div class="xb">'
OWN_POST = re.compile(r'<a [^>]*href="https?://(?:www\.|mobile\.)?(?:x|twitter)\.com/[^"/]+/status/(\d+)[^"]*"')
DIV = re.compile(r'<(/?)div\b')
# 0.7.31 (12-23): a dated row of a chain's timeline must cite its source, so the first outside link in each row (li.tl) is not counted:
# seven chains with one new row each were held back as "denser". A second link in the same row still counts.
TL_ROW = re.compile(r'<li [^>]*class="tl[ "].*?</li>', re.S)
ENTRY_SRC = re.compile(r'<a class="upd-src"')  # an entry of the stream has one, the link to its own post or source (updCard in app.js)


def own_post_links(html):
    """How many listed posts carry the link to their own original (at most one per post, each status id once)."""
    seen, at = set(), html.find(XPOST_BLOCK)
    while at != -1:
        depth, end = 0, len(html)
        for m in DIV.finditer(html, at):
            depth += -1 if m.group(1) else 1
            if depth == 0:
                end = m.end()
                break
        own = OWN_POST.search(html, at, end)
        if own:
            seen.add(own.group(1))
        at = html.find(XPOST_BLOCK, end)
    return len(seen)


def layout_counts(html):
    """0.7.29 (12-22 breathing-room review): what makes a page busy without making it long. External links, source links that take
    their own line, and the most chips on one card. Only reported per page and held to the baseline (it can only shrink). The link of a
    listed X post to its own original, and the source of a timeline row, are not counted (own_post_links, TL_ROW)."""
    cards = html.split('<div class="card')[1:]
    return {'ext_links': len(EXT_LINK.findall(html)) - own_post_links(html) - len(ENTRY_SRC.findall(html)) - sum(bool(EXT_LINK.search(r)) for r in TL_ROW.findall(html)), 'src_alone': len(SRC_ALONE.findall(html)),
            'chips_card': max((len(CHIP.findall(c.split('<div class="card')[0])) for c in cards), default=0)}


def check_page(path, lang):
    p = Page()
    raw = path.read_text(encoding='utf-8', errors='ignore')
    lay = layout_counts(raw[raw.find('<main'):] if '<main' in raw else raw)
    p.feed(raw)
    p.flush()
    blocks = [t for _, t, _, _ in p.out if not is_template_row(t, lang)]
    explain = [t for tag, t, _, kind in p.out if tag in EXPLAIN and kind not in ('post', *LABEL)]
    ph = [(t, kind) for _, t, wm, kind in p.out if not wm and not is_template_row(t, lang) and kind not in LABEL]
    phrases = repeated_phrases([t for t, _ in ph], MIN_PHRASE[lang], [k for _, k in ph])
    post_over = [x for x in p.posts if len(x['text']) > XPOST_LIMIT[lang] and x['id'] not in XPOST_LISTED]
    post_over += [{'text': t} for _, t, _, kind in p.out if kind == 'answer' and len(t) > ANSWER_LIMIT[lang]]
    post_over += [{'text': t} for _, t, _, kind in p.out if kind == 'entry' and len(t) > ENTRY_LIMIT[lang]]
    post_over += [{'text': t} for _, t, _, kind in p.out if kind == 'source' and size(t.split(' ↗')[0], lang) > PARA[lang]]
    if lang == 'zh':  # 0.7.9 (12-16): a chain's Latin name in two lists of a Chinese page ("Akash Network") is a label, not a fact written twice
        phrases = [x for x in phrases if re.search(r'[\u4e00-\u9fff]', x)]
    # the "who" line of a post is a label (see the note above), so it is left out here too
    sents = collections.Counter(s for _, t, _, kind in p.out if kind not in LABEL and not is_template_row(t, lang)
                                for s in sentences(t, lang) if len(s) >= MIN_REPEAT)
    repeated = [(s, n) for s, n in sents.items() if n > 1 and not DATE_NAME.fullmatch(s.strip()) and not ROW_LABEL.fullmatch(s.strip())]
    long = sorted((t for t in explain if len(t) > LIMIT[lang]), key=len, reverse=True)
    over = [t for tag, t, wm, kind in p.out if tag in EXPLAIN and not wm and kind not in ('post', *LABEL) and size(t, lang) > PARA[lang]]
    words = JUDGE_ZH if lang == 'zh' else JUDGE_EN
    text = '\n'.join(blocks)
    judge = {}
    for w in words:
        pat = re.escape(w) if lang == 'zh' else r'\b' + re.escape(w) + r'\b'
        found = [m.start() for m in re.finditer(pat, text, re.I if lang == 'en' else 0)]
        if found:
            judge[w] = [text[max(0, i - 14):i + len(w) + 14].replace('\n', ' ') for i in found]
    return {'blocks': len(blocks), 'chars': sum(map(len, blocks)), 'explain': len(explain), 'long': long, 'over': over, 'repeated': repeated, 'phrases': phrases, 'judge': judge,
            'posts': len(p.posts), 'post_over': post_over, 'layout': lay}


KINDS = ('over', 'long', 'repeated', 'phrases', 'ext_links', 'src_alone', 'chips_card')


def raised(base, counts):
    """Raise each count of base (in place) that counts exceeds, and say which."""
    up = []
    for k, v in counts.items():
        for kind in KINDS:
            if k in base and v[kind] > base[k].get(kind, v[kind]):
                up.append(f'{k}: {kind} {base[k][kind]} -> {v[kind]}')
                base[k][kind] = v[kind]
    return up


def allowed(base, key):
    """What a page may hold. A pair of coins that leaves the top 20 keeps its address as a forwarding page, recorded with nothing on it; the day the
    pair is back it is a page like the others of its folder, so it is held to the fullest of them, not to nothing (12-31: a new pair turned the patrol red every day)."""
    own = base[key]
    lang, rel = key.split(' ', 1)
    kin = [v for k, v in base.items() if rel.strip('/').count('/') and k.startswith(f'{lang} /{rel.strip("/").split("/")[0]}/')]
    if not kin or any(own.get(k) for k in KINDS):
        return own
    return {k: max(v.get(k, 0) for v in kin) for k in own}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--site', default='_site', help='the built site (the folder that holds index.html and zh/)')
    ap.add_argument('--pages', help='comma-separated page paths, "home" for the home page (default: a set of key pages)')
    ap.add_argument('--all', action='store_true', help='check every page of the site')
    ap.add_argument('--verbose', '-v', action='store_true', help='print every long block and every judgment word with context')
    g = ap.add_mutually_exclusive_group()
    g.add_argument('--report', action='store_true', help='print the counts and always exit 0 (default)')
    g.add_argument('--strict', action='store_true', help='exit 1 when a page has a repeated sentence or a block over the limit')
    ap.add_argument('--baseline', help='fail when a page has more long blocks or repeated sentences than this JSON file records')
    ap.add_argument('--write-baseline', help='write the counts of this run to this JSON file')
    ap.add_argument('--raise-baseline', help='raise the counts in this JSON file that this run exceeds, and change nothing else in it (the daily patrol)')
    args = ap.parse_args()
    site = Path(args.site)
    if not (site / 'index.html').exists():
        sys.exit(f'{site}/index.html not found: build the site first (python3 -B scripts/build_site.py --out {site})')
    if args.all:
        rels = sorted({str(f.parent.relative_to(site)).replace('\\', '/') + '/' for f in site.rglob('index.html')
                       if not f.parent.parts[len(site.parts):][:1] in (('zh',), ('badges',), ('v',))} - {'./'}) + ['']
    elif args.pages:
        rels = [('' if p == 'home' else p.strip('/') + '/') if p != 'home' else '' for p in args.pages.split(',')]
    else:
        rels = DEFAULT_PAGES
    over, total_long, total_rep = 0, 0, 0
    post_bad = []
    counts, found, base = {}, {}, None
    if args.baseline:
        import json
        base = json.loads(Path(args.baseline).read_text(encoding='utf-8'))
    jtotal = collections.Counter()
    print(f'limits: explanation blocks over {LIMIT["zh"]} characters (zh) / {LIMIT["en"]} (en); repeated sentences of {MIN_REPEAT}+ characters\n')
    print(f'{"page":34} {"lang":4} {"blocks":>6} {"chars":>6} {"long":>5} {"repeat":>6} {"phrase":>6} {"judgment words":>14}')
    for rel in rels:
        for lang in ('en', 'zh'):
            f = site / ('zh' if lang == 'zh' else '') / rel / 'index.html'
            if not f.exists():
                continue
            r = check_page(f, lang)
            nj = sum(len(v) for v in r['judge'].values())
            for w, v in r['judge'].items():
                jtotal[(lang, w)] += len(v)
            total_long += len(r['long']); total_rep += len(r['repeated'])
            post_bad += [f'{lang} /{rel}: X post summary or answer sentence of {len(x["text"])} characters is over its limit: {x["text"][:80]}' for x in r['post_over']]
            if rel in WITHIN:
                post_bad += [f'{lang} /{rel}: a paragraph of {size(t, lang)} is over {PARA[lang]} (PARA): {t[:120]}' for t in r['over']]
            over += bool(r['long'] or r['repeated'])
            counts[f'{lang} /{rel}'] = {'over': len(r['over']), 'long': len(r['long']), 'repeated': len(r['repeated']), 'phrases': len(r['phrases']), **r['layout']}
            found[f'{lang} /{rel}'] = {'over': r['over'], 'long': r['long'], 'repeated': [s for s, _ in r['repeated']], 'phrases': r['phrases']}
            print(f'{("/" + rel):34} {lang:4} {r["blocks"]:>6} {r["chars"]:>6} {len(r["long"]):>5} {len(r["repeated"]):>6} {len(r["phrases"]):>6} {nj:>14}')
            if args.verbose:
                for t in r['long']:
                    print(f'    long [{len(t)}] {t[:110]}')
                for s, n in r['repeated']:
                    print(f'    repeated x{n}: {s[:90]}')
                for s in r['phrases']:
                    print(f'    phrase in 2+ blocks: {s[:90]}')
                for w, v in r['judge'].items():
                    print(f'    word "{w}" x{len(v)}: ' + ' | '.join(v[:4]))
    for b in post_bad:
        print('TOO LONG ' + b)
    print(f'\ntotal: {total_long} long blocks, {total_rep} repeated sentences, on {over} page(s) over the limits')
    print('judgment words across the pages checked (report only): ' + ', '.join(f'{l}:{w}={n}' for (l, w), n in sorted(jtotal.items())))
    if args.write_baseline:
        import json
        Path(args.write_baseline).write_text(json.dumps(counts, indent=1, sort_keys=True) + '\n', encoding='utf-8')
        print(f'baseline written to {args.write_baseline}')
    if args.raise_baseline:
        # the file is kept by hand (notes, chosen pages): the patrol adds data, not words, so it raises what its data raised and no more
        import json
        f = Path(args.raise_baseline)
        old = json.loads(f.read_text(encoding='utf-8'))
        up = raised(old, counts)
        if up:
            f.write_text(json.dumps(old, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
        print('\n'.join(['raised ' + u for u in up] or ['no count to raise']))
    if post_bad and (base is not None or args.strict):
        print(f'FAILED: {len(post_bad)} text(s) over a hard limit (XPOST_LIMIT, ANSWER_LIMIT, PARA); shorten them')
        return 1
    if base is not None:
        worse = [f'{k}: {kind} {v[kind]} > {b[kind]}' for k, v in counts.items() if k in base for b in [allowed(base, k)]
                 for kind in KINDS if v[kind] > b.get(kind, v[kind])]
        for w in worse:
            print('MORE THAN THE BASELINE ' + w)
            k, kind = w.split(': ')[0], w.split(': ')[1].split(' ')[0]
            for t in found.get(k, {}).get(kind, [])[:12]:  # 12-22: name the text, so the patrol issue says what to fix
                print(f'    {kind}: {t[:120]}')
        if worse:
            print(f'FAILED: text got denser than {args.baseline}; shorten it, or record a reviewed new baseline with --write-baseline')
            return 1
        print(f'no page is denser than {args.baseline}')
    if args.strict and over:
        print('FAILED (--strict)')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
