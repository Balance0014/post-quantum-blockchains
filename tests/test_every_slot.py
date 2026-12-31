#!/usr/bin/env python3
"""Every block, row and button of a chain page has a reason to be there (0.7.63).

The other checks ask whether a thing is right, readable and works. None asked whether it belongs: the card "Images to share" stood on 35 of
146 chain pages between the counts of posts and the posts, for a reason no reader could see (a stage change in the last 30 days), and only
one post-quantum-native chain had it. So:

  1. What stands on some chain pages and not on others is written in tests/slots.json with the reader's reason ("why"). Nothing else may
     stand on some pages only. Reasons that speak of our own work (a build, a check, a record) are refused.
  2. An entry nobody needs any more is taken out.
  3. The same row name never stands under two headings of a page, and no two rows of a page say the same words.

Run: python3 -B tests/test_every_slot.py [--list]   (PQ_SITE=<built site folder> reuses a build)"""
import json
import re
import sys
import unittest
from collections import defaultdict
from pathlib import Path

import built  # tests/built.py: the one built site
from test_chain_slots import Tree, cls, kids, walk

ROOT = Path(__file__).resolve().parent.parent
KNOWN = ROOT / 'tests/slots.json'
QUIET = {'sr', 'vh', 'i', 'n', 'ev-n'}
OURS = re.compile(r'\b(build|our (check|record|review)|script|test|deploy|we (added|need))\b', re.I)


def words(n):
    if isinstance(n, str):
        return n
    return '' if QUIET & set(cls(n)) else ''.join(words(x) for x in n['c'])


def clean(n):
    return re.sub(r'\d[\d,.–-]*', 'N', re.sub(r'\s+', ' ', words(n)).strip())


def slots(page):
    """(kind, heading it stands under, its words) of everything on a chain page; and the rows with what they say."""
    root = next(n for n in walk(Tree(page).root) if cls(n) == ['page'])
    out, rows = set(), []

    def go(n, sec):
        for x in kids(n):
            c, s = cls(x), sec
            if x['tag'] == 'section' and x['a'].get('id'):
                s = x['a']['id']
            kind = ('heading' if x['tag'] == 'h2' else 'small heading' if x['tag'] == 'h3' else 'row' if x['tag'] == 'dt' or 'k' in c
                    else 'button' if (x['tag'] == 'button' and 'term' not in c) or (x['tag'] == 'a' and 'btn' in c) else None)
            if kind and clean(x):
                out.add((kind, s, clean(x)))
                if kind == 'row':
                    said = [y for y in kids(n) if y is not x]
                    rows.append((s, clean(x), re.sub(r'\s+', ' ', ' '.join(words(y) for y in said)).strip()))
            if 'card' in c:
                out.add(('card', s, ' '.join(sorted(k for k in c if not re.fullmatch(r's\d', k)))))
            go(x, s)
    go(root, '')
    return out, rows


def survey(site):
    chains = {c['id']: c for c in json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']}
    on, rows = defaultdict(set), {}
    for f in sorted((site / 'chains').glob('*/index.html')):
        if f.parent.name in chains:
            got, rows[f.parent.name] = slots(f.read_text(encoding='utf-8'))
            for s in got:
                on[' | '.join(s)].add(f.parent.name)
    return chains, on, rows


class EverySlot(unittest.TestCase):
    @classmethod
    def setUpClass(cls_):
        cls_.chains, cls_.on, cls_.rows = survey(built.site())
        cls_.known = json.loads(KNOWN.read_text(encoding='utf-8'))

    def test_what_stands_on_some_pages_only_has_a_reason(self):
        n = len(self.rows)
        self.assertGreater(n, 100)
        some = {k: v for k, v in self.on.items() if len(v) < n}
        new = {k: f'{len(v)} of {n} pages, e.g. {sorted(v)[:3]}' for k, v in some.items() if k not in self.known}
        self.assertEqual({}, new, 'on some chain pages only, and tests/slots.json does not say why a reader would want it there: '
                                  'put it on every page, take it out, or write the reason')
        self.assertEqual([], sorted(k for k in self.known if k not in some), 'in tests/slots.json, but on no page or on every page')

    def test_a_reason_is_the_reader_s(self):
        for k, why in self.known.items():
            self.assertGreaterEqual(len(why.split()), 4, k)
            self.assertIsNone(OURS.search(why), f'{k}: "{why}" is about our work, not about what a reader finds there')

    def test_a_row_stands_in_one_place_and_says_its_own_thing(self):
        for cid, rows in self.rows.items():
            place = defaultdict(set)
            said = defaultdict(set)
            for sec, name, value in rows:
                place[name].add(sec)
                if len(value) > 40:
                    said[value].add(name)
            self.assertEqual({}, {k: sorted(v) for k, v in place.items() if len(v) > 1}, f'{cid}: one row under two headings')
            self.assertEqual({}, {k[:80]: sorted(v) for k, v in said.items() if len(v) > 1}, f'{cid}: two rows with the same words')


if __name__ == '__main__':
    if '--list' in sys.argv:
        ch, on, rs = survey(built.site())
        for k, v in sorted(on.items()):
            if len(v) < len(rs):
                print(f'{len(v):4} native {sum(ch[i]["stage"] == 5 for i in v):3}  {k}' + (f'   {",".join(sorted(v))}' if len(v) < 4 else ''))
    else:
        unittest.main()
