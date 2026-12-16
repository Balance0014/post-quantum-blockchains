"""The style sheet's feel rules (0.7.14, A5 A7), each written for the whole class:
- no :hover rule outside @media (hover:hover) (a tap on a phone would leave the hover look stuck);
- --ring is a whole box-shadow value, so it is never used as a colour (an outline with it is invalid and the focus ring vanished: the image maker's buttons);
- a pressed link, button, summary and tab has a rule.
Run: python3 -B tests/test_css_feel.py"""
import re
import unittest
from pathlib import Path

CSS = (Path(__file__).resolve().parent.parent / 'scripts/site/style.css').read_text(encoding='utf-8')


def strip_blocks(css, head):
    out = css
    while True:
        at = out.find(head)
        if at < 0:
            return out
        i, d = at + len(head), 1
        while d and i < len(out):
            d += {'{': 1, '}': -1}.get(out[i], 0)
            i += 1
        out = out[:at] + out[i:]


class Feel(unittest.TestCase):
    def test_hover_only_where_hover_exists(self):
        rest = strip_blocks(CSS, '@media (hover:hover){')
        self.assertNotIn(':hover', rest, 'a :hover rule outside @media (hover:hover)')

    def test_ring_is_a_shadow_not_a_colour(self):
        for m in re.finditer(r'([a-z-]+)\s*:\s*([^;}]*var\(--ring\)[^;}]*)', CSS):
            self.assertEqual((m.group(1), m.group(2).strip()), ('box-shadow', 'var(--ring)'), m.group(0))

    def test_every_press_has_feedback(self):
        for sel in ('a[href]:active', 'button:not(:disabled):active', 'summary:active', '[role=button]:active', '[role=tab]:active'):
            self.assertIn(sel, CSS, sel)


if __name__ == '__main__':
    unittest.main()
