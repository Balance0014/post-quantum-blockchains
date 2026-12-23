"""One built site for every test that only reads it. Before 23 December 2026 seventeen test files each built the whole site for
themselves, and that was 99% of the time the tests took. scripts/run_tests.py builds it once and names its folder in PQ_SITE;
a test file run by itself builds its own copy, removed when it ends. A test that needs another build (its own data, other
options) still builds that itself. Nothing may write into this folder.
"""
import atexit
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_own = None


def build(folder):
    subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(folder)], check=True, cwd=str(ROOT), stdout=subprocess.DEVNULL)


def site():
    global _own
    if os.environ.get('PQ_SITE'):
        return Path(os.environ['PQ_SITE']).resolve()
    if _own is None:
        top = tempfile.mkdtemp(prefix='pq-built-')
        atexit.register(shutil.rmtree, top, True)
        _own = Path(top) / 'post-quantum-blockchains'
        build(_own)
    return _own
