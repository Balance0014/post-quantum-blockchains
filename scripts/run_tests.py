#!/usr/bin/env python3
"""Run every unit test file in tests/ (a new file runs without being listed anywhere), a few at the same time.

Each file is its own process, as before. One after the other, they took most of the data checks' 49 minutes (12-23).
Every file runs even when one fails; the output of the failed ones is printed at the end, and the exit status is 1.

  python3 -B scripts/run_tests.py [--jobs N]     N defaults to one less than the machine's processors, at least 2 and at most 4
"""
import os
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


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
    files.sort(key=lambda p: 'build_site' not in p.read_text(encoding='utf-8'))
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
