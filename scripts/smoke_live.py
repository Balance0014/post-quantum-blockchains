"""Check a deployed copy of the website: the pages that must answer, and the version it serves.

Usage:
  python3 -B scripts/smoke_live.py [BASE_URL] [--version 0.6.0]

BASE_URL defaults to the published site (https://balance0014.github.io/post-quantum-blockchains/). Checks:
  - the home page, a chain page (Bitcoin), /attention/ and data/chains.json answer 200;
  - the same four in Chinese under /zh/ (HTML pages only);
  - the home page carries the data version that data/chains.json states (they come from one build);
  - with --version, that version is the one being served (use it after a roll back or a deploy).
Exit 0 when everything passes, 1 otherwise. Needs only the standard library; asks for no x.com address.
"""
import argparse
import json
import re
import sys
import urllib.error
import urllib.request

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


def data_version(version):
    """0.6.0 -> 0.6 (as the pages show it); a patch release keeps its third number, as build_site.data_version does."""
    parts = version.split('.')
    return '.'.join(parts[:2]) if len(parts) < 3 or parts[2] == '0' else version


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('base', nargs='?', default=DEFAULT, help='the site address, ending at the project path')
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
    if args.version:
        if served != args.version:
            problems.append(f'expected data version {args.version}, the site serves {served}')
        else:
            print(f'ok   the site serves the expected version {args.version}')
    if problems:
        print('\nFAILED:\n- ' + '\n- '.join(problems))
        return 1
    print('\nall checks passed')
    return 0


if __name__ == '__main__':
    sys.exit(main())
