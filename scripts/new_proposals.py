#!/usr/bin/env python3
"""Daily: did a listed chain's official proposal repository get a new pull request about post-quantum signatures that our
data does not have yet? (patrol, 12-16)

For each repository in PROPOSAL_REPOS (the proposal repositories of listed chains: BIPs, EIPs, CIPs, HIPs and so on) this
asks GitHub's search for pull requests opened in the last 3 days whose title or text names quantum, ML-DSA, Falcon,
SLH-DSA, SPHINCS or Dilithium. A pull request whose address is already in data/chains.json (a milestone source, an extra
source, a closed item) or in data/proposals-reviewed.json (looked at, with the reason it is not added) is left out. The rest
goes into the patrol's one issue for a person, who adds a dated milestone to data/chains.json under the inclusion habit
(an open or merged proposal from the official process is a row; a closed one goes in closed_unmerged) or records the reason
in data/proposals-reviewed.json. Nothing on the site changes here.

GitHub allows 30 search requests a minute with a token: one request per repository, at most one every 2.2 seconds. A lookup
that fails (rate limit, 422 for a repository that moved, a timeout, an incomplete result) is named on stderr and in the
report, and the exit status is 2: the patrol must not read "nothing found" from a search that did not run.

    python3 scripts/new_proposals.py                       # print what is new
    python3 scripts/new_proposals.py --report new.md       # also write the issue text

Exit status: 0 nothing new, 1 something new (listed in the report), 2 a lookup failed (the report names it).
"""
import argparse
import json
import re
import sys
import time
import urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path

import patrol

ROOT = Path(__file__).resolve().parents[1]
REVIEWED = ROOT / 'data' / 'proposals-reviewed.json'
DAYS = 3
PAUSE = 2.2  # seconds between two search requests: under 30 a minute
TERMS = ('quantum', 'ML-DSA', 'Falcon', 'SLH-DSA', 'SPHINCS', 'Dilithium')  # five OR operators: GitHub's limit per query
# the official proposal repositories of listed chains (each checked to exist on 2026-12-16)
PROPOSAL_REPOS = (
    'bitcoin/bips', 'ethereum/EIPs', 'ethereum/ERCs', 'ethereum/RIPs', 'bnb-chain/BEPs', 'cardano-foundation/CIPs',
    'ethereumclassic/ECIPs', 'hiero-ledger/hiero-improvement-proposals', 'kaspanet/kips', 'polkadot-fellows/RFCs',
    'solana-foundation/solana-improvement-documents', 'stacksgov/sips', 'tronprotocol/tips', 'monero-project/research-lab',
    'zcash/zips', 'near/NEPs', 'aptos-foundation/AIPs', 'sui-foundation/sips', 'litecoin-project/lips',
    'stellar/stellar-protocol', 'XRPLF/XRPL-Standards', 'dashpay/dips', 'decred/dcps',
)
ADDRESS = re.compile(r'https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/(?:pull|issues)/(\d+)')
REPO_OF = re.compile(r'https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/')
MATCH = re.compile(r'quantum|ML[-_ ]?DSA|Falcon|SLH[-_ ]?DSA|SPHINCS|Dilithium', re.I)


def query(repo, since):
    terms = ' OR '.join(f'"{t}"' if '-' in t else t for t in TERMS)
    return f'repo:{repo} is:pr created:>={since} in:title,body ({terms})'


def known(chains, reviewed):
    """{(repo lower, number)} of every pull request or issue the data already has: an address anywhere in a chain's data,
    "#12904" written in the text of a milestone whose source is in the same repository (eips.ethereum.org is ethereum/EIPs),
    and the addresses in the reviewed list."""
    out = set()
    for c in chains:
        out |= {(r.lower(), int(n)) for r, n in ADDRESS.findall(json.dumps(c, ensure_ascii=False))}
        for m in c.get('milestones') or []:
            urls = [m.get('source_url') or ''] + [x if isinstance(x, str) else (x.get('url') or '') for x in m.get('extra_sources') or []]
            repos = {a.group(1).lower() for a in map(REPO_OF.match, urls) if a}
            if any(u.startswith('https://eips.ethereum.org/') for u in urls):
                repos.add('ethereum/eips')
            text = f"{m.get('name') or ''} {m.get('zh') or ''}"
            for n in re.findall(r'#(\d+)', text):
                out |= {(r, int(n)) for r in repos}
    for u in reviewed:
        a = ADDRESS.match(u)
        if a:
            out.add((a.group(1).lower(), int(a.group(2))))
    return out


def search(repo, since):
    """The items the search returns for one repository; raises when the search did not complete."""
    items = []
    for page in (1, 2, 3):
        q = urllib.parse.quote(query(repo, since), safe='')
        res, _ = patrol.gh(f'search/issues?q={q}&per_page=100&page={page}&sort=created&order=desc')
        if res.get('incomplete_results'):
            raise RuntimeError('GitHub says the search result is incomplete')
        got = res.get('items') or []
        items += got
        if len(items) >= res.get('total_count', 0) or len(got) < 100:
            return items
        time.sleep(PAUSE)
    raise RuntimeError('more than 300 matches: the search is too wide')


def names(text):
    """The listed terms a text names, in the way they are written there."""
    return sorted({m.group(0) for m in MATCH.finditer(text)}, key=str.lower)


def find_new(repos, since, known_set, search_fn=search, sleep=time.sleep):
    """([(repo, item, terms named)], [(repo, error)]): pull requests not in known_set, and the repositories that failed."""
    found, failed = [], []
    for i, repo in enumerate(repos):
        if i:
            sleep(PAUSE)
        try:
            items = search_fn(repo, since)
        except Exception as e:  # keep going: one failed lookup must not hide the others, and it is reported
            failed.append((repo, str(e)[:120]))
            continue
        for it in items:
            if (repo.lower(), it['number']) in known_set or not it.get('pull_request'):
                continue
            found.append((repo, it, names(f"{it.get('title') or ''}\n{it.get('body') or ''}") or ['(matched by search)']))
    return found, failed


def report_text(found, failed, since):
    lines = []
    if found:
        lines += [f'## New post-quantum pull requests in official proposal repositories (opened since {since})', '',
                  'Not in data/chains.json. Read each, then add a dated milestone (or a closed_unmerged item) under the inclusion habit, '
                  'or write the reason it is not added in data/proposals-reviewed.json. A listed proposal is not a stage by itself: '
                  'docs/stages.md decides.', '',
                  '| Repository | Pull request | Title | Opened | Author | Names |', '|---|---|---|---|---|---|']
        for repo, it, hits in found:
            title = (it.get('title') or '').replace('|', '/')
            lines.append(f"| {repo} | [#{it['number']}]({it['html_url']}) | {title} | {(it.get('created_at') or '')[:10]} "
                         f"| {(it.get('user') or {}).get('login', '')} | {', '.join(hits)} |")
    if failed:
        lines += ['', 'Searches that failed this run, so these repositories were NOT checked: '
                  + ', '.join(f'{repo} ({err})' for repo, err in failed)]
    return '\n'.join(lines).strip('\n') + '\n'


def main(argv=None, today=None, search_fn=search, sleep=time.sleep):
    ap = argparse.ArgumentParser()
    ap.add_argument('--report', help='write the issue text (Markdown) here when something is new or a lookup failed')
    ap.add_argument('--days', type=int, default=DAYS)
    ap.add_argument('--data', default=str(ROOT / 'data/chains.json'))
    ap.add_argument('--reviewed', default=str(REVIEWED))
    args = ap.parse_args(argv)
    patrol.TOKEN = patrol.gh_token()
    since = ((today or datetime.now(timezone.utc)) - timedelta(days=args.days)).strftime('%Y-%m-%d')
    rv = Path(args.reviewed)
    reviewed = json.loads(rv.read_text(encoding='utf-8')).get('reviewed', {}) if rv.exists() else {}
    known_set = known(json.loads(Path(args.data).read_text(encoding='utf-8'))['chains'], reviewed)
    found, failed = find_new(PROPOSAL_REPOS, since, known_set, search_fn, sleep)
    print(f'{len(PROPOSAL_REPOS)} repositories searched since {since}, {len(found)} new pull requests, {len(failed)} searches failed')
    for repo, it, hits in found:
        print(f"NEW {repo}#{it['number']} {it['created_at'][:10]} {it['title']} [{', '.join(hits)}]")
    for repo, err in failed:
        print(f'search failed: {repo}: {err}', file=sys.stderr)
    if args.report and (found or failed):
        Path(args.report).write_text(report_text(found, failed, since), encoding='utf-8')
    return 2 if failed else 1 if found else 0


if __name__ == '__main__':
    sys.exit(main())
