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


def question(c, lang):
    n = full_name(c, lang)
    return f"{n}{' ' if n[-1].isascii() else ''}能抗量子吗？" if lang == 'zh' else f'Is {n} quantum resistant?'


def month(day, lang):
    return f'{day[:4]} 年 {int(day[5:7])} 月' if lang == 'zh' else f'{MON[int(day[5:7]) - 1]} {day[:4]}'


# Google shows about 600 px of a title, in Arial at 20 px: Arial's advance widths per 1000 em (a Chinese character is one em)
_ARIAL = {**dict(zip('ABCDEFGHIJKLMNOPQRSTUVWXYZ', (667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611))),
          **dict(zip('abcdefghijklmnopqrstuvwxyz', (556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500))),
          **dict.fromkeys('0123456789?', 556), **dict.fromkeys('()-', 333), **dict.fromkeys(" ./,:'", 278)}
TITLE_PX = 600


def pixels(text):
    return sum(_ARIAL.get(ch, 1000 if ord(ch) > 0x2E7F else 667) for ch in text) * 20 / 1000


def title(c, lang, day, k):
    """The page's title: the question, the answer and the month it was checked. The same pattern for every chain; only a name too
    long for a search result leaves out its ticker."""
    make = lambda x: f"{question(x, lang)}{'' if lang == 'zh' else ' '}{WORDS[k][lang]}" + (f'（{month(day, lang)}）' if lang == 'zh' else f' ({month(day, lang)})')
    t = make(c)
    return make(dict(c, ticker='')) if pixels(t) > TITLE_PX else t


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


# 0.7.30: below stage 4 the top of a page said one fact four or five times (the answer, "Which signature", the plan, what a holder can
# do). Under "Which signature" the page shows the signature's name alone when the sentences that would follow it only say the answer
# and the plan again; a sentence with something of its own (more than NEW_WORDS words found in neither) keeps them all.
NEW_WORDS = 4
COMMON = set("""a an the of on in at to for and or but is are be been has have had with by it its this that there no not yet still only now so as
from can could would one any if which who whose than then into them they their while also both each more does do did up out over under
after before same own such nothing none exists exist post-quantum mainnet today currently take step""".split())


def _words(text):
    out = set()
    for w in re.findall(r"[a-z0-9](?:[a-z0-9.\-]*[a-z0-9])?", text.lower()):
        if w in COMMON:
            continue
        for end in ('ing', 'ed', 'es', 's'):
            if w.endswith(end) and len(w) - len(end) > 3:
                w = w[:-len(end)]
                break
        out.add(w)
    return out


def says_again(chain, h):
    """True when every English sentence of `today` only repeats the answer, the signature's name, the stage sentence and what to watch."""
    if chain['stage'] >= 4 or not (h.get('answer') and h.get('signs')):
        return False
    said = _words(' '.join([h['answer']['en'], h['signs']['en'], h['signal']['en'], chain['stage_basis']['en'], chain['name'], chain.get('ticker') or '']))
    return all(len(_words(x) - said) <= NEW_WORDS for x in re.split(r'(?<=[.!?]) (?=[A-Z0-9])', h['today']['en']))
