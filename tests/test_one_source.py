#!/usr/bin/env python3
"""Where a source stands on a chain page (0.7.67, asked for on 31 December 2026: "only what is key has to carry a link, one rule, the same everywhere").

  1. A sentence a reader decides by has one source beside it, never two: the present stage, which parts are post-quantum, how many
     addresses, each entry of what happened, each signature, each date ahead, each call to holders.
  2. What everybody knows (what the project is, consensus, issuance, burning, supply) has none beside it. Only the block explorer is
     linked there.
  3. Nothing is lost: every address of 2, and the source of the start date, stands under Sources at the foot of the same page.

Every chain, both languages. Run: python3 -B tests/test_one_source.py   (PQ_SITE=<built site folder> reuses a build)"""
import json
import sys
import unittest
from html.parser import HTMLParser
from pathlib import Path

import built  # tests/built.py: the one built site

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
VOID = {'br', 'img', 'meta', 'link', 'input', 'hr', 'source', 'wbr'}


class Node:
    def __init__(self, tag, a, up):
        self.tag, self.a, self.up, self.kids = tag, dict(a), up, []

    def all(self, test):
        return [k for x in self.kids for k in ([x] if test(x) else []) + x.all(test)]

    def has(self, cls):
        return cls in (self.a.get('class') or '').split()


class Tree(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.root = self.at = Node('root', [], None)
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        n = Node(tag, attrs, self.at)
        self.at.kids.append(n)
        if tag not in VOID:
            self.at = n

    def handle_startendtag(self, tag, attrs):
        self.at.kids.append(Node(tag, attrs, self.at))

    def handle_endtag(self, tag):
        n = self.at
        while n and n.tag != tag:
            n = n.up
        if n and n.up:
            self.at = n.up


def out(n):
    return [a.a['href'] for a in n.all(lambda x: x.tag == 'a' and (x.a.get('href') or '').startswith('http'))] if n else []


def judge(html, rec, econ):
    """what is wrong with one page, as a list of sentences"""
    root, bad = Tree(html).root, []

    def by(i):
        return (root.all(lambda x: x.a.get('id') == i) or [None])[0]

    said = max(1, len([p for p in rec.get('basis_parts') or [] if p.get('en')]))
    for li in (by('ha-plan').all(lambda x: x.has('wy-s'))):
        kind, n = li.a['class'].split()[1], len(out(li))
        most = said if kind == 'now' else 1
        if kind == 'now' and n == 0:
            bad.append('the present stage has no source')
        if kind in ('now', 'done') and n > most:
            bad.append(f'{n} sources beside the step "{kind}", for {most} sentence(s)')
    for what, sec, pick in (('part', 'ha-parts', lambda x: x.tag == 'td'), ('address count', 'ha-use', lambda x: x.has('us-s')),
                            ('entry', 'd-prog', lambda x: x.has('tl'))):
        for x in (by(sec).all(pick) if by(sec) else []):
            n = len(out(x))
            if n != 1:
                bad.append(f'{n} sources beside one {what}')
    for what, sec, pick in (('signature', 'ha-sig', lambda x: x.has('sig-r')), ('line about signatures', 'ha-sig', lambda x: x.tag == 'dd'),
                            ('date ahead', 'ha-next', lambda x: x.has('wy-t')), ('limit of the stage', 'ha-plan', lambda x: x.has('wy-lim'))):
        for x in (by(sec).all(pick) if by(sec) else []):
            if len(out(x)) > 1:
                bad.append(f'{len(out(x))} sources beside one {what}')
    if rec.get('sig_sets') and not out(by('ha-sig')):
        bad.append('the signatures have no source')
    for x in (by('ha-next').all(lambda x: x.has('calls')) if by('ha-next') else []):
        bad += ['a call to holders without its one source' for li in x.kids if len(out(li)) != 1]
    explorer = [u for x in (by('d-bg').all(lambda x: x.has('kv-stack')) if by('d-bg') else []) for u in out(x)]
    basics, foot = [u for u in out(by('d-bg')) if u not in explorer], set(out(by('d-ev')))
    shown = [x for x in (econ.get(k) for k in ('cons', 'issue', 'burn', 'cap')) if x and x.get('v') != 'unverified']  # an unverified row says no more than that
    know = {u for x in shown for u in (x.get('src'), x.get('src2')) if u}
    know |= {x if isinstance(x, str) else x['url'] for x in rec.get('intro_sources') or []}
    know |= {u for u in [(rec.get('supply') or {}).get('source_url')] if u}
    if basics:
        bad.append(f'{len(basics)} link(s) in Basics beside the block explorer')
    if know - foot:
        bad.append(f'not under Sources: {sorted(know - foot)[:3]}')
    day = (rec.get('since') or {}).get('source_url')
    if day and day not in foot and day not in out(by('ha-plan')):
        bad.append('the source of the start date is nowhere on the page')
    return bad


class OneSource(unittest.TestCase):
    def test_every_chain_page(self):
        import build_site as B
        site = Path(built.site())
        chains = json.loads((ROOT / 'data/chains.json').read_text(encoding='utf-8'))['chains']
        econ = B.econ_views(B.load(B.EXTRA['econ'], None), {c['id'] for c in chains}, B.load(B.EXTRA_LABELS['econ'])['note'])
        bad, seen = [], 0
        for c in chains:
            for lang in ('', 'zh/'):
                f = site / f"{lang}chains/{c['id']}/index.html"
                if f.exists():
                    seen += 1
                    bad += [f"{lang}{c['id']}: {x}" for x in judge(f.read_text(encoding='utf-8'), c, econ.get(c['id']) or {})]
        self.assertGreater(seen, 200)
        self.assertFalse(bad, f'{len(bad)} on {seen} pages:\n' + '\n'.join(bad[:60]))


if __name__ == '__main__':
    unittest.main()
