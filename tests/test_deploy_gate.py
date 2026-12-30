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
    push = text.find('git push -q origin HEAD:main')
    exact = text.find('gh workflow run pages.yml --ref main -f ref="$(git rev-parse HEAD)"')
    gate = text.find('bash scripts/patrol_prepare.sh')
    return [] if 0 <= gate < push < exact else ['patrol.yml must check the data, push it, then dispatch that commit']


def no_limit(text):
    """12-30: the check of the source links hung for over two hours; every step before the day's data goes out has a time limit."""
    steps = text.split('- name: Check and publish the patrol snapshot')[0].split('      - name: ')[1:]
    return [f'patrol.yml: no timeout-minutes on "{x.splitlines()[0][:60]}"' for x in steps if 'timeout-minutes:' not in x] or ([] if len(steps) > 10 else ['patrol.yml: its steps were not found'])


def main():
    pages, release, patrol = ((WF / f).read_text(encoding='utf-8') for f in ('pages.yml', 'release.yml', 'patrol.yml'))
    bad = pages_problems(pages) + release_problems(release) + patrol_problems(patrol) + no_limit(patrol)
    # planted faults: each must be caught
    planted = [
        ('a push to main deploys again', pages_problems(pages.replace('on:\n', 'on:\n  push:\n    branches: [main]\n', 1))),
        ('the release runs on main instead of a tag', release_problems(release.replace("tags: ['v*']", 'branches: [main]', 1))),
        ('the release no longer passes the tag', release_problems(release.replace('-f ref="$GITHUB_REF_NAME"', '', 1))),
        ('the patrol data check is missing', patrol_problems(patrol.replace('bash scripts/patrol_prepare.sh', 'true', 1))),
        ('the patrol no longer deploys its data', patrol_problems(patrol.replace('gh workflow run pages.yml --ref main', 'true', 1))),
        ('a step of the patrol can hang for hours', no_limit(patrol.replace('        timeout-minutes: 40\n', '', 1))),
    ]
    bad += [f'planted fault not caught: {what}' for what, found in planted if not found]
    for b in bad:
        print('FAIL', b)
    print('ok   deploy gate: Website runs only by hand, from a version tag (release.yml) or after the patrol' if not bad else '')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
