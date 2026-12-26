#!/usr/bin/env python3
"""How many readers met a broken page yesterday, and on which pages (0.7.41, P311). For the morning round; printed in Chinese.

The site counts a broken page as one hidden visit to /_/err/<kind>/<page>/ (scripts/site/err.js: what is counted, what never is).
The counts are in Cloudflare Web Analytics beside the visits, so they are read the way the maintainer's own visit script reads
those: --stats names the folder of that script (site_visits.py), whose read-only query q() and token are used. Neither the account
nor the token is in this repository.

A day is a UTC day, as Cloudflare counts: 08:00 to 08:00 in Beijing. Our own automated browsers are left out and counted apart.
"0" is only believed when the marker page is on the site and carries the counting script; if not, it says so and exits 1.

  python3 -B scripts/visitor_errors.py --stats <folder of site_visits.py> [--days N]     N full days, yesterday first (default 1)
  ... --today     the day so far, with the pages our own automated browsers broke: after a release, break a page on purpose and look
"""
import argparse
import re
import sys
import urllib.request
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

MARKER = 'https://balance0014.github.io/post-quantum-blockchains/_/err/'
KINDS = {'type': '脚本出错（TypeError）', 'reference': '脚本出错（ReferenceError）', 'syntax': '脚本读不懂（SyntaxError）', 'range': '脚本出错（RangeError）',
         'other': '脚本出错（其他）', 'no-js': '脚本文件没加载到', 'no-css': '样式文件没加载到', 'no-run': '脚本到了但没跑起来'}


def rows(got, is_test):
    """Cloudflare's groups of one day → {(page, kind): count}, for readers and for our own automated browsers."""
    real, own = Counter(), Counter()
    for x in got:
        m = re.search(r'/_/err/([a-z-]+)(/[\w./-]*)$', x['dimensions']['requestPath'])
        if not m or m[1] not in KINDS:  # somebody opened the marker page itself, or made an address up
            continue
        (own if is_test(x['dimensions']['userAgentBrowser']) else real)[m[2], m[1]] += x['count']
    return real, own


def lines(c):
    return [f'  {n} 次  {p}  {KINDS[k]}' for (p, k), n in sorted(c.items(), key=lambda i: (-i[1], i[0]))]


def report(day, real, own, show_own=False):
    pages = len({p for p, _ in real})
    out = [f'{day} 页面出错 {sum(real.values())} 次' + (f'，在 {pages} 页' if pages else '') + '（UTC 整天，北京早上 8 点到第二天早上 8 点）']
    out += lines(real) + ([f'  另有自动测试 {sum(own.values())} 次，不算'] if own else [])
    return '\n'.join(out + (lines(own) if show_own else []))


def counting():
    """Why the marker page cannot be trusted to count, or an empty string when it is on the site with the counting script in it."""
    try:
        with urllib.request.urlopen(MARKER, timeout=30) as r:
            return '' if b'data-cf-beacon' in r.read() else '里面没有统计脚本'
    except OSError as e:
        return f'从这台电脑打不开（{e}）'


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--stats', required=True, help="the folder that holds the maintainer's site_visits.py")
    ap.add_argument('--days', type=int, default=1)
    ap.add_argument('--today', action='store_true')
    a = ap.parse_args()
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(Path(a.stats).expanduser().resolve()))
    import site_visits as V
    today = datetime.now(timezone.utc).date()
    for i in [0] if a.today else range(1, a.days + 1):
        day = (today - timedelta(days=i)).isoformat()
        print(report(day, *rows(V.q('requestPath userAgentBrowser', day, ',requestPath_like:"%/_/err/%"'), V.is_test), show_own=a.today))
    if (why := counting()):
        sys.exit(f'计数页{why}：上面的数不可信。先看 ' + MARKER)


if __name__ == '__main__':
    main()
