#!/usr/bin/env python3
"""0.7.61: which parts of a chain use post-quantum cryptography (data/parts.json): moving coins, making blocks, contracts, the links between
nodes, privacy. One row per part, each with its state, a reason and a source. Shown as a block of its own on the
chain page. Nothing here decides a stage: the row about transfers has to agree with it, or say why not."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PARTS = ('transfer', 'block', 'contract', 'p2p', 'privacy')
STATES = ('default', 'optional', 'testnet', 'code', 'planned', 'none', 'no_signature', 'unknown')
AT_STAGE = {5: 'default', 4: 'optional', 3: 'testnet'}
_DOC = None


def load():
    global _DOC
    if _DOC is None:
        _DOC = json.loads((ROOT / 'data' / 'parts.json').read_text(encoding='utf-8'))
    return _DOC


def rows_of(cid):
    """The rows of one chain in the page's order, without what only the checks read."""
    return [{k: r[k] for k in ('part', 'state', 'en', 'zh', 'url') if r.get(k)} for r in sorted(load()['chains'].get(cid, []), key=lambda r: PARTS.index(r['part']))]


def errors(doc, chains):
    """What is wrong with data/parts.json, as sentences; `chains` is the list of data/chains.json."""
    by, out = {c['id']: c for c in chains}, []
    for cid, rows in doc['chains'].items():
        c, got = by.get(cid), [r.get('part') for r in rows]
        if not c:
            out.append(f'{cid} is not in data/chains.json')
            continue
        if len(set(got)) != len(got) or not {'transfer', 'block'} <= set(got):
            out.append(f'{cid}: each part once, transfer and block always')
        for r in rows:
            at, st = f"{cid}.{r.get('part')}", r.get('state')
            if r.get('part') not in PARTS or st not in STATES:
                out.append(f'{at}: part is one of {", ".join(PARTS)}; state one of {", ".join(STATES)}')
                continue
            if not (r.get('en') or '').strip() or not (r.get('zh') or '').strip() or len(r['zh']) > 45 or len(r['en'].split()) > 20:
                out.append(f'{at}: one sentence in each language, at most 45 Chinese characters and 20 English words')
            if st != 'unknown' and not (r.get('url') or '').startswith('https://') or not r.get('checked'):
                out.append(f'{at}: a source (https) and the day it was read')
            if st == 'no_signature' and r['part'] != 'block':
                out.append(f'{at}: only a block can do without a signature')
            if r['part'] == 'transfer' and not r.get('why_differs') and (st != AT_STAGE[c['stage']] if c['stage'] in AT_STAGE else st in AT_STAGE.values()):
                out.append(f"{at}: says {st}, and the chain is at stage {c['stage']}; correct one of them, or say why in why_differs")
    return out
