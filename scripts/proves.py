#!/usr/bin/env python3
"""What each source of a chain page proves, and who wrote it (0.7.60).

The list of sources was a list of file names and "web page": a reader could not tell which one stood behind which sentence. Most of the addresses
are already cited beside a fact somewhere in the data (a milestone, a signature set, a step, the audit...), so the words come from there and
nothing is written twice. What no field cites gets its words from data/source-notes.json ({chain: {address: {en, zh}}}); without those the
page says only who wrote it.

rows(c, hold, step, econ, urls) gives [{g, en, zh, urls}], one row for each fact, in the order of the page; g is the group: step, sig, next, news, use, base,
and "rest" for a source without words. A place we searched and found nothing in proves no sentence: it is in the group "none", which the page leaves
out (scripts/build_site.py chain_view); a chain at stage 0 lists those places by name (searched)."""
import json
import re
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GROUPS = ('step', 'sig', 'next', 'news', 'use', 'base', 'rest', 'none')
W = {
    'code': ('How {n} is checked', '{n} 怎么验'),
    'since': ('Since when: {n}', '哪天起用：{n}'),
    'with': ('How many signatures a payment takes', '一笔转账要几种签名'),
    'mig': ('What happens to existing coins', '已有的币怎么换'),
    'audit': ('Public audit', '有没有公开审计'),
    'expo': ('Coins whose public key is visible', '多少币的公钥已经公开'),
    'tool': ('The official tool or wallet', '官方工具或钱包'),
    'where': ('Where it works today', '现在哪里能用'),
    'ask': ('What holders ask', '持币人常问的'),
    'live': ('Live on mainnet since', '主网哪天起能用'),
    'prop': ('The proposal', '提案'),
    'plan': ('The plan', '计划'),
    'impl': ('The code so far', '代码做到哪'),
    'old': ('What is planned for old coins', '旧地址的币打算怎么办'),
    'intro': ('About the project', '项目介绍'),
    'econ': ('Consensus, issuance and supply', '共识、发行和供应'),
    'net': ('The network is running', '网络在运行'),
    'closed': ('A proposal that was closed', '关掉没采用的提案'),
    'recent': ('Recent work', '最近在做的'),
    'unv': ('A claim we could not confirm', '还没核实的说法'),
    'read': ('Read from the network, the code or the docs', '从网络、代码或文档里读到的'),
}


@lru_cache(maxsize=1)
def notes():
    p = ROOT / 'data/source-notes.json'
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}


def _urls(x):
    if isinstance(x, str):
        return [x] if x.startswith('http') else []
    if isinstance(x, dict):
        return [u for k, v in x.items() if k in ('url', 'source_url', 'source', 'src', 'said', 'found', 'evidence', 'sources', 'extra_sources') for u in _urls(v)]
    return [u for v in x for u in _urls(v)] if isinstance(x, (list, tuple)) else []


def set_name(r):
    p = re.sub(r' \([^)]*\)$', '', r['params'])
    return p if '(' not in p and p.split('-')[0].split('(')[0].lower() in r['scheme'].lower() and p != r['scheme'] and len(p) < 24 else r['scheme']


def zh_name(x):
    """A name with half-width marks in it, for a Chinese line."""
    return re.sub(r' \(([^()]*)\)', r'（\1）', re.sub(r', (?=-\d)', '/', x)) if '),' not in x and not re.search(r', [A-Z]', x) else re.sub(r', ([A-Z].*)$', r'（\1）', x)


def facts(c, hold, step, econ):
    """(group, words, addresses) of everything on the page that cites a source, the most telling first."""
    say = lambda k, **kw: {'en': W[k][0].format(**{a: b[0] for a, b in kw.items()}), 'zh': W[k][1].format(**{a: b[1] for a, b in kw.items()})}
    out, sets = [], c.get('sig_sets') or []
    for p in c.get('basis_parts') or []:
        out.append(('step', {'en': p['en'], 'zh': p['zh']}, _urls(p)))
    if (c.get('basis_cite') or {}).get('url'):
        out.append(('step', {'en': c['stage_basis']['en'], 'zh': c['stage_basis']['zh']}, [c['basis_cite']['url']]))

    def by(key, k):  # one row for the sets that share an address
        seen = {}
        for r in sets:
            for u in _urls(key(r)):
                seen.setdefault(u, []).append(set_name(r))
        for u, ns in seen.items():
            ns = list(dict.fromkeys(ns))
            zs = [zh_name(x) for x in ns]
            more = len(ns) > 3
            out.append(('sig', say(k, n=(', '.join(ns[:3]) + (f' and {len(ns) - 3} more' if more else ''), '、'.join(zs[:3]) + (f' 等 {len(ns)} 种' if more else ''))), [u]))
    by(lambda r: r.get('source'), 'code')
    by(lambda r: r.get('since_source'), 'since')
    w = [u for r in sets for u in _urls(r.get('signed_by') or {})] + _urls(c.get('pair_rule') or [])
    out.append(('sig', say('with'), w))
    for m in sorted((m for m in c.get('milestones') or [] if m.get('source_url')), key=lambda m: str(m.get('date') or ''), reverse=True):
        n = m.get('news') or {}
        out.append(('news', {'en': n.get('en') or m['name'], 'zh': n.get('zh') or m['zh']}, [m['source_url'], *_urls(m.get('extra_sources') or [])]))
    for x in (hold or {}).get('calls') or []:
        out.append(('next', {'en': x['en'], 'zh': x['zh']}, _urls(x)))
    for t in step.get('targets') or []:
        out.append(('next', {k: t[k] for k in ('en', 'zh')} if t.get('en') and t.get('zh') else say('plan'), _urls(t)))
    for f, k in (('proposal', 'prop'), ('plan', 'plan'), ('planned', 'plan'), ('path', 'plan'), ('code', 'impl'), ('now', 'impl'), ('old_coins', 'old'), ('tool', 'tool'), ('audit', 'audit')):
        x = step.get(f)
        out.append(('use' if k in ('tool', 'audit') else 'next', say(k), _urls(list(x.values()) if f == 'path' and isinstance(x, dict) else x or [])))
    out += [('use', say('live'), _urls(c.get('pq_mainnet_since') or {})), ('use', say('mig'), _urls(c.get('migration') or {})), ('use', say('audit'), _urls(c.get('audit') or {})),
            ('use', say('tool'), _urls(c.get('pq_tool') or {})), ('use', say('expo'), _urls(c.get('exposure') or {})),
            ('use', say('where'), _urls((hold or {}).get('where') or {}) + _urls((hold or {}).get('limit') or {})), ('use', say('ask'), _urls((hold or {}).get('asks') or [])),
            ('news', say('recent'), _urls(c.get('recent_work') or {})), ('next', say('closed'), _urls(c.get('closed_unmerged') or [])),
            ('base', say('intro'), _urls(c.get('intro_sources') or [])), ('base', say('econ'), _urls((econ or {}).get('evidence') or []) + _urls((econ or {}).get('sources') or []))]
    n = c.get('network') or {}
    out.append(('base', say('net'), [u for u in (n.get('view_url'), n.get('block_interval_source'), (n.get('probe') or {}).get('url'), *_urls((c.get('listing') or {}))) if u]))
    out.append(('rest', say('unv'), _urls(c.get('unverified') or [])))
    # 0.7.61: a check that found something is a source; one that found nothing proves no sentence of the page (group "none": searched())
    out.append(('rest', say('read'), _urls([x for x in c.get('checks') or [] if not x.get('nothing_found')])))
    out.append(('none', {'en': 'nothing', 'zh': 'nothing'}, _urls(c.get('nothing_public') or {}) + _urls([x for x in c.get('checks') or [] if x.get('nothing_found')])))
    return out


def rows(c, hold, step, econ, urls):
    """Every address of `urls` stands in exactly one row; the first fact that cites it says what it proves (the same file at other lines counts)."""
    left, out = list(dict.fromkeys(urls)), []
    base = lambda u: u.split('#')[0]
    own = notes().get(c['id']) or {}
    got = [('rest' if not x.get('g') else x['g'], {'en': x['en'], 'zh': x['zh']}, [u]) for u, x in own.items()]
    fs = got + facts(c, hold, step or {}, econ)
    for exact in (True, False):
        for g, t, us in fs:
            hit = [u for u in left if (u in us if exact else base(u) in {base(x) for x in us})]
            if not hit:
                continue
            same = next((r for r in out if r['g'] == g and r['en'] == t['en']), None)
            if same:
                same['urls'] += hit
            else:
                out.append({'g': g, **t, 'urls': hit})
            left = [u for u in left if u not in hit]
    out.sort(key=lambda r: GROUPS.index(r['g']))
    return out + ([{'g': 'rest', 'en': '', 'zh': '', 'urls': left}] if left else [])


PLACE_VERB = re.compile(r'^(?:重读|再次搜索|搜索了?|通过公开接口读) ?|(?: re-read| searched again| searched| read through its public API)$')


def place(u, text=''):
    """The name of a place we searched: what stands before the colon of the check's own sentence, else the account or the site of its address."""
    t = re.sub(r' ?[（(][^（）()]*[）)]', '', re.split(r'：|: ', text or '', maxsplit=1)[0]) if re.search(r'：|: ', text or '') else ''
    t = re.sub(r'(?<=[A-Za-z0-9])(?=[\u4e00-\u9fff])', ' ', PLACE_VERB.sub('', PLACE_VERB.sub('', t.strip())).strip())
    if t and sum(2 if ord(x) > 0x2e80 else 1 for x in t) <= 72 and not re.search(r'，|, every page|\d{4}-\d\d|\b20\d\d\b', t):
        return t
    host, path = re.match(r'https?://(?:www\.)?([^/?#]+)([^?#]*)', u).groups()
    p = [x for x in path.split('/') if x]
    if host in ('github.com', 'x.com'):
        return ('X: @' if host == 'x.com' else '') + '/'.join(p[:1] if host == 'x.com' else p[:2])
    return host


def searched(c, checks):
    """[{url, en, zh}]: the places a chain at stage 0 was looked for in, one line an address (of the checks that share it, the newest that names the place)."""
    out = {}
    for x in sorted(checks, key=lambda x: x.get('date') or ''):
        n, bare = {'en': place(x['source_url'], x.get('name')), 'zh': place(x['source_url'], x.get('zh'))}, place(x['source_url'])
        if x['source_url'] not in out or bare not in n.values():
            out[x['source_url']] = n
    u = (c.get('nothing_public') or {}).get('url')
    if u and u not in out:
        out[u] = {'en': place(u), 'zh': place(u)}
    return [{'url': k, **{l: site(k, c, l) if t == place(k) and '/' not in t else t for l, t in v.items()}} for k, v in out.items()]


# whose site it is, where the address is not the project's own
HOSTS = {'docs.avax.network': 'Avalanche'}


def site(u, c, lang):
    """A place we know only by its host, named as a reader would: "Whitechain docs", never "docs.whitechain.io"."""
    host = re.match(r'https?://(?:www\.)?([^/?#]+)', u).group(1)
    en, zh = next((w for k, w in (('docs.', ('docs', '文档')), ('blog.', ('blog', '博客')), ('forum.', ('forum', '论坛'))) if host.startswith(k)), ('website', '官网'))
    name = HOSTS.get(host) or c['name']
    return f'{name} {en}' if lang == 'en' else f'{name} {zh}'


# the explorers and nodes our records cite, by the words in their host names
CHAIN = re.compile(r'explorer|scan\b|scan\.|\bnodes?\b|nodes-|\brpc\b|\barchive\.chain|polkadot\.js|subscan|blockchair|mempool\.|\bapi\b|stats?\.|blockbook|tzkt|voyager|snowtrace|\bexpl\b')


def who(u):
    """Who wrote it, in one or two words: never "web page"."""
    host, path = re.match(r'https?://(?:www\.)?([^/?#]+)([^?#]*)', u).groups()
    both = lambda en, zh: {'en': en, 'zh': zh}
    if host == 'web.archive.org':
        m = re.search(r'/web/\d+[a-z_]*/(https?://.+)', u)
        return who(m.group(1)) if m else both('Archived page', '存档')
    git = host in ('github.com', 'raw.githubusercontent.com', 'api.github.com') or 'gitlab' in host or 'codeberg' in host
    if git:
        if '/releases' in path or '/tags' in path:
            return both('Release notes', '发布说明')
        if re.search(r'/(?:pull|pulls|merge_requests|commit|commits|compare)/', path):
            return both('Code change', '代码改动')
        if re.search(r'/(?:issues|discussions)/', path):
            return both('Developer discussion', '开发者讨论')
        if re.search(r'(?:^|/)(?:bip|eip|cip|sip|tip|zip|nep|aip|chip|xls|sep|pip|kip|mip|bep|acp|simd|cap|iip|aep)-?\d+', path, re.I) or re.search(r'/(?:proposals?|EIPS|zips|bips)/', path):
            return both('Proposal', '提案原文')
        if re.search(r'\.(?:md|mdx|rst|txt|pdf|adoc)$', path, re.I):
            return both('Documentation', '文档')
        return both('Code', '代码')
    if host in ('x.com', 'twitter.com'):
        return both('X post', 'X 帖子')
    if re.search(r'arxiv|eprint|doi\.org|\.pdf$', host + path):
        return both('Paper', '论文')
    if host.startswith('docs.') or '/docs' in path or 'gitbook' in host or 'readthedocs' in host or host.startswith('developers.'):
        return both('Documentation', '文档')
    if re.match(r'eips?\.|zips?\.|bips?\.', host) or re.search(r'/proposals?/', path):
        return both('Proposal', '提案原文')
    if re.search(r'theblock\.co|coindesk|cointelegraph|decrypt\.co|bloomberg|reuters', host):
        return both('News report', '新闻报道')
    if CHAIN.search(host) or '/rpc/' in path or path.endswith('.json') or '/api/' in path:
        return both('On-chain data', '链上数据')
    if re.match(r'(?:forum|gov|governance|research|community|discuss)\.', host) or host == 'delvingbitcoin.org' or '/t/' in path or 'groups.google' in host or 'mail' in host or 'reddit' in host:
        return both('Forum post', '论坛帖')
    if re.search(r'(?:^|\.)(?:apple\.com|play\.google\.com)$', host):
        return both('App store', '应用商店')
    if host == 't.me' or host.startswith('blog.') or re.search(r'/(?:blog|news|post|posts|article|articles|announcements?)(?:/|$)', path) or re.search(r'(?:^|\.)medium\.com$', host) or 'substack' in host or 'mirror.xyz' in host:
        return both('Announcement', '公告')
    return both('Website', '官网')
