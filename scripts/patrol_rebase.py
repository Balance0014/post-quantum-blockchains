#!/usr/bin/env python3
"""Reapply a checked patrol to the newest main if a person merged during the read (issue #198).

Keep editorial content from main, retain one whole market snapshot, reread changed probes, and use the same
gate as the first push. Retry at most three times without a force-push.
"""
import json
import subprocess
import sys
from pathlib import Path

import rank

NET = 'data/network.json'
# what the patrol reads from outside. Everything else in its commit is made from these and from main (patrol_prepare.sh)
READ = [NET, 'data/usage.json', 'data/usage-state.json', 'data/market_cap.json', 'data/authority-candidates.json', 'data/source-state.json', 'data/content-state.json',
        'data/attention/wiki_monthly.json', 'data/source-archive.json']
MADE = ['data/chains.json', 'data/og-published.json', 'data/page-dates.json', 'README.md', 'README.zh-CN.md',
        'data/projects.csv', 'data/signature-sizes.csv', 'docs/projects.md', 'docs/signature-sizes.md',
        'charts/deployment-timeline.svg', 'charts/algorithm-map.svg', 'scripts/site/og.png', 'scripts/site/og-zh.png', 'scripts/site/og.json']
GONE = object()
AGAIN = 'python3 -B scripts/patrol.py --no-changes-file --only '
PREPARE = 'bash scripts/patrol_prepare.sh'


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


def sh(cmd):
    return subprocess.run(cmd, shell=True).returncode


def git(*a, check=True):
    r = subprocess.run(['git', *a], capture_output=True, text=True, encoding='utf-8')
    if check and r.returncode:
        sys.exit(f'git {" ".join(a)}: {r.stderr.strip()}')
    return r


def at(commit, path):
    r = git('show', f'{commit}:{path}', check=False)
    return json.loads(r.stdout) if r.returncode == 0 else GONE


def once(ours, base):
    """One try on the newest main: 'pushed', 'same' (main has it all), 'red' (the checks failed) or 'moved'."""
    git('fetch', '-q', 'origin', 'main')
    git('checkout', '-q', '-f', '--detach', 'FETCH_HEAD')
    again = []
    for p in READ:
        patrol, main = at(ours, p), at('HEAD', p)
        if p == NET:
            new = main
            if main.get('checked_at_utc', '') <= patrol.get('checked_at_utc', ''):
                new, again = block_data(at(base, 'data/chains.json'), at('HEAD', 'data/chains.json'), patrol, main)
        elif p == 'data/market_cap.json':
            old = at(base, p)
            new = patrol if main == old else max((main, patrol), key=lambda snapshot: snapshot['queried_at_utc'])
        else:
            new = merge(at(base, p), patrol, main)
        if new is not main and new is not GONE and new != main:
            Path(p).write_text(json.dumps(new, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    if again:
        print('read again on the new main:', ', '.join(again), flush=True)
        if sh(AGAIN + ','.join(again)):
            return 'red'
    rank.sync_ranks(json.loads(Path('data/market_cap.json').read_text(encoding='utf-8')))
    if sh(PREPARE):
        return 'red'
    git('add', *(p for p in (READ + MADE) if Path(p).exists()))
    if git('diff', '--cached', '--quiet', check=False).returncode == 0:
        return 'same'
    git('commit', '-q', '-m', git('log', '-1', '--format=%B', ours).stdout.strip())
    return 'pushed' if git('push', '-q', 'origin', 'HEAD:main', check=False).returncode == 0 else 'moved'


def publish():
    ours = git('rev-parse', 'HEAD').stdout.strip()
    base = git('rev-parse', 'HEAD^').stdout.strip()
    for i in range(3):
        got = once(ours, base)
        print(f'patrol on main {git("rev-parse", "--short", "FETCH_HEAD").stdout.strip()}, try {i + 1}: {got}', flush=True)
        if got in ('pushed', 'same'):
            return 'full'
        if got == 'red':
            break
    return 'none'


if __name__ == '__main__':
    state = publish()
    print(f'state={state}')
    sys.exit(state != 'full')
