#!/usr/bin/env python3
"""Daily: does the status text of each chain milestone that links a GitHub pull request still match GitHub?

For every milestone in data/chains.json whose source_url is a GitHub pull request, this reads the state the site's
status text gives (merged, closed or open, and draft when the text says so) and the state GitHub reports
(GET /repos/{owner}/{repo}/pulls/{n}). A difference is drift: the site says "not merged" about a merged pull request,
"closed" about one that was merged, "draft" about one that is ready for review, and so on. Nothing is changed here;
the patrol workflow opens (or updates) one issue that lists the drifted pull requests, and a person fixes the text.

    python3 scripts/pr_drift.py                        # print the comparison
    python3 scripts/pr_drift.py --report drift.md      # also write the issue text when something drifted

Exit status: 0 nothing drifted, 1 drift found (listed in the report), 2 a lookup failed and nothing drifted.
"""
import argparse
import json
import re
import sys
from pathlib import Path

import patrol

ROOT = Path(__file__).resolve().parents[1]
PR_URL = re.compile(r'https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/pull/(\d+)(?:[/#?].*)?$')
# "not merged", "not yet merged", "unmerged", "without merge", "without merging", "none merged", "none of them is merged",
# "no pull request merged" say a pull request is not merged
NOT_MERGED = re.compile(r'\bnot (?:yet )?merged\b|\bunmerged\b|\bwithout merg|\bnone (?:of them )?(?:(?:is|are|was|were|has been|have been) )?(?:yet )?merged\b'
                        r'|\bno [\w ]{0,30}?merged\b', re.I)
# a title or a name quoted in the text ("... (DRAFT)") is not the state of the pull request
QUOTED = re.compile(r'"[^"]*"|\u201c[^\u201d]*\u201d|\u300c[^\u300d]*\u300d')
# a GitHub draft, as the site writes it: "Draft pull request", "as a Draft pull request", "(draft, open)", "draft, open"
DRAFT = re.compile(r'\bdraft pull request\b|\(draft\b|\bdraft, open\b|\bpull request \(draft\b', re.I)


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
    """(chain, milestone, repo, number) for every milestone whose source is a GitHub pull request."""
    for c in chains:
        for m in c.get('milestones') or []:
            hit = PR_URL.match(m.get('source_url') or '')
            if hit:
                yield c, m, hit.group(1), int(hit.group(2))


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
        if stored[0] is None:
            unread.append((c, m, repo, num))
            continue
        key = (repo, num)
        try:
            if key not in cache:
                cache[key], _ = patrol.gh(f'repos/{repo}/pulls/{num}')
            actual = github_state(cache[key])
        except Exception as e:  # report and keep going: one failed lookup must not hide the others
            failed.append((c, repo, num, str(e)[:120]))
            continue
        why = drift(stored, actual)
        print(f"{c['id']:<20} {repo}#{num:<7} site: {stored[0]}{' (draft)' if stored[1] else '':<8} github: {describe(actual):<13} {'DRIFT: ' + why if why else 'ok'}")
        if why:
            rows.append((c, m, repo, num, actual, why))
    print(f'{n} linked pull requests, {len(rows)} drifted, {len(failed)} lookups failed, {len(unread)} status texts without a state')
    if args.report and rows:
        lines = ['The daily check found milestones whose status text no longer matches the pull request on GitHub. '
                 'Update the status text in data/chains.json (and the page text that repeats it), then close this issue. '
                 'A merged or closed pull request does not change a stage by itself: docs/stages.md decides.', '',
                 '| Chain | Pull request | Milestone date | Status text on the site | Difference |', '|---|---|---|---|---|']
        for c, m, repo, num, actual, why in rows:
            lines.append(f"| {c['name']} | [{repo}#{num}](https://github.com/{repo}/pull/{num}) | {m.get('date') or '—'} "
                         f"| {m['status']['en']} | {why} |")
        if failed:
            lines += ['', 'Lookups that failed this run: ' + ', '.join(f'{repo}#{num} ({err})' for _, repo, num, err in failed)]
        Path(args.report).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    for c, repo, num, err in failed:
        print(f'lookup failed: {c["id"]} {repo}#{num}: {err}', file=sys.stderr)
    return 1 if rows else 2 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
