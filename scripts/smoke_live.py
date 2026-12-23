"""Check a deployed copy of the website: the pages that must answer, and the version it serves.

Usage:
  python3 -B scripts/smoke_live.py [BASE_URL] [--version 0.6.0]

BASE_URL defaults to the published site (https://balance0014.github.io/post-quantum-blockchains/). Checks:
  - the home page, a chain page (Bitcoin), /attention/ and data/chains.json answer 200;
  - the same four in Chinese under /zh/ (HTML pages only);
  - the home page carries the data version that data/chains.json states (they come from one build);
  - data/network.json was checked in the last 36 hours (0.7.4: the daily patrol publishes it by itself; older means it stopped);
  - with --version, that version is the one being served (use it after a roll back or a deploy);
  - every page in sitemap.xml, fetched as Twitterbot, names an og:image and a twitter:image that answer 200 with an image
    type (12-03: the link preview a post shows), and every card address ever published (data/og-published.json) still
    answers as an image (12-10): all of the current version and a random sample of the older ones (the seed is printed; --seed repeats
    it), paced, a 429 waits for Retry-After and, if it persists, counts as "not checked", never as "stopped answering"; a 404 or a
    non-image answer fails, and so does a run that could check fewer than 80% of what it picked (12-15). --no-og skips this part.
A 5xx or no answer is asked once more after 20 seconds; failing twice fails the run, and a recovered address is listed.
Exit 0 when everything passes, 1 otherwise. Needs only the standard library; asks for no x.com address.
"""
import argparse
import concurrent.futures
import gzip
import html
import json
import random
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

import og_published as OGP

DEFAULT = 'https://balance0014.github.io/post-quantum-blockchains/'


RETRY_WAIT = 20  # seconds
BLIPS = []  # addresses that answered only on the second try, printed at the end of the run


def once_more(fetch):
    """12-17: ask a second time, RETRY_WAIT seconds later, after a 5xx or no answer (3 of about 3,000 requests got a passing 503
    from GitHub Pages). An address that fails twice is still a failure; one that recovers is listed, not hidden. A 404 is final."""
    def run(url, *a, **k):
        first = fetch(url, *a, **k)
        if first[0] and first[0] < 500:
            return first
        time.sleep(RETRY_WAIT)
        second = fetch(url, *a, **k)
        if second[0] == 200:
            BLIPS.append(f'{url} answered {first[0]}, then 200')
        return second
    return run


def text_of(r):
    """The body as text, unpacked when the host packed it, as a browser does. A packed body that was cut off raises, so it counts as no answer."""
    raw = r.read()
    if (r.headers.get('Content-Encoding') or '').lower() == 'gzip':
        raw = gzip.decompress(raw)
    return raw.decode('utf-8', 'replace')


def seen(body):
    """What came back, for a page that lacks something it must have. In the run of 12-13, 333 of 1,004 pages "named no og:image" and the zh home
    showed no data version, though the deployment had drawn a card for each of its pages and the zh home was right again later in the
    run. The log kept nothing of what had come back, so the cause could not be found."""
    return f'what came back held {len(body)} characters, {"complete" if "</html>" in body[-200:].lower() else "with no end of page"}, starting {body[:60]!r}'


@once_more
def get(url, ua='pq-blockchains-smoke/1.0'):
    req = urllib.request.Request(url, headers={'User-Agent': ua, 'Accept-Encoding': 'gzip'})  # the copy a browser gets
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, text_of(r)
    except urllib.error.HTTPError as e:
        return e.code, ''
    except Exception as e:  # network trouble is a failed check, not a crash
        return 0, str(e)


@once_more
def head(url, ua='pq-blockchains-smoke/1.0'):
    """The status and content type of an address (GET, as some hosts refuse HEAD), without reading the body."""
    req = urllib.request.Request(url, headers={'User-Agent': ua})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.headers.get('Content-Type', '')
    except urllib.error.HTTPError as e:
        return e.code, ''
    except Exception as e:
        return 0, str(e)


TWITTERBOT = 'Twitterbot/1.0'  # fetched the way X fetches a link preview
OG_LIMITED_SHARE = 0.1  # more 429s than a tenth of the pages: the run says nothing about the previews, so it fails
# 12-23: seconds between two requests of the page walk, over all workers (10 a second). It had no pace: about 3,080 requests in 15 to 40
# seconds, and GitHub Pages then answered 429 to what came next, the card sample: 6 of 1,948 cards could be checked on 12-19 13:21 and
# 0 of 2,264 on 12-22 02:36, and both runs were red for it. Each image is also asked for once now, not twice.
PAGE_INTERVAL = 0.1


def og_image_problems(base, seed=None):
    """Every sitemap page and a sample of the pages that left it, fetched as Twitterbot, names an og:image and a twitter:image that answer 200 as images; and
    every card address the site has ever published (data/og-published.json) still answers (12-10: until then each deploy
    moved every card and the addresses X had cached answered 404)."""
    locs = []
    for name in ('sitemap.xml',):  # 0.7.25: the designers pages are in it too
        code, xml = get(base + name, TWITTERBOT)
        if code != 200:
            return [f'{name} answered {code}']
        locs += [html.unescape(u) for u in re.findall(r'<loc>([^<]+)</loc>', xml)]

    # 0.7.30: pages about one designer or one pair of chains left the sitemap and are still shared: a random sample of each, from the
    # index pages that link them, and the grouped list /view/
    rnd = random.Random(seed)
    for pre in ('', 'zh/'):
        locs.append(f'{base}{pre}view/')
        for kind in ('designers', 'compare'):
            code, page = get(f'{base}{pre}{kind}/', TWITTERBOT)
            subs = sorted(set(re.findall(rf'href="[^"]*/{pre}{kind}/([a-z0-9-]+)/"', page))) if code == 200 else []
            if code == 200 and not subs:
                return [f'{base}{pre}{kind}/ links none of its pages']
            locs += [f'{base}{pre}{kind}/{s}/' for s in rnd.sample(subs, min(6, len(subs)))]

    limited = []  # 12-22: a 429 here is "not checked", as for the cards below (the 12-22 run failed on 3 change pages that answered 429)
    pacer, images = OGP.Pacer(PAGE_INTERVAL), {}

    def image(url):
        """The answer of an image address, asked for once: og:image and twitter:image of a page name the same file."""
        if url not in images:
            pacer.wait()
            images[url] = head(url, TWITTERBOT)
            if images[url][0] == 429:
                limited.append(url)
        return images[url]

    def one(loc):
        pacer.wait()
        c, body = get(loc, TWITTERBOT)
        if c == 429:
            limited.append(loc)
            return []
        if c != 200:
            return [f'{loc} answered {c}']
        out = []
        for prop in ('property="og:image"', 'name="twitter:image"'):
            m = re.search(r'<meta ' + prop + r' content="([^"]+)"', body)
            if not m:
                out.append(f'{loc} names no {prop.split(chr(34))[1]}: {seen(body)}')
                continue
            img = html.unescape(m.group(1))
            c, ctype = image(img)
            if c == 429:
                continue
            if c != 200 or not ctype.startswith('image/'):
                out.append(f'{loc}: {prop.split(chr(34))[1]} {img} answered {c} {ctype}'.rstrip())
        return out
    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        bad = [x for xs in ex.map(one, locs) for x in xs]
    if len(limited) > len(locs) * OG_LIMITED_SHARE:
        asked = len(locs) + len(images)
        bad.append(f'only {asked - len(limited)} of {asked} page and image addresses could be checked '
                   f'({len(limited)} answered 429): too few to say the link previews work')
    print(f"{'ok  ' if not bad else 'FAIL'} og:image and twitter:image of {len(locs)} pages: the sitemap's and a sample of the others (as Twitterbot): {len(bad)} problem(s)"
          + (f'; {len(limited)} address(es) answered 429, not judged' if limited else ''))
    # 12-15: not all 6,290 at once (GitHub Pages answered 629 of them with 429, and issues #57 and #62 called that "stopped
    # answering"): every address of the current version and a random sample of the older ones, paced; a 429 is "not checked"
    res = OGP.live(base, seed=seed)
    line, gone = OGP.judge(res)
    print(f"{'ok  ' if not gone else 'FAIL'} {line}")
    for a in res['limited'][:10]:
        print(f'     not checked: {a}')
    return bad + gone


NET_MAX_HOURS = 36  # the same limit the pages use before they stop showing a network status


def data_version(version):
    """0.6.0 -> 0.6 (as the pages show it); a patch release keeps its third number, as build_site.data_version does."""
    parts = version.split('.')
    return '.'.join(parts[:2]) if len(parts) < 3 or parts[2] == '0' else version


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('base', nargs='?', default=DEFAULT, help='the site address, ending at the project path')
    ap.add_argument('--no-og', action='store_true', help='skip the og:image check of every sitemap page')
    ap.add_argument('--seed', type=int, help='the seed of the random sample of older card addresses (printed by every run; give it to repeat a run)')
    ap.add_argument('--version', help='the data version expected to be live, as in data/chains.json (for example 0.6.0)')
    args = ap.parse_args()
    base = args.base.rstrip('/') + '/'
    problems, pages = [], {}
    for label, path in (('home', ''), ('chain page', 'chains/bitcoin/'), ('attention', 'attention/'), ('data file', 'data/chains.json'),
                        ('home (zh)', 'zh/'), ('chain page (zh)', 'zh/chains/bitcoin/'), ('attention (zh)', 'zh/attention/')):
        code, body = get(base + path)
        pages[path] = body
        print(f"{'ok  ' if code == 200 else 'FAIL'} {code} {label}: {base + path}")
        if code != 200:
            problems.append(f'{label} answered {code}')
    served = None
    if pages.get('data/chains.json'):
        try:
            served = json.loads(pages['data/chains.json'])['version']
        except (ValueError, KeyError):
            problems.append('data/chains.json is not valid JSON with a version')
    if served:
        shown = data_version(served)
        for path, label in (('', 'home'), ('zh/', 'home (zh)')):
            m = re.search(r'"data_version":"([^"]+)"', pages.get(path, ''))
            if not m:
                problems.append(f'{label} does not show a data version: {seen(pages.get(path, ""))}')
            elif m.group(1) != shown:
                problems.append(f'{label} shows v{m.group(1)} but data/chains.json says {served}: two builds are mixed')
        print(f'live data version: {served} (pages show v{shown})')
    else:
        problems.append('could not read the live data version')
    # 0.7.4 (12-09): the daily patrol publishes the network data by itself; a check older than 36 hours means it stopped
    code, body = get(base + 'data/network.json')
    try:
        at = datetime.strptime(json.loads(body)['checked_at_utc'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
        hours = (datetime.now(timezone.utc) - at).total_seconds() / 3600
        print(f"{'ok  ' if hours <= NET_MAX_HOURS else 'FAIL'} network data checked {at:%Y-%m-%d %H:%M} UTC ({hours:.0f} h ago)")
        if hours > NET_MAX_HOURS:
            problems.append(f'data/network.json was last checked {hours:.0f} hours ago (limit {NET_MAX_HOURS}): the daily patrol has not published; '
                            'see the Daily patrol runs and any "Patrol data failed validation" issue')
    except (ValueError, KeyError, TypeError):
        problems.append(f'data/network.json answered {code} without a readable checked_at_utc')
    if args.version:
        if served != args.version:
            problems.append(f'expected data version {args.version}, the site serves {served}')
        else:
            print(f'ok   the site serves the expected version {args.version}')
    if not args.no_og:
        problems += og_image_problems(base, args.seed)
    if BLIPS:
        print(f'note {len(BLIPS)} address(es) answered only on the second try:')
        for b in BLIPS[:20]:
            print(f'     {b}')
    if problems:
        print('\nFAILED:\n- ' + '\n- '.join(problems))
        return 1
    print('\nall checks passed')
    return 0


if __name__ == '__main__':
    sys.exit(main())
