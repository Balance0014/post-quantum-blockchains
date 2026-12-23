#!/usr/bin/env python3
"""Daily: did post-quantum code get MERGED into a listed chain's code repository, and does the chain's page still say there is
none? (patrol, 12-18; rewritten 12-22)

The patrol counts commits and reads releases, but a pull request that lands post-quantum signatures behind a flag (Aptos
merged ML-DSA-44 to main 12-15..17, quantus merged SLH-DSA-SHA2-256s 12-16) changes neither a release nor the commit count in
a way anyone reads. This reads the pull requests touched since the last check in every repository a chain lists as its code
(`code.repo` and `code.also` in data/chains.json), on GitHub, GitLab and Gitea (scripts/pr_list.py), and writes two things:

- --report: the merged ones whose title names post-quantum work, for the patrol's one daily issue. A pull request whose address
  the data already has (new_proposals.known), or that an earlier run listed (data/content-state.json), is left out: this list
  names each once.
- --claims: the pages that say "no code", "only a demo" or "not merged" while their repository merged or opened such code
  (scripts/code_claims.py). This goes into an issue of its own and is made again every day until the page is corrected.

Until 0.7.30 this asked GitHub's search, about 50 repositories a day; in the patrol's runs that search returned nothing for any
repository and reported no error (see scripts/pr_list.py), so nothing was ever listed. The listing has no such limit: every
repository is read every day, and a window starts one day before the repository's last check (at most 14 days back).

    python3 scripts/code_merged.py                                          # print what is new and what contradicts a page
    python3 scripts/code_merged.py --write --report c.md --claims d.md      # also save the state and write the issue texts

A repository that cannot be read is named on stderr and in the report, it is tried again next run, and the exit status is 2.
Exit status: 0 nothing new and no contradiction, 1 something, 2 a repository was not read, 3 the check broke off. The --claims file is
written last, also when it is empty: without it the check did not finish, and the patrol says so in its issue and ends red. Nothing on the site changes; a merged
pull request is not a stage by itself (docs/stages.md).
"""
import argparse
import json
import sys
import traceback
from datetime import datetime, timedelta, timezone
from pathlib import Path

import code_claims
import new_proposals
import patrol
import pr_list

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / 'data' / 'content-state.json'
DAYS = 3  # window of a repository never checked, and the least any window covers
MAX_DAYS = 14  # widest catch-up window
KEEP_DAYS = 30  # how long a listed pull request is remembered


def repo_chains(chains):
    """{(host or None, repo): [chain names]}: where each chain's code is developed, in the way the data writes the repository."""
    out = {}
    for c in chains:
        for place in code_claims.places(c):
            if c['name'] not in out.setdefault(place, []):
                out[place].append(c['name'])
    return out


def key(place):
    """The name of a repository in the state file and in reports: owner/name, with the host in front when it is not GitHub."""
    host, repo = place
    return f'{host}/{repo}' if host else repo


def plan(places, checked, today, only=None):
    """[(place, since)], the oldest check first (never checked first of all), so an interrupted run leaves the freshest for last."""
    order = sorted((p for p in places if not only or key(p).lower() in only), key=lambda p: (checked.get(key(p).lower(), ''), key(p).lower()))
    todo = []
    for p in order:
        since = today - timedelta(days=DAYS)
        last = checked.get(key(p).lower())
        if last:
            since = min(since, max(datetime.strptime(last, '%Y-%m-%d') - timedelta(days=1), today - timedelta(days=MAX_DAYS)))
        todo.append((p, since.strftime('%Y-%m-%d')))
    return todo


def read(todo, list_fn=None):
    """({place: [pull requests touched in its window]}, [(place, error)])."""
    got, failed = {}, []
    for place, since in todo:
        try:
            got[place] = (list_fn or (lambda p, d: pr_list.listing(p[1], d, p[0])))(place, since)
        except Exception as e:  # keep going: one failed lookup must not hide the others, and it is reported
            failed.append((place, str(e)[:120]))
    return got, failed


def find_merged(got, todo, known_set, seen):
    """[(place, item, terms)]: pull requests merged in the window, their title about signatures, not known and not listed before."""
    found, since = [], dict(todo)
    for place, items in got.items():
        for it in items:
            merged = ((it.get('pull_request') or {}).get('merged_at') or '')[:10]
            if merged < since[place] or not code_claims.is_signature_work(it['title']):
                continue
            if (place[1].lower(), it['number']) in known_set or it['html_url'] in seen:
                continue
            found.append((place, it, new_proposals.names(it['title']) or ['post-quantum']))
    return found


def report_text(found, failed, owners):
    lines = []
    if found:
        lines += ['## Post-quantum code merged in listed chains\' code repositories', '',
                  'Merged since the last check, not in data/chains.json, named once. Read each: if it lands a signature scheme (even behind a '
                  'flag, on a branch or in a test network), add a dated milestone with the pull request as its source under the '
                  'inclusion habit, or ignore it. A merge is not a stage by itself: docs/stages.md decides.', '',
                  '| Chain | Repository | Pull request | Merged | Names |', '|---|---|---|---|---|']
        for place, it, hits in found:
            title = it['title'].replace('|', '/')
            lines.append(f"| {', '.join(owners.get(place, []))} | {key(place)} | [#{it['number']} {title}]({it['html_url']}) "
                         f"| {it['pull_request']['merged_at'][:10]} | {', '.join(hits)} |")
    if failed:
        lines += ['', 'Code repositories that could not be read this run, so they were NOT checked (tried again next run): '
                  + ', '.join(f'{key(p)} ({err})' for p, err in failed)]
    return '\n'.join(lines).strip('\n') + '\n'


def main(argv=None, today=None, list_fn=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--write', action='store_true', help='save the check dates, the listed pull requests and the standing contradictions to data/content-state.json')
    ap.add_argument('--report', help='write the text for the daily issue (Markdown) here when something is new or a repository was not read')
    ap.add_argument('--claims', help='write the text of the contradiction issue (Markdown) here; empty when no page is contradicted')
    ap.add_argument('--only', help='comma-separated repositories to read (a trial run)')
    ap.add_argument('--days', type=int, help='read this many days back in every repository, whatever the last check was (a trial run)')
    ap.add_argument('--data', default=str(ROOT / 'data/chains.json'))
    ap.add_argument('--holders', default=str(ROOT / 'data/holders.json'))
    ap.add_argument('--reviewed', default=str(new_proposals.REVIEWED))
    ap.add_argument('--state', default=str(STATE))
    args = ap.parse_args(argv)
    patrol.TOKEN = patrol.gh_token()
    now = today or datetime.now(timezone.utc).replace(tzinfo=None)
    day = now.strftime('%Y-%m-%d')
    chains = json.loads(Path(args.data).read_text(encoding='utf-8'))['chains']
    hp, rv, path = Path(args.holders), Path(args.reviewed), Path(args.state)
    holders = json.loads(hp.read_text(encoding='utf-8')) if hp.exists() else {}
    reviewed = json.loads(rv.read_text(encoding='utf-8')).get('reviewed', {}) if rv.exists() else {}
    doc = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    code = doc.get('code') or {}
    checked, seen = dict(code.get('checked') or {}), dict(code.get('seen') or {})
    owners = repo_chains(chains)
    only = {r.strip().lower() for r in args.only.split(',')} if args.only else None
    todo = plan(list(owners), checked, now, only)
    if args.days:
        todo = [(p, (now - timedelta(days=args.days)).strftime('%Y-%m-%d')) for p, _ in todo]
    if not list_fn:
        pr_list.prefetch([p[1] for p, _ in todo if not p[0]])
    got, failed = read(todo, list_fn)
    if len(got) >= 20 and not any(got.values()):  # 12-22: the search this replaced returned nothing for days and said so nowhere
        failed.append(((None, 'every repository'), f'{len(got)} repositories answered and none showed a pull request: the listing is not working'))
        got = {}
    found = find_merged(got, todo, new_proposals.known(chains, reviewed), seen)
    standing = code_claims.check(chains, holders, got, reviewed, code.get('claims'), day)
    print(f'{len(owners)} code repositories listed, {len(got)} read ({sum(map(len, got.values()))} pull requests touched), {len(found)} new merged '
          f'post-quantum pull requests, {len(standing)} pull requests contradict {len({e["chain"] for e in standing.values()})} pages, {len(failed)} repositories not read')
    for place, it, hits in found:
        print(f"NEW {key(place)}#{it['number']} {it['pull_request']['merged_at'][:10]} {it['title']} [{', '.join(hits)}]")
    for u, e in standing.items():
        print(f"CONTRADICTS {e['chain']}: {u} {e['why']}: {e['pr']['title']}")
    for place, err in failed:
        print(f'not read: {key(place)}: {err}', file=sys.stderr)
    if args.write:
        for p in got:
            checked[key(p).lower()] = day
        for _, it, _ in found:
            seen[it['html_url']] = day
        cutoff = (now - timedelta(days=KEEP_DAYS)).strftime('%Y-%m-%d')
        doc['code'] = {'checked': checked, 'seen': {u: d for u, d in seen.items() if d >= cutoff}, 'claims': standing}
        path.write_text(json.dumps(doc, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8')
    if args.report and (found or failed):
        Path(args.report).write_text(report_text(found, failed, owners), encoding='utf-8')
    if args.claims:
        Path(args.claims).write_text(code_claims.report_text(standing, chains, holders) if standing else '', encoding='utf-8')
    return 2 if failed else 1 if found or standing else 0


def run(argv=None, **kw):
    """main(), where an unexpected error is exit 3: Python's own exit status for one is 1, which here means "something new"."""
    try:
        return main(argv, **kw)
    except Exception:
        traceback.print_exc()
        return 3


if __name__ == '__main__':
    sys.exit(run())
