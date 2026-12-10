#!/usr/bin/env python3
"""0.7.5 sharing: what the share images need, used by scripts/build_site.py.

- card_of(view, lang, asof): the lines of one chain's share card (its own sentences from data/chains.json and data/holders.json,
  one language), which /make/, /compare/ and the link-preview cards draw (scripts/site/cards.js, FACT in app.js).
- page_card(...): the link-preview card of a page that is not a chain, a filtered view or a comparison: one conclusion, one key
  number and a hook, computed from the data the page shows. Only counts and stages: no scores, no advice, nothing we did not
  publish (the "only carry, never author" rule).
- og_rel(rel): where a page's preview card sits under og/<lang>/.

Neutral by rule (专页 12-09): our 0-5 stages and their names only.
"""
import hashlib
import re
from datetime import date, timedelta
_MON = ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')  # 0.7.8 第 12 条: the card names the last day in the data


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


def up30(v, asof):
    """The chain moved up a stage in the 30 days to the data date (▲ on images)."""
    lo = (date.fromisoformat(asof) - timedelta(days=30)).isoformat()
    return any(h.get('from') is not None and h['to'] > h['from'] and lo < h['date'] <= asof for h in v.get('history') or [])


def card_of(v, lang, asof):
    hold, four, ex = v.get('hold') or {}, v.get('four') or {}, v.get('expo')
    return {
        'today': _one(hold.get('today'), lang) or _one(four.get('today'), lang) or _one(v.get('holder'), lang),
        'next': _one(hold.get('signal'), lang) or _one(four.get('next'), lang),
        'watch': _one(four.get('watch'), lang),
        'expo': ex and {'fig': (ex.get('figure_zh') if lang == 'zh' and ex.get('figure_zh') else ex.get('figure')),
                        'what': _first_sentence(_one(ex, lang), lang), 'url': ex.get('source_url'),
                        'pub': (ex.get('publisher_zh') if lang == 'zh' and ex.get('publisher_zh') else ex.get('publisher'))},
        'tool': (v.get('tool') or {}).get('url'), 'src': v.get('basis_src'), 'up30': up30(v, asof),
    }


def flash_items(views, upto, recent=(), days=30, progress_days=7):
    """The news style (requirement §8; 专页 12-10, 0.7.8 item 13): material to post every day, newest first, in two kinds.
    - kind "stage": the stage changes of the last `days` days to the data date (the window of the overview card's "moved up
      a stage in the last 30 days"), one per chain (its newest);
    - kind "event": the new progress of the last `progress_days` days, the timeline events /changes/ lists with a source
      (`recent`), less those marked as not progress and those that are a stage change already offered (same chain, same day).
    Every item is fresh: the deploy draws its ready images (og_cards.py) at flash/<lang>/<slug>-<size>.png. A slug never
    changes: <chain>-<date> for a stage change, <chain>-<date>-p<6 hex of its source and text> for progress."""
    top = date.fromisoformat(upto)
    lo, plo = (top - timedelta(days=days)).isoformat(), (top - timedelta(days=progress_days)).isoformat()
    out = []
    for v in views:
        for h in v.get('history') or []:
            if h.get('from') is not None and h.get('to') != h.get('from') and lo < h['date'] <= upto:
                out.append({'id': v['id'], 'date': h['date'], 'kind': 'stage', 'from': h['from'], 'to': h['to'],
                            'en': h.get('en'), 'zh': h.get('zh'), 'url': h.get('url')})
    out.sort(key=lambda x: (x['date'], x['id']), reverse=True)
    first, keep = set(), []
    for x in out:
        if x['id'] in first:
            continue
        first.add(x['id'])
        keep.append(dict(x, slug=f"{x['id']}-{x['date']}", fresh=True))
    moved = {(x['id'], x['date']) for x in keep}
    for e in recent:
        if plo < e['date'] <= upto and e.get('url') and not e.get('np') and (e['id'], e['date']) not in moved:
            h = hashlib.sha256(f"{e['url']}\n{e['en']}".encode('utf-8')).hexdigest()[:6]
            keep.append({'id': e['id'], 'date': e['date'], 'kind': 'event', 'type': e['type'], 'en': e['en'], 'zh': e.get('zh'),
                         'url': e['url'], 'slug': f"{e['id']}-{e['date']}-p{h}", 'fresh': True})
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


def top20(views):
    return sorted((v for v in views if v['rank'] is not None), key=lambda v: v['rank'])[:20]


def og_rel(rel):
    return (rel.rstrip('/') or 'home') + '.png'


def _n(x, lang):
    return f'{x:,}' if lang == 'en' else f'{x:,}'


WORDS = {
    'en': {
        'home': lambda k: (f'Only {k} of the 20 largest chains {"lets" if k == 1 else "let"} holders use post-quantum signatures today'
                           if k else 'None of the 20 largest chains lets holders use post-quantum signatures today'),
        'home_l': 'of the 20 largest chains: post-quantum signatures on mainnet today',
        'home_sub': lambda u, z, n: ' · '.join(x for x in [f'{u} moved up a stage in the last 30 days' if u else '', f'{z} of {n} tracked show no public work' if z else ''] if x),
        'home_hook': lambda n: f'Is your coin in? All {n} chains, each stage with its source',
        'method': 'Six stages, from no public work to post-quantum by default', 'method_l': 'chains rated by the same published rules',
        'method_hook': 'What evidence moves a chain up a stage?',
        'about': 'An open tracker: every stage backed by a primary source', 'about_l': 'sources cited, each one linked',
        'about_hook': 'Who builds it, the rules it keeps, how to reach us',
        'disc': 'Not investment advice, not a security rating', 'disc_l': 'chains, rated only from public evidence', 'disc_hook': 'What a stage says, and what it does not',
        'ms': lambda m: f'{m} chains already let holders use post-quantum signatures on mainnet', 'ms_l': 'chains at stage 4 or 5',
        'ms_sub': lambda nm, y: f'The earliest: {nm}, {y}', 'ms_hook': 'Which came next, month by month?',
        'ch': lambda u: f'{u} chains moved up a stage in the last 90 days' if u else 'Every stage change, with its source', 'ch_l': 'stage changes in 90 days',
        'ch_hook': 'Which ones, and on what evidence?',
        'iss_l': 'chains in this update', 'iss_hook': 'What changed, with the source for each',
        'of': 'NIST: quantum-vulnerable signatures deprecated after 2030, disallowed after 2035', 'of_l': 'governments and agencies with dates',
        'of_hook': 'How far is each chain from the deadline?',
        'dz': lambda s: f'{s} chains here use a NIST-standard post-quantum signature', 'dz_l': 'chains on a NIST standard',
        'dz_hook': 'Which standard does your chain use?',
        'x': lambda p: f'{p} posts on post-quantum plans from named teams, founders and researchers', 'x_l': 'posts, each linked to the original',
        'x_hook': 'What did your chain\'s team say?',
        # the count is the card's big number beside the title, so the title gives the comparison
        'att': lambda a, m, d: f'Posts on X about quantum and crypto, 7 days to {int(d[8:])} {_MON[int(d[5:7]) - 1]}: {m}× the prior year’s weekly average',
        'att_l': 'posts in 7 days', 'att_hook': 'When did attention peak before, and why?',
        'data': 'Every table as CSV and JSON, free to reuse with credit', 'data_l': 'chains, under CC BY 4.0', 'data_hook': 'Cite it, embed it, build on it',
        'vf': 'Check any chart or screenshot against the original we published', 'vf_l': 'data versions kept unchanged', 'vf_hook': 'Is that screenshot real? Enter its ID',
        'arch': lambda v: f'Data version {v}: every chart and card as published', 'arch_l': 'chains in this version', 'arch_hook': 'Compare it with today\'s data',
        'make': 'Make an image of any chain\'s post-quantum stage, with your name on it', 'make_l': 'chains to choose from',
        'make_hook': 'Pick your coin: the source, address and date go on by themselves',
        'cmp': 'Compare any 2 to 4 chains on post-quantum signatures, side by side', 'cmp_l': 'chains to compare', 'cmp_hook': 'What each chain still needs, with a source for every cell',
        'view': 'Every chain, by stage, with the source behind each one', 'view_l': 'chains tracked', 'view_hook': 'Filter by stage, scheme or network',
        'fix': 'Missing or misplaced? Send the source and we check it against the rules', 'fix_l': 'days to a reply; a decision usually within 3',
        'fix_hook': 'No stage is ever paid for',
        'prose': {'questions': ('questions answered, each with a source', 'Can a quantum computer take my coins?'),
                  'edge-cases': ('edge cases and how the rules decide them', 'Why is this chain not one stage higher?'),
                  'use': ('ways to use the tracker', 'How to check a coin in ten seconds')},
    },
    'zh': {
        'home': lambda k: f'市值最大的 20 条链里，只有 {k} 条今天能用抗量子签名' if k else '市值最大的 20 条链，今天还没有一条能用抗量子签名',
        'home_l': '市值最大的 20 条链里，主网今天能用抗量子签名的',
        'home_sub': lambda u, z, n: ' · '.join(x for x in [f'近 30 天 {u} 条升了阶段' if u else '', f'收录的 {n} 条里 {z} 条暂无公开进展' if z else ''] if x),
        'home_hook': lambda n: f'你的币在哪个阶段？{n} 条链，每个阶段都有出处',
        'method': '六个阶段：从暂无公开进展到主网默认抗量子', 'method_l': '条链按同一套公开规则评定阶段', 'method_hook': '什么证据才能让一条链升一个阶段？',
        'about': '一份公开的进度表：每个阶段背后都有一手出处', 'about_l': '条出处，每条都有链接', 'about_hook': '谁在做、守哪些规矩、怎么联系',
        'disc': '不是投资建议，也不是安全评级', 'disc_l': '条链，只按公开证据评定阶段', 'disc_hook': '阶段说明了什么，没说明什么',
        'ms': lambda m: f'已有 {m} 条链的持币人能在主网用抗量子签名', 'ms_l': '条链在阶段 4 或 5',
        'ms_sub': lambda nm, y: f'最早的是 {nm}，{y} 年', 'ms_hook': '之后每个月是谁？',
        'ch': lambda u: f'近 90 天有 {u} 条链升了一个阶段' if u else '每一次阶段调整，都附出处', 'ch_l': '近 90 天的阶段调整', 'ch_hook': '是哪几条，凭什么升？',
        'iss_l': '条链在这一期里', 'iss_hook': '改了什么，每一条的出处',
        'of': 'NIST：易受量子攻击的签名 2030 年后弃用、2035 年后禁用', 'of_l': '个政府和机构给了日期', 'of_hook': '各条链离期限还差几步？',
        'dz': lambda s: f'收录的链里有 {s} 条用了 NIST 标准的抗量子签名', 'dz_l': '条链用 NIST 标准', 'dz_hook': '你的链用的是哪一个标准？',
        'x': lambda p: f'{p} 条来自项目方、创始人和研究者的抗量子帖子', 'x_l': '条帖子，每条都链到原帖', 'x_hook': '你的链的团队说了什么？',
        'att': lambda a, m, d: f'截至 {int(d[5:7])} 月 {int(d[8:])} 日的 7 天，X 上有 {a} 条帖子提到量子和加密，是此前 52 周周均的 {m} 倍', 'att_l': '条帖子（7 天）',
        'att_hook': '以前什么时候到过高峰，当时发生了什么？',
        'data': '每张表都有 CSV 和 JSON，注明出处即可转载', 'data_l': '条链，CC BY 4.0', 'data_hook': '引用、嵌入、拿去用',
        'vf': '任何一张图或截图，都能和我们发布的原版核对', 'vf_l': '个数据版本，原样保存', 'vf_hook': '那张截图是真的吗？输入编号查',
        'arch': lambda v: f'数据版本 {v}：发布时的每一张图和卡片', 'arch_l': '条链在这个版本里', 'arch_hook': '和今天的数据比一比',
        'make': '给任何一条链的抗量子进度做一张图，署上你的名字', 'make_l': '条链可以选', 'make_hook': '挑你的币：出处、网址和日期自动印上',
        'cmp': '任选 2 到 4 条链，并排看抗量子签名进度', 'cmp_l': '条链可以对比', 'cmp_hook': '每条链还差什么，每一格都有出处',
        'view': '全部链按阶段排列，每个阶段都有出处', 'view_l': '条链', 'view_hook': '按阶段、方案或网络筛选',
        'fix': '漏了或放错了？带上出处，我们按规则核对', 'fix_l': '天内回复，一般 3 天内出结果', 'fix_hook': '评定阶段从不收钱',
        'prose': {'questions': ('个问题，每个都有出处', '量子计算机能拿走我的币吗？'),
                  'edge-cases': ('个边界案例，规则怎么判', '这条链为什么不能再升一个阶段？'),
                  'use': ('种用法', '十秒查一个币')},
    },
}


def page_card(lang, rel, d, ctx):
    """The preview card of one page (kind "page" for scripts/site/cards.js), or None for a page drawn from its own data
    (a chain, a filtered view, a comparison)."""
    w, views, asof = WORDS[lang], ctx['views'], ctx['asof']
    n = len(views)
    page = d['page']
    card = {'kind': 'page', 'size': 'og', 'path': rel}
    t20 = top20(views)
    if page == 'home':
        k = sum(1 for v in t20 if v['stage'] >= 4)
        u = sum(1 for v in views if up30(v, asof))
        z = sum(1 for v in views if v['stage'] == 0)
        return dict(card, title=w['home'](k), num=f'{k}/{len(t20)}', num_l=w['home_l'], sub=w['home_sub'](u, z, n), hook=w['home_hook'](n),
                    icons=[v['id'] for v in t20 if v['stage'] >= 4] + [v['id'] for v in t20 if v['stage'] < 4])
    if page == 'method':
        return dict(card, title=w['method'], num=str(n), num_l=w['method_l'], hook=w['method_hook'])
    if page == 'about':
        srcs = {s['url'] for v in views for s in v['sources']}
        return dict(card, title=w['about'], num=_n(len(srcs), lang), num_l=w['about_l'], hook=w['about_hook'])
    if page == 'disclaimer':
        return dict(card, title=w['disc'], num=str(n), num_l=w['disc_l'], hook=w['disc_hook'])
    if page == 'milestones':
        live = [v for v in views if v['stage'] >= 4]
        dated = sorted((v for v in live if v['since']), key=lambda v: v['since']['date'])
        sub = w['ms_sub']((dated[0]['zh_name'] if lang == 'zh' and dated[0]['zh_name'] else dated[0]['name']), dated[0]['since']['date'][:4]) if dated else ''
        return dict(card, title=w['ms'](len(live)), num=str(len(live)), num_l=w['ms_l'], sub=sub, hook=w['ms_hook'], icons=[v['id'] for v in dated])
    if page == 'changes' and d.get('issue'):
        c = next(x for x in d['changes'] if x['slug'] == d['issue'])
        ids = [x.get('id') for x in c.get('chains') or [] if isinstance(x, dict) and x.get('id')]
        return dict(card, title=_one(c.get('title'), lang) or ctx['issue_title'](c, lang), num=str(len(c.get('chains') or [])), num_l=w['iss_l'],
                    hook=w['iss_hook'], date=c['date'], icons=ids)
    if page == 'changes':
        ids = list(dict.fromkeys(x['id'] for x in ctx['stage90']))
        return dict(card, title=w['ch'](len(ids)), num=str(len(ctx['stage90'])), num_l=w['ch_l'], hook=w['ch_hook'], icons=ids)
    if page == 'official':
        return dict(card, title=w['of'], num=str(ctx['jurisdictions']), num_l=w['of_l'], hook=w['of_hook'])
    if page == 'designers':
        s = [v['id'] for v in sorted(views, key=lambda v: (v['rank'] is None, v['rank'] or 0)) if v['status'] == 'std']
        return dict(card, title=w['dz'](len(s)), num=str(len(s)), num_l=w['dz_l'], hook=w['dz_hook'], icons=s)
    if page == 'x':
        p = len(d.get('xposts') or [])
        return dict(card, title=w['x'](p), num=str(p), num_l=w['x_l'], hook=w['x_hook'])
    if page == 'attention':
        a = ctx['att']['last7']
        return dict(card, title=w['att'](_n(a['all'], lang), f"{a['vs_52w_avg_x']:.1f}", a['to']), num=_n(a['all'], lang), num_l=w['att_l'], hook=w['att_hook'], date=a['to'])
    if page == 'data':
        return dict(card, title=w['data'], num=str(n), num_l=w['data_l'], hook=w['data_hook'])
    if page == 'verify':
        return dict(card, title=w['vf'], num=str(len(d.get('archs') or [])), num_l=w['vf_l'], hook=w['vf_hook'])
    if page == 'archive':
        a = d['arch']
        return dict(card, title=w['arch'](f"v{a['version']}"), num=str(len(a.get('files') or [])), num_l=w['arch_l'].replace('chains in this version', 'images in this version').replace('条链在这个版本里', '张图在这个版本里'),
                    hook=w['arch_hook'], date=a['date'])
    if page == 'make':
        return dict(card, title=w['make'], num=str(n), num_l=w['make_l'], hook=w['make_hook'], icons=[v['id'] for v in t20])
    if page == 'compare' and not d.get('pick'):
        return dict(card, title=w['cmp'], num=str(n), num_l=w['cmp_l'], hook=w['cmp_hook'], icons=[v['id'] for v in t20[:8]])
    if page == 'view' and not d.get('view'):
        return dict(card, title=w['view'], num=str(n), num_l=w['view_l'], hook=w['view_hook'])
    if page == 'fix':
        return dict(card, title=w['fix'], num='2', num_l=w['fix_l'], hook=w['fix_hook'])
    if page == 'prose':
        doc = d['doc']
        lab, hook = w['prose'].get(doc.get('slug') or rel.strip('/'), (None, None))
        secs = [s for s in doc['sections'] if s.get('h')]
        return dict(card, title=doc['title'], num=str(len(secs)) if lab else '', num_l=lab or '', hook=hook or doc.get('desc', ''))
    return None
