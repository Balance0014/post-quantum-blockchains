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

On a pull request the check is told the base commit (--base-rev) and asks only for the links the pull request adds or changes
(12-26: until then it asked for all 5,000 again, 20 minutes a run, to say of the old ones only that they had been broken before). Nothing is
hidden: the run on main (--warn) asks for every link and warns of every broken one, and the daily patrol opens its issue for
each. When the base commit cannot be read every link is asked for, as without it.

12-27: a page that somebody else took down overnight does not hold a release that has nothing to do with it (Pali's wallet deleted one an hour
after it had opened on the same pull request). So the pull request keeps the links that opened on an earlier run (--seen FILE, kept 14 days):
one of those that no longer opens is a warning and is mended the same day; a new link that has never opened still fails.

12-29 (P376): a site that did not answer says nothing about the link. A timeout, a refused or reset connection, 401, 403, 429 and 5xx are "not
judged": a warning in the run, listed in the report apart from the broken links, on a pull request, on main and for sources too (one site alone
had turned 17 runs red in a week). Broken is what is sure: a 404, a 410, another definite refusal such as 400, a certificate that is wrong, and a
host name that does not exist, unless links to that host are in the data already (then it is the network's trouble, not a slip of the pen). It is
not forgotten: the daily patrol lists a link that was not judged on two days in a row.

Block explorer pages for readers (network.view_url and network.check.view_url in chains.json) are not evidence, and they are other
people's sites that refuse or time out CI machines now and then (12-16: two pull requests held for an explorer that answered 403 to the
runners and 200 to everyone else). A link that is only used as a view_url and answers with a timeout, a connection error, 401, 403,
429 or 5xx is a warning, listed in the report, and never fails a run, on a pull request or on main. A 404, a 410, or a host name that does
not exist still fails. The daily patrol (--state) remembers
the soft failures in data/source-state.json (key view_soft: link -> the day it first failed in a row): a link enters the day's issue
only when it also failed on a run of an earlier day (since 12-29 for every link, not only these); a run that finds it open again forgets it.

Usage:
  python3 scripts/check_links.py               # exit 1 on any broken link
  python3 scripts/check_links.py --report FILE # also write a Markdown report (used by the weekly patrol)
  python3 scripts/check_links.py --base-rev SHA  # pull request: only the links that are not on SHA
  python3 scripts/check_links.py --base-rev SHA --seen FILE  # and: one that opened on an earlier run of it only warns
  python3 scripts/check_links.py --warn          # main: every broken link is a warning, exit 0
  python3 scripts/check_links.py --state data/source-state.json --report FILE   # patrol: also keeps the soft view_url failures day to day
"""
import argparse
import calendar
import json
import os
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, wait as wait_for
from pathlib import Path
from urllib.parse import quote, unquote, urlparse

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
FILES = ['chains.json', 'projects.json', 'sources.json', 'source-revision-checks.json', 'holders.json', 'privacy-coins.json']  # the last two: sources of the holders' questions and the privacy-coin page (0.7.31)
NO_REQUEST_HOSTS = {'x.com', 'www.x.com', 'mobile.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com'}
SKIP_KEYS = {'probe', 'check', 'license'}  # network probes, and our own license block (not a source)
UA = 'post-quantum-blockchains-link-check/1.0 (+https://github.com/Balance0014/post-quantum-blockchains)'
PER_HOST = 1  # requests to one host go one at a time (some hosts rate-limit parallel requests)
# ... except GitHub: 470 of the ~970 links are GitHub links, all answered by api.github.com or raw.githubusercontent.com, so one at a time
# made them the long pole of the job (up to 29 minutes on 12-16). Both take parallel requests with a token (the API's limit is
# far above 8 at once and 470 requests); every other host stays at one.
PER_HOST_LIMIT = {'api.github.com': 8, 'raw.githubusercontent.com': 8}
CTX = ssl.create_default_context()
if os.path.exists('/etc/ssl/cert.pem'):  # macOS Python ships without a CA bundle
    CTX.load_verify_locations('/etc/ssl/cert.pem')
_host_locks = {}
_host_guard = threading.Lock()


def collect(read=None):
    """Every http(s) link in the data files, with the first place it appears. read(name) gives a data file's text (None when the
    file does not exist); the default reads data/ in this checkout."""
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

    def own(name):
        f = DATA / name
        return f.read_text(encoding='utf-8') if f.exists() else None

    read = read or own
    probes = set()
    for name in FILES:
        text = read(name)
        if text is not None:
            data = json.loads(text)
            walk(data, name)
            if name == 'chains.json':
                for c in data['chains']:
                    probe = c['network'].get('probe') or {}
                    probes.update(u.rstrip('/') for u in [probe.get('url')] + [s.get('url') for s in probe.get('steps', [])] if u)
    return {u: w for u, w in found.items() if u.rstrip('/') not in probes}


def view_only(read=None):
    """The links that appear in the data only as a block explorer page for readers (a view_url), never as a source or other link."""
    views, others = set(), set()

    def walk(x, key):
        if isinstance(x, dict):
            for k, v in x.items():
                if k not in SKIP_KEYS or k == 'check':  # network.check holds an independent explorer's view_url; its other fields are not links to judge here
                    walk(v, k)
        elif isinstance(x, list):
            for v in x:
                walk(v, key)
        elif isinstance(x, str) and x.startswith(('http://', 'https://')) and ' ' not in x:
            (views if key == 'view_url' else others).add(x)

    def own(name):
        f = DATA / name
        return f.read_text(encoding='utf-8') if f.exists() else None

    read = read or own
    for name in FILES:
        text = read(name)
        if text is not None:
            walk(json.loads(text), '')
    return views - others


DNS_GONE = ('name or service not known', 'nodename nor servname', 'getaddrinfo failed', 'no address associated', 'name does not resolve')


def is_soft(status, note):
    """A failure that says nothing sure about a reader's explorer page: a timeout or another connection error (not a host name that does
    not exist), 401, 403, 429 or a 5xx. A 404, a 410 and any other answer are judged as for every link."""
    if status == 0:
        return not any(t in note.lower() for t in DNS_GONE)
    return status in (401, 403, 429) or 500 <= status <= 599


def not_judged(url, status, note, hosts):
    """A source link whose answer says nothing sure about it (P376). hosts: the hosts the data already linked to, whose names are known to exist.
    429 has a list of its own (classify: rate limited)."""
    n = note.lower()
    if status == 0:
        return 'certificate' not in n and (urlparse(url).netloc in hosts or not any(t in n for t in DNS_GONE))
    return status in (401, 403) or 500 <= status <= 599


def take_not_judged(results, hosts, allowed):
    """Remove from results the source links that could not be judged; returns them as [(url, status, note)]. An allowlisted host keeps its reason."""
    out = [(u, *results[u]) for u in sorted(results) if not (200 <= results[u][0] < 400) and not excuse(urlparse(u).netloc, results[u][0], allowed, results[u][1])
           and not_judged(u, *results[u], hosts)]
    for u, _, _ in out:
        del results[u]
    return out


def take_soft(results, views):
    """Remove from results the view_url links whose answer is a soft failure; returns them as [(url, status, note)]."""
    soft = [(u, *results[u]) for u in sorted(results) if u in views and not (200 <= results[u][0] < 400 or results[u][0] == 405) and is_soft(*results[u])]
    for u, _, _ in soft:
        del results[u]
    return soft


def judge_soft(soft, state, today):
    """(entering, remembered): the soft failures that also failed on a run of an earlier day (they enter the day's issue), and the
    new state {url: first day of the run of failures}; a link that is not failing now is not kept."""
    old = (state or {}).get('view_soft') or {}
    remembered = {u: (old[u] if old.get(u) else today) for u, _, _ in soft}
    entering = [(u, s, n) for u, s, n in soft if remembered[u] < today]
    return entering, remembered


def write_state(path, remembered):
    f = Path(path)
    doc = json.loads(f.read_text(encoding='utf-8')) if f.exists() else {}
    if remembered:
        doc['view_soft'] = remembered
    else:
        doc.pop('view_soft', None)
    f.write_text(json.dumps(doc, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8')


def base_links(rev):
    """The links in the data files of commit rev (a pull request's base), or None when that commit cannot be read: the caller
    then asks for every link, as a run without a base does."""
    def git(*a):
        return subprocess.run(['git', *a], cwd=ROOT, capture_output=True, text=True, timeout=60)
    try:
        if git('rev-parse', '--verify', '--quiet', f'{rev}^{{commit}}').returncode != 0:
            return None
        def read(name):
            r = git('show', f'{rev}:data/{name}')
            return r.stdout if r.returncode == 0 else None  # a file the base does not have: it has no links
        return set(collect(read))
    except (OSError, subprocess.SubprocessError, ValueError):
        return None


# 12-22: hosts that answer 403 to every CI machine and to curl without a browser, and 200 to people (a bot wall in front of a public
# API). Only a 403 from them is excused (listed in the report as "excused", never hidden); a 404, a 5xx, a timeout or a changed
# answer still fails, so a moved or deleted page is still loud. Each entry has the day it was found; re-check it every quarter.
BOT_BLOCKS_403 = {
    'etc.blockscout.com': 'found 2026-12-22: 403 from CI and from curl, /api/v2/stats is the source of the Ethereum Classic block interval',
    'www.reddit.com': 'found 2026-12-28: 403 to GitHub Actions runners, while the cited post opened with plain curl the same day',
}

# 12-22: hosts that time out from every GitHub Actions runner, on every retry, and answer people and plain curl from elsewhere at once.
# Only a timeout or a refused or reset connection that is still there after the retries (recheck_timeouts) is excused, listed as
# "excused" with a warning; a 404, a 5xx, a certificate error or a host name that no longer exists still fails, so a site that is
# really gone is still loud. Each entry has the day it was found; re-check it every quarter.
CI_TIMEOUTS = {
    'pqch.org': 'found 2026-12-22: times out from CI runners on all three tries (12-22 main and PR #146) while it answers 302 to its '
                'explorer from elsewhere; PQCH\'s own site, cited for its intro and listing',
}


def excuse(host, status, allowed, note=''):
    """Why a failed answer from host is excused, or None: the allowlist's reason, a dated bot-wall entry (403 only) or a dated
    CI-timeout entry (a timeout or refused connection only). classify() and the printed list both ask here, so a host excused by
    one is always named by the other (12-22: the printed list read only the allowlist and crashed with KeyError on the first
    bot-wall host)."""
    if host in allowed:
        return allowed[host]
    if status == 403 and host in BOT_BLOCKS_403:
        return f'bot wall, {BOT_BLOCKS_403[host]}'
    if host in CI_TIMEOUTS and is_transient(status, note):
        return f'times out from CI, {CI_TIMEOUTS[host]}'
    return None


def excused_lines(excused, allowed):
    """The printed lines for the excused links, one per link, plus a warning for an allowlisted host that timed out."""
    out = []
    for url, status, note, where in excused:
        if is_transient(status, note):
            out.append(f'::warning::allowlisted host timed out or refused, not judged: {url} ({status or note})')
        out.append(f'  allowlisted {status or note}: {url} ({excuse(urlparse(url).netloc, status, allowed, note)})')
    return out


def classify(results, links, allowed):
    """Sort the answers: (broken, excused, limited). A link that did not open is broken, unless its host is allowlisted (excused) or
    the answer was 429 (limited: not judged, listed)."""
    broken, excused, limited = [], [], []
    for url, (status, note) in sorted(results.items()):
        if 200 <= status < 400 or status == 405:
            continue
        if status == 429:  # rate limited after retries: not judged, listed, never silently passed
            limited.append((url, links[url]))
            continue
        host = urlparse(url).netloc
        row = (url, status, note, links[url])
        if excuse(host, status, allowed, note):
            excused.append(row)
        else:
            broken.append(row)
    return broken, excused, limited


def allowlist():
    entries = json.loads((DATA / 'link-allowlist.json').read_text(encoding='utf-8'))['hosts']
    for e in entries:
        if not e.get('reason'):
            raise SystemExit(f"link-allowlist.json: {e.get('host')} has no reason")
    return {e['host']: e['reason'] for e in entries}


def host_slot(host):
    with _host_guard:
        return _host_locks.setdefault(host, threading.BoundedSemaphore(PER_HOST_LIMIT.get(host, PER_HOST)))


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
    elif urlparse(url).netloc in ('github.com', 'api.github.com'):
        # 0.7.40: a link to the API itself (the day a repository was made) went without the token, and a used-up quota read as a broken link
        api = url if urlparse(url).netloc == 'api.github.com' else github_api(url)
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
# 12-31: the second and third round had no end of their own: one site held them until the step's 40 minutes were up, and no link was reported at all.
# 28 + 2 x (45 s + 3 min) stays under those 40 minutes (tests/test_check_links_retry.py)
RECHECK_LIMIT = 3 * 60
RECHECK_ROUNDS = 2  # a one-off timeout is asked up to twice more before it is judged (12-22: a red main for one pqch.org timeout)


TRANSIENT = ('timed out', 'connection refused', 'connection reset', 'connectionrefusederror', 'connectionreseterror', 'network is unreachable', 'temporary failure in name resolution')


def is_transient(status, note):
    n = note.lower()
    return status == 0 and (any(t in n for t in TRANSIENT) or note.startswith(('TimeoutError', 'timeout')))


def ask(urls, fetch_one, workers, limit):
    """{url: answer} of what answered within limit seconds; the threads that still wait are left behind (os._exit at the end of the run)."""
    pool = ThreadPoolExecutor(max_workers=workers)
    jobs = {pool.submit(fetch_one, u): u for u in urls}
    done, late = wait_for(jobs, timeout=limit)
    pool.shutdown(wait=False, cancel_futures=True)
    begun = [jobs[j] for j in late if not j.cancelled()]
    if begun:
        print(f'time was up after {limit} s; still waiting for: ' + ', '.join(sorted(begun)[:20]), flush=True)
    return {jobs[j]: j.result() for j in done}


def recheck_timeouts(results, fetch_one=None, wait=RECHECK_WAIT, rounds=RECHECK_ROUNDS, limit=None):
    """Ask the links whose answer was a timeout or a refused or reset connection again, up to `rounds` more times, after wait seconds
    each; a link that answers stops being asked. Returns the URLs asked again (at least once). A 404 or a certificate error is
    never asked again."""
    asked = []
    for _ in range(rounds):
        again = [u for u, (s, n) in results.items() if is_transient(s, n)]
        if not again:
            break
        time.sleep(wait)
        results.update(ask(again, fetch_one or fetch, 8, RECHECK_LIMIT if limit is None else limit))  # no answer in time: the first answer stays
        asked += [u for u in again if u not in asked]
    return asked


SEEN_DAYS = 14


# 12-30: one site kept a connection open and sent next to nothing; the 20 s limit starts again with every byte, so the whole run stood still
# for over two hours. What has no answer when the time is up is listed as not judged; the others keep their answer.
LIMIT = 28 * 60


def fetch_all(links, fetch_one=None, limit=None):
    got = ask(links, fetch_one or fetch, 16, LIMIT if limit is None else limit)
    return {u: got.get(u, (0, 'no answer when the run\'s time was up')) for u in links}


def went_away(broken, results, seen, today):
    """(broken, gone, seen): a link that opened on an earlier run of this pull request, within SEEN_DAYS, and no longer does is gone, not broken.
    seen: {link: the last day it opened}, brought up to date with this run."""
    lo = time.strftime('%Y-%m-%d', time.gmtime(calendar.timegm(time.strptime(today, '%Y-%m-%d')) - SEEN_DAYS * 86400))
    kept = {u: d for u, d in seen.items() if d >= lo}
    gone = [r for r in broken if r[0] in kept]
    kept.update({u: today for u, (status, _) in results.items() if 200 <= status < 400 or status == 405})
    return [r for r in broken if r[0] not in kept], gone, kept


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--report')
    ap.add_argument('--state', help='the patrol: file that keeps the soft view_url failures from one day to the next (data/source-state.json)')
    ap.add_argument('--base-rev', help='a pull request\'s base commit: links already in its data are left to the run on main')
    ap.add_argument('--seen', help='a pull request\'s file of the links that opened on an earlier run: one that no longer opens only warns')
    ap.add_argument('--warn', action='store_true', help='main: broken links are warnings; the daily patrol opens their issue')
    args = ap.parse_args()
    links = collect()
    x_links = {u: w for u, w in links.items() if urlparse(u).netloc.lower() in NO_REQUEST_HOSTS}
    links = {u: w for u, w in links.items() if u not in x_links}
    on_base = base_links(args.base_rev) if args.base_rev else None
    if args.base_rev and on_base is None:
        print(f'::warning::cannot read {args.base_rev}: every link is asked for')
    if on_base is not None:
        n = len(links)
        links = {u: w for u, w in links.items() if u not in on_base}
        print(f'{n - len(links)} links are on {args.base_rev[:10]} already and are left to the run on main')
    allowed = allowlist()
    results = fetch_all(links)
    again = recheck_timeouts(results)
    if again:
        print(f'{len(again)} links timed out or were refused, asked again (up to {RECHECK_ROUNDS} more times, {RECHECK_WAIT} s apart)')
    views = view_only()
    soft = take_soft(results, views)
    # with a base commit the hosts known to exist are its own; on main and in the patrol every link has been through a pull request
    soft += take_not_judged(results, {urlparse(u).netloc for u in (links if on_base is None else on_base)}, allowed)
    entering = []
    if args.state:
        entering, remembered = judge_soft(soft, json.loads(Path(args.state).read_text(encoding='utf-8')) if Path(args.state).exists() else {}, time.strftime('%Y-%m-%d', time.gmtime()))
        write_state(args.state, remembered)
    for u, status, note in soft:
        kind = 'explorer page' if u in views else 'source'
        print(f'::warning::{kind} did not answer, not judged: {u} ({status or note})')
        print(f'  NOT JUDGED, {kind} (warning, never fails the run) {status or note}: {u} (in {links[u]})')
    broken, excused, limited = classify(results, links, allowed)
    broken += [(u, s, n, links[u]) for u, s, n in entering]  # failed on two days in a row: the patrol's issue lists it
    gone = []
    if args.seen:
        f = Path(args.seen)
        broken, gone, seen = went_away(broken, results, json.loads(f.read_text(encoding='utf-8')) if f.exists() else {}, time.strftime('%Y-%m-%d', time.gmtime()))
        f.write_text(json.dumps(seen, indent=1, sort_keys=True) + '\n', encoding='utf-8')
    for u, status, note, w in gone:
        print(f'::warning::went away since an earlier run, mend it today: {u} ({status or note}, in {w})')
    print(f'{len(links)} links: {len(links) - len(broken) - len(gone) - len(excused) - len(limited) - len([x for x in soft if x not in entering])} open, '
          f'{len(excused)} on allowlisted hosts did not answer, {len(limited)} rate limited and not judged '
          f'({100 * len(limited) / max(len(links), 1):.1f}%), {len(broken)} broken, {len(gone)} gone since an earlier run; '
          f'{len(x_links)} links to X not requested, {len(soft)} did not answer and are not judged')
    for url, where in limited:
        print(f'  RATE LIMITED, not judged: {url} (in {where})')
    for line in excused_lines(excused, allowed):
        print(line)
    for url, status, note, where in broken:
        print(f'  BROKEN {status or note}: {url} (in {where})')
        if args.warn:
            print(f'::warning::source link does not open, mend it today: {url} ({status or note}, in {where})')
    if args.report:
        lines = [f'{len(links)} source links checked on {time.strftime("%Y-%m-%d", time.gmtime())}; '
                 f'{len(broken)} broken, {len(limited)} rate limited (not judged). {len(x_links)} links to X are not '
                 'requested by scripts; their posts are checked through X\'s API when the X data is updated.', '']
        if soft:
            lines += ['Pages that did not answer today, so nothing is known of the link (warning; they enter the issue table below only after a second day in a row):', ''] + [f'- {u} ({s or n}, `{links[u]}`)' for u, s, n in soft] + ['']
        if limited:
            lines += ['Rate limited (429 after retries, or GitHub\'s API quota used up), not judged:', ''] + [f'- {u} (`{w}`)' for u, w in limited] + ['']
        if broken:
            lines += ['| Link | Answer | Where |', '|---|---|---|']
            lines += [f'| {u} | {s or n} | `{w}` |' for u, s, n, w in broken]
        Path(args.report).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    sys.exit(1 if broken and not args.warn else 0)


if __name__ == '__main__':
    code = 0
    try:
        main()
    except SystemExit as e:
        code = e.code if isinstance(e.code, int) else 1
        if e.code and not isinstance(e.code, int):
            print(e.code, file=sys.stderr)
    except BaseException:
        import traceback
        traceback.print_exc()
        code = 1
    sys.stdout.flush()
    sys.stderr.flush()
    os._exit(code)  # a connection that still hangs must not keep the program from ending
