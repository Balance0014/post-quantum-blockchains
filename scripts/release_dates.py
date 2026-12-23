#!/usr/bin/env python3
"""Daily: do the milestones that cite a GitHub release or a line of chain parameters still say what the source says?

1. Release dates. A milestone whose source_url is a GitHub release (.../releases/tag/<tag>) is dated by the UTC day the
   release was published (published_at from GET /repos/{owner}/{repo}/releases/tags/{tag}), not the day its tag or
   draft was made. A few milestones cite a release for an event its notes date, such as a mainnet start; those are
   listed in EVENT_DATED with the reason and are skipped.
2. Mainnet parameter lines. A mainnet milestone whose source is a line of chainparams.cpp must point into the mainnet
   class (CMainParams): Bitcoin-derived code repeats the same setting for testnet, signet and regtest further down.

Nothing is changed here: the patrol workflow opens (or updates) one issue listing what differs, and a person fixes the
data. scripts/validate.py runs the offline part (offline_problems) on every change: a release milestone needs a date,
a line anchor needs a commit hash, and every EVENT_DATED entry must still match a milestone.

    python3 scripts/release_dates.py                       # print the comparison
    python3 scripts/release_dates.py --report dates.md     # also write the issue text when something differs

Exit status: 0 all match, 1 a difference (listed in the report), 2 a lookup failed and nothing differs.
"""
import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RELEASE_URL = re.compile(r'https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/releases/tag/([^?#]+)$')
PARAMS_URL = re.compile(r'https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/blob/([0-9a-f]{7,40})/(\S*chainparams\.cpp)#L(\d+)')
LINE_ANCHOR = re.compile(r'https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/blob/([^/]+)/\S*#L\d+')

# (chain id, milestone date, source_url): milestones dated by an event the release notes give, not by the release
EVENT_DATED = {
    # genesis time 2026-09-30 23:00 UTC is stated in the release notes; the release itself was published on 2026-10-03 (issue 17)
    ('qtcchain', '2026-09-30', 'https://github.com/qtcchain/qtc/releases/tag/v0.1.0'): 'the release notes give the genesis time, 2026-09-30 23:00 UTC; the release was published 2026-10-03',
    # Hooke's testnet time is in the release notes; the release itself was published on 2026-12-17 and has its own entry (issue 151)
    ('bnb-chain', '2026-12-21', 'https://github.com/bnb-chain/bsc/releases/tag/v1.8.3'): 'the release notes set Hooke on the Chapel testnet for 2026-12-21 06:30 UTC; the release was published 2026-12-17',
    # the lock switched on at a block height; the header of block 41,940 read from the project's node says 2026-12-17 14:47:19 UTC (issue 151)
    ('neural-engine-byte', '2026-12-17', 'https://github.com/SilasEigen/neb/releases/tag/v1.2.0'): 'the release switches the lock on at block 41,940, whose header time is 2026-12-17 14:47:19 UTC; the release was published 2026-12-11',
}


def milestones(chains):
    for c in chains:
        for m in c.get('milestones') or []:
            yield c, m


def offline_problems(chains):
    """What can be checked without the network. Returns a list of problem strings."""
    out, used = [], set()
    for c, m in milestones(chains):
        u = m.get('source_url') or ''
        if RELEASE_URL.match(u):
            if not m.get('date'):
                out.append(f"{c['id']}: milestone \"{m['name'][:60]}\" cites a GitHub release but has no date; use the UTC day it was published")
            used.add((c['id'], m.get('date'), u))
        a = LINE_ANCHOR.match(u)
        if a and not re.fullmatch(r'[0-9a-f]{7,40}', a.group(1)):
            out.append(f"{c['id']}: {u} points at a line on the branch \"{a.group(1)}\"; pin it to a commit hash, or the line moves")
    for key in EVENT_DATED:
        if key not in used:
            out.append(f'scripts/release_dates.py: EVENT_DATED entry {key} matches no milestone; remove it or fix it')
    return out


def enclosing_class(text, line):
    """The last `class CSomethingParams` that starts at or before the given line (1-based)."""
    name = None
    for i, row in enumerate(text.splitlines()[:line], 1):
        hit = re.match(r'\s*class\s+(C\w*Params)\b', row)
        if hit:
            name = hit.group(1)
    return name


def main():
    import patrol  # network helpers; imported here so validate.py can use offline_problems without them
    ap = argparse.ArgumentParser()
    ap.add_argument('--report', help='write the issue text (Markdown) here when something differs')
    ap.add_argument('--data', default=str(ROOT / 'data/chains.json'), help='chains file to check (default: data/chains.json)')
    args = ap.parse_args()
    patrol.TOKEN = patrol.gh_token()
    chains = json.loads(Path(args.data).read_text(encoding='utf-8'))['chains']
    rows, failed, n = [], [], 0
    for c, m in milestones(chains):
        u = m.get('source_url') or ''
        rel, par = RELEASE_URL.match(u), PARAMS_URL.match(u)
        if rel and (c['id'], m.get('date'), u) not in EVENT_DATED:
            n += 1
            try:
                r, _ = patrol.gh(f'repos/{rel.group(1)}/releases/tags/{rel.group(2)}')
                day = (r.get('published_at') or '')[:10]
            except Exception as e:  # report and keep going: one failed lookup must not hide the others
                failed.append((c, u, str(e)[:120]))
                continue
            ok = day == m.get('date')
            print(f"{c['id']:<18} {rel.group(1)}@{rel.group(2):<28} site: {m.get('date')}  published: {day}  {'ok' if ok else 'DIFFERS'}")
            if not ok:
                rows.append((c, m, u, f'published {day} (UTC)'))
        elif par and m.get('type') == 'mainnet':
            n += 1
            try:
                raw, _ = patrol.http(f'https://raw.githubusercontent.com/{par.group(1)}/{par.group(2)}/{par.group(3)}')
                cls = enclosing_class(raw.decode('utf-8', 'replace') if isinstance(raw, bytes) else raw, int(par.group(4)))
            except Exception as e:
                failed.append((c, u, str(e)[:120]))
                continue
            ok = cls == 'CMainParams'
            print(f"{c['id']:<18} {par.group(3)}#L{par.group(4):<6} class: {cls}  {'ok' if ok else 'NOT MAINNET'}")
            if not ok:
                rows.append((c, m, u, f'line {par.group(4)} is in {cls or "no params class"}, not CMainParams'))
    print(f'{n} milestones checked, {len(rows)} differ, {len(failed)} lookups failed')
    if args.report and rows:
        lines = ['The daily check found milestones whose date or code line does not match the source. A milestone that cites '
                 'a GitHub release is dated by the UTC day the release was published; a mainnet milestone that cites chain '
                 'parameters points into CMainParams. Fix data/chains.json (or, if the date is an event the release notes '
                 'give, add it to EVENT_DATED in scripts/release_dates.py with the reason), then close this issue.', '',
                 '| Chain | Milestone | Date on the site | Source | What the source says |', '|---|---|---|---|---|']
        for c, m, u, why in rows:
            lines.append(f"| {c['name']} | {m['name'][:80]} | {m.get('date') or '—'} | {u} | {why} |")
        if failed:
            lines += ['', 'Lookups that failed this run: ' + ', '.join(f'{u} ({err})' for _, u, err in failed)]
        Path(args.report).write_text('\n'.join(lines) + '\n', encoding='utf-8')
    for c, u, err in failed:
        print(f'lookup failed: {c["id"]} {u}: {err}', file=sys.stderr)
    return 1 if rows else 2 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
