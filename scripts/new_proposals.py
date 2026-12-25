#!/usr/bin/env python3
"""Daily: did a listed chain's official proposal repository get a new pull request about post-quantum signatures that our
data does not have yet? (patrol, 12-16)

For each repository in PROPOSAL_REPOS (the proposal repositories of listed chains: BIPs, EIPs, CIPs, HIPs and so on) this
reads the pull requests opened in the last 3 days (scripts/pr_list.py) and keeps those whose title or text names one of the
terms in MATCH (quantum, post-quantum, PQC, ML-DSA, Falcon, SLH-DSA, SPHINCS, Dilithium, XMSS, LMS, hash-based, lattice, UOV,
MAYO, SHRINCS). The scopes are the official proposal repositories and, since 12-18, ECOSYSTEM_ORGS: whole organizations
(leanEthereum and others) where such work lands outside the proposal repositories; there only the title is read. A pull request whose address is already in data/chains.json (a milestone source, an extra
source, a closed item) or in data/proposals-reviewed.json (looked at, with the reason it is not added) is left out. The rest
goes into the patrol's one issue for a person, who adds a dated milestone to data/chains.json under the inclusion habit
(an open or merged proposal from the official process is a row; a closed one goes in closed_unmerged) or records the reason
in data/proposals-reviewed.json. Nothing on the site changes here.

Since 12-24 it also reports proposals MERGED in the last 3 days (official repositories only) that the data does not have, and
asks again about one that was reviewed while it was open: SIMD-0772, two ZIPs and EIP-8530 were each opened weeks before they
were merged, so a list of newly opened ones never named the day they became an official draft. A merged change to a proposal we
describe is reported too: leanXMSS went from w=8 to w=4 that way and the page kept the old figure.

Until 0.7.30 it asked GitHub's search, which returned nothing in every patrol run and reported no error (scripts/pr_list.py
says how that was seen). search() below is still there for a person's machine, where it works and reaches back years. A lookup
that fails (rate limit, a repository that moved, a timeout) is named on stderr and in the report, and the exit status is 2: the
patrol must not read "nothing found" from a repository it did not read.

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
import pr_list

ROOT = Path(__file__).resolve().parents[1]
REVIEWED = ROOT / 'data' / 'proposals-reviewed.json'
DAYS = 3
PAUSE = 2.2  # seconds between two search requests: under 30 a minute
TERM_GROUPS = (  # five OR operators at most per query: GitHub's limit
    ('quantum', 'post-quantum', 'PQC', 'ML-DSA', 'Falcon', 'SLH-DSA'),
    ('SPHINCS', 'Dilithium', 'XMSS', 'LMS', '"hash-based"', 'lattice'),
    ('UOV', 'MAYO', 'SHRINCS', 'SQIsign', 'ML-KEM', 'Kyber'),
)
TERMS = tuple(t for g in TERM_GROUPS for t in g)
# the official proposal repositories of listed chains (each checked to exist on 2026-12-16)
PROPOSAL_REPOS = (
    'bitcoin/bips', 'ethereum/EIPs', 'ethereum/ERCs', 'ethereum/RIPs', 'bnb-chain/BEPs', 'cardano-foundation/CIPs',
    'ethereumclassic/ECIPs', 'hiero-ledger/hiero-improvement-proposals', 'kaspanet/kips', 'polkadot-fellows/RFCs',
    'solana-foundation/solana-improvement-documents', 'stacksgov/sips', 'tronprotocol/tips', 'monero-project/research-lab',
    'zcash/zips', 'near/NEPs', 'aptos-foundation/AIPs', 'sui-foundation/sips', 'litecoin-project/lips',
    'stellar/stellar-protocol', 'XRPLF/XRPL-Standards', 'dashpay/dips', 'decred/dcps',
    # added 2026-12-22. Official because the organization is the one that holds the chain's node repository:
    'dogecoin/dips', 'nervosnetwork/rfcs', 'celestiaorg/CIPs', 'kaiachain/kips', 'Conflux-Chain/CIPs', 'sei-protocol/sips',
    # added 2026-12-24: the organization that holds BSV's node (teranode); its proposals were never read before
    'bsv-blockchain/BRCs',
    # GitHub has verified that the organization holds the project's domain (avax.com, ton.org, polygon.technology,
    # filecoin.io, vechain.org, iota.org, theqrl.org, akash.network, monad.xyz):
    'avalanche-foundation/ACPs', 'ton-blockchain/TEPs', '0xPolygon/Polygon-Improvement-Proposals', 'filecoin-project/FIPs',
    'vechain/VIPs', 'iotaledger/IIPs', 'theQRL/qips', 'akash-network/AEP', 'monad-xyz/MIPs',
    # the project's own pages or the repository say so:
    'starknet-foundation/SNIPs',  # docs.starknet.io/learn/protocol/accounts links it (as starknet-io/SNIPs)
    'algorandfoundation/ARCs',  # its README: "the official repository for Algorand Request for Comments"
    'canton-foundation/cips',  # linked from canton.foundation and sync.global
    'AztecProtocol/governance',  # aztec.network links the organization; its README: the canonical repository for AZIPs
)
# official wallet repositories of listed chains: wallet support lands here and in no proposal repository (added 2026-12-22)
WALLET_REPOS = (
    'theQRL/qrl-wallet',  # same verified organization as the node
    'monero-project/monero-gui',  # same organization as the node
    # added 2026-12-25: what the reading of ten large chains found missing had landed in these
    'solana-foundation/solana-web3.js',  # Solana's own JavaScript library; signs with ML-DSA-44 in an experimental release
    'tron-nile-testnet/nile-testnet',  # the node of TRON's Nile testnet, where the post-quantum code is developed
    'starknet-innovation/bramble',  # bramble.fi says "Built by the Starknet Foundation."; Starknet's account calls it third-party
)
# whole organizations searched for new pull requests (checked to exist on 2026-12-18): the ecosystem repositories where
# post-quantum work lands outside the proposal repositories (leanEthereum: leanSPHINCS, leanXMSS validator keys)
ECOSYSTEM_ORGS = ('leanEthereum', 'ethereum', 'bnb-chain', 'aptos-labs', 'MystenLabs', 'near', 'XRPLF', 'anza-xyz',
                  'cardano-foundation', 'Quantus-Network', 'hiero-ledger', 'polkadot-fellows')
# an organization is searched in the pull request TITLE only (its bodies name these terms in every performance or docs change), and
# repositories that only write about post-quantum work (websites, trackers, analysis bots) are left out of it
ORG_NOISE = ('ethereum/pq-chain-analysis', 'ethereum/pq-website', 'ethereum/ethereum-org-website', 'bnb-chain/pqc-tracker',
             'bnb-chain/bnb-chain.github.io', 'bnb-chain/bsc-genesis-contract')
SCOPES = PROPOSAL_REPOS + WALLET_REPOS + tuple(f'org:{o}' for o in ECOSYSTEM_ORGS)
ADDRESS = re.compile(r'https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/(?:pull|issues)/(\d+)')
REPO_OF = re.compile(r'https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/')
MATCH = re.compile(r'post-quantum|quantum|PQC|ML[-_ ]?DSA(?:[-_ ]?(?:44|65|87))?|ML[-_ ]?KEM|Falcon(?:[-_ ]?(?:512|1024))?|SLH[-_ ]?DSA(?:[-_ ](?:SHA2|SHAKE)[-_ ]\d+[sf])?|SPHINCS|Dilithium|Kyber|XMSS(?:\^?MT)?|\bLMS\b|hash-based|lattice|\bUOV\b|\bMAYO\b|SHRINCS|SQIsign', re.I)


def scope_term(scope):
    """repo:owner/name, or org:name for a scope written "org:name"."""
    return scope if scope.startswith('org:') else f'repo:{scope}'


def query(repo, since, group=0, field='created', extra='is:pr'):
    """One search query: the scope, the date, and the OR of one term group (terms with a dash are quoted)."""
    terms = ' OR '.join(t if t.startswith('"') else f'"{t}"' if '-' in t else t for t in TERM_GROUPS[group])
    where = 'in:title' if repo.startswith('org:') else 'in:title,body'
    return f'{scope_term(repo)} {extra} {field}:>={since} {where} ({terms})'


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


def search(repo, since, field='created', extra='is:pr', sleep=time.sleep):
    """The items the search returns for one scope (every term group, duplicates removed); raises when the search did not
    complete. field and extra turn it into a search for merged pull requests (field 'merged', extra 'is:pr is:merged')."""
    items, seen = [], set()
    for group in range(len(TERM_GROUPS)):
        got_all = []
        for page in (1, 2, 3):
            if page > 1 or group:
                sleep(PAUSE)
            q = urllib.parse.quote(query(repo, since, group, field, extra), safe='')
            res, _ = patrol.gh(f'search/issues?q={q}&per_page=100&page={page}&sort=created&order=desc')
            if res.get('incomplete_results'):
                raise RuntimeError('GitHub says the search result is incomplete')
            got = res.get('items') or []
            got_all += got
            if len(got_all) >= res.get('total_count', 0) or len(got) < 100:
                break
        else:
            raise RuntimeError('more than 300 matches: the search is too wide')
        for it in got_all:
            if it['html_url'] not in seen:
                seen.add(it['html_url'])
                items.append(it)
    return items


def listed(scope, since):
    """The pull requests of one scope opened on or after `since` whose title (or, in a proposal repository, title or text) names
    a term. Raises when a repository could not be read."""
    org = scope.startswith('org:')
    out = []
    repos = pr_list.org_repos(scope[4:], since) if org else [scope]
    if org:
        pr_list.prefetch(repos, 'created')
    for repo in repos:
        for it in pr_list.listing(repo, since, by='created'):
            if it['created_at'][:10] >= since and MATCH.search(it['title'] if org else f"{it['title']}\n{it['body']}"):
                out.append(it)
    return out


def repo_of(scope, it):
    """The repository an item belongs to: the scope itself, or for an organization the one in the item's address."""
    if not scope.startswith('org:'):
        return scope
    m = REPO_OF.match(it.get('html_url') or '')
    return m.group(1) if m else scope[4:]


def names(text):
    """The listed terms a text names, one per spelling family (ML-DSA-44, ml_dsa_44 and MlDsa44 are one), the hyphenated
    spelling when the text has it."""
    best = {}
    for m in MATCH.finditer(text):
        t = m.group(0)
        k = re.sub(r'[-_ ]', '', t).lower()
        if k not in best or ('-' in t and '-' not in best[k]):
            best[k] = t
    return sorted(best.values(), key=str.lower)


def find_new(repos, since, known_set, search_fn=listed, sleep=lambda s: None):
    """([(repo, item, terms named)], [(repo, error)]): pull requests not in known_set, and the repositories that failed."""
    found, failed, done = [], [], set()
    for i, repo in enumerate(repos):
        if i:
            sleep(PAUSE)
        try:
            items = search_fn(repo, since)
        except Exception as e:  # keep going: one failed lookup must not hide the others, and it is reported
            failed.append((repo, str(e)[:120]))
            continue
        for it in items:
            r = repo_of(repo, it)
            if repo.startswith('org:') and r.lower() in {x.lower() for x in ORG_NOISE}:
                continue
            if (r.lower(), it['number']) in known_set or not it.get('pull_request') or (r, it['number']) in done:
                continue
            done.add((r, it['number']))
            found.append((r, it, names(f"{it.get('title') or ''}\n{it.get('body') or ''}") or ['(matched by search)']))
    return found, failed


def find_merged(repos, since, chains_known, reviewed, listing=None):
    """([(repo, item, terms named)], [(repo, error)]): pull requests merged on or after `since` in the official repositories that name
    a term and are neither in the data nor reviewed on or after the day they were merged."""
    listing = listing or (lambda repo: pr_list.listing(repo, since))
    judged = {}
    for u, why in reviewed.items():
        a = ADDRESS.match(u)
        if a:
            judged[(a.group(1).lower(), int(a.group(2)))] = str(why)[:10]
    found, failed = [], []
    for repo in repos:
        try:
            items = listing(repo)
        except Exception as e:
            failed.append((repo, str(e)[:120]))
            continue
        for it in items:
            day, key = ((it.get('pull_request') or {}).get('merged_at') or '')[:10], (repo.lower(), it['number'])
            text = f"{it.get('title') or ''}\n{it.get('body') or ''}"
            if day >= since and MATCH.search(text) and key not in chains_known and judged.get(key, '') < day:
                found.append((repo, it, names(text)))
    return found, failed


def report_text(found, failed, since, merged=()):
    lines = []
    if merged:
        lines += [f'## Post-quantum proposals merged since {since} that the data does not have', '',
                  'Merged into the official repository: read each, add a milestone dated the day of the merge (or change what the page says '
                  'about the proposal it updates), or write the reason in data/proposals-reviewed.json.', '',
                  '| Repository | Pull request | Title | Merged | Author | Names |', '|---|---|---|---|---|---|']
        for repo, it, hits in merged:
            title = (it.get('title') or '').replace('|', '/')
            lines.append(f"| {repo} | [#{it['number']}]({it['html_url']}) | {title} | {it['pull_request']['merged_at'][:10]} "
                         f"| {(it.get('user') or {}).get('login', '')} | {', '.join(hits)} |")
        lines.append('')
    if found:
        lines += [f'## New post-quantum pull requests in official proposal repositories and ecosystem organizations (opened since {since})', '',
                  'Not in data/chains.json. Read each, then add a dated milestone (or a closed_unmerged item) under the inclusion habit, '
                  'or write the reason it is not added in data/proposals-reviewed.json. A listed proposal is not a stage by itself: '
                  'docs/stages.md decides.', '',
                  '| Repository | Pull request | Title | Opened | Author | Names |', '|---|---|---|---|---|---|']
        for repo, it, hits in found:
            title = (it.get('title') or '').replace('|', '/')
            lines.append(f"| {repo} | [#{it['number']}]({it['html_url']}) | {title} | {(it.get('created_at') or '')[:10]} "
                         f"| {(it.get('user') or {}).get('login', '')} | {', '.join(hits)} |")
    if failed:
        lines += ['', 'Repositories and organizations that could not be read this run, so they were NOT checked: '
                  + ', '.join(f'{repo} ({err})' for repo, err in failed)]
    return '\n'.join(lines).strip('\n') + '\n'


def main(argv=None, today=None, search_fn=listed, sleep=lambda s: None, merged_fn=None):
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
    chains = json.loads(Path(args.data).read_text(encoding='utf-8'))['chains']
    known_set = known(chains, reviewed)
    merged, unread = [], []
    if search_fn is listed:
        official = [r for r in SCOPES if not r.startswith('org:')]
        pr_list.prefetch(official, 'created', bodies=True)
        pr_list.prefetch(official, 'updated', bodies=True)
        merged, unread = find_merged(official, since, known(chains, {}), reviewed)
    elif merged_fn:
        merged, unread = find_merged(PROPOSAL_REPOS, since, known(chains, {}), reviewed, merged_fn)
    found, failed = find_new(SCOPES, since, known_set, search_fn, sleep)
    seen = {(r, it['number']) for r, it, _ in merged}
    found = [x for x in found if (x[0], x[1]['number']) not in seen]  # opened and merged in the same days: said once, as merged
    failed += [x for x in unread if x[0] not in {r for r, _ in failed}]
    print(f'{len(SCOPES)} scopes (repositories and organizations) read since {since}, {len(found)} new pull requests, {len(merged)} merged ones the data lacks, {len(failed)} not read')
    for repo, it, hits in found:
        print(f"NEW {repo}#{it['number']} {it['created_at'][:10]} {it['title']} [{', '.join(hits)}]")
    for repo, it, hits in merged:
        print(f"MERGED {repo}#{it['number']} {it['pull_request']['merged_at'][:10]} {it['title']} [{', '.join(hits)}]")
    for repo, err in failed:
        print(f'not read: {repo}: {err}', file=sys.stderr)
    if args.report and (found or failed or merged):
        Path(args.report).write_text(report_text(found, failed, since, merged), encoding='utf-8')
    return 2 if failed else 1 if found or merged else 0


if __name__ == '__main__':
    sys.exit(main())
