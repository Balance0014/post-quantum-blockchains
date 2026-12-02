"""Text density check for the built website: repeated sentences, long explanation blocks, and the judgment words in use.

Usage:
  python3 -B scripts/density.py [--site _site] [--pages home,chains/bitcoin/,...] [--all] [--report | --strict]

Reads the built HTML (scripts/build_site.py writes each page with its content already rendered, so the static HTML is what a reader
sees before any script runs). For every page, in both languages:
  1. Repeated sentences: a sentence of 12 or more characters that appears more than once on the same page.
  2. Long explanation blocks: a visible paragraph, list item, definition or caption longer than 40 characters (Chinese pages)
     or 90 characters (English pages). Text inside tables, charts (svg), menus, buttons and form fields, and the "ⓘ" definition
     popovers (they are attributes, not page text) does not count.
  3. Judgment words, listed with where they occur; they are only reported, never counted against the limits.
--report prints everything and always exits 0. --strict exits 1 when any page has a repeated sentence or a long block over the
limits. --baseline FILE (used in CI) exits 1 when a page has more long blocks or more repeated sentences than FILE records for it,
so the text can only get shorter; after a pass that shortens pages, record the new counts with --write-baseline FILE.
"""
import argparse
import collections
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

LIMIT = {'zh': 40, 'en': 90}
MIN_REPEAT = 12
DEFAULT_PAGES = ['', 'chains/bitcoin/', 'chains/raqcoin/', 'attention/', 'method/', 'about/', 'data/', 'disclaimer/']
JUDGE_ZH = ['正式', '官方', '首个', '唯一', '最', '全部', '已采纳', '已上线', '已完成', '能用', '被攻破', '安全']
JUDGE_EN = ['official', 'first', 'only', 'all', 'adopted', 'launched', 'completed', 'broken']

BLOCK = {'p', 'li', 'dd', 'dt', 'figcaption', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'summary', 'div', 'section', 'article', 'ul', 'ol', 'dl', 'main',
         'header', 'footer', 'aside', 'details', 'figure', 'br'}
EXPLAIN = {'p', 'li', 'dd', 'figcaption', 'blockquote'}  # blocks that count as explanations (not headings, labels or buttons)
SKIP_TAGS = {'script', 'style', 'svg', 'noscript', 'template', 'table', 'nav', 'button', 'select', 'textarea', 'label', 'head', 'pre', 'code'}
SKIP_CLASS = {'sr', 'chips', 'chip', 'term', 'toc', 'kpis', 'embed', 'snip', 'fig-b', 'fig-f', 'acts', 'cite', 'dli'}
VOID = {'br', 'img', 'input', 'meta', 'link', 'hr', 'source', 'wbr', 'col', 'area', 'base', 'track'}


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.out, self.cur, self.cur_tag, self.hidden = [], [], [], None, 0

    def start_block(self, tag):
        self.flush()
        self.cur_tag = tag

    def flush(self):
        text = re.sub(r'\s+', ' ', ''.join(self.cur)).strip()
        self.cur = []
        if text:
            self.out.append((self.cur_tag, text))

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in VOID:
            if tag == 'br':
                self.flush()
            return
        skip = (tag in SKIP_TAGS or 'hidden' in a or a.get('aria-hidden') == 'true' or a.get('role') == 'tooltip'
                or bool(SKIP_CLASS & set((a.get('class') or '').split())))
        self.stack.append((tag, skip))
        self.hidden += skip
        if tag in BLOCK:
            self.start_block(tag)

    def handle_endtag(self, tag):
        while self.stack:
            t, skip = self.stack.pop()
            self.hidden -= skip
            if t == tag:
                break
        if tag in BLOCK:
            self.flush()
            self.cur_tag = None

    def handle_data(self, data):
        if not self.hidden:
            self.cur.append(data)


def sentences(text, lang):
    parts = re.split(r'(?<=[。！？；!?;])|(?<=\.)\s+', text)
    return [p.strip() for p in parts if p and p.strip()]


def check_page(path, lang):
    p = Page()
    p.feed(path.read_text(encoding='utf-8', errors='ignore'))
    p.flush()
    blocks = [t for _, t in p.out]
    explain = [t for tag, t in p.out if tag in EXPLAIN]
    sents = collections.Counter(s for t in blocks for s in sentences(t, lang) if len(s) >= MIN_REPEAT)
    repeated = [(s, n) for s, n in sents.items() if n > 1]
    long = sorted((t for t in explain if len(t) > LIMIT[lang]), key=len, reverse=True)
    words = JUDGE_ZH if lang == 'zh' else JUDGE_EN
    text = '\n'.join(blocks)
    judge = {}
    for w in words:
        pat = re.escape(w) if lang == 'zh' else r'\b' + re.escape(w) + r'\b'
        found = [m.start() for m in re.finditer(pat, text, re.I if lang == 'en' else 0)]
        if found:
            judge[w] = [text[max(0, i - 14):i + len(w) + 14].replace('\n', ' ') for i in found]
    return {'blocks': len(blocks), 'chars': sum(map(len, blocks)), 'explain': len(explain), 'long': long, 'repeated': repeated, 'judge': judge}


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
    counts, base = {}, None
    if args.baseline:
        import json
        base = json.loads(Path(args.baseline).read_text(encoding='utf-8'))
    jtotal = collections.Counter()
    print(f'limits: explanation blocks over {LIMIT["zh"]} characters (zh) / {LIMIT["en"]} (en); repeated sentences of {MIN_REPEAT}+ characters\n')
    print(f'{"page":34} {"lang":4} {"blocks":>6} {"chars":>6} {"long":>5} {"repeat":>6} {"judgment words":>14}')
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
            over += bool(r['long'] or r['repeated'])
            counts[f'{lang} /{rel}'] = {'long': len(r['long']), 'repeated': len(r['repeated'])}
            print(f'{("/" + rel):34} {lang:4} {r["blocks"]:>6} {r["chars"]:>6} {len(r["long"]):>5} {len(r["repeated"]):>6} {nj:>14}')
            if args.verbose:
                for t in r['long']:
                    print(f'    long [{len(t)}] {t[:110]}')
                for s, n in r['repeated']:
                    print(f'    repeated x{n}: {s[:90]}')
                for w, v in r['judge'].items():
                    print(f'    word "{w}" x{len(v)}: ' + ' | '.join(v[:4]))
    print(f'\ntotal: {total_long} long blocks, {total_rep} repeated sentences, on {over} page(s) over the limits')
    print('judgment words across the pages checked (report only): ' + ', '.join(f'{l}:{w}={n}' for (l, w), n in sorted(jtotal.items())))
    if args.write_baseline:
        import json
        Path(args.write_baseline).write_text(json.dumps(counts, indent=1, sort_keys=True) + '\n', encoding='utf-8')
        print(f'baseline written to {args.write_baseline}')
    if base is not None:
        worse = [f'{k}: {kind} {v[kind]} > {base[k][kind]}' for k, v in counts.items() if k in base
                 for kind in ('long', 'repeated') if v[kind] > base[k][kind]]
        for w in worse:
            print('MORE THAN THE BASELINE ' + w)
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
