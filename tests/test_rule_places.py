"""0.7.53: a rule is written in several places (the method page, the listing page, the questions, the edge cases, the forms, the README, docs/),
and one was changed without the others: thirteen contradictions, found by an outside reader and a check after it.

This finds every sentence that states one of the rules below, by its words, and compares them with the ones somebody last read side by side
(tests/rule_places.json). Changed, added or gone: it fails and prints all the places of that rule. Read them together, correct what differs, then
    python3 -B tests/test_rule_places.py --read <rule> [<rule> ...]
records that they were read. A rule that moved to data/rules.json (0.7.54) is read there: the copies scripts/export.py writes into docs/ and the forms are left out.
 It cannot tell whether two sentences agree; it makes sure nobody changes one without seeing the rest.
Who receives an address has a check of its own that reads the script (tests/test_address_check.py)."""
import hashlib
import json
import re
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BOOK = ROOT / 'tests/rule_places.json'
FILES = re.compile(r'data/rules\.json$|scripts/site/(?:app|say)\.js$|scripts/(?:build_site|listing|intake|embeds)\.py$|data/pages/[^/]+\.json$|docs/(?:stages|methodology|projects|replies)\.md$'
                   r'|README(?:\.zh-CN)?\.md$|CONTRIBUTING\.md$|\.github/ISSUE_TEMPLATE/')
STRING = re.compile(r'"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\'(?:\\.|[^\'\\])*\'')
RULES = {
    'evidence': r'primary sources? count|shown by a primary source|有原始出处证明|原始出处：|confirm a stage 3|证实不了阶段 3|own official channel|官方渠道发布|not enough on its own|单独不够',
    'what-a-stage-counts': r'[Ss]tages 3 to 5 (?:need|look)|阶段 3 到 5 (?:只|要|需)|[Ss]tages (?:1 and 2 (?:also )?count|look only)|阶段 1(?:、| 和 )2 ?也?算|阶段只看|protect consensus or validators|只保护共识或验证节点',
    'default': r'every official wallet|每个官方钱包|所有官方钱包|each wallet the project itself|default on mainnet: |主网默认就是抗量子',
    'contract-accounts': r'every account (?:on the chain )?is a contract|每个账户(?:本来就|都)是合约|third-party wallets, vaults|第三方钱包、保险库|[Tt]hird-party wallets, vaults|through (?:a smart-contract|an account contract)|通过(?:智能合约钱包|账户合约)',
    'three-tests': r'90 days in a row|连续(?:运行)?满? ?90 天|same three listing tests|三项收录检验|sign of activity|活跃迹象|三项检验就',
    'declined': r'promises returns|承诺收益|bringing in others|each person they bring in|拉人头|拉来的人',
    'removal': r'30 days in a row|连续 30 天没有新区块|leaves? the main table|移出主表|removed the same day|当天移出',
    'only-a-testnet': r'only a testnet|只有测试网的|mainnet is not running yet|主网还没上线的|without a mainnet can|没有主网的(?:网络|项目)最多',
}


def passage(text, at, name):
    """The sentence's own string in a program or a data file; the whole line in a document or a form."""
    a = text.rfind('\n', 0, at) + 1
    line = text[a:(text.find('\n', at) + 1 or len(text) + 1) - 1]
    if not name.endswith(('.md', '.yml')):
        for m in STRING.finditer(line):
            if m.start() <= at - a < m.end():
                return m.group(0)
    return line.strip()


def places():
    names = [f for f in subprocess.run(['git', 'ls-files'], cwd=ROOT, capture_output=True, text=True, check=True).stdout.splitlines() if FILES.match(f)]
    texts = {f: re.sub(r'(<!--r:[^>]*-->).*?(<!--/r-->)', r'\1\2', (ROOT / f).read_text(encoding='utf-8')) for f in names}
    return {r: {(f, passage(t, m.start(), f)): t.count('\n', 0, m.start()) + 1 for f, t in texts.items() for m in re.finditer(q, t)} for r, q in RULES.items()}


def key(f, words):
    return f'{f} {hashlib.sha256(words.encode()).hexdigest()[:12]}'


class RulePlaces(unittest.TestCase):
    def test_a_rule_is_never_changed_in_one_place_unread_in_the_others(self):
        read, now, out = json.loads(BOOK.read_text(encoding='utf-8')), places(), []
        for r, found in now.items():
            self.assertTrue(found, f'{r}: the words that find this rule find it nowhere; correct them')
            have, had = {key(f, w): (f, n, w) for (f, w), n in found.items()}, set(read.get(r, []))
            if set(have) == had:
                continue
            gone = sorted({k.split(' ')[0] for k in had - set(have)})
            out.append(f'\nTHE RULE "{r}" CHANGED' + (f' (a sentence is gone from, or differs in, {", ".join(gone)})' if gone else '') + '. All its places, * = not read yet:\n'
                       + '\n'.join(f"  {'*' if k not in had else ' '} {f}:{n} {w[:420]}" for k, (f, n, w) in sorted(have.items(), key=lambda x: x[1][:2]))
                       + f'\n  Read them side by side, then: python3 -B tests/test_rule_places.py --read {r}')
        self.assertFalse(out, '\n'.join(out))


if __name__ == '__main__':
    if '--read' in sys.argv:
        which, book = sys.argv[sys.argv.index('--read') + 1:], json.loads(BOOK.read_text(encoding='utf-8')) if BOOK.exists() else {}
        if not which or set(which) - set(RULES):
            sys.exit('name the rules you have read: ' + ' '.join(RULES))
        now = places()
        for r in which:
            book[r] = sorted(key(f, w) for f, w in now[r])
            print(r, len(book[r]))
        BOOK.write_text(json.dumps(book, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    else:
        unittest.main()
