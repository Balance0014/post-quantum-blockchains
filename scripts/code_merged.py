#!/usr/bin/env python3
"""Daily: did post-quantum code get MERGED into a listed chain's code repository? (patrol, 12-18)

The patrol counts commits and reads releases, but a pull request that lands post-quantum signatures behind a flag (Aptos
merged ML-DSA-44 to main 12-15..17, quantus merged SLH-DSA-SHA2-256s 12-16, the XRPL alphanet branch carries several
schemes) changes neither a release nor the commit count in a way anyone reads. For every repository a chain lists as its
code (`code.repo` and `code.also` in data/chains.json) this asks GitHub's search for pull requests merged since the last
check whose title or text names one of new_proposals.TERM_GROUPS (quantum, post-quantum, PQC, ML-DSA, Falcon, SLH-DSA,
SPHINCS, Dilithium, XMSS, LMS, hash-based, lattice, UOV, MAYO, SHRINCS ...). A pull request whose address the data already
has (new_proposals.known) or that an earlier run already listed (kept in data/content-state.json) is left out. The rest goes
into the patrol's one issue for a person, who reads it and adds a dated milestone under the inclusion habit, or ignores it.
Nothing on the site changes; a merged pull request is not a stage by itself (docs/stages.md).

Three searches per repository and one every 2.2 seconds (GitHub allows 30 a minute), so about 106 repositories would take
twelve minutes. A run therefore searches at most --max-searches (default 150, about 50 repositories, five and a half
minutes) of them, the ones checked longest ago first, and each repository's window starts one day before its last check
(at most 14 days back), so nothing falls between two runs. The report says how many repositories waited for the next day.

    python3 scripts/code_merged.py                         # print what is new
    python3 scripts/code_merged.py --write --report c.md   # also save the state and write the issue text

A search that fails (rate limit, 422 for a repository that moved, a timeout, an incomplete result) is named on stderr and in
the report, the repository is tried again next run, and the exit status is 2. Exit status: 0 nothing new, 1 something new,
2 a lookup failed.
"""
import argparse
import json
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import new_proposals
import patrol

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / 'data' / 'content-state.json'
DAYS = 3  # window of a repository never checked
MAX_DAYS = 14  # widest catch-up window
MAX_SEARCHES = 150
KEEP_DAYS = 30  # how long a listed pull request is remembered


def merged_search(repo, since):
    return new_proposals.search(repo, since, field='merged', extra='is:pr is:merged')


def repo_chains(chains):
    """{repo: [chain names]} for code.repo and code.also of every chain, in the way the data writes the repository."""
    out = {}
    for c in chains:
        code = c.get('code') or {}
        if code.get('host'):  # hosted outside GitHub: GitHub's search answers 422 for it
            continue
        for r in [code.get('repo')] + list(code.get('also') or []):
            if r and c['name'] not in out.setdefault(r, []):
                out[r].append(c['name'])
    return out


def plan(repos, checked, today, max_searches, only=None):
    """([(repo, since)] to search now, number left for the next run). Oldest check first; never checked first of all."""
    order = sorted((r for r in repos if not only or r.lower() in only), key=lambda r: (checked.get(r.lower(), ''), r.lower()))
    n = max(1, max_searches // len(new_proposals.TERM_GROUPS))
    todo = []
    for r in order[:n]:
        last = checked.get(r.lower())
        if last:
            since = max(datetime.strptime(last, '%Y-%m-%d') - timedelta(days=1), today - timedelta(days=MAX_DAYS))
            since = min(since, today - timedelta(days=DAYS))
        else:
            since = today - timedelta(days=DAYS)
        todo.append((r, since.strftime('%Y-%m-%d')))
    return todo, max(0, len(order) - n)


def find_merged(todo, known_set, seen, search_fn=merged_search, sleep=time.sleep):
    """([(repo, item, terms)], [searched repos], [(repo, error)]): merged pull requests not known and not listed before."""
    found, searched, failed = [], [], []
    for i, (repo, since) in enumerate(todo):
        if i:
            sleep(new_proposals.PAUSE)
        try:
            items = search_fn(repo, since)
        except Exception as e:  # keep going: one failed lookup must not hide the others, and it is reported
            failed.append((repo, str(e)[:120]))
            continue
        searched.append(repo)
        for it in items:
            if (repo.lower(), it['number']) in known_set or it['html_url'] in seen or not it.get('pull_request'):
                continue
            found.append((repo, it, new_proposals.names(f"{it.get('title') or ''}\n{it.get('body') or ''}") or ['(matched by search)']))
    return found, searched, failed


def report_text(found, failed, owners, searched, waiting):
    lines = []
    if found:
        lines += ['## Post-quantum code merged in listed chains\' code repositories', '',
                  'Merged since the last check and not in data/chains.json. Read each: if it lands a signature scheme (even behind a '
                  'flag, on a branch or in a test network), add a dated milestone with the pull request as its source under the '
                  'inclusion habit, or ignore it. A merge is not a stage by itself: docs/stages.md decides.', '',
                  '| Chain | Repository | Pull request | Title | Merged | Names |', '|---|---|---|---|---|---|']
        for repo, it, hits in found:
            title = (it.get('title') or '').replace('|', '/')
            merged = ((it.get('pull_request') or {}).get('merged_at') or it.get('closed_at') or '')[:10]
            lines.append(f"| {', '.join(owners.get(repo, []))} | {repo} | [#{it['number']}]({it['html_url']}) | {title} | {merged} "
                         f"| {', '.join(hits)} |")
    if waiting and (found or failed):
        lines += ['', f'{len(searched)} code repositories were searched today; {waiting} more wait for the next runs (the oldest check goes '
                  'first, and each window reaches back to the last check), because GitHub allows 30 searches a minute.']
    if failed:
        lines += ['', 'Searches that failed this run, so these code repositories were NOT checked (tried again next run): '
                  + ', '.join(f'{repo} ({err})' for repo, err in failed)]
    return '\n'.join(lines).strip('\n') + '\n'


def main(argv=None, today=None, search_fn=merged_search, sleep=time.sleep):
    ap = argparse.ArgumentParser()
    ap.add_argument('--write', action='store_true', help='save the check dates and the listed pull requests to data/content-state.json')
    ap.add_argument('--report', help='write the issue text (Markdown) here when something is new or a lookup failed')
    ap.add_argument('--max-searches', type=int, default=MAX_SEARCHES)
    ap.add_argument('--only', help='comma-separated repositories to search (a trial run)')
    ap.add_argument('--data', default=str(ROOT / 'data/chains.json'))
    ap.add_argument('--reviewed', default=str(new_proposals.REVIEWED))
    ap.add_argument('--state', default=str(STATE))
    args = ap.parse_args(argv)
    patrol.TOKEN = patrol.gh_token()
    now = today or datetime.now(timezone.utc).replace(tzinfo=None)
    day = now.strftime('%Y-%m-%d')
    chains = json.loads(Path(args.data).read_text(encoding='utf-8'))['chains']
    rv = Path(args.reviewed)
    reviewed = json.loads(rv.read_text(encoding='utf-8')).get('reviewed', {}) if rv.exists() else {}
    path = Path(args.state)
    doc = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    code = doc.get('code') or {}
    checked, seen = dict(code.get('checked') or {}), dict(code.get('seen') or {})
    owners = repo_chains(chains)
    only = {r.strip().lower() for r in args.only.split(',')} if args.only else None
    todo, waiting = plan(list(owners), checked, now, args.max_searches, only)
    found, searched, failed = find_merged(todo, new_proposals.known(chains, reviewed), seen, search_fn, sleep)
    print(f'{len(owners)} code repositories listed, {len(searched)} searched today, {waiting} waiting for the next runs, '
          f'{len(found)} new merged pull requests, {len(failed)} searches failed')
    for repo, it, hits in found:
        print(f"NEW {repo}#{it['number']} {((it.get('pull_request') or {}).get('merged_at') or '')[:10]} {it['title']} [{', '.join(hits)}]")
    for repo, err in failed:
        print(f'search failed: {repo}: {err}', file=sys.stderr)
    if args.write:
        for r in searched:
            checked[r.lower()] = day
        for _, it, _ in found:
            seen[it['html_url']] = day
        cutoff = (now - timedelta(days=KEEP_DAYS)).strftime('%Y-%m-%d')
        doc['code'] = {'checked': checked, 'seen': {u: d for u, d in seen.items() if d >= cutoff}}
        path.write_text(json.dumps(doc, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8')
    if args.report and (found or failed):
        Path(args.report).write_text(report_text(found, failed, owners, searched, waiting), encoding='utf-8')
    return 2 if failed else 1 if found else 0


if __name__ == '__main__':
    sys.exit(main())
