#!/usr/bin/env python3
"""Which browser tests a pull request needs, by what it changes (.github/workflows/e2e.yml asks before it starts any browser).

  small   sentences of a few chains (browser_scope.py), or only files no page is made from: one phone browser
  text    data, documents, pictures: every test in Chromium, and in Safari's and Firefox's engines every test about room on the screen (a word
          that wraps, a page that slides sideways). What a press does is the same code as on main, so it is asked of one engine only
  again   the whole matrix has finished on an earlier push of this pull request and no code of a page changed since: only what was red there,
          the test files changed since, and, when a text changed too, the browsers of "text"; when that is nothing, one phone browser
  full    everything else, and everything unclear: the whole matrix

A page's code is scripts/site/, every script build_site.py and og_cards.py import (found by following the imports, so a new one counts by
itself) and the shared files of tests/e2e.

What was left out and why is written on the run's page and as a notice, so "gh run view <id>" shows it.

  python3 -B scripts/browser_plan.py --base SHA --head SHA [--repo O/R --branch B --run ID] [--tree-out FILE]     in the workflow
  python3 -B scripts/browser_plan.py --tier full|text                                                            by hand"""
import ast
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import browser_scope

ROOT = Path(__file__).resolve().parent.parent
# name: engine, projects, machines. The shares follow the minutes measured on 26 December (four workers a job), about 8 to 15 each: a file
# named in FOUR in tests/e2e/playwright.config.js runs in en-desktop, zh-phone, firefox-zh-desktop and webkit-en-iphone only, so those
# four are the long ones; the other four hold the tests about room. WebKit's two projects stay in one group in the whole matrix: its Back
# tests failed when they were split apart (16 December).
GROUPS = {
    'chromium en-desktop': ('chromium', ['en-desktop'], 3),
    'chromium zh-phone': ('chromium', ['zh-phone'], 2),
    'chromium en-phone and zh-desktop': ('chromium', ['en-phone', 'zh-desktop'], 2),
    'webkit': ('webkit', ['webkit-en-iphone', 'webkit-zh-iphone'], 7),
    'firefox en-desktop': ('firefox', ['firefox-en-desktop'], 1),
    'firefox zh-desktop': ('firefox', ['firefox-zh-desktop'], 3),
}
ROOM = {'webkit zh-iphone': ('webkit', ['webkit-zh-iphone'], 3)}  # WebKit's half of the tests about room
TEXT = ['chromium en-desktop', 'chromium zh-phone', 'chromium en-phone and zh-desktop', 'webkit zh-iphone', 'firefox en-desktop']
FINER = {'chromium en-desktop': 5, 'chromium zh-phone': 3, 'chromium en-phone and zh-desktop': 4, 'firefox en-desktop': 2}  # outside the whole matrix there are machines to spare: 18 minutes for the longest of these on 31 December
LEAST = ['chromium zh-phone']  # no push goes without a browser
EXTRA = {('chromium en-desktop', 2): {'speed': True}, ('chromium en-phone and zh-desktop', 1): {'html': True}}  # what else a job does
JUDGE = {'.github/workflows/e2e.yml', 'scripts/browser_plan.py', 'scripts/browser_scope.py'}  # a change of the rule itself is not judged by the rule
WORDS = re.compile(r'(?:data|docs|charts|badges|research|examples|schema|assets|archive|LICENSES|\.github/ISSUE_TEMPLATE)/.+|[A-Z][\w.-]*\.md|CITATION\.cff|LICENSE'
                   r'|scripts/site/og(?:-zh)?\.png|scripts/site/og\.json|tests/(?!e2e/).+(?<!\.py)')
APART = re.compile(r'tests/[\w.-]+\.py|\.github/workflows/[\w.-]+|\.github/dependabot\.yml|\.oxlintrc\.json|\.gitignore|tests/e2e/README[\w.-]*\.md')
SPEC = re.compile(r'tests/e2e/([\w-]+\.spec\.js)')
TREE = 'browser-tests-tree'  # the artifact that says which files a run tested
ERRORS = (OSError, subprocess.CalledProcessError, ValueError, KeyError, TypeError, SyntaxError)


def makers(root=ROOT):
    """The Python files a page is made by: build_site.py, og_cards.py and what they import, however deep."""
    seen, todo = set(), ['build_site', 'og_cards', 'serve_site', 'shrink_archive']
    while todo:
        m = todo.pop()
        p = Path(root) / 'scripts' / f'{m}.py'
        if m in seen or not p.is_file():
            continue
        seen.add(m)
        for n in ast.walk(ast.parse(p.read_text(encoding='utf-8'))):
            names = [a.name for a in n.names] if isinstance(n, ast.Import) else [n.module or ''] if isinstance(n, ast.ImportFrom) else []
            todo += [x.split('.')[0] for x in names]
    return {f'scripts/{m}.py' for m in seen}


def kind(file, made_by):
    """page: code of a page, or unclear. spec: one test file. text: what pages say. apart: no page is made from it."""
    if file in JUDGE or file in made_by:
        return 'page'
    if SPEC.fullmatch(file):
        return 'spec'
    if WORDS.fullmatch(file):
        return 'text'
    if APART.fullmatch(file):
        return 'apart'
    # a script nothing of the build imports; one that is gone cannot be followed, so it counts as a page's
    return 'apart' if re.fullmatch(r'scripts/\w+\.(py|sh)', file) and (ROOT / file).is_file() else 'page'


def sort_out(files, made_by):
    out = {'page': [], 'spec': [], 'text': [], 'apart': []}
    for f in files:
        out[kind(f, made_by)].append(f)
    return out


def jobs(names, whole=False):
    """The matrix rows of these groups, in the order of GROUPS; never more machines than the whole matrix takes."""
    out = []
    for name, (engine, projects, n) in {**GROUPS, **ROOM}.items():
        if name not in names:
            continue
        n = n if whole else FINER.get(name, n)
        flags = ' '.join(f'--project={p}' for p in projects)
        for k in range(1, n + 1):
            job = f'{name} {k}/{n}' if n > 1 else name
            out.append({'id': job, 'engine': engine, 'args': flags + (f' --shard={k}/{n}' if n > 1 else ''), **EXTRA.get((name, k), {})})
    return out if whole or len(out) <= len(FULL) else jobs(names, True)


FULL = [j['id'] for j in jobs(GROUPS, True)]


def specs_elsewhere(specs, names):
    """The changed test files in every project the groups leave out: a test is judged in all the browsers it is written for."""
    ran = {p for g, (_, ps, _) in {**GROUPS, **ROOM}.items() if g in names for p in ps}
    files = ' '.join(sorted(SPEC.fullmatch(s)[1] for s in specs if (ROOT / s).is_file()))
    out = []
    for engine in ('chromium', 'webkit', 'firefox'):
        left = [p for g in GROUPS.values() if g[0] == engine for p in g[1] if p not in ran]
        if left and files:
            out.append({'id': f'{engine}, the changed test files', 'engine': engine, 'args': ' '.join(f'--project={p}' for p in left) + f' --pass-with-no-tests {files}'})
    return out


def group_of(job):
    return re.sub(r' \d+/\d+$', '', job)


def with_html(rows):
    """One of the jobs also asks the W3C's HTML checker."""
    return rows if any(r.get('html') for r in rows) else [{**rows[0], 'html': True}, *rows[1:]]


def plan(changed, small=False, since=None, made_by=None):
    """(tier, matrix rows, why). changed: the files of the pull request; since: (files changed since the last finished whole matrix, the ids of
    its red jobs, its run id), or None."""
    made_by = makers() if made_by is None else made_by
    pr = sort_out(changed, made_by)
    if small:
        return 'small', with_html(jobs(LEAST)), 'a few sentences changed'
    if changed and not (pr['page'] or pr['spec'] or pr['text']):
        return 'small', with_html(jobs(LEAST)), 'no page is made from the changed files'
    if since:
        files, red, run = since
        d = sort_out(files, made_by)
        if not d['page']:
            names = {group_of(r) for r in red} | (set(TEXT) if d['text'] else set())
            if 'webkit' in names:
                names.discard('webkit zh-iphone')
            why = f'the whole matrix finished in run {run} and no code of a page changed since; '
            why += f'red there: {", ".join(sorted(red))}' if red else 'nothing was red there'
            why += '; texts changed since' if d['text'] else ''
            why += f'; test files changed since: {len(d["spec"])}' if d['spec'] else ''
            rows = jobs(names) + specs_elsewhere(d['spec'], names) or jobs(LEAST)
            return 'again', with_html(rows), why
    if pr['page'] or not changed:
        shown = ', '.join(pr['page'][:3]) + (f' and {len(pr["page"]) - 3} more' if len(pr['page']) > 3 else '')
        return 'full', jobs(GROUPS, True), f'code of a page changed: {shown}' if pr['page'] else 'the changed files are not known'
    return 'text', jobs(TEXT) + specs_elsewhere(pr['spec'], TEXT), 'only texts, data and pictures changed' + (', and test files' if pr['spec'] else '')


def tree():
    """{file: blob} of the checked-out commit, the archive apart (a new version adds hundreds of files and changes none)."""
    raw = subprocess.check_output(['git', 'ls-tree', '-r', '-z', 'HEAD'], cwd=str(ROOT)).decode()
    return {p: meta.split()[2] for meta, p in (x.split('\t', 1) for x in raw.split('\0') if x) if not p.startswith('archive/')}


def gh(*args):
    return json.loads(subprocess.check_output(['gh', 'api', *args]))


def last_whole(repo, branch, now, mine):
    """The newest earlier run of this branch whose whole matrix finished: (files changed since, red job ids, run id). None when there is none."""
    runs = gh('--method', 'GET', f'repos/{repo}/actions/workflows/e2e.yml/runs', '-f', f'branch={branch}', '-f', 'event=pull_request', '-f', 'per_page=30')['workflow_runs']
    for r in runs:
        if str(r['id']) == str(now) or r['head_repository']['full_name'] != repo:
            continue
        done = {j['name'][5:-1]: j['conclusion'] for j in gh(f'repos/{repo}/actions/runs/{r["id"]}/jobs?per_page=100')['jobs'] if j['name'].startswith('e2e (')}
        if not all(done.get(i) in ('success', 'failure') for i in FULL):  # cut off, or not the whole matrix
            continue
        with tempfile.TemporaryDirectory() as d:
            if subprocess.run(['gh', 'run', 'download', str(r['id']), '-R', repo, '-n', TREE, '-D', d]).returncode:
                return None
            then = json.loads((Path(d) / 'tree.json').read_text(encoding='utf-8'))
        return sorted(f for f in {*then, *mine} if then.get(f) != mine.get(f)), [i for i in FULL if done[i] == 'failure'], r['id']
    return None


def report(tier, rows, why):
    """What ran and what was left out, for a reader of the run: markdown, and one line."""
    ran = [r['id'] for r in rows]
    covered = {group_of(i) for i in ran}
    left = [] if tier == 'full' else [g for g in GROUPS if g not in covered]
    if 'webkit zh-iphone' in covered:
        left = ['webkit en-iphone' if g == 'webkit' else g for g in left]
    what = f'{len(rows)} test jobs (the whole matrix is {len(FULL)})'
    line = f'{tier}: {what}, because {why}.' + (f' Not run: {"; ".join(left)}.' if left else '')
    md = f'## Which browser tests ran\n\n{line}\n' + ''.join(f'\n- {i}' for i in ran)
    return md + '\n\nThe rule: scripts/browser_plan.py. The whole matrix by hand: gh workflow run e2e.yml --ref (branch)\n', line


def read(opt):
    """(tier, rows, why) of the checked-out merge of a pull request."""
    base, head = opt('--base'), opt('--head')
    if not all(re.fullmatch(r'[0-9a-f]{40}', s) for s in (base, head)):
        raise ValueError('no base or head')
    merge, *parents = subprocess.check_output(['git', 'rev-list', '--parents', '-n', '1', 'HEAD'], cwd=str(ROOT)).decode().split()
    if parents != [base, head]:
        raise ValueError('the checked-out commit is not the merge of the pull request')
    raw = subprocess.check_output(['git', 'diff', '--name-only', '--no-renames', '-z', base, merge], cwd=str(ROOT)).decode()
    try:
        small = browser_scope.small(base, head)
    except ERRORS:
        small = False
    since = None
    if opt('--repo') and not small:
        try:
            since = last_whole(opt('--repo'), opt('--branch'), opt('--run'), tree())
        except ERRORS as e:
            print(f'the earlier runs cannot be read, so none is counted on: {e}', file=sys.stderr)
    return plan([f for f in raw.split('\0') if f], small, since)


def main(argv):
    opt = lambda k: argv[argv.index(k) + 1] if k in argv else ''  # noqa: E731
    try:
        if opt('--tier'):
            tier, rows, why = ('text', jobs(TEXT), 'asked for by hand') if opt('--tier') == 'text' else ('full', jobs(GROUPS, True), 'asked for by hand')
        else:
            tier, rows, why = read(opt)
    except ERRORS as e:
        tier, rows, why = 'full', jobs(GROUPS, True), f'the change could not be read ({e})'
    if opt('--tree-out'):
        Path(opt('--tree-out')).write_text(json.dumps(tree()), encoding='utf-8')
    md, line = report(tier, rows, why)
    for name, text in (('GITHUB_STEP_SUMMARY', md + '\n'), ('GITHUB_OUTPUT', f'tier={tier}\nmatrix={json.dumps({"include": rows})}\n')):
        if os.environ.get(name):
            with open(os.environ[name], 'a', encoding='utf-8') as f:
                f.write(text)
    print(f'::notice title=Which browser tests ran::{line}')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
