#!/usr/bin/env python3
"""Tell IndexNow (Bing, Yandex and other engines that share it) which pages changed with a deploy.

Until 0.7.31 every deploy sent every page: about 50 times in two weeks, and Bing had 52,400 addresses waiting to be read while
only the home page was in its index. Now the live site's page-dates.json (the signature of each page's words, written by
scripts/page_dates.py) is saved before the deploy and compared with the new one: new pages, pages whose words changed and pages
that are gone are sent, at most LIMIT of them, the shortest addresses first. Nothing changed, nothing is sent.
The key is public by design: it is served at <site>/<key>.txt so the engines can check the request comes from the site owner.
Run by .github/workflows/pages.yml around each deploy; no login needed.

  python3 -B scripts/indexnow.py --save FILE      before the deploy: keep the live signatures in FILE
  python3 -B scripts/indexnow.py --before FILE    after it: send what differs from FILE
"""
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

SITE = 'https://balance0014.github.io/post-quantum-blockchains/'
ROOT = Path(__file__).resolve().parent.parent
KEY = (Path(__file__).resolve().parent / 'site' / 'indexnow-key.txt').read_text(encoding='utf-8').strip()
LIMIT = 500


def changed(before, now):
    """The pages to send: new, with other words, or gone."""
    sig = lambda v: v[1] if v else None
    pages = [p for p in set(before) | set(now) if sig(before.get(p)) != sig(now.get(p))]
    return sorted(pages, key=lambda p: (len(p), p))


def save(path):
    """The live site's signatures; {} when it has none yet, and then nothing is sent after the deploy."""
    try:
        with urllib.request.urlopen(SITE + 'page-dates.json', timeout=30) as r:
            pages = json.loads(r.read().decode('utf-8'))['pages']
    except urllib.error.HTTPError as err:
        if err.code != 404:
            raise
        pages = {}
    Path(path).write_text(json.dumps(pages), encoding='utf-8')
    print(f'{len(pages)} live pages before the deploy')


def send(path):
    before = json.loads(Path(path).read_text(encoding='utf-8'))
    if not before:
        return print('The site had no page-dates.json before this deploy, so what changed is not known: nothing sent')
    pages = changed(before, json.loads((ROOT / 'data' / 'page-dates.json').read_text(encoding='utf-8'))['pages'])
    if not pages:
        return print('No page changed: nothing sent')
    if len(pages) > LIMIT:
        print(f'{len(pages)} pages changed; the first {LIMIT} are sent')
    body = json.dumps({'host': 'balance0014.github.io', 'key': KEY, 'keyLocation': f'{SITE}{KEY}.txt',
                       'urlList': [SITE + p for p in pages[:LIMIT]]}).encode('utf-8')
    req = urllib.request.Request('https://api.indexnow.org/indexnow', data=body, method='POST',
                                 headers={'Content-Type': 'application/json; charset=utf-8'})
    with urllib.request.urlopen(req, timeout=30) as r:
        print(f'IndexNow answered {r.status} for {min(len(pages), LIMIT)} pages')


if __name__ == '__main__':
    if len(sys.argv) != 3 or sys.argv[1] not in ('--save', '--before'):
        sys.exit(__doc__)
    sys.exit((save if sys.argv[1] == '--save' else send)(sys.argv[2]))
