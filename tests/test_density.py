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

    def test_status_rows_are_a_template_but_real_repeats_still_count(self):
        page = """<html><body><main>
<div>状态：未合并 · 出处 ↗</div><div>状态：未合并 · 出处 ↗</div><div>状态：未合并 · 出处 ↗</div>
<p>第三方合约把币锁到抗量子密钥下，但不改变阶段。</p>
<p>另一处又写：第三方合约把币锁到抗量子密钥下，但不改变阶段。</p>
<div>状态：未合并 · 第三方合约把币锁到抗量子密钥下 · 出处 ↗</div>
</main></body></html>"""
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'index.html'
            f.write_text(page, encoding='utf-8')
            r = density.check_page(f, 'zh')
        self.assertNotIn('状态：未合并 · 出处 ↗', ' | '.join(r['phrases']))
        self.assertFalse([s for s, n in r['repeated'] if '出处 ↗' in s and '第三方' not in s])
        self.assertTrue(any('第三方合约把币锁到抗量子密钥下' in x for x in r['phrases']))
        self.assertTrue(density.is_template_row('Status: Open · Source ↗', 'en'))
        self.assertFalse(density.is_template_row('Status: Open · github.com · Source ↗', 'en'))

    def test_post_check_line_is_a_template_but_dates_in_text_still_count(self):
        page = """<html><body><main>
<div>原帖 ↗ · 本帖核对 2026-11-28</div><div>原帖 ↗ · 本帖核对 2026-11-28</div>
<p>主网在 2026-11-28 第 1336 纪元开启。</p>
<p>时间线：主网在 2026-11-28 第 1336 纪元开启。</p>
</main></body></html>"""
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / 'index.html'
            f.write_text(page, encoding='utf-8')
            r = density.check_page(f, 'zh')
        self.assertFalse([x for x in r['phrases'] if '本帖核对' in x])
        self.assertFalse([s for s, n in r['repeated'] if '本帖核对' in s])
        self.assertTrue(any('2026-11-28 第 1336 纪元开启' in x for x in r['phrases']))
        self.assertTrue(density.is_template_row('Post ↗ · this post checked 9 Dec 2026', 'en'))
        self.assertFalse(density.is_template_row('Post ↗ · this post checked 9 Dec 2026 · Source ↗', 'en'))
        self.assertFalse(density.is_template_row('原帖 ↗ · 本帖核对 2026-11-28，另见', 'zh'))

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
