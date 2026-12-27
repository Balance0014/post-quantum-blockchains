#!/usr/bin/env python3
"""Publish the daily patrol's commit when main moved while it ran (issue #198, 27 December 2026).

The patrol reads for about two hours. On 26 December version 0.7.44 was merged in that time, `git pull --rebase` met a
conflict in data/page-dates.json, a file both sides generate, and the whole day's data was lost. A text merge of generated
files is the wrong tool, so this does not use one. Run in a checkout whose HEAD is the patrol's one commit; it then:

1. takes the new main as it is, with every word a person wrote in it;
2. puts what the patrol read (READ) into it field by field: a field changes only where the patrol changed it and main did
   not. Where both changed a field, main's value stays. A chain that is new on main, or whose endpoint or repositories
   main changed, is read again there: the patrol did not read it, or read the old one;
3. makes every other file the patrol commits again from that data (ranks in chains.json, README, tables, charts, share
   image, page dates) and runs the checks of a pull request on the result (scripts/main_checks.sh);
4. pushes; when main moved again it starts over, three times at most. When the checks fail on the new main the block data
   goes out alone, as it does on any other day.

It never merges a line of text and never force-pushes. The last line it prints, also written to $GITHUB_OUTPUT, is
state=full (all of it is on main), state=net (the block data alone) or state=none.

  python3 -B scripts/patrol_rebase.py [--net] [--log FILE]     --net: the commit holds the block data alone"""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

NET = 'data/network.json'
# what the patrol reads from outside. Everything else in its commit is made from these and from main (REGEN, main_checks.sh)
READ = [NET, 'data/market_cap.json', 'data/authority-candidates.json', 'data/source-state.json', 'data/content-state.json',
        'data/attention/wiki_monthly.json', 'data/source-archive.json']
MADE = ['data/chains.json', 'data/og-published.json', 'data/page-dates.json', 'tests/density_baseline.json', 'README.md', 'README.zh-CN.md',
        'data/projects.csv', 'data/signature-sizes.csv', 'docs/projects.md', 'docs/signature-sizes.md',
        'charts/deployment-timeline.svg', 'charts/algorithm-map.svg', 'scripts/site/og.png', 'scripts/site/og-zh.png', 'scripts/site/og.json']
GONE = object()
FONTS = 'sudo apt-get install -y -qq fonts-noto-cjk fonts-inter > /dev/null'
IMAGE = 'python3 -B scripts/og_image.py --check || { ' + FONTS + '; CHROME="$(command -v google-chrome || command -v chromium)" python3 -B scripts/og_image.py; }'
AGAIN = 'python3 -B scripts/patrol.py --no-changes-file --only '
REGEN = {False: ['python3 -B scripts/rank.py --sync', 'python3 -B scripts/export.py > /dev/null', IMAGE], True: ['python3 -B scripts/export.py > /dev/null']}
CHECK = {False: 'OG_RECORD=1 bash scripts/main_checks.sh', True: 'python3 -B scripts/validate.py'}


def keyed(x):
    """A list of records as {id: record} when each has its own id (or url), else None."""
    for k in ('id', 'url'):
        if isinstance(x, list) and x and all(isinstance(i, dict) and isinstance(i.get(k), str) for i in x) and len({i[k] for i in x}) == len(x):
            return {i[k]: i for i in x}
    return None


def merge(base, patrol, main):
    """main, with each field the patrol changed since base and main did not."""
    if patrol == base or patrol == main:
        return main
    if main == base:
        return patrol
    if all(isinstance(x, dict) for x in (base, patrol, main)):
        out = {}
        for k in [*main, *(k for k in patrol if k not in main)]:
            v = merge(base.get(k, GONE), patrol.get(k, GONE), main.get(k, GONE))
            if v is not GONE:
                out[k] = v
        return dict(sorted(out.items())) if list(main) == sorted(main) else out
    b, p, m = keyed(base), keyed(patrol), keyed(main)
    if b is not None and p is not None and m is not None:
        return list(merge(b, p, m).values())
    return main


def block_data(base_chains, main_chains, patrol, main):
    """network.json for main's chains, a chain's reading always whole: the patrol's, and the ids of the chains it does not hold for main."""
    asks = lambda doc: {c['id']: [c.get(k) for k in ('network', 'code', 'watch')] for c in doc['chains']}
    was, now = asks(base_chains), asks(main_chains)
    again = [i for i in now if i not in patrol['chains'] or was.get(i) != now[i]]
    return {**patrol, 'chains': {i: patrol['chains'].get(i) or main['chains'].get(i) or {} for i in now}}, again


def sh(cmd, log=None):
    if not log:
        return subprocess.run(cmd, shell=True).returncode
    with open(log, 'w', encoding='utf-8') as f:
        return subprocess.run(cmd, shell=True, stdout=f, stderr=subprocess.STDOUT).returncode


def git(*a, check=True):
    r = subprocess.run(['git', *a], capture_output=True, text=True, encoding='utf-8')
    if check and r.returncode:
        sys.exit(f'git {" ".join(a)}: {r.stderr.strip()}')
    return r


def at(commit, path):
    r = git('show', f'{commit}:{path}', check=False)
    return json.loads(r.stdout) if r.returncode == 0 else GONE


def once(ours, base, net, log):
    """One try on the newest main: 'pushed', 'same' (main has it all), 'red' (the checks failed) or 'moved'."""
    git('fetch', '-q', 'origin', 'main')
    git('checkout', '-q', '-f', '--detach', 'FETCH_HEAD')
    again = []
    for p in [NET] if net else READ:
        patrol, main = at(ours, p), at('HEAD', p)
        if p == NET:
            new, again = block_data(at(base, 'data/chains.json'), at('HEAD', 'data/chains.json'), patrol, main)
        else:
            new = merge(at(base, p), patrol, main)
        if new is not main and new is not GONE and new != main:
            Path(p).write_text(json.dumps(new, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    if again:
        print('read again on the new main:', ', '.join(again), flush=True)
        sh(AGAIN + ','.join(again))
    if any(sh(c) for c in REGEN[net]) or sh(CHECK[net], log):
        return 'red'
    git('add', *(p for p in (READ + MADE) if Path(p).exists()))
    if git('diff', '--cached', '--quiet', check=False).returncode == 0:
        return 'same'
    git('commit', '-q', '-m', git('log', '-1', '--format=%B', ours).stdout.strip() + (' (block data only)' if net else ''))
    return 'pushed' if git('push', '-q', 'origin', 'HEAD:main', check=False).returncode == 0 else 'moved'


def publish(net=False, log=None):
    ours = git('rev-parse', 'HEAD').stdout.strip()
    base = git('rev-parse', 'HEAD^').stdout.strip()
    for only_net in ([True] if net else [False, True]):
        for i in range(3):
            got = once(ours, base, only_net, None if only_net else log)
            print(f'{"block data" if only_net else "all data"} on main {git("rev-parse", "--short", "FETCH_HEAD").stdout.strip()}, try {i + 1}: {got}', flush=True)
            if got in ('pushed', 'same'):
                return 'net' if only_net else 'full'
            if got == 'red':
                break
    return 'none'


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--net', action='store_true')
    ap.add_argument('--log', help='write what the checks print to this file')
    a = ap.parse_args()
    state = publish(a.net, a.log)
    print(f'state={state}')
    if os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as f:
            f.write(f'state={state}\n')
