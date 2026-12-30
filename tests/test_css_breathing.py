#!/usr/bin/env python3
"""The style sheet's breathing-room rules (0.7.29, 12-22 review), written for the whole sheet:
- the share of font-size declarations under 14px may only shrink (baseline below; lower it when a pass removes small text);
- the rules written for breathing room (from the "0.7.29 breathing room" comment to the end of the sheet) use only the spacing
  scale 4, 8, 12, 16, 24, 32, 48 for margin, padding and gap, and no font size under 15px for reading text.
  Between "/* fit:" and "/* end fit */" stand the labels of buttons and dense tables, which are not reading text: they are left out.
Run: python3 -B tests/test_css_breathing.py"""
import re
import unittest
from pathlib import Path

CSS = (Path(__file__).resolve().parent.parent / 'scripts/site/style.css').read_text(encoding='utf-8')
TOKENS = {'--t-xs': 12.5, '--t-sm': 13, '--t-md': 14, '--t-base': 15, '--t-lg': 17, '--t-xl': 20, '--t-2xl': 24, '--t-3xl': 30, '--t-4xl': 40, '--t-5xl': 48}
SMALL_SHARE_BASELINE = 0.738  # 326 of 442 sized declarations on 12-22; it only goes down
SCALE = {0, 4, 8, 12, 16, 24, 32, 48}
SPACING = ('margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right', 'padding', 'padding-top', 'padding-bottom', 'padding-left', 'padding-right', 'gap')


def sizes(css):
    out = []
    for m in re.finditer(r'font-size:\s*([^;}]+)', css):
        v = m.group(1).strip()
        t = re.fullmatch(r'var\((--t-[a-z0-9]+)\)', v)
        p = re.fullmatch(r'([\d.]+)px', v)
        s = TOKENS.get(t.group(1)) if t else float(p.group(1)) if p else None
        if s is not None:
            out.append(s)
    return out


class Breathing(unittest.TestCase):
    def test_small_text_share_only_shrinks(self):
        s = sizes(CSS)
        share = sum(x < 14 for x in s) / len(s)
        self.assertLessEqual(share, SMALL_SHARE_BASELINE, f'{share:.3f} of font sizes are under 14px')

    def test_the_new_rules_use_the_scale(self):
        new = re.sub(r'/\* fit:.*?/\* end fit \*/', '', CSS[CSS.index('0.7.29 breathing room'):], flags=re.S)
        bad = []  # a negative margin is judged by its size: -48px takes a parent's gap of 48 away (0.7.60)
        for prop, val in re.findall(r'(?<![-\w])(' + '|'.join(SPACING) + r'):\s*([^;}]+)', new):
            for n in re.findall(r'(-?[\d.]+)px', val):
                if abs(int(float(n))) not in SCALE or float(n) != int(float(n)):
                    bad.append(f'{prop}: {val}')
        self.assertEqual(bad, [], 'spacing off the 4/8/12/16/24/32/48 scale')
        self.assertTrue(all(s >= 15 or s in (40, 32) or s >= 15 for s in sizes(new)))


if __name__ == '__main__':
    unittest.main()
