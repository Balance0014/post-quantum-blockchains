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
  python3 -B scripts/og_published.py --live <base url> [--seed N]
                                                         the live site answers a daily random sample of the current version's addresses and a
                                                         random sample of the older ones with an image (see live())"""
import concurrent.futures
import datetime
import email.utils
import json
import random
import re
import sys
import threading
import time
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


# The live check (12-15). It used to ask for all 6,290 addresses at once; GitHub Pages answered 629 of them with 429 (too many
# requests), and each 429 was reported as "address stopped answering": issues #57 and #62 were that, not a missing card. Now:
# every address of the current version (og/<lang>/<page>.png) and a random sample of the older ones (the 12-10 folders, which
# serve the same cards under another path; the seed is printed, so a run can be repeated), asked at a steady pace; a 429 waits
# for Retry-After (at most RETRY_AFTER_MAX seconds, at most TRIES_429 more asks) and, if it still comes, the address is "not
# checked", counted, never "stopped answering". A 404, another error status or an answer that is not an image still fails.
# A run that could check fewer than MIN_CHECKED of what it picked fails and says so: a pass must mean something.
SAMPLE_OLDER = 100  # older addresses asked per run
SAMPLE_CURRENT = 400  # 12-22: current-version addresses asked per run, a new random set each day (all ~1,650 in about four days).
# Asking every one of them in 300 seconds kept GitHub Pages answering 429 and failed about one run in two (12-15 to 12-21), so the
# alarm went red so often that a real outage (block data two days old) was read as more of the same. The build already checks
# that every card file is in the site (og_published.py --check _site); the live check samples.
MIN_INTERVAL = 0.25  # seconds between two requests, over all workers (4 a second)
RETRY_AFTER_MAX = 60  # a longer Retry-After is cut to this
TRIES_429 = 3  # more asks after a 429, so four in all
WAIT_5XX = (5, 30, 90)  # seconds before the 1st, 2nd and 3rd re-ask of an address that answered 5xx
MIN_CHECKED = 0.8  # share of the picked addresses that must have been checked
BUDGET = 300  # seconds for the whole check; addresses not reached by then are "not checked"


class Pacer:
    """Spaces requests at least `interval` seconds apart across all threads, and lets a 429 hold every thread for a while."""

    def __init__(self, interval=MIN_INTERVAL, clock=time.monotonic, sleep=time.sleep):
        self.interval, self.clock, self.sleep, self.next, self.lock = interval, clock, sleep, 0.0, threading.Lock()

    def wait(self):
        with self.lock:
            now = self.clock()
            at = max(now, self.next)
            self.next = at + self.interval
        if at > now:
            self.sleep(at - now)

    def hold(self, seconds):
        """No request starts for `seconds` (the server said it is being asked too fast)."""
        with self.lock:
            self.next = max(self.next, self.clock() + seconds)


def retry_after(headers, default=10):
    """Seconds a 429 asks to wait (Retry-After as a number or a date), at least 1, at most RETRY_AFTER_MAX."""
    v = (headers.get('Retry-After') if headers else None) or ''
    try:
        wait = float(v)
    except ValueError:
        try:
            wait = (email.utils.parsedate_to_datetime(v) - datetime.datetime.now(datetime.timezone.utc)).total_seconds()
        except (TypeError, ValueError):
            wait = default
    return min(max(wait, 1), RETRY_AFTER_MAX)


def probe(url, opener=urllib.request.urlopen, pacer=None, sleep=time.sleep, headers=None):
    """Ask one address as Twitterbot. Returns ('ok', ''), ('bad', why) or ('limited', why): limited is a 429 that persisted
    through TRIES_429 more asks, each after the Retry-After the server gave; it says nothing about the address."""
    req = urllib.request.Request(url, headers=headers or {'User-Agent': 'Twitterbot/1.0'})
    err, net, tries_429, tries_5xx = '', 0, 0, 0
    while True:
        if pacer:
            pacer.wait()
        try:
            with opener(req, timeout=30) as r:
                ct = r.headers.get('Content-Type', '')
                return ('ok', '') if r.status == 200 and ct.startswith('image/') else ('bad', f'{r.status} {ct}'.rstrip())
        except urllib.error.HTTPError as e:
            if e.code >= 500 and tries_5xx < len(WAIT_5XX):
                # 12-22: GitHub Pages answers a passing 502/503 for one or two of ~2,000 addresses on most nights (7 of the 13 red
                # runs in 30 days were one such address); ask again after a pause. A 5xx that lasts through every ask is still "bad".
                wait = WAIT_5XX[tries_5xx]
                tries_5xx += 1
                sleep(wait)  # this address only: holding the pacer would stall every worker and eat the time budget
                continue
            if e.code != 429:
                return 'bad', str(e.code)
            if tries_429 >= TRIES_429:
                return 'limited', f'429 after {tries_429 + 1} asks'
            wait = retry_after(e.headers)
            tries_429 += 1
            if pacer:
                pacer.hold(wait)
            else:
                sleep(wait)
        except Exception as e:  # one more ask for network trouble, then it counts
            err = str(e)
            net += 1
            if net >= 2:
                return 'bad', err


def pick(ledger, day=None, seed=None, sample=SAMPLE_OLDER):
    """(addresses to ask, how many older addresses exist, the seed): SAMPLE_CURRENT of the current version's addresses (the
    recorded og/<lang>/<page>.png cards) and `sample` of the older ones (the 12-10 folders' copies), chosen with random.Random(seed)."""
    seed = random.SystemRandom().randrange(1, 10 ** 9) if seed is None else seed
    now = ['og/' + p for p in sorted(ledger['cards'])]
    cur = set(now)
    older = [a for a in addresses(ledger, day) if a not in cur]
    rng = random.Random(seed)
    return (sorted(rng.sample(now, min(SAMPLE_CURRENT, len(now)))) + sorted(rng.sample(older, min(sample, len(older)))),
            len(older), seed)


def live(base, ledger=None, day=None, workers=4, seed=None, sample=SAMPLE_OLDER, opener=urllib.request.urlopen, pacer=None,
         sleep=time.sleep, budget=BUDGET, clock=time.monotonic):
    """Ask the live site for the picked addresses (pick()). Returns a dict: need (the addresses picked), bad ("address: what"
    for a 404, another error or a non-image), limited (the 429s that persisted, and any address the time budget ran out
    before), checked, older (how many older addresses exist), seed."""
    base = base.rstrip('/') + '/'
    need, older, seed = pick(ledger or load(), day, seed, sample)
    pacer = pacer or Pacer()
    end = clock() + budget
    out = {a: None for a in need}

    def one(a):
        if clock() > end:
            return 'limited', 'time budget used up'
        return probe(base + a, opener, pacer, sleep)
    with concurrent.futures.ThreadPoolExecutor(workers) as ex:
        for a, r in zip(need, ex.map(one, need)):
            out[a] = r
    bad = [f'{a}: {why}' for a, (st, why) in out.items() if st == 'bad']
    limited = [f'{a}: {why}' for a, (st, why) in out.items() if st == 'limited']
    return {'need': need, 'bad': bad, 'limited': limited, 'checked': len(need) - len(limited), 'older': older, 'seed': seed}


def judge(r, min_checked=MIN_CHECKED):
    """(summary line, problems) for a live() result: a bad address is a problem; so is a run that checked too few."""
    n, lim = len(r['need']), len(r['limited'])
    problems = [f'published card address stopped answering: {b}' for b in r['bad']]
    line = (f"{r['checked'] - len(r['bad'])} of the {n} card addresses picked answer as images; {len(r['bad'])} stopped answering; "
            f"{lim} not checked (rate limited by the host, 429, or out of time: not judged); picked: a random sample of the current version's addresses "
            f"and of the {r['older']} older ones, seed {r['seed']}")
    if r['checked'] < min_checked * n:
        problems.append(f"only {r['checked']} of the {n} card addresses picked could be checked ({lim} answered 429 or ran out of time): too few to say the cards still answer")
    return line, problems


SEED = None


def main():
    global SEED
    argv = sys.argv[1:]
    SEED = int(argv[argv.index('--seed') + 1]) if '--seed' in argv else None
    if '--seed' in argv:
        del argv[argv.index('--seed'):argv.index('--seed') + 2]
    if len(argv) != 2 or argv[0] not in ('--check', '--record', '--live'):
        sys.exit(__doc__)
    mode, arg = argv
    if mode == '--record':
        new = record(arg)
        print(f'og-published: {len(new)} new card address(es) recorded' + (': ' + ', '.join(new[:5]) + (' …' if len(new) > 5 else '') if new else ''))
        return
    if mode == '--live':
        line, problems = judge(live(arg, seed=SEED))
        print(f"{'ok  ' if not problems else 'FAIL'} {line}")
        if problems:
            sys.exit('  ' + '\n  '.join(problems[:30]))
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
