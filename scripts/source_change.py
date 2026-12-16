#!/usr/bin/env python3
"""Daily: did a source that a milestone rests on change since the last check? (patrol, 12-16)

scripts/pr_drift.py already compares each linked GitHub pull request with the status text, scripts/release_dates.py
compares release dates, and scripts/patrol.py reads the proposals listed under `watch`. This covers what is left, with
one short line per source (never a whole page, so a page that changes every day cannot raise an alarm):

  release  a GitHub release page: when it was published, draft, pre-release, its name; "gone" when it was deleted
  issue    a GitHub issue: open or closed (and why), its title
  proposal a proposal file on GitHub (.md, .mediawiki, .mdx) or an eips.ethereum.org page, read from the default
           branch: its Status line (Draft, Review, Final, ...); "gone" when the file moved or was deleted

The lines are kept in data/source-state.json. The first run only records them. After that a difference is listed in the
report; the patrol adds the report to its one issue for a person and commits the new lines. Nothing on the site changes.

    python3 scripts/source_change.py                    # compare and print
    python3 scripts/source_change.py --write --report out.md   # also save the new lines and write the issue text

Exit status: 0 nothing changed, 1 a change (listed in the report), 2 a lookup failed and nothing changed.
"""
import argparse
import json
import re
import sys
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path

import patrol

ROOT = Path(__file__).resolve().parents[1]
STATE = ROOT / 'data' / 'source-state.json'
REPO = r'([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)'
RELEASE = re.compile(rf'https://github\.com/{REPO}/releases/tag/([^?#]+)$')
ISSUE = re.compile(rf'https://github\.com/{REPO}/issues/(\d+)(?:[/#?].*)?$')
FILE = re.compile(rf'https://github\.com/{REPO}/blob/[^/]+/(\S+?\.(?:md|mdx|mediawiki))(?:[?#].*)?$')
EIP = re.compile(r'https://eips\.ethereum\.org/EIPS/(eip-\d+)/?$')
STATUS_LINE = re.compile(r'^\s*\|?\s*(?:status)\s*[:|]\s*(.+?)\s*\|?\s*$', re.I | re.M)


def kinds(chains):
    """{url: (kind, args)} for every milestone source this script follows. A file already listed under `watch` is
    left to patrol.py."""
    watched = {(w['repo'].lower(), w['path']) for c in chains for w in c.get('watch') or [] if w.get('type') == 'file'}
    out = {}
    for c in chains:
        for m in c.get('milestones') or []:
            u = m.get('source_url') or ''
            if (a := RELEASE.match(u)):
                out[u] = ('release', (a.group(1), urllib.parse.unquote(a.group(2))))
            elif (a := ISSUE.match(u)):
                out[u] = ('issue', (a.group(1), a.group(2)))
            elif (a := FILE.match(u)):
                if (a.group(1).lower(), a.group(2)) not in watched:
                    out[u] = ('proposal', (a.group(1), a.group(2)))
            elif (a := EIP.match(u)):
                out[u] = ('proposal', ('ethereum/EIPs', f'EIPS/{a.group(1)}.md'))
    return out


def status_line(text):
    """The first Status line of a proposal file (front matter, BIP header or table row), or None."""
    m = STATUS_LINE.search(text or '')
    return re.sub(r'\s+', ' ', m.group(1)).strip('*` ') if m else None


def release_line(r):
    return '|'.join([str(r.get('published_at')), 'draft' if r.get('draft') else 'published',
                     'pre-release' if r.get('prerelease') else 'release', (r.get('name') or r.get('tag_name') or '').strip()])


def issue_line(it):
    return '|'.join([it['state'], str(it.get('state_reason')), (it.get('title') or '').strip()])


def is_404(e):
    return 'HTTP Error 404' in str(e)


def read(kind, args):
    """The short line for one source; 'gone' when GitHub says 404; None when the file has no Status line (not followed).
    Any other failure raises."""
    repo, what = args
    try:
        if kind == 'release':
            r, _ = patrol.gh(f'repos/{repo}/releases/tags/{urllib.parse.quote(what)}')
            return release_line(r)
        if kind == 'issue':
            it, _ = patrol.gh(f'repos/{repo}/issues/{what}')
            return issue_line(it)
        raw, _ = patrol.http(f'https://raw.githubusercontent.com/{repo}/HEAD/{what}')
        return status_line(raw)
    except RuntimeError as e:
        if is_404(e):
            return 'gone'
        raise


def compare(old, new):
    """[(url, before, after)] for every source whose line differs. A source without a line before is only recorded."""
    return [(u, old[u], v) for u, v in sorted(new.items()) if u in old and old[u] != v]


def report_text(rows, kinds_by_url, failed):
    lines = ['## Sources whose content changed', '',
             'A source that a milestone rests on has a different status, release page or title than at the last check. '
             'Read the source, then update the milestone text in data/chains.json if it no longer says what the source says. '
             'A change here does not change a stage by itself: docs/stages.md decides.', '',
             '| Kind | Source | Before | Now |', '|---|---|---|---|']
    for u, a, b in rows:
        lines.append(f"| {kinds_by_url[u][0]} | {u} | {a.replace('|', '/')} | {b.replace('|', '/')} |")
    if failed:
        lines += ['', 'Lookups that failed this run (their old lines are kept): ' + ', '.join(f'{u} ({e})' for u, e in failed)]
    return '\n'.join(lines) + '\n'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--write', action='store_true', help='save the new lines to data/source-state.json')
    ap.add_argument('--report', help='write the issue text (Markdown) here when something changed')
    ap.add_argument('--data', default=str(ROOT / 'data/chains.json'))
    ap.add_argument('--state', default=str(STATE))
    args = ap.parse_args()
    patrol.TOKEN = patrol.gh_token()
    chains = json.loads(Path(args.data).read_text(encoding='utf-8'))['chains']
    path = Path(args.state)
    old = json.loads(path.read_text(encoding='utf-8')).get('sources', {}) if path.exists() else {}
    follow = kinds(chains)
    new, failed = {}, []
    for u, (kind, a) in sorted(follow.items()):
        try:
            v = read(kind, a)
        except Exception as e:  # keep going: one failed lookup must not hide the others
            failed.append((u, str(e)[:100]))
            if u in old:
                new[u] = old[u]
            continue
        if v is not None:
            new[u] = v
    rows = compare(old, new) if old else []
    print(f'{len(follow)} sources followed, {len(new)} with a line, {len(rows)} changed, {len(failed)} lookups failed'
          + ('' if old else ' (first run: lines recorded, nothing to compare)'))
    for u, a, b in rows:
        print(f'CHANGED {u}: {a} -> {b}')
    for u, e in failed:
        print(f'lookup failed: {u}: {e}', file=sys.stderr)
    if args.write:
        doc = {'about': 'One short line per source a milestone rests on (scripts/source_change.py); the daily patrol compares against it.',
               'checked_on': datetime.now(timezone.utc).strftime('%Y-%m-%d'), 'sources': new}
        path.write_text(json.dumps(doc, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8')
    if args.report and rows:
        Path(args.report).write_text(report_text(rows, follow, failed), encoding='utf-8')
    return 1 if rows else 2 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
