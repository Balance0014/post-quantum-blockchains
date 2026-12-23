#!/usr/bin/env python3
"""The deploy gate (12-10, release process step 7): a merge to main never deploys the website.
- .github/workflows/pages.yml (Website) is started only by hand or by another workflow: its one trigger is workflow_dispatch;
- .github/workflows/release.yml runs on a version tag (v*) and starts Website with ref=<the tag>;
- .github/workflows/patrol.yml starts Website after it publishes the day's chain data.
Each rule is also tried against a planted fault (a push trigger added back, the tag trigger gone), which must fail."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WF = ROOT / '.github' / 'workflows'


def triggers(text):
    """The trigger block of a workflow file: the keys directly under `on:` and their raw text."""
    m = re.search(r'^on:\s*\n((?:[ \t]+.*\n|\s*\n)*)', text, re.M)
    if not m:
        return {}, ''
    block = m.group(1)
    return {k: True for k in re.findall(r'^  ([a-z_]+):', block, re.M)}, block


def pages_problems(text):
    keys, _ = triggers(text)
    return [] if set(keys) == {'workflow_dispatch'} else [f'pages.yml is started by {sorted(keys)}, not only workflow_dispatch']


def release_problems(text):
    keys, block = triggers(text)
    out = []
    if set(keys) != {'push'} or not re.search(r"tags:\s*\[\s*'v\*'\s*\]", block) or re.search(r'branches', block):
        out.append("release.yml must run on a pushed version tag (tags: ['v*']) and nothing else")
    if not re.search(r'gh workflow run pages\.yml\b.*--ref main.*-f ref="\$GITHUB_REF_NAME"', text):
        out.append('release.yml must start pages.yml from main with ref=<the tag>')
    return out


def patrol_problems(text):
    # 12-22: two publish steps, the full one and the block-data-only one (when the full checks fail); each starts the site build
    n = len(re.findall(r'gh workflow run pages\.yml --ref main', text))
    bad = [] if n >= 2 else [f'patrol.yml starts pages.yml from {n} of its 2 publish steps (the full data, the block data alone)']
    # 12-23 (issue #152): the block-data-only step must make the generated files again before validate.py compares them
    alone = text[text.find('cp data/network.json'):]
    if not 0 <= alone.find('scripts/export.py') < alone.find('scripts/validate.py'):
        bad.append('patrol.yml publishes the block data alone without running scripts/export.py before scripts/validate.py')
    return bad


def main():
    pages, release, patrol = ((WF / f).read_text(encoding='utf-8') for f in ('pages.yml', 'release.yml', 'patrol.yml'))
    bad = pages_problems(pages) + release_problems(release) + patrol_problems(patrol)
    # planted faults: each must be caught
    planted = [
        ('a push to main deploys again', pages_problems(pages.replace('on:\n', 'on:\n  push:\n    branches: [main]\n', 1))),
        ('the release runs on main instead of a tag', release_problems(release.replace("tags: ['v*']", 'branches: [main]', 1))),
        ('the release no longer passes the tag', release_problems(release.replace('-f ref="$GITHUB_REF_NAME"', '', 1))),
        ('the block data alone goes out with stale generated files', patrol_problems(patrol.replace('python3 -B scripts/export.py > /dev/null', 'true'))),
        ('the patrol no longer deploys its data', patrol_problems(patrol.replace('gh workflow run pages.yml --ref main', 'true', 1))),
    ]
    bad += [f'planted fault not caught: {what}' for what, found in planted if not found]
    for b in bad:
        print('FAIL', b)
    print('ok   deploy gate: Website runs only by hand, from a version tag (release.yml) or after the patrol' if not bad else '')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
