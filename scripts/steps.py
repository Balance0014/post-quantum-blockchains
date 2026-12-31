#!/usr/bin/env python3
"""The way from stage 0 to stage 5, chain by chain (0.7.31): what the steps on a chain page, the timeline, the group pages and the
comparison show about the way ahead. Read from data/steps.json, data/chains.json and the stage; nothing here decides a stage.

A row is one step, or several steps that have nothing of their own to say:
  done   a step before the present one, with its day, one sentence and its source; `open` when that step's own condition is not met
  none   earlier steps with no day of their own (or, on a chain that was post-quantum from the start, steps it never had); `more`: the
         timeline below holds entries of that kind, all of them later than the step after it
  now    the present step: its day and the sentence the stage rests on
  next   the step after it: what is missing, and the date somebody gave for it
  later  the steps after that; a date somebody gave stands on the step it is for (0.7.41: "contracts on mainnet in January" stood under Testnet)
`python3 -B scripts/steps.py` prints every chain's rows (TSV)."""
import calendar
import datetime as dt
import json
import re
import sys
from pathlib import Path

import answer as ANS
import listing as LST

ROOT = Path(__file__).resolve().parents[1]
MON = ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')
# what the next stage asks for (docs/stages.md), said for a chain of which nothing more exact is on record; the key is the present stage
NEED = {0: {'en': 'A public post-quantum plan', 'zh': '公开的抗量子计划'},
        1: {'en': 'A post-quantum proposal merged into the project’s repository', 'zh': '抗量子提案被收进提案库'},
        2: {'en': 'A public testnet where holders can sign transfers with a post-quantum signature', 'zh': '公开测试网上，持币人能用抗量子签名授权转账'},
        3: {'en': 'Mainnet letting holders choose a post-quantum signature', 'zh': '主网上，持币人可以选用抗量子签名'},
        4: {'en': 'New wallets using a post-quantum signature by default; today it is a choice', 'zh': '新钱包默认就用抗量子签名，现在要自己选'}}
SET_BY = {'team': {'en': 'set by the team', 'zh': '项目团队定的'}, 'foundation': {'en': 'set by the foundation', 'zh': '基金会定的'},
          'founder': {'en': 'said by the founder on X', 'zh': '项目创始人在 X 上说的'}, 'draft': {'en': 'from a draft, not decided', 'zh': '草案里写的，还没定'}}
# what a holder turns it on with, in the order the list page shows them; `wallet3` is a wallet from somebody other than the project
TOOLS = ('wallet', 'cli', 'sdk', 'wallet3', 'none')
OLD_COINS = ('in_place', 'new_address', 'both')
DUE = ('roadmap', 'proposal', 'contracts', 'testnet', 'mainnet', 'default')  # contracts: mainnet contracts will check the signatures, accounts still cannot sign with them (0.7.67: no mainnet opt-in, docs/stages.md)
DATE = re.compile(r'^(\d{4})(?:-(?:(\d{2})(?:-(\d{2}))?|Q([1-4])|H([12])))?$')


_DOC = {}


def load(path=None):
    path = path or ROOT / 'data' / 'steps.json'
    if path not in _DOC:
        _DOC[path] = json.loads(path.read_text(encoding='utf-8'))
    return _DOC[path]


def span(d):
    """The first and the last day a date can mean: '2027-Q1' -> 2027-01-01, 2027-03-31."""
    m = DATE.match(d)
    if not m:
        raise ValueError(f'not a date: {d}')
    y, mo, day, q, h = (int(x) if x else None for x in m.groups())
    if day:
        return dt.date(y, mo, day), dt.date(y, mo, day)
    a, b = (mo, mo) if mo else (3 * q - 2, 3 * q) if q else (6 * h - 5, 6 * h) if h else (1, 12)
    return dt.date(y, a, 1), dt.date(y, b, calendar.monthrange(y, b)[1])


# 0.7.39: a date for a paper is not a date for a launch (Bitcoin's stood in the row of the testnet step)
ONLY = {'contracts': {'en': 'not usable on mainnet yet', 'zh': '不算主网能用'}, 'proposal': {'en': 'not a launch', 'zh': '不是上线'}, 'roadmap': {'en': 'not a launch', 'zh': '不是上线'}}


def say_target(d, lang):
    """A target date in words: 2027-Q1 -> 2027 年第一季度 / Q1 2027."""
    m = DATE.match(d)
    y, mo, day, q, h = m.groups()
    if day:
        return d if lang == 'zh' else f'{int(day)} {MON[int(mo) - 1]} {y}'
    if lang == 'zh':
        return f'{y} 年' + (f' {int(mo)} 月' if mo else f"第{'一二三四'[int(q) - 1]}季度" if q else ('上半年' if h == '1' else '下半年') if h else '')
    return f'{MON[int(mo) - 1]} {y}' if mo else f'Q{q} {y}' if q else (f"{'First' if h == '1' else 'Second'} half of {y}" if h else y)


def targets_of(rec, today):
    """The dates given for a chain, earliest first: `past` when the last day a date can mean is over (the chain is not there yet, or it would have moved)."""
    out = []
    for t in rec.get('targets') or []:
        a, b = span(t['date'])
        out.append({'when': t.get('say') or {l: say_target(t['date'], l) for l in ('en', 'zh')}, 'en': t['en'], 'zh': t['zh'], 'by': t.get('by') or SET_BY[t['set_by']],
                    'url': t['url'], 'due': t['due'], **({'only': ONLY[t['due']]} if t['due'] in ONLY else {}), **({'done': t['done']} if t.get('done') else {}), 'from': a.isoformat(), 'to': b.isoformat(), 'past': b.isoformat() < today})
    return sorted(out, key=lambda t: (t['to'], t['from']))


LEVEL = {'roadmap': 1, 'proposal': 2, 'contracts': 2, 'testnet': 3, 'mainnet': 4, 'default': 5}


def step_of_target(due, stage):
    """The step a published date stands on: the one it is for. A date for a step the chain has already reached (one more proposal, a vote)
    is for what comes next, and says itself that it is no launch (ONLY)."""
    return max(LEVEL[due], stage + 1)


def undated(text, d, lang):
    """The sentence without the day that already stands in front of it."""
    if not d or len(d) != 10:
        return text
    if lang == 'zh':
        for a, b in ((f'自 {d} 起，', ''), (f'自 {d} 起', ''), (f'自 {d} ', '自'), (f'已于 {d} ', '已'), (f'于 {d} ', ''), (f'（{d}）', ''), (f'（{d}，', '（'), (f'{d}，', ''), (f'）{d} ', '）'), (f' {d} 的', '的'), (f' {d} ', ' ')):
            text = text.replace(a, b)
        return re.sub(r'(?<=[\u4e00-\u9fff]) (?=[\u4e00-\u9fff])', '', text.strip())  # "官网 2026-12-11 发布": no gap where the day was
    y, m, day = d.split('-')
    for D in (d, f'{int(day)} {MON[int(m) - 1]} {y}', f'{calendar.month_name[int(m)]} {int(day)}, {y}', f'{int(day)} {calendar.month_name[int(m)]} {y}'):
        text = re.sub(rf'^(?:Since|On|From) {re.escape(D)},? (\w)', lambda x: x.group(1).upper(), text)
        for a in (f' ({D})', f' on {D}', f' of {D}', f' since {D}'):
            text = text.replace(a, '')
        text = text.replace(f'({D}, ', '(').replace(f', {D})', ')')
    return text


def basis_day(c, rec, basis_src):
    """The day of the present step: since when mainnet has it (stages 4 and 5), else the day of the newest milestone the stage sentence cites;
    at stage 0 the day we last looked."""
    if c['stage'] >= 4:
        since = c.get('pq_mainnet_since') or {}
        return since.get('launch') or since.get('date')   # 0.7.47: the project's own launch month, where block 1 carries another date (Minima)
    if c['stage'] == 0:
        return c['last_reviewed']
    if (rec.get('now') or {}).get('date'):
        return rec['now']['date']
    urls = {basis_src, *(p['url'] for p in c.get('basis_parts') or [])}
    return max((m['date'] for m in c.get('milestones') or [] if m.get('date') and urls & cited(m)), default=None)


# the kind of timeline entry that is a step's own: what a step without a day in data/steps.json falls back on
OF_STEP = {1: 'research', 2: 'proposal', 3: 'testnet'}


def recorded(c, lv, before):
    """The earliest dated timeline entry of a step's own kind, when it is not later than the step after it (0.7.39: a chain page said "no
    record" for a step its own timeline dates)."""
    # an unmerged proposal is not step 2 (docs/stages.md), so it is no day for it
    ok = lambda m: lv != 2 or not re.search(r'not merged|\bopen\b', (m.get('status') or {}).get('en') or '', re.I)
    ms = sorted((m for m in c.get('milestones') or [] if m['type'] == OF_STEP.get(lv) and m.get('date') and ok(m)), key=lambda m: m['date'])
    return ms[0] if ms and before and ms[0]['date'] <= before else None


def rated(cid, lv):
    """The day this site rated a chain at a level (data/stage-history.json), or None: said for a step without a day of its own."""
    return next((h['date'] for h in load(ROOT / 'data' / 'stage-history.json')['changes'].get(cid, []) if h['to'] == lv and h['from'] < lv), None)


def rows_of(c, rec, native, basis_src, today):
    s, path = c['stage'], dict(rec.get('path') or {})
    if not native:
        after = basis_day(c, rec, basis_src)
        for lv in range(s - 1, 0, -1):
            m = None if str(lv) in path else recorded(c, lv, after)
            if m:
                say = m.get('news') or {'en': m['name'], 'zh': m.get('zh') or m['name']}
                path[str(lv)] = {'date': m['date'], 'url': m['source_url'], **{l: undated(say[l], m['date'], l) for l in ('en', 'zh')}}
            after = (path.get(str(lv)) or {}).get('date') or after
    kind = {(m.get('date'), m.get('source_url')): m['type'] for m in c.get('milestones') or []}
    rows, gap, said = [], [], rec.get('undated') or {}  # undated: why a step passed has no day, in a sentence of its own (TRON's step 2)

    def close():
        if gap:
            more = not native and any(m['type'] in {OF_STEP.get(lv) for lv in gap} for m in c.get('milestones') or [])
            ours = rated(c['id'], gap[0]) if len(gap) == 1 and not native else None
            own = said.get(str(gap[0])) if len(gap) == 1 and not native else None
            rows.append({'k': 'none', 'lv': list(gap), 'native': native, **({'more': True} if more else {}), **({'ours': ours} if ours else {}), **({'say': own} if own else {})})
            gap.clear()
    for lv in range(1, s):
        p = path.get(str(lv))
        if p and not native:
            close()
            rows.append(dict({'k': 'done', 'lv': [lv], 'date': p['date'], 'en': p['en'], 'zh': p['zh'], 'url': p['url'], 't': kind.get((p['date'], p['url']))}, **({'open': True} if p.get('open') else {})))
        else:
            if str(lv) in said or (gap and str(gap[-1]) in said):
                close()
            gap.append(lv)
    close()
    d = basis_day(c, rec, basis_src)
    own = rec.get('now') or {}
    # 0.7.41: the source beside a day is the record of that day (Kaspa's day in October opened a roadmap of December). A sentence of its own is
    # about that record and cites it; the stage sentence keeps its own source, and the day has a link beside it, as at stages 4 and 5
    day_src = own.get('url') if 0 < s < 4 else None
    parts = [] if own.get('zh') else [{l: undated(p[l], d, l) for l in ('en', 'zh')} | {'url': p['url'], 'label': p.get('label')} for p in c.get('basis_parts') or []]
    rows.append({'k': 'now', 'lv': [s], 'date': d, 'since': (c.get('pq_mainnet_since') or {}).get('basis') if s >= 4 else None, 'looked': s == 0,
                 'parts': parts or [{l: own.get(l) or undated(c['stage_basis'][l], d, l) for l in ('en', 'zh')} | (
                     {'url': day_src, 'label': None} if day_src and own.get('zh') else {'url': basis_src, 'label': (c.get('basis_cite') or {}).get('label')})],
                 **({'day_url': day_src} if day_src and not own.get('zh') else {})})
    # 0.7.60: a sentence that tells several things cites each: the others follow the first source, by name
    rows[-1]['parts'] += [{'en': '', 'zh': '', 'url': x['url'], 'label': {l: x[l] for l in ('en', 'zh')}} for x in own.get('src') or []]
    if s < 5:
        at = {}
        for t in targets_of(rec, today):
            at.setdefault(step_of_target(t['due'], s), []).append(t)
        rows.append({'k': 'next', 'lv': [s + 1], 'need': rec.get('need') or NEED[s], 'targets': at.get(s + 1, []), 'plan': 'plan' in rec, 'plan_url': (rec.get('plan') or {}).get('url'),
                     **({'after': True} if at and s + 1 not in at else {})})
        for lv in range(s + 2, 6):
            if lv in at:
                rows.append({'k': 'later', 'lv': [lv], 'targets': at[lv]})
            elif rows[-1]['k'] == 'later' and 'targets' not in rows[-1]:
                rows[-1]['lv'].append(lv)
            else:
                rows.append({'k': 'later', 'lv': [lv]})
        for r in rows:  # a step alone with no date says what it takes (the last one has a line of its own); several share one row and are only named
            if r['k'] == 'later' and 'targets' not in r and len(r['lv']) == 1 and r['lv'][0] < 5:
                r['need'] = NEED[r['lv'][0] - 1]
    return rows


def cited(m):
    return {m.get('source_url'), *(x if isinstance(x, str) else x['url'] for x in m.get('extra_sources') or [])}


def day_errors(c, now):
    """A day of the present step and the source shown beside it have to be one record (stages 1 to 3; later the day is mainnet's)."""
    day, url = now.get('date'), now.get('url')
    if url and not (day and 0 < c['stage'] < 4):
        return ['url goes with a date, at stages 1 to 3']
    if url and not any(m.get('date') == day and m.get('source_url') == url for m in c.get('milestones') or []):
        return ['url rests on a milestone of data/chains.json (same date and source_url)']
    if day and not url and 0 < c['stage'] < 4:
        shown = {(c.get('basis_cite') or {}).get('url'), *([] if now.get('zh') else [p['url'] for p in c.get('basis_parts') or []])}
        if not any(m.get('date') == day and shown & cited(m) for m in c.get('milestones') or []):
            return [f'the source shown is not a record of {day}: give the url of the milestone of that day']
    return []


def dated(t, lang):
    """The ways a sentence can give a target's date: its own words, the day, or its month, quarter or half."""
    d = t.get('date') or ''
    y, m = d[:4], d[5:7]
    if not DATE.match(d) or not m:  # a year alone is too common a word to tell by
        return []
    if m[0] in 'QH':
        n = int(m[1])
        return [f'{m} {y}'] if lang == 'en' else [f'{y} 年第{"一二三四"[n - 1]}季度' if m[0] == 'Q' else f'{y} 年{"上下"[n - 1]}半年']
    return [f'{calendar.month_name[int(m)]} {y}'] if lang == 'en' else [f'{y} 年 {int(m)} 月', d[:7] + '-']


def errors(doc, chains):
    """What is wrong with data/steps.json, as sentences; `chains` is the list of data/chains.json."""
    by, out = {c['id']: c for c in chains}, []
    both = lambda x: isinstance(x, dict) and all((x.get(l) or '').strip() for l in ('en', 'zh'))
    for cid, r in doc['chains'].items():
        c = by.get(cid)
        if not c:
            out.append(f'{cid} is not in data/chains.json')
            continue
        for lv, p in (r.get('path') or {}).items():
            if not (lv.isdigit() and 1 <= int(lv) < c['stage']):
                out.append(f'{cid}.path.{lv}: the chain is at stage {c["stage"]}; a step before it is 1 to {c["stage"] - 1}')
            if not both(p):
                out.append(f'{cid}.path.{lv}: one sentence in each language')
            if not any(m.get('date') == p.get('date') and m.get('source_url') == p.get('url') for m in c.get('milestones') or []):
                out.append(f'{cid}.path.{lv}: rests on a milestone of data/chains.json (same date and source_url)')
        for lv, p in (r.get('undated') or {}).items():
            if not (lv.isdigit() and 1 <= int(lv) < c['stage'] and both(p)) or lv in (r.get('path') or {}):
                out.append(f'{cid}.undated.{lv}: a sentence in both languages for a step passed that has no day')
        if 'now' in r and not (set(r['now']) <= {'date', 'url', 'en', 'zh', 'src'} and ('en' in r['now']) == ('zh' in r['now']) and r['now']):
            out.append(f'{cid}.now: a date, a sentence in both languages, or both; url is the record of that day')
        for k, o in [('now', r.get('now') or {}), *(r.get('path') or {}).items()]:  # the page writes the day in front of the sentence
            y, m = (o.get('date') or '').split('-')[:2] if (o.get('date') or '').count('-') else ('', '')
            if m and (f'{y} 年 {int(m)} 月' in (o.get('zh') or '') or f' in {calendar.month_name[int(m)]} {y}' in (o.get('en') or '')):
                out.append(f'{cid}.{k}: the sentence says {y}-{m} again; the page already writes the day in front of it')
        out += [f'{cid}.now: {x}' for x in day_errors(c, r.get('now') or {})]
        now, on_file = r.get('now') or {}, json.dumps([c, r.get('targets')], ensure_ascii=False)
        if 'src' in now and not (both(now) and now['src'] and all(both(x) and f'"{x.get("url")}"' in on_file for x in now['src'])):
            out.append(f'{cid}.now.src: the further sources of a sentence of its own, each with a name in both languages and an address this chain already cites')
        shown = {now.get('url') or (c.get('basis_cite') or {}).get('url'), *(x.get('url') for x in now.get('src') or [])}
        for t in r.get('targets') or []:  # 0.7.60: the day's record cannot carry a date set elsewhere
            if both(now) and any(w in now[l] for l in ('en', 'zh') for w in dated(t, l)) and t['url'] not in shown:
                out.append(f'{cid}.now: the sentence gives the date {t["date"]}, whose source is not beside it: add it to now.src ({t["url"]})')
        if 'need' in r and not both(r['need']):
            out.append(f'{cid}.need: both languages')
        if 'need' in r and len(r['need']['zh']) > 40:
            out.append(f'{cid}.need.zh: {len(r["need"]["zh"])} characters, at most 40')
        if c['stage'] >= 4 and ('plan' in r or any(t.get('due') != 'default' for t in r.get('targets') or []) or c['stage'] == 5 and r.get('targets')):
            out.append(f'{cid}: usable on mainnet (stage {c["stage"]}): the only date left to give is when it becomes the default (due: default, stage 4)')
        if c['stage'] < 4 and any(t.get('due') == 'default' for t in r.get('targets') or []):
            out.append(f'{cid}.targets: due "default" is for a chain at stage 4')
        if r.get('targets') and 'plan' in r:
            out.append(f'{cid}: either dated targets or a plan without a date')
        for i, t in enumerate(r.get('targets') or []):
            if not DATE.match(t.get('date') or ''):
                out.append(f'{cid}.targets[{i}].date: YYYY, YYYY-H1, YYYY-Q1, YYYY-MM or YYYY-MM-DD')
            if not both(t) or not str(t.get('url')).startswith('https://') or t.get('due') not in DUE or t.get('set_by') not in SET_BY or type(t.get('checked')) is not bool:
                out.append(f'{cid}.targets[{i}]: en, zh, an https url, due ({", ".join(DUE)}), set_by ({", ".join(SET_BY)}) and checked (true or false)')
        if 'audit' in r and (c.get('audit') or not both(r['audit']) or not r['audit'].get('value') or not str(r['audit'].get('source_url')).startswith('https://')):
            out.append(f'{cid}.audit: value, en, zh and an https source_url, and only while data/chains.json has none')
        p, k = r.get('proposal'), r.get('code')
        if p is not None and (p.get('kind') not in PROPOSAL or not str(p.get('url')).startswith('https://')):
            out.append(f'{cid}.proposal: kind ({", ".join(PROPOSAL)}) and an https url')
        if k is not None and (k.get('state') not in (*CODE, 'no_record') or k.get('state') != 'no_record' and not both(k) and not CODE[k['state']] or 'url' in k and not str(k['url']).startswith('https://')):
            out.append(f'{cid}.code: state (no_record, {", ".join(CODE)}), an https url; en and zh where the state alone does not say it')
    # a chain holders have to turn it on for says with what, and what becomes of the coins they hold (the list page and the comparison)
    for cid, c in by.items():
        r = doc['chains'].get(cid) or {}
        if c['stage'] in (1, 2) and LST.is_listed(c) and not r.get('code'):
            out.append(f'{cid}.code: at stage 1 and 2 (state no_record when there is none)')
        if c['stage'] != 4 or not LST.is_listed(c):
            continue
        tool, old = r.get('tool') or {}, r.get('old_coins') or {}
        if not both(tool) or tool.get('kind') not in TOOLS or not str(tool.get('url')).startswith('https://'):
            out.append(f'{cid}.tool: at stage 4: kind ({", ".join(TOOLS)}), en, zh and an https url')
        if ANS.has_tool(c.get('pq_tool')) and tool.get('kind') not in ('wallet', 'cli'):
            out.append(f'{cid}.tool: data/chains.json names a wallet or command (pq_tool), so its kind is wallet or cli')
        if old.get('value') not in OLD_COINS or not str(old.get('url')).startswith('https://'):
            out.append(f'{cid}.old_coins: at stage 4: value ({", ".join(OLD_COINS)}) and an https url')
    return out


def tool_of(c, rec):
    """What a holder turns it on with. A chain that joins by its own date before its row was reviewed gets what its data already names, else "none
    confirmed" with the source of its stage."""
    if rec.get('tool'):
        return rec['tool']
    p = c.get('pq_tool') or c.get('tool') or {}
    if ANS.has_tool(p):
        return {'kind': 'wallet' if p.get('use') == 'wallet' else 'cli', 'zh': p['zh'], 'en': p['name'], 'url': p['url']}
    return {'kind': 'none', 'zh': '出处', 'en': 'Source', 'url': c.get('basis_src') or c['listing']['source']}


def ahead(chains, today):
    """What the timeline shows to the right of today: every date the chains not yet usable have published, in order, and the chains with a plan but
    no date and with nothing dated on record. With the usable chains they are all the chains given."""
    recs = {c['id']: load()['chains'].get(c['id'], {}) for c in chains}
    ways = {c['id']: way(c, recs[c['id']]) for c in chains}
    goals = [{'id': c['id'], 'due': t['due'], **{k: t[k] for k in ('en', 'zh', 'when', 'by', 'url', 'to', 'past', 'done') if k in t}} for c in chains if ways[c['id']] == 'target' for t in targets_of(recs[c['id']], today)]
    for g in goals:  # an early-in-the-year date ends with the year on record, but is read, and drawn, before the dates later in it
        if g['when']['en'].startswith('Early '):
            g['ord'] = g['to'][:4] + '-01-31'
    return {'goals': sorted(goals, key=lambda g: (g.get('ord') or g['to'], g['due'] != 'mainnet', next(c['name'] for c in chains if c['id'] == g['id']).lower())),
            **{k: [c['id'] for c in sorted(chains, key=lambda c: c['name'].lower()) if ways[c['id']] == k] for k in ('plan', 'none')}}


# the pages of stage 1 and 2: how far the proposal and the code are; what the code covers is said when it is not accounts
PROPOSAL = {'merged': {'en': 'In the proposal repository', 'zh': '已收进提案库'}, 'open': {'en': 'Proposal under review', 'zh': '提案在审'}, 'discussion': {'en': 'Under discussion', 'zh': '讨论中'},
            'motion': {'en': 'Research motion adopted', 'zh': '研究动议已通过'}, 'plan': {'en': 'Plan published, no proposal', 'zh': '公布了计划，没有提案'}}
CODE = {'no_core_code': {'en': 'Demo code only', 'zh': '只有演示代码'}, 'not_public': {'en': 'Code not public', 'zh': '代码没有公开'}, 'unmerged': {'en': 'Written, not merged', 'zh': '写了，还没合并'},
        'test_branch': {'en': 'On a test branch', 'zh': '在测试分支里'}, 'merged': {'en': 'Merged, not switched on', 'zh': '已合并，还没启用'}, 'merged_library_only': None,
        'running_testnet': {'en': 'Running on testnet', 'zh': '测试网在用'}, 'running_mainnet': {'en': 'Running on mainnet', 'zh': '主网在用'}, 'running_mainnet_not_verified': None}
COVERS = {'nodes_validators': {'en': 'nodes only', 'zh': '只管节点'}, 'contracts_only': {'en': 'contracts only', 'zh': '只管合约'}, 'credentials_only': {'en': 'credentials only', 'zh': '只管凭证'}}
NO_RECORD = {'en': 'No record', 'zh': '没有记录'}
# said instead of "no record" where the chain's page does hold something of the kind, or gives the reason
OTHER_CODE = {'en': 'None for signatures; other code on its page', 'zh': '没有管签名的；别的代码见链页'}
NO_PROPOSAL = {'en': 'No formal proposal; drafts on its page', 'zh': '没有正式提案；相关文件见链页'}
NO_DATE = {'en': 'No published date found', 'zh': '没查到公布的日期'}
# 0.7.41: a chain that has said it is working on this and gave no day. Not "a plan without a date": some of them have no plan yet
NO_ANNOUNCED = NO_DATE  # 0.7.42: two ways to say it ("No date announced" for a plan) read as two findings; the plan's source stands beside it


def contract_checks(stage, rec, algo=None):
    """Where contracts of a stage 2 chain can already check post-quantum signatures while its holders still cannot sign a transfer with
    them: 'mainnet', 'testnet' or None. Read from the chain's code record alone (data/steps.json): it covers contracts only and it runs.
    'accounts' is mainnet too, where the chain's own scheme line (algo: algo_label.en of data/chains.json) says that contract accounts can
    use them: there only ordinary accounts cannot (Stellar), and "holders cannot" would be untrue.
    Such a chain's news says "works on testnet" beside the step "Proposal", so every place that shows both adds half a sentence for it."""
    k = rec.get('code') or {}
    at = {'running_mainnet': 'mainnet', 'running_testnet': 'testnet'}.get(k.get('state')) if stage == 2 and k.get('covers') == 'contracts_only' else None
    return 'accounts' if at == 'mainnet' and 'for contract accounts' in (algo or '') else at


def audit_of(c, rec):
    """The audit record of a chain: its own in data/chains.json, else what the review of 22 December found."""
    return c.get('audit') or rec.get('audit')


def goal_of(rec, lang, today):
    """The next date a chain has set (the last one that passed when none is ahead), a plan without a date, or None."""
    ts = targets_of(rec, today)
    t = next((x for x in ts if not x['past']), ts[-1] if ts else None)
    if t:
        return {'t': t['when'][lang], 's': t[lang] + ((f"（{t['only'][lang]}）" if lang == 'zh' else f" ({t['only'][lang]})") if t.get('only') else ''), 'b': t['by'][lang], 'u': t['url'], **({'o': 1} if t.get('only') else {}), **({'p': 1} if t['past'] else {})}
    return {'t': NO_ANNOUNCED[lang], **({'u': rec['plan']['url']} if rec['plan'].get('url') else {})} if 'plan' in rec else None


def ladder(rows, day=lambda r: r.get('date')):
    """The steps of a chain, one per stage from 1 to 5: [what it is, the day it got there (day: share.py reached)]."""
    out = {}
    for r in rows:
        for lv in r['lv']:
            out[lv] = [('skip' if r.get('native') else 'open' if r.get('open') else r['k']), day(r) if r['k'] in ('done', 'now') and r.get('date') else None]
    return [out[lv] for lv in range(1, 6)]


def early_of(c, rec, lang, today):
    """One row of the stage 1 and 2 groups: the proposal, how far the code is, the next date. A cell with nothing on record says so (k: 0)."""
    p, k = rec.get('proposal'), rec.get('code') or {'state': 'no_record'}
    none = {'t': NO_RECORD[lang], 'k': 0}
    types = {m['type'] for m in c.get('milestones') or c.get('timeline') or []}  # a view of the page data calls them its timeline
    other = k['state'] == 'no_record' and bool(types & {'code', 'testnet'})
    plain = {'t': NO_PROPOSAL[lang], 'k': 0} if 'proposal' in types else none
    code = {'t': OTHER_CODE[lang], 'k': 0} if other else none if k['state'] == 'no_record' else {'t': k.get(lang) or CODE[k['state']][lang], **({'u': k['url']} if k.get('url') else {}), **({'g': COVERS[k['covers']][lang]} if k.get('covers') in COVERS else {})}
    return [{'t': PROPOSAL[p['kind']][lang], 'u': p['url']} if p else plain, code, goal_of(rec, lang, today) or {'t': NO_DATE[lang], 'k': 0}]


def way(c, rec):
    """Where a listed chain stands on the way to mainnet: usable today, a target date, a plan without a date, or nothing dated on record."""
    return 'usable' if c['stage'] >= 4 else 'target' if rec.get('targets') else 'plan' if 'plan' in rec else 'none'


if __name__ == '__main__':
    sys.path.insert(0, str(ROOT / 'scripts'))
    import build_site as B
    for v in B.site_views()[4]:
        for r in v['steps']:
            print('\t'.join([v['id'], str(v['stage']), r['k'], ','.join(map(str, r['lv'])), str(r.get('date') or ''),
                             ' / '.join(p['zh'] for p in r.get('parts') or [] if p['zh']) or r.get('zh') or (r.get('need') or {}).get('zh') or '',
                             ' / '.join(p['en'] for p in r.get('parts') or [] if p['en']) or r.get('en') or (r.get('need') or {}).get('en') or '']))
