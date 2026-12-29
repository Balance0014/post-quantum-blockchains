"""The words a chain page and its search result are headed with: "Dogecoin (DOGE) quantum resistance: stage 1, research".

Facts only: the stage the chain has reached, never whether it can withstand a quantum computer (until 0.7.44 a page opened
with Yes, Partly or Not yet). What the page says under it: docs/stages.md, "What a chain page says".
`python3 -B scripts/answer.py` prints every chain with its stage and both titles (TSV).
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import listing as LST  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
PENDING = {'en': 'This chain is pending listing, and its evidence is incomplete.', 'zh': '这条链待收录，证据还不完整。'}
TOOL_USES = ('wallet', 'command', 'sdk')
HOLDER_TOOLS = ('wallet', 'command')  # what a holder can use without writing code
MON = ('Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec')


# what a stage 4 reason has to name: the wallet, the command line or node command, the developer tools, or that none is confirmed
LIMIT = re.compile(r'(?i)wallet|command|developer|SDK|no tool|钱包|命令|开发|没核实到')


def limited(reason):
    return all(LIMIT.search(reason[lang]) for lang in ('en', 'zh'))


def own_step(m):
    """0.7.55: whether a timeline row is the chain's own work (its core developers, foundation, main clients or proposal repository). Only
    such a row can be the chain's "latest step"; other people's work (type thirdparty, or own: false) stays on the timeline and in Updates."""
    return m.get('type') != 'thirdparty' and m.get('own') is not False


def has_tool(tool):
    """Whether a holder has a sourced wallet or command to switch with, not only a developer library."""
    return (tool or {}).get('use') in HOLDER_TOOLS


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


def pixels(text):
    return sum(_ARIAL.get(ch, 1000 if ord(ch) > 0x2E7F else 667) for ch in text) * 20 / 1000


# the site's own names of the stages (build_site.py STAGE_NAMES)
STEP = {'en': ('no public work', 'research', 'proposal', 'testnet', 'mainnet opt-in', 'mainnet default'),
        'zh': ('暂无公开进展', '研究', '提案', '测试网', '主网可选', '主网默认')}


def title(c, lang):
    """The page's title: the chain, "quantum resistance", and the stage it has reached. The same pattern for every
    chain; a name too long for a search result leaves out its ticker."""
    s = c['stage']
    if LST.is_watch(c):
        end = '：待收录' if lang == 'zh' else ': pending listing'
    else:
        end = f"：阶段 {s}，{STEP['zh'][s]}" if lang == 'zh' else f": stage {s}, {STEP['en'][s]}"
    t = heading(c, lang) + end
    if pixels(t) > TITLE_PX:
        t = heading(dict(c, ticker=''), lang) + end
    return t if pixels(t) <= TITLE_PX else t.rsplit('，' if lang == 'zh' else ', ', 1)[0]  # a very long name: the stage without its words


if __name__ == '__main__':
    chains = json.loads((ROOT / 'data' / 'chains.json').read_text(encoding='utf-8'))['chains']
    print('\t'.join(('chain', 'stage', 'tool', 'title', '中文标题')))
    for c in sorted(chains, key=lambda c: (-c['stage'], c['name'].lower())):
        t = c.get('pq_tool') or {}
        print('\t'.join((c['id'], str(c['stage']), f"{t['name']} ({t['use']})" if t else '', title(c, 'en'), title(c, 'zh'))))
