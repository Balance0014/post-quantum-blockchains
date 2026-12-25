#!/usr/bin/env python3
"""Two styles of the image maker (/make/, 0.7.37): what a project said beside what the original sources show, and several chains on one
time axis. Nothing here decides a stage or states a fact of its own.

said   data/said.json, chain by chain: 2 to 4 pairs. `said` is a public statement on record in data/chains.json (an entry of x_talk from
       the project's own account, or a milestone; same date, same address) in one short sentence; `found` is what the original sources of
       that chain show, in one short sentence with the address it rests on, and `k`, one of six verdicts (KINDS): ok only where
       nothing is held back; off for what is confirmed and not on mainnet (a testnet, a devnet, code that is switched off). A plan carries `until`,
       the last day its date can mean: when that day has passed the pair is no longer offered. A chain is offered with two pairs or more.
       Pairs go out of date, so every chain keeps what they were read against: `stage`, `newest` (the day of its newest step), `steps` (how
       many dated steps it has) and `checked` (the day somebody read them). When one of these has moved, scripts/validate.py stops and the page
       leaves the chain out until the pairs have been read again:
         python3 scripts/said.py               the chains to read again, each pair beside what is new
         python3 scripts/said.py --read <id>   after reading (and correcting) them: writes stage, newest, steps and checked
time   the dated rows of the chain page (scripts/steps.py rows_of) and the dates it has published (targets_of): the same days, never a new one."""
import datetime as dt
import json
import re
import sys
from pathlib import Path

import listing as LST
import share as SHARE
import steps as STEPS

ROOT = Path(__file__).resolve().parents[1]
KINDS = ('ok', 'off', 'part', 'limit', 'plan', 'none')
MIN_PAIRS, MAX_PAIRS = 2, 4
MAX = {'zh': 38, 'en': 84}  # characters: what the image holds at a size a phone shows (the browser test draws every one)
# words that hold something back: beside them the green verdict would say more than the sentence does
NO_MAIN = {'zh': re.compile(r'主网(?:上的开关)?(?:都|也|现在)?还?(?:没|不能|不行|关着)'), 'en': re.compile(r'not (?:yet )?(?:live )?on mainnet|mainnet (?:has not|does not|cannot|switch is still off)', re.I)}
TEST_NET = {'zh': re.compile('测试网|开发网|预览网'), 'en': re.compile('testnet|test network|devnet|preview network', re.I)}
ON_MAIN = {'zh': re.compile(r'主网 \d'), 'en': re.compile(r'mainnet (?:on|since) \d|on mainnet since', re.I)}  # "主网 12 月 9 日": it did reach mainnet


def held_back(lang, s, f):
    t = f'{s.get(lang) or ""} {f.get(lang) or ""}'
    return bool(NO_MAIN[lang].search(t) or (TEST_NET[lang].search(t) and not ON_MAIN[lang].search(f.get(lang) or '')))


DAY = re.compile(r'^\d{4}-\d{2}(-\d{2})?$')


def load(path=None):
    return json.loads((path or ROOT / 'data' / 'said.json').read_text(encoding='utf-8'))


def record_of(c):
    """What the pairs of a chain are read against: its stage, the day of its newest step and how many dated steps it has."""
    return {'stage': c['stage'], 'newest': (c.get('latest_step') or {}).get('date'), 'steps': len([m for m in c.get('milestones') or [] if m.get('date')])}


def moved(r, c):
    """Why the pairs of a chain have to be read again, in words; '' while they still stand."""
    now, why = record_of(c), []
    if r.get('stage') != now['stage']:
        why.append(f'the stage was {r.get("stage")}, it is {now["stage"]}')
    if r.get('newest') != now['newest']:
        why.append(f'the newest step was of {r.get("newest")}, it is of {now["newest"]}')
    if r.get('steps') != now['steps']:
        why.append(f'the timeline had {r.get("steps")} steps, it has {now["steps"]}')
    if not re.match(r'^\d{4}-\d{2}-\d{2}$', r.get('checked') or '') or r['checked'] < (now['newest'] or ''):
        why.append(f'read on {r.get("checked")}, the newest step is of {now["newest"]}')
    return '; '.join(why)


def rows_of(doc, c, today):
    """The pairs of a chain (its entry in data/chains.json) that can be shown on this day; [] when fewer than two are left or its record has moved."""
    r = doc['chains'].get(c['id'])
    if not r or moved(r, c):
        return []
    rows = [p for p in r['rows'] if not (p['found']['k'] == 'plan' and p['found']['until'] < today)]
    return rows if len(rows) >= MIN_PAIRS else []


def page(doc, chains, ids, lang, today):
    """For /make/: {chain id: [[day, said, verdict, found], …]} in one language, for the chains the page lists."""
    out = {}
    for c in chains:
        rows = rows_of(doc, c, today) if c['id'] in ids else []
        if rows:
            out[c['id']] = [[p['said']['date'], p['said'][lang], p['found']['k'], p['found'][lang]] for p in rows]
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
        if not LST.is_listed(c):
            out.append(f'{cid} is not listed: every image is made of the listed chains')
        if moved(r, c):
            out.append(f'{cid}: {moved(r, c)}. Read its pairs again (python3 scripts/said.py), correct them, then python3 scripts/said.py --read {cid}')
        if not MIN_PAIRS <= len(r.get('rows') or []) <= MAX_PAIRS:
            out.append(f'{cid}: {MIN_PAIRS} to {MAX_PAIRS} pairs')
        said_on, urls = statements(c) | {(None, t['url']) for t in (recs.get(cid) or {}).get('targets') or []}, sources(c, recs.get(cid) or {})
        for i, p in enumerate(r.get('rows') or []):
            s, f, at = p.get('said') or {}, p.get('found') or {}, f'{cid}.rows[{i}]'
            if not DAY.match(s.get('date') or '') or not {(s['date'], s.get('url')), (None, s.get('url'))} & said_on:
                out.append(f'{at}.said: the date and url of an entry on record (x_talk of the project, a milestone, unverified, or a target of data/steps.json)')
            if f.get('url') not in urls and not (re.match(r'^\d{4}-\d{2}-\d{2}$', (f.get('read') or {}).get('date') or '') and (f['read'].get('what') or '').strip()):
                out.append(f'{at}.found.url: not a source of this chain in data/chains.json or data/steps.json; a source of its own needs read: {{date, what}}')
            if f.get('k') == 'ok' and any(held_back(lang, s, f) for lang in MAX):
                out.append(f'{at}.found.k: the words speak of a test network or of what mainnet does not have, so the verdict is off (or part, limit), never ok')
            if f.get('k') not in KINDS:
                out.append(f'{at}.found.k: {", ".join(KINDS)}')
            if (f.get('k') == 'plan') != bool(re.match(r'^\d{4}-\d{2}-\d{2}$', f.get('until') or '')):
                out.append(f'{at}.found.until: the last day its date can mean, on a plan and only there')
            for side, x in (('said', s), ('found', f)):
                for lang, top in MAX.items():
                    t = x.get(lang) or ''
                    if not t.strip() or len(t) > top:
                        out.append(f'{at}.{side}.{lang}: {len(t)} characters, 1 to {top}')
                    if re.search(r'[「」『』【】→#“”]|——|……|…', t):
                        out.append(f'{at}.{side}.{lang}: no quotation marks, dashes or arrows: the ready text carries the sentence as it is')
                    if not re.search(r'[。？]$' if lang == 'zh' else r'[.?]$', t):
                        out.append(f'{at}.{side}.{lang}: a whole sentence, with its full stop')
    return out


# ---------- the time axis ----------
FIRST = {'proposal': 'p', 'code': 'c'}  # what the first step on record was; anything else is research


def time_of(v, rec, lang, today):
    """One chain's row: m [[what, day, stage], …] in order (r, p, c: its first step on record; then t testnet, m mainnet, d default; a step
    without a day on record is not in it), g: the date it has published, or plan where it published a plan without one."""
    s, m, seen = v['stage'], [], {}
    moved = {h['to']: h for h in v.get('history') or [] if h.get('from') is not None and h['to'] > h['from']}
    for r in v['steps']:
        lv = r['lv'][0]
        if r['k'] in ('done', 'now') and r.get('date') and lv:
            # a dot is the day the chain got there, the day /changes/ gives the same step (share.py event_row). Where the change has no dated
            # entry: the row's own day, which on the step a chain is on is that of its newest entry, so never after the day we rated it
            h = moved.get(lv)
            ev = h and SHARE.event_row(v, h)
            day = ev['date'] if ev else min(r['date'], h['date']) if h else r['date']
            seen[lv] = (day, r.get('t'), r['k'])
    first = min((seen[lv] + (lv,) for lv in (1, 2) if lv in seen), default=None)
    if first:
        m.append([FIRST.get(first[1], 'r') if first[2] == 'done' else 'rp'[first[3] - 1], first[0], first[3]])
    if s == 2 and first and first[3] != 2 and 2 in seen:
        m.append(['p', seen[2][0], 2])
    m += [[k, seen[lv][0], lv] for lv, k in ((3, 't'), (4, 'm'), (5, 'd')) if lv in seen]
    out = {'m': sorted(m, key=lambda x: (x[1], x[2]))}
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
    return out


def main(args):
    path = ROOT / 'data' / 'said.json'
    doc, by = load(path), {c['id']: c for c in json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']}
    if args[:1] == ['--read']:
        for cid in args[1:]:
            r = doc['chains'][cid]
            doc['chains'][cid] = dict(record_of(by[cid]), checked=dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date().isoformat(), rows=r['rows'])
        path.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        return 0
    old = [cid for cid, r in doc['chains'].items() if moved(r, by[cid])]
    for cid in old:
        r, c = doc['chains'][cid], by[cid]
        print(f'\n{cid}: {moved(r, c)}')
        for p in r['rows']:
            print(f'  {p["said"]["date"]} said: {p["said"]["zh"]}\n             found ({p["found"]["k"]}): {p["found"]["zh"]}')
        for m in sorted((m for m in c['milestones'] if m.get('date')), key=lambda m: m['date'])[-3:]:
            print(f'  new? {m["date"]} {m["zh"]} [{(m.get("status") or {}).get("zh", "")}]')
    print(f'{len(doc["chains"])} chains with pairs, {len(old)} to read again')
    return 1 if old else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
