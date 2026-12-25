#!/usr/bin/env python3
"""Two styles of the image maker (/make/, 0.7.37): what a project said beside what the original sources show, and several chains on one
time axis. Nothing here decides a stage or states a fact of its own.

said   data/said.json, chain by chain: 2 to 4 pairs. `said` is a public statement on record in data/chains.json (an entry of x_talk from
       the project's own account, or a milestone; same date, same address) in one short sentence; `found` is what the original sources of
       that chain show, in one short sentence with the address it rests on, and `k`, one of five verdicts (KINDS). A plan carries `until`,
       the last day its date can mean: when that day has passed the pair is no longer offered. A chain is offered with two pairs or more.
time   the dated rows of the chain page (scripts/steps.py rows_of) and the dates it has published (targets_of): the same days, never a new one."""
import json
import re
from pathlib import Path

import steps as STEPS

ROOT = Path(__file__).resolve().parents[1]
KINDS = ('ok', 'part', 'limit', 'plan', 'none')
MIN_PAIRS, MAX_PAIRS = 2, 4
MAX = {'zh': 38, 'en': 84}  # characters: what the image holds at a size a phone shows (the browser test draws every one)
DAY = re.compile(r'^\d{4}-\d{2}(-\d{2})?$')


def load(path=None):
    return json.loads((path or ROOT / 'data' / 'said.json').read_text(encoding='utf-8'))


def rows_of(doc, c, today):
    """The pairs of a chain that can be shown on this day, or [] when fewer than two are left or its stage has moved since they were written."""
    r = doc['chains'].get(c['id'])
    if not r or r['stage'] != c['stage']:
        return []
    rows = [p for p in r['rows'] if not (p['found']['k'] == 'plan' and p['found']['until'] < today)]
    return rows if len(rows) >= MIN_PAIRS else []


def page(doc, views, lang, today):
    """For /make/: {chain id: [[day, said, verdict, found], …]} in one language."""
    out = {}
    for v in views:
        rows = rows_of(doc, v, today)
        if rows:
            out[v['id']] = [[p['said']['date'], p['said'][lang], p['found']['k'], p['found'][lang]] for p in rows]
    return out


def statements(c):
    """(day, address) of everything on record that the project or its people said in public."""
    return {(x['date'], x['url']) for x in c.get('x_talk') or [] if x.get('role') == 'official'} | {(m['date'], m['source_url']) for m in c.get('milestones') or []} \
        | {(u.get('date'), u['url']) for u in c.get('unverified') or []}


def sources(c, rec):
    """Every address the record of a chain rests on: its data, its steps and the dates it published."""
    urls = set()

    def walk(x, k=''):
        if isinstance(x, dict):
            for a, b in x.items():
                walk(b, a)
        elif isinstance(x, list):
            for b in x:
                walk(b, k)
        elif isinstance(x, str) and x.startswith('https://'):
            urls.add(x)
    walk({k: v for k, v in c.items() if k != 'x_talk'})
    walk(rec)
    return urls


def errors(doc, chains, steps=None):
    """What is wrong with data/said.json, as sentences."""
    by, recs, out = {c['id']: c for c in chains}, (steps or STEPS.load())['chains'], []
    for cid, r in doc['chains'].items():
        c = by.get(cid)
        if not c:
            out.append(f'{cid} is not in data/chains.json')
            continue
        if r.get('stage') != c['stage']:
            out.append(f'{cid}: written at stage {r.get("stage")}, the chain is at {c["stage"]} now: read every pair again, then set stage')
        if not MIN_PAIRS <= len(r.get('rows') or []) <= MAX_PAIRS:
            out.append(f'{cid}: {MIN_PAIRS} to {MAX_PAIRS} pairs')
        said_on, urls = statements(c) | {(None, t['url']) for t in (recs.get(cid) or {}).get('targets') or []}, sources(c, recs.get(cid) or {})
        for i, p in enumerate(r.get('rows') or []):
            s, f, at = p.get('said') or {}, p.get('found') or {}, f'{cid}.rows[{i}]'
            if not DAY.match(s.get('date') or '') or not {(s['date'], s.get('url')), (None, s.get('url'))} & said_on:
                out.append(f'{at}.said: the date and url of an entry on record (x_talk of the project, a milestone, unverified, or a target of data/steps.json)')
            if f.get('url') not in urls:
                out.append(f'{at}.found.url: not a source of this chain in data/chains.json or data/steps.json')
            if f.get('k') not in KINDS:
                out.append(f'{at}.found.k: {", ".join(KINDS)}')
            if (f.get('k') == 'plan') != bool(re.match(r'^\d{4}-\d{2}-\d{2}$', f.get('until') or '')):
                out.append(f'{at}.found.until: the last day its date can mean, on a plan and only there')
            for side, x in (('said', s), ('found', f)):
                for lang, top in MAX.items():
                    t = x.get(lang) or ''
                    if not t.strip() or len(t) > top:
                        out.append(f'{at}.{side}.{lang}: {len(t)} characters, 1 to {top}')
                    if not re.search(r'[。？]$' if lang == 'zh' else r'[.?]$', t):
                        out.append(f'{at}.{side}.{lang}: a whole sentence, with its full stop')
    return out


# ---------- the time axis ----------
FIRST = {'proposal': 'p', 'code': 'c'}  # what the first step on record was; anything else is research


def time_of(v, rec, lang, today):
    """One chain's row: m [[what, day, stage], …] in order (r, p, c: its first step on record; then t testnet, m mainnet, d default), no: the steps
    it passed without a day on record, g: the date it has published, plan or none where there is no date."""
    s, native, m, seen = v['stage'], any(r.get('native') for r in v['steps']), [], {}
    for r in v['steps']:
        if r['k'] in ('done', 'now') and r.get('date') and r['lv'][0]:
            seen[r['lv'][0]] = (r['date'], r.get('t'), r['k'])
    first = min((seen[lv] + (lv,) for lv in (1, 2) if lv in seen), default=None)
    if first:
        m.append([FIRST.get(first[1], 'r') if first[2] == 'done' else 'rp'[first[3] - 1], first[0], first[3]])
    if s == 2 and first and first[3] != 2 and 2 in seen:
        m.append(['p', seen[2][0], 2])
    m += [[k, seen[lv][0], lv] for lv, k in ((3, 't'), (4, 'm'), (5, 'd')) if lv in seen]
    out = {'m': sorted(m, key=lambda x: (x[1], x[2]))}
    no = [] if native else (['p'] if s > 2 and not first else []) + (['t'] if s > 3 and 3 not in seen else [])
    if no:
        out['no'] = no
    ts = STEPS.targets_of(rec, today)
    on = [t for t in ts if not t['past']]
    t = next((x for x in on if x['due'] in ('mainnet', 'default')), on[0] if on else ts[-1] if ts else None)
    if t:
        i = next(i for i in rec['targets'] if i['url'] == t['url'] and i['en'] == t['en'])
        g = {'w': t['when'][lang], 's': t[lang], 'a': t['from'], 'b': t['to']}
        if i['set_by'] == 'draft' or '还没定' in t['by']['zh']:
            g['u'] = t['by'][lang]
        if t['past']:
            g['p'] = 1
        out['g'] = g
    elif 'plan' in rec:
        out['g'] = {'k': 'plan'}
    elif 0 < s < 4:
        out['g'] = {'k': 'none'}
    return out
