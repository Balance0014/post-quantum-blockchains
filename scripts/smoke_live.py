"""Check a deployed copy of the website: the pages that must answer, and the version it serves.

Usage:
  python3 -B scripts/smoke_live.py [BASE_URL] [--version 0.6.0]

BASE_URL defaults to the published site (https://balance0014.github.io/post-quantum-blockchains/). Checks:
  - the home page, a chain page (Bitcoin), /attention/ and data/chains.json answer 200;
  - the same four in Chinese under /zh/ (HTML pages only);
  - the home page carries the data version that data/chains.json states (they come from one build);
  - data/network.json was checked in the last 36 hours (0.7.4: the daily patrol publishes it by itself; older means it stopped);
  - with --version, that version is the one being served (use it after a roll back or a deploy);
  - every page in sitemap.xml names an og:image that answers 200 with an image type (12-03: the link preview a post shows;
    a data version's share cards must be published with it). --no-og skips this part.
Exit 0 when everything passes, 1 otherwise. Needs only the standard library; asks for no x.com address.
"""
import argparse
import concurrent.futures
import html
import json
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone

DEFAULT = 'https://balance0014.github.io/post-quantum-blockchains/'


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'pq-blockchains-smoke/1.0'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read().decode('utf-8', 'replace')
    except urllib.error.HTTPError as e:
        return e.code, ''
    except Exception as e:  # network trouble is a failed check, not a crash
        return 0, str(e)


def head(url):
    """The status and content type of an address (GET, as some hosts refuse HEAD), without reading the body."""
    req = urllib.request.Request(url, headers={'User-Agent': 'pq-blockchains-smoke/1.0'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.headers.get('Content-Type', '')
    except urllib.error.HTTPError as e:
        return e.code, ''
    except Exception as e:
        return 0, str(e)


def og_image_problems(base):
    """Every sitemap page's og:image answers 200 and is an image."""
    code, xml = get(base + 'sitemap.xml')
    if code != 200:
        return [f'sitemap.xml answered {code}']
    locs = [html.unescape(u) for u in re.findall(r'<loc>([^<]+)</loc>', xml)]

    def one(loc):
        c, body = get(loc)
        if c != 200:
            return f'{loc} answered {c}'
        m = re.search(r'<meta property="og:image" content="([^"]+)"', body)
        if not m:
            return f'{loc} names no og:image'
        img = html.unescape(m.group(1))
        c, ctype = head(img)
        if c != 200 or not ctype.startswith('image/'):
            return f'{loc}: og:image {img} answered {c} {ctype}'.rstrip()
        return None
    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        bad = [x for x in ex.map(one, locs) if x]
    print(f"{'ok  ' if not bad else 'FAIL'} og:image of {len(locs)} sitemap pages: {len(locs) - len(bad)} answer as images")
    return bad


NET_MAX_HOURS = 36  # the same limit the pages use before they stop showing a network status


def data_version(version):
    """0.6.0 -> 0.6 (as the pages show it); a patch release keeps its third number, as build_site.data_version does."""
    parts = version.split('.')
    return '.'.join(parts[:2]) if len(parts) < 3 or parts[2] == '0' else version


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('base', nargs='?', default=DEFAULT, help='the site address, ending at the project path')
    ap.add_argument('--no-og', action='store_true', help='skip the og:image check of every sitemap page')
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
                problems.append(f'{label} does not show a data version')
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
        problems += og_image_problems(base)
    if problems:
        print('\nFAILED:\n- ' + '\n- '.join(problems))
        return 1
    print('\nall checks passed')
    return 0


if __name__ == '__main__':
    sys.exit(main())
