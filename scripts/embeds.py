"""Per-chain JSON (the API), badges and cards that other sites embed.

Every embed carries the credit the license asks for: the badge and the card name the site, the repository and the X
handle (@balance0014), link to the chain's page, and the HTML snippets add the full credit line with three links. Badges and cards are rebuilt from the data on every build, so a page
that embeds one always shows the current stage and check date without copying anything.
"""
import re
from html import escape
from pathlib import Path

import signed_by as SB

SITE_EN = 'Post-Quantum Blockchains'
SITE_ZH = '抗量子区块链进度表'
AUTHOR, AUTHOR_URL = 'Balance Zhao', 'https://x.com/balance0014'
LICENSE_URL = 'https://github.com/Balance0014/post-quantum-blockchains/blob/main/LICENSE'
SITE_URL = 'https://balance0014.github.io/post-quantum-blockchains/'
REPO_URL = 'https://github.com/Balance0014/post-quantum-blockchains'
REPO_SHORT, HANDLE, X_SHORT = 'github.com/Balance0014/post-quantum-blockchains', '@balance0014', 'x.com/balance0014'
# The one credit line (from data version 0.6.0): every outlet carries the repository and the X handle.
# scripts/credit_check.py fails the build's checks when an outlet lacks either.
CREDIT_EN = f'Data: {SITE_EN} · {REPO_SHORT} · by {HANDLE} ({X_SHORT})'
CREDIT_ZH = f'出处：{SITE_ZH} · {REPO_SHORT} · 作者 {HANDLE}（{X_SHORT}）'
# the license block at the top of chains.json, sources.json and network.json, and in each chain's API file
DATA_LICENSE = {
    'name': 'CC BY 4.0', 'url': 'https://creativecommons.org/licenses/by/4.0/',
    'attribution': CREDIT_EN,
    'commercial_use': 'Allowed, with the attribution (CC BY 4.0).',
    'terms': LICENSE_URL,
}
# the light theme's own colours, read where the pages get them (the first :root of style.css), so a badge, a card and a chart
# picture never keep a colour the pages have dropped
LIGHT = dict(re.findall(r'--([\w-]+):(#[0-9a-f]{6})\b', re.search(r':root\{(.*?)\n\}', (Path(__file__).resolve().parent / 'site/style.css').read_text(encoding='utf-8'), re.S).group(1)))
STAGE_BG = [LIGHT[f's{i}'] for i in range(6)]
STAGE_FG = [LIGHT[f's{i}-ink'] for i in range(6)]
BRAND_BG = '#1c1630'
FONT = "Verdana, Geneva, 'DejaVu Sans', 'PingFang SC', 'Microsoft YaHei', sans-serif"


def text_width(s, size=11):
    """Width of a badge text in Verdana-like metrics: wide CJK characters, narrow punctuation and spaces."""
    w = 0.0
    for ch in s:
        if ord(ch) > 0x2E80:
            w += size
        elif ch in ' .,:;·|il!':
            w += size * 0.36
        elif ch.isupper() or ch in 'mw':
            w += size * 0.72
        else:
            w += size * 0.6
    return round(w, 1)


def stage_words(stage, names, lang):
    return f'阶段 {stage} · {names[stage]}' if lang == 'zh' else f'Stage {stage} · {names[stage]}'


def badge_label(v, names, lang):
    """What a screen reader and the SVG <title> say for a badge: the chain, its stage and the credit line."""
    nm = v['zh_name'] if lang == 'zh' and v.get('zh_name') else v['name']
    right = stage_words(v['stage'], names, lang)
    return (f'{nm}{" " if nm[-1].isascii() else ""}{right}。{SITE_ZH}，作者 {HANDLE}（{REPO_SHORT}）' if lang == 'zh'
            else f'{nm} is at stage {v["stage"]} on the 0–5 scale, {names[v["stage"]]}. {SITE_EN} by {HANDLE} ({REPO_SHORT})')


def short_svg(v, names, lang):
    """The short badge: one stage-coloured piece reading "PQ stage 2 (0–5)" (抗量子 阶段 2（0–5）), with the same credit line in its title."""
    s = v['stage']
    text = f'抗量子 阶段 {s}（0–5）' if lang == 'zh' else f'PQ stage {s} (0–5)'
    W = round(text_width(text) + 16)
    label = badge_label(v, names, lang)
    tw = text_width(text)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="20" role="img" aria-label="{escape(label)}">'
            f'<title>{escape(label)}</title><clipPath id="r"><rect width="{W}" height="20" rx="3" fill="#fff"/></clipPath>'
            f'<g clip-path="url(#r)"><rect width="{W}" height="20" fill="{STAGE_BG[s]}"/></g>'
            f'<g text-anchor="middle" font-family="{FONT}" font-size="11">'
            f'<text x="{round(W / 2, 1)}" y="15" fill="#010101" fill-opacity=".25" textLength="{tw}">{escape(text)}</text>'
            f'<text x="{round(W / 2, 1)}" y="14" fill="{STAGE_FG[s]}" textLength="{tw}">{escape(text)}</text></g></svg>\n')


def badge_svg(v, names, lang):
    left, right = (SITE_ZH if lang == 'zh' else SITE_EN), stage_words(v['stage'], names, lang)
    lw, rw = text_width(left) + 16, text_width(right) + 16
    W = round(lw + rw)
    label = badge_label(v, names, lang)
    s, fg = v['stage'], STAGE_FG[v['stage']]
    t = lambda x, cx, s_, col: (f'<text x="{cx}" y="15" fill="#010101" fill-opacity=".25" textLength="{text_width(s_)}">{escape(s_)}</text>'
                                f'<text x="{cx}" y="14" fill="{col}" textLength="{text_width(s_)}">{escape(s_)}</text>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="20" role="img" aria-label="{escape(label)}">'
            f'<title>{escape(label)}</title><clipPath id="r"><rect width="{W}" height="20" rx="3" fill="#fff"/></clipPath>'
            f'<g clip-path="url(#r)"><rect width="{lw}" height="20" fill="{BRAND_BG}"/><rect x="{lw}" width="{rw}" height="20" fill="{STAGE_BG[s]}"/></g>'
            f'<g text-anchor="middle" font-family="{FONT}" font-size="11">'
            f'{t(0, round(lw / 2, 1), left, "#ffffff")}{t(0, round(lw + rw / 2, 1), right, fg)}</g></svg>\n')


def card_svg(v, names, lang, checked):
    """A 360 by 112 card: chain name, stage with the six-step bar, the check date and the site's name."""
    zh = lang == 'zh'
    nm = v['zh_name'] if zh and v.get('zh_name') else v['name']
    s = v['stage']
    stage_line = f'阶段 {s}（0–5 共六个阶段）：{names[s]}' if zh else f'Stage {s} on the 0–5 scale: {names[s]}'
    # the chain's own sources-checked date, the same one its page and share card give (not the site-wide data date)
    date_line = f'最近核对 {v["reviewed"]}' if zh else f'Last checked {v["reviewed"]}'
    brand = SITE_ZH if zh else SITE_EN
    credit = CREDIT_ZH if zh else CREDIT_EN
    label = f'{nm}，{stage_line}。{date_line}。{credit}' if zh else f'{nm}, {stage_line}. {date_line}. {credit}'
    edge = ' stroke="#cfcfda"'
    bars = ''.join(f'<rect x="{20 + i * 27}" y="62" width="24" height="8" rx="2" fill="{STAGE_BG[i] if i <= s else "#eeeef3"}"'
                   f'{edge if i > s or i == 0 else ""}/>' for i in range(6))
    sans = "Inter, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', Helvetica, Arial, sans-serif"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="360" height="112" viewBox="0 0 360 112" role="img" aria-label="{escape(label)}">'
            f'<title>{escape(label)}</title><rect x=".5" y=".5" width="359" height="111" rx="10" fill="#ffffff" stroke="#d9d7e6"/>'
            f'<g font-family="{sans}">'
            f'<text x="20" y="32" font-size="18" font-weight="600" fill="#1c1630">{escape(nm)}</text>'
            f'<text x="340" y="32" font-size="12" text-anchor="end" fill="#5b5873">{escape(v["ticker"])}</text>'
            f'<text x="20" y="52" font-size="13" fill="#2d2943">{escape(stage_line)}</text>{bars}'
            f'<text x="20" y="88" font-size="11.5" fill="#5b5873">{escape(date_line)} · {escape(brand)}</text>'
            f'<text x="20" y="102" font-size="9.5" fill="#6c6985">{HANDLE} · {REPO_SHORT}</text></g></svg>\n')


# A chain pending listing (scripts/listing.py) has no stage badge: the same addresses answer with a neutral grey one that says
# "Pending listing" and links to the chain's page. Nothing in it names a stage.
WATCH_BG, WATCH_FG = '#6b6880', '#ffffff'
WATCH_WORDS = {'en': 'Pending listing', 'zh': '待收录'}
REMOVED_WORDS = {'en': 'Removed', 'zh': '已移出'}


def watch_label(v, lang, words=None):
    nm = v['zh_name'] if lang == 'zh' and v.get('zh_name') else v['name']
    if words is REMOVED_WORDS:
        return (f'{nm}{" " if nm[-1].isascii() else ""}已移出本站。{SITE_ZH}，作者 {HANDLE}（{REPO_SHORT}）' if lang == 'zh'
                else f'{nm} was removed from the tracker. {SITE_EN} by {HANDLE} ({REPO_SHORT})')
    return (f'{nm}{" " if nm[-1].isascii() else ""}待收录，尚未正式收录。{SITE_ZH}，作者 {HANDLE}（{REPO_SHORT}）' if lang == 'zh'
            else f'{nm} is pending listing and not listed yet. {SITE_EN} by {HANDLE} ({REPO_SHORT})')


def _watch_svg(left, right, label):
    lw = text_width(left) + 16 if left else 0
    rw = text_width(right) + 16
    W = round(lw + rw)
    t = lambda cx, s_, col: (f'<text x="{cx}" y="15" fill="#010101" fill-opacity=".25" textLength="{text_width(s_)}">{escape(s_)}</text>'
                             f'<text x="{cx}" y="14" fill="{col}" textLength="{text_width(s_)}">{escape(s_)}</text>')
    bg = (f'<rect width="{lw}" height="20" fill="{BRAND_BG}"/>' if left else '') + f'<rect x="{lw}" width="{rw}" height="20" fill="{WATCH_BG}"/>'
    txt = (t(round(lw / 2, 1), left, '#ffffff') if left else '') + t(round(lw + rw / 2, 1), right, WATCH_FG)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="20" role="img" aria-label="{escape(label)}">'
            f'<title>{escape(label)}</title><clipPath id="r"><rect width="{W}" height="20" rx="3" fill="#fff"/></clipPath>'
            f'<g clip-path="url(#r)">{bg}</g><g text-anchor="middle" font-family="{FONT}" font-size="11">{txt}</g></svg>\n')


def watch_badge_svg(v, lang, words=WATCH_WORDS):
    return _watch_svg(SITE_ZH if lang == 'zh' else SITE_EN, words[lang], watch_label(v, lang, words))


def watch_short_svg(v, lang, words=WATCH_WORDS):
    return _watch_svg('', ('抗量子 · ' if lang == 'zh' else 'PQ · ') + words[lang], watch_label(v, lang, words))


def watch_card_svg(v, lang, checked, words=WATCH_WORDS):
    zh = lang == 'zh'
    nm = v['zh_name'] if zh and v.get('zh_name') else v['name']
    line = ('已移出本站' if zh else 'Removed from the tracker') if words is REMOVED_WORDS else ('待收录，尚未正式收录' if zh else 'Pending listing, not listed yet')
    date_line = (f'移出于 {v["reviewed"]}' if zh else f'Removed {v["reviewed"]}') if words is REMOVED_WORDS else (f'最近核对 {v["reviewed"]}' if zh else f'Last checked {v["reviewed"]}')
    brand, credit = (SITE_ZH, CREDIT_ZH) if zh else (SITE_EN, CREDIT_EN)
    label = watch_label(v, lang, words) + (f' {date_line}。' if zh else f' {date_line}.')
    sans = "Inter, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', Helvetica, Arial, sans-serif"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="360" height="112" viewBox="0 0 360 112" role="img" aria-label="{escape(label)}">'
            f'<title>{escape(label)}</title><rect x=".5" y=".5" width="359" height="111" rx="10" fill="#ffffff" stroke="#d9d7e6"/>'
            f'<g font-family="{sans}"><text x="20" y="32" font-size="18" font-weight="600" fill="#1c1630">{escape(nm)}</text>'
            f'<text x="340" y="32" font-size="12" text-anchor="end" fill="#5b5873">{escape(v["ticker"])}</text>'
            f'<rect x="20" y="44" width="140" height="22" rx="4" fill="{WATCH_BG}"/><text x="90" y="59" font-size="12.5" text-anchor="middle" fill="#ffffff">{escape(words[lang])}</text>'
            f'<text x="170" y="59" font-size="11.5" fill="#2d2943">{escape(line)}</text>'
            f'<text x="20" y="88" font-size="11.5" fill="#5b5873">{escape(date_line)} · {escape(brand)}</text>'
            f'<text x="20" y="102" font-size="9.5" fill="#6c6985">{HANDLE} · {REPO_SHORT}</text></g></svg>\n')


def chain_api(v, names_all, checked, version, page, badge, card):
    """One chain as the API serves it: data/chains/<id>.json."""
    return {
        'schema': 'post-quantum-blockchains/chain@1', 'version': version, 'data_checked': checked,
        'id': v['id'], 'name': v['name'], 'zh_name': v.get('zh_name'), 'ticker': v['ticker'],
        'stage': v['stage'], 'stage_name': {'en': names_all['en'][v['stage']], 'zh': names_all['zh'][v['stage']]},
        'category': v['category'], 'group': v['group'], 'market_cap_rank': v['rank'],
        'algorithm': v['algo'], 'schemes': [{'scheme': k, 'status': st} for k, st in v['schemes']],
        **({'signature_sets': v['sig_sets']} if v.get('sig_sets') else {}),
        'signatures_per_payment': [{'where': w or None, 'kinds': ks} for w, ks in SB.bare(v['sgg'])],
        **({'pair_rule': v['pair_rule']} if v.get('pair_rule') else {}),
        'coverage': v['cov'], 'migration': (v['mig'] or {}).get('value'), 'audit': (v['audit'] or {}).get('value'),
        'post_quantum_mainnet_since': (v['since'] or {}).get('date'),
        'basis': v['basis'], 'basis_source': v['basis_src'], 'last_reviewed': v['reviewed'],
        'listing': listing_doc(v),
        'page': page, 'badge': badge, 'card': card,
        'attribution': {'text': CREDIT_EN, 'text_zh': CREDIT_ZH, 'site': SITE_URL, 'repo': REPO_URL, 'author': AUTHOR_URL, 'handle': HANDLE},
        'license': {k: v for k, v in DATA_LICENSE.items() if k != 'attribution'},
    }


def listing_doc(v):
    """The `listing` field of the API files: {"status": "listed"} or, pending listing, since, missing and the note (en, zh)."""
    L = v.get('listing') or {}
    if L.get('status') != 'watch':
        return {'status': 'listed'}
    doc = {'status': 'watch', 'since': L['since'], 'missing': list(L['missing']), 'note': L['note']}
    if L.get('eligible_on'):
        doc['eligible_on'] = L['eligible_on']  # the first day the 90 days of mainnet can be confirmed; not a promise to list
    if L.get('source'):
        doc['source'] = L['source']
    return doc


def snippets(v, lang):
    """The embed code for one chain, the same as the website's copy buttons (scripts/site/app.js, snippets())."""
    zh = lang == 'zh'
    nm = v.get('zh_name') if zh and v.get('zh_name') else v['name']
    page = f"{SITE_URL}{'zh/' if zh else ''}chains/{v['id']}/"
    badge = f"{SITE_URL}badges/{'zh/' if zh else ''}{v['id']}.svg"
    short = f"{SITE_URL}badges/short/{'zh/' if zh else ''}{v['id']}.svg"
    alt = (f"{nm}：抗量子阶段 {v['stage']}（{SITE_ZH}，作者 {HANDLE}）" if zh
           else f"{nm}: post-quantum stage {v['stage']} on the 0–5 scale ({SITE_EN} by {HANDLE})")
    return {'page': page, 'md': f'[![{alt}]({badge})]({page})',
            'html': f'<a href="{page}"><img src="{badge}" alt="{alt}" height="20"></a>',
            'short_md': f'[![{alt}]({short})]({page})',
            'short_html': f'<a href="{page}"><img src="{short}" alt="{alt}" height="20"></a>'}
