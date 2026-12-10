#!/usr/bin/env python3
"""Every link-preview card address the site has published keeps answering with an image (12-10).

X, Telegram and LinkedIn fetch a page's og:image once and keep that address. Until 12-10 the cards sat under
og/<fingerprint of all cards and code>/, so each deploy moved every card and every link shared before it lost its
picture (six times on 12-10). Now a card sits at one address for good, og/<lang>/<page>.png, and scripts/og_cards.py
adds ?v=<hash of the drawn PNG> to og:image, so the address changes only when the card's own pixels do; GitHub Pages
ignores the query, so an older ?v keeps answering too.

data/og-published.json is the list of addresses published:
- "cards": every og/<lang>/<page>.png ever named by a page, with the day it was first recorded. Kept for good: when a
  page goes away, its address serves its language's home card.
- "legacy": the og/<fingerprint>/ folders the six 12-10 deploys published (found in their Website run logs), and
  "legacy_cards": the 788 cards they named. Until its "until" day each folder serves the current card of each of them.

Usage:
  python3 -B scripts/og_published.py --check <site>    a built site serves (or, before og_cards.py, will serve) every
                                                         recorded address; lists pages whose card is not recorded yet
  python3 -B scripts/og_published.py --record <site>   add the built site's new card addresses to the list (the daily
                                                         patrol does this after its build)
  python3 -B scripts/og_published.py --live <base url> every recorded address answers 200 with an image on the live site"""
import concurrent.futures
import datetime
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LEDGER = ROOT / 'data' / 'og-published.json'
HOME = {'en': 'og/en/home.png', 'zh': 'og/zh/home.png'}
CARD = re.compile(r'<meta (?:property="og:image"|name="twitter:image") content="[^"]*?/(og/(?:en|zh)/[^"?]+\.png)(?:\?v=[0-9a-f]+)?"')


def today():
    return datetime.datetime.now(datetime.timezone.utc).date().isoformat()


def load(path=LEDGER):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def addresses(ledger, day=None):
    """Every address that must answer today: the recorded cards and, until their day, the legacy folders."""
    day = day or today()
    cards = sorted('og/' + p for p in ledger['cards'])
    legacy = [f'og/{fp}/{p}' for fp, e in sorted(ledger['legacy'].items()) if e['until'] >= day for p in ledger['legacy_cards']]
    return cards + legacy


def copies(ledger, drawn, day=None):
    """[address, card it serves] for every address that must answer but is not drawn itself: a recorded card whose page
    is gone serves its language's home card, a legacy address the current card (or that home card)."""
    out = []
    for a in addresses(ledger, day):
        if a in drawn:
            continue
        cur = 'og/' + a.split('/', 2)[2] if re.match(r'og/[0-9a-f]{10}/', a) else a
        out.append([a, cur if cur in drawn else HOME[cur.split('/')[1]]])
    return out


def page_cards(site):
    """The card address (without ?v) each page of a built site names, from og:image and twitter:image."""
    found = set()
    for f in Path(site).rglob('index.html'):
        found.update(m.group(1) for m in CARD.finditer(f.read_text(encoding='utf-8')))
    return found


def is_png(p):
    return p.is_file() and p.read_bytes()[:8] == b'\x89PNG\r\n\x1a\n'


def check(site, ledger=None, day=None):
    """Problems (an empty list when all is well) and the pages' card addresses not recorded yet. Before og_cards.py has
    drawn the cards (og/jobs.json is there) it checks the plan: every address is drawn or copied from a drawn card."""
    site, ledger = Path(site), ledger or load()
    need = addresses(ledger, day)
    spec = site / 'og' / 'jobs.json'
    if spec.is_file():
        s = json.loads(spec.read_text(encoding='utf-8'))
        drawn = {j['file'] for j in s['jobs']}
        made = drawn | {dst for dst, src in s.get('copies', []) if src in drawn}
        bad = [f'{a}: published, but this build neither draws nor copies it' for a in need if a not in made]
    else:
        bad = [f'{a}: published, but {"not a PNG" if (site / a).is_file() else "missing"} in this build' for a in need if not is_png(site / a)]
    new = sorted(page_cards(site) - {'og/' + p for p in ledger['cards']})
    return bad, new


def record(site, path=LEDGER):
    ledger = load(path)
    new = sorted(page_cards(site) - {'og/' + p for p in ledger['cards']})
    for a in new:
        ledger['cards'][a[3:]] = today()
    ledger['cards'] = dict(sorted(ledger['cards'].items()))
    Path(path).write_text(json.dumps(ledger, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    return new


def live(base, ledger=None, day=None, workers=16):
    """Every recorded address on the live site answers 200 with an image (as Twitterbot fetches it)."""
    base = base.rstrip('/') + '/'

    def one(a):
        req = urllib.request.Request(base + a, headers={'User-Agent': 'Twitterbot/1.0'})
        for _ in range(2):
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    ct = r.headers.get('Content-Type', '')
                    return None if r.status == 200 and ct.startswith('image/') else f'{a}: {r.status} {ct}'
            except urllib.error.HTTPError as e:
                return f'{a}: {e.code}'
            except Exception as e:  # one retry for network trouble, then it counts
                err = f'{a}: {e}'
        return err
    need = addresses(ledger or load(), day)
    with concurrent.futures.ThreadPoolExecutor(workers) as ex:
        bad = [x for x in ex.map(one, need) if x]
    return need, bad


def main():
    if len(sys.argv) != 3 or sys.argv[1] not in ('--check', '--record', '--live'):
        sys.exit(__doc__)
    mode, arg = sys.argv[1:]
    if mode == '--record':
        new = record(arg)
        print(f'og-published: {len(new)} new card address(es) recorded' + (': ' + ', '.join(new[:5]) + (' …' if len(new) > 5 else '') if new else ''))
        return
    if mode == '--live':
        need, bad = live(arg)
        print(f"{'ok  ' if not bad else 'FAIL'} {len(need) - len(bad)} of {len(need)} published card addresses answer as images")
        if bad:
            sys.exit('  ' + '\n  '.join(bad[:30]))
        return
    bad, new = check(arg)
    ledger = load()
    print(f"{'ok  ' if not bad else 'FAIL'} og-published: {len(addresses(ledger))} published card addresses "
          f"({len(ledger['cards'])} cards, {sum(e['until'] >= today() for e in ledger['legacy'].values())} 12-10 folders still kept)"
          + (f'; {len(new)} page card(s) not recorded yet, the daily patrol records them: {", ".join(new[:3])}' if new else ''))
    if bad:
        sys.exit(f'{len(bad)} published card address(es) would stop answering:\n  ' + '\n  '.join(bad[:20]))


if __name__ == '__main__':
    main()
