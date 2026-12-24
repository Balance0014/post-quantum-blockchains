"""The dark theme, which a visitor gets first, and the type scale (0.7.32).

Both were inside WCAG and still weaker than what readers are used to: 28 to 39 % of the words on the home and Bitcoin pages stood under 7:1
(0 to 4 % on GitHub Docs, Vercel, MDN and Cloudflare), 88 % of the home page was set at 13 px or less. The lines below keep it from sliding back.
"""
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'tests'))
from test_light_theme import contrast  # noqa: E402

CSS = (ROOT / 'scripts/site/style.css').read_text(encoding='utf-8')


def tokens(block):
    return dict(re.findall(r'(--[\w-]+):\s*([^;]+);', block))


BY_SYSTEM = tokens(re.search(r'@media \(prefers-color-scheme: dark\)\{:root:not\(\[data-theme="light"\]\)\{(.*?)\}\}', CSS, re.S).group(1))
CHOSEN = tokens(re.search(r':root\[data-theme="dark"\]\{\n(.*?)\}', CSS, re.S).group(1))


class DarkTheme(unittest.TestCase):
    def test_chosen_and_system_dark_are_one_theme(self):
        self.assertEqual(BY_SYSTEM, CHOSEN)

    def test_words_read_without_turning_the_screen_up(self):
        for on in ('--bg', '--surface', '--sunk'):
            for ink, least in (('--ink', 14), ('--ink-2', 11), ('--ink-3', 8), ('--unk', 8), ('--accent-ink', 9)):
                with self.subTest(ink=ink, on=on):
                    self.assertGreaterEqual(round(contrast(CHOSEN[ink], CHOSEN[on]), 1), least)

    def test_the_edge_of_what_can_be_pressed_shows(self):
        self.assertGreaterEqual(contrast(CHOSEN['--line-2'], CHOSEN['--surface']), 2)
        for on in ('--bg', '--surface', '--sunk'):
            self.assertGreaterEqual(contrast(CHOSEN['--line-3'], CHOSEN[on]), 3, 'the edge of a field (WCAG 1.4.11)')

    def test_type_scale(self):
        # the first place each is set is the page's own scale; the header sets smaller ones for itself further down
        size = {k: float(v) for k, v in reversed(re.findall(r'--t-(xs|sm|md|base):([\d.]+)px', CSS))}
        self.assertEqual({'xs': 13, 'sm': 14, 'md': 15, 'base': 16}, size)


if __name__ == '__main__':
    unittest.main()
