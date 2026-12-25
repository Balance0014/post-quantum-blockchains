#!/usr/bin/env python3
"""Run every unit test file in tests/ (a new file runs without being listed anywhere), a few at the same time.

Each file is its own process, as before. One after the other, they took most of the data checks' 49 minutes (12-23).
Every file runs even when one fails; the output of the failed ones is printed at the end, and the exit status is 1.

  python3 -B scripts/run_tests.py [--jobs N] [--share I/N]

--jobs defaults to one less than the machine's processors (all of them in the cloud), at least 2 and at most 4.
--share I/N (12-25) runs the I-th of N shares, for N machines side by side: until then one machine ran them all in 11 to 20 minutes,
the longest wait of a round. The shares come from the file names and SECONDS alone, so every machine works out the same ones, and
together they hold every run once (tests/test_run_tests.py). A file in PARTS is one run per test: each of its tests builds a site.
"""
import os
import re
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PARTS = {'test_listing_flip.py'}
# what a run takes in the cloud (seconds, 25 December); only used to even out the shares and to start the long ones first. Others: 2
SECONDS = {'test_page_dates.py': 285, 'test_address_check.py': 170, 'test_x_counts.py': 165, 'test_listing_flip.py': 150, 'test_changes_page.py': 145,
           'test_share_fresh.py': 19, 'test_chain_slots.py': 16, 'test_seo_head.py': 7, 'test_new_proposals.py': 5}


def seconds(r):
    return SECONDS.get(r[0].name, 2)


def runs(files):
    """What there is to run, longest first: (file, None), or (file, 'Class.test') for each test of a file in PARTS."""
    out = []
    for p in files:
        cls, parts = None, []
        if p.name in PARTS:
            for c, t in re.findall(r'^class (\w+)\(|^    def (test_\w+)\(', p.read_text(encoding='utf-8'), re.M):
                cls = c or cls
                if t:
                    parts.append((p, '%s.%s' % (cls, t)))
        out += parts or [(p, None)]
    return sorted(out, key=lambda r: (-seconds(r), r[0].name, r[1] or ''))


def share(todo, i, n):
    """The i-th of n shares: each run, longest first, goes to the share that has the least to do so far."""
    shares, load = [[] for _ in range(n)], [0] * n
    for r in todo:
        k = load.index(min(load))
        shares[k].append(r)
        load[k] += seconds(r)
    return shares[i - 1]


def run(r):
    path, part = r
    start = time.time()
    p = subprocess.run([sys.executable, '-B', str(path)] + ([part] if part else []), cwd=str(ROOT), stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    name = path.name + (' ' + part if part else '')
    print('%s %5.0fs %s' % ('ok  ' if p.returncode == 0 else 'FAIL', time.time() - start, name), flush=True)
    return name, p.returncode, p.stdout.decode('utf-8', 'replace')


def main(argv, folder=None):
    if not os.environ.get('CI') and hasattr(os, 'nice'):
        os.nice(15)  # on somebody's own computer the tests give way to everything else
    jobs = int(argv[argv.index('--jobs') + 1]) if '--jobs' in argv else max(2, min(4, (os.cpu_count() or 2) - (0 if os.environ.get('CI') else 1)))
    files = sorted((folder or ROOT / 'tests').glob('test_*.py'))
    if not files:
        print('no test files found')
        return 1
    todo, part = runs(files), ''
    if '--share' in argv:
        i, n = map(int, argv[argv.index('--share') + 1].split('/'))
        if not 1 <= i <= n:
            print('--share %d/%d: no such share' % (i, n))
            return 1
        whole, todo = len(todo), share(todo, i, n)
        part = ' (share %d of %d; %d in all)' % (i, n, whole)
    with tempfile.TemporaryDirectory(prefix='pq-built-') as top, ThreadPoolExecutor(jobs) as pool:
        if folder is None and not os.environ.get('PQ_SITE'):
            # one built site for every test that only reads it (tests/built.py); in the cloud the checks have just built _site
            shared = ROOT / '_site'
            if not (os.environ.get('CI') and (shared / 'index.html').is_file()):
                shared = Path(top) / 'post-quantum-blockchains'
                subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(shared)], cwd=str(ROOT), check=True, stdout=subprocess.DEVNULL)
            os.environ['PQ_SITE'] = str(shared)
        done = list(pool.map(run, todo))
    bad = [d for d in done if d[1]]
    for name, code, out in bad:
        print('\n===== %s (exit %s)\n%s' % (name, code, out))
    print('%d test runs%s, %d failed%s' % (len(done), part, len(bad), ': ' + ', '.join(b[0] for b in bad) if bad else ''))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
