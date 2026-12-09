#!/usr/bin/env python3
"""Check that every source link in data/ still opens.

A link passes when it answers 200-399 (after redirects), or 405 (the server is up but wants another method,
as JSON-RPC endpoints do). Sites that refuse automated requests are listed in
data/link-allowlist.json with the reason; they are reported but do not fail the check. Network probes
(the RPC endpoints in chains.json, which only answer POST requests) are checked by patrol.py instead, and are
skipped here wherever they appear.

Links to X (x.com, twitter.com) are never requested by any script, not even anonymously: X answers 200 for deleted
posts too, so the request proves nothing. They are counted and listed as not requested; whether a post still exists
is checked through X's official API when the X data is updated.

github.com links to a file (/blob/<ref>/<path>) are checked at raw.githubusercontent.com/<repo>/<ref>/<path>, which has
no API quota and answers 404 when the file is not at that commit. Other github.com links are checked through the GitHub
API (with GITHUB_TOKEN when set), because github.com answers 503 to many page requests from CI machines. When the API
quota is used up (403 or 429 with a rate-limit signal), the link is reported as rate limited, not judged.

Usage:
  python3 scripts/check_links.py               # exit 1 on any broken link
  python3 scripts/check_links.py --report FILE # also write a Markdown report (used by the weekly patrol)
"""
import argparse
import json
import os
import ssl
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlparse

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
FILES = ['chains.json', 'projects.json', 'sources.json', 'source-revision-checks.json']
NO_REQUEST_HOSTS = {'x.com', 'www.x.com', 'mobile.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com'}
SKIP_KEYS = {'probe', 'check', 'license'}  # network probes, and our own license block (not a source)
UA = 'post-quantum-blockchains-link-check/1.0 (+https://github.com/Balance0014/post-quantum-blockchains)'
PER_HOST = 1  # requests to one host go one at a time (some hosts rate-limit parallel requests)
CTX = ssl.create_default_context()
if os.path.exists('/etc/ssl/cert.pem'):  # macOS Python ships without a CA bundle
    CTX.load_verify_locations('/etc/ssl/cert.pem')
_host_locks = {}
_host_guard = threading.Lock()


def collect():
    """Every http(s) link in the data files, with the first place it appears."""
    found = {}

    def walk(x, path):
        if isinstance(x, dict):
            for k, v in x.items():
                if k not in SKIP_KEYS:
                    walk(v, f'{path}.{k}')
        elif isinstance(x, list):
            for i, v in enumerate(x):
                walk(v, f'{path}[{i}]')
        elif isinstance(x, str) and x.startswith(('http://', 'https://')) and ' ' not in x:
            found.setdefault(x, path)

    probes = set()
    for name in FILES:
        f = DATA / name
        if f.exists():
            data = json.loads(f.read_text(encoding='utf-8'))
            walk(data, name)
            if name == 'chains.json':
                for c in data['chains']:
                    probe = c['network'].get('probe') or {}
                    probes.update(u.rstrip('/') for u in [probe.get('url')] + [s.get('url') for s in probe.get('steps', [])] if u)
    return {u: w for u, w in found.items() if u.rstrip('/') not in probes}


def allowlist():
    entries = json.loads((DATA / 'link-allowlist.json').read_text(encoding='utf-8'))['hosts']
    for e in entries:
        if not e.get('reason'):
            raise SystemExit(f"link-allowlist.json: {e.get('host')} has no reason")
    return {e['host']: e['reason'] for e in entries}


def host_slot(host):
    with _host_guard:
        return _host_locks.setdefault(host, threading.BoundedSemaphore(PER_HOST))


def github_api(url):
    """The GitHub API address that confirms a github.com link, or None for pages the API does not cover."""
    u = urlparse(url)
    parts = [unquote(p) for p in u.path.split('/') if p]  # decoded once, so quote() below encodes once (a tag "v1+9" is "v1%2B9" in the link)
    if not parts:
        return None
    if len(parts) == 1:
        return f'https://api.github.com/users/{parts[0]}'
    if parts[0] == 'orgs':  # organisation pages and discussions: the organisation must exist
        return f'https://api.github.com/orgs/{parts[1]}'
    repo = f'https://api.github.com/repos/{parts[0]}/{parts[1]}'
    kind, rest = (parts[2], parts[3:]) if len(parts) > 2 else ('', [])
    if kind in ('blob', 'tree') and rest:
        path = '/'.join(rest[1:])
        return f'{repo}/contents/{quote(path)}?ref={quote(rest[0])}' if path else f'{repo}/commits/{quote(rest[0])}'
    if kind == 'pull' and rest:
        return f'{repo}/pulls/{rest[0]}'
    if kind == 'issues' and rest:
        return f'{repo}/issues/{rest[0]}'
    if kind == 'releases' and rest[:1] == ['tag'] and len(rest) > 1:
        return f'{repo}/releases/tags/{quote("/".join(rest[1:]))}'
    if kind == 'commit' and rest:
        return f'{repo}/commits/{rest[0]}'
    if kind == 'commits' and rest:
        return f'{repo}/commits?sha={quote("/".join(rest))}&per_page=1'
    return repo  # repository home, issue searches, release lists, discussions: the repository must exist


def raw_url(url):
    """raw.githubusercontent.com address of a github.com file link, or None if the link is not to a file."""
    u = urlparse(url)
    parts = u.path.split('/')  # ['', owner, repo, 'blob', ref..., path...]
    if u.netloc == 'github.com' and len(parts) > 5 and parts[3] == 'blob':
        return f"https://raw.githubusercontent.com/{'/'.join(parts[1:3] + parts[4:])}"
    return None


def fetch(url):
    if raw_url(url):  # files: no API quota spent
        url = raw_url(url)
    elif urlparse(url).netloc == 'github.com':
        api = github_api(url)
        if api:
            headers = {'User-Agent': UA, 'Accept': 'application/vnd.github+json'}
            if os.environ.get('GITHUB_TOKEN'):
                headers['Authorization'] = 'Bearer ' + os.environ['GITHUB_TOKEN']
            last = (0, '')
            for attempt in range(3):
                try:
                    with host_slot('api.github.com'):
                        with urllib.request.urlopen(urllib.request.Request(api, headers=headers), timeout=20, context=CTX) as r:
                            return r.status, ''
                except urllib.error.HTTPError as e:
                    last = (e.code, 'GitHub API ' + api)
                    if e.code == 404:
                        return last
                    # GitHub answers an exhausted quota with 403 (or 429): that says nothing about the link, so it
                    # is reported like a 429, not judged; waiting for the hourly reset would outlast the job
                    if e.code in (403, 429):
                        try:
                            body = e.read(2000).decode('utf-8', 'replace').lower()
                        except Exception:
                            body = ''
                        if e.code == 429 or e.headers.get('X-RateLimit-Remaining') == '0' or 'rate limit' in body:
                            return 429, 'GitHub API rate limit'
                except Exception as e:
                    last = (0, type(e).__name__ + ': ' + str(e)[:120])
                time.sleep(2 + 4 * attempt)
            return last
    """Return (status, note). Status 0 means the request did not complete. A 429 (rate limited) is retried after the
    server's Retry-After (capped), and if it is still 429 the link is reported as not judged, not as broken."""
    last = (0, '')
    for attempt in range(3):
        for method in ('HEAD', 'GET'):
            req = urllib.request.Request(url, method=method, headers={'User-Agent': UA, 'Accept': '*/*'})
            try:
                with host_slot(urlparse(url).netloc):
                    with urllib.request.urlopen(req, timeout=20, context=CTX) as r:
                        return r.status, ''
            except urllib.error.HTTPError as e:
                last = (e.code, e.reason if isinstance(e.reason, str) else '')
                if e.code in (404, 410) and method == 'GET':
                    return last
                if e.code == 429:
                    if attempt == 2:
                        return last
                    try:
                        wait = int(e.headers.get('Retry-After', ''))
                    except ValueError:
                        wait = 10
                    time.sleep(min(max(wait, 2), 60))
                    break
            except Exception as e:  # timeouts, TLS and DNS errors
                last = (0, type(e).__name__ + ': ' + str(e)[:120])
        time.sleep(2 + 4 * attempt)
    return last


# a site that did not answer in time, or refused or reset the connection, is asked once more at the end of the run, after
# a pause: a short network fault between the CI machine and the site (12-10: timeouts at web.archive.org and xmrchain.net,
# refused connections at web.archive.org) is not a broken link. Only these get the second round; a 404, a certificate or
# DNS error is judged at once, and a link that fails the same way twice is still broken.
RECHECK_WAIT = 45


TRANSIENT = ('timed out', 'connection refused', 'connection reset', 'connectionrefusederror', 'connectionreseterror')


def is_transient(status, note):
    n = note.lower()
    return status == 0 and (any(t in n for t in TRANSIENT) or note.startswith(('TimeoutError', 'timeout')))


def recheck_timeouts(results, fetch_one=None, wait=RECHECK_WAIT):
    """Ask the links whose first round ended in a timeout or a refused or reset connection once more, after wait seconds;
    returns the URLs asked again."""
    again = [u for u, (s, n) in results.items() if is_transient(s, n)]
    if again:
        time.sleep(wait)
        with ThreadPoolExecutor(max_workers=8) as pool:
            results.update(zip(again, pool.map(fetch_one or fetch, again)))
    return again


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--report')
    args = ap.parse_args()
    links = collect()
    x_links = {u: w for u, w in links.items() if urlparse(u).netloc.lower() in NO_REQUEST_HOSTS}
    links = {u: w for u, w in links.items() if u not in x_links}
    allowed = allowlist()
    with ThreadPoolExecutor(max_workers=16) as pool:
        results = dict(zip(links, pool.map(fetch, links)))
    again = recheck_timeouts(results)
    if again:
        print(f'{len(again)} links timed out or were refused, asked again after {RECHECK_WAIT} s')
    broken, excused, limited = [], [], []
    for url, (status, note) in sorted(results.items()):
        if 200 <= status < 400 or status == 405:
            continue
        if status == 429:  # rate limited after retries: not judged, listed, never silently passed
            limited.append((url, links[url]))
            continue
        host = urlparse(url).netloc
        row = (url, status, note, links[url])
        (excused if host in allowed else broken).append(row)
    print(f'{len(links)} links: {len(links) - len(broken) - len(excused) - len(limited)} open, '
          f'{len(excused)} on allowlisted hosts did not answer, {len(limited)} rate limited and not judged '
          f'({100 * len(limited) / max(len(links), 1):.1f}%), {len(broken)} broken; '
          f'{len(x_links)} links to X not requested')
    for url, where in limited:
        print(f'  RATE LIMITED, not judged: {url} (in {where})')
    for url, status, note, where in excused:
        print(f'  allowlisted {status or note}: {url} ({allowed[urlparse(url).netloc]})')
    for url, status, note, where in broken:
        print(f'  BROKEN {status or note}: {url} (in {where})')
    if args.report:
        lines = [f'{len(links)} source links checked on {time.strftime("%Y-%m-%d", time.gmtime())}; '
                 f'{len(broken)} broken, {len(limited)} rate limited (not judged). {len(x_links)} links to X are not '
                 'requested by scripts; their posts are checked through X\'s API when the X data is updated.', '']
        if limited:
            lines += ['Rate limited (429 after retries, or GitHub\'s API quota used up), not judged:', ''] + [f'- {u} (`{w}`)' for u, w in limited] + ['']
        if broken:
            lines += ['| Link | Answer | Where |', '|---|---|---|']
            lines += [f'| {u} | {s or n} | `{w}` |' for u, s, n, w in broken]
        Path(args.report).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    sys.exit(1 if broken else 0)


if __name__ == '__main__':
    main()
