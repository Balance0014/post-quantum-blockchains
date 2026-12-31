#!/usr/bin/env python3
"""The day each page's own content last changed: the sitemap's lastmod (0.7.30).

Until 0.7.30 every page without a date of its own carried the data date, so the whole sitemap said "changed today" after each
daily patrol, and search engines had no way to tell which pages were worth reading again.

data/page-dates.json keeps, for every page search engines are offered, a signature of the words a reader sees and the day that
signature was first recorded. A build whose page still has the recorded signature gives the recorded day; so a rebuild, a
new release or a new block height moves no date. When the words change, the signature no longer matches: record it.

What the signature reads: the text inside <main>, each piece once, in any order (a table sorted by market cap may re-order).
A span that only keeps a number and its word on one line (class nb-w or nb-l), a no-break space or a word joiner is layout, not words: text
reads on through it, so a new line-break rule moves no date.
What it leaves out, because it moves without the page's content changing (SKIP and AS_OF below): the share panel and citations
(they carry the version), a chain's market-cap rank, the counts of posts on X, the links to neighbouring chains, the image
downloads of recent news, and the "As of <data date>" that opens a list.

Usage:
  python3 -B scripts/page_dates.py --record <site> [--day YYYY-MM-DD]   give every new or changed page this day (default: today, UTC)
                                                         and drop pages that left the sitemap; commit data/page-dates.json. The daily
                                                         patrol does this after its build (scripts/patrol_prepare.sh)
  python3 -B scripts/page_dates.py --check <site>       list the pages whose words changed and were not recorded (exit 1)"""
import datetime
import hashlib
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEDGER = ROOT / 'data' / 'page-dates.json'
ABOUT = ('For each page in the sitemap: the day its own words last changed, and a signature of those words. Written by '
         'scripts/page_dates.py --record; the sitemap reads its lastmod here.')
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}
NOT_TEXT = {'script', 'style', 'svg', 'template', 'noscript'}
# share panel and citations · counts of posts on X (chain page, home cards) · neighbouring chains · downloads of recent news ·
# "Checked on <data date>" · chains with nothing new for a year · the coins left out, by today's rank · the furniture many pages share
# (breadcrumb, contents list, how to reach us, how to follow updates) · the "Today" line of the official timeline
SKIP = {'share', 'pg-share', 'cite', 'snips', 'xcb', 'talk', 'xk', 'cnav', 'flash', 'fl-fold', 'pg-date', 'q-quiet', 'left',
        'crumb', 'toc', 'subbox', 'nogh', 'contacts', 'ld-now'}
SKIP_ID = {'cite'}  # the citation block of the data page
SKIP_REF = {'bg_rank'}  # a chain's market-cap rank
# an element marked data-live in scripts/site/app.js holds what a machine reads every day (block height and time, market cap)
DATE = r'(?:\d{4}-\d{2}-\d{2}|\d{1,2} [A-Z][a-z]{2} \d{4})'
AS_OF = re.compile(rf'(?:[Aa]s of|days to|months to|market caps from|截至|市值取自)\s*{DATE}|\s?[(（](?:checked\s*{DATE}|{DATE}\s*核对)[)）]|\s?[(（](?:#|市值第 )\d+[)）]'
                   r'|\s?(?:· )?(?:Updated [a-z ]+ · (?:\d{1,2} )?[A-Z][a-z]{2}|No new number since \d{1,2} [A-Z][a-z]{2}|每[^\s·]{1,4}更新(?:两次)? · (?:\d\d-\d\d|\d+ 月)|\d\d-\d\d 之后没读到新数)')  # a rank in brackets after a name; how often a number is read, and its day (0.7.67)


class Words(HTMLParser):
    """The pieces of text inside <main> that belong to the page itself."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.off, self.main, self.out, self.on = [], 0, 0, [], False  # on: the next text continues the last piece

    def handle_starttag(self, tag, attrs):
        if tag == 'wbr':
            return
        a = dict(attrs)
        self.on = self.on and tag == 'span' and a.get('class') in ('nb-w', 'nb-w dy', 'nb-l')
        if tag in VOID:
            return
        off = tag in NOT_TEXT or bool(SKIP & set((a.get('class') or '').split())) or a.get('data-ref') in SKIP_REF or a.get('id') in SKIP_ID or 'data-live' in a
        self.stack.append((tag, off, tag == 'span' and a.get('class') in ('nb-w', 'nb-w dy', 'nb-l')))
        self.off += off
        self.main += tag == 'main'

    def handle_endtag(self, tag):
        while self.stack:
            t, off, keep = self.stack.pop()
            self.on = self.on and keep
            self.off -= off
            self.main -= t == 'main'
            if t == tag:
                break

    def handle_data(self, data):
        if self.main and not self.off:
            if self.on:
                self.out[-1] += data
            else:
                self.out.append(data)
            self.on = True


def words(html):
    p = Words()
    p.feed(html)
    # "As of" and its date may sit in two elements, so \s in AS_OF reads across the pieces before it is cut
    text = AS_OF.sub('', '\n'.join(' '.join(x.replace('\u2060', '').split()) for x in p.out if x.strip()))
    return sorted({t.strip() for t in text.split('\n') if t.strip() not in ('', '·')})


def signature(html):
    return hashlib.sha256('\n'.join(words(html)).encode()).hexdigest()[:16]


def load(path=LEDGER):
    p = Path(path)
    return json.loads(p.read_text(encoding='utf-8'))['pages'] if p.exists() else {}


def lastmod(page, html, ledger, fallback):
    """The recorded day while the page's words are the recorded ones; else the later of the recorded day and `fallback`."""
    day, sig = ledger.get(page, ('', ''))
    return day if sig == signature(html) else max(day, fallback)


def sitemap_pages(site):
    """Each page of a built site's sitemap: its path under the site root ('' for the home page) and its HTML."""
    site = Path(site)
    locs = re.findall(r'<loc>https?://[^/]+/post-quantum-blockchains/([^<]*)</loc>', (site / 'sitemap.xml').read_text(encoding='utf-8'))
    for p in locs:
        yield p, (site / p / 'index.html').read_text(encoding='utf-8')


def compare(site, ledger):
    """Every sitemap page's signature, and the pages whose signature is not the recorded one."""
    now = {p: signature(h) for p, h in sitemap_pages(site)}
    return now, sorted(p for p, s in now.items() if ledger.get(p, ('', ''))[1] != s)


def write(pages, path=LEDGER):
    rows = ',\n'.join(f'  {json.dumps(p)}: {json.dumps(v)}' for p, v in sorted(pages.items()))  # one line a page: a readable diff
    Path(path).write_text(f'{{\n "about": {json.dumps(ABOUT)},\n "pages": {{\n{rows}\n }}\n}}\n', encoding='utf-8')


def main(argv):
    if len(argv) < 2 or argv[0] not in ('--record', '--check'):
        print(__doc__)
        return 2
    ledger = load()
    now, changed = compare(argv[1], ledger)
    show = ', '.join('/' + p for p in changed[:8]) + (' …' if len(changed) > 8 else '')
    if argv[0] == '--check':
        if changed:
            print(f'FAIL page-dates: the words of {len(changed)} page(s) changed and their day is not recorded: {show}\n'
                  f'Run: python3 -B scripts/page_dates.py --record {argv[1]}   and commit data/page-dates.json')
            return 1
        print(f'ok   page-dates: {len(now)} sitemap pages, each with the day its words last changed')
        return 0
    day = argv[argv.index('--day') + 1] if '--day' in argv else datetime.datetime.now(datetime.timezone.utc).date().isoformat()
    datetime.date.fromisoformat(day)
    write({p: [day, s] if p in changed else ledger[p] for p, s in now.items()})
    print(f'page-dates: {len(changed)} page(s) dated {day}' + (f': {show}' if changed else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
