#!/usr/bin/env python3
"""0.7.5 sharing: what the share images need, used by scripts/build_site.py.

- card_of(view, lang, asof): the lines of one chain's share card (its own sentences from data/chains.json and data/holders.json,
  one language), which /make/, /compare/ and the link-preview cards draw (scripts/site/cards.js, FACT in app.js).
- facts(...): the facts of a page's share image and share text (2026-12-16 design), worked out from the data the page shows;
  scripts/site/say.js turns them into words, in plain language. Only counts and stages: no scores, no advice.
- og_rel(rel): where a page's preview card sits under og/<lang>/.

Neutral by rule (专页 12-09): our 0-5 stages and their names only.
"""
import hashlib
import json
import re
from datetime import date, timedelta
from pathlib import Path

import answer as ANS
import attention
import steps as STEPS
from sig_scatter import proof_only

ROOT = Path(__file__).resolve().parent.parent


def _one(o, lang):
    if isinstance(o, dict):
        return o.get(lang) or o.get('en') or ''
    return o or ''


def _first_sentence(text, lang):
    if not text:
        return ''
    if lang == 'zh':
        i = text.find('。')
        return text[:i + 1] if i >= 0 else text
    # a full stop before a space and a capital, not after an abbreviation ("Babbush et al. (arXiv …" is one sentence)
    for m in re.finditer(r'[.!?](?=\s+[^\sa-z])', text):
        if m.group() == '.' and re.search(r'(^|\s)(al|e\.g|i\.e|etc|vs|cf|approx|ca|no|nos|fig|sec|vol|mr|ms|dr|st|jr|sr|inc|ltd|co|corp|[a-z])$', text[:m.start()], re.I):
            continue
        return text[:m.end()]
    return text


# a sentence of data/stage-history.json that says the earlier stage was our mistake
OWN_ERROR = re.compile(r'\bour (?:own )?(?:error|mistake)\b|我们的错|我们记错', re.I)
OWN_LAG = 30  # days: a chain usable this long before the change did not take that step now


def event_row(v, h):
    """The dated timeline entry behind a stage change: the one with the same source address, on or before the day we rated it.
    An entry known only by its month (Provenance's plan) gives no day."""
    return next((t for t in v.get('timeline') or [] if h.get('url') and t.get('url') == h['url'] and len(t.get('date') or '') == 10 and t['date'] <= h['date']), None)


def event_date(v, h):
    """The day a stage change happened, or its month, or None where nothing on record says (0.7.39: only an entry with the same address was
    looked at, so /changes/ said "no date given" of Zcash's upgrade, whose day stands on its own page). In this order: that entry; the
    day the chain's own page gives the step it moved to; the newest entry from the same place (another merge request of the same work)."""
    t = event_row(v, h)
    step = next((r['date'] for r in v.get('steps') or [] if r['k'] in ('done', 'now') and h['to'] in r['lv'] and r.get('date')), None)
    if t and t.get('type') != 'testnet' and h['to'] == 3 and (h.get('from') or 0) < 3 and step and step <= h['date'] and any(
            m.get('type') == 'testnet' and m.get('date') == step for m in v.get('timeline') or []):
        return step  # the source is a release, the step is the network: Cronos 17 and 21 December, Zcash 15 and 11
    if t:  # the source names one entry; where the page dates the step by an earlier one, the step was reached that day
        return min(t['date'], step) if step and h.get('from') is not None and h['to'] > h['from'] else t['date']
    if h.get('from') is None or h['to'] < h['from'] or own_correction(v, h):
        return None
    if step and step <= h['date']:
        return step
    at = (h.get('url') or '').rpartition('/')[0]
    return max((t['date'] for t in v.get('timeline') or [] if at.count('/') > 3 and (t.get('url') or '').rpartition('/')[0] == at and len(t.get('date') or '') == 10 and t['date'] <= h['date']), default=None)


def event_day(v, h):
    """The day a stage change is dated by, wherever a reader sees it: the day it happened, or the day we rated it where no day is on record."""
    d = event_date(v, h)
    return d if d and len(d) == 10 else h['date']


def reached(v, r):
    """The day a chain got to a step (a row of its page), the same day wherever steps are drawn: the comparison, the timeline picture. The
    row carries the day of its newest entry and the change of stage the day it happened (event_date); where they differ, the earlier.
    0.7.40: Solana's testnet was 17 December on the picture and 24 December in the comparison."""
    lv, day = r['lv'][0], r['date']
    h = next((h for h in v.get('history') or [] if h.get('from') is not None and h['to'] == lv and h['to'] > h['from']), None)
    if not h:
        return day
    ev = event_date(v, h)
    return min(day, ev or h['date'])


def own_correction(v, h):
    """The change only corrects our own record; the chain took no step that day (Quantaureum, 2 to 5 on 2026-12-17, live since September).
    Both must hold: the sentence says the error was ours, and the chain's own dates do not put a step near it (no dated entry with the
    change's source, and its signatures were usable more than OWN_LAG days before, or are not usable at all)."""
    if h.get('from') is None or not OWN_ERROR.search(f"{h.get('en') or ''} {h.get('zh') or ''}") or event_row(v, h):
        return False
    since = (v.get('since') or {}).get('date')
    return not since or since[:10] < (date.fromisoformat(h['date']) - timedelta(days=OWN_LAG)).isoformat()


def up30(v, asof):
    """The chain took a step in the 30 days to the data date: the one count behind /changes/, its share text and the image maker's figure."""
    lo = (date.fromisoformat(asof) - timedelta(days=30)).isoformat()
    return any(h.get('from') is not None and h['to'] > h['from'] and lo < event_day(v, h) <= asof and not own_correction(v, h) for h in v.get('history') or [])


# "Raised from 1 to 3: " / "由 1 升为 3：" and the note in front of the colon ("after an outside correction (#67)")
_MOVE_HEAD = (re.compile(r'^(?:Raised|Lowered|Moved|Corrected|Changed) from \d to \d[^:]*:\s*'), re.compile(r'^由 \d [^：]{1,4} \d[^：]*：\s*'))


def change_said(v, h):
    """What happened, in one sentence, for a stage change: the plain news line of the timeline entry with the same source (dated or not),
    else the first sentence of the change's own reason. {'en', 'zh'} or None. Without it the share said only where the chain stands."""
    nw = next((t['news'] for t in v.get('timeline') or [] if h.get('url') and t.get('url') == h['url'] and (t.get('news') or {}).get('en') and t['news'].get('zh')), None)
    if nw:
        return {'en': nw['en'], 'zh': nw['zh']}
    if not h.get('en') or not h.get('zh'):
        return None
    en, zh = (_first_sentence(rx.sub('', h[k]), k) for rx, k in zip(_MOVE_HEAD, ('en', 'zh')))
    return {'en': en[:1].upper() + en[1:] if v['name'] in en else f"{v['name']}: {en}", 'zh': zh if v['name'] in zh or (v.get('zh_name') or v['name']) in zh else f"{v.get('zh_name') or v['name']}：{zh}"}


def card_of(v, lang, asof):
    hold, four, ex = v.get('hold') or {}, v.get('four') or {}, v.get('expo')
    return {
        'today': _one(hold.get('today'), lang) or _one(four.get('today'), lang) or _one(v.get('holder'), lang),
        'next': _one(hold.get('signal'), lang) or _one(four.get('next'), lang),
        'watch': _one(four.get('watch'), lang),
        'expo': ex and expo_of(v, lang) and {'fig': (ex.get('figure_zh') if lang == 'zh' and ex.get('figure_zh') else ex.get('figure')),
                        'what': _first_sentence(_one(ex, lang), lang), 'url': ex.get('source_url'),
                        'pub': (ex.get('publisher_zh') if lang == 'zh' and ex.get('publisher_zh') else ex.get('publisher'))},
        'tool': (v.get('tool') or {}).get('url') if ANS.has_tool(v.get('tool')) else None, 'src': v.get('basis_src'), 'up30': up30(v, asof), 'u': use_of(v), 'x': expo_of(v, lang), **({'tk': test_kind(v, lang)} if test_kind(v, lang) else {}),
    }


def flash_items(views, upto, recent=(), days=30, progress_days=7):
    """The news style (requirement §8; 专页 12-10, 0.7.8 item 13): material to post every day, newest first, in two kinds.
    - kind "stage": the stage changes we rated in the last `days` days to the data date, one per chain (its newest), each dated by the
      day it happened (event_day; nd: the source gives no day, so the date is the one we found it on). Corrections of our own record
      are left out (own_correction): the chain did nothing that day. `old`: what happened is older than the window, so it is no news and
      no list offers it; its address and its images stay, for the links already out;
    - kind "event": the new progress of the last `progress_days` days, the timeline events /changes/ lists with a source
      (`recent`), less those marked as not progress and those that are a stage change already offered (same chain, same day).
    Every item is fresh: the deploy draws its ready images (og_cards.py) at flash/<lang>/<slug>-<size>.png. A slug never
    changes: <chain>-<day we rated it> for a stage change, <chain>-<date>-p<6 hex of its source and text> for progress."""
    top = date.fromisoformat(upto)
    lo, plo = (top - timedelta(days=days)).isoformat(), (top - timedelta(days=progress_days)).isoformat()
    out = []
    for v in views:
        for h in v.get('history') or []:
            if h.get('from') is not None and h.get('to') != h.get('from') and lo < h['date'] <= upto and not own_correction(v, h):
                nw = change_said(v, h)
                out.append((h['date'], {'id': v['id'], 'date': event_day(v, h), 'kind': 'stage', 'from': h['from'], 'to': h['to'],
                            'en': h.get('en'), 'zh': h.get('zh'), 'url': h.get('url'), **({} if len(event_date(v, h) or '') == 10 else {'nd': 1}), **({'old': 1} if event_day(v, h) <= lo else {}), **({'news': nw} if nw else {})}))
    out.sort(key=lambda x: (x[0], x[1]['id']), reverse=True)
    first, keep, moved = set(), [], set()
    for rated, x in out:
        if x['id'] in first:
            continue
        first.add(x['id'])
        moved |= {(x['id'], rated), (x['id'], x['date'])}  # the day we rated it, and the day it happened
        keep.append(dict(x, slug=f"{x['id']}-{rated}", fresh=True))
    keep.sort(key=lambda x: (x['date'], x['id']), reverse=True)
    for e in recent:
        if plo < e['date'] <= upto and e.get('url') and not e.get('np') and (e['id'], e['date']) not in moved:
            h = hashlib.sha256(f"{e['url']}\n{e['en']}".encode('utf-8')).hexdigest()[:6]
            keep.append({'id': e['id'], 'date': e['date'], 'kind': 'event', 'type': e['type'], 'en': e['en'], 'zh': e.get('zh'),
                         'url': e['url'], 'slug': f"{e['id']}-{e['date']}-p{h}", 'fresh': True,
                         **({'news': {'en': e['news']['en'], 'zh': e['news']['zh']}} if (e.get('news') or {}).get('en') and (e.get('news') or {}).get('zh') else {})})
    return keep


# short names for the government timeline image (one line each at legible size); the page keeps the full names
GOV_SHORT = {'us-nist': ('US · NIST', '美国 · NIST'), 'us-nsa': ('US · NSA', '美国 · NSA'), 'eu': ('EU', '欧盟'), 'uk': ('UK', '英国'),
             'canada': ('Canada', '加拿大'), 'germany': ('Germany + 17 EU', '德国 + 17 国'), 'australia': ('Australia', '澳大利亚')}


def gov_rows(F):
    """The government timeline image (requirement §2, style 5): each country or region's own dated steps for its own systems,
    only the quotes checked word for word (verified). Facts about government systems, never deadlines for chains."""
    rows = []
    for j in (F or {}).get('jurisdictions', []):
        ms = [{'year': m['year'], 'kind': m['kind'], 'body': m['body']} for m in j['milestones'] if m.get('verified')]
        if ms:
            en, zh = GOV_SHORT.get(j['id'], (j['name_en'], j['name_zh']))
            rows.append({'id': j['id'], 'name': {'en': en, 'zh': zh}, 'ms': sorted(ms, key=lambda m: m['year'])})
    return rows


def is_major(v):
    """A chain of the page's "major chains" (0.7.14): ranked in the CoinGecko top 200 and needing an upgrade. The home sentence, the stage chart,
    llms.txt, data/chains/index.json and the home share card all count this one rule (build_site.is_major is this function)."""
    return v['rank'] is not None and v['category'] == 'needs_upgrade' and (v.get('listing') or {}).get('status') != 'watch'


def majors(views):
    return sorted((v for v in views if is_major(v)), key=lambda v: v['rank'])


def top20(views):
    return sorted((v for v in views if v['rank'] is not None), key=lambda v: v['rank'])[:20]


def og_rel(rel):
    return (rel.rstrip('/') or 'home') + '.png'


# ---------- what each page's share image and share text are made from ----------
# The words are in scripts/site/say.js (PQSay); here are only the facts they need, worked out from the data the page shows.

def use_of(v):
    """What holders can do, in one word, for the share images (PQSay, CHAIN): default (new accounts use it), switch (an
    official wallet or command for holders is recorded, pq_tool), nowallet (the chain's entry says the official wallet does not support it),
    notool (on mainnet, no official tool known), sdk (on mainnet, the only official tool known is for developers), test, pre (no mainnet yet), low (stages 0 to 2)."""
    if v['category'] == 'pre_mainnet':
        return 'pre'
    if v['stage'] == 5:
        return 'default'
    if v['stage'] == 4:
        if ANS.has_tool(v.get('tool')):
            return 'switch'
        if v.get('tool'):
            return 'sdk'
        today = _one((v.get('hold') or {}).get('today') or (v.get('four') or {}).get('today') or v.get('holder'), 'en')
        return 'nowallet' if re.search(r"\bofficial wallet (?:does not|doesn't|cannot|can't) ", today) else 'notool'
    return 'test' if v['stage'] == 3 else 'low'


_FIG_EN = re.compile(r'^([\d.]+) (million|billion) ([A-Z]{2,6})(?: \(([\d.]+)% of issued supply\)| in the ([\d,]+) largest accounts)$')
# a share with no amount (0.7.31, Dogecoin: the count of a draft's author, not repeated by us): shown on the pages with its
# source, kept out of the share image and texts, which have no room for that
# 0.7.44: so are a share with its amount in brackets (TRON, Cosmos), one that is a lower bound ("At least"), and a bare count of coins (Zcash):
# the short form of the share words cannot say "at least" or what the count leaves out
FIG_PCT = re.compile(r'^(?:(?:At least )?[\d.]+% of (?:spendable [A-Z]{2,6}|[A-Z]{2,6} held in accounts(?:, public key on chain)?|[A-Z]{2,6}(?: \([\d.]+ (?:million|billion)\))?)|[\d,]+ [A-Z]{2,6})$')


def expo_of(v, lang):
    """The published figure of coins with a visible public key (exposure.figure in data/chains.json) in its parts: a (short,
    "6.04M BTC", 「604 万枚」), b (with the unit in words), p (share of the supply, rounded) or top (counted in the N largest
    accounts only). None for a figure in another form: the image then leaves it out rather than guess (tests/test_share_words.py
    fails on one, so the form is added here)."""
    fig = (v.get('expo') or {}).get('figure')
    m = _FIG_EN.match(fig or '')
    if not m:
        return None
    num, unit, tk, pct, top = m.groups()
    out = {'p': f'{float(pct):.0f}%'} if pct else {'top': top}
    if lang == 'zh':
        wan = float(num) * {'million': 100, 'billion': 100000}[unit]
        n = f'{wan / 10000:g} 亿' if wan >= 10000 else f'{wan:,.0f} 万'
        return dict(out, a=f'{n}枚', b=f'{n}枚 {tk}')
    return dict(out, a=f'{num}{unit[0].upper()} {tk}', b=f'{num} {unit} {tk}')


def nobody_holds(v):
    """A chain whose own coin nobody can hold: it has none (Tempo), or the coin is minted and not public (Arc): data/token-economics.json
    no_coin, or coin_public false. Its share text speaks to its users, not to holders."""
    global _ECON
    if _ECON is None:
        _ECON = json.loads((ROOT / 'data' / 'token-economics.json').read_text(encoding='utf-8'))
    e = _ECON['chains'].get(v['id']) or {}
    return bool(e.get('no_coin')) or e.get('coin_public') is False


def mini(v, lang):
    """One chain as PQSay reads it: id, shown name, stage, use_of and its exposure figure."""
    c = {'id': v['id'], 'n': v['zh_name'] if lang == 'zh' and v.get('zh_name') else v['name'], 's': v['stage'], 'u': use_of(v)}
    if test_kind(v, lang):
        c['tk'] = test_kind(v, lang)
    if nobody_holds(v):
        c['nc'] = 1
    if proof_only(v):  # a proof in place of a signature: no text says that it signs (say.js)
        c['pf'] = 1
    if v.get('cchk'):  # steps.py contract_checks: said beside "Proposal" (say.js contractLine)
        c['cc'] = v['cchk']
    x = expo_of(v, lang)
    return dict(c, x=x) if x else c


def test_kind(v, lang):
    """What kind of test network a stage 3 rating rests on (data/chains.json test_network, 0.7.30: "a developer network"), so that no
    share text calls Ethereum's devnet or Solana's separate cluster the chain's testnet; None at any other stage."""
    return ((v.get('tnet') or {}).get('kind') or {}).get(lang) if v['stage'] == 3 else None


FRESH_DAYS = 30
FRESH_TYPES = ('research', 'proposal', 'code', 'testnet', 'mainnet', 'wallet')  # the kinds of news say.js has words for


def fresh_of(v, asof, days=FRESH_DAYS):
    """The newest dated event of one chain inside the last `days` days to `asof` that has a plain sentence of its own (the milestone's
    `news` field in data/chains.json, both languages; a dated, sourced event that is progress), or None. {'d': date, 'en', 'zh'}.
    The share text leads with it only while it is this fresh: it never calls an old event new. A stage change by us, a revision or a
    correction is not news, and an event without a plain sentence of its own gives no news line (0.7.17)."""
    if _lines().get(v['id'], {}).get('news') is False:  # its newest event only shows what its first line already says (0.7.30, Quantaureum)
        return None
    lo = (date.fromisoformat(asof) - timedelta(days=days)).isoformat()
    best = None
    for t in v.get('timeline') or []:
        d, nw = t.get('date'), t.get('news')
        if d and len(d) == 10 and lo < d <= asof and nw and nw.get('en') and nw.get('zh') and t.get('url') and not t.get('np') \
                and t.get('type') in FRESH_TYPES and (best is None or d > best['d']):
            best = {'d': d, 'en': nw['en'], 'zh': nw['zh']}
    return best


def latest_of(vs, asof, lang):
    """The freshest change among some chains, with the chain's shown name: the news of a list, a comparison or the overview."""
    best = None
    for v in vs:
        f = fresh_of(v, asof)
        if f and (best is None or f['d'] > best['d'] or (f['d'] == best['d'] and v['id'] < best['_id'])):
            best = dict(f, n=v['zh_name'] if lang == 'zh' and v.get('zh_name') else v['name'], _id=v['id'])
    if best:
        best.pop('_id')
    return best


_LINES = None
_ECON = None
STALE = set()  # ids whose line in data/share-lines.json no longer fits the entry (printed by the build)


def _lines():
    global _LINES
    if _LINES is None:
        _LINES = json.loads((ROOT / 'data' / 'share-lines.json').read_text(encoding='utf-8'))
    return _LINES


def line_of(v, lang):
    """The plain sentence of data/share-lines.json for this chain, filled with the entry's own numbers ({xb} the figure in words,
    {xa} short, {xp} share of the supply, {xtop} N largest accounts), or None: no line written, the stage moved since it was
    written (then it is listed in STALE and the share text falls back on the generic line), or a number it needs is missing."""
    e = _lines().get(v['id'])
    if not e:
        return None
    if not e[lang]:  # nothing to add to the opening sentence: the generic line says more
        return None
    if e['stage'] != v['stage']:
        STALE.add(v['id'])
        return None
    x = expo_of(v, lang) or {}
    try:
        return e[lang].format(xb=x.get('b', ''), xa=x.get('a', ''), xp=x.get('p', ''), xtop=x.get('top', '')) if ('{x' not in e[lang] or x) else None
    except KeyError:
        return None


def line_warnings(views):
    """What to tell the daily report: lines whose stage no longer matches the entry (the generic line is used instead) and chains
    that should have a line (every listed chain at stage 3 or 4, and the 30 largest by market cap) but do not."""
    out = [f"{i}: the line was written for stage {_lines()[i]['stage']}, the entry is now at another stage" for i in sorted(STALE)]
    top = {v['id'] for v in sorted((v for v in views if v['rank'] is not None), key=lambda v: v['rank'])[:30]}
    for v in views:
        if (v['stage'] in (3, 4) or v['id'] in top) and is_listed(v) and v['category'] != 'native' and v['id'] not in _lines():
            out.append(f"{v['id']}: no line (stage {v['stage']}" + (', among the 30 largest)' if v['id'] in top else ')'))
    return out


def is_listed(v):
    """On the main list (a chain on the watchlist, listing.status "watch", is counted nowhere)."""
    return (v.get('listing') or {}).get('status') != 'watch'


def up_of(views):
    """The numbers that end a chain's share text (0.7.16): the home page's own pair, major chains that need an upgrade (is_major,
    the home sentence's rule) and how many of them already have it live, and how many native chains are live."""
    maj = majors([v for v in views if is_listed(v)])
    nat = [v for v in views if v['category'] == 'native' and v['stage'] >= 4 and is_listed(v)]
    return {'n': len(maj), 'k': sum(1 for v in maj if v['stage'] >= 4), 'nat': len(nat)}


def broken_genesis_year(v):
    """The year of the published break of the signature set a chain used from genesis (still accepted, role legacy), or None."""
    r = next((r for r in v.get('sig_sets') or [] if r.get('role') == 'legacy' and r.get('break') and r.get('since_tag') == 'genesis'), None)
    return int(r['break']['date'][:4]) if r else None


def no_start(v):
    """A native chain that is not said to have signed so "since its first block": its start date is not sourced ("Date not yet sourced" on
    its page), its genesis signature set has a published break (0.7.30: the text says what new accounts use, as for every other coin), or
    its page says the genesis could not be read (gen_open: Quantaureum, 0.7.40, whose text said "since its first block"), or the start
    rests on the project's own words, the date with a dagger (Mochimo, Cellframe)."""
    return (v.get('since') or {}).get('grade') in (None, 'official') or broken_genesis_year(v) is not None or bool(v.get('gen_open'))


def hook_of(v, lang):
    """The first line where the stage's own one would mislead (data/share-lines.json hook, 0.7.30), while the stage is the line's: Canton
    Network says it is live and we have not confirmed it; Hyperliquid's key exists on its testnet only; X Layer's check is in the node
    software and switched off on mainnet. The hook names that limit (tests/test_share_lines.py)."""
    e = _lines().get(v['id']) or {}
    return (e.get('hook') or {}).get(lang) if e.get('stage') == v['stage'] else None


def post_of(v, lang, asof):
    """A chain's facts for its share text: mini() plus the group, the ticker, whether its network restarted and its plain line
    (data/share-lines.json). Nothing of the entry's own sentences goes into a post."""
    c = dict(mini(v, lang), g=v['category'])
    if v.get('ticker'):
        c['k'] = v['ticker']
    if (v.get('since') or {}).get('basis') == 'relaunch':
        c['rl'] = 1
    if no_start(v):
        c['ns'] = 2 if v.get('gen_open') else 1  # 2: the genesis could not be read, the text says what the node accepts today
    if hook_of(v, lang):
        c['hk'] = hook_of(v, lang)
    ln = line_of(v, lang)
    if ln:
        c['v'] = ln
    if asof:
        nw = fresh_of(v, asof)
        if nw:
            c['nw'] = nw
    return c


def short_n(n, lang):
    """A count a reader takes in at a glance: three figures at most, "295,000" and 「29.5 万」."""
    if lang == 'zh' and n >= 10000:
        return f'{float(f"{n / 10000:.3g}"):g} 万'
    return f'{int(float(f"{n:.3g}")):,}'


CMP_EXAMPLE = ('bitcoin', 'ethereum', 'solana')  # the comparison page's example (app.js renderCompare): its card shows the same chains


def step_pick(t20):
    """The chains the comparison page's card stands on the steps: the two largest, then the largest one on each other step."""
    out = t20[:2]
    for v in t20[2:]:
        if v['stage'] not in {o['stage'] for o in out}:
            out.append(v)
    return out


def _cap(views):
    return sorted(views, key=lambda v: (v['rank'] is None, v['rank'] or 0, v['name']))


def designer_facts(card):
    """One designer's facts from their page's card (build_site.designer_card): the list of schemes with the round each reached. Which
    scheme or schemes the words name is decided in one place, say.js (PQSay.desFacts and dzTop), for the card and the page alike;
    this record has the same shape and order as PQSay.desFacts makes (tests/test_share_facts.py compares them)."""
    return {'t': 'des', 'n': card['n'], 'g': len(card['g']), 'gs': sorted([g[0], g[1], bool(g[3])] for g in card['g']),
            'solo': all(g[4] == 1 for g in card['g']), 'ch': len(card['ids'])}


def news_facts(f, v, lang, up=None):
    """One item of the news style (flash_items): the chain, the day, and the stage change or the progress line."""
    o = {'t': 'news', 'k': f['kind'], 'd': f['date'], 'from': f.get('from'), 'to': f.get('to'), 'type': f.get('type'),
         'c': post_of(v, lang, None), 'tx': {'en': f.get('en'), 'zh': f.get('zh')}}
    if f.get('news'):  # 0.7.29: the event's own plain sentence, not the chain's newest one (which may be a later event)
        o['nw'] = {'d': f['date'], 'en': f['news']['en'], 'zh': f['news']['zh']}
    if f.get('nd'):
        o['nd'] = 1
    return dict(o, up=up) if up else o


def peak_reason(att, lang):
    """Why the latest peak (0.7.17): the events of data/attention/events.json whose peak day falls in the peak week, which is the
    last 7 days when they are above the 7 before and the 7 before otherwise, only when that week ends within 21 days of the data
    and every such event has a "share" phrase. {} when there is none: the share text then keeps the number comparison."""
    a = att['last7']
    end, start = date.fromisoformat(a['to']), date.fromisoformat(a['from'])
    prev = a['vs_prev7_pct'] < 0
    lo, hi = (start - timedelta(days=7), start - timedelta(days=1)) if prev else (start, end)
    if (end - hi).days > 21:
        return {}
    evs = [e for e in att['events_all'] if lo <= date.fromisoformat(e['peak_day']) <= hi]
    if not evs or not all(e.get('share') for e in evs):
        return {}
    out = {'ev': [e['share'][lang] for e in evs]}
    if prev:
        out['pv'] = short_n(a['prev7'], lang)
    return out


BOARD_N = 5  # chains on the progress board: the largest by market cap the site lists, no other choice


def after_name(t, v, lang):
    """A chain's news sentence as it reads beside the chain's name: "Bitcoin's … draft received a number" loses the name it starts with
    (English only the possessive, which leaves a whole clause; Chinese the name and 的). Any other sentence stays as it is."""
    for nm in filter(None, (v.get('zh_name') if lang == 'zh' else None, v['name'])):
        m = re.match(re.escape(nm) + (r'\s*的?\s*' if lang == 'zh' else "['’]s "), t)
        if m and len(t) - m.end() > 8:
            return t[m.end():m.end() + 1].upper() + t[m.end() + 1:]
    return t


def plain_word(t):
    """A term of the stage names that chains' own sentences also use, in everyday words, so that a board row never seems to name a step twice."""
    return re.sub(r'\bopt-in\b', 'optional', t)


def board_facts(views, lang, asof, steps=None):
    """The post-quantum progress board (0.7.32): one picture that compares the largest chains, drawn at every deploy and in the image maker.
    Each row has the same cells for every chain: the step it has reached, its newest step on record in the plain words its page shows (or
    the day we looked and found nothing), and the next date set for it with who set it (scripts/steps.py goal_of, as the comparison has
    it), or None. Nothing is chosen or written by hand: the chains are the first BOARD_N by market cap, the words are the data's own."""
    steps = STEPS.load()['chains'] if steps is None else steps
    rows = []
    for v in top20(views)[:BOARD_N]:
        r, lt, g = {k: x for k, x in mini(v, lang).items() if k in ('id', 'n', 's', 'cc', 'nc')}, v.get('latest') or {}, STEPS.goal_of(steps.get(v['id'], {}), lang, asof)
        if lt.get('date'):
            r['l'] = [lt['date'], '' if lt.get('checked') else plain_word(after_name(_one(lt.get('news') or lt, lang), v, lang))]  # '': the day of a check that found nothing new
        if g:
            r['g'] = {k: x for k, x in g.items() if k != 'u'}
        rows.append(r)
    return {'t': 'board', 'd': asof, 'rows': rows}


ISSUE_MAX = 8  # rows an update's picture can hold; the rest are counted under them
_STAGE_MOVE = re.compile(r'\bstage (\d)\s*(?:to|→|->)\s*(\d)|阶段\s*(\d)\s*(?:→|升为|升到|降为|改为|到)\s*(\d)|\b(?:raised|lowered|moved) from (\d) to (\d)', re.I)
# "; stage stays 2", "Stage 1 → 2: …", "stage 2 to 3, …": the picture shows the names of the steps, never our numbers
_STAGE_SAID = (re.compile(r'\s*[;,]\s*stage (?:stays|unchanged)[^;,]*', re.I), re.compile(r'\s*[；，,;]\s*阶段(?:仍为|不变)[^；，]*'),
               re.compile(r'^stage stays \d\s*[,;:]\s*', re.I), re.compile(r'^阶段仍为\s*\d\s*[，；：]\s*'),
               re.compile(r'\s*[;,]?\s*\bstage \d\s*(?:to|→|->)\s*\d\s*[:,]?\s*', re.I), re.compile(r'\s*[；，,;]?\s*阶段\s*\d\s*(?:→|升为|升到|降为|改为|到)\s*\d\s*[：，,:]?\s*'),
               re.compile(r'\s*,?\s*(?:at )?\bstage \d\b', re.I), re.compile(r'\s*[，,]?\s*(?:在)?阶段\s*\d'))


def issue_short(t):
    """An update's own short line for a chain, without our stage numbers; a pull request's number stands without "#", which a post would
    show as a tag."""
    for pat in _STAGE_SAID:
        t = pat.sub('', t)
    return re.sub(r'#(?=\d)', '', t).strip(' ;,，；：:')


def issue_rows(c, names, by, lang):
    """What one dated update changed, a row per chain: a stage change as the two steps ('m': [from, to]), checked against the chain's own
    stage history of that day, else the update's own short line ('x'). Stage changes come first, the rest in the update's order."""
    rows = []
    for g in c.get('chains') or []:
        if not isinstance(g, dict):
            continue
        cid = g.get('chain') or g.get('id')
        nm = names.get(cid) or {}
        r = {'id': cid, 'n': (nm.get('zh') if lang == 'zh' else None) or nm.get('en') or cid}
        said = ' '.join([_one(g.get('short'), 'en')] + [i.get('en') or '' for i in g.get('items') or []])
        pairs = {(int(a or e), int(b or f)) for a, b, _, _, e, f in _STAGE_MOVE.findall(said) if (a or e)}
        mv = next(((h['from'], h['to']) for h in (by.get(cid) or {}).get('history') or [] if h.get('from') is not None and (h['from'], h['to']) in pairs and h['date'] <= c['date']), None)
        if mv and mv[0] != mv[1]:
            r['m'] = list(mv)
        x = issue_short(_one(g.get('short'), lang))
        if x:
            r['x'] = x
        rows.append(r)
    return sorted(rows, key=lambda r: 'm' not in r)


def facts(lang, rel, d, ctx):
    f, art = _facts(lang, rel, d, ctx)
    views = ctx['views']
    by = {v['id']: v for v in views}
    subset = None
    # 0.7.25: the newest news goes only where the page is about it: not on the grouped views (/view/) or a dated update (a log of
    # that day), and on the updates page only among the chains that moved
    if f['t'] == 'home':
        subset = views
    elif f['t'] == 'ch':
        subset = [by[i] for i in art.get('ids') or [] if i in by]
    elif f['t'] == 'cmp':
        subset = [by[i] for i in d['pick']]
    elif f['t'] == 'cmp0':
        subset = [by[i] for i in CMP_EXAMPLE if i in by]
    elif f['t'] == 'ms':
        subset = [v for v in views if v['stage'] >= 4]
    lt = latest_of(subset, ctx.get('asof'), lang) if subset and ctx.get('asof') else None
    return (dict(f, lt=lt) if lt else f), art


def _facts(lang, rel, d, ctx):
    """(facts, art) of one page: the facts PQSay turns into the image's words and the share text (also in the page's data, "sf"),
    and what only the drawing needs (which icons, the bars), added for the link-preview job."""
    views, page = ctx['views'], d['page']
    by = {v['id']: v for v in views}
    n = len(views)
    m = lambda v: mini(v, lang)
    # 0.7.14: the home card counts the same major chains as the page it links to (6 of 69), not the 20 largest of any kind
    maj = majors(views)
    home = {'t': 'home', 'maj': 1, 'n': len(maj), 'can': [m(v) for v in maj if v['stage'] >= 4]}
    ids20 = {'ids': [v['id'] for v in maj]}
    if page == 'home':
        # 0.7.25: the image and the text tell the page's headline figure (k of all listed chains live on mainnet), not the major chains' count
        live = _cap([v for v in views if v['stage'] >= 4])
        return dict(home, all=[n, len(live)]), {'ids': [v['id'] for v in live][:GRID_MAX]}
    if page == 'chain':
        return {'t': 'chain', 'c': post_of(by[d['chains'][0]['id']], lang, ctx['asof']), 'up': up_of(views)}, {}
    if page == 'view' and d.get('view'):
        w = d['view']
        if w['k'] == 'top':
            return dict(home, top=1), ids20
        cs = _cap([by[i] for i in w['ids']] if 'ids' in w else [by[c['id']] for c in d['chains']])  # ids: a network status, whose page carries every chain
        f = {'t': 'view', 'slug': w['slug'], 'n': len(cs), 'N': n}
        return (dict(f, c=m(cs[0])) if len(cs) == 1 else f), {'ids': [v['id'] for v in cs][:GRID_MAX]}
    if page == 'view':
        return {'t': 'views', 'n': n}, {}
    if page == 'compare':
        return ({'t': 'cmp', 'cs': [m(by[i]) for i in d['pick']]} if d.get('pick') else {'t': 'cmp0', 'cs': [m(by[i]) for i in CMP_EXAMPLE if i in by]}), {}
    if page == 'designer':
        return designer_facts(d['card']), {}
    if page == 'milestones':
        live = [v for v in views if v['stage'] >= 4]
        dated = sorted((v for v in live if v['since']), key=lambda v: v['since']['date'])
        year = lambda v: int(v['since']['date'][:4])
        now = int(ctx['asof'][:4])
        f = {'t': 'ms', 'n': len(live), 'ky': sum(1 for v in dated if year(v) == now)}
        if dated:
            f['first'] = [m(dated[0])['n'], year(dated[0])]
        return f, {'years': [[y, sum(1 for v in dated if year(v) <= y)] for y in range(year(dated[0]), now + 1)] if dated else []}
    if page == 'changes' and d.get('issue'):
        c = next(x for x in d['changes'] if x['slug'] == d['issue'])
        ids = [i for i in dict.fromkeys((x.get('id') or x.get('chain')) if isinstance(x, dict) else x for x in c.get('chains') or []) if i and i in by]  # a chain pending listing has no card icon
        # 0.7.32: the picture and the text say what changed, chain by chain (issue_rows), never only how many chains did
        rows = issue_rows(c, d.get('names') or {}, by, lang)
        return {'t': 'iss', 'd': c.get('day') or c['date'], 'v': c.get('version', ''), 'n': len(rows), 'rows': rows[:ISSUE_MAX]}, {'ids': ids[:GRID_MAX]}  # v: two issues on one day; the data version tells their texts apart
    if page == 'changes' and d.get('month'):
        # 0.7.41: a month's page tells of its own month (October's told of 24 December): how many chains and entries it holds, and its
        # strongest step (the order of the stream's kinds: mainnet first), of the largest chain that has it
        ids = [i for i in dict.fromkeys(i for e in d['stream'] for i in e.get('ids') or [e['id']]) if i in by]
        ids.sort(key=lambda i: by[i]['rank'] or 999)
        order = ('mainnet', 'testnet', 'wallet', 'code', 'proposal', 'research')  # build_site.STREAM_TYPES without other people's work
        steps = [(order.index(t['type']), by[i]['rank'] or 999, i, t) for i in ids for t in by[i]['timeline']
                 if (t.get('date') or '').startswith(d['month']) and len(t['date']) == 10 and t['date'] <= ctx['asof'] and t.get('news') and t.get('url') and not t.get('np') and t['type'] in order]
        top = min(steps, key=lambda x: x[:3], default=None)
        return {'t': 'chm', 'm': d['month'], 'n': len(ids), 'k': len(d['stream']), **({'so': 1} if d['month'] == ctx['asof'][:7] else {}),
                **({'lt': {'d': top[3]['date'], 'en': top[3]['news']['en'], 'zh': top[3]['news']['zh'], 'n': m(by[top[2]])['n']}} if top else {})}, {'ids': ids[:GRID_MAX]}
    if page == 'changes':
        # the image maker's figure for the last 30 days (n=up30) is this count: one function, one number
        ids = [i for i in dict.fromkeys(x['id'] for x in ctx['stage90']) if i in by and up30(by[i], ctx['asof'])]
        return {'t': 'ch', 'n': len(ids)}, {'ids': ids[:GRID_MAX]}
    if page == 'official':
        us = next(r for r in ctx['gov'] if r['id'] == 'us-nist')['ms']
        end = {k: max(x['year'] for x in us if x['kind'] == k) for k in ('deprecated', 'disallow')}
        # be: Bitcoin and Ethereum still sign with the kind the rule names, which the picture says only while it is so
        return {'t': 'of', 'y0': end['deprecated'], 'y': end['disallow'], 'y1': int(ctx['asof'][:4]), **({'be': [by[i]['zh_name'] if lang == 'zh' and by[i].get('zh_name') else by[i]['name'] for i in ('bitcoin', 'ethereum')]} if all(i in by and by[i]['stage'] < 4 for i in ('bitcoin', 'ethereum')) else {}), 'up': up_of(views)}, {}
    if page == 'designers':
        P = d['people']
        # 0.7.24: the number of schemes is the page's own ("NIST received 60 signature submissions"): round-1 entries of the two
        # calls, a KEM that also carries a signature left out. len(algos) counted those too and said 63
        return {'t': 'dzs', 'n': P['counts']['authors'], 'a': P['counts']['orig'] + P['counts']['add']}, {}
    if page == 'x':
        ids = [v['id'] for v in _cap([v for v in views if v['x_talk']])]
        return {'t': 'x', 'n': sum(len(v['x_talk']) for v in views), 'c': len(ids)}, {'ids': ids[:GRID_MAX]}
    if page == 'attention':
        a = ctx['att']['last7']
        # the 52 full weeks before, then the last 7 days: the bars the headline's "times the average week" compares
        weeks = [w[1] + w[2] + w[3] for w in ctx['att']['weeks'] if w[5] and not w[6] and a['base_from'] <= w[0] <= a['base_to']][-52:]
        x = a['vs_52w_avg_x']
        # 0.7.24: the multiple as the page gives it (3.15, not 3.1: one decimal rounded the page's figure); the change on the 7 days before
        # rounded as the page shows it (p), and exact (pe) for the week before's lead, which is worked out from it
        # 0.7.25: the tallest bar carries its date (the week's first day, or the first of the last 7 days)
        days = [w[0] for w in ctx['att']['weeks'] if w[5] and not w[6] and a['base_from'] <= w[0] <= a['base_to']][-52:] + [a['from']]
        bars = weeks + [a['all']]
        pk = max(range(len(bars)), key=lambda i: bars[i]) if bars else None
        return dict({'t': 'att', 'a': short_n(a['all'], lang), 'm': f'{x:g}', 'p': attention.pct_round(a['vs_prev7_pct']), 'pe': a['vs_prev7_pct']}, **peak_reason(ctx['att'], lang)), \
            {'w': bars, **({'pk': pk, 'pkd': days[pk]} if pk is not None and len(days) == len(bars) else {})}
    if page == 'archive':
        return {'t': 'archive', 'v': d['arch']['version']}, {}
    if page == 'data':
        # B17: the data page's card shows the chains in the files (biggest first), not the same picture as other pages
        return {'t': 'data', 'n': n}, {'ids': [v['id'] for v in sorted((v for v in views if v['rank'] is not None), key=lambda v: v['rank'])][:GRID_MAX]}
    if page == 'prose':
        f = {'t': d['doc'].get('slug') or rel.strip('/'), 'n': sum(1 for s in d['doc']['sections'] if s.get('h'))}
        # 0.7.27: an answer page (build_site.answer_pages) carries its own counts, and the chains its image shows
        return dict(f, **(d['doc'].get('sf') or {})), ({'ids': d['doc']['sf_ids'][:GRID_MAX]} if d['doc'].get('sf_ids') else {})
    return {'t': page, 'n': n}, {}


GRID_MAX = 20  # icons on a card's grid (say.js and cards.js draw no more than fits)


ROLE = {
    'en': {'default': 'Default for new keys', 'selectable': 'Selectable', 'legacy': 'Legacy, still accepted', 'testnet': 'Testnet',
           'proposed': 'Proposal', 'experimental': 'Experimental, not enabled', 'validators': 'Validators only', 'verify': 'Verification only'},
    'zh': {'default': '新密钥默认', 'selectable': '可选用', 'legacy': '仍被接受', 'testnet': '测试网',
           'proposed': '提案', 'experimental': '实验版本，未启用', 'validators': '仅验证者', 'verify': '仅验证'},
}


def _dom(u):
    m = re.match(r'https?://(?:www\.)?([^/]+)', u or '')
    return m.group(1) if m else ''


def _day(d, lang):
    if not d or len(d) != 10:
        return d or ''
    if lang == 'zh':
        return d
    months = ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')
    return f'{int(d[8:10])} {months[int(d[5:7]) - 1]} {d[:4]}'


def chain_mini(v, lang):
    c = {'id': v['id'], 'n': v['zh_name'] if lang == 'zh' and v.get('zh_name') else v['name'], 's': v['stage'], 'u': use_of(v), 'g': v['category'], **({'tk': test_kind(v, lang)} if test_kind(v, lang) else {}), **({'nc': 1} if nobody_holds(v) else {}), **({'pf': 1} if proof_only(v) else {})}
    if v.get('ticker'):
        c['k'] = v['ticker']
    return c


def is_std(r):
    """A parameter set of a NIST standard (FIPS 204, FIPS 205, SP 800-208). A round 3 candidate or a draft standard used with its own
    published parameters is not one (isStd in app.js; 0.7.31: Neo's share text counted SQIsign and UOV as NIST-standard)."""
    return bool(r.get('param_std')) and not r.get('conformance') and r.get('track') in ('std', 'hash')


def sig_ids(r):
    """The parameter sets one row names (sigIds in app.js): "ML-DSA-44, -65, -87" is three."""
    p, half, out = re.sub(r' \([^)]*\)', '', r.get('params') or ''), '', []
    if r.get('scheme') in ('ML-DSA', 'SLH-DSA'):
        for h, n in re.findall(r'(SHA2|SHAKE)?-?\b(44|65|87|(?:128|192|256)[sf])\b', p):
            half = h or half
            out.append((r['scheme'], half, n))
    return out or [(r.get('scheme'), p)]


def sig_uniq(rows):
    """One row per parameter set: a set in two rows (accounts and blocks) counts once (sigUniq in app.js)."""
    seen, out = set(), []
    for r in rows:
        for k in sig_ids(r):
            if k not in seen:
                seen.add(k)
                out.append(r)
    return out


def sigs_facts(v, lang):
    rows = v.get('sig_sets') or []
    cur = [r for r in rows if r.get('role') != 'legacy']
    use = sig_uniq(cur or rows)
    default = next((r for r in rows if r.get('role') == 'default'), use[0] if use else None)
    # the page's own line (sigSummary in app.js): cb the sets in use with a published break, nl none live on mainnet (pr: all of them
    # proposals), on every set in use is a default or selectable one, nb nothing said about breaks (an older set still accepted has one)
    f = {'t': 'sigs', 'c': chain_mini(v, lang), 'n': len(use), 'std': sum(1 for r in use if is_std(r)),
         'brk': sum(1 for r in rows if r.get('break')), 'sch': (default or {}).get('scheme') or '',
         'cb': sum(1 for r in use if r.get('break'))}
    pre = sum(1 for r in use if r.get('param_tag') == 'pre')  # pre-standard versions (Dilithium round 3 and the like): the page says "pre-standard", never "non-standard"
    if pre:
        f['pre'] = pre
    if use and all(r.get('conformance') for r in use):  # standard sizes, never shown to be the standard (Q-BitX): neither "standard" nor "non-standard"
        f['cf'] = 1
    if rows and all(r.get('role') in ('proposed', 'experimental', 'testnet') for r in rows):
        f['nl'] = 1
        if all(r.get('role') == 'proposed' for r in rows):
            f['pr'] = 1
    if any(r.get('role') == 'verify' for r in rows) and all(r.get('role') in ('proposed', 'experimental', 'testnet', 'verify') for r in rows):
        f['vf'] = 1  # mainnet only checks such signatures (Stellar, Cosmos Hub): "signs with ML-DSA" would be wrong
    if cur and all(r.get('role') in ('default', 'selectable') for r in cur):
        f['on'] = 1
    if any(r.get('role') == 'legacy' and r.get('break') for r in rows):
        f['nb'] = 1
    return f


def prog_facts(v, lang):
    tl = sorted((t for t in (v.get('timeline') or []) if t.get('date')), key=lambda t: t['date'], reverse=True)
    full = [t for t in tl if len(t['date']) == 10]
    return {'t': 'prog', 'c': chain_mini(v, lang), 'n': len(tl), 'd': full[0]['date'] if full else ''}


def sigs_rows(v, lang):
    rows = v.get('sig_sets') or []
    out = []
    for r in rows:
        bits = [ROLE[lang].get(r.get('role'), r.get('role') or '')]
        if r.get('break') and r.get('role') != 'legacy':
            bits.append(_day(r['break'].get('date'), lang))
        par = r.get('params', '')
        out.append([f"{r.get('scheme', '')}\n{(v.get('par_zh') or {}).get(par, par) if lang == 'zh' else par}".strip(), ' · '.join(x for x in bits if x), _dom(r.get('source'))])
    return out


def prog_rows(v, lang):
    tl = sorted((t for t in (v.get('timeline') or []) if t.get('date')), key=lambda t: t['date'], reverse=True)
    return [[_day(t['date'], lang), (t.get('zh') if lang == 'zh' and t.get('zh') else t.get('en')) or '', _dom(t.get('url'))] for t in tl]


def scatter_pts(scatter):
    return [{'id': p['id'], 'name': p['name'], 'fam': p['family'], 'pk': p['pk'], 'sig': p['sig'], 'n': p['n_all'],
             'ids': [i for k in ('mainnet', 'verify', 'proposal', 'testnet') for i in p['chains'][k]]} for p in scatter['points']]


# 0.7.26 (A4): each home chart shares an address of its own (charts/<slug>/), whose preview image tells the same numbers as the
# chart's share text (say.js CHART). The numbers are worked out here as the charts on the home page work them out (app.js).
NFAM = {'en': {'lattice': 'Lattice-based', 'hash': 'Hash-based', 'multivariate': 'Multivariate', 'code': 'Code-based', 'isogeny': 'Isogeny-based',
               'mpcith': 'MPC-in-the-Head', 'symmetric': 'Symmetric-based'},
        'zh': {'lattice': '格密码', 'hash': '哈希', 'multivariate': '多变量', 'code': '编码', 'isogeny': '同源', 'mpcith': 'MPC-in-the-Head',
               'symmetric': '对称'}}
NFAMS = ('lattice', 'hash', 'multivariate', 'code', 'isogeny', 'mpcith', 'symmetric')
CHART_PAGES = (('fig-stages', 'charts/stages/'), ('fig-years', 'charts/years/'), ('fig-algo', 'charts/algorithms/'))


def chart_facts(cid, views, lang, checked):
    """(facts, art) of a home chart's preview image: the major chains (the stage chart), the busiest year, the leading family."""
    if cid == 'fig-stages':
        maj = majors(views)
        # 0.7.26 (独立验收 #2): the image says what the title and the share text say: k of n support them (not "n - k do not yet")
        on = [v['id'] for v in maj if v['stage'] >= 4]
        return {'t': 'stg', 'n': len(maj), 'k': len(on)}, {'ids': [v['id'] for v in maj], 'on': on}
    if cid == 'fig-years':
        dated = sorted((v for v in views if v['stage'] >= 4 and v.get('since')), key=lambda v: v['since']['date'])
        if not dated:
            return None, {}
        y0, y1 = int(dated[0]['since']['date'][:4]), int(checked[:4])
        years = [[y, sum(1 for v in dated if int(v['since']['date'][:4]) == y)] for y in range(y0, y1 + 1)]
        big = years[0]
        for r in years:
            if r[1] > big[1]:
                big = r
        return {'t': 'yrs', 'y0': y0, 'y': big[0], 'k': big[1], 'years': years}, {}
    if cid == 'fig-algo':
        cs = [v for v in views if v['sfam'] != ['none']]  # 0.7.31: the chains the family table counts as having chosen (sig_scatter.families_of)
        n_of = {f: sum(1 for v in cs if f in v['sfam']) for f in NFAMS}
        fams = [f for f in NFAMS if n_of[f]]
        if not fams:
            return None, {}
        lead = sorted(fams, key=lambda f: -n_of[f])[0]
        big = sorted(cs, key=lambda v: (v['rank'] is None, v['rank'] or 0, v['name']))[:GRID_MAX]
        return {'t': 'alg', 'n': len(cs), 'f': NFAM[lang][lead], 'k': n_of[lead]}, \
            {'ids': [v['id'] for v in big], 'on': [v['id'] for v in big if lead in v['sfam']]}
    return None, {}
