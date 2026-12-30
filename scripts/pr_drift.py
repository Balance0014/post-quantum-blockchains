#!/usr/bin/env python3
"""Daily: does the status text of each chain milestone that links a GitHub pull request still match GitHub?

For every milestone in data/chains.json whose source_url is a GitHub pull request or a GitLab merge request, and (12-23) for
every row of a signature table (sig_sets) whose source is one, this reads the state the site's
status text gives (merged, closed or open, and draft when the text says so) and the state GitHub reports
(GET /repos/{owner}/{repo}/pulls/{n}). A difference is drift: the site says "not merged" about a merged pull request,
"closed" about one that was merged, "draft" about one that is ready for review, and so on. A table row that lists a scheme as proposed is also out of date when the pull
request behind it was closed without merging, whatever its note says (THORChain's !5445, closed on 12-21, was still listed as
a proposal on 12-22). Since 12-26 it also reads the chain's other English sentences: where one says a pull request is open or not merged
and GitHub says it was merged or closed, that is drift too (Neo's algorithm note still said #4950 was open while its timeline, on the same
page, said merged). The dated search log (searched) is left out: it says what was true on its day. Nothing is changed here;
the patrol workflow opens (or updates) one issue that lists the drifted pull requests, and a person fixes the text.

    python3 scripts/pr_drift.py                        # print the comparison
    python3 scripts/pr_drift.py --report drift.md      # also write the issue text when something drifted

Exit status: 0 nothing drifted, 1 drift found (listed in the report), 2 a lookup failed and nothing drifted.
"""
import argparse
import json
import re
import sys
import urllib.parse
from pathlib import Path

import patrol

ROOT = Path(__file__).resolve().parents[1]
PR_URL = re.compile(r'https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/pull/(\d+)(?:[/#?].*)?$')
MR_URL = re.compile(r'https://(gitlab\.[A-Za-z0-9.-]+)/([A-Za-z0-9_./-]+?)/-/merge_requests/(\d+)(?:[/#?].*)?$')
# "not merged", "not yet merged", "unmerged", "without merge", "without merging", "none merged", "none of them is merged",
# "no pull request merged", "no post-quantum code merged" (12-24: the hyphen made this one read as merged) say a pull request is not merged
NOT_MERGED = re.compile(r'\bnot (?:yet )?merged\b|\bunmerged\b|\bwithout merg|\bnone (?:of them )?(?:(?:is|are|was|were|has been|have been) )?(?:yet )?merged\b'
                        r'|\bno [\w -]{0,40}?merged\b', re.I)
# a title or a name quoted in the text ("... (DRAFT)") is not the state of the pull request
QUOTED = re.compile(r'"[^"]*"|\u201c[^\u201d]*\u201d|\u300c[^\u300d]*\u300d')
# a GitHub draft, as the site writes it: "Draft pull request", "as a Draft pull request", "(draft, open)", "draft, open"
DRAFT = re.compile(r'\bdraft pull request\b|\(draft(?=[,);:])|\bdraft, open\b', re.I)  # not '(draft DIP, ...': a proposal can be a draft while its pull request is ready for review (Dogecoin, 12-30)


def stored_state(m):
    """(state, draft) that the milestone's English status text gives: state is merged, closed, open or None (unreadable);
    draft is True when the name or status calls it a draft pull request."""
    text = ((m.get('status') or {}).get('en') or '')
    draft = bool(DRAFT.search(QUOTED.sub('', text)) or DRAFT.search(QUOTED.sub('', m.get('name') or '')))
    if re.search(r'\bmerged\b', text, re.I) and not NOT_MERGED.search(text):
        return 'merged', draft
    if re.search(r'\bclosed\b', text, re.I):
        return 'closed', draft
    if re.search(r'\bopen\b', text, re.I) or NOT_MERGED.search(text):
        return 'open', draft
    return None, draft


def github_state(pr):
    """(state, draft) from a GitHub pull request object."""
    if pr.get('merged_at'):
        return 'merged', False
    return pr['state'], bool(pr.get('draft'))


def drift(stored, actual):
    """Why the stored state is out of date, or None. A text that does not call the pull request a draft is not wrong
    about a draft: only a stored "draft" is checked against GitHub's draft flag."""
    (s, s_draft), (a, a_draft) = stored, actual
    if s is None:
        return None
    if s != a:
        return f'site says {s}, GitHub says {a}'
    if s == 'open' and s_draft and not a_draft:
        return 'site says draft, GitHub says ready for review'
    return None


def linked_prs(chains):
    """(chain, entry, repo, number) for every milestone and every signature table row whose source is a GitHub pull request or a
    GitLab merge request (repo is then host/owner/name). A row is given in a milestone's shape, with 'row' set."""
    for c in chains:
        rows = [{'row': r.get('role'), 'date': r.get('since_date'), 'name': f"{r.get('scheme')} row of the signature table", 'source_url': r.get('source'),
                 'status': {'en': ' '.join(x for x in ((r.get('since') or {}).get('en'), (r.get('note') or {}).get('en')) if x)}} for r in c.get('sig_sets') or []]
        for m in (c.get('milestones') or []) + rows:
            hit, lab = PR_URL.match(m.get('source_url') or ''), MR_URL.match(m.get('source_url') or '')
            if hit:
                yield c, m, hit.group(1), int(hit.group(2))
            elif lab:
                yield c, m, f'{lab.group(1)}/{lab.group(2)}', int(lab.group(3))


ANY_PR = re.compile(r'https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/pull/(\d+)')
OPEN_NOW = re.compile(r'\b(?:is|are) (?:still )?open\b|\bstill open\b|\bopen (?:draft )?pull requests?\b|\(open\b|\bnot (?:yet )?merged\b|\bunmerged\b', re.I)
SETTLED = re.compile(r'\bclosed\b|\b(?<!not )(?<!not yet )(?<!un)merged\b', re.I)
DATED = re.compile(r'\bon \d{4}-\d{2}-\d{2}\b|\bon \d{1,2} [A-Z][a-z]+ \d{4}\b')  # "open on 28 November 2026" stays true


def said_open(text):
    """(number, word before it) of every "#123" that a sentence calls open or not merged today. The words after a number, up to
    the next number, speak of it; when they give no state, the words before the first number do ("in open pull requests (a #1, b #2)")."""
    for s in re.split(r'(?<=[.;])\s+', QUOTED.sub('', text)):
        hits = list(re.finditer(r'(?:([\w.-]+) )?#(\d+)\b', s))
        if DATED.search(s):
            continue
        for i, h in enumerate(hits):
            rest = [s[a.end():b.start() if b else len(s)] for a, b in zip(hits[i:], hits[i + 1:] + [None])]
            own = next((x for x in rest if OPEN_NOW.search(x) or SETTLED.search(x)), None) or s[:hits[0].start()]
            o, c = OPEN_NOW.search(own), SETTLED.search(own)
            if o and not (c and c.start() < o.start()):
                yield int(h.group(2)), h.group(1) or ''


def sentences(o, path=''):
    """(path, text) of a chain's English texts, the dated search log left out."""
    for k, v in (o.items() if isinstance(o, dict) else enumerate(o) if isinstance(o, list) else ()):
        if k in ('searched', 'zh') or str(k).endswith('_zh'):
            continue
        if isinstance(v, str):
            yield f'{path}.{k}', v
        else:
            yield from sentences(v, f'{path}.{k}')


def open_claims(chains):
    """(chain, path, text, repo, number, sure) for every sentence that calls a pull request open. The repo is the one the chain links that
    number in, or the one of its linked repos that the sentence names; else the repo of a nearby number in the same text (sure is then
    False: "#7150 and #7152 are open", with only #7150 linked; IoTeX's #98 beside #5125 is in another repository). With none of these the sentence is not judged (repo None)."""
    for c in chains:
        texts = list(sentences(c))
        links = {(r, int(n)) for _, t in texts for r, n in ANY_PR.findall(t)}
        for path, text in texts:
            for num, word in ([] if text.startswith('http') else said_open(text)):
                repos = {r for r, n in links if n == num} or {r for r, _ in links if r.split('/')[1].lower() == word.lower()}
                near = set() if repos else {r for r, n in links if abs(n - num) <= 100 and n in {int(x) for x in re.findall(r'#(\d+)\b', text)}}
                found = repos or near
                yield c, path, text, next(iter(found)) if len(found) == 1 else None, num, bool(repos)


def row_drift(m, actual):
    """Why a signature table row is out of date, or None: it lists as proposed what was closed, or says "not merged" of what was merged."""
    if m['row'] != 'proposed':
        return None
    note = (m['status'] or {}).get('en') or ''
    if actual[0] == 'closed':
        return 'the table lists it as proposed, and it was closed without merging'
    if actual[0] == 'merged' and (NOT_MERGED.search(note) or re.search(r'\bopen\b|\bdraft (?:PR|pull request)\b', note, re.I)) and not re.search(r'(?<!not )(?<!un)\bmerged\b', note, re.I):
        return 'the table says it is not merged, and it was merged'
    return None


def look_up(repo, num):
    """The pull request in GitHub's shape; a repo that starts with a host is on GitLab."""
    if not repo.startswith('gitlab.'):
        return patrol.gh(f'repos/{repo}/pulls/{num}')[0]
    host, path = repo.split('/', 1)
    raw, _ = patrol.http(f'https://{host}/api/v4/projects/{urllib.parse.quote(path, safe="")}/merge_requests/{num}')
    mr = json.loads(raw)
    return {'merged_at': mr.get('merged_at'), 'state': 'open' if mr['state'] == 'opened' else 'closed', 'draft': bool(mr.get('draft'))}


def describe(actual):
    s, d = actual
    return 'open (draft)' if s == 'open' and d else s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--report', help='write the issue text (Markdown) here when something drifted')
    ap.add_argument('--data', default=str(ROOT / 'data/chains.json'), help='chains file to check (default: data/chains.json)')
    args = ap.parse_args()
    patrol.TOKEN = patrol.gh_token()
    chains = json.loads(Path(args.data).read_text(encoding='utf-8'))['chains']
    rows, failed, unread, n = [], [], [], 0
    cache = {}
    for c, m, repo, num in linked_prs(chains):
        n += 1
        stored = stored_state(m)
        if stored[0] is None and not m.get('row'):
            unread.append((c, m, repo, num))
            continue
        key = (repo, num)
        try:
            if key not in cache:
                cache[key] = look_up(repo, num)
            actual = github_state(cache[key])
        except Exception as e:  # report and keep going: one failed lookup must not hide the others
            failed.append((c, repo, num, str(e)[:120]))
            continue
        why = row_drift(m, actual) if m.get('row') else drift(stored, actual)
        print(f"{c['id']:<20} {repo}#{num:<7} site: {stored[0] or 'no state'}{' (draft)' if stored[1] else '':<8} github: {describe(actual):<13} {'DRIFT: ' + why if why else 'ok'}")
        if why:
            rows.append((c, m, repo, num, actual, why))
    told = {(c['id'], repo, num) for c, _, repo, num, _, _ in rows}  # reported above by its status text
    claims = unjudged = 0
    for c, path, text, repo, num, sure in open_claims(chains):
        claims += 1
        if repo is None:
            unjudged += 1
            print(f"{c['id']:<20} #{num}: no repository found for this sentence, not judged ({path})")
            continue
        try:
            if (repo, num) not in cache:
                cache[repo, num] = look_up(repo, num)
            actual = github_state(cache[repo, num])
        except Exception as e:
            if sure:
                failed.append((c, repo, num, str(e)[:120]))
            else:  # a discussion or an issue, or another repository
                unjudged += 1
                print(f"{c['id']:<20} #{num}: not a pull request in {repo}, not judged ({path})")
            continue
        if actual[0] != 'open' and (c['id'], repo, num) not in told:
            why = f'a sentence on the page ({path.lstrip(".")}) calls it open, GitHub says {actual[0]}'
            print(f"{c['id']:<20} {repo}#{num:<7} DRIFT: {why}")
            rows.append((c, {'source_url': f'https://github.com/{repo}/pull/{num}', 'status': {'en': text.replace('|', '/')[:300]}}, repo, num, actual, why))
    print(f'{claims} sentences call a pull request open, {unjudged} not judged')
    print(f'{n} linked pull requests, {len(rows)} drifted, {len(failed)} lookups failed, {len(unread)} status texts without a state')
    if args.report and rows:
        lines = ['The daily check found milestones whose status text no longer matches the pull request on GitHub. '
                 'Update the status text in data/chains.json (and the page text that repeats it), then close this issue. '
                 'A merged or closed pull request does not change a stage by itself: docs/stages.md decides.', '',
                 '| Chain | Pull request | Milestone date | Status text on the site | Difference |', '|---|---|---|---|---|']
        for c, m, repo, num, actual, why in rows:
            lines.append(f"| {c['name']} | [{repo}#{num}]({m['source_url']}) | {m.get('date') or '—'} "
                         f"| {m['status']['en']} | {why} |")
        if failed:
            lines += ['', 'Lookups that failed this run: ' + ', '.join(f'{repo}#{num} ({err})' for _, repo, num, err in failed)]
        Path(args.report).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    for c, repo, num, err in failed:
        print(f'lookup failed: {c["id"]} {repo}#{num}: {err}', file=sys.stderr)
    return 1 if rows else 2 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
