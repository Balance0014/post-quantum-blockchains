#!/usr/bin/env python3
"""Run every unit test file in tests/ (a new file runs without being listed anywhere), a few at the same time.

Each file is its own process, as before. One after the other, they took most of the data checks' 49 minutes (12-23).
Every file runs even when one fails; the output of the failed ones is printed at the end, and the exit status is 1.

  python3 -B scripts/run_tests.py [--jobs N] [--part 1/2]     N defaults to one less than the machine's processors, at least 2 and at most 4

--part K/N runs every N-th file, from the K-th on: the data checks run the two halves on two machines (0.7.44), and the parts together are
every file.
"""
import os
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


# the files that build whole sites of their own, the slowest first (19, 14, 6, 11 and 7 minutes side by side on one machine, 26 December), so that
# the two halves share them
SLOW = ['test_listing_flip.py', 'test_page_dates.py', 'test_changes_page.py', 'test_x_counts.py', 'test_address_check.py']


def run(path):
    start = time.time()
    p = subprocess.run([sys.executable, '-B', str(path)], cwd=str(ROOT), stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    print('%s %5.0fs %s' % ('ok  ' if p.returncode == 0 else 'FAIL', time.time() - start, path.name), flush=True)
    return path.name, p.returncode, p.stdout.decode('utf-8', 'replace')


def main(argv, folder=None):
    if not os.environ.get('CI') and hasattr(os, 'nice'):
        os.nice(15)  # on somebody's own computer the tests give way to everything else
    jobs = int(argv[argv.index('--jobs') + 1]) if '--jobs' in argv else max(2, min(4, (os.cpu_count() or 2) - 1))
    files = sorted((folder or ROOT / 'tests').glob('test_*.py'))
    if not files:
        print('no test files found')
        return 1
    # the files that build a whole site go first, so that none of them is left running alone at the end
    files.sort(key=lambda p: (SLOW.index(p.name) if p.name in SLOW else len(SLOW), 'build_site' not in p.read_text(encoding='utf-8')))
    if '--part' in argv:
        k, n = map(int, argv[argv.index('--part') + 1].split('/'))
        assert 1 <= k <= n, 'no such part'
        files = files[k - 1::n]
    with tempfile.TemporaryDirectory(prefix='pq-built-') as top, ThreadPoolExecutor(jobs) as pool:
        if folder is None and not os.environ.get('PQ_SITE'):
            # one built site for every test that only reads it (tests/built.py); in the cloud the checks have just built _site
            shared = ROOT / '_site'
            if not (os.environ.get('CI') and (shared / 'index.html').is_file()):
                shared = Path(top) / 'post-quantum-blockchains'
                subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(shared)], cwd=str(ROOT), check=True, stdout=subprocess.DEVNULL)
            os.environ['PQ_SITE'] = str(shared)
        done = list(pool.map(run, files))
    bad = [d for d in done if d[1]]
    for name, code, out in bad:
        print('\n===== %s (exit %s)\n%s' % (name, code, out))
    print('%d test files, %d failed%s' % (len(done), len(bad), ': ' + ', '.join(b[0] for b in bad) if bad else ''))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
