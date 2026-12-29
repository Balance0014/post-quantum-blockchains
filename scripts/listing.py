"""The one place that decides which chains count as listed.

A chain in data/chains.json is either listed (the default) or pending listing (`listing.status == "watch"`). Everything the
site counts, draws, offers in a picker or lists in a table, a chart, an image, the sitemap or a text file takes its chains
from here: `listed()` for the counted set, `watching()` for the watchlist. A page must never filter on `listing` by itself.

    "listing": {"status": "watch", "since": "YYYY-MM-DD", "missing": ["independent", ...], "note": {"en": ..., "zh": ...}}

`missing: mainnet_90d` means that we have not confirmed the 90 days, not that they have not passed; `eligible_on` is the first day they
can be confirmed. So the data and the pages stay true on that day without an edit: no text of a pending chain may state an age that
changes by itself ("less than 90 days ago", see AGE), and the daily patrol names each chain whose day has come (`due()`).

The rules are public: the page /listing/ and docs/methodology.md. A chain in the CoinGecko top 200 is collected by us. If one under
watch climbs into the top 200, nothing fails and nothing changes by itself: `top_review()` lists it for a person. When a chain is moved out for good, it is recorded in data/removed.json (see `removed()`).
"""
import json
import re
from pathlib import Path

import rules

ROOT = Path(__file__).resolve().parents[1]
TOP_N = 200  # the market-cap cut, the same constant as scripts/rank.py (checked by tests/test_listing.py)

# Which chains outside the top TOP_N we add ourselves (12-23). One wording: llms.txt prints it, and docs/stages.md, docs/methodology.md and
# data/pages/listing.json carry the same sentences (tests/test_listing_rule.py).
RULE = {'en': ('Outside the top {n}, we add only three kinds of projects on our own initiative: (1) post-quantum native projects; (2) chains that launched with classical signatures and have taken a documented post-quantum step of their own, with a primary source (a proposal, a testnet, code or an official roadmap); (3) chains that many people are searching for or talking about now. Other projects need to be submitted for consideration. Every project outside the top {n} must pass the same three listing tests.').format(n=TOP_N),
        'zh': ('前 {n} 名以外，我们自己只主动加三类：（1）原生抗量子项目；（2）以传统签名上线、自己已经迈出抗量子一步的链，要有一手出处（提案、测试网、代码或官方路线图）；（3）现在很多人在搜、在谈的链。其余的等有人提交。前 {n} 名以外的项目，都要过同样的三项收录检验。').format(n=TOP_N)}
# why a chain at stage 0 outside the top TOP_N is listed all the same (data/chains.json "found_by"): rule (3), or its team or someone else sent it in
FOUND_BY = ('talked_about', 'submitted')

LISTED, WATCH = 'listed', 'watch'
STATUSES = (LISTED, WATCH)
# The listing bar is three tests (1: the mainnet produces blocks with public block data, the project's own explorer counts;
# 2: the node code is public; 3: mainnet has run without a break for the days in data/rules.json, a relaunch restarts the count). `missing` may still name the
# older points (data written before 12-18 does), so CRITERIA keeps them; only BLOCKING keys keep a chain out of the list.
# An outside proof, disclosure and an audit are not requirements: when missing they show as NOTES on a listed chain (NOTES below),
# and 'represents' only matters for who may submit.
CRITERIA = ('code', 'mainnet_90d', 'independent', 'represents', 'disclosure')
BLOCKING = ('code', 'mainnet_90d')
LABELS = rules.fill_doc({
    'code': {'en': 'Public node code that anyone can run', 'zh': '节点代码公开，任何人能自己跑节点'},
    'mainnet_90d': {'en': 'Our check that mainnet has run for {{mainnet_days}} days in a row', 'zh': '由我们核实主网已连续运行满 {{mainnet_days}} 天'},
    'independent': {'en': 'Block data from more than one source', 'zh': '区块数据不止一个来源'},
    'represents': {'en': 'The submitter speaks for the project', 'zh': '提交人能代表项目'},
    'disclosure': {'en': 'Who is responsible, presale and team coins', 'zh': '谁负责、有没有预售、团队留币'},
})
NOTES = {
    'independent': {'en': 'Block data from a single source', 'zh': '区块数据只有一个来源'},
    'disclosure': {'en': 'Responsible party, presale or team coins not all stated', 'zh': '负责人、预售、团队留币没有都写明'},
}
# the two words the site uses for this, in both languages everywhere
WORDS = {'watch': {'en': 'Pending listing', 'zh': '待收录'}, 'watchlist': {'en': 'Pending listing', 'zh': '待收录名单'}}


def effective(listing):
    """What a chain's `listing` field means: a chain whose missing list has nothing blocking is listed, whatever its data says;
    its non-blocking gaps become `notes`. Never hand-edit a chain's status to get this."""
    L = listing or {}
    if L.get('status', LISTED) != WATCH:
        return L or {'status': LISTED}
    miss = L.get('missing') or []
    notes = [k for k in miss if k not in BLOCKING and k in NOTES]
    if any(k in BLOCKING for k in miss):  # still pending: it shows what it lacks (the blocking tests) and the date it becomes eligible
        return {**L, 'missing': [k for k in miss if k in BLOCKING], 'notes': notes}
    return {'status': LISTED, 'notes': notes}


def status(chain):
    """'listed' or 'watch'. A chain with no `listing` field is listed."""
    return effective(chain.get('listing')).get('status', LISTED)


def is_listed(chain):
    return status(chain) == LISTED


def is_watch(chain):
    return status(chain) == WATCH


def listed(chains):
    """The chains that count: every number, table, chart, picker, image and text on the site is made from these."""
    return [c for c in chains if is_listed(c)]


def watch_key(x):
    """Order of the watchlist (the owner's sorting rules): the soonest eligible_on first, no date last, then by name.
    Works on a chain or a site view; both carry `listing` and `name`."""
    return ((x.get('listing') or {}).get('eligible_on') or '9999-12-31', (x.get('name') or x['id']).lower(), x['id'])


def watching(chains):
    """The chains pending listing in the watchlist's order (see watch_key)."""
    return sorted((c for c in chains if is_watch(c)), key=watch_key)


# a sentence whose truth depends on the day it is read: an age in days against today
AGE = re.compile(r'(?:less|fewer|more|under|over|younger|older|short) (?:than|of)? ?(?:\d+|ninety) days\b(?! (?:of|in) )|\b(?:under|over) \d+ days|\b\d+ days (?:ago|old)\b'
                 r'|not (?:yet )?(?:\d+|ninety) days|(?:不满|未满|不足|不到|没满|还没满|已满|超过)\s*(?:\d+|九十)\s*天|\d+\s*天(?:前|以前|之前)', re.I)


def age_errors(chains, holders=None):
    """Texts of the chains pending listing that state an age in days against today: they go false without anyone touching them."""
    bad = []

    def walk(o, at):
        if isinstance(o, dict):
            for k, x in o.items():
                if k not in ('searched', 'x_talk', 'supports'):  # our own dated search notes and dated posts
                    walk(x, f'{at}.{k}')
        elif isinstance(o, list):
            for i, x in enumerate(o):
                walk(x, f'{at}[{i}]')
        elif isinstance(o, str) and not o.startswith('http') and AGE.search(o):
            bad.append(f'{at}: "{AGE.search(o).group(0)}" goes false by itself; give the start date instead')
    for c in chains:
        if is_watch(c):
            walk(c, c['id'])
            walk((holders or {}).get(c['id']) or {}, f"holders.{c['id']}")
    return bad


def due(chains, today):
    """The chains pending listing whose 90 days can be confirmed by `today` (YYYY-MM-DD), soonest first: a person reviews them."""
    return [c for c in watching(chains) if 'mainnet_90d' in missing(c) and (c['listing'].get('eligible_on') or '9999') <= today]


def missing(chain):
    return list(effective(chain.get('listing')).get('missing') or [])


def gates(listing, mainnet, quiet=False):
    """The three tests of a chain pending listing as its row on the home page shows them, from the same fields the decision is made from:
    code: the node code is public; main: the mainnet produces blocks ('yes', 'quiet': no recent blocks, 'no': there is no mainnet);
    days: the days in a row are 'met', counting to eligible_on ('count'), being checked ('check') or not begun ('no')."""
    miss = (listing or {}).get('missing') or []
    days = 'no' if not mainnet else 'met' if 'mainnet_90d' not in miss else 'count' if listing.get('eligible_on') else 'check'
    return {'code': 'code' not in miss, 'main': 'no' if not mainnet else 'quiet' if quiet else 'yes', 'days': days}


def of_view(v):
    """The same decision for a site view (build_site.chain_view carries the chain's `listing` field)."""
    return effective(v.get('listing'))


def is_watch_view(v):
    return of_view(v).get('status') == WATCH


def listing_errors(chains):
    """Problems with the `listing` fields of data/chains.json, as plain sentences (used by scripts/validate.py)."""
    import re
    bad = []
    for c in chains:
        cid, L = c['id'], c.get('listing')
        if L is None:
            continue
        if not isinstance(L, dict) or L.get('status') not in STATUSES:
            bad.append(f'{cid}: listing.status must be one of {", ".join(STATUSES)}')
            continue
        extra = set(L) - {'status', 'since', 'missing', 'note', 'eligible_on', 'source'}
        if extra:
            bad.append(f'{cid}: listing has unknown keys {sorted(extra)}')
        if L['status'] == WATCH:
            if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', L.get('since') or ''):
                bad.append(f'{cid}: a chain pending listing needs listing.since (YYYY-MM-DD)')
            m = L.get('missing')
            if not isinstance(m, list) or not m:
                bad.append(f'{cid}: a chain pending listing needs at least one entry in listing.missing')
            elif set(m) - set(CRITERIA) or len(set(m)) != len(m):
                bad.append(f'{cid}: listing.missing takes each of {", ".join(CRITERIA)} at most once')
            if L.get('eligible_on') is not None and not re.fullmatch(r'\d{4}-\d{2}-\d{2}', str(L.get('eligible_on'))):
                bad.append(f'{cid}: listing.eligible_on is the first day the 90 days of mainnet can be confirmed (YYYY-MM-DD), or absent')
            if L.get('eligible_on') and 'mainnet_90d' not in (m or []):
                bad.append(f'{cid}: listing.eligible_on only goes with a missing mainnet_90d')
            if L.get('source') is not None and not str(L.get('source')).startswith('https://'):
                bad.append(f'{cid}: listing.source must be an https address')
            n = L.get('note')
            if not (isinstance(n, dict) and n.get('en') and n.get('zh')):
                bad.append(f'{cid}: a chain pending listing needs listing.note in en and zh (what the page says about why)')
        elif L.get('missing'):
            bad.append(f'{cid}: a listed chain has no listing.missing')
    return bad


def removed(path=None):
    """data/removed.json: chains moved out for good (id, name, date, reason, source), newest first."""
    p = Path(path) if path else ROOT / 'data' / 'removed.json'
    if not p.exists():
        return []
    return json.loads(p.read_text(encoding='utf-8')).get('removed', [])


def removed_errors(items, chain_ids):
    import re
    bad, seen = [], set()
    for r in items:
        rid = r.get('id', '?')
        if not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', r.get('id') or ''):
            bad.append(f'removed {rid}: id must be lowercase words joined by hyphens')
        if rid in chain_ids:
            bad.append(f'removed {rid}: it is still in data/chains.json')
        if rid in seen:
            bad.append(f'removed {rid}: listed twice')
        seen.add(rid)
        if not r.get('name'):
            bad.append(f'removed {rid}: needs a name')
        if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', r.get('date') or ''):
            bad.append(f'removed {rid}: needs a date (YYYY-MM-DD)')
        for k in ('reason',):
            v = r.get(k)
            if not (isinstance(v, dict) and v.get('en') and v.get('zh')):
                bad.append(f'removed {rid}: {k} needs en and zh')
        if not (r.get('source') or '').startswith('https://'):
            bad.append(f'removed {rid}: needs a source address (https)')
    return bad


def outside_rule_errors(chains, ever_top):
    """A listed chain that needs upgrading and is outside the top TOP_N needs a post-quantum step of its own (stage 1 or higher,
    RULE (2)) or a recorded reason: "found_by": {"why": one of FOUND_BY, "date": "YYYY-MM-DD", "source": https}. ever_top is
    the ids that were in the top TOP_N in a released version: they keep their place."""
    import re
    bad = []
    for c in chains:
        cid, f = c['id'], c.get('found_by')
        if f is not None and not (isinstance(f, dict) and f.get('why') in FOUND_BY and re.fullmatch(r'\d{4}-\d{2}-\d{2}', str(f.get('date')))
                                  and str(f.get('source')).startswith('https://')):
            bad.append(f'{cid}: found_by is {{"why": {" or ".join(FOUND_BY)}, "date": YYYY-MM-DD, "source": https}}')
        if c.get('kind') == 'upgrading' and is_listed(c) and c.get('mcap_rank') is None and c['stage'] < 1 and cid not in ever_top and f is None:
            bad.append(f'{cid}: outside the top {TOP_N} at stage 0 with no post-quantum step of its own; record why it is listed (found_by) or take it out')
    return bad


def top_review(chains):
    """Chains pending listing that now sit in the market-cap top 200: [(id, rank)]. Only a reminder for a person (the patrol report
    lists it); a listing status is never changed by a program and no check fails because of it."""
    return [(c['id'], c['mcap_rank']) for c in watching(chains) if c.get('mcap_rank') is not None and c['mcap_rank'] <= TOP_N]


def listed_projects(projects, chains):
    """The entries of data/projects.json the README, docs/projects.md and the two README charts draw: not a project that is under
    watch itself (its own `listing`) nor one that backs a chain pending listing (the chain's `projects_id`)."""
    held = {c['projects_id'] for c in chains if c.get('projects_id') and is_watch(c)}
    return [p for p in projects if is_listed(p) and p['id'] not in held]
