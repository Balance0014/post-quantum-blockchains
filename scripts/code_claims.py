#!/usr/bin/env python3
"""Does a chain page still say "no post-quantum code", "only a demo" or "not merged" after the chain's own repository moved on?
(patrol, 12-22; called by scripts/code_merged.py, which reads the pull requests)

Written after the review of 0.7.30 found six pages in one day that said so while the node repository said otherwise: Ethereum,
Internet Computer, THORChain, Celestia, TON and Stacks. The new-merge list of the patrol names a pull request once and moves on;
a contradiction is a wrong sentence on the site, so it is raised every day until somebody corrects the page.

What a page claims is read from the data, not from the rendered text:
- pq_code: none, demo, unmerged, branch or closed (absent on a chain below stage 3 counts as none);
- a sentence in the current-state fields of data/chains.json or in data/holders.json that says there is no code or that
  nothing is merged (DENIES). Dated history (milestones, checks) is not a claim about today and is not read;
- a row of the signature table (sig_sets) whose note says that the scheme's code is only in an open pull request (ROW_DENIES).
  Only a merge that names the row's own scheme contradicts it (12-23, Dash: the row denied ML-DSA code merged on 12-18, while
  the rest of the page was right).

A pull request contradicts it when its TITLE names a signature scheme or post-quantum work (SIGNATURE; a key exchange or TLS change does
not count, and neither does the bare word "quantum" or "lattice", a dependency bump or a design document), it is in a code repository of the chain (not its proposal
repository) and:
- it was merged into the main line, and the page says none, demo, unmerged, branch or closed, or has such a sentence;
- it was merged into another branch, and the page says none, demo or unmerged;
- it is open, by somebody whose code the repository has merged before, and the page says none or demo.

It is settled by correcting the page (the next run sees it), or by writing the reason it does not count in
data/proposals-reviewed.json.
"""
import re

import new_proposals

SCHEME = re.compile(r'ML[-_ ]?DSA|MlDsa|Dilithium|SLH[-_ ]?DSA|SlhDsa|SPHINCS|XMSS|SHRINCS|FN[-_ ]?DSA|Falcon[-_ ]?(?:512|1024)|\bfalcon\b[^,;:]{0,30}\b(?:sig|key|verif|precompile)', re.I)
GENERAL = re.compile(r'post[-_ ]?quantum|quantum[- ](?:resist|safe|secur|proof)|hash-based sig|\bPQC\b|\bpq(?:ai|c|account|sig)', re.I)
PQ = re.compile(r'\bPQ\b')
GENERAL_CASED = re.compile(r'\bpq\b')  # "pq" in small letters is a priority queue as often as it is post-quantum
EXCHANGE = re.compile(r'ML[-_ ]?KEM|Kyber|key[- ]?exchange|\bKEX\b|\bTLS\b|handshake|rustls|MLKEM', re.I)
UPKEEP = re.compile(r'^(?:revert\b|docs?\b[(:!]|(?:chore|build)\(deps|bump\b|\[?dependabot)', re.I)
MAIN_LINES = {'main', 'master', 'develop', 'dev', 'development', 'next', 'trunk', 'unstable'}
INSIDERS = {'MEMBER', 'OWNER', 'COLLABORATOR', 'CONTRIBUTOR', ''}  # '' : GitLab and Gitea do not say
# code developed on a host the chain's `code.repo` only mirrors
MIRRORED = {'bitcoin-cash': ('gitlab.com', 'bitcoin-cash-node/bitcoin-cash-node')}
PROPOSALS = {r.lower() for r in new_proposals.PROPOSAL_REPOS}

DENIES = re.compile('|'.join((
    r'\b(?:none(?!\s+(?:live|on\s+mainnet)\s*\()|nothing)\b[^.;]{0,30}\b(?:merged|implemented)\b',  # a live/mainnet qualifier can be followed by evidence of a merge
    r'\bno (?:post-quantum |such |matching )?(?:signature )?(?:XIP or merged )?code\b(?! to (?:deploy|write|run)\b)',  # 12-26: "with no code to deploy" says what holders are spared, not that code is missing
    r'\bno post-quantum sign\w+ has been merged\b',
    r'\bimplements none\b',
    r'\b(?:accounts?|keys?|signatures?|code)\b[^.;]{0,30}\b(?:is|are) not (?:yet )?merged\b',
    r'\bexists? only in (?:open|unmerged)\b',
    r'\bonly (?:in )?(?:unmerged|open) (?:code|merge requests?|pull requests?)\b',
    r'(?:^|[,(] ?)unmerged$',
    r'\bno (?:such )?implementation\b')), re.I)
ROW_DENIES = re.compile(r'\b(?:code|library|implementation|precompile|syscall|support)\b[^.;]{0,40}\b(?:is|are|exists?|sits?)\b (?:still )?(?:only )?(?:(?:in )?(?:an? )?(?:open|unmerged|draft)|not (?:yet )?merged)\b', re.I)
FIELDS = ('stage_basis', 'algo', 'holder_can_use_today', 'note', 'migration')


def is_signature_work(title):
    if UPKEEP.search(title):
        return False
    if SCHEME.search(title):
        return True
    return bool(GENERAL.search(title) or PQ.search(title) or GENERAL_CASED.search(title) and re.search(r'sign|key|account|crypt', title, re.I)) and not EXCHANGE.search(title)


def says(chain, holders):
    """(what pq_code stands for, [the sentences on the page that deny code])."""
    level = chain.get('pq_code') or ('none' if chain['stage'] < 3 else '')
    texts = [(chain.get(f) or {}).get('en') for f in FIELDS]
    texts += [(chain.get('latest_step') or {}).get('text')]
    texts += [(v or {}).get('en') for v in (chain.get('four') or {}).values()]
    texts += [v.get('en') for v in (holders or {}).values() if isinstance(v, dict)]
    out = []
    for t in texts:
        for s in re.split(r'(?<=[.;])\s+', t or ''):
            if DENIES.search(s.rstrip('.')) and s not in out:
                out.append(s)
    return level, out


def scheme_of(text):
    """The signature family a text names, in one spelling, or None: a table row is about one scheme only."""
    for name, rx in (('ML-DSA', r'ML[-_ ]?DSA|MlDsa|Dilithium'), ('SLH-DSA', r'SLH[-_ ]?DSA|SlhDsa|SPHINCS'), ('XMSS', 'XMSS'), ('SHRINCS', 'SHRINCS'),
                     ('Falcon', r'FN[-_ ]?DSA|Falcon')):
        if re.search(rx, text, re.I):
            return name
    return None


def row_denials(chain):
    """[(scheme, sentence)] of the signature table rows that say the code of their scheme is not merged."""
    return [(scheme_of(r.get('scheme') or ''), s) for r in chain.get('sig_sets') or []
            for s in re.split(r'(?<=[.;])\s+', ((r.get('note') or {}).get('en')) or '') if ROW_DENIES.search(s)]


def places(chain):
    """[(host or None, repository)] where the chain's code is developed, its proposal repository left out."""
    code = chain.get('code') or {}
    out = [(code.get('host'), code['repo'])] if code.get('repo') else []
    out += [(None, r) for r in code.get('also') or [] if not code.get('host')]
    if chain['id'] in MIRRORED:
        out.append(MIRRORED[chain['id']])
    return [(h, r) for h, r in out if r.lower() not in PROPOSALS]


def contradicts(level, sentences, pr, rows=(), repos=()):
    """Why this pull request contradicts the page, or None."""
    if not is_signature_work(pr['title']):
        return None
    # 12-31, Sei: "sei-chain has no code for such accounts" names one repository, so work in the chain's other client says nothing against it
    here = pr['html_url'].split('/pull/')[0].split('/-/')[0].rsplit('/', 1)[-1].lower()
    named = lambda s: {r.rsplit('/', 1)[-1].lower() for r in repos} & set(re.findall(r'[a-z0-9._]+(?:-[a-z0-9._]+)+', s.lower()))
    sentences = [s for s in sentences if not named(s) or here in named(s)]
    merged = (pr.get('pull_request') or {}).get('merged_at')
    if merged:
        main = pr.get('base') == pr.get('default_branch') or pr.get('base') in MAIN_LINES
        if level in ('merged', 'running'):  # "none is merged" on such a page is about proposals: only a sentence about code counts
            # and "accounts are not merged" is contradicted by account work, not by a node key (THORChain, 12-22)
            sentences = [s for s in sentences if re.search(r'code|implement|key|signature', s, re.I)
                         or re.search(r'account', s, re.I) and re.search(r'account|address|transaction|\btx|wallet|\bante\b', pr['title'], re.I)]
        if main and any(k and k == scheme_of(pr['title']) for k, _ in rows):
            return 'merged into the main line'
        if main and (level in ('none', 'demo', 'private', 'unmerged', 'branch', 'closed') or sentences):
            return 'merged into the main line'
        if not main and level in ('none', 'demo', 'private', 'unmerged'):
            return f"merged into the branch {pr.get('base')}"
        return None
    if pr.get('state') == 'open' and level in ('none', 'demo', 'private') and pr.get('author_association', '') in INSIDERS:
        return 'open'
    return None


def check(chains, holders, prs, reviewed, before=None, day=''):
    """{address: entry} of every contradiction standing today. prs is {(host, repo): [items]}; before is the last run's result,
    whose pull requests are judged again against today's page, since they are no longer in the listing's window."""
    items = {}
    for u, e in (before or {}).items():
        items[(e['chain'], u)] = dict(e['pr'], first=e['first'])
    for c in chains:
        for place in places(c):
            for p in prs.get(place, []):
                old = items.get((c['id'], p['html_url']), {})
                items[(c['id'], p['html_url'])] = {k: p.get(k) for k in ('html_url', 'number', 'title', 'state', 'draft', 'created_at', 'pull_request',
                                                                         'base', 'default_branch', 'author_association')} | {'first': old.get('first', day)}
    out, by_id = {}, {c['id']: c for c in chains}
    for (cid, u), p in items.items():
        c = by_id.get(cid)
        if not c or u in reviewed:
            continue
        level, sentences = says(c, holders.get(cid))
        why = contradicts(level, sentences, p, row_denials(c), [r for _, r in places(c)])
        if why:
            out[u] = {'chain': cid, 'first': p['first'], 'why': why, 'pr': {k: v for k, v in p.items() if k != 'first'}}
    return out


def report_text(standing, chains, holders):
    """One block per chain: what the page says, and the pull requests that say otherwise (the newest five)."""
    by_id, lines = {c['id']: c for c in chains}, []
    groups = {}
    for u, e in standing.items():
        groups.setdefault(e['chain'], []).append((u, e))
    lines += ['These chain pages say there is no post-quantum code, only a demo, or nothing merged. The chain\'s own repository says otherwise, so a '
              'sentence on the site is wrong today. Read the pull requests, correct the page in both languages (`pq_code` and the sentences '
              'quoted here), and add a dated milestone. If a pull request does not count, write why in data/proposals-reviewed.json. '
              'A merge is not a stage by itself: docs/stages.md decides. The list is made again every day and leaves out what has been settled.', '']
    for cid in sorted(groups):
        c = by_id[cid]
        level, sentences = says(c, holders.get(cid))
        sentences = [x for _, x in row_denials(c)] + sentences
        rows = sorted(groups[cid], key=lambda x: (x[1]['pr'].get('pull_request') or {}).get('merged_at') or x[1]['pr'].get('created_at') or '', reverse=True)
        lines += [f"### {c['name']} (standing since {min(e['first'] for _, e in rows)})", '',
                  f"The page says: pq_code is `{level or 'not set'}`" + (f" ({'set' if c.get('pq_code') else 'nothing recorded, so none'})" if level else '')
                  + ''.join(f'; "{s}"' for s in sentences[:4]), '']
        for u, e in rows[:5]:
            merged = ((e['pr'].get('pull_request') or {}).get('merged_at') or '')[:10]
            title = e['pr']['title'].replace('|', '/')
            when = f"{e['why']}, {merged}" if merged else f"open since {(e['pr'].get('created_at') or '')[:10]}"
            lines.append(f'- [{title}]({u}): {when}')
        if len(rows) > 5:
            lines.append(f'- and {len(rows) - 5} more')
        lines.append('')
    return '\n'.join(lines).strip('\n') + '\n'
