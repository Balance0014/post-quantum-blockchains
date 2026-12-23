#!/usr/bin/env python3
"""Tell IndexNow (Bing, Yandex and other engines that share it) which pages a deploy changed: new pages, pages whose own words changed, and
pages that are gone. A page that only moved its block heights, or did not change at all, is not reported (0.7.31, P180; before, every deploy
reported the whole site).

What changed is read from the page ledger (data/page-dates.json, scripts/page_dates.py: a signature of the words of every page in the sitemap),
which the site also serves. .github/workflows/pages.yml runs this twice:

  python3 -B scripts/indexnow.py --before prev.json   before the deploy: keep the ledger the live site serves, that is the version still up
  python3 -B scripts/indexnow.py --after prev.json    after it: compare it with the ledger of the version just published, and report

A live site without a ledger (up to 0.7.30) gives its sitemap instead: there a page counts as changed when its date moved. When neither can be
read, nothing is sent and the step fails. The key is public by design: it is served at <site>/<key>.txt so the engines can check that the
request comes from the site owner; no login needed.
"""
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

SITE = 'https://balance0014.github.io/post-quantum-blockchains/'
KEY = (Path(__file__).resolve().parent / 'site' / 'indexnow-key.txt').read_text(encoding='utf-8').strip()
LEDGER = Path(__file__).resolve().parents[1] / 'data' / 'page-dates.json'
MOST = 500  # addresses in one request


def get(url):
    """The text at an address, or None when it is not there (404). Any other failure raises."""
    try:
        with urllib.request.urlopen(url, timeout=30) as r:
            return r.read().decode('utf-8')
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def live(fetch=get):
    """{page: [day, signature]} of the version the site serves now; the signature is '' when only its sitemap says something."""
    t = fetch(SITE + 'data/page-dates.json')
    if t:
        return json.loads(t)['pages']
    rows = re.findall(r'<loc>([^<]+)</loc>(?:<lastmod>([^<]+)</lastmod>)?', fetch(SITE + 'sitemap.xml') or '')
    if not rows:
        raise SystemExit('IndexNow: the live site gives neither a page ledger nor a sitemap; what changed cannot be told')
    return {u[len(SITE):]: [day, ''] for u, day in rows if u.startswith(SITE)}


def changed(prev, now):
    """The pages that are new, say something else or are gone, in order. By signature when both versions have one, else by day."""
    same = lambda a, b: a[1] == b[1] if a[1] and b[1] else a[0] == b[0]
    return sorted(p for p in {*prev, *now} if p not in prev or p not in now or not same(prev[p], now[p]))


def batches(pages, most=MOST):
    return [[SITE + p for p in pages[i:i + most]] for i in range(0, len(pages), most)]


def post(urls):
    body = json.dumps({'host': 'balance0014.github.io', 'key': KEY, 'keyLocation': f'{SITE}{KEY}.txt', 'urlList': urls}).encode('utf-8')
    req = urllib.request.Request('https://api.indexnow.org/indexnow', data=body, method='POST', headers={'Content-Type': 'application/json; charset=utf-8'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.status


def main(argv, fetch=get, send=post):
    if len(argv) != 2 or argv[0] not in ('--before', '--after'):
        print(__doc__)
        return 2
    kept = Path(argv[1])
    if argv[0] == '--before':
        pages = live(fetch)
        kept.write_text(json.dumps(pages), encoding='utf-8')
        print(f'IndexNow: {len(pages)} pages are live now; kept to compare after the deploy')
        return 0
    prev, now = json.loads(kept.read_text(encoding='utf-8')), json.loads(LEDGER.read_text(encoding='utf-8'))['pages']
    pages = changed(prev, now)
    if not pages:
        print(f'IndexNow: none of the {len(now)} pages changed; nothing sent')
    for urls in batches(pages):
        print(f'IndexNow answered {send(urls)} for {len(urls)} changed page(s)')
    gone = [p for p in pages if p not in now]
    if pages:
        print(f'{len(pages)} of {len(now)} pages: {sum(p not in prev for p in pages)} new, {len(gone)} gone')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
