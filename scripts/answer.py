"""The answer a chain page opens with: "Is Dogecoin (DOGE) quantum resistant?" → Yes / Partly / Not yet.

One rule decides the word, for every listed chain, from data the page already shows (data/chains.json); nothing else does:

  Yes      stage 5: transfers require a post-quantum signature, or a new wallet gets one by default. Not when the chain still
           accepts keys on parameters that were publicly broken (`broken` in the record's algo_chips): that is Partly.
  Partly   stage 4: mainnet lets a holder choose a post-quantum signature, and it is not the default. The reason after the word
           says what stands in the way: which wallet has it, the command line only, developer tools only, or no tool confirmed
           (`limited` below; scripts/validate.py stops a stage 4 reason that does not).
  Not yet  stages 0 to 3: nothing on mainnet.

A chain pending listing gets no verdict: its evidence is incomplete, so the page says that.

The reason after the word is data/holders.json `answer`, written for one stage and re-read when the stage moves
(scripts/validate.py, holder_stage_errors). `python3 -B scripts/answer.py` prints every chain with its answer (TSV).
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import listing as LST  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
WORDS = {'yes': {'en': 'Yes', 'zh': '能'}, 'partly': {'en': 'Partly', 'zh': '部分能'}, 'no': {'en': 'Not yet', 'zh': '还不能'},
         'pending': {'en': 'Not confirmed yet', 'zh': '尚未确认'}}
PENDING = {'en': 'This chain is pending listing, and its evidence is incomplete.', 'zh': '这条链待收录，证据还不完整。'}
# what each word means, as the pages explain it
MEANS = {'yes': {'en': 'new accounts use a post-quantum signature by default, or every transfer needs one (stage 5).', 'zh': '新账户默认用抗量子签名，或每笔转账都必须用（阶段 5）。'},
         'proof': {'en': 'coins here are protected by a quantum-resistant proof by default, not by a signature (stage 5).', 'zh': '这条链默认用抗量子证明保护币，不用签名（阶段 5）。'},
         'partly': {'en': 'mainnet lets holders choose a post-quantum signature, but it is not the default, and the tools may be limited (stage 4).',
                    'zh': '主网允许持币人自选抗量子签名，但不是默认，能用的工具也可能有限（阶段 4）。'},
         'partly5': {'en': 'new accounts use a post-quantum signature by default (stage 5), with the limit named here.', 'zh': '新账户默认用抗量子签名（阶段 5），但有这里写明的限制。'},
         'no': {'en': 'holders cannot choose a post-quantum signature on mainnet yet (stages 0 to 3).', 'zh': '持币人在主网上还不能选用抗量子签名（阶段 0 到 3）。'}}
TOOL_USES = ('wallet', 'command', 'sdk')
HOLDER_TOOLS = ('wallet', 'command')  # what a holder can use without writing code
MON = ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')


# what a stage 4 reason has to name: the wallet, the command line or node command, the developer tools, or that none is confirmed
LIMIT = re.compile(r'(?i)wallet|command|developer|SDK|no tool|钱包|命令|开发|没核实到')


def limited(reason):
    return all(LIMIT.search(reason[lang]) for lang in ('en', 'zh'))


def has_tool(tool):
    """Whether a holder has a sourced wallet or command to switch with, not only a developer library."""
    return (tool or {}).get('use') in HOLDER_TOOLS


def verdict(stage, broken=False, watch=False):
    """The rule above: 'yes', 'partly', 'no' or 'pending'."""
    if watch:
        return 'pending'
    if stage == 5:
        return 'partly' if broken else 'yes'
    return 'partly' if stage == 4 else 'no'


def of_chain(c):
    """The verdict of an entry of data/chains.json."""
    return verdict(c['stage'], 'broken' in (c.get('algo_chips') or []), LST.is_watch(c))


def of_view(v):
    """The verdict of a chain as the pages read it (chain_view in scripts/build_site.py)."""
    return verdict(v['stage'], bool(v.get('oldk')), LST.is_watch_view(v))


def full_name(c, lang):
    """The name with its ticker, as people search for it: Dogecoin (DOGE), 狗狗币（DOGE）. A name that is its own ticker stands alone."""
    n, t = (c.get('zh_name') or c['name']) if lang == 'zh' else c['name'], c.get('ticker') or ''
    if not t or t.lower() == n.lower():
        return n
    return f'{n}（{t}）' if lang == 'zh' else f'{n} ({t})'


def heading(c, lang):
    """The page's heading: what it is about, never a verdict."""
    n = full_name(c, lang)
    return f"{n}{' ' if n[-1].isascii() else ''}抗量子进度" if lang == 'zh' else f'{n} quantum resistance'


question = heading  # the links to a chain's page carry its heading


def month(day, lang):
    return f'{day[:4]} 年 {int(day[5:7])} 月' if lang == 'zh' else f'{MON[int(day[5:7]) - 1]} {day[:4]}'


# Google shows about 600 px of a title, in Arial at 20 px: Arial's advance widths per 1000 em (a Chinese character is one em)
_ARIAL = {**dict(zip('ABCDEFGHIJKLMNOPQRSTUVWXYZ', (667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611))),
          **dict(zip('abcdefghijklmnopqrstuvwxyz', (556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500))),
          **dict.fromkeys('0123456789?', 556), **dict.fromkeys('()-', 333), **dict.fromkeys(" ./,:'", 278)}
TITLE_PX = 600
# 0.7.44: the one coin whose ticker is the name people search for ("is xrp quantum resistant"); its English title asks for it and
# names the chain with the answer. The heading keeps the pattern of every other chain.
ASKED_AS = {'xrp-ledger': 'XRP'}


def pixels(text):
    return sum(_ARIAL.get(ch, 1000 if ord(ch) > 0x2E7F else 667) for ch in text) * 20 / 1000


STEP = {'en': ('no public work yet', 'research', 'proposal', 'on testnet', 'opt-in on mainnet', 'default on mainnet'),
        'zh': ('还没有公开进展', '研究中', '已有提案', '测试网在试', '主网可选用', '主网默认')}


def title(c, lang, k=None):
    """The page's title: the chain, "quantum resistance", and the stage it has reached. The same pattern for every
    chain; a name too long for a search result leaves out its ticker."""
    s = c['stage']
    if LST.is_watch(c) or k == 'pending':
        end = '：待收录' if lang == 'zh' else ': pending listing'
    else:
        end = f"：第 {s} 阶段，{STEP['zh'][s]}" if lang == 'zh' else f": stage {s}, {STEP['en'][s]}"
    x = dict(c, name=ASKED_AS[c['id']] + ' (' + c['name'] + ')', ticker='') if lang == 'en' and c.get('id') in ASKED_AS else c
    t = heading(x, lang) + end
    return t if pixels(t) <= TITLE_PX else heading(dict(x, ticker=''), lang) + end


def rows(pending=False):
    """(chain, verdict) for every listed chain (or every one pending listing), in the order of the site's list: stage 5 first, then by name."""
    chains = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
    return [(c, of_chain(c)) for c in sorted([c for c in chains if LST.is_watch(c)] if pending else LST.listed(chains), key=lambda c: (-c['stage'], c['name'].lower()))]


if __name__ == '__main__':
    H = json.loads((ROOT / 'data' / 'holders.json').read_text(encoding='utf-8'))
    print('\t'.join(('chain', 'stage', 'answer', 'reason', 'tool', 'checked', 'title', '中文回答', '中文理由', '中文标题')))
    for c, k in rows() + rows(pending=True):
        t, a = c.get('pq_tool') or {}, H[c['id']]['answer']
        print('\t'.join((c['id'], str(c['stage']), WORDS[k]['en'], a['en'], f"{t['name']} ({t['use']})" if t else '', c['last_reviewed'],
                         title(c, 'en', c['last_reviewed'], k), WORDS[k]['zh'], a['zh'], title(c, 'zh', c['last_reviewed'], k))))
