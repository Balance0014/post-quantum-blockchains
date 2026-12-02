"""scripts/density.py: the repeated-phrase check finds one fact written in two blocks, ignores the credit line, and the
baseline fails a page that gets denser (python3 -B tests/test_density.py)."""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import density  # noqa: E402

PAGE = '''<html><body><main>
<p>Keys made before the fork use the legacy parameter set, broken in 2022.</p>
<p>Timeline: the legacy parameter set, broken in 2022, by a classical attack.</p>
<div class="crd mono">example.org/chains/x/ · data v0.6 · checked 2 Dec 2026</div>
<div class="crd mono">example.org/chains/x/ · data v0.6 · checked 2 Dec 2026</div>
</main></body></html>'''


class Phrases(unittest.TestCase):
    def test_shared_phrase_found_once_and_credit_line_ignored(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'index.html'
            f.write_text(PAGE, encoding='utf-8')
            r = density.check_page(f, 'en')
        self.assertEqual(r['phrases'], ['the legacy parameter set, broken in 2022'])

    def test_baseline_fails_a_denser_page(self):
        with tempfile.TemporaryDirectory() as d:
            site = Path(d)
            (site / 'index.html').write_text(PAGE, encoding='utf-8')
            base = site / 'base.json'
            base.write_text(json.dumps({'en /': {'long': 9, 'repeated': 9, 'phrases': 0}}), encoding='utf-8')
            run = subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/density.py'), '--site', str(site), '--pages', 'home',
                                  '--baseline', str(base)], capture_output=True, text=True)
        self.assertEqual(run.returncode, 1, run.stdout)
        self.assertIn('phrases 1 > 0', run.stdout)


if __name__ == '__main__':
    unittest.main(verbosity=2)
