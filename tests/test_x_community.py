#!/usr/bin/env python3
"""0.7.29: a chain's name-based community count on X (Raqcoin) is the last 7 days ending at the newest day in data/attention/x_community.json,
and the page shows that range: it ends on the newest counted day, in both languages."""
import html
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class XCommunity(unittest.TestCase):
    def test_range_ends_at_newest_counted_day(self):
        data = json.loads((ROOT / 'data/attention/x_community.json').read_text(encoding='utf-8'))['chains']
        self.assertTrue(data, 'the file has chains')
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / 'post-quantum-blockchains'
            subprocess.run([sys.executable, '-B', str(ROOT / 'scripts/build_site.py'), '--out', str(out)], check=True, capture_output=True)
            for cid, v in data.items():
                days = sorted(v['days'], key=lambda x: x['date'])
                end = days[-1]['date']
                total = sum(x['count'] for x in days if x['date'] >= days[-1]['date'][:8] + '00' and x['date'] <= end)  # sanity: counts are ints
                self.assertIsInstance(total, int)
                for rel, month in (('chains', None), ('zh/chains', None)):
                    page = html.unescape(re.sub(r'<[^>]+>', '', (out / rel / cid / 'index.html').read_text(encoding='utf-8'))).replace('\xa0', ' ')
                    m = re.search(r'(\d[\d,]*) posts on X matching the chain.s name, (.+?) to (.+?) \(reposts' if rel == 'chains' else r'(.+?) 至 (.+?)，X 上提到该链名称的帖子 (\d[\d,]*) 条', page)
                    self.assertTrue(m, f'{rel}/{cid}: the community count line is on the page')
                    shown_to = m.group(3) if rel == 'chains' else m.group(2)
                    y, mo, da = end.split('-')
                    ok = {f'{int(da)} {n} {y}' for n in ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][int(mo) - 1:int(mo)]} | {end}
                    self.assertIn(shown_to.strip(), ok, f'{rel}/{cid}: range ends {shown_to!r}, newest counted day is {end}')


if __name__ == '__main__':
    unittest.main()
