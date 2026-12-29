"""The classes the early scripts in the page head put on <html> before the first paint have their rules in the inline style
(12-10: pq-hold, which keeps the page hidden until the reader's place is back, was only in the full stylesheet. Firefox laid
out and painted before that sheet arrived, so after a language switch the reader saw the top of the page for a frame; the
browser test place.spec caught it on the slow CI machine, en and zh, and on retry).

critical_css keeps a rule only when its classes are in the first screen's HTML or in RUNTIME_CLASSES; a class the head script
adds is in neither unless it is listed. Run on another copy with PQ_ROOT=<dir>."""
import importlib.util
import os
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(os.environ.get('PQ_ROOT') or Path(__file__).resolve().parents[1])


def load_build():
    spec = importlib.util.spec_from_file_location('build_site_early', ROOT / 'scripts/build_site.py')
    mod = importlib.util.module_from_spec(spec)
    sys.path.insert(0, str(ROOT / 'scripts'))
    spec.loader.exec_module(mod)
    return mod


def first_screen():
    """The page template's body, as the build gives critical_css the first screen of every page."""
    page = (ROOT / 'scripts/site/page.html').read_text(encoding='utf-8')
    # with a page's heading, which stays while an address with a choice in it is held (0.7.53), and
    # with the parts of /changes/ that .js shortens before its script is there (0.7.44)
    return page[page.index('<body'):] + '<header class="dhead"><h1></h1></header><div class="page st-f"><div class="stream"><p class="st-x st-xp"></p></div><button class="st-more rel-more"></button><ul class="rel-days rel-rows"><li class="rel-d-x"></li></ul></div>'


def head_classes():
    """Classes added to the root element by the inline scripts before <body> in the page template."""
    page = (ROOT / 'scripts/site/page.html').read_text(encoding='utf-8')
    head = page[:page.index('<body')]
    out = set()
    for script in re.findall(r'<script>(.*?)</script>', head, re.S):
        for args in re.findall(r'\b(?:d|document\.documentElement)\.classList\.add\(([^)]*)\)', script):
            out |= set(re.findall(r'"([\w-]+)"', args))
    return out


class EarlyClasses(unittest.TestCase):
    def test_the_head_script_adds_classes(self):
        self.assertIn('pq-hold', head_classes())

    def test_each_is_kept_in_the_inline_style(self):
        b = load_build()
        css = b.min_css((ROOT / 'scripts/site/style.css').read_text(encoding='utf-8'))  # as the build does
        crit = b.critical_css(css, first_screen())
        missing = []
        for c in sorted(head_classes()):
            rules = [m for m in re.findall(r'[^{}]*\.' + re.escape(c) + r'(?![\w-])[^{}]*\{', css)]
            if rules and not re.search(r'\.' + re.escape(c) + r'(?![\w-])', crit):
                missing.append(f'.{c}: the head script sets it before the first paint, but its rules are not in the inline '
                               f'style; add it to RUNTIME_CLASSES in scripts/build_site.py')
        self.assertEqual(missing, [], '\n'.join(missing))

    def test_the_theme_is_set_by_the_first_script(self):
        # Firefox may paint between two scripts of the head: one before it showed a light frame (0.7.44's cloud run)
        first = re.search(r'<script>(.*?)</script>', (ROOT / 'scripts/site/page.html').read_text(encoding='utf-8'), re.S)[1]
        self.assertIn('setAttribute("data-theme"', first)

    def test_the_hold_rule_is_inline(self):
        b = load_build()
        crit = b.critical_css(b.min_css((ROOT / 'scripts/site/style.css').read_text(encoding='utf-8')), first_screen())
        self.assertRegex(crit, r'html\.pq-hold body\{visibility:hidden\}')


if __name__ == '__main__':
    sys.exit(unittest.main(verbosity=2))
