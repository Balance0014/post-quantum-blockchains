"""Page descriptions (0.7.4, 12-09): meta, og: and twitter: descriptions are the page's own text, the same in all three, and
never include a chart's label (an svg aria-label or title, such as the home sparkline's "posts per week, <dates>").

  python3 -B tests/test_descriptions.py
"""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
import validate as V  # noqa: E402


def page(desc, body, og=None):
    og = desc if og is None else og
    return (f'<html><head><meta name="description" content="{desc}"><meta property="og:description" content="{og}">'
            f'<meta name="twitter:description" content="{desc}"></head><body>{body}</body></html>')


class Descriptions(unittest.TestCase):
    def check(self, html):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'index.html').write_text(html, encoding='utf-8')
            return V.description_errors(d)

    def test_clean_page_passes(self):
        self.assertEqual(self.check(page('A tracker of post-quantum signatures.', '<svg aria-label="Posts per week, 2026-09-07 to 2026-11-23"></svg>')), [])

    def test_chart_label_in_description_fails(self):
        errs = self.check(page('A tracker. 每周帖子数，2026-09-07 至 2026-11-23', '<svg role="img" aria-label="每周帖子数，2026-09-07 至 2026-11-23"></svg>'))
        self.assertEqual(len(errs), 1)
        self.assertIn('chart label', errs[0])

    def test_description_must_end_a_sentence(self):
        self.assertTrue(self.check(page('Research, an official roadmap or plan exists, but nothing is merged into the proposal repository…', '')))
        self.assertTrue(self.check(page('Stage 1 means a roadmap exists, but nothing is merged and', '')))
        self.assertTrue(self.check(page('有研究，也有路线图，但还没有合并的', '')))
        self.assertEqual(self.check(page('名字（例如 Rainbow）', '')), [])
        self.assertEqual(self.check(page('Not a NIST standard (for example Rainbow)', '')), [])

    def test_descriptions_must_match(self):
        self.assertTrue(self.check(page('One text.', '', og='Another text.')))


if __name__ == '__main__':
    unittest.main()
