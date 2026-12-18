#!/usr/bin/env python3
"""Daily: was the CONTENT of a cited pull request or proposal file rewritten since the last check? (patrol, 12-18)

scripts/pr_drift.py and scripts/source_change.py see a pull request's state (open, merged, closed, draft) and a proposal's
Status line, never a rewrite: BNB's BEP-736 went from ML-DSA-44 to ML-DSA-65 + SLH-DSA-SHA2-128s on 12-17 with no state
change, and nothing noticed. This closes that gap. For every GitHub pull request and proposal file that data/chains.json
cites in a chain's milestones or sources, in a listed chain's official proposal repository or code repository (and the
files under `watch`), it records one SHA in data/content-state.json:

  pull   the head commit of the pull request (a merged one never changes again and is not read after it is recorded)
  file   the blob of a proposal file (.md, .mdx, .mediawiki) on the default branch, and eips.ethereum.org pages

When a SHA differs from the last run, the report lists the source with a compare link and the changed lines that name a
signature scheme or parameter (ML-DSA-44/65/87, Falcon-512/1024, SLH-DSA-*, XMSS, LMS, UOV, MAYO, SHRINCS, parameter
tuples), and the schemes that left or entered the text. When the earlier commit no longer exists (a force-push) it says so
and lists the lines of the pull request as it is now. The first run, and a source first seen, only record. Nothing on the
site changes; a person reads the source and adds a dated milestone under the inclusion habit.

    python3 scripts/content_watch.py                       # compare and print
    python3 scripts/content_watch.py --write --report c.md # also save the SHAs and write the issue text

A lookup that fails is named on stderr and in the report; its old SHA is kept. Exit status: 0 nothing changed, 1 a change
(listed in the report), 2 a lookup failed and nothing changed.
"""
import argparse
import base64
import difflib
import json
import re
import sys
import time
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path

import new_proposals
import patrol
import source_change

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / 'data' / 'content-state.json'
PAUSE = 0.2  # seconds between two API requests (the core limit is 5,000 an hour; this stays clear of the secondary limit)
REPO = r'([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)'
PULL_ANY = re.compile(rf'https://github\.com/{REPO}/pull/(\d+)')
FILE_ANY = re.compile(rf'https://github\.com/{REPO}/blob/[^/\s"]+/([^\s"?#]+?\.(?:md|mdx|mediawiki))')
EIP_ANY = re.compile(r'https://eips\.ethereum\.org/EIPS/(eip-\d+)')
SCHEME = re.compile(
    r'ML[-_ ]?DSA(?:[-_ ]?(?:44|65|87))?|ML[-_ ]?KEM(?:[-_ ]?(?:512|768|1024))?|FN[-_ ]?DSA|Falcon(?:[-_ ]?(?:512|1024))?'
    r'|SLH[-_ ]?DSA(?:[-_ ](?:SHA2|SHAKE)[-_ ]\d+[sf])?|SPHINCS\+?|Dilithium\d?|XMSS(?:\^?MT)?|\bLMS\b|\bHSS\b|\bUOV\b|\bMAYO\b'
    r'|SHRINCS|SQIsign|Kyber(?:[-_ ]?\d+)?', re.I)
# a parameter tuple: (8, 16, 4) or (n=256, q=8380417, k=4)
TUPLE = re.compile(r'\(\s*\d+\s*,\s*\d+\s*(?:,\s*\d+\s*)+\)|\([^()]*\b[A-Za-z]\w?\s*=\s*\d+[^()]*,[^()]*\b[A-Za-z]\w?\s*=\s*\d+[^()]*\)')
MAX_LINES = 12
GONE = 'gone'


def code_repos(chains):
    """Lower-case names of every chain's code repositories (code.repo and code.also)."""
    out = set()
    for c in chains:
        code = c.get('code') or {}
        for r in [code.get('repo')] + list(code.get('also') or []):
            if r:
                out.add(r.lower())
    return out


def targets(chains):
    """{key: ('pull', repo, number) or ('file', repo, path)} for what this follows: cited in a chain's data, in an official
    proposal repository or a code repository of a listed chain; plus every proposal file and pull request under `watch`."""
    proposal = {r.lower() for r in new_proposals.PROPOSAL_REPOS}
    scope = proposal | code_repos(chains)
    out = {}
    for c in chains:
        text = json.dumps({k: v for k, v in c.items() if k != 'watch'}, ensure_ascii=False)
        for repo, n in PULL_ANY.findall(text):
            if repo.lower() in scope:
                out[f'pull:{repo}#{n}'] = ('pull', repo, n)
        for repo, path in FILE_ANY.findall(text):
            if repo.lower() in proposal:
                path = urllib.parse.unquote(path)
                out[f'file:{repo}/{path}'] = ('file', repo, path)
        for e in EIP_ANY.findall(text):
            out[f'file:ethereum/EIPs/EIPS/{e}.md'] = ('file', 'ethereum/EIPs', f'EIPS/{e}.md')
        for w in c.get('watch') or []:
            if w.get('type') == 'file':
                out[f"file:{w['repo']}/{w['path']}"] = ('file', w['repo'], w['path'])
            elif w.get('type') == 'pr' and w.get('number'):
                out[f"pull:{w['repo']}#{w['number']}"] = ('pull', w['repo'], str(w['number']))
    return out


def read(kind, repo, what, old=None):
    """The SHA to record for one target: a pull request's head commit ("merged:<sha>" once merged), a file's blob, or
    'gone' on 404. A merged pull request already recorded as merged is not read again."""
    if old and old.startswith('merged:'):
        return old
    try:
        if kind == 'pull':
            pr, _ = patrol.gh(f'repos/{repo}/pulls/{what}')
            return ('merged:' if pr.get('merged_at') else '') + pr['head']['sha']
        c, _ = patrol.gh(f'repos/{repo}/contents/{urllib.parse.quote(what)}')
        return c['sha']
    except RuntimeError as e:
        if source_change.is_404(e):
            return GONE
        raise


def sha_of(v):
    return (v or '').replace('merged:', '')


def changed_lines(diff_lines):
    """(lines that name a scheme or a parameter tuple, schemes only in removed lines, schemes only in added lines)."""
    keep, gone, new = [], set(), set()
    for ln in diff_lines:
        if ln[:3] in ('+++', '---') or ln[:1] not in ('+', '-') or not ln[1:].strip():
            continue
        body = ln[1:]
        names = {re.sub(r'[_ ]', '-', m.group(0)) for m in SCHEME.finditer(body)}
        if names or TUPLE.search(body):
            keep.append(ln[:200])
            (new if ln[0] == '+' else gone).update(names)
    return keep, sorted(gone - new, key=str.lower), sorted(new - gone, key=str.lower)


def patch_lines(files):
    out = []
    for f in files:
        out += (f.get('patch') or '').splitlines()
    return out


def explain(kind, repo, what, old, new):
    """{'link', 'lines', 'out', 'in', 'note'} for one changed target; never raises (a failed detail lookup becomes a note)."""
    o, n = sha_of(old), sha_of(new)
    try:
        if kind == 'pull':
            link = f'https://github.com/{repo}/compare/{o}...{n}'
            try:
                cmp, _ = patrol.gh(f'repos/{repo}/compare/{o}...{n}')
                lines, note = patch_lines(cmp.get('files') or []), ''
            except RuntimeError as e:
                if not ('404' in str(e) or '422' in str(e)):
                    raise
                files, _ = patrol.gh(f'repos/{repo}/pulls/{what}/files?per_page=100')
                lines = patch_lines(files)
                note = 'the earlier head is gone from GitHub (force-push): the lines are the pull request as it is now'
                link = f'https://github.com/{repo}/pull/{what}/files'
        else:
            link = f'https://github.com/{repo}/commits/HEAD/{urllib.parse.quote(what)}'
            texts = []
            for sha in (o, n):
                b, _ = patrol.gh(f'repos/{repo}/git/blobs/{sha}')
                texts.append(base64.b64decode(b['content']).decode('utf-8', 'replace').splitlines())
            lines, note = list(difflib.unified_diff(texts[0], texts[1], lineterm='', n=0)), ''
    except Exception as e:  # the change itself is certain; only the detail is missing
        return {'link': f'https://github.com/{repo}/' + (f'pull/{what}' if kind == 'pull' else f'blob/HEAD/{what}'),
                'lines': [], 'out': [], 'in': [], 'note': f'could not read what changed ({str(e)[:80]})'}
    keep, gone, new = changed_lines(lines)
    if not keep and not note:
        note = 'no changed line names a scheme or a parameter'
    extra = f'{len(keep) - MAX_LINES} more lines not shown' if len(keep) > MAX_LINES else ''
    return {'link': link, 'lines': keep[:MAX_LINES], 'out': gone, 'in': new, 'note': '; '.join(x for x in (note, extra) if x)}


def find_changes(tgts, old, read_fn=read, sleep=time.sleep):
    """(new SHAs, [(key, old, new)], [(key, error)]). A source with no earlier SHA is only recorded; a failed lookup keeps its
    old SHA; 'gone' is recorded but never listed (scripts/source_change.py reports a moved or deleted file)."""
    new, rows, failed = {}, [], []
    for i, (key, (kind, repo, what)) in enumerate(sorted(tgts.items())):
        if i:
            sleep(PAUSE)
        try:
            v = read_fn(kind, repo, what, old.get(key))
        except Exception as e:  # keep going: one failed lookup must not hide the others
            failed.append((key, str(e)[:100]))
            if key in old:
                new[key] = old[key]
            continue
        new[key] = v
        if key in old and v != GONE and old[key] != GONE and sha_of(old[key]) != sha_of(v):
            rows.append((key, old[key], v))
    return new, rows, failed


def report_text(rows, details, failed):
    lines = []
    if rows:
        lines += ['## Cited pull requests and proposal files whose content changed', '',
                  'The pull request or file below has new content since the last check, with no change of state. Read the changed lines '
                  'and the source; if a scheme or a parameter set differs from what data/chains.json says, add a dated milestone '
                  '(inclusion habit) and fix the text. A rewritten proposal changes no stage by itself: docs/stages.md decides.', '',
                  '| Source | Compare | Left the text | Entered the text | Changed lines naming a scheme or parameter |', '|---|---|---|---|---|']
        for key, o, n in rows:
            d = details[key]
            label = key.split(':', 1)[1]
            body = '<br>'.join("`" + ln.replace('`', "'").replace('|', '/') + "`" for ln in d['lines'])
            if d['note']:
                body = (body + '<br>' if body else '') + d['note']
            lines.append(f"| {label} | [{sha_of(o)[:7]}...{sha_of(n)[:7]}]({d['link']}) | {', '.join(d['out']) or '-'} "
                         f"| {', '.join(d['in']) or '-'} | {body} |")
    if failed:
        lines += ['', 'Lookups that failed this run, so these were NOT compared (their old SHAs are kept): '
                  + ', '.join(f'{k} ({e})' for k, e in failed)]
    return '\n'.join(lines).strip('\n') + '\n'


def main(argv=None, read_fn=read, sleep=time.sleep):
    ap = argparse.ArgumentParser()
    ap.add_argument('--write', action='store_true', help='save the SHAs to data/content-state.json')
    ap.add_argument('--report', help='write the issue text (Markdown) here when something changed or a lookup failed')
    ap.add_argument('--data', default=str(ROOT / 'data/chains.json'))
    ap.add_argument('--state', default=str(STATE))
    args = ap.parse_args(argv)
    patrol.TOKEN = patrol.gh_token()
    chains = json.loads(Path(args.data).read_text(encoding='utf-8'))['chains']
    path = Path(args.state)
    doc = json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}
    old = doc.get('content', {})
    tgts = targets(chains)
    new, rows, failed = find_changes(tgts, old, read_fn, sleep)
    details = {}
    for key, o, n in rows:
        kind, repo, what = tgts[key]
        details[key] = explain(kind, repo, what, o, n)
        print(f"CHANGED {key}: {sha_of(o)[:7]} -> {sha_of(n)[:7]} {details[key]['link']}")
    print(f'{len(tgts)} cited pull requests and proposal files followed, {len(rows)} changed, {len(failed)} lookups failed'
          + ('' if old else ' (first run: SHAs recorded, nothing to compare)'))
    for key, e in failed:
        print(f'lookup failed: {key}: {e}', file=sys.stderr)
    if args.write:
        doc['about'] = ('Head commit of each cited pull request and blob of each cited proposal file (scripts/content_watch.py), and '
                        'the merged-code watch (scripts/code_merged.py); the daily patrol compares against it.')
        doc['checked_on'] = datetime.now(timezone.utc).strftime('%Y-%m-%d')
        doc['content'] = new
        path.write_text(json.dumps(doc, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8')
    if args.report and (rows or failed):
        Path(args.report).write_text(report_text(rows, details, failed), encoding='utf-8')
    return 1 if rows else 2 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
