#!/usr/bin/env python3
"""What the share images and share texts say (scripts/site/say.js, scripts/share.py; 2026-12-16 design).

The words are built from facts, so they are checked here for every state the data can take, not only today's: every stage and
every way holders can or cannot use the signatures, news of each kind, designers at each round, comparisons of each mix. Every
text starts with a whole sentence, leads to the page, fits one post on X, uses none of our own stage words, and keeps a limit
the data records in the headline. scripts/site/og_cards.js runs the same checks on every page's real facts when it draws them.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import build_site as B  # noqa: E402
import share as S  # noqa: E402

SAY = (ROOT / 'scripts/site/say.js').read_text(encoding='utf-8')
JARGON = re.compile(r'\bstages? ?\d|opt[- ]?in\b|mainnet default|\bsafe|\bsecur|阶段|主网可选|主网默认|原生抗量子|安全', re.I)
USES = [('low', 0), ('low', 1), ('low', 2), ('test', 3), ('nowallet', 4), ('notool', 4), ('sdk', 4), ('switch', 4), ('default', 5), ('pre', 2)]
fails = []


def check(ok, msg):
    if not ok:
        fails.append(msg)


def xlen(t):
    """X's count (a link is added apart): these ranges count 1, every other character 2."""
    return sum(1 if ord(c) <= 4351 or 8192 <= ord(c) <= 8205 or 8208 <= ord(c) <= 8223 or 8242 <= ord(c) <= 8247 else 2 for c in t)


def say(lang, facts):
    """PQSay.of for each record, in Node."""
    src = f'const lang = {json.dumps(lang)};\n{SAY}\nconst fs = require("fs");\n' \
          'process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(process.argv[2], "utf8")).map((f) => { const o = PQSay.of(f); return { ...o, plain: PQSay.plain(o.h), faults: PQSay.faults(o) }; })));'
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / 's.js').write_text(src, encoding='utf-8')
        (Path(tmp) / 'f.json').write_text(json.dumps(facts, ensure_ascii=False), encoding='utf-8')
        run = subprocess.run(['node', str(Path(tmp) / 's.js'), str(Path(tmp) / 'f.json')], capture_output=True, text=True)
        if run.returncode:
            sys.exit(run.stderr)
        return json.loads(run.stdout)


views = B.site_views()[4]
LONG = {'en': 'Provenance Community Blockchain / Layer', 'zh': '互联网计算机社区区块链（测试用长名字）'}
for lang in ('en', 'zh'):
    minis = [S.mini(v, lang) for v in views]
    made = [{'id': f'x{i}', 'n': LONG[lang], 's': s, 'u': u} for i, (u, s) in enumerate(USES)]
    facts = [{'t': 'chain', 'c': c} for c in minis + made]
    for a in made:
        for b in made:
            facts.append({'t': 'cmp', 'cs': [a, dict(b, id='y', n=b['n'][::-1])]})
            facts.append({'t': 'cmp', 'cs': [a, dict(b, id='y'), dict(a, id='z'), dict(b, id='w')]})
    n_cmp = len(facts)
    for c in made:
        facts += [{'t': 'news', 'k': 'event', 'c': c, 'd': '2026-09-30', 'type': t} for t in ('research', 'proposal', 'code', 'testnet', 'mainnet', 'wallet')]
        facts += [{'t': 'news', 'k': 'stage', 'c': c, 'd': '2026-09-30', 'from': f, 'to': c['s']} for f in range(6) if f != c['s']]
    for step in ('standard', 'on3', 'r3f', 'r3a', 'on2', 'r2', 'on1', 'r1', 'wd'):
        facts += [{'t': 'des', 'n': 'Tovohery Hajatiana Randrianarisoa', 'g': len(gs), 'gs': gs, 'solo': solo, 'ch': ch}
                  for pub in (0, 1) for gs in ([['Post-quantum RSA-Signature', step, bool(pub)]],
                             [['Post-quantum RSA-Signature', step, bool(pub)], ['Other', 'r1', False]] + [['Third', 'wd', False]] * 3,
                             [['SNOVA', step, bool(pub)], ['UOV', step, bool(pub)], ['Other', 'wd', False]],                                  # a tie of two
                             [[x, step, bool(pub)] for x in ('A', 'B', 'C', 'D')])                                                            # a tie of four
                  for solo in (0, 1) for ch in (0, 3)]
    for can in (0, 1, 2, 3, 4, 5, 20):
        facts += [{'t': 'home', 'n': 20, 'can': [made[6]] * can, 'ids': [], **x} for x in ({}, {'top': 1}, {'fig': {'k': 'cols', 'cols': []}})]
        facts += [{'t': 'home', 'n': 20, 'can': [made[6]] * (can - h) + [made[k]] * h, 'ids': []} for k in (4, 5) for h in (1, 2) if h <= can]
    for n in (0, 1, 6):
        facts.append({'t': 'ch', 'n': n, 'ids': []})
        facts.append({'t': 'iss', 'd': '2026-12-09', 'n': n, 'ids': []})
        for g, k in (('fam', 'none'), ('cat', 'nat')):
            facts += [{'t': 'group', 'g': g, 'n': 6, k: n, 'cols': [], 'top': top} for top in (0, 1)]
    for f, o in zip(facts, say(lang, facts)):
        who = f'{lang} {json.dumps(f, ensure_ascii=False)[:160]}'
        for x in o['faults']:
            check(False, f'{who}: {x}')
        check(not JARGON.search(o['post'] + o['plain']), f'{who}: site wording: {o["plain"]} / {o["post"]}')
        check(xlen(o['post']) + 24 <= 280, f'{who}: {xlen(o["post"]) + 24} characters with its link')
        check(not re.search(r'[\[\]{}*]|undefined|null|NaN', o['post']), f'{who}: marks or holes in the text: {o["post"]}')
    # a limit the data records is in the headline and in the first line of the text; colours say what holders can do
    for f, o in zip(facts, say(lang, facts[:len(minis) + len(made)])):
        c, first = f['c'], o['post'].split('\n')[0]
        need = {'nowallet': r'official wallet|官方钱包', 'notool': r'official tool|官方工具|official wallet or tool', 'sdk': r'developer|官方工具.*开发'}.get(c['u'])
        if need:
            check(re.search(need, o['plain']) and re.search(need + '|官方钱包或工具', first), f'{lang} {c["id"]}: the limit is missing: {o["plain"]} / {first}')
        check(o['tone'] == ('yes' if c['s'] >= 4 else 'no'), f'{lang} {c["id"]}: colour {o["tone"]} at {c["s"]}')
        if c['s'] < 4:
            check(not re.search(r'today$|今天就能用', o['plain']), f'{lang} {c["id"]}: says too much: {o["plain"]}')
    # a comparison never puts a chain on a step it is not on (12-15: XRP Ledger and Hyperliquid were called "at the proposal step")
    for f, o in zip(facts[:n_cmp], say(lang, facts[:n_cmp])):
        if f['t'] == 'cmp':
            at = {i: s for s, col in enumerate(o['fig']['cols']) for i in col['ids']}
            check(at == {c['id']: c['s'] for c in f['cs']}, f'{lang}: steps {at} for {f["cs"]}')
    by = {s: {'id': f'c{s}', 'n': f'Coin{s}', 's': s, 'u': 'low'} for s in (0, 1, 2)}
    t = say(lang, [{'t': 'cmp', 'cs': list(by.values())}])[0]['post']
    for s, w in {0: 'no public plan|还没有计划', 1: 'studying|还在研究', 2: 'proposal|还在提案'}.items():
        m = re.search(rf'Coin{s}([^,，]*)', t)
        check(m and re.search(w, m.group(1)), f'{lang}: Coin{s} at step {s} is described as "{m and m.group(1)}"')

    # stages 0 and 1 (2026-12-16): a chain at 0 may have said it is looking into this, one at 1 may have an open proposal or
    # draft code (docs/stages.md), so no text says that nothing was found, and none at 1 that there is no proposal
    low = [c for c in minis + [dict(m, s=s) for m in made for s in (0, 1)] if c['s'] < 2 and c['u'] != 'pre']
    said = [{'t': 'chain', 'c': c} for c in low] + [{'t': 'cmp', 'cs': [c, dict(c, id='y', s=1 - c['s'])]} for c in low if c['u'] == 'low']
    said += [{'t': 'news', 'k': 'stage', 'c': c, 'd': '2026-09-30', 'from': 1 - c['s'], 'to': c['s']} for c in low]
    said += [{'t': 'view', 'slug': f'stage-{s}', 'n': n, 'N': 107} for s in (0, 1) for n in (1, 30)]
    for f, o in zip(said, say(lang, said)):
        text = f"{o['plain']} / {re.sub(r'[*{}]', '', o.get('sub') or '')} / {o['post']}"
        # 0.7.16 (the owner's own words for a chain at stage 0): the post's hook says "We found no public plan to make X quantum-resistant" /
        # 「没查到 X 有公开的抗量子计划」. It claims no more than a plan is not public, which is what stage 0 means; the guard stays for every other wording
        text = re.sub(r"We found no public plan to make .*? quantum-resistant\.|没查到.{1,60}?有公开的抗量子计划。", '', text)
        check(not re.search(r'no public (?:work|research)|found no (?!official)|nothing (?:public|found)|没动静|没查到(?!官方|能用它的官方)|没有公开的(?:研究|进展)|暂无公开', text), f'{lang}: says nothing was found: {text}')
        text = re.sub('，之前[^。]*', '', text)  # a news item says where the chain was before
        if f.get('slug') == 'stage-1' or f['t'] != 'view' and f.get('c', {}).get('s') == 1:
            check(not re.search(r'no (?:\w+ )*?(?:plan|proposal)|没有[^，。]*(?:提案|计划)', text), f'{lang}: says there is no proposal at stage 1: {text}')
    # the largest chains (2026-12-16): however many are live, the count, the names and each one's limit hold
    A, B_, C, X = ({'id': i, 'n': i, 's': 4, 'u': u} for i, u in (('Aaa', 'switch'), ('Bbb', 'switch'), ('Ccc', 'switch'), ('Xxx', 'nowallet')))
    tops = [[], [A, B_, C], [A, B_, X], [X], [A, B_, C, X], [A, B_, C, dict(X, u='switch')]]
    for can, o in zip(tops, say(lang, [{'t': 'home', 'n': 20, 'can': c, 'ids': []} for c in tops])):
        both = [o['plain'] + ' ' + o['sub'].replace('*', ''), o['post']]
        for t in both:
            check(str(20 - len(can)) in t if can else re.search('None of the|没有一条', t), f'{lang}: the count is missing with {len(can)} live: {t}')
            if 0 < len(can) < 4:
                check(all(c['n'] in t for c in can), f'{lang}: a live chain is not named: {t}')
            if X in can:
                check(re.search('official wallet support is still missing|官方钱包还不支持', t) and not re.search(r'(?:Only|只有) [^.，;]*Xxx[^.，;]*offer|能用的只有[^，。]*Xxx', t), f'{lang}: the limit of Xxx is missing: {t}')

# every filter page's words are written (a filter without an entry would fall back to "match this filter")
VIEW = SAY[SAY.index('const VIEW = {'):SAY.index('const viewOf')]
# every published exposure figure can be read for the image; a figure in a new form is added to share.py, not guessed
for v in views:
    fig = (v.get('expo') or {}).get('figure')
    for lang in ('en', 'zh'):
        # a share counted by somebody else and not repeated by us stays on the page beside its source, out of the share words
        check(not (fig and S.FIG_PCT.match(fig)) or S.expo_of(v, lang) is None, f'{v["id"]}: "{fig}" is a count we have not repeated; the share words cannot say so, so it stays out of them')
        check(not fig or S.FIG_PCT.match(fig) or S.expo_of(v, lang), f'{v["id"]}: exposure figure "{fig}" has a form scripts/share.py expo_of does not read')
# nothing about today's data is written into the words: no chain's name (0.7.31: but for the two pages whose subject is Bitcoin or Ethereum)
OWN = r'\n    (?:"ethereum-layer-2"|"did-ai-break-bitcoin"|"quantum-address-check"|addr): \(f?\) => .*?(?=\n    (?:"[\w-]+"|\w+): |\n    /\*)'
check(len(re.findall(OWN, SAY, flags=re.S)) == 4, 'say.js: the words of the layer 2 page, the page on AI and Bitcoin, the address check and its result were not found')
for v in views:
    if len(v['name']) > 3 and re.search(rf'(?<![\w-]){re.escape(v["name"])}(?![\w-])', re.sub(r'/\*.*?\*/', '', re.sub(OWN, '', SAY, flags=re.S), flags=re.S)):
        check(v['name'] in ('Falcon',), f'say.js names {v["name"]}')
src = (ROOT / 'scripts/build_site.py').read_text(encoding='utf-8')
site = Path(os.environ.get('PQ_SITE') or ROOT / '_site') / 'view'
for d in sorted(p.name for p in site.iterdir() if p.is_dir()) if site.is_dir() else []:
    check(f'"{d}":' in VIEW or d == 'top-20' or f'view/{d}/' in B.CHAIN_REDIRECTS, f'/view/{d}/ has no words in say.js VIEW')

# 0.7.26 (独立验收 #2): a chart's image says what its share text says, with the same two numbers ("7 of 70 support", not "63 of
# 70 do not yet" beside it); and the chart's link-preview job prints the chart's own address, not the home page
checked = max(v['reviewed'] for v in views)
for lang in ('en', 'zh'):
    for cid, rel in S.CHART_PAGES:
        f, art = S.chart_facts(cid, views, lang, checked)
        if not f:
            continue
        o = say(lang, [dict(f, **art)])[0]
        # the chart page's own share text (what the page's Share button posts: PQSay.chart), against the image's headline
        js = f'const lang = {json.dumps(lang)};\n{SAY}\nprocess.stdout.write(PQSay.chart({json.dumps(cid)}, {json.dumps(dict(f, **art), ensure_ascii=False)}));'
        run = subprocess.run(['node', '-e', js], capture_output=True, text=True)
        page_post = run.stdout
        check(page_post, f'{lang} {rel}: PQSay.chart gave nothing: {run.stderr[:400]}')
        nums = lambda t: re.findall(r'\d+', t)
        # every number on the image is in the page's text, and the stages chart leads with the same one ("7 of 70", both)
        check(nums(o['plain']) and set(nums(o['plain'])) <= set(nums(page_post)) and (cid != 'fig-stages' or nums(o['plain'])[0] == nums(page_post)[0]),
              f'{lang} {rel}: the image says {o["plain"]!r}, the page shares {page_post[:120]!r}')
check("'path': rel, 'f': dict(f, **art)" in src, 'build_site.py: the chart link-preview job does not print the chart\'s own address')

if fails:
    print(f'{len(fails)} fault(s) in share words:')
    print('\n'.join(fails[:60]))
    sys.exit(1)
print('share words ok')
