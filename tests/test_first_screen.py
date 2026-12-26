"""The inline style covers what a reader sees first (12-22: 0.7.29 moved the chain list into the home page's first screen; the
first 26000 characters ended inside the filter sheet, so the list's own rules arrived with the full stylesheet and the phone
moved the list 12 px after its first paint: CLS 0.16 on the home page and 0.20 on the Chinese one in CI Lighthouse)."""
import importlib.util
import os
import sys
import unittest
from pathlib import Path

ROOT = Path(os.environ.get('PQ_ROOT') or Path(__file__).resolve().parents[1])


def build():
    spec = importlib.util.spec_from_file_location('build_site', ROOT / 'scripts/build_site.py')
    mod = importlib.util.module_from_spec(spec)
    sys.path.insert(0, str(ROOT / 'scripts'))
    spec.loader.exec_module(mod)
    return mod


B = build()
ROW = '<tr class="row"><td class="c-chain"><div class="chain">x</div></td><td><div class="latest np">y</div></td></tr>'


def page(chips, rows=20, lead=1000):
    return ('<p class="lede">' + 'a' * lead + '</p><section id="chains"><div class="toolbar"></div><div class="fsheet">'
            + '<button class="chip">f</button>' * chips + '</div><div class="list-h no-filters"></div><div class="tablebox">'
            + '<table class="ledger"><tbody id="tbody">' + ROW * rows + '</tbody></table></div></section><section class="below"></section>')


class FirstScreen(unittest.TestCase):
    def test_a_list_that_starts_in_the_first_screen_runs_through_its_first_rows(self):
        html = page(chips=2000)  # the filter sheet alone is longer than CRITICAL_CHARS
        self.assertGreater(html.index('class="tablebox"'), B.CRITICAL_CHARS)
        first = B.first_screen(html)
        for c in ('list-h', 'tablebox', 'ledger', 'latest np'):
            self.assertIn(c, first)
        self.assertEqual(first.count('<tr class="row"'), B.FIRST_ROWS)
        self.assertNotIn('class="below"', first)
        css = '.list-h.no-filters{position:absolute}.tablebox{border:1px solid}.below{color:red}'
        crit = B.critical_css(css, first)
        self.assertIn('.list-h.no-filters', crit)
        self.assertIn('.tablebox', crit)
        self.assertNotIn('.below', crit)

    def test_a_page_whose_list_starts_below_the_window_keeps_the_plain_window(self):
        html = page(chips=10, lead=B.CRITICAL_CHARS + 10)
        self.assertEqual(B.first_screen(html), html[:B.CRITICAL_CHARS])

    def test_a_short_page_is_whole(self):
        html = page(chips=1, rows=3)
        self.assertEqual(B.first_screen(html), html)

    def test_the_build_gives_critical_css_the_first_screen(self):
        src = (ROOT / 'scripts/build_site.py').read_text(encoding='utf-8')
        self.assertIn("+ first_screen(r['app'] + r['foot'], d['page'] == 'home'))", src)
        self.assertEqual(B.first_screen('x' * (B.CRITICAL_CHARS + 9), True), 'x' * (B.CRITICAL_CHARS + 9))  # the home page: all of it (0.7.44)
        self.assertNotIn("r['app'][:CRITICAL_CHARS]", src)


if __name__ == '__main__':
    sys.exit(unittest.main(verbosity=2))
