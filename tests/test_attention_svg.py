#!/usr/bin/env python3
"""The saved weekly chart (data/attention/chart.svg, chart-zh.svg, drawn by build_site.attention_svg): the "7 days to <date>"
label at the right edge must not be drawn over any other text of the picture, whatever the last day of the data is (the page
chart had this fault on 12-12, tests/e2e/attention-dates.spec.js). Each of 10 last days, at the real counts, is drawn in both
languages and the boxes of all its text are compared. Runs offline on data/attention/x_daily.json.

  python3 -B tests/test_attention_svg.py
"""
import html
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import attention as AT  # noqa: E402
import build_site as B  # noqa: E402
import embeds  # noqa: E402

ENDS = ['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-09-30', '2026-05-04', '2026-02-28']


def att_for(end):
    days = [x for x in AT.load_daily()['days'] if x['date'] <= end]
    weeks = AT.weekly(days, {})
    l7 = AT.last7(days, weeks)
    # the same shape as build_site.attention_view gives attention_svg (only the fields the picture reads)
    return {'weeks': [[w['week'], w['en'], w['zh'], w['other'], w['ratio'], int(w['complete']), w['flag'] and w['week']] for w in weeks],
            'last7': l7, 'days_in_last': sum(1 for x in days if AT.monday(x['date']) == weeks[-1]['week']), 'start': days[0]['date'], 'end': days[-1]['date']}


def boxes(svg):
    """Every <text> of the picture as (content, left, right, top, bottom), widths from embeds.text_width (as wide as the real glyphs or wider)."""
    out = []
    for m in re.finditer(r'<text x="([\d.]+)" y="([\d.]+)"((?: [a-z-]+="[^"]*")*)>(.*?)</text>', svg):
        x, y, attrs, body = float(m.group(1)), float(m.group(2)), m.group(3), html.unescape(re.sub(r'<[^>]+>', '', m.group(4)))
        size = float(re.search(r'font-size="([\d.]+)"', attrs).group(1))
        w = embeds.text_width(body, size)
        anchor = re.search(r'text-anchor="(\w+)"', attrs)
        left = x - w if anchor and anchor.group(1) == 'end' else x - w / 2 if anchor and anchor.group(1) == 'middle' else x
        out.append((body, left, left + w, y - size * .8, y + size * .2))
    return out


class AttentionSvg(unittest.TestCase):
    def test_label_clears_all_text(self):
        for end in ENDS:
            att = att_for(end)
            for lang in ('en', 'zh'):
                svg = B.attention_svg(att, lang)
                texts = boxes(svg)
                mark = B.ATT_SVG_TEXT[lang]['mark'](att['last7'])
                self.assertTrue(any(t[0] == mark for t in texts), f'{end} {lang}: the label is drawn')
                for i, a in enumerate(texts):
                    for b in texts[i + 1:]:
                        if mark not in (a[0], b[0]):
                            continue
                        over = a[2] > b[1] and b[2] > a[1] and a[4] > b[3] and b[4] > a[3]
                        self.assertFalse(over, f'{end} {lang}: "{a[0]}" is drawn over "{b[0]}"')


    def test_axis_starts_at_the_rise(self):
        att = att_for('2026-12-06')
        n = len(att['weeks'])
        i = B.rise_start(att['weeks'])
        self.assertGreater(i, n // 3, 'the early years are not drawn')
        self.assertGreaterEqual(att['weeks'][i][0], '2023-01-01')
        svg = B.attention_svg(att, 'en')
        self.assertNotIn('>2018<', svg)
        self.assertEqual(B.rise_start([['2018-01-01', 5, 0, 0]] * 3), 0)


if __name__ == '__main__':
    unittest.main()
