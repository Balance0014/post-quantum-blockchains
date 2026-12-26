"""The inline style in a page's head covers the whole page (0.7.44). Until then it covered the first 26,000 characters, and twice something moved for that:
the chain list 12 px on a phone (0.7.29), and the height of a page by hundreds of pixels while the stylesheet was on its way."""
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


class WholePage(unittest.TestCase):
    """0.7.44: the inline style covers the whole page, so nothing stands there without its looks and changes its height when the stylesheet comes."""

    def test_a_class_written_without_quotes_counts(self):
        crit = B.critical_css('.grp .gt{color:red}.gs{color:blue}#tb{margin:0}.not-here{margin:0}', '<body><table id="tb"><tr class=grp><td><span class=gt>x</span><i class="gs a">')
        for x in ('.grp .gt{', '.gs{', '#tb{'):
            self.assertIn(x, crit)
        self.assertNotIn('not-here', crit)

    def test_the_build_gives_critical_css_the_whole_page(self):
        src = (ROOT / 'scripts/build_site.py').read_text(encoding='utf-8')
        self.assertIn("crit = critical_css(css_by[lang], re.sub(r'<script\\b.*?</script>', '', page[page.index('<body>'):], flags=re.S))", src)

    @unittest.skipUnless(os.environ.get('PQ_SITE'), 'no built site')
    def test_the_last_line_of_a_built_page_has_its_looks(self):
        for rel in ('', 'zh/', 'chains/bitcoin/', 'changes/', 'ml-dsa/'):
            page = (Path(os.environ['PQ_SITE']) / rel / 'index.html').read_text(encoding='utf-8')
            self.assertIn('footer.site', page[:page.index('<body>')], rel or 'home')


if __name__ == '__main__':
    sys.exit(unittest.main(verbosity=2))
