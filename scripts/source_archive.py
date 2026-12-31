"""Web-archive copies of the sources in data/chains.json (欠账总表 §6.6, 0.7.4): for each source page, the newest
snapshot on the Internet Archive's Wayback Machine, so a reader can still check a claim after the page changes or goes.
Writes data/source-archive.json; a chain page shows "Archived" beside a source only when a snapshot is recorded here.

Rules (12-09):
  - x.com, twitter.com and t.co links are never looked up or submitted; neither are API endpoints or archive links.
  - Each run is capped (LOOKUPS availability lookups, SAVES Save Page Now requests) and spaced to stay inside the
    Internet Archive's published rate limits; a URL looked up without a snapshot waits RETRY_DAYS before the next try.
  - Any failure is printed and skipped; the script always exits 0, so it never turns CI red.

  python3 -B scripts/source_archive.py              # one capped run (CI: the daily patrol)
  python3 -B scripts/source_archive.py --lookups 0  # submit nothing, look nothing up: just tidy the file
"""
import argparse
import json
import os
import re
import ssl
import sys
import time
import urllib.parse
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'source-archive.json'
NEVER = re.compile(r'^https?://([a-z0-9-]+\.)*(x\.com|twitter\.com|t\.co|web\.archive\.org|archive\.org|archive\.ph|archive\.today)(/|$)', re.I)
NOT_PAGE = re.compile(r'^https?://(api\.|rpc\.)|/api/|/rpc(/|$)|\.(json|csv|xml|zip|tar\.gz)$', re.I)
LOOKUPS, SAVES = 40, 4
LOOKUP_GAP, SAVE_GAP = 2.0, 30.0  # seconds: well under the Wayback availability and Save Page Now limits for anonymous use
RETRY_DAYS = 30
BUDGET = 360  # seconds per run: the run stops looking and writes what it has, well inside the CI step's 10 minutes
UA = 'post-quantum-blockchains-data/1.0 (https://github.com/Balance0014/post-quantum-blockchains)'
CTX = ssl.create_default_context(cafile='/etc/ssl/cert.pem') if os.path.exists('/etc/ssl/cert.pem') else ssl.create_default_context()


MORE = ('holders', 'steps', 'authority-timeline', 'authority-deadlines', 'token-economics')  # the other files whose sources the pages link to


def more_urls(read=None):
    """The source pages in MORE, wherever they stand in the file. GitHub keeps its own history: not asked for here."""
    out = []

    def walk(o):
        if isinstance(o, (dict, list)):
            for v in o.values() if isinstance(o, dict) else o:
                walk(v)
        elif isinstance(o, str) and re.match(r'https://\S+$', o) and not NEVER.match(o) and not NOT_PAGE.search(o) and not re.search(r'(^|\.)github(usercontent)?\.com$', o.split('/')[2]):
            out.append(o)
    for name in MORE:
        f = ROOT / 'data' / f'{name}.json'
        if read or f.exists():
            walk(json.loads(read(name) if read else f.read_text(encoding='utf-8')))
    return sorted(set(out))


def source_urls(chains):
    """Every source page the chain pages link to: milestone sources and the chain's own sources."""
    out = []
    for c in chains:
        for m in c.get('milestones', []):
            out.append(m.get('source_url'))
        out += [r.get('since_source') for r in c.get('sig_sets') or []]
        for k in ('sources', 'extra_sources'):
            for s in c.get(k) or []:
                out.append(s.get('url') if isinstance(s, dict) else s)
    return sorted({u for u in out if isinstance(u, str) and u.startswith('https://') and not NEVER.match(u) and not NOT_PAGE.search(u)})


def linked(root=None):
    """Every address that stands anywhere in the data (and their pages), whatever the field. 0.7.67: the first patrol after copies of 747 more sources
    had been added dropped 387 of them, for they stand in fields source_urls does not read."""
    d = (root or ROOT) / 'data'
    files = [f for f in [*d.glob('*.json'), *(d / 'pages').glob('*.json')] if not f.name.startswith('source-')]
    return {u for f in files for u in re.findall(r'"(https://[^"\s]+)"', f.read_text(encoding='utf-8'))}


def still_used(snaps, urls, everywhere):
    """A copy goes only when no data file names its source any more, or when the source is one never to touch."""
    return {u: s for u, s in snaps.items() if (u in urls or u in everywhere) and not NEVER.match(u)}


def get(url, timeout=40):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=timeout, context=CTX) as r:
        return r.geturl(), r.headers, r.read()


def snap_of(ts, url):
    return {'snapshot': f'https://web.archive.org/web/{ts}/{url}', 'date': f'{ts[:4]}-{ts[4:6]}-{ts[6:8]}'}


def lookup(url):
    """The newest snapshot of url that the Wayback Machine served with status 200, or None."""
    _, _, body = get('https://archive.org/wayback/available?url=' + urllib.parse.quote(url, safe=''))
    c = (json.loads(body).get('archived_snapshots') or {}).get('closest') or {}
    if c.get('available') and str(c.get('status')) == '200' and re.fullmatch(r'\d{14}', c.get('timestamp', '')):
        return snap_of(c['timestamp'], url)
    return None


def save(url):
    """Ask Save Page Now for a capture; the snapshot it made, when the answer names one."""
    # the answer leads on to the new copy, so its number is in the address we end at (12-29: only the headers were read, and every copy counted as not made)
    at, h, _ = get('https://web.archive.org/save/' + url, timeout=120)
    m = next(filter(None, (re.search(r'/web/(\d{14})/', x or '') for x in (at, h.get('Content-Location'), h.get('Location')))), None)
    return snap_of(m.group(1), url) if m else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--lookups', type=int, default=LOOKUPS)
    ap.add_argument('--saves', type=int, default=SAVES)
    a = ap.parse_args()
    chains = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
    urls = sorted({*source_urls(chains), *more_urls()})
    doc = json.loads(OUT.read_text(encoding='utf-8')) if OUT.exists() else {}
    snaps, tried = doc.get('snapshots', {}), doc.get('tried', {})
    today = datetime.now(timezone.utc).date()
    # sources no longer linked drop out; so does anything that matches the never-touch rules
    snaps = still_used(snaps, urls, linked())
    tried = {u: d for u, d in tried.items() if u in urls and u not in snaps}
    due = [u for u in urls if u not in snaps and (u not in tried or (today - date.fromisoformat(tried[u])).days >= RETRY_DAYS)]
    looked = saved = failed = 0
    t0 = time.monotonic()
    for u in due[:a.lookups]:
        if time.monotonic() - t0 > BUDGET:
            print(f'time budget of {BUDGET}s used; the rest waits for the next run', file=sys.stderr)
            break
        try:
            s = lookup(u)
            if not s and saved < a.saves:
                time.sleep(SAVE_GAP)
                s = save(u)
                saved += 1
            if s:
                snaps[u] = s
                tried.pop(u, None)
            else:
                tried[u] = today.isoformat()
        except Exception as e:  # noqa: BLE001  a failure is recorded and skipped, never raised
            failed += 1
            tried[u] = today.isoformat()
            print(f'skipped {u}: {type(e).__name__}: {str(e)[:120]}', file=sys.stderr)
        looked += 1
        time.sleep(LOOKUP_GAP)
    doc = {'about': 'The newest Wayback Machine snapshot of each source page linked from data/chains.json and the files beside it (scripts/source_archive.py). '
                    'x.com, twitter.com and t.co links are never looked up or submitted. tried: the last day a source was looked up '
                    'without a snapshot (it is tried again after %d days).' % RETRY_DAYS,
           'snapshots': dict(sorted(snaps.items())), 'tried': dict(sorted(tried.items()))}
    OUT.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'{len(urls)} source pages; {len(snaps)} with a snapshot; this run looked up {looked}, asked for {saved} new captures, '
          f'{failed} failed (skipped); {max(0, len(due) - looked)} wait for the next run')


if __name__ == '__main__':
    try:
        main()
    except (Exception, SystemExit) as e:  # noqa: BLE001  the archive step never fails the build (bad arguments included)
        print(f'source_archive.py stopped: {type(e).__name__}: {e}', file=sys.stderr)
    sys.exit(0)
